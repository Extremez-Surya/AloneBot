const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const dataDir = path.join(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const db = new DatabaseSync(path.join(dataDir, 'alonebot.db'));
db.exec('PRAGMA journal_mode = WAL;');

db.exec(`
  CREATE TABLE IF NOT EXISTS giveaways (
    message_id TEXT PRIMARY KEY,
    guild_id TEXT NOT NULL,
    channel_id TEXT NOT NULL,
    host_id TEXT NOT NULL,
    prize TEXT NOT NULL,
    winners_count INTEGER NOT NULL DEFAULT 1,
    required_role_id TEXT,
    end_at INTEGER NOT NULL,
    remaining_ms INTEGER,
    status TEXT NOT NULL DEFAULT 'active',
    winner_ids TEXT,
    created_at INTEGER DEFAULT (unixepoch())
  );

  CREATE TABLE IF NOT EXISTS giveaway_entries (
    message_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    PRIMARY KEY (message_id, user_id)
  );
`);

/**
 * @typedef {{
 *   message_id: string,
 *   guild_id: string,
 *   channel_id: string,
 *   host_id: string,
 *   prize: string,
 *   winners_count: number,
 *   required_role_id: string | null,
 *   end_at: number,
 *   remaining_ms: number | null,
 *   status: 'active' | 'paused' | 'ended',
 *   winner_ids: string[],
 *   created_at: number,
 * }} GiveawayRecord
 */

/**
 * @param {any} row
 * @returns {GiveawayRecord | null}
 */
function mapRow(row) {
  if (!row) return null;
  let winners = [];
  if (row.winner_ids) {
    try {
      winners = JSON.parse(String(row.winner_ids));
    } catch {
      winners = [];
    }
  }
  return {
    message_id: String(row.message_id),
    guild_id: String(row.guild_id),
    channel_id: String(row.channel_id),
    host_id: String(row.host_id),
    prize: String(row.prize),
    winners_count: Number(row.winners_count),
    required_role_id: row.required_role_id ? String(row.required_role_id) : null,
    end_at: Number(row.end_at),
    remaining_ms: row.remaining_ms != null ? Number(row.remaining_ms) : null,
    status: /** @type {'active' | 'paused' | 'ended'} */ (String(row.status)),
    winner_ids: Array.isArray(winners) ? winners.map(String) : [],
    created_at: Number(row.created_at),
  };
}

/**
 * @param {{
 *   message_id: string,
 *   guild_id: string,
 *   channel_id: string,
 *   host_id: string,
 *   prize: string,
 *   winners_count: number,
 *   required_role_id?: string | null,
 *   end_at: number,
 * }} data
 * @returns {GiveawayRecord | null}
 */
function createGiveaway(data) {
  db.prepare(
    `INSERT INTO giveaways (message_id, guild_id, channel_id, host_id, prize, winners_count, required_role_id, end_at, status)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'active')`
  ).run(
    data.message_id,
    data.guild_id,
    data.channel_id,
    data.host_id,
    data.prize,
    data.winners_count,
    data.required_role_id || null,
    data.end_at
  );
  return getGiveaway(data.message_id);
}

/**
 * @param {string} messageId
 * @returns {GiveawayRecord | null}
 */
function getGiveaway(messageId) {
  const row = db.prepare('SELECT * FROM giveaways WHERE message_id = ?').get(messageId);
  return mapRow(row);
}

/**
 * @param {string} guildId
 * @param {string | null} [statusFilter]
 * @returns {GiveawayRecord[]}
 */
function listGuildGiveaways(guildId, statusFilter = null) {
  const rows = statusFilter
    ? db
        .prepare('SELECT * FROM giveaways WHERE guild_id = ? AND status = ? ORDER BY created_at DESC')
        .all(guildId, statusFilter)
    : db
        .prepare('SELECT * FROM giveaways WHERE guild_id = ? ORDER BY created_at DESC')
        .all(guildId);
  return rows.map(mapRow).filter(Boolean);
}

/**
 * @param {number} nowMs
 * @returns {GiveawayRecord[]}
 */
function getDueGiveaways(nowMs = Date.now()) {
  const rows = db
    .prepare("SELECT * FROM giveaways WHERE status = 'active' AND end_at <= ?")
    .all(nowMs);
  return rows.map(mapRow).filter(Boolean);
}

/**
 * @param {string} messageId
 * @param {{
 *   prize?: string,
 *   winners_count?: number,
 *   end_at?: number,
 *   remaining_ms?: number | null,
 *   status?: 'active' | 'paused' | 'ended',
 *   winner_ids?: string[],
 * }} patch
 * @returns {GiveawayRecord | null}
 */
function updateGiveaway(messageId, patch) {
  const sets = [];
  const vals = [];

  if (patch.prize !== undefined) {
    sets.push('prize = ?');
    vals.push(patch.prize);
  }
  if (patch.winners_count !== undefined) {
    sets.push('winners_count = ?');
    vals.push(patch.winners_count);
  }
  if (patch.end_at !== undefined) {
    sets.push('end_at = ?');
    vals.push(patch.end_at);
  }
  if (patch.remaining_ms !== undefined) {
    sets.push('remaining_ms = ?');
    vals.push(patch.remaining_ms);
  }
  if (patch.status !== undefined) {
    sets.push('status = ?');
    vals.push(patch.status);
  }
  if (patch.winner_ids !== undefined) {
    sets.push('winner_ids = ?');
    vals.push(JSON.stringify(patch.winner_ids));
  }

  if (sets.length === 0) return getGiveaway(messageId);
  vals.push(messageId);
  db.prepare(`UPDATE giveaways SET ${sets.join(', ')} WHERE message_id = ?`).run(...vals);
  return getGiveaway(messageId);
}

/**
 * @param {string} messageId
 * @returns {boolean}
 */
function deleteGiveaway(messageId) {
  db.prepare('DELETE FROM giveaway_entries WHERE message_id = ?').run(messageId);
  const res = db.prepare('DELETE FROM giveaways WHERE message_id = ?').run(messageId);
  return Number(res.changes) > 0;
}

/**
 * @param {string} messageId
 * @param {string} userId
 * @returns {'added' | 'removed'}
 */
function toggleEntry(messageId, userId) {
  const exists = db
    .prepare('SELECT 1 FROM giveaway_entries WHERE message_id = ? AND user_id = ?')
    .get(messageId, userId);

  if (exists) {
    db.prepare('DELETE FROM giveaway_entries WHERE message_id = ? AND user_id = ?').run(messageId, userId);
    return 'removed';
  }
  db.prepare('INSERT INTO giveaway_entries (message_id, user_id) VALUES (?, ?)').run(messageId, userId);
  return 'added';
}

/**
 * @param {string} messageId
 * @returns {string[]}
 */
function getEntries(messageId) {
  const rows = db.prepare('SELECT user_id FROM giveaway_entries WHERE message_id = ?').all(messageId);
  return rows.map((r) => String(r.user_id));
}

/**
 * @param {string} messageId
 * @returns {number}
 */
function getEntryCount(messageId) {
  const row = db
    .prepare('SELECT COUNT(*) AS cnt FROM giveaway_entries WHERE message_id = ?')
    .get(messageId);
  return Number(row?.cnt || 0);
}

module.exports = {
  createGiveaway,
  getGiveaway,
  listGuildGiveaways,
  getDueGiveaways,
  updateGiveaway,
  deleteGiveaway,
  toggleEntry,
  getEntries,
  getEntryCount,
};

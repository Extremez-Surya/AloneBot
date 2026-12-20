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
  CREATE TABLE IF NOT EXISTS invite_settings (
    guild_id TEXT PRIMARY KEY,
    join_channel_id TEXT,
    leave_channel_id TEXT,
    join_message TEXT,
    leave_message TEXT
  );

  CREATE TABLE IF NOT EXISTS invite_stats (
    guild_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    regular INTEGER NOT NULL DEFAULT 0,
    bonus INTEGER NOT NULL DEFAULT 0,
    leaves INTEGER NOT NULL DEFAULT 0,
    fake INTEGER NOT NULL DEFAULT 0,
    rejoins INTEGER NOT NULL DEFAULT 0,
    PRIMARY KEY (guild_id, user_id)
  );

  CREATE TABLE IF NOT EXISTS invite_members (
    guild_id TEXT NOT NULL,
    member_id TEXT NOT NULL,
    inviter_id TEXT,
    invite_code TEXT,
    join_type TEXT NOT NULL DEFAULT 'normal',
    is_fake INTEGER NOT NULL DEFAULT 0,
    joined_at INTEGER DEFAULT (unixepoch()),
    PRIMARY KEY (guild_id, member_id)
  );
`);

try {
  db.exec('ALTER TABLE invite_stats ADD COLUMN rejoins INTEGER NOT NULL DEFAULT 0;');
} catch {
  // Column already exists
}

/**
 * @typedef {{ guild_id: string, join_channel_id: string | null, leave_channel_id: string | null, join_message: string | null, leave_message: string | null }} InviteSettings
 * @typedef {{ regular: number, bonus: number, leaves: number, fake: number, rejoins: number, total: number }} InviteStats
 * @typedef {{ member_id: string, inviter_id: string | null, invite_code: string | null, join_type: string, is_fake: number, joined_at: number }} InviteMemberRecord
 */

/**
 * @param {string} guildId
 * @returns {InviteSettings}
 */
function getSettings(guildId) {
  const row = db
    .prepare('SELECT guild_id, join_channel_id, leave_channel_id, join_message, leave_message FROM invite_settings WHERE guild_id = ?')
    .get(guildId);
  if (!row) {
    return {
      guild_id: guildId,
      join_channel_id: null,
      leave_channel_id: null,
      join_message: null,
      leave_message: null,
    };
  }
  return {
    guild_id: String(row.guild_id),
    join_channel_id: row.join_channel_id ? String(row.join_channel_id) : null,
    leave_channel_id: row.leave_channel_id ? String(row.leave_channel_id) : null,
    join_message: row.join_message ? String(row.join_message) : null,
    leave_message: row.leave_message ? String(row.leave_message) : null,
  };
}

/**
 * @param {string} guildId
 * @param {'join_channel_id' | 'leave_channel_id' | 'join_message' | 'leave_message'} field
 * @param {string | null} value
 */
function setSetting(guildId, field, value) {
  const allowed = ['join_channel_id', 'leave_channel_id', 'join_message', 'leave_message'];
  if (!allowed.includes(field)) throw new Error(`Invalid invite_settings field: ${field}`);
  db.prepare(
    `INSERT INTO invite_settings (guild_id, ${field}) VALUES (?, ?)
     ON CONFLICT(guild_id) DO UPDATE SET ${field} = excluded.${field}`
  ).run(guildId, value);
}

/**
 * @param {string} guildId
 * @param {string} userId
 * @returns {InviteStats}
 */
function getStats(guildId, userId) {
  const row = db
    .prepare('SELECT regular, bonus, leaves, fake, rejoins FROM invite_stats WHERE guild_id = ? AND user_id = ?')
    .get(guildId, userId);
  if (!row) return { regular: 0, bonus: 0, leaves: 0, fake: 0, rejoins: 0, total: 0 };
  const regular = Number(row.regular);
  const bonus = Number(row.bonus);
  const leaves = Number(row.leaves);
  const fake = Number(row.fake);
  const rejoins = Number(row.rejoins || 0);
  return {
    regular,
    bonus,
    leaves,
    fake,
    rejoins,
    total: regular + bonus - leaves - fake,
  };
}

/**
 * @param {string} guildId
 * @param {string} userId
 * @param {{ regular?: number, bonus?: number, leaves?: number, fake?: number, rejoins?: number }} delta
 * @returns {InviteStats}
 */
function adjustStats(guildId, userId, delta) {
  const r = delta.regular || 0;
  const b = delta.bonus || 0;
  const l = delta.leaves || 0;
  const f = delta.fake || 0;
  const rj = delta.rejoins || 0;
  db.prepare(
    `INSERT INTO invite_stats (guild_id, user_id, regular, bonus, leaves, fake, rejoins)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(guild_id, user_id) DO UPDATE SET
       regular = MAX(0, regular + excluded.regular),
       bonus = bonus + excluded.bonus,
       leaves = MAX(0, leaves + excluded.leaves),
       fake = MAX(0, fake + excluded.fake),
       rejoins = MAX(0, rejoins + excluded.rejoins)`
  ).run(guildId, userId, Math.max(0, r), b, Math.max(0, l), Math.max(0, f), Math.max(0, rj));
  return getStats(guildId, userId);
}

/**
 * @param {string} guildId
 * @param {string} memberId
 * @param {string | null} inviterId
 * @param {string | null} inviteCode
 * @param {'normal' | 'vanity' | 'bot' | 'unknown'} joinType
 * @param {boolean} isFake
 */
function recordMemberJoin(guildId, memberId, inviterId, inviteCode, joinType = 'normal', isFake = false) {
  db.prepare(
    `INSERT INTO invite_members (guild_id, member_id, inviter_id, invite_code, join_type, is_fake, joined_at)
     VALUES (?, ?, ?, ?, ?, ?, unixepoch())
     ON CONFLICT(guild_id, member_id) DO UPDATE SET
       inviter_id = excluded.inviter_id,
       invite_code = excluded.invite_code,
       join_type = excluded.join_type,
       is_fake = excluded.is_fake,
       joined_at = unixepoch()`
  ).run(guildId, memberId, inviterId, inviteCode, joinType, isFake ? 1 : 0);
}

/**
 * @param {string} guildId
 * @param {string} memberId
 * @returns {InviteMemberRecord | null}
 */
function getMemberRecord(guildId, memberId) {
  const row = db
    .prepare(
      'SELECT member_id, inviter_id, invite_code, join_type, is_fake, joined_at FROM invite_members WHERE guild_id = ? AND member_id = ?'
    )
    .get(guildId, memberId);
  if (!row) return null;
  return {
    member_id: String(row.member_id),
    inviter_id: row.inviter_id ? String(row.inviter_id) : null,
    invite_code: row.invite_code ? String(row.invite_code) : null,
    join_type: String(row.join_type),
    is_fake: Number(row.is_fake),
    joined_at: Number(row.joined_at),
  };
}

/**
 * @param {string} guildId
 * @param {string} inviterId
 * @returns {InviteMemberRecord[]}
 */
function getInvitedBy(guildId, inviterId) {
  const rows = db
    .prepare(
      'SELECT member_id, inviter_id, invite_code, join_type, is_fake, joined_at FROM invite_members WHERE guild_id = ? AND inviter_id = ? ORDER BY joined_at DESC'
    )
    .all(guildId, inviterId);
  return rows.map((row) => ({
    member_id: String(row.member_id),
    inviter_id: row.inviter_id ? String(row.inviter_id) : null,
    invite_code: row.invite_code ? String(row.invite_code) : null,
    join_type: String(row.join_type),
    is_fake: Number(row.is_fake),
    joined_at: Number(row.joined_at),
  }));
}

/**
 * @param {string} guildId
 * @param {string} userId
 */
function clearUserInvites(guildId, userId) {
  db.prepare('DELETE FROM invite_stats WHERE guild_id = ? AND user_id = ?').run(guildId, userId);
  db.prepare('DELETE FROM invite_members WHERE guild_id = ? AND inviter_id = ?').run(guildId, userId);
}

/**
 * @param {string} guildId
 */
function clearGuildInvites(guildId) {
  db.prepare('DELETE FROM invite_stats WHERE guild_id = ?').run(guildId);
  db.prepare('DELETE FROM invite_members WHERE guild_id = ?').run(guildId);
}

/**
 * @param {string} guildId
 * @param {number} limit
 * @returns {{ user_id: string, regular: number, bonus: number, leaves: number, fake: number, total: number }[]}
 */
function getLeaderboard(guildId, limit = 10) {
  const rows = db
    .prepare(
      `SELECT user_id, regular, bonus, leaves, fake, (regular + bonus - leaves - fake) AS total
       FROM invite_stats
       WHERE guild_id = ?
       ORDER BY total DESC, regular DESC
       LIMIT ?`
    )
    .all(guildId, limit);
  return rows.map((row) => ({
    user_id: String(row.user_id),
    regular: Number(row.regular),
    bonus: Number(row.bonus),
    leaves: Number(row.leaves),
    fake: Number(row.fake),
    total: Number(row.total),
  }));
}

module.exports = {
  getSettings,
  setSetting,
  getStats,
  adjustStats,
  recordMemberJoin,
  getMemberRecord,
  getInvitedBy,
  clearUserInvites,
  clearGuildInvites,
  getLeaderboard,
};

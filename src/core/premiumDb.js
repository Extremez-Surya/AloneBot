const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const dataDir = path.join(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const db = new DatabaseSync(path.join(dataDir, 'alonebot.db'));
db.exec('PRAGMA journal_mode = WAL;');

db.exec(`
  CREATE TABLE IF NOT EXISTS premium_users (
    user_id TEXT PRIMARY KEY,
    tier TEXT NOT NULL DEFAULT 'Pro',
    server_slots INTEGER NOT NULL DEFAULT 1,
    no_prefix INTEGER NOT NULL DEFAULT 0,
    expires_at INTEGER,
    added_by TEXT NOT NULL,
    reason TEXT,
    added_at INTEGER DEFAULT (unixepoch())
  );

  CREATE TABLE IF NOT EXISTS premium_guilds (
    guild_id TEXT PRIMARY KEY,
    tier TEXT NOT NULL DEFAULT 'Server Pro',
    activated_by TEXT,
    expires_at INTEGER,
    added_by TEXT NOT NULL,
    reason TEXT,
    added_at INTEGER DEFAULT (unixepoch())
  );

  CREATE TABLE IF NOT EXISTS premium_codes (
    code TEXT PRIMARY KEY,
    target_type TEXT NOT NULL DEFAULT 'user',
    tier TEXT NOT NULL DEFAULT 'Pro',
    duration_sec INTEGER,
    created_by TEXT NOT NULL,
    created_at INTEGER DEFAULT (unixepoch())
  );
`);

// Safe migrations for existing DBs
for (const sql of [
  'ALTER TABLE premium_users ADD COLUMN server_slots INTEGER NOT NULL DEFAULT 1;',
  'ALTER TABLE premium_users ADD COLUMN no_prefix INTEGER NOT NULL DEFAULT 0;',
  'ALTER TABLE premium_guilds ADD COLUMN activated_by TEXT;',
]) {
  try {
    db.exec(sql);
  } catch {
    // Column already exists
  }
}

/**
 * @param {any} row
 */
function mapUser(row) {
  if (!row) return null;
  return {
    user_id: String(row.user_id),
    tier: String(row.tier),
    server_slots: Number(row.server_slots ?? 1),
    no_prefix: Boolean(row.no_prefix),
    expires_at: row.expires_at != null ? Number(row.expires_at) : null,
    added_by: String(row.added_by),
    reason: row.reason ? String(row.reason) : null,
    added_at: Number(row.added_at),
  };
}

/**
 * @param {any} row
 */
function mapGuild(row) {
  if (!row) return null;
  return {
    guild_id: String(row.guild_id),
    tier: String(row.tier),
    activated_by: row.activated_by ? String(row.activated_by) : null,
    expires_at: row.expires_at != null ? Number(row.expires_at) : null,
    added_by: String(row.added_by),
    reason: row.reason ? String(row.reason) : null,
    added_at: Number(row.added_at),
  };
}

function getUserPremium(userId) {
  const row = db.prepare('SELECT * FROM premium_users WHERE user_id = ?').get(userId);
  const rec = mapUser(row);
  if (!rec) return null;
  if (rec.expires_at && rec.expires_at <= Math.floor(Date.now() / 1000)) {
    db.prepare('DELETE FROM premium_users WHERE user_id = ?').run(userId);
    return null;
  }
  return rec;
}

function addUserPremium(
  userId,
  addedBy,
  { tier = 'Pro', serverSlots = 1, durationSec = null, reason = null } = {}
) {
  const expiresAt = durationSec ? Math.floor(Date.now() / 1000) + durationSec : null;
  db.prepare(
    `INSERT INTO premium_users (user_id, tier, server_slots, no_prefix, expires_at, added_by, reason, added_at)
     VALUES (?, ?, ?, 0, ?, ?, ?, unixepoch())
     ON CONFLICT(user_id) DO UPDATE SET
       tier = excluded.tier,
       server_slots = excluded.server_slots,
       expires_at = excluded.expires_at,
       added_by = excluded.added_by,
       reason = excluded.reason,
       added_at = unixepoch()`
  ).run(userId, tier, Math.max(1, serverSlots), expiresAt, addedBy, reason);
  return getUserPremium(userId);
}

function removeUserPremium(userId) {
  const res = db.prepare('DELETE FROM premium_users WHERE user_id = ?').run(userId);
  return Number(res.changes) > 0;
}

function toggleUserNoPrefix(userId) {
  const rec = getUserPremium(userId);
  if (!rec) return null;
  const next = rec.no_prefix ? 0 : 1;
  db.prepare('UPDATE premium_users SET no_prefix = ? WHERE user_id = ?').run(next, userId);
  return Boolean(next);
}

function hasPremiumNoPrefix(userId) {
  const rec = getUserPremium(userId);
  return Boolean(rec?.no_prefix);
}

function listPremiumUsers() {
  const now = Math.floor(Date.now() / 1000);
  db.prepare('DELETE FROM premium_users WHERE expires_at IS NOT NULL AND expires_at <= ?').run(now);
  return db.prepare('SELECT * FROM premium_users ORDER BY added_at DESC').all().map(mapUser).filter(Boolean);
}

function getGuildPremium(guildId) {
  const row = db.prepare('SELECT * FROM premium_guilds WHERE guild_id = ?').get(guildId);
  const rec = mapGuild(row);
  if (!rec) return null;
  if (rec.expires_at && rec.expires_at <= Math.floor(Date.now() / 1000)) {
    db.prepare('DELETE FROM premium_guilds WHERE guild_id = ?').run(guildId);
    return null;
  }
  return rec;
}

function addGuildPremium(
  guildId,
  addedBy,
  { tier = 'Server Pro', activatedBy = null, expiresAtOverride = undefined, durationSec = null, reason = null } = {}
) {
  const expiresAt =
    expiresAtOverride !== undefined
      ? expiresAtOverride
      : durationSec
        ? Math.floor(Date.now() / 1000) + durationSec
        : null;
  db.prepare(
    `INSERT INTO premium_guilds (guild_id, tier, activated_by, expires_at, added_by, reason, added_at)
     VALUES (?, ?, ?, ?, ?, ?, unixepoch())
     ON CONFLICT(guild_id) DO UPDATE SET
       tier = excluded.tier,
       activated_by = excluded.activated_by,
       expires_at = excluded.expires_at,
       added_by = excluded.added_by,
       reason = excluded.reason,
       added_at = unixepoch()`
  ).run(guildId, tier, activatedBy, expiresAt, addedBy, reason);
  return getGuildPremium(guildId);
}

function removeGuildPremium(guildId) {
  const res = db.prepare('DELETE FROM premium_guilds WHERE guild_id = ?').run(guildId);
  return Number(res.changes) > 0;
}

function listPremiumGuilds() {
  const now = Math.floor(Date.now() / 1000);
  db.prepare('DELETE FROM premium_guilds WHERE expires_at IS NOT NULL AND expires_at <= ?').run(now);
  return db.prepare('SELECT * FROM premium_guilds ORDER BY added_at DESC').all().map(mapGuild).filter(Boolean);
}

function getUserDeployments(userId) {
  const now = Math.floor(Date.now() / 1000);
  db.prepare('DELETE FROM premium_guilds WHERE expires_at IS NOT NULL AND expires_at <= ?').run(now);
  return db
    .prepare('SELECT * FROM premium_guilds WHERE activated_by = ? ORDER BY added_at DESC')
    .all(userId)
    .map(mapGuild)
    .filter(Boolean);
}

/**
 * @param {string | null} guildId
 * @param {string | null} userId
 * @returns {boolean}
 */
function hasPremium(guildId, userId) {
  if (userId && getUserPremium(userId)) return true;
  if (guildId && getGuildPremium(guildId)) return true;
  return false;
}

/**
 * @param {'user' | 'server'} targetType
 * @param {string} createdBy
 * @param {{ tier?: string, durationSec?: number | null }} [opts]
 */
function createCode(targetType, createdBy, opts = {}) {
  const part1 = crypto.randomBytes(2).toString('hex').toUpperCase();
  const part2 = crypto.randomBytes(2).toString('hex').toUpperCase();
  const code = `ALONE-${part1}-${part2}`;
  const tier = opts.tier || (targetType === 'server' ? 'Server Pro' : 'Pro');
  const durationSec = opts.durationSec ?? null;

  db.prepare(
    'INSERT INTO premium_codes (code, target_type, tier, duration_sec, created_by) VALUES (?, ?, ?, ?, ?)'
  ).run(code, targetType, tier, durationSec, createdBy);

  return { code, target_type: targetType, tier, duration_sec: durationSec };
}

/**
 * @param {string} code
 */
function consumeCode(code) {
  const clean = String(code || '').trim().toUpperCase();
  const row = db.prepare('SELECT * FROM premium_codes WHERE code = ?').get(clean);
  if (!row) return null;
  db.prepare('DELETE FROM premium_codes WHERE code = ?').run(clean);
  return {
    code: String(row.code),
    target_type: /** @type {'user' | 'server'} */ (String(row.target_type)),
    tier: String(row.tier),
    duration_sec: row.duration_sec != null ? Number(row.duration_sec) : null,
    created_by: String(row.created_by),
  };
}

function listExpiringSoon(withinDays = 7) {
  const now = Math.floor(Date.now() / 1000);
  const cutoff = now + withinDays * 86400;
  const users = db
    .prepare('SELECT * FROM premium_users WHERE expires_at IS NOT NULL AND expires_at > ? AND expires_at <= ? ORDER BY expires_at ASC')
    .all(now, cutoff)
    .map(mapUser)
    .filter(Boolean);
  const guilds = db
    .prepare('SELECT * FROM premium_guilds WHERE expires_at IS NOT NULL AND expires_at > ? AND expires_at <= ? ORDER BY expires_at ASC')
    .all(now, cutoff)
    .map(mapGuild)
    .filter(Boolean);
  return { users, guilds };
}

/**
 * Update an existing user or guild premium record without re-adding.
 * @param {'user' | 'server'} targetType
 * @param {string} targetId
 * @param {{ deltaSec?: number, setLifetime?: boolean, tier?: string, reason?: string }} patch
 */
function updatePremiumRecord(targetType, targetId, patch) {
  const table = targetType === 'user' ? 'premium_users' : 'premium_guilds';
  const idCol = targetType === 'user' ? 'user_id' : 'guild_id';
  const existing = targetType === 'user' ? getUserPremium(targetId) : getGuildPremium(targetId);
  if (!existing) return null;

  let nextExpires = existing.expires_at;
  if (patch.setLifetime) {
    nextExpires = null;
  } else if (typeof patch.deltaSec === 'number' && patch.deltaSec !== 0) {
    const base = existing.expires_at ?? Math.floor(Date.now() / 1000);
    nextExpires = Math.max(Math.floor(Date.now() / 1000) + 60, base + patch.deltaSec);
  }

  const nextTier = patch.tier ?? existing.tier;
  const nextReason = patch.reason !== undefined ? patch.reason : existing.reason;

  db.prepare(
    `UPDATE ${table} SET tier = ?, expires_at = ?, reason = ? WHERE ${idCol} = ?`
  ).run(nextTier, nextExpires, nextReason, targetId);

  return targetType === 'user' ? getUserPremium(targetId) : getGuildPremium(targetId);
}

module.exports = {
  getUserPremium,
  addUserPremium,
  removeUserPremium,
  toggleUserNoPrefix,
  hasPremiumNoPrefix,
  listPremiumUsers,
  getGuildPremium,
  addGuildPremium,
  removeGuildPremium,
  listPremiumGuilds,
  getUserDeployments,
  listExpiringSoon,
  updatePremiumRecord,
  hasPremium,
  createCode,
  consumeCode,
};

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
  CREATE TABLE IF NOT EXISTS message_stats (
    guild_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    total INTEGER NOT NULL DEFAULT 0,
    bonus INTEGER NOT NULL DEFAULT 0,
    daily INTEGER NOT NULL DEFAULT 0,
    daily_key TEXT,
    weekly INTEGER NOT NULL DEFAULT 0,
    weekly_key TEXT,
    PRIMARY KEY (guild_id, user_id)
  );

  CREATE TABLE IF NOT EXISTS message_blacklisted_channels (
    guild_id TEXT NOT NULL,
    channel_id TEXT NOT NULL,
    PRIMARY KEY (guild_id, channel_id)
  );

  CREATE TABLE IF NOT EXISTS message_roles (
    guild_id TEXT NOT NULL,
    role_id TEXT NOT NULL,
    required_messages INTEGER NOT NULL,
    PRIMARY KEY (guild_id, role_id)
  );
`);

/**
 * @param {Date} [date]
 * @returns {string} YYYY-MM-DD
 */
function getDailyKey(date = new Date()) {
  return date.toISOString().slice(0, 10);
}

/**
 * @param {Date} [date]
 * @returns {string} YYYY-Www
 */
function getWeeklyKey(date = new Date()) {
  const d = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

/**
 * @typedef {{ total: number, sent: number, bonus: number, daily: number, weekly: number }} MessageStats
 */

/**
 * @param {string} guildId
 * @param {string} userId
 * @returns {MessageStats}
 */
function getStats(guildId, userId) {
  const row = db
    .prepare('SELECT total, bonus, daily, daily_key, weekly, weekly_key FROM message_stats WHERE guild_id = ? AND user_id = ?')
    .get(guildId, userId);

  if (!row) return { total: 0, sent: 0, bonus: 0, daily: 0, weekly: 0 };

  const dKey = getDailyKey();
  const wKey = getWeeklyKey();
  const sent = Number(row.total);
  const bonus = Number(row.bonus);
  const daily = String(row.daily_key || '') === dKey ? Number(row.daily) : 0;
  const weekly = String(row.weekly_key || '') === wKey ? Number(row.weekly) : 0;

  return {
    total: Math.max(0, sent + bonus),
    sent,
    bonus,
    daily,
    weekly,
  };
}

/**
 * Increment a user's sent, daily, and weekly message counts.
 * @param {string} guildId
 * @param {string} userId
 */
function incrementMessage(guildId, userId) {
  const dKey = getDailyKey();
  const wKey = getWeeklyKey();
  db.prepare(
    `INSERT INTO message_stats (guild_id, user_id, total, bonus, daily, daily_key, weekly, weekly_key)
     VALUES (?, ?, 1, 0, 1, ?, 1, ?)
     ON CONFLICT(guild_id, user_id) DO UPDATE SET
       total = total + 1,
       daily = CASE WHEN daily_key = excluded.daily_key THEN daily + 1 ELSE 1 END,
       daily_key = excluded.daily_key,
       weekly = CASE WHEN weekly_key = excluded.weekly_key THEN weekly + 1 ELSE 1 END,
       weekly_key = excluded.weekly_key`
  ).run(guildId, userId, dKey, wKey);
}

/**
 * Add or remove bonus messages for a user.
 * @param {string} guildId
 * @param {string} userId
 * @param {number} delta
 * @returns {MessageStats}
 */
function adjustBonus(guildId, userId, delta) {
  const dKey = getDailyKey();
  const wKey = getWeeklyKey();
  db.prepare(
    `INSERT INTO message_stats (guild_id, user_id, total, bonus, daily, daily_key, weekly, weekly_key)
     VALUES (?, ?, 0, ?, 0, ?, 0, ?)
     ON CONFLICT(guild_id, user_id) DO UPDATE SET
       bonus = bonus + excluded.bonus`
  ).run(guildId, userId, delta, dKey, wKey);
  return getStats(guildId, userId);
}

/**
 * @param {string} guildId
 * @param {string} userId
 */
function clearUserMessages(guildId, userId) {
  db.prepare('DELETE FROM message_stats WHERE guild_id = ? AND user_id = ?').run(guildId, userId);
}

/**
 * @param {string} guildId
 */
function clearGuildMessages(guildId) {
  db.prepare('DELETE FROM message_stats WHERE guild_id = ?').run(guildId);
}

/**
 * @param {string} guildId
 * @param {'all' | 'daily' | 'weekly'} period
 * @param {number} [limit]
 * @returns {{ user_id: string, count: number }[]}
 */
function getLeaderboard(guildId, period = 'all', limit = 10) {
  if (period === 'daily') {
    const dKey = getDailyKey();
    const rows = db
      .prepare(
        `SELECT user_id, daily AS count
         FROM message_stats
         WHERE guild_id = ? AND daily_key = ? AND daily > 0
         ORDER BY daily DESC
         LIMIT ?`
      )
      .all(guildId, dKey, limit);
    return rows.map((r) => ({ user_id: String(r.user_id), count: Number(r.count) }));
  }

  if (period === 'weekly') {
    const wKey = getWeeklyKey();
    const rows = db
      .prepare(
        `SELECT user_id, weekly AS count
         FROM message_stats
         WHERE guild_id = ? AND weekly_key = ? AND weekly > 0
         ORDER BY weekly DESC
         LIMIT ?`
      )
      .all(guildId, wKey, limit);
    return rows.map((r) => ({ user_id: String(r.user_id), count: Number(r.count) }));
  }

  const rows = db
    .prepare(
      `SELECT user_id, MAX(0, total + bonus) AS count
       FROM message_stats
       WHERE guild_id = ? AND (total + bonus) > 0
       ORDER BY count DESC
       LIMIT ?`
    )
    .all(guildId, limit);
  return rows.map((r) => ({ user_id: String(r.user_id), count: Number(r.count) }));
}

/**
 * @param {string} guildId
 * @param {string} channelId
 * @returns {boolean}
 */
function isBlacklisted(guildId, channelId) {
  const row = db
    .prepare('SELECT 1 FROM message_blacklisted_channels WHERE guild_id = ? AND channel_id = ?')
    .get(guildId, channelId);
  return Boolean(row);
}

/**
 * @param {string} guildId
 * @param {string} channelId
 */
function blacklistChannel(guildId, channelId) {
  db.prepare(
    'INSERT OR IGNORE INTO message_blacklisted_channels (guild_id, channel_id) VALUES (?, ?)'
  ).run(guildId, channelId);
}

/**
 * @param {string} guildId
 * @param {string} channelId
 * @returns {boolean}
 */
function unblacklistChannel(guildId, channelId) {
  const res = db
    .prepare('DELETE FROM message_blacklisted_channels WHERE guild_id = ? AND channel_id = ?')
    .run(guildId, channelId);
  return Number(res.changes) > 0;
}

/**
 * @param {string} guildId
 * @returns {string[]}
 */
function getBlacklistedChannels(guildId) {
  const rows = db
    .prepare('SELECT channel_id FROM message_blacklisted_channels WHERE guild_id = ?')
    .all(guildId);
  return rows.map((r) => String(r.channel_id));
}

/**
 * @param {string} guildId
 * @returns {{ totalMessages: number, dailyMessages: number, weeklyMessages: number, trackedUsers: number }}
 */
function getGuildSummary(guildId) {
  const dKey = getDailyKey();
  const wKey = getWeeklyKey();
  const row = db
    .prepare(
      `SELECT
         COALESCE(SUM(MAX(0, total + bonus)), 0) AS total_messages,
         COALESCE(SUM(CASE WHEN daily_key = ? THEN daily ELSE 0 END), 0) AS daily_messages,
         COALESCE(SUM(CASE WHEN weekly_key = ? THEN weekly ELSE 0 END), 0) AS weekly_messages,
         COUNT(*) AS tracked_users
       FROM message_stats
       WHERE guild_id = ?`
    )
    .get(dKey, wKey, guildId);
  return {
    totalMessages: Number(row?.total_messages || 0),
    dailyMessages: Number(row?.daily_messages || 0),
    weeklyMessages: Number(row?.weekly_messages || 0),
    trackedUsers: Number(row?.tracked_users || 0),
  };
}

/**
 * @param {string} guildId
 * @param {string} roleId
 * @param {number} requiredMessages
 */
function setMessageRole(guildId, roleId, requiredMessages) {
  db.prepare(
    `INSERT INTO message_roles (guild_id, role_id, required_messages)
     VALUES (?, ?, ?)
     ON CONFLICT(guild_id, role_id) DO UPDATE SET required_messages = excluded.required_messages`
  ).run(guildId, roleId, requiredMessages);
}

/**
 * @param {string} guildId
 * @param {string} roleId
 * @returns {boolean}
 */
function removeMessageRole(guildId, roleId) {
  const res = db
    .prepare('DELETE FROM message_roles WHERE guild_id = ? AND role_id = ?')
    .run(guildId, roleId);
  return Number(res.changes) > 0;
}

/**
 * @param {string} guildId
 * @returns {{ role_id: string, required_messages: number }[]}
 */
function getMessageRoles(guildId) {
  const rows = db
    .prepare('SELECT role_id, required_messages FROM message_roles WHERE guild_id = ? ORDER BY required_messages ASC')
    .all(guildId);
  return rows.map((r) => ({
    role_id: String(r.role_id),
    required_messages: Number(r.required_messages),
  }));
}

module.exports = {
  getStats,
  incrementMessage,
  adjustBonus,
  clearUserMessages,
  clearGuildMessages,
  getLeaderboard,
  isBlacklisted,
  blacklistChannel,
  unblacklistChannel,
  getBlacklistedChannels,
  getGuildSummary,
  setMessageRole,
  removeMessageRole,
  getMessageRoles,
};

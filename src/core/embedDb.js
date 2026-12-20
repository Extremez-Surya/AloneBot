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
  CREATE TABLE IF NOT EXISTS custom_embeds (
    guild_id TEXT NOT NULL,
    name TEXT NOT NULL,
    data TEXT NOT NULL,
    created_by TEXT NOT NULL,
    updated_at INTEGER DEFAULT (unixepoch()),
    PRIMARY KEY (guild_id, name)
  );

  CREATE TABLE IF NOT EXISTS embed_settings (
    guild_id TEXT PRIMARY KEY,
    default_color TEXT DEFAULT '#5865F2'
  );
`);

function normalizeName(name) {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, '-')
    .slice(0, 32);
}

/**
 * @param {string} guildId
 * @returns {string}
 */
function getDefaultColor(guildId) {
  const row = db.prepare('SELECT default_color FROM embed_settings WHERE guild_id = ?').get(guildId);
  return row?.default_color ? String(row.default_color) : '#5865F2';
}

function setDefaultColor(guildId, color) {
  db.prepare(
    'INSERT INTO embed_settings (guild_id, default_color) VALUES (?, ?) ON CONFLICT(guild_id) DO UPDATE SET default_color = excluded.default_color'
  ).run(guildId, color);
}

/**
 * @param {string} guildId
 * @param {string} name
 * @returns {{ name: string, data: any, createdBy: string, updatedAt: number } | null}
 */
function getEmbed(guildId, name) {
  const key = normalizeName(name);
  const row = db
    .prepare('SELECT name, data, created_by, updated_at FROM custom_embeds WHERE guild_id = ? AND name = ?')
    .get(guildId, key);
  if (!row) return null;
  return {
    name: String(row.name),
    data: JSON.parse(String(row.data)),
    createdBy: String(row.created_by),
    updatedAt: Number(row.updated_at),
  };
}

/**
 * @param {string} guildId
 * @returns {{ name: string, created_by: string, updated_at: number }[]}
 */
function listEmbeds(guildId) {
  const rows = db
    .prepare('SELECT name, created_by, updated_at FROM custom_embeds WHERE guild_id = ? ORDER BY updated_at DESC')
    .all(guildId);
  return rows.map((row) => ({
    name: String(row.name),
    created_by: String(row.created_by),
    updated_at: Number(row.updated_at),
  }));
}

function saveEmbed(guildId, name, data, userId) {
  const key = normalizeName(name);
  db.prepare(
    `INSERT INTO custom_embeds (guild_id, name, data, created_by, updated_at)
     VALUES (?, ?, ?, ?, unixepoch())
     ON CONFLICT(guild_id, name) DO UPDATE SET data = excluded.data, updated_at = unixepoch()`
  ).run(guildId, key, JSON.stringify(data), userId);
  return getEmbed(guildId, key);
}

function deleteEmbed(guildId, name) {
  const key = normalizeName(name);
  const res = db.prepare('DELETE FROM custom_embeds WHERE guild_id = ? AND name = ?').run(guildId, key);
  return res.changes > 0;
}

/**
 * @param {string} guildId
 * @returns {number}
 */
function resetGuildEmbeds(guildId) {
  const res = db.prepare('DELETE FROM custom_embeds WHERE guild_id = ?').run(guildId);
  db.prepare('DELETE FROM embed_settings WHERE guild_id = ?').run(guildId);
  return Number(res.changes);
}

module.exports = {
  normalizeName,
  getDefaultColor,
  setDefaultColor,
  getEmbed,
  listEmbeds,
  saveEmbed,
  deleteEmbed,
  resetGuildEmbeds,
};

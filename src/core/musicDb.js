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
  CREATE TABLE IF NOT EXISTS music_settings (
    guild_id TEXT PRIMARY KEY,
    twenty_four_seven INTEGER NOT NULL DEFAULT 0,
    voice_channel_id TEXT,
    text_channel_id TEXT,
    dj_role_id TEXT,
    request_channel_id TEXT,
    request_message_id TEXT,
    autoplay INTEGER NOT NULL DEFAULT 0,
    default_volume INTEGER NOT NULL DEFAULT 80,
    banner_theme TEXT NOT NULL DEFAULT 'melt'
  );

  CREATE TABLE IF NOT EXISTS music_playlists (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL,
    name TEXT NOT NULL,
    created_at INTEGER DEFAULT (unixepoch()),
    UNIQUE(user_id, name)
  );

  CREATE TABLE IF NOT EXISTS music_playlist_tracks (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    playlist_id INTEGER NOT NULL,
    title TEXT NOT NULL,
    author TEXT NOT NULL,
    uri TEXT NOT NULL,
    length INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS music_liked_tracks (
    user_id TEXT NOT NULL,
    uri TEXT NOT NULL,
    title TEXT NOT NULL,
    author TEXT NOT NULL,
    length INTEGER NOT NULL DEFAULT 0,
    liked_at INTEGER DEFAULT (unixepoch()),
    PRIMARY KEY (user_id, uri)
  );

  CREATE TABLE IF NOT EXISTS music_history (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    guild_id TEXT NOT NULL,
    title TEXT NOT NULL,
    author TEXT NOT NULL,
    uri TEXT NOT NULL,
    length INTEGER NOT NULL DEFAULT 0,
    requester_id TEXT,
    played_at INTEGER DEFAULT (unixepoch())
  );
`);

try {
  db.exec(`ALTER TABLE music_settings ADD COLUMN banner_theme TEXT NOT NULL DEFAULT 'melt'`);
} catch {
  // Column already exists
}

/**
 * @param {string} guildId
 */
function getSettings(guildId) {
  const row = db.prepare('SELECT * FROM music_settings WHERE guild_id = ?').get(guildId);
  if (!row) {
    return {
      guild_id: guildId,
      twenty_four_seven: false,
      voice_channel_id: null,
      text_channel_id: null,
      dj_role_id: null,
      request_channel_id: null,
      request_message_id: null,
      autoplay: false,
      default_volume: 80,
      banner_theme: 'melt',
    };
  }
  return {
    guild_id: String(row.guild_id),
    twenty_four_seven: Boolean(row.twenty_four_seven),
    voice_channel_id: row.voice_channel_id ? String(row.voice_channel_id) : null,
    text_channel_id: row.text_channel_id ? String(row.text_channel_id) : null,
    dj_role_id: row.dj_role_id ? String(row.dj_role_id) : null,
    request_channel_id: row.request_channel_id ? String(row.request_channel_id) : null,
    request_message_id: row.request_message_id ? String(row.request_message_id) : null,
    autoplay: Boolean(row.autoplay),
    default_volume: Number(row.default_volume ?? 80),
    banner_theme: row.banner_theme ? String(row.banner_theme) : 'melt',
  };
}

/**
 * @param {string} guildId
 * @param {Partial<{
 *   twenty_four_seven: boolean,
 *   voice_channel_id: string | null,
 *   text_channel_id: string | null,
 *   dj_role_id: string | null,
 *   request_channel_id: string | null,
 *   request_message_id: string | null,
 *   autoplay: boolean,
 *   default_volume: number,
 *   banner_theme: string,
 * }>} patch
 */
function updateSettings(guildId, patch) {
  const cur = getSettings(guildId);
  const next = { ...cur, ...patch };
  db.prepare(
    `INSERT INTO music_settings (
       guild_id, twenty_four_seven, voice_channel_id, text_channel_id,
       dj_role_id, request_channel_id, request_message_id, autoplay, default_volume, banner_theme
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(guild_id) DO UPDATE SET
       twenty_four_seven = excluded.twenty_four_seven,
       voice_channel_id = excluded.voice_channel_id,
       text_channel_id = excluded.text_channel_id,
       dj_role_id = excluded.dj_role_id,
       request_channel_id = excluded.request_channel_id,
       request_message_id = excluded.request_message_id,
       autoplay = excluded.autoplay,
       default_volume = excluded.default_volume,
       banner_theme = excluded.banner_theme`
  ).run(
    guildId,
    next.twenty_four_seven ? 1 : 0,
    next.voice_channel_id,
    next.text_channel_id,
    next.dj_role_id,
    next.request_channel_id,
    next.request_message_id,
    next.autoplay ? 1 : 0,
    next.default_volume,
    next.banner_theme || 'melt'
  );
  return getSettings(guildId);
}

function getAll247Guilds() {
  const rows = db
    .prepare('SELECT guild_id, voice_channel_id, text_channel_id FROM music_settings WHERE twenty_four_seven = 1 AND voice_channel_id IS NOT NULL')
    .all();
  return rows.map((r) => ({
    guild_id: String(r.guild_id),
    voice_channel_id: String(r.voice_channel_id),
    text_channel_id: r.text_channel_id ? String(r.text_channel_id) : null,
  }));
}

function normalizePlaylistName(name) {
  return String(name || '').trim().toLowerCase().slice(0, 32);
}

function createPlaylist(userId, name) {
  const key = normalizePlaylistName(name);
  if (!key) return null;
  db.prepare('INSERT INTO music_playlists (user_id, name) VALUES (?, ?)').run(userId, key);
  return getPlaylist(userId, key);
}

function getPlaylist(userId, name) {
  const key = normalizePlaylistName(name);
  const row = db.prepare('SELECT * FROM music_playlists WHERE user_id = ? AND name = ?').get(userId, key);
  if (!row) return null;
  const tracks = db
    .prepare('SELECT * FROM music_playlist_tracks WHERE playlist_id = ? ORDER BY id ASC')
    .all(Number(row.id))
    .map((t) => ({
      id: Number(t.id),
      title: String(t.title),
      author: String(t.author),
      uri: String(t.uri),
      length: Number(t.length),
    }));
  return {
    id: Number(row.id),
    user_id: String(row.user_id),
    name: String(row.name),
    created_at: Number(row.created_at),
    tracks,
  };
}

function listPlaylists(userId) {
  const rows = db
    .prepare(
      `SELECT p.id, p.name, p.created_at, COUNT(t.id) AS track_count
       FROM music_playlists p
       LEFT JOIN music_playlist_tracks t ON t.playlist_id = p.id
       WHERE p.user_id = ?
       GROUP BY p.id
       ORDER BY p.created_at DESC`
    )
    .all(userId);
  return rows.map((r) => ({
    id: Number(r.id),
    name: String(r.name),
    created_at: Number(r.created_at),
    track_count: Number(r.track_count),
  }));
}

function deletePlaylist(userId, name) {
  const pl = getPlaylist(userId, name);
  if (!pl) return false;
  db.prepare('DELETE FROM music_playlist_tracks WHERE playlist_id = ?').run(pl.id);
  const res = db.prepare('DELETE FROM music_playlists WHERE id = ?').run(pl.id);
  return Number(res.changes) > 0;
}

function addTrackToPlaylist(userId, name, track) {
  const pl = getPlaylist(userId, name);
  if (!pl) return false;
  db.prepare(
    'INSERT INTO music_playlist_tracks (playlist_id, title, author, uri, length) VALUES (?, ?, ?, ?, ?)'
  ).run(pl.id, track.title, track.author, track.uri, track.length || 0);
  return true;
}

function removeTrackFromPlaylist(userId, name, index1Based) {
  const pl = getPlaylist(userId, name);
  if (!pl) return null;
  const target = pl.tracks[index1Based - 1];
  if (!target) return null;
  db.prepare('DELETE FROM music_playlist_tracks WHERE id = ?').run(target.id);
  return target;
}

function likeTrack(userId, track) {
  db.prepare(
    `INSERT OR REPLACE INTO music_liked_tracks (user_id, uri, title, author, length, liked_at)
     VALUES (?, ?, ?, ?, ?, unixepoch())`
  ).run(userId, track.uri, track.title, track.author || 'Unknown', track.length || 0);
}

function unlikeTrackByIndex(userId, index1Based) {
  const list = getLikedTracks(userId);
  const target = list[index1Based - 1];
  if (!target) return null;
  db.prepare('DELETE FROM music_liked_tracks WHERE user_id = ? AND uri = ?').run(userId, target.uri);
  return target;
}

function unlikeTrackByUri(userId, uri) {
  const res = db.prepare('DELETE FROM music_liked_tracks WHERE user_id = ? AND uri = ?').run(userId, uri);
  return Number(res.changes) > 0;
}

function getLikedTracks(userId) {
  const rows = db
    .prepare('SELECT user_id, uri, title, author, length, liked_at FROM music_liked_tracks WHERE user_id = ? ORDER BY liked_at DESC')
    .all(userId);
  return rows.map((r) => ({
    uri: String(r.uri),
    title: String(r.title),
    author: String(r.author),
    length: Number(r.length),
    liked_at: Number(r.liked_at),
  }));
}

function addHistory(guildId, track) {
  if (!track || !track.title) return;
  db.prepare(
    'INSERT INTO music_history (guild_id, title, author, uri, length, requester_id) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(guildId, track.title, track.author || 'Unknown', track.uri || '', track.length || 0, track.requester?.id || null);

  db.prepare(
    `DELETE FROM music_history WHERE guild_id = ? AND id NOT IN (
       SELECT id FROM music_history WHERE guild_id = ? ORDER BY id DESC LIMIT 50
     )`
  ).run(guildId, guildId);
}

function getHistory(guildId, limit = 15) {
  const rows = db
    .prepare('SELECT title, author, uri, length, requester_id, played_at FROM music_history WHERE guild_id = ? ORDER BY id DESC LIMIT ?')
    .all(guildId, limit);
  return rows.map((r) => ({
    title: String(r.title),
    author: String(r.author),
    uri: String(r.uri),
    length: Number(r.length),
    requester_id: r.requester_id ? String(r.requester_id) : null,
    played_at: Number(r.played_at),
  }));
}

module.exports = {
  getSettings,
  updateSettings,
  getAll247Guilds,
  normalizePlaylistName,
  createPlaylist,
  getPlaylist,
  listPlaylists,
  deletePlaylist,
  addTrackToPlaylist,
  removeTrackFromPlaylist,
  likeTrack,
  unlikeTrackByIndex,
  unlikeTrackByUri,
  getLikedTracks,
  addHistory,
  getHistory,
};

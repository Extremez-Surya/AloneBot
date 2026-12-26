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
    banner_theme TEXT NOT NULL DEFAULT 'liquid_glass',
    banner_mode TEXT NOT NULL DEFAULT 'dark',
    theme_locked INTEGER NOT NULL DEFAULT 0,
    music_source TEXT,
    normal_skin TEXT NOT NULL DEFAULT 'default',
    static_skin TEXT NOT NULL DEFAULT 'default',
    controller_modules TEXT NOT NULL DEFAULT '["filters","timeline","modes","library"]',
    custom_buttons TEXT NOT NULL DEFAULT '["like","pl_add","pl_show","lyrics","modal_add"]',
    custom_deck TEXT,
    dj_panel_ids TEXT,
    music_channel_id TEXT
  );

  CREATE TABLE IF NOT EXISTS music_playlists (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id TEXT NOT NULL,
    name TEXT NOT NULL,
    source TEXT NOT NULL DEFAULT 'custom',
    external_id TEXT,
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

  CREATE TABLE IF NOT EXISTS music_sessions (
    guild_id TEXT PRIMARY KEY,
    voice_id TEXT NOT NULL,
    text_id TEXT NOT NULL,
    volume INTEGER NOT NULL DEFAULT 80,
    loop TEXT NOT NULL DEFAULT 'none',
    paused INTEGER NOT NULL DEFAULT 0,
    active_source TEXT,
    position INTEGER NOT NULL DEFAULT 0,
    current_json TEXT NOT NULL,
    queue_json TEXT NOT NULL DEFAULT '[]',
    updated_at INTEGER DEFAULT (unixepoch())
  );

  CREATE TABLE IF NOT EXISTS spotify_links (
    user_id TEXT PRIMARY KEY,
    spotify_user_id TEXT NOT NULL,
    display_name TEXT,
    profile_url TEXT NOT NULL,
    linked_at INTEGER DEFAULT (unixepoch())
  );
`);

try {
  db.exec(`ALTER TABLE music_settings ADD COLUMN banner_theme TEXT NOT NULL DEFAULT 'liquid_glass'`);
} catch {
  // Column already exists
}

try {
  db.exec(`ALTER TABLE music_settings ADD COLUMN banner_mode TEXT NOT NULL DEFAULT 'dark'`);
} catch {
  // Column already exists
}

try {
  db.exec(`ALTER TABLE music_settings ADD COLUMN theme_locked INTEGER NOT NULL DEFAULT 0`);
} catch {
  // Column already exists
}

try {
  db.exec(`ALTER TABLE music_settings ADD COLUMN music_source TEXT`);
} catch {
  // Column already exists
}

try {
  db.exec(`ALTER TABLE music_settings ADD COLUMN normal_skin TEXT NOT NULL DEFAULT 'default'`);
} catch {
  // Column already exists
}

try {
  db.exec(`ALTER TABLE music_settings ADD COLUMN static_skin TEXT NOT NULL DEFAULT 'default'`);
} catch {
  // Column already exists
}

try {
  db.exec(`ALTER TABLE music_settings ADD COLUMN controller_modules TEXT NOT NULL DEFAULT '["filters","timeline","modes","library"]'`);
} catch {
  // Column already exists
}

try {
  db.exec(`ALTER TABLE music_settings ADD COLUMN custom_buttons TEXT NOT NULL DEFAULT '["like","pl_add","pl_show","lyrics","modal_add"]'`);
} catch {
  // Column already exists
}

try {
  db.exec(`ALTER TABLE music_settings ADD COLUMN music_channel_id TEXT`);
} catch {
  // Column already exists
}

try {
  db.exec(`ALTER TABLE music_settings ADD COLUMN dj_panel_ids TEXT`);
} catch {
  // Column already exists
}

try {
  db.exec(`ALTER TABLE music_playlists ADD COLUMN source TEXT NOT NULL DEFAULT 'custom'`);
} catch {
  // Column already exists
}

try {
  db.exec(`ALTER TABLE music_playlists ADD COLUMN external_id TEXT`);
} catch {
  // Column already exists
}

function parsePanelIds(raw) {
  if (raw && typeof raw === 'object') return raw;
  try {
    const p = JSON.parse(String(raw || ''));
    if (p && typeof p === 'object') return p;
  } catch {}
  return { displayId: null, controlsId: null, extrasId: null };
}

try {
  db.exec(`ALTER TABLE music_settings ADD COLUMN custom_deck TEXT`);
} catch {
  // Column already exists
}

const DEFAULT_DECK = {
  filters: true,
  r3: ['rewind', 'replay', 'forward', 'mute', 'modal_seek'],
  r4: ['loop', 'autoplay', 'voldown', 'volup', 'shuffle'],
  r5: ['like', 'pl_add', 'pl_show', 'lyrics', 'modal_add'],
};
function parseDeck(raw) {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    return {
      filters: raw.filters !== false,
      r3: Array.isArray(raw.r3) ? raw.r3.slice(0, 5) : [...DEFAULT_DECK.r3],
      r4: Array.isArray(raw.r4) ? raw.r4.slice(0, 5) : [...DEFAULT_DECK.r4],
      r5: Array.isArray(raw.r5) ? raw.r5.slice(0, 5) : [...DEFAULT_DECK.r5],
    };
  }
  try {
    const p = JSON.parse(String(raw || ''));
    if (p && typeof p === 'object') return parseDeck(p);
  } catch {}
  return {
    filters: true,
    r3: [...DEFAULT_DECK.r3],
    r4: [...DEFAULT_DECK.r4],
    r5: [...DEFAULT_DECK.r5],
  };
}

const DEFAULT_CUSTOM_BUTTONS = ['like', 'pl_add', 'pl_show', 'lyrics', 'modal_add'];
function parseButtons(raw) {
  if (Array.isArray(raw)) return raw.slice(0, 5);
  try {
    const parsed = JSON.parse(String(raw || ''));
    if (Array.isArray(parsed) && parsed.length) return parsed.slice(0, 5);
  } catch {}
  return [...DEFAULT_CUSTOM_BUTTONS];
}

const DEFAULT_MODULES = ['filters', 'timeline', 'modes', 'library'];
function parseModules(raw) {
  if (Array.isArray(raw)) return raw;
  try {
    const parsed = JSON.parse(String(raw || ''));
    if (Array.isArray(parsed)) return parsed;
  } catch {}
  return [...DEFAULT_MODULES];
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
      banner_theme: 'liquid_glass',
      banner_mode: 'dark',
      theme_locked: false,
      music_source: null,
      normal_skin: 'default',
      static_skin: 'default',
      controller_modules: [...DEFAULT_MODULES],
      custom_buttons: [...DEFAULT_CUSTOM_BUTTONS],
      custom_deck: parseDeck(null),
      dj_panel_ids: parsePanelIds(null),
      music_channel_id: null,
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
    banner_theme: row.banner_theme ? String(row.banner_theme) : 'liquid_glass',
    banner_mode: row.banner_mode === 'light' ? 'light' : 'dark',
    theme_locked: Boolean(row.theme_locked),
    music_source: row.music_source ? String(row.music_source) : null,
    normal_skin: row.normal_skin ? String(row.normal_skin) : 'default',
    static_skin: row.static_skin ? String(row.static_skin) : 'default',
    controller_modules: parseModules(row.controller_modules),
    custom_buttons: parseButtons(row.custom_buttons),
    custom_deck: parseDeck(row.custom_deck),
    dj_panel_ids: parsePanelIds(row.dj_panel_ids),
    music_channel_id: row.music_channel_id ? String(row.music_channel_id) : null,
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
 *   banner_mode: 'dark' | 'light',
 *   theme_locked: boolean,
 *   music_source: string | null,
 *   normal_skin: string,
 *   static_skin: string,
 *   controller_modules: string[],
 *   custom_buttons: string[],
 *   custom_deck: { filters: boolean, r3: string[], r4: string[], r5: string[] },
 *   dj_panel_ids: { displayId: string | null, controlsId: string | null, extrasId: string | null },
 *   music_channel_id: string | null,
 * }>} patch
 */
function updateSettings(guildId, patch) {
  const cur = getSettings(guildId);
  const next = { ...cur, ...patch };
  const modsJson = JSON.stringify(parseModules(next.controller_modules));
  const btnsJson = JSON.stringify(parseButtons(next.custom_buttons));
  const deckJson = JSON.stringify(parseDeck(next.custom_deck));
  const panelJson = JSON.stringify(parsePanelIds(next.dj_panel_ids));
  db.prepare(
    `INSERT INTO music_settings (
       guild_id, twenty_four_seven, voice_channel_id, text_channel_id,
       dj_role_id, request_channel_id, request_message_id, autoplay, default_volume,
       banner_theme, banner_mode, theme_locked, music_source, normal_skin, static_skin,
       controller_modules, custom_buttons, custom_deck, dj_panel_ids, music_channel_id
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(guild_id) DO UPDATE SET
       twenty_four_seven = excluded.twenty_four_seven,
       voice_channel_id = excluded.voice_channel_id,
       text_channel_id = excluded.text_channel_id,
       dj_role_id = excluded.dj_role_id,
       request_channel_id = excluded.request_channel_id,
       request_message_id = excluded.request_message_id,
       autoplay = excluded.autoplay,
       default_volume = excluded.default_volume,
       banner_theme = excluded.banner_theme,
       banner_mode = excluded.banner_mode,
       theme_locked = excluded.theme_locked,
       music_source = excluded.music_source,
       normal_skin = excluded.normal_skin,
       static_skin = excluded.static_skin,
       controller_modules = excluded.controller_modules,
       custom_buttons = excluded.custom_buttons,
       custom_deck = excluded.custom_deck,
       dj_panel_ids = excluded.dj_panel_ids,
       music_channel_id = excluded.music_channel_id`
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
    next.banner_theme || 'liquid_glass',
    next.banner_mode === 'light' ? 'light' : 'dark',
    next.theme_locked ? 1 : 0,
    next.music_source || null,
    next.normal_skin || 'default',
    next.static_skin || 'default',
    modsJson,
    btnsJson,
    deckJson,
    panelJson,
    next.music_channel_id || null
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

function createPlaylist(userId, name, source = 'custom', externalId = null) {
  const key = normalizePlaylistName(name);
  if (!key) return null;
  db.prepare('INSERT INTO music_playlists (user_id, name, source, external_id) VALUES (?, ?, ?, ?)').run(
    userId,
    key,
    source === 'spotify' ? 'spotify' : 'custom',
    externalId ? String(externalId) : null
  );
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
    source: row.source === 'spotify' ? 'spotify' : 'custom',
    external_id: row.external_id ? String(row.external_id) : null,
    created_at: Number(row.created_at),
    tracks,
  };
}

function listPlaylists(userId, source = null) {
  const hasFilter = source === 'custom' || source === 'spotify';
  const rows = hasFilter
    ? db
        .prepare(
          `SELECT p.id, p.name, p.source, p.external_id, p.created_at, COUNT(t.id) AS track_count
           FROM music_playlists p
           LEFT JOIN music_playlist_tracks t ON t.playlist_id = p.id
           WHERE p.user_id = ? AND p.source = ?
           GROUP BY p.id
           ORDER BY p.created_at DESC`
        )
        .all(userId, source)
    : db
        .prepare(
          `SELECT p.id, p.name, p.source, p.external_id, p.created_at, COUNT(t.id) AS track_count
           FROM music_playlists p
           LEFT JOIN music_playlist_tracks t ON t.playlist_id = p.id
           WHERE p.user_id = ?
           GROUP BY p.id
           ORDER BY p.source ASC, p.created_at DESC`
        )
        .all(userId);
  return rows.map((r) => ({
    id: Number(r.id),
    name: String(r.name),
    source: r.source === 'spotify' ? 'spotify' : 'custom',
    external_id: r.external_id ? String(r.external_id) : null,
    created_at: Number(r.created_at),
    track_count: Number(r.track_count),
  }));
}

function upsertSpotifyPlaylist(userId, entity) {
  if (!entity?.id || !Array.isArray(entity.tracks)) return null;
  const existing = db
    .prepare('SELECT id, name FROM music_playlists WHERE user_id = ? AND external_id = ? AND source = ?')
    .get(String(userId), String(entity.id), 'spotify');

  let plId = existing?.id ? Number(existing.id) : null;
  let finalName = existing?.name ? String(existing.name) : null;

  if (!plId) {
    let baseName = normalizePlaylistName(entity.name || 'spotify-playlist') || 'spotify-playlist';
    let candidate = baseName;
    let i = 2;
    while (db.prepare('SELECT id FROM music_playlists WHERE user_id = ? AND name = ?').get(String(userId), candidate)) {
      candidate = `${baseName.slice(0, 26)}-${i++}`;
    }
    const info = db
      .prepare('INSERT INTO music_playlists (user_id, name, source, external_id) VALUES (?, ?, ?, ?)')
      .run(String(userId), candidate, 'spotify', String(entity.id));
    plId = Number(info.lastInsertRowid);
    finalName = candidate;
  }

  db.prepare('DELETE FROM music_playlist_tracks WHERE playlist_id = ?').run(plId);
  const ins = db.prepare(
    'INSERT INTO music_playlist_tracks (playlist_id, title, author, uri, length) VALUES (?, ?, ?, ?, ?)'
  );
  for (const t of entity.tracks.slice(0, 100)) {
    ins.run(plId, String(t.title || 'Unknown'), String(t.author || 'Unknown'), String(t.uri || ''), Number(t.length || 0));
  }
  return { id: plId, name: finalName, source: 'spotify', track_count: Math.min(100, entity.tracks.length) };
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

function renamePlaylist(userId, oldName, newName) {
  const cleanOld = normalizePlaylistName(oldName);
  const cleanNew = normalizePlaylistName(newName);
  if (!cleanOld || !cleanNew) return { ok: false, error: 'Invalid playlist name.' };
  const existing = db.prepare('SELECT id FROM music_playlists WHERE user_id = ? AND name = ?').get(userId, cleanOld);
  if (!existing) return { ok: false, error: `Playlist \`${cleanOld}\` not found.` };
  const clash = db.prepare('SELECT id FROM music_playlists WHERE user_id = ? AND name = ?').get(userId, cleanNew);
  if (clash) return { ok: false, error: `Playlist \`${cleanNew}\` already exists.` };
  db.prepare('UPDATE music_playlists SET name = ? WHERE id = ?').run(cleanNew, existing.id);
  return { ok: true, name: cleanNew };
}

function saveSession(session) {
  db.prepare(
    `INSERT INTO music_sessions (
       guild_id, voice_id, text_id, volume, loop, paused,
       active_source, position, current_json, queue_json, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, unixepoch())
     ON CONFLICT(guild_id) DO UPDATE SET
       voice_id = excluded.voice_id,
       text_id = excluded.text_id,
       volume = excluded.volume,
       loop = excluded.loop,
       paused = excluded.paused,
       active_source = excluded.active_source,
       position = excluded.position,
       current_json = excluded.current_json,
       queue_json = excluded.queue_json,
       updated_at = unixepoch()`
  ).run(
    session.guild_id,
    session.voice_id,
    session.text_id,
    Number(session.volume ?? 80),
    String(session.loop || 'none'),
    session.paused ? 1 : 0,
    session.active_source || null,
    Number(session.position || 0),
    String(session.current_json),
    String(session.queue_json || '[]')
  );
}

function deleteSession(guildId) {
  db.prepare('DELETE FROM music_sessions WHERE guild_id = ?').run(guildId);
}

function getAllSessions() {
  return db.prepare('SELECT * FROM music_sessions').all();
}

function getSpotifyLink(userId) {
  return db.prepare('SELECT * FROM spotify_links WHERE user_id = ?').get(String(userId)) || null;
}

function setSpotifyLink(userId, { spotify_user_id, display_name = null, profile_url }) {
  db.prepare(
    `INSERT INTO spotify_links (user_id, spotify_user_id, display_name, profile_url, linked_at)
     VALUES (?, ?, ?, ?, unixepoch())
     ON CONFLICT(user_id) DO UPDATE SET
       spotify_user_id = excluded.spotify_user_id,
       display_name = excluded.display_name,
       profile_url = excluded.profile_url,
       linked_at = unixepoch()`
  ).run(String(userId), String(spotify_user_id), display_name ? String(display_name) : null, String(profile_url));
  return getSpotifyLink(userId);
}

function removeSpotifyLink(userId) {
  const res = db.prepare('DELETE FROM spotify_links WHERE user_id = ?').run(String(userId));
  return res.changes > 0;
}

module.exports = {
  getSettings,
  updateSettings,
  getAll247Guilds,
  saveSession,
  deleteSession,
  getAllSessions,
  getSpotifyLink,
  setSpotifyLink,
  removeSpotifyLink,
  normalizePlaylistName,
  createPlaylist,
  upsertSpotifyPlaylist,
  renamePlaylist,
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

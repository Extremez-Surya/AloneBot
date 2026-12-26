/**
 * Zero-auth Spotify integration via public Spotify Embed JSON & OEmbed.
 * Works WITHOUT Spotify Premium, WITHOUT API keys, and WITHOUT OAuth callback servers.
 * Tracks are mirrored on playback via HD-first chain (JioSaavn 320kbps -> Deezer -> SoundCloud).
 */
const musicDb = require('./musicDb.js');

const SPOTIFY_ENTITY_RE =
  /(?:https?:\/\/open\.spotify\.com\/(?:intl-[a-z]{2}\/)?|spotify:)(?<type>playlist|album|track|artist|user)[\/:](?<id>[A-Za-z0-9]+)/i;
const SPOTIFY_SHORT_RE = /^https?:\/\/spotify\.link\/[A-Za-z0-9]+/i;

/**
 * Expand spotify.link short URLs if needed.
 * @param {string} input
 */
async function expandShortUrl(input) {
  const s = String(input || '').trim();
  if (!SPOTIFY_SHORT_RE.test(s)) return s;
  try {
    const res = await fetch(s, {
      method: 'HEAD',
      redirect: 'follow',
      signal: AbortSignal.timeout(5000),
    });
    return res.url || s;
  } catch {
    return s;
  }
}

/**
 * Parse a Spotify URL/URI into { type, id, url }.
 * @param {string} input
 */
async function parseSpotifyInput(input) {
  const expanded = await expandShortUrl(input);
  const m = expanded.match(SPOTIFY_ENTITY_RE);
  if (!m?.groups) return null;
  const type = m.groups.type.toLowerCase();
  const id = m.groups.id;
  return {
    type,
    id,
    url: `https://open.spotify.com/${type}/${id}`,
  };
}

/**
 * Parse a Spotify profile URL or plain username into { spotify_user_id, profile_url, display_name }.
 * @param {string} input
 */
async function parseSpotifyUser(input) {
  const raw = String(input || '').trim();
  if (!raw) return null;

  const parsed = await parseSpotifyInput(raw);
  if (parsed?.type === 'user') {
    let display = parsed.id;
    try {
      const o = await fetch(`https://open.spotify.com/oembed?url=${encodeURIComponent(parsed.url)}`, {
        signal: AbortSignal.timeout(4000),
      });
      if (o.ok) {
        const d = await o.json();
        if (d?.title) display = String(d.title);
      }
    } catch {
      // keep raw id
    }
    return {
      spotify_user_id: parsed.id,
      display_name: display,
      profile_url: parsed.url,
    };
  }

  // Plain username fallback
  const cleanId = raw.replace(/[^A-Za-z0-9._-]/g, '');
  if (!cleanId) return null;
  return {
    spotify_user_id: cleanId,
    display_name: cleanId,
    profile_url: `https://open.spotify.com/user/${cleanId}`,
  };
}

/**
 * Convert a spotify:track:<id> URI into a normal https://open.spotify.com/track/<id> URL.
 * @param {string} uri
 */
function toHttpTrackUrl(uri) {
  const s = String(uri || '');
  if (s.startsWith('spotify:track:')) {
    return `https://open.spotify.com/track/${s.slice('spotify:track:'.length)}`;
  }
  return s;
}

/**
 * Fetch real public Spotify playlist / album / artist / track data using Spotify Embed __NEXT_DATA__.
 * @param {string} urlOrUri
 */
async function fetchSpotifyEntity(urlOrUri) {
  const parsed = await parseSpotifyInput(urlOrUri);
  if (!parsed || !['playlist', 'album', 'artist', 'track'].includes(parsed.type)) {
    return { ok: false, error: 'Paste a valid Spotify playlist, album, artist, or track URL.' };
  }

  try {
    const res = await fetch(`https://open.spotify.com/embed/${parsed.type}/${parsed.id}`, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        Accept: 'text/html',
      },
      signal: AbortSignal.timeout(9000),
    });
    if (!res.ok) {
      return { ok: false, error: `Spotify returned HTTP ${res.status}. Make sure the playlist is public.` };
    }

    const html = await res.text();
    const idx = html.indexOf('__NEXT_DATA__');
    if (idx === -1) {
      return { ok: false, error: 'Could not read Spotify data. Make sure the link is public.' };
    }
    const start = html.indexOf('>', idx) + 1;
    const end = html.indexOf('</script>', start);
    const json = JSON.parse(html.slice(start, end));
    const entity = json?.props?.pageProps?.state?.data?.entity;
    if (!entity) {
      return { ok: false, error: 'Playlist not found or set to Private on Spotify.' };
    }

    const cover =
      entity.coverArt?.sources?.[0]?.url ||
      entity.visualIdentity?.image?.[0]?.url ||
      null;

    if (parsed.type === 'track') {
      const author = String(entity.artists?.map((a) => a.name).join(', ') || entity.subtitle || 'Unknown Artist').replace(/\u00a0/g, ' ');
      return {
        ok: true,
        type: 'track',
        id: parsed.id,
        url: parsed.url,
        name: String(entity.name || entity.title || 'Spotify Track'),
        cover,
        tracks: [
          {
            title: String(entity.name || entity.title || 'Unknown'),
            author,
            length: Math.max(0, Number(entity.duration || 0)),
            uri: parsed.url,
          },
        ],
      };
    }

    const rawList = Array.isArray(entity.trackList) ? entity.trackList : [];
    const tracks = rawList
      .filter((t) => t && t.title)
      .map((t) => ({
        title: String(t.title),
        author: String(t.subtitle || 'Unknown Artist').replace(/\u00a0/g, ' ').trim(),
        length: Math.max(0, Number(t.duration || 0)),
        uri: toHttpTrackUrl(t.uri || parsed.url),
      }));

    if (!tracks.length) {
      return { ok: false, error: 'This Spotify playlist is empty or private.' };
    }

    return {
      ok: true,
      type: parsed.type,
      id: parsed.id,
      url: parsed.url,
      name: String(entity.name || entity.title || 'Spotify Playlist'),
      cover,
      tracks,
    };
  } catch (err) {
    return { ok: false, error: `Failed to fetch Spotify playlist: ${err?.message || 'Unknown error'}` };
  }
}

/**
 * Save an imported Spotify entity into AloneBot's editable SQLite playlists.
 * Deduplicates name automatically if it already exists.
 * @param {string} userId
 * @param {{ name: string, tracks: Array<{title:string, author:string, uri:string, length:number}> }} entity
 * @param {string | null} [customName]
 */
function saveSpotifyPlaylist(userId, entity, customName = null) {
  if (!customName && entity?.id) {
    const saved = musicDb.upsertSpotifyPlaylist(userId, entity);
    if (saved) return { name: saved.name, count: saved.track_count };
  }
  let baseName = musicDb.normalizePlaylistName(customName || entity.name || 'spotify-playlist');
  if (!baseName) baseName = 'spotify-playlist';

  let name = baseName;
  let counter = 2;
  while (musicDb.getPlaylist(userId, name)) {
    name = `${baseName.slice(0, 26)}-${counter++}`;
  }

  musicDb.createPlaylist(userId, name, 'spotify', entity?.id || null);
  let count = 0;
  for (const t of entity.tracks.slice(0, 100)) {
    musicDb.addTrackToPlaylist(userId, name, t);
    count++;
  }
  return { name, count };
}

/**
 * Auto-fetch all public playlist IDs from a user's Spotify profile page (zero-auth).
 * @param {string} profileUrlOrId
 */
async function fetchUserPlaylistIds(profileUrlOrId) {
  const parsed = await parseSpotifyUser(profileUrlOrId);
  if (!parsed) return [];
  try {
    const res = await fetch(parsed.profile_url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
        Accept: 'text/html',
      },
      signal: AbortSignal.timeout(9000),
    });
    if (!res.ok) return [];
    const html = await res.text();
    return [...new Set([...html.matchAll(/playlist[\/:]([A-Za-z0-9]{22})/g)].map((m) => m[1]))];
  } catch {
    return [];
  }
}

/**
 * Auto-fetch & sync ALL public Spotify playlists + their tracks into musicDb (source='spotify').
 * @param {string} userId
 * @param {string} profileUrlOrId
 */
async function syncUserSpotifyPlaylists(userId, profileUrlOrId) {
  const ids = await fetchUserPlaylistIds(profileUrlOrId);
  if (!ids.length) return { synced: 0, tracks: 0, playlists: [] };

  const results = [];
  let totalTracks = 0;
  for (const id of ids.slice(0, 20)) {
    const ent = await fetchSpotifyEntity(`https://open.spotify.com/playlist/${id}`);
    if (ent.ok && ent.tracks.length) {
      const saved = musicDb.upsertSpotifyPlaylist(userId, ent);
      if (saved) {
        results.push(saved);
        totalTracks += saved.track_count;
      }
    }
  }
  return { synced: results.length, tracks: totalTracks, playlists: results };
}

/**
 * Resolve & queue Spotify tracks onto a player using HD-first native search (jssearch -> dzsearch -> scsearch).
 * @param {any} music
 * @param {any} player
 * @param {Array<{title:string, author:string, uri:string}>} tracks
 * @param {any} requester
 * @param {number} [limit=50]
 */
async function queueSpotifyTracks(music, player, tracks, requester, limit = 50) {
  let added = 0;
  for (const item of tracks.slice(0, limit)) {
    const cleanAuthor = String(item.author || '').split(',')[0].trim();
    const q = `${item.title} ${cleanAuthor}`.trim();
    let found = null;
    for (const src of ['jssearch:', 'dzsearch:', 'scsearch:']) {
      const r = await music.search(q, { requester, source: src }).catch(() => null);
      if (r?.tracks?.[0]) {
        found = r.tracks[0];
        break;
      }
    }
    if (found) {
      player.queue.add(found);
      added++;
      // Start playing right after the very first track resolves so the user hears music immediately!
      if (added === 1 && !player.playing && !player.paused) {
        player.data?.set('queuedQuery', q);
        player.data?.delete('manualStopAt');
        await player.play().catch((err) => {
          console.error('[SpotifyService] player.play() failed:', err?.message || err);
        });
      }
    }
  }
  return added;
}

module.exports = {
  parseSpotifyInput,
  parseSpotifyUser,
  fetchSpotifyEntity,
  fetchUserPlaylistIds,
  syncUserSpotifyPlaylists,
  saveSpotifyPlaylist,
  queueSpotifyTracks,
};

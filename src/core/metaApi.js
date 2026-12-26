/**
 * Zero-auth metadata, HD artwork, cross-platform link resolver & optional Last.fm similar tracks.
 */
let _config = null;
function getConfig() {
  if (_config) return _config;
  try { _config = require('../config.json'); } catch { _config = {}; }
  return _config;
}

const ITUNES_CACHE = new Map();
const MAX_CACHE = 300;

function setCache(key, val) {
  if (ITUNES_CACHE.size >= MAX_CACHE) {
    const first = ITUNES_CACHE.keys().next().value;
    if (first) ITUNES_CACHE.delete(first);
  }
  ITUNES_CACHE.set(key, val);
}

function cleanQueryText(s) {
  return String(s || '')
    .replace(/\(.*?(official|video|audio|lyrics?|hd|4k|remaster|visualizer|ft\.?|feat\.?).*?\)/gi, '')
    .replace(/\[.*?\]/g, '')
    .replace(/\b(official\s*(music\s*)?video|official\s*audio|lyric\s*video|lyrics|visualizer|hd|4k)\b/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Look up clean metadata & 1000x1000 HD artwork from the public iTunes Search API (no auth).
 * @param {string} title
 * @param {string} [author]
 */
async function lookupItunesMeta(title, author = '') {
  const cleanTitle = cleanQueryText(title);
  const cleanAuthor = cleanQueryText(author);
  if (!cleanTitle) return null;

  const cacheKey = `${cleanTitle.toLowerCase()}::${cleanAuthor.toLowerCase()}`;
  if (ITUNES_CACHE.has(cacheKey)) return ITUNES_CACHE.get(cacheKey);

  const term = `${cleanTitle} ${cleanAuthor}`.trim();
  try {
    const res = await fetch(
      `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&entity=song&limit=1`,
      { signal: AbortSignal.timeout(4000), headers: { Accept: 'application/json' } }
    );
    if (!res.ok) return null;
    const data = await res.json();
    const hit = data?.results?.[0];
    if (!hit) {
      setCache(cacheKey, null);
      return null;
    }
    const art = hit.artworkUrl100
      ? String(hit.artworkUrl100).replace(/100x100bb\.(jpg|png|webp)/i, '1000x1000bb.jpg')
      : null;
    const meta = {
      title: hit.trackName || null,
      author: hit.artistName || null,
      album: hit.collectionName || null,
      year: hit.releaseDate ? String(hit.releaseDate).slice(0, 4) : null,
      genre: hit.primaryGenreName || null,
      artworkUrl: art,
    };
    setCache(cacheKey, meta);
    return meta;
  } catch {
    return null;
  }
}

/**
 * Resolve any music platform URL (Spotify, Apple, Tidal, Qobuz, Amazon, YT) via Odesli / Song.link (no auth).
 * Returns playable mirror URLs (Deezer / SoundCloud / YouTube) + clean metadata when available.
 * @param {string} url
 */
async function resolveSongLink(url) {
  if (!/^https?:\/\//i.test(String(url || ''))) return null;
  try {
    const res = await fetch(
      `https://api.song.link/v1-alpha.1/links?url=${encodeURIComponent(url)}`,
      { signal: AbortSignal.timeout(5000), headers: { Accept: 'application/json' } }
    );
    if (!res.ok) return null;
    const data = await res.json();
    const links = data?.linksByPlatform || {};
    const entities = data?.entitiesByUniqueId || {};
    const primaryEntity = data?.entityUniqueId ? entities[data.entityUniqueId] : Object.values(entities)[0];
    return {
      title: primaryEntity?.title || null,
      author: primaryEntity?.artistName || null,
      thumbnailUrl: primaryEntity?.thumbnailUrl || null,
      deezerUrl: links.deezer?.url || null,
      soundcloudUrl: links.soundcloud?.url || null,
      youtubeUrl: links.youtubeMusic?.url || links.youtube?.url || null,
      spotifyUrl: links.spotify?.url || null,
      appleUrl: links.appleMusic?.url || null,
    };
  } catch {
    return null;
  }
}

/**
 * Optional Last.fm similar tracks lookup (only active when LASTFM_API_KEY is set in .env).
 * @param {string} artist
 * @param {string} title
 * @param {number} [limit=6]
 */
async function getLastFmSimilar(artist, title, limit = 6) {
  const apiKey = process.env.LASTFM_API_KEY || getConfig()?.lastfm?.apiKey;
  if (!apiKey || !artist || !title) return [];
  try {
    const url =
      `https://ws.audioscrobbler.com/2.0/?method=track.getsimilar` +
      `&artist=${encodeURIComponent(cleanQueryText(artist))}` +
      `&track=${encodeURIComponent(cleanQueryText(title))}` +
      `&limit=${Math.min(15, limit)}&autocorrect=1&format=json&api_key=${encodeURIComponent(apiKey)}`;
    const res = await fetch(url, { signal: AbortSignal.timeout(4500) });
    if (!res.ok) return [];
    const data = await res.json();
    const list = data?.similartracks?.track || [];
    return list
      .map((t) => ({
        title: t?.name || null,
        author: t?.artist?.name || null,
      }))
      .filter((t) => t.title && t.author);
  } catch {
    return [];
  }
}

module.exports = {
  cleanQueryText,
  lookupItunesMeta,
  resolveSongLink,
  getLastFmSimilar,
};

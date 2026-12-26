/**
 * Direct public Deezer API client (zero auth / API key required).
 * Ported from MuseHeart-MusicBot's utils/music/audio_sources/deezer.py.
 */
const BASE_URL = 'https://api.deezer.com';
const DEEZER_URL_RE =
  /https?:\/\/(?:www\.)?deezer\.com\/(?:[a-zA-Z]{2}\/)?(?<type>track|album|playlist|artist)\/(?<id>\d+)/i;

async function dzFetch(path) {
  const res = await fetch(`${BASE_URL}/${path}`, {
    signal: AbortSignal.timeout(7000),
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) throw new Error(`Deezer API HTTP ${res.status}`);
  return res.json();
}

function mapTrack(t) {
  if (!t || !t.title) return null;
  return {
    title: String(t.title),
    author: String(t.artist?.name || 'Unknown Artist'),
    length: Math.max(0, Number(t.duration || 0) * 1000),
    uri: t.link || `https://www.deezer.com/track/${t.id}`,
    artworkUrl: t.album?.cover_xl || t.album?.cover_big || t.album?.cover_medium || null,
    isrc: t.isrc || null,
    sourceName: 'deezer',
  };
}

/**
 * Search Deezer directly for tracks.
 * @param {string} query
 * @param {number} [limit=10]
 */
async function searchTracks(query, limit = 10) {
  const data = await dzFetch(`search?q=${encodeURIComponent(query)}&limit=${Math.min(25, limit)}`);
  return (data?.data || []).map(mapTrack).filter(Boolean);
}

/**
 * Resolve a direct Deezer URL (track / album / playlist / artist top).
 * @param {string} url
 */
async function resolveUrl(url) {
  const m = String(url || '').match(DEEZER_URL_RE);
  if (!m) return null;
  const { type, id } = m.groups;

  if (type === 'track') {
    const t = await dzFetch(`track/${id}`);
    const mapped = mapTrack(t);
    return mapped ? { type: 'TRACK', tracks: [mapped], name: null } : null;
  }

  if (type === 'album') {
    const album = await dzFetch(`album/${id}`);
    const cover = album?.cover_xl || album?.cover_big || album?.cover_medium || null;
    const tracks = (album?.tracks?.data || [])
      .map((t) => mapTrack({ ...t, album: { cover_big: cover } }))
      .filter(Boolean);
    return { type: 'PLAYLIST', tracks, name: album?.title || 'Deezer Album' };
  }

  if (type === 'playlist') {
    const pl = await dzFetch(`playlist/${id}`);
    const tracks = (pl?.tracks?.data || []).map(mapTrack).filter(Boolean);
    return { type: 'PLAYLIST', tracks, name: pl?.title || 'Deezer Playlist' };
  }

  if (type === 'artist') {
    const data = await dzFetch(`artist/${id}/top?limit=25`);
    const tracks = (data?.data || []).map(mapTrack).filter(Boolean);
    return { type: 'PLAYLIST', tracks, name: 'Deezer Artist Top Tracks' };
  }

  return null;
}

/**
 * Get Deezer artist radio tracks (great for autoplay / radio commands).
 * @param {string|number} artistId
 */
async function getArtistRadio(artistId) {
  const data = await dzFetch(`artist/${artistId}/radio`);
  return (data?.data || []).map(mapTrack).filter(Boolean);
}

/**
 * Find related/similar tracks for a given song title & artist via public Deezer API (no auth).
 * @param {string} title
 * @param {string} [author]
 * @param {number} [limit=10]
 */
async function getRelatedTracks(title, author = '', limit = 10) {
  const q = `${title || ''} ${author || ''}`.trim();
  if (!q) return [];
  const data = await dzFetch(`search?q=${encodeURIComponent(q)}&limit=1`);
  const seed = data?.data?.[0];
  const artistId = seed?.artist?.id;
  if (!artistId) return [];
  const radio = await dzFetch(`artist/${artistId}/radio`).catch(() => null);
  const raw = radio?.data?.length ? radio.data : (await dzFetch(`artist/${artistId}/top?limit=${limit}`).catch(() => null))?.data || [];
  return raw.slice(0, Math.min(25, limit)).map(mapTrack).filter(Boolean);
}

module.exports = {
  DEEZER_URL_RE,
  searchTracks,
  resolveUrl,
  getArtistRadio,
  getRelatedTracks,
};

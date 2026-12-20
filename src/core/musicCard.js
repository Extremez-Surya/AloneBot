const { Resvg } = require('@resvg/resvg-js');

function escXml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function formatMs(ms) {
  if (!ms || ms < 0) return '0:00';
  const totalSec = Math.floor(ms / 1000);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

/**
 * Render a sleek 820x230 Now Playing HUD card to PNG Buffer.
 * @param {{
 *   title: string,
 *   author: string,
 *   position: number,
 *   length: number,
 *   isStream?: boolean,
 *   paused?: boolean,
 *   volume?: number,
 *   loop?: string,
 *   requester?: string,
 * }} info
 * @returns {Buffer}
 */
function renderNowPlayingCard(info) {
  const title = escXml(info.title.length > 36 ? info.title.slice(0, 35) + '…' : info.title);
  const author = escXml(info.author.length > 40 ? info.author.slice(0, 39) + '…' : info.author);
  const requester = escXml(info.requester || 'Unknown');
  const status = info.paused ? 'PAUSED' : info.isStream ? 'LIVE STREAM' : 'NOW PLAYING';
  const statusColor = info.paused ? '#F59E0B' : info.isStream ? '#EF4444' : '#22C55E';

  const ratio =
    info.isStream || !info.length ? 1 : Math.max(0.03, Math.min(1, info.position / info.length));
  const barWidth = Math.round(580 * ratio);
  const timeLeft = info.isStream ? 'LIVE' : formatMs(info.position);
  const timeRight = info.isStream ? '∞' : formatMs(info.length);

  const svg = `
<svg width="820" height="230" viewBox="0 0 820 230" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="#0B0F1A"/>
      <stop offset="55%" stop-color="#131A2E"/>
      <stop offset="100%" stop-color="#1D1636"/>
    </linearGradient>
    <linearGradient id="bar" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#6366F1"/>
      <stop offset="100%" stop-color="#EC4899"/>
    </linearGradient>
  </defs>

  <rect width="820" height="230" rx="22" fill="url(#bg)"/>
  <rect x="1.5" y="1.5" width="817" height="227" rx="21" fill="none" stroke="rgba(255,255,255,0.10)" stroke-width="2"/>

  <!-- Left Vinyl / Accent Tile -->
  <rect x="26" y="28" width="150" height="174" rx="18" fill="rgba(255,255,255,0.05)" stroke="rgba(255,255,255,0.08)"/>
  <circle cx="101" cy="115" r="50" fill="#090D16" stroke="#6366F1" stroke-width="4"/>
  <circle cx="101" cy="115" r="22" fill="#1E293B"/>
  <circle cx="101" cy="115" r="7" fill="#EC4899"/>

  <!-- Status Badge -->
  <rect x="200" y="28" width="132" height="26" rx="13" fill="rgba(255,255,255,0.07)"/>
  <circle cx="216" cy="41" r="5" fill="${statusColor}"/>
  <text x="228" y="45" font-family="Segoe UI, Arial, sans-serif" font-size="12" font-weight="700" fill="#E2E8F0" letter-spacing="1">${status}</text>

  <!-- Loop & Volume Pill -->
  <text x="786" y="45" text-anchor="end" font-family="Segoe UI, Arial, sans-serif" font-size="13" font-weight="600" fill="#94A3B8">VOL ${info.volume ?? 80}%  •  LOOP ${(info.loop || 'none').toUpperCase()}</text>

  <!-- Track Title & Author -->
  <text x="200" y="92" font-family="Segoe UI, Arial, sans-serif" font-size="26" font-weight="700" fill="#F8FAFC">${title}</text>
  <text x="200" y="122" font-family="Segoe UI, Arial, sans-serif" font-size="16" font-weight="500" fill="#94A3B8">by ${author}</text>

  <!-- Progress Bar -->
  <rect x="200" y="154" width="580" height="10" rx="5" fill="rgba(255,255,255,0.10)"/>
  <rect x="200" y="154" width="${barWidth}" height="10" rx="5" fill="url(#bar)"/>
  <circle cx="${200 + barWidth}" cy="159" r="7" fill="#F8FAFC"/>

  <!-- Timestamps & Requester -->
  <text x="200" y="192" font-family="Segoe UI, Arial, sans-serif" font-size="14" font-weight="600" fill="#CBD5E1">${timeLeft}</text>
  <text x="490" y="192" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="13" fill="#64748B">Requested by ${requester}</text>
  <text x="780" y="192" text-anchor="end" font-family="Segoe UI, Arial, sans-serif" font-size="14" font-weight="600" fill="#CBD5E1">${timeRight}</text>
</svg>`;

  const resvg = new Resvg(svg, { fitTo: { mode: 'width', value: 820 } });
  return resvg.render().asPng();
}

function escXml(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function cleanAuthorName(author) {
  return String(author || 'Unknown Artist')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s*-\s*Topic\s*$/i, '')
    .trim();
}

function truncateText(text, maxLength = 45) {
  const value = String(text || 'Unknown');
  if (value.length <= maxLength) return value;
  return `${value.slice(0, Math.max(0, maxLength - 1)).trimEnd()}…`;
}

function safeLinkLabel(text, maxLength = 80) {
  return truncateText(text, maxLength).replace(/[\[\]]/g, '');
}

function artworkUrl(track) {
  const url = track?.thumbnail || track?.artworkUrl;
  if (!url) return null;
  const youtubeId = String(url).match(/(?:vi\/|vi_webp\/)([^/]+)/)?.[1];
  return youtubeId ? `https://i.ytimg.com/vi/${youtubeId}/hqdefault.jpg` : url;
}

let _musicard = null;
async function getMusicard() {
  if (!_musicard) {
    _musicard = await import('musicard');
    try {
      if (typeof _musicard.initializeFonts === 'function') _musicard.initializeFonts();
    } catch {}
  }
  return _musicard;
}

const BANNER_THEMES = {
  melt: { key: 'melt', name: 'Melt', emoji: '🔥', desc: 'Sleek glassmorphic liquid melt aesthetic', int: 0x5865f2 },
  bloom: { key: 'bloom', name: 'Bloom', emoji: '🌸', desc: 'Vibrant neon bloom glowing gradient style', int: 0xec4899 },
  haze: { key: 'haze', name: 'Haze', emoji: '🌫️', desc: 'Soft atmospheric ambient haze visual', int: 0x64748b },
  ease: { key: 'ease', name: 'Ease', emoji: '✨', desc: 'Minimalist smooth elegant layout', int: 0x8b5cf6 },
  drift: { key: 'drift', name: 'Drift', emoji: '🏎️', desc: 'Modern dynamic futuristic drift visual', int: 0x06b6d4 },
  calm: { key: 'calm', name: 'Calm', emoji: '🌌', desc: 'Clean tranquil dark-mode aesthetic', int: 0x10b981 },
};

async function renderMusicardTheme(themeKey, data = {}) {
  const m = await getMusicard();
  const fnMap = {
    melt: m.Melt,
    bloom: m.Bloom,
    haze: m.Haze,
    ease: m.Ease,
    drift: m.Drift,
    calm: m.Calm,
  };
  const fn = fnMap[themeKey] || fnMap.melt;
  return fn({
    trackName: data.title || 'Unknown Track',
    artistName: data.author || 'Unknown Artist',
    albumArt: data.thumbnail || 'https://cdn.discordapp.com/embed/avatars/0.png',
    isExplicit: false,
    timeAdjust: { timeStart: data.timeStart || '0:00', timeEnd: data.timeEnd || '3:30' },
    progressBar: data.progressBar ?? 15,
    volumeBar: data.volumeBar ?? 80,
  });
}

/**
 * Render track banner using Astrix's musicard theme (fallback to SVG blurred banner).
 * @param {any} track
 * @param {{ theme?: string, paused?: boolean, volume?: number, loop?: string, position?: number }} [opts]
 */
async function createTrackBanner(track, opts = {}) {
  const url = artworkUrl(track);
  const themeKey = BANNER_THEMES[opts.theme] ? opts.theme : 'melt';
  const isStream = Boolean(track?.isStream);
  const length = Number(track?.length || 0);
  const position = Math.min(length, Math.max(0, Number(opts.position || 0)));
  const pct = isStream ? 100 : length > 0 ? Math.max(5, Math.min(100, Math.round((position / length) * 100))) : 15;

  try {
    const buf = await renderMusicardTheme(themeKey, {
      title: truncateText(track?.title || 'Unknown Track', 42),
      author: truncateText(cleanAuthorName(track?.author), 45),
      thumbnail: url || 'https://cdn.discordapp.com/embed/avatars/0.png',
      timeStart: isStream ? 'LIVE' : formatMs(position),
      timeEnd: isStream ? '∞' : formatMs(length),
      progressBar: pct,
      volumeBar: Math.round(opts.volume ?? 80),
    });
    if (buf) return buf;
  } catch {
    // Fall back to SVG blurred banner below
  }

  if (!url) return null;

  let dataUri = '';
  try {
    const parsed = new URL(url);
    if (!['http:', 'https:'].includes(parsed.protocol)) return null;
    const res = await fetch(parsed, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (!buf.length || buf.length > 8 * 1024 * 1024) return null;
    const mime = res.headers.get('content-type')?.split(';')[0] || 'image/jpeg';
    dataUri = `data:${mime};base64,${buf.toString('base64')}`;
  } catch {
    return null;
  }

  const title = escXml(truncateText(track?.title || 'Unknown Track', 40));
  const artist = escXml(truncateText(cleanAuthorName(track?.author), 52));
  const requester = escXml(truncateText(track?.requester?.username || track?.requester?.displayName || 'Listener', 32));

  const svg = `<svg width="1000" height="250" viewBox="0 0 1000 250" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <filter id="blurBg" x="-10%" y="-10%" width="120%" height="120%">
      <feGaussianBlur stdDeviation="12"/>
    </filter>
    <linearGradient id="shade" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="#23252B" stop-opacity="0.60"/>
      <stop offset="64%" stop-color="#23252B" stop-opacity="0.68"/>
      <stop offset="100%" stop-color="#23252B" stop-opacity="0.78"/>
    </linearGradient>
    <clipPath id="cardClip"><rect width="1000" height="250" rx="16"/></clipPath>
  </defs>
  <g clip-path="url(#cardClip)">
    <rect width="1000" height="250" fill="#313338"/>
    <image href="${dataUri}" x="-20" y="-45" width="1040" height="340" preserveAspectRatio="xMidYMid slice" filter="url(#blurBg)" opacity="0.85"/>
    <rect width="1000" height="250" fill="url(#shade)"/>
    <text x="48" y="82" font-family="Segoe UI, Arial, sans-serif" font-size="40" font-weight="700" fill="#F2F3F5">${title}</text>
    <text x="48" y="132" font-family="Segoe UI, Arial, sans-serif" font-size="24" font-weight="500" fill="#F2F3F5" fill-opacity="0.86">${artist}</text>
    <text x="48" y="186" font-family="Segoe UI, Arial, sans-serif" font-size="18" font-weight="500" fill="#F2F3F5" fill-opacity="0.58">Requested by ${requester}</text>
    <rect x="48" y="209" width="150" height="2.5" rx="1.25" fill="#F2F3F5" fill-opacity="0.40"/>
  </g>
</svg>`;

  const resvg = new Resvg(svg, { fitTo: { mode: 'width', value: 1000 } });
  return resvg.render().asPng();
}

module.exports = {
  BANNER_THEMES,
  renderMusicardTheme,
  formatMs,
  renderNowPlayingCard,
  createTrackBanner,
  cleanAuthorName,
  safeLinkLabel,
  artworkUrl,
};

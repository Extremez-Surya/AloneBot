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

const { renderCustomCard } = require('./customCards.js');
const { renderYoutubeCard } = require('./youtubeCards.js');
const { renderSpotifyCard } = require('./spotifyCards.js');

const THEME_CATEGORIES = {
  vinay: { key: 'vinay', name: 'Made by Vinay', emoji: '✨', desc: 'Custom translucent landscape & Full HD cards' },
  spotify: { key: 'spotify', name: 'Spotify', emoji: '🟢', desc: 'Spotify-themed Now Playing UI cards' },
  youtube: { key: 'youtube', name: 'YouTube Music', emoji: '🔴', desc: 'YouTube Music themed Now Playing UI cards' },
};

const BANNER_THEMES = {
  // Made by Vinay — Ranked #1 to #25
  liquid_glass: { key: 'liquid_glass', category: 'vinay', name: 'Liquid Glass (by Astrix)', emoji: '🌊', desc: 'Apple-style frosted translucent glass app card', int: 0xe11d48, custom: true },
  hd_stage: { key: 'hd_stage', category: 'vinay', name: 'HD Stage (by Astrix)', emoji: '🎭', desc: '1920x1080 Apple TV style split cover stage', int: 0xa855f7, custom: true },
  split_deck: { key: 'split_deck', category: 'vinay', name: 'Split Deck (by Astrix)', emoji: '🎧', desc: 'Panoramic split cover with frosted right sheet', int: 0x8b5cf6, custom: true },
  orbit_player: { key: 'orbit_player', category: 'vinay', name: 'Orbit Player (by Astrix)', emoji: '🌀', desc: 'Circular progress ring wrapped around cover art', int: 0x8b5cf6, custom: true },
  float_deck: { key: 'float_deck', category: 'vinay', name: 'Float Deck (by Astrix)', emoji: '🪄', desc: 'Elevated cover overlapping a frosted glass sheet', int: 0x06b6d4, custom: true },
  hud_strip: { key: 'hud_strip', category: 'vinay', name: 'HUD Strip (by Astrix)', emoji: '🖥️', desc: 'Clean translucent desktop mini-player overlay', int: 0x3b82f6, custom: true },
  hd_aurora: { key: 'hd_aurora', category: 'vinay', name: 'HD Aurora (by Astrix)', emoji: '🌌', desc: '1920x1080 frosted aurora glass player stage', int: 0x38bdf8, custom: true },
  hd_cinema: { key: 'hd_cinema', category: 'vinay', name: 'HD Cinema (by Astrix)', emoji: '📽️', desc: '1920x1080 full-bleed widescreen hero canvas', int: 0xef4444, custom: true },
  frame_glow: { key: 'frame_glow', category: 'vinay', name: 'Frame Glow (by Astrix)', emoji: '🔲', desc: 'Thin gradient outer frame around frosted card', int: 0x38bdf8, custom: true },
  pill_dock: { key: 'pill_dock', category: 'vinay', name: 'Pill Dock (by Astrix)', emoji: '💊', desc: 'Translucent ultra-wide pill bar with dynamic cover', int: 0x10b981, custom: true },
  tile_grid: { key: 'tile_grid', category: 'vinay', name: 'Tile Grid (by Astrix)', emoji: '🧩', desc: 'Modern bento 2-tile translucent app card', int: 0x6366f1, custom: true },
  prism_card: { key: 'prism_card', category: 'vinay', name: 'Prism Card (by Astrix)', emoji: '🔮', desc: 'Soft diagonal prism gradient with right cover', int: 0xec4899, custom: true },
  vinyl_duo: { key: 'vinyl_duo', category: 'vinay', name: 'Vinyl Duo (by Astrix)', emoji: '🎵', desc: 'Right-side sleeve with vinyl disc peeking left', int: 0x6366f1, custom: true },
  vinyl_bar: { key: 'vinyl_bar', category: 'vinay', name: 'Vinyl Bar (by Astrix)', emoji: '💿', desc: 'Panoramic vinyl card with peeking grooved disc', int: 0xa855f7, custom: true },
  studio_deck: { key: 'studio_deck', category: 'vinay', name: 'Studio Deck (by Astrix)', emoji: '🎚️', desc: 'Pro audio console layout with status badges', int: 0x0ea5e9, custom: true },
  cinema_wide: { key: 'cinema_wide', category: 'vinay', name: 'Cinema Wide (by Astrix)', emoji: '🎬', desc: 'Panoramic hero banner with smooth cover fade', int: 0xea580c, custom: true },
  cover_band: { key: 'cover_band', category: 'vinay', name: 'Cover Band (by Astrix)', emoji: '🖼️', desc: 'Wide masked artwork ribbon with bold left type', int: 0xf43f5e, custom: true },
  horizon_glow: { key: 'horizon_glow', category: 'vinay', name: 'Horizon Glow (by Astrix)', emoji: '🌅', desc: 'Ambient glow panorama with watermark title', int: 0xf59e0b, custom: true },
  poster_strip: { key: 'poster_strip', category: 'vinay', name: 'Poster Strip (by Astrix)', emoji: '📰', desc: 'Editorial translucent panorama with right art', int: 0xec4899, custom: true },
  mono_glass: { key: 'mono_glass', category: 'vinay', name: 'Mono Glass (by Astrix)', emoji: '🖤', desc: 'Minimal editorial serif card with right cover', int: 0x94a3b8, custom: true },
  capsule_deck: { key: 'capsule_deck', category: 'vinay', name: 'Capsule Deck (by Astrix)', emoji: '🧪', desc: 'Double-rounded capsule bar with frosted pill', int: 0x10b981, custom: true },
  corner_art: { key: 'corner_art', category: 'vinay', name: 'Corner Art (by Astrix)', emoji: '⭕', desc: 'Minimal bar with circular cover on the right', int: 0xf97316, custom: true },
  ribbon_bar: { key: 'ribbon_bar', category: 'vinay', name: 'Ribbon Bar (by Astrix)', emoji: '🎀', desc: 'Sleek diagonal-accent translucent banner strip', int: 0x14b8a6, custom: true },
  island_bar: { key: 'island_bar', category: 'vinay', name: 'Island Bar (by Astrix)', emoji: '🏝️', desc: 'Ultra-sleek Dynamic Island centered pill bar', int: 0x38bdf8, custom: true },
  horizon_bar: { key: 'horizon_bar', category: 'vinay', name: 'Horizon Bar (by Astrix)', emoji: '➖', desc: 'Minimal bar with edge-to-edge bottom ribbon', int: 0xf59e0b, custom: true },
  // Spotify Themed UI Cards (25)
  spotify_bar: { key: 'spotify_bar', category: 'spotify', name: 'Spotify Bar (by Astrix)', emoji: '🟢', desc: 'Clean Spotify Now Playing wide bar with green accent', int: 0x1db954, custom: true },
  spotify_card: { key: 'spotify_card', category: 'spotify', name: 'Spotify Card (by Astrix)', emoji: '🎧', desc: 'Spotify desktop hero card with dynamic ambient fade', int: 0x1db954, custom: true },
  spotify_mini: { key: 'spotify_mini', category: 'spotify', name: 'Spotify Mini (by Astrix)', emoji: '💚', desc: 'Sleek Spotify mini-player pill with green play button', int: 0x1db954, custom: true },
  sp_now_card: { key: 'sp_now_card', category: 'spotify', name: 'SP Now Card', emoji: '🟢', desc: 'Dynamic gradient Spotify Now Playing card', int: 0x1db954, sp: true },
  sp_queue_peek: { key: 'sp_queue_peek', category: 'spotify', name: 'SP Queue Peek', emoji: '📋', desc: 'Spotify player with compact Up Next queue', int: 0x1db954, sp: true },
  sp_album_header: { key: 'sp_album_header', category: 'spotify', name: 'SP Album Header', emoji: '💿', desc: 'Spotify album view header with play button', int: 0x1db954, sp: true },
  sp_album_wide: { key: 'sp_album_wide', category: 'spotify', name: 'SP Album Wide', emoji: '🖼️', desc: 'Edge-to-edge split fade album banner', int: 0x1db954, sp: true },
  sp_artist_pick: { key: 'sp_artist_pick', category: 'spotify', name: 'SP Artist Pick', emoji: '🎤', desc: 'Circular artist art with green badge', int: 0x1db954, sp: true },
  sp_canvas_glow: { key: 'sp_canvas_glow', category: 'spotify', name: 'SP Canvas Glow', emoji: '🌌', desc: 'Blurred Spotify Canvas ambient card', int: 0x1db954, sp: true },
  sp_capsule: { key: 'sp_capsule', category: 'spotify', name: 'SP Capsule', emoji: '💊', desc: 'Green-rimmed rounded Spotify pill bar', int: 0x1db954, sp: true },
  sp_cinema: { key: 'sp_cinema', category: 'spotify', name: 'SP Cinema', emoji: '🎬', desc: 'Wide Spotify emerald gradient hero', int: 0x1db954, sp: true },
  sp_connect: { key: 'sp_connect', category: 'spotify', name: 'SP Connect', emoji: '🔊', desc: 'Spotify Connect bar with green bottom strip', int: 0x1db954, sp: true },
  sp_dock_pro: { key: 'sp_dock_pro', category: 'spotify', name: 'SP Dock Pro', emoji: '🖥️', desc: 'Desktop Spotify bottom player dock', int: 0x1db954, sp: true },
  sp_editorial_sp: { key: 'sp_editorial_sp', category: 'spotify', name: 'SP Editorial', emoji: '📰', desc: 'Clean serif editorial Spotify card', int: 0x1db954, sp: true },
  sp_embed_dark: { key: 'sp_embed_dark', category: 'spotify', name: 'SP Embed Dark', emoji: '🎧', desc: 'Spotify dark web embed style card', int: 0x1db954, sp: true },
  sp_frame_green: { key: 'sp_frame_green', category: 'spotify', name: 'SP Frame Green', emoji: '🟩', desc: 'Crisp green outer frame Spotify card', int: 0x1db954, sp: true },
  sp_glass_dark: { key: 'sp_glass_dark', category: 'spotify', name: 'SP Glass Dark', emoji: '🪟', desc: 'Frosted blurred dark Spotify glass card', int: 0x1db954, sp: true },
  sp_jam_bar: { key: 'sp_jam_bar', category: 'spotify', name: 'SP Jam Bar', emoji: '🎉', desc: 'Spotify Jam green badge banner', int: 0x1db954, sp: true },
  sp_lossless: { key: 'sp_lossless', category: 'spotify', name: 'SP Lossless', emoji: '📊', desc: 'Green equalizer waveform with Lossless tag', int: 0x1db954, sp: true },
  sp_minimal_hud: { key: 'sp_minimal_hud', category: 'spotify', name: 'SP Minimal HUD', emoji: '➖', desc: 'Ultra-clean minimal Spotify HUD strip', int: 0x1db954, sp: true },
  sp_now_split: { key: 'sp_now_split', category: 'spotify', name: 'SP Now Split', emoji: '🌓', desc: 'Right-side fade cover with left info', int: 0x1db954, sp: true },
  sp_pill_green: { key: 'sp_pill_green', category: 'spotify', name: 'SP Pill Green', emoji: '🏝️', desc: 'Floating green-rimmed Spotify island pill', int: 0x1db954, sp: true },
  sp_split_glow: { key: 'sp_split_glow', category: 'spotify', name: 'SP Split Glow', emoji: '✨', desc: 'Radial green ambient glow card', int: 0x1db954, sp: true },
  sp_vinyl_green: { key: 'sp_vinyl_green', category: 'spotify', name: 'SP Vinyl Green', emoji: '💿', desc: 'Cover sleeve with green-label vinyl disc', int: 0x1db954, sp: true },
  sp_wrapped: { key: 'sp_wrapped', category: 'spotify', name: 'SP Wrapped', emoji: '🎁', desc: 'Spotify Wrapped emerald hero card', int: 0x1db954, sp: true },
  // YouTube Music Sleek Cards (25)
  yt_now_bar: { key: 'yt_now_bar', category: 'youtube', name: 'YT Now Bar', emoji: '🔴', desc: 'Clean YouTube Music wide bar', int: 0xff0033, yt: true },
  yt_queue: { key: 'yt_queue', category: 'youtube', name: 'YT Queue', emoji: '📋', desc: 'Now Playing deck with Up Next queue list', int: 0xff0033, yt: true },
  yt_player: { key: 'yt_player', category: 'youtube', name: 'YT Player', emoji: '▶️', desc: 'Dynamic gradient YouTube Music player', int: 0xff0033, yt: true },
  yt_hero: { key: 'yt_hero', category: 'youtube', name: 'YT Hero', emoji: '🎬', desc: 'Wide YouTube Music hero banner', int: 0xff0033, yt: true },
  yt_upnext: { key: 'yt_upnext', category: 'youtube', name: 'YT Up Next', emoji: '⏭️', desc: 'Wide bar with sleek Up Next bottom strip', int: 0xff0033, yt: true },
  yt_glass: { key: 'yt_glass', category: 'youtube', name: 'YT Glass', emoji: '🪟', desc: 'Frosted dark YT Music glass card', int: 0xff0033, yt: true },
  yt_split: { key: 'yt_split', category: 'youtube', name: 'YT Split', emoji: '🎧', desc: 'Seamless cover fade into YT dark', int: 0xff0033, yt: true },
  yt_studio: { key: 'yt_studio', category: 'youtube', name: 'YT Studio', emoji: '📊', desc: 'YouTube Music red waveform strip', int: 0xff0033, yt: true },
  yt_vinyl: { key: 'yt_vinyl', category: 'youtube', name: 'YT Vinyl', emoji: '💿', desc: 'Cover sleeve with peeking red-label vinyl', int: 0xff0033, yt: true },
  yt_orbit: { key: 'yt_orbit', category: 'youtube', name: 'YT Orbit', emoji: '🌀', desc: 'Circular art inside red progress ring', int: 0xff0033, yt: true },
  yt_cinema: { key: 'yt_cinema', category: 'youtube', name: 'YT Cinema', emoji: '📽️', desc: 'Full-bleed blurred YouTube canvas', int: 0xff0033, yt: true },
  yt_dock: { key: 'yt_dock', category: 'youtube', name: 'YT Dock', emoji: '🖥️', desc: 'Desktop app bottom player dock', int: 0xff0033, yt: true },
  yt_lyrics: { key: 'yt_lyrics', category: 'youtube', name: 'YT Lyrics', emoji: '🎤', desc: 'Centered synced lyrics glow card', int: 0xff0033, yt: true },
  yt_radio: { key: 'yt_radio', category: 'youtube', name: 'YT Radio', emoji: '📻', desc: 'Radio pulse rings around cover art', int: 0xff0033, yt: true },
  yt_bento: { key: 'yt_bento', category: 'youtube', name: 'YT Bento', emoji: '🧩', desc: 'Modern 2-tile bento dark layout', int: 0xff0033, yt: true },
  yt_wave_pro: { key: 'yt_wave_pro', category: 'youtube', name: 'YT Wave Pro', emoji: '〰️', desc: 'Tall waveform visualizer with cover wash', int: 0xff0033, yt: true },
  yt_spotlight: { key: 'yt_spotlight', category: 'youtube', name: 'YT Spotlight', emoji: '✨', desc: 'Centered cover with red ambient glow', int: 0xff0033, yt: true },
  yt_ribbon: { key: 'yt_ribbon', category: 'youtube', name: 'YT Ribbon', emoji: '🎀', desc: 'Angled cover edge with red ribbon slash', int: 0xff0033, yt: true },
  yt_neon: { key: 'yt_neon', category: 'youtube', name: 'YT Neon', emoji: '⚡', desc: 'Pure OLED black with glowing red bar', int: 0xff0033, yt: true },
  yt_duo: { key: 'yt_duo', category: 'youtube', name: 'YT Duo', emoji: '🌓', desc: 'Right-side fade cover with left info', int: 0xff0033, yt: true },
  yt_frame: { key: 'yt_frame', category: 'youtube', name: 'YT Frame', emoji: '🖼️', desc: 'Crisp red hairline outer frame', int: 0xff0033, yt: true },
  yt_mini: { key: 'yt_mini', category: 'youtube', name: 'YT Mini', emoji: '🎵', desc: 'Compact YouTube Music pill bar', int: 0xff0033, yt: true },
  yt_capsule: { key: 'yt_capsule', category: 'youtube', name: 'YT Capsule', emoji: '💊', desc: 'Red-rimmed rounded YT capsule bar', int: 0xff0033, yt: true },
  yt_horizon: { key: 'yt_horizon', category: 'youtube', name: 'YT Horizon', emoji: '➖', desc: 'Minimal bar with bottom red ribbon', int: 0xff0033, yt: true },
  yt_island: { key: 'yt_island', category: 'youtube', name: 'YT Island', emoji: '🏝️', desc: 'Floating Dynamic Island style YT pill', int: 0xff0033, yt: true },
};

async function renderMusicardTheme(themeKey, data = {}) {
  if (BANNER_THEMES[themeKey]?.yt) {
    return renderYoutubeCard(themeKey, data);
  }
  if (BANNER_THEMES[themeKey]?.sp) {
    return renderSpotifyCard(themeKey, data);
  }
  if (BANNER_THEMES[themeKey]?.custom) {
    return renderCustomCard(themeKey, data);
  }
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
  const origLog = console.log;
  console.log = () => {};
  try {
    return await fn({
      trackName: data.title || 'Unknown Track',
      artistName: data.author || 'Unknown Artist',
      albumArt: data.thumbnail || 'https://cdn.discordapp.com/embed/avatars/0.png',
      isExplicit: false,
      timeAdjust: { timeStart: data.timeStart || '0:00', timeEnd: data.timeEnd || '3:30' },
      progressBar: data.progressBar ?? 15,
      volumeBar: data.volumeBar ?? 80,
    });
  } finally {
    console.log = origLog;
  }
}

/**
 * Render track banner using Astrix's musicard theme (fallback to SVG blurred banner).
 * @param {any} track
 * @param {{ theme?: string, paused?: boolean, volume?: number, loop?: string, position?: number }} [opts]
 */
async function createTrackBanner(track, opts = {}) {
  const url = artworkUrl(track);
  const themeKey = BANNER_THEMES[opts.theme] ? opts.theme : 'liquid_glass';
  const isStream = Boolean(track?.isStream);
  const length = Number(track?.length || 0);
  const position = Math.min(length, Math.max(0, Number(opts.position || 0)));
  const pct = isStream ? 100 : length > 0 ? Math.max(5, Math.min(100, Math.round((position / length) * 100))) : 15;

  try {
    const liveQueue = Array.isArray(opts.queue)
      ? opts.queue.slice(0, 3).map((t) => ({
          title: truncateText(t?.title || 'Unknown Track', 28),
          author: truncateText(cleanAuthorName(t?.author), 24),
          duration: t?.isStream ? 'LIVE' : formatMs(t?.length || 0),
        }))
      : [];

    const buf = await renderMusicardTheme(themeKey, {
      title: truncateText(track?.title || 'Unknown Track', 42),
      author: truncateText(cleanAuthorName(track?.author), 45),
      thumbnail: url || 'https://cdn.discordapp.com/embed/avatars/0.png',
      requester: track?.requester?.username || track?.requester?.displayName || 'Listener',
      timeStart: isStream ? 'LIVE' : formatMs(position),
      timeEnd: isStream ? '∞' : formatMs(length),
      progressBar: pct,
      volumeBar: Math.round(opts.volume ?? 80),
      loop: opts.loop || 'off',
      queue: liveQueue,
      nextTitle: liveQueue[0]?.title || null,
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
  THEME_CATEGORIES,
  BANNER_THEMES,
  renderMusicardTheme,
  formatMs,
  renderNowPlayingCard,
  createTrackBanner,
  cleanAuthorName,
  safeLinkLabel,
  artworkUrl,
};

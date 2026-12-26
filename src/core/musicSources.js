const { StringSelectMenuBuilder } = require('discord.js');
const deezerApi = require('./deezerApi.js');
const metaApi = require('./metaApi.js');

/**
 * Complete unified music sources registry (all MuseHeart providers + native sources).
 */
const MUSIC_SOURCES = {
  // === Searchable / Catalog Sources (12) ===
  deezer: {
    key: 'deezer',
    name: 'Deezer',
    emoji: '🟣',
    prefix: 'dzsearch:',
    desc: 'High-quality 320kbps global catalog',
    themeCat: 'vinay',
    urlOnly: false,
  },
  jiosaavn: {
    key: 'jiosaavn',
    name: 'JioSaavn',
    emoji: '🟠',
    prefix: 'jssearch:',
    desc: 'Best for Hindi, Bollywood & Punjabi tracks',
    themeCat: 'vinay',
    urlOnly: false,
  },
  soundcloud: {
    key: 'soundcloud',
    name: 'SoundCloud',
    emoji: '🔶',
    prefix: 'scsearch:',
    desc: 'Native Lavalink source — remixes & lo-fi',
    themeCat: 'vinay',
    urlOnly: false,
  },
  spotify: {
    key: 'spotify',
    name: 'Spotify',
    emoji: '🟢',
    prefix: 'spsearch:',
    desc: 'Spotify catalog, playlists & green UI cards',
    themeCat: 'spotify',
    urlOnly: false,
  },
  apple: {
    key: 'apple',
    name: 'Apple Music',
    emoji: '🍎',
    prefix: 'amsearch:',
    desc: 'Apple Music catalog & metadata',
    themeCat: 'vinay',
    urlOnly: false,
  },
  youtube: {
    key: 'youtube',
    name: 'YouTube Music',
    emoji: '🔴',
    prefix: 'ytmsearch:',
    desc: 'YouTube Music search & red UI cards',
    themeCat: 'youtube',
    urlOnly: false,
  },
  youtube_std: {
    key: 'youtube_std',
    name: 'YouTube',
    emoji: '▶️',
    prefix: 'ytsearch:',
    desc: 'Standard YouTube video search & red UI cards',
    themeCat: 'youtube',
    urlOnly: false,
  },
  tidal: {
    key: 'tidal',
    name: 'Tidal',
    emoji: '🌊',
    prefix: 'tdsearch:',
    desc: 'Hi-Fi catalog metadata',
    themeCat: 'vinay',
    urlOnly: false,
  },
  bandcamp: {
    key: 'bandcamp',
    name: 'Bandcamp',
    emoji: '🎸',
    prefix: 'bcsearch:',
    desc: 'Indie, underground & instrumental music',
    themeCat: 'vinay',
    urlOnly: false,
  },
  yandex: {
    key: 'yandex',
    name: 'Yandex Music',
    emoji: '🟡',
    prefix: 'ymsearch:',
    desc: 'Global & CIS music catalog',
    themeCat: 'vinay',
    urlOnly: false,
  },
  qobuz: {
    key: 'qobuz',
    name: 'Qobuz',
    emoji: '💎',
    prefix: 'qbsearch:',
    desc: 'Studio-quality metadata catalog',
    themeCat: 'vinay',
    urlOnly: false,
  },
  flowerytts: {
    key: 'flowerytts',
    name: 'Flowery TTS',
    emoji: '🗣️',
    prefix: 'ftts:',
    desc: 'Text-to-speech voice playback',
    themeCat: 'vinay',
    urlOnly: false,
  },

  // === Native / Direct URL & Stream Sources (8) ===
  http: {
    key: 'http',
    name: 'HTTP / Radio Stream',
    emoji: '🌐',
    prefix: '',
    desc: 'Direct MP3/OGG/AAC/M3U8/Icecast stream URL',
    themeCat: 'vinay',
    urlOnly: true,
  },
  twitch: {
    key: 'twitch',
    name: 'Twitch Live',
    emoji: '💜',
    prefix: '',
    desc: 'Twitch live stream URL',
    themeCat: 'vinay',
    urlOnly: true,
  },
  vimeo: {
    key: 'vimeo',
    name: 'Vimeo',
    emoji: '🎞️',
    prefix: '',
    desc: 'Vimeo audio/video URL',
    themeCat: 'vinay',
    urlOnly: true,
  },
  tiktok: {
    key: 'tiktok',
    name: 'TikTok',
    emoji: '🎵',
    prefix: '',
    desc: 'TikTok video/sound URL',
    themeCat: 'vinay',
    urlOnly: true,
  },
  mixcloud: {
    key: 'mixcloud',
    name: 'Mixcloud',
    emoji: '🎚️',
    prefix: '',
    desc: 'DJ sets, podcasts & radio mixes URL',
    themeCat: 'vinay',
    urlOnly: true,
  },
  reddit: {
    key: 'reddit',
    name: 'Reddit',
    emoji: '👽',
    prefix: '',
    desc: 'Reddit audio/video post URL',
    themeCat: 'vinay',
    urlOnly: true,
  },
  ocremix: {
    key: 'ocremix',
    name: 'OC ReMix',
    emoji: '🎮',
    prefix: '',
    desc: 'Video game music remixes URL',
    themeCat: 'vinay',
    urlOnly: true,
  },
  soundgasm: {
    key: 'soundgasm',
    name: 'Soundgasm',
    emoji: '🔊',
    prefix: '',
    desc: 'Direct Soundgasm audio URL',
    themeCat: 'vinay',
    urlOnly: true,
  },
};

const SOURCE_LIST = Object.values(MUSIC_SOURCES);
const SEARCH_SOURCE_LIST = SOURCE_LIST.filter((s) => !s.urlOnly);
const NATIVE_SOURCE_NAMES = new Set([
  'http',
  'youtube',
  'soundcloud',
  'tts',
  'reddit',
  'ocremix',
  'tiktok',
  'mixcloud',
  'soundgasm',
  'flowerytts',
  'vimeo',
  'twitch',
  'bandcamp',
  'local',
]);

// Only real searchable music services appear in the picker UI (no TikTok/Reddit/Soundgasm clutter!)
const REAL_SEARCH_SOURCES = SOURCE_LIST.filter((s) => !s.urlOnly && s.key !== 'flowerytts');

// Quick-pick top 5 button sources (single clean row — MuseHeart style)
const QUICK_BUTTON_SOURCES = ['bandcamp', 'deezer', 'soundcloud', 'spotify', 'youtube'];

/**
 * Detect music source key from a direct URL (supports all MuseHeart native + catalog domains).
 * @param {string} url
 * @returns {string | null}
 */
function detectSourceFromUrl(url) {
  const s = String(url || '').toLowerCase();
  if (!/^https?:\/\//i.test(s)) return null;
  if (s.includes('spotify.com') || s.includes('spotify.link')) return 'spotify';
  if (s.includes('music.youtube.com')) return 'youtube';
  if (s.includes('youtube.com') || s.includes('youtu.be')) return 'youtube_std';
  if (s.includes('soundcloud.com')) return 'soundcloud';
  if (s.includes('deezer.com')) return 'deezer';
  if (s.includes('music.apple.com')) return 'apple';
  if (s.includes('jiosaavn.com') || s.includes('saavn.com')) return 'jiosaavn';
  if (s.includes('tidal.com')) return 'tidal';
  if (s.includes('yandex.')) return 'yandex';
  if (s.includes('qobuz.com')) return 'qobuz';
  if (s.includes('bandcamp.com')) return 'bandcamp';
  if (s.includes('twitch.tv')) return 'twitch';
  if (s.includes('vimeo.com')) return 'vimeo';
  if (s.includes('tiktok.com')) return 'tiktok';
  if (s.includes('mixcloud.com')) return 'mixcloud';
  if (s.includes('reddit.com') || s.includes('redd.it')) return 'reddit';
  if (s.includes('ocremix.org')) return 'ocremix';
  if (s.includes('soundgasm.net')) return 'soundgasm';
  return 'http';
}

/**
 * Build a Discord StringSelectMenu containing only real searchable music services.
 * @param {string} customId
 * @param {string | null} [currentKey]
 * @param {string} [placeholder]
 */
function buildSourceSelectMenu(customId, currentKey = null, placeholder = 'Choose a music source...') {
  return new StringSelectMenuBuilder()
    .setCustomId(customId)
    .setPlaceholder(placeholder)
    .setMinValues(1)
    .setMaxValues(1)
    .addOptions(
      REAL_SEARCH_SOURCES.map((src) => ({
        label: src.name,
        value: src.key,
        description: src.desc,
        emoji: src.emoji,
        default: Boolean(currentKey && src.key === currentKey),
      }))
    );
}

/**
 * Search using the preferred source prefix first, then gracefully fall back
 * to healthy playable sources (plus direct public Deezer API) if empty/failed.
 * @param {any} music
 * @param {string} query
 * @param {string} sourceKey
 * @param {any} requester
 */
async function searchWithSource(music, query, sourceKey, requester) {
  const isUrl = /^https?:\/\//i.test(query);
  if (isUrl) {
    const res = await music.search(query, { requester }).catch(() => null);
    if (res?.tracks?.length) {
      return { res, usedSource: sourceKey || detectSourceFromUrl(query) || 'deezer', fellBack: false };
    }
    if (deezerApi.DEEZER_URL_RE.test(query)) {
      const dz = await deezerApi.resolveUrl(query).catch(() => null);
      if (dz?.tracks?.length) {
        const resolved = [];
        for (const item of dz.tracks.slice(0, 25)) {
          let found = null;
          for (const src of ['dzsearch:', 'jssearch:', 'scsearch:']) {
            const r = await music.search(`${item.title} ${item.author}`, { requester, source: src }).catch(() => null);
            if (r?.tracks?.[0]) { found = r.tracks[0]; break; }
          }
          if (found) resolved.push(found);
        }
        if (resolved.length) {
          return {
            res: { type: dz.type === 'PLAYLIST' ? 'PLAYLIST' : 'TRACK', playlistName: dz.name, tracks: resolved },
            usedSource: 'deezer',
            fellBack: true,
          };
        }
      }
    }

    // Cross-platform mirror via Odesli / Song.link (Spotify, Apple, Tidal, Qobuz, Amazon, YT → HD Deezer/JioSaavn/SC)
    const sl = await metaApi.resolveSongLink(query).catch(() => null);
    if (sl) {
      for (const mirrorUrl of [sl.deezerUrl, sl.soundcloudUrl].filter(Boolean)) {
        const mr = await music.search(mirrorUrl, { requester }).catch(() => null);
        if (mr?.tracks?.length) {
          return { res: mr, usedSource: mirrorUrl.includes('deezer') ? 'deezer' : 'soundcloud', fellBack: true };
        }
      }
      if (sl.title) {
        const mirrorQ = `${sl.title} ${sl.author || ''}`.trim();
        for (const [src, key] of [['dzsearch:', 'deezer'], ['jssearch:', 'jiosaavn'], ['scsearch:', 'soundcloud']]) {
          const mr = await music.search(mirrorQ, { requester, source: src }).catch(() => null);
          if (mr?.tracks?.length) {
            return { res: mr, usedSource: key, fellBack: true };
          }
        }
      }
    }
    return { res: null, usedSource: sourceKey || detectSourceFromUrl(query) || 'deezer', fellBack: false };
  }

  const chosen = MUSIC_SOURCES[sourceKey] || MUSIC_SOURCES.deezer;

  // URL-only sources cannot run text search directly; fall back to HD Indian+Global catalog search
  const fallbackPrefixes = ['jssearch:', 'dzsearch:', 'scsearch:'].filter((p) => p !== chosen.prefix);
  const attempts = chosen.prefix ? [chosen.prefix, ...fallbackPrefixes] : fallbackPrefixes;

  const prefixToKey = {
    'dzsearch:': 'deezer',
    'jssearch:': 'jiosaavn',
    'scsearch:': 'soundcloud',
  };
  for (let i = 0; i < attempts.length; i++) {
    const prefix = attempts[i];
    const res = await music.search(query, { requester, source: prefix }).catch((err) => {
      console.warn(`[MusicSearch] ${prefix}${query} failed:`, err?.message || err);
      return null;
    });
    if (res?.tracks?.length) {
      const fellBack = !chosen.prefix || i > 0;
      const usedSource = fellBack ? prefixToKey[prefix] || chosen.key : chosen.key;
      return { res, usedSource, fellBack };
    }
  }

  // Cross-node fallback: if active node returned empty, try every other connected Lavalink node directly
  const nodes = [...(music.shoukaku?.nodes?.values?.() || [])].filter((n) => n.state === 1);
  for (const node of nodes) {
    for (const prefix of ['jssearch:', 'dzsearch:', 'scsearch:']) {
      const res = await music.search(query, { requester, source: prefix, nodeName: node.name }).catch(() => null);
      if (res?.tracks?.length) {
        return { res, usedSource: prefixToKey[prefix] || 'jiosaavn', fellBack: true };
      }
    }
  }

  // Final MuseHeart-style fallback: direct public api.deezer.com search resolved via HD-first chain
  const dzList = await deezerApi.searchTracks(query, 3).catch(() => []);
  if (dzList.length) {
    const q = `${dzList[0].title} ${dzList[0].author}`;
    for (const [src, key] of [['dzsearch:', 'deezer'], ['jssearch:', 'jiosaavn'], ['scsearch:', 'soundcloud']]) {
      const r = await music.search(q, { requester, source: src }).catch(() => null);
      if (r?.tracks?.length) {
        return { res: r, usedSource: key, fellBack: true };
      }
    }
  }

  return { res: null, usedSource: chosen.key, fellBack: false };
}

/**
 * Pick a theme key for a track:
 * - If the guild permanently locked a theme in /music config theme, ALWAYS return that theme.
 * - Otherwise, pick a RANDOM card from the category matching the active source
 *   (youtube/youtube_std → 25 YT cards, spotify → 25 Spotify cards, others → 25 Vinay cards),
 *   avoiding repeating the previous track's card when multiple options exist.
 */
function pickThemeForSource(sourceKey, settings, bannerThemes, lastThemeKey = null) {
  if (settings?.theme_locked && settings?.banner_theme && bannerThemes[settings.banner_theme]) {
    return settings.banner_theme;
  }

  const src = MUSIC_SOURCES[sourceKey];
  const targetCat = src?.themeCat || 'vinay';
  let pool = Object.values(bannerThemes).filter((t) => t.category === targetCat);
  if (!pool.length) {
    pool = Object.values(bannerThemes).filter((t) => t.category === 'vinay');
  }
  if (!pool.length) {
    return settings?.banner_theme && bannerThemes[settings.banner_theme]
      ? settings.banner_theme
      : 'liquid_glass';
  }

  const filtered = pool.length > 1 && lastThemeKey ? pool.filter((t) => t.key !== lastThemeKey) : pool;
  const pick = filtered[Math.floor(Math.random() * filtered.length)] || pool[0];
  return pick.key;
}

module.exports = {
  MUSIC_SOURCES,
  SOURCE_LIST,
  SEARCH_SOURCE_LIST,
  REAL_SEARCH_SOURCES,
  NATIVE_SOURCE_NAMES,
  QUICK_BUTTON_SOURCES,
  detectSourceFromUrl,
  buildSourceSelectMenu,
  searchWithSource,
  pickThemeForSource,
};

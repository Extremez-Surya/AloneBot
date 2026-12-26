const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ContainerBuilder,
  MediaGalleryBuilder,
  MediaGalleryItemBuilder,
  MessageFlags,
  Routes,
  SectionBuilder,
  SeparatorBuilder,
  SeparatorSpacingSize,
  StringSelectMenuBuilder,
  TextDisplayBuilder,
  AttachmentBuilder,
  PermissionFlagsBits,
} = require('discord.js');
const { Connectors } = require('shoukaku');
const { Kazagumo, Plugins } = require('kazagumo');
const Spotify = require('kazagumo-spotify');
const musicDb = require('./musicDb.js');
const premiumDb = require('./premiumDb.js');
const { MUSIC_SOURCES } = require('./musicSources.js');
const deezerApi = require('./deezerApi.js');
const metaApi = require('./metaApi.js');
const {
  savePlayerSession,
  clearPlayerSession,
  resumeSavedSessions,
} = require('./playerResume.js');
const { syncDjChannel } = require('./djPanel.js');
const {
  BANNER_THEMES,
  formatMs,
  createTrackBanner,
  cleanAuthorName,
  safeLinkLabel,
  artworkUrl,
} = require('./musicCard.js');

const FILTER_PRESETS = {
  off: { label: 'Off', data: {} },
  bassboost: {
    label: 'Bassboost',
    data: {
      equalizer: [
        { band: 0, gain: 0.25 },
        { band: 1, gain: 0.2 },
        { band: 2, gain: 0.15 },
      ],
    },
  },
  nightcore: {
    label: 'Nightcore',
    data: { timescale: { speed: 1.25, pitch: 1.25, rate: 1.0 } },
  },
  vaporwave: {
    label: 'Vaporwave',
    data: { timescale: { speed: 0.85, pitch: 0.85, rate: 1.0 } },
  },
  '8d': {
    label: '8D Audio',
    data: { rotation: { rotationHz: 0.2 } },
  },
  karaoke: {
    label: 'Karaoke',
    data: { karaoke: { level: 1.0, monoLevel: 1.0, filterBand: 220, filterWidth: 100 } },
  },
  lofi: {
    label: 'Lo-Fi',
    data: {
      equalizer: [
        { band: 0, gain: -0.1 },
        { band: 1, gain: 0.15 },
        { band: 10, gain: -0.25 },
        { band: 11, gain: -0.25 },
      ],
      timescale: { speed: 0.94, pitch: 0.95, rate: 1.0 },
    },
  },
  tremolo: {
    label: 'Tremolo',
    data: { tremolo: { frequency: 4.0, depth: 0.6 } },
  },
  vibrato: {
    label: 'Vibrato',
    data: { vibrato: { frequency: 4.0, depth: 0.6 } },
  },
  boost: {
    label: 'Boost',
    data: { equalizer: [{ band: 0, gain: 0.2 }, { band: 1, gain: 0.15 }, { band: 11, gain: 0.15 }, { band: 12, gain: 0.2 }] },
  },
  bright: {
    label: 'Bright',
    data: { equalizer: [{ band: 9, gain: 0.18 }, { band: 10, gain: 0.22 }, { band: 11, gain: 0.2 }, { band: 12, gain: 0.15 }] },
  },
  classical: {
    label: 'Classical',
    data: { equalizer: [{ band: 0, gain: 0.15 }, { band: 5, gain: -0.05 }, { band: 9, gain: 0.15 }, { band: 11, gain: 0.2 }] },
  },
  deepbass: {
    label: 'Deep Bass',
    data: { equalizer: [{ band: 0, gain: 0.35 }, { band: 1, gain: 0.28 }, { band: 2, gain: 0.18 }, { band: 3, gain: 0.08 }] },
  },
  electronic: {
    label: 'Electronic',
    data: { equalizer: [{ band: 0, gain: 0.2 }, { band: 1, gain: 0.15 }, { band: 5, gain: -0.08 }, { band: 10, gain: 0.18 }, { band: 12, gain: 0.22 }] },
  },
  flat: {
    label: 'Flat',
    data: { equalizer: Array.from({ length: 15 }, (_, band) => ({ band, gain: 0 })) },
  },
  gaming: {
    label: 'Gaming',
    data: { equalizer: [{ band: 0, gain: 0.18 }, { band: 2, gain: 0.12 }, { band: 7, gain: 0.14 }, { band: 10, gain: 0.2 }, { band: 12, gain: 0.16 }] },
  },
  hiphop: {
    label: 'Hip-Hop',
    data: { equalizer: [{ band: 0, gain: 0.26 }, { band: 1, gain: 0.2 }, { band: 2, gain: 0.1 }, { band: 9, gain: 0.1 }, { band: 11, gain: 0.14 }] },
  },
  jazz: {
    label: 'Jazz',
    data: { equalizer: [{ band: 0, gain: 0.12 }, { band: 4, gain: 0.08 }, { band: 6, gain: 0.1 }, { band: 10, gain: 0.12 }, { band: 12, gain: 0.08 }] },
  },
  metal: {
    label: 'Metal',
    data: { equalizer: [{ band: 0, gain: 0.22 }, { band: 3, gain: -0.1 }, { band: 6, gain: 0.16 }, { band: 10, gain: 0.22 }, { band: 12, gain: 0.2 }] },
  },
  oldschool: {
    label: 'Old School',
    data: { equalizer: [{ band: 0, gain: 0.1 }, { band: 2, gain: 0.12 }, { band: 5, gain: 0.08 }, { band: 10, gain: -0.12 }, { band: 12, gain: -0.18 }] },
  },
  pop: {
    label: 'Pop',
    data: { equalizer: [{ band: 0, gain: -0.05 }, { band: 3, gain: 0.12 }, { band: 5, gain: 0.18 }, { band: 8, gain: 0.12 }, { band: 11, gain: 0.05 }] },
  },
  reggae: {
    label: 'Reggae',
    data: { equalizer: [{ band: 0, gain: 0.22 }, { band: 1, gain: 0.15 }, { band: 5, gain: -0.05 }, { band: 8, gain: 0.12 }, { band: 11, gain: 0.1 }] },
  },
  rock: {
    label: 'Rock',
    data: { equalizer: [{ band: 0, gain: 0.18 }, { band: 2, gain: 0.08 }, { band: 5, gain: -0.06 }, { band: 9, gain: 0.14 }, { band: 11, gain: 0.2 }] },
  },
  soft: {
    label: 'Soft',
    data: { equalizer: [{ band: 0, gain: -0.08 }, { band: 1, gain: -0.05 }, { band: 10, gain: -0.15 }, { band: 11, gain: -0.2 }] },
  },
  superbass: {
    label: 'Super Bass',
    data: { equalizer: [{ band: 0, gain: 0.45 }, { band: 1, gain: 0.35 }, { band: 2, gain: 0.24 }, { band: 3, gain: 0.12 }] },
  },
  treble: {
    label: 'Treble',
    data: { equalizer: [{ band: 9, gain: 0.2 }, { band: 10, gain: 0.25 }, { band: 11, gain: 0.28 }, { band: 12, gain: 0.22 }] },
  },
  vocals: {
    label: 'Vocals',
    data: { equalizer: [{ band: 1, gain: -0.06 }, { band: 5, gain: 0.18 }, { band: 6, gain: 0.24 }, { band: 7, gain: 0.22 }, { band: 8, gain: 0.14 }] },
  },
  warm: {
    label: 'Warm',
    data: { equalizer: [{ band: 0, gain: 0.12 }, { band: 1, gain: 0.14 }, { band: 2, gain: 0.08 }, { band: 11, gain: -0.1 }, { band: 12, gain: -0.14 }] },
  },
};

/**
 * Parse Lavalink nodes from `client.config.lavalink`.
 * Supports either an array of nodes or a single `{ host, port, password, secure, name }` object.
 * @param {any} cfg
 */
function getLavalinkNodes(cfg) {
  const raw = cfg?.lavalink;
  if (!raw) return [];
  const arr = Array.isArray(raw) ? raw : [raw];
  return arr
    .filter((n) => n && n.host && n.password)
    .map((n, i) => ({
      name: n.name || `AloneNode-${i + 1}`,
      url: n.url || `${n.host}:${n.port || 2333}`,
      auth: n.password,
      secure: Boolean(n.secure),
    }));
}

const LEO_FILTERS = Object.freeze([
  {
    id: 'lofi',
    label: 'Lofi Chill',
    description: 'Warm mellow tone with subtle slowed vibe',
    payload: {
      timescale: { speed: 0.94, pitch: 0.96, rate: 1.0 },
      lowPass: { smoothing: 12.0 },
      equalizer: [
        { band: 0, gain: 0.12 },
        { band: 1, gain: 0.08 },
        { band: 11, gain: -0.1 },
        { band: 12, gain: -0.12 },
      ],
    },
  },
  {
    id: 'bassboost',
    label: 'Bass Boost',
    description: 'Clean punchy low-end without vocal distortion',
    payload: {
      equalizer: [
        { band: 0, gain: 0.22 },
        { band: 1, gain: 0.18 },
        { band: 2, gain: 0.12 },
        { band: 3, gain: 0.05 },
      ],
    },
  },
  {
    id: 'djparty',
    label: 'DJ Party',
    description: 'Club-style punchy bass, crisp highs & energy',
    payload: {
      timescale: { speed: 1.03, pitch: 1.0, rate: 1.0 },
      equalizer: [
        { band: 0, gain: 0.24 },
        { band: 1, gain: 0.16 },
        { band: 10, gain: 0.14 },
        { band: 11, gain: 0.2 },
        { band: 12, gain: 0.18 },
      ],
    },
  },
  {
    id: '8d',
    label: '8D Audio',
    description: 'Smooth 3D spatial rotation around your head',
    payload: { rotation: { rotationHz: 0.15 } },
  },
  {
    id: 'nightcore',
    label: 'Nightcore',
    description: 'Upbeat faster tempo with higher pitch',
    payload: { timescale: { speed: 1.15, pitch: 1.18, rate: 1.0 } },
  },
  {
    id: 'daycore',
    label: 'Daycore',
    description: 'Relaxed slower tempo with deeper pitch',
    payload: { timescale: { speed: 0.88, pitch: 0.88, rate: 1.0 } },
  },
  {
    id: 'slowed',
    label: 'Slowed + Smooth',
    description: 'Dreamy slowed playback with warm smoothing',
    payload: {
      timescale: { speed: 0.86, pitch: 0.92, rate: 1.0 },
      lowPass: { smoothing: 8.0 },
    },
  },
  {
    id: 'vaporwave',
    label: 'Vaporwave',
    description: 'Retro slowed vibe with gentle tremolo',
    payload: {
      timescale: { speed: 0.84, pitch: 0.84, rate: 1.0 },
      tremolo: { depth: 0.25, frequency: 8.0 },
    },
  },
  {
    id: 'vocal',
    label: 'Vocal Boost',
    description: 'Crystal-clear midrange vocal clarity',
    payload: {
      equalizer: [
        { band: 1, gain: -0.05 },
        { band: 5, gain: 0.16 },
        { band: 6, gain: 0.22 },
        { band: 7, gain: 0.2 },
        { band: 8, gain: 0.14 },
      ],
    },
  },
]);

const BANNER_NAME = 'now-playing-banner.png';

const USER_PRO_THEMES = new Set([
  'liquid_glass', 'hd_stage', 'split_deck', 'orbit_player', 'float_deck',
  'spotify_bar', 'spotify_card', 'sp_now_card', 'sp_queue_peek', 'sp_wrapped',
  'yt_now_bar', 'yt_queue', 'yt_player', 'yt_hero', 'yt_ribbon',
]);

function getActiveFilterIds(player) {
  return player?.data?.get('activeFilters') || [];
}

function getActiveFilterLabels(player) {
  const ids = getActiveFilterIds(player);
  return ids.map((id) => LEO_FILTERS.find((f) => f.id === id)?.label).filter(Boolean);
}

async function applyMultiFilters(player, selectedValues = []) {
  if (!selectedValues.length || selectedValues.includes('clear')) {
    player.data?.set('activeFilters', []);
    await player.shoukaku.setFilters({});
    return { ids: [], labels: [] };
  }

  const chosen = LEO_FILTERS.filter((f) => selectedValues.includes(f.id));
  const merged = {};
  const eqMap = new Map();

  for (const f of chosen) {
    if (f.payload.timescale) merged.timescale = { ...f.payload.timescale };
    if (f.payload.rotation) merged.rotation = { ...f.payload.rotation };
    if (f.payload.lowPass) merged.lowPass = { ...f.payload.lowPass };
    if (f.payload.tremolo) merged.tremolo = { ...f.payload.tremolo };
    if (Array.isArray(f.payload.equalizer)) {
      for (const band of f.payload.equalizer) {
        eqMap.set(band.band, Math.max(-0.25, Math.min(1.0, (eqMap.get(band.band) || 0) + band.gain)));
      }
    }
  }
  if (eqMap.size > 0) {
    merged.equalizer = [...eqMap.entries()].map(([band, gain]) => ({ band, gain }));
  }

  const ids = chosen.map((f) => f.id);
  player.data?.set('activeFilters', ids);
  await player.shoukaku.setFilters(merged);
  return { ids, labels: chosen.map((f) => f.label) };
}

async function syncVoiceChannelStatus(client, player, options = {}) {
  const voiceId = player?.voiceId;
  if (!client?.rest || !voiceId) return false;
  const track = options.track || player?.queue?.current;
  const state = options.state || (player?.paused ? 'paused' : 'playing');

  let status = null;
  if (state === 'idle' || !track) {
    status = '🎵 Ready for music';
  } else {
    const title = String(track.title || 'Unknown').replace(/[\r\n\t]+/g, ' ').slice(0, 70);
    const prefix = state === 'paused' ? '⏸️ Paused' : track.isStream ? '🔴 Live' : '🎵 Playing';
    status = `${prefix} · ${title}`.slice(0, 500);
  }

  if (player.data?.get('voiceChannelStatus') === status) return true;
  try {
    const channel = client.channels.cache.get(voiceId);
    // MuseHeart-style Stage Channel auto-announce: update Stage Instance topic if in a Stage channel
    if (channel && channel.type === 13 && typeof channel.setTopic === 'function') {
      const stageTopic = status.slice(0, 120);
      if (channel.stageInstance) {
        await channel.stageInstance.edit({ topic: stageTopic }).catch(() => {});
      }
    }
    await client.rest.put(Routes.channelVoiceStatus(voiceId), { body: { status } });
    player.data?.set('voiceChannelStatus', status);
    return true;
  } catch {
    return false;
  }
}

async function clearVoiceChannelStatus(client, player) {
  const voiceId = player?.voiceId;
  if (!client?.rest || !voiceId) return false;
  try {
    await client.rest.put(Routes.channelVoiceStatus(voiceId), { body: { status: null } });
    player.data?.delete('voiceChannelStatus');
    return true;
  } catch {
    return false;
  }
}

/**
 * Build LEO-style Components V2 Now Playing controller + optional track banner.
 * @param {any} player
 * @param {any} [trackOverride]
 * @param {{ paused?: boolean, bannerBuffer?: Buffer | null, bannerName?: string | null }} [options]
 */
function buildPlayerPayload(player, trackOverride = null, options = {}) {
  const track = trackOverride || player?.queue?.current;
  if (!track) {
    const emptyCard = new ContainerBuilder()
      .setAccentColor(0x6366f1)
      .addTextDisplayComponents(
        new TextDisplayBuilder().setContent('## 🎵 Nothing Playing\nUse `/play <song>` or click **Add Song** to queue a track!')
      );
    return {
      components: [emptyCard],
      flags: MessageFlags.IsComponentsV2,
      files: [],
    };
  }

  const paused = options.paused ?? Boolean(player.paused);
  const title = safeLinkLabel(track.title, 52);
  const uri = track.uri || 'https://discord.com';
  const artist = safeLinkLabel(cleanAuthorName(track.author), 45);
  const requester = track.requester?.id
    ? `[${track.requester.username || 'Listener'}](https://discord.com/users/${track.requester.id})`
    : 'Unknown';
  const activeFilters = getActiveFilterLabels(player);
  const settings = musicDb.getSettings(player.guildId);
  const theme = BANNER_THEMES[settings.banner_theme] || BANNER_THEMES.liquid_glass;
  const loopMode = player.loop || 'none';
  const activeIds = getActiveFilterIds(player);

  const detailsText =
    `**Artist**  [${artist}](${uri})\n` +
    `**Requested by**  ${requester}\n` +
    `**Volume**  ${Math.round(player.volume ?? 80)}%  •  **Duration**  \`${track.isStream ? 'LIVE' : formatMs(track.length)}\`  •  **Queue**  ${player.queue?.size ?? 0} upcoming` +
    (activeFilters.length ? `\n**Filters**  ${activeFilters.join(', ')}` : '');

  const card = new ContainerBuilder().setAccentColor(paused ? 0xf59e0b : theme.int);

  const bannerBuffer = options.bannerBuffer ?? player.data?.get('nowPlayingBanner') ?? null;
  const bannerName = options.bannerName || (bannerBuffer ? BANNER_NAME : null);
  const artwork = artworkUrl(track);

  if (bannerName) {
    card.addMediaGalleryComponents(
      new MediaGalleryBuilder().addItems(
        new MediaGalleryItemBuilder().setURL(`attachment://${bannerName}`).setDescription(`${title} banner`)
      )
    );
  } else if (artwork) {
    const section = new SectionBuilder()
      .addTextDisplayComponents(
        new TextDisplayBuilder().setContent(`## ${paused ? '⏸️ Paused' : '🎵 Now playing'}\n### [${title}](${uri})`),
        new TextDisplayBuilder().setContent(detailsText)
      )
      .setThumbnailAccessory((thumb) => thumb.setURL(artwork));
    card.addSectionComponents(section);
  } else {
    card.addTextDisplayComponents(
      new TextDisplayBuilder().setContent(`## ${paused ? '⏸️ Paused' : '🎵 Now playing'}\n### [${title}](${uri})`),
      new TextDisplayBuilder().setContent(detailsText)
    );
  }

  // Filter multi-select menu
  const filterOptions = [
    {
      label: 'Clear All Filters',
      value: 'clear',
      description: 'Reset and remove all active audio filters',
      emoji: '✖️',
      default: false,
    },
    ...LEO_FILTERS.map((f) => ({
      label: f.label,
      value: f.id,
      description: f.description,
      emoji: '🎛️',
      default: activeIds.includes(f.id),
    })),
  ];

  const filterRow = new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId('nowplaying:filter_select')
      .setPlaceholder(activeIds.length ? `Filters active (${activeIds.length}) — select to update` : 'Select audio filters (multi-select)')
      .setMinValues(1)
      .setMaxValues(filterOptions.length)
      .addOptions(filterOptions)
  );

  // Server Premium unlocks custom deck & themes; User Premium (Pro) unlocks full Pro controls
  const isPremium = Boolean(
    options.isPremium ??
      player.data?.get('isPremium') ??
      premiumDb.hasPremium(player.guildId, track.requester?.id)
  );
  const hasServerPremium = Boolean(
    options.hasServerPremium ??
      player.data?.get('hasServerPremium') ??
      premiumDb.getGuildPremium(player.guildId)
  );

  // Row 1: Core Playback (Free + Premium)
  const playbackRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('nowplaying:prev').setEmoji('⏮️').setLabel('Previous').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('nowplaying:toggle')
      .setEmoji(paused ? '▶️' : '⏸️')
      .setLabel(paused ? 'Resume' : 'Pause')
      .setStyle(paused ? ButtonStyle.Success : ButtonStyle.Primary),
    new ButtonBuilder().setCustomId('nowplaying:skip').setEmoji('⏭️').setLabel('Skip').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('nowplaying:stop').setEmoji('⏹️').setLabel('Stop').setStyle(ButtonStyle.Danger),
    new ButtonBuilder().setCustomId('nowplaying:queue').setEmoji('📜').setLabel('Queue').setStyle(ButtonStyle.Secondary)
  );

  // Server Premium Multi-Row Custom Deck Registry (up to 15 custom buttons across Rows 3, 4 & 5)
  const BTN_REGISTRY = {
    like: { id: 'nowplaying:like', emoji: '💖', label: 'Like', style: ButtonStyle.Secondary },
    pl_add: { id: 'nowplaying:pl_add', emoji: '❤️', label: 'Playlist', style: ButtonStyle.Secondary },
    pl_show: { id: 'nowplaying:pl_show', emoji: '📂', label: 'My Lists', style: ButtonStyle.Secondary },
    lyrics: { id: 'nowplaying:lyrics', emoji: '🎤', label: 'Lyrics', style: ButtonStyle.Secondary },
    modal_add: { id: 'nowplaying:modal_add', emoji: '➕', label: 'Add Song', style: ButtonStyle.Primary },
    grab: { id: 'nowplaying:grab', emoji: '📩', label: 'Grab DM', style: ButtonStyle.Secondary },
    replay: { id: 'nowplaying:replay', emoji: '🔄', label: 'Replay', style: ButtonStyle.Secondary },
    rewind: { id: 'nowplaying:rewind', emoji: '⏪', label: '-15s', style: ButtonStyle.Secondary },
    forward: { id: 'nowplaying:forward', emoji: '⏩', label: '+15s', style: ButtonStyle.Secondary },
    mute: {
      id: 'nowplaying:mute',
      emoji: Math.round(player.volume ?? 80) === 0 ? '🔊' : '🔇',
      label: Math.round(player.volume ?? 80) === 0 ? 'Unmute' : 'Mute',
      style: Math.round(player.volume ?? 80) === 0 ? ButtonStyle.Danger : ButtonStyle.Secondary,
    },
    voldown: { id: 'nowplaying:voldown', emoji: '🔉', label: 'Vol -', style: ButtonStyle.Secondary },
    volup: { id: 'nowplaying:volup', emoji: '🔊', label: 'Vol +', style: ButtonStyle.Secondary },
    shuffle: { id: 'nowplaying:shuffle', emoji: '🔀', label: 'Shuffle', style: ButtonStyle.Secondary },
    queue: { id: 'nowplaying:queue', emoji: '📜', label: 'Queue', style: ButtonStyle.Secondary },
    modal_seek: { id: 'nowplaying:modal_seek', emoji: '⏱️', label: 'Seek', style: ButtonStyle.Secondary },
    loop: { id: 'nowplaying:loop', emoji: '🔁', label: loopMode === 'none' ? 'Loop' : `Loop: ${loopMode}`, style: loopMode === 'none' ? ButtonStyle.Secondary : ButtonStyle.Success },
    autoplay: { id: 'nowplaying:autoplay', emoji: '♾️', label: 'Autoplay', style: settings.autoplay ? ButtonStyle.Success : ButtonStyle.Secondary },
  };
  const usedIds = new Set([
    'nowplaying:prev',
    'nowplaying:toggle',
    'nowplaying:skip',
    'nowplaying:stop',
    'nowplaying:queue',
  ]);
  const buildCustomRow = (keys = []) => {
    const items = [];
    for (const k of Array.isArray(keys) ? keys : []) {
      const b = BTN_REGISTRY[k];
      if (!b || usedIds.has(b.id)) continue;
      usedIds.add(b.id);
      items.push(b);
      if (items.length >= 5) break;
    }
    if (!items.length) return null;
    return new ActionRowBuilder().addComponents(
      ...items.map((b) => new ButtonBuilder().setCustomId(b.id).setEmoji(b.emoji).setLabel(b.label).setStyle(b.style))
    );
  };

  // Compact Row 2 for Free / Normal users
  const freeRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('nowplaying:voldown').setEmoji('🔉').setLabel('Vol -').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('nowplaying:volup').setEmoji('🔊').setLabel('Vol +').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('nowplaying:loop')
      .setEmoji('🔁')
      .setLabel(loopMode === 'none' ? 'Loop' : `Loop: ${loopMode}`)
      .setStyle(loopMode === 'none' ? ButtonStyle.Secondary : ButtonStyle.Success),
    new ButtonBuilder().setCustomId('nowplaying:lyrics').setEmoji('🎤').setLabel('Lyrics').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('nowplaying:modal_add').setEmoji('➕').setLabel('Add Song').setStyle(ButtonStyle.Primary)
  );

  card.addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small).setDivider(true));
  if (!isPremium) {
    // Free User + Free Server: clean 2-row controller (no filters, no custom rows)
    card.addActionRowComponents(playbackRow, freeRow);
  } else {
    // Server Premium gets custom edited deck; User Premium (Pro) gets full 5-row Pro deck
    const deck = hasServerPremium && settings.custom_deck
      ? settings.custom_deck
      : {
          filters: true,
          r3: ['rewind', 'replay', 'forward', 'mute', 'modal_seek'],
          r4: ['loop', 'autoplay', 'voldown', 'volup', 'shuffle'],
          r5: ['like', 'pl_add', 'pl_show', 'lyrics', 'modal_add'],
        };
    const rows = [];
    if (deck.filters !== false) rows.push(filterRow);
    rows.push(playbackRow);
    for (const k of ['r3', 'r4', 'r5']) {
      const r = buildCustomRow(deck[k]);
      if (r) rows.push(r);
    }
    card.addActionRowComponents(...rows.slice(0, 5));
  }

  const payload = {
    components: [card],
    flags: MessageFlags.IsComponentsV2,
    files: /** @type {AttachmentBuilder[]} */ ([]),
  };

  if (bannerBuffer && bannerName) {
    payload.files = [new AttachmentBuilder(bannerBuffer, { name: bannerName })];
  }

  return payload;
}

async function refreshNowPlayingMessage(client, player, options = {}) {
  try {
    const channel = client.channels.cache.get(player.textId);
    const msgId = player.data?.get('npMessageId');
    const track = player.queue?.current;
    if (!channel || !channel.isTextBased() || !msgId || !track) return;
    const msg = await channel.messages.fetch(msgId).catch(() => null);
    if (!msg) return;

    const editOpts = { ...options };
    if (options.reRenderBanner) {
      const settings = musicDb.getSettings(player.guildId);
      const reqId = track.requester?.id;
      const isDev = Boolean(reqId && client.config?.developerIds?.includes(reqId));
      const hasGuildPrem = isDev || Boolean(premiumDb.getGuildPremium(player.guildId));
      const hasUserPrem = isDev || Boolean(reqId && premiumDb.getUserPremium(reqId));
      const savedTheme = settings.banner_theme;
      const themeKey =
        BANNER_THEMES[savedTheme] && (hasGuildPrem || (hasUserPrem && USER_PRO_THEMES.has(savedTheme)))
          ? savedTheme
          : 'pill_dock';
      const banner = await createTrackBanner(track, {
        theme: themeKey,
        paused: Boolean(player.paused),
        volume: player.volume ?? 80,
        loop: player.loop || 'none',
        position: player.position || 0,
        queue: [...(player.queue || [])].slice(0, 3),
      }).catch(() => null);
      if (banner) {
        player.data.set('nowPlayingBanner', banner);
        editOpts.bannerBuffer = banner;
        editOpts.bannerName = BANNER_NAME;
      }
    }

    const payload = buildPlayerPayload(player, track, editOpts);
    const editPayload = { components: payload.components, flags: MessageFlags.IsComponentsV2 };
    if (payload.files?.length) {
      editPayload.files = payload.files;
    } else if (!options.reRenderBanner && player.data?.get('nowPlayingBanner')) {
      // Keep the existing banner attachment valid when updating buttons/rows in real time
      editPayload.files = [new AttachmentBuilder(player.data.get('nowPlayingBanner'), { name: BANNER_NAME })];
    }
    await msg.edit(editPayload);
  } catch (err) {
    client.logger?.warn?.('Music', `refreshNowPlayingMessage failed in ${player?.guildId}: ${err?.message || err}`);
    if (/unknown message|10008/i.test(String(err?.message || err?.code || ''))) {
      player.data?.delete('npMessageId');
    }
  }
}

/**
 * Check if a member has permission to control music (DJ role, ManageGuild, or alone in VC).
 * @param {import('discord.js').GuildMember} member
 * @param {any} player
 * @param {string} guildId
 */
function canControlMusic(member, player, guildId) {
  if (!member) return false;
  if (member.permissions.has(PermissionFlagsBits.ManageGuild) || member.permissions.has(PermissionFlagsBits.Administrator)) {
    return true;
  }
  const settings = musicDb.getSettings(guildId);
  if (settings.dj_role_id && member.roles.cache.has(settings.dj_role_id)) {
    return true;
  }
  const vc = member.voice?.channel;
  if (vc) {
    const humans = vc.members.filter((m) => !m.user.bot).size;
    if (humans <= 1) return true;
  }
  if (player?.queue?.current?.requester?.id === member.id) {
    return true;
  }
  return !settings.dj_role_id;
}

/**
 * Initialize Kazagumo + Shoukaku on the BotClient.
 * @param {import('./BotClient').BotClient} client
 */
function initMusic(client) {
  const nodes = getLavalinkNodes(client.config);
  if (nodes.length === 0) {
    client.logger?.warn?.('Music', 'No Lavalink nodes configured in src/config.json ("lavalink"). Music player disabled until configured.');
    return null;
  }

  const plugins = [new Plugins.PlayerMoved(client)];
  // Only enable kazagumo-spotify when explicitly opted in (Spotify Web API now requires Premium
  // and kazagumo-spotify falls back to ytsearch: which is disabled on private nodes).
  const sp = client.config?.spotify;
  if (sp?.enabled === true && sp?.clientId && sp?.clientSecret) {
    plugins.push(
      new Spotify({
        clientId: sp.clientId,
        clientSecret: sp.clientSecret,
        playlistPageLimit: 2,
        albumPageLimit: 2,
        searchLimit: 10,
      })
    );
  }

  const defaultSource =
    (Array.isArray(client.config?.lavalink)
      ? client.config.lavalink[0]?.source
      : client.config?.lavalink?.source) || 'youtube';

  const kazagumo = new Kazagumo(
    {
      defaultSearchEngine: 'jiosaavn',
      defaultSource: `${defaultSource}:`,
      plugins,
      send: (guildId, payload) => {
        const guild = client.guilds.cache.get(guildId);
        if (guild) guild.shard.send(payload);
      },
    },
    new Connectors.DiscordJS(client),
    nodes,
    {
      resume: true,
      resumeTimeout: 30,
      moveOnDisconnect: true,
      reconnectTries: 5,
      reconnectInterval: 5000,
      restTimeout: 10000,
      voiceConnectionTimeout: 30,
      userAgent: 'AloneBot/2.0',
    }
  );

  // Track recently failing nodes so playback automatically avoids broken public nodes
  const nodeCooldowns = new Map();
  const markNodeBad = (name, ms = 120000) => {
    if (!name || name === 'unknown') return;
    const prev = nodeCooldowns.get(name) || { fails: 0, until: 0 };
    const fails = prev.fails + 1;
    const duration = fails >= 2 ? 300000 : ms;
    nodeCooldowns.set(name, { fails, until: Date.now() + duration });
  };
  const markNodeGood = (name) => {
    if (!name) return;
    nodeCooldowns.delete(name);
  };
  const isNodeCoolingDown = (name) => {
    const entry = nodeCooldowns.get(name);
    if (!entry) return false;
    if (Date.now() > entry.until) {
      nodeCooldowns.delete(name);
      return false;
    }
    return true;
  };

  // Prefer healthy connected nodes with real live stats, reasonable player count, and low CPU
  kazagumo.getLeastUsedNode = async (excludeNames = []) => {
    const exclude = new Set(Array.isArray(excludeNames) ? excludeNames : [excludeNames].filter(Boolean));
    const connected = [...kazagumo.shoukaku.nodes.values()].filter(
      (n) => n.state === 1 && !exclude.has(n.name)
    );
    if (connected.length === 0) return undefined;

    const healthy = connected.filter((n) => !isNodeCoolingDown(n.name));
    const base = healthy.length > 0 ? healthy : connected;

    // ALWAYS prefer the bot's own private primary node (first in config / "Primary" / "Alone-") when healthy
    const primaryName = nodes[0]?.name;
    const primaryNode = base.find(
      (n) => (primaryName && n.name === primaryName) || /alone|primary/i.test(n.name)
    );
    if (primaryNode) return primaryNode;

    const withStats = base.filter(
      (n) => n.stats && n.stats.uptime > 0 && (n.stats.memory?.used || 0) > 0 && (n.stats.cpu?.systemLoad || 0) > 0
    );
    const pool = withStats.length > 0 ? withStats : base;

    pool.sort((a, b) => {
      const playersA = a.stats?.players ?? 9999;
      const playersB = b.stats?.players ?? 9999;
      const cpuA = a.stats?.cpu?.systemLoad ?? 1;
      const cpuB = b.stats?.cpu?.systemLoad ?? 1;
      const pingA = typeof a.ping === 'number' && a.ping > 0 ? a.ping : 150;
      const pingB = typeof b.ping === 'number' && b.ping > 0 ? b.ping : 150;
      // Penalize overloaded public nodes (>800 players) and high latency
      const scoreA = cpuA + (playersA > 800 ? 5 : playersA / 1000) + pingA / 500;
      const scoreB = cpuB + (playersB > 800 ? 5 : playersB / 1000) + pingB / 500;
      return scoreA - scoreB;
    });
    return pool[0];
  };

  let summaryTimer = null;
  let summaryPrinted = false;
  const totalNodes = nodes.length;

  const scheduleSummary = () => {
    if (summaryPrinted) return;
    if (summaryTimer) clearTimeout(summaryTimer);
    summaryTimer = setTimeout(() => {
      if (summaryPrinted) return;
      summaryPrinted = true;
      const active = [...kazagumo.shoukaku.nodes.values()].filter((n) => n.state === 1).length;
      client.logger?.success?.('Lavalink', `${active}/${totalNodes} active nodes online`);
    }, 6000);
    summaryTimer.unref?.();
  };

  kazagumo.shoukaku.on('ready', () => {
    scheduleSummary();
    // MuseHeart-style auto-resume of active player sessions after restart
    setTimeout(() => resumeSavedSessions(client, kazagumo).catch(() => {}), 3500).unref?.();
    // Reconnect 24/7 voice channels on node ready
    for (const entry of musicDb.getAll247Guilds()) {
      const guild = client.guilds.cache.get(entry.guild_id);
      if (!guild) continue;
      if (!kazagumo.players.has(entry.guild_id)) {
        kazagumo
          .createPlayer({
            guildId: entry.guild_id,
            voiceId: entry.voice_channel_id,
            textId: entry.text_channel_id || entry.voice_channel_id,
            deaf: true,
            volume: musicDb.getSettings(entry.guild_id).default_volume,
          })
          .catch(() => {});
      }
    }
  });

  kazagumo.shoukaku.on('error', () => {
    scheduleSummary();
  });

  kazagumo.shoukaku.on('close', () => {
    // Silenced to prevent reconnect spam from shared public nodes
  });

  kazagumo.shoukaku.on('disconnect', () => {
    // Silenced to prevent reconnect spam from shared public nodes
  });

  kazagumo.on('playerStart', async (player, track) => {
    if (!player || !track) return;
    markNodeGood(player.shoukaku?.node?.name);
    player.data.delete('retryingFallback');
    player.data.delete('lastExceptionAt');
    player.data.delete('manualStopAt');
    const isRetry = Boolean(player.data.get('isFallbackRetry'));
    player.data.delete('isFallbackRetry');
    const prevTrack = player.data.get('lastTrack');
    const sameTrackRetry =
      isRetry ||
      (prevTrack?.title &&
        track?.title &&
        String(prevTrack.title).toLowerCase() === String(track.title).toLowerCase() &&
        Boolean(player.data.get('npMessageId')));

    player.data.set('lastTrack', track);
    player.data.set('lastStartAt', Date.now());
    const pendingSeek = player.data.get('pendingSeekPos');
    if (pendingSeek && !track.isStream && pendingSeek > 2000 && pendingSeek < (track.length || 0) - 2000) {
      player.data.delete('pendingSeekPos');
      setTimeout(() => player.seek(pendingSeek).catch(() => {}), 800).unref?.();
    } else {
      player.data.delete('pendingSeekPos');
    }
    if (!sameTrackRetry) {
      musicDb.addHistory(player.guildId, track);
    }
    // Enrich missing or low-res artwork with 1000x1000 HD iTunes cover (zero-auth, cached)
    const curArt = track.thumbnail || track.artworkUrl || '';
    if (!curArt || /i\.ytimg\.com|default|medium/i.test(curArt)) {
      const meta = await metaApi.lookupItunesMeta(track.title, track.author).catch(() => null);
      if (meta?.artworkUrl) {
        track.thumbnail = meta.artworkUrl;
        track.artworkUrl = meta.artworkUrl;
      }
    }
    savePlayerSession(player);
    await syncVoiceChannelStatus(client, player, { track, state: 'playing' });

    const settings = musicDb.getSettings(player.guildId);
    // When a dedicated DJ Studio exists for this server, ONLY update the DJ Studio — never send a duplicate controller in another channel!
    if (settings.request_channel_id) {
      await syncDjChannel(client, player.guildId, player, LEO_FILTERS);
      return;
    }

    const channel = client.channels.cache.get(player.textId);
    if (!channel || !channel.isTextBased()) return;

    const isDev = Boolean(client.config?.developerIds?.includes(track.requester?.id));
    const hasServerPremium = isDev || Boolean(premiumDb.getGuildPremium(player.guildId));
    const hasAnyPremium = hasServerPremium || premiumDb.hasPremium(player.guildId, track.requester?.id);
    const savedTheme = settings.banner_theme;
    const canUseSaved =
      BANNER_THEMES[savedTheme] && (hasServerPremium || (hasAnyPremium && USER_PRO_THEMES.has(savedTheme)));
    const fixedTheme = canUseSaved ? savedTheme : 'pill_dock';
    let banner = null;
    try {
      banner = await createTrackBanner(track, {
        theme: fixedTheme,
        paused: Boolean(player.paused),
        volume: player.volume ?? 80,
        loop: player.loop || 'none',
        position: player.position || 0,
        queue: [...(player.queue || [])].slice(0, 3),
      });
    } catch {
      banner = null;
    }
    if (banner) player.data.set('nowPlayingBanner', banner);
    else player.data.delete('nowPlayingBanner');

    player.data.set('isPremium', hasAnyPremium);
    player.data.set('hasServerPremium', hasServerPremium);
    const payload = buildPlayerPayload(player, track, {
      bannerBuffer: banner,
      bannerName: banner ? BANNER_NAME : null,
      isPremium: hasAnyPremium,
      hasServerPremium,
    });

    const prevId = player.data.get('npMessageId');
    if (prevId && sameTrackRetry) {
      const prevMsg = await channel.messages.fetch(prevId).catch(() => null);
      if (prevMsg) {
        const edited = await prevMsg.edit(payload).catch(() => null);
        if (edited) return;
      }
    }

    if (prevId) {
      const prevMsg = await channel.messages.fetch(prevId).catch(() => null);
      if (prevMsg) await prevMsg.delete().catch(() => {});
    }

    const sent = await channel.send(payload).catch((err) => {
      client.logger?.error?.('Music', `Failed to send Now Playing controller: ${err?.message || err}`);
      return null;
    });
    if (sent) player.data.set('npMessageId', sent.id);
  });

  kazagumo.on('playerException', async (player, data) => {
    const rawMsg = data?.exception?.message || data?.error || 'Unknown playback exception';
    const msg = String(rawMsg).split('\n')[0].trim().slice(0, 140);
    const nodeName = player.shoukaku?.node?.name || 'unknown';
    const isYouTubeErr = /youtube|all clients failed|sign in to confirm|video requires login|media could not be opened/i.test(msg);
    const isPreviewOnly = /only has preview|preview url|drm|geo[- ]?restrict/i.test(msg);
    const isDecodeErr = /decode error|unsupported feature|coupling channel|\baac:/i.test(msg);
    if (!isPreviewOnly && !isDecodeErr) {
      markNodeBad(nodeName, isYouTubeErr ? 300000 : 120000);
    }
    player.data.set('lastExceptionAt', Date.now());
    player.data.set('retryingFallback', true);

    const failedTrack = data?.track || player.data.get('lastTrack');
    const title = failedTrack?.title;
    const trackKey = title || failedTrack?.uri || '';
    const badUris = /** @type {Set<string>} */ (player.data.get('badUris') || new Set());
    if (failedTrack?.uri) badUris.add(failedTrack.uri);
    player.data.set('badUris', badUris);

    const movedKey = `node_moved:${trackKey}`;
    const movedNodes = /** @type {Set<string>} */ (player.data.get(movedKey) || new Set());
    movedNodes.add(nodeName);
    const cleanQuery = title ? `${failedTrack.author || ''} ${title}`.replace(/\(.*?\)|\[.*?\]/g, '').trim() : '';

    // 1. Auto-failover to a different healthy node if available (skip node hop for single preview/decode errors)
    if (!isPreviewOnly && !isDecodeErr && cleanQuery && movedNodes.size <= 2 && typeof player.shoukaku?.move === 'function') {
      const nextNode = await kazagumo.getLeastUsedNode([...movedNodes]).catch(() => null);
      if (nextNode && nextNode.name !== nodeName) {
        player.data.set(movedKey, movedNodes);
        player.data.set('isFallbackRetry', true);
        try {
          const moved = await player.shoukaku.move(nextNode.name);
          if (moved) {
            for (const src of ['dzsearch:', 'jssearch:', 'scsearch:']) {
              const res = await kazagumo.search(cleanQuery, {
                requester: failedTrack.requester,
                source: src,
              }).catch(() => null);
              const alt = res?.tracks?.find((t) => t?.uri && !badUris.has(t.uri));
              if (alt) {
                player.queue.unshift(alt);
                if (!player.playing && !player.paused) await player.play();
                return;
              }
            }
          }
        } catch {
          // Fall through to multi-source fallback
        }
      }
    }

    // 2. Multi-source fallback skipping any previously failed/preview-only track URIs
    const retryKey = `fallback_tried:${trackKey}`;
    const tried = /** @type {Set<string>} */ (player.data.get(retryKey) || new Set());
    const failedSrc = String(failedTrack?.sourceName || '').toLowerCase();
    if (!isPreviewOnly) {
      if (failedSrc.includes('soundcloud')) tried.add('scsearch:');
      if (failedSrc.includes('deezer')) tried.add('dzsearch:');
      if (failedSrc.includes('jiosaavn')) tried.add('jssearch:');
    }

    const order = isDecodeErr
      ? ['dzsearch:', 'scsearch:']
      : isPreviewOnly
        ? ['jssearch:', 'dzsearch:', 'scsearch:']
        : ['scsearch:', 'dzsearch:', 'jssearch:'];
    const candidates = order.filter((s) => !tried.has(s));

    if (cleanQuery && candidates.length > 0) {
      player.data.set('isFallbackRetry', true);
      for (const altSource of candidates) {
        tried.add(altSource);
        player.data.set(retryKey, tried);
        try {
          const res = await kazagumo.search(cleanQuery, { requester: failedTrack.requester, source: altSource });
          const alt = res?.tracks?.find((t) => t?.uri && !badUris.has(t.uri));
          if (alt) {
            player.queue.unshift(alt);
            if (!player.playing && !player.paused) await player.play();
            return;
          }
        } catch {
          // Try next non-YouTube source
        }
      }
    }

    player.data.delete('retryingFallback');

    client.logger?.warn?.('Music', `[${nodeName}] Playback failed in ${player.guildId}: ${msg}`);
    const channel = client.channels.cache.get(player.textId);
    if (channel && channel.isTextBased()) {
      const card = new ContainerBuilder()
        .setAccentColor(0xef4444)
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(`❌ **Playback failed:** \`${msg}\``));
      await channel.send({ components: [card], flags: MessageFlags.IsComponentsV2 }).catch(() => {});
    }
  });

  kazagumo.on('playerStuck', async (player, data) => {
    const threshold = data?.thresholdMs ? `${data.thresholdMs}ms` : 'unknown';
    client.logger?.warn?.('Music', `Player stuck in ${player.guildId} (${threshold})`);
    const cur = player.queue?.current;
    if (cur && !cur.isStream && !player.data.get('stuckRetried')) {
      player.data.set('stuckRetried', true);
      await player.seek(player.position || 0).catch(() => {});
      return;
    }
    player.data.delete('stuckRetried');
    const channel = client.channels.cache.get(player.textId);
    if (channel && channel.isTextBased()) {
      const card = new ContainerBuilder()
        .setAccentColor(0xf59e0b)
        .addTextDisplayComponents(
          new TextDisplayBuilder().setContent(`⚠️ **Track stuck** (${threshold}) — skipping to the next track.`)
        );
      const msg = await channel.send({ components: [card], flags: MessageFlags.IsComponentsV2 }).catch(() => null);
      if (msg) setTimeout(() => msg.delete().catch(() => {}), 10000).unref?.();
    }
    await player.skip().catch(() => {});
  });

  kazagumo.on('playerClosed', async (player, data) => {
    const code = Number(data?.code ?? 0);
    const reason = String(data?.reason || 'none');
    if (code === 1000 && !data?.byRemote) return;
    client.logger?.warn?.(
      'Music',
      `Voice closed in ${player.guildId} (code: ${data?.code ?? '?'}, remote: ${data?.byRemote ?? '?'}, reason: ${reason})`
    );
    if (code >= 5000 || /worker_failed|session/i.test(reason)) {
      markNodeBad(player.shoukaku?.node?.name, 300000);
      await player.destroy().catch(() => {});
      try {
        kazagumo.players.delete(player.guildId);
        kazagumo.shoukaku.players.delete(player.guildId);
      } catch {
        // Already removed
      }
    }
  });

  kazagumo.on('playerError', (player, err) => {
    client.logger?.error?.('Music', `Player error in ${player.guildId}: ${err?.message || err}`);
  });

  kazagumo.on('playerEnd', async (player, track) => {
    const startedAt = player.data.get('lastStartAt') || 0;
    const elapsed = startedAt ? Date.now() - startedAt : 99999;
    // Detect silent instant-end (<3s) on unsupported/broken source tracks
    if (track && elapsed < 3000 && !player.data.get('retryingFallback')) {
      const nodeName = player.shoukaku?.node?.name || 'unknown';
      client.logger?.warn?.('Music', `[${nodeName}] Track ended too fast (${elapsed}ms) in ${player.guildId}: ${track.title || 'unknown'}`);
      const title = track.title || player.data.get('queuedQuery');
      const retryKey = `instant_end:${title}`;
      if (title && !player.data.get(retryKey)) {
        player.data.set(retryKey, true);
        player.data.set('retryingFallback', true);
        player.data.set('isFallbackRetry', true);
        markNodeBad(nodeName, 180000);
        const cleanQuery = `${track.author || ''} ${title}`.replace(/\(.*?\)|\[.*?\]/g, '').trim();
        for (const src of ['dzsearch:', 'jssearch:', 'scsearch:']) {
          const res = await kazagumo.search(cleanQuery, { requester: track.requester, source: src }).catch(() => null);
          const alt = res?.tracks?.[0];
          if (alt && alt.uri !== track.uri) {
            player.queue.unshift(alt);
            if (!player.playing && !player.paused) await player.play().catch(() => {});
            return;
          }
        }
        player.data.delete('retryingFallback');
      }
    }
  });

  kazagumo.on('playerEmpty', async (player) => {
    // Never auto-play or fire warnings right after a manual Stop (especially in 24/7 mode!)
    if (Date.now() - (player.data.get('manualStopAt') || 0) < 10000) {
      clearPlayerSession(player.guildId);
      return;
    }
    // Never fire a false "Queue finished!" while node failover / multi-source fallback is retrying
    if (player.data.get('retryingFallback')) return;
    const lastExc = player.data.get('lastExceptionAt') || 0;
    if (Date.now() - lastExc < 5000) return;
    const now = Date.now();
    if (now - (player.data.get('lastEmptyAt') || 0) < 2000) return;
    player.data.set('lastEmptyAt', now);

    // Brief grace delay so async fallback retries or node hops never race with queue-empty
    await new Promise((r) => setTimeout(r, 2000));
    if (player.destroyed || player.playing || player.paused || player.queue?.size > 0) return;
    if (player.data.get('retryingFallback')) return;

    const settings = musicDb.getSettings(player.guildId);
    const lastTrack = player.data.get('lastTrack');
    const queuedQuery = player.data.get('queuedQuery');

    // If zero tracks ever started playing, try hopping nodes & re-searching with JioSaavn first!
    if (!lastTrack && queuedQuery) {
      const curNode = player.shoukaku?.node?.name || 'unknown';
      if (!player.data.get('emptyFailoverTried')) {
        player.data.set('emptyFailoverTried', true);
        player.data.set('retryingFallback', true);
        try {
          const nextNode = await kazagumo.getLeastUsedNode([curNode]).catch(() => null);
          if (nextNode && nextNode.name !== curNode) {
            markNodeBad(curNode, 60000);
            if (typeof player.shoukaku?.move === 'function') {
              await player.shoukaku.move(nextNode.name).catch(() => {});
            }
          }
          for (const src of ['jssearch:', 'dzsearch:', 'scsearch:']) {
            const res = await kazagumo.search(queuedQuery, { source: src }).catch(() => null);
            const alt = res?.tracks?.[0];
            if (alt) {
              player.queue.unshift(alt);
              await player.play();
              return;
            }
          }
        } catch {
          // Fall through
        }
        player.data.delete('retryingFallback');
      }
      player.data.delete('emptyFailoverTried');
    }

    if (settings.autoplay && lastTrack) {
      try {
        const recent = /** @type {string[]} */ (player.data.get('autoplaySeen') || []);
        const seen = new Set(recent);
        if (lastTrack.uri) seen.add(lastTrack.uri);
        if (lastTrack.title) seen.add(String(lastTrack.title).toLowerCase());

        const candidates = [];
        // 1. Optional Last.fm similar tracks (active when LASTFM_API_KEY is set in .env)
        const lfm = await metaApi.getLastFmSimilar(lastTrack.author, lastTrack.title, 6).catch(() => []);
        for (const t of lfm) candidates.push(`${t.title} ${t.author}`);
        // 2. Zero-auth Deezer Artist Radio related tracks
        const dzRel = await deezerApi.getRelatedTracks(lastTrack.title, lastTrack.author, 8).catch(() => []);
        for (const t of dzRel) candidates.push(`${t.title} ${t.author}`);
        // 3. Final fallback: same artist / title query
        candidates.push(`${lastTrack.author || ''} ${lastTrack.title || ''}`.trim());

        for (const cand of candidates) {
          if (!cand) continue;
          let picked = null;
          for (const src of ['jssearch:', 'dzsearch:', 'scsearch:']) {
            const res = await kazagumo.search(cand, { requester: lastTrack.requester, source: src }).catch(() => null);
            const match = res?.tracks?.find(
              (t) => t.uri && !seen.has(t.uri) && !seen.has(String(t.title || '').toLowerCase())
            );
            if (match) { picked = match; break; }
          }
          if (picked) {
            seen.add(picked.uri);
            seen.add(String(picked.title || '').toLowerCase());
            player.data.set('autoplaySeen', [...seen].slice(-40));
            player.queue.add(picked);
            if (!player.playing && !player.paused) await player.play();
            return;
          }
        }
      } catch {
        // Fall through
      }
    }

    clearPlayerSession(player.guildId);
    await clearVoiceChannelStatus(client, player);
    if (settings.request_channel_id) {
      await syncDjChannel(client, player.guildId, null, LEO_FILTERS).catch(() => {});
    }

    // Never spam "Could not start playback" on idle/stopped 24/7 players or when no query was requested
    if (!lastTrack && queuedQuery) {
      player.data.delete('queuedQuery');
      client.logger?.warn?.('Music', `Playback failed to start for "${queuedQuery}" in ${player.guildId} — all nodes/sources exhausted.`);
      const channel = client.channels.cache.get(settings.request_channel_id || player.textId);
      if (channel && channel.isTextBased()) {
        const card = new ContainerBuilder()
          .setAccentColor(0xf59e0b)
          .addTextDisplayComponents(
            new TextDisplayBuilder().setContent('⚠️ **Could not start playback** — try another song.')
          );
        const msg = await channel.send({ components: [card], flags: MessageFlags.IsComponentsV2 }).catch(() => null);
        if (msg) setTimeout(() => msg.delete().catch(() => {}), 8000).unref?.();
      }
    }

    if (!settings.twenty_four_seven) {
      setTimeout(() => {
        if (!player.playing && !player.paused && player.queue.size === 0) {
          player.destroy().catch(() => {});
        }
      }, 30000);
    }
  });

  kazagumo.on('playerDestroy', async (player) => {
    clearPlayerSession(player?.guildId);
    const prevId = player?.data?.get('npMessageId');
    const settings = player?.guildId ? musicDb.getSettings(player.guildId) : null;
    const isDjMsg = prevId && settings?.dj_panel_ids && Object.values(settings.dj_panel_ids).includes(prevId);
    const channel = prevId && !isDjMsg ? client.channels.cache.get(player.textId) : null;
    if (channel?.isTextBased?.()) {
      const msg = await channel.messages.fetch(prevId).catch(() => null);
      if (msg) await msg.delete().catch(() => {});
    }
    player?.data?.delete('npMessageId');
    if (player?.guildId) syncDjChannel(client, player.guildId, null, LEO_FILTERS).catch(() => {});
    await clearVoiceChannelStatus(client, player);
  });

  // Periodic player session snapshot every 20s (for exact timestamp resume after restarts)
  const sessionTimer = setInterval(() => {
    for (const player of kazagumo.players.values()) {
      if (player?.queue?.current && (player.playing || player.paused)) {
        savePlayerSession(player);
      }
    }
  }, 20000);
  sessionTimer.unref?.();

  client.music = kazagumo;
  return kazagumo;
}

module.exports = {
  FILTER_PRESETS,
  LEO_FILTERS,
  getLavalinkNodes,
  buildPlayerPayload,
  refreshNowPlayingMessage,
  applyMultiFilters,
  syncVoiceChannelStatus,
  clearVoiceChannelStatus,
  canControlMusic,
  initMusic,
};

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
  const theme = BANNER_THEMES[settings.banner_theme] || BANNER_THEMES.melt;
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
    card
      .addTextDisplayComponents(new TextDisplayBuilder().setContent(`## ${paused ? '⏸️ Paused' : '🎵 Now playing'}`))
      .addMediaGalleryComponents(
        new MediaGalleryBuilder().addItems(
          new MediaGalleryItemBuilder().setURL(`attachment://${bannerName}`).setDescription(`${title} banner`)
        )
      )
      .addTextDisplayComponents(
        new TextDisplayBuilder().setContent(`### [${title}](${uri})`),
        new TextDisplayBuilder().setContent(detailsText)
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

  // Row 1: Playback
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

  // Row 2: Modes & Audio
  const modesRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('nowplaying:loop')
      .setEmoji('🔁')
      .setLabel(loopMode === 'none' ? 'Loop' : `Loop: ${loopMode}`)
      .setStyle(loopMode === 'none' ? ButtonStyle.Secondary : ButtonStyle.Success),
    new ButtonBuilder()
      .setCustomId('nowplaying:autoplay')
      .setEmoji('♾️')
      .setLabel('Autoplay')
      .setStyle(settings.autoplay ? ButtonStyle.Success : ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('nowplaying:voldown').setEmoji('🔉').setLabel('Vol -').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('nowplaying:volup').setEmoji('🔊').setLabel('Vol +').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('nowplaying:lyrics').setEmoji('🎤').setLabel('Lyrics').setStyle(ButtonStyle.Secondary)
  );

  // Row 3: Playlists & Extras
  const extrasRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('nowplaying:pl_add').setEmoji('❤️').setLabel('Add to Playlist').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('nowplaying:pl_show').setEmoji('📂').setLabel('My Playlists').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('nowplaying:shuffle').setEmoji('🔀').setLabel('Shuffle').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('nowplaying:modal_seek').setEmoji('⏩').setLabel('Seek').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('nowplaying:modal_add').setEmoji('➕').setLabel('Add Song').setStyle(ButtonStyle.Primary)
  );

  card
    .addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small).setDivider(true))
    .addActionRowComponents(filterRow, playbackRow, modesRow, extrasRow);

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
      const banner = await createTrackBanner(track, {
        theme: settings.banner_theme,
        paused: Boolean(player.paused),
        volume: player.volume ?? 80,
        loop: player.loop || 'none',
        position: player.position || 0,
      }).catch(() => null);
      if (banner) {
        player.data.set('nowPlayingBanner', banner);
        editOpts.bannerBuffer = banner;
        editOpts.bannerName = BANNER_NAME;
      }
    }

    const payload = buildPlayerPayload(player, track, editOpts);
    if (options.reRenderBanner && payload.files?.length) {
      await msg.edit({ components: payload.components, files: payload.files, flags: MessageFlags.IsComponentsV2 });
    } else {
      await msg.edit({ components: payload.components, flags: MessageFlags.IsComponentsV2 });
    }
  } catch {
    player.data?.delete('npMessageId');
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
  const sp = client.config?.spotify;
  if (sp?.clientId && sp?.clientSecret) {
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
      defaultSearchEngine: 'youtube',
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
      reconnectTries: 10,
      reconnectInterval: 5000,
      restTimeout: 15000,
      userAgent: 'AloneBot/2.0',
    }
  );

  kazagumo.shoukaku.on('ready', (name) => {
    client.logger?.success?.('Lavalink', `Node "${name}" connected!`);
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

  kazagumo.shoukaku.on('error', (name, err) => {
    client.logger?.error?.('Lavalink', `Node "${name}" error: ${err.message}`);
  });

  kazagumo.shoukaku.on('close', (name, code, reason) => {
    client.logger?.warn?.('Lavalink', `Node "${name}" closed (${code}): ${reason || 'no reason'}`);
  });

  kazagumo.shoukaku.on('disconnect', (name, count) => {
    client.logger?.warn?.('Lavalink', `Node "${name}" disconnected (players: ${count})`);
  });

  kazagumo.on('playerStart', async (player, track) => {
    if (!player || !track) return;
    player.data.set('lastTrack', track);
    musicDb.addHistory(player.guildId, track);
    await syncVoiceChannelStatus(client, player, { track, state: 'playing' });

    const channel = client.channels.cache.get(player.textId);
    if (!channel || !channel.isTextBased()) return;

    const prevId = player.data.get('npMessageId');
    if (prevId) {
      const prevMsg = await channel.messages.fetch(prevId).catch(() => null);
      if (prevMsg) await prevMsg.delete().catch(() => {});
    }

    const settings = musicDb.getSettings(player.guildId);
    let banner = null;
    try {
      banner = await createTrackBanner(track, {
        theme: settings.banner_theme,
        paused: Boolean(player.paused),
        volume: player.volume ?? 80,
        loop: player.loop || 'none',
        position: player.position || 0,
      });
    } catch {
      banner = null;
    }
    if (banner) player.data.set('nowPlayingBanner', banner);
    else player.data.delete('nowPlayingBanner');

    const payload = buildPlayerPayload(player, track, {
      bannerBuffer: banner,
      bannerName: banner ? BANNER_NAME : null,
    });
    const sent = await channel.send(payload).catch((err) => {
      client.logger?.error?.('Music', `Failed to send Now Playing controller: ${err?.message || err}`);
      return null;
    });
    if (sent) player.data.set('npMessageId', sent.id);
  });

  kazagumo.on('playerException', async (player, data) => {
    const msg = data?.exception?.message || data?.error || 'Unknown playback exception';
    client.logger?.error?.('Music', `Player exception in ${player.guildId}: ${msg}`);

    const failedTrack = data?.track || player.data.get('lastTrack');
    const title = failedTrack?.title;
    const retryKey = `fallback:${title || failedTrack?.uri || ''}`;

    if (title && !player.data.get(retryKey)) {
      player.data.set(retryKey, true);
      player.data.set('retryingFallback', true);
      try {
        const cleanQuery = `${failedTrack.author || ''} ${title}`.replace(/\(.*?\)|\[.*?\]/g, '').trim();
        const src = String(failedTrack.sourceName || '').toLowerCase();
        const altSource = src.includes('deezer') ? 'scsearch:' : 'dzsearch:';
        const res = await kazagumo.search(cleanQuery, { requester: failedTrack.requester, source: altSource });
        const alt = res?.tracks?.[0];
        if (alt) {
          player.queue.unshift(alt);
          if (!player.playing && !player.paused) await player.play();
          player.data.delete('retryingFallback');
          return;
        }
      } catch {
        // Fall through to error message
      }
      player.data.delete('retryingFallback');
    }

    const channel = client.channels.cache.get(player.textId);
    if (channel && channel.isTextBased()) {
      const card = new ContainerBuilder()
        .setAccentColor(0xef4444)
        .addTextDisplayComponents(new TextDisplayBuilder().setContent(`❌ **Playback failed:** \`${String(msg).slice(0, 200)}\``));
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

  kazagumo.on('playerClosed', (player, data) => {
    client.logger?.warn?.(
      'Music',
      `Voice closed in ${player.guildId} (code: ${data?.code ?? '?'}, remote: ${data?.byRemote ?? '?'}, reason: ${data?.reason || 'none'})`
    );
  });

  kazagumo.on('playerError', (player, err) => {
    client.logger?.error?.('Music', `Player error in ${player.guildId}: ${err?.message || err}`);
  });

  kazagumo.on('playerEmpty', async (player) => {
    if (player.data.get('retryingFallback')) return;
    const now = Date.now();
    if (now - (player.data.get('lastEmptyAt') || 0) < 2000) return;
    player.data.set('lastEmptyAt', now);

    const settings = musicDb.getSettings(player.guildId);
    const lastTrack = player.data.get('lastTrack');

    if (settings.autoplay && lastTrack) {
      try {
        const res = await kazagumo.search(`${lastTrack.author} ${lastTrack.title}`, {
          requester: lastTrack.requester,
        });
        const next = res.tracks.find((t) => t.uri !== lastTrack.uri) || res.tracks[0];
        if (next) {
          player.queue.add(next);
          if (!player.playing && !player.paused) await player.play();
          return;
        }
      } catch {
        // Fall through
      }
    }

    await clearVoiceChannelStatus(client, player);

    const channel = client.channels.cache.get(player.textId);
    if (channel && channel.isTextBased()) {
      const card = new ContainerBuilder()
        .setAccentColor(0x64748b)
        .addTextDisplayComponents(
          new TextDisplayBuilder().setContent(
            settings.twenty_four_seven
              ? '🎵 Queue finished! Staying in VC because **24/7 mode** is enabled.'
              : '🎵 Queue finished! Leaving the voice channel.'
          )
        );
      await channel.send({ components: [card], flags: MessageFlags.IsComponentsV2 }).catch(() => {});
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
    await clearVoiceChannelStatus(client, player);
  });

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

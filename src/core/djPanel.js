const {
  ActionRowBuilder,
  AttachmentBuilder,
  ButtonBuilder,
  ButtonStyle,
  ContainerBuilder,
  MediaGalleryBuilder,
  MediaGalleryItemBuilder,
  MessageFlags,
  SectionBuilder,
  SeparatorBuilder,
  SeparatorSpacingSize,
  StringSelectMenuBuilder,
  TextDisplayBuilder,
} = require('discord.js');
const musicDb = require('./musicDb.js');
const { formatMs, BANNER_THEMES, createTrackBanner } = require('./musicCard.js');

const DJ_BANNER_NAME = 'dj-now-playing.png';

function computeQueueEtaUnix(player) {
  if (!player?.queue?.current) return null;
  let remaining = player.queue.current.isStream
    ? 0
    : Math.max(0, Number(player.queue.current.length || 0) - Number(player.position || 0));
  for (const t of [...(player.queue || [])]) {
    if (!t.isStream) remaining += Number(t.length || 0);
  }
  return remaining > 0 ? Math.floor((Date.now() + remaining) / 1000) : null;
}

/**
 * Single unified permanent DJ Studio Console:
 * - Idle: Sleek branded welcome card + bot avatar + live server config pills + Request / Playlists / Stats
 * - Playing: Live Banner PNG + Requester/Source/ETA header + Up Next (top 3) + full 5/5 studio controls
 */
function buildDjDisplayPayload(player = null, track = null, bannerBuffer = null, guildId = null, leoFilters = [], botAvatarUrl = null) {
  const cur = track || player?.queue?.current || null;
  const settings = guildId ? musicDb.getSettings(guildId) : { autoplay: false, twenty_four_seven: false, default_volume: 80 };
  const paused = Boolean(player?.paused);
  const loopMode = player?.loop || 'none';
  const activeIds = player?.data?.get('activeFilters') || [];
  const vol = Math.round(player?.volume ?? settings.default_volume ?? 80);
  const themeName = BANNER_THEMES[settings.banner_theme]?.name || 'Liquid Glass';

  const card = new ContainerBuilder().setAccentColor(!cur ? 0x5865f2 : paused ? 0xf59e0b : 0x22c55e);
  const files = [];

  if (!cur) {
    const infoText = new TextDisplayBuilder().setContent(
      `## 🎧 DJ Studio\n` +
        `\`24/7 ${settings.twenty_four_seven ? 'ON' : 'OFF'}\`  ·  \`Vol ${vol}%\`  ·  \`${themeName}\``
    );
    if (botAvatarUrl) {
      card.addSectionComponents(
        new SectionBuilder()
          .addTextDisplayComponents(infoText)
          .setThumbnailAccessory((thumb) => thumb.setURL(botAvatarUrl))
      );
    } else {
      card.addTextDisplayComponents(infoText);
    }

    card
      .addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small).setDivider(true))
      .addActionRowComponents(
        new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId('nowplaying:dj_request').setEmoji('🎶').setLabel('Request a Song').setStyle(ButtonStyle.Primary),
          new ButtonBuilder().setCustomId('nowplaying:pl_show').setEmoji('📂').setLabel('My Playlists').setStyle(ButtonStyle.Secondary),
          new ButtonBuilder().setCustomId('nowplaying:dj_liked').setEmoji('💖').setLabel('Liked').setStyle(ButtonStyle.Secondary),
          new ButtonBuilder().setCustomId('nowplaying:dj_stats').setEmoji('📊').setLabel('Stats').setStyle(ButtonStyle.Secondary)
        )
      );
    return { components: [card], files: [], flags: MessageFlags.IsComponentsV2 };
  }

  if (bannerBuffer) {
    files.push(new AttachmentBuilder(bannerBuffer, { name: DJ_BANNER_NAME }));
    card.addMediaGalleryComponents(
      new MediaGalleryBuilder().addItems(
        new MediaGalleryItemBuilder().setURL(`attachment://${DJ_BANNER_NAME}`).setDescription(cur.title || 'Now Playing')
      )
    );
  }

  const upcoming = [...(player?.queue || [])].slice(0, 3);
  const etaUnix = computeQueueEtaUnix(player);
  const etaText = etaUnix ? ` · Ends <t:${etaUnix}:R>` : '';
  const stateBadge = paused ? '⏸️ Paused' : '🟢 Live';
  const reqTag = cur.requester?.id ? `<@${cur.requester.id}>` : 'Auto';
  const queueLines = upcoming.length
    ? upcoming
        .map(
          (t, i) =>
            `\`${i + 1}\` **${String(t.title || 'Track').slice(0, 42)}** \`${t.isStream ? 'LIVE' : formatMs(t.length)}\``
        )
        .join('\n')
    : `-# Queue empty`;

  card.addTextDisplayComponents(
    new TextDisplayBuilder().setContent(
      `**${stateBadge}** · ${reqTag} · **Up Next (${player?.queue?.size ?? 0})**${etaText}\n${queueLines}`
    )
  );

  const filterOptions = [
    { label: 'Clear All Filters', value: 'clear', description: 'Remove all active audio filters', emoji: '✖️', default: false },
    ...leoFilters.map((f) => ({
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
      .setPlaceholder(activeIds.length ? `Filters active (${activeIds.length}) — update` : 'Select audio filters (multi-select)')
      .setMinValues(1)
      .setMaxValues(Math.max(1, filterOptions.length))
      .addOptions(filterOptions.slice(0, 25))
  );

  const playbackRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('nowplaying:prev').setEmoji('⏮️').setLabel('Prev').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('nowplaying:toggle')
      .setEmoji(paused ? '▶️' : '⏸️')
      .setLabel(paused ? 'Resume' : 'Pause')
      .setStyle(paused ? ButtonStyle.Success : ButtonStyle.Primary),
    new ButtonBuilder().setCustomId('nowplaying:skip').setEmoji('⏭️').setLabel('Skip').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('nowplaying:stop').setEmoji('⏹️').setLabel('Stop').setStyle(ButtonStyle.Danger),
    new ButtonBuilder().setCustomId('nowplaying:queue').setEmoji('📜').setLabel('Queue').setStyle(ButtonStyle.Secondary)
  );

  const timelineRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('nowplaying:rewind').setEmoji('⏪').setLabel('-15s').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('nowplaying:replay').setEmoji('🔄').setLabel('Replay').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('nowplaying:forward').setEmoji('⏩').setLabel('+15s').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('nowplaying:mute')
      .setEmoji(vol === 0 ? '🔊' : '🔇')
      .setLabel(vol === 0 ? 'Unmute' : 'Mute')
      .setStyle(vol === 0 ? ButtonStyle.Danger : ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('nowplaying:modal_seek').setEmoji('⏱️').setLabel('Seek').setStyle(ButtonStyle.Secondary)
  );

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
    new ButtonBuilder().setCustomId('nowplaying:shuffle').setEmoji('🔀').setLabel('Shuffle').setStyle(ButtonStyle.Secondary)
  );

  const libraryRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('nowplaying:like').setEmoji('💖').setLabel('Like').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('nowplaying:pl_add').setEmoji('❤️').setLabel('Playlist').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('nowplaying:pl_show').setEmoji('📂').setLabel('Lists').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('nowplaying:lyrics').setEmoji('🎤').setLabel('Lyrics').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('nowplaying:dj_request').setEmoji('➕').setLabel('Add').setStyle(ButtonStyle.Primary)
  );

  card
    .addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small).setDivider(true))
    .addActionRowComponents(filterRow, playbackRow, timelineRow, modesRow, libraryRow);

  return { components: [card], files, flags: MessageFlags.IsComponentsV2 };
}

/**
 * Compact companion Pro DJ Deck (10 unique 1-click tools — ZERO duplicates, ZERO dropdown bloat!).
 */
function buildDjDeckExtrasPayload(guildId = null) {
  const s = guildId ? musicDb.getSettings(guildId) : { twenty_four_seven: false };
  const row1 = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('nowplaying:dj_radio').setEmoji('📻').setLabel('Radio').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('nowplaying:dj_clear').setEmoji('🧹').setLabel('Clear').setStyle(ButtonStyle.Danger),
    new ButtonBuilder().setCustomId('nowplaying:grab').setEmoji('📩').setLabel('Grab').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('nowplaying:dj_history').setEmoji('🕘').setLabel('History').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('nowplaying:dj_refresh').setEmoji('🔄').setLabel('Refresh').setStyle(ButtonStyle.Primary)
  );

  const row2 = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId('nowplaying:dj_247')
      .setEmoji('🌙')
      .setLabel(s.twenty_four_seven ? '24/7: ON' : '24/7: OFF')
      .setStyle(s.twenty_four_seven ? ButtonStyle.Success : ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('nowplaying:dj_liked').setEmoji('💖').setLabel('Liked').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('nowplaying:dj_reverse').setEmoji('🔃').setLabel('Reverse').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('nowplaying:dj_dedup').setEmoji('🧽').setLabel('Dedup').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder().setCustomId('nowplaying:dj_stats').setEmoji('📊').setLabel('Stats').setStyle(ButtonStyle.Secondary)
  );

  const card = new ContainerBuilder()
    .setAccentColor(0x38bdf8)
    .addActionRowComponents(row1, row2);

  return { components: [card], flags: MessageFlags.IsComponentsV2 };
}

/**
 * Deploy the clean Premium DJ Studio (zero pin spam!) + "Song-Requests" thread.
 */
async function deployDjConsole(channel, guildId, leoFilters = []) {
  const botAvatarUrl = channel.client?.user?.displayAvatarURL?.({ size: 256 }) || null;
  const displayMsg = await channel.send(
    buildDjDisplayPayload(null, null, null, guildId, leoFilters, botAvatarUrl)
  );
  const extrasMsg = await channel.send(buildDjDeckExtrasPayload(guildId));

  let threadId = null;
  if (typeof displayMsg.startThread === 'function' && !displayMsg.hasThread) {
    const th = await displayMsg
      .startThread({ name: 'Song-Requests', autoArchiveDuration: 1440 })
      .catch(() => null);
    threadId = th?.id || null;
  }

  const ids = {
    displayId: displayMsg.id,
    controlsId: null,
    extrasId: extrasMsg.id,
    threadId,
  };
  musicDb.updateSettings(guildId, {
    request_channel_id: channel.id,
    request_message_id: displayMsg.id,
    dj_panel_ids: ids,
  });
  return ids;
}

/**
 * Live-sync both the DJ Studio display message & Pro DJ Deck live status badges.
 */
async function syncDjChannel(client, guildId, player = null, leoFilters = []) {
  try {
    const settings = musicDb.getSettings(guildId);
    if (!settings.request_channel_id) return;
    const ch = client.channels.cache.get(settings.request_channel_id);
    if (!ch?.isTextBased?.()) return;

    const ids = settings.dj_panel_ids || {};
    const displayId = ids.displayId || settings.request_message_id;
    if (!displayId) return;

    const track = player?.queue?.current || null;
    const botAvatarUrl = client.user?.displayAvatarURL?.({ size: 256 }) || null;

    let banner = null;
    if (track) {
      const themeKey = BANNER_THEMES[settings.banner_theme] ? settings.banner_theme : 'liquid_glass';
      banner = await createTrackBanner(track, {
        theme: themeKey,
        paused: Boolean(player.paused),
        volume: player.volume ?? 80,
        loop: player.loop || 'none',
        position: player.position || 0,
        queue: [...(player.queue || [])].slice(0, 3),
      }).catch(() => null);
    }

    const dMsg = await ch.messages.fetch(displayId).catch(() => null);
    if (dMsg) {
      await dMsg
        .edit(buildDjDisplayPayload(player, track, banner, guildId, leoFilters, botAvatarUrl))
        .catch(() => {});
    }
    if (ids.extrasId) {
      const eMsg = await ch.messages.fetch(ids.extrasId).catch(() => null);
      if (eMsg) await eMsg.edit(buildDjDeckExtrasPayload(guildId)).catch(() => {});
    }
  } catch {
    // Non-critical live DJ sync failure
  }
}

module.exports = {
  buildDjDisplayPayload,
  buildDjDeckExtrasPayload,
  deployDjConsole,
  syncDjChannel,
};

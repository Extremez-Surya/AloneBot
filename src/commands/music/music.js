const {
  SlashCommandBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelSelectMenuBuilder,
  ContainerBuilder,
  MediaGalleryBuilder,
  MediaGalleryItemBuilder,
  SeparatorBuilder,
  SeparatorSpacingSize,
  StringSelectMenuBuilder,
  TextDisplayBuilder,
  AttachmentBuilder,
  ChannelType,
  PermissionFlagsBits,
  MessageFlags,
} = require('discord.js');
const { formatReply } = require('../../core/ui.js');
const { Constants } = require('shoukaku');
const { requireMusicContext } = require('../../core/musicChecks.js');
const { FILTER_PRESETS, LEO_FILTERS, refreshNowPlayingMessage } = require('../../core/musicManager.js');
const { deployDjConsole } = require('../../core/djPanel.js');
const { THEME_CATEGORIES, BANNER_THEMES, renderMusicardTheme, formatMs } = require('../../core/musicCard.js');
const { parseDuration } = require('../../core/giveawayManager.js');
const musicDb = require('../../core/musicDb.js');
const premiumDb = require('../../core/premiumDb.js');
const { isBotDeveloper } = require('../../core/premiumUI.js');

async function buildPresetPanel(guildId, userId, selectedKey = null, selectedCat = null) {
  const savedKey = musicDb.getSettings(guildId).banner_theme || 'liquid_glass';
  const baseKey = selectedKey && BANNER_THEMES[selectedKey] ? selectedKey : savedKey;
  const activeCat =
    selectedCat && THEME_CATEGORIES[selectedCat]
      ? selectedCat
      : BANNER_THEMES[baseKey]?.category || 'vinay';
  const catThemes = Object.values(BANNER_THEMES).filter((t) => t.category === activeCat);
  const currentKey =
    selectedKey && BANNER_THEMES[selectedKey]?.category === activeCat
      ? selectedKey
      : catThemes.some((t) => t.key === baseKey)
      ? baseKey
      : catThemes[0]?.key || 'liquid_glass';
  const currentTheme = BANNER_THEMES[currentKey] || BANNER_THEMES.liquid_glass;

  const container = new ContainerBuilder().setAccentColor(currentTheme.int);

  /** @type {AttachmentBuilder[]} */
  const files = [];
  try {
    const buf = await renderMusicardTheme(currentKey, {
      title: 'Alone Music System',
      author: 'Thank you For Using Alone',
      thumbnail: 'https://cdn.discordapp.com/embed/avatars/0.png',
      timeStart: '1:20',
      timeEnd: '3:49',
      progressBar: 35,
      volumeBar: 80,
    });
    if (buf) {
      files.push(new AttachmentBuilder(buf, { name: 'preset_preview.png' }));
      container.addMediaGalleryComponents(
        new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL('attachment://preset_preview.png'))
      );
    }
  } catch {
    // Preview optional
  }

  const categoryMenu = new StringSelectMenuBuilder()
    .setCustomId(`music:preset_cat:${userId}`)
    .setPlaceholder('📁 Select Theme Pack / Source...')
    .addOptions(
      Object.values(THEME_CATEGORIES).map((c) => {
        const count = Object.values(BANNER_THEMES).filter((t) => t.category === c.key).length;
        return {
          label: `${c.name} (${count})`,
          value: c.key,
          description: c.desc,
          emoji: c.emoji,
          default: c.key === activeCat,
        };
      })
    );

  const themeMenu = new StringSelectMenuBuilder()
    .setCustomId(`music:preset_select:${userId}:${activeCat}`)
    .setPlaceholder(`🎨 Select ${THEME_CATEGORIES[activeCat]?.name || 'Theme'} style...`)
    .addOptions(
      catThemes.slice(0, 25).map((t) => ({
        label: t.name,
        value: t.key,
        description: t.desc,
        emoji: t.emoji,
        default: t.key === currentKey,
      }))
    );

  const isSaved = currentKey === savedKey;
  const rowCat = new ActionRowBuilder().addComponents(categoryMenu);
  const rowDropdown = new ActionRowBuilder().addComponents(themeMenu);
  const rowButtons = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`music:preset_save:${userId}:${currentKey}`)
      .setLabel(isSaved ? 'Saved' : 'Save Preset')
      .setEmoji(isSaved ? '✅' : '💾')
      .setStyle(isSaved ? ButtonStyle.Secondary : ButtonStyle.Success)
      .setDisabled(isSaved),
    new ButtonBuilder()
      .setCustomId(`music:preset_reset:${userId}`)
      .setLabel('Reset Default')
      .setEmoji('🔄')
      .setStyle(ButtonStyle.Secondary)
  );

  container.addSeparatorComponents(new SeparatorBuilder()).addActionRowComponents(rowCat, rowDropdown, rowButtons);
  return { components: [container], files, flags: MessageFlags.IsComponentsV2 };
}

async function fetchSimilarTracks(music, player, cur, requester, mode = 'song') {
  const cleanTitle = String(cur.title || '').replace(/\(.*?\)|\[.*?\]/g, '').trim();
  const cleanAuthor = String(cur.author || '').replace(/\s*-\s*Topic\s*$/i, '').trim();

  const queries =
    mode === 'artist'
      ? [cleanAuthor, `${cleanAuthor} top songs`]
      : mode === 'vibe'
        ? [`${cleanTitle} mix`, `${cleanAuthor} hits`]
        : [`${cleanAuthor} ${cleanTitle}`, `${cleanTitle} similar`, cleanAuthor];

  const seenUris = new Set([cur.uri, ...[...player.queue].map((t) => t.uri)].filter(Boolean));
  const seenTitles = new Set([cur.title?.toLowerCase()].filter(Boolean));
  const picks = [];

  for (const q of queries.filter(Boolean)) {
    const res = await music.search(q, { requester }).catch(() => null);
    for (const t of res?.tracks || []) {
      if (picks.length >= 8) break;
      const norm = String(t.title || '').toLowerCase();
      if (seenUris.has(t.uri) || seenTitles.has(norm)) continue;
      seenUris.add(t.uri);
      seenTitles.add(norm);
      picks.push(t);
    }
    if (picks.length >= 8) break;
  }
  return picks;
}

function buildSimilarPanel(cur, userId, state) {
  const { mode, picks, selected } = state;
  const selectedSet = new Set(selected);

  const list = picks
    .map((t, i) => {
      const mark = selectedSet.has(i) ? '✅' : `\`${String(i + 1).padStart(2, '0')}.\``;
      return `${mark} **[${t.title.slice(0, 40)}](${t.uri})** — ${String(t.author || 'Unknown').slice(0, 22)} • \`${t.isStream ? 'LIVE' : formatMs(t.length)}\``;
    })
    .join('\n');

  /** @type {ActionRowBuilder<StringSelectMenuBuilder>} */
  const selectRow = new ActionRowBuilder();
  selectRow.addComponents(
    new StringSelectMenuBuilder()
      .setCustomId(`music:similar_select:${userId}`)
      .setPlaceholder(selected.length ? `✅ ${selected.length} track(s) selected — change or click Add to Queue` : '✨ Select multiple tracks to add to queue...')
      .setMinValues(1)
      .setMaxValues(picks.length)
      .addOptions(
        picks.map((t, i) => ({
          label: `${i + 1}. ${t.title}`.slice(0, 100),
          description: `${t.author || 'Unknown'} • ${t.isStream ? 'LIVE' : formatMs(t.length)}`.slice(0, 100),
          value: String(i),
          emoji: selectedSet.has(i) ? '✅' : '🎵',
          default: selectedSet.has(i),
        }))
      )
  );

  return formatReply({
    container: {
      color: '#5865F2',
      blocks: [
        `## ✨ Similar Recommendations — ${cur.title.slice(0, 40)}`,
        `> Mode: **${mode === 'artist' ? '🎤 Same Singer / Artist' : mode === 'vibe' ? '🎭 Hits & Mix' : '🎵 Song Match'}** • Selected: \`${selected.length}/${picks.length}\``,
        '---',
        list,
      ],
      buttonRows: [
        [
          { id: `music:similar_mode:${userId}:song`, label: 'Song Match', emoji: '🎵', style: mode === 'song' ? 'blue' : 'gray', disabled: mode === 'song' },
          { id: `music:similar_mode:${userId}:artist`, label: 'Singer / Artist', emoji: '🎤', style: mode === 'artist' ? 'blue' : 'gray', disabled: mode === 'artist' },
          { id: `music:similar_mode:${userId}:vibe`, label: 'Hits & Mix', emoji: '🎭', style: mode === 'vibe' ? 'blue' : 'gray', disabled: mode === 'vibe' },
        ],
        [
          { id: `music:similar_confirm:${userId}`, label: `Add to Queue (${selected.length})`, emoji: '➕', style: 'green', disabled: selected.length === 0 },
          { id: `music:similar_cancel:${userId}`, label: 'Cancel', emoji: '❌', style: 'red' },
        ],
      ],
      extraRows: [selectRow],
      footer: '1. Switch mode if needed  •  2. Select tracks in dropdown  •  3. Click Add to Queue',
    },
    secret: true,
  });
}

const LAVALINK_PAGE_SIZE = 5;

function buildLavalinkPage(client, userId, page = 0) {
  const nodes = [...client.music.shoukaku.nodes.values()].sort((a, b) => {
    const rank = (s) => (s === Constants.State.CONNECTED ? 0 : s === Constants.State.CONNECTING ? 1 : 2);
    return rank(a.state) - rank(b.state);
  });
  const onlineCount = nodes.filter((n) => n.state === Constants.State.CONNECTED).length;
  const totalPages = Math.max(1, Math.ceil(nodes.length / LAVALINK_PAGE_SIZE));
  const safePage = Math.max(0, Math.min(page, totalPages - 1));
  const slice = nodes.slice(safePage * LAVALINK_PAGE_SIZE, (safePage + 1) * LAVALINK_PAGE_SIZE);

  const lines = slice.map((n) => {
    const stateLabel =
      n.state === Constants.State.CONNECTED
        ? '🟢 Connected'
        : n.state === Constants.State.CONNECTING
          ? '🟡 Connecting'
          : '🔴 Disconnected';
    const stats = n.stats;
    const memUsed = stats?.memory ? `${Math.round(stats.memory.used / 1024 / 1024)} MB` : 'N/A';
    const cpu = stats?.cpu ? `${(stats.cpu.systemLoad * 100).toFixed(1)}%` : 'N/A';
    return [
      `**${n.name}** — ${stateLabel}`,
      `> ├─ **Players:** \`${stats?.players ?? 0}\` (\`${stats?.playingPlayers ?? 0}\` playing)`,
      `> ├─ **CPU Load:** \`${cpu}\` • **RAM:** \`${memUsed}\``,
      `> ╰─ **Uptime:** \`${stats?.uptime ? `${Math.floor(stats.uptime / 60000)}m` : 'N/A'}\``,
    ].join('\n');
  });

  return formatReply({
    container: {
      color: '#06B6D4',
      blocks: [
        `## 📡 Lavalink Audio Nodes (${onlineCount}/${nodes.length} Online)`,
        '---',
        lines.join('\n\n'),
      ],
      buttons: [
        { id: `music:lavalink_page:${userId}:${safePage - 1}`, label: 'Prev', emoji: '◀️', style: 'gray', disabled: safePage === 0 },
        { id: `music:lavalink_page:${userId}:${safePage}`, label: 'Refresh', emoji: '🔄', style: 'blue' },
        { id: `music:lavalink_page:${userId}:${safePage + 1}`, label: 'Next', emoji: '▶️', style: 'gray', disabled: safePage >= totalPages - 1 },
      ],
      footer: `Page ${safePage + 1}/${totalPages} • Showing ${slice.length} of ${nodes.length} node(s)`,
    },
  });
}

/** @type {Map<string, NodeJS.Timeout>} */
const sleepTimers = new Map();

const MOOD_PLAYLISTS = {
  chill: { name: 'Chill & Relax', emoji: '🌊', query: 'Chill Vibes Lo-Fi Chillout Music' },
  party: { name: 'Party Hits', emoji: '🎉', query: 'Top Party Hits Dance Music' },
  lofi: { name: 'Lo-Fi Beats', emoji: '☕', query: 'Lofi Hip Hop Beats To Relax Study To' },
  focus: { name: 'Deep Focus', emoji: '🧠', query: 'Deep Focus Ambient Study Instrumental' },
  workout: { name: 'Workout Energy', emoji: '💪', query: 'Gym Workout Motivation Music' },
  gaming: { name: 'Gaming Beats', emoji: '🎮', query: 'Gaming Beats EDM Electronic Phonk' },
  sad: { name: 'Sad & Acoustic', emoji: '🌧️', query: 'Sad Songs Acoustic Emotional Hits' },
  romantic: { name: 'Love & Romance', emoji: '❤️', query: 'Romantic Songs Love Pop Ballads' },
};

async function ensureMusicPremium(client, interaction) {
  const isDev = await isBotDeveloper(client, interaction.user.id);
  if (isDev || premiumDb.hasPremium(interaction.guildId, interaction.user.id)) {
    return true;
  }
  await interaction.reply({
    content: '💎 This feature requires **Alone Premium**! Use `/premium` or `/buypremium` to unlock it.',
    flags: MessageFlags.Ephemeral,
  });
  return false;
}

function ensureManageGuild(interaction) {
  if (interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
    return true;
  }
  interaction.reply({
    content: 'You need the **Manage Server** permission to use this subcommand.',
    flags: MessageFlags.Ephemeral,
  });
  return false;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('music')
    .setDescription('All-in-one music controls: tracks, queue, audio effects, settings & info.')
    .addSubcommandGroup((g) =>
      g
        .setName('track')
        .setDescription('Playback & track navigation controls')
        .addSubcommand((s) => s.setName('previous').setDescription('Play the previous track from history.'))
        .addSubcommand((s) => s.setName('replay').setDescription('Restart the currently playing track from 0:00.'))
        .addSubcommand((s) =>
          s
            .setName('seek')
            .setDescription('Jump to a specific timestamp in the current track.')
            .addStringOption((o) =>
              o.setName('time').setDescription('Timestamp (e.g. 1m30s, 45s, or seconds like 90)').setRequired(true)
            )
        )
        .addSubcommand((s) =>
          s
            .setName('forward')
            .setDescription('Fast-forward the current track by N seconds (default 10s).')
            .addIntegerOption((o) => o.setName('seconds').setDescription('Seconds to skip forward').setMinValue(1).setMaxValue(300))
        )
        .addSubcommand((s) =>
          s
            .setName('rewind')
            .setDescription('Rewind the current track by N seconds (default 10s).')
            .addIntegerOption((o) => o.setName('seconds').setDescription('Seconds to rewind').setMinValue(1).setMaxValue(300))
        )
        .addSubcommand((s) => s.setName('similar').setDescription('Queue a similar/recommended track based on the current song.'))
        .addSubcommand((s) =>
          s
            .setName('playnow')
            .setDescription('Play a song immediately (skips current track).')
            .addStringOption((o) => o.setName('query').setDescription('Song name or URL').setRequired(true))
        )
        .addSubcommand((s) => s.setName('forceskip').setDescription('Force skip the current track immediately (DJ/ManageGuild).'))
        .addSubcommand((s) => s.setName('voteskip').setDescription('Vote to skip the currently playing song.'))
    )
    .addSubcommandGroup((g) =>
      g
        .setName('queue')
        .setDescription('Queue management & playback modes')
        .addSubcommand((s) => s.setName('shuffle').setDescription('Shuffle all upcoming tracks in the queue.'))
        .addSubcommand((s) => s.setName('clear').setDescription('Clear all upcoming tracks from the queue.'))
        .addSubcommand((s) =>
          s
            .setName('remove')
            .setDescription('Remove a track at a specific queue position.')
            .addIntegerOption((o) => o.setName('position').setDescription('Track position (1, 2, 3...)').setRequired(true).setMinValue(1))
        )
        .addSubcommand((s) =>
          s
            .setName('move')
            .setDescription('Move a track from one queue position to another.')
            .addIntegerOption((o) => o.setName('from').setDescription('Current position').setRequired(true).setMinValue(1))
            .addIntegerOption((o) => o.setName('to').setDescription('New position').setRequired(true).setMinValue(1))
        )
        .addSubcommand((s) =>
          s
            .setName('skipto')
            .setDescription('Jump directly to a specific track position in the queue.')
            .addIntegerOption((o) => o.setName('position').setDescription('Track position (1, 2, 3...)').setRequired(true).setMinValue(1))
        )
        .addSubcommand((s) =>
          s
            .setName('loop')
            .setDescription('Set loop mode for the music player.')
            .addStringOption((o) =>
              o
                .setName('mode')
                .setDescription('Loop mode')
                .setRequired(true)
                .addChoices(
                  { name: 'Off', value: 'none' },
                  { name: 'Track', value: 'track' },
                  { name: 'Queue', value: 'queue' }
                )
            )
        )
        .addSubcommand((s) => s.setName('autoplay').setDescription('Toggle automatic related tracks when the queue finishes.'))
        .addSubcommand((s) => s.setName('clearinactive').setDescription('Remove queued tracks requested by users who left the VC.'))
        .addSubcommand((s) =>
          s
            .setName('bump')
            .setDescription('Move a queued track to the top (#1) of the queue.')
            .addIntegerOption((o) => o.setName('position').setDescription('Track position (2, 3...)').setRequired(true).setMinValue(2))
        )
        .addSubcommand((s) =>
          s
            .setName('artistradio')
            .setDescription('Queue up to 10 top songs by an artist.')
            .addStringOption((o) => o.setName('artist').setDescription('Artist / singer name').setRequired(true))
        )
    )
    .addSubcommandGroup((g) =>
      g
        .setName('audio')
        .setDescription('Audio filters, speed & sleep timer')
        .addSubcommand((s) =>
          s
            .setName('filter')
            .setDescription('Apply an audio equalizer/filter preset (Premium).')
            .addStringOption((o) =>
              o
                .setName('preset')
                .setDescription('Filter preset (type to search all 28 presets, or "reset"/"off")')
                .setRequired(true)
                .setAutocomplete(true)
            )
        )
        .addSubcommand((s) =>
          s
            .setName('speed')
            .setDescription('Adjust playback speed (0.5x to 2.0x).')
            .addNumberOption((o) =>
              o.setName('rate').setDescription('Speed multiplier (e.g. 1.0, 1.25, 0.85)').setRequired(true).setMinValue(0.5).setMaxValue(2.0)
            )
        )
        .addSubcommand((s) =>
          s
            .setName('pitch')
            .setDescription('Adjust audio pitch (0.5x to 2.0x).')
            .addNumberOption((o) =>
              o.setName('rate').setDescription('Pitch multiplier (e.g. 1.0, 1.2, 0.85)').setRequired(true).setMinValue(0.5).setMaxValue(2.0)
            )
        )
        .addSubcommand((s) =>
          s
            .setName('sleep')
            .setDescription('Set a sleep timer to automatically stop playback and leave VC.')
            .addStringOption((o) =>
              o.setName('duration').setDescription('Time (e.g. 15m, 30m, 1h, or "off" to cancel)').setRequired(true)
            )
        )
    )
    .addSubcommandGroup((g) =>
      g
        .setName('config')
        .setDescription('Voice connection, DJ role, 24/7 mode & request channel')
        .addSubcommand((s) => s.setName('join').setDescription('Make the bot join your current voice channel.'))
        .addSubcommand((s) => s.setName('leave').setDescription('Disconnect the bot from the voice channel.'))
        .addSubcommand((s) =>
          s
            .setName('dj')
            .setDescription('Set or clear the DJ role required to control music (Manage Server).')
            .addRoleOption((o) => o.setName('role').setDescription('DJ role (omit to clear DJ restriction)').setRequired(false))
        )
        .addSubcommand((s) =>
          s
            .setName('channel')
            .setDescription('Restrict all music commands to one text channel (omit to allow everywhere).')
            .addChannelOption((o) =>
              o
                .setName('channel')
                .setDescription('Channel for music commands (omit to remove restriction)')
                .addChannelTypes(ChannelType.GuildText)
                .setRequired(false)
            )
        )
        .addSubcommand((s) => s.setName('247').setDescription('Toggle 24/7 voice channel mode for this server (Premium).'))
        .addSubcommand((s) => s.setName('forcefix').setDescription('Reconnect the voice player and resume the current track.'))
        .addSubcommand((s) =>
          s
            .setName('defaultvolume')
            .setDescription('Set the server’s default music volume (1-150%, Manage Server).')
            .addIntegerOption((o) => o.setName('volume').setDescription('Default volume (1-150)').setRequired(true).setMinValue(1).setMaxValue(150))
        )
    )
    .addSubcommandGroup((g) =>
      g
        .setName('info')
        .setDescription('Search, lyrics, history, DMs & audio node status')
        .addSubcommand((s) =>
          s
            .setName('search')
            .setDescription('Search for a song and pick from the top 5 results.')
            .addStringOption((o) => o.setName('query').setDescription('Song name to search').setRequired(true))
        )
        .addSubcommand((s) =>
          s
            .setName('lyrics')
            .setDescription('Fetch lyrics for the currently playing song or a custom query.')
            .addStringOption((o) => o.setName('query').setDescription('Song name (defaults to currently playing)').setRequired(false))
        )
        .addSubcommand((s) => s.setName('grab').setDescription('Save the currently playing song into your DMs.'))
        .addSubcommand((s) => s.setName('history').setDescription('View recently played tracks in this server.'))
        .addSubcommand((s) => s.setName('lavalink').setDescription('View live Lavalink / Nodelink audio node status & stats.'))
        .addSubcommand((s) =>
          s
            .setName('mood')
            .setDescription('Play a curated Mood / Vibe playlist mix.')
            .addStringOption((o) =>
              o
                .setName('vibe')
                .setDescription('Mood preset (omit to pick from dropdown)')
                .setRequired(false)
                .addChoices(...Object.entries(MOOD_PLAYLISTS).map(([value, m]) => ({ name: `${m.emoji} ${m.name}`, value })))
            )
        )
    ),
  category: 'music',
  cooldown: 2,

  async execute(client, interaction) {
    const group = interaction.options.getSubcommandGroup();
    const sub = interaction.options.getSubcommand();

    // ── TRACK GROUP ──
    if (group === 'track') {
      if (sub === 'previous') {
        const ctx = await requireMusicContext(client, interaction, { requirePlayer: true, requireDJ: true });
        if (!ctx) return;
        const prev = ctx.player.queue.previous?.[0];
        if (!prev) {
          return interaction.reply({ content: '⏮️ No previous track found.', flags: MessageFlags.Ephemeral });
        }
        ctx.player.queue.unshift(prev);
        await ctx.player.skip();
        return interaction.reply({ content: `⏮️ Playing previous: **${prev.title}**.` });
      }

      if (sub === 'replay') {
        const ctx = await requireMusicContext(client, interaction, { requirePlayer: true, requirePlaying: true, requireDJ: true });
        if (!ctx) return;
        await ctx.player.seek(0);
        return interaction.reply({ content: `🔁 Replaying **${ctx.player.queue.current.title}** from the start.` });
      }

      if (sub === 'seek') {
        const ctx = await requireMusicContext(client, interaction, { requirePlayer: true, requirePlaying: true, requireDJ: true });
        if (!ctx) return;
        const raw = interaction.options.getString('time').trim();
        const ms = /^\d+$/.test(raw) ? Number(raw) * 1000 : parseDuration(raw);
        const len = ctx.player.queue.current.length || 0;
        if (ms == null || ms < 0 || ms > len) {
          return interaction.reply({
            content: 'Invalid timestamp for this track! Use e.g. `1m30s` or `45s`.',
            flags: MessageFlags.Ephemeral,
          });
        }
        await ctx.player.seek(ms);
        return interaction.reply({ content: `⏩ Seeked to **${raw}**.` });
      }

      if (sub === 'forward') {
        const ctx = await requireMusicContext(client, interaction, { requirePlayer: true, requirePlaying: true, requireDJ: true });
        if (!ctx) return;
        const sec = interaction.options.getInteger('seconds') ?? 10;
        const len = ctx.player.queue.current.length || 0;
        const target = Math.min(len, (ctx.player.position || 0) + sec * 1000);
        await ctx.player.seek(target);
        return interaction.reply({ content: `⏩ Fast-forwarded **${sec}s** (now at \`${formatMs(target)}\`).` });
      }

      if (sub === 'rewind') {
        const ctx = await requireMusicContext(client, interaction, { requirePlayer: true, requirePlaying: true, requireDJ: true });
        if (!ctx) return;
        const sec = interaction.options.getInteger('seconds') ?? 10;
        const target = Math.max(0, (ctx.player.position || 0) - sec * 1000);
        await ctx.player.seek(target);
        return interaction.reply({ content: `⏪ Rewound **${sec}s** (now at \`${formatMs(target)}\`).` });
      }

      if (sub === 'similar') {
        const ctx = await requireMusicContext(client, interaction, { requirePlayer: true, requirePlaying: true });
        if (!ctx) return;
        const cur = ctx.player.queue.current;
        await interaction.deferReply({ flags: MessageFlags.Ephemeral });

        const picks = await fetchSimilarTracks(ctx.music, ctx.player, cur, interaction.user, 'song');
        if (picks.length === 0) {
          return interaction.editReply({ content: '❌ Could not find fresh similar tracks right now.' });
        }

        const state = { mode: 'song', picks, selected: [] };
        ctx.player.data.set(`similar:${interaction.user.id}`, state);
        return interaction.editReply(
          /** @type {import('discord.js').InteractionEditReplyOptions} */ (buildSimilarPanel(cur, interaction.user.id, state))
        );
      }

      if (sub === 'playnow') {
        const ctx = await requireMusicContext(client, interaction, { requirePlayer: false, requireDJ: true });
        if (!ctx) return;
        const query = interaction.options.getString('query').trim();
        await interaction.deferReply();
        let player = ctx.player;
        if (!player) {
          player = await ctx.music.createPlayer({
            guildId: interaction.guildId,
            voiceId: ctx.voiceChannel.id,
            textId: interaction.channelId,
            deaf: true,
            volume: musicDb.getSettings(interaction.guildId).default_volume,
          });
        }
        const res = await ctx.music.search(query, { requester: interaction.user }).catch(() => null);
        const track = res?.tracks?.[0];
        if (!track) {
          return interaction.editReply({ content: `❌ No results found for **${query}**.` });
        }
        player.queue.unshift(track);
        if (player.playing || player.paused) await player.skip();
        else await player.play();
        return interaction.editReply(
          /** @type {import('discord.js').InteractionEditReplyOptions} */ (
            formatReply({
              container: {
                color: '#5865F2',
                blocks: [`⚡ Playing now: **[${track.title}](${track.uri})** (\`${track.isStream ? 'LIVE' : formatMs(track.length)}\`)`],
              },
            })
          )
        );
      }

      if (sub === 'forceskip') {
        const ctx = await requireMusicContext(client, interaction, { requirePlayer: true, requirePlaying: true, requireDJ: true });
        if (!ctx) return;
        const title = ctx.player.queue.current.title;
        await ctx.player.skip();
        return interaction.reply({ content: `⏭️ Force-skipped **${title}**.` });
      }

      if (sub === 'voteskip') {
        const ctx = await requireMusicContext(client, interaction, { requirePlayer: true, requirePlaying: true });
        if (!ctx) return;
        const humans = ctx.voiceChannel.members.filter((m) => !m.user.bot).size;
        const required = Math.max(1, Math.ceil(humans / 2));
        const key = `${interaction.guildId}:${ctx.player.queue.current.uri}`;
        if (!client.voteSkips.has(key)) client.voteSkips.set(key, new Set());
        const voters = client.voteSkips.get(key);
        if (voters.has(interaction.user.id)) {
          return interaction.reply({ content: 'You already voted to skip this track!', flags: MessageFlags.Ephemeral });
        }
        voters.add(interaction.user.id);
        if (voters.size >= required) {
          client.voteSkips.delete(key);
          const title = ctx.player.queue.current.title;
          await ctx.player.skip();
          return interaction.reply({ content: `⏭️ Vote passed (**${voters.size}/${required}**)! Skipped **${title}**.` });
        }
        return interaction.reply({ content: `🗳️ Vote recorded (**${voters.size}/${required}** needed to skip).` });
      }
    }

    // ── QUEUE GROUP ──
    if (group === 'queue') {
      if (sub === 'shuffle') {
        const ctx = await requireMusicContext(client, interaction, { requirePlayer: true, requireDJ: true });
        if (!ctx) return;
        if (ctx.player.queue.size < 2) {
          return interaction.reply({ content: 'Need at least **2** upcoming tracks to shuffle.', flags: MessageFlags.Ephemeral });
        }
        ctx.player.queue.shuffle();
        return interaction.reply({ content: `🔀 Shuffled **${ctx.player.queue.size}** track(s).` });
      }

      if (sub === 'clear') {
        const ctx = await requireMusicContext(client, interaction, { requirePlayer: true, requireDJ: true });
        if (!ctx) return;
        const count = ctx.player.queue.size;
        ctx.player.queue.clear();
        return interaction.reply({ content: `🗑️ Cleared **${count}** upcoming track(s) from the queue.` });
      }

      if (sub === 'remove') {
        const ctx = await requireMusicContext(client, interaction, { requirePlayer: true, requireDJ: true });
        if (!ctx) return;
        const pos = interaction.options.getInteger('position');
        if (pos > ctx.player.queue.size) {
          return interaction.reply({
            content: `Queue only has **${ctx.player.queue.size}** upcoming track(s).`,
            flags: MessageFlags.Ephemeral,
          });
        }
        const [removed] = ctx.player.queue.splice(pos - 1, 1);
        return interaction.reply({ content: `🗑️ Removed **#${pos} — ${removed.title}** from the queue.` });
      }

      if (sub === 'move') {
        const ctx = await requireMusicContext(client, interaction, { requirePlayer: true, requireDJ: true });
        if (!ctx) return;
        const from = interaction.options.getInteger('from');
        const to = interaction.options.getInteger('to');
        const size = ctx.player.queue.size;
        if (from > size || to > size) {
          return interaction.reply({
            content: `Positions must be between \`1\` and \`${size}\`.`,
            flags: MessageFlags.Ephemeral,
          });
        }
        const [track] = ctx.player.queue.splice(from - 1, 1);
        ctx.player.queue.splice(to - 1, 0, track);
        return interaction.reply({ content: `↕️ Moved **${track.title}** from \`#${from}\` to \`#${to}\`.` });
      }

      if (sub === 'skipto') {
        const ctx = await requireMusicContext(client, interaction, { requirePlayer: true, requirePlaying: true, requireDJ: true });
        if (!ctx) return;
        const pos = interaction.options.getInteger('position');
        if (pos > ctx.player.queue.size) {
          return interaction.reply({
            content: `Queue only has **${ctx.player.queue.size}** upcoming track(s).`,
            flags: MessageFlags.Ephemeral,
          });
        }
        const target = ctx.player.queue[pos - 1];
        ctx.player.queue.splice(0, pos - 1);
        await ctx.player.skip();
        return interaction.reply({ content: `⏭️ Jumped to **#${pos} — ${target.title}**.` });
      }

      if (sub === 'loop') {
        const ctx = await requireMusicContext(client, interaction, { requirePlayer: true, requireDJ: true });
        if (!ctx) return;
        const mode = interaction.options.getString('mode');
        ctx.player.setLoop(mode);
        return interaction.reply({ content: `🔁 Loop mode set to **${mode.toUpperCase()}**.` });
      }

      if (sub === 'autoplay') {
        const ctx = await requireMusicContext(client, interaction, { requirePlayer: false, requireDJ: true });
        if (!ctx) return;
        const cur = musicDb.getSettings(interaction.guildId).autoplay;
        const next = !cur;
        musicDb.updateSettings(interaction.guildId, { autoplay: next });
        return interaction.reply({
          content: next
            ? '♾️ **Autoplay Enabled!** Similar tracks will play automatically when the queue ends.'
            : '⏹️ **Autoplay Disabled.**',
        });
      }

      if (sub === 'clearinactive') {
        const ctx = await requireMusicContext(client, interaction, { requirePlayer: true, requireDJ: true });
        if (!ctx) return;
        const activeIds = new Set(ctx.voiceChannel.members.map((m) => m.id));
        const kept = [...ctx.player.queue].filter((t) => !t.requester?.id || activeIds.has(t.requester.id));
        const removedCount = ctx.player.queue.size - kept.length;
        ctx.player.queue.clear();
        if (kept.length > 0) ctx.player.queue.add(kept);
        return interaction.reply({
          content:
            removedCount > 0
              ? `🧹 Removed **${removedCount}** track(s) requested by users who left the voice channel.`
              : '✅ All queued tracks belong to members currently in the voice channel.',
        });
      }

      if (sub === 'bump') {
        const ctx = await requireMusicContext(client, interaction, { requirePlayer: true, requireDJ: true });
        if (!ctx) return;
        const pos = interaction.options.getInteger('position');
        if (pos > ctx.player.queue.size) {
          return interaction.reply({ content: `Queue only has **${ctx.player.queue.size}** upcoming track(s).`, flags: MessageFlags.Ephemeral });
        }
        const [track] = ctx.player.queue.splice(pos - 1, 1);
        ctx.player.queue.unshift(track);
        return interaction.reply({ content: `🔝 Bumped **${track.title}** from \`#${pos}\` to \`#1\`!` });
      }

      if (sub === 'artistradio') {
        const ctx = await requireMusicContext(client, interaction, { requirePlayer: false });
        if (!ctx) return;
        const artist = interaction.options.getString('artist').trim();
        await interaction.deferReply();
        const res = await ctx.music.search(artist, { requester: interaction.user }).catch(() => null);
        const tracks = res?.tracks?.slice(0, 10) || [];
        if (!tracks.length) {
          return interaction.editReply({ content: `❌ No tracks found for artist **${artist}**.` });
        }
        let player = ctx.player;
        const wasPlaying = Boolean(player && (player.playing || player.paused));
        if (!player) {
          player = await ctx.music.createPlayer({
            guildId: interaction.guildId,
            voiceId: ctx.voiceChannel.id,
            textId: interaction.channelId,
            deaf: true,
            volume: musicDb.getSettings(interaction.guildId).default_volume,
          });
        }
        player.queue.add(tracks);
        if (!player.playing && !player.paused) await player.play();
        return interaction.editReply(
          /** @type {import('discord.js').InteractionEditReplyOptions} */ (
            formatReply({
              container: {
                color: '#5865F2',
                blocks: [
                  wasPlaying
                    ? `📻 Added **${artist} Radio** (**${tracks.length}** tracks) to the queue — will play after the current queue!`
                    : `📻 Started **${artist} Radio** — joined <#${ctx.voiceChannel.id}> and queued **${tracks.length}** tracks!`,
                ],
              },
            })
          )
        );
      }
    }

    // ── AUDIO GROUP ──
    if (group === 'audio') {
      if (sub === 'filter') {
        if (!(await ensureMusicPremium(client, interaction))) return;
        const ctx = await requireMusicContext(client, interaction, { requirePlayer: true, requirePlaying: true, requireDJ: true });
        if (!ctx) return;
        const rawKey = String(interaction.options.getString('preset') || '').trim().toLowerCase();
        const key = rawKey === 'reset' ? 'off' : rawKey;
        const preset = FILTER_PRESETS[key];
        if (!preset) {
          return interaction.reply({
            content: `❌ Unknown filter preset \`${rawKey}\`. Available: ${Object.keys(FILTER_PRESETS).map((k) => `\`${k}\``).join(', ')}`,
            flags: MessageFlags.Ephemeral,
          });
        }
        await ctx.player.shoukaku.setFilters(preset.data);
        return interaction.reply({ content: `🎛️ Audio filter set to **${preset.label}**.` });
      }

      if (sub === 'speed') {
        const ctx = await requireMusicContext(client, interaction, { requirePlayer: true, requirePlaying: true, requireDJ: true });
        if (!ctx) return;
        const rate = interaction.options.getNumber('rate');
        await ctx.player.shoukaku.setFilters({ timescale: { speed: rate, pitch: 1.0, rate: 1.0 } });
        return interaction.reply({ content: `⚡ Playback speed set to **${rate}x**.` });
      }

      if (sub === 'pitch') {
        const ctx = await requireMusicContext(client, interaction, { requirePlayer: true, requirePlaying: true, requireDJ: true });
        if (!ctx) return;
        const rate = interaction.options.getNumber('rate');
        await ctx.player.shoukaku.setFilters({ timescale: { speed: 1.0, pitch: rate, rate: 1.0 } });
        return interaction.reply({ content: `🎚️ Audio pitch set to **${rate}x**.` });
      }

      if (sub === 'sleep') {
        const ctx = await requireMusicContext(client, interaction, { requirePlayer: true, requireDJ: true });
        if (!ctx) return;
        const raw = interaction.options.getString('duration').trim().toLowerCase();
        const existing = sleepTimers.get(interaction.guildId);
        if (existing) {
          clearTimeout(existing);
          sleepTimers.delete(interaction.guildId);
        }
        if (raw === 'off' || raw === 'cancel') {
          return interaction.reply({ content: '⏰ Sleep timer cancelled.' });
        }
        const ms = parseDuration(raw);
        if (!ms || ms < 30000 || ms > 12 * 3600 * 1000) {
          return interaction.reply({
            content: 'Invalid duration! Use e.g. `15m`, `30m`, `1h` (30s to 12h), or `off`.',
            flags: MessageFlags.Ephemeral,
          });
        }
        const timer = setTimeout(async () => {
          sleepTimers.delete(interaction.guildId);
          const p = client.music?.players?.get(interaction.guildId);
          if (p) {
            p.queue.clear();
            await p.destroy().catch(() => {});
          }
        }, ms);
        sleepTimers.set(interaction.guildId, timer);
        const endsAt = Math.floor((Date.now() + ms) / 1000);
        return interaction.reply({ content: `🌙 **Sleep Timer Set!** Playback will stop <t:${endsAt}:R>.` });
      }
    }

    // ── CONFIG GROUP ──
    if (group === 'config') {
      if (sub === 'join') {
        const ctx = await requireMusicContext(client, interaction, { requirePlayer: false });
        if (!ctx) return;
        if (ctx.player) {
          return interaction.reply({ content: `🔊 Already connected to <#${ctx.player.voiceId}>.` });
        }
        await ctx.music.createPlayer({
          guildId: interaction.guildId,
          voiceId: ctx.voiceChannel.id,
          textId: interaction.channelId,
          deaf: true,
          volume: musicDb.getSettings(interaction.guildId).default_volume,
        });
        return interaction.reply({ content: `🔊 Joined **${ctx.voiceChannel.name}**.` });
      }

      if (sub === 'leave') {
        const ctx = await requireMusicContext(client, interaction, { requirePlayer: true, requireDJ: true });
        if (!ctx) return;
        ctx.player.queue.clear();
        await ctx.player.destroy().catch(() => {});
        return interaction.reply({ content: '👋 Disconnected from the voice channel.' });
      }

      if (sub === 'dj') {
        if (!ensureManageGuild(interaction)) return;
        const role = interaction.options.getRole('role');
        musicDb.updateSettings(interaction.guildId, { dj_role_id: role ? role.id : null });
        return interaction.reply({
          content: role
            ? `🎧 DJ Role set to <@&${role.id}>.`
            : '🎧 DJ Role cleared — anyone in the voice channel can control playback.',
        });
      }

      if (sub === 'setup') {
        if (!ensureManageGuild(interaction)) return;
        const picked = interaction.options.getChannel('channel');
        if (picked) {
          const ch = interaction.guild?.channels.cache.get(picked.id);
          if (!ch || !ch.isTextBased() || ch.isDMBased()) {
            return interaction.reply({ content: 'Please select a valid text, voice, or stage channel.', flags: MessageFlags.Ephemeral });
          }
          await deployDjConsole(ch, interaction.guildId, LEO_FILTERS);
          return interaction.reply({ content: `✅ Dedicated **DJ Studio** deployed in ${ch}!`, flags: MessageFlags.Ephemeral });
        }

        // MuseHeart-style interactive DJ / Song-Request Channel setup panel
        const expiresUnix = Math.floor((Date.now() + 45000) / 1000);
        const curId = musicDb.getSettings(interaction.guildId).request_channel_id;
        const selectRow = new ActionRowBuilder().addComponents(
          new ChannelSelectMenuBuilder()
            .setCustomId(`music:setup_pick:${interaction.user.id}`)
            .setPlaceholder('Select an existing channel for song requests...')
            .addChannelTypes(ChannelType.GuildText, ChannelType.GuildVoice, ChannelType.GuildStageVoice)
        );
        const btnRow = new ActionRowBuilder().addComponents(
          new ButtonBuilder().setCustomId(`music:setup_create:${interaction.user.id}:text`).setEmoji('💬').setLabel('Create Text Channel').setStyle(ButtonStyle.Secondary),
          new ButtonBuilder().setCustomId(`music:setup_create:${interaction.user.id}:voice`).setEmoji('🔊').setLabel('Create Voice Channel').setStyle(ButtonStyle.Secondary),
          new ButtonBuilder().setCustomId(`music:setup_create:${interaction.user.id}:stage`).setEmoji('🎙️').setLabel('Create Stage Channel').setStyle(ButtonStyle.Secondary),
          new ButtonBuilder().setCustomId(`music:setup_disable:${interaction.user.id}`).setEmoji('🔕').setLabel('Disable').setStyle(ButtonStyle.Secondary).setDisabled(!curId),
          new ButtonBuilder().setCustomId(`music:setup_cancel:${interaction.user.id}`).setEmoji('❌').setLabel('Cancel').setStyle(ButtonStyle.Danger)
        );
        const panel = new ContainerBuilder()
          .setAccentColor(0x5865f2)
          .addTextDisplayComponents(
            new TextDisplayBuilder().setContent(
              `### 🎧 Setup Song-Request Channel\n` +
                `Select an existing channel below or click a button to create a new dedicated DJ channel.\n` +
                `-# Current: ${curId ? `<#${curId}>` : '*Not set*'}  •  Please choose <t:${expiresUnix}:R>.`
            )
          )
          .addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small).setDivider(true))
          .addActionRowComponents(selectRow, btnRow);
        return interaction.reply({ components: [panel], flags: MessageFlags.IsComponentsV2 });
      }

      if (sub === 'channel') {
        if (!ensureManageGuild(interaction)) return;
        const picked = interaction.options.getChannel('channel');
        musicDb.updateSettings(interaction.guildId, { music_channel_id: picked?.id || null });
        return interaction.reply({
          content: picked
            ? `🎵 Music commands restricted to ${picked}.`
            : '🎵 Music channel restriction cleared — allowed everywhere.',
          flags: MessageFlags.Ephemeral,
        });
      }

      if (sub === '247') {
        if (!ensureManageGuild(interaction)) return;
        if (!(await ensureMusicPremium(client, interaction))) return;
        const ctx = await requireMusicContext(client, interaction, { requirePlayer: false });
        if (!ctx) return;
        const cur = musicDb.getSettings(interaction.guildId).twenty_four_seven;
        const next = !cur;
        if (next && !ctx.player) {
          await ctx.music.createPlayer({
            guildId: interaction.guildId,
            voiceId: ctx.voiceChannel.id,
            textId: interaction.channelId,
            deaf: true,
            volume: musicDb.getSettings(interaction.guildId).default_volume,
          });
        }
        musicDb.updateSettings(interaction.guildId, {
          twenty_four_seven: next,
          voice_channel_id: next ? ctx.voiceChannel.id : null,
          text_channel_id: next ? interaction.channelId : null,
        });
        return interaction.reply({
          content: next
            ? `🌙 **24/7 Mode Enabled!** I will stay in <#${ctx.voiceChannel.id}> permanently.`
            : '☀️ **24/7 Mode Disabled.**',
        });
      }

      if (sub === 'theme') {
        if (!ensureManageGuild(interaction)) return;
        const preset = interaction.options.getString('preset');
        await interaction.deferReply();
        if (preset && BANNER_THEMES[preset]) {
          musicDb.updateSettings(interaction.guildId, { banner_theme: preset, theme_locked: true });
          const activePlayer = client.music?.players?.get(interaction.guildId);
          if (activePlayer?.queue?.current) {
            await refreshNowPlayingMessage(client, activePlayer, { reRenderBanner: true });
          }
        }
        const payload = await buildPresetPanel(interaction.guildId, interaction.user.id, preset || null);
        return interaction.editReply(payload);
      }

      if (sub === 'defaultvolume') {
        if (!ensureManageGuild(interaction)) return;
        const vol = interaction.options.getInteger('volume');
        musicDb.updateSettings(interaction.guildId, { default_volume: vol });
        const player = client.music?.players?.get(interaction.guildId);
        if (player) player.setVolume(vol);
        return interaction.reply({ content: `🔊 Default server volume set to **${vol}%**.` });
      }

      if (sub === 'forcefix') {
        const ctx = await requireMusicContext(client, interaction, { requirePlayer: true, requireDJ: true });
        if (!ctx) return;
        const cur = ctx.player.queue.current;
        const pos = ctx.player.position || 0;
        const upcoming = [...ctx.player.queue];
        const loop = ctx.player.loop || 'none';
        const volume = ctx.player.volume ?? musicDb.getSettings(interaction.guildId).default_volume;
        await ctx.player.destroy();
        const fresh = await ctx.music.createPlayer({
          guildId: interaction.guildId,
          voiceId: ctx.voiceChannel.id,
          textId: interaction.channelId,
          deaf: true,
          volume,
        });
        fresh.setLoop(loop);
        if (cur) {
          fresh.queue.add(cur);
          if (upcoming.length > 0) fresh.queue.add(upcoming);
          await fresh.play();
          if (pos > 2000 && !cur.isStream) {
            setTimeout(() => fresh.seek(pos).catch(() => {}), 800);
          }
        }
        return interaction.reply({ content: '🔧 Reconnected voice player and restored your queue!' });
      }
    }

    // ── INFO GROUP ──
    if (group === 'info') {
      if (sub === 'search') {
        const ctx = await requireMusicContext(client, interaction, { requirePlayer: false });
        if (!ctx) return;
        const query = interaction.options.getString('query').trim();
        await interaction.deferReply({ flags: MessageFlags.Ephemeral });
        const res = await ctx.music.search(query, { requester: interaction.user }).catch(() => null);
        const tracks = res?.tracks?.slice(0, 5) || [];
        if (tracks.length === 0) {
          return interaction.editReply({ content: `❌ No results found for **${query}**.` });
        }
        /** @type {ActionRowBuilder<StringSelectMenuBuilder>} */
        const row = new ActionRowBuilder();
        row.addComponents(
          new StringSelectMenuBuilder()
            .setCustomId(`music:search_pick:${interaction.user.id}`)
            .setPlaceholder('Choose a track to play...')
            .addOptions(
              tracks.map((t, i) => ({
                label: `${i + 1}. ${t.title}`.slice(0, 100),
                description: `${t.author} • ${t.isStream ? 'LIVE' : formatMs(t.length)}`.slice(0, 100),
                value: t.uri.slice(0, 100),
              }))
            )
        );
        return interaction.editReply(
          /** @type {import('discord.js').InteractionEditReplyOptions} */ (
            formatReply({
              container: {
                color: '#5865F2',
                blocks: [
                  `## 🔍 Search Results — ${query}`,
                  '---',
                  tracks.map((t, i) => `\`${i + 1}.\` **${t.title}** — ${t.author}`).join('\n'),
                ],
                extraRows: [row],
              },
            })
          )
        );
      }

      if (sub === 'lyrics') {
        let query = interaction.options.getString('query')?.trim();
        if (!query) {
          const player = client.music?.players?.get(interaction.guildId);
          const cur = player?.queue?.current;
          if (!cur) {
            return interaction.reply({ content: 'Provide a song `query` or play a track first!', flags: MessageFlags.Ephemeral });
          }
          query = `${cur.author} ${cur.title}`.replace(/\(.*?\)|\[.*?\]/g, '').trim();
        }
        await interaction.deferReply();
        try {
          const res = await fetch(`https://lrclib.net/api/search?q=${encodeURIComponent(query)}`);
          const items = res.ok ? await res.json() : [];
          const match = Array.isArray(items) ? items.find((i) => i.plainLyrics) : null;
          if (!match) {
            return interaction.editReply({ content: `❌ No lyrics found for **${query}**.` });
          }
          const text = String(match.plainLyrics).slice(0, 3900);
          return interaction.editReply(
            /** @type {import('discord.js').InteractionEditReplyOptions} */ (
              formatReply({
                container: {
                  color: '#5865F2',
                  blocks: [
                    `## 🎤 ${match.trackName || query} — ${match.artistName || ''}`.trim(),
                    '---',
                    text,
                  ],
                  footer: 'Lyrics via LRCLIB',
                },
              })
            )
          );
        } catch {
          return interaction.editReply({ content: '❌ Could not fetch lyrics right now.' });
        }
      }

      if (sub === 'grab') {
        const ctx = await requireMusicContext(client, interaction, { requirePlayer: true, requirePlaying: true });
        if (!ctx) return;
        const track = ctx.player.queue.current;
        const payload = formatReply({
          container: {
            color: '#5865F2',
            blocks: [
              `## 🎵 [${track.title}](${track.uri || 'https://discord.com'})`,
              '---',
              [
                `> **Artist:** ${track.author || 'Unknown'}`,
                `> **Duration:** \`${track.isStream ? 'LIVE' : formatMs(track.length)}\``,
                `> **Server:** ${interaction.guild?.name || 'Unknown'}`,
                `> **Link:** ${track.uri}`,
              ].join('\n'),
            ],
          },
        });
        try {
          await interaction.user.send(/** @type {import('discord.js').MessageCreateOptions} */ (payload));
          return interaction.reply({ content: `📩 Sent **${track.title}** to your DMs!`, flags: MessageFlags.Ephemeral });
        } catch {
          return interaction.reply({
            content: '❌ Could not DM you! Please enable DMs from server members.',
            flags: MessageFlags.Ephemeral,
          });
        }
      }

      if (sub === 'history') {
        const items = musicDb.getHistory(interaction.guildId, 15);
        const body =
          items.length > 0
            ? items
                .map((t, i) => `\`${i + 1}.\` **[${t.title.slice(0, 45)}](${t.uri})** (\`${formatMs(t.length)}\`) • <t:${t.played_at}:R>`)
                .join('\n')
            : 'No tracks have been played in this server yet.';
        return interaction.reply(
          /** @type {import('discord.js').InteractionReplyOptions} */ (
            formatReply({
              container: {
                color: '#5865F2',
                blocks: [`## 🕒 Recently Played — ${interaction.guild?.name || 'Server'}`, '---', body],
              },
            })
          )
        );
      }

      if (sub === 'lavalink') {
        if (!client.music) {
          return interaction.reply({ content: '🎵 Music engine is offline.', flags: MessageFlags.Ephemeral });
        }
        const nodes = [...client.music.shoukaku.nodes.values()];
        if (nodes.length === 0) {
          return interaction.reply({ content: 'No Lavalink nodes configured.', flags: MessageFlags.Ephemeral });
        }
        return interaction.reply(
          /** @type {import('discord.js').InteractionReplyOptions} */ (buildLavalinkPage(client, interaction.user.id, 0))
        );
      }

      if (sub === 'mood') {
        const ctx = await requireMusicContext(client, interaction, { requirePlayer: false });
        if (!ctx) return;

        const vibeKey = interaction.options.getString('vibe');
        if (!vibeKey) {
          /** @type {ActionRowBuilder<StringSelectMenuBuilder>} */
          const row = new ActionRowBuilder();
          row.addComponents(
            new StringSelectMenuBuilder()
              .setCustomId(`music:mood_pick:${interaction.user.id}`)
              .setPlaceholder('Select a Mood / Vibe...')
              .addOptions(
                Object.entries(MOOD_PLAYLISTS).map(([value, m]) => ({
                  label: m.name,
                  value,
                  emoji: m.emoji,
                  description: `Queue ${m.name} tracks`,
                }))
              )
          );
          return interaction.reply(
            /** @type {import('discord.js').InteractionReplyOptions} */ (
              formatReply({
                container: {
                  color: '#5865F2',
                  blocks: ['## 🎭 Select a Music Mood', '---', 'Pick a vibe below to queue curated tracks into your voice channel!'],
                  extraRows: [row],
                },
                secret: true,
              })
            )
          );
        }

        const mood = MOOD_PLAYLISTS[vibeKey];
        await interaction.deferReply();
        const res = await ctx.music.search(mood.query, { requester: interaction.user }).catch(() => null);
        const tracks = res?.tracks?.slice(0, 8) || [];
        if (!tracks.length) {
          return interaction.editReply({ content: `❌ Could not load tracks for **${mood.name}**.` });
        }
        let player = ctx.player;
        if (!player) {
          player = await ctx.music.createPlayer({
            guildId: interaction.guildId,
            voiceId: ctx.voiceChannel.id,
            textId: interaction.channelId,
            deaf: true,
            volume: musicDb.getSettings(interaction.guildId).default_volume,
          });
        }
        player.queue.add(tracks);
        if (!player.playing && !player.paused) await player.play();
        return interaction.editReply(
          /** @type {import('discord.js').InteractionEditReplyOptions} */ (
            formatReply({
              container: {
                color: '#5865F2',
                blocks: [`${mood.emoji} Queued **${tracks.length}** **${mood.name}** tracks!`],
              },
            })
          )
        );
      }
    }
  },

  async autocomplete(client, interaction) {
    const focused = String(interaction.options.getFocused() || '').toLowerCase();
    const items = Object.entries(FILTER_PRESETS)
      .filter(([key, f]) => key.includes(focused) || f.label.toLowerCase().includes(focused))
      .slice(0, 25)
      .map(([value, f]) => ({ name: `${f.label} (${value})`, value }));
    return interaction.respond(items);
  },

  async handleAction(client, interaction) {
    const [, action, ownerId, extra] = interaction.customId.split(':');
    if (ownerId && interaction.user.id !== ownerId) {
      return interaction.reply({ content: 'Only the command user can use this control.', flags: MessageFlags.Ephemeral });
    }

    if (action === 'lavalink_page' && interaction.isButton()) {
      if (!client.music) {
        return interaction.update({ content: '🎵 Music engine is offline.', components: [] });
      }
      const page = Number(extra) || 0;
      return interaction.update(
        /** @type {import('discord.js').InteractionUpdateOptions} */ (buildLavalinkPage(client, interaction.user.id, page))
      );
    }

    if (action === 'preset_cat' && interaction.isStringSelectMenu()) {
      await interaction.deferUpdate();
      const cat = interaction.values[0];
      const first = Object.values(BANNER_THEMES).find((t) => t.category === cat)?.key || null;
      const payload = await buildPresetPanel(interaction.guildId, interaction.user.id, first, cat);
      return interaction.editReply(payload);
    }

    if (action === 'preset_select' && interaction.isStringSelectMenu()) {
      await interaction.deferUpdate();
      const cat = extra && THEME_CATEGORIES[extra] ? extra : null;
      const payload = await buildPresetPanel(interaction.guildId, interaction.user.id, interaction.values[0], cat);
      return interaction.editReply(payload);
    }

    if (action === 'preset_save' && interaction.isButton()) {
      if (!ensureManageGuild(interaction)) return;
      const key = extra && BANNER_THEMES[extra] ? extra : 'liquid_glass';
      musicDb.updateSettings(interaction.guildId, { banner_theme: key, theme_locked: true });
      await interaction.deferUpdate();
      const activePlayer = client.music?.players?.get(interaction.guildId);
      if (activePlayer?.queue?.current) {
        await refreshNowPlayingMessage(client, activePlayer, { reRenderBanner: true });
      }
      const payload = await buildPresetPanel(interaction.guildId, interaction.user.id, key);
      return interaction.editReply(payload);
    }

    if (action === 'preset_reset' && interaction.isButton()) {
      if (!ensureManageGuild(interaction)) return;
      musicDb.updateSettings(interaction.guildId, { banner_theme: 'liquid_glass', theme_locked: false });
      await interaction.deferUpdate();
      const activePlayer = client.music?.players?.get(interaction.guildId);
      if (activePlayer?.queue?.current) {
        await refreshNowPlayingMessage(client, activePlayer, { reRenderBanner: true, rollTheme: true });
      }
      const payload = await buildPresetPanel(interaction.guildId, interaction.user.id, 'liquid_glass');
      return interaction.editReply(payload);
    }

    // MuseHeart-style DJ / Song-Request Channel setup actions
    if (action === 'setup_cancel' && interaction.isButton()) {
      if (!ensureManageGuild(interaction)) return;
      return interaction.update({
        components: [new ContainerBuilder().setAccentColor(0x64748b).addTextDisplayComponents(new TextDisplayBuilder().setContent('❌ Setup cancelled.'))],
        flags: MessageFlags.IsComponentsV2,
      });
    }

    if (action === 'setup_disable' && interaction.isButton()) {
      if (!ensureManageGuild(interaction)) return;
      musicDb.updateSettings(interaction.guildId, { request_channel_id: null, request_message_id: null });
      return interaction.update({
        components: [new ContainerBuilder().setAccentColor(0x64748b).addTextDisplayComponents(new TextDisplayBuilder().setContent('🔕 Song-request channel disabled.'))],
        flags: MessageFlags.IsComponentsV2,
      });
    }

    if (action === 'setup_pick' && interaction.isChannelSelectMenu()) {
      if (!ensureManageGuild(interaction)) return;
      await interaction.deferUpdate();
      const ch = interaction.guild?.channels.cache.get(interaction.values[0]);
      if (!ch || !ch.isTextBased() || ch.isDMBased()) {
        return interaction.editReply({
          components: [new ContainerBuilder().setAccentColor(0xef4444).addTextDisplayComponents(new TextDisplayBuilder().setContent('❌ Invalid channel selected.'))],
          flags: MessageFlags.IsComponentsV2,
        });
      }
      await deployDjConsole(ch, interaction.guildId, LEO_FILTERS);
      return interaction.editReply({
        components: [new ContainerBuilder().setAccentColor(0x22c55e).addTextDisplayComponents(new TextDisplayBuilder().setContent(`✅ Dedicated **DJ Studio** deployed in ${ch}!`))],
        flags: MessageFlags.IsComponentsV2,
      });
    }

    if (action === 'setup_create' && interaction.isButton()) {
      if (!ensureManageGuild(interaction)) return;
      await interaction.deferUpdate();
      const kind = extra || 'text';
      const chType =
        kind === 'voice'
          ? ChannelType.GuildVoice
          : kind === 'stage'
            ? ChannelType.GuildStageVoice
            : ChannelType.GuildText;
      const name = kind === 'text' ? 'alone-music-requests' : 'Alone Music';
      const ch = await interaction.guild.channels
        .create({ name, type: chType, reason: 'AloneBot DJ / Song-Request Channel setup' })
        .catch(() => null);
      if (!ch) {
        return interaction.editReply({
          components: [new ContainerBuilder().setAccentColor(0xef4444).addTextDisplayComponents(new TextDisplayBuilder().setContent('❌ Could not create channel — check my **Manage Channels** permission.'))],
          flags: MessageFlags.IsComponentsV2,
        });
      }
      if (ch.isTextBased?.()) {
        await deployDjConsole(ch, interaction.guildId, LEO_FILTERS);
      } else {
        musicDb.updateSettings(interaction.guildId, { request_channel_id: ch.id, request_message_id: null });
      }
      return interaction.editReply({
        components: [new ContainerBuilder().setAccentColor(0x22c55e).addTextDisplayComponents(new TextDisplayBuilder().setContent(`✅ Created ${ch} and deployed the **DJ Studio**!`))],
        flags: MessageFlags.IsComponentsV2,
      });
    }

    if (action === 'similar_mode' && interaction.isButton()) {
      const ctx = await requireMusicContext(client, interaction, { requirePlayer: true, requirePlaying: true });
      if (!ctx) return;
      const mode = extra || 'song';
      await interaction.deferUpdate();
      const cur = ctx.player.queue.current;
      const picks = await fetchSimilarTracks(ctx.music, ctx.player, cur, interaction.user, mode);
      if (!picks.length) {
        return interaction.editReply({ content: '❌ Could not find tracks for that mode right now.' });
      }
      const state = { mode, picks, selected: [] };
      ctx.player.data.set(`similar:${interaction.user.id}`, state);
      return interaction.editReply(
        /** @type {import('discord.js').InteractionEditReplyOptions} */ (buildSimilarPanel(cur, interaction.user.id, state))
      );
    }

    if (action === 'similar_confirm' && interaction.isButton()) {
      const ctx = await requireMusicContext(client, interaction, { requirePlayer: true });
      if (!ctx) return;
      const state = ctx.player.data.get(`similar:${interaction.user.id}`);
      if (!state?.picks?.length || !state.selected?.length) {
        return interaction.update({ content: '❌ No tracks selected or recommendations expired.', components: [] });
      }
      const chosen = state.selected.map((idx) => state.picks[idx]).filter(Boolean);
      ctx.player.queue.add(chosen);
      ctx.player.data.delete(`similar:${interaction.user.id}`);
      return interaction.update(
        /** @type {import('discord.js').InteractionUpdateOptions} */ (
          formatReply({
            container: {
              color: '#22C55E',
              blocks: [
                '## ✨ Added to Queue',
                '---',
                chosen.map((t, i) => `\`0${i + 1}.\` **[${t.title}](${t.uri})** (\`${t.isStream ? 'LIVE' : formatMs(t.length)}\`)`).join('\n'),
              ],
            },
            secret: true,
          })
        )
      );
    }

    if (action === 'similar_cancel' && interaction.isButton()) {
      const player = client.music?.players?.get(interaction.guildId);
      player?.data?.delete(`similar:${interaction.user.id}`);
      return interaction.update(
        /** @type {import('discord.js').InteractionUpdateOptions} */ (
          formatReply({
            container: { color: '#64748B', blocks: ['❌ Cancelled similar track selection.'] },
            secret: true,
          })
        )
      );
    }

    if (!interaction.isStringSelectMenu()) return;
    const ctx = await requireMusicContext(client, interaction, { requirePlayer: false });
    if (!ctx) return;

    if (action === 'similar_select') {
      if (!ctx.player || !ctx.player.queue.current) {
        return interaction.update({ content: '❌ Player is no longer active.', components: [] });
      }
      const state = ctx.player.data.get(`similar:${interaction.user.id}`);
      if (!state?.picks?.length) {
        return interaction.update({ content: '❌ Recommendations expired. Run `/music track similar` again.', components: [] });
      }
      state.selected = interaction.values.map((v) => Number(v)).filter((n) => Number.isInteger(n) && state.picks[n]);
      ctx.player.data.set(`similar:${interaction.user.id}`, state);
      return interaction.update(
        /** @type {import('discord.js').InteractionUpdateOptions} */ (
          buildSimilarPanel(ctx.player.queue.current, interaction.user.id, state)
        )
      );
    }

    if (action === 'mood_pick') {
      const mood = MOOD_PLAYLISTS[interaction.values[0]];
      if (!mood) return interaction.update({ content: '❌ Invalid mood.', components: [] });
      await interaction.deferUpdate();
      const res = await ctx.music.search(mood.query, { requester: interaction.user }).catch(() => null);
      const tracks = res?.tracks?.slice(0, 8) || [];
      if (!tracks.length) {
        return interaction.editReply({ content: `❌ Could not load tracks for **${mood.name}**.`, components: [] });
      }
      let player = ctx.player;
      if (!player) {
        player = await ctx.music.createPlayer({
          guildId: interaction.guildId,
          voiceId: ctx.voiceChannel.id,
          textId: interaction.channelId,
          deaf: true,
          volume: musicDb.getSettings(interaction.guildId).default_volume,
        });
      }
      player.queue.add(tracks);
      if (!player.playing && !player.paused) await player.play();
      return interaction.editReply(
        /** @type {import('discord.js').InteractionEditReplyOptions} */ (
          formatReply({
            container: {
              color: '#5865F2',
              blocks: [`${mood.emoji} Queued **${tracks.length}** **${mood.name}** tracks!`],
            },
          })
        )
      );
    }

    if (action !== 'search_pick') return;

    const uri = interaction.values[0];
    let player = ctx.player;
    if (!player) {
      player = await ctx.music.createPlayer({
        guildId: interaction.guildId,
        voiceId: ctx.voiceChannel.id,
        textId: interaction.channelId,
        deaf: true,
        volume: musicDb.getSettings(interaction.guildId).default_volume,
      });
    }

    const res = await ctx.music.search(uri, { requester: interaction.user }).catch(() => null);
    const track = res?.tracks?.[0];
    if (!track) {
      return interaction.update({ content: '❌ Could not load that track.', embeds: [], components: [] });
    }

    player.queue.add(track);
    if (!player.playing && !player.paused) await player.play();

    return interaction.update({
      content: `🎵 Queued **${track.title}**!`,
      embeds: [],
      components: [],
    });
  },
};

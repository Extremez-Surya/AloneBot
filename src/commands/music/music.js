const {
  SlashCommandBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ContainerBuilder,
  MediaGalleryBuilder,
  MediaGalleryItemBuilder,
  SeparatorBuilder,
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
const { FILTER_PRESETS, refreshNowPlayingMessage } = require('../../core/musicManager.js');
const { BANNER_THEMES, renderMusicardTheme, formatMs } = require('../../core/musicCard.js');
const { parseDuration } = require('../../core/giveawayManager.js');
const musicDb = require('../../core/musicDb.js');
const premiumDb = require('../../core/premiumDb.js');
const { isBotDeveloper } = require('../../core/premiumUI.js');

async function buildPresetPanel(guildId, userId, selectedKey = null) {
  const savedKey = musicDb.getSettings(guildId).banner_theme || 'melt';
  const currentKey = selectedKey && BANNER_THEMES[selectedKey] ? selectedKey : savedKey;
  const savedTheme = BANNER_THEMES[savedKey] || BANNER_THEMES.melt;
  const currentTheme = BANNER_THEMES[currentKey] || BANNER_THEMES.melt;

  const container = new ContainerBuilder()
    .setAccentColor(currentTheme.int)
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(
        [
          '### 🎨 Server Musicard Theme Presets',
          `> • **Current Saved Theme:** ${savedTheme.emoji} **${savedTheme.name}**`,
          `> • **Previewing Theme:** ${currentTheme.emoji} **${currentTheme.name}**`,
          '-# *Select a theme from the menu below to preview its Musicard style, then click Save Preset.*',
        ].join('\n')
      )
    );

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

  const selectMenu = new StringSelectMenuBuilder()
    .setCustomId(`music:preset_select:${userId}`)
    .setPlaceholder('🎨 Select a Musicard Theme Preset...')
    .addOptions(
      Object.values(BANNER_THEMES).map((t) => ({
        label: `${t.name} Theme`,
        value: t.key,
        description: t.desc,
        emoji: t.emoji,
        default: t.key === currentKey,
      }))
    );

  const isSaved = currentKey === savedKey;
  const rowDropdown = new ActionRowBuilder().addComponents(selectMenu);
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

  container.addSeparatorComponents(new SeparatorBuilder()).addActionRowComponents(rowDropdown, rowButtons);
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
                .setDescription('Filter preset')
                .setRequired(true)
                .addChoices(...Object.entries(FILTER_PRESETS).map(([value, f]) => ({ name: f.label, value })))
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
            .setName('setup')
            .setDescription('Set or disable a dedicated song-request channel (Manage Server).')
            .addChannelOption((o) => o.setName('channel').setDescription('Request channel (omit to disable)').setRequired(false))
        )
        .addSubcommand((s) => s.setName('247').setDescription('Toggle 24/7 voice channel mode for this server (Premium).'))
        .addSubcommand((s) => s.setName('forcefix').setDescription('Reconnect the voice player and resume the current track.'))
        .addSubcommand((s) =>
          s
            .setName('theme')
            .setDescription('Configure & preview the server’s Musicard theme preset (Manage Server).')
            .addStringOption((o) =>
              o
                .setName('preset')
                .setDescription('Optional preset to apply immediately (omit for interactive preview)')
                .setRequired(false)
                .addChoices(...Object.entries(BANNER_THEMES).map(([value, t]) => ({ name: `${t.emoji} ${t.name}`, value })))
            )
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
    }

    // ── AUDIO GROUP ──
    if (group === 'audio') {
      if (sub === 'filter') {
        if (!(await ensureMusicPremium(client, interaction))) return;
        const ctx = await requireMusicContext(client, interaction, { requirePlayer: true, requirePlaying: true, requireDJ: true });
        if (!ctx) return;
        const key = interaction.options.getString('preset');
        const preset = FILTER_PRESETS[key] || FILTER_PRESETS.off;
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
        if (!picked) {
          musicDb.updateSettings(interaction.guildId, { request_channel_id: null, request_message_id: null });
          return interaction.reply({ content: '🔕 Music request channel disabled.', flags: MessageFlags.Ephemeral });
        }
        const ch = interaction.guild?.channels.cache.get(picked.id);
        if (!ch || !ch.isTextBased() || ch.isDMBased() || ch.type !== ChannelType.GuildText) {
          return interaction.reply({ content: 'Please select a valid text channel.', flags: MessageFlags.Ephemeral });
        }
        const msg = await ch.send(
          /** @type {import('discord.js').MessageCreateOptions} */ (
            formatReply({
              container: {
                color: '#5865F2',
                blocks: [
                  '## 🎵 Alone Music — Request Channel',
                  '---',
                  'Join a voice channel and type any **song name or URL** here to start playing!',
                ],
              },
            })
          )
        );
        musicDb.updateSettings(interaction.guildId, {
          request_channel_id: ch.id,
          request_message_id: msg.id,
        });
        return interaction.reply({ content: `✅ Music request channel set to ${ch}!`, flags: MessageFlags.Ephemeral });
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
          musicDb.updateSettings(interaction.guildId, { banner_theme: preset });
          const activePlayer = client.music?.players?.get(interaction.guildId);
          if (activePlayer?.queue?.current) {
            await refreshNowPlayingMessage(client, activePlayer, { reRenderBanner: true });
          }
        }
        const payload = await buildPresetPanel(interaction.guildId, interaction.user.id, preset || null);
        return interaction.editReply(payload);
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
        const lines = nodes.map((n) => {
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
        return interaction.reply(
          /** @type {import('discord.js').InteractionReplyOptions} */ (
            formatReply({
              container: {
                color: '#06B6D4',
                blocks: ['## 📡 Lavalink Audio Nodes', '---', lines.join('\n\n')],
              },
            })
          )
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

  async handleAction(client, interaction) {
    const [, action, ownerId, extra] = interaction.customId.split(':');
    if (ownerId && interaction.user.id !== ownerId) {
      return interaction.reply({ content: 'Only the command user can use this control.', flags: MessageFlags.Ephemeral });
    }

    if (action === 'preset_select' && interaction.isStringSelectMenu()) {
      await interaction.deferUpdate();
      const payload = await buildPresetPanel(interaction.guildId, interaction.user.id, interaction.values[0]);
      return interaction.editReply(payload);
    }

    if (action === 'preset_save' && interaction.isButton()) {
      if (!ensureManageGuild(interaction)) return;
      const key = extra && BANNER_THEMES[extra] ? extra : 'melt';
      musicDb.updateSettings(interaction.guildId, { banner_theme: key });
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
      musicDb.updateSettings(interaction.guildId, { banner_theme: 'melt' });
      await interaction.deferUpdate();
      const activePlayer = client.music?.players?.get(interaction.guildId);
      if (activePlayer?.queue?.current) {
        await refreshNowPlayingMessage(client, activePlayer, { reRenderBanner: true });
      }
      const payload = await buildPresetPanel(interaction.guildId, interaction.user.id, 'melt');
      return interaction.editReply(payload);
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

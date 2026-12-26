const { SlashCommandBuilder } = require('discord.js');
const { requireMusicContext } = require('../../core/musicChecks.js');
const { formatMs } = require('../../core/musicCard.js');
const { formatReply } = require('../../core/ui.js');
const musicDb = require('../../core/musicDb.js');
const {
  MUSIC_SOURCES,
  detectSourceFromUrl,
  searchWithSource,
} = require('../../core/musicSources.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('play')
    .setDescription('Play a song or playlist instantly on the best available audio source.')
    .addStringOption((o) =>
      o
        .setName('query')
        .setDescription('Song name or URL (Deezer / JioSaavn / SoundCloud / Spotify / Apple / YT)')
        .setRequired(true)
        .setAutocomplete(true)
    ),

  category: 'music',
  cooldown: 2,

  /**
   * @param {import('../../core/BotClient').BotClient} client
   * @param {import('discord.js').AutocompleteInteraction} interaction
   */
  async autocomplete(client, interaction) {
    const query = (interaction.options.getFocused() || '').trim();
    if (!query || query.length < 2 || !client.music || /^https?:\/\//i.test(query)) {
      return interaction.respond([]);
    }
    try {
      // Search JioSaavn (Indian/Bollywood + global) & Spotify (global + trending Indian) in parallel
      const [jsRes, spRes] = await Promise.allSettled([
        client.music.search(query, { requester: interaction.user, source: 'jssearch:' }),
        client.music.search(query, { requester: interaction.user, source: 'spsearch:' }),
      ]);

      let merged = [];
      const seen = new Set();
      const pushTracks = (list, limit) => {
        let added = 0;
        for (const t of list || []) {
          if (!t?.title || added >= limit) break;
          const key = `${String(t.title).toLowerCase().replace(/[^a-z0-9]/g, '')}::${String(t.author || '').toLowerCase().replace(/[^a-z0-9]/g, '')}`;
          if (seen.has(key)) continue;
          seen.add(key);
          merged.push(t);
          added++;
        }
      };

      // Prioritize Indian/Bollywood + Global hits (JioSaavn), enrich with Spotify if available
      if (jsRes.status === 'fulfilled') pushTracks(jsRes.value?.tracks, 8);
      if (merged.length < 8 && spRes.status === 'fulfilled') pushTracks(spRes.value?.tracks, 8 - merged.length);

      // Fallback if both jssearch & spsearch are unavailable on the active node
      if (merged.length < 3) {
        const fb = await client.music
          .search(query, { requester: interaction.user, source: 'dzsearch:' })
          .catch(() => null);
        if (fb?.tracks?.length) pushTracks(fb.tracks, 8 - merged.length);
      }
      if (merged.length < 3) {
        const sc = await client.music
          .search(query, { requester: interaction.user, source: 'scsearch:' })
          .catch(() => null);
        if (sc?.tracks?.length) pushTracks(sc.tracks, 8 - merged.length);
      }

      const choices = merged.slice(0, 8).map((t) => {
        const isYt = /youtube\.com|youtu\.be/i.test(t.uri || '');
        const safeValue = isYt ? `${t.title} ${t.author}`.replace(/\(.*?\)|\[.*?\]/g, '').trim() : t.uri;
        return {
          name: `${t.title} — ${t.author} (${t.isStream ? 'LIVE' : formatMs(t.length)})`.slice(0, 100),
          value: safeValue.slice(0, 100),
        };
      });
      await interaction.respond(choices);
    } catch {
      await interaction.respond([]);
    }
  },

  /**
   * @param {import('../../core/BotClient').BotClient} client
   * @param {import('discord.js').ChatInputCommandInteraction} interaction
   */
  async execute(client, interaction) {
    const preSettings = musicDb.getSettings(interaction.guildId);
    const djThreadId = preSettings.dj_panel_ids?.threadId || null;
    if (
      preSettings.request_channel_id &&
      interaction.channelId !== preSettings.request_channel_id &&
      (!djThreadId || interaction.channelId !== djThreadId)
    ) {
      return interaction.reply({
        content: `🎧 Use <#${preSettings.request_channel_id}> to play music.`,
        flags: 64,
      });
    }

    const ctx = await requireMusicContext(client, interaction, { requirePlayer: false });
    if (!ctx) return;

    const query = interaction.options.getString('query').trim();
    await interaction.deferReply();

    const settings = musicDb.getSettings(interaction.guildId);
    let player = ctx.player;
    if (!player) {
      player = await ctx.music.createPlayer({
        guildId: interaction.guildId,
        voiceId: ctx.voiceChannel.id,
        textId: interaction.channelId,
        deaf: true,
        volume: settings.default_volume,
      });
    } else {
      player.textId = interaction.channelId;
    }

    // HD-first auto-source chain (JioSaavn 320kbps Indian+Global → Deezer 320kbps → SoundCloud → Odesli)
    const preferredSource = detectSourceFromUrl(query) || 'jiosaavn';
    const { res, usedSource } = await searchWithSource(ctx.music, query, preferredSource, interaction.user);

    if (!res || !res.tracks?.length) {
      return interaction.editReply(
        /** @type {import('discord.js').InteractionEditReplyOptions} */ (
          formatReply({
            container: { color: '#EF4444', blocks: [`❌ No results found for **${query}**.`] },
          })
        )
      );
    }

    player.data.set('activeSource', usedSource);
    player.data.set('queuedQuery', query);
    const srcInfo = MUSIC_SOURCES[usedSource] || MUSIC_SOURCES.deezer;

    if (res.type === 'PLAYLIST') {
      player.queue.add(res.tracks);
      if (!player.playing && !player.paused) await player.play();

      const msg = await interaction.editReply(
        /** @type {import('discord.js').InteractionEditReplyOptions} */ (
          formatReply({
            container: {
              color: '#22C55E',
              blocks: [
                `📃 **${res.playlistName || 'Playlist'}** · \`${res.tracks.length}\` tracks · ${srcInfo.emoji} ${srcInfo.name}`,
              ],
            },
          })
        )
      );
      setTimeout(() => msg?.delete?.().catch(() => {}), 10000).unref?.();
      return msg;
    }

    const track = res.tracks[0];
    const shouldStart = !player.playing && !player.paused && !player.queue.current;
    player.queue.add(track);
    if (shouldStart) {
      await player.play().catch((err) => {
        client.logger?.error?.('Music', `player.play() failed in ${interaction.guildId}: ${err?.message || err}`);
      });
    }

    const msg = await interaction.editReply(
      /** @type {import('discord.js').InteractionEditReplyOptions} */ (
        formatReply({
          container: {
            color: '#5865F2',
            blocks: [
              `🎵 **[${track.title}](${track.uri})** · \`${track.isStream ? 'LIVE' : formatMs(track.length)}\` · ${srcInfo.emoji} ${srcInfo.name}`,
            ],
          },
        })
      )
    );
    setTimeout(() => msg?.delete?.().catch(() => {}), 10000).unref?.();
    return msg;
  },
};

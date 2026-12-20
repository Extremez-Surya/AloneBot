const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { requireMusicContext } = require('../../core/musicChecks.js');
const { formatMs } = require('../../core/musicCard.js');
const { formatReply } = require('../../core/ui.js');
const musicDb = require('../../core/musicDb.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('play')
    .setDescription('Play a song or playlist from YouTube, Spotify, or SoundCloud.')
    .addStringOption((o) =>
      o
        .setName('query')
        .setDescription('Song name or URL (YouTube / Spotify / SoundCloud)')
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
      const res = await client.music.search(query, { requester: interaction.user });
      const choices = res.tracks.slice(0, 8).map((t) => ({
        name: `${t.title} — ${t.author} (${t.isStream ? 'LIVE' : formatMs(t.length)})`.slice(0, 100),
        value: t.uri.slice(0, 100),
      }));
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
    }

    let res = await ctx.music.search(query, { requester: interaction.user }).catch(() => null);
    if ((!res || res.tracks.length === 0) && !/^https?:\/\//i.test(query)) {
      res = await ctx.music.search(query, { requester: interaction.user, source: 'scsearch:' }).catch(() => null);
    }
    if (!res || res.tracks.length === 0) {
      return interaction.editReply(
        /** @type {import('discord.js').InteractionEditReplyOptions} */ (
          formatReply({
            container: { color: '#EF4444', blocks: [`❌ No results found for **${query}**.`] },
          })
        )
      );
    }

    if (res.type === 'PLAYLIST') {
      player.queue.add(res.tracks);
      if (!player.playing && !player.paused) await player.play();

      return interaction.editReply(
        /** @type {import('discord.js').InteractionEditReplyOptions} */ (
          formatReply({
            container: {
              color: '#22C55E',
              blocks: [`📃 Added playlist **${res.playlistName || 'Playlist'}** (\`${res.tracks.length}\` tracks) to the queue!`],
            },
          })
        )
      );
    }

    const track = res.tracks[0];
    player.queue.add(track);
    if (!player.playing && !player.paused) await player.play();

    return interaction.editReply(
      /** @type {import('discord.js').InteractionEditReplyOptions} */ (
        formatReply({
          container: {
            color: '#5865F2',
            blocks: [`🎵 Queued **[${track.title}](${track.uri})** (\`${track.isStream ? 'LIVE' : formatMs(track.length)}\`)`],
          },
        })
      )
    );
  },
};

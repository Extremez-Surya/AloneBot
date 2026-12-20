const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const musicDb = require('../../core/musicDb.js');
const { requireMusicContext } = require('../../core/musicChecks.js');
const { formatMs } = require('../../core/musicCard.js');
const { formatReply } = require('../../core/ui.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('playlist')
    .setDescription('Manage your personal saved playlists (Premium).')
    .addSubcommand((sub) =>
      sub
        .setName('create')
        .setDescription('Create a new personal playlist.')
        .addStringOption((o) => o.setName('name').setDescription('Playlist name').setRequired(true))
    )
    .addSubcommand((sub) =>
      sub
        .setName('delete')
        .setDescription('Delete one of your playlists.')
        .addStringOption((o) => o.setName('name').setDescription('Playlist name').setRequired(true))
    )
    .addSubcommand((sub) =>
      sub
        .setName('add')
        .setDescription('Add the currently playing song (or search a song) to a playlist.')
        .addStringOption((o) => o.setName('name').setDescription('Playlist name').setRequired(true))
        .addStringOption((o) => o.setName('query').setDescription('Song name/URL (defaults to current track)').setRequired(false))
    )
    .addSubcommand((sub) =>
      sub
        .setName('remove')
        .setDescription('Remove a track from a playlist by position.')
        .addStringOption((o) => o.setName('name').setDescription('Playlist name').setRequired(true))
        .addIntegerOption((o) => o.setName('position').setDescription('Track number (1, 2, ...)').setRequired(true).setMinValue(1))
    )
    .addSubcommand((sub) =>
      sub
        .setName('load')
        .setDescription('Load and play all tracks from a saved playlist.')
        .addStringOption((o) => o.setName('name').setDescription('Playlist name').setRequired(true))
    )
    .addSubcommand((sub) => sub.setName('list').setDescription('List all your saved playlists.'))
    .addSubcommand((sub) =>
      sub
        .setName('view')
        .setDescription('View tracks inside one of your playlists.')
        .addStringOption((o) => o.setName('name').setDescription('Playlist name').setRequired(true))
    ),

  category: 'music',
  cooldown: 3,
  premiumOnly: true,

  async execute(client, interaction) {
    const sub = interaction.options.getSubcommand();
    const uid = interaction.user.id;

    if (sub === 'create') {
      const name = musicDb.normalizePlaylistName(interaction.options.getString('name'));
      if (!name) return interaction.reply({ content: 'Invalid playlist name.', flags: MessageFlags.Ephemeral });
      if (musicDb.getPlaylist(uid, name)) {
        return interaction.reply({ content: `Playlist \`${name}\` already exists.`, flags: MessageFlags.Ephemeral });
      }
      musicDb.createPlaylist(uid, name);
      return interaction.reply({ content: `📃 Created playlist **${name}**!`, flags: MessageFlags.Ephemeral });
    }

    if (sub === 'delete') {
      const name = interaction.options.getString('name');
      const ok = musicDb.deletePlaylist(uid, name);
      return interaction.reply({
        content: ok ? `🗑️ Deleted playlist **${name}**.` : `Playlist \`${name}\` not found.`,
        flags: MessageFlags.Ephemeral,
      });
    }

    if (sub === 'list') {
      const list = musicDb.listPlaylists(uid);
      const body =
        list.length > 0
          ? list.map((p, i) => `\`${i + 1}.\` **${p.name}** — \`${p.track_count}\` track(s)`).join('\n')
          : 'You have no saved playlists yet. Use `/playlist create <name>`!';
      return interaction.reply(
        /** @type {import('discord.js').InteractionReplyOptions} */ (
          formatReply({
            container: { color: '#5865F2', blocks: ['## 📃 Your Playlists', '---', body] },
            secret: true,
          })
        )
      );
    }

    if (sub === 'view') {
      const name = interaction.options.getString('name');
      const pl = musicDb.getPlaylist(uid, name);
      if (!pl) return interaction.reply({ content: `Playlist \`${name}\` not found.`, flags: MessageFlags.Ephemeral });
      const body =
        pl.tracks.length > 0
          ? pl.tracks.slice(0, 20).map((t, i) => `\`${i + 1}.\` **${t.title}** (${formatMs(t.length)})`).join('\n')
          : '*Playlist is empty.*';
      return interaction.reply(
        /** @type {import('discord.js').InteractionReplyOptions} */ (
          formatReply({
            container: { color: '#5865F2', blocks: [`## 📃 Playlist — ${pl.name}`, '---', body] },
            secret: true,
          })
        )
      );
    }

    if (sub === 'remove') {
      const name = interaction.options.getString('name');
      const pos = interaction.options.getInteger('position');
      const removed = musicDb.removeTrackFromPlaylist(uid, name, pos);
      return interaction.reply({
        content: removed ? `🗑️ Removed **${removed.title}** from \`${name}\`.` : 'Playlist or track position not found.',
        flags: MessageFlags.Ephemeral,
      });
    }

    if (sub === 'add') {
      const name = interaction.options.getString('name');
      const pl = musicDb.getPlaylist(uid, name);
      if (!pl) return interaction.reply({ content: `Playlist \`${name}\` not found.`, flags: MessageFlags.Ephemeral });

      const query = interaction.options.getString('query')?.trim();
      let trackData = null;

      if (!query) {
        const cur = client.music?.players?.get(interaction.guildId)?.queue?.current;
        if (!cur) {
          return interaction.reply({ content: 'Play a song or provide a `query`!', flags: MessageFlags.Ephemeral });
        }
        trackData = { title: cur.title, author: cur.author, uri: cur.uri, length: cur.length };
      } else if (client.music) {
        const res = await client.music.search(query, { requester: interaction.user }).catch(() => null);
        const first = res?.tracks?.[0];
        if (!first) return interaction.reply({ content: `No results found for **${query}**.`, flags: MessageFlags.Ephemeral });
        trackData = { title: first.title, author: first.author, uri: first.uri, length: first.length };
      } else {
        return interaction.reply({ content: 'Music engine is offline.', flags: MessageFlags.Ephemeral });
      }

      musicDb.addTrackToPlaylist(uid, name, trackData);
      return interaction.reply({
        content: `✅ Added **${trackData.title}** to playlist **${pl.name}**!`,
        flags: MessageFlags.Ephemeral,
      });
    }

    if (sub === 'load') {
      const name = interaction.options.getString('name');
      const pl = musicDb.getPlaylist(uid, name);
      if (!pl || pl.tracks.length === 0) {
        return interaction.reply({ content: `Playlist \`${name}\` is empty or not found.`, flags: MessageFlags.Ephemeral });
      }

      const ctx = await requireMusicContext(client, interaction, { requirePlayer: false });
      if (!ctx) return;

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

      let added = 0;
      for (const item of pl.tracks) {
        const res = await ctx.music.search(item.uri, { requester: interaction.user }).catch(() => null);
        if (res?.tracks?.[0]) {
          player.queue.add(res.tracks[0]);
          added++;
        }
      }
      if (added > 0 && !player.playing && !player.paused) await player.play();

      return interaction.editReply({ content: `📃 Loaded **${added}** track(s) from playlist **${pl.name}**!` });
    }
  },
};

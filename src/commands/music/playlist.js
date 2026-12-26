const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ContainerBuilder,
  MessageFlags,
  ModalBuilder,
  SeparatorBuilder,
  SeparatorSpacingSize,
  SlashCommandBuilder,
  StringSelectMenuBuilder,
  TextDisplayBuilder,
  TextInputBuilder,
  TextInputStyle,
} = require('discord.js');
const musicDb = require('../../core/musicDb.js');
const { requireMusicContext } = require('../../core/musicChecks.js');
const { formatMs } = require('../../core/musicCard.js');
const { formatReply } = require('../../core/ui.js');
const spotifyService = require('../../core/spotifyService.js');

function buildCollectionPayload(userId, source = 'custom', mode = 'list', note = null) {
  const isSp = source === 'spotify';
  const items = musicDb.listPlaylists(userId, source);
  const title = isSp ? '🟢 Spotify Playlists' : '📃 Custom Playlists';
  const body = items.length
    ? items.map((p, i) => `\`${i + 1}.\` **${p.name}** — \`${p.track_count}\` track(s)`).join('\n')
    : isSp
      ? '*No Spotify playlists synced yet. Use `/playlist spotify` to connect & auto-sync.*'
      : '*No custom playlists yet. Use `/playlist create <name>`.*';

  const container = new ContainerBuilder()
    .setAccentColor(isSp ? 0x1db954 : 0x5865f2)
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(`## ${title}${note ? `\n> ${note}` : ''}\n${body}`)
    )
    .addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small).setDivider(true))
    .addActionRowComponents(
      new ActionRowBuilder().addComponents(
        new ButtonBuilder()
          .setCustomId(`pl_tab:custom:${mode}`)
          .setLabel('Custom Playlists')
          .setEmoji('📃')
          .setStyle(!isSp ? ButtonStyle.Primary : ButtonStyle.Secondary),
        new ButtonBuilder()
          .setCustomId(`pl_tab:spotify:${mode}`)
          .setLabel('Spotify Playlists')
          .setEmoji('🟢')
          .setStyle(isSp ? ButtonStyle.Success : ButtonStyle.Secondary)
      )
    );

  if (items.length) {
    const picker = new StringSelectMenuBuilder()
      .setCustomId(`pl_pick:${source}:${mode}`)
      .setPlaceholder(mode === 'play' ? `Select a ${source} playlist to play...` : `Select a ${source} playlist to view...`)
      .addOptions(
        items.slice(0, 25).map((p) => ({
          label: p.name.slice(0, 100),
          value: p.name.slice(0, 100),
          description: `${p.track_count} track(s)`,
          emoji: isSp ? '🟢' : '📃',
        }))
      );
    container.addActionRowComponents(new ActionRowBuilder().addComponents(picker));
  }

  return { components: [container], flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral };
}

function buildSpotifyHubPayload(userId, note = null) {
  const link = musicDb.getSpotifyLink(userId);
  const spPlaylists = musicDb.listPlaylists(userId, 'spotify');

  // Force login first if not connected
  if (!link) {
    const container = new ContainerBuilder()
      .setAccentColor(0x1db954)
      .addTextDisplayComponents(
        new TextDisplayBuilder().setContent(
          `## 🎧 Spotify Connect${note ? `\n> ${note}` : ''}\nConnect your Spotify profile to **auto-fetch** all your public playlists & songs.`
        )
      )
      .addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small).setDivider(true))
      .addActionRowComponents(
        new ActionRowBuilder().addComponents(
          new ButtonBuilder()
            .setCustomId('sp_btn_login')
            .setLabel('Login with Spotify')
            .setEmoji('🔗')
            .setStyle(ButtonStyle.Success)
        )
      );
    return { components: [container], flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral };
  }

  const listText = spPlaylists.length
    ? spPlaylists.map((p, i) => `\`${i + 1}.\` **${p.name}** — \`${p.track_count}\` track(s)`).join('\n')
    : '*No public playlists found yet. Click **Sync** or **Import URL**.*';

  const container = new ContainerBuilder()
    .setAccentColor(0x1db954)
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(
        `## 🎧 Spotify Hub\n🟢 Connected: **[${link.display_name || link.spotify_user_id}](${link.profile_url})** · \`${spPlaylists.length}\` playlist(s)${note ? `\n> ${note}` : ''}\n${listText}`
      )
    )
    .addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small).setDivider(true));

  if (spPlaylists.length) {
    container.addActionRowComponents(
      new ActionRowBuilder().addComponents(
        new StringSelectMenuBuilder()
          .setCustomId('sp_manage_pick')
          .setPlaceholder('Select a Spotify playlist to play or edit...')
          .addOptions(
            spPlaylists.slice(0, 25).map((p) => ({
              label: p.name.slice(0, 100),
              value: p.name.slice(0, 100),
              description: `${p.track_count} track(s)`,
              emoji: '🟢',
            }))
          )
      )
    );
  }

  container.addActionRowComponents(
    new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId('sp_btn_sync').setLabel('Sync').setEmoji('🔄').setStyle(ButtonStyle.Success),
      new ButtonBuilder().setCustomId('sp_btn_import').setLabel('Import URL').setEmoji('📥').setStyle(ButtonStyle.Primary),
      new ButtonBuilder().setCustomId('sp_btn_login').setLabel('Switch Account').setEmoji('🔗').setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId('sp_btn_logout').setLabel('Logout').setEmoji('🔓').setStyle(ButtonStyle.Danger)
    )
  );

  return { components: [container], flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral };
}

function buildManagePlaylistPayload(userId, playlistName, backTarget = 'sp_hub_back', note = null) {
  const pl = musicDb.getPlaylist(userId, playlistName);
  if (!pl) return buildSpotifyHubPayload(userId, `❌ Playlist \`${playlistName}\` not found.`);

  const tracks = pl.tracks || [];
  const isSp = pl.source === 'spotify';
  const preview = tracks.length
    ? tracks
        .slice(0, 10)
        .map((t, i) => `\`${String(i + 1).padStart(2, '0')}.\` **${t.title.slice(0, 42)}** · \`${formatMs(t.length)}\``)
        .join('\n') + (tracks.length > 10 ? `\n*…and ${tracks.length - 10} more*` : '')
    : '*Playlist is empty.*';

  const container = new ContainerBuilder()
    .setAccentColor(isSp ? 0x1db954 : 0x5865f2)
    .addTextDisplayComponents(
      new TextDisplayBuilder().setContent(
        `## ${isSp ? '🟢' : '📃'} ${pl.name} · \`${tracks.length}\` track(s)${note ? `\n> ${note}` : ''}\n${preview}`
      )
    )
    .addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small).setDivider(true))
    .addActionRowComponents(
      new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(`sp_pl_play:${pl.name}`).setLabel('Play All').setEmoji('▶️').setStyle(ButtonStyle.Success),
        new ButtonBuilder().setCustomId(`sp_pl_add:${pl.name}`).setLabel('Add Song').setEmoji('➕').setStyle(ButtonStyle.Primary),
        new ButtonBuilder().setCustomId(`sp_pl_remove:${pl.name}`).setLabel('Remove').setEmoji('➖').setStyle(ButtonStyle.Secondary).setDisabled(tracks.length === 0),
        new ButtonBuilder().setCustomId(`sp_pl_rename:${pl.name}`).setLabel('Rename').setEmoji('✏️').setStyle(ButtonStyle.Secondary),
        new ButtonBuilder().setCustomId(`sp_pl_delete:${pl.name}`).setLabel('Delete').setEmoji('🗑️').setStyle(ButtonStyle.Danger)
      )
    )
    .addActionRowComponents(
      new ActionRowBuilder().addComponents(
        new ButtonBuilder().setCustomId(backTarget).setLabel('Back').setEmoji('◀️').setStyle(ButtonStyle.Secondary)
      )
    );

  return { components: [container], flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral };
}

async function playSavedPlaylist(client, guildId, voiceChannel, channelId, user, pl) {
  let player = client.music.players.get(guildId);
  if (!player) {
    player = await client.music.createPlayer({
      guildId,
      voiceId: voiceChannel.id,
      textId: channelId,
      deaf: true,
      volume: musicDb.getSettings(guildId).default_volume,
    });
  } else {
    player.textId = channelId;
    player.data?.delete('manualStopAt');
  }

  let added = 0;
  const spItems = [];
  for (const item of pl.tracks) {
    if (pl.source === 'spotify' || /open\.spotify\.com|spotify:/i.test(item.uri || '')) {
      spItems.push(item);
      continue;
    }
    let found = null;
    const direct = await client.music.search(item.uri, { requester: user }).catch(() => null);
    if (direct?.tracks?.[0]) found = direct.tracks[0];
    if (!found) {
      for (const src of ['jssearch:', 'dzsearch:', 'scsearch:']) {
        const r = await client.music.search(`${item.title} ${item.author}`, { requester: user, source: src }).catch(() => null);
        if (r?.tracks?.[0]) { found = r.tracks[0]; break; }
      }
    }
    if (found) {
      player.queue.add(found);
      added++;
      if (added === 1 && !player.playing && !player.paused) {
        player.data?.set('queuedQuery', `${item.title} ${item.author}`.trim());
        await player.play().catch((err) => {
          client.logger?.error?.('Playlist', `player.play() failed: ${err?.message || err}`);
        });
      }
    }
  }
  if (spItems.length) {
    added += await spotifyService.queueSpotifyTracks(client.music, player, spItems, user, 100);
  }
  if (added > 0 && !player.playing && !player.paused) {
    await player.play().catch((err) => {
      client.logger?.error?.('Playlist', `Final player.play() failed: ${err?.message || err}`);
    });
  }
  return added;
}

function attachCollectionCollector(client, msg, uid, defaultMode = 'list') {
  const collector = msg.createMessageComponentCollector({
    filter: (i) => i.user.id === uid,
    time: 10 * 60 * 1000,
  });

  collector.on('collect', async (ci) => {
    try {
      if (ci.isButton() && ci.customId.startsWith('pl_tab:')) {
        const [, src, mode] = ci.customId.split(':');
        return ci.update(buildCollectionPayload(uid, src, mode || defaultMode));
      }

      if (ci.isStringSelectMenu() && ci.customId.startsWith('pl_pick:')) {
        const [, src, mode] = ci.customId.split(':');
        const plName = ci.values[0];
        const pl = musicDb.getPlaylist(uid, plName);
        if (!pl) return ci.update(buildCollectionPayload(uid, src, mode, '❌ Playlist not found.'));

        if (mode === 'play') {
          const vc = ci.member?.voice?.channel;
          if (!vc || !client.music) {
            return ci.update(buildCollectionPayload(uid, src, mode, '❌ Join a voice channel first!'));
          }
          await ci.deferUpdate();
          const added = await playSavedPlaylist(client, ci.guildId, vc, ci.channelId, ci.user, pl);
          return ci.editReply(
            buildCollectionPayload(uid, src, mode, `▶️ Playing **${added}** track(s) from **${pl.name}**!`)
          );
        }

        return ci.update(buildManagePlaylistPayload(uid, plName, `pl_tab:${src}:${mode}`));
      }

      if (ci.isButton() && ci.customId.startsWith('sp_pl_')) {
        const sep = ci.customId.indexOf(':');
        const action = ci.customId.slice(0, sep);
        const plName = ci.customId.slice(sep + 1);
        const pl = musicDb.getPlaylist(uid, plName);
        if (!pl) return ci.update(buildCollectionPayload(uid, 'custom', defaultMode, '❌ Playlist not found.'));
        const backId = `pl_tab:${pl.source}:${defaultMode}`;

        if (action === 'sp_pl_delete') {
          musicDb.deletePlaylist(uid, plName);
          return ci.update(buildCollectionPayload(uid, pl.source, defaultMode, `🗑️ Deleted **${plName}**.`));
        }
        if (action === 'sp_pl_play') {
          const vc = ci.member?.voice?.channel;
          if (!vc || !client.music) {
            return ci.update(buildManagePlaylistPayload(uid, plName, backId, '❌ Join a voice channel first!'));
          }
          await ci.deferUpdate();
          const added = await playSavedPlaylist(client, ci.guildId, vc, ci.channelId, ci.user, pl);
          return ci.editReply(buildManagePlaylistPayload(uid, plName, backId, `▶️ Playing **${added}** track(s)!`));
        }
        if (action === 'sp_pl_add') {
          const modal = new ModalBuilder()
            .setCustomId(`sp_add_m_${Date.now()}`)
            .setTitle(`Add Song to ${pl.name}`.slice(0, 45))
            .addComponents(
              new ActionRowBuilder().addComponents(
                new TextInputBuilder().setCustomId('q').setLabel('Song Name or URL').setStyle(TextInputStyle.Short).setRequired(true)
              )
            );
          await ci.showModal(modal);
          const sm = await ci.awaitModalSubmit({ filter: (m) => m.customId === modal.data.custom_id && m.user.id === uid, time: 60000 }).catch(() => null);
          if (!sm) return;
          await sm.deferUpdate();
          const q = sm.fields.getTextInputValue('q').trim();
          const res = await client.music?.search(q, { requester: ci.user, source: 'jssearch:' }).catch(() => null);
          const first = res?.tracks?.[0];
          if (!first) return sm.editReply(buildManagePlaylistPayload(uid, plName, backId, `❌ No results for **${q}**.`));
          musicDb.addTrackToPlaylist(uid, plName, { title: first.title, author: first.author, uri: first.uri, length: first.length });
          return sm.editReply(buildManagePlaylistPayload(uid, plName, backId, `✅ Added **${first.title}**!`));
        }
        if (action === 'sp_pl_remove') {
          const modal = new ModalBuilder()
            .setCustomId(`sp_rem_m_${Date.now()}`)
            .setTitle(`Remove Track from ${pl.name}`.slice(0, 45))
            .addComponents(
              new ActionRowBuilder().addComponents(
                new TextInputBuilder().setCustomId('pos').setLabel('Track Number (1, 2, 3...)').setStyle(TextInputStyle.Short).setRequired(true)
              )
            );
          await ci.showModal(modal);
          const sm = await ci.awaitModalSubmit({ filter: (m) => m.customId === modal.data.custom_id && m.user.id === uid, time: 60000 }).catch(() => null);
          if (!sm) return;
          await sm.deferUpdate();
          const pos = Number.parseInt(sm.fields.getTextInputValue('pos').trim(), 10);
          const rem = Number.isInteger(pos) && pos > 0 ? musicDb.removeTrackFromPlaylist(uid, plName, pos) : null;
          return sm.editReply(buildManagePlaylistPayload(uid, plName, backId, rem ? `🗑️ Removed **${rem.title}**.` : '❌ Invalid track number.'));
        }
        if (action === 'sp_pl_rename') {
          const modal = new ModalBuilder()
            .setCustomId(`sp_ren_m_${Date.now()}`)
            .setTitle(`Rename ${pl.name}`.slice(0, 45))
            .addComponents(
              new ActionRowBuilder().addComponents(
                new TextInputBuilder().setCustomId('nn').setLabel('New Playlist Name').setValue(pl.name).setStyle(TextInputStyle.Short).setRequired(true)
              )
            );
          await ci.showModal(modal);
          const sm = await ci.awaitModalSubmit({ filter: (m) => m.customId === modal.data.custom_id && m.user.id === uid, time: 60000 }).catch(() => null);
          if (!sm) return;
          await sm.deferUpdate();
          const res = musicDb.renamePlaylist(uid, plName, sm.fields.getTextInputValue('nn').trim());
          return sm.editReply(buildManagePlaylistPayload(uid, res.ok ? res.name : plName, backId, res.ok ? `✏️ Renamed to **${res.name}**!` : `❌ ${res.error}`));
        }
      }
    } catch (err) {
      client.logger?.error?.('PlaylistUI', err?.message || String(err));
    }
  });
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('playlist')
    .setDescription('Manage your custom & Spotify playlists (Premium).')
    .addSubcommand((sub) =>
      sub
        .setName('create')
        .setDescription('Create a new custom playlist.')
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
        .setDescription('Pick & play from your Custom or Spotify playlists.')
        .addStringOption((o) => o.setName('name').setDescription('Optional playlist name to play directly').setRequired(false))
    )
    .addSubcommand((sub) =>
      sub
        .setName('play')
        .setDescription('Play a Custom or Spotify playlist with buttons.')
        .addStringOption((o) => o.setName('name').setDescription('Optional playlist name to play directly').setRequired(false))
    )
    .addSubcommand((sub) =>
      sub.setName('list').setDescription('Browse your Custom & Spotify playlists separately.')
    )
    .addSubcommand((sub) =>
      sub
        .setName('view')
        .setDescription('View tracks inside one of your playlists.')
        .addStringOption((o) => o.setName('name').setDescription('Playlist name').setRequired(true))
    )
    .addSubcommand((sub) =>
      sub
        .setName('rename')
        .setDescription('Rename one of your playlists.')
        .addStringOption((o) => o.setName('name').setDescription('Current playlist name').setRequired(true))
        .addStringOption((o) => o.setName('new_name').setDescription('New playlist name').setRequired(true))
    )
    .addSubcommand((sub) =>
      sub
        .setName('share')
        .setDescription('Share one of your playlists publicly in this channel.')
        .addStringOption((o) => o.setName('name').setDescription('Playlist name').setRequired(true))
    )
    .addSubcommand((sub) =>
      sub
        .setName('spotify')
        .setDescription('Connect Spotify to auto-fetch playlists, play & edit songs.')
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
      musicDb.createPlaylist(uid, name, 'custom');
      return interaction.reply({ content: `📃 Created custom playlist **${name}**!`, flags: MessageFlags.Ephemeral });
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
      await interaction.reply(buildCollectionPayload(uid, 'custom', 'list'));
      const msg = await interaction.fetchReply().catch(() => null);
      if (msg) attachCollectionCollector(client, msg, uid, 'list');
      return;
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
            container: {
              color: pl.source === 'spotify' ? '#1DB954' : '#5865F2',
              blocks: [`## ${pl.source === 'spotify' ? '🟢' : '📃'} ${pl.name}`, '---', body],
            },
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
        if (!cur) return interaction.reply({ content: 'Play a song or provide a `query`!', flags: MessageFlags.Ephemeral });
        trackData = { title: cur.title, author: cur.author, uri: cur.uri, length: cur.length };
      } else if (client.music) {
        const res = await client.music.search(query, { requester: interaction.user, source: 'jssearch:' }).catch(() => null);
        const first = res?.tracks?.[0];
        if (!first) return interaction.reply({ content: `No results found for **${query}**.`, flags: MessageFlags.Ephemeral });
        trackData = { title: first.title, author: first.author, uri: first.uri, length: first.length };
      } else {
        return interaction.reply({ content: 'Music engine is offline.', flags: MessageFlags.Ephemeral });
      }

      musicDb.addTrackToPlaylist(uid, name, trackData);
      return interaction.reply({
        content: `✅ Added **${trackData.title}** to **${pl.name}**!`,
        flags: MessageFlags.Ephemeral,
      });
    }

    if (sub === 'load' || sub === 'play') {
      const name = interaction.options.getString('name')?.trim();
      if (!name) {
        await interaction.reply(buildCollectionPayload(uid, 'custom', 'play'));
        const msg = await interaction.fetchReply().catch(() => null);
        if (msg) attachCollectionCollector(client, msg, uid, 'play');
        return;
      }

      const pl = musicDb.getPlaylist(uid, name);
      if (!pl || pl.tracks.length === 0) {
        return interaction.reply({ content: `Playlist \`${name}\` is empty or not found.`, flags: MessageFlags.Ephemeral });
      }

      const ctx = await requireMusicContext(client, interaction, { requirePlayer: false });
      if (!ctx) return;

      await interaction.deferReply();
      const added = await playSavedPlaylist(client, interaction.guildId, ctx.voiceChannel, interaction.channelId, interaction.user, pl);
      const icon = pl.source === 'spotify' ? '🟢' : '📃';
      return interaction.editReply({ content: `${icon} Playing **${added}** track(s) from **${pl.name}**!` });
    }

    if (sub === 'rename') {
      const name = interaction.options.getString('name');
      const newName = interaction.options.getString('new_name');
      const res = musicDb.renamePlaylist(uid, name, newName);
      return interaction.reply({
        content: res.ok ? `✏️ Renamed playlist **${name}** to **${res.name}**!` : `❌ ${res.error}`,
        flags: MessageFlags.Ephemeral,
      });
    }

    if (sub === 'share') {
      const name = interaction.options.getString('name');
      const pl = musicDb.getPlaylist(uid, name);
      if (!pl || pl.tracks.length === 0) {
        return interaction.reply({ content: `Playlist \`${name}\` is empty or not found.`, flags: MessageFlags.Ephemeral });
      }
      const list = pl.tracks
        .slice(0, 15)
        .map((t, i) => `\`${String(i + 1).padStart(2, '0')}.\` **[${t.title.slice(0, 42)}](${t.uri})** (\`${formatMs(t.length)}\`)`)
        .join('\n');
      return interaction.reply(
        /** @type {import('discord.js').InteractionReplyOptions} */ (
          formatReply({
            container: {
              color: pl.source === 'spotify' ? '#1DB954' : '#5865F2',
              blocks: [`## ${pl.source === 'spotify' ? '🟢' : '📃'} Shared Playlist — ${pl.name}`, `> Shared by ${interaction.user} • \`${pl.tracks.length}\` track(s)`, '---', list],
            },
          })
        )
      );
    }

    if (sub === 'spotify') {
      await interaction.reply(buildSpotifyHubPayload(uid));
      const msg = await interaction.fetchReply().catch(() => null);
      if (!msg) return;

      const collector = msg.createMessageComponentCollector({
        filter: (i) => i.user.id === uid,
        time: 10 * 60 * 1000,
      });

      collector.on('collect', async (ci) => {
        try {
          if (ci.customId === 'sp_hub_back') {
            return ci.update(buildSpotifyHubPayload(uid));
          }

          if (ci.isButton() && ci.customId === 'sp_btn_logout') {
            musicDb.removeSpotifyLink(uid);
            return ci.update(buildSpotifyHubPayload(uid, '🔓 Spotify account disconnected.'));
          }

          if (ci.isButton() && ci.customId === 'sp_btn_login') {
            const modal = new ModalBuilder()
              .setCustomId(`sp_login_modal_${Date.now()}`)
              .setTitle('Connect Spotify Account')
              .addComponents(
                new ActionRowBuilder().addComponents(
                  new TextInputBuilder()
                    .setCustomId('sp_user_input')
                    .setLabel('Spotify Profile URL or Username')
                    .setPlaceholder('https://open.spotify.com/user/yourname')
                    .setStyle(TextInputStyle.Short)
                    .setRequired(true)
                )
              );
            await ci.showModal(modal);
            const sm = await ci.awaitModalSubmit({ filter: (m) => m.customId === modal.data.custom_id && m.user.id === uid, time: 60000 }).catch(() => null);
            if (!sm) return;
            await sm.deferUpdate();
            const parsed = await spotifyService.parseSpotifyUser(sm.fields.getTextInputValue('sp_user_input'));
            if (!parsed) {
              return sm.editReply(buildSpotifyHubPayload(uid, '❌ Invalid Spotify profile URL or username.'));
            }
            musicDb.setSpotifyLink(uid, parsed);
            // AUTO-FETCH all public playlists & tracks right on login!
            const sync = await spotifyService.syncUserSpotifyPlaylists(uid, parsed.profile_url);
            const note = sync.synced > 0
              ? `✅ Connected & auto-fetched **${sync.synced}** playlist(s) (**${sync.tracks}** tracks)!`
              : '✅ Connected! Make sure your playlists are set to **Public** on Spotify, then click **Sync**.';
            return sm.editReply(buildSpotifyHubPayload(uid, note));
          }

          if (ci.isButton() && ci.customId === 'sp_btn_sync') {
            const link = musicDb.getSpotifyLink(uid);
            if (!link) return ci.update(buildSpotifyHubPayload(uid));
            await ci.deferUpdate();
            const sync = await spotifyService.syncUserSpotifyPlaylists(uid, link.profile_url);
            const note = sync.synced > 0
              ? `🔄 Synced **${sync.synced}** playlist(s) (**${sync.tracks}** tracks)!`
              : 'No public playlists found. Check your Spotify profile visibility or use **Import URL**.';
            return ci.editReply(buildSpotifyHubPayload(uid, note));
          }

          if (ci.isButton() && ci.customId === 'sp_btn_import') {
            const modal = new ModalBuilder()
              .setCustomId(`sp_imp_modal_${Date.now()}`)
              .setTitle('Import Spotify Playlist URL')
              .addComponents(
                new ActionRowBuilder().addComponents(
                  new TextInputBuilder()
                    .setCustomId('sp_url')
                    .setLabel('Public Spotify Playlist / Album URL')
                    .setPlaceholder('https://open.spotify.com/playlist/...')
                    .setStyle(TextInputStyle.Short)
                    .setRequired(true)
                )
              );
            await ci.showModal(modal);
            const sm = await ci.awaitModalSubmit({ filter: (m) => m.customId === modal.data.custom_id && m.user.id === uid, time: 60000 }).catch(() => null);
            if (!sm) return;
            await sm.deferUpdate();
            const ent = await spotifyService.fetchSpotifyEntity(sm.fields.getTextInputValue('sp_url').trim());
            if (!ent.ok) return sm.editReply(buildSpotifyHubPayload(uid, `❌ ${ent.error}`));
            const saved = spotifyService.saveSpotifyPlaylist(uid, ent);
            return sm.editReply(buildManagePlaylistPayload(uid, saved.name, 'sp_hub_back', `✅ Imported **${saved.count}** track(s)!`));
          }

          if (ci.isStringSelectMenu() && ci.customId === 'sp_manage_pick') {
            return ci.update(buildManagePlaylistPayload(uid, ci.values[0], 'sp_hub_back'));
          }

          if (ci.isButton() && ci.customId.startsWith('sp_pl_')) {
            const sep = ci.customId.indexOf(':');
            const action = ci.customId.slice(0, sep);
            const plName = ci.customId.slice(sep + 1);
            const pl = musicDb.getPlaylist(uid, plName);
            if (!pl) return ci.update(buildSpotifyHubPayload(uid, `❌ Playlist \`${plName}\` not found.`));

            if (action === 'sp_pl_delete') {
              musicDb.deletePlaylist(uid, plName);
              return ci.update(buildSpotifyHubPayload(uid, `🗑️ Deleted **${plName}**.`));
            }
            if (action === 'sp_pl_play') {
              const vc = ci.member?.voice?.channel;
              if (!vc || !client.music) {
                return ci.update(buildManagePlaylistPayload(uid, plName, 'sp_hub_back', '❌ Join a voice channel first!'));
              }
              await ci.deferUpdate();
              const added = await playSavedPlaylist(client, ci.guildId, vc, ci.channelId, ci.user, pl);
              return ci.editReply(buildManagePlaylistPayload(uid, plName, 'sp_hub_back', `▶️ Playing **${added}** track(s) in HD!`));
            }
            if (action === 'sp_pl_add') {
              const modal = new ModalBuilder()
                .setCustomId(`sp_add_m_${Date.now()}`)
                .setTitle(`Add Song to ${pl.name}`.slice(0, 45))
                .addComponents(
                  new ActionRowBuilder().addComponents(
                    new TextInputBuilder().setCustomId('q').setLabel('Song Name or Spotify URL').setStyle(TextInputStyle.Short).setRequired(true)
                  )
                );
              await ci.showModal(modal);
              const sm = await ci.awaitModalSubmit({ filter: (m) => m.customId === modal.data.custom_id && m.user.id === uid, time: 60000 }).catch(() => null);
              if (!sm) return;
              await sm.deferUpdate();
              const q = sm.fields.getTextInputValue('q').trim();
              if (/open\.spotify\.com/i.test(q)) {
                const ent = await spotifyService.fetchSpotifyEntity(q);
                if (!ent.ok || !ent.tracks.length) return sm.editReply(buildManagePlaylistPayload(uid, plName, 'sp_hub_back', `❌ ${ent.error || 'Not found.'}`));
                for (const t of ent.tracks.slice(0, 50)) musicDb.addTrackToPlaylist(uid, plName, t);
                return sm.editReply(buildManagePlaylistPayload(uid, plName, 'sp_hub_back', `✅ Added **${Math.min(50, ent.tracks.length)}** track(s)!`));
              }
              const res = await client.music?.search(q, { requester: ci.user, source: 'jssearch:' }).catch(() => null);
              const first = res?.tracks?.[0];
              if (!first) return sm.editReply(buildManagePlaylistPayload(uid, plName, 'sp_hub_back', `❌ No results for **${q}**.`));
              musicDb.addTrackToPlaylist(uid, plName, { title: first.title, author: first.author, uri: first.uri, length: first.length });
              return sm.editReply(buildManagePlaylistPayload(uid, plName, 'sp_hub_back', `✅ Added **${first.title}**!`));
            }
            if (action === 'sp_pl_remove') {
              const modal = new ModalBuilder()
                .setCustomId(`sp_rem_m_${Date.now()}`)
                .setTitle(`Remove Track from ${pl.name}`.slice(0, 45))
                .addComponents(
                  new ActionRowBuilder().addComponents(
                    new TextInputBuilder().setCustomId('pos').setLabel('Track Number (1, 2, 3...)').setStyle(TextInputStyle.Short).setRequired(true)
                  )
                );
              await ci.showModal(modal);
              const sm = await ci.awaitModalSubmit({ filter: (m) => m.customId === modal.data.custom_id && m.user.id === uid, time: 60000 }).catch(() => null);
              if (!sm) return;
              await sm.deferUpdate();
              const pos = Number.parseInt(sm.fields.getTextInputValue('pos').trim(), 10);
              const rem = Number.isInteger(pos) && pos > 0 ? musicDb.removeTrackFromPlaylist(uid, plName, pos) : null;
              return sm.editReply(buildManagePlaylistPayload(uid, plName, 'sp_hub_back', rem ? `🗑️ Removed **${rem.title}**.` : '❌ Invalid track number.'));
            }
            if (action === 'sp_pl_rename') {
              const modal = new ModalBuilder()
                .setCustomId(`sp_ren_m_${Date.now()}`)
                .setTitle(`Rename ${pl.name}`.slice(0, 45))
                .addComponents(
                  new ActionRowBuilder().addComponents(
                    new TextInputBuilder().setCustomId('nn').setLabel('New Playlist Name').setValue(pl.name).setStyle(TextInputStyle.Short).setRequired(true)
                  )
                );
              await ci.showModal(modal);
              const sm = await ci.awaitModalSubmit({ filter: (m) => m.customId === modal.data.custom_id && m.user.id === uid, time: 60000 }).catch(() => null);
              if (!sm) return;
              await sm.deferUpdate();
              const res = musicDb.renamePlaylist(uid, plName, sm.fields.getTextInputValue('nn').trim());
              return sm.editReply(buildManagePlaylistPayload(uid, res.ok ? res.name : plName, 'sp_hub_back', res.ok ? `✏️ Renamed to **${res.name}**!` : `❌ ${res.error}`));
            }
          }
        } catch (err) {
          client.logger?.error?.('SpotifyHub', err?.message || String(err));
        }
      });
    }
  },
};

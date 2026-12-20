const {
  SlashCommandBuilder,
  ActionRowBuilder,
  StringSelectMenuBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  MessageFlags,
} = require('discord.js');
const { formatReply } = require('../../core/ui.js');
const { requireMusicContext } = require('../../core/musicChecks.js');
const {
  buildPlayerPayload,
  refreshNowPlayingMessage,
  applyMultiFilters,
  syncVoiceChannelStatus,
  clearVoiceChannelStatus,
  canControlMusic,
} = require('../../core/musicManager.js');
const { createTrackBanner, formatMs } = require('../../core/musicCard.js');
const { parseDuration } = require('../../core/giveawayManager.js');
const musicDb = require('../../core/musicDb.js');
const premiumDb = require('../../core/premiumDb.js');
const { isBotDeveloper } = require('../../core/premiumUI.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('nowplaying')
    .setDescription('Show the interactive !Alone Music Studio controller for the current song.'),
  category: 'music',
  cooldown: 3,

  async execute(client, interaction) {
    const ctx = await requireMusicContext(client, interaction, { requirePlayer: true, requirePlaying: true });
    if (!ctx) return;

    await interaction.deferReply();
    const track = ctx.player.queue.current;
    const settings = musicDb.getSettings(interaction.guildId);
    let banner = ctx.player.data.get('nowPlayingBanner') || null;
    if (!banner) {
      banner = await createTrackBanner(track, {
        theme: settings.banner_theme,
        paused: Boolean(ctx.player.paused),
        volume: ctx.player.volume ?? 80,
        loop: ctx.player.loop || 'none',
        position: ctx.player.position || 0,
      }).catch(() => null);
      if (banner) ctx.player.data.set('nowPlayingBanner', banner);
    }

    const payload = buildPlayerPayload(ctx.player, track, {
      bannerBuffer: banner,
      bannerName: banner ? 'now-playing-banner.png' : null,
    });
    const sent = await interaction.editReply(payload);
    if (sent?.id) ctx.player.data.set('npMessageId', sent.id);
    return sent;
  },

  async handleAction(client, interaction) {
    let [, action] = interaction.customId.split(':');
    if (action === 'quick_action' && interaction.isStringSelectMenu()) {
      action = interaction.values[0];
    }
    const player = client.music?.players?.get(interaction.guildId);

    if (!player) {
      return interaction.reply({ content: '🎵 No active music player in this server.', flags: MessageFlags.Ephemeral });
    }

    if (action === 'like') {
      const cur = player.queue.current;
      if (!cur) return interaction.reply({ content: 'Nothing is currently playing.', flags: MessageFlags.Ephemeral });
      const added = musicDb.likeTrack(interaction.user.id, cur);
      return interaction.reply({
        content: added ? `❤️ Added **${cur.title}** to your liked songs!` : `💖 **${cur.title}** is already in your liked songs.`,
        flags: MessageFlags.Ephemeral,
      });
    }

    if (action === 'grab') {
      const cur = player.queue.current;
      if (!cur) return interaction.reply({ content: 'Nothing is currently playing.', flags: MessageFlags.Ephemeral });
      const dmPayload = formatReply({
        container: {
          color: '#5865F2',
          blocks: [
            `## 🎵 [${cur.title}](${cur.uri || 'https://discord.com'})`,
            '---',
            [
              `> **Artist:** ${cur.author || 'Unknown'}`,
              `> **Duration:** \`${cur.isStream ? 'LIVE' : formatMs(cur.length)}\``,
              `> **Server:** ${interaction.guild?.name || 'Unknown'}`,
              `> **Link:** ${cur.uri}`,
            ].join('\n'),
          ],
        },
      });
      try {
        await interaction.user.send(/** @type {import('discord.js').MessageCreateOptions} */ (dmPayload));
        return interaction.reply({ content: `📩 Sent **${cur.title}** to your DMs!`, flags: MessageFlags.Ephemeral });
      } catch {
        return interaction.reply({ content: '❌ Could not DM you! Enable DMs from server members.', flags: MessageFlags.Ephemeral });
      }
    }

    // Read-only actions (Queue, Lyrics, My Playlists)
    if (action === 'queue') {
      const cur = player.queue.current;
      if (!cur) {
        return interaction.reply({ content: '📜 The queue is empty.', flags: MessageFlags.Ephemeral });
      }
      const upcoming = [...player.queue].slice(0, 10);
      const lines = upcoming.map(
        (t, i) => `\`${i + 1}.\` **[${t.title.slice(0, 45)}](${t.uri})** (\`${t.isStream ? 'LIVE' : formatMs(t.length)}\`)`
      );
      return interaction.reply(
        /** @type {import('discord.js').InteractionReplyOptions} */ (
          formatReply({
            container: {
              color: '#5865F2',
              blocks: [
                `## 📜 Queue — ${interaction.guild?.name || 'Server'}`,
                '---',
                `**Now Playing:** [${cur.title}](${cur.uri}) (\`${cur.isStream ? 'LIVE' : formatMs(cur.length)}\`)`,
                lines.length ? `**Up Next (${player.queue.size} total):**\n${lines.join('\n')}` : '*No upcoming tracks in queue.*',
              ],
            },
            secret: true,
          })
        )
      );
    }

    if (action === 'lyrics') {
      const cur = player.queue.current;
      if (!cur) {
        return interaction.reply({ content: 'Nothing is currently playing.', flags: MessageFlags.Ephemeral });
      }
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      try {
        const cleanQuery = `${cur.author || ''} ${cur.title || ''}`
          .replace(/\(.*?\)|\[.*?\]/g, '')
          .trim();
        const res = await fetch(`https://lrclib.net/api/search?q=${encodeURIComponent(cleanQuery)}`);
        const items = res.ok ? await res.json() : [];
        const match = Array.isArray(items) ? items.find((i) => i.plainLyrics) : null;
        if (!match) {
          return interaction.editReply({ content: `❌ No lyrics found for **${cur.title}**.` });
        }
        return interaction.editReply(
          /** @type {import('discord.js').InteractionEditReplyOptions} */ (
            formatReply({
              container: {
                color: '#5865F2',
                blocks: [
                  `## 🎤 ${match.trackName || cur.title} — ${match.artistName || ''}`.trim(),
                  '---',
                  String(match.plainLyrics).slice(0, 3900),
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

    if (action === 'pl_show') {
      const lists = musicDb.listPlaylists(interaction.user.id);
      if (!lists.length) {
        return interaction.reply({
          content: '📂 You have no playlists yet! Use `/playlist create <name>` or click **Add to Playlist**.',
          flags: MessageFlags.Ephemeral,
        });
      }
      return interaction.reply(
        /** @type {import('discord.js').InteractionReplyOptions} */ (
          formatReply({
            container: {
              color: '#5865F2',
              blocks: [
                `## 📂 ${interaction.user.username}'s Playlists`,
                '---',
                lists.map((p, i) => `\`${i + 1}.\` **${p.name}** — \`${p.tracks_count}\` track(s)`).join('\n'),
              ],
            },
            secret: true,
          })
        )
      );
    }

    if (action === 'pl_add') {
      const cur = player.queue.current;
      if (!cur) {
        return interaction.reply({ content: 'Nothing is currently playing.', flags: MessageFlags.Ephemeral });
      }
      const lists = musicDb.listPlaylists(interaction.user.id);
      if (!lists.length) {
        const modal = new ModalBuilder()
          .setCustomId('nowplaying:pl_create_modal')
          .setTitle('Create Playlist & Add Song')
          .addComponents(
            new ActionRowBuilder().addComponents(
              new TextInputBuilder()
                .setCustomId('pl_name')
                .setLabel('Playlist Name (1-32 chars)')
                .setPlaceholder('e.g. Late Night Vibes')
                .setStyle(TextInputStyle.Short)
                .setMinLength(1)
                .setMaxLength(32)
                .setRequired(true)
            )
          );
        return interaction.showModal(modal);
      }

      /** @type {ActionRowBuilder<StringSelectMenuBuilder>} */
      const row = new ActionRowBuilder();
      row.addComponents(
        new StringSelectMenuBuilder()
          .setCustomId('nowplaying:pl_pick_add')
          .setPlaceholder('Choose a playlist to add this song...')
          .addOptions(
            lists.slice(0, 25).map((p) => ({
              label: p.name.slice(0, 100),
              description: `${p.tracks_count} track(s)`,
              value: p.name.slice(0, 100),
            }))
          )
      );
      return interaction.reply({
        content: `❤️ Select a playlist to add **${cur.title}**:`,
        components: [row],
        flags: MessageFlags.Ephemeral,
      });
    }

    if (action === 'pl_pick_add' && interaction.isStringSelectMenu()) {
      const cur = player.queue.current;
      if (!cur) return interaction.update({ content: 'Nothing is playing.', components: [] });
      const name = interaction.values[0];
      const res = musicDb.addTrackToPlaylist(interaction.user.id, name, cur);
      return interaction.update({
        content: res.ok
          ? `✅ Added **${cur.title}** to playlist **${name}**!`
          : `❌ ${res.error || 'Could not add track.'}`,
        components: [],
      });
    }

    if (action === 'pl_create_modal' && interaction.isModalSubmit()) {
      const cur = player.queue.current;
      const name = interaction.fields.getTextInputValue('pl_name').trim();
      const created = musicDb.createPlaylist(interaction.user.id, name);
      if (!created.ok) {
        return interaction.reply({ content: `❌ ${created.error}`, flags: MessageFlags.Ephemeral });
      }
      if (cur) musicDb.addTrackToPlaylist(interaction.user.id, name, cur);
      return interaction.reply({
        content: `✅ Created playlist **${name}**${cur ? ` and added **${cur.title}**` : ''}!`,
        flags: MessageFlags.Ephemeral,
      });
    }

    // Voice & DJ control check for playback/mode actions
    const member = /** @type {import('discord.js').GuildMember} */ (interaction.member);
    if (!member?.voice?.channel || member.voice.channel.id !== player.voiceId) {
      return interaction.reply({ content: '🔊 Join my voice channel to control music!', flags: MessageFlags.Ephemeral });
    }
    if (!canControlMusic(member, player, interaction.guildId)) {
      return interaction.reply({ content: '🎧 Only DJs or Manage Server members can do that.', flags: MessageFlags.Ephemeral });
    }

    // Multi-select filter dropdown
    if (action === 'filter_select' && interaction.isStringSelectMenu()) {
      const isDev = await isBotDeveloper(client, interaction.user.id);
      if (!isDev && !premiumDb.hasPremium(interaction.guildId, interaction.user.id)) {
        return interaction.reply({
          content: '💎 Audio filters require **Alone Premium**! Use `/premium` or `/buypremium`.',
          flags: MessageFlags.Ephemeral,
        });
      }
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      try {
        const { labels } = await applyMultiFilters(player, interaction.values);
        await refreshNowPlayingMessage(client, player);
        return interaction.editReply({
          content: labels.length ? `🎛️ Active filters: **${labels.join(', ')}**` : '🎛️ Cleared all audio filters.',
        });
      } catch (err) {
        return interaction.editReply({ content: `❌ Filter error: \`${err.message}\`` });
      }
    }

    // Modals
    if (action === 'modal_seek') {
      const modal = new ModalBuilder()
        .setCustomId('nowplaying:seek_modal')
        .setTitle('Seek Position')
        .addComponents(
          new ActionRowBuilder().addComponents(
            new TextInputBuilder()
              .setCustomId('time')
              .setLabel('Timestamp (e.g. 1m30s, 45s, or 90)')
              .setStyle(TextInputStyle.Short)
              .setRequired(true)
          )
        );
      return interaction.showModal(modal);
    }

    if (action === 'modal_add') {
      const modal = new ModalBuilder()
        .setCustomId('nowplaying:add_modal')
        .setTitle('Add Song to Queue')
        .addComponents(
          new ActionRowBuilder().addComponents(
            new TextInputBuilder()
              .setCustomId('query')
              .setLabel('Song name or URL')
              .setStyle(TextInputStyle.Short)
              .setRequired(true)
          )
        );
      return interaction.showModal(modal);
    }

    if (action === 'seek_modal' && interaction.isModalSubmit()) {
      const raw = interaction.fields.getTextInputValue('time').trim();
      const ms = /^\d+$/.test(raw) ? Number(raw) * 1000 : parseDuration(raw);
      const len = player.queue.current?.length || 0;
      if (ms == null || ms < 0 || ms > len) {
        return interaction.reply({ content: 'Invalid timestamp for this track!', flags: MessageFlags.Ephemeral });
      }
      await player.seek(ms);
      return interaction.reply({ content: `⏩ Seeked to **${raw}**.`, flags: MessageFlags.Ephemeral });
    }

    if (action === 'add_modal' && interaction.isModalSubmit()) {
      const query = interaction.fields.getTextInputValue('query').trim();
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      let res = await client.music.search(query, { requester: interaction.user }).catch(() => null);
      if ((!res || !res.tracks?.length) && !/^https?:\/\//i.test(query)) {
        res = await client.music.search(query, { requester: interaction.user, source: 'scsearch:' }).catch(() => null);
      }
      if (!res?.tracks?.length) {
        return interaction.editReply({ content: `❌ No results found for **${query}**.` });
      }
      if (res.type === 'PLAYLIST') {
        player.queue.add(res.tracks);
      } else {
        player.queue.add(res.tracks[0]);
      }
      if (!player.playing && !player.paused) await player.play();
      await refreshNowPlayingMessage(client, player);
      return interaction.editReply({
        content: res.type === 'PLAYLIST' ? `🎶 Added **${res.tracks.length}** tracks!` : `🎵 Queued **${res.tracks[0].title}**!`,
      });
    }

    // Button actions
    if (action === 'toggle') {
      const next = !player.paused;
      player.pause(next);
      await syncVoiceChannelStatus(client, player, { state: next ? 'paused' : 'playing' });
      const payload = buildPlayerPayload(player, null, { paused: next });
      return interaction.update({ components: payload.components, flags: MessageFlags.IsComponentsV2 });
    }

    if (action === 'skip') {
      const title = player.queue.current?.title || 'track';
      await player.skip();
      return interaction.reply({ content: `⏭️ Skipped **${title}**.`, flags: MessageFlags.Ephemeral });
    }

    if (action === 'prev') {
      const prev = player.queue.previous?.[0];
      if (!prev) {
        return interaction.reply({ content: '⏮️ No previous track available.', flags: MessageFlags.Ephemeral });
      }
      player.queue.unshift(prev);
      await player.skip();
      return interaction.reply({ content: `⏮️ Playing previous: **${prev.title}**.`, flags: MessageFlags.Ephemeral });
    }

    if (action === 'stop') {
      player.queue.clear();
      await clearVoiceChannelStatus(client, player);
      await player.destroy().catch(() => {});
      return interaction.reply({ content: '⏹️ Stopped playback and left the voice channel.', flags: MessageFlags.Ephemeral });
    }

    if (action === 'loop') {
      const order = ['none', 'track', 'queue'];
      const next = order[(order.indexOf(player.loop || 'none') + 1) % order.length];
      player.setLoop(next);
      await syncVoiceChannelStatus(client, player);
      const payload = buildPlayerPayload(player);
      return interaction.update({ components: payload.components, flags: MessageFlags.IsComponentsV2 });
    }

    if (action === 'autoplay') {
      const next = !musicDb.getSettings(interaction.guildId).autoplay;
      musicDb.updateSettings(interaction.guildId, { autoplay: next });
      const payload = buildPlayerPayload(player);
      return interaction.update({ components: payload.components, flags: MessageFlags.IsComponentsV2 });
    }

    if (action === 'voldown' || action === 'volup') {
      const cur = Math.round(player.volume ?? 80);
      const next = action === 'voldown' ? Math.max(0, cur - 10) : Math.min(150, cur + 10);
      player.setVolume(next);
      const payload = buildPlayerPayload(player);
      return interaction.update({ components: payload.components, flags: MessageFlags.IsComponentsV2 });
    }

    if (action === 'shuffle') {
      if (player.queue.size < 2) {
        return interaction.reply({ content: 'Need at least 2 upcoming tracks to shuffle.', flags: MessageFlags.Ephemeral });
      }
      player.queue.shuffle();
      return interaction.reply({ content: `🔀 Shuffled **${player.queue.size}** track(s).`, flags: MessageFlags.Ephemeral });
    }
  },
};

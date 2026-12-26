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
  LEO_FILTERS,
} = require('../../core/musicManager.js');
const { syncDjChannel } = require('../../core/djPanel.js');
const { clearPlayerSession } = require('../../core/playerResume.js');
const { createTrackBanner, formatMs } = require('../../core/musicCard.js');
const { parseDuration } = require('../../core/giveawayManager.js');
const musicDb = require('../../core/musicDb.js');
const { MUSIC_SOURCES, searchWithSource } = require('../../core/musicSources.js');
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
    const [, action, extraToken] = interaction.customId.split(':');

    // Allow "Request a Song" modal button even when no player exists yet (idle DJ channel!)
    if (action === 'dj_request' && interaction.isButton()) {
      const modal = new ModalBuilder()
        .setCustomId('nowplaying:dj_req_modal')
        .setTitle('Request a Song')
        .addComponents(
          new ActionRowBuilder().addComponents(
            new TextInputBuilder()
              .setCustomId('query')
              .setLabel('Song name or URL')
              .setPlaceholder('e.g. Kesariya or Spotify/SoundCloud link')
              .setStyle(TextInputStyle.Short)
              .setRequired(true)
          )
        );
      return interaction.showModal(modal);
    }

    if (action === 'dj_req_modal' && interaction.isModalSubmit()) {
      const query = interaction.fields.getTextInputValue('query').trim();
      const member = /** @type {import('discord.js').GuildMember} */ (interaction.member);
      const vc = member?.voice?.channel;
      if (!vc) {
        return interaction.reply({ content: '🔊 Join a voice channel first!', flags: MessageFlags.Ephemeral });
      }
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      const settings = musicDb.getSettings(interaction.guildId);
      let p = client.music?.players?.get(interaction.guildId);
      if (!p) {
        p = await client.music.createPlayer({
          guildId: interaction.guildId,
          voiceId: vc.id,
          textId: settings.request_channel_id || interaction.channelId,
          deaf: true,
          volume: settings.default_volume,
        });
      }
      const { res, usedSource } = await searchWithSource(client.music, query, /^https?:\/\//i.test(query) ? null : 'soundcloud', interaction.user);
      if (!res?.tracks?.length) {
        return interaction.editReply({ content: `❌ No results found for **${query}**.` });
      }
      if (res.type === 'PLAYLIST') p.queue.add(res.tracks);
      else p.queue.add(res.tracks[0]);
      if (!p.playing && !p.paused) await p.play();
      await syncDjChannel(client, interaction.guildId, p, LEO_FILTERS);
      const srcInfo = MUSIC_SOURCES[usedSource] || MUSIC_SOURCES.soundcloud;
      return interaction.editReply({
        content:
          res.type === 'PLAYLIST'
            ? `📃 Added **${res.tracks.length}** tracks via ${srcInfo.emoji} **${srcInfo.name}**!`
            : `🎵 Queued **${res.tracks[0].title}** via ${srcInfo.emoji} **${srcInfo.name}**!`,
      });
    }

    // Handle multi-select song picker sent in the DJ channel
    if (action === 'dj_pick' && interaction.isStringSelectMenu()) {
      const entry = client._djSearchCache?.get(extraToken);
      if (!entry) {
        return interaction.reply({ content: '⌛ This search picker expired.', flags: MessageFlags.Ephemeral });
      }
      if (interaction.user.id !== entry.userId) {
        return interaction.reply({ content: '⚠️ Only the user who searched can pick.', flags: MessageFlags.Ephemeral });
      }
      const member = /** @type {import('discord.js').GuildMember} */ (interaction.member);
      const vc = member?.voice?.channel;
      if (!vc) {
        return interaction.reply({ content: '🔊 Join a voice channel first!', flags: MessageFlags.Ephemeral });
      }
      client._djSearchCache.delete(extraToken);
      await interaction.deferUpdate();
      const settings = musicDb.getSettings(interaction.guildId);
      let p = client.music?.players?.get(interaction.guildId);
      if (!p) {
        p = await client.music.createPlayer({
          guildId: interaction.guildId,
          voiceId: vc.id,
          textId: settings.request_channel_id || interaction.channelId,
          deaf: true,
          volume: settings.default_volume,
        });
      }
      const chosen = interaction.values.map((idx) => entry.tracks[Number(idx)]).filter(Boolean);
      p.queue.add(chosen);
      if (!p.playing && !p.paused) await p.play();
      await syncDjChannel(client, interaction.guildId, p, LEO_FILTERS);
      await interaction.message?.delete?.().catch(() => {});
      return;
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
        const stripNoise = (s) =>
          String(s || '')
            .replace(/\(.*?\)|\[.*?\]/g, ' ')
            .replace(/\b(official|video|audio|lyrical|lyrics|full song|hd|4k|remix|slowed|reverb|feat\.?|ft\.?)\b/gi, ' ')
            .split('|')[0]
            .replace(/\s+/g, ' ')
            .trim();
        const cleanTitle = stripNoise(cur.title);
        const cleanAuthor = stripNoise(cur.author);
        const queries = [`${cleanAuthor} ${cleanTitle}`.trim(), cleanTitle].filter(Boolean);

        let match = null;
        for (const q of queries) {
          const res = await fetch(`https://lrclib.net/api/search?q=${encodeURIComponent(q)}`, {
            signal: AbortSignal.timeout(7000),
            headers: { 'User-Agent': 'AloneBot/2.0' },
          });
          if (!res.ok) continue;
          const items = await res.json();
          match = Array.isArray(items) ? items.find((i) => i.plainLyrics) : null;
          if (match) break;
        }

        if (!match) {
          return interaction.editReply({ content: `❌ No lyrics found for **${cur.title}**.` });
        }
        const lyricsBody = String(match.plainLyrics).slice(0, 3400);
        return interaction.editReply(
          /** @type {import('discord.js').InteractionEditReplyOptions} */ (
            formatReply({
              container: {
                color: '#5865F2',
                blocks: [
                  `## 🎤 ${match.trackName || cur.title} — ${match.artistName || ''}`.trim(),
                  '---',
                  lyricsBody,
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

    // Pro DJ Deck 1-click button tools (zero duplicates!)
    if (['dj_247', 'dj_liked', 'dj_reverse', 'dj_dedup', 'dj_stats'].includes(action) && interaction.isButton()) {
      if (action === 'dj_liked') {
        const liked = musicDb.getLikedTracks(interaction.user.id, 12);
        if (!liked.length) {
          return interaction.reply({ content: '💖 You have no liked songs yet!', flags: MessageFlags.Ephemeral });
        }
        const lines = liked.map((t, i) => `\`${i + 1}.\` **[${String(t.title).slice(0, 45)}](${t.uri})**`);
        return interaction.reply({
          content: `### 💖 Your Liked Songs (${liked.length})\n${lines.join('\n')}`,
          flags: MessageFlags.Ephemeral,
        });
      }
      if (action === 'dj_stats') {
        const s = musicDb.getSettings(interaction.guildId);
        const qList = [...(player.queue || [])];
        const totalMs = qList.reduce((acc, t) => acc + (t.isStream ? 0 : Number(t.length || 0)), 0);
        const node = player.shoukaku?.node?.name || 'unknown';
        const ping = player.shoukaku?.ping ?? 0;
        return interaction.reply({
          content:
            `### 📊 Live DJ Stats\n` +
            `• **Node:** \`${node}\` (\`${ping}ms\`)\n` +
            `• **Volume:** \`${Math.round(player.volume ?? 80)}%\`  •  **Loop:** \`${player.loop || 'none'}\`\n` +
            `• **Queue:** \`${qList.length}\` tracks (\`${formatMs(totalMs)}\`)\n` +
            `• **24/7 Mode:** ${s.twenty_four_seven ? '🟢 ON' : '⚫ OFF'}  •  **Autoplay:** ${s.autoplay ? '🟢 ON' : '⚫ OFF'}`,
          flags: MessageFlags.Ephemeral,
        });
      }
      if (action === 'dj_247') {
        const cur = musicDb.getSettings(interaction.guildId).twenty_four_seven;
        musicDb.updateSettings(interaction.guildId, { twenty_four_seven: !cur });
        return interaction.reply({
          content: !cur ? '🌙 **24/7 Mode Enabled!** Bot will stay in VC.' : '☀️ **24/7 Mode Disabled.**',
          flags: MessageFlags.Ephemeral,
        });
      }
      if (action === 'dj_reverse') {
        if (player.queue.size < 2) {
          return interaction.reply({ content: '🔃 Need at least 2 upcoming tracks to reverse the queue.', flags: MessageFlags.Ephemeral });
        }
        const reversed = [...player.queue].reverse();
        player.queue.clear();
        player.queue.add(reversed);
        await syncDjChannel(client, interaction.guildId, player, LEO_FILTERS);
        return interaction.reply({ content: `🔃 Reversed **${reversed.length}** upcoming tracks!`, flags: MessageFlags.Ephemeral });
      }
      if (action === 'dj_dedup') {
        const seen = new Set();
        if (player.queue.current?.uri) seen.add(player.queue.current.uri);
        const kept = [];
        let removed = 0;
        for (const t of [...player.queue]) {
          const k = t.uri || String(t.title || '').toLowerCase();
          if (seen.has(k)) {
            removed++;
          } else {
            seen.add(k);
            kept.push(t);
          }
        }
        player.queue.clear();
        player.queue.add(kept);
        await syncDjChannel(client, interaction.guildId, player, LEO_FILTERS);
        return interaction.reply({
          content: removed > 0 ? `🧽 Removed **${removed}** duplicate track(s) from the queue!` : '✨ No duplicates found in the queue.',
          flags: MessageFlags.Ephemeral,
        });
      }
    }

    if (action === 'dj_history') {
      const hist = musicDb.getHistory(interaction.guildId, 10);
      if (!hist.length) {
        return interaction.reply({ content: '🕘 No recently played tracks yet.', flags: MessageFlags.Ephemeral });
      }
      const lines = hist.map((t, i) => `\`${i + 1}.\` **[${String(t.title).slice(0, 45)}](${t.uri})** — ${t.author || 'Unknown'}`);
      return interaction.reply({
        content: `### 🕘 Recently Played (${hist.length})\n${lines.join('\n')}`,
        flags: MessageFlags.Ephemeral,
      });
    }

    // Extra DJ Tools panel buttons (Message 3 in dedicated DJ channel)
    if (['dj_radio', 'dj_clear', 'dj_resetfilters', 'dj_refresh'].includes(action) && interaction.isButton()) {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      try {
        const cur = player.queue.current;
        if (action === 'dj_radio') {
          if (!cur) return interaction.editReply({ content: 'Nothing is playing right now.' });
          const res = await client.music.search(`${cur.author || cur.title} top songs`, { requester: interaction.user, source: 'scsearch:' }).catch(() => null);
          const picks = (res?.tracks || []).filter((t) => t.uri !== cur.uri).slice(0, 8);
          if (!picks.length) return interaction.editReply({ content: '❌ Could not find artist radio tracks right now.' });
          player.queue.add(picks);
          await syncDjChannel(client, interaction.guildId, player, LEO_FILTERS);
          return interaction.editReply({ content: `📻 Added **${picks.length}** tracks by **${cur.author || 'this artist'}**!` });
        }
        if (action === 'dj_clear') {
          const count = player.queue.size;
          player.queue.clear();
          await syncDjChannel(client, interaction.guildId, player, LEO_FILTERS);
          return interaction.editReply({ content: `🧹 Cleared **${count}** upcoming track(s).` });
        }
        if (action === 'dj_resetfilters') {
          await applyMultiFilters(player, ['clear']);
          await syncDjChannel(client, interaction.guildId, player, LEO_FILTERS);
          return interaction.editReply({ content: '🎛️ Cleared all active audio filters.' });
        }
        if (action === 'dj_refresh') {
          await syncDjChannel(client, interaction.guildId, player, LEO_FILTERS);
          return interaction.editReply({ content: '🔄 Dedicated DJ Studio refreshed!' });
        }
      } catch (err) {
        return interaction.editReply({ content: `❌ DJ tool error: \`${err?.message || err}\`` });
      }
    }

    // Direct 1-click timeline & mute buttons (Premium studio controls)
    if (['replay', 'rewind', 'forward', 'mute'].includes(action) && interaction.isButton()) {
      const cur = player.queue.current;
      if (!cur) return interaction.reply({ content: 'Nothing is playing right now.', flags: MessageFlags.Ephemeral });

      if (action === 'mute') {
        const curVol = Math.round(player.volume ?? 80);
        if (curVol > 0) {
          player.data.set('preMuteVol', curVol);
          player.setVolume(0);
        } else {
          player.setVolume(player.data.get('preMuteVol') || 80);
        }
        const payload = buildPlayerPayload(player, null, { paused: Boolean(player.paused) });
        return interaction.update({ components: payload.components, flags: MessageFlags.IsComponentsV2 });
      }

      if (cur.isStream) {
        return interaction.reply({ content: 'Cannot seek a live stream.', flags: MessageFlags.Ephemeral });
      }

      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      try {
        if (action === 'replay') {
          await player.seek(0);
          return interaction.editReply({ content: `🔄 Replaying **${cur.title}** from \`0:00\`.` });
        }
        if (action === 'rewind') {
          const target = Math.max(0, (player.position || 0) - 15000);
          player.data.set('pendingSeekPos', target);
          await player.seek(target);
          return interaction.editReply({ content: `⏪ Rewound 15s to **${formatMs(target)}**.` });
        }
        if (action === 'forward') {
          const target = Math.min(Math.max(0, (cur.length || 0) - 1000), (player.position || 0) + 15000);
          player.data.set('pendingSeekPos', target);
          await player.seek(target);
          return interaction.editReply({ content: `⏩ Forwarded 15s to **${formatMs(target)}**.` });
        }
      } catch (err) {
        return interaction.editReply({ content: `❌ Seek failed: \`${err?.message || err}\`` });
      }
    }

    // Legacy quick_action fallback (in case an older controller message is clicked)
    if (action === 'quick_action' && interaction.isStringSelectMenu()) {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      try {
        const isDev =
          Boolean(client.config?.developerIds?.includes(interaction.user.id)) ||
          (await isBotDeveloper(client, interaction.user.id).catch(() => false));
        if (!isDev && !premiumDb.hasPremium(interaction.guildId, interaction.user.id)) {
          return interaction.editReply({
            content: '💎 Advanced music controls require **Alone Premium**! Use `/premium` or `/buypremium`.',
          });
        }
        const choice = interaction.values[0];
        const cur = player.queue.current;
        if (!cur) return interaction.editReply({ content: 'Nothing is playing right now.' });

        if (choice === 'replay') {
          if (cur.isStream) return interaction.editReply({ content: 'Cannot replay a live stream.' });
          await player.seek(0);
          return interaction.editReply({ content: `🔄 Replaying **${cur.title}** from \`0:00\`.` });
        }
        if (choice === 'rewind') {
          if (cur.isStream) return interaction.editReply({ content: 'Cannot seek a live stream.' });
          const target = Math.max(0, (player.position || 0) - 15000);
          await player.seek(target);
          return interaction.editReply({ content: `⏪ Rewound 15s to **${formatMs(target)}**.` });
        }
        if (choice === 'forward') {
          if (cur.isStream) return interaction.editReply({ content: 'Cannot seek a live stream.' });
          const target = Math.min(Math.max(0, (cur.length || 0) - 1000), (player.position || 0) + 15000);
          await player.seek(target);
          return interaction.editReply({ content: `⏩ Forwarded 15s to **${formatMs(target)}**.` });
        }
        if (choice === 'mute') {
          const curVol = Math.round(player.volume ?? 80);
          if (curVol > 0) {
            player.data.set('preMuteVol', curVol);
            player.setVolume(0);
            return interaction.editReply({ content: '🔇 Muted audio.' });
          }
          const restore = player.data.get('preMuteVol') || 80;
          player.setVolume(restore);
          return interaction.editReply({ content: `🔊 Unmuted — volume restored to **${restore}%**.` });
        }
        if (choice === 'like') {
          const res = musicDb.likeTrack(interaction.user.id, cur);
          return interaction.editReply({
            content: res?.ok === false ? `ℹ️ **${cur.title}** is already in your Liked Songs.` : `💖 Added **${cur.title}** to your **Liked Songs**!`,
          });
        }
        if (choice === 'grab') {
          try {
            await interaction.user.send({
              content: `🎵 **Saved Track:** [${cur.title}](${cur.uri})\n👤 **Artist:** ${cur.author || 'Unknown'}\n⏱️ **Duration:** \`${cur.isStream ? 'LIVE' : formatMs(cur.length)}\``,
            });
            return interaction.editReply({ content: '📩 Sent track details to your DMs!' });
          } catch {
            return interaction.editReply({ content: '❌ Could not DM you. Please enable DMs from server members.' });
          }
        }
        if (choice === 'radio') {
          const artistQuery = `${cur.author || cur.title} top songs`.trim();
          const res = await client.music.search(artistQuery, { requester: interaction.user, source: 'scsearch:' }).catch(() => null);
          const picks = (res?.tracks || []).filter((t) => t.uri !== cur.uri).slice(0, 8);
          if (!picks.length) return interaction.editReply({ content: '❌ Could not find artist radio tracks right now.' });
          player.queue.add(picks);
          return interaction.editReply({ content: `📻 Added **${picks.length}** tracks by **${cur.author || 'this artist'}** to the queue!` });
        }
        if (choice === 'clearqueue') {
          const count = player.queue.size;
          player.queue.clear();
          return interaction.editReply({ content: `🧹 Cleared **${count}** upcoming track(s) from the queue.` });
        }
        if (choice === 'resetfilters') {
          await applyMultiFilters(player, ['clear']);
          await refreshNowPlayingMessage(client, player);
          return interaction.editReply({ content: '🎛️ Cleared all active audio filters.' });
        }
        if (choice === 'refresh') {
          await refreshNowPlayingMessage(client, player, { reRenderBanner: true });
          return interaction.editReply({ content: '✨ Controller & banner refreshed!' });
        }
        return interaction.editReply({ content: '❌ Unknown control action.' });
      } catch (err) {
        return interaction.editReply({ content: `❌ Control error: \`${err?.message || err}\`` });
      }
    }

    // Multi-select filter dropdown
    if (action === 'filter_select' && interaction.isStringSelectMenu()) {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      const isDev =
        Boolean(client.config?.developerIds?.includes(interaction.user.id)) ||
        (await isBotDeveloper(client, interaction.user.id).catch(() => false));
      if (!isDev && !premiumDb.hasPremium(interaction.guildId, interaction.user.id)) {
        return interaction.editReply({
          content: '💎 Audio filters require **Alone Premium**! Use `/premium` or `/buypremium`.',
        });
      }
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
      const activeSource = player.data?.get('activeSource') || musicDb.getSettings(interaction.guildId).music_source || 'deezer';
      const { res } = await searchWithSource(client.music, query, activeSource, interaction.user);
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
      const srcInfo = MUSIC_SOURCES[activeSource] || MUSIC_SOURCES.deezer;
      return interaction.editReply({
        content:
          res.type === 'PLAYLIST'
            ? `🎶 Added **${res.tracks.length}** tracks via ${srcInfo.emoji} **${srcInfo.name}**!`
            : `🎵 Queued **${res.tracks[0].title}** via ${srcInfo.emoji} **${srcInfo.name}**!`,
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
      const settings = musicDb.getSettings(interaction.guildId);
      if (settings.twenty_four_seven) {
        // 24/7 Mode: stop music cleanly, block autoplay trigger & stay in VC!
        player.data.set('manualStopAt', Date.now());
        player.data.delete('lastTrack');
        clearPlayerSession(interaction.guildId);
        if (typeof player.shoukaku?.stopTrack === 'function') {
          await player.shoukaku.stopTrack().catch(() => {});
        } else {
          await player.skip().catch(() => {});
        }
        player.pause(false);
        await syncVoiceChannelStatus(client, player, { state: 'idle' });
        await syncDjChannel(client, interaction.guildId, null, LEO_FILTERS);
        const ctrlMsg = interaction.message;
        const isDjMsg = ctrlMsg?.id && settings?.dj_panel_ids && Object.values(settings.dj_panel_ids).includes(ctrlMsg.id);
        if (!isDjMsg) await ctrlMsg?.delete?.().catch(() => {});
        return interaction.reply({ content: '⏹️ Stopped playback — staying in VC (**24/7 Mode** is enabled).', flags: MessageFlags.Ephemeral });
      }
      await clearVoiceChannelStatus(client, player);
      const ctrlMsg = interaction.message;
      const isDjMsg = ctrlMsg?.id && settings?.dj_panel_ids && Object.values(settings.dj_panel_ids).includes(ctrlMsg.id);
      await player.destroy().catch(() => {});
      if (!isDjMsg) await ctrlMsg?.delete?.().catch(() => {});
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

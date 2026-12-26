const { defineEvent } = require('../core/defineEvent.js');
const { formatReply } = require('../core/ui.js');
const messageDb = require('../core/messageDb.js');
const musicDb = require('../core/musicDb.js');

module.exports = defineEvent({
  on: 'message',

  async run(bot, message) {
    if (!message.guild || message.author.bot) return;

    // 0. Count guild messages unless channel is blacklisted
    if (!messageDb.isBlacklisted(message.guild.id, message.channel.id)) {
      messageDb.incrementMessage(message.guild.id, message.author.id);

      // Auto-assign any unlocked message milestone roles
      const roles = messageDb.getMessageRoles(message.guild.id);
      if (roles.length > 0 && message.member) {
        const stats = messageDb.getStats(message.guild.id, message.author.id);
        const toAdd = roles
          .filter((r) => stats.total >= r.required_messages && !message.member.roles.cache.has(r.role_id))
          .map((r) => r.role_id);
        if (toAdd.length > 0) {
          message.member.roles.add(toAdd).catch(() => {});
        }
      }
    }

    // 1. Clear Server AFK or Global AFK when the user sends a message
    const serverKey = `${message.guild.id}:${message.author.id}`;
    const globalKey = `global:${message.author.id}`;
    const activeKey = bot.afk.has(serverKey) ? serverKey : bot.afk.has(globalKey) ? globalKey : null;

    if (activeKey) {
      const data = bot.afk.get(activeKey);
      bot.afk.delete(activeKey);

      const mentionSummary =
        data.mentions.length > 0
          ? `\n\n**Mentions while you were away (${data.mentions.length}):**\n` +
          data.mentions
            .slice(-5)
            .map((m) => `• **${m.by}** in <#${m.channelId}> (<t:${m.at}:R>)`)
            .join('\n')
          : '';

      await message
        .reply(
          formatReply({
            container: {
              color: '#F59E0B',
              description: `👋 Welcome back <@${message.author.id}>! Your **${data.scope} AFK** has been removed (since <t:${data.since}:R>).${mentionSummary}`,
            },
          })
        )
        .catch(() => { });
    }

    // 2. Notify if someone mentions a Server-AFK or Global-AFK user
    if (message.mentions.users.size > 0) {
      for (const [, mentioned] of message.mentions.users) {
        if (mentioned.bot || mentioned.id === message.author.id) continue;

        const targetServerKey = `${message.guild.id}:${mentioned.id}`;
        const targetGlobalKey = `global:${mentioned.id}`;
        const afkData = bot.afk.get(targetServerKey) || bot.afk.get(targetGlobalKey);
        if (!afkData) continue;

        afkData.mentions.push({
          by: message.author.username,
          channelId: message.channel.id,
          at: Math.floor(Date.now() / 1000),
        });

        await message
          .reply(
            formatReply({
              container: {
                color: '#F59E0B',
                description: `💤 **${mentioned.username}** is currently **${afkData.scope} AFK** (<t:${afkData.since}:R>)\n> **Reason:** ${afkData.reason}`,
              },
            })
          )
          .catch(() => { });
        break;
      }
    }

    // 3. Dedicated Music Request Channel (direct URL plays immediately; text shows clean multi-select picker!)
    const musicSettings = musicDb.getSettings(message.guild.id);
    const djThreadId = musicSettings.dj_panel_ids?.threadId || null;
    const inDjChannel =
      musicSettings.request_channel_id &&
      (message.channel.id === musicSettings.request_channel_id ||
        (djThreadId && message.channel.id === djThreadId));
    if (inDjChannel && bot.music) {
      const { ActionRowBuilder, StringSelectMenuBuilder, MessageFlags } = require('discord.js');
      const { formatMs } = require('../core/musicCard.js');
      const query = message.content.trim();
      const vc = message.member?.voice?.channel;
      if (vc && query) {
        let player = bot.music.players.get(message.guild.id);
        if (!player) {
          player = await bot.music
            .createPlayer({
              guildId: message.guild.id,
              voiceId: vc.id,
              textId: musicSettings.request_channel_id,
              deaf: true,
              volume: musicSettings.default_volume,
            })
            .catch(() => null);
        }
        if (player && player.voiceId === vc.id) {
          const isUrl = /^https?:\/\//i.test(query);
          const res = await bot.music
            .search(query, { requester: message.author, source: isUrl ? undefined : 'scsearch:' })
            .catch(() => null);
          const tracks = res?.tracks || [];
          if (tracks.length) {
            if (isUrl || res.type === 'PLAYLIST' || tracks.length === 1) {
              if (res.type === 'PLAYLIST') player.queue.add(tracks);
              else player.queue.add(tracks[0]);
              if (!player.playing && !player.paused) await player.play().catch(() => {});
            } else {
              // Clean search results multi-select picker (pick 1–5 songs!)
              const token = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;
              const picks = tracks.slice(0, 8);
              if (!bot._djSearchCache) bot._djSearchCache = new Map();
              bot._djSearchCache.set(token, { userId: message.author.id, tracks: picks });
              setTimeout(() => bot._djSearchCache.delete(token), 40000).unref?.();

              const menu = new ActionRowBuilder().addComponents(
                new StringSelectMenuBuilder()
                  .setCustomId(`nowplaying:dj_pick:${token}`)
                  .setPlaceholder(`Pick song(s) for "${query.slice(0, 40)}"...`)
                  .setMinValues(1)
                  .setMaxValues(Math.min(5, picks.length))
                  .addOptions(
                    picks.map((t, i) => ({
                      label: `${i + 1}. ${String(t.title || 'Track').slice(0, 85)}`,
                      value: String(i),
                      description: `${String(t.author || 'Artist').slice(0, 60)} [${t.isStream ? 'LIVE' : formatMs(t.length)}]`,
                      emoji: '🎵',
                    }))
                  )
              );
              const pickMsg = await message.channel
                .send({
                  content: `🎧 <@${message.author.id}> **Select track(s) to queue:**`,
                  components: [menu],
                })
                .catch(() => null);
              if (pickMsg) {
                setTimeout(() => pickMsg.delete().catch(() => {}), 35000).unref?.();
              }
            }
          }
        }
      }
      await message.delete().catch(() => {});
    }
  },
});

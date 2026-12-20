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

    // 3. Dedicated Music Request Channel auto-play
    const musicSettings = musicDb.getSettings(message.guild.id);
    if (
      musicSettings.request_channel_id &&
      message.channel.id === musicSettings.request_channel_id &&
      bot.music
    ) {
      const vc = message.member?.voice?.channel;
      if (vc && message.content.trim()) {
        let player = bot.music.players.get(message.guild.id);
        if (!player) {
          player = await bot.music
            .createPlayer({
              guildId: message.guild.id,
              voiceId: vc.id,
              textId: message.channel.id,
              deaf: true,
              volume: musicSettings.default_volume,
            })
            .catch(() => null);
        }
        if (player && player.voiceId === vc.id) {
          const res = await bot.music.search(message.content.trim(), { requester: message.author }).catch(() => null);
          if (res?.tracks?.length) {
            if (res.type === 'PLAYLIST') player.queue.add(res.tracks);
            else player.queue.add(res.tracks[0]);
            if (!player.playing && !player.paused) await player.play().catch(() => {});
          }
        }
      }
      await message.delete().catch(() => {});
    }
  },
});

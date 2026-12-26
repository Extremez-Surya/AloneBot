const { defineCommand } = require('../../core/defineCommand.js');

module.exports = defineCommand({
  name: 'afk',
  description: 'Set your Server or Global AFK status.',
  cooldown: 5,
  options: [
    {
      name: 'message',
      description: 'Optional AFK message or reason',
      type: 'text',
      required: false,
    },
  ],

  async run(bot) {
    const reason = bot.options.text('message') || 'No reason provided';

    bot.client.afkPending.set(bot.user.id, reason);

    await bot.sendContainer({
      color: '#F59E0B',
      secret: false,
      blocks: [
        {
          text: [
            '## 💤 Choose AFK Mode',
            'Would you like to set AFK for **this server only** or **all servers (Global)**?',
            '',
            `> **Message:** ${reason}`,
          ].join('\n'),
          // thumbnail: bot.user.displayAvatarURL({ size: 256 }),
        },
      ],
      buttons: [
        {
          id: `afk:server:${bot.user.id}`,
          label: 'Server AFK',
          style: 'primary',
          emoji: '🏠',
        },
        {
          id: `afk:global:${bot.user.id}`,
          label: 'Global AFK',
          style: 'secondary',
          emoji: '🌐',
        },
      ],
    });
  },

  async onAction(bot) {
    if (bot.ownerId && bot.user.id !== bot.ownerId) {
      return bot.sendText({
        text: 'This prompt belongs to someone else. Run `/afk` to set your own!',
        secret: true,
      });
    }

    const isGlobal = bot.action === 'global';
    if (isGlobal) {
      const premiumDb = require('../../core/premiumDb.js');
      const isDev = Boolean(bot.client.config?.developerIds?.includes(bot.user.id));
      if (!isDev && !premiumDb.hasPremium(bot.guild.id, bot.user.id)) {
        return bot.reply({
          text: '👑 **Global AFK** requires **Alone Premium** (`Pro` or `Server Pro`). Use **Server AFK** for free or `/premium` to upgrade!',
          secret: true,
        });
      }
    }
    const pending = bot.client.afkPending;
    const reason = pending?.get(bot.user.id) || 'No reason provided';
    pending?.delete(bot.user.id);

    const key = isGlobal ? `global:${bot.user.id}` : `${bot.guild.id}:${bot.user.id}`;
    const since = Math.floor(Date.now() / 1000);

    bot.client.afk.set(key, {
      reason,
      since,
      scope: isGlobal ? 'Global' : 'Server',
      mentions: [],
    });

    await bot.updateContainer({
      color: '#F59E0B',
      blocks: [
        {
          text: [
            `## 💤 ${isGlobal ? 'Global' : 'Server'} AFK Enabled`,
            `**User:** <@${bot.user.id}>`,
            `**Scope:** \`${isGlobal ? 'All Servers (Global)' : bot.guild.name}\``,
            `**Message:** ${reason}`,
            `**Since:** <t:${since}:R>`,
          ].join('\n'),
          thumbnail: bot.user.displayAvatarURL({ size: 256 }),
        },
      ],
      footer: 'Your AFK will automatically clear when you send a message',
    });
  },
});

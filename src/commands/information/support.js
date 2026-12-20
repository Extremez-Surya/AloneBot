const { defineCommand } = require('../../core/defineCommand.js');

module.exports = defineCommand({
  name: 'support',
  description: 'Get support server links, help resources, and troubleshooting tips.',
  cooldown: 5,

  async run(bot) {
    const botName = bot.client.user?.username || 'Alone';
    const supportUrl = bot.client.config?.supportUrl || 'https://discord.gg/lismocloud';

    await bot.sendContainer({
      color: '#3B82F6',
      blocks: [
        {
          text: [
            `## 🛟 ${botName} — Support Center`,
            `> Need help setting up **${botName}**, found a bug, or want to suggest a feature?`,
          ].join('\n'),
          thumbnail: bot.client.user?.displayAvatarURL?.({ size: 512 }) || undefined,
        },
        '---',
        [
          '**Quick Help**',
          `> ├─ **Commands List:** Run \`/help\` to browse all commands`,
          `> ├─ **Bot Status:** Run \`/ping\` or \`/stats\` to check latency`,
          `> ╰─ **Permissions:** Ensure **${botName}** has \`Send Messages\` & \`Embed Links\``,
        ].join('\n'),
      ],
      footer: `Powered by AstrixCode • Requested by ${bot.user.username}`,
      buttons: [
        {
          label: 'Join Support Server',
          url: supportUrl,
          emoji: '💬',
        },
        {
          label: 'Hosting Partner',
          url: 'https://lismo.cloud/',
          emoji: '🌐',
        },
      ],
    });
  },
});

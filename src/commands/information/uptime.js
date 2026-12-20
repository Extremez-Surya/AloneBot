const os = require('node:os');
const { defineCommand } = require('../../core/defineCommand.js');

function formatDetailedUptime(ms) {
  const sec = Math.floor(ms / 1000);
  const days = Math.floor(sec / 86400);
  const hours = Math.floor((sec % 86400) / 3600);
  const minutes = Math.floor((sec % 3600) / 60);
  const seconds = sec % 60;
  return { days, hours, minutes, seconds };
}

/**
 * @returns {import('../../core/types').ContainerV2Input}
 */
function buildUptimeUI(client, requester) {
  const uptimeMs = client.uptime || 0;
  const { days, hours, minutes, seconds } = formatDetailedUptime(uptimeMs);
  const startedTs = Math.floor((Date.now() - uptimeMs) / 1000);
  const host = formatDetailedUptime(os.uptime() * 1000);

  return {
    color: '#10B981',
    blocks: [
      {
        text: [
          `## ⏱️ ${client.user?.username || 'Alone'} — Uptime`,
          '',
          `**Bot Uptime:** \`${days}d ${hours}h ${minutes}m ${seconds}s\``,
          `**Started At:** <t:${startedTs}:F> (<t:${startedTs}:R>)`,
          `**WebSocket Ping:** \`${client.ws.ping}ms\``,
          `**Host Uptime:** \`${host.days}d ${host.hours}h ${host.minutes}m\``,
        ].join('\n'),
        thumbnail: client.user?.displayAvatarURL?.({ size: 256 }) || undefined,
      },
    ],
    footer: `Requested by ${requester.username}`,
    buttons: [
      {
        id: `uptime:refresh:${requester.id}`,
        label: 'Refresh',
        style: 'secondary',
        emoji: '🔄',
      },
    ],
  };
}

module.exports = defineCommand({
  name: 'uptime',
  description: 'View detailed bot uptime and host status.',
  cooldown: 3,

  async run(bot) {
    await bot.sendContainer(buildUptimeUI(bot.client, bot.user));
  },

  async onAction(bot) {
    if (bot.ownerId && bot.user.id !== bot.ownerId) {
      return bot.sendText({
        text: 'This panel belongs to someone else. Run `/uptime` to open your own!',
        secret: true,
      });
    }

    if (bot.action === 'refresh') {
      return bot.updateContainer(buildUptimeUI(bot.client, bot.user));
    }
  },
});

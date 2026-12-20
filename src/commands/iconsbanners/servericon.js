const { defineCommand } = require('../../core/defineCommand.js');

module.exports = defineCommand({
  name: 'servericon',
  description: 'View this server’s high-resolution icon.',
  cooldown: 3,

  async run(bot) {
    const guild = bot.guild;
    if (!guild) return;

    const isAnimated = Boolean(guild.icon?.startsWith('a_'));
    const iconUrl = guild.iconURL({
      size: 4096,
      extension: isAnimated ? 'gif' : 'png',
    });

    if (!iconUrl) {
      return bot.sendText({
        text: `**${guild.name}** does not have a server icon set.`,
        secret: true,
      });
    }

    const badge = isAnimated ? '  •  `ANIMATED GIF`' : '';
    await bot.sendContainer({
      color: '#14B8A6',
      image: iconUrl,
      blocks: [`**${guild.name}** — Server Icon${badge}`],
    });
  },
});

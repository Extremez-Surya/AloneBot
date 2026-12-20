const { defineCommand } = require('../../core/defineCommand.js');

module.exports = defineCommand({
  name: 'serverbanner',
  description: 'View this server’s high-resolution banner or invite splash.',
  cooldown: 3,

  async run(bot) {
    const guild = bot.guild;
    if (!guild) return;

    const isAnimated = Boolean(guild.banner?.startsWith('a_'));
    const bannerUrl = guild.bannerURL({
      size: 4096,
      extension: isAnimated ? 'gif' : 'png',
    });
    const splashUrl = guild.splashURL?.({ size: 4096, extension: 'png' });

    const imageUrl = bannerUrl || splashUrl;
    if (!imageUrl) {
      return bot.sendText({
        text: `**${guild.name}** does not have a server banner or invite splash set.`,
        secret: true,
      });
    }

    const label = bannerUrl ? 'Server Banner' : 'Invite Splash';
    const badge = bannerUrl && isAnimated ? '  •  `ANIMATED GIF`' : '';

    await bot.sendContainer({
      color: '#0EA5E9',
      image: imageUrl,
      blocks: [`**${guild.name}** — ${label}${badge}`],
    });
  },
});

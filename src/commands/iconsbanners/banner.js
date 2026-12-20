const { defineCommand } = require('../../core/defineCommand.js');

module.exports = defineCommand({
  name: 'banner',
  description: 'View a user’s high-resolution profile banner.',
  cooldown: 3,
  options: [
    {
      name: 'user',
      description: 'User whose banner you want to view',
      type: 'user',
      required: false,
    },
  ],

  async run(bot) {
    await bot.interaction.deferReply();
    const target = bot.options.user('user') || bot.user;
    const fullUser = await bot.client.users.fetch(target.id, { force: true }).catch(() => target);

    const isAnimated = Boolean(fullUser.banner?.startsWith('a_'));
    const bannerUrl = fullUser.bannerURL?.({
      size: 4096,
      extension: isAnimated ? 'gif' : 'png',
    });

    if (!bannerUrl) {
      return bot.edit({
        text: `**${fullUser.username}** does not have a profile banner set.`,
      });
    }

    const badge = isAnimated ? '  •  `NITRO GIF`' : '';
    await bot.edit({
      container: {
        color: '#D946EF',
        image: bannerUrl,
        blocks: [`**${fullUser.username}** — Profile Banner${badge}`],
      },
    });
  },
});

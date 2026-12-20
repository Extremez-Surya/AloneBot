const { defineCommand } = require('../../core/defineCommand.js');

module.exports = defineCommand({
  name: 'snipe',
  description: 'View the most recently deleted message in this channel.',
  cooldown: 3,

  async run(bot) {
    const channelId = bot.interaction.channelId;
    const snipe = bot.client.snipes.get(channelId);

    if (!snipe) {
      return bot.sendContainer({
        secret: true,
        blocks: [
          '### ⚠️ Notice',
          'No deleted message to show in this channel.',
        ],
      });
    }

    const msgText = snipe.content
      ? snipe.content
          .split('\n')
          .map((line) => `> ${line}`)
          .join('\n')
      : '> *Image attachment*';

    await bot.sendContainer({
      noPing: true,
      image: snipe.image || undefined,
      blocks: [
        [
          `> **Author:** <@${snipe.authorId}>`,
          `> **Deleted:** <t:${snipe.deletedAt}:R>`,
          '',
          '**Message**',
          msgText,
        ].join('\n'),
      ],
    });
  },
});

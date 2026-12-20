const { defineCommand } = require('../../core/defineCommand.js');
const { generateVoteBanner } = require('../../core/banner.js');

module.exports = defineCommand({
  name: 'vote',
  description: 'Support Alone by voting on Discord bot lists.',
  cooldown: 5,

  async run(bot) {
    await bot.interaction.deferReply();

    const client = bot.client;
    const botName = client.user?.username || 'Alone';
    const botId = client.user?.id || '0';

    const topggUrl = client.config?.voteUrls?.topgg || `https://top.gg/bot/${botId}/vote`;
    const dblUrl = client.config?.voteUrls?.dbl || `https://discordbotlist.com/bots/${botId}/upvote`;
    const supportUrl = client.config?.supportUrl || 'https://discord.gg/lismocloud';

    await bot.edit({
      container: {
        color: '#EC4899',
        image: generateVoteBanner(botName),
        blocks: [],
        footer: `Thank you for supporting ${botName}! • Requested by ${bot.user.username}`,
        buttons: [
          {
            label: 'Vote on Top.gg',
            url: topggUrl,
            emoji: '⭐',
          },
          {
            label: 'Vote on DBL',
            url: dblUrl,
            emoji: '🗳️',
          },
          {
            label: 'Support Server',
            url: supportUrl,
            emoji: '💬',
          },
        ],
      },
    });
  },
});

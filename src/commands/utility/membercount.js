const { ChannelType } = require('discord.js');
const { defineCommand } = require('../../core/defineCommand.js');

/**
 * @returns {import('../../core/types').ContainerV2Input}
 */
function buildMemberCountUI(guild, requester) {
  const total = guild.memberCount;
  const bots = guild.members.cache.filter((m) => m.user.bot).size;
  const humans = Math.max(0, total - bots);
  const humanPct = total > 0 ? Math.round((humans / total) * 100) : 100;
  const botPct = total > 0 ? 100 - humanPct : 0;

  const boosters = guild.members.cache.filter((m) => Boolean(m.premiumSinceTimestamp)).size;
  const boosts = guild.premiumSubscriptionCount || 0;
  const roles = Math.max(0, guild.roles.cache.size - 1);
  const textCh = guild.channels.cache.filter((c) => c.type === ChannelType.GuildText).size;
  const voiceCh = guild.channels.cache.filter((c) => c.type === ChannelType.GuildVoice).size;
  const channels = textCh + voiceCh;
  const createdTs = Math.floor(guild.createdTimestamp / 1000);

  return {
    image: guild.bannerURL?.({ size: 1024 }) || undefined,
    blocks: [
      {
        text: [
          `## 👥 ${guild.name} — Member Count`,
          `> Live community & server population overview.`,
        ].join('\n'),
        thumbnail: guild.iconURL({ size: 512 }) || undefined,
      },
      '---',
      [
        '**Member Breakdown**',
        `> ├─ **Total Members:** \`${total.toLocaleString()}\``,
        `> ├─ **Humans:** \`${humans.toLocaleString()}\` (\`${humanPct}%\`)`,
        `> ├─ **Bots:** \`${bots.toLocaleString()}\` (\`${botPct}%\`)`,
        `> ╰─ **Boosters:** \`${boosters}\` (Level \`${guild.premiumTier}\` • \`${boosts}\` boosts)`,
      ].join('\n'),
      '---',
      [
        '**Server Snapshot**',
        `> ├─ **Roles:** \`${roles}\``,
        `> ├─ **Channels:** \`${channels}\` (\`${textCh}\` Text • \`${voiceCh}\` Voice)`,
        `> ╰─ **Created:** <t:${createdTs}:R>`,
      ].join('\n'),
    ],
    footer: `Requested by ${requester.username}`,
    buttons: [
      {
        id: `membercount:refresh:${requester.id}`,
        label: 'Refresh',
        style: 'secondary',
        emoji: '🔄',
      },
    ],
  };
}

module.exports = defineCommand({
  name: 'membercount',
  description: 'View classic server member statistics.',
  cooldown: 5,

  async run(bot) {
    if (!bot.guild) return;
    await bot.sendContainer(buildMemberCountUI(bot.guild, bot.user));
  },

  async onAction(bot) {
    if (bot.ownerId && bot.user.id !== bot.ownerId) {
      return bot.sendText({
        text: 'This panel belongs to someone else. Run `/membercount` to open your own!',
        secret: true,
      });
    }

    if (bot.action === 'refresh' && bot.guild) {
      return bot.updateContainer(buildMemberCountUI(bot.guild, bot.user));
    }
  },
});

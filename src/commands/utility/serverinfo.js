const { ChannelType, GuildVerificationLevel } = require('discord.js');
const { defineCommand } = require('../../core/defineCommand.js');

const VERIFICATION_LABELS = {
  [GuildVerificationLevel.None]: 'None',
  [GuildVerificationLevel.Low]: 'Low',
  [GuildVerificationLevel.Medium]: 'Medium',
  [GuildVerificationLevel.High]: 'High',
  [GuildVerificationLevel.VeryHigh]: 'Highest',
};

/**
 * @returns {Promise<import('../../core/types').ContainerV2Input>}
 */
async function buildServerInfoUI(guild, requester, tab = 'main') {
  const iconUrl = guild.iconURL({ size: 512 }) || undefined;
  const bannerUrl = guild.bannerURL({ size: 1024 }) || undefined;

  let body = '';
  let heading = `## 🌐 ${guild.name}`;

  if (tab === 'channels') {
    heading = `## 💬 ${guild.name} — Channels Information`;
    const ch = guild.channels.cache;
    const text = ch.filter((c) => c.type === ChannelType.GuildText).size;
    const voice = ch.filter((c) => c.type === ChannelType.GuildVoice).size;
    const categories = ch.filter((c) => c.type === ChannelType.GuildCategory).size;
    const announcements = ch.filter((c) => c.type === ChannelType.GuildAnnouncement).size;
    const stages = ch.filter((c) => c.type === ChannelType.GuildStageVoice).size;
    const forums = ch.filter((c) => c.type === ChannelType.GuildForum).size;
    const media = ch.filter((c) => c.type === ChannelType.GuildMedia).size;

    body = [
      '**Channel Statistics**',
      `**Total Channels:** \`${ch.size}\``,
      `**Text Channels:** \`${text}\``,
      `**Voice Channels:** \`${voice}\``,
      `**Categories:** \`${categories}\``,
      `**Announcements:** \`${announcements}\``,
      `**Stages:** \`${stages}\``,
      `**Forums:** \`${forums}\``,
      `**Media:** \`${media}\``,
    ].join('\n');
  } else if (tab === 'members') {
    heading = `## 👥 ${guild.name} — Members Information`;
    const bots = guild.members.cache.filter((m) => m.user.bot).size;
    const humans = Math.max(0, guild.memberCount - bots);

    const roles = guild.roles.cache
      .filter((r) => r.id !== guild.id)
      .sort((a, b) => b.position - a.position)
      .map((r) => `<@&${r.id}>`);

    const topRoles =
      roles.length > 0
        ? roles.slice(0, 15).join(' ') + (roles.length > 15 ? ` \`and ${roles.length - 15} more...\`` : '')
        : 'None';

    body = [
      '**Member Statistics**',
      `**Total Members:** \`${guild.memberCount}\``,
      `**Bots:** \`${bots}\``,
      `**Humans:** \`${humans}\``,
      '',
      '**Roles**',
      `**Total Roles:** \`${roles.length}\``,
      `**Top 15 Roles:**`,
      topRoles,
    ].join('\n');
  } else if (tab === 'boost') {
    heading = `## 🚀 ${guild.name} — Boost Information`;
    const vanity = guild.vanityURLCode
      ? await guild.fetchVanityData().catch(() => ({ code: guild.vanityURLCode, uses: null }))
      : null;

    body = [
      '**Boost Status**',
      `**Boost Level:** Level \`${guild.premiumTier}\``,
      `**Boost Count:** \`${guild.premiumSubscriptionCount || 0}\` boost(s)`,
      `**Boost Bar:** \`${guild.premiumProgressBarEnabled ? 'Enabled' : 'Disabled'}\``,
      `**Vanity URL:** ${vanity ? `\`${vanity.code}\`` : '`None`'}`,
      `**Banner:** \`${guild.banner ? 'Available' : 'None'}\``,
      `**Splash:** \`${guild.splash ? 'Available' : 'None'}\``,
      `**Discovery Splash:** \`${guild.discoverySplash ? 'Available' : 'None'}\``,
    ].join('\n');
  } else if (tab === 'features') {
    heading = `## ✨ ${guild.name} — Server Features`;
    const features = guild.features || [];

    body =
      features.length > 0
        ? ['**Server Features**', ...features.map((f) => `✅ \`${f.toLowerCase().replace(/_/g, ' ')}\``)].join('\n')
        : '**Server Features**\nNo special features enabled.';
  } else {
    heading = `## 🌐 ${guild.name} — Server Information`;
    const owner = await guild.fetchOwner().catch(() => null);
    const createdTs = Math.floor(guild.createdTimestamp / 1000);
    const bans = await guild.bans.fetch().catch(() => null);
    const invites = await guild.invites.fetch().catch(() => null);
    const vanity = guild.vanityURLCode
      ? await guild.fetchVanityData().catch(() => ({ code: guild.vanityURLCode, uses: null }))
      : null;

    body = [
      '**About**',
      `**Name:** ${guild.name}`,
      `**ID:** \`${guild.id}\``,
      `**Owner:** ${owner ? `<@${owner.id}> (\`${owner.id}\`)` : 'Unknown'}`,
      `**Created:** <t:${createdTs}:R> (<t:${createdTs}:D>)`,
      `**Description:** ${guild.description || 'None'}`,
      `**Locale:** \`${guild.preferredLocale || 'en-US'}\``,
      `**Members:** \`${guild.memberCount}\``,
      `**Banned Members:** \`${bans ? bans.size : 'No Access'}\``,
      '',
      '**Server Settings**',
      `**Verification Level:** \`${VERIFICATION_LABELS[guild.verificationLevel] || 'Unknown'}\``,
      `**AFK Channel:** ${guild.afkChannelId ? `<#${guild.afkChannelId}>` : '`None`'}`,
      `**AFK Timeout:** \`${Math.round((guild.afkTimeout || 0) / 60)} min(s)\``,
      `**System Channel:** ${guild.systemChannelId ? `<#${guild.systemChannelId}>` : '`None`'}`,
      `**Boost Bar:** \`${guild.premiumProgressBarEnabled ? 'Enabled' : 'Disabled'}\``,
      `**Active Invites:** \`${invites ? invites.size : 'No Access'}\``,
      `**Vanity URL:** ${vanity ? `\`${vanity.code}\`` : '`None`'}`,
      ...(vanity && vanity.uses !== null ? [`**Vanity Uses:** \`${vanity.uses}\``] : []),
    ].join('\n');
  }

  return {
    color: '#2563EB',
    image: tab === 'main' ? bannerUrl : undefined,
    blocks: [
      {
        text: `${heading}\n\n${body}`,
        thumbnail: iconUrl,
      },
    ],
    footer: `Requested by ${requester.username}`,
    buttons: [
      {
        id: `serverinfo:main:${requester.id}`,
        label: 'Main Info',
        style: tab === 'main' ? 'primary' : 'secondary',
        disabled: tab === 'main',
      },
      {
        id: `serverinfo:channels:${requester.id}`,
        label: 'Channels',
        style: tab === 'channels' ? 'primary' : 'secondary',
        disabled: tab === 'channels',
      },
      {
        id: `serverinfo:members:${requester.id}`,
        label: 'Members',
        style: tab === 'members' ? 'primary' : 'secondary',
        disabled: tab === 'members',
      },
      {
        id: `serverinfo:boost:${requester.id}`,
        label: 'Boost',
        style: tab === 'boost' ? 'primary' : 'secondary',
        disabled: tab === 'boost',
      },
      {
        id: `serverinfo:features:${requester.id}`,
        label: 'Features',
        style: tab === 'features' ? 'primary' : 'secondary',
        disabled: tab === 'features',
      },
    ],
  };
}

module.exports = defineCommand({
  name: 'serverinfo',
  description: 'View detailed server statistics, channels, members, boosts, and features.',
  cooldown: 5,

  async run(bot) {
    if (!bot.guild) return;
    await bot.sendContainer(await buildServerInfoUI(bot.guild, bot.user, 'main'));
  },

  async onAction(bot) {
    if (bot.ownerId && bot.user.id !== bot.ownerId) {
      return bot.sendText({
        text: 'This panel belongs to someone else. Run `/serverinfo` to open your own!',
        secret: true,
      });
    }

    if (!bot.guild) return;
    await bot.updateContainer(await buildServerInfoUI(bot.guild, bot.user, bot.action));
  },
});

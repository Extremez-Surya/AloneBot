const { PermissionFlagsBits } = require('discord.js');
const { defineCommand } = require('../../core/defineCommand.js');

const BADGE_LABELS = {
  Staff: '🛡️ Discord Staff',
  Partner: '🤝 Partner',
  Hypesquad: '🎉 HypeSquad Events',
  BugHunterLevel1: '🐛 Bug Hunter',
  BugHunterLevel2: '🐛 Bug Hunter Gold',
  HypeSquadOnlineHouse1: '⚔️ Bravery',
  HypeSquadOnlineHouse2: '💡 Brilliance',
  HypeSquadOnlineHouse3: '⚖️ Balance',
  PremiumEarlySupporter: '💎 Early Supporter',
  VerifiedDeveloper: '🤖 Early Bot Dev',
  ActiveDeveloper: '⚡ Active Developer',
  VerifiedBot: '✅ Verified Bot',
};

const KEY_PERMS = [
  ['Administrator', PermissionFlagsBits.Administrator],
  ['Manage Server', PermissionFlagsBits.ManageGuild],
  ['Manage Channels', PermissionFlagsBits.ManageChannels],
  ['Manage Roles', PermissionFlagsBits.ManageRoles],
  ['Manage Messages', PermissionFlagsBits.ManageMessages],
  ['Kick Members', PermissionFlagsBits.KickMembers],
  ['Ban Members', PermissionFlagsBits.BanMembers],
  ['Timeout Members', PermissionFlagsBits.ModerateMembers],
  ['Mention Everyone', PermissionFlagsBits.MentionEveryone],
];

/**
 * @returns {Promise<import('../../core/types').ContainerV2Input>}
 */
async function buildUserInfoUI(client, guild, target, requester, tab = 'main') {
  const fullUser = await client.users.fetch(target.id, { force: true }).catch(() => target);
  const member =
    guild?.members.cache.get(target.id) ||
    (await guild?.members.fetch(target.id).catch(() => null));

  const isAnimated = Boolean(fullUser.avatar?.startsWith('a_'));
  const avatarUrl = fullUser.displayAvatarURL({ size: 512, extension: isAnimated ? 'gif' : 'png' });
  const largeAvatarUrl = fullUser.displayAvatarURL({ size: 4096, extension: isAnimated ? 'gif' : 'png' });
  const bannerUrl = fullUser.bannerURL?.({ size: 1024 }) || undefined;

  let heading = `## 👤 ${fullUser.username}`;
  let body = '';

  if (tab === 'roles') {
    heading = `## 🎭 ${fullUser.username} — Roles Information`;
    if (!member) {
      body = 'This user is not a member of this server.';
    } else {
      const roles = member.roles.cache
        .filter((r) => r.id !== guild.id)
        .sort((a, b) => b.position - a.position)
        .map((r) => `<@&${r.id}>`);

      const roleList =
        roles.length > 0
          ? roles.slice(0, 20).join(' ') + (roles.length > 20 ? ` \`and ${roles.length - 20} more...\`` : '')
          : 'None';

      body = [
        '**Role Summary**',
        `**Total Roles:** \`${roles.length}\``,
        `**Highest Role:** ${roles.length > 0 ? member.roles.highest : '`None`'}`,
        `**Hoist Role:** ${member.roles.hoist ? `${member.roles.hoist}` : '`None`'}`,
        `**Display Color:** \`${member.displayHexColor || '#000000'}\``,
        '',
        '**Assigned Roles**',
        roleList,
      ].join('\n');
    }
  } else if (tab === 'perms') {
    heading = `## 🔐 ${fullUser.username} — Key Permissions`;
    if (!member) {
      body = 'This user is not a member of this server.';
    } else if (guild.ownerId === member.id) {
      body = '👑 **Server Owner** — Has full permissions across the entire server.';
    } else {
      const permLines = KEY_PERMS.map(([label, flag]) => {
        const has = member.permissions.has(flag);
        return `${has ? '✅' : '❌'} \`${label}\``;
      });
      body = ['**Key Server Permissions**', ...permLines].join('\n');
    }
  } else if (tab === 'media') {
    heading = `## 🖼️ ${fullUser.username} — Avatar & Banner`;
    body = [
      `**Avatar Type:** \`${isAnimated ? 'Animated GIF (Nitro)' : 'Static Image'}\``,
      `**Profile Banner:** \`${bannerUrl ? 'Available' : 'None'}\``,
      `**Server Avatar:** \`${member?.avatar ? 'Custom Server Avatar' : 'Same as Global'}\``,
    ].join('\n');
  } else {
    heading = `## 👤 ${fullUser.username} — User Information`;
    const createdTs = Math.floor(fullUser.createdTimestamp / 1000);
    const joinedTs = member?.joinedTimestamp ? Math.floor(member.joinedTimestamp / 1000) : null;
    const boostTs = member?.premiumSinceTimestamp ? Math.floor(member.premiumSinceTimestamp / 1000) : null;

    const flags = fullUser.flags?.toArray?.() || [];
    const badges = flags.map((f) => BADGE_LABELS[f]).filter(Boolean);

    const lines = [
      '**Identity**',
      `**Username:** \`${fullUser.tag || fullUser.username}\``,
      `**Display Name:** ${fullUser.globalName || fullUser.username}`,
      `**ID:** \`${fullUser.id}\``,
      `**Type:** \`${fullUser.bot ? 'Bot' : 'Human'}\``,
      `**Created:** <t:${createdTs}:R> (<t:${createdTs}:D>)`,
      `**Badges:** ${badges.length > 0 ? badges.join(' • ') : '`None`'}`,
    ];

    if (member) {
      const roleCount = member.roles.cache.filter((r) => r.id !== guild.id).size;
      lines.push(
        '',
        '**Server Profile**',
        `**Nickname:** \`${member.nickname || 'None'}\``,
        joinedTs ? `**Joined Server:** <t:${joinedTs}:R> (<t:${joinedTs}:D>)` : null,
        `**Highest Role:** ${roleCount > 0 ? member.roles.highest : '`None`'}`,
        `**Roles:** \`${roleCount}\``,
        `**Boosting:** ${boostTs ? `Since <t:${boostTs}:R>` : '`Not Boosting`'}`
      );
    }

    body = lines.filter(Boolean).join('\n');
  }

  return {
    color: '#7C3AED',
    image: tab === 'media' ? largeAvatarUrl : tab === 'main' ? bannerUrl : undefined,
    blocks: [
      tab === 'media'
        ? `${heading}\n\n${body}`
        : {
          text: `${heading}\n\n${body}`,
          thumbnail: avatarUrl,
        },
    ],
    footer: `Requested by ${requester.username}`,
    buttons: [
      {
        id: `userinfo:main:${requester.id}:${fullUser.id}`,
        label: 'Main Info',
        style: tab === 'main' ? 'primary' : 'secondary',
        disabled: tab === 'main',
      },
      {
        id: `userinfo:roles:${requester.id}:${fullUser.id}`,
        label: 'Roles',
        style: tab === 'roles' ? 'primary' : 'secondary',
        disabled: tab === 'roles',
      },
      {
        id: `userinfo:perms:${requester.id}:${fullUser.id}`,
        label: 'Permissions',
        style: tab === 'perms' ? 'primary' : 'secondary',
        disabled: tab === 'perms',
      },
      {
        id: `userinfo:media:${requester.id}:${fullUser.id}`,
        label: 'Avatar',
        style: tab === 'media' ? 'primary' : 'secondary',
        disabled: tab === 'media',
      },
    ],
  };
}

module.exports = defineCommand({
  name: 'userinfo',
  description: 'View detailed user profile, roles, permissions, and avatar.',
  cooldown: 3,
  options: [
    {
      name: 'user',
      description: 'User to inspect',
      type: 'user',
      required: false,
    },
  ],

  async run(bot) {
    const target = bot.options.user('user') || bot.user;
    await bot.sendContainer(await buildUserInfoUI(bot.client, bot.guild, target, bot.user, 'main'));
  },

  async onAction(bot) {
    const [, tab, ownerId, targetId] = bot.interaction.customId.split(':');
    if (ownerId && bot.user.id !== ownerId) {
      return bot.sendText({
        text: 'This panel belongs to someone else. Run `/userinfo` to open your own!',
        secret: true,
      });
    }

    const target = await bot.client.users.fetch(targetId).catch(() => null);
    if (!target) {
      return bot.sendText({ text: 'Could not find that user.', secret: true });
    }

    await bot.updateContainer(await buildUserInfoUI(bot.client, bot.guild, target, bot.user, tab));
  },
});

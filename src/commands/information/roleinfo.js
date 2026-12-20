const { PermissionFlagsBits } = require('discord.js');
const { defineCommand } = require('../../core/defineCommand.js');

const MEMBERS_PER_PAGE = 15;

function formatPermName(perm) {
  return perm.replace(/([A-Z])/g, ' $1').trim();
}

function hexToRgb(hex) {
  if (!hex || hex === '#000000') return 'Default (None)';
  const num = parseInt(hex.slice(1), 16);
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;
  return `rgb(${r}, ${g}, ${b})`;
}

/**
 * @returns {import('../../core/types').ContainerV2Input}
 */
function buildRoleInfoUI(guild, role, requester, tab = 'overview', page = 0) {
  const hex = role.hexColor && role.hexColor !== '#000000' ? role.hexColor : '#5865F2';
  const iconUrl = role.iconURL?.({ size: 256 }) || undefined;
  const createdTs = Math.floor(role.createdTimestamp / 1000);
  const totalRoles = guild.roles.cache.size;

  const sortedRoles = [...guild.roles.cache.values()].sort((a, b) => b.position - a.position);
  const idx = sortedRoles.findIndex((r) => r.id === role.id);
  const aboveRole = idx > 0 ? sortedRoles[idx - 1] : null;
  const belowRole = idx >= 0 && idx < sortedRoles.length - 1 ? sortedRoles[idx + 1] : null;

  const roleMembers = [...(role.members?.values() || [])];
  const botCount = roleMembers.filter((m) => m.user?.bot).length;
  const humanCount = roleMembers.length - botCount;

  let body = '';
  let totalPages = 1;
  let safePage = 0;

  if (tab === 'perms') {
    if (role.permissions.has(PermissionFlagsBits.Administrator)) {
      body = '👑 **Administrator**\n> This role grants **all permissions** across the entire server.';
    } else {
      const granted = role.permissions.toArray();
      body =
        granted.length > 0
          ? [
            `**Granted Permissions (\`${granted.length}\`)**`,
            granted.map((p) => `\`${formatPermName(p)}\``).join('  '),
          ].join('\n\n')
          : 'No special permissions are enabled for this role.';
    }
  } else if (tab === 'members') {
    totalPages = Math.max(1, Math.ceil(roleMembers.length / MEMBERS_PER_PAGE));
    safePage = Math.min(Math.max(0, page), totalPages - 1);
    const slice = roleMembers.slice(safePage * MEMBERS_PER_PAGE, (safePage + 1) * MEMBERS_PER_PAGE);

    const listText =
      slice.length > 0
        ? slice
          .map((m, i) => `\`${safePage * MEMBERS_PER_PAGE + i + 1}.\` <@${m.id}> (\`${m.user?.username || m.id}\`)`)
          .join('\n')
        : 'No cached members currently have this role.';

    body = [
      `**Members Overview (\`${roleMembers.length}\`)** — 👤 ${humanCount} Humans • 🤖 ${botCount} Bots`,
      '',
      listText,
    ].join('\n');
  } else {
    body = [
      `**Identity & Color**`,
      `> ├─ **Role:** ${role.name} (<@&${role.id}>)`,
      `> ├─ **Role ID:** \`${role.id}\``,
      `> ├─ **Color:** \`${role.hexColor || '#000000'}\` (${hexToRgb(role.hexColor)})`,
      `> ╰─ **Position:** \`#${role.position}\` of \`${totalRoles}\``,
      '',
      `**Hierarchy & Stats**`,
      `> ├─ **Above:** ${aboveRole ? `<@&${aboveRole.id}>` : '`Highest Role`'}   •   **Below:** ${belowRole ? `<@&${belowRole.id}>` : '`@everyone`'}`,
      `> ├─ **Members:** \`${roleMembers.length}\` (👤 ${humanCount} • 🤖 ${botCount})`,
      `> ├─ **Hoisted:** \`${role.hoist ? 'Yes' : 'No'}\`   •   **Mentionable:** \`${role.mentionable ? 'Yes' : 'No'}\``,
      `> ├─ **Managed:** \`${role.managed ? 'Yes (Bot/Integration)' : 'No'}\``,
      `> ╰─ **Created:** <t:${createdTs}:R> (<t:${createdTs}:D>)`,
    ].join('\n');
  }

  const subtitle =
    tab === 'perms'
      ? 'Full permissions assigned to this role.'
      : tab === 'members'
        ? `Members holding this role • Page ${safePage + 1}/${totalPages}`
        : 'Role configuration, hierarchy & statistics.';

  const mainRow = [
    {
      id: `roleinfo:overview:${requester.id}:${role.id}`,
      label: 'Overview',
      emoji: '📋',
      style: tab === 'overview' ? 'primary' : 'secondary',
      disabled: tab === 'overview',
    },
    {
      id: `roleinfo:perms:${requester.id}:${role.id}`,
      label: 'Permissions',
      emoji: '🔐',
      style: tab === 'perms' ? 'primary' : 'secondary',
      disabled: tab === 'perms',
    },
    {
      id: `roleinfo:members:${requester.id}:${role.id}:0`,
      label: `Members (${roleMembers.length})`,
      emoji: '👥',
      style: tab === 'members' ? 'primary' : 'secondary',
      disabled: tab === 'members',
    },
  ];

  /** @type {import('../../core/types').ButtonInput[][]} */
  const buttonRows = [mainRow];
  if (tab === 'members' && totalPages > 1) {
    buttonRows.push([
      {
        id: `roleinfo:mprev:${requester.id}:${role.id}:${safePage - 1}`,
        label: 'Prev',
        emoji: '◀️',
        style: 'secondary',
        disabled: safePage <= 0,
      },
      {
        id: `roleinfo:mpage:${requester.id}:${role.id}`,
        label: `Page ${safePage + 1} / ${totalPages}`,
        style: 'secondary',
        disabled: true,
      },
      {
        id: `roleinfo:mnext:${requester.id}:${role.id}:${safePage + 1}`,
        label: 'Next',
        emoji: '▶️',
        style: 'secondary',
        disabled: safePage >= totalPages - 1,
      },
    ]);
  }

  return {
    color: /** @type {`#${string}`} */ (hex),
    noPing: true,
    blocks: [
      {
        text: [`## 🎭 Role Info — ${role.name}`].join('\n'),
        thumbnail: iconUrl,
      },
      '---',
      body,
    ],
    footer: `Requested by ${requester.username}`,
    buttonRows,
  };
}

module.exports = defineCommand({
  name: 'roleinfo',
  description: 'View detailed role info, hierarchy, permissions, and members.',
  cooldown: 3,
  options: [
    {
      name: 'role',
      description: 'Role to inspect',
      type: 'role',
      required: true,
    },
  ],

  async run(bot) {
    const picked = bot.options.role('role');
    const role = picked ? bot.guild?.roles.cache.get(picked.id) : null;

    if (!role || !bot.guild) {
      return bot.sendText({ text: 'Could not find that role in this server.', secret: true });
    }

    await bot.sendContainer(buildRoleInfoUI(bot.guild, role, bot.user, 'overview', 0));
  },

  async onAction(bot) {
    const [, rawTab, ownerId, roleId, pageStr] = bot.interaction.customId.split(':');
    if (ownerId && bot.user.id !== ownerId) {
      return bot.sendText({
        text: 'This panel belongs to someone else. Run `/roleinfo` to open your own!',
        secret: true,
      });
    }

    const role = bot.guild?.roles.cache.get(roleId);
    if (!role || !bot.guild) {
      return bot.sendText({ text: 'This role no longer exists.', secret: true });
    }

    const tab = rawTab === 'mprev' || rawTab === 'mnext' ? 'members' : rawTab;
    const page = Number(pageStr) || 0;
    await bot.updateContainer(buildRoleInfoUI(bot.guild, role, bot.user, tab, page));
  },
});

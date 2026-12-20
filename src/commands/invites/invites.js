const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { formatReply } = require('../../core/ui.js');
const inviteDb = require('../../core/inviteDb.js');

const PAGE_SIZE = 10;

function buildInvitedUI(client, requester, target, records, page = 0) {
  const totalPages = Math.max(1, Math.ceil(records.length / PAGE_SIZE));
  const safePage = Math.max(0, Math.min(page, totalPages - 1));
  const slice = records.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

  const listText =
    slice.length > 0
      ? slice
          .map((r, idx) => {
            const num = safePage * PAGE_SIZE + idx + 1;
            const flag = r.is_fake ? ' *(fake)*' : '';
            return `\`${num}.\` <@${r.member_id}> • Code: \`${r.invite_code || 'N/A'}\` • <t:${r.joined_at}:R>${flag}`;
          })
          .join('\n')
      : `${target} hasn't invited any tracked members yet.`;

  const buttons =
    totalPages > 1
      ? [
          {
            id: `invites:page:${target.id}:${safePage - 1}`,
            label: 'Prev',
            emoji: '◀️',
            disabled: safePage === 0,
          },
          {
            id: `invites:page:${target.id}:${safePage + 1}`,
            label: 'Next',
            emoji: '▶️',
            disabled: safePage >= totalPages - 1,
          },
        ]
      : undefined;

  return {
    blocks: [
      {
        text: `## 👥 Invited Members — ${target.username}\nTotal tracked invites: **${records.length}**`,
        thumbnail: target.displayAvatarURL({ size: 256 }),
      },
      '---',
      listText,
    ],
    buttons,
    footer: `Page ${safePage + 1}/${totalPages} • Requested by ${requester.username}`,
  };
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('invites')
    .setDescription('View and manage server invite stats, inviters, codes, and variables.')
    .addSubcommand((sub) =>
      sub
        .setName('stats')
        .setDescription('Displays the invite stats of a member.')
        .addUserOption((o) => o.setName('user').setDescription('Member (defaults to you)').setRequired(false))
    )
    .addSubcommand((sub) =>
      sub
        .setName('inviter')
        .setDescription('Displays who invited a server member.')
        .addUserOption((o) => o.setName('user').setDescription('Member (defaults to you)').setRequired(false))
    )
    .addSubcommand((sub) =>
      sub
        .setName('list')
        .setDescription('Displays the list of members invited by a user.')
        .addUserOption((o) => o.setName('user').setDescription('Member (defaults to you)').setRequired(false))
    )
    .addSubcommand((sub) =>
      sub
        .setName('codes')
        .setDescription('Displays active invite code(s) of a user in this server.')
        .addUserOption((o) => o.setName('user').setDescription('Member (defaults to you)').setRequired(false))
    )
    .addSubcommand((sub) =>
      sub
        .setName('add')
        .setDescription('Adds bonus invites to a user (Manage Server).')
        .addUserOption((o) => o.setName('user').setDescription('Target user').setRequired(true))
        .addIntegerOption((o) => o.setName('amount').setDescription('Invites to add').setRequired(true).setMinValue(1))
    )
    .addSubcommand((sub) =>
      sub
        .setName('remove')
        .setDescription('Removes invites from a user (Manage Server).')
        .addUserOption((o) => o.setName('user').setDescription('Target user').setRequired(true))
        .addIntegerOption((o) => o.setName('amount').setDescription('Invites to remove').setRequired(true).setMinValue(1))
    )
    .addSubcommand((sub) =>
      sub
        .setName('clear')
        .setDescription('Clear invite entries of a member or the entire server (Manage Server).')
        .addUserOption((o) => o.setName('user').setDescription('Member (omit to clear ALL server invites)').setRequired(false))
    )
    .addSubcommand((sub) => sub.setName('reset').setDescription('Clears your own tracked invites in this server.'))
    .addSubcommand((sub) => sub.setName('variables').setDescription('View all invite tracker variables.')),

  category: 'invites',
  cooldown: 3,

  async execute(client, interaction) {
    const sub = interaction.options.getSubcommand();
    const guild = interaction.guild;

    if (sub === 'stats') {
      const target = interaction.options.getUser('user') || interaction.user;
      const targetMember = await guild.members.fetch(target.id).catch(() => null);
      const displayName = targetMember?.displayName || target.globalName || target.username;
      const stats = inviteDb.getStats(guild.id, target.id);

      const lines = [
        `**Joins :** ${stats.regular + stats.bonus}`,
        `**Left :** ${stats.leaves}`,
        `**Fake :** ${stats.fake}`,
        `**Rejoins :** ${stats.rejoins} (7d)`,
      ];
      if (stats.bonus !== 0) lines.push(`**Bonus :** ${stats.bonus}`);

      return interaction.reply(
        /** @type {import('discord.js').InteractionReplyOptions} */ (
          formatReply({
            container: {
              blocks: [
                {
                  text: [
                    '### Invite log',
                    `» **${displayName}** has **${stats.total}** invite${stats.total === 1 ? '' : 's'}`,
                    '',
                    ...lines,
                  ].join('\n'),
                  thumbnail: target.displayAvatarURL({ size: 256 }),
                },
              ],
              footer: `Requested by ${interaction.user.username}`,
            },
          })
        )
      );
    }

    if (sub === 'inviter') {
      const target = interaction.options.getUser('user') || interaction.user;
      const record = inviteDb.getMemberRecord(guild.id, target.id);
      if (!record) {
        return interaction.reply(
          /** @type {import('discord.js').InteractionReplyOptions} */ (
            formatReply({
              container: {
                blocks: [`## 🔍 Inviter Lookup — ${target.username}`, '---', `No invite record found for ${target} in this server.`],
                footer: `Requested by ${interaction.user.username}`,
              },
            })
          )
        );
      }

      let inviterLine = '> **Invited By:** `Unknown`';
      if (record.join_type === 'vanity') inviterLine = `> **Invited By:** Server Vanity URL (\`${record.invite_code || 'vanity'}\`)`;
      else if (record.join_type === 'bot') inviterLine = '> **Invited By:** Bot OAuth2 Integration';
      else if (record.inviter_id) inviterLine = `> **Invited By:** <@${record.inviter_id}> (\`${record.inviter_id}\`)`;

      return interaction.reply(
        /** @type {import('discord.js').InteractionReplyOptions} */ (
          formatReply({
            container: {
              blocks: [
                { text: `## 🔍 Inviter — ${target.username}\nJoin attribution for ${target}`, thumbnail: target.displayAvatarURL({ size: 256 }) },
                '---',
                [
                  inviterLine,
                  `> **Invite Code:** \`${record.invite_code || 'N/A'}\``,
                  `> **Join Type:** \`${record.join_type}\`${record.is_fake ? ' *(flagged as fake)*' : ''}`,
                  `> **Joined:** <t:${record.joined_at}:F> (<t:${record.joined_at}:R>)`,
                ].join('\n'),
              ],
              footer: `Requested by ${interaction.user.username}`,
            },
          })
        )
      );
    }

    if (sub === 'list') {
      const target = interaction.options.getUser('user') || interaction.user;
      const records = inviteDb.getInvitedBy(guild.id, target.id);
      return interaction.reply(
        /** @type {import('discord.js').InteractionReplyOptions} */ (
          formatReply({ container: buildInvitedUI(client, interaction.user, target, records, 0) })
        )
      );
    }

    if (sub === 'codes') {
      const target = interaction.options.getUser('user') || interaction.user;
      const invites = await guild.invites.fetch().catch(() => null);
      if (!invites) {
        return interaction.reply(
          /** @type {import('discord.js').InteractionReplyOptions} */ (
            formatReply({
              container: { blocks: ['## ⚠️ Permission Needed', '---', 'I need **Manage Server** permission to fetch active invites.'] },
              secret: true,
            })
          )
        );
      }
      const userInvites = [...invites.values()].filter((inv) => inv.inviter?.id === target.id);
      const listText =
        userInvites.length > 0
          ? userInvites
              .slice(0, 15)
              .map((inv) => {
                const max = inv.maxUses ? `${inv.uses ?? 0}/${inv.maxUses}` : `${inv.uses ?? 0}/∞`;
                const exp = inv.expiresTimestamp ? `<t:${Math.floor(inv.expiresTimestamp / 1000)}:R>` : 'Never';
                const ch = inv.channel ? `<#${inv.channel.id}>` : 'Unknown';
                return `> • \`${inv.code}\` — Uses: **${max}** • Channel: ${ch} • Expires: ${exp}`;
              })
              .join('\n')
          : `${target} currently has no active invite codes in **${guild.name}**.`;

      return interaction.reply(
        /** @type {import('discord.js').InteractionReplyOptions} */ (
          formatReply({
            container: {
              blocks: [
                { text: `## 🔗 Active Invites — ${target.username}\nFound **${userInvites.length}** active invite(s)`, thumbnail: target.displayAvatarURL({ size: 256 }) },
                '---',
                listText,
              ],
              footer: `Requested by ${interaction.user.username}`,
            },
          })
        )
      );
    }

    if (sub === 'reset') {
      inviteDb.clearUserInvites(guild.id, interaction.user.id);
      return interaction.reply(
        /** @type {import('discord.js').InteractionReplyOptions} */ (
          formatReply({
            container: {
              blocks: ['## 🔄 Your Invites Reset', '---', `All of your tracked invite stats in **${guild.name}** have been cleared.`],
              footer: `Requested by ${interaction.user.username}`,
            },
          })
        )
      );
    }

    if (sub === 'variables') {
      return interaction.reply(
        /** @type {import('discord.js').InteractionReplyOptions} */ (
          formatReply({
            container: {
              blocks: [
                '## 🧩 Invite Tracker Variables',
                '---',
                [
                  '**👤 Member:** `{user}`, `{user.tag}`, `{user.name}`, `{user.display}`, `{user.id}`, `{user.avatar}`',
                  '**📨 Inviter:** `{inviter}`, `{inviter.tag}`, `{inviter.name}`, `{inviter.invites}`, `{inviter.regular}`, `{inviter.bonus}`, `{inviter.leaves}`, `{inviter.fake}`, `{invite.code}`',
                  '**🌐 Server:** `{server}`, `{server.members}`, `{member.count}`, `{embed:name}`',
                ].join('\n'),
              ],
              footer: `Requested by ${interaction.user.username}`,
            },
          })
        )
      );
    }

    // Management subcommands require ManageGuild
    const member = /** @type {import('discord.js').GuildMember} */ (interaction.member);
    if (!member?.permissions?.has(PermissionFlagsBits.ManageGuild)) {
      return interaction.reply(
        /** @type {import('discord.js').InteractionReplyOptions} */ (
          formatReply({
            container: { blocks: ['## ⚠️ Permission Denied', '---', 'You need `ManageGuild` permission for this subcommand.'] },
            secret: true,
          })
        )
      );
    }

    if (sub === 'add' || sub === 'remove') {
      const target = interaction.options.getUser('user');
      const amount = interaction.options.getInteger('amount');
      const updated = inviteDb.adjustStats(guild.id, target.id, { bonus: sub === 'add' ? amount : -amount });
      return interaction.reply(
        /** @type {import('discord.js').InteractionReplyOptions} */ (
          formatReply({
            container: {
              blocks: [
                sub === 'add' ? '## ➕ Invites Added' : '## ➖ Invites Removed',
                '---',
                `${sub === 'add' ? `Added **+${amount}**` : `Removed **-${amount}**`} invite(s) for ${target}.\n> **New Total:** \`${updated.total}\` *(Bonus: ${updated.bonus})*`,
              ],
              footer: `Updated by ${interaction.user.username}`,
            },
          })
        )
      );
    }

    if (sub === 'clear') {
      const target = interaction.options.getUser('user');
      if (target) {
        inviteDb.clearUserInvites(guild.id, target.id);
        return interaction.reply(
          /** @type {import('discord.js').InteractionReplyOptions} */ (
            formatReply({
              container: {
                blocks: ['## 🧹 Member Invites Cleared', '---', `All invite stats and entries for ${target} have been cleared.`],
                footer: `Cleared by ${interaction.user.username}`,
              },
            })
          )
        );
      }
      inviteDb.clearGuildInvites(guild.id);
      return interaction.reply(
        /** @type {import('discord.js').InteractionReplyOptions} */ (
          formatReply({
            container: {
              blocks: ['## 🧹 Server Invites Cleared', '---', `All invite entries for **${guild.name}** have been wiped.`],
              footer: `Cleared by ${interaction.user.username}`,
            },
          })
        )
      );
    }
  },

  async handleAction(client, interaction) {
    if (!interaction.isButton()) return;
    const [, action, targetId, pageStr] = interaction.customId.split(':');
    if (action !== 'page') return;
    const target = await client.users.fetch(targetId).catch(() => interaction.user);
    const records = inviteDb.getInvitedBy(interaction.guildId, targetId);
    return interaction.update(
      /** @type {import('discord.js').InteractionUpdateOptions} */ (
        formatReply({ container: buildInvitedUI(client, interaction.user, target, records, Number(pageStr) || 0) })
      )
    );
  },
};

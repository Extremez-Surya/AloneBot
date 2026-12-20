const { SlashCommandBuilder, PermissionFlagsBits } = require('discord.js');
const { formatReply } = require('../../core/ui.js');
const messageDb = require('../../core/messageDb.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('messages')
    .setDescription('Message tracking, ranks, blacklists, and milestone roles.')
    .addSubcommand((sub) =>
      sub
        .setName('stats')
        .setDescription('Displays the number of messages sent by you or a user.')
        .addUserOption((o) => o.setName('user').setDescription('Member (defaults to you)').setRequired(false))
    )
    .addSubcommand((sub) =>
      sub
        .setName('rank')
        .setDescription('Shows All-Time, Daily, and Weekly message ranks.')
        .addUserOption((o) => o.setName('user').setDescription('Member (defaults to you)').setRequired(false))
    )
    .addSubcommand((sub) =>
      sub
        .setName('compare')
        .setDescription('Compare message stats between two members.')
        .addUserOption((o) => o.setName('user1').setDescription('First member').setRequired(true))
        .addUserOption((o) => o.setName('user2').setDescription('Second member (defaults to you)').setRequired(false))
    )
    .addSubcommand((sub) => sub.setName('server').setDescription('Displays overall server message activity stats.'))
    .addSubcommand((sub) =>
      sub
        .setName('add')
        .setDescription('Adds bonus messages to a user (Manage Server).')
        .addUserOption((o) => o.setName('user').setDescription('Target user').setRequired(true))
        .addIntegerOption((o) => o.setName('amount').setDescription('Messages to add').setRequired(true).setMinValue(1))
    )
    .addSubcommand((sub) =>
      sub
        .setName('remove')
        .setDescription('Removes messages from a user (Manage Server).')
        .addUserOption((o) => o.setName('user').setDescription('Target user').setRequired(true))
        .addIntegerOption((o) => o.setName('amount').setDescription('Messages to remove').setRequired(true).setMinValue(1))
    )
    .addSubcommand((sub) =>
      sub
        .setName('clear')
        .setDescription('Clear message entries of a member or the entire server (Manage Server).')
        .addUserOption((o) => o.setName('user').setDescription('Member (omit to clear ALL server messages)').setRequired(false))
    )
    .addSubcommand((sub) => sub.setName('reset').setDescription('Resets your own tracked messages in this server.'))
    .addSubcommand((sub) =>
      sub
        .setName('blacklist')
        .setDescription('Blacklist a channel from message counting (Manage Server).')
        .addChannelOption((o) => o.setName('channel').setDescription('Channel (defaults to current)').setRequired(false))
    )
    .addSubcommand((sub) =>
      sub
        .setName('unblacklist')
        .setDescription('Remove a channel from the blacklist (Manage Server).')
        .addChannelOption((o) => o.setName('channel').setDescription('Channel (defaults to current)').setRequired(false))
    )
    .addSubcommand((sub) => sub.setName('blacklisted').setDescription('Displays all blacklisted channels in this server.'))
    .addSubcommand((sub) =>
      sub
        .setName('roles_add')
        .setDescription('Assign a role automatically at X total messages (Manage Server).')
        .addIntegerOption((o) => o.setName('messages').setDescription('Required messages').setRequired(true).setMinValue(1))
        .addRoleOption((o) => o.setName('role').setDescription('Role to reward').setRequired(true))
    )
    .addSubcommand((sub) =>
      sub
        .setName('roles_remove')
        .setDescription('Remove a message milestone role (Manage Server).')
        .addRoleOption((o) => o.setName('role').setDescription('Role to remove').setRequired(true))
    )
    .addSubcommand((sub) => sub.setName('roles_list').setDescription('List all configured message milestone roles.')),

  category: 'messages',
  cooldown: 3,

  async execute(client, interaction) {
    const sub = interaction.options.getSubcommand();
    const guild = interaction.guild;

    if (sub === 'stats') {
      const target = interaction.options.getUser('user') || interaction.user;
      const member = await guild.members.fetch(target.id).catch(() => null);
      const displayName = member?.displayName || target.globalName || target.username;
      const stats = messageDb.getStats(guild.id, target.id);
      const board = messageDb.getLeaderboard(guild.id, 'all', 500);
      const rankIdx = board.findIndex((e) => e.user_id === target.id);
      const rank = rankIdx >= 0 ? `#${rankIdx + 1}` : 'Unranked';

      const lines = [
        `**Total :** ${stats.total.toLocaleString()}`,
        `**Today :** ${stats.daily.toLocaleString()}`,
        `**This Week :** ${stats.weekly.toLocaleString()}`,
        `**Rank :** ${rank}`,
      ];
      if (stats.bonus !== 0) lines.push(`**Bonus :** ${stats.bonus > 0 ? `+${stats.bonus}` : stats.bonus}`);

      return interaction.reply(
        /** @type {import('discord.js').InteractionReplyOptions} */ (
          formatReply({
            container: {
              blocks: [
                {
                  text: [
                    '### Message log',
                    `» **${displayName}** has **${stats.total.toLocaleString()}** message${stats.total === 1 ? '' : 's'}`,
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

    if (sub === 'rank') {
      const target = interaction.options.getUser('user') || interaction.user;
      const stats = messageDb.getStats(guild.id, target.id);
      const allBoard = messageDb.getLeaderboard(guild.id, 'all', 1000);
      const dailyBoard = messageDb.getLeaderboard(guild.id, 'daily', 1000);
      const weeklyBoard = messageDb.getLeaderboard(guild.id, 'weekly', 1000);

      const allIdx = allBoard.findIndex((e) => e.user_id === target.id);
      const dailyIdx = dailyBoard.findIndex((e) => e.user_id === target.id);
      const weeklyIdx = weeklyBoard.findIndex((e) => e.user_id === target.id);

      let gapLine = '> **Next Rank:** You are `#1` on the server!';
      if (allIdx > 0) {
        const above = allBoard[allIdx - 1];
        const diff = Math.max(1, above.count - stats.total + 1);
        gapLine = `> **Next Rank:** Need **${diff.toLocaleString()}** more to pass <@${above.user_id}> (\`#${allIdx}\`)`;
      } else if (allIdx < 0) {
        gapLine = allBoard.length > 0 ? '> **Next Rank:** Send **1** message to enter rankings!' : '> **Next Rank:** No messages tracked yet!';
      }

      return interaction.reply(
        /** @type {import('discord.js').InteractionReplyOptions} */ (
          formatReply({
            container: {
              blocks: [
                {
                  text: `## 📊 Message Rank — ${target.username}\nTotal: **${stats.total.toLocaleString()}** • Today: **${stats.daily.toLocaleString()}** • Week: **${stats.weekly.toLocaleString()}**`,
                  thumbnail: target.displayAvatarURL({ size: 256 }),
                },
                '---',
                [
                  `> ├─ **All-Time Rank:** \`${allIdx >= 0 ? `#${allIdx + 1}` : 'Unranked'}\``,
                  `> ├─ **Daily Rank:** \`${dailyIdx >= 0 ? `#${dailyIdx + 1}` : 'Unranked'}\``,
                  `> ╰─ **Weekly Rank:** \`${weeklyIdx >= 0 ? `#${weeklyIdx + 1}` : 'Unranked'}\``,
                  '',
                  gapLine,
                ].join('\n'),
              ],
              footer: `Requested by ${interaction.user.username}`,
            },
          })
        )
      );
    }

    if (sub === 'compare') {
      const u1 = interaction.options.getUser('user1');
      const u2 = interaction.options.getUser('user2') || interaction.user;
      const s1 = messageDb.getStats(guild.id, u1.id);
      const s2 = messageDb.getStats(guild.id, u2.id);
      const diff = s1.total - s2.total;
      const leader = diff === 0 ? 'Both members are tied!' : `${diff > 0 ? u1 : u2} leads by **${Math.abs(diff).toLocaleString()}** message(s)`;

      return interaction.reply(
        /** @type {import('discord.js').InteractionReplyOptions} */ (
          formatReply({
            container: {
              blocks: [
                `## ⚔️ Message Comparison\n${u1} vs ${u2}`,
                '---',
                [
                  `**${u1.username}**: Total \`${s1.total.toLocaleString()}\` • Today \`${s1.daily.toLocaleString()}\` • Week \`${s1.weekly.toLocaleString()}\``,
                  `**${u2.username}**: Total \`${s2.total.toLocaleString()}\` • Today \`${s2.daily.toLocaleString()}\` • Week \`${s2.weekly.toLocaleString()}\``,
                ].join('\n'),
                '---',
                `> **Result:** ${leader}`,
              ],
              footer: `Requested by ${interaction.user.username}`,
            },
          })
        )
      );
    }

    if (sub === 'server') {
      const summary = messageDb.getGuildSummary(guild.id);
      const blacklisted = messageDb.getBlacklistedChannels(guild.id);
      const topAll = messageDb.getLeaderboard(guild.id, 'all', 1)[0];
      const topDaily = messageDb.getLeaderboard(guild.id, 'daily', 1)[0];

      return interaction.reply(
        /** @type {import('discord.js').InteractionReplyOptions} */ (
          formatReply({
            container: {
              blocks: [
                {
                  text: `## 🌐 Server Message Stats — ${guild.name}\nTracking **${summary.trackedUsers.toLocaleString()}** active member(s)`,
                  thumbnail: guild.iconURL({ size: 256 }) || undefined,
                },
                '---',
                [
                  `> ├─ **All-Time:** \`${summary.totalMessages.toLocaleString()}\` • **Today:** \`${summary.dailyMessages.toLocaleString()}\``,
                  `> ├─ **This Week:** \`${summary.weeklyMessages.toLocaleString()}\` • **Blacklisted:** \`${blacklisted.length}\``,
                  `> ├─ **All-Time #1:** ${topAll ? `<@${topAll.user_id}> (${topAll.count.toLocaleString()})` : 'None'}`,
                  `> ╰─ **Today's #1:** ${topDaily ? `<@${topDaily.user_id}> (${topDaily.count.toLocaleString()})` : 'None'}`,
                ].join('\n'),
              ],
              footer: `Requested by ${interaction.user.username}`,
            },
          })
        )
      );
    }

    if (sub === 'reset') {
      messageDb.clearUserMessages(guild.id, interaction.user.id);
      return interaction.reply(
        /** @type {import('discord.js').InteractionReplyOptions} */ (
          formatReply({
            container: {
              blocks: ['## 🔄 Your Messages Reset', '---', `All of your tracked messages in **${guild.name}** have been reset to \`0\`.`],
              footer: `Requested by ${interaction.user.username}`,
            },
          })
        )
      );
    }

    if (sub === 'blacklisted') {
      const ids = messageDb.getBlacklistedChannels(guild.id);
      const listText = ids.length > 0 ? ids.map((id, i) => `\`${i + 1}.\` <#${id}> (\`${id}\`)`).join('\n') : 'No channels are blacklisted.';
      return interaction.reply(
        /** @type {import('discord.js').InteractionReplyOptions} */ (
          formatReply({
            container: { blocks: [`## 🚫 Blacklisted Channels (${ids.length})`, '---', listText], footer: `Requested by ${interaction.user.username}` },
          })
        )
      );
    }

    if (sub === 'roles_list') {
      const roles = messageDb.getMessageRoles(guild.id);
      const listText =
        roles.length > 0
          ? roles.map((r, i) => `\`${i + 1}.\` <@&${r.role_id}> — **${r.required_messages.toLocaleString()}** messages`).join('\n')
          : 'No message milestone roles configured yet.';
      return interaction.reply(
        /** @type {import('discord.js').InteractionReplyOptions} */ (
          formatReply({
            container: { blocks: [`## 🎖️ Message Milestone Roles (${roles.length})`, '---', listText], footer: `Requested by ${interaction.user.username}` },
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
      const updated = messageDb.adjustBonus(guild.id, target.id, sub === 'add' ? amount : -amount);
      return interaction.reply(
        /** @type {import('discord.js').InteractionReplyOptions} */ (
          formatReply({
            container: {
              blocks: [
                sub === 'add' ? '## ➕ Messages Added' : '## ➖ Messages Removed',
                '---',
                `${sub === 'add' ? `Added **+${amount.toLocaleString()}**` : `Removed **-${amount.toLocaleString()}**`} message(s) for ${target}.\n> **New Total:** \`${updated.total.toLocaleString()}\``,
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
        messageDb.clearUserMessages(guild.id, target.id);
        return interaction.reply(
          /** @type {import('discord.js').InteractionReplyOptions} */ (
            formatReply({ container: { blocks: ['## 🧹 Member Messages Cleared', '---', `Cleared message counts for ${target}.`] } })
          )
        );
      }
      messageDb.clearGuildMessages(guild.id);
      return interaction.reply(
        /** @type {import('discord.js').InteractionReplyOptions} */ (
          formatReply({ container: { blocks: ['## 🧹 Server Messages Cleared', '---', `Cleared all message entries for **${guild.name}**.`] } })
        )
      );
    }

    if (sub === 'blacklist' || sub === 'unblacklist') {
      const ch = interaction.options.getChannel('channel') || interaction.channel;
      if (sub === 'blacklist') {
        messageDb.blacklistChannel(guild.id, ch.id);
        return interaction.reply(
          /** @type {import('discord.js').InteractionReplyOptions} */ (
            formatReply({ container: { blocks: ['## 🚫 Channel Blacklisted', '---', `Messages in ${ch} will no longer be counted.`] } })
          )
        );
      }
      messageDb.unblacklistChannel(guild.id, ch.id);
      return interaction.reply(
        /** @type {import('discord.js').InteractionReplyOptions} */ (
          formatReply({ container: { blocks: ['## ✅ Channel Unblacklisted', '---', `Messages in ${ch} will now be counted again.`] } })
        )
      );
    }

    if (sub === 'roles_add') {
      const req = interaction.options.getInteger('messages');
      const role = interaction.options.getRole('role');
      messageDb.setMessageRole(guild.id, role.id, req);
      return interaction.reply(
        /** @type {import('discord.js').InteractionReplyOptions} */ (
          formatReply({ container: { blocks: ['## 🎖️ Message Role Added', '---', `<@&${role.id}> will be awarded at **${req.toLocaleString()}** messages.`] } })
        )
      );
    }

    if (sub === 'roles_remove') {
      const role = interaction.options.getRole('role');
      const removed = messageDb.removeMessageRole(guild.id, role.id);
      return interaction.reply(
        /** @type {import('discord.js').InteractionReplyOptions} */ (
          formatReply({
            container: {
              blocks: [removed ? '## 🗑️ Message Role Removed' : '## ℹ️ Not Found', '---', removed ? `Removed <@&${role.id}>.` : `<@&${role.id}> was not configured.`],
            },
            secret: !removed,
          })
        )
      );
    }
  },
};

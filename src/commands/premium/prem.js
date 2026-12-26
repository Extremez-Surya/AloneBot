const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { formatReply } = require('../../core/ui.js');
const premiumDb = require('../../core/premiumDb.js');
const { parseDuration } = require('../../core/giveawayManager.js');
const { formatExpiry, isBotDeveloper, buildBuyStepReply } = require('../../core/premiumUI.js');

const PAGE_SIZE = 10;

function buildListReply(client, user, tab = 'users', page = 0) {
  const users = premiumDb.listPremiumUsers();
  const servers = premiumDb.listPremiumGuilds();
  const expiring = premiumDb.listExpiringSoon(7);

  let rows = [];
  let title = '';

  if (tab === 'users') {
    title = `## 👑 Premium Users (${users.length})`;
    rows = users.map(
      (u, i) => `\`${i + 1}.\` <@${u.user_id}> — **${u.tier}** • ${formatExpiry(u.expires_at)}`
    );
  } else if (tab === 'servers') {
    title = `## 🏠 Premium Servers (${servers.length})`;
    rows = servers.map((g, i) => {
      const name = client.guilds?.cache?.get(g.guild_id)?.name || 'Unknown Server';
      return `\`${i + 1}.\` **${name}** (\`${g.guild_id}\`) — **${g.tier}** • ${formatExpiry(g.expires_at)}`;
    });
  } else {
    const expUsers = expiring.users.map(
      (u) => `👤 <@${u.user_id}> — **${u.tier}** • Expires <t:${u.expires_at}:R>`
    );
    const expServers = expiring.guilds.map((g) => {
      const name = client.guilds?.cache?.get(g.guild_id)?.name || g.guild_id;
      return `🏠 **${name}** (\`${g.guild_id}\`) — **${g.tier}** • Expires <t:${g.expires_at}:R>`;
    });
    rows = [...expUsers, ...expServers];
    title = `## ⏳ Expiring Within 7 Days (${rows.length})`;
  }

  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const safePage = Math.max(0, Math.min(page, totalPages - 1));
  const slice = rows.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);
  const body = slice.length > 0 ? slice.join('\n') : '*No entries found in this view.*';

  /** @type {import('../../core/types').ButtonInput[]} */
  const buttons = [
    {
      id: `prem:list_tab:${user.id}:users:0`,
      label: `Users (${users.length})`,
      emoji: '👤',
      style: tab === 'users' ? 'blue' : 'gray',
      disabled: tab === 'users',
    },
    {
      id: `prem:list_tab:${user.id}:servers:0`,
      label: `Servers (${servers.length})`,
      emoji: '🏠',
      style: tab === 'servers' ? 'blue' : 'gray',
      disabled: tab === 'servers',
    },
    {
      id: `prem:list_tab:${user.id}:expiring:0`,
      label: `Expiring (${expiring.users.length + expiring.guilds.length})`,
      emoji: '⏳',
      style: tab === 'expiring' ? 'blue' : 'gray',
      disabled: tab === 'expiring',
    },
  ];

  if (totalPages > 1) {
    buttons.push(
      {
        id: `prem:list_tab:${user.id}:${tab}:${safePage - 1}`,
        label: 'Prev',
        emoji: '◀️',
        style: 'gray',
        disabled: safePage === 0,
      },
      {
        id: `prem:list_tab:${user.id}:${tab}:${safePage + 1}`,
        label: 'Next',
        emoji: '▶️',
        style: 'gray',
        disabled: safePage >= totalPages - 1,
      }
    );
  }

  return /** @type {import('discord.js').InteractionReplyOptions} */ (
    formatReply({
      container: {
        color: '#FEE75C',
        blocks: [title, '---', body],
        buttons,
        footer: `Page ${safePage + 1}/${totalPages} • Requested by ${user.username}`,
      },
      secret: true,
    })
  );
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('prem')
    .setDescription('Manage Premium subscriptions & gift codes.')
    .addSubcommand((sub) =>
      sub
        .setName('add')
        .setDescription('Grant Premium to a user or server (Dev only).')
        .addStringOption((o) =>
          o
            .setName('type')
            .setDescription('Grant to a User or a Server')
            .setRequired(true)
            .addChoices({ name: '👤 User', value: 'user' }, { name: '🏠 Server', value: 'server' })
        )
        .addUserOption((o) => o.setName('user').setDescription('Target user (when type is User)').setRequired(false))
        .addStringOption((o) => o.setName('server').setDescription('Target server ID (defaults to current)').setRequired(false))
        .addStringOption((o) => o.setName('duration').setDescription('Duration (e.g. 7d, 30d, 52w — omit for Lifetime)').setRequired(false))
        .addStringOption((o) => o.setName('tier').setDescription('Tier name (e.g. Pro, VIP, Server Pro)').setRequired(false))
        .addStringOption((o) => o.setName('reason').setDescription('Optional note/reason').setRequired(false))
        .addBooleanOption((o) => o.setName('notify').setDescription('Send DM notification to the user?').setRequired(false))
    )
    .addSubcommand((sub) =>
      sub
        .setName('remove')
        .setDescription('Revoke Premium from a user or server (Dev only).')
        .addStringOption((o) =>
          o
            .setName('type')
            .setDescription('Revoke from a User or a Server')
            .setRequired(true)
            .addChoices({ name: '👤 User', value: 'user' }, { name: '🏠 Server', value: 'server' })
        )
        .addUserOption((o) => o.setName('user').setDescription('Target user (when type is User)').setRequired(false))
        .addStringOption((o) => o.setName('server').setDescription('Target server ID (defaults to current)').setRequired(false))
        .addStringOption((o) => o.setName('reason').setDescription('Optional reason').setRequired(false))
    )
    .addSubcommand((sub) =>
      sub
        .setName('update')
        .setDescription('Update an existing User or Server Premium (Dev only).')
        .addStringOption((o) =>
          o
            .setName('type')
            .setDescription('Update a User or Server subscription')
            .setRequired(true)
            .addChoices({ name: '👤 User', value: 'user' }, { name: '🏠 Server', value: 'server' })
        )
        .addUserOption((o) => o.setName('user').setDescription('Target user (when type is User)').setRequired(false))
        .addStringOption((o) => o.setName('server').setDescription('Target server ID (defaults to current)').setRequired(false))
        .addStringOption((o) => o.setName('add_time').setDescription('Extend/reduce time (e.g. +30d, -7d, +12h)').setRequired(false))
        .addBooleanOption((o) => o.setName('lifetime').setDescription('Convert subscription to Lifetime').setRequired(false))
        .addStringOption((o) => o.setName('tier').setDescription('New tier name').setRequired(false))
        .addStringOption((o) => o.setName('reason').setDescription('Updated note/reason').setRequired(false))
    )
    .addSubcommand((sub) =>
      sub
        .setName('list')
        .setDescription('List all active Premium users, servers & expiring subs (Dev only).')
        .addStringOption((o) =>
          o
            .setName('tab')
            .setDescription('Initial tab to view')
            .setRequired(false)
            .addChoices(
              { name: '👤 Users', value: 'users' },
              { name: '🏠 Servers', value: 'servers' },
              { name: '⏳ Expiring Soon (7d)', value: 'expiring' }
            )
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('gencode')
        .setDescription('Generate a one-time redeemable premium gift code (Dev only).')
        .addStringOption((o) =>
          o
            .setName('type')
            .setDescription('Target type')
            .setRequired(true)
            .addChoices({ name: '👤 User', value: 'user' }, { name: '🏠 Server', value: 'server' })
        )
        .addStringOption((o) => o.setName('duration').setDescription('Duration e.g. 7d, 30d (omit for Lifetime)').setRequired(false))
        .addStringOption((o) => o.setName('tier').setDescription('Optional tier label').setRequired(false))
    )
    .addSubcommand((sub) =>
      sub
        .setName('redeem')
        .setDescription('Redeem a one-time premium gift code for yourself or this server.')
        .addStringOption((o) => o.setName('code').setDescription('Gift code (e.g. ALONE-A1B2-C3D4)').setRequired(true))
    )
    .addSubcommand((sub) =>
      sub
        .setName('buy')
        .setDescription('Buy User or Server Premium (Monthly / Quarterly / Yearly / Lifetime).')
    )
    .addSubcommand((sub) =>
      sub
        .setName('status')
        .setDescription('Check Premium status for a user and this server.')
        .addUserOption((o) => o.setName('user').setDescription('User to check (defaults to you)').setRequired(false))
        .addStringOption((o) => o.setName('server').setDescription('Server ID to check (defaults to current)').setRequired(false))
    ),

  category: 'premium',
  cooldown: 3,

  async execute(client, interaction) {
    const sub = interaction.options.getSubcommand();

    if (sub === 'buy') {
      return interaction.reply(buildBuyStepReply(client, interaction.user.id, 'scope', null, null, 'prem'));
    }

    if (sub === 'status') {
      const targetUser = interaction.options.getUser('user') || interaction.user;
      const guildId = interaction.options.getString('server')?.trim() || interaction.guildId;
      const guildObj = client.guilds?.cache?.get(guildId) || (guildId === interaction.guildId ? interaction.guild : null);

      const uRec = premiumDb.getUserPremium(targetUser.id);
      const gRec = premiumDb.getGuildPremium(guildId);

      const userBlock = uRec
        ? [
            `**👤 User Status — ${targetUser.username}**`,
            `> ├─ **Status:** 🟢 \`Active\``,
            `> ├─ **Tier:** \`${uRec.tier}\``,
            `> ├─ **Activated:** <t:${uRec.added_at}:R>`,
            `> ╰─ **Expires:** ${formatExpiry(uRec.expires_at)}`,
          ].join('\n')
        : [`**👤 User Status — ${targetUser.username}**`, '> ╰─ **Status:** 🔴 `Inactive`'].join('\n');

      const serverBlock = gRec
        ? [
            `**🏠 Server Status — ${guildObj?.name || guildId}**`,
            `> ├─ **Status:** 🟢 \`Active\``,
            `> ├─ **Tier:** \`${gRec.tier}\``,
            `> ├─ **Activated:** <t:${gRec.added_at}:R>`,
            `> ╰─ **Expires:** ${formatExpiry(gRec.expires_at)}`,
          ].join('\n')
        : [`**🏠 Server Status — ${guildObj?.name || guildId}**`, '> ╰─ **Status:** 🔴 `Inactive`'].join('\n');

      /** @type {import('../../core/types').ButtonInput[] | undefined} */
      const buttons =
        !uRec || !gRec ? [{ id: `prem:status_buy:${interaction.user.id}`, label: 'Buy Premium', emoji: '🛒', style: 'green' }] : undefined;

      return interaction.reply(
        /** @type {import('discord.js').InteractionReplyOptions} */ (
          formatReply({
            container: {
              color: uRec || gRec ? '#FEE75C' : '#5865F2',
              blocks: [{ text: '## 👑 Premium Status', thumbnail: targetUser.displayAvatarURL({ size: 256 }) }, '---', userBlock, '---', serverBlock],
              buttons,
              footer: `Requested by ${interaction.user.username}`,
            },
          })
        )
      );
    }

    if (sub === 'redeem') {
      const code = interaction.options.getString('code');
      const redeemed = premiumDb.consumeCode(code);
      if (!redeemed) {
        return interaction.reply({
          content: '❌ That premium code is invalid or has already been redeemed.',
          flags: MessageFlags.Ephemeral,
        });
      }

      if (redeemed.target_type === 'server') {
        const rec = premiumDb.addGuildPremium(interaction.guildId, redeemed.created_by, {
          tier: redeemed.tier,
          durationSec: redeemed.duration_sec,
          reason: `Redeemed code ${redeemed.code} by ${interaction.user.username}`,
        });
        return interaction.reply(
          /** @type {import('discord.js').InteractionReplyOptions} */ (
            formatReply({
              container: {
                color: '#22C55E',
                blocks: [
                  '## 🎉 Server Premium Activated!',
                  '---',
                  `Code \`${redeemed.code}\` redeemed for **${interaction.guild?.name || 'this server'}**!\n> ├─ **Tier:** \`${rec.tier}\`\n> ╰─ **Expires:** ${formatExpiry(rec.expires_at)}`,
                ],
                footer: `Redeemed by ${interaction.user.username}`,
              },
            })
          )
        );
      }

      const rec = premiumDb.addUserPremium(interaction.user.id, redeemed.created_by, {
        tier: redeemed.tier,
        durationSec: redeemed.duration_sec,
        reason: `Redeemed code ${redeemed.code}`,
      });
      return interaction.reply(
        /** @type {import('discord.js').InteractionReplyOptions} */ (
          formatReply({
            container: {
              color: '#22C55E',
              blocks: [
                '## 🎉 User Premium Activated!',
                '---',
                `Code \`${redeemed.code}\` redeemed for ${interaction.user}!\n> ├─ **Tier:** \`${rec.tier}\`\n> ╰─ **Expires:** ${formatExpiry(rec.expires_at)}`,
              ],
              footer: `Redeemed by ${interaction.user.username}`,
            },
          })
        )
      );
    }

    if (!(await isBotDeveloper(client, interaction.user.id))) {
      return interaction.reply({
        content: `Only bot developers can use \`/prem ${sub}\`. (Your ID: \`${interaction.user.id}\`)`,
        flags: MessageFlags.Ephemeral,
      });
    }

    if (sub === 'list') {
      const tab = interaction.options.getString('tab') || 'users';
      return interaction.reply(buildListReply(client, interaction.user, tab, 0));
    }

    if (sub === 'gencode') {
      const type = /** @type {'user' | 'server'} */ (interaction.options.getString('type'));
      const durationRaw = interaction.options.getString('duration');
      let durationSec = null;
      if (durationRaw) {
        const ms = parseDuration(durationRaw);
        if (!ms) {
          return interaction.reply({ content: 'Invalid duration! Use e.g. `7d`, `30d`, `52w`.', flags: MessageFlags.Ephemeral });
        }
        durationSec = Math.floor(ms / 1000);
      }
      const tier = interaction.options.getString('tier') || undefined;
      const created = premiumDb.createCode(type, interaction.user.id, { tier, durationSec });

      return interaction.reply(
        /** @type {import('discord.js').InteractionReplyOptions} */ (
          formatReply({
            container: {
              color: '#FEE75C',
              blocks: [
                '## 🎟️ Premium Code Generated',
                '---',
                [
                  `> ├─ **Code:** \`${created.code}\``,
                  `> ├─ **Target:** \`${created.target_type}\``,
                  `> ├─ **Tier:** \`${created.tier}\``,
                  `> ╰─ **Duration:** \`${durationRaw || 'Lifetime'}\``,
                ].join('\n'),
              ],
              footer: 'Share this code safely — it can only be redeemed once.',
            },
            secret: true,
          })
        )
      );
    }

    if (sub === 'add') {
      const type = interaction.options.getString('type');
      const durationRaw = interaction.options.getString('duration');
      let durationSec = null;
      if (durationRaw) {
        const ms = parseDuration(durationRaw);
        if (!ms) {
          return interaction.reply({ content: 'Invalid duration! Use e.g. `1h`, `7d`, `30d`, `52w`.', flags: MessageFlags.Ephemeral });
        }
        durationSec = Math.floor(ms / 1000);
      }
      const reason = interaction.options.getString('reason') || null;
      const color = '#FEE75C';

      if (type === 'user') {
        const target = interaction.options.getUser('user');
        if (!target) {
          return interaction.reply({ content: 'Please select a `user` when `type` is **User**.', flags: MessageFlags.Ephemeral });
        }
        const tier = interaction.options.getString('tier') || 'Pro';
        const rec = premiumDb.addUserPremium(target.id, interaction.user.id, { tier, durationSec, reason });
        if (interaction.options.getBoolean('notify')) {
          await target
            .send(`👑 You have been granted **${rec.tier}** Alone Premium! Expires: ${rec.expires_at ? `<t:${rec.expires_at}:R>` : 'Lifetime'}.`)
            .catch(() => {});
        }
        return interaction.reply(
          /** @type {import('discord.js').InteractionReplyOptions} */ (
            formatReply({
              container: {
                color,
                blocks: [
                  {
                    text: `## 👑 User Premium Granted\n${target} now has **${rec.tier}** premium!`,
                    thumbnail: target.displayAvatarURL({ size: 256 }),
                  },
                  '---',
                  [
                    `> ├─ **Tier:** \`${rec.tier}\``,
                    `> ├─ **Expires:** ${formatExpiry(rec.expires_at)}`,
                    `> ╰─ **Reason:** ${rec.reason || '`None`'}`,
                  ].join('\n'),
                ],
                footer: `Granted by ${interaction.user.username}`,
              },
            })
          )
        );
      }

      const guildId = interaction.options.getString('server')?.trim() || interaction.guildId;
      const guildName = client.guilds?.cache?.get(guildId)?.name || guildId;
      const tier = interaction.options.getString('tier') || 'Server Pro';
      const rec = premiumDb.addGuildPremium(guildId, interaction.user.id, { tier, durationSec, reason });

      return interaction.reply(
        /** @type {import('discord.js').InteractionReplyOptions} */ (
          formatReply({
            container: {
              color,
              blocks: [
                `## 🏠 Server Premium Granted\n**${guildName}** (\`${guildId}\`) now has **${rec.tier}** premium!`,
                '---',
                [
                  `> ├─ **Tier:** \`${rec.tier}\``,
                  `> ├─ **Expires:** ${formatExpiry(rec.expires_at)}`,
                  `> ╰─ **Reason:** ${rec.reason || '`None`'}`,
                ].join('\n'),
              ],
              footer: `Granted by ${interaction.user.username}`,
            },
          })
        )
      );
    }

    if (sub === 'remove') {
      const type = interaction.options.getString('type');
      const reason = interaction.options.getString('reason') || '`None`';

      if (type === 'user') {
        const target = interaction.options.getUser('user');
        if (!target) {
          return interaction.reply({ content: 'Please select a `user` when `type` is **User**.', flags: MessageFlags.Ephemeral });
        }
        const removed = premiumDb.removeUserPremium(target.id);
        if (!removed) {
          return interaction.reply({ content: `${target} does not have an active premium subscription.`, flags: MessageFlags.Ephemeral });
        }
        return interaction.reply(
          /** @type {import('discord.js').InteractionReplyOptions} */ (
            formatReply({
              container: {
                color: '#EF4444',
                blocks: ['## 🗑️ User Premium Removed', '---', `Revoked Premium from ${target}.\n> **Reason:** ${reason}`],
                footer: `Removed by ${interaction.user.username}`,
              },
            })
          )
        );
      }

      const guildId = interaction.options.getString('server')?.trim() || interaction.guildId;
      const removed = premiumDb.removeGuildPremium(guildId);
      if (!removed) {
        return interaction.reply({ content: `Server \`${guildId}\` does not have an active premium subscription.`, flags: MessageFlags.Ephemeral });
      }
      return interaction.reply(
        /** @type {import('discord.js').InteractionReplyOptions} */ (
          formatReply({
            container: {
              color: '#EF4444',
              blocks: ['## 🗑️ Server Premium Removed', '---', `Revoked Premium from server \`${guildId}\`.\n> **Reason:** ${reason}`],
              footer: `Removed by ${interaction.user.username}`,
            },
          })
        )
      );
    }

    if (sub === 'update') {
      const type = /** @type {'user' | 'server'} */ (interaction.options.getString('type'));
      let targetId = '';
      let targetLabel = '';

      if (type === 'user') {
        const target = interaction.options.getUser('user');
        if (!target) {
          return interaction.reply({ content: 'Please select a `user` when `type` is **User**.', flags: MessageFlags.Ephemeral });
        }
        targetId = target.id;
        targetLabel = `${target}`;
      } else {
        targetId = interaction.options.getString('server')?.trim() || interaction.guildId;
        const gName = client.guilds?.cache?.get(targetId)?.name || targetId;
        targetLabel = `**${gName}** (\`${targetId}\`)`;
      }

      const addTimeRaw = interaction.options.getString('add_time')?.trim();
      const setLifetime = interaction.options.getBoolean('lifetime') || false;
      const tier = interaction.options.getString('tier')?.trim() || undefined;
      const reason = interaction.options.getString('reason') ?? undefined;

      let deltaSec = 0;
      if (addTimeRaw) {
        const isNegative = addTimeRaw.startsWith('-');
        const cleaned = addTimeRaw.replace(/^[+-]/, '');
        const ms = parseDuration(cleaned);
        if (!ms) {
          return interaction.reply({ content: 'Invalid `add_time` format! Use e.g. `+30d`, `-7d`, `+12h`.', flags: MessageFlags.Ephemeral });
        }
        deltaSec = Math.floor(ms / 1000) * (isNegative ? -1 : 1);
      }

      if (!deltaSec && !setLifetime && !tier && reason === undefined) {
        return interaction.reply({
          content: 'Provide at least one field to update (`add_time`, `lifetime`, `tier`, or `reason`).',
          flags: MessageFlags.Ephemeral,
        });
      }

      const updated = premiumDb.updatePremiumRecord(type, targetId, { deltaSec, setLifetime, tier, reason });
      if (!updated) {
        return interaction.reply({
          content: `No existing ${type} premium record found for ${targetLabel}. Use \`/prem add\` first.`,
          flags: MessageFlags.Ephemeral,
        });
      }

      return interaction.reply(
        /** @type {import('discord.js').InteractionReplyOptions} */ (
          formatReply({
            container: {
              color: '#FEE75C',
              blocks: [
                '## ✏️ Premium Subscription Updated',
                '---',
                [
                  `Updated ${type} premium for ${targetLabel}`,
                  `> ├─ **Tier:** \`${updated.tier}\``,
                  `> ├─ **Expires:** ${formatExpiry(updated.expires_at)}`,
                  `> ╰─ **Reason:** ${updated.reason || '`None`'}`,
                ].join('\n'),
              ],
              footer: `Updated by ${interaction.user.username}`,
            },
          })
        )
      );
    }
  },

  async handleAction(client, interaction) {
    if (!interaction.isButton()) return;
    const [, action, ownerId, arg1, arg2] = interaction.customId.split(':');
    if (ownerId && interaction.user.id !== ownerId) {
      return interaction.reply({
        content: 'Only the command user can use these buttons.',
        flags: MessageFlags.Ephemeral,
      });
    }

    if (action === 'status_buy' || action === 'buy_back') {
      const payload = buildBuyStepReply(client, ownerId, 'scope', null, null, 'prem');
      return interaction.update(/** @type {import('discord.js').InteractionUpdateOptions} */ (payload));
    }

    if (action === 'buy_scope') {
      const payload = buildBuyStepReply(client, ownerId, 'plan', /** @type {'user' | 'server'} */ (arg1), null, 'prem');
      return interaction.update(/** @type {import('discord.js').InteractionUpdateOptions} */ (payload));
    }

    if (action === 'buy_plan') {
      const payload = buildBuyStepReply(client, ownerId, 'checkout', /** @type {'user' | 'server'} */ (arg1), arg2, 'prem');
      return interaction.update(/** @type {import('discord.js').InteractionUpdateOptions} */ (payload));
    }

    if (action !== 'list_tab') return;
    const payload = buildListReply(client, interaction.user, arg1 || 'users', Number(arg2) || 0);
    return interaction.update(/** @type {import('discord.js').InteractionUpdateOptions} */ (payload));
  },
};

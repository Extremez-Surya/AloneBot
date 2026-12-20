const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { formatReply } = require('../../core/ui.js');
const premiumDb = require('../../core/premiumDb.js');
const { formatExpiry, buildBuyStepReply } = require('../../core/premiumUI.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('premiumstatus')
    .setDescription('Check Premium status for a user and this server.')
    .addUserOption((o) => o.setName('user').setDescription('User to check (defaults to you)').setRequired(false))
    .addStringOption((o) =>
      o.setName('server').setDescription('Server ID to check (defaults to current server)').setRequired(false)
    ),

  category: 'premium',
  cooldown: 3,

  /**
   * @param {import('../../core/BotClient').BotClient} client
   * @param {import('discord.js').ChatInputCommandInteraction} interaction
   */
  async execute(client, interaction) {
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
      : [
          `**👤 User Status — ${targetUser.username}**`,
          '> ╰─ **Status:** 🔴 `Inactive`',
        ].join('\n');

    const serverBlock = gRec
      ? [
          `**🏠 Server Status — ${guildObj?.name || guildId}**`,
          `> ├─ **Status:** 🟢 \`Active\``,
          `> ├─ **Tier:** \`${gRec.tier}\``,
          `> ├─ **Activated:** <t:${gRec.added_at}:R>`,
          `> ╰─ **Expires:** ${formatExpiry(gRec.expires_at)}`,
        ].join('\n')
      : [
          `**🏠 Server Status — ${guildObj?.name || guildId}**`,
          '> ╰─ **Status:** 🔴 `Inactive`',
        ].join('\n');

    /** @type {import('../../core/types').ButtonInput[] | undefined} */
    const buttons =
      !uRec || !gRec
        ? [{ id: `premiumstatus:buy:${interaction.user.id}`, label: 'Buy Premium', emoji: '🛒', style: 'green' }]
        : undefined;

    await interaction.reply(
      /** @type {import('discord.js').InteractionReplyOptions} */ (
        formatReply({
          container: {
            color: uRec || gRec ? '#FEE75C' : '#5865F2',
            blocks: [
              {
                text: '## 👑 Premium Status',
                thumbnail: targetUser.displayAvatarURL({ size: 256 }),
              },
              '---',
              userBlock,
              '---',
              serverBlock,
            ],
            buttons,
            footer: `Requested by ${interaction.user.username}`,
          },
        })
      )
    );
  },

  /**
   * @param {import('../../core/BotClient').BotClient} client
   * @param {import('discord.js').ButtonInteraction} interaction
   */
  async handleAction(client, interaction) {
    if (!interaction.isButton()) return;
    const [, action, ownerId, arg1, arg2] = interaction.customId.split(':');
    if (ownerId && interaction.user.id !== ownerId) {
      return interaction.reply({
        content: 'Run `/premiumstatus` or `/buypremium` to open your own menu!',
        flags: MessageFlags.Ephemeral,
      });
    }

    if (action === 'buy' || action === 'buy_back') {
      const payload = buildBuyStepReply(client, ownerId, 'scope', null, null, 'premiumstatus');
      return interaction.update(/** @type {import('discord.js').InteractionUpdateOptions} */ (payload));
    }
    if (action === 'buy_scope') {
      const payload = buildBuyStepReply(client, ownerId, 'plan', /** @type {'user' | 'server'} */ (arg1), null, 'premiumstatus');
      return interaction.update(/** @type {import('discord.js').InteractionUpdateOptions} */ (payload));
    }
    if (action === 'buy_plan') {
      const payload = buildBuyStepReply(client, ownerId, 'checkout', /** @type {'user' | 'server'} */ (arg1), arg2, 'premiumstatus');
      return interaction.update(/** @type {import('discord.js').InteractionUpdateOptions} */ (payload));
    }
  },
};

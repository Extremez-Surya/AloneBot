const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { buildBuyStepReply } = require('../../core/premiumUI.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('buypremium')
    .setDescription('Buy User or Server Premium (Monthly / Quarterly / Yearly / Lifetime).'),

  category: 'premium',
  cooldown: 3,

  /**
   * @param {import('../../core/BotClient').BotClient} client
   * @param {import('discord.js').ChatInputCommandInteraction} interaction
   */
  async execute(client, interaction) {
    return interaction.reply(buildBuyStepReply(client, interaction.user.id, 'scope', null, null, 'buypremium'));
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
        content: 'Only the person who ran `/buypremium` can use these buttons!',
        flags: MessageFlags.Ephemeral,
      });
    }

    if (action === 'buy_back') {
      const payload = buildBuyStepReply(client, ownerId, 'scope', null, null, 'buypremium');
      return interaction.update(/** @type {import('discord.js').InteractionUpdateOptions} */ (payload));
    }

    if (action === 'buy_scope') {
      const payload = buildBuyStepReply(client, ownerId, 'plan', /** @type {'user' | 'server'} */ (arg1), null, 'buypremium');
      return interaction.update(/** @type {import('discord.js').InteractionUpdateOptions} */ (payload));
    }

    if (action === 'buy_plan') {
      const payload = buildBuyStepReply(client, ownerId, 'checkout', /** @type {'user' | 'server'} */ (arg1), arg2, 'buypremium');
      return interaction.update(/** @type {import('discord.js').InteractionUpdateOptions} */ (payload));
    }
  },
};

const { SlashCommandBuilder } = require('discord.js');
const db = require('../../core/embedDb.js');
const { formatReply } = require('../../core/ui.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('reset')
    .setDescription('Reset saved embed data for this server.')
    .addSubcommand((sub) =>
      sub
        .setName('embeds')
        .setDescription('Delete all saved embeds and reset the custom embed color for this server.')
    ),

  category: 'embed',
  cooldown: 5,
  userPermissions: ['ManageGuild'],

  async execute(client, interaction) {
    const count = db.listEmbeds(interaction.guildId).length;

    await interaction.reply(
      formatReply({
        container: {
          color: '#ED4245',
          secret: true,
          blocks: [
            '## ⚠️ Confirm Embed Reset',
            `This will permanently delete **${count} saved embed(s)** and reset the server’s custom embed color.`,
          ],
          buttons: [
            {
              id: `reset:confirm:${interaction.user.id}`,
              label: 'Confirm Reset',
              emoji: '🗑️',
              style: 'danger',
            },
            {
              id: `reset:cancel:${interaction.user.id}`,
              label: 'Cancel',
              emoji: '✖️',
              style: 'secondary',
            },
          ],
        },
      })
    );
  },

  async handleAction(client, interaction) {
    const [, action, ownerId] = interaction.customId.split(':');
    if (ownerId && interaction.user.id !== ownerId) {
      return interaction.reply(
        formatReply({ text: 'Only the command user can confirm this reset.', secret: true })
      );
    }

    if (action === 'cancel') {
      return interaction.update(
        formatReply({
          container: {
            color: '#F97316',
            blocks: ['✖️ Embed reset cancelled. No embeds were deleted.'],
          },
        })
      );
    }

    if (action === 'confirm') {
      const deleted = db.resetGuildEmbeds(interaction.guildId);
      return interaction.update(
        formatReply({
          container: {
            color: '#57F287',
            blocks: [
              '## ✅ Server Embeds Reset',
              `Deleted **${deleted} saved embed(s)** and reset the default embed color.`,
            ],
          },
        })
      );
    }
  },
};

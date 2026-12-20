const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const db = require('../../core/embedDb.js');
const { parseColor } = require('../../core/variables.js');
const { formatReply } = require('../../core/ui.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('set')
    .setDescription('Configure custom embed settings for this server.')
    .addSubcommand((sub) =>
      sub
        .setName('embedcolor')
        .setDescription('Set the default accent color for all new/default embeds in this server.')
        .addStringOption((o) =>
          o.setName('color').setDescription('Hex (#5865F2) or color name (blue, red, green)').setRequired(true)
        )
    ),

  category: 'embed',
  cooldown: 5,
  userPermissions: ['ManageGuild'],

  async execute(client, interaction) {
    const raw = interaction.options.getString('color');
    const hex = parseColor(raw, null);

    if (!hex) {
      return interaction.reply({
        content: 'Invalid color! Please provide a hex code like `#5865F2` or a color name like `blue`, `red`, `green`.',
        flags: MessageFlags.Ephemeral,
      });
    }

    db.setDefaultColor(interaction.guildId, hex);

    await interaction.reply(
      formatReply({
        container: {
          color: /** @type {`#${string}`} */ (hex),
          secret: true,
          blocks: [
            `## 🎨 Default Embed Color Updated`,
            `> Server default embed color is now set to \`${hex}\`.`,
          ],
        },
      })
    );
  },
};

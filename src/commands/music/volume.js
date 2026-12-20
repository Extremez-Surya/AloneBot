const { SlashCommandBuilder } = require('discord.js');
const { requireMusicContext } = require('../../core/musicChecks.js');
const musicDb = require('../../core/musicDb.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('volume')
    .setDescription('Adjust the music player volume (1-150%).')
    .addIntegerOption((o) =>
      o.setName('level').setDescription('Volume percentage (1-150)').setRequired(true).setMinValue(1).setMaxValue(150)
    ),
  category: 'music',
  cooldown: 2,
  async execute(client, interaction) {
    const ctx = await requireMusicContext(client, interaction, { requirePlayer: true, requireDJ: true });
    if (!ctx) return;
    const level = interaction.options.getInteger('level');
    await ctx.player.setVolume(level);
    musicDb.updateSettings(interaction.guildId, { default_volume: level });
    return interaction.reply({ content: `🔊 Volume set to **${level}%**.` });
  },
};

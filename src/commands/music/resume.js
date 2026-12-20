const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { requireMusicContext } = require('../../core/musicChecks.js');

module.exports = {
  data: new SlashCommandBuilder().setName('resume').setDescription('Resume the paused track.'),
  category: 'music',
  cooldown: 2,
  async execute(client, interaction) {
    const ctx = await requireMusicContext(client, interaction, { requirePlayer: true, requirePlaying: true, requireDJ: true });
    if (!ctx) return;
    if (!ctx.player.paused) {
      return interaction.reply({ content: '▶️ Playback is already active.', flags: MessageFlags.Ephemeral });
    }
    ctx.player.pause(false);
    return interaction.reply({ content: '▶️ Resumed playback.' });
  },
};

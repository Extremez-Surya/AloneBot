const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { requireMusicContext } = require('../../core/musicChecks.js');

module.exports = {
  data: new SlashCommandBuilder().setName('pause').setDescription('Pause the currently playing track.'),
  category: 'music',
  cooldown: 2,
  async execute(client, interaction) {
    const ctx = await requireMusicContext(client, interaction, { requirePlayer: true, requirePlaying: true, requireDJ: true });
    if (!ctx) return;
    if (ctx.player.paused) {
      return interaction.reply({ content: '⏸️ Playback is already paused.', flags: MessageFlags.Ephemeral });
    }
    ctx.player.pause(true);
    return interaction.reply({ content: '⏸️ Paused playback.' });
  },
};

const { SlashCommandBuilder } = require('discord.js');
const { requireMusicContext } = require('../../core/musicChecks.js');

module.exports = {
  data: new SlashCommandBuilder().setName('stop').setDescription('Stop playback, clear queue, and leave VC.'),
  category: 'music',
  cooldown: 2,
  async execute(client, interaction) {
    const ctx = await requireMusicContext(client, interaction, { requirePlayer: true, requireDJ: true });
    if (!ctx) return;
    ctx.player.queue.clear();
    await ctx.player.destroy().catch(() => {});
    return interaction.reply({ content: '⏹️ Stopped playback and cleared the queue.' });
  },
};

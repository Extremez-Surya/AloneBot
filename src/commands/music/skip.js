const { SlashCommandBuilder } = require('discord.js');
const { requireMusicContext } = require('../../core/musicChecks.js');

module.exports = {
  data: new SlashCommandBuilder().setName('skip').setDescription('Skip the currently playing song.'),
  category: 'music',
  cooldown: 2,
  async execute(client, interaction) {
    const ctx = await requireMusicContext(client, interaction, { requirePlayer: true, requirePlaying: true, requireDJ: true });
    if (!ctx) return;
    const title = ctx.player.queue.current.title;
    await ctx.player.skip();
    return interaction.reply({ content: `⏭️ Skipped **${title}**.` });
  },
};

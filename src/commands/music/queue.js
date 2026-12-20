const { SlashCommandBuilder } = require('discord.js');
const { requireMusicContext } = require('../../core/musicChecks.js');
const { formatMs } = require('../../core/musicCard.js');
const { formatReply } = require('../../core/ui.js');

const PAGE_SIZE = 10;

function buildQueuePayload(player, page = 0) {
  const current = player.queue.current;
  const tracks = [...player.queue];
  const totalPages = Math.max(1, Math.ceil(tracks.length / PAGE_SIZE));
  const safePage = Math.max(0, Math.min(page, totalPages - 1));
  const slice = tracks.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

  const list =
    slice.length > 0
      ? slice
          .map((t, i) => {
            const idx = safePage * PAGE_SIZE + i + 1;
            return `\`${idx}.\` **[${t.title.slice(0, 50)}](${t.uri})** (\`${t.isStream ? 'LIVE' : formatMs(t.length)}\`)`;
          })
          .join('\n')
      : '*Queue is empty after the current track.*';

  return formatReply({
    container: {
      color: '#5865F2',
      blocks: [
        '## 📃 Music Queue',
        '---',
        current
          ? `**Now Playing:** [${current.title}](${current.uri}) (\`${current.isStream ? 'LIVE' : formatMs(current.length)}\`)`
          : '**Now Playing:** Nothing',
        `**Up Next:**\n${list}`,
      ],
      buttons: [
        { id: `queue:page:${safePage - 1}`, label: 'Prev', emoji: '◀️', style: 'gray', disabled: safePage === 0 },
        { id: `queue:page:${safePage + 1}`, label: 'Next', emoji: '▶️', style: 'gray', disabled: safePage >= totalPages - 1 },
        { id: 'queue:shuffle', label: 'Shuffle', emoji: '🔀', style: 'blue', disabled: tracks.length < 2 },
        { id: 'queue:clear', label: 'Clear', emoji: '🗑️', style: 'red', disabled: tracks.length === 0 },
      ],
      footer: `Total: ${tracks.length} queued • Loop: ${(player.loop || 'none').toUpperCase()} • Page ${safePage + 1}/${totalPages}`,
    },
  });
}

module.exports = {
  data: new SlashCommandBuilder().setName('queue').setDescription('View and manage the current music queue.'),
  category: 'music',
  cooldown: 3,

  async execute(client, interaction) {
    const ctx = await requireMusicContext(client, interaction, { requirePlayer: true });
    if (!ctx) return;
    return interaction.reply(buildQueuePayload(ctx.player, 0));
  },

  async handleAction(client, interaction) {
    if (!interaction.isButton()) return;
    const [, action, arg] = interaction.customId.split(':');
    const ctx = await requireMusicContext(client, interaction, {
      requirePlayer: true,
      requireDJ: action === 'shuffle' || action === 'clear',
    });
    if (!ctx) return;

    if (action === 'page') {
      return interaction.update(buildQueuePayload(ctx.player, Number(arg) || 0));
    }
    if (action === 'shuffle') {
      ctx.player.queue.shuffle();
      return interaction.update(buildQueuePayload(ctx.player, 0));
    }
    if (action === 'clear') {
      ctx.player.queue.clear();
      return interaction.update(buildQueuePayload(ctx.player, 0));
    }
  },
};

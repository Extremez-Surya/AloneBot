const { SlashCommandBuilder } = require('discord.js');
const { formatReply } = require('../../core/ui.js');
const inviteDb = require('../../core/inviteDb.js');
const messageDb = require('../../core/messageDb.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('leaderboard')
    .setDescription('View server leaderboards.')
    .addSubcommand((sub) =>
      sub.setName('invites').setDescription('Displays the top 10 inviters in this server.')
    )
    .addSubcommand((sub) =>
      sub.setName('messages').setDescription('Displays the top 10 messengers in this server.')
    )
    .addSubcommand((sub) =>
      sub.setName('dailymessages').setDescription('Displays the top 10 daily messengers in this server.')
    )
    .addSubcommand((sub) =>
      sub.setName('weeklymessages').setDescription('Displays the top 10 weekly messengers in this server.')
    ),

  category: 'invites',
  cooldown: 3,

  /**
   * @param {import('../../core/BotClient').BotClient} client
   * @param {import('discord.js').ChatInputCommandInteraction} interaction
   */
  async execute(client, interaction) {
    const sub = interaction.options.getSubcommand();
    const medals = ['🥇', '🥈', '🥉'];
    const color = '#5865F2';
    const guildName = interaction.guild?.name || 'Server';
    const thumb = interaction.guild?.iconURL({ size: 256 }) || undefined;

    if (sub === 'invites') {
      const top = inviteDb.getLeaderboard(interaction.guildId, 10);
      const lines =
        top.length > 0
          ? top
              .map((entry, i) => {
                const badge = medals[i] || `\`#${i + 1}\``;
                return `${badge} <@${entry.user_id}> — **${entry.total}** invites *(R: ${entry.regular} | B: ${entry.bonus} | L: ${entry.leaves} | F: ${entry.fake})*`;
              })
              .join('\n')
          : 'No invite data recorded yet in this server.';

      return interaction.reply(
        /** @type {import('discord.js').InteractionReplyOptions} */ (
          formatReply({
            container: {
              color,
              blocks: [
                {
                  text: `## 🏆 Invite Leaderboard — ${guildName}\nTop 10 inviters (Total = Regular + Bonus - Leaves - Fake)`,
                  thumbnail: thumb,
                },
                '---',
                lines,
              ],
              footer: `Requested by ${interaction.user.username}`,
            },
          })
        )
      );
    }

    const periodMap = {
      messages: { period: /** @type {const} */ ('all'), title: 'All-Time Messages', desc: 'Top 10 messengers in this server' },
      dailymessages: { period: /** @type {const} */ ('daily'), title: 'Daily Messages', desc: 'Top 10 messengers today' },
      weeklymessages: { period: /** @type {const} */ ('weekly'), title: 'Weekly Messages', desc: 'Top 10 messengers this week' },
    };

    const meta = periodMap[sub];
    if (!meta) return;

    const top = messageDb.getLeaderboard(interaction.guildId, meta.period, 10);
    const lines =
      top.length > 0
        ? top
            .map((entry, i) => {
              const badge = medals[i] || `\`#${i + 1}\``;
              return `${badge} <@${entry.user_id}> — **${entry.count.toLocaleString()}** message${entry.count === 1 ? '' : 's'}`;
            })
            .join('\n')
        : 'No message data recorded yet for this period.';

    await interaction.reply(
      /** @type {import('discord.js').InteractionReplyOptions} */ (
        formatReply({
          container: {
            color,
            blocks: [
              {
                text: `## 💬 ${meta.title} Leaderboard — ${guildName}\n${meta.desc}`,
                thumbnail: thumb,
              },
              '---',
              lines,
            ],
            footer: `Requested by ${interaction.user.username}`,
          },
        })
      )
    );
  },
};

const { parseEmoji } = require('discord.js');
const { defineCommand } = require('../../core/defineCommand.js');

module.exports = defineCommand({
  name: 'steal',
  description: 'Steal a custom emoji from another server and add it to this one.',
  cooldown: 5,
  userPermissions: ['ManageGuildExpressions'],
  botPermissions: ['ManageGuildExpressions'],
  options: [
    {
      name: 'emoji',
      description: 'Custom emoji or emoji URL to add',
      type: 'text',
      required: true,
    },
    {
      name: 'name',
      description: 'Custom name for the emoji (optional)',
      type: 'text',
      required: false,
    },
  ],

  async run(bot) {
    const raw = (bot.options.text('emoji') || '').trim();
    const customName = bot.options.text('name')?.replace(/[^a-zA-Z0-9_]/g, '');

    let emojiUrl = null;
    let emojiName = customName || 'stolen_emoji';

    const parsed = parseEmoji(raw);
    if (parsed?.id) {
      const ext = parsed.animated ? 'gif' : 'png';
      emojiUrl = `https://cdn.discordapp.com/emojis/${parsed.id}.${ext}?size=256`;
      emojiName = customName || parsed.name || emojiName;
    } else if (/^https?:\/\/.+\.(png|jpg|jpeg|gif|webp)(\?.*)?$/i.test(raw)) {
      emojiUrl = raw;
    }

    if (!emojiUrl || !bot.guild) {
      return bot.sendText({
        text: 'Please provide a valid custom Discord emoji (e.g. `<:name:id>`) or direct image URL.',
        secret: true,
      });
    }

    try {
      const created = await bot.guild.emojis.create({
        attachment: emojiUrl,
        name: emojiName.slice(0, 32),
      });

      await bot.sendContainer({
        color: '#57F287',
        blocks: [
          {
            text: [
              `## ✨ Emoji Added!`,
              `**Emoji:** ${created.toString()}  •  \`${created.name}\``,
              `**ID:** \`${created.id}\``,
            ].join('\n'),
            thumbnail: created.imageURL({ size: 256 }),
          },
        ],
        footer: `Added by ${bot.user.username}`,
      });
    } catch (err) {
      await bot.sendText({
        text: `Failed to add emoji: \`${err.message}\` (Make sure the server has free emoji slots!).`,
        secret: true,
      });
    }
  },
});

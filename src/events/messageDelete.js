const { defineEvent } = require('../core/defineEvent.js');

module.exports = defineEvent({
  on: 'messageDelete',

  async run(bot, message) {
    if (!message.guild || message.author?.bot) return;

    const attachment = message.attachments?.first();
    const image = attachment?.contentType?.startsWith('image/') ? attachment.url : null;

    if (!message.content && !image) return;

    bot.snipes.set(message.channel.id, {
      authorId: message.author?.id || '0',
      authorTag: message.author?.username || 'Unknown User',
      authorAvatar: message.author?.displayAvatarURL?.({ size: 256 }) || null,
      content: message.content || '',
      image,
      deletedAt: Math.floor(Date.now() / 1000),
    });
  },
});

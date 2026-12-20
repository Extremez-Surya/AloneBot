const { ChannelType, PermissionFlagsBits, MessageFlags } = require('discord.js');
const { defineCommand } = require('../../core/defineCommand.js');
const { buildContainerV2 } = require('../../core/ui.js');

module.exports = defineCommand({
  name: 'say',
  description: 'Send a message or announcement through the bot.',
  cooldown: 3,
  userPermissions: ['ManageMessages'],
  botPermissions: ['SendMessages'],
  options: [
    {
      name: 'message',
      description: 'Text to send',
      type: 'text',
      required: true,
    },
    {
      name: 'card',
      description: 'Send inside a styled Container card (default: false)',
      type: 'boolean',
      required: false,
    },
    {
      name: 'channel',
      description: 'Channel to send the message in (defaults to current channel)',
      type: 'channel',
      required: false,
    },
  ],

  async run(bot) {
    const text = bot.options.text('message');
    const useCard = Boolean(bot.options.boolean('card'));
    const picked = bot.options.channel('channel');
    const targetChannel = picked
      ? bot.guild?.channels.cache.get(picked.id)
      : bot.interaction.channel;

    if (
      !targetChannel ||
      !('send' in targetChannel) ||
      (targetChannel.type !== ChannelType.GuildText && targetChannel.type !== ChannelType.GuildAnnouncement)
    ) {
      return bot.sendText({ text: 'Please select a valid text channel.', secret: true });
    }

    const me = bot.guild?.members.me;
    if (me && 'permissionsFor' in targetChannel && !targetChannel.permissionsFor(me)?.has(PermissionFlagsBits.SendMessages)) {
      return bot.sendText({ text: `I don't have permission to send messages in ${targetChannel}.`, secret: true });
    }

    if (useCard) {
      const { container, files } = buildContainerV2({ description: text });
      await targetChannel.send({
        components: [container],
        files,
        flags: [MessageFlags.IsComponentsV2],
      });
    } else {
      await targetChannel.send({ content: text });
    }
    await bot.sendText({ text: `✅ Message sent in ${targetChannel}!`, secret: true });
  },
});

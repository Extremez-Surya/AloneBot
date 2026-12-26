const { SlashCommandBuilder } = require('discord.js');
const { formatReply } = require('./ui.js');

function addOption(builder, opt) {
  const type = (opt.type || 'text').toLowerCase();
  const configure = (option) => {
    option
      .setName(opt.name)
      .setDescription(opt.description || 'No description')
      .setRequired(Boolean(opt.required));

    if (Array.isArray(opt.choices)) {
      for (const ch of opt.choices) {
        option.addChoices({ name: ch.name, value: ch.value });
      }
    }
    return option;
  };

  if (type === 'user') return builder.addUserOption(configure);
  if (type === 'channel') return builder.addChannelOption(configure);
  if (type === 'role') return builder.addRoleOption(configure);
  if (type === 'number') return builder.addIntegerOption(configure);
  if (type === 'boolean') return builder.addBooleanOption(configure);
  return builder.addStringOption(configure);
}

/**
 * Define a slash command with plain, readable config and full Ctrl+Space autocomplete.
 * @param {import('./types').DefineCommandConfig} config
 */
function defineCommand(config) {
  const builder = new SlashCommandBuilder()
    .setName(config.name)
    .setDescription(config.description);

  if (Array.isArray(config.options)) {
    for (const opt of config.options) {
      addOption(builder, opt);
    }
  }

  return {
    data: builder,
    category: config.category,
    cooldown: config.cooldown ?? 0,
    devOnly: Boolean(config.devOnly),
    premiumOnly: Boolean(config.premiumOnly),
    userPermissions: config.userPermissions,
    botPermissions: config.botPermissions,

    async execute(client, interaction) {
      const reply = async (content) => interaction.reply(formatReply(content));
      const edit = async (content) => interaction.editReply(formatReply(content));

      const sendContainer = async (container) => reply({ container });
      const sendEmbed = async (embed) => reply({ embed });
      const sendText = async (input, secret = false) => {
        if (typeof input === 'string') return reply({ text: input, secret });
        return reply({ text: input.text, secret: Boolean(input.secret ?? secret) });
      };

      const options = {
        text: (name) => interaction.options.getString(name),
        number: (name) => interaction.options.getInteger(name),
        user: (name) => interaction.options.getUser(name),
        member: (name) => interaction.options.getMember(name),
        channel: (name) => interaction.options.getChannel(name),
        role: (name) => interaction.options.getRole(name),
        boolean: (name) => interaction.options.getBoolean(name),
      };

      const roundtrip = Math.max(0, Date.now() - interaction.createdTimestamp);

      await config.run({
        sendContainer,
        sendEmbed,
        sendText,
        reply,
        edit,
        ping: client.ws.ping,
        roundtrip,
        user: interaction.user,
        member: interaction.member,
        guild: interaction.guild,
        options,
        client,
        interaction,
      });
    },

    async handleAction(client, interaction) {
      if (typeof config.onAction !== 'function') return;

      const [, action = '', ownerId = null] = interaction.customId.split(':');
      const reply = async (content) => interaction.reply(formatReply(content));
      const sendText = async (input, secret = false) => {
        if (typeof input === 'string') return reply({ text: input, secret });
        return reply({ text: input.text, secret: Boolean(input.secret ?? secret) });
      };
      const updateContainer = async (container) => interaction.update(formatReply({ container }));
      const edit = async (content) => interaction.editReply(formatReply(content));
      const close = async () =>
        interaction.message.delete().catch(() =>
          interaction.update({ components: [], content: 'Closed.' })
        );

      await config.onAction({
        action,
        value: interaction.values?.[0] ?? null,
        ownerId,
        updateContainer,
        edit,
        close,
        reply,
        sendText,
        user: interaction.user,
        guild: interaction.guild,
        client,
        interaction,
      });
    },
  };
}

module.exports = { defineCommand };

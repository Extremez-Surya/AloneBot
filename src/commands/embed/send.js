const { SlashCommandBuilder, ChannelType, PermissionFlagsBits, MessageFlags } = require('discord.js');
const db = require('../../core/embedDb.js');
const { buildDiscordEmbed, resolveVariables } = require('../../core/variables.js');

/**
 * Replace `:emoji_name:` with matching server custom emoji if available.
 * @param {string} text
 * @param {import('discord.js').Guild | null} guild
 * @returns {string}
 */
function resolveCustomEmojis(text, guild) {
  if (!text || !guild?.emojis?.cache?.size) return text;
  return text.replace(/(?<!<a?:|https?:|\d):([a-zA-Z0-9_]{2,32}):(?!\d)/g, (full, name) => {
    const found = guild.emojis.cache.find((e) => e.name?.toLowerCase() === name.toLowerCase());
    return found ? found.toString() : full;
  });
}

/**
 * Extract `{embed:name}` tags from message text and return cleaned message content.
 * @param {string} text
 * @returns {{ embedNames: string[], cleanedText: string }}
 */
function parseEmbedTags(text) {
  /** @type {string[]} */
  const embedNames = [];
  const cleaned = text
    .replace(/\{embed:([^}]+)\}/gi, (_, raw) => {
      const name = db.normalizeName(raw);
      if (name) embedNames.push(name);
      return '';
    })
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/^[ \t]+|[ \t]+$/gm, '')
    .trim();

  return { embedNames, cleanedText: cleaned };
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('send')
    .setDescription('Send a message and/or saved custom embeds into a channel.')
    .addStringOption((o) =>
      o
        .setName('message')
        .setDescription('Message content — supports {embed:name}, variables ({user}, \\n), and emojis')
        .setRequired(false)
    )
    .addStringOption((o) =>
      o
        .setName('embed')
        .setDescription('Saved embed to attach (optional if using {embed:name} in message)')
        .setRequired(false)
        .setAutocomplete(true)
    )
    .addChannelOption((o) =>
      o
        .setName('channel')
        .setDescription('Channel to send in (defaults to current channel)')
        .setRequired(false)
    ),

  category: 'embed',
  cooldown: 3,
  userPermissions: ['ManageMessages'],
  botPermissions: ['SendMessages', 'EmbedLinks'],

  /**
   * @param {import('../../core/BotClient').BotClient} client
   * @param {import('discord.js').AutocompleteInteraction} interaction
   */
  async autocomplete(client, interaction) {
    if (!interaction.guildId) return interaction.respond([]);
    const focused = (interaction.options.getFocused() || '').toLowerCase();
    const list = db
      .listEmbeds(interaction.guildId)
      .filter((e) => e.name.includes(focused))
      .slice(0, 25)
      .map((e) => ({ name: e.name, value: e.name }));
    await interaction.respond(list);
  },

  /**
   * @param {import('../../core/BotClient').BotClient} client
   * @param {import('discord.js').ChatInputCommandInteraction} interaction
   */
  async execute(client, interaction) {
    const rawMessage = interaction.options.getString('message') || '';
    const rawEmbedOpt = interaction.options.getString('embed');

    if (!rawMessage.trim() && !rawEmbedOpt) {
      return interaction.reply({
        content:
          'Provide a `message` (e.g. `testing {embed:wlcm} :wave:`) or select an `embed` to send.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const picked = interaction.options.getChannel('channel');
    const targetChannel = picked
      ? interaction.guild?.channels.cache.get(picked.id)
      : interaction.channel;

    if (
      !targetChannel ||
      !targetChannel.isTextBased() ||
      targetChannel.isDMBased() ||
      (targetChannel.type !== ChannelType.GuildText && targetChannel.type !== ChannelType.GuildAnnouncement)
    ) {
      return interaction.reply({ content: 'Please select a valid text channel.', flags: MessageFlags.Ephemeral });
    }

    const me = interaction.guild?.members.me;
    if (me && !targetChannel.permissionsFor(me)?.has(PermissionFlagsBits.SendMessages)) {
      return interaction.reply({
        content: `I don't have permission to send messages in ${targetChannel}.`,
        flags: MessageFlags.Ephemeral,
      });
    }

    const { embedNames, cleanedText } = parseEmbedTags(rawMessage);
    if (rawEmbedOpt) {
      const optName = db.normalizeName(rawEmbedOpt);
      if (optName && !embedNames.includes(optName)) {
        embedNames.push(optName);
      }
    }

    if (embedNames.length > 10) {
      return interaction.reply({
        content: 'Discord allows a maximum of **10 embeds** per message.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const defaultColor = db.getDefaultColor(interaction.guildId);
    const ctx = { user: interaction.user, guild: interaction.guild, channel: targetChannel };

    /** @type {import('discord.js').EmbedBuilder[]} */
    const embeds = [];
    /** @type {string[]} */
    const missing = [];

    for (const name of embedNames) {
      const saved = db.getEmbed(interaction.guildId, name);
      if (!saved) {
        missing.push(name);
      } else {
        embeds.push(buildDiscordEmbed(saved.data, ctx, defaultColor));
      }
    }

    if (missing.length > 0) {
      return interaction.reply({
        content: `Embed${missing.length > 1 ? 's' : ''} not found: ${missing.map((n) => `\`${n}\``).join(', ')}. Use \`/embed list\` to see saved embeds.`,
        flags: MessageFlags.Ephemeral,
      });
    }

    const finalContent = cleanedText
      ? resolveCustomEmojis(resolveVariables(cleanedText, ctx), interaction.guild)
      : '';

    if (!finalContent && embeds.length === 0) {
      return interaction.reply({
        content: 'Nothing to send! Add some text or an embed like `{embed:wlcm}`.',
        flags: MessageFlags.Ephemeral,
      });
    }

    /** @type {import('discord.js').MessageCreateOptions} */
    const payload = {};
    if (finalContent) payload.content = finalContent;
    if (embeds.length > 0) payload.embeds = embeds;

    await targetChannel.send(payload);
    await interaction.reply({
      content: `✅ Sent${embeds.length ? ` with **${embeds.length}** embed${embeds.length > 1 ? 's' : ''}` : ''} in ${targetChannel}!`,
      flags: MessageFlags.Ephemeral,
    });
  },
};

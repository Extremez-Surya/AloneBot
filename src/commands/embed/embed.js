const {
  SlashCommandBuilder,
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  MessageFlags,
} = require('discord.js');
const db = require('../../core/embedDb.js');
const { parseColor, buildDiscordEmbed } = require('../../core/variables.js');
const { formatReply } = require('../../core/ui.js');

function nameOption(opt, required = true) {
  return opt
    .setName('name')
    .setDescription('Saved embed name')
    .setRequired(required)
    .setAutocomplete(true);
}

function buildEditorPayload(client, interaction, name, embedData, isInitialCreate = false) {
  const defaultColor = db.getDefaultColor(interaction.guildId);
  const supportUrl = client.config?.supportUrl || 'https://discord.gg/lismocloud';
  const preview = isInitialCreate
    ? new EmbedBuilder()
        .setColor(parseColor(embedData.color, defaultColor) || defaultColor)
        .setDescription(
          [
            `🌟 **successfully created an embed called:** \`${name}\`.`,
            "please select from the buttons below for what you'd like to edit!",
            'alternatively, you can edit these individually in slash commands with `/embed edit`.',
          ].join('\n')
        )
    : buildDiscordEmbed(
        embedData,
        { user: interaction.user, guild: interaction.guild, channel: interaction.channel },
        defaultColor
      );

  const uid = interaction.user.id;
  /** @type {import('discord.js').ActionRowBuilder<import('discord.js').ButtonBuilder>} */
  const row1 = new ActionRowBuilder();
  row1.addComponents(
    new ButtonBuilder()
      .setCustomId(`embed:btn_basic:${uid}:${name}`)
      .setLabel('edit basic information (color / title / description)')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(`embed:btn_author:${uid}:${name}`)
      .setLabel('edit author')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(`embed:btn_footer:${uid}:${name}`)
      .setLabel('edit footer')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(`embed:btn_images:${uid}:${name}`)
      .setLabel('edit images')
      .setStyle(ButtonStyle.Secondary)
  );

  /** @type {import('discord.js').ActionRowBuilder<import('discord.js').ButtonBuilder>} */
  const row2 = new ActionRowBuilder();
  row2.addComponents(
    new ButtonBuilder()
      .setLabel('need help? join the support server!')
      .setStyle(ButtonStyle.Link)
      .setURL(supportUrl)
  );

  const content = isInitialCreate
    ? [
        `created an embed with name \`${name}\`.`,
        `• you can now refer to the embed with \`{embed:${name}}\` in \`/send\``,
        `• for example, to send a welcome message, use \`/send message: welcome {user} {embed:${name}}\``,
      ].join('\n')
    : '';

  return {
    content,
    embeds: [preview],
    components: [row1, row2],
  };
}

/**
 * @param {TextInputBuilder} input
 * @returns {import('discord.js').ActionRowBuilder<TextInputBuilder>}
 */
function modalRow(input) {
  /** @type {import('discord.js').ActionRowBuilder<TextInputBuilder>} */
  const row = new ActionRowBuilder();
  return row.addComponents(input);
}

const data = new SlashCommandBuilder()
  .setName('embed')
  .setDescription('Create, edit, preview, and manage custom server embeds.')
  .addSubcommand((sub) =>
    sub
      .setName('create')
      .setDescription('Create a new saved embed with the interactive builder.')
      .addStringOption((o) => o.setName('name').setDescription('Unique embed name').setRequired(true))
  )
  .addSubcommand((sub) =>
    sub
      .setName('delete')
      .setDescription('Delete a saved embed.')
      .addStringOption((o) => nameOption(o))
  )
  .addSubcommand((sub) =>
    sub.setName('list').setDescription('List all saved embeds in this server.')
  )
  .addSubcommand((sub) =>
    sub
      .setName('show')
      .setDescription('Preview a saved embed.')
      .addStringOption((o) => nameOption(o))
  )
  .addSubcommand((sub) =>
    sub
      .setName('defaultcolor')
      .setDescription('Set the default accent color for embeds in this server.')
      .addStringOption((o) =>
        o.setName('color').setDescription('Hex (#5865F2) or color name (blue, red, green)').setRequired(true)
      )
  )
  .addSubcommand((sub) =>
    sub
      .setName('resetall')
      .setDescription('Delete all saved embeds and reset the custom embed color.')
  )
  .addSubcommandGroup((group) =>
    group
      .setName('edit')
      .setDescription('Edit properties of a saved embed.')
      .addSubcommand((sub) =>
        sub
          .setName('all')
          .setDescription('Open the interactive embed builder for an existing embed.')
          .addStringOption((o) => nameOption(o))
      )
      .addSubcommand((sub) =>
        sub
          .setName('title')
          .setDescription('Edit the embed title and optional URL.')
          .addStringOption((o) => nameOption(o))
          .addStringOption((o) => o.setName('text').setDescription('New title (omit to clear)').setRequired(false))
          .addStringOption((o) => o.setName('url').setDescription('Clickable title URL (omit to clear)').setRequired(false))
      )
      .addSubcommand((sub) =>
        sub
          .setName('description')
          .setDescription('Edit the embed description.')
          .addStringOption((o) => nameOption(o))
          .addStringOption((o) => o.setName('text').setDescription('New description (use \\n for new line)').setRequired(false))
      )
      .addSubcommand((sub) =>
        sub
          .setName('color')
          .setDescription('Edit the embed accent color.')
          .addStringOption((o) => nameOption(o))
          .addStringOption((o) => o.setName('color').setDescription('Hex (#5865F2), color name (blue/red), or default').setRequired(true))
      )
      .addSubcommand((sub) =>
        sub
          .setName('author')
          .setDescription('Edit the embed author text and icon.')
          .addStringOption((o) => nameOption(o))
          .addStringOption((o) => o.setName('text').setDescription('Author text (omit to clear)').setRequired(false))
          .addStringOption((o) => o.setName('icon').setDescription('Author icon URL (or {user.avatar})').setRequired(false))
      )
      .addSubcommand((sub) =>
        sub
          .setName('footer')
          .setDescription('Edit the embed footer text and icon.')
          .addStringOption((o) => nameOption(o))
          .addStringOption((o) => o.setName('text').setDescription('Footer text (omit to clear)').setRequired(false))
          .addStringOption((o) => o.setName('icon').setDescription('Footer icon URL (or {server.icon})').setRequired(false))
      )
      .addSubcommand((sub) =>
        sub
          .setName('image')
          .setDescription('Edit the embed large image URL.')
          .addStringOption((o) => nameOption(o))
          .addStringOption((o) => o.setName('url').setDescription('Image URL (omit to clear)').setRequired(false))
      )
      .addSubcommand((sub) =>
        sub
          .setName('thumbnail')
          .setDescription('Edit the embed corner thumbnail URL.')
          .addStringOption((o) => nameOption(o))
          .addStringOption((o) => o.setName('url').setDescription('Thumbnail URL (omit to clear)').setRequired(false))
      )
      .addSubcommand((sub) =>
        sub
          .setName('timestamp')
          .setDescription('Toggle timestamp on the embed.')
          .addStringOption((o) => nameOption(o))
          .addBooleanOption((o) => o.setName('enabled').setDescription('Show timestamp?').setRequired(true))
      )
  );

module.exports = {
  data,
  category: 'embed',
  cooldown: 3,
  userPermissions: ['ManageMessages'],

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
    const guildId = interaction.guildId;
    const group = interaction.options.getSubcommandGroup(false);
    const sub = interaction.options.getSubcommand();
    const defaultColor = db.getDefaultColor(guildId);

    if (sub === 'list') {
      const embeds = db.listEmbeds(guildId);
      const listText =
        embeds.length > 0
          ? embeds.map((e, i) => `\`${i + 1}.\` **${e.name}** — Updated <t:${e.updated_at}:R>`).join('\n')
          : 'No saved embeds yet. Use `/embed create <name>` to create one!';

      return interaction.reply(
        /** @type {import('discord.js').InteractionReplyOptions} */ (
          formatReply({
            container: {
              color: /** @type {`#${string}`} */ (defaultColor),
              blocks: [`## 🎨 Saved Embeds (${embeds.length})`, '---', listText],
              footer: `Default Color: ${defaultColor}`,
            },
          })
        )
      );
    }

    if (sub === 'defaultcolor') {
      const raw = interaction.options.getString('color');
      const hex = parseColor(raw, null);
      if (!hex) {
        return interaction.reply({
          content: 'Invalid color! Please provide a hex code like `#5865F2` or a color name like `blue`, `red`, `green`.',
          flags: MessageFlags.Ephemeral,
        });
      }
      db.setDefaultColor(guildId, hex);
      return interaction.reply(
        /** @type {import('discord.js').InteractionReplyOptions} */ (
          formatReply({
            container: {
              color: /** @type {`#${string}`} */ (hex),
              secret: true,
              blocks: ['## 🎨 Default Embed Color Updated', `> Server default embed color is now set to \`${hex}\`.`],
            },
          })
        )
      );
    }

    if (sub === 'resetall') {
      const count = db.listEmbeds(guildId).length;
      return interaction.reply(
        /** @type {import('discord.js').InteractionReplyOptions} */ (
          formatReply({
            container: {
              color: '#ED4245',
              secret: true,
              blocks: [
                '## ⚠️ Confirm Embed Reset',
                `This will permanently delete **${count} saved embed(s)** and reset the server’s custom embed color.`,
              ],
              buttons: [
                { id: `embed:reset_confirm:${interaction.user.id}`, label: 'Confirm Reset', emoji: '🗑️', style: 'danger' },
                { id: `embed:reset_cancel:${interaction.user.id}`, label: 'Cancel', emoji: '✖️', style: 'secondary' },
              ],
            },
          })
        )
      );
    }

    const rawName = interaction.options.getString('name');
    const name = db.normalizeName(rawName);

    if (sub === 'create') {
      if (!name) {
        return interaction.reply({ content: 'Please enter a valid embed name.', flags: MessageFlags.Ephemeral });
      }
      if (db.getEmbed(guildId, name)) {
        return interaction.reply({ content: `Embed \`${name}\` already exists.`, flags: MessageFlags.Ephemeral });
      }

      const dataObj = {
        description: '.',
        color: null,
        timestamp: false,
      };
      db.saveEmbed(guildId, name, dataObj, interaction.user.id);

      return interaction.reply(buildEditorPayload(client, interaction, name, dataObj, true));
    }

    const existing = db.getEmbed(guildId, name);
    if (!existing) {
      return interaction.reply({ content: `Embed \`${name}\` was not found.`, flags: MessageFlags.Ephemeral });
    }

    if (sub === 'delete') {
      db.deleteEmbed(guildId, name);
      return interaction.reply({ content: `🗑️ Deleted embed \`${name}\`.`, flags: MessageFlags.Ephemeral });
    }

    if (sub === 'show') {
      const preview = buildDiscordEmbed(existing.data, { user: interaction.user, guild: interaction.guild, channel: interaction.channel }, defaultColor);
      return interaction.reply({ embeds: [preview], flags: MessageFlags.Ephemeral });
    }

    if (group === 'edit') {
      if (sub === 'all') {
        return interaction.reply(buildEditorPayload(client, interaction, name, existing.data));
      }

      const updated = { ...existing.data };

      if (sub === 'title') {
        updated.title = interaction.options.getString('text') || null;
        updated.titleUrl = interaction.options.getString('url') || null;
      } else if (sub === 'description') {
        updated.description = interaction.options.getString('text') || null;
      } else if (sub === 'color') {
        const rawColor = interaction.options.getString('color');
        if (rawColor.toLowerCase() === 'default') {
          updated.color = null;
        } else {
          const hex = parseColor(rawColor, null);
          if (!hex) {
            return interaction.reply({ content: 'Invalid color! Use `#hex` (e.g. `#5865F2`) or `blue`, `red`, `green`.', flags: MessageFlags.Ephemeral });
          }
          updated.color = hex;
        }
      } else if (sub === 'author') {
        const text = interaction.options.getString('text');
        const icon = interaction.options.getString('icon');
        updated.author = text ? { name: text, icon: icon || null } : null;
      } else if (sub === 'footer') {
        const text = interaction.options.getString('text');
        const icon = interaction.options.getString('icon');
        updated.footer = text ? { text, icon: icon || null } : null;
      } else if (sub === 'image') {
        updated.image = interaction.options.getString('url') || null;
      } else if (sub === 'thumbnail') {
        updated.thumbnail = interaction.options.getString('url') || null;
      } else if (sub === 'timestamp') {
        updated.timestamp = interaction.options.getBoolean('enabled');
      }

      db.saveEmbed(guildId, name, updated, interaction.user.id);
      const preview = buildDiscordEmbed(updated, { user: interaction.user, guild: interaction.guild, channel: interaction.channel }, defaultColor);
      return interaction.reply({
        content: `✅ Updated \`${sub}\` for embed \`${name}\`!`,
        embeds: [preview],
        flags: MessageFlags.Ephemeral,
      });
    }
  },

  /**
   * @param {import('../../core/BotClient').BotClient} client
   * @param {import('discord.js').ButtonInteraction | import('discord.js').ModalSubmitInteraction} interaction
   */
  async handleAction(client, interaction) {
    const [, action, ownerId, name] = interaction.customId.split(':');
    if (ownerId && interaction.user.id !== ownerId) {
      return interaction.reply({
        content: 'Only the person who opened this embed editor can modify it!',
        flags: MessageFlags.Ephemeral,
      });
    }

    if (action === 'reset_cancel') {
      return interaction.update(
        /** @type {import('discord.js').InteractionUpdateOptions} */ (
          formatReply({ container: { color: '#64748B', blocks: ['## ✖️ Reset Cancelled', 'No saved embeds were deleted.'] } })
        )
      );
    }

    if (action === 'reset_confirm') {
      db.resetGuildEmbeds(interaction.guildId);
      return interaction.update(
        /** @type {import('discord.js').InteractionUpdateOptions} */ (
          formatReply({ container: { color: '#22C55E', blocks: ['## 🗑️ Embeds Reset', 'All saved embeds and custom embed color have been wiped.'] } })
        )
      );
    }

    const existing = db.getEmbed(interaction.guildId, name);
    if (!existing) {
      return interaction.reply({ content: `Embed \`${name}\` no longer exists.`, flags: MessageFlags.Ephemeral });
    }

    // 1. Button clicks -> open matching Modal
    if (interaction.isButton()) {
      if (action === 'btn_basic') {
        const modal = new ModalBuilder()
          .setCustomId(`embed:mod_basic:${ownerId}:${name}`)
          .setTitle(`Basic Info — ${name}`.slice(0, 45));

        modal.addComponents(
          modalRow(
            new TextInputBuilder()
              .setCustomId('color')
              .setLabel('Color (#hex or blue/red/green)')
              .setStyle(TextInputStyle.Short)
              .setRequired(false)
              .setValue(existing.data.color || '')
          ),
          modalRow(
            new TextInputBuilder()
              .setCustomId('title')
              .setLabel('Title')
              .setStyle(TextInputStyle.Short)
              .setRequired(false)
              .setValue(existing.data.title || '')
          ),
          modalRow(
            new TextInputBuilder()
              .setCustomId('description')
              .setLabel('Description (supports {variables})')
              .setStyle(TextInputStyle.Paragraph)
              .setRequired(false)
              .setValue(existing.data.description || '')
          )
        );
        return interaction.showModal(modal);
      }

      if (action === 'btn_author') {
        const modal = new ModalBuilder()
          .setCustomId(`embed:mod_author:${ownerId}:${name}`)
          .setTitle(`Edit Author — ${name}`.slice(0, 45));

        modal.addComponents(
          modalRow(
            new TextInputBuilder()
              .setCustomId('author_name')
              .setLabel('Author Text')
              .setStyle(TextInputStyle.Short)
              .setRequired(false)
              .setValue(existing.data.author?.name || '')
          ),
          modalRow(
            new TextInputBuilder()
              .setCustomId('author_icon')
              .setLabel('Author Icon URL (or {user.avatar})')
              .setStyle(TextInputStyle.Short)
              .setRequired(false)
              .setValue(existing.data.author?.icon || '')
          )
        );
        return interaction.showModal(modal);
      }

      if (action === 'btn_footer') {
        const modal = new ModalBuilder()
          .setCustomId(`embed:mod_footer:${ownerId}:${name}`)
          .setTitle(`Edit Footer — ${name}`.slice(0, 45));

        modal.addComponents(
          modalRow(
            new TextInputBuilder()
              .setCustomId('footer_text')
              .setLabel('Footer Text')
              .setStyle(TextInputStyle.Short)
              .setRequired(false)
              .setValue(existing.data.footer?.text || '')
          ),
          modalRow(
            new TextInputBuilder()
              .setCustomId('footer_icon')
              .setLabel('Footer Icon URL (or {server.icon})')
              .setStyle(TextInputStyle.Short)
              .setRequired(false)
              .setValue(existing.data.footer?.icon || '')
          ),
          modalRow(
            new TextInputBuilder()
              .setCustomId('timestamp')
              .setLabel('Show Timestamp? (yes / no)')
              .setStyle(TextInputStyle.Short)
              .setRequired(false)
              .setValue(existing.data.timestamp ? 'yes' : 'no')
          )
        );
        return interaction.showModal(modal);
      }

      if (action === 'btn_images') {
        const modal = new ModalBuilder()
          .setCustomId(`embed:mod_images:${ownerId}:${name}`)
          .setTitle(`Edit Images — ${name}`.slice(0, 45));

        modal.addComponents(
          modalRow(
            new TextInputBuilder()
              .setCustomId('thumbnail')
              .setLabel('Thumbnail URL (or {user.avatar})')
              .setStyle(TextInputStyle.Short)
              .setRequired(false)
              .setValue(existing.data.thumbnail || '')
          ),
          modalRow(
            new TextInputBuilder()
              .setCustomId('image')
              .setLabel('Large Image URL')
              .setStyle(TextInputStyle.Short)
              .setRequired(false)
              .setValue(existing.data.image || '')
          )
        );
        return interaction.showModal(modal);
      }
      return;
    }

    // 2. Modal submissions -> save & live-update the builder preview
    if (interaction.isModalSubmit()) {
      const updated = { ...existing.data };

      if (action === 'mod_basic') {
        const rawColor = interaction.fields.getTextInputValue('color').trim();
        const parsedColor = rawColor ? parseColor(rawColor, null) : null;
        if (rawColor && !parsedColor) {
          return interaction.reply({
            content: 'Invalid color! Use `#hex` (e.g. `#5865F2`) or `blue`, `red`, `green`.',
            flags: MessageFlags.Ephemeral,
          });
        }
        updated.color = parsedColor;
        updated.title = interaction.fields.getTextInputValue('title').trim() || null;
        updated.description = interaction.fields.getTextInputValue('description').trim() || null;
      } else if (action === 'mod_author') {
        const aName = interaction.fields.getTextInputValue('author_name').trim();
        const aIcon = interaction.fields.getTextInputValue('author_icon').trim();
        updated.author = aName ? { name: aName, icon: aIcon || null } : null;
      } else if (action === 'mod_footer') {
        const fText = interaction.fields.getTextInputValue('footer_text').trim();
        const fIcon = interaction.fields.getTextInputValue('footer_icon').trim();
        const tsRaw = interaction.fields.getTextInputValue('timestamp').trim().toLowerCase();
        updated.footer = fText ? { text: fText, icon: fIcon || null } : null;
        if (tsRaw === 'yes' || tsRaw === 'true') updated.timestamp = true;
        else if (tsRaw === 'no' || tsRaw === 'false') updated.timestamp = false;
      } else if (action === 'mod_images') {
        updated.thumbnail = interaction.fields.getTextInputValue('thumbnail').trim() || null;
        updated.image = interaction.fields.getTextInputValue('image').trim() || null;
      }

      db.saveEmbed(interaction.guildId, name, updated, interaction.user.id);
      const payload = buildEditorPayload(client, interaction, name, updated);

      if (interaction.isFromMessage()) {
        return interaction.update(payload);
      }
      return interaction.reply({ ...payload, flags: MessageFlags.Ephemeral });
    }
  },
};

const path = require('node:path');
const {
  EmbedBuilder,
  ContainerBuilder,
  TextDisplayBuilder,
  SeparatorBuilder,
  SeparatorSpacingSize,
  SectionBuilder,
  ThumbnailBuilder,
  MediaGalleryBuilder,
  MediaGalleryItemBuilder,
  AttachmentBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
  MessageFlags,
} = require('discord.js');

const COLOR_HEX = {
  blue: 0x5865f2,
  green: 0x57f287,
  red: 0xed4245,
  yellow: 0xfee75c,
  purple: 0x9b59b6,
  orange: 0xe67e22,
  pink: 0xeb459e,
  gray: 0x95a5a6,
};

function resolveColor(color) {
  if (!color || color === 'none') return null;
  if (typeof color === 'number') return color;
  if (COLOR_HEX[color]) return COLOR_HEX[color];
  if (typeof color === 'string' && color.startsWith('#')) {
    return parseInt(color.slice(1), 16);
  }
  return null;
}

/**
 * Build a classic Discord Embed.
 * @param {import('./types').EmbedUIInput} data
 */
function buildEmbed(data) {
  const embed = new EmbedBuilder().setTimestamp();
  const color = resolveColor(data.color);
  if (color !== null) embed.setColor(color);

  if (data.title) embed.setTitle(data.title);
  if (data.description) embed.setDescription(data.description);
  if (data.footer) embed.setFooter({ text: data.footer });
  if (data.image) embed.setImage(data.image);
  if (data.thumbnail) embed.setThumbnail(data.thumbnail);

  if (Array.isArray(data.fields)) {
    embed.addFields(
      data.fields.map((f) => ({
        name: f.name,
        value: String(f.value),
        inline: f.inline ?? true,
      }))
    );
  }

  return embed;
}

function resolveMedia(source, files) {
  if (!source) return null;
  if (/^https?:\/\//i.test(source)) return source;
  const fileName = path.basename(source);
  files.push(new AttachmentBuilder(source, { name: fileName }));
  return `attachment://${fileName}`;
}

function addTextOrSection(container, text, thumbnail, files) {
  const thumbUrl = resolveMedia(thumbnail, files);
  if (thumbUrl) {
    const section = new SectionBuilder()
      .addTextDisplayComponents(new TextDisplayBuilder().setContent(text))
      .setThumbnailAccessory(new ThumbnailBuilder().setURL(thumbUrl));
    container.addSectionComponents(section);
  } else {
    container.addTextDisplayComponents(new TextDisplayBuilder().setContent(text));
  }
}

function buildButtonRow(rowButtons) {
  const styleMap = {
    primary: ButtonStyle.Primary,
    secondary: ButtonStyle.Secondary,
    success: ButtonStyle.Success,
    danger: ButtonStyle.Danger,
  };

  return new ActionRowBuilder().addComponents(
    rowButtons.slice(0, 5).map((b) => {
      const btn = new ButtonBuilder()
        .setLabel(b.label)
        .setDisabled(Boolean(b.disabled));
      if (b.url) {
        btn.setStyle(ButtonStyle.Link).setURL(b.url);
      } else {
        btn.setCustomId(b.id).setStyle(styleMap[b.style] || ButtonStyle.Secondary);
      }
      if (b.emoji) btn.setEmoji(b.emoji);
      return btn;
    })
  );
}

/**
 * Build a modern Discord Components V2 Container.
 * Supports simple properties (title, description, divider, fields, footer) AND custom blocks.
 * @param {import('./types').ContainerV2Input} data
 */
function buildContainerV2(data) {
  const container = new ContainerBuilder();
  const files = [];
  const color = resolveColor(data.color);
  if (color !== null) container.setAccentColor(color);
  if (data.spoiler) container.setSpoiler(true);

  const mediaUrl = resolveMedia(data.image, files);
  if (mediaUrl) {
    container.addMediaGalleryComponents(
      new MediaGalleryBuilder().addItems(new MediaGalleryItemBuilder().setURL(mediaUrl))
    );
  }

  // 1. Simple mode: title / divider / description / fields / footer
  if (data.title) {
    const heading = data.title.startsWith('#') ? data.title : `## ${data.title}`;
    addTextOrSection(container, heading, data.thumbnail, files);
  }

  if (data.divider) {
    container.addSeparatorComponents(
      new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small)
    );
  }

  if (data.description) {
    const useThumb = !data.title ? data.thumbnail : null;
    addTextOrSection(container, data.description, useThumb, files);
  }

  if (Array.isArray(data.fields) && data.fields.length > 0) {
    const fieldText = data.fields.map((f) => `**${f.name}:** ${f.value}`).join('\n');
    container.addTextDisplayComponents(new TextDisplayBuilder().setContent(fieldText));
  }

  // 2. Advanced mode: blocks array
  for (const block of data.blocks || []) {
    if (block === '---' || (typeof block === 'object' && block.separator)) {
      const sep = new SeparatorBuilder()
        .setDivider(typeof block === 'object' ? block.divider ?? true : true)
        .setSpacing(
          typeof block === 'object' && block.spacing === 'large'
            ? SeparatorSpacingSize.Large
            : SeparatorSpacingSize.Small
        );
      container.addSeparatorComponents(sep);
      continue;
    }

    if (typeof block === 'string') {
      container.addTextDisplayComponents(new TextDisplayBuilder().setContent(block));
      continue;
    }

    if (block && typeof block === 'object' && block.text) {
      addTextOrSection(container, block.text, block.thumbnail, files);
    }
  }

  if (data.footer) {
    container.addSeparatorComponents(
      new SeparatorBuilder().setDivider(true).setSpacing(SeparatorSpacingSize.Small)
    );
    container.addTextDisplayComponents(new TextDisplayBuilder().setContent(`-# ${data.footer}`));
  }

  if (data.dropdown?.options?.length) {
    const select = new StringSelectMenuBuilder()
      .setCustomId(data.dropdown.id)
      .setPlaceholder(data.dropdown.placeholder || 'Select an option...')
      .addOptions(data.dropdown.options.slice(0, 25));
    if (data.dropdown.minValues != null) select.setMinValues(data.dropdown.minValues);
    if (data.dropdown.maxValues != null) select.setMaxValues(data.dropdown.maxValues);
    container.addActionRowComponents(new ActionRowBuilder().addComponents(select));
  }

  if (Array.isArray(data.extraRows) && data.extraRows.length > 0) {
    for (const row of data.extraRows) {
      if (row) container.addActionRowComponents(row);
    }
  }

  const allButtonRows = [
    ...(Array.isArray(data.buttons) && data.buttons.length > 0 ? [data.buttons] : []),
    ...(Array.isArray(data.buttonRows) ? data.buttonRows.filter((r) => Array.isArray(r) && r.length > 0) : []),
  ];

  if (allButtonRows.length > 0) {
    for (const rowButtons of allButtonRows) {
      container.addActionRowComponents(buildButtonRow(rowButtons));
    }
  }

  const externalRows =
    Array.isArray(data.externalButtons) && data.externalButtons.length > 0
      ? [buildButtonRow(data.externalButtons)]
      : [];

  return { container, files, externalRows };
}

/**
 * Convert a simple ReplyInput (text, embed, or container) into a Discord message payload.
 * @param {import('./types').ReplyInput} input
 */
function formatReply(input) {
  if (typeof input === 'string') {
    return { content: input };
  }

  const flags = [];
  const isSecret = input.secret || input.container?.secret || input.embed?.secret;
  const noPing = input.noPing || input.container?.noPing || input.embed?.noPing;
  if (isSecret) flags.push(MessageFlags.Ephemeral);

  // 1. Container V2 mode
  if (input.container) {
    flags.push(MessageFlags.IsComponentsV2);
    const { container, files, externalRows } = buildContainerV2(input.container);
    const payload = {
      components: [container, ...externalRows],
      files,
      flags,
    };
    if (noPing) payload.allowedMentions = { parse: [] };
    return payload;
  }

  // 2. Embed mode (explicit `embed` or shorthand `{ title, description, fields }`)
  const embedData = input.embed || (input.title || input.description || input.fields ? input : null);
  const payload = {};

  if (input.text) payload.content = input.text;
  if (embedData) payload.embeds = [buildEmbed(embedData)];
  if (flags.length > 0) payload.flags = flags;
  if (noPing) payload.allowedMentions = { parse: [] };

  return payload;
}

module.exports = {
  buildEmbed,
  buildContainerV2,
  formatReply,
};

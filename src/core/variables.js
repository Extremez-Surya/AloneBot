const { EmbedBuilder } = require('discord.js');

const COLOR_ALIASES = {
  blue: '#5865F2',
  green: '#57F287',
  red: '#ED4245',
  yellow: '#FEE75C',
  purple: '#9B59B6',
  orange: '#E67E22',
  pink: '#EB459E',
  white: '#FFFFFF',
  black: '#000001',
};

function parseColor(input, fallback = '#5865F2') {
  if (!input) return fallback;
  const clean = String(input).trim().toLowerCase();
  if (COLOR_ALIASES[clean]) return COLOR_ALIASES[clean];
  if (/^#?[0-9a-f]{6}$/i.test(clean)) {
    return clean.startsWith('#') ? clean : `#${clean}`;
  }
  return null;
}

function resolveVariables(text, ctx = {}) {
  if (!text || typeof text !== 'string') return text;
  const { user, guild, channel } = ctx;
  const now = new Date();

  const vars = {
    '{user}': user ? `<@${user.id}>` : '@user',
    '{user.name}': user?.username || 'user',
    '{user.display}': user?.globalName || user?.username || 'user',
    '{user.id}': user?.id || '0',
    '{user.avatar}': user?.displayAvatarURL?.({ size: 512 }) || '',
    '{server}': guild?.name || 'Server',
    '{server.id}': guild?.id || '0',
    '{server.members}': String(guild?.memberCount ?? 0),
    '{server.icon}': guild?.iconURL?.({ size: 512 }) || '',
    '{channel}': channel ? `<#${channel.id}>` : '#channel',
    '{channel.name}': channel?.name || 'channel',
    '{date}': now.toLocaleDateString('en-US'),
    '{time}': now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
  };

  let out = text.replace(/\\n/g, '\n');
  for (const [token, val] of Object.entries(vars)) {
    out = out.split(token).join(val);
  }
  return out;
}

function buildDiscordEmbed(data, ctx = {}, defaultColor = '#5865F2') {
  const r = (v) => resolveVariables(v, ctx);
  const embed = new EmbedBuilder().setColor(parseColor(data.color, defaultColor) || defaultColor);

  if (data.title) embed.setTitle(r(data.title));
  if (data.titleUrl && /^https?:\/\//i.test(data.titleUrl)) embed.setURL(data.titleUrl);
  if (data.description) embed.setDescription(r(data.description));
  if (data.author?.name) {
    embed.setAuthor({
      name: r(data.author.name),
      iconURL: r(data.author.icon) || undefined,
    });
  }
  if (data.footer?.text) {
    embed.setFooter({
      text: r(data.footer.text),
      iconURL: r(data.footer.icon) || undefined,
    });
  }
  if (data.image && /^https?:\/\//i.test(r(data.image))) embed.setImage(r(data.image));
  if (data.thumbnail && /^https?:\/\//i.test(r(data.thumbnail))) embed.setThumbnail(r(data.thumbnail));
  if (data.timestamp) embed.setTimestamp();

  if (!data.title && !data.description && !data.author?.name && !data.footer?.text && !data.image && !data.thumbnail) {
    embed.setDescription('*Empty embed — use `/embed edit` to customize.*');
  }

  return embed;
}

module.exports = {
  parseColor,
  resolveVariables,
  buildDiscordEmbed,
};

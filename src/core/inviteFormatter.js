const embedDb = require('./embedDb.js');
const { buildDiscordEmbed, resolveVariables } = require('./variables.js');

/**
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
 * @param {string} text
 * @param {{
 *   user?: import('discord.js').User | null,
 *   guild?: import('discord.js').Guild | null,
 *   channel?: import('discord.js').TextBasedChannel | null,
 *   inviter?: import('discord.js').User | null,
 *   inviterStats?: { regular: number, bonus: number, leaves: number, fake: number, total: number } | null,
 *   inviteCode?: string | null,
 * }} ctx
 * @returns {string}
 */
function resolveInvitePlaceholders(text, ctx = {}) {
  if (!text) return '';
  let out = resolveVariables(text, {
    user: ctx.user,
    guild: ctx.guild,
    channel: ctx.channel,
  });

  const inv = ctx.inviter;
  const stats = ctx.inviterStats || { regular: 0, bonus: 0, leaves: 0, fake: 0, total: 0 };
  const memberCount = ctx.guild?.memberCount ?? 0;

  const extra = {
    '{user.tag}': inv ? (ctx.user?.tag || ctx.user?.username || 'User') : (ctx.user?.tag || ctx.user?.username || 'User'),
    '{member.count}': String(memberCount),
    '{inviter}': inv ? `<@${inv.id}>` : 'Unknown',
    '{inviter.tag}': inv ? (inv.tag || inv.username) : 'Unknown',
    '{inviter.name}': inv ? inv.username : 'Unknown',
    '{inviter.display}': inv ? (inv.globalName || inv.username) : 'Unknown',
    '{inviter.id}': inv ? inv.id : '0',
    '{inviter.avatar}': inv?.displayAvatarURL?.({ size: 512 }) || '',
    '{inviter.invites}': String(stats.total),
    '{inviter.regular}': String(stats.regular),
    '{inviter.bonus}': String(stats.bonus),
    '{inviter.leaves}': String(stats.leaves),
    '{inviter.fake}': String(stats.fake),
    '{invite.code}': ctx.inviteCode || 'unknown',
  };

  for (const [token, val] of Object.entries(extra)) {
    out = out.split(token).join(val);
  }
  return out;
}

/**
 * Format a join/leave message template with `{embed:name}`, invite variables, and custom emojis.
 * @param {string} template
 * @param {import('discord.js').Guild} guild
 * @param {{
 *   user: import('discord.js').User,
 *   channel?: import('discord.js').TextBasedChannel | null,
 *   inviter?: import('discord.js').User | null,
 *   inviterStats?: { regular: number, bonus: number, leaves: number, fake: number, total: number } | null,
 *   inviteCode?: string | null,
 * }} ctx
 * @returns {import('discord.js').MessageCreateOptions}
 */
function buildInviteMessagePayload(template, guild, ctx) {
  /** @type {string[]} */
  const embedNames = [];
  const cleaned = template
    .replace(/\{embed:([^}]+)\}/gi, (_, raw) => {
      const name = embedDb.normalizeName(raw);
      if (name) embedNames.push(name);
      return '';
    })
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/^[ \t]+|[ \t]+$/gm, '')
    .trim();

  const defaultColor = embedDb.getDefaultColor(guild.id);
  const fullCtx = { ...ctx, guild };

  /** @type {import('discord.js').EmbedBuilder[]} */
  const embeds = [];
  for (const name of embedNames.slice(0, 10)) {
    const saved = embedDb.getEmbed(guild.id, name);
    if (!saved) continue;

    // Pre-resolve invite placeholders inside embed strings before buildDiscordEmbed resolves standard vars
    const dataCopy = { ...saved.data };
    if (dataCopy.title) dataCopy.title = resolveInvitePlaceholders(dataCopy.title, fullCtx);
    if (dataCopy.description) dataCopy.description = resolveInvitePlaceholders(dataCopy.description, fullCtx);
    if (dataCopy.author?.name) {
      dataCopy.author = {
        name: resolveInvitePlaceholders(dataCopy.author.name, fullCtx),
        icon: dataCopy.author.icon ? resolveInvitePlaceholders(dataCopy.author.icon, fullCtx) : null,
      };
    }
    if (dataCopy.footer?.text) {
      dataCopy.footer = {
        text: resolveInvitePlaceholders(dataCopy.footer.text, fullCtx),
        icon: dataCopy.footer.icon ? resolveInvitePlaceholders(dataCopy.footer.icon, fullCtx) : null,
      };
    }

    embeds.push(buildDiscordEmbed(dataCopy, { user: ctx.user, guild, channel: ctx.channel }, defaultColor));
  }

  const content = cleaned
    ? resolveCustomEmojis(resolveInvitePlaceholders(cleaned, fullCtx), guild)
    : '';

  /** @type {import('discord.js').MessageCreateOptions} */
  const payload = {};
  if (content) payload.content = content;
  if (embeds.length > 0) payload.embeds = embeds;
  return payload;
}

module.exports = {
  resolveInvitePlaceholders,
  buildInviteMessagePayload,
};

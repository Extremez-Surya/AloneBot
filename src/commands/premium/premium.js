const { defineCommand } = require('../../core/defineCommand.js');
const premiumDb = require('../../core/premiumDb.js');
const { buildBuyStepReply } = require('../../core/premiumUI.js');

/**
 * High-converting minimal Premium showcase UI
 * @returns {import('../../core/types').ContainerV2Input}
 */
function buildCommandsUI(bot) {
  const userPrem = premiumDb.getUserPremium(bot.user.id);
  const guildPrem = premiumDb.getGuildPremium(bot.guild.id);
  const supportUrl = bot.client.config?.supportUrl || 'https://discord.gg/lismocloud';

  return {
    color: '#F59E0B',
    blocks: [
      {
        text: [
          '## 👑 Alone Premium',
          `You: ${userPrem ? `**${userPrem.tier}**` : '`Free`'}  ·  Server: ${guildPrem ? `**${guildPrem.tier}**` : '`Free`'}`,
        ].join('\n'),
        thumbnail: bot.client.user?.displayAvatarURL({ size: 256 }) || undefined,
      },
      '---',
      [
        '**Free**  ·  2-row player · `Pill Dock` banner · core commands',
        '**Pro (User)**  ·  5-row controller · Audio Filters · Playlists · Liked · Global AFK · No-Prefix',
        '**Server Pro**  ·  `/dj setup` Studio · `/skins` (75 cards + Deck Builder) · `24/7` · `/custombot`',
      ].join('\n'),
      '---',
      '`/prem buy`  ·  `/prem status`  ·  `/prem redeem <code>`',
    ],
    buttons: [
      { id: `premium:perks:${bot.user.id}`, label: 'Compare Plans', emoji: '💎', style: 'blue' },
      { id: `premium:buy:${bot.user.id}`, label: 'Upgrade Now', emoji: '🛒', style: 'green' },
      { label: 'Support', emoji: '💬', url: supportUrl },
    ],
    footer: `Alone Premium • Instant activation`,
  };
}

/**
 * Crisp Free vs Pro vs Server Pro comparison table
 * @returns {import('../../core/types').ContainerV2Input}
 */
function buildPerksUI(bot) {
  const supportUrl = bot.client.config?.supportUrl || 'https://discord.gg/lismocloud';

  return {
    color: '#F59E0B',
    blocks: [
      {
        text: '## 💎 Free vs Pro vs Server Pro\nChoose your level of control.',
        thumbnail: bot.client.user?.displayAvatarURL({ size: 256 }) || undefined,
      },
      '---',
      [
        '**⚪ Free**',
        '> Music: `2-row controller` · `Pill Dock` banner · `/play` `/queue` lyrics',
        '> Server: `/music config channel` · Server AFK · Embeds · Tracking · Giveaways',
      ].join('\n'),
      '---',
      [
        '**🟣 Pro — User Premium**',
        '> Music: **5-row Pro Controller** · **Audio Filters (Multi-EQ)** · `/playlist` · `/liked`',
        '> Perks: **Global AFK** · **No-Prefix** · Priority support · `server_slots`',
      ].join('\n'),
      '---',
      [
        '**🟡 Server Pro — Full Studio**',
        '> Studio: **`/dj setup`** (Pinned DJ + Pro Deck + `Song-Requests` thread + `/dj role`)',
        '> Visuals: **`/skins`** (**75 live cards** + **Multi-Row Custom Deck Builder**)',
        '> Power: **`24/7` VC Mode** (stays on Stop) · **`/custombot`** avatar/banner/name/bio',
        '> Everyone in VC gets the full **5-row custom controller** automatically',
      ].join('\n'),
    ],
    buttons: [
      { id: `premium:cmds:${bot.user.id}`, label: 'Back', emoji: '◀️', style: 'gray' },
      { id: `premium:buy:${bot.user.id}`, label: 'Upgrade Now', emoji: '🛒', style: 'green' },
      { label: 'Support', emoji: '💬', url: supportUrl },
    ],
    footer: `Alone Premium • Instant activation`,
  };
}

module.exports = defineCommand({
  name: 'premium',
  description: 'Explore Alone Premium plans, perks & instant upgrades.',
  cooldown: 3,

  async run(bot) {
    await bot.sendContainer(buildCommandsUI(bot));
  },

  async onAction(bot) {
    const [, action, ownerId, arg1, arg2] = bot.interaction.customId.split(':');
    if (ownerId && bot.user.id !== ownerId) {
      return bot.reply({
        container: { blocks: ['Only the person who opened `/premium` can use these buttons.'] },
        secret: true,
      });
    }

    if (action === 'perks') {
      return bot.updateContainer(buildPerksUI(bot));
    }

    if (action === 'cmds') {
      return bot.updateContainer(buildCommandsUI(bot));
    }

    if (action === 'buy' || action === 'buy_back') {
      const payload = buildBuyStepReply(bot.client, ownerId, 'scope', null, null, 'premium');
      return bot.interaction.update(/** @type {import('discord.js').InteractionUpdateOptions} */ (payload));
    }

    if (action === 'buy_scope') {
      const payload = buildBuyStepReply(bot.client, ownerId, 'plan', /** @type {'user' | 'server'} */ (arg1), null, 'premium');
      return bot.interaction.update(/** @type {import('discord.js').InteractionUpdateOptions} */ (payload));
    }

    if (action === 'buy_plan') {
      const payload = buildBuyStepReply(bot.client, ownerId, 'checkout', /** @type {'user' | 'server'} */ (arg1), arg2, 'premium');
      return bot.interaction.update(/** @type {import('discord.js').InteractionUpdateOptions} */ (payload));
    }
  },
});

const { defineCommand } = require('../../core/defineCommand.js');
const premiumDb = require('../../core/premiumDb.js');
const { buildBuyStepReply } = require('../../core/premiumUI.js');

/**
 * @returns {import('../../core/types').ContainerV2Input}
 */
function buildCommandsUI(bot) {
  const userPrem = premiumDb.getUserPremium(bot.user.id);
  const guildPrem = premiumDb.getGuildPremium(bot.guild.id);
  const supportUrl = bot.client.config?.supportUrl || 'https://discord.gg/lismocloud';

  return {
    color: '#FEE75C',
    blocks: [
      {
        text: [
          '## 👑 Alone Premium',
          `Your Status: ${userPrem ? `\`${userPrem.tier}\`` : '`Free`'} • Server Status: ${guildPrem ? `\`${guildPrem.tier}\`` : '`Free`'}`,
        ].join('\n'),
        thumbnail: bot.client.user?.displayAvatarURL({ size: 256 }) || undefined,
      },
      '---',
      [
        '**⌨️ Premium Commands**',
        '> ├─ `/premium` — View Premium commands & perks',
        '> ├─ `/buypremium` — Buy User or Server Premium',
        '> ├─ `/premiumstatus` — Check User & Server Premium status',
        '> ├─ `/prem redeem` — Redeem a Premium gift code',
        '> ╰─ *(Dev)* `/prem add|update|remove|list|gencode`',
      ].join('\n'),
    ],
    buttons: [
      { id: `premium:perks:${bot.user.id}`, label: 'Perks', emoji: '💎', style: 'blue' },
      { id: `premium:buy:${bot.user.id}`, label: 'Buy Premium', emoji: '🛒', style: 'green' },
      { label: 'Discord Server', emoji: '💬', url: supportUrl },
    ],
    footer: `Click Perks below to view everything Premium unlocks • ${bot.user.username}`,
  };
}

/**
 * @returns {import('../../core/types').ContainerV2Input}
 */
function buildPerksUI(bot) {
  const supportUrl = bot.client.config?.supportUrl || 'https://discord.gg/lismocloud';

  return {
    color: '#FEE75C',
    blocks: [
      {
        text: '## 💎 Alone Premium Perks\nEverything unlocked for Premium Users & Premium Servers.',
        thumbnail: bot.client.user?.displayAvatarURL({ size: 256 }) || undefined,
      },
      '---',
      [
        '**👤 User Premium Perks**',
        '> ├─ **Personal Playlists** (`/playlist create|add|load|list`)',
        '> ├─ **Audio Filters** (`/music audio filter` — Bassboost, Nightcore, 8D, Lo-Fi)',
        '> ╰─ Priority support & donor recognition',
      ].join('\n'),
      '---',
      [
        '**🏠 Server Premium Perks**',
        '> ├─ **Custom Bot Profile** (`/custombot avatar|banner|name|bio`)',
        '> ├─ **24/7 Voice Mode** (`/music config 247`)',
        '> ╰─ Dedicated server-wide Pro tier status',
      ].join('\n'),
    ],
    buttons: [
      { id: `premium:cmds:${bot.user.id}`, label: 'Commands', emoji: '◀️', style: 'gray' },
      { id: `premium:buy:${bot.user.id}`, label: 'Buy Premium', emoji: '🛒', style: 'green' },
      { label: 'Discord Server', emoji: '💬', url: supportUrl },
    ],
    footer: `Requested by ${bot.user.username}`,
  };
}

module.exports = defineCommand({
  name: 'premium',
  description: 'View all Alone Premium commands and perks.',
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

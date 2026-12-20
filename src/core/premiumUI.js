const { formatReply } = require('./ui.js');

function formatExpiry(expiresAt) {
  return expiresAt ? `<t:${expiresAt}:F> (<t:${expiresAt}:R>)` : '`Lifetime`';
}

async function isBotDeveloper(client, userId) {
  if (client.config?.developerIds?.includes(userId)) return true;
  try {
    if (client.application && !client.application.owner) {
      await client.application.fetch();
    }
    const owner = client.application?.owner;
    if (!owner) return false;
    if ('members' in owner && owner.members) {
      return owner.members.has(userId);
    }
    return owner.id === userId;
  } catch {
    return false;
  }
}

const PLAN_LABELS = {
  monthly: { label: 'Monthly (30 Days)', emoji: '📅' },
  quarterly: { label: 'Quarterly (90 Days)', emoji: '🗓️' },
  yearly: { label: 'Yearly (365 Days)', emoji: '🏆' },
  lifetime: { label: 'Lifetime', emoji: '♾️' },
};

/**
 * Shared 2-step Buy flow UI (used by `/buypremium` and `/premium` Buy button).
 * @param {any} client
 * @param {string} userId
 * @param {'scope' | 'plan' | 'checkout'} step
 * @param {'user' | 'server' | null} [scope]
 * @param {string | null} [plan]
 * @param {string} [btnPrefix]
 */
function buildBuyStepReply(client, userId, step, scope = null, plan = null, btnPrefix = 'buypremium') {
  const websiteUrl = client.config?.websiteUrl || 'https://lismo.cloud/';
  const supportUrl = client.config?.supportUrl || 'https://discord.gg/lismocloud';

  if (step === 'scope') {
    return /** @type {import('discord.js').InteractionReplyOptions} */ (
      formatReply({
        container: {
          color: '#FEE75C',
          blocks: [
            '## 👑 Buy Alone Premium — Step 1/2',
            '---',
            'Who do you want to buy Premium for?\n\n> • **👤 User Premium** — Personal perks & recognition across servers\n> • **🏠 Server Premium** — Server-wide Pro status & upcoming module unlocks',
          ],
          buttons: [
            { id: `${btnPrefix}:buy_scope:${userId}:user`, label: 'User Premium', emoji: '👤', style: 'blue' },
            { id: `${btnPrefix}:buy_scope:${userId}:server`, label: 'Server Premium', emoji: '🏠', style: 'green' },
          ],
          footer: 'Step 1 of 2 • Choose User or Server',
        },
      })
    );
  }

  const scopeLabel = scope === 'server' ? '🏠 Server Premium' : '👤 User Premium';

  if (step === 'plan') {
    return /** @type {import('discord.js').InteractionReplyOptions} */ (
      formatReply({
        container: {
          color: '#FEE75C',
          blocks: [
            '## 👑 Buy Alone Premium — Step 2/2',
            '---',
            `**Selected:** ${scopeLabel}\nChoose your billing duration below:`,
          ],
          buttons: [
            { id: `${btnPrefix}:buy_plan:${userId}:${scope}:monthly`, label: 'Monthly', emoji: '📅', style: 'gray' },
            { id: `${btnPrefix}:buy_plan:${userId}:${scope}:quarterly`, label: 'Quarterly', emoji: '🗓️', style: 'gray' },
            { id: `${btnPrefix}:buy_plan:${userId}:${scope}:yearly`, label: 'Yearly', emoji: '🏆', style: 'blue' },
            { id: `${btnPrefix}:buy_plan:${userId}:${scope}:lifetime`, label: 'Lifetime', emoji: '♾️', style: 'green' },
            { id: `${btnPrefix}:buy_back:${userId}`, label: 'Back', emoji: '◀️', style: 'red' },
          ],
          footer: 'Step 2 of 2 • Select a plan',
        },
      })
    );
  }

  const planInfo = PLAN_LABELS[plan] || PLAN_LABELS.monthly;
  const checkoutUrl = `${websiteUrl.replace(/\/$/, '')}/?type=${scope}&plan=${plan}`;

  return /** @type {import('discord.js').InteractionReplyOptions} */ (
    formatReply({
      container: {
        color: '#FEE75C',
        blocks: [
          '## 🛒 Complete Your Purchase',
          '---',
          [
            `> ├─ **Type:** ${scopeLabel}`,
            `> ├─ **Plan:** ${planInfo.emoji} **${planInfo.label}**`,
            `> ╰─ **Checkout:** Visit our website below or open a ticket in our Discord server!`,
          ].join('\n'),
        ],
        buttons: [
          { label: 'Buy on Website', emoji: '🌐', url: checkoutUrl },
          { label: 'Discord Server', emoji: '💬', url: supportUrl },
          { id: `${btnPrefix}:buy_scope:${userId}:${scope}`, label: 'Change Plan', emoji: '◀️', style: 'gray' },
        ],
        footer: 'After purchase, your Premium activates automatically or via /premium_redeem',
      },
    })
  );
}

module.exports = {
  formatExpiry,
  isBotDeveloper,
  buildBuyStepReply,
};

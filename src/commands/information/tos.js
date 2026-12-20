const { defineCommand } = require('../../core/defineCommand.js');
const { generateTosBanner } = require('../../core/banner.js');

/**
 * @returns {import('../../core/types').ContainerV2Input}
 */
function buildTosUI(client, requester, tab = 'terms') {
  const botName = client.user?.username || 'Alone';
  const botAvatar = client.user?.displayAvatarURL?.({ size: 256 }) || undefined;
  const supportUrl = client.config?.supportUrl || 'https://discord.gg/lismocloud';

  let title = '📜 Terms of Service';
  let body = '';

  if (tab === 'privacy') {
    title = '🔒 Privacy Policy';
    body = [
      '**1. Information We Process**',
      `• **Discord IDs:** User, Server, and Channel IDs are used strictly for active features like \`/afk\`, cooldowns, and \`/say\`.`,
      `• **Zero Sensitive Data:** We never collect real names, emails, IP addresses, or payment information.`,
      '',
      '**2. Message & Chat Privacy**',
      `• **No Message Logging:** **${botName}** never reads, records, or stores your private chat messages.`,
      `• **AFK Mentions:** Only temporary mention alerts are held in memory until you return.`,
      '',
      '**3. Infrastructure & Third Parties**',
      `• Hosted on **Lismo Cloud** with encrypted TLS communication via Discord’s official API.`,
      `• We **never** sell, rent, or share user data with advertisers or third parties.`,
    ].join('\n');
  } else if (tab === 'safety') {
    title = '🛡️ Safety & User Rights';
    body = [
      '**1. Data Retention & Auto-Expiry**',
      `• **Runtime-Only State:** AFK statuses and command cooldowns live in memory and clear automatically.`,
      `• **Server Removal:** Removing **${botName}** leaves zero persistent server logs or user profiles behind.`,
      '',
      '**2. Your Rights**',
      `• **Access & Erasure:** You can request data details or immediate deletion anytime via our [Support Server](${supportUrl}).`,
      `• **Policy Updates:** Running \`/tos\` always shows the latest active terms & privacy guidelines.`,
      '',
      '**3. Security & Contact**',
      `• Maintained exclusively by **AstrixCode** with restricted host access.`,
      `• Report bugs, security issues, or appeals through \`/support\`.`,
    ].join('\n');
  } else {
    body = [
      '**1. Acceptable Use & Conduct**',
      `• You must follow Discord’s Terms of Service and Community Guidelines while using **${botName}**.`,
      `• Do not spam commands, automate requests, or abuse \`/say\` for raids, harassment, or scams.`,
      `• Attempting to exploit bugs or bypass cooldowns is strictly prohibited.`,
      '',
      '**2. Service & Availability**',
      `• **${botName}** is provided **"as-is"** without any guaranteed uptime SLA or liability.`,
      `• Features, UI layouts, and commands may be updated or modified as the bot evolves.`,
      '',
      '**3. Enforcement & Appeals**',
      `• Maintainers (**AstrixCode**) reserve the right to blacklist abusive users or servers.`,
      `• Need to appeal or ask a question? Reach out via our [Support Server](${supportUrl}).`,
    ].join('\n');
  }

  return {
    color: '#64748B',
    image: generateTosBanner(botName),
    blocks: [
      {
        text: [
          `## ${title}`,
          `-# Effective December 2026  •  **${botName}** Legal & Privacy`,
        ].join('\n'),
        // thumbnail: botAvatar,
      },
      '---',
      body,
      '-# ✓ Zero message logging   •   ✓ Zero data selling   •   ✓ Auto-expiring runtime state',
    ],
    footer: `Requested by ${requester.username}`,
    buttons: [
      {
        id: `tos:terms:${requester.id}`,
        label: 'Terms',
        emoji: '📜',
        style: tab === 'terms' ? 'primary' : 'secondary',
        disabled: tab === 'terms',
      },
      {
        id: `tos:privacy:${requester.id}`,
        label: 'Privacy',
        emoji: '🔒',
        style: tab === 'privacy' ? 'primary' : 'secondary',
        disabled: tab === 'privacy',
      },
      {
        id: `tos:safety:${requester.id}`,
        label: 'Safety & Rights',
        emoji: '🛡️',
        style: tab === 'safety' ? 'primary' : 'secondary',
        disabled: tab === 'safety',
      },
    ],
  };
}

module.exports = defineCommand({
  name: 'tos',
  description: 'View Terms of Service, Privacy Policy, and User Rights.',
  cooldown: 5,

  async run(bot) {
    await bot.interaction.deferReply();
    await bot.edit({ container: buildTosUI(bot.client, bot.user, 'terms') });
  },

  async onAction(bot) {
    if (bot.ownerId && bot.user.id !== bot.ownerId) {
      return bot.sendText({
        text: 'This panel belongs to someone else. Run `/tos` to open your own!',
        secret: true,
      });
    }

    await bot.interaction.deferUpdate();
    await bot.edit({ container: buildTosUI(bot.client, bot.user, bot.action) });
  },
});

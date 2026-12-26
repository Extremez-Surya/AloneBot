const { defineCommand } = require('../../core/defineCommand.js');
const { generateFaqBanner } = require('../../core/banner.js');

function getFaqItems(client) {
  const cmdCount = client.commands?.size || 0;
  const catCount = new Set([...(client.commands?.values() || [])].map((c) => c.category || 'information')).size;

  return [
    {
      id: 'commands',
      emoji: '📖',
      question: 'How do I browse all bot commands?',
      answer: [
        `Run \`/help\` to explore all **${cmdCount} commands** across **${catCount} categories**.`,
        `• Use the category dropdown to switch modules and **Prev / Next** buttons to flip pages.`,
        `• Required arguments show as \`<name>\` and optional arguments as \`[name]\`.`,
      ].join('\n'),
    },
    {
      id: 'afk',
      emoji: '💤',
      question: 'How does Server vs Global AFK work?',
      answer: [
        `Run \`/afk [message]\` and choose **Server AFK** or **Global AFK** from the prompt.`,
        `• **Server AFK:** Active only in the server where you set it.`,
        `• **Global AFK:** Active across every server that shares the bot.`,
        `• Your AFK clears automatically on your next message, along with a list of anyone who pinged you.`,
      ].join('\n'),
    },
    {
      id: 'stats',
      emoji: '📊',
      question: 'Where can I check bot stats, team, and partner info?',
      answer: [
        `Run \`/botinfo\` to open the interactive multi-tab panel:`,
        `• **Stats:** Live servers, users, RAM, CPU load, and total commands executed.`,
        `• **Team:** Official **AstrixCode** developers and team members with pagination.`,
        `• **Partner:** Information about our hosting partner **Lismo Cloud**.`,
      ].join('\n'),
    },
    {
      id: 'node',
      emoji: '🖥️',
      question: 'How do I check latency, uptime, and node health?',
      answer: [
        `• \`/ping\` — Instant WebSocket ping, response latency, and signal status.`,
        `• \`/uptime\` — Detailed bot and host uptime with a live **Refresh** button.`,
        `• \`/node\` — 3-page Terminal HUD (**Cluster**, **Resources**, **Runtime**) for full host telemetry.`,
      ].join('\n'),
    },
    {
      id: 'utility',
      emoji: '🛠️',
      question: 'What utility & icon/banner commands are available?',
      answer: [
        `• \`/avatar\` & \`/banner\` — High-res Global & Server avatars/banners with Nitro GIF detection.`,
        `• \`/servericon\` & \`/serverbanner\` — Fetch your server's icon and banner in full resolution.`,
        `• \`/serverinfo\` & \`/userinfo\` — Multi-tab server and member analytics.`,
        `• \`/snipe\`, \`/steal\`, \`/membercount\`, \`/say\` — Deleted message snipe, emoji stealer, and utilities.`,
      ].join('\n'),
    },
    {
      id: 'embeds',
      emoji: '🎨',
      question: 'How do I create and send custom embeds?',
      answer: [
        `Run \`/embed create <name>\` to open the live interactive **Mimu-style Embed Builder**.`,
        `• Edit **Basic Info**, **Author**, **Footer**, and **Images** with instant live previews.`,
        `• Use \`/send message: Hello {user} {embed:name}\` to send text + custom embeds together.`,
        `• Run \`/variables\` to view all placeholders (\`{user}\`, \`{server}\`, \`\\n\`, etc.).`,
      ].join('\n'),
    },
    {
      id: 'invites',
      emoji: '📨',
      question: 'How does the Invite Tracker work?',
      answer: [
        `The bot automatically tracks who invited each new member, rejoins (7d), leaves, and fake accounts.`,
        `• \`/invites stats [user]\` — View Joins, Left, Fake, and Rejoins (7d) stats.`,
        `• \`/invites inviter\`, \`/invites list\`, \`/invites codes\` — Inspect inviter attribution and active invite codes.`,
        `• \`/leaderboard invites\` — View the top 10 inviters in your server.`,
      ].join('\n'),
    },
    {
      id: 'messages',
      emoji: '💬',
      question: 'How do Message Tracking & Message Roles work?',
      answer: [
        `Every non-bot message is counted for **All-Time**, **Daily**, and **Weekly** stats.`,
        `• \`/messages stats\`, \`/messages rank\`, \`/messages compare\`, \`/messages server\` — Full message analytics.`,
        `• \`/leaderboard messages|dailymessages|weeklymessages\` — Top 10 active messengers.`,
        `• \`/messages roles_add\` — Auto-reward roles at message milestones, plus \`/messages blacklist\` to exclude spam channels.`,
      ].join('\n'),
    },
    {
      id: 'giveaway',
      emoji: '🎉',
      question: 'How do I host interactive Giveaways?',
      answer: [
        `Run \`/gw start <prize> <duration> <winners>\` to launch a persistent giveaway with **Enter** & **View Participants** buttons.`,
        `• Manage anytime with \`/gw pause\`, \`/gw unpause\`, \`/gw edit\`, \`/gw end\`, \`/gw reroll\`, \`/gw list\`, and \`/gw delete\`.`,
        `• Giveaways are saved in SQLite and stay active even across bot restarts.`,
      ].join('\n'),
    },
    {
      id: 'premium',
      emoji: '👑',
      question: 'What are the Premium tiers and perks?',
      answer: [
        `**Free:** 2-row controller · \`Pill Dock\` banner · core commands.`,
        `**Pro (User):** 5-row Pro controller · Audio Filters · \`/playlist\` · \`/liked\` · Global AFK · No-Prefix.`,
        `**Server Pro:** \`/dj setup\` Studio · \`/skins\` (75 themes + Deck Builder) · \`24/7\` VC mode · \`/custombot\`.`,
      ].join('\n'),
    },
    {
      id: 'custombot',
      emoji: '🤖',
      question: 'Can I customize the bot’s avatar, banner, name & bio per server?',
      answer: [
        `**Yes!** Server & User Premium unlocks server-only bot customization:`,
        `• \`/custombot avatar\` & \`/custombot banner\` — Set a custom avatar/banner just for your server.`,
        `• \`/custombot name\` & \`/custombot bio\` — Customize the bot's server nickname and bio.`,
        `• \`/custombot profile\` & \`/custombot reset\` — View current overrides or reset everything to default.`,
      ].join('\n'),
    },
    {
      id: 'music',
      emoji: '🎵',
      question: 'How do Music, /dj Studio, and /skins work?',
      answer: [
        `**Free:** \`/play\`, \`/queue\`, \`/nowplaying\`, 2-row controller, \`Pill Dock\` banner, \`/music config channel\`.`,
        `**Pro (User):** 5-row controller, multi-EQ Filters, \`/playlist\` & \`/liked\`.`,
        `**Server Pro:** \`/dj setup\` Studio, \`/skins\` (75 live cards + Multi-Row Deck Builder) & \`24/7\` mode.`,
      ].join('\n'),
    },
    {
      id: 'roleinfo',
      emoji: '🎭',
      question: 'How can I inspect a role’s permissions and members?',
      answer: [
        `Run \`/roleinfo <role>\` to inspect any role in your server.`,
        `• **Overview:** Role ID, hex color, position, member count, hoisted/mentionable flags, and creation date.`,
        `• **Permissions:** Key moderation & admin permissions with clear ✅ / ❌ indicators.`,
      ].join('\n'),
    },
    {
      id: 'privacy',
      emoji: '🔒',
      question: 'Does the bot log or store my chat messages?',
      answer: [
        `**No.** Your chat message contents are never logged, stored in databases, or sold.`,
        `• Only numeric counters (for \`/messages\` & \`/invites\`), saved embeds, and active giveaways are stored in SQLite.`,
        `• Run \`/tos\` anytime to read the full **Terms**, **Privacy**, and **Safety & Rights** policies.`,
      ].join('\n'),
    },
    {
      id: 'invite',
      emoji: '🔗',
      question: 'How do I invite the bot to my own server?',
      answer: [
        `Run \`/invite\` to get two official authorization options:`,
        `• **Add to Server (Admin):** Full Administrator permissions for effortless setup.`,
        `• **Add (Basic Perms):** Only essential permissions if you prefer strict control.`,
      ].join('\n'),
    },
    {
      id: 'vote',
      emoji: '🗳️',
      question: 'How can I vote and support the bot?',
      answer: [
        `Run \`/vote\` to get direct links for **Top.gg** and **Discord Bot List (DBL)**.`,
        `• Voting is free, takes under **10 seconds**, and can be done every **12 hours**.`,
        `• Every vote helps more communities discover the bot and supports faster updates.`,
      ].join('\n'),
    },
    {
      id: 'hosting',
      emoji: '💚',
      question: 'Who develops and hosts this bot?',
      answer: [
        `• **Maintained By:** **AstrixCode** — built on a clean modular **Components V2** core.`,
        `• **Hosted On:** **Lismo Cloud** (\`99.99%\` uptime, \`<20ms\` routing, 10 global regions including Mumbai & Delhi).`,
        `• Need help or want to report a bug? Join our **Support Server** using the button below!`,
      ].join('\n'),
    },
  ];
}

/**
 * @returns {import('../../core/types').ContainerV2Input}
 */
function buildFaqUI(client, requester, selectedId = 'commands') {
  const botName = client.user?.username || 'Alone';
  const supportUrl = client.config?.supportUrl || 'https://discord.gg/lismocloud';

  const items = getFaqItems(client);
  const current = items.find((f) => f.id === selectedId) || items[0];

  const options = items.map((item) => ({
    label: item.question,
    value: item.id,
    emoji: item.emoji,
    default: item.id === current.id,
  }));

  return {
    color: '#38BDF8',
    image: generateFaqBanner(botName),
    blocks: [
      `## ${current.emoji} ${current.question}`,
      '---',
      current.answer,
    ],
    footer: `Topic ${items.indexOf(current) + 1} of ${items.length} • Requested by ${requester.username}`,
    dropdown: {
      id: `faq:pick:${requester.id}`,
      placeholder: 'Choose another FAQ topic...',
      options,
    },
    // externalButtons: [
    //   {
    //     label: 'Support Server',
    //     url: supportUrl,
    //     emoji: '💬',
    //   },
    // ],
  };
}

module.exports = defineCommand({
  name: 'faq',
  description: 'View answers to frequently asked questions about the bot.',
  cooldown: 3,

  async run(bot) {
    await bot.interaction.deferReply();
    await bot.edit({ container: buildFaqUI(bot.client, bot.user, 'commands') });
  },

  async onAction(bot) {
    if (bot.ownerId && bot.user.id !== bot.ownerId) {
      return bot.sendText({
        text: 'This FAQ belongs to someone else. Run `/faq` to open your own!',
        secret: true,
      });
    }

    if (bot.action === 'pick') {
      const selected = bot.value || 'commands';
      await bot.interaction.deferUpdate();
      return bot.edit({ container: buildFaqUI(bot.client, bot.user, selected) });
    }
  },
});

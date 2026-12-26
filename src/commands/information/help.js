const { defineCommand } = require('../../core/defineCommand.js');
const { generateHelpBanner } = require('../../core/banner.js');

const PAGE_SIZE = 10;

const CATEGORY_INFO = {
  information: { emoji: 'ℹ️', label: 'Information', desc: 'Bot info, stats, links & status' },
  utility: { emoji: '🛠️', label: 'Utility', desc: 'Useful server & user utilities' },
  iconsbanners: { emoji: '🖼️', label: 'Icon & Banner', desc: 'User & server avatars, banners & icons' },
  embed: { emoji: '🎨', label: 'Embed', desc: 'Custom embed builder, variables & sender' },
  invites: { emoji: '📨', label: 'Invite Tracker', desc: 'Track server invites, stats & leaderboard' },
  messages: { emoji: '💬', label: 'Messages', desc: 'Message counting, blacklists & leaderboards' },
  giveaway: { emoji: '🎉', label: 'Giveaway', desc: 'Interactive giveaways, rerolls & timers' },
  premium: { emoji: '👑', label: 'Premium', desc: 'User & server premium management and perks' },
  custombot: { emoji: '🤖', label: 'Custom Bot', desc: 'Server-only bot avatar, banner, name & bio (Premium)' },
  music: { emoji: '🎵', label: 'Music', desc: 'High-quality Lavalink music, filters, playlists & 24/7' },
  accounts: { emoji: '🔗', label: 'Multi-Accounts', desc: 'Link up to 3 accounts & switch slots' },
  moderation: { emoji: '🛡️', label: 'Moderation', desc: 'Server safety & moderation tools' },
  fun: { emoji: '🎮', label: 'Fun', desc: 'Games & entertainment' },
  economy: { emoji: '💰', label: 'Economy', desc: 'Coins, shop & rewards' },
};

function getCategories(client) {
  const map = new Map();
  for (const [, cmd] of client.commands) {
    const cat = (cmd.category || 'information').toLowerCase();
    if (!map.has(cat)) map.set(cat, []);
    map.get(cat).push(cmd);
  }
  return map;
}

/**
 * @returns {import('../../core/types').ContainerV2Input}
 */
function buildHelpUI(client, user, selected = 'home', page = 0) {
  const categories = getCategories(client);
  const botName = client.user?.username || 'Alone';
  const botAvatar = client.user?.displayAvatarURL?.() || undefined;

  const options = [
    {
      label: 'Home',
      value: 'home',
      description: 'Main overview & bot stats',
      emoji: '🏠',
      default: selected === 'home',
    },
    ...[...categories.entries()].map(([cat, cmds]) => {
      const info = CATEGORY_INFO[cat] || { emoji: '📁', label: cat };
      return {
        label: info.label,
        value: cat,
        description: `${cmds.length} command(s)`,
        emoji: info.emoji,
        default: selected === cat,
      };
    }),
  ];

  let blocks;
  /** @type {import('../../core/types').ButtonInput[] | undefined} */
  let buttons;

  if (selected === 'home' || !categories.has(selected)) {
    blocks = [
      {
        text: [
          // `## ⚡ ${botName} Help Menu`,
          // `Hey <@${user.id}>! 👋`,
          // '',
          // `Your all-in-one Discord bot — fast, clean, and modular.`,
        ].join('\n'),
        // thumbnail: botAvatar,
      },
      '---',
      `🌐 **Prefix:** \`/\`   •   📦 **Commands:** \`${client.commands.size}\`   •   🗂️ **Categories:** \`${categories.size}\``,
    ];
  } else {
    const info = CATEGORY_INFO[selected] || { emoji: '📁', label: selected, desc: 'Category commands' };
    const cmds = categories.get(selected);
    const totalPages = Math.max(1, Math.ceil(cmds.length / PAGE_SIZE));
    const safePage = Math.min(Math.max(0, page), totalPages - 1);
    const pageCmds = cmds.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

    const cmdList = pageCmds
      .map((cmd) => {
        const opts = cmd.data.options || [];
        const optTags = opts
          .map((o) => (o.required ? `\`<${o.name}>\`` : `\`[${o.name}]\``))
          .join(' ');
        const header = optTags ? `▸ **\`/${cmd.data.name}\`** ${optTags}` : `▸ **\`/${cmd.data.name}\`**`;
        return `${header}\n  ${cmd.data.description}`;
      })
      .join('\n\n');

    const pageTag = totalPages > 1 ? `  •  Page \`${safePage + 1}/${totalPages}\`` : '';
    blocks = [
      `## ${info.emoji} ${info.label} Commands\n> ${info.desc}  •  **${cmds.length} Command(s)**${pageTag}`,
      '---',
      cmdList,
      '---',
    ];

    if (totalPages > 1) {
      buttons = [
        {
          id: `help:prev:${user.id}:${selected}:${safePage - 1}`,
          label: 'Prev',
          emoji: '◀️',
          style: 'secondary',
          disabled: safePage <= 0,
        },
        {
          id: `help:pageinfo:${user.id}`,
          label: `Page ${safePage + 1} / ${totalPages}`,
          style: 'secondary',
          disabled: true,
        },
        {
          id: `help:next:${user.id}:${selected}:${safePage + 1}`,
          label: 'Next',
          emoji: '▶️',
          style: 'secondary',
          disabled: safePage >= totalPages - 1,
        },
      ];
    }
  }

  return {
    color: '#6366F1',
    image: selected === 'home' ? generateHelpBanner() : undefined,
    blocks,
    dropdown: {
      id: `help:category:${user.id}`,
      placeholder: 'Choose a category...',
      options,
    },
    buttons,
  };
}

module.exports = defineCommand({
  name: 'help',
  description: 'View all bot commands and categories.',
  cooldown: 3,

  async run(bot) {
    await bot.interaction.deferReply();
    await bot.edit({ container: buildHelpUI(bot.client, bot.user, 'home', 0) });
  },

  async onAction(bot) {
    if (bot.ownerId && bot.user.id !== bot.ownerId) {
      return bot.sendText({
        text: 'This menu belongs to someone else. Run `/help` to open your own!',
        secret: true,
      });
    }

    if (bot.action === 'category') {
      const selected = bot.value || 'home';
      await bot.interaction.deferUpdate();
      return bot.edit({ container: buildHelpUI(bot.client, bot.user, selected, 0) });
    }

    if (bot.action === 'prev' || bot.action === 'next') {
      const [, , , selected, pageStr] = bot.interaction.customId.split(':');
      const page = Number(pageStr) || 0;
      await bot.interaction.deferUpdate();
      return bot.edit({ container: buildHelpUI(bot.client, bot.user, selected || 'home', page) });
    }
  },
});

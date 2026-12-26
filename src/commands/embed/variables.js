const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { formatReply } = require('../../core/ui.js');

const PAGES = {
  embed: {
    label: 'Embeds & General',
    emoji: '🧩',
    color: '#818CF8',
    title: '## 🧩 Variables — Embeds & General',
    subtitle: 'Use these placeholders inside titles, descriptions, authors, footers, or image URLs.',
    body: [
      '**👤 User Variables**',
      '> ├─ `{user}` — Mentions the user (`@User`)',
      '> ├─ `{user.name}` — Username',
      '> ├─ `{user.display}` — Display name',
      '> ├─ `{user.id}` — User ID',
      '> ╰─ `{user.avatar}` — User avatar URL *(great for icon/thumbnail)*',
      '',
      '**🌐 Server & Channel**',
      '> ├─ `{server}` — Server name',
      '> ├─ `{server.id}` — Server ID',
      '> ├─ `{server.members}` — Total member count',
      '> ├─ `{server.icon}` — Server icon URL',
      '> ├─ `{channel}` — Channel mention (`#general`)',
      '> ╰─ `{channel.name}` — Channel name',
    ].join('\n'),
  },
  invites: {
    label: 'Invites',
    emoji: '📨',
    color: '#38BDF8',
    title: '## 📨 Variables — Invite Tracker',
    subtitle: 'Dynamic placeholders for invite attribution, join stats, and welcome messages.',
    body: [
      '**📨 Inviter Stats**',
      '> ├─ `{inviter}` — Mentions the inviter',
      '> ├─ `{inviter.tag}` / `{inviter.name}` — Inviter name',
      '> ├─ `{inviter.invites}` — Total valid invites',
      '> ├─ `{inviter.regular}` — Regular joins',
      '> ├─ `{inviter.bonus}` — Bonus invites added',
      '> ├─ `{inviter.leaves}` — Members who left',
      '> ├─ `{inviter.fake}` — Flagged fake accounts',
      '> ╰─ `{invite.code}` — Invite code used to join',
      '',
      '**👤 Joining Member**',
      '> ├─ `{user}` / `{user.tag}` / `{user.name}` / `{user.id}`',
      '> ╰─ `{member.count}` — Server member count',
    ].join('\n'),
  },
  messages: {
    label: 'Messages & Other',
    emoji: '💬',
    color: '#10B981',
    title: '## 💬 Variables — Messages & Formatting',
    subtitle: 'Placeholders for formatting, timestamps, and embedding saved templates.',
    body: [
      '**⏱️ Date & Formatting**',
      '> ├─ `{date}` — Current date',
      '> ├─ `{time}` — Current time',
      '> ├─ `\\n` — Line break (new line)',
      '> ╰─ `{embed:name}` — Insert a saved embed by name inside `/send`',
      '',
      '**💡 Quick Tip**',
      '> Combine text + embeds using `/send message: Welcome {user}! {embed:wlcm}`',
    ].join('\n'),
  },
};

function buildVariablesPayload(user, tab = 'embed') {
  const keys = Object.keys(PAGES);
  const activeKey = PAGES[tab] ? tab : 'embed';
  const page = PAGES[activeKey];
  const idx = keys.indexOf(activeKey);

  return formatReply({
    container: {
      color: page.color,
      blocks: [page.title, `> ${page.subtitle}`, '---', page.body],
      buttons: keys.map((k) => ({
        id: `variables:tab:${user.id}:${k}`,
        label: PAGES[k].label,
        emoji: PAGES[k].emoji,
        style: k === activeKey ? 'blue' : 'gray',
        disabled: k === activeKey,
      })),
      footer: `Page ${idx + 1}/${keys.length} • ${page.label} • Requested by ${user.username}`,
    },
  });
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('variables')
    .setDescription('View all supported variables across Embeds, Invites & Messages.'),
  category: 'embed',
  cooldown: 3,

  async execute(client, interaction) {
    return interaction.reply(
      /** @type {import('discord.js').InteractionReplyOptions} */ (buildVariablesPayload(interaction.user, 'embed'))
    );
  },

  async handleAction(client, interaction) {
    if (!interaction.isButton()) return;
    const [, action, ownerId, tab] = interaction.customId.split(':');
    if (action !== 'tab') return;
    if (ownerId && interaction.user.id !== ownerId) {
      return interaction.reply({ content: 'Only the command user can switch tabs.', flags: MessageFlags.Ephemeral });
    }
    return interaction.update(
      /** @type {import('discord.js').InteractionUpdateOptions} */ (buildVariablesPayload(interaction.user, tab))
    );
  },
};

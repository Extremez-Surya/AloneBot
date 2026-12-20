const { defineCommand } = require('../../core/defineCommand.js');

module.exports = defineCommand({
  name: 'variables',
  description: 'View all supported variables you can use inside custom embeds.',
  cooldown: 3,

  async run(bot) {
    await bot.sendContainer({
      color: '#818CF8',
      blocks: [
        '## 🧩 Embed Variables\n> Use these placeholders in titles, descriptions, authors, footers, or image URLs.',
        '---',
        [
          '**👤 User Variables**',
          '> ├─ `{user}` — Mentions the user (`@User`)',
          '> ├─ `{user.name}` — Username (`vinay`)',
          '> ├─ `{user.display}` — Display name',
          '> ├─ `{user.id}` — User ID',
          '> ╰─ `{user.avatar}` — User avatar URL *(great for icon/thumbnail)*',
        ].join('\n'),
        '---',
        [
          '**🌐 Server & Channel**',
          '> ├─ `{server}` — Server name',
          '> ├─ `{server.id}` — Server ID',
          '> ├─ `{server.members}` — Total member count',
          '> ├─ `{server.icon}` — Server icon URL',
          '> ├─ `{channel}` — Channel mention (`#general`)',
          '> ╰─ `{channel.name}` — Channel name',
        ].join('\n'),
        '---',
        [
          '**⏱️ Date & Formatting**',
          '> ├─ `{date}` — Current date',
          '> ├─ `{time}` — Current time',
          '> ╰─ `\\n` — Line break (new line)',
        ].join('\n'),
      ],
      footer: `Requested by ${bot.user.username}`,
    });
  },
});

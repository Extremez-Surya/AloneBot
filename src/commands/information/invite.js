const { OAuth2Scopes, PermissionFlagsBits } = require('discord.js');
const { defineCommand } = require('../../core/defineCommand.js');
const { generateInviteBanner } = require('../../core/banner.js');

module.exports = defineCommand({
  name: 'invite',
  description: 'Get the invite link to add this bot to your server.',
  cooldown: 5,

  async run(bot) {
    await bot.interaction.deferReply();

    const client = bot.client;
    const botName = client.user?.username || 'Alone';
    const totalUsers = client.guilds.cache.reduce((acc, g) => acc + (g.memberCount || 0), 0);
    const categories = new Set([...client.commands.values()].map((c) => c.category || 'general'));

    const adminInviteUrl = client.generateInvite({
      scopes: [OAuth2Scopes.Bot, OAuth2Scopes.ApplicationsCommands],
      permissions: [PermissionFlagsBits.Administrator],
    });

    const basicInviteUrl = client.generateInvite({
      scopes: [OAuth2Scopes.Bot, OAuth2Scopes.ApplicationsCommands],
      permissions: [
        PermissionFlagsBits.ViewChannel,
        PermissionFlagsBits.SendMessages,
        PermissionFlagsBits.EmbedLinks,
        PermissionFlagsBits.AttachFiles,
        PermissionFlagsBits.ReadMessageHistory,
        PermissionFlagsBits.ManageMessages,
        PermissionFlagsBits.ModerateMembers,
        PermissionFlagsBits.KickMembers,
        PermissionFlagsBits.BanMembers,
      ],
    });

    await bot.edit({
      container: {
        color: '#8B5CF6',
        image: generateInviteBanner(botName),
        blocks: [
          {
            text: [
              `## 🔗 Invite ${botName}`,
              // `> Bring **${botName}** to your Discord server with instant slash command setup.`,
            ].join('\n'),
            // thumbnail: client.user?.displayAvatarURL?.({ size: 512 }) || undefined,
          },
          // '---',
          // [
          //   '**Highlights**',
          //   `> ├─ **${client.commands.size} Slash Commands** across **${categories.size} Categories**`,
          //   `> ├─ **Modern Components V2 UI** with interactive panels`,
          //   `> ╰─ **Active Reach:** \`${client.guilds.cache.size}\` server(s) • \`${totalUsers.toLocaleString()}\` user(s)`,
          // ].join('\n'),
        ],
        footer: `Powered by AstrixCode • Requested by ${bot.user.username}`,
        buttons: [
          {
            label: 'Add to Server (Admin)',
            url: adminInviteUrl,
            emoji: '⚡',
          },
          {
            label: 'Add (Basic Perms)',
            url: basicInviteUrl,
            emoji: '🛡️',
          },
          {
            label: 'Support',
            url: "https://discord.gg/b2DA8duffS",
            emoji: '📖',
          }
        ],
      },
    });
  },
});

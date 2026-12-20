const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { ChannelType, version: djsVersion, OAuth2Scopes, PermissionFlagsBits } = require('discord.js');
const teamMembers = require('../../team.json');
const { defineCommand } = require('../../core/defineCommand.js');
const { generateBotInfoBanner, generateLismoBanner } = require('../../core/banner.js');

function getCodeMetrics() {
  let files = 0;
  let lines = 0;
  const root = path.join(process.cwd(), 'src');

  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.js')) {
        files++;
        lines += fs.readFileSync(full, 'utf8').split('\n').length;
      }
    }
  }

  if (fs.existsSync(root)) walk(root);
  return { files, lines };
}

function getCpuPercent() {
  const cpus = os.cpus();
  if (!cpus.length) return '0.0';
  let idle = 0;
  let total = 0;
  for (const cpu of cpus) {
    for (const type of Object.keys(cpu.times)) {
      total += cpu.times[type];
    }
    idle += cpu.times.idle;
  }
  const activePct = total > 0 ? ((total - idle) / total) * 100 : 0;
  return activePct.toFixed(1);
}

const TEAM_PAGE_SIZE = 6;
const LISMO_LOGO = path.join(process.cwd(), 'assets', 'lismo-logo.png');

/**
 * @returns {Promise<import('../../core/types').ContainerV2Input>}
 */
async function buildBotInfoUI(client, requester, tab = 'stats', page = 0) {
  const botName = client.user?.username || 'Alone';
  const startedTs = Math.floor((Date.now() - (client.uptime || 0)) / 1000);
  const createdTs = client.user?.createdTimestamp ? Math.floor(client.user.createdTimestamp / 1000) : null;

  const inviteUrl =
    client.isReady?.() && typeof client.generateInvite === 'function' && client.user?.id
      ? client.generateInvite({
          scopes: [OAuth2Scopes.Bot, OAuth2Scopes.ApplicationsCommands],
          permissions: [PermissionFlagsBits.Administrator],
        })
      : null;

  let blocks;
  let teamTotalPages = 1;
  let teamSafePage = 0;

  if (tab === 'team') {
    const validEntries = (Array.isArray(teamMembers) ? teamMembers : []).filter(
      (m) => m && typeof m.userId === 'string' && m.userId.trim().length > 0
    );

    teamTotalPages = Math.max(1, Math.ceil(validEntries.length / TEAM_PAGE_SIZE));
    teamSafePage = Math.min(Math.max(0, page), teamTotalPages - 1);
    const pageEntries = validEntries.slice(
      teamSafePage * TEAM_PAGE_SIZE,
      (teamSafePage + 1) * TEAM_PAGE_SIZE
    );

    const fetched = await Promise.all(
      pageEntries.map(async (entry) => {
        const user = await client.users.fetch(entry.userId.trim()).catch(() => null);
        return { entry, user };
      })
    );

    const memberBlocks = fetched.map(({ entry, user }) => {
      if (!user) {
        return `**${entry.role || 'Team Member'}**\n╰─ \`${entry.userId}\` *(Could not fetch user)*`;
      }

      const displayName = user.globalName || user.username;
      const pfp = user.displayAvatarURL({ size: 256 });

      return {
        text: [
          `### ${displayName}`,
          `> ├─ Role: **${entry.role || 'Team Member'}**`,
          `> ├─ Username: [@${user.username}](https://discord.com/users/${user.id})`,
          `> ╰─ ID: \`${user.id}\``,
        ].join('\n'),
        thumbnail: pfp,
      };
    });

    blocks = [
      {
        text: `### 👥 ${botName} Team Credits\n> The people behind **${botName}** & **AstrixCode**.`,
      },
      '---',
      ...(memberBlocks.length > 0
        ? memberBlocks
        : ['No team members configured yet in `src/team.json`.']),
    ];
  } else if (tab === 'partner') {
    blocks = [
      {
        text: [
          '## 💚 LISMO CLOUD — Official Partner',
          '> *The cloud behind your next big thing.* High-performance Game, Bot & Cloud Hosting.',
        ].join('\n'),
        thumbnail: LISMO_LOGO,
      },
      '---',
      [
        '**⚡ Infrastructure & AI Agent**',
        '> ├─ **Performance:** `99.99%` Uptime • `<20ms` Latency • `1.4s` Deploy',
        '> ├─ **Hardware:** AMD Ryzen, EPYC & Intel Core + NVMe *(Never Oversold)*',
        '> ├─ **AI Agent:** One-prompt setup, plugin/modpack installs & crash recovery',
        '> ╰─ **Security:** Always-on DDoS Protection • Automated Backups • 24/7 Human Support',
      ].join('\n'),
      '---',
      [
        '**🌍 10 Global Regions (3 Continents)**',
        '> ├─ **India & Asia:** Mumbai, Delhi, Singapore, Tokyo, Dubai',
        '> ╰─ **EU & Americas:** Frankfurt, Milan, Gravelines, USA East & USA West',
      ].join('\n'),
      '---',
      [
        '**🚀 Hosting Solutions**',
        '> ├─ **Game Hosting:** Minecraft, FiveM, Rust, Palworld, Valheim, ARK & 13+ games',
        '> ├─ **Cloud & Compute:** VPS, RDP, Dedicated Servers & Web Hosting',
        '> ╰─ **Developers:** Discord/Telegram Bot & Database Hosting *(Free Tier Available)*',
      ].join('\n'),
    ];
  } else if (tab === 'links') {
    blocks = [
      {
        text: `### 🔗 Useful Connections\n> Quick links & credits for **${botName}**.`,
      },
      '---',
      [
        '**Get Started**',
        inviteUrl
          ? `╰─ [Invite ${botName} to Server](${inviteUrl})`
          : `╰─ Invite link available once online`,
        '',
        '**Powered By**',
        '╰─ **AstrixCode** — Modular Components V2 Core',
      ].join('\n'),
    ];
  } else {
    const totalUsers = client.guilds.cache.reduce((acc, g) => acc + (g.memberCount || 0), 0);
    const allChannels = client.channels?.cache;
    const totalChannels = allChannels?.size || 0;
    const textCh = allChannels?.filter((c) => c.type === ChannelType.GuildText).size || 0;
    const voiceCh = allChannels?.filter((c) => c.type === ChannelType.GuildVoice).size || 0;

    const memUsedMb = (process.memoryUsage().rss / 1024 / 1024).toFixed(2);
    const totalRamGb = (os.totalmem() / 1024 / 1024 / 1024).toFixed(2);
    const cpuModel = os.cpus()[0]?.model?.trim() || 'Unknown CPU';
    const cpuPct = getCpuPercent();
    const sysUptimeMins = Math.floor(os.uptime() / 60);
    const rawPing = client.ws.ping;
    const pingText = rawPing >= 0 ? `${rawPing}ms` : 'Measuring...';

    const categories = new Set([...client.commands.values()].map((c) => c.category || 'information'));
    const { files, lines } = getCodeMetrics();

    blocks = [
      [
        '**Discord Statistics**',
        `> ├─ Servers: **${client.guilds.cache.size}** • Users: **${totalUsers.toLocaleString()}**`,
        `> ├─ Total Channels: **${totalChannels}** (Text: **${textCh}** • Voice: **${voiceCh}**)`,
        `> ╰─ Client Latency: **${pingText}** • Commands Used: **${(client.commandsUsed || 0).toLocaleString()}**`,
      ].join('\n'),
      '---',
      [
        '**Performance & Engine**',
        `> ├─ Uptime: <t:${startedTs}:R> (System: **${sysUptimeMins} mins**)`,
        `> ├─ Memory: **${memUsedMb} MB / ${totalRamGb} GB** • CPU Load: **${cpuPct}%**`,
        `> ├─ CPU: **${cpuModel}**`,
        `> ╰─ Runtime: Node.js **${process.version}** • Discord.js **v${djsVersion}**`,
      ].join('\n'),
      '---',
      [
        '**Source Code Metrics**',
        `> ├─ Total Code Files: **${files}** • Total Lines: **${lines.toLocaleString()}**`,
        `> ├─ Commands: **${client.commands.size}** • Categories: **${categories.size}**`,
        `> ╰─ Bot Created: ${createdTs ? `<t:${createdTs}:R>` : '**Unknown**'}`,
      ].join('\n'),
    ];
  }

  const mainRow = [
    {
      id: `botinfo:stats:${requester.id}`,
      label: 'Stats',
      style: tab === 'stats' ? 'primary' : 'secondary',
      disabled: tab === 'stats',
    },
    {
      id: `botinfo:team:${requester.id}:0`,
      label: 'Team',
      style: 'secondary',
      disabled: tab === 'team',
    },
    {
      id: `botinfo:links:${requester.id}`,
      label: 'Links',
      style: 'success',
      disabled: tab === 'links',
    },
    {
      id: `botinfo:partner:${requester.id}`,
      label: 'Partner',
      emoji: '🤝',
      style: tab === 'partner' ? 'primary' : 'secondary',
      disabled: tab === 'partner',
    },
    ...(inviteUrl ? [{ label: 'Invite Bot', url: inviteUrl, emoji: '🔗' }] : []),
  ];

  /** @type {import('../../core/types').ButtonInput[][]} */
  const buttonRows = [mainRow];
  if (tab === 'partner') {
    buttonRows.push([
      { label: 'Join Discord', url: 'https://discord.gg/lismocloud', emoji: '💬' },
      { label: 'Visit Website', url: 'https://lismo.cloud/', emoji: '🌐' },
      { label: 'Start for Free', url: 'https://lismo.cloud/free-tier', emoji: '🎁' },
    ]);
  }
  if (tab === 'team' && teamTotalPages > 1) {
    buttonRows.push([
      {
        id: `botinfo:teampage:${requester.id}:${teamSafePage - 1}`,
        label: 'Prev',
        emoji: '◀️',
        style: 'secondary',
        disabled: teamSafePage <= 0,
      },
      {
        id: `botinfo:pageinfo:${requester.id}`,
        label: `Page ${teamSafePage + 1} / ${teamTotalPages}`,
        style: 'secondary',
        disabled: true,
      },
      {
        id: `botinfo:teampage:${requester.id}:${teamSafePage + 1}`,
        label: 'Next',
        emoji: '▶️',
        style: 'secondary',
        disabled: teamSafePage >= teamTotalPages - 1,
      },
    ]);
  }

  return {
    image:
      tab === 'stats'
        ? generateBotInfoBanner(botName)
        : tab === 'partner'
          ? generateLismoBanner()
          : undefined,
    blocks,
    footer: `Requested by ${requester.username}`,
    buttonRows,
  };
}

module.exports = defineCommand({
  name: 'botinfo',
  description: 'View bot stats, team credits, links, and official partner info.',
  cooldown: 5,

  async run(bot) {
    await bot.interaction.deferReply();
    await bot.edit({ container: await buildBotInfoUI(bot.client, bot.user, 'stats') });
  },

  async onAction(bot) {
    if (bot.ownerId && bot.user.id !== bot.ownerId) {
      return bot.sendText({
        text: 'This panel belongs to someone else. Run `/botinfo` to open your own!',
        secret: true,
      });
    }

    const [, rawTab, , pageStr] = bot.interaction.customId.split(':');
    const tab = rawTab === 'teampage' ? 'team' : rawTab || bot.action;
    const page = Number(pageStr) || 0;

    await bot.interaction.deferUpdate();
    await bot.edit({ container: await buildBotInfoUI(bot.client, bot.user, tab, page) });
  },
});

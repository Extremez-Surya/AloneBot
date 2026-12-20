const os = require('node:os');
const { version: djsVersion } = require('discord.js');
const { defineCommand } = require('../../core/defineCommand.js');

function formatDuration(ms) {
  const sec = Math.floor(ms / 1000);
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  return [d && `${d}d`, h && `${h}h`, m && `${m}m`, `${s}s`].filter(Boolean).join(' ');
}

function kv(label, value, color = '1;32') {
  return `\u001b[0;37m${label.padEnd(15)}:\u001b[0m \u001b[${color}m${value}\u001b[0m`;
}

function ansiBox(lines) {
  return ['```ansi', ...lines, '```'].join('\n');
}

/**
 * @returns {import('../../core/types').ContainerV2Input}
 */
function buildNodeUI(client, requester, page = 'cluster') {
  const botName = client.user?.username || 'Alone';
  const botAvatar = client.user?.displayAvatarURL?.({ size: 256 }) || undefined;

  const cpus = os.cpus();
  const cpuModel = (cpus[0]?.model || 'Unknown CPU').replace(/\s+/g, ' ').trim();
  const cpuSpeed = cpus[0]?.speed ? `${cpus[0].speed} MHz` : 'N/A';
  const load = os.loadavg().map((n) => n.toFixed(2)).join(' / ');
  const cpuUsage = process.cpuUsage();

  const mem = process.memoryUsage();
  const toMb = (bytes) => `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  const totalGb = os.totalmem() / 1024 / 1024 / 1024;
  const freeGb = os.freemem() / 1024 / 1024 / 1024;
  const usedGb = totalGb - freeGb;
  const ramPct = Math.round((usedGb / totalGb) * 100);

  const shardId = client.shard?.ids?.[0] ?? 0;
  const shardCount = client.shard?.count ?? 1;
  const rawPing = client.ws.ping;
  const pingText = rawPing >= 0 ? `${rawPing} ms` : 'Measuring...';
  const status = rawPing < 150 ? 'HEALTHY' : rawPing < 300 ? 'DEGRADED' : 'HIGH_LOAD';

  const totalUsers = client.guilds.cache.reduce((acc, g) => acc + (g.memberCount || 0), 0);
  const totalRoles = client.guilds.cache.reduce((acc, g) => acc + (g.roles?.cache?.size || 0), 0);
  const netInterfaces = Object.values(os.networkInterfaces()).flat().filter(Boolean);
  const activeIPv4 = netInterfaces.filter((n) => n.family === 'IPv4' && !n.internal).length;

  let blocks;

  if (page === 'resources') {
    blocks = [
      {
        text: [
          '## `🧠 Node // CPU & Memory`',
          // `> Hardware allocation & live usage for **${botName}**.`,
        ].join('\n'),
        // thumbnail: botAvatar,
      },
      '---',
      [
        '**Processor**',
        ansiBox([
          `\u001b[1;36m$ lscpu --summary\u001b[0m`,
          kv('CPU Model', cpuModel.slice(0, 34), '1;33'),
          kv('Cores / Speed', `${cpus.length} threads @ ${cpuSpeed}`, '1;32'),
          kv('Architecture', `${os.arch()} (${os.endianness()})`, '1;36'),
          kv('Load Avg', load, '1;36'),
          kv('CPU Time (U/S)', `${Math.round(cpuUsage.user / 1000)}ms / ${Math.round(cpuUsage.system / 1000)}ms`, '1;32'),
        ]),
      ].join('\n'),
      '---',
      [
        '**Memory Allocation**',
        ansiBox([
          `\u001b[1;36m$ free -h\u001b[0m`,
          kv('Process RSS', toMb(mem.rss), '1;32'),
          kv('V8 Heap', `${toMb(mem.heapUsed)} / ${toMb(mem.heapTotal)}`, '1;32'),
          kv('External / Buf', `${toMb(mem.external)} / ${toMb(mem.arrayBuffers)}`, '1;36'),
          kv('System RAM', `${usedGb.toFixed(2)} / ${totalGb.toFixed(2)} GB (${ramPct}%)`, '1;33'),
          kv('Free RAM', `${freeGb.toFixed(2)} GB available`, '1;32'),
        ]),
      ].join('\n'),
    ];
  } else if (page === 'runtime') {
    blocks = [
      {
        text: [
          '## `⚙️ Node // Runtime & OS`',
          // `> Host operating system & JavaScript engine versions.`,
        ].join('\n'),
        // thumbnail: botAvatar,
      },
      '---',
      [
        '**Host Environment**',
        ansiBox([
          `\u001b[1;36m$ uname -a\u001b[0m`,
          kv('Hostname', os.hostname(), '1;32'),
          kv('OS Platform', `${os.type()} ${os.release()}`, '1;36'),
          kv('OS Version', os.version().slice(0, 34), '1;36'),
          kv('Host Uptime', formatDuration(os.uptime() * 1000), '1;32'),
          kv('Network', `${netInterfaces.length} adapters (${activeIPv4} IPv4)`, '1;33'),
        ]),
      ].join('\n'),
      '---',
      [
        '**Engine & Process**',
        ansiBox([
          `\u001b[1;36m$ node --versions\u001b[0m`,
          kv('Node.js', process.version, '1;32'),
          kv('V8 / OpenSSL', `v${process.versions.v8} / ${process.versions.openssl}`, '1;36'),
          kv('discord.js', `v${djsVersion} (libuv ${process.versions.uv})`, '1;36'),
          kv('Process PID', `${process.pid} (Parent: ${process.ppid})`, '1;33'),
          kv('Working Dir', process.cwd(), '0;37'),
        ]),
      ].join('\n'),
    ];
  } else {
    blocks = [
      {
        text: [
          '## `🖥️ Node // Cluster & Gateway`',
          // `> Real-time shard status & cache telemetry for **${botName}**.`,
        ].join('\n'),
        // thumbnail: botAvatar,
      },
      '---',
      [
        '**Gateway & Shards**',
        ansiBox([
          `\u001b[1;36m$ systemctl status alone-node\u001b[0m`,
          kv('Node State', `● ${status}`, '1;32'),
          kv('Shard', `#${shardId} / ${shardCount} active`, '1;36'),
          kv('Gateway Ping', pingText, '1;32'),
          kv('Bot Uptime', formatDuration(client.uptime || 0), '1;32'),
          kv('Bot Identity', `${client.user?.tag || botName} (${client.user?.id || 'N/A'})`, '1;36'),
        ]),
      ].join('\n'),
      '---',
      [
        '**Cache & Modules**',
        ansiBox([
          kv('Guilds / Users', `${client.guilds.cache.size} guilds • ${totalUsers.toLocaleString()} users`, '1;36'),
          kv('Channels/Roles', `${client.channels?.cache?.size || 0} channels • ${totalRoles} roles`, '1;36'),
          kv('Emojis Cached', `${client.emojis?.cache?.size || 0} emojis`, '1;33'),
          kv('Loaded Modules', `${client.commands.size} commands • ${client.loaded?.events?.length || 0} events`, '1;32'),
          kv('Runtime Maps', `${client.afk?.size || 0} AFK • ${client.cooldowns?.size || 0} cooldowns`, '1;33'),
        ]),
      ].join('\n'),
    ];
  }

  return {
    color: '#06B6D4',
    blocks,
    footer: `Requested by ${requester.username}`,
    buttons: [
      {
        id: `node:cluster:${requester.id}`,
        label: 'Cluster',
        emoji: '🖥️',
        style: page === 'cluster' ? 'primary' : 'secondary',
        disabled: page === 'cluster',
      },
      {
        id: `node:resources:${requester.id}`,
        label: 'Resources',
        emoji: '🧠',
        style: page === 'resources' ? 'primary' : 'secondary',
        disabled: page === 'resources',
      },
      {
        id: `node:runtime:${requester.id}`,
        label: 'Runtime',
        emoji: '⚙️',
        style: page === 'runtime' ? 'primary' : 'secondary',
        disabled: page === 'runtime',
      },
      {
        id: `node:refresh:${requester.id}:${page}`,
        label: 'Refresh',
        emoji: '🔄',
        style: 'success',
      },
    ],
  };
}

module.exports = defineCommand({
  name: 'node',
  description: 'View live bot node, shard, and host telemetry in terminal style.',
  cooldown: 5,

  async run(bot) {
    await bot.sendContainer(buildNodeUI(bot.client, bot.user, 'cluster'));
  },

  async onAction(bot) {
    if (bot.ownerId && bot.user.id !== bot.ownerId) {
      return bot.sendText({
        text: 'This panel belongs to someone else. Run `/node` to open your own!',
        secret: true,
      });
    }

    const [, action, , currentPage] = bot.interaction.customId.split(':');
    const targetPage = action === 'refresh' ? currentPage || 'cluster' : action || 'cluster';
    await bot.updateContainer(buildNodeUI(bot.client, bot.user, targetPage));
  },
});

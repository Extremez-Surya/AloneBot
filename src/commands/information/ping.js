const { defineCommand } = require('../../core/defineCommand.js');

module.exports = defineCommand({
  name: 'ping',
  description: 'Check bot latency and connection status.',
  cooldown: 3,

  async run(bot) {
    const wsPing = bot.ping;
    const roundtrip = bot.roundtrip;
    const status = wsPing < 150 ? 'OPTIMAL' : wsPing < 300 ? 'MODERATE' : 'HIGH';

    await bot.sendContainer({
      color: '#22C55E',
      title: '`⚡ SYSTEM // PING`',
      divider: true,
      description: [
        '```ansi',
        `\u001b[0;37mWebSocket   :\u001b[0m \u001b[1;32m${wsPing} ms\u001b[0m`,
        `\u001b[0;37mLatency     :\u001b[0m \u001b[1;32m${roundtrip} ms\u001b[0m`,
        `\u001b[0;37mSignal      :\u001b[0m \u001b[1;36m${status}\u001b[0m`,
        '```',
      ].join('\n'),
    });
  },
});

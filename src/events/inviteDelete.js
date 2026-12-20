const { defineEvent } = require('../core/defineEvent.js');

module.exports = defineEvent({
  on: 'inviteDelete',

  async run(bot, invite) {
    const guildId = invite.guild?.id;
    if (!guildId) return;
    bot.inviteCache.get(guildId)?.delete(invite.code);
  },
});

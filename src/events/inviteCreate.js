const { defineEvent } = require('../core/defineEvent.js');

module.exports = defineEvent({
  on: 'inviteCreate',

  async run(bot, invite) {
    const guildId = invite.guild?.id;
    if (!guildId) return;
    if (!bot.inviteCache.has(guildId)) {
      bot.inviteCache.set(guildId, new Map());
    }
    bot.inviteCache.get(guildId).set(invite.code, {
      uses: invite.uses ?? 0,
      inviterId: invite.inviter?.id ?? null,
    });
  },
});

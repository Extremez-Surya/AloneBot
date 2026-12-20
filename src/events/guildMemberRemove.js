const { defineEvent } = require('../core/defineEvent.js');
const inviteDb = require('../core/inviteDb.js');
const { buildInviteMessagePayload } = require('../core/inviteFormatter.js');

module.exports = defineEvent({
  on: 'guildMemberRemove',

  async run(bot, member) {
    const guild = member.guild;
    if (!guild) return;

    const record = inviteDb.getMemberRecord(guild.id, member.id);
    let inviterUser = null;

    if (record?.inviter_id) {
      inviterUser = await bot.users.fetch(record.inviter_id).catch(() => null);
      if (record.is_fake) {
        // Fake invite left; don't double-count as a regular leave
        inviteDb.adjustStats(guild.id, record.inviter_id, { leaves: 0 });
      } else {
        inviteDb.adjustStats(guild.id, record.inviter_id, { leaves: 1 });
      }
    }

    const settings = inviteDb.getSettings(guild.id);
    if (!settings.leave_channel_id) return;

    const channel = guild.channels.cache.get(settings.leave_channel_id);
    if (!channel || !channel.isTextBased()) return;

    const inviterStats = inviterUser ? inviteDb.getStats(guild.id, inviterUser.id) : null;
    const defaultMsg = inviterUser
      ? `**{user.tag}** just left **{server}**. They were invited by **{inviter.tag}** (**{inviter.invites}** invites).`
      : `**{user.tag}** just left **{server}**.`;

    const template = settings.leave_message || defaultMsg;
    const payload = buildInviteMessagePayload(template, guild, {
      user: member.user,
      channel,
      inviter: inviterUser,
      inviterStats,
      inviteCode: record?.invite_code || null,
    });

    if (payload.content || payload.embeds?.length) {
      await channel.send(payload).catch(() => null);
    }
  },
});

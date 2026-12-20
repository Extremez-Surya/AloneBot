const { defineEvent } = require('../core/defineEvent.js');
const inviteDb = require('../core/inviteDb.js');
const { buildInviteMessagePayload } = require('../core/inviteFormatter.js');

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;

module.exports = defineEvent({
  on: 'guildMemberAdd',

  async run(bot, member) {
    const guild = member.guild;
    if (!guild) return;

    let inviterUser = null;
    let inviteCode = null;
    /** @type {'normal' | 'vanity' | 'bot' | 'unknown'} */
    let joinType = 'unknown';
    let isFake = false;

    if (member.user.bot) {
      joinType = 'bot';
      inviteDb.recordMemberJoin(guild.id, member.id, null, null, 'bot', false);
    } else {
      const oldCache = bot.inviteCache.get(guild.id) || new Map();
      try {
        const newInvites = await guild.invites.fetch();
        const newCache = new Map();
        let matched = null;

        for (const [, inv] of newInvites) {
          const prevUses = oldCache.get(inv.code)?.uses ?? 0;
          const curUses = inv.uses ?? 0;
          newCache.set(inv.code, { uses: curUses, inviterId: inv.inviter?.id ?? null });
          if (!matched && curUses > prevUses) {
            matched = inv;
          }
        }
        bot.inviteCache.set(guild.id, newCache);

        if (matched) {
          joinType = 'normal';
          inviteCode = matched.code;
          const inviterId = matched.inviter?.id || oldCache.get(matched.code)?.inviterId || null;

          if (inviterId) {
            inviterUser = matched.inviter || (await bot.users.fetch(inviterId).catch(() => null));
            const accountTooNew = Date.now() - member.user.createdTimestamp < SEVEN_DAYS_MS;
            const selfInvite = inviterId === member.id;
            isFake = accountTooNew || selfInvite;

            const prevRecord = inviteDb.getMemberRecord(guild.id, member.id);
            const isRejoin7d = Boolean(prevRecord && Math.floor(Date.now() / 1000) - prevRecord.joined_at <= 7 * 86400);

            if (isFake) {
              inviteDb.adjustStats(guild.id, inviterId, { fake: 1, rejoins: isRejoin7d ? 1 : 0 });
            } else {
              inviteDb.adjustStats(guild.id, inviterId, { regular: 1, rejoins: isRejoin7d ? 1 : 0 });
            }
          }
          inviteDb.recordMemberJoin(guild.id, member.id, inviterId, inviteCode, 'normal', isFake);
        } else if (guild.vanityURLCode) {
          joinType = 'vanity';
          inviteCode = guild.vanityURLCode;
          inviteDb.recordMemberJoin(guild.id, member.id, null, inviteCode, 'vanity', false);
        } else {
          inviteDb.recordMemberJoin(guild.id, member.id, null, null, 'unknown', false);
        }
      } catch {
        inviteDb.recordMemberJoin(guild.id, member.id, null, null, 'unknown', false);
      }
    }

    const settings = inviteDb.getSettings(guild.id);
    if (!settings.join_channel_id) return;

    const channel = guild.channels.cache.get(settings.join_channel_id);
    if (!channel || !channel.isTextBased()) return;

    const inviterStats = inviterUser ? inviteDb.getStats(guild.id, inviterUser.id) : null;
    const defaultMsg = inviterUser
      ? `Welcome {user} to **{server}**! Invited by **{inviter.tag}** (**{inviter.invites}** invites).`
      : joinType === 'vanity'
        ? `Welcome {user} to **{server}**! Joined using the server vanity URL.`
        : joinType === 'bot'
          ? `Welcome {user} (**Bot**) to **{server}**!`
          : `Welcome {user} to **{server}**! *(Could not determine who invited them.)*`;

    const template = settings.join_message || defaultMsg;
    const payload = buildInviteMessagePayload(template, guild, {
      user: member.user,
      channel,
      inviter: inviterUser,
      inviterStats,
      inviteCode,
    });

    if (payload.content || payload.embeds?.length) {
      await channel.send(payload).catch(() => null);
    }
  },
});

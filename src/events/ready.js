const { ActivityType } = require('discord.js');
const { defineEvent } = require('../core/defineEvent.js');
const {
  generateHelpBanner,
  generateInviteBanner,
  generateBotInfoBanner,
  generateLismoBanner,
  generateTosBanner,
  generateVoteBanner,
  generateFaqBanner,
} = require('../core/banner.js');
const { startGiveawayTicker } = require('../core/giveawayManager.js');

function updateBotPresence(bot) {
  const guilds = bot.guilds.cache.size;
  const users = bot.guilds.cache.reduce((acc, g) => acc + (g.memberCount || 0), 0);

  bot.user.setPresence({
    status: 'dnd',
    activities: [
      {
        name: `Serving ${guilds} Guilds | ${users.toLocaleString()} Users`,
        type: ActivityType.Custom,
      },
    ],
  });
}

// Jab bot Discord se connect ho jata hai tab yeh ek baar chalta hai
module.exports = defineEvent({
  on: 'ready',
  once: true,

  async run(bot) {
    generateHelpBanner();
    generateInviteBanner(bot.user.username);
    generateBotInfoBanner(bot.user.username);
    generateLismoBanner();
    generateTosBanner(bot.user.username);
    generateVoteBanner(bot.user.username);
    generateFaqBanner(bot.user.username);
    updateBotPresence(bot);
    setInterval(() => updateBotPresence(bot), 5 * 60 * 1000);

    await bot.syncCommands();
    startGiveawayTicker(bot);

    // Cache guild invites for invite tracking
    for (const [, guild] of bot.guilds.cache) {
      try {
        const invites = await guild.invites.fetch();
        const map = new Map();
        for (const [, inv] of invites) {
          map.set(inv.code, { uses: inv.uses ?? 0, inviterId: inv.inviter?.id ?? null });
        }
        bot.inviteCache.set(guild.id, map);
      } catch {
        // Bot may lack ManageGuild in some servers; ignore silently
      }
    }

    bot.logger.success('Online', `${bot.user.tag} is live on Discord!`);
  },
});

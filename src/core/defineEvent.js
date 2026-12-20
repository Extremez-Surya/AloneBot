const { Events } = require('discord.js');

const EVENT_ALIASES = {
  ready: Events.ClientReady,
  interaction: Events.InteractionCreate,
  message: Events.MessageCreate,
  messageDelete: Events.MessageDelete,
  memberJoin: Events.GuildMemberAdd,
  memberLeave: Events.GuildMemberRemove,
};

/**
 * Define a Discord event with simple names like 'ready', 'interaction', 'memberJoin'.
 * @param {{ on: keyof typeof EVENT_ALIASES | string, once?: boolean, run: (bot: import('./BotClient').BotClient, ...args: any[]) => any }} config
 */
function defineEvent(config) {
  const eventName = EVENT_ALIASES[config.on] || config.on;
  return {
    name: eventName,
    once: Boolean(config.once),
    execute: config.run,
  };
}

module.exports = { defineEvent };

const { defineEvent } = require('../core/defineEvent.js');
const { runSlashCommand } = require('../core/runner.js');

// Jab koi user slash command chalata hai tab yeh chalta hai
module.exports = defineEvent({
  on: 'interaction',

  async run(bot, interaction) {
    await runSlashCommand(bot, interaction);
  },
});

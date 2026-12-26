const { Client, Collection, GatewayIntentBits, version } = require('discord.js');
const config = require('../config.json');
const logger = require('./logger.js');
const { loadEvents, loadCommands } = require('./loader.js');
const { initMusic } = require('./musicManager.js');

class BotClient extends Client {
  constructor(options = {}) {
    super({
      intents: [
        GatewayIntentBits.Guilds,
        GatewayIntentBits.GuildMembers,
        GatewayIntentBits.GuildInvites,
        GatewayIntentBits.GuildVoiceStates,
        GatewayIntentBits.GuildMessages,
        GatewayIntentBits.MessageContent,
      ],
      failIfNotExists: false,
      ...options,
    });

    this.commands = new Collection();
    this.cooldowns = new Collection();
    this.commandsUsed = 0;
    this.afk = new Map();
    this.afkPending = new Map();
    this.snipes = new Map();
    this.voteSkips = new Map();
    this.music = null;
    /** @type {Map<string, Map<string, { uses: number, inviterId: string | null }>>} */
    this.inviteCache = new Map();
    this.loaded = {
      events: [],
      commands: [],
      failed: [],
    };
    /** @type {import('./types').BotConfig} */
    this.config = config;
    this.logger = logger;
  }

  async syncCommands() {
    if (!this.application) return;
    try {
      const payload = this.commands.map((cmd) => cmd.data.toJSON());
      await this.application.commands.set(payload);
      this.logger.success('SlashSync', `Registered ${payload.length} command(s)`);
    } catch (err) {
      this.logger.error('SlashSync', err.message);
    }
  }

  async reloadCommands() {
    this.loaded.failed = this.loaded.failed.filter((f) => f.type !== 'command');
    await loadCommands(this);
    await this.syncCommands();
    return this.loaded;
  }

  async start() {
    process.on('uncaughtException', (err) => this.logger.error('Error', err.stack || err.message));
    process.on('unhandledRejection', (err) => {
      const msg = err instanceof Error ? err.message : String(err);
      if (/session not found|player not found/i.test(msg)) {
        this.logger.warn('Lavalink', `Stale session dropped by node (${msg}) — ignoring ghost update.`);
        return;
      }
      this.logger.error('Error', err instanceof Error ? err.stack || err.message : String(err));
    });

    this.logger.banner('ALONE BOT', 'MODULAR CORE // V2');
    this.logger.info('System', `discord.js v${version} • Node ${process.versions.node}`);
    await loadEvents(this);
    await loadCommands(this);
    this.logger.success(
      'Loaded',
      `${this.loaded.events.length} event(s), ${this.loaded.commands.length} command(s), ${this.loaded.failed.length} failed`
    );
    initMusic(this);
    await this.login(this.config.clientToken);
  }
}

module.exports = { BotClient };

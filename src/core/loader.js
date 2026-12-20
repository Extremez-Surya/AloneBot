const fs = require('node:fs/promises');
const path = require('node:path');
const logger = require('./logger.js');

async function getJsFiles(dirPath) {
  const entries = await fs.readdir(dirPath, { recursive: true, withFileTypes: true }).catch(() => []);
  return entries
    .filter((entry) => entry.isFile() && entry.name.endsWith('.js'))
    .map((entry) => path.join(entry.parentPath || entry.path, entry.name));
}

async function loadEvents(client) {
  const eventsDir = path.join(process.cwd(), 'src', 'events');
  const files = await getJsFiles(eventsDir);

  client.removeAllListeners();
  client.loaded.events = [];

  for (const file of files) {
    try {
      delete require.cache[require.resolve(file)];
      const event = require(file);

      if (!event.name || typeof event.execute !== 'function') {
        const reason = 'Missing "name" or "execute"';
        client.loaded.failed.push({ type: 'event', file: path.basename(file), reason });
        logger.warn(path.basename(file), reason);
        continue;
      }

      const runner = (...args) => event.execute(client, ...args);
      if (event.once) client.once(event.name, runner);
      else client.on(event.name, runner);

      client.loaded.events.push(event.name);
    } catch (err) {
      client.loaded.failed.push({ type: 'event', file: path.basename(file), reason: err.message });
      logger.error(path.basename(file), err.message);
    }
  }
}

async function loadCommands(client) {
  const commandsDir = path.join(process.cwd(), 'src', 'commands');
  const files = await getJsFiles(commandsDir);

  client.commands.clear();
  client.loaded.commands = [];

  for (const file of files) {
    try {
      delete require.cache[require.resolve(file)];
      const command = require(file);

      if (!command.data?.name || typeof command.execute !== 'function') {
        const reason = 'Missing "data" or "execute"';
        client.loaded.failed.push({ type: 'command', file: path.basename(file), reason });
        logger.warn(path.basename(file), reason);
        continue;
      }

      const relative = path.relative(commandsDir, file);
      const folder = path.dirname(relative);
      command.category ??= folder === '.' ? 'general' : folder.split(path.sep)[0];

      client.commands.set(command.data.name, command);
      client.loaded.commands.push({ name: command.data.name, category: command.category });
    } catch (err) {
      client.loaded.failed.push({ type: 'command', file: path.basename(file), reason: err.message });
      logger.error(path.basename(file), err.message);
    }
  }
}

module.exports = { loadEvents, loadCommands };

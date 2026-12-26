const { Collection, EmbedBuilder, MessageFlags } = require('discord.js');
const premiumDb = require('./premiumDb.js');
const musicDb = require('./musicDb.js');

async function safeErrorReply(interaction, description) {
  const embed = new EmbedBuilder().setColor('Red').setDescription(description);
  const payload = { embeds: [embed], flags: MessageFlags.Ephemeral };

  if (interaction.replied || interaction.deferred) {
    return interaction.followUp(payload).catch(() => {});
  }
  return interaction.reply(payload).catch(() => {});
}

function checkCooldown(client, command, userId) {
  const seconds = command.cooldown ?? 0;
  if (seconds <= 0) return 0;

  if (!client.cooldowns.has(command.data.name)) {
    client.cooldowns.set(command.data.name, new Collection());
  }

  const timestamps = client.cooldowns.get(command.data.name);
  const now = Date.now();
  const expiresAt = timestamps.get(userId);

  if (expiresAt && now < expiresAt) {
    return Math.ceil((expiresAt - now) / 1000);
  }

  timestamps.set(userId, now + seconds * 1000);
  setTimeout(() => timestamps.delete(userId), seconds * 1000);
  return 0;
}

async function runSlashCommand(client, interaction) {
  if (!interaction.guild) return;

  // Handle Buttons, Dropdowns, Overflow Menu Items (type 26) & Modals (customId format: "commandName:action:ownerId")
  if (
    interaction.isButton() ||
    interaction.isAnySelectMenu() ||
    interaction.isModalSubmit() ||
    interaction.componentType === 26
  ) {
    const [cmdName] = interaction.customId.split(':');
    const command =
      client.commands.get(cmdName) ||
      (cmdName === 'giveaway_start' || cmdName === 'gw_start' ? client.commands.get('gw') : null);
    if (!command?.handleAction) return;

    try {
      await command.handleAction(client, interaction);
    } catch (err) {
      if (err?.code === 10008 || err?.code === 10062) return;
      client.logger.error(`Action:${cmdName}`, err.stack || err.message);
      await safeErrorReply(interaction, 'Something went wrong while running this action.');
    }
    return;
  }

  if (interaction.isAutocomplete()) {
    const command = client.commands.get(interaction.commandName);
    if (command?.autocomplete) {
      await command.autocomplete(client, interaction).catch((err) => {
        if (err?.code === 10062) return;
        client.logger.error('Autocomplete', err.message);
      });
    }
    return;
  }

  if (!interaction.isChatInputCommand()) return;

  const command = client.commands.get(interaction.commandName);
  if (!command) return;

  // Enforce optional /music config channel restriction (music commands only, admins/config bypassed)
  if (command.category === 'music' && !['dj', 'skins'].includes(command.data.name)) {
    const isMusicConfigChannel =
      command.data.name === 'music' &&
      interaction.options.getSubcommandGroup(false) === 'config' &&
      interaction.options.getSubcommand(false) === 'channel';
    if (!isMusicConfigChannel) {
      const ms = musicDb.getSettings(interaction.guildId);
      const djThreadId = ms.dj_panel_ids?.threadId || null;
      const allowed = new Set(
        [ms.music_channel_id, ms.request_channel_id, djThreadId].filter(Boolean)
      );
      if (ms.music_channel_id && !allowed.has(interaction.channelId)) {
        return safeErrorReply(interaction, `🎵 Use <#${ms.music_channel_id}> for music commands.`);
      }
    }
  }

  if (command.devOnly && !client.config.developerIds?.includes(interaction.user.id)) {
    return safeErrorReply(interaction, 'This command is restricted to bot developers.');
  }

  if (
    command.premiumOnly &&
    !client.config.developerIds?.includes(interaction.user.id) &&
    !premiumDb.hasPremium(interaction.guildId, interaction.user.id)
  ) {
    return safeErrorReply(
      interaction,
      '👑 This command requires **Alone Premium** (User or Server Premium). Use `/premium` to learn more!'
    );
  }

  if (command.userPermissions?.length && !interaction.member.permissions.has(command.userPermissions)) {
    return safeErrorReply(
      interaction,
      `You need \`${command.userPermissions.join(', ')}\` permission(s) to use this command.`
    );
  }

  if (command.botPermissions?.length && !interaction.guild.members.me.permissions.has(command.botPermissions)) {
    return safeErrorReply(
      interaction,
      `I need \`${command.botPermissions.join(', ')}\` permission(s) to run this command.`
    );
  }

  const remaining = checkCooldown(client, command, interaction.user.id);
  if (remaining > 0) {
    return safeErrorReply(interaction, `Please wait **${remaining}s** before using this command again.`);
  }

  try {
    client.commandsUsed = (client.commandsUsed || 0) + 1;
    await command.execute(client, interaction);
  } catch (err) {
    if (err?.code === 10008 || err?.code === 10062) return;
    client.logger.error(`/${command.data.name}`, err.stack || err.message);
    await safeErrorReply(interaction, 'Something went wrong while executing this command.');
  }
}

module.exports = { runSlashCommand };

const { MessageFlags } = require('discord.js');
const { Constants } = require('shoukaku');
const { canControlMusic } = require('./musicManager.js');

/**
 * Validate `client.music`, user voice channel, and optionally an active player + DJ permissions.
 * @param {import('./BotClient').BotClient} client
 * @param {import('discord.js').ChatInputCommandInteraction | import('discord.js').MessageComponentInteraction | import('discord.js').ModalSubmitInteraction} interaction
 * @param {{ requirePlayer?: boolean, requirePlaying?: boolean, requireDJ?: boolean }} [opts]
 */
async function requireMusicContext(client, interaction, opts = {}) {
  const { requirePlayer = true, requirePlaying = false, requireDJ = false } = opts;

  if (!client.music) {
    await interaction.reply({
      content: '🎵 Music engine is offline — configure `lavalink` in `src/config.json` and restart the bot.',
      flags: MessageFlags.Ephemeral,
    });
    return null;
  }

  let hasConnectedNode = [...client.music.shoukaku.nodes.values()].some((n) => n.state === Constants.State.CONNECTED);
  if (!hasConnectedNode) {
    const isConnecting = [...client.music.shoukaku.nodes.values()].some((n) => n.state === Constants.State.CONNECTING);
    if (isConnecting) {
      for (let i = 0; i < 5; i++) {
        await new Promise((r) => setTimeout(r, 400));
        hasConnectedNode = [...client.music.shoukaku.nodes.values()].some((n) => n.state === Constants.State.CONNECTED);
        if (hasConnectedNode) break;
      }
    }
  }
  if (!hasConnectedNode) {
    await interaction.reply({
      content: '⏳ Lavalink audio node is connecting or unavailable right now. Please try again in a few seconds!',
      flags: MessageFlags.Ephemeral,
    });
    return null;
  }

  const member = /** @type {import('discord.js').GuildMember} */ (interaction.member);
  const voiceChannel = member?.voice?.channel;
  if (!voiceChannel) {
    await interaction.reply({
      content: '🔊 Join a voice channel first!',
      flags: MessageFlags.Ephemeral,
    });
    return null;
  }

  let player = client.music.players.get(interaction.guildId);
  const botVoiceId = interaction.guild?.members?.me?.voice?.channelId || null;
  if (player && !botVoiceId) {
    // Stale ghost player left behind after bot was disconnected/kicked from VC
    await player.destroy().catch(() => {});
    client.music.players.delete(interaction.guildId);
    player = undefined;
  }

  if (requirePlayer && !player) {
    await interaction.reply({
      content: '🎵 Nothing is currently playing in this server.',
      flags: MessageFlags.Ephemeral,
    });
    return null;
  }

  if (player && player.voiceId && player.voiceId !== voiceChannel.id) {
    await interaction.reply({
      content: `🔊 You must be in <#${player.voiceId}> to use this command!`,
      flags: MessageFlags.Ephemeral,
    });
    return null;
  }

  if (requirePlaying && !player?.queue?.current) {
    await interaction.reply({
      content: '🎵 No track is currently playing.',
      flags: MessageFlags.Ephemeral,
    });
    return null;
  }

  if (requireDJ && !canControlMusic(member, player, interaction.guildId)) {
    await interaction.reply({
      content: '🎧 You need the **DJ Role** (or `Manage Server`) to control playback.',
      flags: MessageFlags.Ephemeral,
    });
    return null;
  }

  return { music: client.music, player, member, voiceChannel };
}

module.exports = { requireMusicContext };

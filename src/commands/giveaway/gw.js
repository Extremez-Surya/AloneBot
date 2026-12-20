const {
  SlashCommandBuilder,
  ChannelType,
  PermissionFlagsBits,
  MessageFlags,
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
} = require('discord.js');
const { formatReply } = require('../../core/ui.js');
const giveawayDb = require('../../core/giveawayDb.js');
const {
  parseDuration,
  pickWinners,
  buildGiveawayMessage,
  buildGiveawayLinkRow,
  endGiveaway,
  autocompleteGiveaways,
} = require('../../core/giveawayManager.js');

const PARTICIPANTS_PAGE_SIZE = 20;

function buildParticipantsPayload(giveaway, entries, page = 0) {
  const totalPages = Math.max(1, Math.ceil(entries.length / PARTICIPANTS_PAGE_SIZE));
  const safePage = Math.max(0, Math.min(page, totalPages - 1));
  const slice = entries.slice(safePage * PARTICIPANTS_PAGE_SIZE, (safePage + 1) * PARTICIPANTS_PAGE_SIZE);

  const listText =
    slice.length > 0
      ? slice.map((id, idx) => `\`${safePage * PARTICIPANTS_PAGE_SIZE + idx + 1}.\` <@${id}>`).join('\n')
      : 'No one has entered this giveaway yet.';

  const embed = new EmbedBuilder()
    .setColor('#5865F2')
    .setTitle(`👥 Participants — ${giveaway.prize}`)
    .setDescription(listText)
    .setFooter({ text: `Total: ${entries.length} • Page ${safePage + 1}/${totalPages}` });

  /** @type {ActionRowBuilder<ButtonBuilder>[]} */
  const components = [];
  if (totalPages > 1) {
    /** @type {ActionRowBuilder<ButtonBuilder>} */
    const row = new ActionRowBuilder();
    row.addComponents(
      new ButtonBuilder()
        .setCustomId(`gw:participants_page:${giveaway.message_id}:${safePage - 1}`)
        .setLabel('Prev')
        .setEmoji('◀️')
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(safePage === 0),
      new ButtonBuilder()
        .setCustomId(`gw:participants_page:${giveaway.message_id}:${safePage + 1}`)
        .setLabel('Next')
        .setEmoji('▶️')
        .setStyle(ButtonStyle.Secondary)
        .setDisabled(safePage >= totalPages - 1)
    );
    components.push(row);
  }

  return { embeds: [embed], components };
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('gw')
    .setDescription('Create and manage interactive server giveaways.')
    .addSubcommand((sub) =>
      sub
        .setName('start')
        .setDescription('Start a new interactive giveaway.')
        .addStringOption((o) => o.setName('prize').setDescription('What are you giving away?').setRequired(true))
        .addStringOption((o) => o.setName('duration').setDescription('Duration (e.g. 30s, 10m, 2h, 1d)').setRequired(true))
        .addIntegerOption((o) => o.setName('winners').setDescription('Number of winners (1-25)').setRequired(true).setMinValue(1).setMaxValue(25))
        .addChannelOption((o) => o.setName('channel').setDescription('Channel (defaults to current)').setRequired(false))
        .addRoleOption((o) => o.setName('required_role').setDescription('Optional required role').setRequired(false))
        .addUserOption((o) => o.setName('host').setDescription('Host (defaults to you)').setRequired(false))
    )
    .addSubcommand((sub) =>
      sub
        .setName('end')
        .setDescription('Instantly end an active giveaway and pick winner(s).')
        .addStringOption((o) => o.setName('message_id').setDescription('Giveaway message ID').setRequired(true).setAutocomplete(true))
    )
    .addSubcommand((sub) =>
      sub
        .setName('reroll')
        .setDescription('Reroll new winner(s) for an ended giveaway.')
        .addStringOption((o) => o.setName('message_id').setDescription('Giveaway message ID').setRequired(true).setAutocomplete(true))
        .addIntegerOption((o) => o.setName('winners').setDescription('Winner count (defaults to original)').setRequired(false).setMinValue(1).setMaxValue(25))
    )
    .addSubcommand((sub) =>
      sub
        .setName('pause')
        .setDescription('Pause the countdown timer of an active giveaway.')
        .addStringOption((o) => o.setName('message_id').setDescription('Giveaway message ID').setRequired(true).setAutocomplete(true))
    )
    .addSubcommand((sub) =>
      sub
        .setName('unpause')
        .setDescription('Resume a paused giveaway.')
        .addStringOption((o) => o.setName('message_id').setDescription('Giveaway message ID').setRequired(true).setAutocomplete(true))
    )
    .addSubcommand((sub) =>
      sub
        .setName('delete')
        .setDescription('Cancel and delete a giveaway completely.')
        .addStringOption((o) => o.setName('message_id').setDescription('Giveaway message ID').setRequired(true).setAutocomplete(true))
    )
    .addSubcommand((sub) => sub.setName('list').setDescription('List all active and paused giveaways in the server.'))
    .addSubcommand((sub) =>
      sub
        .setName('info')
        .setDescription('View detailed stats for a giveaway.')
        .addStringOption((o) => o.setName('message_id').setDescription('Giveaway message ID').setRequired(true).setAutocomplete(true))
    )
    .addSubcommand((sub) =>
      sub
        .setName('edit')
        .setDescription('Edit an active or paused giveaway.')
        .addStringOption((o) => o.setName('message_id').setDescription('Giveaway message ID').setRequired(true).setAutocomplete(true))
        .addStringOption((o) => o.setName('prize').setDescription('New prize name').setRequired(false))
        .addIntegerOption((o) => o.setName('winners').setDescription('New winner count (1-25)').setRequired(false).setMinValue(1).setMaxValue(25))
        .addStringOption((o) => o.setName('add_time').setDescription('Add extra time (e.g. 10m, 1h, 1d)').setRequired(false))
    ),

  category: 'giveaway',
  cooldown: 3,

  async autocomplete(client, interaction) {
    const sub = interaction.options.getSubcommand(false);
    const filter = sub === 'end' || sub === 'pause' ? 'active' : sub === 'reroll' ? 'ended' : sub === 'unpause' ? 'paused' : null;
    return autocompleteGiveaways(interaction, filter);
  },

  /**
   * @param {import('../../core/BotClient').BotClient} client
   * @param {import('discord.js').ChatInputCommandInteraction} interaction
   */
  async execute(client, interaction) {
    const sub = interaction.options.getSubcommand();

    // Public commands: list & info
    if (sub === 'list') {
      const all = giveawayDb.listGuildGiveaways(interaction.guildId).filter((g) => g.status === 'active' || g.status === 'paused');
      const lines =
        all.length > 0
          ? all
              .slice(0, 15)
              .map((g, i) => {
                const count = giveawayDb.getEntryCount(g.message_id);
                const timing = g.status === 'paused' ? '⏸️ **Paused**' : `Ends <t:${Math.floor(g.end_at / 1000)}:R>`;
                return `\`${i + 1}.\` **${g.prize}** — <#${g.channel_id}> • ${timing} • \`${count}\` entries • ID: \`${g.message_id}\``;
              })
              .join('\n')
          : 'No active or paused giveaways in this server. Start one with `/gw start`!';

      return interaction.reply(
        /** @type {import('discord.js').InteractionReplyOptions} */ (
          formatReply({
            container: {
              color: '#F43F5E',
              blocks: [
                {
                  text: `## 🎉 Active & Paused Giveaways (${all.length})\nRunning giveaways in **${interaction.guild.name}**`,
                  thumbnail: interaction.guild.iconURL({ size: 256 }) || undefined,
                },
                '---',
                lines,
              ],
              footer: `Requested by ${interaction.user.username}`,
            },
          })
        )
      );
    }

    if (sub === 'info') {
      const messageId = interaction.options.getString('message_id').trim();
      const g = giveawayDb.getGiveaway(messageId);
      if (!g || g.guild_id !== interaction.guildId) {
        return interaction.reply({ content: 'Giveaway not found in this server.', flags: MessageFlags.Ephemeral });
      }
      const entries = giveawayDb.getEntryCount(messageId);
      const lines = [
        `> ├─ **Prize:** ${g.prize}`,
        `> ├─ **Status:** \`${g.status.toUpperCase()}\``,
        `> ├─ **Host:** <@${g.host_id}>`,
        `> ├─ **Channel:** <#${g.channel_id}>`,
        `> ├─ **Winners:** \`${g.winners_count}\``,
        `> ├─ **Entries:** \`${entries}\``,
        `> ├─ **Required Role:** ${g.required_role_id ? `<@&${g.required_role_id}>` : '`None`'}`,
        `> ╰─ **${g.status === 'ended' ? 'Ended' : 'Ends'}:** <t:${Math.floor(g.end_at / 1000)}:F> (<t:${Math.floor(g.end_at / 1000)}:R>)`,
      ];
      if (g.status === 'ended' && g.winner_ids.length > 0) {
        lines.push('', `🏆 **Winners:** ${g.winner_ids.map((id) => `<@${id}>`).join(', ')}`);
      }
      return interaction.reply(
        /** @type {import('discord.js').InteractionReplyOptions} */ (
          formatReply({
            container: {
              color: '#F43F5E',
              blocks: [`## 🎉 Giveaway Info — \`${g.message_id}\``, '---', lines.join('\n')],
              footer: `Requested by ${interaction.user.username}`,
            },
          })
        )
      );
    }

    // All management subcommands require ManageGuild
    const member = /** @type {import('discord.js').GuildMember} */ (interaction.member);
    if (!member?.permissions?.has(PermissionFlagsBits.ManageGuild)) {
      return interaction.reply({
        content: 'You need `ManageGuild` permission to manage giveaways.',
        flags: MessageFlags.Ephemeral,
      });
    }

    if (sub === 'start') {
      const prize = interaction.options.getString('prize').trim();
      const durationMs = parseDuration(interaction.options.getString('duration'));
      const winnersCount = interaction.options.getInteger('winners');
      const picked = interaction.options.getChannel('channel');
      const reqRole = interaction.options.getRole('required_role');
      const host = interaction.options.getUser('host') || interaction.user;

      if (!durationMs || durationMs < 5000) {
        return interaction.reply({ content: 'Invalid duration! Use e.g. `30s`, `10m`, `2h`, `1d` (min 5s).', flags: MessageFlags.Ephemeral });
      }
      const targetChannel = picked ? interaction.guild?.channels.cache.get(picked.id) : interaction.channel;
      if (
        !targetChannel ||
        !targetChannel.isTextBased() ||
        targetChannel.isDMBased() ||
        (targetChannel.type !== ChannelType.GuildText && targetChannel.type !== ChannelType.GuildAnnouncement)
      ) {
        return interaction.reply({ content: 'Please select a valid text channel.', flags: MessageFlags.Ephemeral });
      }
      const me = interaction.guild?.members.me;
      if (me && !targetChannel.permissionsFor(me)?.has(PermissionFlagsBits.SendMessages)) {
        return interaction.reply({ content: `I don't have permission to send messages in ${targetChannel}.`, flags: MessageFlags.Ephemeral });
      }

      const endAt = Date.now() + durationMs;
      const msg = await targetChannel.send(
        buildGiveawayMessage(
          {
            message_id: 'pending',
            guild_id: interaction.guildId,
            channel_id: targetChannel.id,
            host_id: host.id,
            prize,
            winners_count: winnersCount,
            required_role_id: reqRole ? reqRole.id : null,
            end_at: endAt,
            remaining_ms: null,
            status: 'active',
            winner_ids: [],
            created_at: Math.floor(Date.now() / 1000),
          },
          0
        )
      );

      giveawayDb.createGiveaway({
        message_id: msg.id,
        guild_id: interaction.guildId,
        channel_id: targetChannel.id,
        host_id: host.id,
        prize,
        winners_count: winnersCount,
        required_role_id: reqRole ? reqRole.id : null,
        end_at: endAt,
      });

      return interaction.reply({
        content: `🎉 Giveaway for **${prize}** started in ${targetChannel}! (ID: \`${msg.id}\`)`,
        flags: MessageFlags.Ephemeral,
      });
    }

    const messageId = interaction.options.getString('message_id').trim();
    const giveaway = giveawayDb.getGiveaway(messageId);
    if (!giveaway || giveaway.guild_id !== interaction.guildId) {
      return interaction.reply({ content: 'Giveaway not found in this server.', flags: MessageFlags.Ephemeral });
    }

    if (sub === 'end') {
      if (giveaway.status === 'ended') {
        return interaction.reply({ content: 'This giveaway has already ended!', flags: MessageFlags.Ephemeral });
      }
      const { winners } = await endGiveaway(client, messageId);
      return interaction.reply({
        content:
          winners.length > 0
            ? `✅ Ended **${giveaway.prize}**. Winners: ${winners.map((id) => `<@${id}>`).join(', ')}`
            : `✅ Ended **${giveaway.prize}** (no valid entries).`,
        flags: MessageFlags.Ephemeral,
      });
    }

    if (sub === 'reroll') {
      if (giveaway.status !== 'ended') {
        return interaction.reply({ content: 'Use `/gw end` first before rerolling.', flags: MessageFlags.Ephemeral });
      }
      const entries = giveawayDb.getEntries(messageId);
      if (entries.length === 0) {
        return interaction.reply({ content: 'No entries found for this giveaway.', flags: MessageFlags.Ephemeral });
      }
      const count = interaction.options.getInteger('winners') || giveaway.winners_count;
      const winners = pickWinners(entries, count);
      const updated = giveawayDb.updateGiveaway(messageId, { winner_ids: winners });

      const channel = await client.channels.fetch(giveaway.channel_id).catch(() => null);
      if (channel && channel.isTextBased() && !channel.isDMBased()) {
        const msg = await channel.messages.fetch(messageId).catch(() => null);
        if (msg && updated) await msg.edit(buildGiveawayMessage(updated, entries.length)).catch(() => {});
        await channel
          .send({
            content: `Congrats, ${winners.map((id) => `<@${id}>`).join(', ')}. you have won **${giveaway.prize}**, hosted by <@${giveaway.host_id}> *(rerolled)*.`,
            components: [buildGiveawayLinkRow(giveaway)],
            allowedMentions: { users: winners },
          })
          .catch(() => {});
      }
      return interaction.reply({
        content: `✅ Rerolled **${giveaway.prize}**! New winner(s): ${winners.map((id) => `<@${id}>`).join(', ')}`,
        flags: MessageFlags.Ephemeral,
      });
    }

    if (sub === 'pause') {
      if (giveaway.status !== 'active') {
        return interaction.reply({ content: `This giveaway is already **${giveaway.status}**.`, flags: MessageFlags.Ephemeral });
      }
      const remainingMs = Math.max(1000, giveaway.end_at - Date.now());
      const updated = giveawayDb.updateGiveaway(messageId, { status: 'paused', remaining_ms: remainingMs });
      const count = giveawayDb.getEntryCount(messageId);
      const channel = await client.channels.fetch(giveaway.channel_id).catch(() => null);
      if (channel && channel.isTextBased() && !channel.isDMBased()) {
        const msg = await channel.messages.fetch(messageId).catch(() => null);
        if (msg && updated) await msg.edit(buildGiveawayMessage(updated, count)).catch(() => {});
      }
      return interaction.reply({ content: `⏸️ Paused **${giveaway.prize}** (${Math.ceil(remainingMs / 1000)}s left).`, flags: MessageFlags.Ephemeral });
    }

    if (sub === 'unpause') {
      if (giveaway.status !== 'paused') {
        return interaction.reply({ content: `This giveaway is not paused.`, flags: MessageFlags.Ephemeral });
      }
      const newEndAt = Date.now() + Math.max(5000, giveaway.remaining_ms || 60000);
      const updated = giveawayDb.updateGiveaway(messageId, { status: 'active', end_at: newEndAt, remaining_ms: null });
      const count = giveawayDb.getEntryCount(messageId);
      const channel = await client.channels.fetch(giveaway.channel_id).catch(() => null);
      if (channel && channel.isTextBased() && !channel.isDMBased()) {
        const msg = await channel.messages.fetch(messageId).catch(() => null);
        if (msg && updated) await msg.edit(buildGiveawayMessage(updated, count)).catch(() => {});
      }
      return interaction.reply({ content: `▶️ Resumed **${giveaway.prize}**! Ends <t:${Math.floor(newEndAt / 1000)}:R>.`, flags: MessageFlags.Ephemeral });
    }

    if (sub === 'delete') {
      giveawayDb.deleteGiveaway(messageId);
      const channel = await client.channels.fetch(giveaway.channel_id).catch(() => null);
      if (channel && channel.isTextBased() && !channel.isDMBased()) {
        const msg = await channel.messages.fetch(messageId).catch(() => null);
        if (msg) await msg.delete().catch(() => {});
      }
      return interaction.reply({ content: `🗑️ Deleted giveaway **${giveaway.prize}** (\`${messageId}\`).`, flags: MessageFlags.Ephemeral });
    }

    if (sub === 'edit') {
      if (giveaway.status === 'ended') {
        return interaction.reply({ content: 'Cannot edit an already ended giveaway.', flags: MessageFlags.Ephemeral });
      }
      const newPrize = interaction.options.getString('prize')?.trim();
      const newWinners = interaction.options.getInteger('winners');
      const addTimeRaw = interaction.options.getString('add_time');
      const patch = {};
      if (newPrize) patch.prize = newPrize;
      if (newWinners) patch.winners_count = newWinners;
      if (addTimeRaw) {
        const addMs = parseDuration(addTimeRaw);
        if (!addMs) return interaction.reply({ content: 'Invalid `add_time` format!', flags: MessageFlags.Ephemeral });
        if (giveaway.status === 'paused') patch.remaining_ms = (giveaway.remaining_ms || 0) + addMs;
        else patch.end_at = giveaway.end_at + addMs;
      }
      if (Object.keys(patch).length === 0) {
        return interaction.reply({ content: 'Provide at least one field to edit.', flags: MessageFlags.Ephemeral });
      }
      const updated = giveawayDb.updateGiveaway(messageId, patch);
      const count = giveawayDb.getEntryCount(messageId);
      const channel = await client.channels.fetch(giveaway.channel_id).catch(() => null);
      if (channel && channel.isTextBased() && !channel.isDMBased()) {
        const msg = await channel.messages.fetch(messageId).catch(() => null);
        if (msg && updated) await msg.edit(buildGiveawayMessage(updated, count)).catch(() => {});
      }
      return interaction.reply({ content: `✅ Updated giveaway **${updated?.prize || giveaway.prize}**.`, flags: MessageFlags.Ephemeral });
    }
  },

  async handleAction(client, interaction) {
    if (!interaction.isButton()) return;
    const [, action, arg1, arg2] = interaction.customId.split(':');

    if (action === 'participants') {
      const giveaway = giveawayDb.getGiveaway(interaction.message.id);
      if (!giveaway) return interaction.reply({ content: 'This giveaway no longer exists.', flags: MessageFlags.Ephemeral });
      const entries = giveawayDb.getEntries(giveaway.message_id);
      return interaction.reply({ ...buildParticipantsPayload(giveaway, entries, 0), flags: MessageFlags.Ephemeral });
    }

    if (action === 'participants_page') {
      const giveaway = giveawayDb.getGiveaway(arg1);
      if (!giveaway) return interaction.update({ content: 'This giveaway no longer exists.', embeds: [], components: [] });
      const entries = giveawayDb.getEntries(giveaway.message_id);
      return interaction.update(buildParticipantsPayload(giveaway, entries, Number(arg2) || 0));
    }

    if (action !== 'enter') return;

    const giveaway = giveawayDb.getGiveaway(interaction.message.id);
    if (!giveaway) return interaction.reply({ content: 'This giveaway no longer exists.', flags: MessageFlags.Ephemeral });
    if (giveaway.status === 'ended') return interaction.reply({ content: 'This giveaway has already ended!', flags: MessageFlags.Ephemeral });
    if (giveaway.status === 'paused') return interaction.reply({ content: 'This giveaway is currently paused.', flags: MessageFlags.Ephemeral });

    if (giveaway.required_role_id) {
      const member = await interaction.guild?.members.fetch(interaction.user.id).catch(() => null);
      if (!member?.roles.cache.has(giveaway.required_role_id)) {
        return interaction.reply({ content: `You need <@&${giveaway.required_role_id}> to enter!`, flags: MessageFlags.Ephemeral });
      }
    }

    const result = giveawayDb.toggleEntry(giveaway.message_id, interaction.user.id);
    const count = giveawayDb.getEntryCount(giveaway.message_id);
    await interaction.message.edit(buildGiveawayMessage(giveaway, count)).catch(() => {});

    return interaction.reply({
      content: result === 'added' ? `🎉 You entered **${giveaway.prize}**!` : `👋 You left **${giveaway.prize}**.`,
      flags: MessageFlags.Ephemeral,
    });
  },
};

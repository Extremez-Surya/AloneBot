const {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  ChannelSelectMenuBuilder,
  ChannelType,
  ContainerBuilder,
  MessageFlags,
  PermissionFlagsBits,
  SeparatorBuilder,
  SeparatorSpacingSize,
  SlashCommandBuilder,
  TextDisplayBuilder,
} = require('discord.js');
const musicDb = require('../../core/musicDb.js');
const premiumDb = require('../../core/premiumDb.js');
const { LEO_FILTERS } = require('../../core/musicManager.js');
const { deployDjConsole, syncDjChannel } = require('../../core/djPanel.js');
const { formatMs } = require('../../core/musicCard.js');

function hasDjPremium(client, guildId, userId) {
  return (
    Boolean(client.config?.developerIds?.includes(userId)) ||
    Boolean(premiumDb.getGuildPremium(guildId))
  );
}

function premiumGateReply() {
  return {
    components: [
      new ContainerBuilder()
        .setAccentColor(0xf59e0b)
        .addTextDisplayComponents(
          new TextDisplayBuilder().setContent(
            `### 💎 Server Premium\n` +
              `\`/dj setup\` requires Server Premium.`
          )
        ),
    ],
    flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral,
  };
}

function ensureManageGuild(interaction) {
  if (!interaction.member?.permissions?.has?.(PermissionFlagsBits.ManageGuild)) {
    interaction.reply({
      content: '🔒 You need **Manage Server** permission to configure the DJ Studio.',
      flags: MessageFlags.Ephemeral,
    });
    return false;
  }
  return true;
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('dj')
    .setDescription('Manage your server’s Dedicated Premium DJ Studio.')
    .addSubcommand((s) =>
      s
        .setName('setup')
        .setDescription('Deploy the Dedicated DJ Studio in a channel (Server Premium).')
        .addChannelOption((o) =>
          o
            .setName('channel')
            .setDescription('Optional existing channel (omit for interactive setup panel)')
            .addChannelTypes(ChannelType.GuildText, ChannelType.GuildVoice, ChannelType.GuildStageVoice)
            .setRequired(false)
        )
    )
    .addSubcommand((s) =>
      s
        .setName('role')
        .setDescription('Set or clear the DJ control role for this server.')
        .addRoleOption((o) =>
          o.setName('role').setDescription('Role allowed to control music freely (omit to clear)').setRequired(false)
        )
    )
    .addSubcommand((s) =>
      s.setName('refresh').setDescription('Force re-sync the live DJ Studio display & Pro DJ Deck.')
    )
    .addSubcommand((s) =>
      s.setName('status').setDescription('View your server’s DJ Studio configuration & live status.')
    )
    .addSubcommand((s) =>
      s.setName('disable').setDescription('Disconnect and disable the dedicated DJ Studio channel.')
    ),

  category: 'music',
  cooldown: 2,

  async execute(client, interaction) {
    const sub = interaction.options.getSubcommand();

    if (sub === 'status') {
      const s = musicDb.getSettings(interaction.guildId);
      const isPrem = hasDjPremium(client, interaction.guildId, interaction.user.id);
      const p = client.music?.players?.get(interaction.guildId);
      const qMs = p ? [...(p.queue || [])].reduce((a, t) => a + (t.isStream ? 0 : Number(t.length || 0)), 0) : 0;
      const card = new ContainerBuilder()
        .setAccentColor(isPrem ? 0x22c55e : 0x5865f2)
        .addTextDisplayComponents(
          new TextDisplayBuilder().setContent(
            `### 🎧 DJ Status\n` +
              `\`${isPrem ? 'Premium' : 'Free'}\`  ·  ${s.request_channel_id ? `<#${s.request_channel_id}>` : '`No Channel`'}  ·  ${s.dj_role_id ? `<@&${s.dj_role_id}>` : '`Open`'}\n` +
              `\`24/7 ${s.twenty_four_seven ? 'ON' : 'OFF'}\`  ·  \`Autoplay ${s.autoplay ? 'ON' : 'OFF'}\`  ·  \`Vol ${s.default_volume}%\`  ·  \`Queue ${p?.queue?.size ?? 0}\``
          )
        );
      return interaction.reply({ components: [card], flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral });
    }

    if (!ensureManageGuild(interaction)) return;
    if (!hasDjPremium(client, interaction.guildId, interaction.user.id)) {
      return interaction.reply(premiumGateReply());
    }

    if (sub === 'role') {
      const role = interaction.options.getRole('role');
      musicDb.updateSettings(interaction.guildId, { dj_role_id: role?.id || null });
      return interaction.reply({
        content: role ? `🎧 DJ role set to **${role}**!` : '🎧 DJ role cleared — everyone in VC can control music.',
        flags: MessageFlags.Ephemeral,
      });
    }

    if (sub === 'refresh') {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      const p = client.music?.players?.get(interaction.guildId) || null;
      await syncDjChannel(client, interaction.guildId, p, LEO_FILTERS);
      return interaction.editReply({ content: '🔄 **DJ Studio refreshed & synced live!**' });
    }

    if (sub === 'disable') {
      musicDb.updateSettings(interaction.guildId, {
        request_channel_id: null,
        request_message_id: null,
        dj_panel_ids: { displayId: null, controlsId: null, extrasId: null, threadId: null },
      });
      return interaction.reply({ content: '🔕 Dedicated DJ Studio disabled.', flags: MessageFlags.Ephemeral });
    }

    // sub === 'setup'
    const picked = interaction.options.getChannel('channel');
    if (picked) {
      const ch = interaction.guild?.channels.cache.get(picked.id);
      if (!ch || !ch.isTextBased() || ch.isDMBased()) {
        return interaction.reply({ content: 'Please pick a valid text, voice, or stage channel.', flags: MessageFlags.Ephemeral });
      }
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      await deployDjConsole(ch, interaction.guildId, LEO_FILTERS);
      return interaction.editReply({ content: `✅ Premium **DJ Studio** deployed in ${ch}!` });
    }

    const expiresUnix = Math.floor((Date.now() + 45000) / 1000);
    const curId = musicDb.getSettings(interaction.guildId).request_channel_id;
    const selectRow = new ActionRowBuilder().addComponents(
      new ChannelSelectMenuBuilder()
        .setCustomId(`dj:setup_pick:${interaction.user.id}`)
        .setPlaceholder('Select an existing channel for the DJ Studio...')
        .addChannelTypes(ChannelType.GuildText, ChannelType.GuildVoice, ChannelType.GuildStageVoice)
    );
    const btnRow = new ActionRowBuilder().addComponents(
      new ButtonBuilder().setCustomId(`dj:setup_create:${interaction.user.id}:text`).setEmoji('💬').setLabel('Create Text Channel').setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId(`dj:setup_create:${interaction.user.id}:voice`).setEmoji('🔊').setLabel('Create Voice Channel').setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId(`dj:setup_create:${interaction.user.id}:stage`).setEmoji('🎙️').setLabel('Create Stage Channel').setStyle(ButtonStyle.Secondary),
      new ButtonBuilder().setCustomId(`dj:setup_disable:${interaction.user.id}`).setEmoji('🔕').setLabel('Disable').setStyle(ButtonStyle.Secondary).setDisabled(!curId),
      new ButtonBuilder().setCustomId(`dj:setup_cancel:${interaction.user.id}`).setEmoji('❌').setLabel('Cancel').setStyle(ButtonStyle.Danger)
    );
    const panel = new ContainerBuilder()
      .setAccentColor(0x5865f2)
      .addTextDisplayComponents(
        new TextDisplayBuilder().setContent(
          `### 🎧 DJ Setup\n` +
            `${curId ? `<#${curId}>` : '`Unset`'}  ·  <t:${expiresUnix}:R>`
        )
      )
      .addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small).setDivider(true))
      .addActionRowComponents(selectRow, btnRow);
    return interaction.reply({ components: [panel], flags: MessageFlags.IsComponentsV2 });
  },

  async handleAction(client, interaction) {
    const [, action, ownerId, extra] = interaction.customId.split(':');
    if (ownerId && interaction.user.id !== ownerId) {
      return interaction.reply({ content: '⚠️ Only the user who ran `/dj setup` can use this panel.', flags: MessageFlags.Ephemeral });
    }
    if (!ensureManageGuild(interaction)) return;
    if (!hasDjPremium(client, interaction.guildId, interaction.user.id)) {
      return interaction.reply(premiumGateReply());
    }

    if (action === 'setup_cancel' && interaction.isButton()) {
      return interaction.update({
        components: [new ContainerBuilder().setAccentColor(0x64748b).addTextDisplayComponents(new TextDisplayBuilder().setContent('❌ DJ setup cancelled.'))],
        flags: MessageFlags.IsComponentsV2,
      });
    }

    if (action === 'setup_disable' && interaction.isButton()) {
      musicDb.updateSettings(interaction.guildId, {
        request_channel_id: null,
        request_message_id: null,
        dj_panel_ids: { displayId: null, controlsId: null, extrasId: null, threadId: null },
      });
      return interaction.update({
        components: [new ContainerBuilder().setAccentColor(0x64748b).addTextDisplayComponents(new TextDisplayBuilder().setContent('🔕 Dedicated DJ Studio disabled.'))],
        flags: MessageFlags.IsComponentsV2,
      });
    }

    if (action === 'setup_pick' && interaction.isChannelSelectMenu()) {
      await interaction.deferUpdate();
      const ch = interaction.guild?.channels.cache.get(interaction.values[0]);
      if (!ch || !ch.isTextBased() || ch.isDMBased()) {
        return interaction.editReply({
          components: [new ContainerBuilder().setAccentColor(0xef4444).addTextDisplayComponents(new TextDisplayBuilder().setContent('❌ Invalid channel selected.'))],
          flags: MessageFlags.IsComponentsV2,
        });
      }
      await deployDjConsole(ch, interaction.guildId, LEO_FILTERS);
      return interaction.editReply({
        components: [new ContainerBuilder().setAccentColor(0x22c55e).addTextDisplayComponents(new TextDisplayBuilder().setContent(`✅ Premium **DJ Studio** deployed in ${ch}!`))],
        flags: MessageFlags.IsComponentsV2,
      });
    }

    if (action === 'setup_create' && interaction.isButton()) {
      await interaction.deferUpdate();
      const kind = extra || 'text';
      const chType =
        kind === 'voice'
          ? ChannelType.GuildVoice
          : kind === 'stage'
            ? ChannelType.GuildStageVoice
            : ChannelType.GuildText;
      const name = kind === 'text' ? 'dj-studio' : 'DJ Studio';
      const ch = await interaction.guild.channels
        .create({ name, type: chType, reason: 'AloneBot Premium DJ Studio setup' })
        .catch(() => null);
      if (!ch) {
        return interaction.editReply({
          components: [new ContainerBuilder().setAccentColor(0xef4444).addTextDisplayComponents(new TextDisplayBuilder().setContent('❌ Could not create channel — check my **Manage Channels** permission.'))],
          flags: MessageFlags.IsComponentsV2,
        });
      }
      if (ch.isTextBased?.()) {
        await deployDjConsole(ch, interaction.guildId, LEO_FILTERS);
      } else {
        musicDb.updateSettings(interaction.guildId, { request_channel_id: ch.id, request_message_id: null });
      }
      return interaction.editReply({
        components: [new ContainerBuilder().setAccentColor(0x22c55e).addTextDisplayComponents(new TextDisplayBuilder().setContent(`✅ Created ${ch} and deployed the **Premium DJ Studio**!`))],
        flags: MessageFlags.IsComponentsV2,
      });
    }
  },
};

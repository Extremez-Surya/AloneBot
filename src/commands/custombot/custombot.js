const { SlashCommandBuilder, MessageFlags } = require('discord.js');
const { formatReply } = require('../../core/ui.js');
const { resolveImageInput } = require('../../core/customBotHelper.js');

module.exports = {
  data: new SlashCommandBuilder()
    .setName('custombot')
    .setDescription("Customize the bot's server-only avatar, banner, name & bio (Premium).")
    .addSubcommand((sub) =>
      sub
        .setName('avatar')
        .setDescription("Change or reset the bot's server-only avatar.")
        .addAttachmentOption((o) =>
          o.setName('image').setDescription('Upload a new avatar image (omit both to reset)').setRequired(false)
        )
        .addStringOption((o) =>
          o.setName('url').setDescription('Or paste an image URL (omit both to reset)').setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('banner')
        .setDescription("Change or reset the bot's server-only banner.")
        .addAttachmentOption((o) =>
          o.setName('image').setDescription('Upload a new banner image (omit both to reset)').setRequired(false)
        )
        .addStringOption((o) =>
          o.setName('url').setDescription('Or paste a banner image URL (omit both to reset)').setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('name')
        .setDescription("Change or reset the bot's server-only nickname.")
        .addStringOption((o) =>
          o.setName('name').setDescription('New nickname (max 32 chars — omit to reset)').setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub
        .setName('bio')
        .setDescription("Change or reset the bot's server-only bio.")
        .addStringOption((o) =>
          o.setName('bio').setDescription('New bio (max 190 chars — omit to reset)').setRequired(false)
        )
    )
    .addSubcommand((sub) =>
      sub.setName('profile').setDescription("View the bot's current server-only customizations.")
    )
    .addSubcommand((sub) =>
      sub.setName('reset').setDescription('Reset all server-only bot customizations back to default.')
    ),

  category: 'custombot',
  cooldown: 5,
  premiumOnly: true,
  userPermissions: ['ManageGuild'],

  /**
   * @param {import('../../core/BotClient').BotClient} client
   * @param {import('discord.js').ChatInputCommandInteraction} interaction
   */
  async execute(client, interaction) {
    const sub = interaction.options.getSubcommand();

    if (sub === 'profile') {
      const me = await interaction.guild.members.fetchMe({ force: true }).catch(() => interaction.guild.members.me);
      const nick = me?.nickname || '`Default`';
      const hasCustomAvatar = Boolean(me?.avatar);
      const bannerUrl = me?.bannerURL?.({ size: 512 }) || null;

      return interaction.reply(
        /** @type {import('discord.js').InteractionReplyOptions} */ (
          formatReply({
            container: {
              color: '#6366F1',
              blocks: [
                {
                  text: `## 🤖 Custom Bot Profile — ${interaction.guild.name}\nServer-specific appearance for **${client.user.username}**`,
                  thumbnail: me?.displayAvatarURL({ size: 256 }) || client.user.displayAvatarURL({ size: 256 }),
                },
                '---',
                [
                  `> ├─ **Server Nickname:** ${nick}`,
                  `> ├─ **Custom Server Avatar:** ${hasCustomAvatar ? '`Active`' : '`Default`'}`,
                  `> ╰─ **Custom Server Banner:** ${bannerUrl ? `[View Banner](${bannerUrl})` : '`Default`'}`,
                ].join('\n'),
              ],
              footer: `Requested by ${interaction.user.username}`,
            },
          })
        )
      );
    }

    if (sub === 'avatar' || sub === 'banner') {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      try {
        const buffer = await resolveImageInput(interaction);
        const editOpts = sub === 'avatar' ? { avatar: buffer } : { banner: buffer };
        const updated = await interaction.guild.members.editMe({
          ...editOpts,
          reason: `Server ${sub} updated by ${interaction.user.tag}`,
        });

        return interaction.editReply(
          /** @type {import('discord.js').InteractionEditReplyOptions} */ (
            formatReply({
              container: {
                color: sub === 'avatar' ? '#8B5CF6' : '#D946EF',
                blocks: [
                  {
                    text: buffer
                      ? `## 🤖 Server ${sub === 'avatar' ? 'Avatar' : 'Banner'} Updated\nUpdated for **${interaction.guild.name}**!`
                      : `## 🤖 Server ${sub === 'avatar' ? 'Avatar' : 'Banner'} Reset\nReset to default for **${interaction.guild.name}**.`,
                    thumbnail: sub === 'avatar' ? updated.displayAvatarURL({ size: 512 }) : undefined,
                  },
                ],
                footer: `Updated by ${interaction.user.username}`,
              },
            })
          )
        );
      } catch (err) {
        return interaction.editReply({ content: `❌ Could not update server ${sub}: ${err.message}` });
      }
    }

    if (sub === 'name') {
      const raw = interaction.options.getString('name')?.trim() || null;
      if (raw && raw.length > 32) {
        return interaction.reply({ content: 'Nickname must be **32 characters or fewer**.', flags: MessageFlags.Ephemeral });
      }
      await interaction.guild.members.editMe({ nick: raw, reason: `Server name updated by ${interaction.user.tag}` });
      return interaction.reply({
        content: raw
          ? `✏️ Server nickname set to **${raw}**.`
          : `✏️ Server nickname reset to **${client.user.username}**.`,
        flags: MessageFlags.Ephemeral,
      });
    }

    if (sub === 'bio') {
      const raw = interaction.options.getString('bio')?.trim() || null;
      if (raw && raw.length > 190) {
        return interaction.reply({ content: 'Bio must be **190 characters or fewer**.', flags: MessageFlags.Ephemeral });
      }
      await interaction.guild.members.editMe({ bio: raw, reason: `Server bio updated by ${interaction.user.tag}` });
      return interaction.reply({
        content: raw ? `📝 Server bio updated:\n> ${raw}` : '📝 Server bio cleared.',
        flags: MessageFlags.Ephemeral,
      });
    }

    if (sub === 'reset') {
      await interaction.guild.members.editMe({
        nick: null,
        avatar: null,
        banner: null,
        bio: null,
        reason: `Full custombot reset by ${interaction.user.tag}`,
      });
      return interaction.reply({
        content: `🔄 All server-only customizations in **${interaction.guild.name}** have been reset to default.`,
        flags: MessageFlags.Ephemeral,
      });
    }
  },
};

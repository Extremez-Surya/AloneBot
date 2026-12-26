const {
  SlashCommandBuilder,
  ActionRowBuilder,
  ModalBuilder,
  StringSelectMenuBuilder,
  TextInputBuilder,
  TextInputStyle,
  MessageFlags,
} = require('discord.js');
const { requireMusicContext } = require('../../core/musicChecks.js');
const { formatMs, cleanAuthorName } = require('../../core/musicCard.js');
const { formatReply } = require('../../core/ui.js');
const musicDb = require('../../core/musicDb.js');

const PAGE_SIZE = 8;

function buildLikedHomePayload(user) {
  const tracks = musicDb.getLikedTracks(user.id);
  const totalMs = tracks.reduce((sum, t) => sum + (Number(t.length) || 0), 0);
  const latest = tracks[0];

  const body = [
    `> **Saved Tracks:** \`${tracks.length}\` • **Total Duration:** \`${formatMs(totalMs)}\``,
    latest
      ? `> **Latest Addition:** [${latest.title.slice(0, 44)}](${latest.uri}) — ${cleanAuthorName(latest.author)}`
      : '> **Latest Addition:** *No tracks saved yet*',
  ].join('\n');

  return formatReply({
    container: {
      color: '#EC4899',
      blocks: [
        {
          text: `## ❤️ Liked Songs — ${user.username}\nYour personal music collection, synced across servers.`,
          thumbnail: user.displayAvatarURL({ size: 256 }),
        },
        '---',
        body,
      ],
      buttons: [
        { id: `liked:view:${user.id}:0:home`, label: 'View List', emoji: '📋', style: 'blue' },
        { id: `liked:add_current:${user.id}:0:home`, label: 'Add Current', emoji: '❤️', style: 'green' },
        { id: `liked:add_modal:${user.id}:0:home`, label: 'Add by Name', emoji: '➕', style: 'gray' },
      ],
      footer: 'Tip: Run /liked play anytime to queue your liked songs',
    },
    secret: true,
  });
}

function buildLikedAddCard(user, track, isNew = true) {
  const total = musicDb.getLikedTracks(user.id).length;
  return formatReply({
    container: {
      color: '#EC4899',
      blocks: [
        isNew ? '## ❤️ Added to Liked Songs' : '## 💖 Already in Liked Songs',
        '---',
        [
          `**[${track.title}](${track.uri})**`,
          `> ├─ **Artist:** ${cleanAuthorName(track.author)}`,
          `> ├─ **Duration:** \`${track.isStream ? 'LIVE' : formatMs(track.length)}\``,
          `> ╰─ **Library Size:** \`${total}\` track(s)`,
        ].join('\n'),
      ],
      buttons: [
        { id: `liked:view:${user.id}:0:add`, label: 'View List', emoji: '📋', style: 'blue' },
        { id: `liked:undo:${user.id}:add`, label: 'Remove', emoji: '💔', style: 'red' },
      ],
      footer: `${user.username}'s Liked Songs`,
    },
    secret: true,
  });
}

function buildLikedRemoveCard(user, removedTitle = null, pos = null) {
  const remaining = musicDb.getLikedTracks(user.id).length;
  return formatReply({
    container: {
      color: removedTitle ? '#EF4444' : '#F59E0B',
      blocks: [
        removedTitle ? '## 💔 Removed from Liked Songs' : '## ⚠️ Track Not Found',
        '---',
        removedTitle
          ? `Removed **${removedTitle}**${pos ? ` (\`#${pos}\`)` : ''} from your Liked Songs.\n> **Remaining:** \`${remaining}\` track(s)`
          : `No liked song found at position \`#${pos}\`. You currently have \`${remaining}\` saved track(s).`,
      ],
      buttons: [
        { id: `liked:view:${user.id}:0:remove`, label: 'View List', emoji: '📋', style: 'blue' },
        { id: `liked:add_current:${user.id}:0:remove`, label: 'Add Current', emoji: '❤️', style: 'green' },
        { id: `liked:add_modal:${user.id}:0:remove`, label: 'Add by Name', emoji: '➕', style: 'gray' },
      ],
      footer: `${user.username}'s Liked Songs`,
    },
    secret: true,
  });
}

function buildLikedListPayload(user, page = 0, notice = null, from = 'home') {
  const tracks = musicDb.getLikedTracks(user.id);
  const totalPages = Math.max(1, Math.ceil(tracks.length / PAGE_SIZE));
  const safePage = Math.max(0, Math.min(page, totalPages - 1));
  const slice = tracks.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);
  const totalMs = tracks.reduce((sum, t) => sum + (Number(t.length) || 0), 0);

  const listBody =
    slice.length > 0
      ? slice
          .map((t, i) => {
            const idx = safePage * PAGE_SIZE + i + 1;
            const artist = cleanAuthorName(t.author);
            return `\`${String(idx).padStart(2, '0')}.\` **[${t.title.slice(0, 40)}](${t.uri})** — ${artist.slice(0, 22)} • \`${formatMs(t.length)}\``;
          })
          .join('\n')
      : '*Your Liked Songs list is empty. Use **Add Current** or **Add by Name** below to save your first track.*';

  const blocks = [
    {
      text: `## ❤️ Liked Songs (${tracks.length})\nManage your saved tracks cleanly using the controls below.`,
      thumbnail: user.displayAvatarURL({ size: 256 }),
    },
  ];
  if (notice) blocks.push(notice);
  blocks.push('---', listBody);

  /** @type {import('../../core/types').ButtonInput[]} */
  const buttons = [
    { id: `liked:back:${user.id}:${from}`, label: 'Back', emoji: '↩️', style: 'gray' },
    { id: `liked:add_current:${user.id}:${safePage}:${from}`, label: 'Add Current', emoji: '❤️', style: 'green' },
    { id: `liked:add_modal:${user.id}:${safePage}:${from}`, label: 'Add by Name', emoji: '➕', style: 'blue' },
  ];

  if (totalPages > 1) {
    buttons.push(
      { id: `liked:view:${user.id}:${safePage - 1}:${from}`, label: 'Prev', emoji: '◀️', style: 'gray', disabled: safePage === 0 },
      { id: `liked:view:${user.id}:${safePage + 1}:${from}`, label: 'Next', emoji: '▶️', style: 'gray', disabled: safePage >= totalPages - 1 }
    );
  }

  /** @type {ActionRowBuilder<StringSelectMenuBuilder>[]} */
  const extraRows = [];
  if (slice.length > 0) {
    /** @type {ActionRowBuilder<StringSelectMenuBuilder>} */
    const removeRow = new ActionRowBuilder();
    removeRow.addComponents(
      new StringSelectMenuBuilder()
        .setCustomId(`liked:remove_pick:${user.id}:${safePage}:${from}`)
        .setPlaceholder('🗑️ Select a song from this page to remove...')
        .addOptions(
          slice.map((t, i) => {
            const idx = safePage * PAGE_SIZE + i + 1;
            return {
              label: `${idx}. ${t.title}`.slice(0, 100),
              description: `${cleanAuthorName(t.author)} • ${formatMs(t.length)}`.slice(0, 100),
              value: String(idx),
              emoji: '💔',
            };
          })
        )
    );
    extraRows.push(removeRow);
  }

  return formatReply({
    container: {
      color: '#F472B6',
      blocks,
      buttons,
      extraRows,
      footer: `Page ${safePage + 1}/${totalPages} • ${tracks.length} song(s) • Total ${formatMs(totalMs)}`,
    },
    secret: true,
  });
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('liked')
    .setDescription('Manage and play your personal Liked Songs.')
    .addSubcommand((sub) => sub.setName('add').setDescription('Like and save the currently playing track.'))
    .addSubcommand((sub) =>
      sub
        .setName('remove')
        .setDescription('Remove a song from your Liked Songs by position.')
        .addIntegerOption((o) => o.setName('position').setDescription('Track number (1, 2, ...)').setRequired(true).setMinValue(1))
    )
    .addSubcommand((sub) => sub.setName('list').setDescription('View and manage your saved Liked Songs.'))
    .addSubcommand((sub) => sub.setName('addall').setDescription('Like the current song and all upcoming songs in the queue.'))
    .addSubcommand((sub) => sub.setName('play').setDescription('Queue and play all your Liked Songs.')),

  category: 'music',
  premiumOnly: true,
  cooldown: 3,

  async execute(client, interaction) {
    const sub = interaction.options.getSubcommand();

    if (sub === 'add') {
      const ctx = await requireMusicContext(client, interaction, { requirePlayer: true, requirePlaying: true });
      if (!ctx) return;
      const cur = ctx.player.queue.current;
      const isNew = musicDb.likeTrack(interaction.user.id, cur);
      return interaction.reply(/** @type {import('discord.js').InteractionReplyOptions} */ (buildLikedAddCard(interaction.user, cur, isNew)));
    }

    if (sub === 'remove') {
      const pos = interaction.options.getInteger('position');
      const removed = musicDb.unlikeTrackByIndex(interaction.user.id, pos);
      return interaction.reply(
        /** @type {import('discord.js').InteractionReplyOptions} */ (buildLikedRemoveCard(interaction.user, removed?.title || null, pos))
      );
    }

    if (sub === 'addall') {
      const ctx = await requireMusicContext(client, interaction, { requirePlayer: true });
      if (!ctx) return;
      const items = [ctx.player.queue.current, ...ctx.player.queue].filter(Boolean);
      if (items.length === 0) {
        return interaction.reply({ content: 'Nothing is playing or queued right now.', flags: MessageFlags.Ephemeral });
      }
      let added = 0;
      for (const track of items) {
        if (musicDb.likeTrack(interaction.user.id, track)) added++;
      }
      const total = musicDb.getLikedTracks(interaction.user.id).length;
      return interaction.reply(
        /** @type {import('discord.js').InteractionReplyOptions} */ (
          formatReply({
            container: {
              color: '#EC4899',
              blocks: [
                '## ❤️ Added Queue to Liked Songs',
                '---',
                `Saved **${added}** new track(s) from the queue!\n> **Library Size:** \`${total}\` track(s)`,
              ],
              buttons: [{ id: `liked:view:${interaction.user.id}:0:home`, label: 'View List', emoji: '📋', style: 'blue' }],
            },
            secret: true,
          })
        )
      );
    }

    if (sub === 'list') {
      return interaction.reply(
        /** @type {import('discord.js').InteractionReplyOptions} */ (buildLikedListPayload(interaction.user, 0, null, 'home'))
      );
    }

    if (sub === 'play') {
      const liked = musicDb.getLikedTracks(interaction.user.id);
      if (liked.length === 0) {
        return interaction.reply(
          /** @type {import('discord.js').InteractionReplyOptions} */ (
            formatReply({
              container: {
                color: '#F59E0B',
                blocks: ['## ❤️ No Liked Songs', '---', 'You have no liked songs yet. Use `/liked add` or `/liked list` first!'],
              },
              secret: true,
            })
          )
        );
      }

      const ctx = await requireMusicContext(client, interaction, { requirePlayer: false });
      if (!ctx) return;

      await interaction.deferReply();
      let player = ctx.player;
      if (!player) {
        player = await ctx.music.createPlayer({
          guildId: interaction.guildId,
          voiceId: ctx.voiceChannel.id,
          textId: interaction.channelId,
          deaf: true,
          volume: musicDb.getSettings(interaction.guildId).default_volume,
        });
      }

      let added = 0;
      for (const item of liked.slice(0, 25)) {
        const res = await ctx.music.search(item.uri, { requester: interaction.user }).catch(() => null);
        if (res?.tracks?.[0]) {
          player.queue.add(res.tracks[0]);
          added++;
        }
      }
      if (added > 0 && !player.playing && !player.paused) await player.play();

      return interaction.editReply(
        /** @type {import('discord.js').InteractionEditReplyOptions} */ (
          formatReply({
            container: {
              color: '#EC4899',
              blocks: [
                '## ❤️ Playing Liked Songs',
                '---',
                `Queued **${added}** of your **${liked.length}** liked track(s) into <#${ctx.voiceChannel.id}>!`,
              ],
            },
          })
        )
      );
    }
  },

  async handleAction(client, interaction) {
    const [, action, ownerId, arg1 = '0', arg2 = 'home'] = interaction.customId.split(':');
    if (ownerId && interaction.user.id !== ownerId) {
      return interaction.reply({ content: 'Only the owner of this Liked menu can use these controls.', flags: MessageFlags.Ephemeral });
    }

    if (action === 'back') {
      const origin = arg1 || 'home';
      if (origin === 'add') {
        const latest = musicDb.getLikedTracks(interaction.user.id)[0];
        if (latest) {
          return interaction.update(
            /** @type {import('discord.js').InteractionUpdateOptions} */ (buildLikedAddCard(interaction.user, latest, false))
          );
        }
      }
      if (origin === 'remove') {
        return interaction.update(
          /** @type {import('discord.js').InteractionUpdateOptions} */ (buildLikedRemoveCard(interaction.user, 'selected track', null))
        );
      }
      return interaction.update(/** @type {import('discord.js').InteractionUpdateOptions} */ (buildLikedHomePayload(interaction.user)));
    }

    if (action === 'view') {
      const page = Number(arg1) || 0;
      const from = arg2 || 'home';
      return interaction.update(
        /** @type {import('discord.js').InteractionUpdateOptions} */ (buildLikedListPayload(interaction.user, page, null, from))
      );
    }

    if (action === 'add_current') {
      const page = Number(arg1) || 0;
      const from = arg2 || 'home';
      const player = client.music?.players?.get(interaction.guildId);
      const cur = player?.queue?.current;
      if (!cur) {
        return interaction.update(
          /** @type {import('discord.js').InteractionUpdateOptions} */ (
            buildLikedListPayload(interaction.user, page, '> ⚠️ *Nothing is currently playing in VC.*', from)
          )
        );
      }
      const isNew = musicDb.likeTrack(interaction.user.id, cur);
      return interaction.update(
        /** @type {import('discord.js').InteractionUpdateOptions} */ (
          buildLikedListPayload(
            interaction.user,
            page,
            isNew ? `> ❤️ *Added **${cur.title}** to your Liked Songs!*` : `> 💖 ***${cur.title}** is already in your Liked Songs.*`,
            from
          )
        )
      );
    }

    if (action === 'remove_pick' && interaction.isStringSelectMenu()) {
      const page = Number(arg1) || 0;
      const from = arg2 || 'home';
      const pos = Number(interaction.values[0]);
      const removed = musicDb.unlikeTrackByIndex(interaction.user.id, pos);
      return interaction.update(
        /** @type {import('discord.js').InteractionUpdateOptions} */ (
          buildLikedListPayload(
            interaction.user,
            page,
            removed ? `> 💔 *Removed **${removed.title}** from your Liked Songs.*` : '> ⚠️ *Could not remove that track.*',
            from
          )
        )
      );
    }

    if (action === 'undo') {
      const removed = musicDb.unlikeTrackByIndex(interaction.user.id, 1);
      return interaction.update(
        /** @type {import('discord.js').InteractionUpdateOptions} */ (
          buildLikedRemoveCard(interaction.user, removed?.title || 'track', 1)
        )
      );
    }

    if (action === 'add_modal') {
      const page = Number(arg1) || 0;
      const from = arg2 || 'home';
      const modal = new ModalBuilder()
        .setCustomId(`liked:add_modal_submit:${interaction.user.id}:${page}:${from}`)
        .setTitle('Add Song to Liked Songs')
        .addComponents(
          new ActionRowBuilder().addComponents(
            new TextInputBuilder()
              .setCustomId('query')
              .setLabel('Song name or URL')
              .setPlaceholder('e.g. Ishq Faheem Abdullah')
              .setStyle(TextInputStyle.Short)
              .setRequired(true)
          )
        );
      return interaction.showModal(modal);
    }

    if (action === 'add_modal_submit' && interaction.isModalSubmit()) {
      const page = Number(arg1) || 0;
      const from = arg2 || 'home';
      const query = interaction.fields.getTextInputValue('query').trim();
      await interaction.deferUpdate();
      if (!client.music) {
        return interaction.editReply(
          /** @type {import('discord.js').InteractionEditReplyOptions} */ (
            buildLikedListPayload(interaction.user, page, '> ❌ *Music engine is offline right now.*', from)
          )
        );
      }
      const res = await client.music.search(query, { requester: interaction.user }).catch(() => null);
      const track = res?.tracks?.[0];
      if (!track) {
        return interaction.editReply(
          /** @type {import('discord.js').InteractionEditReplyOptions} */ (
            buildLikedListPayload(interaction.user, page, `> ❌ *No results found for **${query}**.*`, from)
          )
        );
      }
      const isNew = musicDb.likeTrack(interaction.user.id, track);
      return interaction.editReply(
        /** @type {import('discord.js').InteractionEditReplyOptions} */ (
          buildLikedListPayload(
            interaction.user,
            page,
            isNew ? `> ❤️ *Added **${track.title}** to your Liked Songs!*` : `> 💖 ***${track.title}** is already in your Liked Songs.*`,
            from
          )
        )
      );
    }
  },
};

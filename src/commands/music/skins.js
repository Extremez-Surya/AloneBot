const {
  ActionRowBuilder,
  AttachmentBuilder,
  ButtonBuilder,
  ButtonStyle,
  ContainerBuilder,
  MediaGalleryBuilder,
  MediaGalleryItemBuilder,
  MessageFlags,
  PermissionFlagsBits,
  SeparatorBuilder,
  SeparatorSpacingSize,
  SlashCommandBuilder,
  StringSelectMenuBuilder,
  TextDisplayBuilder,
} = require('discord.js');
const musicDb = require('../../core/musicDb.js');
const premiumDb = require('../../core/premiumDb.js');
const { refreshNowPlayingMessage, LEO_FILTERS } = require('../../core/musicManager.js');
const { syncDjChannel } = require('../../core/djPanel.js');
const {
  THEME_CATEGORIES,
  BANNER_THEMES,
  renderMusicardTheme,
} = require('../../core/musicCard.js');
const { renderDeckPreview } = require('../../core/deckPreview.js');

const DEFAULT_DECK = {
  filters: true,
  r3: ['rewind', 'replay', 'forward', 'mute', 'modal_seek'],
  r4: ['loop', 'autoplay', 'voldown', 'volup', 'shuffle'],
  r5: ['like', 'pl_add', 'pl_show', 'lyrics', 'modal_add'],
};

const ALL_BUTTONS = [
  { key: 'like', label: 'Like', emoji: '💖', desc: 'Save current track to Liked Songs' },
  { key: 'pl_add', label: 'Playlist', emoji: '❤️', desc: 'Add current song to a playlist' },
  { key: 'pl_show', label: 'My Lists', emoji: '📂', desc: 'Browse your saved playlists' },
  { key: 'lyrics', label: 'Lyrics', emoji: '🎤', desc: 'Fetch lyrics for current track' },
  { key: 'modal_add', label: 'Add Song', emoji: '➕', desc: 'Open modal to queue a song' },
  { key: 'grab', label: 'Grab DM', emoji: '📩', desc: 'Send track info & link to DM' },
  { key: 'replay', label: 'Replay', emoji: '🔄', desc: 'Restart current track from 0:00' },
  { key: 'rewind', label: '-15s', emoji: '⏪', desc: 'Jump backward 15 seconds' },
  { key: 'forward', label: '+15s', emoji: '⏩', desc: 'Jump forward 15 seconds' },
  { key: 'mute', label: 'Mute', emoji: '🔇', desc: 'Toggle mute / unmute' },
  { key: 'voldown', label: 'Vol -', emoji: '🔉', desc: 'Decrease volume by 10%' },
  { key: 'volup', label: 'Vol +', emoji: '🔊', desc: 'Increase volume by 10%' },
  { key: 'shuffle', label: 'Shuffle', emoji: '🔀', desc: 'Shuffle upcoming queue' },
  { key: 'queue', label: 'Queue', emoji: '📜', desc: 'Show upcoming queue' },
  { key: 'modal_seek', label: 'Seek', emoji: '⏱️', desc: 'Open seek timestamp modal' },
  { key: 'loop', label: 'Loop', emoji: '🔁', desc: 'Cycle loop mode (off/track/queue)' },
  { key: 'autoplay', label: 'Autoplay', emoji: '♾️', desc: 'Toggle non-stop autoplay' },
];

const ROW_META = [
  { key: 'r3', name: 'Row 3' },
  { key: 'r4', name: 'Row 4' },
  { key: 'r5', name: 'Row 5' },
];

function cloneDeck(d) {
  return {
    filters: d?.filters !== false,
    r3: Array.isArray(d?.r3) ? [...d.r3].slice(0, 5) : [...DEFAULT_DECK.r3],
    r4: Array.isArray(d?.r4) ? [...d.r4].slice(0, 5) : [...DEFAULT_DECK.r4],
    r5: Array.isArray(d?.r5) ? [...d.r5].slice(0, 5) : [...DEFAULT_DECK.r5],
  };
}

function sameDeck(a, b) {
  return JSON.stringify(cloneDeck(a)) === JSON.stringify(cloneDeck(b));
}

function labelFor(key) {
  return ALL_BUTTONS.find((b) => b.key === key)?.label || key;
}

const USER_PRO_THEMES = new Set([
  // Made by Vinay (5)
  'liquid_glass', 'hd_stage', 'split_deck', 'orbit_player', 'float_deck',
  // Spotify (5)
  'spotify_bar', 'spotify_card', 'sp_now_card', 'sp_queue_peek', 'sp_wrapped',
  // YouTube Music (5)
  'yt_now_bar', 'yt_queue', 'yt_player', 'yt_hero', 'yt_ribbon',
]);

function hasServerPremiumAccess(client, guildId, userId) {
  return (
    Boolean(client.config?.developerIds?.includes(userId)) ||
    Boolean(premiumDb.getGuildPremium(guildId))
  );
}

function hasUserPremiumAccess(client, guildId, userId) {
  return (
    hasServerPremiumAccess(client, guildId, userId) ||
    Boolean(premiumDb.getUserPremium(userId))
  );
}

function getAllowedThemesForCategory(cat, isServerPro) {
  return Object.values(BANNER_THEMES).filter(
    (t) => t.category === cat && (isServerPro || USER_PRO_THEMES.has(t.key))
  );
}

function getDraftMap(client) {
  if (!client._skinDrafts) client._skinDrafts = new Map();
  return client._skinDrafts;
}

function hexFromInt(n) {
  return '#' + (Number(n || 0x5865f2) >>> 0).toString(16).padStart(6, '0').slice(-6);
}

async function buildThemesView(guildId, userId, draft, statusNote = null, isServerPro = true) {
  const settings = musicDb.getSettings(guildId);
  const themeKey =
    draft?.banner_theme && BANNER_THEMES[draft.banner_theme]
      ? draft.banner_theme
      : settings.banner_theme && BANNER_THEMES[settings.banner_theme]
        ? settings.banner_theme
        : 'liquid_glass';
  const activeCat =
    draft?.category && THEME_CATEGORIES[draft.category]
      ? draft.category
      : BANNER_THEMES[themeKey]?.category || 'vinay';
  const catThemes = getAllowedThemesForCategory(activeCat, isServerPro);
  const resolvedTheme = catThemes.some((t) => t.key === themeKey) ? themeKey : catThemes[0]?.key || 'liquid_glass';
  const themeInfo = BANNER_THEMES[resolvedTheme] || BANNER_THEMES.liquid_glass;
  const isSaved = resolvedTheme === (settings.banner_theme || 'liquid_glass');

  const card = new ContainerBuilder().setAccentColor(themeInfo.int || 0x5865f2);
  const files = [];

  try {
    const buf = await renderMusicardTheme(resolvedTheme, {
      title: 'Sanson Ki Mala Pe',
      author: 'Nusrat Fateh Ali Khan',
      requester: 'Preview',
      thumbnail: 'https://image-cdn-ak.spotifycdn.com/image/ab67616d0000b273d1a78643014371ca49d7cb22',
      timeStart: '1:42',
      timeEnd: '4:21',
      progressBar: 44,
      volumeBar: 80,
      loop: 'off',
    });
    if (buf) {
      files.push(new AttachmentBuilder(buf, { name: 'skin_preview.png' }));
      card.addMediaGalleryComponents(
        new MediaGalleryBuilder().addItems(
          new MediaGalleryItemBuilder().setURL('attachment://skin_preview.png').setDescription(`${themeInfo.name} preview`)
        )
      );
    }
  } catch {}

  const lines = [
    `### 🎨 ${themeInfo.name}`,
    `\`${THEME_CATEGORIES[activeCat]?.name || activeCat}\`` + (statusNote ? `  ·  ${statusNote}` : ''),
  ];

  card
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(lines.join('\n')))
    .addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small).setDivider(true));

  const catRow = new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId(`skins:cat:${userId}`)
      .setPlaceholder(`Theme Pack: ${THEME_CATEGORIES[activeCat]?.name || activeCat}`)
      .addOptions(
        Object.values(THEME_CATEGORIES).map((c) => {
          const count = getAllowedThemesForCategory(c.key, isServerPro).length;
          return {
            label: `${c.name} (${count})`,
            value: c.key,
            description: c.desc,
            emoji: c.emoji,
            default: c.key === activeCat,
          };
        })
      )
  );

  const themeRow = new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId(`skins:theme:${userId}`)
      .setPlaceholder(`Banner Theme: ${themeInfo.name}`)
      .addOptions(
        catThemes.slice(0, 25).map((t) => ({
          label: t.name.slice(0, 100),
          value: t.key,
          description: (t.desc || '').slice(0, 100),
          emoji: t.emoji,
          default: t.key === resolvedTheme,
        }))
      )
  );

  const btnRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`skins:save:${userId}`)
      .setEmoji('💾')
      .setLabel(isSaved ? 'Saved' : 'Save Theme')
      .setStyle(isSaved ? ButtonStyle.Secondary : ButtonStyle.Success)
      .setDisabled(isSaved),
    new ButtonBuilder()
      .setCustomId(`skins:open_deck:${userId}`)
      .setEmoji('🛠️')
      .setLabel('Customize Deck')
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId(`skins:reset:${userId}`)
      .setEmoji('🔄')
      .setLabel('Reset')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(`skins:close:${userId}`)
      .setEmoji('✖️')
      .setLabel('Close')
      .setStyle(ButtonStyle.Danger)
  );

  card.addActionRowComponents(catRow, themeRow, btnRow);
  return { components: [card], files, flags: MessageFlags.IsComponentsV2 };
}

function buildDeckBuilderView(guildId, userId, draft, statusNote = null) {
  const settings = musicDb.getSettings(guildId);
  const deck = cloneDeck(draft?.custom_deck || settings.custom_deck);
  const activeRow = ['r3', 'r4', 'r5'].includes(draft?.editing_row) ? draft.editing_row : 'r3';
  const activeKeys = deck[activeRow] || [];
  const themeInfo = BANNER_THEMES[draft?.banner_theme || settings.banner_theme] || BANNER_THEMES.liquid_glass;
  const isSaved = sameDeck(deck, settings.custom_deck);

  const png = renderDeckPreview({
    filters: deck.filters,
    rows: ROW_META.map((m) => ({
      label: `${m.name.toUpperCase()}`,
      items: (deck[m.key] || []).map(labelFor),
      selected: m.key === activeRow,
    })),
    themeName: themeInfo.name,
    accentHex: hexFromInt(themeInfo.int),
  });

  const card = new ContainerBuilder()
    .setAccentColor(themeInfo.int || 0x5865f2)
    .addMediaGalleryComponents(
      new MediaGalleryBuilder().addItems(
        new MediaGalleryItemBuilder().setURL('attachment://deck_preview.png').setDescription('Multi-Row Custom Deck Preview')
      )
    );

  const lines = [
    `### 🛠️ Deck Builder`,
    `\`${ROW_META.find((r) => r.key === activeRow)?.name || activeRow}\`` + (statusNote ? `  ·  ${statusNote}` : ''),
  ];

  card
    .addTextDisplayComponents(new TextDisplayBuilder().setContent(lines.join('\n')))
    .addSeparatorComponents(new SeparatorBuilder().setSpacing(SeparatorSpacingSize.Small).setDivider(true));

  // Row 1: Toggle Filters dropdown + choose which row (Row 3 / Row 4 / Row 5) to edit
  const selectorRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`skins:toggle_filters:${userId}`)
      .setEmoji('🎛️')
      .setLabel(`Filters: ${deck.filters ? 'ON' : 'OFF'}`)
      .setStyle(deck.filters ? ButtonStyle.Success : ButtonStyle.Secondary),
    ...ROW_META.map((m) =>
      new ButtonBuilder()
        .setCustomId(`skins:pick_row:${userId}:${m.key}`)
        .setLabel(`${m.name} (${deck[m.key].length}/5)`)
        .setStyle(m.key === activeRow ? ButtonStyle.Primary : ButtonStyle.Secondary)
    )
  );

  // Row 2: Multi-select button picker for the currently selected row (0–5 buttons!)
  const pickerRow = new ActionRowBuilder().addComponents(
    new StringSelectMenuBuilder()
      .setCustomId(`skins:row_btns:${userId}:${activeRow}`)
      .setPlaceholder(`Editing ${ROW_META.find((r) => r.key === activeRow)?.name || activeRow} — pick 0–5 buttons`)
      .setMinValues(0)
      .setMaxValues(5)
      .addOptions(
        ALL_BUTTONS.map((b) => ({
          label: b.label,
          value: b.key,
          description: b.desc,
          emoji: b.emoji,
          default: activeKeys.includes(b.key),
        }))
      )
  );

  // Row 3: Save & Apply / Reset / Back / Close
  const navRow = new ActionRowBuilder().addComponents(
    new ButtonBuilder()
      .setCustomId(`skins:save_deck:${userId}`)
      .setEmoji('💾')
      .setLabel(isSaved ? 'Saved' : 'Save & Apply')
      .setStyle(isSaved ? ButtonStyle.Secondary : ButtonStyle.Success)
      .setDisabled(isSaved),
    new ButtonBuilder()
      .setCustomId(`skins:reset_deck:${userId}`)
      .setEmoji('🔄')
      .setLabel('Reset Deck')
      .setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId(`skins:back_themes:${userId}`)
      .setEmoji('⬅️')
      .setLabel('Back to Themes')
      .setStyle(ButtonStyle.Primary),
    new ButtonBuilder()
      .setCustomId(`skins:close:${userId}`)
      .setEmoji('✖️')
      .setLabel('Close')
      .setStyle(ButtonStyle.Danger)
  );

  card.addActionRowComponents(selectorRow, pickerRow, navRow);
  return {
    components: [card],
    files: [new AttachmentBuilder(png, { name: 'deck_preview.png' })],
    flags: MessageFlags.IsComponentsV2,
  };
}

module.exports = {
  data: new SlashCommandBuilder()
    .setName('skins')
    .setDescription('Server Theme Studio & Multi-Row Custom Deck Builder (Server Premium).'),

  category: 'music',
  userPermissions: [PermissionFlagsBits.ManageGuild],
  cooldown: 2,

  async execute(client, interaction) {
    const isServerPro = hasServerPremiumAccess(client, interaction.guildId, interaction.user.id);
    const isUserPro = hasUserPremiumAccess(client, interaction.guildId, interaction.user.id);
    if (!isUserPro) {
      const card = new ContainerBuilder()
        .setAccentColor(0xf59e0b)
        .addTextDisplayComponents(
          new TextDisplayBuilder().setContent(
            `### 💎 Premium Required\n` +
              `\`/skins\` requires **Pro** (15 themes) or **Server Pro** (all 75 themes + Deck Builder).`
          )
        );
      return interaction.reply({ components: [card], flags: MessageFlags.IsComponentsV2 | MessageFlags.Ephemeral });
    }

    await interaction.deferReply();
    const settings = musicDb.getSettings(interaction.guildId);
    const key = `${interaction.guildId}:${interaction.user.id}`;
    const startTheme =
      isServerPro || USER_PRO_THEMES.has(settings.banner_theme)
        ? settings.banner_theme || 'liquid_glass'
        : 'liquid_glass';
    const draft = {
      banner_theme: startTheme,
      category: BANNER_THEMES[startTheme]?.category || 'vinay',
      custom_deck: cloneDeck(settings.custom_deck),
      editing_row: 'r3',
    };
    getDraftMap(client).set(key, draft);
    return interaction.editReply(await buildThemesView(interaction.guildId, interaction.user.id, draft, isServerPro ? null : '`Pro` · 15 themes (5/pack)', isServerPro));
  },

  async handleAction(client, interaction) {
    const [, action, ownerId, extra] = interaction.customId.split(':');
    if (interaction.user.id !== ownerId) {
      return interaction.reply({
        content: '⚠️ Only the user who ran `/skins` can customize this studio.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const isServerPro = hasServerPremiumAccess(client, interaction.guildId, interaction.user.id);
    if (!hasUserPremiumAccess(client, interaction.guildId, interaction.user.id)) {
      return interaction.reply({
        content: '💎 **Pro** or **Server Pro** is required to use `/skins`.',
        flags: MessageFlags.Ephemeral,
      });
    }

    const drafts = getDraftMap(client);
    const key = `${interaction.guildId}:${ownerId}`;
    const settings = musicDb.getSettings(interaction.guildId);
    const draft = drafts.get(key) || {
      banner_theme: settings.banner_theme || 'liquid_glass',
      category: BANNER_THEMES[settings.banner_theme]?.category || 'vinay',
      custom_deck: cloneDeck(settings.custom_deck),
      editing_row: 'r3',
    };

    if (action === 'close' && interaction.isButton()) {
      drafts.delete(key);
      return interaction.update({
        components: [new ContainerBuilder().setAccentColor(0x64748b).addTextDisplayComponents(new TextDisplayBuilder().setContent('✅ Theme & Deck Studio closed.'))],
        files: [],
        flags: MessageFlags.IsComponentsV2,
      });
    }

    await interaction.deferUpdate();

    // === Navigation ===
    if (action === 'open_deck' && interaction.isButton()) {
      if (!isServerPro) {
        return interaction.followUp({
          content: '💎 **Deck Builder** requires **Server Pro** (`Pro` includes 15 banner themes).',
          flags: MessageFlags.Ephemeral,
        });
      }
      return interaction.editReply(buildDeckBuilderView(interaction.guildId, ownerId, draft));
    }
    if (action === 'back_themes' && interaction.isButton()) {
      return interaction.editReply(await buildThemesView(interaction.guildId, ownerId, draft, isServerPro ? null : '`Pro` · 15 themes (5/pack)', isServerPro));
    }

    // === Themes View ===
    if (action === 'cat' && interaction.isStringSelectMenu()) {
      const cat = interaction.values[0];
      const first = getAllowedThemesForCategory(cat, isServerPro)[0]?.key || 'liquid_glass';
      draft.category = cat;
      draft.banner_theme = first;
      drafts.set(key, draft);
      return interaction.editReply(await buildThemesView(interaction.guildId, ownerId, draft, `Pack: **${THEME_CATEGORIES[cat]?.name || cat}**`, isServerPro));
    }

    if (action === 'theme' && interaction.isStringSelectMenu()) {
      const tKey = interaction.values[0];
      if (BANNER_THEMES[tKey] && (isServerPro || USER_PRO_THEMES.has(tKey))) {
        draft.banner_theme = tKey;
        draft.category = BANNER_THEMES[tKey].category;
      }
      drafts.set(key, draft);
      return interaction.editReply(await buildThemesView(interaction.guildId, ownerId, draft, 'Unsaved preview', isServerPro));
    }

    if (action === 'save' && interaction.isButton()) {
      musicDb.updateSettings(interaction.guildId, { banner_theme: draft.banner_theme, theme_locked: true });
      drafts.set(key, draft);
      const activePlayer = client.music?.players?.get(interaction.guildId);
      if (activePlayer?.queue?.current) {
        await refreshNowPlayingMessage(client, activePlayer, { reRenderBanner: true });
      }
      await syncDjChannel(client, interaction.guildId, activePlayer || null, LEO_FILTERS);
      return interaction.editReply(await buildThemesView(interaction.guildId, ownerId, draft, '✅ Saved', isServerPro));
    }

    if (action === 'reset' && interaction.isButton()) {
      draft.banner_theme = 'liquid_glass';
      draft.category = 'vinay';
      musicDb.updateSettings(interaction.guildId, { banner_theme: 'liquid_glass', theme_locked: true });
      drafts.set(key, draft);
      const activePlayer = client.music?.players?.get(interaction.guildId);
      if (activePlayer?.queue?.current) {
        await refreshNowPlayingMessage(client, activePlayer, { reRenderBanner: true });
      }
      return interaction.editReply(await buildThemesView(interaction.guildId, ownerId, draft, 'Reset', isServerPro));
    }

    // === Multi-Row Deck Builder View ===
    if (action === 'toggle_filters' && interaction.isButton()) {
      draft.custom_deck.filters = !draft.custom_deck.filters;
      drafts.set(key, draft);
      return interaction.editReply(
        buildDeckBuilderView(interaction.guildId, ownerId, draft, `Filters dropdown turned **${draft.custom_deck.filters ? 'ON' : 'OFF'}**.`)
      );
    }

    if (action === 'pick_row' && interaction.isButton() && ['r3', 'r4', 'r5'].includes(extra)) {
      draft.editing_row = extra;
      drafts.set(key, draft);
      return interaction.editReply(
        buildDeckBuilderView(interaction.guildId, ownerId, draft, `Now editing **${ROW_META.find((r) => r.key === extra)?.name}**.`)
      );
    }

    if (action === 'row_btns' && interaction.isStringSelectMenu() && ['r3', 'r4', 'r5'].includes(extra)) {
      const prevRow = Array.isArray(draft.custom_deck[extra]) ? draft.custom_deck[extra] : [];
      const pickedSet = new Set(interaction.values.slice(0, 5));

      // Place newly added buttons in-place where removed buttons used to sit (keeps column order!)
      const added = interaction.values.slice(0, 5).filter((b) => !prevRow.includes(b));
      const dropped = prevRow.filter((b) => !pickedSet.has(b));
      const nextRow = [];
      let addIdx = 0;
      for (const oldBtn of prevRow) {
        if (pickedSet.has(oldBtn)) {
          nextRow.push(oldBtn);
        } else if (addIdx < added.length) {
          nextRow.push(added[addIdx++]);
        }
      }
      while (addIdx < added.length && nextRow.length < 5) {
        nextRow.push(added[addIdx++]);
      }

      // Remove moved buttons from other rows (swapping dropped buttons into their exact slot if available)
      const movedNames = [];
      let dropIdx = 0;
      for (const rk of ['r3', 'r4', 'r5']) {
        if (rk === extra) continue;
        const other = draft.custom_deck[rk] || [];
        const updatedOther = [];
        for (const b of other) {
          if (pickedSet.has(b)) {
            movedNames.push(labelFor(b));
            if (dropIdx < dropped.length) {
              updatedOther.push(dropped[dropIdx++]);
            }
          } else {
            updatedOther.push(b);
          }
        }
        draft.custom_deck[rk] = updatedOther.slice(0, 5);
      }

      draft.custom_deck[extra] = nextRow.slice(0, 5);
      draft.editing_row = extra;
      drafts.set(key, draft);
      const dupNote = movedNames.length ? ` (swapped **${[...new Set(movedNames)].join(', ')}** in-place)` : '';
      return interaction.editReply(
        buildDeckBuilderView(interaction.guildId, ownerId, draft, `Updated **${ROW_META.find((r) => r.key === extra)?.name}**${dupNote} — click **Save & Apply** to push live.`)
      );
    }

    if (action === 'save_deck' && interaction.isButton()) {
      musicDb.updateSettings(interaction.guildId, { custom_deck: cloneDeck(draft.custom_deck) });
      drafts.set(key, draft);
      const activePlayer = client.music?.players?.get(interaction.guildId);
      if (activePlayer?.queue?.current) {
        await refreshNowPlayingMessage(client, activePlayer);
      }
      await syncDjChannel(client, interaction.guildId, activePlayer || null, LEO_FILTERS).catch(() => {});
      return interaction.editReply(
        buildDeckBuilderView(interaction.guildId, ownerId, draft, '✅ **Multi-row deck saved & updated live!**')
      );
    }

    if (action === 'reset_deck' && interaction.isButton()) {
      draft.custom_deck = cloneDeck(DEFAULT_DECK);
      musicDb.updateSettings(interaction.guildId, { custom_deck: cloneDeck(DEFAULT_DECK) });
      drafts.set(key, draft);
      const activePlayer = client.music?.players?.get(interaction.guildId);
      if (activePlayer?.queue?.current) {
        await refreshNowPlayingMessage(client, activePlayer);
      }
      await syncDjChannel(client, interaction.guildId, activePlayer || null, LEO_FILTERS).catch(() => {});
      return interaction.editReply(
        buildDeckBuilderView(interaction.guildId, ownerId, draft, '🔄 Reset all rows to default Studio layout.')
      );
    }
  },
};

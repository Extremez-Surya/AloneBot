const { EmbedBuilder, ActionRowBuilder, ButtonBuilder, ButtonStyle } = require('discord.js');
const giveawayDb = require('./giveawayDb.js');

const UNIT_MS = {
  s: 1000,
  m: 60 * 1000,
  h: 60 * 60 * 1000,
  d: 24 * 60 * 60 * 1000,
  w: 7 * 24 * 60 * 60 * 1000,
};

/**
 * Parse duration strings like `30s`, `10m`, `2h`, `1d`, `1h30m` into milliseconds.
 * @param {string} input
 * @returns {number | null}
 */
function parseDuration(input) {
  if (!input || typeof input !== 'string') return null;
  const clean = input.trim().toLowerCase();
  const regex = /(\d+)\s*([smhdw])/g;
  let total = 0;
  let matched = false;
  let match;

  while ((match = regex.exec(clean)) !== null) {
    matched = true;
    total += Number(match[1]) * UNIT_MS[match[2]];
  }

  return matched && total > 0 ? total : null;
}

/**
 * Pick `count` unique random items from `arr` using Fisher-Yates shuffle.
 * @param {string[]} arr
 * @param {number} count
 * @returns {string[]}
 */
function pickWinners(arr, count) {
  const pool = [...arr];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, Math.max(0, count));
}

/**
 * @param {import('./giveawayDb.js').GiveawayRecord} giveaway
 * @param {number} entryCount
 * @returns {{ content: string, embeds: EmbedBuilder[], components: ActionRowBuilder<ButtonBuilder>[] }}
 */
function buildGiveawayMessage(giveaway, entryCount) {
  const isPaused = giveaway.status === 'paused';
  const isEnded = giveaway.status === 'ended';

  const headerText = isEnded
    ? '🎁 **Giveaway Ended** 🎁'
    : isPaused
      ? '⏸️ **Giveaway Paused** ⏸️'
      : '🎁 **Giveaway** 🎁';

  const lines = [`🔹 **Hosted by:** <@${giveaway.host_id}>`];

  if (!isEnded) {
    lines.push(`🔹 **Winners:** ${giveaway.winners_count}`);
  }
  lines.push(`🔹 **Total participant(s):** ${entryCount}`);

  if (!isEnded) {
    const statusLine = isPaused
      ? `**Status:** PAUSED (${Math.max(1, Math.ceil((giveaway.remaining_ms || 0) / 1000))}s left)`
      : `**Ends:** <t:${Math.floor(giveaway.end_at / 1000)}:R> (<t:${Math.floor(giveaway.end_at / 1000)}:f>)`;
    lines.push(`🔹 ${statusLine}`);
  }

  if (giveaway.required_role_id) {
    lines.push(`🔹 **Required Role:** <@&${giveaway.required_role_id}>`);
  }

  if (isEnded) {
    const winnersText =
      giveaway.winner_ids.length > 0
        ? giveaway.winner_ids.map((id) => `<@${id}>`).join(', ')
        : 'No entries detected therefore cannot declare the winner';
    lines.push('', `**Winner${giveaway.winner_ids.length === 1 ? '' : 's'} :**`, winnersText);
  }

  const embed = new EmbedBuilder()
    .setTitle(`🎁 ${giveaway.prize} 🎁`)
    .setDescription(lines.join('\n'))
    .setFooter({
      text: isEnded
        ? 'Ended'
        : isPaused
          ? 'Paused'
          : 'Click the button below to enter!',
    })
    .setTimestamp(giveaway.end_at);

  /** @type {ActionRowBuilder<ButtonBuilder>} */
  const row = new ActionRowBuilder();
  row.addComponents(
    new ButtonBuilder()
      .setCustomId('gw:enter')
      .setLabel(isEnded ? `Ended (${entryCount})` : isPaused ? `Paused (${entryCount})` : `Enter Giveaway (${entryCount})`)
      .setEmoji('🎉')
      .setStyle(isEnded ? ButtonStyle.Secondary : ButtonStyle.Primary)
      .setDisabled(isEnded || isPaused),
    new ButtonBuilder()
      .setCustomId('gw:participants')
      .setLabel('View Participants')
      .setEmoji('👥')
      .setStyle(ButtonStyle.Secondary)
  );

  return { content: headerText, embeds: [embed], components: [row] };
}

/**
 * @param {import('./giveawayDb.js').GiveawayRecord} giveaway
 * @returns {ActionRowBuilder<ButtonBuilder>}
 */
function buildGiveawayLinkRow(giveaway) {
  const url = `https://discord.com/channels/${giveaway.guild_id}/${giveaway.channel_id}/${giveaway.message_id}`;
  /** @type {ActionRowBuilder<ButtonBuilder>} */
  const row = new ActionRowBuilder();
  row.addComponents(
    new ButtonBuilder().setLabel('Giveaway Link').setStyle(ButtonStyle.Link).setURL(url)
  );
  return row;
}

/**
 * End a giveaway, pick winners, update the Discord message, and announce winners.
 * @param {import('./BotClient').BotClient} client
 * @param {string} messageId
 * @returns {Promise<{ giveaway: import('./giveawayDb.js').GiveawayRecord | null, winners: string[] }>}
 */
async function endGiveaway(client, messageId) {
  const giveaway = giveawayDb.getGiveaway(messageId);
  if (!giveaway) return { giveaway: null, winners: [] };

  const entries = giveawayDb.getEntries(messageId);
  const winners = pickWinners(entries, giveaway.winners_count);

  const updated = giveawayDb.updateGiveaway(messageId, {
    status: 'ended',
    end_at: Date.now(),
    remaining_ms: null,
    winner_ids: winners,
  });

  const channel = await client.channels.fetch(giveaway.channel_id).catch(() => null);
  if (channel && channel.isTextBased() && !channel.isDMBased()) {
    const msg = await channel.messages.fetch(messageId).catch(() => null);
    if (msg && updated) {
      await msg.edit(buildGiveawayMessage(updated, entries.length)).catch(() => { });
    }

    const linkRow = buildGiveawayLinkRow(giveaway);

    if (winners.length > 0) {
      await channel
        .send({
          content: `Congrats, ${winners.map((id) => `<@${id}>`).join(', ')}. you have won **${giveaway.prize}**, hosted by <@${giveaway.host_id}>.`,
          components: [linkRow],
          allowedMentions: { users: winners },
        })
        .catch(() => { });
    } else {
      await channel
        .send({
          content: 'No entries detected therefore cannot declare the winner',
          components: [linkRow],
        })
        .catch(() => { });
    }
  }

  return { giveaway: updated, winners };
}

let tickerStarted = false;

/**
 * Start the background interval checking for ended giveaways every 5 seconds.
 * @param {import('./BotClient').BotClient} client
 */
function startGiveawayTicker(client) {
  if (tickerStarted) return;
  tickerStarted = true;

  setInterval(async () => {
    const due = giveawayDb.getDueGiveaways(Date.now());
    for (const g of due) {
      await endGiveaway(client, g.message_id).catch((err) => {
        client.logger?.error?.('GiveawayTicker', err.message);
      });
    }
  }, 5000);
}

/**
 * @param {import('discord.js').AutocompleteInteraction} interaction
 * @param {string | null} [statusFilter]
 */
async function autocompleteGiveaways(interaction, statusFilter = null) {
  if (!interaction.guildId) return interaction.respond([]);
  const focused = (interaction.options.getFocused() || '').toLowerCase();
  const list = giveawayDb
    .listGuildGiveaways(interaction.guildId, statusFilter)
    .filter((g) => g.prize.toLowerCase().includes(focused) || g.message_id.includes(focused))
    .slice(0, 25)
    .map((g) => ({
      name: `${g.prize.slice(0, 60)} (${g.status}) [${g.message_id}]`.slice(0, 100),
      value: g.message_id,
    }));
  await interaction.respond(list);
}

module.exports = {
  parseDuration,
  pickWinners,
  buildGiveawayMessage,
  buildGiveawayLinkRow,
  endGiveaway,
  startGiveawayTicker,
  autocompleteGiveaways,
};

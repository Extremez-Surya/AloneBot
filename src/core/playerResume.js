/**
 * Persistent music player session save & auto-resume across bot restarts.
 * Ported from MuseHeart-MusicBot's modules/player_resume.py.
 */
const musicDb = require('./musicDb.js');
const { searchWithSource } = require('./musicSources.js');

const MAX_SAVED_QUEUE = 40;
const MAX_SESSION_AGE_SEC = 6 * 60 * 60; // Ignore sessions older than 6 hours

function serializeTrack(t) {
  if (!t || !t.title) return null;
  return {
    title: String(t.title),
    author: String(t.author || ''),
    uri: String(t.uri || ''),
    length: Number(t.length || 0),
    isStream: Boolean(t.isStream),
    requesterId: t.requester?.id || null,
  };
}

/**
 * Persist an active player's playback state + queue into SQLite.
 * @param {any} player
 */
function savePlayerSession(player) {
  try {
    if (!player?.guildId || !player?.voiceId || !player?.queue?.current) return;
    const current = serializeTrack(player.queue.current);
    if (!current) return;

    const queue = [];
    for (const t of [...(player.queue || [])].slice(0, MAX_SAVED_QUEUE)) {
      const s = serializeTrack(t);
      if (s) queue.push(s);
    }

    musicDb.saveSession({
      guild_id: player.guildId,
      voice_id: player.voiceId,
      text_id: player.textId || player.voiceId,
      volume: Math.round(player.volume ?? 80),
      loop: String(player.loop || 'none'),
      paused: Boolean(player.paused),
      active_source: player.data?.get('activeSource') || null,
      position: Math.max(0, Math.round(player.position || 0)),
      current_json: JSON.stringify(current),
      queue_json: JSON.stringify(queue),
    });
  } catch {
    // Non-critical persistence error
  }
}

/**
 * Delete a guild's saved session (called when stopped/destroyed).
 * @param {string} guildId
 */
function clearPlayerSession(guildId) {
  try {
    if (guildId) musicDb.deleteSession(guildId);
  } catch {}
}

/**
 * Restore all fresh saved sessions after Lavalink connects.
 * @param {import('./BotClient').BotClient} client
 * @param {any} kazagumo
 */
async function resumeSavedSessions(client, kazagumo) {
  if (client._sessionsResumed) return;
  client._sessionsResumed = true;

  let sessions = [];
  try {
    sessions = musicDb.getAllSessions();
  } catch {
    return;
  }
  if (!sessions.length) return;

  const nowSec = Math.floor(Date.now() / 1000);
  let restored = 0;

  for (const s of sessions) {
    if (!s.updated_at || nowSec - Number(s.updated_at) > MAX_SESSION_AGE_SEC) {
      clearPlayerSession(s.guild_id);
      continue;
    }

    const guild = client.guilds.cache.get(s.guild_id);
    const voice = guild?.channels?.cache?.get(s.voice_id);
    if (!guild || !voice || kazagumo.players.has(s.guild_id)) continue;

    // Skip if nobody is left in the voice channel (unless 24/7 is on)
    const settings = musicDb.getSettings(s.guild_id);
    const nonBotMembers = voice.members?.filter?.((m) => !m.user.bot)?.size ?? 0;
    if (nonBotMembers === 0 && !settings.twenty_four_seven) {
      clearPlayerSession(s.guild_id);
      continue;
    }

    try {
      const currentMeta = JSON.parse(s.current_json || 'null');
      const queueMeta = JSON.parse(s.queue_json || '[]');
      if (!currentMeta?.title) {
        clearPlayerSession(s.guild_id);
        continue;
      }

      const sourceKey = s.active_source || settings.music_source || 'deezer';
      const requester = currentMeta.requesterId
        ? await client.users.fetch(currentMeta.requesterId).catch(() => client.user)
        : client.user;

      const query = currentMeta.uri && !/youtube\.com|youtu\.be/i.test(currentMeta.uri)
        ? currentMeta.uri
        : `${currentMeta.title} ${currentMeta.author}`.trim();

      const { res } = await searchWithSource(kazagumo, query, sourceKey, requester);
      const track = res?.tracks?.[0];
      if (!track) {
        clearPlayerSession(s.guild_id);
        continue;
      }

      const player = await kazagumo.createPlayer({
        guildId: s.guild_id,
        voiceId: s.voice_id,
        textId: s.text_id || s.voice_id,
        deaf: true,
        volume: s.volume || settings.default_volume,
      });
      player.data.set('activeSource', sourceKey);
      if (s.loop && ['track', 'queue'].includes(s.loop)) player.setLoop(s.loop);

      // Remove stale Now Playing controller left behind from before restart
      const textCh = client.channels.cache.get(s.text_id || s.voice_id);
      if (textCh?.isTextBased?.()) {
        const recent = await textCh.messages.fetch({ limit: 8 }).catch(() => null);
        const stale = recent?.find(
          (m) =>
            m.author?.id === client.user?.id &&
            m.attachments?.some((a) => a.name === 'now-playing-banner.png')
        );
        if (stale) await stale.delete().catch(() => {});
      }

      player.queue.add(track);
      await player.play();
      if (s.position > 5000 && !track.isStream && s.position < (track.length || 0) - 5000) {
        setTimeout(() => player.seek(s.position).catch(() => {}), 1500).unref?.();
      }
      if (s.paused) {
        setTimeout(() => player.pause(true), 1800).unref?.();
      }

      // Restore upcoming queue lazily in background
      if (Array.isArray(queueMeta) && queueMeta.length) {
        setImmediate(async () => {
          for (const item of queueMeta.slice(0, MAX_SAVED_QUEUE)) {
            if (!player || player.destroyed) break;
            const q = item.uri && !/youtube\.com|youtu\.be/i.test(item.uri)
              ? item.uri
              : `${item.title} ${item.author}`.trim();
            const r = await searchWithSource(kazagumo, q, sourceKey, requester).catch(() => null);
            const t = r?.res?.tracks?.[0];
            if (t) player.queue.add(t);
          }
        });
      }

      restored++;
    } catch {
      clearPlayerSession(s.guild_id);
    }
  }

  if (restored > 0) {
    client.logger?.success?.('Music', `Auto-resumed ${restored} player session(s) after restart`);
  }
}

module.exports = {
  savePlayerSession,
  clearPlayerSession,
  resumeSavedSessions,
};

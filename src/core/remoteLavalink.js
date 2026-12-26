/**
 * Live public Lavalink node fetcher.
 * Ported from MuseHeart-MusicBot's utils/music/remote_lavalink_serverlist.py.
 */
const LAVALINK_LIST_URLS = [
  {
    type: 'ssl',
    url: 'https://raw.githubusercontent.com/DarrenOfficial/lavalink-list/master/docs/SSL/lavalink-with-ssl.md',
  },
  {
    type: 'non-ssl',
    url: 'https://raw.githubusercontent.com/DarrenOfficial/lavalink-list/master/docs/NoSSL/lavalink-without-ssl.md',
  },
];

const HOST_RE = /Host\s*:\s*(\S+)/i;
const PORT_RE = /Port\s*:\s*(\d+)/i;
const PASS_RE = /Password\s*:\s*"([^"]+)"/i;
const SECURE_RE = /Secure\s*:\s*(\S+)/i;

function parseBlock(md) {
  const host = md.match(HOST_RE)?.[1]?.trim();
  const port = Number(md.match(PORT_RE)?.[1]);
  const auth = md.match(PASS_RE)?.[1];
  const secureRaw = md.match(SECURE_RE)?.[1]?.toLowerCase();
  if (!host || !port || !auth) return null;
  return {
    host,
    port,
    auth,
    secure: secureRaw === 'true',
  };
}

/**
 * Fetch live public Lavalink nodes from DarrenOfficial/lavalink-list.
 * @param {{ sslOnly?: boolean, max?: number }} [opts]
 * @returns {Promise<Array<{ name: string, url: string, auth: string, secure: boolean }>>}
 */
async function fetchPublicLavalinkNodes(opts = {}) {
  const sslOnly = Boolean(opts.sslOnly);
  const max = Math.max(1, Math.min(40, Number(opts.max ?? 12)));
  const seen = new Set();
  const results = [];

  for (const src of LAVALINK_LIST_URLS) {
    if (sslOnly && src.type !== 'ssl') continue;
    try {
      const res = await fetch(src.url, { signal: AbortSignal.timeout(8000) });
      if (!res.ok) continue;
      const md = await res.text();
      const hosts = md.split('### Hosted by @ ').slice(1);
      for (const hostSection of hosts) {
        const ownerMatch = hostSection.split('\n')[0].match(/\[([^\]]+)\]/);
        const owner = (ownerMatch?.[1] || 'Public').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 18);
        const blocks = hostSection.split('```bash').slice(1);
        for (let i = 0; i < blocks.length; i++) {
          const parsed = parseBlock(blocks[i]);
          if (!parsed) continue;
          const url = `${parsed.host}:${parsed.port}`;
          if (seen.has(url)) continue;
          seen.add(url);
          results.push({
            name: `${owner}${i > 0 ? `-${i + 1}` : ''}-${src.type === 'ssl' ? 'SSL' : 'HTTP'}`,
            url,
            auth: parsed.auth,
            secure: parsed.secure,
          });
          if (results.length >= max) return results;
        }
      }
    } catch {
      // Skip unreachable list source
    }
  }

  return results;
}

module.exports = { fetchPublicLavalinkNodes };

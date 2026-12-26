const { Resvg } = require('@resvg/resvg-js');
const { extractPaletteFromDataUri } = require('./customCards.js');

const GREEN = '#1DB954';
const BG = '#121212';
const CARD = '#181818';
const TRACK = '#404040';
const MUTED = '#B3B3B3';

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function trunc(s, max) {
  const v = String(s || 'Unknown').replace(/[\r\n\t]+/g, ' ').trim();
  return v.length <= max ? v : `${v.slice(0, Math.max(0, max - 1)).trimEnd()}…`;
}

function fallbackArt() {
  const svg = `<svg width="600" height="600" viewBox="0 0 600 600" xmlns="http://www.w3.org/2000/svg">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#064E3B"/><stop offset="60%" stop-color="#1DB954"/><stop offset="100%" stop-color="#121212"/></linearGradient></defs>
    <rect width="600" height="600" fill="url(#g)"/>
    <circle cx="300" cy="300" r="105" fill="#121212" opacity="0.5"/>
    <path d="M248 272c36-10 74-7 108 10M256 306c30-8 62-5 90 9M264 338c24-6 48-4 70 7" fill="none" stroke="#FFFFFF" stroke-width="16" stroke-linecap="round"/>
  </svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
}

async function fetchArt(url) {
  if (!url) return fallbackArt();
  if (String(url).startsWith('data:')) return url;
  if (!/^https?:\/\//i.test(url)) return fallbackArt();
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return fallbackArt();
    const buf = Buffer.from(await res.arrayBuffer());
    if (!buf.length || buf.length > 8 * 1024 * 1024) return fallbackArt();
    const mime = res.headers.get('content-type')?.split(';')[0] || 'image/jpeg';
    return `data:${mime};base64,${buf.toString('base64')}`;
  } catch {
    return fallbackArt();
  }
}

function spLogo(cx, cy, r = 12, bg = GREEN, fg = '#000000') {
  const s = r / 12;
  return `<g transform="translate(${cx} ${cy}) scale(${s})">
    <circle cx="0" cy="0" r="12" fill="${bg}"/>
    <path d="M-6.4 -2.8 C-1.8 -4.2 3.2 -3.7 6.8 -1.6" fill="none" stroke="${fg}" stroke-width="1.9" stroke-linecap="round"/>
    <path d="M-5.4 1.0 C-1.4 -0.1 2.6 0.3 5.7 2.0" fill="none" stroke="${fg}" stroke-width="1.65" stroke-linecap="round"/>
    <path d="M-4.3 4.4 C-1.0 3.6 2.1 3.9 4.5 5.3" fill="none" stroke="${fg}" stroke-width="1.45" stroke-linecap="round"/>
  </g>`;
}

function heartIcon(cx, cy, size = 18, color = GREEN) {
  const s = size / 24;
  return `<g transform="translate(${cx - size / 2} ${cy - size / 2}) scale(${s})">
    <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" fill="${color}"/>
  </g>`;
}

function playBtn(cx, cy, r = 28, bg = GREEN, fg = '#000000') {
  return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${bg}"/><polygon points="${cx - r * 0.24},${cy - r * 0.36} ${cx - r * 0.24},${cy + r * 0.36} ${cx + r * 0.42},${cy}" fill="${fg}"/>`;
}

function eqBars(x, cy, count, w, gap, color, splitAt = 999, dim = '#333333') {
  const hs = [12, 24, 10, 36, 18, 44, 16, 30, 46, 22, 38, 14, 42, 26, 34, 16];
  let out = '';
  for (let i = 0; i < count; i++) {
    const h = hs[i % hs.length];
    out += `<rect x="${x + i * (w + gap)}" y="${cy - h / 2}" width="${w}" height="${h}" rx="${w / 2}" fill="${i < splitAt ? color : dim}"/>`;
  }
  return out;
}

function render(svg, width) {
  return new Resvg(svg, { fitTo: { mode: 'width', value: width } }).render().asPng();
}

/**
 * Render one of the 22 additional Spotify-themed cards (paired with spotify_bar/card/mini = 25 total).
 */
async function renderSpotifyCard(key, data = {}) {
  const art = await fetchArt(data.thumbnail);
  const p = extractPaletteFromDataUri(art, 'dark');
  const t = esc(trunc(data.title || 'Unknown Track', 26));
  const tShort = esc(trunc(data.title || 'Unknown Track', 21));
  const a = esc(trunc(data.author || 'Unknown Artist', 28));
  const req = esc(trunc(data.requester || 'Listener', 18));
  const tStart = esc(data.timeStart || '0:00');
  const tEnd = esc(data.timeEnd || '3:30');
  const pct = Math.max(0.03, Math.min(1, Number(data.progressBar ?? 42) / 100));
  const vol = Math.round(data.volumeBar ?? 80);
  const loop = esc(String(data.loop || 'off').toUpperCase());

  if (key === 'sp_now_card') {
    const fw = Math.round(620 * pct);
    return render(`<svg width="960" height="236" viewBox="0 0 960 236" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${p.bgMid}"/><stop offset="68%" stop-color="${BG}"/><stop offset="100%" stop-color="#0A0A0A"/></linearGradient>
        <clipPath id="c"><rect width="960" height="236" rx="22"/></clipPath>
        <clipPath id="a"><rect x="30" y="30" width="176" height="176" rx="14"/></clipPath>
      </defs>
      <g clip-path="url(#c)">
        <rect width="960" height="236" fill="url(#g)"/>
        <g clip-path="url(#a)"><image href="${art}" x="30" y="30" width="176" height="176" preserveAspectRatio="xMidYMid slice"/></g>
        ${spLogo(246, 52, 11)}
        <text x="266" y="57" font-family="Segoe UI, Arial, sans-serif" font-size="12" font-weight="800" letter-spacing="1.6" fill="${GREEN}">SPOTIFY  •  NOW PLAYING</text>
        ${heartIcon(908, 52, 20, GREEN)}
        <text x="234" y="112" font-family="Segoe UI, Arial, sans-serif" font-size="38" font-weight="900" fill="#FFFFFF">${tShort}</text>
        <text x="234" y="144" font-family="Segoe UI, Arial, sans-serif" font-size="18" fill="${MUTED}">${a}  •  ${req}</text>
        <text x="234" y="186" font-family="Consolas, monospace" font-size="12.5" fill="${MUTED}">${tStart}</text>
        <rect x="282" y="178" width="620" height="5" rx="2.5" fill="${TRACK}"/>
        <rect x="282" y="178" width="${fw}" height="5" rx="2.5" fill="${GREEN}"/>
        <circle cx="${282 + fw}" cy="180.5" r="6.5" fill="#FFFFFF"/>
        <text x="932" y="186" text-anchor="end" font-family="Consolas, monospace" font-size="12.5" fill="${MUTED}">${tEnd}</text>
      </g>
    </svg>`, 960);
  }

  if (key === 'sp_album_header') {
    const fw = Math.round(900 * pct);
    return render(`<svg width="960" height="252" viewBox="0 0 960 252" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${p.bgMid}"/><stop offset="72%" stop-color="${BG}"/><stop offset="100%" stop-color="#090909"/></linearGradient>
        <clipPath id="c"><rect width="960" height="252" rx="22"/></clipPath>
        <clipPath id="a"><rect x="30" y="28" width="144" height="144" rx="10"/></clipPath>
      </defs>
      <g clip-path="url(#c)">
        <rect width="960" height="252" fill="url(#g)"/>
        <g clip-path="url(#a)"><image href="${art}" x="30" y="28" width="144" height="144" preserveAspectRatio="xMidYMid slice"/></g>
        <text x="198" y="54" font-family="Segoe UI, Arial, sans-serif" font-size="11.5" font-weight="800" letter-spacing="1.6" fill="#FFFFFF">ALBUM  •  ${loop}</text>
        <text x="198" y="112" font-family="Segoe UI, Arial, sans-serif" font-size="44" font-weight="900" fill="#FFFFFF">${tShort}</text>
        <text x="198" y="148" font-family="Segoe UI, Arial, sans-serif" font-size="17" fill="#E4E4E7">${a}  •  ${req}</text>
        ${playBtn(896, 100, 30, GREEN, '#000000')}
        <rect x="30" y="198" width="900" height="5" rx="2.5" fill="${TRACK}"/>
        <rect x="30" y="198" width="${fw}" height="5" rx="2.5" fill="${GREEN}"/>
        <circle cx="${30 + fw}" cy="200.5" r="6.5" fill="#FFFFFF"/>
        <text x="30" y="226" font-family="Consolas, monospace" font-size="12" fill="#FFFFFF">${tStart}</text>
        <text x="930" y="226" text-anchor="end" font-family="Consolas, monospace" font-size="12" fill="${MUTED}">${tEnd}  •  VOL ${vol}%</text>
      </g>
    </svg>`, 960);
  }

  if (key === 'sp_album_wide') {
    const fw = Math.round(580 * pct);
    return render(`<svg width="980" height="226" viewBox="0 0 980 226" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="f" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="${BG}" stop-opacity="0"/><stop offset="76%" stop-color="${BG}" stop-opacity="0.9"/><stop offset="100%" stop-color="${BG}"/></linearGradient>
        <clipPath id="c"><rect width="980" height="226" rx="22"/></clipPath>
      </defs>
      <g clip-path="url(#c)">
        <rect width="980" height="226" fill="${BG}"/>
        <image href="${art}" x="0" y="0" width="320" height="226" preserveAspectRatio="xMidYMid slice"/>
        <rect x="130" y="0" width="190" height="226" fill="url(#f)"/>
        ${spLogo(352, 48, 11)}
        <text x="374" y="53" font-family="Segoe UI, Arial, sans-serif" font-size="12" font-weight="800" letter-spacing="1.6" fill="${GREEN}">SPOTIFY</text>
        <text x="940" y="53" text-anchor="end" font-family="Consolas, monospace" font-size="12" fill="${MUTED}">VOL ${vol}%</text>
        <text x="340" y="108" font-family="Segoe UI, Arial, sans-serif" font-size="38" font-weight="900" fill="#FFFFFF">${tShort}</text>
        <text x="340" y="140" font-family="Segoe UI, Arial, sans-serif" font-size="18" fill="${MUTED}">${a}  •  ${req}</text>
        <rect x="340" y="176" width="580" height="5" rx="2.5" fill="${TRACK}"/>
        <rect x="340" y="176" width="${fw}" height="5" rx="2.5" fill="${GREEN}"/>
        <circle cx="${340 + fw}" cy="178.5" r="6" fill="#FFFFFF"/>
        <text x="340" y="204" font-family="Consolas, monospace" font-size="12" fill="${MUTED}">${tStart}</text>
        <text x="920" y="204" text-anchor="end" font-family="Consolas, monospace" font-size="12" fill="${MUTED}">${tEnd}</text>
      </g>
    </svg>`, 980);
  }

  if (key === 'sp_artist_pick') {
    const fw = Math.round(620 * pct);
    return render(`<svg width="960" height="226" viewBox="0 0 960 226" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <clipPath id="c"><rect width="960" height="226" rx="22"/></clipPath>
        <clipPath id="a"><circle cx="114" cy="113" r="78"/></clipPath>
      </defs>
      <g clip-path="url(#c)">
        <rect width="960" height="226" fill="${CARD}"/>
        <g clip-path="url(#a)"><image href="${art}" x="36" y="35" width="156" height="156" preserveAspectRatio="xMidYMid slice"/></g>
        <circle cx="114" cy="113" r="78" fill="none" stroke="${GREEN}" stroke-width="3"/>
        <rect x="226" y="36" width="136" height="24" rx="12" fill="${GREEN}" fill-opacity="0.18"/>
        <text x="294" y="52" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="11" font-weight="800" letter-spacing="1.2" fill="${GREEN}">ARTIST PICK</text>
        ${spLogo(910, 48, 12)}
        <text x="226" y="106" font-family="Segoe UI, Arial, sans-serif" font-size="38" font-weight="900" fill="#FFFFFF">${tShort}</text>
        <text x="226" y="138" font-family="Segoe UI, Arial, sans-serif" font-size="18" fill="${MUTED}">${a}  •  ${req}</text>
        <rect x="226" y="172" width="620" height="5" rx="2.5" fill="${TRACK}"/>
        <rect x="226" y="172" width="${fw}" height="5" rx="2.5" fill="${GREEN}"/>
        <circle cx="${226 + fw}" cy="174.5" r="6" fill="#FFFFFF"/>
        <text x="920" y="178" text-anchor="end" font-family="Consolas, monospace" font-size="12" fill="${MUTED}">${tStart} / ${tEnd}</text>
      </g>
    </svg>`, 960);
  }

  if (key === 'sp_canvas_glow') {
    const fw = Math.round(900 * pct);
    return render(`<svg width="980" height="246" viewBox="0 0 980 246" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <filter id="b" filterUnits="userSpaceOnUse" x="-40" y="-40" width="1060" height="326"><feGaussianBlur stdDeviation="24"/></filter>
        <linearGradient id="ov" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#121212" stop-opacity="0.2"/><stop offset="100%" stop-color="#121212" stop-opacity="0.92"/></linearGradient>
        <clipPath id="c"><rect width="980" height="246" rx="24"/></clipPath>
      </defs>
      <g clip-path="url(#c)">
        <rect width="980" height="246" fill="${BG}"/>
        <image href="${art}" x="0" y="0" width="980" height="246" preserveAspectRatio="xMidYMid slice" filter="url(#b)" opacity="0.65"/>
        <rect width="980" height="246" fill="url(#ov)"/>
        ${spLogo(54, 46, 12)}
        <text x="76" y="51" font-family="Segoe UI, Arial, sans-serif" font-size="12.5" font-weight="800" letter-spacing="1.5" fill="#FFFFFF">SPOTIFY CANVAS</text>
        <text x="940" y="51" text-anchor="end" font-family="Consolas, monospace" font-size="12" fill="#E4E4E7">VOL ${vol}%</text>
        <text x="40" y="132" font-family="Segoe UI, Arial, sans-serif" font-size="44" font-weight="900" fill="#FFFFFF">${tShort}</text>
        <text x="40" y="164" font-family="Segoe UI, Arial, sans-serif" font-size="19" fill="#E4E4E7">${a}  •  ${req}</text>
        <rect x="40" y="198" width="900" height="5" rx="2.5" fill="rgba(255,255,255,0.24)"/>
        <rect x="40" y="198" width="${fw}" height="5" rx="2.5" fill="${GREEN}"/>
        <circle cx="${40 + fw}" cy="200.5" r="6.5" fill="#FFFFFF"/>
        <text x="40" y="224" font-family="Consolas, monospace" font-size="12" fill="#FFFFFF">${tStart}</text>
        <text x="940" y="224" text-anchor="end" font-family="Consolas, monospace" font-size="12" fill="${MUTED}">${tEnd}</text>
      </g>
    </svg>`, 980);
  }

  if (key === 'sp_capsule') {
    const fw = Math.round(600 * pct);
    return render(`<svg width="940" height="156" viewBox="0 0 940 156" xmlns="http://www.w3.org/2000/svg">
      <defs><clipPath id="c"><rect width="940" height="156" rx="78"/></clipPath><clipPath id="a"><circle cx="80" cy="78" r="52"/></clipPath></defs>
      <g clip-path="url(#c)">
        <rect width="940" height="156" fill="${CARD}"/>
        <rect x="1.5" y="1.5" width="937" height="153" rx="76.5" fill="none" stroke="${GREEN}" stroke-opacity="0.55" stroke-width="2"/>
        <g clip-path="url(#a)"><image href="${art}" x="28" y="26" width="104" height="104" preserveAspectRatio="xMidYMid slice"/></g>
        <circle cx="80" cy="78" r="52" fill="none" stroke="${GREEN}" stroke-width="2.5"/>
        <text x="162" y="60" font-family="Segoe UI, Arial, sans-serif" font-size="28" font-weight="800" fill="#FFFFFF">${t}</text>
        <text x="162" y="86" font-family="Segoe UI, Arial, sans-serif" font-size="15.5" fill="${MUTED}">${a}  •  ${tStart} / ${tEnd}</text>
        <rect x="162" y="108" width="600" height="5" rx="2.5" fill="${TRACK}"/>
        <rect x="162" y="108" width="${fw}" height="5" rx="2.5" fill="${GREEN}"/>
        <circle cx="${162 + fw}" cy="110.5" r="6" fill="#FFFFFF"/>
        ${playBtn(854, 78, 30, GREEN, '#000000')}
      </g>
    </svg>`, 940);
  }

  if (key === 'sp_cinema') {
    const fw = Math.round(900 * pct);
    return render(`<svg width="980" height="240" viewBox="0 0 980 240" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#064E3B"/><stop offset="55%" stop-color="${BG}"/><stop offset="100%" stop-color="#070707"/></linearGradient>
        <clipPath id="c"><rect width="980" height="240" rx="24"/></clipPath>
        <clipPath id="a"><rect x="780" y="30" width="160" height="148" rx="14"/></clipPath>
      </defs>
      <g clip-path="url(#c)">
        <rect width="980" height="240" fill="url(#g)"/>
        ${spLogo(52, 46, 12)}
        <text x="74" y="51" font-family="Segoe UI, Arial, sans-serif" font-size="12.5" font-weight="800" letter-spacing="1.6" fill="${GREEN}">SPOTIFY  •  CINEMA</text>
        <text x="40" y="116" font-family="Segoe UI, Arial, sans-serif" font-size="42" font-weight="900" fill="#FFFFFF">${tShort}</text>
        <text x="40" y="148" font-family="Segoe UI, Arial, sans-serif" font-size="18.5" fill="${MUTED}">${a}  •  ${req}</text>
        <g clip-path="url(#a)"><image href="${art}" x="780" y="30" width="160" height="148" preserveAspectRatio="xMidYMid slice"/></g>
        <rect x="40" y="196" width="900" height="5" rx="2.5" fill="${TRACK}"/>
        <rect x="40" y="196" width="${fw}" height="5" rx="2.5" fill="${GREEN}"/>
        <circle cx="${40 + fw}" cy="198.5" r="6.5" fill="#FFFFFF"/>
        <text x="40" y="222" font-family="Consolas, monospace" font-size="12" fill="#FFFFFF">${tStart}</text>
        <text x="940" y="222" text-anchor="end" font-family="Consolas, monospace" font-size="12" fill="${MUTED}">${tEnd}  •  VOL ${vol}%</text>
      </g>
    </svg>`, 980);
  }

  if (key === 'sp_connect') {
    const fw = Math.round(580 * pct);
    return render(`<svg width="960" height="232" viewBox="0 0 960 232" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <clipPath id="c"><rect width="960" height="232" rx="22"/></clipPath>
        <clipPath id="a"><rect x="28" y="28" width="136" height="136" rx="12"/></clipPath>
      </defs>
      <g clip-path="url(#c)">
        <rect width="960" height="232" fill="${BG}"/>
        <rect x="0" y="184" width="960" height="48" fill="${GREEN}"/>
        <g clip-path="url(#a)"><image href="${art}" x="28" y="28" width="136" height="136" preserveAspectRatio="xMidYMid slice"/></g>
        ${spLogo(204, 50, 10)}
        <text x="224" y="55" font-family="Segoe UI, Arial, sans-serif" font-size="12" font-weight="800" letter-spacing="1.4" fill="${GREEN}">SPOTIFY CONNECT</text>
        <text x="190" y="102" font-family="Segoe UI, Arial, sans-serif" font-size="35" font-weight="900" fill="#FFFFFF">${tShort}</text>
        <text x="190" y="130" font-family="Segoe UI, Arial, sans-serif" font-size="17" fill="${MUTED}">${a}  •  ${req}</text>
        <rect x="190" y="154" width="580" height="5" rx="2.5" fill="${TRACK}"/>
        <rect x="190" y="154" width="${fw}" height="5" rx="2.5" fill="${GREEN}"/>
        <circle cx="${190 + fw}" cy="156.5" r="5.5" fill="#FFFFFF"/>
        <text x="928" y="160" text-anchor="end" font-family="Consolas, monospace" font-size="12" fill="${MUTED}">${tStart} / ${tEnd}</text>
        <text x="32" y="213" font-family="Segoe UI, Arial, sans-serif" font-size="13.5" font-weight="800" fill="#000000">Listening on AloneBot Voice</text>
        <text x="928" y="213" text-anchor="end" font-family="Consolas, monospace" font-size="13" font-weight="800" fill="#000000">VOL ${vol}%</text>
      </g>
    </svg>`, 960);
  }

  if (key === 'sp_dock_pro') {
    const fw = Math.round(380 * pct);
    const vf = Math.round(88 * Math.max(0.05, Math.min(1, vol / 100)));
    return render(`<svg width="980" height="128" viewBox="0 0 980 128" xmlns="http://www.w3.org/2000/svg">
      <defs><clipPath id="a"><rect x="20" y="24" width="80" height="80" rx="10"/></clipPath></defs>
      <rect width="980" height="128" rx="18" fill="${CARD}" stroke="rgba(255,255,255,0.08)" stroke-width="1.5"/>
      <g clip-path="url(#a)"><image href="${art}" x="20" y="24" width="80" height="80" preserveAspectRatio="xMidYMid slice"/></g>
      <text x="116" y="56" font-family="Segoe UI, Arial, sans-serif" font-size="21" font-weight="800" fill="#FFFFFF">${trunc(data.title || 'Track', 18)}</text>
      <text x="116" y="80" font-family="Segoe UI, Arial, sans-serif" font-size="14" fill="${MUTED}">${trunc(data.author || 'Artist', 20)}</text>
      ${heartIcon(318, 64, 18, GREEN)}
      <polygon points="484,38 484,58 469,48" fill="#FFFFFF"/>
      <rect x="464" y="38" width="3.5" height="20" rx="1.5" fill="#FFFFFF"/>
      ${playBtn(520, 48, 22, '#FFFFFF', '#000000')}
      <polygon points="556,38 556,58 571,48" fill="#FFFFFF"/>
      <rect x="572.5" y="38" width="3.5" height="20" rx="1.5" fill="#FFFFFF"/>
      <text x="348" y="96" text-anchor="end" font-family="Consolas, monospace" font-size="11" fill="${MUTED}">${tStart}</text>
      <rect x="358" y="90" width="380" height="4.5" rx="2.25" fill="${TRACK}"/>
      <rect x="358" y="90" width="${fw}" height="4.5" rx="2.25" fill="${GREEN}"/>
      <circle cx="${358 + fw}" cy="92.25" r="5" fill="#FFFFFF"/>
      <text x="748" y="96" font-family="Consolas, monospace" font-size="11" fill="${MUTED}">${tEnd}</text>
      ${spLogo(812, 64, 12)}
      <rect x="840" y="61" width="88" height="5" rx="2.5" fill="${TRACK}"/>
      <rect x="840" y="61" width="${vf}" height="5" rx="2.5" fill="${GREEN}"/>
      <text x="958" y="68" text-anchor="end" font-family="Consolas, monospace" font-size="11.5" fill="${MUTED}">${vol}%</text>
    </svg>`, 980);
  }

  if (key === 'sp_editorial_sp') {
    const fw = Math.round(640 * pct);
    return render(`<svg width="960" height="230" viewBox="0 0 960 230" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <clipPath id="c"><rect width="960" height="230" rx="20"/></clipPath>
        <clipPath id="a"><rect x="28" y="28" width="174" height="174" rx="10"/></clipPath>
      </defs>
      <g clip-path="url(#c)">
        <rect width="960" height="230" fill="#0B0B0B"/>
        <rect x="0" y="0" width="6" height="230" fill="${GREEN}"/>
        <g clip-path="url(#a)"><image href="${art}" x="28" y="28" width="174" height="174" preserveAspectRatio="xMidYMid slice"/></g>
        <text x="234" y="54" font-family="Consolas, monospace" font-size="11.5" font-weight="700" letter-spacing="2" fill="${GREEN}">SPOTIFY EDITORIAL  •  ${loop}</text>
        <text x="234" y="110" font-family="Georgia, serif" font-size="40" font-weight="700" fill="#FFFFFF">${tShort}</text>
        <text x="234" y="142" font-family="Segoe UI, Arial, sans-serif" font-size="17" fill="${MUTED}">${a}  •  ${req}</text>
        <rect x="234" y="176" width="640" height="4" rx="2" fill="${TRACK}"/>
        <rect x="234" y="176" width="${fw}" height="4" rx="2" fill="${GREEN}"/>
        <circle cx="${234 + fw}" cy="178" r="5.5" fill="${GREEN}"/>
        <text x="928" y="182" text-anchor="end" font-family="Consolas, monospace" font-size="12" fill="${MUTED}">${tEnd}</text>
      </g>
    </svg>`, 960);
  }

  if (key === 'sp_embed_dark') {
    const fw = Math.round(620 * pct);
    return render(`<svg width="960" height="210" viewBox="0 0 960 210" xmlns="http://www.w3.org/2000/svg">
      <defs><clipPath id="a"><rect x="24" y="24" width="162" height="162" rx="12"/></clipPath></defs>
      <rect width="960" height="210" rx="20" fill="#1E1E1E"/>
      <g clip-path="url(#a)"><image href="${art}" x="24" y="24" width="162" height="162" preserveAspectRatio="xMidYMid slice"/></g>
      <text x="212" y="64" font-family="Segoe UI, Arial, sans-serif" font-size="34" font-weight="900" fill="#FFFFFF">${tShort}</text>
      <text x="212" y="94" font-family="Segoe UI, Arial, sans-serif" font-size="17" fill="${MUTED}">${a}</text>
      <rect x="212" y="108" width="98" height="22" rx="6" fill="rgba(255,255,255,0.12)"/>
      <text x="261" y="123" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="11" font-weight="700" fill="#FFFFFF">SPOTIFY</text>
      ${spLogo(912, 46, 14, '#FFFFFF', '#1E1E1E')}
      <rect x="212" y="160" width="620" height="5" rx="2.5" fill="rgba(255,255,255,0.2)"/>
      <rect x="212" y="160" width="${fw}" height="5" rx="2.5" fill="#FFFFFF"/>
      ${playBtn(896, 152, 28, '#FFFFFF', '#1E1E1E')}
    </svg>`, 960);
  }

  if (key === 'sp_frame_green') {
    const fw = Math.round(672 * pct);
    return render(`<svg width="960" height="230" viewBox="0 0 960 230" xmlns="http://www.w3.org/2000/svg">
      <defs><clipPath id="a"><rect x="28" y="28" width="174" height="174" rx="14"/></clipPath></defs>
      <rect width="960" height="230" rx="24" fill="${BG}" stroke="${GREEN}" stroke-width="2.5"/>
      <g clip-path="url(#a)"><image href="${art}" x="28" y="28" width="174" height="174" preserveAspectRatio="xMidYMid slice"/></g>
      <rect x="234" y="34" width="136" height="26" rx="13" fill="${GREEN}" fill-opacity="0.18"/>
      <text x="302" y="51" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="11" font-weight="800" letter-spacing="1.4" fill="${GREEN}">SPOTIFY</text>
      ${spLogo(908, 47, 13)}
      <text x="234" y="108" font-family="Segoe UI, Arial, sans-serif" font-size="38" font-weight="900" fill="#FFFFFF">${tShort}</text>
      <text x="234" y="140" font-family="Segoe UI, Arial, sans-serif" font-size="18" fill="${MUTED}">${a}  •  ${req}</text>
      <rect x="234" y="176" width="672" height="5" rx="2.5" fill="${TRACK}"/>
      <rect x="234" y="176" width="${fw}" height="5" rx="2.5" fill="${GREEN}"/>
      <circle cx="${234 + fw}" cy="178.5" r="6.5" fill="${GREEN}"/>
      <text x="234" y="204" font-family="Consolas, monospace" font-size="12" fill="${MUTED}">${tStart}</text>
      <text x="906" y="204" text-anchor="end" font-family="Consolas, monospace" font-size="12" fill="${MUTED}">${tEnd}  •  VOL ${vol}%</text>
    </svg>`, 960);
  }

  if (key === 'sp_glass_dark') {
    const fw = Math.round(600 * pct);
    return render(`<svg width="960" height="230" viewBox="0 0 960 230" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <filter id="b" filterUnits="userSpaceOnUse" x="-40" y="-40" width="1040" height="310"><feGaussianBlur stdDeviation="28"/></filter>
        <clipPath id="c"><rect width="960" height="230" rx="24"/></clipPath>
        <clipPath id="a"><rect x="30" y="30" width="170" height="170" rx="16"/></clipPath>
      </defs>
      <g clip-path="url(#c)">
        <rect width="960" height="230" fill="${BG}"/>
        <image href="${art}" x="0" y="0" width="960" height="230" preserveAspectRatio="xMidYMid slice" filter="url(#b)" opacity="0.46"/>
        <rect width="960" height="230" fill="#121212" opacity="0.60"/>
        <rect x="1.5" y="1.5" width="957" height="227" rx="22.5" fill="none" stroke="rgba(255,255,255,0.2)" stroke-width="1.5"/>
        <g clip-path="url(#a)"><image href="${art}" x="30" y="30" width="170" height="170" preserveAspectRatio="xMidYMid slice"/></g>
        <text x="230" y="72" font-family="Segoe UI, Arial, sans-serif" font-size="12" font-weight="800" letter-spacing="1.8" fill="${GREEN}">SPOTIFY GLASS</text>
        <text x="230" y="118" font-family="Segoe UI, Arial, sans-serif" font-size="36" font-weight="900" fill="#FFFFFF">${tShort}</text>
        <text x="230" y="150" font-family="Segoe UI, Arial, sans-serif" font-size="18" fill="${MUTED}">${a}  •  ${req}</text>
        <rect x="230" y="182" width="600" height="5" rx="2.5" fill="${TRACK}"/>
        <rect x="230" y="182" width="${fw}" height="5" rx="2.5" fill="${GREEN}"/>
        <circle cx="${230 + fw}" cy="184.5" r="6" fill="#FFFFFF"/>
        ${playBtn(892, 178, 26, GREEN, '#000000')}
      </g>
    </svg>`, 960);
  }

  if (key === 'sp_jam_bar') {
    const fw = Math.round(580 * pct);
    return render(`<svg width="960" height="196" viewBox="0 0 960 196" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#052E16"/><stop offset="55%" stop-color="${CARD}"/><stop offset="100%" stop-color="${CARD}"/></linearGradient>
        <clipPath id="a"><rect x="26" y="26" width="144" height="144" rx="14"/></clipPath>
      </defs>
      <rect width="960" height="196" rx="22" fill="url(#g)" stroke="${GREEN}" stroke-opacity="0.35" stroke-width="1.5"/>
      <g clip-path="url(#a)"><image href="${art}" x="26" y="26" width="144" height="144" preserveAspectRatio="xMidYMid slice"/></g>
      <rect x="196" y="30" width="112" height="22" rx="11" fill="${GREEN}"/>
      <text x="252" y="45" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="10.5" font-weight="800" fill="#000000">SPOTIFY JAM</text>
      <text x="196" y="96" font-family="Segoe UI, Arial, sans-serif" font-size="34" font-weight="900" fill="#FFFFFF">${tShort}</text>
      <text x="196" y="124" font-family="Segoe UI, Arial, sans-serif" font-size="16" fill="${MUTED}">${a}  •  ${req}</text>
      <rect x="196" y="152" width="580" height="5" rx="2.5" fill="${TRACK}"/>
      <rect x="196" y="152" width="${fw}" height="5" rx="2.5" fill="${GREEN}"/>
      <circle cx="${196 + fw}" cy="154.5" r="6" fill="#FFFFFF"/>
      ${spLogo(896, 98, 22)}
    </svg>`, 960);
  }

  if (key === 'sp_lossless') {
    const split = Math.max(1, Math.round(36 * pct));
    return render(`<svg width="960" height="226" viewBox="0 0 960 226" xmlns="http://www.w3.org/2000/svg">
      <defs><clipPath id="a"><rect x="28" y="26" width="108" height="108" rx="14"/></clipPath></defs>
      <rect width="960" height="226" rx="22" fill="#0E0E0E"/>
      <g clip-path="url(#a)"><image href="${art}" x="28" y="26" width="108" height="108" preserveAspectRatio="xMidYMid slice"/></g>
      <text x="158" y="68" font-family="Segoe UI, Arial, sans-serif" font-size="32" font-weight="900" fill="#FFFFFF">${tShort}</text>
      <text x="158" y="98" font-family="Segoe UI, Arial, sans-serif" font-size="16" fill="${MUTED}">${a}  •  ${req}</text>
      <rect x="816" y="38" width="114" height="24" rx="6" fill="${GREEN}" fill-opacity="0.18" stroke="${GREEN}" stroke-width="1"/>
      <text x="873" y="54" text-anchor="middle" font-family="Consolas, monospace" font-size="11" font-weight="700" fill="${GREEN}">LOSSLESS</text>
      <text x="930" y="98" text-anchor="end" font-family="Consolas, monospace" font-size="12" fill="${MUTED}">${tStart} / ${tEnd}</text>
      <g>${eqBars(34, 170, 36, 8, 17.5, GREEN, split, '#2D2D2D')}</g>
    </svg>`, 960);
  }

  if (key === 'sp_minimal_hud') {
    const fw = Math.round(900 * pct);
    return render(`<svg width="960" height="184" viewBox="0 0 960 184" xmlns="http://www.w3.org/2000/svg">
      <defs><clipPath id="a"><rect x="28" y="26" width="112" height="112" rx="12"/></clipPath></defs>
      <rect width="960" height="184" rx="20" fill="${BG}"/>
      <g clip-path="url(#a)"><image href="${art}" x="28" y="26" width="112" height="112" preserveAspectRatio="xMidYMid slice"/></g>
      <text x="164" y="72" font-family="Segoe UI, Arial, sans-serif" font-size="34" font-weight="900" fill="#FFFFFF">${t}</text>
      <text x="164" y="104" font-family="Segoe UI, Arial, sans-serif" font-size="17" fill="${MUTED}">${a}  •  ${req}</text>
      ${spLogo(904, 58, 13)}
      <text x="928" y="106" text-anchor="end" font-family="Consolas, monospace" font-size="12.5" fill="${MUTED}">${tStart} / ${tEnd}</text>
      <rect x="30" y="160" width="900" height="5" rx="2.5" fill="${TRACK}"/>
      <rect x="30" y="160" width="${fw}" height="5" rx="2.5" fill="${GREEN}"/>
    </svg>`, 960);
  }

  if (key === 'sp_now_split') {
    const fw = Math.round(580 * pct);
    return render(`<svg width="980" height="230" viewBox="0 0 980 230" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="f" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="${BG}"/><stop offset="48%" stop-color="${BG}" stop-opacity="0.72"/><stop offset="100%" stop-color="${BG}" stop-opacity="0"/></linearGradient>
        <clipPath id="c"><rect width="980" height="230" rx="22"/></clipPath>
      </defs>
      <g clip-path="url(#c)">
        <rect width="980" height="230" fill="${BG}"/>
        <image href="${art}" x="620" y="0" width="360" height="230" preserveAspectRatio="xMidYMid slice"/>
        <rect x="620" y="0" width="220" height="230" fill="url(#f)"/>
        ${spLogo(52, 48, 11)}
        <text x="74" y="53" font-family="Segoe UI, Arial, sans-serif" font-size="12" font-weight="800" letter-spacing="1.6" fill="${GREEN}">NOW PLAYING</text>
        <text x="40" y="108" font-family="Segoe UI, Arial, sans-serif" font-size="40" font-weight="900" fill="#FFFFFF">${tShort}</text>
        <text x="40" y="140" font-family="Segoe UI, Arial, sans-serif" font-size="18" fill="${MUTED}">${a}  •  ${req}</text>
        <rect x="40" y="176" width="580" height="5" rx="2.5" fill="${TRACK}"/>
        <rect x="40" y="176" width="${fw}" height="5" rx="2.5" fill="${GREEN}"/>
        <circle cx="${40 + fw}" cy="178.5" r="6" fill="#FFFFFF"/>
        <text x="40" y="204" font-family="Consolas, monospace" font-size="12" fill="${MUTED}">${tStart}</text>
        <text x="620" y="204" text-anchor="end" font-family="Consolas, monospace" font-size="12" fill="${MUTED}">${tEnd}  •  VOL ${vol}%</text>
      </g>
    </svg>`, 980);
  }

  if (key === 'sp_pill_green') {
    const split = Math.max(1, Math.round(6 * pct));
    return render(`<svg width="860" height="124" viewBox="0 0 860 124" xmlns="http://www.w3.org/2000/svg">
      <defs><clipPath id="a"><circle cx="66" cy="62" r="38"/></clipPath></defs>
      <rect x="8" y="8" width="844" height="108" rx="54" fill="#0B0B0B" stroke="${GREEN}" stroke-opacity="0.6" stroke-width="1.5"/>
      <g clip-path="url(#a)"><image href="${art}" x="28" y="24" width="76" height="76" preserveAspectRatio="xMidYMid slice"/></g>
      <text x="126" y="56" font-family="Segoe UI, Arial, sans-serif" font-size="25" font-weight="800" fill="#FFFFFF">${tShort}</text>
      <text x="126" y="82" font-family="Segoe UI, Arial, sans-serif" font-size="14.5" fill="${MUTED}">${a}  •  ${tStart} / ${tEnd}</text>
      <g>${eqBars(704, 62, 6, 5, 6, GREEN, split, '#333333')}</g>
      ${spLogo(804, 62, 13)}
    </svg>`, 860);
  }

  if (key === 'sp_queue_peek') {
    const fw = Math.round(526 * pct);
    const q = Array.isArray(data.queue) ? data.queue.slice(0, 3) : [];
    const qRows = q.length
      ? q.map((item, i) => {
          const y = 78 + i * 54;
          const active = i === 0;
          return `<rect x="614" y="${y}" width="340" height="44" rx="10" fill="${active ? 'rgba(29,185,84,0.16)' : 'rgba(255,255,255,0.04)'}"/>
            <text x="630" y="${y + 27}" font-family="Consolas, monospace" font-size="12" font-weight="700" fill="${active ? GREEN : MUTED}">${i + 1}</text>
            <text x="652" y="${y + 20}" font-family="Segoe UI, Arial, sans-serif" font-size="13.5" font-weight="${active ? '800' : '600'}" fill="#FFFFFF">${esc(trunc(item.title, 22))}</text>
            <text x="652" y="${y + 36}" font-family="Segoe UI, Arial, sans-serif" font-size="11" fill="${MUTED}">${esc(trunc(item.author, 20))}</text>
            <text x="940" y="${y + 27}" text-anchor="end" font-family="Consolas, monospace" font-size="11" fill="${MUTED}">${esc(item.duration || 'LIVE')}</text>`;
        }).join('')
      : `<rect x="614" y="96" width="340" height="84" rx="12" fill="rgba(255,255,255,0.03)" stroke="rgba(255,255,255,0.08)" stroke-dasharray="5,4"/>
         <text x="784" y="135" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="14" font-weight="700" fill="#B3B3B3">Queue is empty</text>
         <text x="784" y="156" text-anchor="middle" font-family="Consolas, monospace" font-size="11" fill="#737373">Add songs to see Up Next</text>`;
    return render(`<svg width="980" height="252" viewBox="0 0 980 252" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${p.bgMid}" stop-opacity="0.6"/><stop offset="60%" stop-color="${BG}"/><stop offset="100%" stop-color="#090909"/></linearGradient>
        <clipPath id="c"><rect width="980" height="252" rx="22"/></clipPath>
        <clipPath id="a"><rect x="28" y="28" width="132" height="132" rx="14"/></clipPath>
      </defs>
      <g clip-path="url(#c)">
        <rect width="980" height="252" fill="${BG}"/>
        <rect width="980" height="252" fill="url(#g)"/>
        <g clip-path="url(#a)"><image href="${art}" x="28" y="28" width="132" height="132" preserveAspectRatio="xMidYMid slice"/></g>
        ${spLogo(192, 46, 10)}
        <text x="212" y="51" font-family="Segoe UI, Arial, sans-serif" font-size="11.5" font-weight="800" letter-spacing="1.5" fill="${GREEN}">NOW PLAYING</text>
        <text x="182" y="96" font-family="Segoe UI, Arial, sans-serif" font-size="31" font-weight="900" fill="#FFFFFF">${tShort}</text>
        <text x="182" y="126" font-family="Segoe UI, Arial, sans-serif" font-size="16" fill="${MUTED}">${a}</text>
        <text x="182" y="150" font-family="Consolas, monospace" font-size="11.5" fill="rgba(255,255,255,0.58)">REQ ${req}  •  VOL ${vol}%</text>
        <rect x="28" y="190" width="526" height="5" rx="2.5" fill="${TRACK}"/>
        <rect x="28" y="190" width="${fw}" height="5" rx="2.5" fill="${GREEN}"/>
        <circle cx="${28 + fw}" cy="192.5" r="6.5" fill="#FFFFFF"/>
        <text x="28" y="218" font-family="Consolas, monospace" font-size="12" fill="#FFFFFF">${tStart}</text>
        <text x="554" y="218" text-anchor="end" font-family="Consolas, monospace" font-size="12" fill="${MUTED}">${tEnd}</text>
        <line x1="590" y1="26" x2="590" y2="226" stroke="rgba(255,255,255,0.10)" stroke-width="1"/>
        <text x="616" y="48" font-family="Segoe UI, Arial, sans-serif" font-size="12" font-weight="800" letter-spacing="1.6" fill="#FFFFFF">NEXT IN QUEUE</text>
        ${qRows}
      </g>
    </svg>`, 980);
  }

  if (key === 'sp_split_glow') {
    const fw = Math.round(600 * pct);
    return render(`<svg width="960" height="226" viewBox="0 0 960 226" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <radialGradient id="rg" cx="120" cy="113" r="240" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="${GREEN}" stop-opacity="0.32"/><stop offset="100%" stop-color="${BG}" stop-opacity="0"/></radialGradient>
        <clipPath id="a"><rect x="30" y="30" width="166" height="166" rx="14"/></clipPath>
      </defs>
      <rect width="960" height="226" rx="22" fill="${BG}"/>
      <rect width="960" height="226" rx="22" fill="url(#rg)"/>
      <g clip-path="url(#a)"><image href="${art}" x="30" y="30" width="166" height="166" preserveAspectRatio="xMidYMid slice"/></g>
      <text x="228" y="54" font-family="Segoe UI, Arial, sans-serif" font-size="12" font-weight="800" letter-spacing="1.8" fill="${GREEN}">SPOTIFY  •  GLOW</text>
      ${heartIcon(908, 48, 19, GREEN)}
      <text x="228" y="108" font-family="Segoe UI, Arial, sans-serif" font-size="38" font-weight="900" fill="#FFFFFF">${tShort}</text>
      <text x="228" y="140" font-family="Segoe UI, Arial, sans-serif" font-size="18" fill="${MUTED}">${a}  •  ${req}</text>
      <rect x="228" y="174" width="600" height="5" rx="2.5" fill="${TRACK}"/>
      <rect x="228" y="174" width="${fw}" height="5" rx="2.5" fill="${GREEN}"/>
      <circle cx="${228 + fw}" cy="176.5" r="6" fill="#FFFFFF"/>
      <text x="920" y="178" text-anchor="end" font-family="Consolas, monospace" font-size="12" fill="${MUTED}">${tEnd}</text>
    </svg>`, 960);
  }

  if (key === 'sp_vinyl_green') {
    const fw = Math.round(540 * pct);
    return render(`<svg width="960" height="240" viewBox="0 0 960 240" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${p.bgMid}" stop-opacity="0.65"/><stop offset="65%" stop-color="${BG}"/><stop offset="100%" stop-color="#050505"/></linearGradient>
        <clipPath id="c"><rect width="960" height="240" rx="24"/></clipPath>
        <clipPath id="a"><rect x="34" y="34" width="172" height="172" rx="14"/></clipPath>
      </defs>
      <g clip-path="url(#c)">
        <rect width="960" height="240" fill="${BG}"/>
        <rect width="960" height="240" fill="url(#g)"/>
        <circle cx="218" cy="120" r="82" fill="#0B0B0B" stroke="#262626" stroke-width="2"/>
        <circle cx="218" cy="120" r="64" fill="none" stroke="rgba(255,255,255,0.06)" stroke-width="1.5"/>
        <circle cx="218" cy="120" r="48" fill="none" stroke="rgba(255,255,255,0.06)" stroke-width="1.5"/>
        <circle cx="218" cy="120" r="28" fill="${GREEN}"/>
        <circle cx="218" cy="120" r="8" fill="${BG}"/>
        <g clip-path="url(#a)"><image href="${art}" x="34" y="34" width="172" height="172" preserveAspectRatio="xMidYMid slice"/></g>
        ${spLogo(352, 54, 10)}
        <text x="372" y="59" font-family="Segoe UI, Arial, sans-serif" font-size="11.5" font-weight="800" letter-spacing="1.6" fill="#FFFFFF">SPOTIFY VINYL</text>
        <text x="340" y="108" font-family="Segoe UI, Arial, sans-serif" font-size="36" font-weight="900" fill="#FFFFFF">${tShort}</text>
        <text x="340" y="140" font-family="Segoe UI, Arial, sans-serif" font-size="17.5" fill="${MUTED}">${a}  •  ${req}</text>
        <rect x="340" y="176" width="540" height="5" rx="2.5" fill="${TRACK}"/>
        <rect x="340" y="176" width="${fw}" height="5" rx="2.5" fill="${GREEN}"/>
        <circle cx="${340 + fw}" cy="178.5" r="6.5" fill="#FFFFFF"/>
        <text x="340" y="204" font-family="Consolas, monospace" font-size="12" fill="#FFFFFF">${tStart}</text>
        <text x="880" y="204" text-anchor="end" font-family="Consolas, monospace" font-size="12" fill="${MUTED}">${tEnd}  •  VOL ${vol}%</text>
      </g>
    </svg>`, 960);
  }

  // sp_wrapped (default)
  const fw = Math.round(580 * pct);
  return render(`<svg width="960" height="236" viewBox="0 0 960 236" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="wg" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#1DB954"/><stop offset="48%" stop-color="#065F46"/><stop offset="100%" stop-color="#121212"/></linearGradient>
      <clipPath id="c"><rect width="960" height="236" rx="24"/></clipPath>
      <clipPath id="a"><rect x="34" y="34" width="168" height="168" rx="14"/></clipPath>
    </defs>
    <g clip-path="url(#c)">
      <rect width="960" height="236" fill="url(#wg)"/>
      <circle cx="880" cy="40" r="140" fill="#121212" opacity="0.28"/>
      <g clip-path="url(#a)"><image href="${art}" x="34" y="34" width="168" height="168" preserveAspectRatio="xMidYMid slice"/></g>
      <text x="234" y="54" font-family="Segoe UI, Arial, sans-serif" font-size="12" font-weight="900" letter-spacing="2" fill="#000000">SPOTIFY WRAPPED</text>
      ${spLogo(908, 48, 13, '#000000', GREEN)}
      <text x="234" y="112" font-family="Segoe UI, Arial, sans-serif" font-size="40" font-weight="900" fill="#FFFFFF">${tShort}</text>
      <text x="234" y="144" font-family="Segoe UI, Arial, sans-serif" font-size="18" fill="#E4E4E7">${a}  •  ${req}</text>
      <rect x="234" y="178" width="580" height="5" rx="2.5" fill="rgba(255,255,255,0.28)"/>
      <rect x="234" y="178" width="${fw}" height="5" rx="2.5" fill="#FFFFFF"/>
      <circle cx="${234 + fw}" cy="180.5" r="6" fill="#FFFFFF"/>
      <text x="912" y="182" text-anchor="end" font-family="Consolas, monospace" font-size="12" fill="#FFFFFF">${tStart} / ${tEnd}</text>
    </g>
  </svg>`, 960);
}

module.exports = { renderSpotifyCard };

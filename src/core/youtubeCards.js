const { Resvg } = require('@resvg/resvg-js');
const { extractPaletteFromDataUri } = require('./customCards.js');

const RED = '#FF0033';
const BG = '#0F0F0F';
const CARD = '#1A1A1A';
const TRACK = '#3F3F3F';
const MUTED = '#AAAAAA';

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
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#450A0A"/><stop offset="60%" stop-color="#991B1B"/><stop offset="100%" stop-color="#18181B"/></linearGradient></defs>
    <rect width="600" height="600" fill="url(#g)"/>
    <circle cx="300" cy="300" r="105" fill="${RED}" opacity="0.88"/>
    <polygon points="274,254 274,346 350,300" fill="#FFFFFF"/>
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

function ytLogo(cx, cy, r = 11) {
  const s = r / 11;
  return `<g transform="translate(${cx} ${cy}) scale(${s})">
    <circle cx="0" cy="0" r="11" fill="${RED}"/>
    <circle cx="0" cy="0" r="6.8" fill="none" stroke="#FFFFFF" stroke-width="1.2"/>
    <polygon points="-2.2,-3.6 -2.2,3.6 4.2,0" fill="#FFFFFF"/>
  </g>`;
}

function ytPill(x, y, w = 34, h = 24) {
  return `<g transform="translate(${x} ${y})"><rect width="${w}" height="${h}" rx="${h * 0.28}" fill="${RED}"/><polygon points="${w * 0.4},${h * 0.26} ${w * 0.4},${h * 0.74} ${w * 0.7},${h * 0.5}" fill="#FFFFFF"/></g>`;
}

function playBtn(cx, cy, r = 28, bg = '#FFFFFF', fg = '#0F0F0F') {
  return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${bg}"/><polygon points="${cx - r * 0.24},${cy - r * 0.36} ${cx - r * 0.24},${cy + r * 0.36} ${cx + r * 0.42},${cy}" fill="${fg}"/>`;
}

function eqBars(x, cy, count, w, gap, color, splitAt = 999, dim = '#353535') {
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
 * Render one of 10 sleek, compact YouTube Music themed cards.
 */
async function renderYoutubeCard(key, data = {}) {
  const art = await fetchArt(data.thumbnail);
  const p = extractPaletteFromDataUri(art, 'dark');
  const t = esc(trunc(data.title || 'Unknown Track', 26));
  const tShort = esc(trunc(data.title || 'Unknown Track', 22));
  const a = esc(trunc(data.author || 'Unknown Artist', 28));
  const req = esc(trunc(data.requester || 'Listener', 18));
  const tStart = esc(data.timeStart || '0:00');
  const tEnd = esc(data.timeEnd || '3:30');
  const pct = Math.max(0.03, Math.min(1, Number(data.progressBar ?? 38) / 100));
  const vol = Math.round(data.volumeBar ?? 80);
  const loop = esc(String(data.loop || 'off').toUpperCase());

  if (key === 'yt_now_bar') {
    const fw = Math.round(620 * pct);
    return render(`<svg width="960" height="220" viewBox="0 0 960 220" xmlns="http://www.w3.org/2000/svg">
      <defs><clipPath id="c"><rect width="960" height="220" rx="22"/></clipPath><clipPath id="a"><rect x="28" y="28" width="164" height="164" rx="14"/></clipPath></defs>
      <g clip-path="url(#c)">
        <rect width="960" height="220" fill="${BG}"/>
        <rect x="1" y="1" width="958" height="218" rx="21" fill="none" stroke="rgba(255,255,255,0.09)" stroke-width="2"/>
        <g clip-path="url(#a)"><image href="${art}" x="28" y="28" width="164" height="164" preserveAspectRatio="xMidYMid slice"/></g>
        ${ytLogo(232, 48, 10)}
        <text x="252" y="53" font-family="Segoe UI, Arial, sans-serif" font-size="12" font-weight="800" letter-spacing="1.6" fill="#FFFFFF">YOUTUBE MUSIC</text>
        <text x="926" y="53" text-anchor="end" font-family="Consolas, monospace" font-size="12" font-weight="700" fill="${MUTED}">VOL ${vol}%</text>
        <text x="220" y="102" font-family="Segoe UI, Arial, sans-serif" font-size="34" font-weight="800" fill="#FFFFFF">${t}</text>
        <text x="220" y="134" font-family="Segoe UI, Arial, sans-serif" font-size="17" fill="${MUTED}">${a}  •  ${req}</text>
        <text x="220" y="176" font-family="Consolas, monospace" font-size="12.5" fill="${MUTED}">${tStart}</text>
        <rect x="268" y="168" width="620" height="5" rx="2.5" fill="${TRACK}"/>
        <rect x="268" y="168" width="${fw}" height="5" rx="2.5" fill="${RED}"/>
        <circle cx="${268 + fw}" cy="170.5" r="6.5" fill="${RED}"/>
        <text x="932" y="176" text-anchor="end" font-family="Consolas, monospace" font-size="12.5" fill="${MUTED}">${tEnd}</text>
      </g>
    </svg>`, 960);
  }

  if (key === 'yt_player') {
    const fw = Math.round(900 * pct);
    return render(`<svg width="960" height="260" viewBox="0 0 960 260" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${p.bgMid}"/><stop offset="72%" stop-color="${BG}"/><stop offset="100%" stop-color="#050505"/></linearGradient>
        <clipPath id="c"><rect width="960" height="260" rx="22"/></clipPath>
        <clipPath id="a"><rect x="30" y="28" width="152" height="152" rx="14"/></clipPath>
      </defs>
      <g clip-path="url(#c)">
        <rect width="960" height="260" fill="url(#g)"/>
        <g clip-path="url(#a)"><image href="${art}" x="30" y="28" width="152" height="152" preserveAspectRatio="xMidYMid slice"/></g>
        ${ytLogo(218, 52, 11)}
        <text x="240" y="57" font-family="Segoe UI, Arial, sans-serif" font-size="12" font-weight="800" letter-spacing="1.6" fill="#FFFFFF">NOW PLAYING  •  ${loop}</text>
        <text x="206" y="110" font-family="Segoe UI, Arial, sans-serif" font-size="38" font-weight="900" fill="#FFFFFF">${t}</text>
        <text x="206" y="144" font-family="Segoe UI, Arial, sans-serif" font-size="18" fill="${MUTED}">${a}  •  ${req}</text>
        ${playBtn(896, 104, 30, '#FFFFFF', '#0F0F0F')}
        <rect x="30" y="204" width="900" height="5" rx="2.5" fill="${TRACK}"/>
        <rect x="30" y="204" width="${fw}" height="5" rx="2.5" fill="${RED}"/>
        <circle cx="${30 + fw}" cy="206.5" r="7" fill="${RED}"/>
        <text x="30" y="234" font-family="Consolas, monospace" font-size="12.5" fill="#FFFFFF">${tStart}</text>
        <text x="480" y="234" text-anchor="middle" font-family="Consolas, monospace" font-size="12" font-weight="700" fill="${RED}">VOL ${vol}%</text>
        <text x="930" y="234" text-anchor="end" font-family="Consolas, monospace" font-size="12.5" fill="${MUTED}">${tEnd}</text>
      </g>
    </svg>`, 960);
  }

  if (key === 'yt_hero') {
    const fw = Math.round(896 * pct);
    return render(`<svg width="980" height="240" viewBox="0 0 980 240" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="#3F0A14"/><stop offset="60%" stop-color="${BG}"/><stop offset="100%" stop-color="#050505"/></linearGradient>
        <clipPath id="c"><rect width="980" height="240" rx="24"/></clipPath>
        <clipPath id="a"><rect x="772" y="28" width="166" height="150" rx="16"/></clipPath>
      </defs>
      <g clip-path="url(#c)">
        <rect width="980" height="240" fill="url(#g)"/>
        ${ytPill(42, 30, 38, 26)}
        <text x="92" y="48" font-family="Segoe UI, Arial, sans-serif" font-size="13.5" font-weight="800" letter-spacing="1.4" fill="#FFFFFF">Music  •  Now Playing</text>
        <text x="42" y="116" font-family="Segoe UI, Arial, sans-serif" font-size="42" font-weight="900" fill="#FFFFFF">${tShort}</text>
        <text x="42" y="150" font-family="Segoe UI, Arial, sans-serif" font-size="19" fill="${MUTED}">${a}  •  ${req}</text>
        <g clip-path="url(#a)"><image href="${art}" x="772" y="28" width="166" height="150" preserveAspectRatio="xMidYMid slice"/></g>
        <rect x="42" y="196" width="896" height="5" rx="2.5" fill="${TRACK}"/>
        <rect x="42" y="196" width="${fw}" height="5" rx="2.5" fill="${RED}"/>
        <circle cx="${42 + fw}" cy="198.5" r="6.5" fill="${RED}"/>
        <text x="42" y="222" font-family="Consolas, monospace" font-size="12" fill="#FFFFFF">${tStart}</text>
        <text x="938" y="222" text-anchor="end" font-family="Consolas, monospace" font-size="12" fill="${MUTED}">${tEnd}  •  VOL ${vol}%</text>
      </g>
    </svg>`, 980);
  }

  if (key === 'yt_mini') {
    const fw = Math.round(590 * pct);
    return render(`<svg width="900" height="148" viewBox="0 0 900 148" xmlns="http://www.w3.org/2000/svg">
      <defs><clipPath id="c"><rect width="900" height="148" rx="18"/></clipPath><clipPath id="a"><rect x="20" y="20" width="108" height="108" rx="10"/></clipPath></defs>
      <g clip-path="url(#c)">
        <rect width="900" height="148" fill="${CARD}"/>
        <rect x="1" y="1" width="898" height="146" rx="17" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="2"/>
        <g clip-path="url(#a)"><image href="${art}" x="20" y="20" width="108" height="108" preserveAspectRatio="xMidYMid slice"/></g>
        <text x="150" y="58" font-family="Segoe UI, Arial, sans-serif" font-size="27" font-weight="800" fill="#FFFFFF">${t}</text>
        <text x="150" y="84" font-family="Segoe UI, Arial, sans-serif" font-size="16" fill="${MUTED}">${a}  •  ${tStart} / ${tEnd}</text>
        <rect x="150" y="106" width="590" height="5" rx="2.5" fill="${TRACK}"/>
        <rect x="150" y="106" width="${fw}" height="5" rx="2.5" fill="${RED}"/>
        <circle cx="${150 + fw}" cy="108.5" r="5.5" fill="${RED}"/>
        ${playBtn(830, 74, 30, RED, '#FFFFFF')}
      </g>
    </svg>`, 900);
  }

  if (key === 'yt_cinema') {
    const fw = Math.round(912 * pct);
    return render(`<svg width="1000" height="260" viewBox="0 0 1000 260" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <filter id="b" filterUnits="userSpaceOnUse" x="-40" y="-40" width="1080" height="340"><feGaussianBlur stdDeviation="20"/></filter>
        <linearGradient id="ov" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#0F0F0F" stop-opacity="0.24"/><stop offset="100%" stop-color="#0F0F0F" stop-opacity="0.95"/></linearGradient>
        <clipPath id="c"><rect width="1000" height="260" rx="22"/></clipPath>
      </defs>
      <g clip-path="url(#c)">
        <rect width="1000" height="260" fill="${BG}"/>
        <image href="${art}" x="0" y="0" width="1000" height="260" preserveAspectRatio="xMidYMid slice" filter="url(#b)" opacity="0.62"/>
        <rect width="1000" height="260" fill="url(#ov)"/>
        ${ytPill(44, 32, 40, 26)}
        <text x="96" y="51" font-family="Segoe UI, Arial, sans-serif" font-size="13.5" font-weight="800" letter-spacing="1.4" fill="#FFFFFF">YOUTUBE MUSIC</text>
        <text x="956" y="51" text-anchor="end" font-family="Consolas, monospace" font-size="13" font-weight="700" fill="rgba(255,255,255,0.78)">VOL ${vol}%</text>
        <text x="44" y="140" font-family="Segoe UI, Arial, sans-serif" font-size="46" font-weight="900" fill="#FFFFFF">${tShort}</text>
        <text x="44" y="174" font-family="Segoe UI, Arial, sans-serif" font-size="19" fill="#E4E4E7">${a}  •  ${req}</text>
        <rect x="44" y="210" width="912" height="5" rx="2.5" fill="rgba(255,255,255,0.24)"/>
        <rect x="44" y="210" width="${fw}" height="5" rx="2.5" fill="${RED}"/>
        <circle cx="${44 + fw}" cy="212.5" r="7" fill="${RED}"/>
        <text x="44" y="236" font-family="Consolas, monospace" font-size="12" fill="#FFFFFF">${tStart}</text>
        <text x="956" y="236" text-anchor="end" font-family="Consolas, monospace" font-size="12" fill="${MUTED}">${tEnd}</text>
      </g>
    </svg>`, 1000);
  }

  if (key === 'yt_split') {
    const fw = Math.round(600 * pct);
    return render(`<svg width="980" height="230" viewBox="0 0 980 230" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="f" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="${BG}" stop-opacity="0"/><stop offset="72%" stop-color="${BG}" stop-opacity="0.9"/><stop offset="100%" stop-color="${BG}"/></linearGradient>
        <clipPath id="c"><rect width="980" height="230" rx="22"/></clipPath>
      </defs>
      <g clip-path="url(#c)">
        <rect width="980" height="230" fill="${BG}"/>
        <image href="${art}" x="0" y="0" width="320" height="230" preserveAspectRatio="xMidYMid slice"/>
        <rect x="140" y="0" width="180" height="230" fill="url(#f)"/>
        ${ytLogo(352, 48, 11)}
        <text x="374" y="53" font-family="Segoe UI, Arial, sans-serif" font-size="12" font-weight="800" letter-spacing="1.8" fill="${RED}">NOW PLAYING</text>
        <text x="940" y="53" text-anchor="end" font-family="Consolas, monospace" font-size="12" fill="${MUTED}">VOL ${vol}%</text>
        <text x="340" y="108" font-family="Segoe UI, Arial, sans-serif" font-size="38" font-weight="900" fill="#FFFFFF">${tShort}</text>
        <text x="340" y="142" font-family="Segoe UI, Arial, sans-serif" font-size="18" fill="${MUTED}">${a}  •  ${req}</text>
        <rect x="340" y="178" width="600" height="5" rx="2.5" fill="${TRACK}"/>
        <rect x="340" y="178" width="${fw}" height="5" rx="2.5" fill="${RED}"/>
        <circle cx="${340 + fw}" cy="180.5" r="6.5" fill="${RED}"/>
        <text x="340" y="204" font-family="Consolas, monospace" font-size="12" fill="${MUTED}">${tStart}</text>
        <text x="940" y="204" text-anchor="end" font-family="Consolas, monospace" font-size="12" fill="${MUTED}">${tEnd}</text>
      </g>
    </svg>`, 980);
  }

  if (key === 'yt_studio') {
    const split = Math.max(1, Math.round(40 * pct));
    return render(`<svg width="960" height="220" viewBox="0 0 960 220" xmlns="http://www.w3.org/2000/svg">
      <defs><clipPath id="c"><rect width="960" height="220" rx="22"/></clipPath><clipPath id="a"><rect x="30" y="26" width="102" height="102" rx="14"/></clipPath></defs>
      <g clip-path="url(#c)">
        <rect width="960" height="220" fill="${BG}"/>
        <g clip-path="url(#a)"><image href="${art}" x="30" y="26" width="102" height="102" preserveAspectRatio="xMidYMid slice"/></g>
        <text x="156" y="68" font-family="Segoe UI, Arial, sans-serif" font-size="32" font-weight="900" fill="#FFFFFF">${t}</text>
        <text x="156" y="98" font-family="Segoe UI, Arial, sans-serif" font-size="16" fill="${MUTED}">${a}  •  ${req}</text>
        ${ytLogo(908, 54, 13)}
        <text x="928" y="98" text-anchor="end" font-family="Consolas, monospace" font-size="12.5" fill="${MUTED}">${tStart} / ${tEnd}</text>
        <g>${eqBars(34, 166, 40, 8, 14.5, RED, split, '#2E2E2E')}</g>
      </g>
    </svg>`, 960);
  }

  if (key === 'yt_capsule') {
    const fw = Math.round(600 * pct);
    return render(`<svg width="940" height="160" viewBox="0 0 940 160" xmlns="http://www.w3.org/2000/svg">
      <defs><clipPath id="c"><rect width="940" height="160" rx="80"/></clipPath><clipPath id="a"><circle cx="82" cy="80" r="54"/></clipPath></defs>
      <g clip-path="url(#c)">
        <rect width="940" height="160" fill="${CARD}"/>
        <rect x="1.5" y="1.5" width="937" height="157" rx="78.5" fill="none" stroke="${RED}" stroke-opacity="0.55" stroke-width="2"/>
        <g clip-path="url(#a)"><image href="${art}" x="28" y="26" width="108" height="108" preserveAspectRatio="xMidYMid slice"/></g>
        <circle cx="82" cy="80" r="54" fill="none" stroke="${RED}" stroke-width="3"/>
        <text x="166" y="62" font-family="Segoe UI, Arial, sans-serif" font-size="29" font-weight="800" fill="#FFFFFF">${t}</text>
        <text x="166" y="88" font-family="Segoe UI, Arial, sans-serif" font-size="15.5" fill="${MUTED}">${a}  •  ${tStart} / ${tEnd}</text>
        <rect x="166" y="110" width="600" height="5" rx="2.5" fill="${TRACK}"/>
        <rect x="166" y="110" width="${fw}" height="5" rx="2.5" fill="${RED}"/>
        <circle cx="${166 + fw}" cy="112.5" r="6" fill="${RED}"/>
        ${playBtn(856, 80, 32, RED, '#FFFFFF')}
      </g>
    </svg>`, 940);
  }

  if (key === 'yt_frame') {
    const fw = Math.round(676 * pct);
    return render(`<svg width="960" height="230" viewBox="0 0 960 230" xmlns="http://www.w3.org/2000/svg">
      <defs><clipPath id="c"><rect width="960" height="230" rx="24"/></clipPath><clipPath id="a"><rect x="28" y="28" width="174" height="174" rx="14"/></clipPath></defs>
      <g clip-path="url(#c)">
        <rect width="960" height="230" fill="${BG}"/>
        <rect x="2" y="2" width="956" height="226" rx="22" fill="none" stroke="${RED}" stroke-width="2.5"/>
        <g clip-path="url(#a)"><image href="${art}" x="28" y="28" width="174" height="174" preserveAspectRatio="xMidYMid slice"/></g>
        <rect x="236" y="34" width="150" height="26" rx="13" fill="${RED}" fill-opacity="0.18"/>
        <text x="311" y="51" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="11" font-weight="800" letter-spacing="1.4" fill="${RED}">YOUTUBE MUSIC</text>
        ${ytLogo(908, 47, 13)}
        <text x="236" y="108" font-family="Segoe UI, Arial, sans-serif" font-size="38" font-weight="900" fill="#FFFFFF">${tShort}</text>
        <text x="236" y="142" font-family="Segoe UI, Arial, sans-serif" font-size="18" fill="${MUTED}">${a}  •  ${req}</text>
        <rect x="236" y="178" width="676" height="5" rx="2.5" fill="${TRACK}"/>
        <rect x="236" y="178" width="${fw}" height="5" rx="2.5" fill="${RED}"/>
        <circle cx="${236 + fw}" cy="180.5" r="6.5" fill="${RED}"/>
        <text x="236" y="204" font-family="Consolas, monospace" font-size="12" fill="${MUTED}">${tStart}</text>
        <text x="912" y="204" text-anchor="end" font-family="Consolas, monospace" font-size="12" fill="${MUTED}">${tEnd}  •  VOL ${vol}%</text>
      </g>
    </svg>`, 960);
  }

  // yt_queue — sleek Now Playing + compact Up Next queue panel
  if (key === 'yt_queue') {
    const fw = Math.round(526 * pct);
    const q = Array.isArray(data.queue) ? data.queue.slice(0, 3) : [];
    const qRows = q.length
      ? q.map((item, i) => {
          const y = 78 + i * 54;
          const qt = esc(trunc(item.title || 'Next Track', 22));
          const qa = esc(trunc(item.author || 'Artist', 20));
          const qd = esc(item.duration || 'LIVE');
          const active = i === 0;
          return `<rect x="614" y="${y}" width="340" height="44" rx="10" fill="${active ? 'rgba(255,0,51,0.14)' : 'rgba(255,255,255,0.04)'}"/>
            <text x="630" y="${y + 27}" font-family="Consolas, monospace" font-size="12" font-weight="700" fill="${active ? RED : MUTED}">${i + 1}</text>
            <text x="652" y="${y + 20}" font-family="Segoe UI, Arial, sans-serif" font-size="13.5" font-weight="${active ? '800' : '600'}" fill="#FFFFFF">${qt}</text>
            <text x="652" y="${y + 36}" font-family="Segoe UI, Arial, sans-serif" font-size="11" fill="${MUTED}">${qa}</text>
            <text x="940" y="${y + 27}" text-anchor="end" font-family="Consolas, monospace" font-size="11" fill="${MUTED}">${qd}</text>`;
        }).join('')
      : `<rect x="614" y="96" width="340" height="84" rx="12" fill="rgba(255,255,255,0.03)" stroke="rgba(255,255,255,0.08)" stroke-dasharray="5,4"/>
         <text x="784" y="135" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="14" font-weight="700" fill="#AAAAAA">Queue is empty</text>
         <text x="784" y="156" text-anchor="middle" font-family="Consolas, monospace" font-size="11" fill="#737373">Add songs to see Up Next</text>`;
    return render(`<svg width="980" height="252" viewBox="0 0 980 252" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${p.bgMid}" stop-opacity="0.65"/><stop offset="58%" stop-color="${BG}"/><stop offset="100%" stop-color="#090909"/></linearGradient>
        <clipPath id="c"><rect width="980" height="252" rx="22"/></clipPath>
        <clipPath id="a"><rect x="28" y="28" width="132" height="132" rx="14"/></clipPath>
      </defs>
      <g clip-path="url(#c)">
        <rect width="980" height="252" fill="${BG}"/>
        <rect width="980" height="252" fill="url(#g)"/>
        <rect x="1" y="1" width="978" height="250" rx="21" fill="none" stroke="rgba(255,255,255,0.09)" stroke-width="2"/>
        <g clip-path="url(#a)"><image href="${art}" x="28" y="28" width="132" height="132" preserveAspectRatio="xMidYMid slice"/></g>
        ${ytLogo(192, 46, 10)}
        <text x="212" y="51" font-family="Segoe UI, Arial, sans-serif" font-size="11.5" font-weight="800" letter-spacing="1.5" fill="${RED}">NOW PLAYING</text>
        <text x="182" y="96" font-family="Segoe UI, Arial, sans-serif" font-size="31" font-weight="900" fill="#FFFFFF">${tShort}</text>
        <text x="182" y="126" font-family="Segoe UI, Arial, sans-serif" font-size="16" fill="${MUTED}">${a}</text>
        <text x="182" y="150" font-family="Consolas, monospace" font-size="11.5" fill="rgba(255,255,255,0.58)">REQ ${req}  •  VOL ${vol}%</text>
        <rect x="28" y="190" width="526" height="5" rx="2.5" fill="${TRACK}"/>
        <rect x="28" y="190" width="${fw}" height="5" rx="2.5" fill="${RED}"/>
        <circle cx="${28 + fw}" cy="192.5" r="6.5" fill="${RED}"/>
        <text x="28" y="218" font-family="Consolas, monospace" font-size="12" fill="#FFFFFF">${tStart}</text>
        <text x="554" y="218" text-anchor="end" font-family="Consolas, monospace" font-size="12" fill="${MUTED}">${tEnd}</text>
        <line x1="590" y1="26" x2="590" y2="226" stroke="rgba(255,255,255,0.10)" stroke-width="1"/>
        <text x="616" y="48" font-family="Segoe UI, Arial, sans-serif" font-size="12" font-weight="800" letter-spacing="1.6" fill="#FFFFFF">UP NEXT</text>
        <rect x="880" y="32" width="74" height="22" rx="11" fill="${RED}" fill-opacity="0.18"/>
        <text x="917" y="47" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="10.5" font-weight="800" fill="${RED}">QUEUE</text>
        ${qRows}
      </g>
    </svg>`, 980);
  }

  // yt_upnext — wide card with sleek bottom Up Next strip
  if (key === 'yt_upnext') {
    const fw = Math.round(690 * pct);
    const nextLabel = esc(trunc(data.nextTitle || 'Queue is empty', 34));
    return render(`<svg width="960" height="248" viewBox="0 0 960 248" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <clipPath id="c"><rect width="960" height="248" rx="22"/></clipPath>
        <clipPath id="a"><rect x="28" y="24" width="144" height="144" rx="14"/></clipPath>
      </defs>
      <g clip-path="url(#c)">
        <rect width="960" height="248" fill="${BG}"/>
        <rect x="0" y="190" width="960" height="58" fill="#181818"/>
        <line x1="0" y1="190" x2="960" y2="190" stroke="rgba(255,255,255,0.08)" stroke-width="1"/>
        <rect x="1" y="1" width="958" height="246" rx="21" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="2"/>
        <g clip-path="url(#a)"><image href="${art}" x="28" y="24" width="144" height="144" preserveAspectRatio="xMidYMid slice"/></g>
        ${ytLogo(212, 46, 10)}
        <text x="232" y="51" font-family="Segoe UI, Arial, sans-serif" font-size="11.5" font-weight="800" letter-spacing="1.6" fill="#FFFFFF">YOUTUBE MUSIC</text>
        <text x="930" y="51" text-anchor="end" font-family="Consolas, monospace" font-size="12" fill="${MUTED}">VOL ${vol}%  •  ${loop}</text>
        <text x="200" y="96" font-family="Segoe UI, Arial, sans-serif" font-size="34" font-weight="900" fill="#FFFFFF">${t}</text>
        <text x="200" y="124" font-family="Segoe UI, Arial, sans-serif" font-size="17" fill="${MUTED}">${a}  •  ${req}</text>
        <rect x="200" y="152" width="690" height="5" rx="2.5" fill="${TRACK}"/>
        <rect x="200" y="152" width="${fw}" height="5" rx="2.5" fill="${RED}"/>
        <circle cx="${200 + fw}" cy="154.5" r="6" fill="${RED}"/>
        <text x="930" y="159" text-anchor="end" font-family="Consolas, monospace" font-size="11.5" fill="${MUTED}">${tEnd}</text>
        <rect x="28" y="207" width="76" height="24" rx="12" fill="${RED}"/>
        <text x="66" y="223" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="10.5" font-weight="800" letter-spacing="0.8" fill="#FFFFFF">UP NEXT</text>
        <text x="120" y="224" font-family="Segoe UI, Arial, sans-serif" font-size="15" font-weight="600" fill="#E4E4E7">${nextLabel}</text>
        <text x="930" y="224" text-anchor="end" font-family="Consolas, monospace" font-size="12" fill="${MUTED}">${tStart} / ${tEnd}</text>
      </g>
    </svg>`, 960);
  }

  // yt_vinyl — cover sleeve with grooved dark vinyl disc peeking right
  if (key === 'yt_vinyl') {
    const fw = Math.round(540 * pct);
    return render(`<svg width="960" height="240" viewBox="0 0 960 240" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${p.bgMid}" stop-opacity="0.7"/><stop offset="65%" stop-color="${BG}"/><stop offset="100%" stop-color="#050505"/></linearGradient>
        <clipPath id="c"><rect width="960" height="240" rx="24"/></clipPath>
        <clipPath id="a"><rect x="34" y="34" width="172" height="172" rx="14"/></clipPath>
      </defs>
      <g clip-path="url(#c)">
        <rect width="960" height="240" fill="${BG}"/>
        <rect width="960" height="240" fill="url(#g)"/>
        <circle cx="218" cy="120" r="82" fill="#0B0B0B" stroke="#262626" stroke-width="2"/>
        <circle cx="218" cy="120" r="64" fill="none" stroke="rgba(255,255,255,0.06)" stroke-width="1.5"/>
        <circle cx="218" cy="120" r="48" fill="none" stroke="rgba(255,255,255,0.06)" stroke-width="1.5"/>
        <circle cx="218" cy="120" r="28" fill="${RED}"/>
        <circle cx="218" cy="120" r="8" fill="#0F0F0F"/>
        <g clip-path="url(#a)"><image href="${art}" x="34" y="34" width="172" height="172" preserveAspectRatio="xMidYMid slice"/></g>
        <rect x="34" y="34" width="172" height="172" rx="14" fill="none" stroke="rgba(255,255,255,0.14)" stroke-width="1.5"/>
        ${ytLogo(352, 54, 10)}
        <text x="372" y="59" font-family="Segoe UI, Arial, sans-serif" font-size="11.5" font-weight="800" letter-spacing="1.6" fill="#FFFFFF">VINYL EDITION</text>
        <text x="340" y="108" font-family="Segoe UI, Arial, sans-serif" font-size="36" font-weight="900" fill="#FFFFFF">${tShort}</text>
        <text x="340" y="140" font-family="Segoe UI, Arial, sans-serif" font-size="17.5" fill="${MUTED}">${a}  •  ${req}</text>
        <rect x="340" y="176" width="540" height="5" rx="2.5" fill="${TRACK}"/>
        <rect x="340" y="176" width="${fw}" height="5" rx="2.5" fill="${RED}"/>
        <circle cx="${340 + fw}" cy="178.5" r="6.5" fill="${RED}"/>
        <text x="340" y="204" font-family="Consolas, monospace" font-size="12" fill="#FFFFFF">${tStart}</text>
        <text x="880" y="204" text-anchor="end" font-family="Consolas, monospace" font-size="12" fill="${MUTED}">${tEnd}  •  VOL ${vol}%</text>
      </g>
    </svg>`, 960);
  }

  // yt_orbit — circular cover wrapped in a crisp #FF0033 progress ring
  if (key === 'yt_orbit') {
    const r = 82;
    const circ = 2 * Math.PI * r;
    const dash = (circ * pct).toFixed(1);
    return render(`<svg width="940" height="230" viewBox="0 0 940 230" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#2B0910"/><stop offset="45%" stop-color="${BG}"/><stop offset="100%" stop-color="${BG}"/></linearGradient>
        <clipPath id="c"><rect width="940" height="230" rx="28"/></clipPath>
        <clipPath id="a"><circle cx="118" cy="115" r="68"/></clipPath>
      </defs>
      <g clip-path="url(#c)">
        <rect width="940" height="230" fill="url(#g)"/>
        <rect x="1" y="1" width="938" height="228" rx="27" fill="none" stroke="rgba(255,255,255,0.09)" stroke-width="2"/>
        <circle cx="118" cy="115" r="${r}" fill="none" stroke="${TRACK}" stroke-width="6"/>
        <circle cx="118" cy="115" r="${r}" fill="none" stroke="${RED}" stroke-width="6" stroke-linecap="round" stroke-dasharray="${dash} ${circ.toFixed(1)}" transform="rotate(-90 118 115)"/>
        <g clip-path="url(#a)"><image href="${art}" x="50" y="47" width="136" height="136" preserveAspectRatio="xMidYMid slice"/></g>
        ${ytLogo(256, 60, 10)}
        <text x="276" y="65" font-family="Segoe UI, Arial, sans-serif" font-size="11.5" font-weight="800" letter-spacing="1.6" fill="${RED}">YOUTUBE MUSIC  •  ORBIT</text>
        <text x="244" y="114" font-family="Segoe UI, Arial, sans-serif" font-size="38" font-weight="900" fill="#FFFFFF">${tShort}</text>
        <text x="244" y="146" font-family="Segoe UI, Arial, sans-serif" font-size="18" fill="${MUTED}">${a}  •  ${req}</text>
        <text x="244" y="182" font-family="Consolas, monospace" font-size="13" fill="#FFFFFF">${tStart}  <tspan fill="${MUTED}">/  ${tEnd}  •  VOL ${vol}%</tspan></text>
        ${playBtn(866, 115, 32, RED, '#FFFFFF')}
      </g>
    </svg>`, 940);
  }

  // yt_dock — sleek desktop YouTube Music bottom player bar
  if (key === 'yt_dock') {
    const fw = Math.round(980 * pct);
    const vf = Math.round(84 * Math.max(0.05, Math.min(1, vol / 100)));
    return render(`<svg width="980" height="128" viewBox="0 0 980 128" xmlns="http://www.w3.org/2000/svg">
      <defs><clipPath id="c"><rect width="980" height="128" rx="18"/></clipPath><clipPath id="a"><rect x="24" y="28" width="76" height="76" rx="10"/></clipPath></defs>
      <g clip-path="url(#c)">
        <rect width="980" height="128" fill="#121212"/>
        <rect x="0" y="0" width="980" height="5" fill="${TRACK}"/>
        <rect x="0" y="0" width="${fw}" height="5" fill="${RED}"/>
        <circle cx="${Math.min(972, Math.max(8, fw))}" cy="2.5" r="5" fill="${RED}"/>
        <g clip-path="url(#a)"><image href="${art}" x="24" y="28" width="76" height="76" preserveAspectRatio="xMidYMid slice"/></g>
        <text x="118" y="60" font-family="Segoe UI, Arial, sans-serif" font-size="22" font-weight="800" fill="#FFFFFF">${tShort}</text>
        <text x="118" y="84" font-family="Segoe UI, Arial, sans-serif" font-size="14" fill="${MUTED}">${a}</text>
        <polygon points="502,52 502,76 486,64" fill="#FFFFFF"/>
        <rect x="480" y="52" width="4" height="24" rx="2" fill="#FFFFFF"/>
        ${playBtn(540, 64, 24, '#FFFFFF', '#0F0F0F')}
        <polygon points="578,52 578,76 594,64" fill="#FFFFFF"/>
        <rect x="596" y="52" width="4" height="24" rx="2" fill="#FFFFFF"/>
        <text x="540" y="106" text-anchor="middle" font-family="Consolas, monospace" font-size="11.5" fill="${MUTED}">${tStart}  /  ${tEnd}</text>
        ${ytLogo(812, 64, 12)}
        <rect x="840" y="61" width="84" height="6" rx="3" fill="${TRACK}"/>
        <rect x="840" y="61" width="${vf}" height="6" rx="3" fill="${RED}"/>
        <circle cx="${840 + vf}" cy="64" r="5.5" fill="#FFFFFF"/>
        <text x="954" y="68" text-anchor="end" font-family="Consolas, monospace" font-size="11.5" fill="${MUTED}">${vol}%</text>
      </g>
    </svg>`, 980);
  }

  // yt_lyrics — centered synced lyrics vibe with sleek top header
  if (key === 'yt_lyrics') {
    const fw = Math.round(880 * pct);
    const lPrev = esc(trunc(data.lyricPrev || '♪  Feel the rhythm in the silence  ♪', 48));
    const lMain = esc(trunc(data.lyricLine || data.title || 'Now Playing on YouTube Music', 34));
    const lNext = esc(trunc(data.lyricNext || 'Every beat pulls you closer', 48));
    return render(`<svg width="960" height="260" viewBox="0 0 960 260" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${p.bgMid}"/><stop offset="65%" stop-color="#1A090D"/><stop offset="100%" stop-color="#0B0B0B"/></linearGradient>
        <clipPath id="c"><rect width="960" height="260" rx="24"/></clipPath>
        <clipPath id="a"><rect x="32" y="24" width="54" height="54" rx="10"/></clipPath>
      </defs>
      <g clip-path="url(#c)">
        <rect width="960" height="260" fill="url(#g)"/>
        <g clip-path="url(#a)"><image href="${art}" x="32" y="24" width="54" height="54" preserveAspectRatio="xMidYMid slice"/></g>
        <text x="100" y="48" font-family="Segoe UI, Arial, sans-serif" font-size="19" font-weight="800" fill="#FFFFFF">${t}</text>
        <text x="100" y="69" font-family="Segoe UI, Arial, sans-serif" font-size="13" fill="rgba(255,255,255,0.68)">${a}</text>
        ${ytLogo(912, 50, 12)}
        <text x="480" y="122" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="18" fill="rgba(255,255,255,0.45)">${lPrev}</text>
        <text x="480" y="160" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="30" font-weight="900" fill="#FFFFFF">${lMain}</text>
        <text x="480" y="192" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="17" fill="rgba(255,255,255,0.42)">${lNext}</text>
        <rect x="40" y="224" width="880" height="4" rx="2" fill="rgba(255,255,255,0.2)"/>
        <rect x="40" y="224" width="${fw}" height="4" rx="2" fill="${RED}"/>
        <circle cx="${40 + fw}" cy="226" r="5.5" fill="#FFFFFF"/>
      </g>
    </svg>`, 960);
  }

  // yt_radio — SuperMix / Radio pulse rings around circular artwork
  if (key === 'yt_radio') {
    const fw = Math.round(600 * pct);
    return render(`<svg width="960" height="230" viewBox="0 0 960 230" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <radialGradient id="rg" cx="122" cy="115" r="180" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="${RED}" stop-opacity="0.45"/><stop offset="100%" stop-color="${BG}" stop-opacity="0"/></radialGradient>
        <clipPath id="c"><rect width="960" height="230" rx="24"/></clipPath>
        <clipPath id="a"><circle cx="122" cy="115" r="58"/></clipPath>
      </defs>
      <g clip-path="url(#c)">
        <rect width="960" height="230" fill="${BG}"/>
        <rect width="960" height="230" fill="url(#rg)"/>
        <circle cx="122" cy="115" r="96" fill="none" stroke="${RED}" stroke-opacity="0.18" stroke-width="2"/>
        <circle cx="122" cy="115" r="78" fill="none" stroke="${RED}" stroke-opacity="0.35" stroke-width="2"/>
        <g clip-path="url(#a)"><image href="${art}" x="64" y="57" width="116" height="116" preserveAspectRatio="xMidYMid slice"/></g>
        <circle cx="122" cy="115" r="58" fill="none" stroke="${RED}" stroke-width="2.5"/>
        <rect x="260" y="38" width="116" height="24" rx="12" fill="${RED}"/>
        <text x="318" y="54" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="11" font-weight="800" letter-spacing="1.2" fill="#FFFFFF">YT RADIO</text>
        <text x="920" y="54" text-anchor="end" font-family="Consolas, monospace" font-size="12" fill="${MUTED}">VOL ${vol}%</text>
        <text x="260" y="114" font-family="Segoe UI, Arial, sans-serif" font-size="38" font-weight="900" fill="#FFFFFF">${tShort}</text>
        <text x="260" y="146" font-family="Segoe UI, Arial, sans-serif" font-size="18" fill="${MUTED}">${a}  •  ${req}</text>
        <rect x="260" y="178" width="600" height="5" rx="2.5" fill="${TRACK}"/>
        <rect x="260" y="178" width="${fw}" height="5" rx="2.5" fill="${RED}"/>
        <circle cx="${260 + fw}" cy="180.5" r="6" fill="${RED}"/>
        <text x="920" y="185" text-anchor="end" font-family="Consolas, monospace" font-size="12" fill="${MUTED}">${tEnd}</text>
      </g>
    </svg>`, 960);
  }

  // yt_bento — modern 2-tile bento card
  if (key === 'yt_bento') {
    const fw = Math.round(620 * pct);
    return render(`<svg width="960" height="226" viewBox="0 0 960 226" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <clipPath id="a"><rect x="18" y="18" width="190" height="190" rx="22"/></clipPath>
      </defs>
      <rect width="960" height="226" rx="26" fill="#070707"/>
      <g clip-path="url(#a)"><image href="${art}" x="18" y="18" width="190" height="190" preserveAspectRatio="xMidYMid slice"/></g>
      <rect x="18" y="18" width="190" height="190" rx="22" fill="none" stroke="rgba(255,255,255,0.12)" stroke-width="1.5"/>
      <rect x="224" y="18" width="718" height="190" rx="22" fill="${CARD}" stroke="rgba(255,255,255,0.08)" stroke-width="1.5"/>
      ${ytPill(256, 44, 34, 22)}
      <text x="300" y="60" font-family="Segoe UI, Arial, sans-serif" font-size="12" font-weight="800" letter-spacing="1.4" fill="#FFFFFF">YOUTUBE MUSIC</text>
      <rect x="826" y="42" width="84" height="24" rx="12" fill="rgba(255,255,255,0.07)"/>
      <text x="868" y="58" text-anchor="middle" font-family="Consolas, monospace" font-size="11.5" font-weight="700" fill="${MUTED}">VOL ${vol}%</text>
      <text x="256" y="110" font-family="Segoe UI, Arial, sans-serif" font-size="36" font-weight="900" fill="#FFFFFF">${tShort}</text>
      <text x="256" y="138" font-family="Segoe UI, Arial, sans-serif" font-size="17" fill="${MUTED}">${a}  •  ${req}</text>
      <rect x="256" y="168" width="620" height="5" rx="2.5" fill="${TRACK}"/>
      <rect x="256" y="168" width="${fw}" height="5" rx="2.5" fill="${RED}"/>
      <circle cx="${256 + fw}" cy="170.5" r="6" fill="${RED}"/>
      <text x="910" y="175" text-anchor="end" font-family="Consolas, monospace" font-size="11.5" fill="${MUTED}">${tEnd}</text>
    </svg>`, 960);
  }

  // yt_horizon — minimal card with full-width bottom red progress ribbon
  if (key === 'yt_horizon') {
    const fw = Math.round(960 * pct);
    return render(`<svg width="960" height="190" viewBox="0 0 960 190" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <clipPath id="c"><rect width="960" height="190" rx="20"/></clipPath>
        <clipPath id="a"><rect x="30" y="28" width="124" height="124" rx="12"/></clipPath>
      </defs>
      <g clip-path="url(#c)">
        <rect width="960" height="190" fill="${BG}"/>
        <g clip-path="url(#a)"><image href="${art}" x="30" y="28" width="124" height="124" preserveAspectRatio="xMidYMid slice"/></g>
        <text x="180" y="76" font-family="Segoe UI, Arial, sans-serif" font-size="36" font-weight="900" fill="#FFFFFF">${t}</text>
        <text x="180" y="110" font-family="Segoe UI, Arial, sans-serif" font-size="18" fill="${MUTED}">${a}  •  ${req}</text>
        ${ytLogo(904, 62, 13)}
        <text x="926" y="112" text-anchor="end" font-family="Consolas, monospace" font-size="13" fill="${MUTED}">${tStart} / ${tEnd}</text>
        <rect x="0" y="182" width="960" height="8" fill="${TRACK}"/>
        <rect x="0" y="182" width="${fw}" height="8" fill="${RED}"/>
      </g>
    </svg>`, 960);
  }

  // yt_island — Dynamic Island floating pill bar
  if (key === 'yt_island') {
    const split = Math.max(1, Math.round(6 * pct));
    return render(`<svg width="860" height="124" viewBox="0 0 860 124" xmlns="http://www.w3.org/2000/svg">
      <defs><clipPath id="a"><circle cx="66" cy="62" r="38"/></clipPath></defs>
      <rect x="8" y="8" width="844" height="108" rx="54" fill="#090909" stroke="rgba(255,255,255,0.14)" stroke-width="1.5"/>
      <g clip-path="url(#a)"><image href="${art}" x="28" y="24" width="76" height="76" preserveAspectRatio="xMidYMid slice"/></g>
      <text x="126" y="56" font-family="Segoe UI, Arial, sans-serif" font-size="25" font-weight="800" fill="#FFFFFF">${tShort}</text>
      <text x="126" y="82" font-family="Segoe UI, Arial, sans-serif" font-size="14.5" fill="${MUTED}">${a}  •  ${tStart} / ${tEnd}</text>
      <g>${eqBars(704, 62, 6, 5, 6, RED, split, '#333333')}</g>
      ${ytLogo(804, 62, 13)}
    </svg>`, 860);
  }

  // yt_neon — pure OLED black with subtle glowing red accent strip
  if (key === 'yt_neon') {
    const fw = Math.round(660 * pct);
    return render(`<svg width="960" height="220" viewBox="0 0 960 220" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <filter id="glow" filterUnits="userSpaceOnUse" x="0" y="0" width="960" height="220"><feGaussianBlur stdDeviation="8" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
        <clipPath id="c"><rect width="960" height="220" rx="22"/></clipPath>
        <clipPath id="a"><rect x="34" y="34" width="152" height="152" rx="14"/></clipPath>
      </defs>
      <g clip-path="url(#c)">
        <rect width="960" height="220" fill="#050505"/>
        <rect x="0" y="0" width="7" height="220" fill="${RED}"/>
        <rect x="1" y="1" width="958" height="218" rx="21" fill="none" stroke="${RED}" stroke-opacity="0.35" stroke-width="1.5"/>
        <g clip-path="url(#a)"><image href="${art}" x="34" y="34" width="152" height="152" preserveAspectRatio="xMidYMid slice"/></g>
        <text x="218" y="54" font-family="Segoe UI, Arial, sans-serif" font-size="11.5" font-weight="800" letter-spacing="2" fill="${RED}">OLED  •  YOUTUBE MUSIC</text>
        <text x="920" y="54" text-anchor="end" font-family="Consolas, monospace" font-size="12" fill="${MUTED}">VOL ${vol}%</text>
        <text x="218" y="106" font-family="Segoe UI, Arial, sans-serif" font-size="38" font-weight="900" fill="#FFFFFF">${tShort}</text>
        <text x="218" y="138" font-family="Segoe UI, Arial, sans-serif" font-size="17.5" fill="${MUTED}">${a}  •  ${req}</text>
        <rect x="218" y="172" width="660" height="4" rx="2" fill="#222222"/>
        <rect x="218" y="172" width="${fw}" height="4" rx="2" fill="${RED}" filter="url(#glow)"/>
        <circle cx="${218 + fw}" cy="174" r="6" fill="#FFFFFF"/>
        <text x="926" y="178" text-anchor="end" font-family="Consolas, monospace" font-size="11.5" fill="${MUTED}">${tEnd}</text>
      </g>
    </svg>`, 960);
  }

  // yt_duo — right-side full-bleed artwork fading into crisp left dark panel
  if (key === 'yt_duo') {
    const fw = Math.round(580 * pct);
    return render(`<svg width="980" height="230" viewBox="0 0 980 230" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="f" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="${BG}"/><stop offset="45%" stop-color="${BG}" stop-opacity="0.78"/><stop offset="100%" stop-color="${BG}" stop-opacity="0"/></linearGradient>
        <clipPath id="c"><rect width="980" height="230" rx="22"/></clipPath>
      </defs>
      <g clip-path="url(#c)">
        <rect width="980" height="230" fill="${BG}"/>
        <image href="${art}" x="620" y="0" width="360" height="230" preserveAspectRatio="xMidYMid slice"/>
        <rect x="620" y="0" width="220" height="230" fill="url(#f)"/>
        ${ytPill(40, 34, 34, 22)}
        <text x="86" y="50" font-family="Segoe UI, Arial, sans-serif" font-size="12" font-weight="800" letter-spacing="1.6" fill="#FFFFFF">NOW PLAYING</text>
        <text x="40" y="108" font-family="Segoe UI, Arial, sans-serif" font-size="40" font-weight="900" fill="#FFFFFF">${tShort}</text>
        <text x="40" y="140" font-family="Segoe UI, Arial, sans-serif" font-size="18" fill="${MUTED}">${a}  •  ${req}</text>
        <rect x="40" y="176" width="580" height="5" rx="2.5" fill="${TRACK}"/>
        <rect x="40" y="176" width="${fw}" height="5" rx="2.5" fill="${RED}"/>
        <circle cx="${40 + fw}" cy="178.5" r="6" fill="${RED}"/>
        <text x="40" y="204" font-family="Consolas, monospace" font-size="12" fill="#FFFFFF">${tStart}</text>
        <text x="620" y="204" text-anchor="end" font-family="Consolas, monospace" font-size="12" fill="${MUTED}">${tEnd}  •  VOL ${vol}%</text>
      </g>
    </svg>`, 980);
  }

  // yt_wave_pro — tall sleek waveform visualizer with dynamic cover wash
  if (key === 'yt_wave_pro') {
    const split = Math.max(1, Math.round(32 * pct));
    return render(`<svg width="960" height="248" viewBox="0 0 960 248" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${p.bgMid}"/><stop offset="100%" stop-color="#0A0A0A"/></linearGradient>
        <clipPath id="c"><rect width="960" height="248" rx="24"/></clipPath>
        <clipPath id="a"><rect x="30" y="28" width="108" height="108" rx="14"/></clipPath>
      </defs>
      <g clip-path="url(#c)">
        <rect width="960" height="248" fill="url(#g)"/>
        <g clip-path="url(#a)"><image href="${art}" x="30" y="28" width="108" height="108" preserveAspectRatio="xMidYMid slice"/></g>
        <text x="160" y="68" font-family="Segoe UI, Arial, sans-serif" font-size="34" font-weight="900" fill="#FFFFFF">${t}</text>
        <text x="160" y="98" font-family="Segoe UI, Arial, sans-serif" font-size="17" fill="rgba(255,255,255,0.72)">${a}  •  ${req}</text>
        <rect x="822" y="42" width="104" height="28" rx="14" fill="rgba(0,0,0,0.45)"/>
        <text x="874" y="60" text-anchor="middle" font-family="Consolas, monospace" font-size="12" font-weight="700" fill="#FFFFFF">${tStart} / ${tEnd}</text>
        <g>${eqBars(34, 182, 32, 10, 18.2, RED, split, 'rgba(255,255,255,0.22)')}</g>
        <text x="34" y="226" font-family="Segoe UI, Arial, sans-serif" font-size="11" font-weight="800" letter-spacing="1.6" fill="rgba(255,255,255,0.55)">YOUTUBE MUSIC  •  VOL ${vol}%</text>
      </g>
    </svg>`, 960);
  }

  // yt_spotlight — centered spotlight cover + symmetrical metadata
  if (key === 'yt_spotlight') {
    const fw = Math.round(520 * pct);
    return render(`<svg width="960" height="256" viewBox="0 0 960 256" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <radialGradient id="sp" cx="480" cy="90" r="340" gradientUnits="userSpaceOnUse"><stop offset="0%" stop-color="${RED}" stop-opacity="0.34"/><stop offset="60%" stop-color="${p.bgMid}" stop-opacity="0.28"/><stop offset="100%" stop-color="#090909" stop-opacity="0"/></radialGradient>
        <clipPath id="c"><rect width="960" height="256" rx="24"/></clipPath>
        <clipPath id="a"><rect x="434" y="22" width="92" height="92" rx="16"/></clipPath>
      </defs>
      <g clip-path="url(#c)">
        <rect width="960" height="256" fill="#0B0B0B"/>
        <rect width="960" height="256" fill="url(#sp)"/>
        <g clip-path="url(#a)"><image href="${art}" x="434" y="22" width="92" height="92" preserveAspectRatio="xMidYMid slice"/></g>
        <rect x="434" y="22" width="92" height="92" rx="16" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="1.5"/>
        ${ytLogo(40, 38, 11)}
        <text x="920" y="42" text-anchor="end" font-family="Consolas, monospace" font-size="11.5" fill="${MUTED}">VOL ${vol}%</text>
        <text x="480" y="156" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="34" font-weight="900" fill="#FFFFFF">${tShort}</text>
        <text x="480" y="182" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="16" fill="${MUTED}">${a}  •  ${req}</text>
        <text x="200" y="218" text-anchor="end" font-family="Consolas, monospace" font-size="12" fill="${MUTED}">${tStart}</text>
        <rect x="220" y="211" width="520" height="5" rx="2.5" fill="${TRACK}"/>
        <rect x="220" y="211" width="${fw}" height="5" rx="2.5" fill="${RED}"/>
        <circle cx="${220 + fw}" cy="213.5" r="6" fill="${RED}"/>
        <text x="760" y="218" font-family="Consolas, monospace" font-size="12" fill="${MUTED}">${tEnd}</text>
      </g>
    </svg>`, 960);
  }

  // yt_ribbon — sleek diagonal red accent ribbon with crisp angled art
  if (key === 'yt_ribbon') {
    const fw = Math.round(620 * pct);
    return render(`<svg width="960" height="224" viewBox="0 0 960 224" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <clipPath id="c"><rect width="960" height="224" rx="22"/></clipPath>
        <clipPath id="a"><polygon points="0,0 264,0 218,224 0,224"/></clipPath>
      </defs>
      <g clip-path="url(#c)">
        <rect width="960" height="224" fill="${BG}"/>
        <polygon points="0,0 276,0 230,224 0,224" fill="${RED}"/>
        <g clip-path="url(#a)"><image href="${art}" x="0" y="0" width="264" height="224" preserveAspectRatio="xMidYMid slice"/></g>
        ${ytLogo(296, 48, 10)}
        <text x="316" y="53" font-family="Segoe UI, Arial, sans-serif" font-size="12" font-weight="800" letter-spacing="1.6" fill="#FFFFFF">YOUTUBE MUSIC</text>
        <text x="920" y="53" text-anchor="end" font-family="Consolas, monospace" font-size="12" fill="${MUTED}">VOL ${vol}%</text>
        <text x="284" y="108" font-family="Segoe UI, Arial, sans-serif" font-size="38" font-weight="900" fill="#FFFFFF">${tShort}</text>
        <text x="284" y="140" font-family="Segoe UI, Arial, sans-serif" font-size="17.5" fill="${MUTED}">${a}  •  ${req}</text>
        <rect x="284" y="172" width="620" height="5" rx="2.5" fill="${TRACK}"/>
        <rect x="284" y="172" width="${fw}" height="5" rx="2.5" fill="${RED}"/>
        <circle cx="${284 + fw}" cy="174.5" r="6" fill="${RED}"/>
        <text x="284" y="198" font-family="Consolas, monospace" font-size="12" fill="${MUTED}">${tStart}</text>
        <text x="904" y="198" text-anchor="end" font-family="Consolas, monospace" font-size="12" fill="${MUTED}">${tEnd}</text>
      </g>
    </svg>`, 960);
  }

  // yt_glass (default)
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
      <rect width="960" height="230" fill="#0F0F0F" opacity="0.60"/>
      <rect x="1.5" y="1.5" width="957" height="227" rx="22.5" fill="none" stroke="rgba(255,255,255,0.2)" stroke-width="1.5"/>
      <g clip-path="url(#a)"><image href="${art}" x="30" y="30" width="170" height="170" preserveAspectRatio="xMidYMid slice"/></g>
      <text x="230" y="74" font-family="Segoe UI, Arial, sans-serif" font-size="12" font-weight="800" letter-spacing="1.8" fill="${RED}">YT MUSIC GLASS</text>
      <text x="230" y="120" font-family="Segoe UI, Arial, sans-serif" font-size="36" font-weight="900" fill="#FFFFFF">${tShort}</text>
      <text x="230" y="152" font-family="Segoe UI, Arial, sans-serif" font-size="18" fill="${MUTED}">${a}  •  ${req}</text>
      <rect x="230" y="182" width="600" height="5" rx="2.5" fill="${TRACK}"/>
      <rect x="230" y="182" width="${fw}" height="5" rx="2.5" fill="${RED}"/>
      <circle cx="${230 + fw}" cy="184.5" r="6" fill="${RED}"/>
      ${playBtn(892, 178, 26, RED, '#FFFFFF')}
    </g>
  </svg>`, 960);
}

module.exports = { renderYoutubeCard };

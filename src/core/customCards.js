const { Resvg } = require('@resvg/resvg-js');

function escXml(s) {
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

function clamp(v, lo = 0, hi = 255) {
  return Math.max(lo, Math.min(hi, Math.round(v)));
}

function rgbToHex(r, g, b) {
  return '#' + [r, g, b].map((x) => clamp(x).toString(16).padStart(2, '0')).join('');
}

function mixHex(a, b, t) {
  const pa = parseInt(a.slice(1), 16);
  const pb = parseInt(b.slice(1), 16);
  const r = ((pa >> 16) & 255) * (1 - t) + ((pb >> 16) & 255) * t;
  const g = ((pa >> 8) & 255) * (1 - t) + ((pb >> 8) & 255) * t;
  const bl = (pa & 255) * (1 - t) + (pb & 255) * t;
  return rgbToHex(r, g, bl);
}

function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  let h = 0, s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    switch (max) {
      case r: h = (g - b) / d + (g < b ? 6 : 0); break;
      case g: h = (b - r) / d + 2; break;
      case b: h = (r - g) / d + 4; break;
    }
    h /= 6;
  }
  return [h, s, l];
}

function hslToHex(h, s, l) {
  const hue2rgb = (p, q, t) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  let r, g, b;
  if (s === 0) { r = g = b = l; }
  else {
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    r = hue2rgb(p, q, h + 1 / 3);
    g = hue2rgb(p, q, h);
    b = hue2rgb(p, q, h - 1 / 3);
  }
  return rgbToHex(r * 255, g * 255, b * 255);
}

/**
 * Extract dynamic Dark/Light semantic palette from ANY thumbnail data URI.
 */
function extractPaletteFromDataUri(dataUri, mode = 'dark') {
  const isLight = mode === 'light';
  let avgHex = '#334155', vh = 0.66, vs = 0.72, vl = 0.60, s2Score = -1, ar = 168, ag = 85, ab = 247;
  try {
    const probe = `<svg width="24" height="24" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><image href="${dataUri}" x="0" y="0" width="24" height="24" preserveAspectRatio="xMidYMid slice"/></svg>`;
    const rendered = new Resvg(probe, { fitTo: { mode: 'width', value: 24 } }).render();
    const px = rendered.pixels;
    let sr = 0, sg = 0, sb = 0, count = 0;
    let bestScore = -1, vr = 99, vg = 102, vb = 241;
    const buckets = new Map();

    for (let i = 0; i < px.length; i += 4) {
      if (px[i + 3] < 180) continue;
      const r = px[i], g = px[i + 1], b = px[i + 2];
      sr += r; sg += g; sb += b; count++;
      const [, s, l] = rgbToHsl(r, g, b);
      const vibScore = s * (1 - Math.abs(l - 0.52) * 1.45);
      if (vibScore > bestScore) { bestScore = vibScore; vr = r; vg = g; vb = b; }
      const key = `${r >> 5}_${g >> 5}_${b >> 5}`;
      if (!buckets.has(key)) buckets.set(key, { c: 0, r: 0, g: 0, b: 0 });
      const bk = buckets.get(key);
      bk.c++; bk.r += r; bk.g += g; bk.b += b;
    }

    if (count) {
      avgHex = rgbToHex(sr / count, sg / count, sb / count);
      [vh, vs, vl] = rgbToHsl(vr, vg, vb);
      for (const bk of buckets.values()) {
        const rr = bk.r / bk.c, gg = bk.g / bk.c, bb = bk.b / bk.c;
        const [h, s, l] = rgbToHsl(rr, gg, bb);
        const hueDist = Math.min(Math.abs(h - vh), 1 - Math.abs(h - vh));
        const score = s * (0.4 + hueDist) * Math.min(1, bk.c / 14) * (1 - Math.abs(l - 0.55));
        if (score > s2Score && hueDist > 0.08) { s2Score = score; ar = rr; ag = gg; ab = bb; }
      }
    }
  } catch {
    // Use fallback hue
  }

  const accent = isLight
    ? hslToHex(vh, Math.max(0.58, Math.min(0.88, vs)), Math.max(0.38, Math.min(0.50, vl)))
    : hslToHex(vh, Math.max(0.56, Math.min(0.92, vs)), Math.max(0.56, Math.min(0.68, vl)));
  const accent2 = s2Score > 0 ? rgbToHex(ar, ag, ab) : hslToHex((vh + 0.1) % 1, Math.max(0.55, vs), isLight ? 0.48 : 0.64);
  const accentText = isLight
    ? hslToHex(vh, Math.max(0.45, Math.min(0.80, vs)), 0.34)
    : hslToHex(vh, Math.max(0.42, Math.min(0.85, vs)), 0.80);

  const bgBase = isLight
    ? hslToHex(vh, Math.min(0.28, Math.max(0.10, vs * 0.32)), 0.94)
    : hslToHex(vh, Math.min(0.46, Math.max(0.22, vs * 0.6)), 0.08);
  const bgSoft = isLight
    ? hslToHex(vh, Math.min(0.24, Math.max(0.08, vs * 0.26)), 0.88)
    : hslToHex(vh, Math.min(0.42, Math.max(0.20, vs * 0.55)), 0.14);
  const bgMid = mixHex(avgHex, bgSoft, isLight ? 0.55 : 0.35);

  return {
    isLight,
    accent,
    accent2,
    accentText,
    accentInk: isLight ? '#FFFFFF' : bgBase,
    bg: bgBase,
    bgSoft,
    bgMid,
    veil: isLight ? bgBase : bgBase,
    veilOp: isLight ? '0.68' : '0.54',
    veilStrongOp: isLight ? '0.80' : '0.64',
    panel: isLight ? 'rgba(255,255,255,0.58)' : 'rgba(255,255,255,0.09)',
    border: isLight ? 'rgba(15,23,42,0.12)' : 'rgba(255,255,255,0.20)',
    borderStrong: isLight ? 'rgba(15,23,42,0.18)' : 'rgba(255,255,255,0.32)',
    text: isLight ? hslToHex(vh, Math.min(0.32, vs * 0.35), 0.12) : '#FFFFFF',
    textSub: isLight ? hslToHex(vh, Math.min(0.18, vs * 0.20), 0.36) : 'rgba(255,255,255,0.78)',
    textMuted: isLight ? 'rgba(15,23,42,0.56)' : 'rgba(255,255,255,0.62)',
    trackBg: isLight ? 'rgba(15,23,42,0.14)' : 'rgba(255,255,255,0.20)',
    chipBg: isLight ? 'rgba(15,23,42,0.08)' : 'rgba(255,255,255,0.14)',
    wmColor: isLight ? hslToHex(vh, Math.min(0.30, vs * 0.32), 0.20) : '#FFFFFF',
    wmOp: isLight ? '0.06' : '0.06',
    thumbKnob: isLight ? hslToHex(vh, Math.min(0.35, vs * 0.4), 0.14) : '#FFFFFF',
  };
}

function fallbackArtUri(c1 = '#312E81', c2 = '#6366F1', c3 = '#A855F7', orb = '#FFFBEB') {
  const svg = `<svg width="600" height="600" viewBox="0 0 600 600" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${c1}"/><stop offset="52%" stop-color="${c2}"/><stop offset="100%" stop-color="${c3}"/>
      </linearGradient>
      <radialGradient id="glow" cx="65%" cy="31%" r="42%">
        <stop offset="0%" stop-color="${orb}" stop-opacity="0.92"/><stop offset="100%" stop-color="${c2}" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="600" height="600" fill="url(#g)"/>
    <circle cx="390" cy="185" r="175" fill="url(#glow)"/>
    <circle cx="390" cy="185" r="82" fill="${orb}" opacity="0.93"/>
    <path d="M0 405 Q150 315 300 398 T600 365 L600 600 L0 600 Z" fill="#050814" opacity="0.34"/>
    <path d="M0 475 Q180 390 360 462 T600 426 L600 600 L0 600 Z" fill="#020617" opacity="0.62"/>
  </svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
}

async function fetchArtDataUri(url, fallbackColors) {
  if (!url || !/^https?:\/\//i.test(url)) return fallbackArtUri(...fallbackColors);
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return fallbackArtUri(...fallbackColors);
    const buf = Buffer.from(await res.arrayBuffer());
    if (!buf.length || buf.length > 8 * 1024 * 1024) return fallbackArtUri(...fallbackColors);
    const mime = res.headers.get('content-type')?.split(';')[0] || 'image/jpeg';
    return `data:${mime};base64,${buf.toString('base64')}`;
  } catch {
    return fallbackArtUri(...fallbackColors);
  }
}

function eqBars(x, cy, count, w, gap, color, splitAt = 999, dimColor = 'rgba(255,255,255,0.26)') {
  const heights = [14, 24, 12, 38, 22, 48, 18, 34, 52, 26, 42, 16, 50, 30, 40, 20, 44, 28, 36, 16, 46, 24, 34, 18];
  let out = '';
  for (let i = 0; i < count; i++) {
    const h = heights[i % heights.length];
    out += `<rect x="${x + i * (w + gap)}" y="${cy - h / 2}" width="${w}" height="${h}" rx="${w / 2}" fill="${i < splitAt ? color : dimColor}"/>`;
  }
  return out;
}

function renderSvg(svg, width) {
  return new Resvg(svg, { fitTo: { mode: 'width', value: width } }).render().asPng();
}

/**
 * Render one of the 12 translucent Landscape / Panorama App-UI cards (by Astrix)
 * in either Dark or Light mode, dynamically colored from the track thumbnail.
 */
async function renderCustomCard(key, data = {}) {
  const mode = 'dark';
  const titleShort = escXml(trunc(data.title || 'Unknown Track', 24));
  const title = escXml(trunc(data.title || 'Unknown Track', 30));
  const titleLong = escXml(trunc(data.title || 'Unknown Track', 38));
  const author = escXml(trunc(data.author || 'Unknown Artist', 34));
  const req = escXml(trunc(data.requester || 'Listener', 22));
  const tStart = escXml(data.timeStart || '0:00');
  const tEnd = escXml(data.timeEnd || '3:30');
  const pct = Math.max(0.03, Math.min(1, Number(data.progressBar ?? 35) / 100));
  const vol = Math.round(data.volumeBar ?? 80);
  const loopLabel = escXml(String(data.loop || 'off').toUpperCase());

  // 1. PILL DOCK (960 x 140)
  if (key === 'pill_dock') {
    const art = await fetchArtDataUri(data.thumbnail, ['#065F46', '#10B981', '#22D3EE', '#ECFDF5']);
    const p = extractPaletteFromDataUri(art, mode);
    const barW = 580, fw = Math.round(barW * pct);
    return renderSvg(`<svg width="960" height="140" viewBox="0 0 960 140" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <filter id="bgb" filterUnits="userSpaceOnUse" x="-40" y="-40" width="1040" height="220"><feGaussianBlur stdDeviation="24"/></filter>
    <linearGradient id="ag" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="${p.accent}"/><stop offset="100%" stop-color="${p.accent2}"/></linearGradient>
    <clipPath id="card"><rect width="960" height="140" rx="70"/></clipPath>
    <clipPath id="circleArt"><circle cx="72" cy="70" r="46"/></clipPath>
  </defs>
  <g clip-path="url(#card)">
    <rect width="960" height="140" fill="${p.bg}"/>
    <image href="${art}" x="0" y="0" width="960" height="140" preserveAspectRatio="xMidYMid slice" filter="url(#bgb)" opacity="${p.isLight ? '0.35' : '0.62'}"/>
    <rect width="960" height="140" fill="${p.veil}" opacity="${p.veilOp}"/>
    <rect x="1.2" y="1.2" width="957.6" height="137.6" rx="68.8" fill="none" stroke="${p.border}" stroke-width="1.8"/>
    <g clip-path="url(#circleArt)"><image href="${art}" x="26" y="24" width="92" height="92" preserveAspectRatio="xMidYMid slice"/></g>
    <circle cx="72" cy="70" r="46" fill="none" stroke="${p.accent}" stroke-width="2.5" stroke-opacity="0.88"/>
    <text x="142" y="58" font-family="Segoe UI, Arial, sans-serif" font-size="27" font-weight="700" fill="${p.text}">${titleLong}</text>
    <text x="142" y="84" font-family="Segoe UI, Arial, sans-serif" font-size="15" font-weight="500" fill="${p.accentText}">${author}  •  ${tStart} / ${tEnd}</text>
    <rect x="142" y="102" width="${barW}" height="5" rx="2.5" fill="${p.trackBg}"/>
    <rect x="142" y="102" width="${fw}" height="5" rx="2.5" fill="url(#ag)"/>
    <circle cx="${142 + fw}" cy="104.5" r="5.5" fill="${p.thumbKnob}"/>
    <g transform="translate(766 46)">${eqBars(0, 24, 6, 5, 5, p.accent, Math.max(1, Math.round(6 * pct)), p.trackBg)}</g>
    <circle cx="888" cy="70" r="28" fill="url(#ag)"/>
    <polygon points="881,57 881,83 901,70" fill="${p.accentInk}"/>
  </g>
</svg>`, 960);
  }

  // 2. LIQUID GLASS (920 x 270)
  if (key === 'liquid_glass') {
    const art = await fetchArtDataUri(data.thumbnail, ['#881337', '#E11D48', '#FB7185', '#FFF1F2']);
    const p = extractPaletteFromDataUri(art, mode);
    const barW = 700, fw = Math.round(barW * pct);
    const glassStart = p.isLight ? 'rgba(255,255,255,0.68)' : 'rgba(255,255,255,0.18)';
    const glassEnd = p.isLight ? 'rgba(255,255,255,0.44)' : `${p.bg}66`;
    return renderSvg(`<svg width="920" height="270" viewBox="0 0 920 270" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <filter id="blur" filterUnits="userSpaceOnUse" x="-40" y="-40" width="1000" height="350"><feGaussianBlur stdDeviation="28"/></filter>
    <linearGradient id="glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${glassStart}"/><stop offset="100%" stop-color="${glassEnd}"/></linearGradient>
    <clipPath id="card"><rect width="920" height="270" rx="34"/></clipPath>
    <clipPath id="art"><rect x="38" y="36" width="104" height="104" rx="20"/></clipPath>
  </defs>
  <g clip-path="url(#card)">
    <rect width="920" height="270" fill="${p.bg}"/>
    <image href="${art}" x="0" y="0" width="920" height="270" preserveAspectRatio="xMidYMid slice" filter="url(#blur)" opacity="${p.isLight ? '0.45' : '0.88'}"/>
    <rect width="920" height="270" fill="${p.veil}" opacity="${p.isLight ? '0.42' : '0.28'}"/>
    <rect x="14" y="14" width="892" height="242" rx="26" fill="url(#glass)" stroke="${p.borderStrong}" stroke-width="1.4"/>
    <g clip-path="url(#art)"><image href="${art}" x="38" y="36" width="104" height="104" preserveAspectRatio="xMidYMid slice"/></g>
    <rect x="38" y="36" width="104" height="104" rx="20" fill="none" stroke="${p.borderStrong}" stroke-width="1.2"/>
    <text x="166" y="78" font-family="Segoe UI, Arial, sans-serif" font-size="30" font-weight="700" fill="${p.text}">${title}</text>
    <text x="166" y="110" font-family="Segoe UI, Arial, sans-serif" font-size="18" font-weight="400" fill="${p.textSub}">${author}  •  ${req}</text>
    <g transform="translate(778 62)">${eqBars(0, 26, 8, 5, 5, p.text, Math.max(1, Math.round(8 * pct)), p.trackBg)}</g>
    <text x="38" y="176" font-family="Consolas, monospace" font-size="13" font-weight="700" fill="${p.text}">${tStart}</text>
    <rect x="110" y="168" width="${barW}" height="6" rx="3" fill="${p.trackBg}"/>
    <rect x="110" y="168" width="${fw}" height="6" rx="3" fill="${p.isLight ? p.accent : '#FFFFFF'}"/>
    <circle cx="${110 + fw}" cy="171" r="6.5" fill="${p.thumbKnob}"/>
    <text x="882" y="176" text-anchor="end" font-family="Consolas, monospace" font-size="13" font-weight="700" fill="${p.text}">${tEnd}</text>
    <text x="38" y="226" font-family="Segoe UI, Arial, sans-serif" font-size="12" font-weight="700" letter-spacing="1.2" fill="${p.textMuted}">LOOP: ${loopLabel}</text>
    <g fill="${p.text}" transform="translate(382 204)">
      <polygon points="22,3 22,29 0,16"/><rect x="-3" y="3" width="3.5" height="26" rx="1.5"/>
      <rect x="64" y="1" width="10" height="30" rx="3.5"/><rect x="82" y="1" width="10" height="30" rx="3.5"/>
      <polygon points="134,3 134,29 156,16"/><rect x="156" y="3" width="3.5" height="26" rx="1.5"/>
    </g>
    <rect x="786" y="206" width="96" height="28" rx="14" fill="${p.chipBg}" stroke="${p.border}" stroke-width="1"/>
    <text x="834" y="225" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="11" font-weight="700" fill="${p.text}">VOL ${vol}%</text>
  </g>
</svg>`, 920);
  }

  // 3. CINEMA WIDE (1000 x 280)
  if (key === 'cinema_wide') {
    const art = await fetchArtDataUri(data.thumbnail, ['#7C2D12', '#EA580C', '#FDBA74', '#FFF7ED']);
    const p = extractPaletteFromDataUri(art, mode);
    const barW = 540, fw = Math.round(barW * pct);
    return renderSvg(`<svg width="1000" height="280" viewBox="0 0 1000 280" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="fade" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="${p.bg}" stop-opacity="0.98"/>
      <stop offset="46%" stop-color="${p.bgSoft}" stop-opacity="0.86"/>
      <stop offset="78%" stop-color="${p.bgMid}" stop-opacity="0.18"/>
      <stop offset="100%" stop-color="${p.bg}" stop-opacity="0.06"/>
    </linearGradient>
    <clipPath id="card"><rect width="1000" height="280" rx="26"/></clipPath>
  </defs>
  <g clip-path="url(#card)">
    <rect width="1000" height="280" fill="${p.bg}"/>
    <image href="${art}" x="280" y="0" width="760" height="280" preserveAspectRatio="xMidYMid slice"/>
    <rect width="1000" height="280" fill="url(#fade)"/>
    <rect x="1.2" y="1.2" width="997.6" height="277.6" rx="24.8" fill="none" stroke="${p.border}" stroke-width="1.5"/>
    <rect x="44" y="34" width="118" height="24" rx="12" fill="${p.accent}"/>
    <text x="103" y="50" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="10.5" font-weight="800" letter-spacing="1.4" fill="${p.accentInk}">NOW PLAYING</text>
    <text x="178" y="50" font-family="Consolas, monospace" font-size="12" font-weight="700" fill="${p.textMuted}">VOL ${vol}%  •  ${loopLabel}</text>
    <text x="44" y="136" font-family="Segoe UI, Arial, sans-serif" font-size="40" font-weight="800" fill="${p.text}">${title}</text>
    <text x="44" y="170" font-family="Segoe UI, Arial, sans-serif" font-size="19" font-weight="500" fill="${p.accentText}">${author}  •  ${req}</text>
    <rect x="44" y="216" width="${barW}" height="6" rx="3" fill="${p.trackBg}"/>
    <rect x="44" y="216" width="${fw}" height="6" rx="3" fill="${p.accent}"/>
    <circle cx="${44 + fw}" cy="219" r="6.5" fill="${p.thumbKnob}"/>
    <text x="44" y="246" font-family="Consolas, monospace" font-size="13" font-weight="700" fill="${p.text}">${tStart}</text>
    <text x="${44 + barW}" y="246" text-anchor="end" font-family="Consolas, monospace" font-size="13" font-weight="700" fill="${p.textMuted}">${tEnd}</text>
  </g>
</svg>`, 1000);
  }

  // 4. HUD STRIP (980 x 190)
  if (key === 'hud_strip') {
    const art = await fetchArtDataUri(data.thumbnail, ['#1D4ED8', '#3B82F6', '#38BDF8', '#EFF6FF']);
    const p = extractPaletteFromDataUri(art, mode);
    const barW = 540, fw = Math.round(barW * pct);
    return renderSvg(`<svg width="980" height="190" viewBox="0 0 980 190" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <filter id="bgb" filterUnits="userSpaceOnUse" x="-40" y="-40" width="1060" height="270"><feGaussianBlur stdDeviation="26"/></filter>
    <clipPath id="card"><rect width="980" height="190" rx="28"/></clipPath>
    <clipPath id="art"><rect x="26" y="26" width="138" height="138" rx="20"/></clipPath>
  </defs>
  <g clip-path="url(#card)">
    <rect width="980" height="190" fill="${p.bg}"/>
    <image href="${art}" x="0" y="0" width="980" height="190" preserveAspectRatio="xMidYMid slice" filter="url(#bgb)" opacity="${p.isLight ? '0.32' : '0.60'}"/>
    <rect width="980" height="190" fill="${p.veil}" opacity="${p.veilOp}"/>
    <rect x="1.2" y="1.2" width="977.6" height="187.6" rx="26.8" fill="none" stroke="${p.border}" stroke-width="1.6"/>
    <g clip-path="url(#art)"><image href="${art}" x="26" y="26" width="138" height="138" preserveAspectRatio="xMidYMid slice"/></g>
    <rect x="26" y="26" width="138" height="138" rx="20" fill="none" stroke="${p.borderStrong}" stroke-width="1.2"/>
    <text x="192" y="64" font-family="Segoe UI, Arial, sans-serif" font-size="30" font-weight="700" fill="${p.text}">${title}</text>
    <text x="192" y="94" font-family="Segoe UI, Arial, sans-serif" font-size="17" font-weight="500" fill="${p.accentText}">${author}</text>
    <rect x="192" y="124" width="${barW}" height="6" rx="3" fill="${p.trackBg}"/>
    <rect x="192" y="124" width="${fw}" height="6" rx="3" fill="${p.accent}"/>
    <circle cx="${192 + fw}" cy="127" r="6" fill="${p.thumbKnob}"/>
    <text x="192" y="154" font-family="Consolas, monospace" font-size="12.5" font-weight="700" fill="${p.text}">${tStart}</text>
    <text x="462" y="154" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="11.5" font-weight="600" fill="${p.textMuted}">Requested by ${req}</text>
    <text x="${192 + barW}" y="154" text-anchor="end" font-family="Consolas, monospace" font-size="12.5" font-weight="700" fill="${p.textMuted}">${tEnd}</text>
    <line x1="764" y1="36" x2="764" y2="154" stroke="${p.border}" stroke-width="1.2"/>
    <g transform="translate(800 58)">
      <polygon points="18,12 18,36 0,24" fill="${p.text}"/><rect x="-3" y="12" width="3" height="24" rx="1.5" fill="${p.text}"/>
      <circle cx="72" cy="24" r="27" fill="${p.accent}"/>
      <rect x="63" y="12" width="6.5" height="24" rx="2.5" fill="${p.accentInk}"/><rect x="74.5" y="12" width="6.5" height="24" rx="2.5" fill="${p.accentInk}"/>
      <polygon points="126,12 126,36 144,24" fill="${p.text}"/><rect x="144" y="12" width="3" height="24" rx="1.5" fill="${p.text}"/>
    </g>
    <text x="872" y="148" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="11.5" font-weight="700" letter-spacing="1" fill="${p.textMuted}">VOL ${vol}%</text>
  </g>
</svg>`, 980);
  }

  // 5. SPLIT DECK (940 x 250)
  if (key === 'split_deck') {
    const art = await fetchArtDataUri(data.thumbnail, ['#6D28D9', '#8B5CF6', '#EC4899', '#FDF4FF']);
    const p = extractPaletteFromDataUri(art, mode);
    const barW = 590, fw = Math.round(barW * pct);
    return renderSvg(`<svg width="940" height="250" viewBox="0 0 940 250" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <filter id="blur" filterUnits="userSpaceOnUse" x="-40" y="-40" width="1020" height="330"><feGaussianBlur stdDeviation="28"/></filter>
    <linearGradient id="blend" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="${p.bg}" stop-opacity="0"/>
      <stop offset="85%" stop-color="${p.bg}" stop-opacity="0.72"/>
      <stop offset="100%" stop-color="${p.bg}" stop-opacity="0.88"/>
    </linearGradient>
    <clipPath id="card"><rect width="940" height="250" rx="28"/></clipPath>
  </defs>
  <g clip-path="url(#card)">
    <rect width="940" height="250" fill="${p.bg}"/>
    <image href="${art}" x="0" y="0" width="940" height="250" preserveAspectRatio="xMidYMid slice" filter="url(#blur)" opacity="${p.isLight ? '0.32' : '0.68'}"/>
    <rect width="940" height="250" fill="${p.veil}" opacity="${p.veilOp}"/>
    <image href="${art}" x="0" y="0" width="270" height="250" preserveAspectRatio="xMidYMid slice"/>
    <rect x="130" y="0" width="140" height="250" fill="url(#blend)"/>
    <rect x="1.2" y="1.2" width="937.6" height="247.6" rx="26.8" fill="none" stroke="${p.border}" stroke-width="1.5"/>
    <circle cx="308" cy="44" r="4.5" fill="${p.accent}"/>
    <text x="322" y="49" font-family="Segoe UI, Arial, sans-serif" font-size="11.5" font-weight="800" letter-spacing="1.8" fill="${p.accentText}">NOW PLAYING</text>
    <rect x="752" y="30" width="76" height="24" rx="12" fill="${p.chipBg}"/>
    <text x="790" y="46" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="10.5" font-weight="700" fill="${p.text}">VOL ${vol}%</text>
    <rect x="836" y="30" width="60" height="24" rx="12" fill="${p.accent}" fill-opacity="${p.isLight ? '0.18' : '0.28'}"/>
    <text x="866" y="46" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="10.5" font-weight="700" fill="${p.accentText}">${loopLabel}</text>
    <text x="304" y="114" font-family="Segoe UI, Arial, sans-serif" font-size="36" font-weight="800" fill="${p.text}">${title}</text>
    <text x="304" y="146" font-family="Segoe UI, Arial, sans-serif" font-size="18" font-weight="500" fill="${p.textSub}">${author}  •  ${req}</text>
    <rect x="304" y="188" width="${barW}" height="6" rx="3" fill="${p.trackBg}"/>
    <rect x="304" y="188" width="${fw}" height="6" rx="3" fill="${p.accent}"/>
    <circle cx="${304 + fw}" cy="191" r="6.5" fill="${p.thumbKnob}"/>
    <text x="304" y="218" font-family="Consolas, monospace" font-size="13" font-weight="700" fill="${p.text}">${tStart}</text>
    <text x="${304 + barW}" y="218" text-anchor="end" font-family="Consolas, monospace" font-size="13" font-weight="700" fill="${p.textMuted}">${tEnd}</text>
  </g>
</svg>`, 940);
  }

  // 6. ARC WAVE (960 x 220)
  if (key === 'arc_wave') {
    const art = await fetchArtDataUri(data.thumbnail, ['#047857', '#10B981', '#06B6D4', '#ECFDF5']);
    const p = extractPaletteFromDataUri(art, mode);
    const barCount = 48, split = Math.max(1, Math.round(barCount * pct));
    return renderSvg(`<svg width="960" height="220" viewBox="0 0 960 220" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <filter id="bgb" filterUnits="userSpaceOnUse" x="-40" y="-40" width="1040" height="300"><feGaussianBlur stdDeviation="28"/></filter>
    <clipPath id="card"><rect width="960" height="220" rx="28"/></clipPath>
    <clipPath id="art"><rect x="32" y="34" width="84" height="84" rx="18"/></clipPath>
  </defs>
  <g clip-path="url(#card)">
    <rect width="960" height="220" fill="${p.bg}"/>
    <image href="${art}" x="0" y="0" width="960" height="220" preserveAspectRatio="xMidYMid slice" filter="url(#bgb)" opacity="${p.isLight ? '0.30' : '0.58'}"/>
    <rect width="960" height="220" fill="${p.veil}" opacity="${p.veilOp}"/>
    <rect x="1.2" y="1.2" width="957.6" height="217.6" rx="26.8" fill="none" stroke="${p.border}" stroke-width="1.5"/>
    <g clip-path="url(#art)"><image href="${art}" x="32" y="34" width="84" height="84" preserveAspectRatio="xMidYMid slice"/></g>
    <rect x="32" y="34" width="84" height="84" rx="18" fill="none" stroke="${p.borderStrong}" stroke-width="1.2"/>
    <text x="136" y="70" font-family="Segoe UI, Arial, sans-serif" font-size="30" font-weight="800" fill="${p.text}">${title}</text>
    <text x="136" y="100" font-family="Segoe UI, Arial, sans-serif" font-size="17" font-weight="500" fill="${p.accentText}">${author}  •  ${req}</text>
    <rect x="820" y="42" width="104" height="28" rx="14" fill="${p.chipBg}"/>
    <text x="872" y="61" text-anchor="middle" font-family="Consolas, monospace" font-size="12" font-weight="700" fill="${p.text}">VOL ${vol}%</text>
    <text x="924" y="100" text-anchor="end" font-family="Consolas, monospace" font-size="14" font-weight="700" fill="${p.textSub}">${tStart} / ${tEnd}</text>
    <g>${eqBars(34, 166, barCount, 7, 11.8, p.accent, split, p.trackBg)}</g>
  </g>
</svg>`, 960);
  }

  // 7. ISLAND BAR (900 x 150)
  if (key === 'island_bar') {
    const art = await fetchArtDataUri(data.thumbnail, ['#0F172A', '#3B82F6', '#8B5CF6', '#F8FAFC']);
    const p = extractPaletteFromDataUri(art, mode);
    const barW = 460, fw = Math.round(barW * pct);
    const islandBg = p.isLight ? '#FFFFFF' : '#080A0F';
    return renderSvg(`<svg width="900" height="150" viewBox="0 0 900 150" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <filter id="bgb" filterUnits="userSpaceOnUse" x="-40" y="-40" width="980" height="230"><feGaussianBlur stdDeviation="24"/></filter>
    <clipPath id="card"><rect width="900" height="150" rx="75"/></clipPath>
    <clipPath id="art"><rect x="26" y="26" width="98" height="98" rx="49"/></clipPath>
  </defs>
  <g clip-path="url(#card)">
    <rect width="900" height="150" fill="${islandBg}"/>
    <image href="${art}" x="0" y="0" width="900" height="150" preserveAspectRatio="xMidYMid slice" filter="url(#bgb)" opacity="${p.isLight ? '0.18' : '0.28'}"/>
    <rect width="900" height="150" fill="${islandBg}" opacity="${p.isLight ? '0.72' : '0.62'}"/>
    <rect x="1.5" y="1.5" width="897" height="147" rx="73.5" fill="none" stroke="${p.border}" stroke-width="1.5"/>
    <g clip-path="url(#art)"><image href="${art}" x="26" y="26" width="98" height="98" preserveAspectRatio="xMidYMid slice"/></g>
    <text x="150" y="60" font-family="Segoe UI, Arial, sans-serif" font-size="25" font-weight="700" fill="${p.text}">${titleShort}</text>
    <text x="150" y="84" font-family="Segoe UI, Arial, sans-serif" font-size="14.5" font-weight="500" fill="${p.accentText}">${author}</text>
    <rect x="150" y="102" width="${barW}" height="5" rx="2.5" fill="${p.trackBg}"/>
    <rect x="150" y="102" width="${fw}" height="5" rx="2.5" fill="${p.accent}"/>
    <text x="${150 + barW + 18}" y="109" font-family="Consolas, monospace" font-size="13" font-weight="700" fill="${p.textMuted}">${tStart} / ${tEnd}</text>
    <g transform="translate(772 52)">${eqBars(0, 23, 8, 4.5, 4.5, p.accent, Math.max(1, Math.round(8 * pct)), p.trackBg)}</g>
  </g>
</svg>`, 900);
  }

  // 8. POSTER STRIP (1000 x 240)
  if (key === 'poster_strip') {
    const art = await fetchArtDataUri(data.thumbnail, ['#9D174D', '#EC4899', '#FDBA74', '#FFF1F2']);
    const p = extractPaletteFromDataUri(art, mode);
    const barW = 680, fw = Math.round(barW * pct);
    return renderSvg(`<svg width="1000" height="240" viewBox="0 0 1000 240" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <filter id="bgb" filterUnits="userSpaceOnUse" x="-40" y="-40" width="1080" height="320"><feGaussianBlur stdDeviation="28"/></filter>
    <clipPath id="card"><rect width="1000" height="240" rx="26"/></clipPath>
    <clipPath id="art"><rect x="768" y="24" width="204" height="192" rx="20"/></clipPath>
  </defs>
  <g clip-path="url(#card)">
    <rect width="1000" height="240" fill="${p.bg}"/>
    <image href="${art}" x="0" y="0" width="1000" height="240" preserveAspectRatio="xMidYMid slice" filter="url(#bgb)" opacity="${p.isLight ? '0.28' : '0.56'}"/>
    <rect width="1000" height="240" fill="${p.veil}" opacity="${p.veilStrongOp}"/>
    <rect x="1.2" y="1.2" width="997.6" height="237.6" rx="24.8" fill="none" stroke="${p.border}" stroke-width="1.5"/>
    <text x="42" y="48" font-family="Segoe UI, Arial, sans-serif" font-size="11.5" font-weight="800" letter-spacing="2.4" fill="${p.accentText}">NOW PLAYING  —  ${loopLabel}</text>
    <line x1="42" y1="62" x2="722" y2="62" stroke="${p.border}" stroke-width="1.2"/>
    <text x="42" y="118" font-family="Georgia, 'Times New Roman', serif" font-size="38" font-weight="700" fill="${p.text}">${title}</text>
    <text x="42" y="150" font-family="Segoe UI, Arial, sans-serif" font-size="18" font-weight="400" fill="${p.textSub}">${author}  •  ${req}</text>
    <rect x="42" y="184" width="${barW}" height="5" rx="2.5" fill="${p.trackBg}"/>
    <rect x="42" y="184" width="${fw}" height="5" rx="2.5" fill="${p.accent}"/>
    <circle cx="${42 + fw}" cy="186.5" r="6" fill="${p.thumbKnob}"/>
    <text x="42" y="212" font-family="Consolas, monospace" font-size="12.5" font-weight="700" fill="${p.text}">${tStart}</text>
    <text x="${42 + barW}" y="212" text-anchor="end" font-family="Consolas, monospace" font-size="12.5" font-weight="700" fill="${p.textMuted}">${tEnd}  •  VOL ${vol}%</text>
    <g clip-path="url(#art)"><image href="${art}" x="768" y="24" width="204" height="192" preserveAspectRatio="xMidYMid slice"/></g>
    <rect x="768" y="24" width="204" height="192" rx="20" fill="none" stroke="${p.borderStrong}" stroke-width="1.2"/>
  </g>
</svg>`, 1000);
  }

  // 9. STUDIO DECK (960 x 250)
  if (key === 'studio_deck') {
    const art = await fetchArtDataUri(data.thumbnail, ['#0F766E', '#0EA5E9', '#6366F1', '#ECFEFF']);
    const p = extractPaletteFromDataUri(art, mode);
    const barW = 540, fw = Math.round(barW * pct);
    const timeBg = p.isLight ? 'rgba(15,23,42,0.08)' : 'rgba(0,0,0,0.36)';
    return renderSvg(`<svg width="960" height="250" viewBox="0 0 960 250" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <filter id="bgb" filterUnits="userSpaceOnUse" x="-40" y="-40" width="1040" height="330"><feGaussianBlur stdDeviation="28"/></filter>
    <clipPath id="card"><rect width="960" height="250" rx="26"/></clipPath>
    <clipPath id="art"><rect x="34" y="34" width="182" height="182" rx="20"/></clipPath>
  </defs>
  <g clip-path="url(#card)">
    <rect width="960" height="250" fill="${p.bg}"/>
    <image href="${art}" x="0" y="0" width="960" height="250" preserveAspectRatio="xMidYMid slice" filter="url(#bgb)" opacity="${p.isLight ? '0.28' : '0.52'}"/>
    <rect width="960" height="250" fill="${p.veil}" opacity="${p.veilOp}"/>
    <rect x="1.2" y="1.2" width="957.6" height="247.6" rx="24.8" fill="none" stroke="${p.border}" stroke-width="1.5"/>
    <g clip-path="url(#art)"><image href="${art}" x="34" y="34" width="182" height="182" preserveAspectRatio="xMidYMid slice"/></g>
    <rect x="34" y="34" width="182" height="182" rx="20" fill="none" stroke="${p.borderStrong}" stroke-width="1.2"/>
    <text x="246" y="78" font-family="Segoe UI, Arial, sans-serif" font-size="33" font-weight="800" fill="${p.text}">${title}</text>
    <text x="246" y="110" font-family="Segoe UI, Arial, sans-serif" font-size="18" font-weight="500" fill="${p.accentText}">${author}</text>
    <g font-family="Consolas, monospace" font-size="11.5" font-weight="700">
      <rect x="246" y="128" width="84" height="24" rx="8" fill="${p.accent}" fill-opacity="${p.isLight ? '0.16' : '0.24'}"/><text x="288" y="144" text-anchor="middle" fill="${p.accentText}">VOL ${vol}%</text>
      <rect x="338" y="128" width="98" height="24" rx="8" fill="${p.chipBg}"/><text x="387" y="144" text-anchor="middle" fill="${p.text}">LOOP: ${loopLabel}</text>
      <rect x="444" y="128" width="160" height="24" rx="8" fill="${p.chipBg}"/><text x="524" y="144" text-anchor="middle" fill="${p.textSub}">BY ${escXml(req.toUpperCase())}</text>
    </g>
    <rect x="246" y="182" width="60" height="26" rx="8" fill="${timeBg}"/>
    <text x="276" y="200" text-anchor="middle" font-family="Consolas, monospace" font-size="12" font-weight="700" fill="${p.text}">${tStart}</text>
    <rect x="318" y="192" width="${barW}" height="6" rx="3" fill="${p.trackBg}"/>
    <rect x="318" y="192" width="${fw}" height="6" rx="3" fill="${p.accent}"/>
    <circle cx="${318 + fw}" cy="195" r="6.5" fill="${p.thumbKnob}"/>
    <rect x="870" y="182" width="60" height="26" rx="8" fill="${timeBg}"/>
    <text x="900" y="200" text-anchor="middle" font-family="Consolas, monospace" font-size="12" font-weight="700" fill="${p.textMuted}">${tEnd}</text>
  </g>
</svg>`, 960);
  }

  // 10. HORIZON GLOW (980 x 240)
  if (key === 'horizon_glow') {
    const art = await fetchArtDataUri(data.thumbnail, ['#7C2D12', '#F59E0B', '#EF4444', '#FEF3C7']);
    const p = extractPaletteFromDataUri(art, mode);
    const barW = 700, fw = Math.round(barW * pct);
    return renderSvg(`<svg width="980" height="240" viewBox="0 0 980 240" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <filter id="bgb" filterUnits="userSpaceOnUse" x="-40" y="-40" width="1060" height="320"><feGaussianBlur stdDeviation="30"/></filter>
    <linearGradient id="btm" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${p.bg}" stop-opacity="${p.isLight ? '0.48' : '0.32'}"/>
      <stop offset="100%" stop-color="${p.bg}" stop-opacity="${p.isLight ? '0.92' : '0.88'}"/>
    </linearGradient>
    <clipPath id="card"><rect width="980" height="240" rx="28"/></clipPath>
    <clipPath id="art"><rect x="38" y="64" width="136" height="136" rx="22"/></clipPath>
  </defs>
  <g clip-path="url(#card)">
    <rect width="980" height="240" fill="${p.bg}"/>
    <image href="${art}" x="0" y="0" width="980" height="240" preserveAspectRatio="xMidYMid slice" filter="url(#bgb)" opacity="${p.isLight ? '0.42' : '0.72'}"/>
    <rect width="980" height="240" fill="url(#btm)"/>
    <text x="42" y="138" font-family="Segoe UI, Arial, sans-serif" font-size="118" font-weight="900" fill="${p.wmColor}" opacity="${p.wmOp}">${titleShort}</text>
    <rect x="1.2" y="1.2" width="977.6" height="237.6" rx="26.8" fill="none" stroke="${p.border}" stroke-width="1.5"/>
    <g clip-path="url(#art)"><image href="${art}" x="38" y="64" width="136" height="136" preserveAspectRatio="xMidYMid slice"/></g>
    <rect x="38" y="64" width="136" height="136" rx="22" fill="none" stroke="${p.borderStrong}" stroke-width="1.2"/>
    <text x="202" y="106" font-family="Segoe UI, Arial, sans-serif" font-size="36" font-weight="800" fill="${p.text}">${title}</text>
    <text x="202" y="138" font-family="Segoe UI, Arial, sans-serif" font-size="18" font-weight="500" fill="${p.accentText}">${author}  •  ${req}</text>
    <rect x="202" y="168" width="${barW}" height="6" rx="3" fill="${p.trackBg}"/>
    <rect x="202" y="168" width="${fw}" height="6" rx="3" fill="${p.accent}"/>
    <circle cx="${202 + fw}" cy="171" r="6.5" fill="${p.thumbKnob}"/>
    <text x="202" y="196" font-family="Consolas, monospace" font-size="12.5" font-weight="700" fill="${p.text}">${tStart}</text>
    <text x="${202 + barW}" y="196" text-anchor="end" font-family="Consolas, monospace" font-size="12.5" font-weight="700" fill="${p.textMuted}">${tEnd}  •  VOL ${vol}%</text>
  </g>
</svg>`, 980);
  }

  // 11. VINYL BAR (940 x 230)
  if (key === 'vinyl_bar') {
    const art = await fetchArtDataUri(data.thumbnail, ['#4C1D95', '#6366F1', '#A855F7', '#EEF2FF']);
    const p = extractPaletteFromDataUri(art, mode);
    const barW = 550, fw = Math.round(barW * pct);
    return renderSvg(`<svg width="940" height="230" viewBox="0 0 940 230" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <filter id="bgb" filterUnits="userSpaceOnUse" x="-40" y="-40" width="1020" height="310"><feGaussianBlur stdDeviation="28"/></filter>
    <clipPath id="card"><rect width="940" height="230" rx="28"/></clipPath>
    <clipPath id="art"><rect x="30" y="30" width="170" height="170" rx="18"/></clipPath>
  </defs>
  <g clip-path="url(#card)">
    <rect width="940" height="230" fill="${p.bg}"/>
    <image href="${art}" x="0" y="0" width="940" height="230" preserveAspectRatio="xMidYMid slice" filter="url(#bgb)" opacity="${p.isLight ? '0.28' : '0.54'}"/>
    <rect width="940" height="230" fill="${p.veil}" opacity="${p.veilOp}"/>
    <rect x="1.2" y="1.2" width="937.6" height="227.6" rx="26.8" fill="none" stroke="${p.border}" stroke-width="1.5"/>
    <circle cx="204" cy="115" r="78" fill="${p.isLight ? '#18181B' : '#09090D'}" stroke="${p.accent}" stroke-opacity="0.55" stroke-width="1.8"/>
    <circle cx="204" cy="115" r="62" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="1.5"/>
    <circle cx="204" cy="115" r="46" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="1.5"/>
    <circle cx="204" cy="115" r="26" fill="${p.accent}"/>
    <g clip-path="url(#art)"><image href="${art}" x="30" y="30" width="170" height="170" preserveAspectRatio="xMidYMid slice"/></g>
    <rect x="30" y="30" width="170" height="170" rx="18" fill="none" stroke="${p.borderStrong}" stroke-width="1.2"/>
    <text x="330" y="76" font-family="Segoe UI, Arial, sans-serif" font-size="11" font-weight="800" letter-spacing="2" fill="${p.accentText}">NOW SPINNING  •  ${loopLabel}</text>
    <text x="330" y="118" font-family="Segoe UI, Arial, sans-serif" font-size="33" font-weight="800" fill="${p.text}">${titleShort}</text>
    <text x="330" y="148" font-family="Segoe UI, Arial, sans-serif" font-size="17" font-weight="500" fill="${p.textSub}">${author}  •  ${req}</text>
    <rect x="330" y="176" width="${barW}" height="5.5" rx="2.75" fill="${p.trackBg}"/>
    <rect x="330" y="176" width="${fw}" height="5.5" rx="2.75" fill="${p.accent}"/>
    <circle cx="${330 + fw}" cy="178.75" r="6" fill="${p.thumbKnob}"/>
    <text x="330" y="204" font-family="Consolas, monospace" font-size="12" font-weight="700" fill="${p.text}">${tStart}</text>
    <text x="${330 + barW}" y="204" text-anchor="end" font-family="Consolas, monospace" font-size="12" font-weight="700" fill="${p.textMuted}">${tEnd}  •  VOL ${vol}%</text>
  </g>
</svg>`, 940);
  }

  // 12. TILE GRID (960 x 240)
  if (key === 'tile_grid') {
  const art = await fetchArtDataUri(data.thumbnail, ['#0369A1', '#38BDF8', '#A855F7', '#F0F9FF']);
  const p = extractPaletteFromDataUri(art, mode);
  const barW = 612, fw = Math.round(barW * pct);
  return renderSvg(`<svg width="960" height="240" viewBox="0 0 960 240" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <filter id="bgb" filterUnits="userSpaceOnUse" x="-40" y="-40" width="1040" height="320"><feGaussianBlur stdDeviation="28"/></filter>
    <clipPath id="card"><rect width="960" height="240" rx="28"/></clipPath>
    <clipPath id="art"><rect x="18" y="18" width="204" height="204" rx="22"/></clipPath>
  </defs>
  <g clip-path="url(#card)">
    <rect width="960" height="240" fill="${p.bg}"/>
    <image href="${art}" x="0" y="0" width="960" height="240" preserveAspectRatio="xMidYMid slice" filter="url(#bgb)" opacity="${p.isLight ? '0.32' : '0.58'}"/>
    <rect width="960" height="240" fill="${p.veil}" opacity="${p.isLight ? '0.52' : '0.46'}"/>
    <g clip-path="url(#art)"><image href="${art}" x="18" y="18" width="204" height="204" preserveAspectRatio="xMidYMid slice"/></g>
    <rect x="18" y="18" width="204" height="204" rx="22" fill="none" stroke="${p.borderStrong}" stroke-width="1.4"/>
    <rect x="240" y="18" width="702" height="204" rx="22" fill="${p.panel}" stroke="${p.border}" stroke-width="1.4"/>
    <text x="282" y="64" font-family="Segoe UI, Arial, sans-serif" font-size="11" font-weight="800" letter-spacing="2" fill="${p.accentText}">NOW PLAYING</text>
    <rect x="814" y="46" width="84" height="26" rx="13" fill="${p.chipBg}"/>
    <text x="856" y="63" text-anchor="middle" font-family="Consolas, monospace" font-size="11" font-weight="700" fill="${p.text}">VOL ${vol}%</text>
    <text x="282" y="114" font-family="Segoe UI, Arial, sans-serif" font-size="34" font-weight="800" fill="${p.text}">${title}</text>
    <text x="282" y="144" font-family="Segoe UI, Arial, sans-serif" font-size="17" font-weight="500" fill="${p.textSub}">${author}  •  ${req}</text>
    <rect x="282" y="172" width="${barW}" height="6" rx="3" fill="${p.trackBg}"/>
    <rect x="282" y="172" width="${fw}" height="6" rx="3" fill="${p.accent}"/>
    <circle cx="${282 + fw}" cy="175" r="6.5" fill="${p.thumbKnob}"/>
    <text x="282" y="200" font-family="Consolas, monospace" font-size="12.5" font-weight="700" fill="${p.text}">${tStart}</text>
    <text x="${282 + barW}" y="200" text-anchor="end" font-family="Consolas, monospace" font-size="12.5" font-weight="700" fill="${p.textMuted}">${tEnd}  •  ${loopLabel}</text>
  </g>
</svg>`, 960);
  }

  // 13. FLOAT DECK — Floating Glass Card + Elevated Cover (980 x 260)
  if (key === 'float_deck') {
    const art = await fetchArtDataUri(data.thumbnail, ['#0E7490', '#06B6D4', '#3B82F6', '#ECFEFF']);
    const p = extractPaletteFromDataUri(art, mode);
    const barW = 630, fw = Math.round(barW * pct);
    return renderSvg(`<svg width="980" height="260" viewBox="0 0 980 260" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <filter id="bgb" filterUnits="userSpaceOnUse" x="-40" y="-40" width="1060" height="340"><feGaussianBlur stdDeviation="30"/></filter>
    <clipPath id="card"><rect width="980" height="260" rx="28"/></clipPath>
    <clipPath id="art"><rect x="34" y="28" width="204" height="204" rx="26"/></clipPath>
  </defs>
  <g clip-path="url(#card)">
    <rect width="980" height="260" fill="${p.bg}"/>
    <image href="${art}" x="0" y="0" width="980" height="260" preserveAspectRatio="xMidYMid slice" filter="url(#bgb)" opacity="${p.isLight ? '0.35' : '0.68'}"/>
    <rect width="980" height="260" fill="${p.veil}" opacity="${p.isLight ? '0.46' : '0.38'}"/>
    <!-- Inset floating right sheet -->
    <rect x="148" y="42" width="796" height="176" rx="26" fill="${p.panel}" stroke="${p.borderStrong}" stroke-width="1.4"/>
    <!-- Elevated cover art overlapping left edge -->
    <rect x="38" y="34" width="204" height="204" rx="26" fill="#000000" opacity="${p.isLight ? '0.16' : '0.36'}"/>
    <g clip-path="url(#art)"><image href="${art}" x="34" y="28" width="204" height="204" preserveAspectRatio="xMidYMid slice"/></g>
    <rect x="34" y="28" width="204" height="204" rx="26" fill="none" stroke="${p.borderStrong}" stroke-width="1.5"/>
    <!-- Right metadata -->
    <text x="276" y="84" font-family="Segoe UI, Arial, sans-serif" font-size="11" font-weight="800" letter-spacing="2" fill="${p.accentText}">NOW PLAYING  •  ${loopLabel}</text>
    <rect x="822" y="64" width="88" height="26" rx="13" fill="${p.chipBg}"/>
    <text x="866" y="81" text-anchor="middle" font-family="Consolas, monospace" font-size="11" font-weight="700" fill="${p.text}">VOL ${vol}%</text>
    <text x="276" y="128" font-family="Segoe UI, Arial, sans-serif" font-size="34" font-weight="800" fill="${p.text}">${title}</text>
    <text x="276" y="156" font-family="Segoe UI, Arial, sans-serif" font-size="17" font-weight="500" fill="${p.textSub}">${author}  •  ${req}</text>
    <rect x="276" y="182" width="${barW}" height="6" rx="3" fill="${p.trackBg}"/>
    <rect x="276" y="182" width="${fw}" height="6" rx="3" fill="${p.accent}"/>
    <circle cx="${276 + fw}" cy="185" r="6.5" fill="${p.thumbKnob}"/>
    <text x="276" y="206" font-family="Consolas, monospace" font-size="12" font-weight="700" fill="${p.text}">${tStart}</text>
    <text x="${276 + barW}" y="206" text-anchor="end" font-family="Consolas, monospace" font-size="12" font-weight="700" fill="${p.textMuted}">${tEnd}</text>
  </g>
</svg>`, 980);
  }

  // 14. WAVE HERO — Centered Art + Symmetrical Equalizer Waves (1020 x 240)
  if (key === 'wave_hero') {
    const art = await fetchArtDataUri(data.thumbnail, ['#7E22CE', '#D946EF', '#FB7185', '#FDF4FF']);
    const p = extractPaletteFromDataUri(art, mode);
    const barW = 860, fw = Math.round(barW * pct);
    return renderSvg(`<svg width="1020" height="240" viewBox="0 0 1020 240" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <filter id="bgb" filterUnits="userSpaceOnUse" x="-40" y="-40" width="1100" height="320"><feGaussianBlur stdDeviation="30"/></filter>
    <clipPath id="card"><rect width="1020" height="240" rx="28"/></clipPath>
    <clipPath id="art"><rect x="448" y="22" width="124" height="124" rx="62"/></clipPath>
  </defs>
  <g clip-path="url(#card)">
    <rect width="1020" height="240" fill="${p.bg}"/>
    <image href="${art}" x="0" y="0" width="1020" height="240" preserveAspectRatio="xMidYMid slice" filter="url(#bgb)" opacity="${p.isLight ? '0.32' : '0.62'}"/>
    <rect width="1020" height="240" fill="${p.veil}" opacity="${p.veilOp}"/>
    <rect x="1.2" y="1.2" width="1017.6" height="237.6" rx="26.8" fill="none" stroke="${p.border}" stroke-width="1.5"/>
    <!-- Left & Right Symmetrical Waveforms -->
    <g>${eqBars(72, 84, 21, 6, 11.2, p.accent, Math.round(21 * pct), p.trackBg)}</g>
    <g>${eqBars(598, 84, 21, 6, 11.2, p.accent2, Math.round(21 * pct), p.trackBg)}</g>
    <!-- Center Circular Cover -->
    <g clip-path="url(#art)"><image href="${art}" x="448" y="22" width="124" height="124" preserveAspectRatio="xMidYMid slice"/></g>
    <circle cx="510" cy="84" r="62" fill="none" stroke="${p.accent}" stroke-width="3"/>
    <!-- Centered Title & Bar -->
    <text x="510" y="178" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="25" font-weight="800" fill="${p.text}">${titleLong}</text>
    <text x="510" y="200" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="14" font-weight="500" fill="${p.textSub}">${author}  •  ${tStart} / ${tEnd}</text>
    <rect x="80" y="216" width="${barW}" height="5" rx="2.5" fill="${p.trackBg}"/>
    <rect x="80" y="216" width="${fw}" height="5" rx="2.5" fill="${p.accent}"/>
    <circle cx="${80 + fw}" cy="218.5" r="5.5" fill="${p.thumbKnob}"/>
  </g>
</svg>`, 1020);
  }

  // 15. CORNER ART — Minimalist Wide Bar w/ Right Circle Cover (920 x 200)
  if (key === 'corner_art') {
    const art = await fetchArtDataUri(data.thumbnail, ['#B91C1C', '#F97316', '#FACC15', '#FEF2F2']);
    const p = extractPaletteFromDataUri(art, mode);
    const barW = 630, fw = Math.round(barW * pct);
    return renderSvg(`<svg width="920" height="200" viewBox="0 0 920 200" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <filter id="bgb" filterUnits="userSpaceOnUse" x="-40" y="-40" width="1000" height="280"><feGaussianBlur stdDeviation="28"/></filter>
    <clipPath id="card"><rect width="920" height="200" rx="28"/></clipPath>
    <clipPath id="circle"><circle cx="812" cy="100" r="72"/></clipPath>
  </defs>
  <g clip-path="url(#card)">
    <rect width="920" height="200" fill="${p.bg}"/>
    <image href="${art}" x="0" y="0" width="920" height="200" preserveAspectRatio="xMidYMid slice" filter="url(#bgb)" opacity="${p.isLight ? '0.30' : '0.58'}"/>
    <rect width="920" height="200" fill="${p.veil}" opacity="${p.veilStrongOp}"/>
    <rect x="1.2" y="1.2" width="917.6" height="197.6" rx="26.8" fill="none" stroke="${p.border}" stroke-width="1.5"/>
    <text x="42" y="54" font-family="Consolas, monospace" font-size="11.5" font-weight="700" letter-spacing="1.8" fill="${p.accentText}">NOW PLAYING  •  VOL ${vol}%</text>
    <text x="42" y="102" font-family="Segoe UI, Arial, sans-serif" font-size="36" font-weight="800" fill="${p.text}">${title}</text>
    <text x="42" y="132" font-family="Segoe UI, Arial, sans-serif" font-size="17" font-weight="500" fill="${p.textSub}">${author}  •  ${req}</text>
    <rect x="42" y="158" width="${barW}" height="5.5" rx="2.75" fill="${p.trackBg}"/>
    <rect x="42" y="158" width="${fw}" height="5.5" rx="2.75" fill="${p.accent}"/>
    <circle cx="${42 + fw}" cy="160.75" r="6" fill="${p.thumbKnob}"/>
    <text x="42" y="182" font-family="Consolas, monospace" font-size="12" font-weight="700" fill="${p.text}">${tStart}</text>
    <text x="${42 + barW}" y="182" text-anchor="end" font-family="Consolas, monospace" font-size="12" font-weight="700" fill="${p.textMuted}">${tEnd}</text>
    <!-- Right circular artwork with accent ring -->
    <g clip-path="url(#circle)"><image href="${art}" x="740" y="28" width="144" height="144" preserveAspectRatio="xMidYMid slice"/></g>
    <circle cx="812" cy="100" r="72" fill="none" stroke="${p.accent}" stroke-width="3.5"/>
  </g>
</svg>`, 920);
  }

  // 16. RIBBON BAR — Sleek Diagonal-Accent Translucent Banner (1000 x 180)
  if (key === 'ribbon_bar') {
    const art = await fetchArtDataUri(data.thumbnail, ['#047857', '#14B8A6', '#0EA5E9', '#F0FDFA']);
    const p = extractPaletteFromDataUri(art, mode);
    const barW = 758, fw = Math.round(barW * pct);
    return renderSvg(`<svg width="1000" height="180" viewBox="0 0 1000 180" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <filter id="bgb" filterUnits="userSpaceOnUse" x="-40" y="-40" width="1080" height="260"><feGaussianBlur stdDeviation="26"/></filter>
    <clipPath id="card"><rect width="1000" height="180" rx="24"/></clipPath>
    <clipPath id="art"><rect x="28" y="26" width="128" height="128" rx="18"/></clipPath>
  </defs>
  <g clip-path="url(#card)">
    <rect width="1000" height="180" fill="${p.bg}"/>
    <image href="${art}" x="0" y="0" width="1000" height="180" preserveAspectRatio="xMidYMid slice" filter="url(#bgb)" opacity="${p.isLight ? '0.32' : '0.60'}"/>
    <rect width="1000" height="180" fill="${p.veil}" opacity="${p.veilOp}"/>
    <!-- Subtle diagonal accent ribbon -->
    <polygon points="820,0 1000,0 1000,180 760,180" fill="${p.accent}" opacity="${p.isLight ? '0.16' : '0.20'}"/>
    <rect x="1.2" y="1.2" width="997.6" height="177.6" rx="22.8" fill="none" stroke="${p.border}" stroke-width="1.5"/>
    <g clip-path="url(#art)"><image href="${art}" x="28" y="26" width="128" height="128" preserveAspectRatio="xMidYMid slice"/></g>
    <rect x="28" y="26" width="128" height="128" rx="18" fill="none" stroke="${p.borderStrong}" stroke-width="1.2"/>
    <text x="184" y="64" font-family="Segoe UI, Arial, sans-serif" font-size="31" font-weight="800" fill="${p.text}">${title}</text>
    <text x="184" y="94" font-family="Segoe UI, Arial, sans-serif" font-size="17" font-weight="500" fill="${p.accentText}">${author}  •  ${req}</text>
    <rect x="854" y="42" width="110" height="26" rx="13" fill="${p.chipBg}"/>
    <text x="909" y="59" text-anchor="middle" font-family="Consolas, monospace" font-size="11" font-weight="700" fill="${p.text}">VOL ${vol}%</text>
    <rect x="854" y="76" width="110" height="26" rx="13" fill="${p.accent}" fill-opacity="${p.isLight ? '0.18' : '0.26'}"/>
    <text x="909" y="93" text-anchor="middle" font-family="Consolas, monospace" font-size="11" font-weight="700" fill="${p.accentText}">LOOP: ${loopLabel}</text>
    <rect x="184" y="128" width="${barW}" height="6" rx="3" fill="${p.trackBg}"/>
    <rect x="184" y="128" width="${fw}" height="6" rx="3" fill="${p.accent}"/>
    <circle cx="${184 + fw}" cy="131" r="6" fill="${p.thumbKnob}"/>
    <text x="184" y="156" font-family="Consolas, monospace" font-size="12" font-weight="700" fill="${p.text}">${tStart}</text>
    <text x="${184 + barW}" y="156" text-anchor="end" font-family="Consolas, monospace" font-size="12" font-weight="700" fill="${p.textMuted}">${tEnd}</text>
  </g>
</svg>`, 1000);
  }

  // 17. GLASS DUO — Asymmetric Dual-Glass Widget (960 x 260)
  if (key === 'glass_duo') {
    const art = await fetchArtDataUri(data.thumbnail, ['#312E81', '#6366F1', '#EC4899', '#EEF2FF']);
    const p = extractPaletteFromDataUri(art, mode);
    const barW = 556, fw = Math.round(barW * pct);
    return renderSvg(`<svg width="960" height="260" viewBox="0 0 960 260" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <filter id="bgb" filterUnits="userSpaceOnUse" x="-40" y="-40" width="1040" height="340"><feGaussianBlur stdDeviation="28"/></filter>
    <clipPath id="card"><rect width="960" height="260" rx="30"/></clipPath>
    <clipPath id="art"><rect x="698" y="34" width="212" height="148" rx="18"/></clipPath>
  </defs>
  <g clip-path="url(#card)">
    <rect width="960" height="260" fill="${p.bg}"/>
    <image href="${art}" x="0" y="0" width="960" height="260" preserveAspectRatio="xMidYMid slice" filter="url(#bgb)" opacity="${p.isLight ? '0.36' : '0.68'}"/>
    <rect width="960" height="260" fill="${p.veil}" opacity="${p.isLight ? '0.44' : '0.38'}"/>
    <!-- Left Glass Info Panel -->
    <rect x="20" y="20" width="644" height="220" rx="24" fill="${p.panel}" stroke="${p.borderStrong}" stroke-width="1.4"/>
    <text x="54" y="66" font-family="Segoe UI, Arial, sans-serif" font-size="11.5" font-weight="800" letter-spacing="2" fill="${p.accentText}">NOW PLAYING  •  ${loopLabel}</text>
    <text x="54" y="122" font-family="Segoe UI, Arial, sans-serif" font-size="38" font-weight="800" fill="${p.text}">${title}</text>
    <text x="54" y="156" font-family="Segoe UI, Arial, sans-serif" font-size="19" font-weight="500" fill="${p.textSub}">${author}  •  ${req}</text>
    <rect x="54" y="190" width="${barW}" height="6" rx="3" fill="${p.trackBg}"/>
    <rect x="54" y="190" width="${fw}" height="6" rx="3" fill="${p.accent}"/>
    <circle cx="${54 + fw}" cy="193" r="6.5" fill="${p.thumbKnob}"/>
    <text x="54" y="218" font-family="Consolas, monospace" font-size="12.5" font-weight="700" fill="${p.text}">${tStart}</text>
    <text x="${54 + barW}" y="218" text-anchor="end" font-family="Consolas, monospace" font-size="12.5" font-weight="700" fill="${p.textMuted}">${tEnd}</text>
    <!-- Right Glass Cover + EQ Card -->
    <rect x="682" y="20" width="258" height="220" rx="24" fill="${p.panel}" stroke="${p.borderStrong}" stroke-width="1.4"/>
    <g clip-path="url(#art)"><image href="${art}" x="698" y="34" width="212" height="148" preserveAspectRatio="xMidYMid slice"/></g>
    <rect x="698" y="34" width="212" height="148" rx="18" fill="none" stroke="${p.border}" stroke-width="1"/>
    <g transform="translate(702 190)">${eqBars(0, 20, 8, 5, 5, p.accent, Math.max(1, Math.round(8 * pct)), p.trackBg)}</g>
    <text x="908" y="214" text-anchor="end" font-family="Consolas, monospace" font-size="12" font-weight="700" fill="${p.text}">VOL ${vol}%</text>
  </g>
</svg>`, 960);
  }

  // ============================================================
  // NEW FULL HD 1920 x 1080 WIDESCREEN CARDS (5)
  // ============================================================

  if (key === 'hd_aurora') {
    const art = await fetchArtDataUri(data.thumbnail, ['#0284C7', '#38BDF8', '#818CF8', '#F0F9FF']);
    const p = extractPaletteFromDataUri(art, mode);
    const barW = 940, fw = Math.round(barW * pct);
    return renderSvg(`<svg width="1920" height="1080" viewBox="0 0 1920 1080" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <filter id="hdblur" filterUnits="userSpaceOnUse" x="-80" y="-80" width="2080" height="1240"><feGaussianBlur stdDeviation="70"/></filter>
    <linearGradient id="glassCard" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="rgba(255,255,255,0.18)"/><stop offset="100%" stop-color="${p.bg}" stop-opacity="0.52"/>
    </linearGradient>
    <clipPath id="art"><rect x="190" y="290" width="500" height="500" rx="56"/></clipPath>
  </defs>
  <rect width="1920" height="1080" fill="${p.bg}"/>
  <image href="${art}" x="0" y="0" width="1920" height="1080" preserveAspectRatio="xMidYMid slice" filter="url(#hdblur)" opacity="0.82"/>
  <rect width="1920" height="1080" fill="${p.bg}" opacity="0.34"/>
  <!-- Floating Frosted Glass Stage -->
  <rect x="120" y="210" width="1680" height="660" rx="72" fill="url(#glassCard)" stroke="rgba(255,255,255,0.32)" stroke-width="3"/>
  <!-- Cover Art -->
  <rect x="200" y="302" width="500" height="500" rx="56" fill="#000000" opacity="0.32"/>
  <g clip-path="url(#art)"><image href="${art}" x="190" y="290" width="500" height="500" preserveAspectRatio="xMidYMid slice"/></g>
  <rect x="190" y="290" width="500" height="500" rx="56" fill="none" stroke="rgba(255,255,255,0.42)" stroke-width="3"/>
  <!-- Metadata -->
  <rect x="760" y="310" width="248" height="52" rx="26" fill="${p.accent}" fill-opacity="0.9"/>
  <text x="884" y="344" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="22" font-weight="800" letter-spacing="3" fill="${p.accentInk}">NOW PLAYING</text>
  <rect x="1508" y="310" width="202" height="52" rx="26" fill="rgba(255,255,255,0.14)" stroke="rgba(255,255,255,0.25)" stroke-width="2"/>
  <text x="1609" y="344" text-anchor="middle" font-family="Consolas, monospace" font-size="22" font-weight="700" fill="#FFFFFF">VOL ${vol}%</text>
  <text x="760" y="486" font-family="Segoe UI, Arial, sans-serif" font-size="72" font-weight="800" fill="#FFFFFF">${escXml(trunc(data.title || 'Unknown Track', 22))}</text>
  <text x="760" y="556" font-family="Segoe UI, Arial, sans-serif" font-size="38" font-weight="500" fill="${p.accentText}">${escXml(trunc(data.author || 'Unknown Artist', 28))}  •  ${req}</text>
  <!-- Scrub Bar -->
  <rect x="760" y="650" width="${barW}" height="16" rx="8" fill="rgba(255,255,255,0.24)"/>
  <rect x="760" y="650" width="${fw}" height="16" rx="8" fill="${p.accent}"/>
  <circle cx="${760 + fw}" cy="658" r="18" fill="#FFFFFF"/>
  <text x="760" y="716" font-family="Consolas, monospace" font-size="28" font-weight="700" fill="#FFFFFF">${tStart}</text>
  <text x="${760 + barW}" y="716" text-anchor="end" font-family="Consolas, monospace" font-size="28" font-weight="700" fill="rgba(255,255,255,0.72)">${tEnd}</text>
  <!-- Minimal Controls -->
  <text x="760" y="788" font-family="Segoe UI, Arial, sans-serif" font-size="24" font-weight="700" letter-spacing="2" fill="rgba(255,255,255,0.62)">LOOP: ${loopLabel}</text>
  <g fill="#FFFFFF" transform="translate(1160 744)">
    <polygon points="34,8 34,54 0,31"/><rect x="-6" y="8" width="6" height="46" rx="3"/>
    <circle cx="110" cy="31" r="40" fill="${p.accent}"/>
    <rect x="96" y="12" width="10" height="38" rx="4" fill="${p.accentInk}"/><rect x="114" y="12" width="10" height="38" rx="4" fill="${p.accentInk}"/>
    <polygon points="186,8 186,54 220,31"/><rect x="220" y="8" width="6" height="46" rx="3"/>
  </g>
</svg>`, 1920);
  }

  if (key === 'hd_stage') {
    const art = await fetchArtDataUri(data.thumbnail, ['#6D28D9', '#A855F7', '#EC4899', '#FDF4FF']);
    const p = extractPaletteFromDataUri(art, mode);
    const barW = 860, fw = Math.round(barW * pct);
    return renderSvg(`<svg width="1920" height="1080" viewBox="0 0 1920 1080" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <filter id="hdblur" filterUnits="userSpaceOnUse" x="-80" y="-80" width="2080" height="1240"><feGaussianBlur stdDeviation="80"/></filter>
    <clipPath id="art"><rect x="130" y="170" width="740" height="740" rx="64"/></clipPath>
  </defs>
  <rect width="1920" height="1080" fill="${p.bg}"/>
  <image href="${art}" x="0" y="0" width="1920" height="1080" preserveAspectRatio="xMidYMid slice" filter="url(#hdblur)" opacity="0.72"/>
  <rect width="1920" height="1080" fill="${p.bg}" opacity="0.46"/>
  <!-- Left Giant Album Art -->
  <rect x="148" y="192" width="740" height="740" rx="64" fill="#000000" opacity="0.42"/>
  <g clip-path="url(#art)"><image href="${art}" x="130" y="170" width="740" height="740" preserveAspectRatio="xMidYMid slice"/></g>
  <rect x="130" y="170" width="740" height="740" rx="64" fill="none" stroke="rgba(255,255,255,0.34)" stroke-width="3"/>
  <!-- Right Airy Column -->
  <circle cx="966" cy="276" r="10" fill="${p.accent}"/>
  <text x="994" y="286" font-family="Segoe UI, Arial, sans-serif" font-size="24" font-weight="800" letter-spacing="4" fill="${p.accentText}">NOW PLAYING</text>
  <text x="954" y="424" font-family="Segoe UI, Arial, sans-serif" font-size="90" font-weight="800" fill="#FFFFFF">${titleShort}</text>
  <text x="954" y="502" font-family="Segoe UI, Arial, sans-serif" font-size="44" font-weight="500" fill="rgba(255,255,255,0.80)">${author}</text>
  <g font-family="Consolas, monospace" font-size="22" font-weight="700">
    <rect x="954" y="556" width="176" height="52" rx="26" fill="${p.accent}" fill-opacity="0.28"/><text x="1042" y="590" text-anchor="middle" fill="${p.accentText}">VOL ${vol}%</text>
    <rect x="1150" y="556" width="214" height="52" rx="26" fill="rgba(255,255,255,0.14)"/><text x="1257" y="590" text-anchor="middle" fill="#FFFFFF">LOOP: ${loopLabel}</text>
    <rect x="1384" y="556" width="320" height="52" rx="26" fill="rgba(255,255,255,0.14)"/><text x="1544" y="590" text-anchor="middle" fill="rgba(255,255,255,0.86)">${escXml(req.toUpperCase())}</text>
  </g>
  <rect x="954" y="688" width="${barW}" height="14" rx="7" fill="rgba(255,255,255,0.22)"/>
  <rect x="954" y="688" width="${fw}" height="14" rx="7" fill="${p.accent}"/>
  <circle cx="${954 + fw}" cy="695" r="16" fill="#FFFFFF"/>
  <text x="954" y="752" font-family="Consolas, monospace" font-size="28" font-weight="700" fill="#FFFFFF">${tStart}</text>
  <text x="${954 + barW}" y="752" text-anchor="end" font-family="Consolas, monospace" font-size="28" font-weight="700" fill="rgba(255,255,255,0.70)">${tEnd}</text>
  <g fill="#FFFFFF" transform="translate(1272 796)">
    <polygon points="34,8 34,54 0,31"/><rect x="-6" y="8" width="6" height="46" rx="3"/>
    <circle cx="110" cy="31" r="46" fill="#FFFFFF"/>
    <rect x="95" y="10" width="11" height="42" rx="4" fill="${p.bg}"/><rect x="114" y="10" width="11" height="42" rx="4" fill="${p.bg}"/>
    <polygon points="186,8 186,54 220,31"/><rect x="220" y="8" width="6" height="46" rx="3"/>
  </g>
</svg>`, 1920);
  }

  if (key === 'hd_cinema') {
    const art = await fetchArtDataUri(data.thumbnail, ['#991B1B', '#EF4444', '#F59E0B', '#FEF2F2']);
    const p = extractPaletteFromDataUri(art, mode);
    const barW = 1680, fw = Math.round(barW * pct);
    return renderSvg(`<svg width="1920" height="1080" viewBox="0 0 1920 1080" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="cFadeB" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${p.bg}" stop-opacity="0.16"/>
      <stop offset="52%" stop-color="${p.bg}" stop-opacity="0.46"/>
      <stop offset="100%" stop-color="${p.bg}" stop-opacity="0.96"/>
    </linearGradient>
    <linearGradient id="cFadeL" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="${p.bg}" stop-opacity="0.82"/>
      <stop offset="55%" stop-color="${p.bg}" stop-opacity="0.22"/>
      <stop offset="100%" stop-color="${p.bg}" stop-opacity="0.06"/>
    </linearGradient>
  </defs>
  <rect width="1920" height="1080" fill="${p.bg}"/>
  <image href="${art}" x="0" y="0" width="1920" height="1080" preserveAspectRatio="xMidYMid slice"/>
  <rect width="1920" height="1080" fill="url(#cFadeL)"/>
  <rect width="1920" height="1080" fill="url(#cFadeB)"/>
  <!-- Top Badges -->
  <rect x="120" y="90" width="246" height="54" rx="27" fill="${p.accent}"/>
  <text x="243" y="125" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="22" font-weight="800" letter-spacing="3" fill="${p.accentInk}">NOW PLAYING</text>
  <text x="1800" y="126" text-anchor="end" font-family="Consolas, monospace" font-size="26" font-weight="700" fill="rgba(255,255,255,0.82)">VOL ${vol}%  •  LOOP: ${loopLabel}</text>
  <!-- Bottom Hero Typography -->
  <text x="120" y="742" font-family="Segoe UI, Arial, sans-serif" font-size="112" font-weight="900" fill="#FFFFFF">${titleShort}</text>
  <text x="120" y="818" font-family="Segoe UI, Arial, sans-serif" font-size="48" font-weight="500" fill="${p.accentText}">${author}  •  Requested by ${req}</text>
  <!-- Edge-to-edge Cinema Scrubber -->
  <rect x="120" y="896" width="${barW}" height="14" rx="7" fill="rgba(255,255,255,0.24)"/>
  <rect x="120" y="896" width="${fw}" height="14" rx="7" fill="${p.accent}"/>
  <circle cx="${120 + fw}" cy="903" r="18" fill="#FFFFFF"/>
  <text x="120" y="968" font-family="Consolas, monospace" font-size="30" font-weight="700" fill="#FFFFFF">${tStart}</text>
  <text x="1800" y="968" text-anchor="end" font-family="Consolas, monospace" font-size="30" font-weight="700" fill="rgba(255,255,255,0.74)">${tEnd}</text>
</svg>`, 1920);
  }

  // ============================================================
  // SPOTIFY THEMED UI CARDS (3)
  // ============================================================

  if (key === 'spotify_bar') {
    const art = await fetchArtDataUri(data.thumbnail, ['#14532D', '#1DB954', '#16A34A', '#DCFCE7']);
    const p = extractPaletteFromDataUri(art, mode);
    const barW = 612, fw = Math.round(barW * pct);
    const spTitle = escXml(trunc(data.title || 'Unknown Track', 30));
    const spAuthor = escXml(trunc(data.author || 'Unknown Artist', 32));
    return renderSvg(`<svg width="960" height="220" viewBox="0 0 960 220" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="spBg" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${mixHex('#121212', p.accent, 0.24)}"/>
      <stop offset="55%" stop-color="#121212"/>
      <stop offset="100%" stop-color="#0D0D0D"/>
    </linearGradient>
    <clipPath id="card"><rect width="960" height="220" rx="22"/></clipPath>
    <clipPath id="art"><rect x="28" y="28" width="164" height="164" rx="14"/></clipPath>
  </defs>
  <g clip-path="url(#card)">
    <rect width="960" height="220" fill="url(#spBg)"/>
    <rect x="1" y="1" width="958" height="218" rx="21" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="2"/>
    <g clip-path="url(#art)"><image href="${art}" x="28" y="28" width="164" height="164" preserveAspectRatio="xMidYMid slice"/></g>
    <!-- Spotify Brand Dot -->
    <circle cx="228" cy="48" r="9" fill="#1DB954"/>
    <path d="M223,45 Q228,43 233,45 M223.5,48.5 Q228,46.8 232.5,48.5 M224.2,51.8 Q228,50.5 231.8,51.8" fill="none" stroke="#121212" stroke-width="1.6" stroke-linecap="round"/>
    <text x="246" y="53" font-family="Segoe UI, Arial, sans-serif" font-size="12" font-weight="800" letter-spacing="1.8" fill="#1DB954">SPOTIFY  •  NOW PLAYING</text>
    <text x="926" y="53" text-anchor="end" font-family="Consolas, monospace" font-size="12" font-weight="700" fill="#B3B3B3">VOL ${vol}%</text>
    <text x="218" y="102" font-family="Segoe UI, Arial, sans-serif" font-size="34" font-weight="800" fill="#FFFFFF">${spTitle}</text>
    <text x="218" y="132" font-family="Segoe UI, Arial, sans-serif" font-size="18" font-weight="500" fill="#B3B3B3">${spAuthor}  •  ${req}</text>
    <!-- Progress Bar -->
    <text x="218" y="176" font-family="Consolas, monospace" font-size="12.5" font-weight="700" fill="#B3B3B3">${tStart}</text>
    <rect x="268" y="168" width="${barW}" height="6" rx="3" fill="#404040"/>
    <rect x="268" y="168" width="${fw}" height="6" rx="3" fill="#1DB954"/>
    <circle cx="${268 + fw}" cy="171" r="6.5" fill="#FFFFFF"/>
    <text x="932" y="176" text-anchor="end" font-family="Consolas, monospace" font-size="12.5" font-weight="700" fill="#B3B3B3">${tEnd}</text>
  </g>
</svg>`, 960);
  }

  if (key === 'spotify_card') {
    const art = await fetchArtDataUri(data.thumbnail, ['#14532D', '#1DB954', '#059669', '#ECFDF5']);
    const p = extractPaletteFromDataUri(art, mode);
    const barW = 892, fw = Math.round(barW * pct);
    const spTitle = escXml(trunc(data.title || 'Unknown Track', 28));
    const spAuthor = escXml(trunc(data.author || 'Unknown Artist', 32));
    return renderSvg(`<svg width="960" height="300" viewBox="0 0 960 300" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="spHero" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0%" stop-color="${mixHex(p.accent, '#121212', 0.42)}"/>
      <stop offset="68%" stop-color="#121212"/>
      <stop offset="100%" stop-color="#0B0B0B"/>
    </linearGradient>
    <clipPath id="card"><rect width="960" height="300" rx="22"/></clipPath>
    <clipPath id="art"><rect x="34" y="34" width="164" height="164" rx="10"/></clipPath>
  </defs>
  <g clip-path="url(#card)">
    <rect width="960" height="300" fill="url(#spHero)"/>
    <rect x="1" y="1" width="958" height="298" rx="21" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="2"/>
    <rect x="40" y="42" width="164" height="164" rx="10" fill="#000000" opacity="0.45"/>
    <g clip-path="url(#art)"><image href="${art}" x="34" y="34" width="164" height="164" preserveAspectRatio="xMidYMid slice"/></g>
    <text x="226" y="64" font-family="Segoe UI, Arial, sans-serif" font-size="12" font-weight="800" letter-spacing="1.6" fill="#FFFFFF">SONG  •  ${loopLabel}</text>
    <text x="226" y="128" font-family="Segoe UI, Arial, sans-serif" font-size="46" font-weight="900" fill="#FFFFFF">${spTitle}</text>
    <text x="226" y="164" font-family="Segoe UI, Arial, sans-serif" font-size="19" font-weight="500" fill="#D4D4D8">${spAuthor}  •  Requested by ${req}</text>
    <!-- Green Play Pill Top-Right -->
    <circle cx="894" cy="116" r="32" fill="#1DB954"/>
    <polygon points="886,102 886,130 909,116" fill="#121212"/>
    <!-- Full-Width Bottom Spotify Scrubber -->
    <rect x="34" y="232" width="${barW}" height="6" rx="3" fill="#404040"/>
    <rect x="34" y="232" width="${fw}" height="6" rx="3" fill="#1DB954"/>
    <circle cx="${34 + fw}" cy="235" r="7" fill="#FFFFFF"/>
    <text x="34" y="264" font-family="Consolas, monospace" font-size="13" font-weight="700" fill="#B3B3B3">${tStart}</text>
    <text x="480" y="264" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="12" font-weight="700" letter-spacing="1.2" fill="#1DB954">VOL ${vol}%</text>
    <text x="926" y="264" text-anchor="end" font-family="Consolas, monospace" font-size="13" font-weight="700" fill="#B3B3B3">${tEnd}</text>
  </g>
</svg>`, 960);
  }

  if (key === 'spotify_mini') {
    const art = await fetchArtDataUri(data.thumbnail, ['#14532D', '#1DB954', '#22C55E', '#DCFCE7']);
    const p = extractPaletteFromDataUri(art, mode);
    const barW = 590, fw = Math.round(barW * pct);
    const spTitle = escXml(trunc(data.title || 'Unknown Track', 30));
    const spAuthor = escXml(trunc(data.author || 'Unknown Artist', 30));
    return renderSvg(`<svg width="900" height="148" viewBox="0 0 900 148" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="spMini" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="${mixHex('#181818', p.accent, 0.20)}"/>
      <stop offset="100%" stop-color="#121212"/>
    </linearGradient>
    <clipPath id="card"><rect width="900" height="148" rx="18"/></clipPath>
    <clipPath id="art"><rect x="20" y="20" width="108" height="108" rx="10"/></clipPath>
  </defs>
  <g clip-path="url(#card)">
    <rect width="900" height="148" fill="url(#spMini)"/>
    <rect x="1" y="1" width="898" height="146" rx="17" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="2"/>
    <g clip-path="url(#art)"><image href="${art}" x="20" y="20" width="108" height="108" preserveAspectRatio="xMidYMid slice"/></g>
    <text x="150" y="58" font-family="Segoe UI, Arial, sans-serif" font-size="27" font-weight="800" fill="#FFFFFF">${spTitle}</text>
    <text x="150" y="84" font-family="Segoe UI, Arial, sans-serif" font-size="16" font-weight="500" fill="#B3B3B3">${spAuthor}  •  ${tStart} / ${tEnd}</text>
    <rect x="150" y="106" width="${barW}" height="5" rx="2.5" fill="#404040"/>
    <rect x="150" y="106" width="${fw}" height="5" rx="2.5" fill="#1DB954"/>
    <circle cx="${150 + fw}" cy="108.5" r="5.5" fill="#FFFFFF"/>
    <circle cx="830" cy="74" r="32" fill="#1DB954"/>
    <polygon points="822,60 822,88 846,74" fill="#121212"/>
  </g>
</svg>`, 900);
  }

  // ============================================================
  // MADE BY VINAY — NEW PACK (5)
  // ============================================================

  if (key === 'neon_edge') {
    const art = await fetchArtDataUri(data.thumbnail, ['#0E7490', '#22D3EE', '#818CF8', '#ECFEFF']);
    const p = extractPaletteFromDataUri(art, mode);
    const barW = 640, fw = Math.round(barW * pct);
    return renderSvg(`<svg width="960" height="240" viewBox="0 0 960 240" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <filter id="bgb" filterUnits="userSpaceOnUse" x="-40" y="-40" width="1040" height="320"><feGaussianBlur stdDeviation="28"/></filter>
    <linearGradient id="edgeBar" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="${p.accent}"/><stop offset="100%" stop-color="${p.accent2}"/></linearGradient>
    <linearGradient id="prog" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="${p.accent}"/><stop offset="100%" stop-color="${p.accent2}"/></linearGradient>
    <clipPath id="card"><rect width="960" height="240" rx="24"/></clipPath>
    <clipPath id="art"><rect x="44" y="34" width="172" height="172" rx="20"/></clipPath>
  </defs>
  <g clip-path="url(#card)">
    <rect width="960" height="240" fill="${p.bg}"/>
    <image href="${art}" x="0" y="0" width="960" height="240" preserveAspectRatio="xMidYMid slice" filter="url(#bgb)" opacity="0.46"/>
    <rect width="960" height="240" fill="${p.bg}" opacity="0.58"/>
    <!-- Signature Left Gradient Edge Bar -->
    <rect x="0" y="0" width="12" height="240" fill="url(#edgeBar)"/>
    <rect x="1" y="1" width="958" height="238" rx="23" fill="none" stroke="rgba(255,255,255,0.16)" stroke-width="1.5"/>
    <g clip-path="url(#art)"><image href="${art}" x="44" y="34" width="172" height="172" preserveAspectRatio="xMidYMid slice"/></g>
    <rect x="44" y="34" width="172" height="172" rx="20" fill="none" stroke="rgba(255,255,255,0.28)" stroke-width="1.2"/>
    <text x="246" y="72" font-family="Segoe UI, Arial, sans-serif" font-size="11" font-weight="800" letter-spacing="2.2" fill="${p.accentText}">NOW PLAYING</text>
    <rect x="752" y="52" width="76" height="24" rx="12" fill="rgba(255,255,255,0.12)"/>
    <text x="790" y="68" text-anchor="middle" font-family="Consolas, monospace" font-size="11" font-weight="700" fill="#FFFFFF">VOL ${vol}%</text>
    <rect x="836" y="52" width="72" height="24" rx="12" fill="${p.accent}" fill-opacity="0.24"/>
    <text x="872" y="68" text-anchor="middle" font-family="Consolas, monospace" font-size="11" font-weight="700" fill="${p.accentText}">${loopLabel}</text>
    <text x="246" y="118" font-family="Segoe UI, Arial, sans-serif" font-size="35" font-weight="800" fill="#FFFFFF">${escXml(trunc(data.title || 'Unknown Track', 26))}</text>
    <text x="246" y="148" font-family="Segoe UI, Arial, sans-serif" font-size="18" font-weight="500" fill="rgba(255,255,255,0.74)">${author}  •  ${req}</text>
    <rect x="246" y="180" width="${barW}" height="6" rx="3" fill="rgba(255,255,255,0.18)"/>
    <rect x="246" y="180" width="${fw}" height="6" rx="3" fill="url(#prog)"/>
    <circle cx="${246 + fw}" cy="183" r="6.5" fill="#FFFFFF"/>
    <text x="246" y="208" font-family="Consolas, monospace" font-size="12.5" font-weight="700" fill="#FFFFFF">${tStart}</text>
    <text x="${246 + barW}" y="208" text-anchor="end" font-family="Consolas, monospace" font-size="12.5" font-weight="700" fill="rgba(255,255,255,0.68)">${tEnd}</text>
  </g>
</svg>`, 960);
  }

  if (key === 'mono_glass') {
    const art = await fetchArtDataUri(data.thumbnail, ['#334155', '#64748B', '#94A3B8', '#F8FAFC']);
    const p = extractPaletteFromDataUri(art, mode);
    const barW = 670, fw = Math.round(barW * pct);
    return renderSvg(`<svg width="960" height="220" viewBox="0 0 960 220" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <filter id="bgb" filterUnits="userSpaceOnUse" x="-40" y="-40" width="1040" height="300"><feGaussianBlur stdDeviation="30"/></filter>
    <clipPath id="card"><rect width="960" height="220" rx="22"/></clipPath>
    <clipPath id="art"><rect x="752" y="26" width="168" height="168" rx="16"/></clipPath>
  </defs>
  <g clip-path="url(#card)">
    <rect width="960" height="220" fill="#0B0D12"/>
    <image href="${art}" x="0" y="0" width="960" height="220" preserveAspectRatio="xMidYMid slice" filter="url(#bgb)" opacity="0.22"/>
    <rect width="960" height="220" fill="#0B0D12" opacity="0.62"/>
    <rect x="1" y="1" width="958" height="218" rx="21" fill="none" stroke="rgba(255,255,255,0.14)" stroke-width="1.5"/>
    <text x="42" y="48" font-family="Consolas, monospace" font-size="11" font-weight="700" letter-spacing="2.4" fill="rgba(255,255,255,0.52)">TRACK  •  VOL ${vol}%  •  ${loopLabel}</text>
    <line x1="42" y1="62" x2="712" y2="62" stroke="rgba(255,255,255,0.12)" stroke-width="1"/>
    <text x="42" y="114" font-family="Georgia, 'Times New Roman', serif" font-size="38" font-weight="700" fill="#FFFFFF">${escXml(trunc(data.title || 'Unknown Track', 26))}</text>
    <text x="42" y="144" font-family="Segoe UI, Arial, sans-serif" font-size="17" font-weight="400" fill="rgba(255,255,255,0.68)">${author}  •  ${req}</text>
    <rect x="42" y="176" width="${barW}" height="3" rx="1.5" fill="rgba(255,255,255,0.18)"/>
    <rect x="42" y="176" width="${fw}" height="3" rx="1.5" fill="${p.accent}"/>
    <rect x="${42 + fw - 4}" y="170" width="8" height="15" rx="2" fill="#FFFFFF"/>
    <text x="42" y="200" font-family="Consolas, monospace" font-size="11.5" font-weight="700" fill="rgba(255,255,255,0.82)">${tStart}</text>
    <text x="${42 + barW}" y="200" text-anchor="end" font-family="Consolas, monospace" font-size="11.5" font-weight="700" fill="rgba(255,255,255,0.52)">${tEnd}</text>
    <g clip-path="url(#art)"><image href="${art}" x="752" y="26" width="168" height="168" preserveAspectRatio="xMidYMid slice"/></g>
    <rect x="752" y="26" width="168" height="168" rx="16" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="1.2"/>
  </g>
</svg>`, 960);
  }

  if (key === 'wave_dock') {
    const art = await fetchArtDataUri(data.thumbnail, ['#047857', '#10B981', '#22D3EE', '#ECFDF5']);
    const p = extractPaletteFromDataUri(art, mode);
    const barW = 736, fw = Math.round(barW * pct);
    return renderSvg(`<svg width="980" height="240" viewBox="0 0 980 240" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <filter id="bgb" filterUnits="userSpaceOnUse" x="-40" y="-40" width="1060" height="320"><feGaussianBlur stdDeviation="28"/></filter>
    <clipPath id="card"><rect width="980" height="240" rx="28"/></clipPath>
    <clipPath id="art"><rect x="34" y="30" width="110" height="110" rx="20"/></clipPath>
  </defs>
  <g clip-path="url(#card)">
    <rect width="980" height="240" fill="${p.bg}"/>
    <image href="${art}" x="0" y="0" width="980" height="240" preserveAspectRatio="xMidYMid slice" filter="url(#bgb)" opacity="0.54"/>
    <rect width="980" height="240" fill="${p.bg}" opacity="0.56"/>
    <rect x="1.2" y="1.2" width="977.6" height="237.6" rx="26.8" fill="none" stroke="rgba(255,255,255,0.18)" stroke-width="1.5"/>
    <g clip-path="url(#art)"><image href="${art}" x="34" y="30" width="110" height="110" preserveAspectRatio="xMidYMid slice"/></g>
    <rect x="34" y="30" width="110" height="110" rx="20" fill="none" stroke="rgba(255,255,255,0.3)" stroke-width="1.2"/>
    <text x="168" y="76" font-family="Segoe UI, Arial, sans-serif" font-size="33" font-weight="800" fill="#FFFFFF">${escXml(trunc(data.title || 'Unknown Track', 26))}</text>
    <text x="168" y="108" font-family="Segoe UI, Arial, sans-serif" font-size="18" font-weight="500" fill="${p.accentText}">${author}  •  ${req}</text>
    <g transform="translate(804 58)">${eqBars(0, 26, 10, 5, 6, p.accent, Math.max(1, Math.round(10 * pct)), 'rgba(255,255,255,0.22)')}</g>
    <!-- Bottom Dock Bar with Pill Timers -->
    <rect x="34" y="164" width="912" height="50" rx="25" fill="rgba(255,255,255,0.08)" stroke="rgba(255,255,255,0.16)" stroke-width="1"/>
    <text x="68" y="194" text-anchor="middle" font-family="Consolas, monospace" font-size="12.5" font-weight="700" fill="#FFFFFF">${tStart}</text>
    <rect x="112" y="186" width="${barW}" height="6" rx="3" fill="rgba(255,255,255,0.20)"/>
    <rect x="112" y="186" width="${fw}" height="6" rx="3" fill="${p.accent}"/>
    <circle cx="${112 + fw}" cy="189" r="6.5" fill="#FFFFFF"/>
    <text x="898" y="194" text-anchor="middle" font-family="Consolas, monospace" font-size="12.5" font-weight="700" fill="rgba(255,255,255,0.72)">${tEnd}</text>
  </g>
</svg>`, 980);
  }

  if (key === 'cover_band') {
    const art = await fetchArtDataUri(data.thumbnail, ['#9F1239', '#F43F5E', '#FB923C', '#FFF1F2']);
    const p = extractPaletteFromDataUri(art, mode);
    const barW = 540, fw = Math.round(barW * pct);
    return renderSvg(`<svg width="1000" height="250" viewBox="0 0 1000 250" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="cbFade" x1="0" y1="0" x2="1" y2="0">
      <stop offset="0%" stop-color="${p.bg}" stop-opacity="0.96"/>
      <stop offset="48%" stop-color="${p.bg}" stop-opacity="0.88"/>
      <stop offset="72%" stop-color="${p.bg}" stop-opacity="0.24"/>
      <stop offset="100%" stop-color="${p.bg}" stop-opacity="0.06"/>
    </linearGradient>
    <clipPath id="card"><rect width="1000" height="250" rx="26"/></clipPath>
  </defs>
  <g clip-path="url(#card)">
    <rect width="1000" height="250" fill="${p.bg}"/>
    <image href="${art}" x="420" y="0" width="580" height="250" preserveAspectRatio="xMidYMid slice"/>
    <rect width="1000" height="250" fill="url(#cbFade)"/>
    <rect x="1.2" y="1.2" width="997.6" height="247.6" rx="24.8" fill="none" stroke="rgba(255,255,255,0.16)" stroke-width="1.5"/>
    <rect x="44" y="34" width="118" height="24" rx="12" fill="${p.accent}"/>
    <text x="103" y="50" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="10.5" font-weight="800" letter-spacing="1.4" fill="${p.accentInk}">NOW PLAYING</text>
    <text x="178" y="50" font-family="Consolas, monospace" font-size="11.5" font-weight="700" fill="rgba(255,255,255,0.68)">VOL ${vol}%  •  ${loopLabel}</text>
    <text x="44" y="122" font-family="Segoe UI, Arial, sans-serif" font-size="38" font-weight="800" fill="#FFFFFF">${escXml(trunc(data.title || 'Unknown Track', 24))}</text>
    <text x="44" y="154" font-family="Segoe UI, Arial, sans-serif" font-size="18" font-weight="500" fill="${p.accentText}">${author}  •  ${req}</text>
    <rect x="44" y="192" width="${barW}" height="6" rx="3" fill="rgba(255,255,255,0.22)"/>
    <rect x="44" y="192" width="${fw}" height="6" rx="3" fill="${p.accent}"/>
    <circle cx="${44 + fw}" cy="195" r="6.5" fill="#FFFFFF"/>
    <text x="44" y="220" font-family="Consolas, monospace" font-size="12.5" font-weight="700" fill="#FFFFFF">${tStart}</text>
    <text x="${44 + barW}" y="220" text-anchor="end" font-family="Consolas, monospace" font-size="12.5" font-weight="700" fill="rgba(255,255,255,0.72)">${tEnd}</text>
  </g>
</svg>`, 1000);
  }

  if (key === 'orbit_player') {
    const art = await fetchArtDataUri(data.thumbnail, ['#4C1D95', '#8B5CF6', '#EC4899', '#FDF4FF']);
    const p = extractPaletteFromDataUri(art, mode);
    const circ = Math.round(2 * Math.PI * 82);
    const dash = Math.round(circ * pct);
    const barW = 610, fw = Math.round(barW * pct);
    return renderSvg(`<svg width="940" height="240" viewBox="0 0 940 240" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <filter id="bgb" filterUnits="userSpaceOnUse" x="-40" y="-40" width="1020" height="320"><feGaussianBlur stdDeviation="28"/></filter>
    <clipPath id="card"><rect width="940" height="240" rx="30"/></clipPath>
    <clipPath id="orb"><circle cx="126" cy="120" r="68"/></clipPath>
  </defs>
  <g clip-path="url(#card)">
    <rect width="940" height="240" fill="${p.bg}"/>
    <image href="${art}" x="0" y="0" width="940" height="240" preserveAspectRatio="xMidYMid slice" filter="url(#bgb)" opacity="0.54"/>
    <rect width="940" height="240" fill="${p.bg}" opacity="0.50"/>
    <rect x="1.2" y="1.2" width="937.6" height="237.6" rx="28.8" fill="none" stroke="rgba(255,255,255,0.20)" stroke-width="1.5"/>
    <!-- Circular Progress Orbit Ring around Cover -->
    <circle cx="126" cy="120" r="82" fill="none" stroke="rgba(255,255,255,0.16)" stroke-width="6"/>
    <circle cx="126" cy="120" r="82" fill="none" stroke="${p.accent}" stroke-width="6" stroke-dasharray="${dash} ${circ}" stroke-linecap="round" transform="rotate(-90 126 120)"/>
    <g clip-path="url(#orb)"><image href="${art}" x="58" y="52" width="136" height="136" preserveAspectRatio="xMidYMid slice"/></g>
    <!-- Right Info Glass Panel -->
    <rect x="242" y="26" width="668" height="188" rx="24" fill="rgba(255,255,255,0.08)" stroke="rgba(255,255,255,0.18)" stroke-width="1.2"/>
    <text x="278" y="68" font-family="Segoe UI, Arial, sans-serif" font-size="11" font-weight="800" letter-spacing="2" fill="${p.accentText}">ORBIT  •  ${loopLabel}</text>
    <rect x="794" y="50" width="84" height="24" rx="12" fill="rgba(255,255,255,0.14)"/>
    <text x="836" y="66" text-anchor="middle" font-family="Consolas, monospace" font-size="11" font-weight="700" fill="#FFFFFF">VOL ${vol}%</text>
    <text x="278" y="114" font-family="Segoe UI, Arial, sans-serif" font-size="33" font-weight="800" fill="#FFFFFF">${escXml(trunc(data.title || 'Unknown Track', 25))}</text>
    <text x="278" y="144" font-family="Segoe UI, Arial, sans-serif" font-size="17" font-weight="500" fill="rgba(255,255,255,0.76)">${author}  •  ${req}</text>
    <rect x="278" y="172" width="${barW}" height="5" rx="2.5" fill="rgba(255,255,255,0.20)"/>
    <rect x="278" y="172" width="${fw}" height="5" rx="2.5" fill="${p.accent}"/>
    <circle cx="${278 + fw}" cy="174.5" r="5.5" fill="#FFFFFF"/>
    <text x="278" y="198" font-family="Consolas, monospace" font-size="12" font-weight="700" fill="#FFFFFF">${tStart}</text>
    <text x="${278 + barW}" y="198" text-anchor="end" font-family="Consolas, monospace" font-size="12" font-weight="700" fill="rgba(255,255,255,0.68)">${tEnd}</text>
  </g>
</svg>`, 940);
  }

  // ============================================================
  // MADE BY VINAY — FINAL PACK (filling to 25)
  // ============================================================

  if (key === 'vinyl_duo') {
    const art = await fetchArtDataUri(data.thumbnail, ['#312E81', '#6366F1', '#A855F7', '#EEF2FF']);
    const p = extractPaletteFromDataUri(art, mode);
    const barW = 560, fw = Math.round(barW * pct);
    return renderSvg(`<svg width="960" height="240" viewBox="0 0 960 240" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <filter id="bgb" filterUnits="userSpaceOnUse" x="-40" y="-40" width="1040" height="320"><feGaussianBlur stdDeviation="28"/></filter>
    <clipPath id="card"><rect width="960" height="240" rx="28"/></clipPath>
    <clipPath id="art"><rect x="760" y="34" width="170" height="172" rx="18"/></clipPath>
  </defs>
  <g clip-path="url(#card)">
    <rect width="960" height="240" fill="${p.bg}"/>
    <image href="${art}" x="0" y="0" width="960" height="240" preserveAspectRatio="xMidYMid slice" filter="url(#bgb)" opacity="0.54"/>
    <rect width="960" height="240" fill="${p.bg}" opacity="0.54"/>
    <rect x="1.2" y="1.2" width="957.6" height="237.6" rx="26.8" fill="none" stroke="rgba(255,255,255,0.20)" stroke-width="1.5"/>
    <!-- Left Metadata -->
    <text x="44" y="64" font-family="Segoe UI, Arial, sans-serif" font-size="11" font-weight="800" letter-spacing="2.2" fill="${p.accentText}">NOW SPINNING  •  ${loopLabel}</text>
    <text x="44" y="116" font-family="Segoe UI, Arial, sans-serif" font-size="36" font-weight="800" fill="#FFFFFF">${escXml(trunc(data.title || 'Unknown Track', 23))}</text>
    <text x="44" y="148" font-family="Segoe UI, Arial, sans-serif" font-size="18" font-weight="500" fill="rgba(255,255,255,0.78)">${author}  •  ${req}</text>
    <rect x="44" y="182" width="${barW}" height="5.5" rx="2.75" fill="rgba(255,255,255,0.20)"/>
    <rect x="44" y="182" width="${fw}" height="5.5" rx="2.75" fill="${p.accent}"/>
    <circle cx="${44 + fw}" cy="184.75" r="6" fill="#FFFFFF"/>
    <text x="44" y="210" font-family="Consolas, monospace" font-size="12" font-weight="700" fill="#FFFFFF">${tStart}</text>
    <text x="${44 + barW}" y="210" text-anchor="end" font-family="Consolas, monospace" font-size="12" font-weight="700" fill="rgba(255,255,255,0.68)">${tEnd}  •  VOL ${vol}%</text>
    <!-- Right Vinyl peeking LEFT + Sleeve -->
    <circle cx="754" cy="120" r="78" fill="#09090D" stroke="${p.accent}" stroke-opacity="0.55" stroke-width="1.8"/>
    <circle cx="754" cy="120" r="60" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="1.5"/>
    <circle cx="754" cy="120" r="42" fill="none" stroke="rgba(255,255,255,0.08)" stroke-width="1.5"/>
    <circle cx="754" cy="120" r="24" fill="${p.accent}"/>
    <g clip-path="url(#art)"><image href="${art}" x="760" y="34" width="170" height="172" preserveAspectRatio="xMidYMid slice"/></g>
    <rect x="760" y="34" width="170" height="172" rx="18" fill="none" stroke="rgba(255,255,255,0.32)" stroke-width="1.2"/>
  </g>
</svg>`, 960);
  }

  if (key === 'capsule_deck') {
    const art = await fetchArtDataUri(data.thumbnail, ['#047857', '#10B981', '#0EA5E9', '#ECFDF5']);
    const p = extractPaletteFromDataUri(art, mode);
    const barW = 590, fw = Math.round(barW * pct);
    return renderSvg(`<svg width="940" height="200" viewBox="0 0 940 200" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <filter id="bgb" filterUnits="userSpaceOnUse" x="-40" y="-40" width="1020" height="280"><feGaussianBlur stdDeviation="26"/></filter>
    <clipPath id="card"><rect width="940" height="200" rx="100"/></clipPath>
    <clipPath id="orb"><circle cx="102" cy="100" r="68"/></clipPath>
  </defs>
  <g clip-path="url(#card)">
    <rect width="940" height="200" fill="${p.bg}"/>
    <image href="${art}" x="0" y="0" width="940" height="200" preserveAspectRatio="xMidYMid slice" filter="url(#bgb)" opacity="0.52"/>
    <rect width="940" height="200" fill="${p.bg}" opacity="0.52"/>
    <rect x="1.5" y="1.5" width="937" height="197" rx="98.5" fill="none" stroke="rgba(255,255,255,0.22)" stroke-width="1.6"/>
    <!-- Inner subtle glass capsule -->
    <rect x="196" y="26" width="690" height="148" rx="74" fill="rgba(255,255,255,0.08)" stroke="rgba(255,255,255,0.16)" stroke-width="1.2"/>
    <g clip-path="url(#orb)"><image href="${art}" x="34" y="32" width="136" height="136" preserveAspectRatio="xMidYMid slice"/></g>
    <circle cx="102" cy="100" r="68" fill="none" stroke="${p.accent}" stroke-width="3"/>
    <text x="242" y="78" font-family="Segoe UI, Arial, sans-serif" font-size="31" font-weight="800" fill="#FFFFFF">${escXml(trunc(data.title || 'Unknown Track', 25))}</text>
    <text x="242" y="106" font-family="Segoe UI, Arial, sans-serif" font-size="16" font-weight="500" fill="${p.accentText}">${author}  •  ${req}</text>
    <rect x="242" y="130" width="${barW}" height="6" rx="3" fill="rgba(255,255,255,0.20)"/>
    <rect x="242" y="130" width="${fw}" height="6" rx="3" fill="${p.accent}"/>
    <circle cx="${242 + fw}" cy="133" r="6" fill="#FFFFFF"/>
    <text x="242" y="156" font-family="Consolas, monospace" font-size="11.5" font-weight="700" fill="#FFFFFF">${tStart}</text>
    <text x="${242 + barW}" y="156" text-anchor="end" font-family="Consolas, monospace" font-size="11.5" font-weight="700" fill="rgba(255,255,255,0.68)">${tEnd}  •  VOL ${vol}%</text>
  </g>
</svg>`, 940);
  }

  if (key === 'frame_glow') {
    const art = await fetchArtDataUri(data.thumbnail, ['#0369A1', '#38BDF8', '#A855F7', '#F0F9FF']);
    const p = extractPaletteFromDataUri(art, mode);
    const barW = 640, fw = Math.round(barW * pct);
    return renderSvg(`<svg width="960" height="250" viewBox="0 0 960 250" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <filter id="bgb" filterUnits="userSpaceOnUse" x="-40" y="-40" width="1040" height="330"><feGaussianBlur stdDeviation="28"/></filter>
    <linearGradient id="fgFrame" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${p.accent}"/><stop offset="50%" stop-color="rgba(255,255,255,0.28)"/><stop offset="100%" stop-color="${p.accent2}"/></linearGradient>
    <clipPath id="card"><rect width="960" height="250" rx="28"/></clipPath>
    <clipPath id="art"><rect x="34" y="34" width="182" height="182" rx="22"/></clipPath>
  </defs>
  <g clip-path="url(#card)">
    <rect width="960" height="250" fill="${p.bg}"/>
    <image href="${art}" x="0" y="0" width="960" height="250" preserveAspectRatio="xMidYMid slice" filter="url(#bgb)" opacity="0.54"/>
    <rect width="960" height="250" fill="${p.bg}" opacity="0.56"/>
    <!-- Thin Gradient Outer Frame -->
    <rect x="3" y="3" width="954" height="244" rx="26" fill="none" stroke="url(#fgFrame)" stroke-width="3"/>
    <g clip-path="url(#art)"><image href="${art}" x="34" y="34" width="182" height="182" preserveAspectRatio="xMidYMid slice"/></g>
    <rect x="34" y="34" width="182" height="182" rx="22" fill="none" stroke="rgba(255,255,255,0.32)" stroke-width="1.4"/>
    <text x="248" y="76" font-family="Segoe UI, Arial, sans-serif" font-size="11" font-weight="800" letter-spacing="2.2" fill="${p.accentText}">NOW PLAYING  •  ${loopLabel}</text>
    <text x="248" y="124" font-family="Segoe UI, Arial, sans-serif" font-size="36" font-weight="800" fill="#FFFFFF">${escXml(trunc(data.title || 'Unknown Track', 25))}</text>
    <text x="248" y="156" font-family="Segoe UI, Arial, sans-serif" font-size="18" font-weight="500" fill="rgba(255,255,255,0.78)">${author}  •  ${req}</text>
    <rect x="248" y="188" width="${barW}" height="6" rx="3" fill="rgba(255,255,255,0.20)"/>
    <rect x="248" y="188" width="${fw}" height="6" rx="3" fill="url(#fgFrame)"/>
    <circle cx="${248 + fw}" cy="191" r="7" fill="#FFFFFF"/>
    <text x="248" y="216" font-family="Consolas, monospace" font-size="12.5" font-weight="700" fill="#FFFFFF">${tStart}</text>
    <text x="${248 + barW}" y="216" text-anchor="end" font-family="Consolas, monospace" font-size="12.5" font-weight="700" fill="rgba(255,255,255,0.70)">${tEnd}  •  VOL ${vol}%</text>
  </g>
</svg>`, 960);
  }

  if (key === 'horizon_bar') {
    const art = await fetchArtDataUri(data.thumbnail, ['#B45309', '#F59E0B', '#EF4444', '#FEF3C7']);
    const p = extractPaletteFromDataUri(art, mode);
    const barW = 1000, fw = Math.round(barW * pct);
    return renderSvg(`<svg width="1000" height="200" viewBox="0 0 1000 200" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <filter id="bgb" filterUnits="userSpaceOnUse" x="-40" y="-40" width="1080" height="280"><feGaussianBlur stdDeviation="28"/></filter>
    <clipPath id="card"><rect width="1000" height="200" rx="24"/></clipPath>
    <clipPath id="art"><rect x="30" y="30" width="132" height="132" rx="18"/></clipPath>
  </defs>
  <g clip-path="url(#card)">
    <rect width="1000" height="200" fill="${p.bg}"/>
    <image href="${art}" x="0" y="0" width="1000" height="200" preserveAspectRatio="xMidYMid slice" filter="url(#bgb)" opacity="0.54"/>
    <rect width="1000" height="200" fill="${p.bg}" opacity="0.56"/>
    <rect x="1.2" y="1.2" width="997.6" height="197.6" rx="22.8" fill="none" stroke="rgba(255,255,255,0.18)" stroke-width="1.5"/>
    <g clip-path="url(#art)"><image href="${art}" x="30" y="30" width="132" height="132" preserveAspectRatio="xMidYMid slice"/></g>
    <rect x="30" y="30" width="132" height="132" rx="18" fill="none" stroke="rgba(255,255,255,0.28)" stroke-width="1.2"/>
    <text x="190" y="88" font-family="Segoe UI, Arial, sans-serif" font-size="34" font-weight="800" fill="#FFFFFF">${escXml(trunc(data.title || 'Unknown Track', 28))}</text>
    <text x="190" y="122" font-family="Segoe UI, Arial, sans-serif" font-size="18" font-weight="500" fill="${p.accentText}">${author}  •  ${req}</text>
    <text x="962" y="86" text-anchor="end" font-family="Consolas, monospace" font-size="18" font-weight="700" fill="#FFFFFF">${tStart} / ${tEnd}</text>
    <text x="962" y="118" text-anchor="end" font-family="Consolas, monospace" font-size="12" font-weight="700" fill="rgba(255,255,255,0.62)">VOL ${vol}%  •  ${loopLabel}</text>
    <!-- Edge-to-edge bottom glowing progress ribbon -->
    <rect x="0" y="190" width="${barW}" height="10" fill="rgba(255,255,255,0.18)"/>
    <rect x="0" y="190" width="${fw}" height="10" fill="${p.accent}"/>
  </g>
</svg>`, 1000);
  }

  if (key === 'prism_card') {
    const art = await fetchArtDataUri(data.thumbnail, ['#9D174D', '#EC4899', '#8B5CF6', '#FDF2F8']);
    const p = extractPaletteFromDataUri(art, mode);
    const barW = 636, fw = Math.round(barW * pct);
    return renderSvg(`<svg width="960" height="240" viewBox="0 0 960 240" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="prism" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0%" stop-color="${mixHex(p.bg, p.accent, 0.34)}"/>
      <stop offset="50%" stop-color="${p.bg}"/>
      <stop offset="100%" stop-color="${mixHex(p.bg, p.accent2, 0.36)}"/>
    </linearGradient>
    <clipPath id="card"><rect width="960" height="240" rx="28"/></clipPath>
    <clipPath id="art"><rect x="724" y="28" width="204" height="184" rx="22"/></clipPath>
  </defs>
  <g clip-path="url(#card)">
    <rect width="960" height="240" fill="url(#prism)"/>
    <rect x="14" y="14" width="932" height="212" rx="22" fill="rgba(255,255,255,0.06)" stroke="rgba(255,255,255,0.18)" stroke-width="1.3"/>
    <text x="46" y="64" font-family="Segoe UI, Arial, sans-serif" font-size="11" font-weight="800" letter-spacing="2.2" fill="${p.accentText}">NOW PLAYING  •  ${loopLabel}</text>
    <text x="46" y="114" font-family="Segoe UI, Arial, sans-serif" font-size="35" font-weight="800" fill="#FFFFFF">${escXml(trunc(data.title || 'Unknown Track', 25))}</text>
    <text x="46" y="146" font-family="Segoe UI, Arial, sans-serif" font-size="18" font-weight="500" fill="rgba(255,255,255,0.78)">${author}  •  ${req}</text>
    <rect x="46" y="180" width="${barW}" height="6" rx="3" fill="rgba(255,255,255,0.20)"/>
    <rect x="46" y="180" width="${fw}" height="6" rx="3" fill="${p.accent}"/>
    <circle cx="${46 + fw}" cy="183" r="6.5" fill="#FFFFFF"/>
    <text x="46" y="206" font-family="Consolas, monospace" font-size="12" font-weight="700" fill="#FFFFFF">${tStart}</text>
    <text x="${46 + barW}" y="206" text-anchor="end" font-family="Consolas, monospace" font-size="12" font-weight="700" fill="rgba(255,255,255,0.70)">${tEnd}  •  VOL ${vol}%</text>
    <g clip-path="url(#art)"><image href="${art}" x="724" y="28" width="204" height="184" preserveAspectRatio="xMidYMid slice"/></g>
    <rect x="724" y="28" width="204" height="184" rx="22" fill="none" stroke="rgba(255,255,255,0.32)" stroke-width="1.3"/>
  </g>
</svg>`, 960);
  }

  // Fallback
  return renderCustomCard('liquid_glass', { ...data, thumbnail: data.thumbnail });
}

module.exports = { renderCustomCard, extractPaletteFromDataUri };

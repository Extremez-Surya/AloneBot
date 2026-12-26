const fs = require('node:fs');
const path = require('node:path');
const { Resvg } = require('@resvg/resvg-js');

const cache = new Map();

function escapeXml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function buildStarfield(palette) {
  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const stars = [];
  for (let i = 0; i < 150; i++) {
    const x = Math.round(rand() * 1350);
    const y = Math.round(rand() * 450);
    const r = (0.4 + rand() * 1.6).toFixed(2);
    const op = (0.15 + rand() * 0.75).toFixed(2);
    const color = palette[Math.floor(rand() * palette.length)];
    stars.push(`<circle cx="${x}" cy="${y}" r="${r}" fill="${color}" opacity="${op}"/>`);
  }

  const twinkles = [
    [145, 78, 9, 0.75],
    [1190, 92, 10, 0.8],
    [235, 365, 8, 0.65],
    [1110, 355, 9, 0.7],
    [470, 52, 7, 0.55],
    [930, 58, 7, 0.6],
  ];
  for (const [cx, cy, s, op] of twinkles) {
    stars.push(
      `<path d="M ${cx} ${cy - s} Q ${cx} ${cy} ${cx + s} ${cy} Q ${cx} ${cy} ${cx} ${cy + s} Q ${cx} ${cy} ${cx - s} ${cy} Q ${cx} ${cy} ${cx} ${cy - s} Z" fill="#ffffff" opacity="${op}"/>`
    );
  }

  return stars.join('\n    ');
}

function renderBanner({ fileName, title, subtitle, colors }) {
  const outPath = path.join(process.cwd(), 'assets', fileName);
  const key = `${fileName}::${title}::${subtitle}`;

  if (cache.get(fileName) === key && fs.existsSync(outPath)) {
    return outPath;
  }

  fs.mkdirSync(path.dirname(outPath), { recursive: true });

  const cleanTitle = (title || 'ALONE').trim().toUpperCase();
  const len = cleanTitle.length;
  const titleSize = len <= 5 ? 235 : len <= 8 ? 185 : len <= 12 ? 142 : 105;
  const letterSpacing = len <= 6 ? 14 : 8;

  const svg = `
  <svg xmlns="http://www.w3.org/2000/svg" width="1350" height="450" viewBox="0 0 1350 450">
    <defs>
      <radialGradient id="nebulaMain" cx="50%" cy="46%" r="58%">
        <stop offset="0%" stop-color="${colors.nebulaCenter}" stop-opacity="0.9"/>
        <stop offset="45%" stop-color="${colors.nebulaMid}" stop-opacity="0.75"/>
        <stop offset="100%" stop-color="#020207" stop-opacity="1"/>
      </radialGradient>

      <radialGradient id="nebulaLeft" cx="22%" cy="32%" r="42%">
        <stop offset="0%" stop-color="${colors.nebulaLeft}" stop-opacity="0.48"/>
        <stop offset="60%" stop-color="${colors.nebulaLeft}" stop-opacity="0.16"/>
        <stop offset="100%" stop-color="#000000" stop-opacity="0"/>
      </radialGradient>

      <radialGradient id="nebulaRight" cx="78%" cy="68%" r="44%">
        <stop offset="0%" stop-color="${colors.nebulaRight}" stop-opacity="0.45"/>
        <stop offset="60%" stop-color="${colors.nebulaRight}" stop-opacity="0.15"/>
        <stop offset="100%" stop-color="#000000" stop-opacity="0"/>
      </radialGradient>

      <linearGradient id="metalGrad" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#ffffff"/>
        <stop offset="38%" stop-color="${colors.metalTop}"/>
        <stop offset="52%" stop-color="${colors.metalMid}"/>
        <stop offset="78%" stop-color="${colors.metalTop}"/>
        <stop offset="100%" stop-color="${colors.metalBottom}"/>
      </linearGradient>

      <filter id="textGlow" x="-20%" y="-20%" width="140%" height="140%">
        <feGaussianBlur stdDeviation="14" result="blur"/>
        <feFlood flood-color="${colors.glow}" flood-opacity="0.65" result="color"/>
        <feComposite in="color" in2="blur" operator="in" result="glow"/>
        <feMerge>
          <feMergeNode in="glow"/>
          <feMergeNode in="SourceGraphic"/>
        </feMerge>
      </filter>
    </defs>

    <rect width="1350" height="450" fill="#020207"/>
    <rect width="1350" height="450" fill="url(#nebulaMain)"/>
    <rect width="1350" height="450" fill="url(#nebulaLeft)"/>
    <rect width="1350" height="450" fill="url(#nebulaRight)"/>

    ${buildStarfield(colors.stars)}

    <text
      x="675"
      y="246"
      text-anchor="middle"
      font-family="Cinzel Decorative, Impact, sans-serif"
      font-weight="700"
      font-size="${titleSize}"
      letter-spacing="${letterSpacing}"
      fill="url(#metalGrad)"
      stroke="#ffffff"
      stroke-opacity="0.22"
      stroke-width="1"
      filter="url(#textGlow)"
    >${escapeXml(cleanTitle)}</text>

    <text
      x="675"
      y="362"
      text-anchor="middle"
      font-family="Segoe UI, Arial, sans-serif"
      font-weight="600"
      font-size="24"
      letter-spacing="11"
      fill="${colors.subtitle}"
      opacity="0.92"
    >${escapeXml(subtitle)}</text>
  </svg>`;

  const customFont = path.join(process.cwd(), 'assets', 'fonts', 'display.ttf');
  const fontFiles = [
    customFont,
    'C:/Windows/Fonts/segoeui.ttf',
    'C:/Windows/Fonts/arial.ttf',
  ].filter((p) => fs.existsSync(p));

  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: 3840 },
    font: {
      fontFiles,
      loadSystemFonts: fontFiles.length === 0,
      defaultFontFamily: 'Cinzel Decorative',
    },
  });

  const pngData = resvg.render();
  try {
    fs.writeFileSync(outPath, pngData.asPng());
  } catch {
    // Ignore transient Windows file lock if banner already exists on disk
  }
  cache.set(fileName, key);

  return outPath;
}

function generateHelpBanner(subtitle = 'POWERED BY ASTRIXCODE') {
  return renderBanner({
    fileName: 'help-banner.png',
    title: 'HELP MENU',
    subtitle,
    colors: {
      nebulaCenter: '#191f4d',
      nebulaMid: '#0b0d24',
      nebulaLeft: '#2c174d',
      nebulaRight: '#0d2952',
      metalTop: '#eef3ff',
      metalMid: '#aebee8',
      metalBottom: '#7c8ec9',
      glow: '#5865F2',
      subtitle: '#dbe4ff',
      stars: ['#ffffff', '#dbe4ff', '#a5b8ff', '#d6c4ff'],
    },
  });
}

function generateInviteBanner(botName = 'ALONE', subtitle = 'ADD TO YOUR SERVER • ASTRIXCODE') {
  return renderBanner({
    fileName: 'invite-banner.png',
    title: `INVITE ${botName}`,
    subtitle,
    colors: {
      nebulaCenter: '#0d3847',
      nebulaMid: '#061624',
      nebulaLeft: '#0e473a',
      nebulaRight: '#112a5e',
      metalTop: '#e8fffb',
      metalMid: '#99e2d8',
      metalBottom: '#5bb8b0',
      glow: '#00d4aa',
      subtitle: '#ccfbf1',
      stars: ['#ffffff', '#ccfbf1', '#99f6e4', '#bae6fd'],
    },
  });
}

function generateBotInfoBanner(botName = 'ALONE', subtitle = 'SYSTEM TELEMETRY • ASTRIXCODE') {
  return renderBanner({
    fileName: 'botinfo-banner.png',
    title: `${botName} INFO`,
    subtitle,
    colors: {
      nebulaCenter: '#33124d',
      nebulaMid: '#150826',
      nebulaLeft: '#4a1242',
      nebulaRight: '#1a1b54',
      metalTop: '#f5ebff',
      metalMid: '#d0b3f5',
      metalBottom: '#926bc9',
      glow: '#a855f7',
      subtitle: '#f3e8ff',
      stars: ['#ffffff', '#f3e8ff', '#d8b4fe', '#fbcfe8'],
    },
  });
}

function generateLismoBanner(subtitle = 'HOST • CONNECT • GROW') {
  return renderBanner({
    fileName: 'lismo-banner.png',
    title: 'LISMO CLOUD',
    subtitle,
    colors: {
      nebulaCenter: '#163810',
      nebulaMid: '#071406',
      nebulaLeft: '#1e4a0d',
      nebulaRight: '#0b2e1f',
      metalTop: '#f2ffe6',
      metalMid: '#b5f57a',
      metalBottom: '#65a30d',
      glow: '#84cc16',
      subtitle: '#ecfccb',
      stars: ['#ffffff', '#ecfccb', '#bef264', '#86efac'],
    },
  });
}

function generateTosBanner(botName = 'ALONE', subtitle = 'TERMS OF SERVICE • PRIVACY POLICY') {
  return renderBanner({
    fileName: 'tos-banner.png',
    title: `${botName} LEGAL`,
    subtitle,
    colors: {
      nebulaCenter: '#3b2609',
      nebulaMid: '#140d04',
      nebulaLeft: '#4a2109',
      nebulaRight: '#1c1836',
      metalTop: '#fffbeb',
      metalMid: '#fcd34d',
      metalBottom: '#b45309',
      glow: '#f59e0b',
      subtitle: '#fef3c7',
      stars: ['#ffffff', '#fef3c7', '#fde68a', '#fed7aa'],
    },
  });
}

function generateVoteBanner(botName = 'ALONE') {
  const outPath = path.join(process.cwd(), 'assets', 'vote-banner.png');
  const cleanName = (botName || 'ALONE').trim().toUpperCase();
  const key = `vote-banner.png::${cleanName}`;

  if (cache.get('vote-banner.png') === key && fs.existsSync(outPath)) {
    return outPath;
  }

  fs.mkdirSync(path.dirname(outPath), { recursive: true });

  const title = `VOTE ${cleanName}`;
  const len = title.length;
  const titleSize = len <= 10 ? 150 : len <= 14 ? 122 : 96;
  const letterSpacing = len <= 12 ? 12 : 7;

  const svg = `
  <svg xmlns="http://www.w3.org/2000/svg" width="1350" height="520" viewBox="0 0 1350 520">
    <defs>
      <radialGradient id="vNebula" cx="50%" cy="35%" r="60%">
        <stop offset="0%" stop-color="#3b1245" stop-opacity="0.92"/>
        <stop offset="48%" stop-color="#140929" stop-opacity="0.78"/>
        <stop offset="100%" stop-color="#020207" stop-opacity="1"/>
      </radialGradient>

      <radialGradient id="vLeft" cx="18%" cy="70%" r="45%">
        <stop offset="0%" stop-color="#4c1036" stop-opacity="0.5"/>
        <stop offset="100%" stop-color="#000000" stop-opacity="0"/>
      </radialGradient>

      <radialGradient id="vRight" cx="84%" cy="25%" r="42%">
        <stop offset="0%" stop-color="#172554" stop-opacity="0.5"/>
        <stop offset="100%" stop-color="#000000" stop-opacity="0"/>
      </radialGradient>

      <linearGradient id="vMetal" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#ffffff"/>
        <stop offset="40%" stop-color="#fce7f3"/>
        <stop offset="56%" stop-color="#f472b6"/>
        <stop offset="82%" stop-color="#fbcfe8"/>
        <stop offset="100%" stop-color="#be185d"/>
      </linearGradient>

      <filter id="vGlow" x="-20%" y="-20%" width="140%" height="140%">
        <feGaussianBlur stdDeviation="12" result="blur"/>
        <feFlood flood-color="#ec4899" flood-opacity="0.65" result="color"/>
        <feComposite in="color" in2="blur" operator="in" result="glow"/>
        <feMerge>
          <feMergeNode in="glow"/>
          <feMergeNode in="SourceGraphic"/>
        </feMerge>
      </filter>
    </defs>

    <rect width="1350" height="520" fill="#020207"/>
    <rect width="1350" height="520" fill="url(#vNebula)"/>
    <rect width="1350" height="520" fill="url(#vLeft)"/>
    <rect width="1350" height="520" fill="url(#vRight)"/>

    ${buildStarfield(['#ffffff', '#fce7f3', '#fbcfe8', '#ddd6fe'])}

    <!-- Title -->
    <text
      x="675"
      y="168"
      text-anchor="middle"
      font-family="Cinzel Decorative, Impact, sans-serif"
      font-weight="700"
      font-size="${titleSize}"
      letter-spacing="${letterSpacing}"
      fill="url(#vMetal)"
      stroke="#ffffff"
      stroke-opacity="0.22"
      stroke-width="1"
      filter="url(#vGlow)"
    >${escapeXml(title)}</text>

    <!-- Subtitle -->
    <text
      x="675"
      y="222"
      text-anchor="middle"
      font-family="Segoe UI, Arial, sans-serif"
      font-weight="600"
      font-size="21"
      letter-spacing="8"
      fill="#fbcfe8"
      opacity="0.92"
    >WHY YOUR VOTE MATTERS  •  EVERY 12 HOURS</text>

    <!-- 3 Feature Cards -->
    <g transform="translate(75, 265)">
      <rect width="375" height="150" rx="18" fill="#160c26" fill-opacity="0.82" stroke="#ec4899" stroke-opacity="0.45" stroke-width="2"/>
      <text x="187.5" y="54" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-weight="700" font-size="23" fill="#ffffff">BOOST VISIBILITY</text>
      <text x="187.5" y="92" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="18" fill="#e9d5ff">Helps new communities</text>
      <text x="187.5" y="118" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="18" fill="#e9d5ff">discover ${escapeXml(cleanName)}</text>
    </g>

    <g transform="translate(487, 265)">
      <rect width="375" height="150" rx="18" fill="#160c26" fill-opacity="0.82" stroke="#ec4899" stroke-opacity="0.45" stroke-width="2"/>
      <text x="187.5" y="54" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-weight="700" font-size="23" fill="#ffffff">FUEL UPDATES</text>
      <text x="187.5" y="92" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="18" fill="#e9d5ff">Supports faster hosting</text>
      <text x="187.5" y="118" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="18" fill="#e9d5ff">&amp; brand-new modules</text>
    </g>

    <g transform="translate(900, 265)">
      <rect width="375" height="150" rx="18" fill="#160c26" fill-opacity="0.82" stroke="#ec4899" stroke-opacity="0.45" stroke-width="2"/>
      <text x="187.5" y="54" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-weight="700" font-size="23" fill="#ffffff">QUICK &amp; FREE</text>
      <text x="187.5" y="92" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="18" fill="#e9d5ff">Takes under 10 seconds</text>
      <text x="187.5" y="118" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="18" fill="#e9d5ff">with zero cost</text>
    </g>

    <text
      x="675"
      y="475"
      text-anchor="middle"
      font-family="Segoe UI, Arial, sans-serif"
      font-weight="600"
      font-size="17"
      letter-spacing="7"
      fill="#f9a8d4"
      opacity="0.7"
    >POWERED BY ASTRIXCODE</text>
  </svg>`;

  const customFont = path.join(process.cwd(), 'assets', 'fonts', 'display.ttf');
  const fontFiles = [
    customFont,
    'C:/Windows/Fonts/segoeui.ttf',
    'C:/Windows/Fonts/segoeuib.ttf',
    'C:/Windows/Fonts/arial.ttf',
  ].filter((p) => fs.existsSync(p));

  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: 3840 },
    font: {
      fontFiles,
      loadSystemFonts: fontFiles.length === 0,
      defaultFontFamily: 'Cinzel Decorative',
    },
  });

  const pngData = resvg.render();
  fs.writeFileSync(outPath, pngData.asPng());
  cache.set('vote-banner.png', key);

  return outPath;
}

function generateFaqBanner(botName = 'ALONE', subtitle = 'FREQUENTLY ASKED QUESTIONS • ASTRIXCODE') {
  return renderBanner({
    fileName: 'faq-banner.png',
    title: `${botName} FAQ`,
    subtitle,
    colors: {
      nebulaCenter: '#0d2b45',
      nebulaMid: '#071426',
      nebulaLeft: '#0a3647',
      nebulaRight: '#1b1d4f',
      metalTop: '#eef9ff',
      metalMid: '#93d5f5',
      metalBottom: '#4b8fb8',
      glow: '#38bdf8',
      subtitle: '#e0f2fe',
      stars: ['#ffffff', '#e0f2fe', '#bae6fd', '#c7d2fe'],
    },
  });
}

module.exports = {
  generateHelpBanner,
  generateInviteBanner,
  generateBotInfoBanner,
  generateLismoBanner,
  generateTosBanner,
  generateVoteBanner,
  generateFaqBanner,
};

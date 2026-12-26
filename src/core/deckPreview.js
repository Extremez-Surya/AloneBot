const { Resvg } = require('@resvg/resvg-js');

function esc(s) {
  return String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function drawButton(x, y, w, h, label, fill = '#2B2D31', stroke = 'rgba(255,255,255,0.08)', textFill = '#F2F3F5', active = true) {
  const op = active ? '1' : '0.32';
  return `<g opacity="${op}">
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="7" fill="${fill}" stroke="${stroke}" stroke-width="1"/>
    <text x="${x + w / 2}" y="${y + h / 2 + 4.5}" text-anchor="middle" font-family="Segoe UI, Arial, sans-serif" font-size="12.5" font-weight="700" fill="${textFill}">${esc(label)}</text>
  </g>`;
}

function drawRow(y, items, h = 32, active = true, highlightLast = false) {
  if (!items || !items.length) {
    return `<rect x="24" y="${y}" width="732" height="${h}" rx="7" fill="#141517" stroke="rgba(255,255,255,0.08)" stroke-dasharray="6,4" stroke-width="1"/>
      <text x="390" y="${y + h / 2 + 4}" text-anchor="middle" font-family="Consolas, monospace" font-size="11.5" fill="#6D727A">EMPTY / HIDDEN ROW</text>`;
  }
  const gap = 8;
  const startX = 24;
  const totalW = 732;
  const w = Math.floor((totalW - gap * (items.length - 1)) / items.length);
  return items
    .map((label, i) => {
      const isSpecial =
        label === 'Pause' || (highlightLast && i === items.length - 1);
      const fill = label === 'Stop' ? '#DA373C' : label === 'Autoplay' ? '#248046' : isSpecial ? '#5865F2' : '#2B2D31';
      return drawButton(startX + i * (w + gap), y, w, h, label, fill, 'rgba(255,255,255,0.09)', '#F2F3F5', active);
    })
    .join('');
}

/**
 * Render a live multi-row visual mockup of the server's custom Discord music controller deck.
 * @param {{
 *   filters: boolean,
 *   rows: Array<{ label: string, items: string[], selected?: boolean }>,
 *   themeName?: string,
 *   accentHex?: string,
 * }} opts
 * @returns {Buffer}
 */
function renderDeckPreview(opts = {}) {
  const accent = opts.accentHex || '#5865F2';
  const themeName = esc(String(opts.themeName || 'Liquid Glass').slice(0, 28));
  const hasFilters = opts.filters !== false;
  const customRows = Array.isArray(opts.rows) ? opts.rows : [];
  const activeCount = 1 + (hasFilters ? 1 : 0) + customRows.filter((r) => r.items?.length).length;

  const rowBlocks = customRows
    .map((row, idx) => {
      const labelY = 208 + idx * 56;
      const boxY = labelY + 6;
      const badge = row.selected
        ? '<tspan fill="#38BDF8"> • EDITING</tspan>'
        : row.items?.length
          ? `<tspan fill="#22C55E"> • ${row.items.length}/5</tspan>`
          : '<tspan fill="#EF4444"> • HIDDEN</tspan>';
      const outline = row.selected
        ? `<rect x="18" y="${boxY - 4}" width="744" height="40" rx="10" fill="none" stroke="#38BDF8" stroke-width="1.5" stroke-dasharray="6,3"/>`
        : '';
      return `${outline}
        <text x="26" y="${labelY}" font-family="Consolas, monospace" font-size="10.5" font-weight="700" fill="#949BA4">${esc(row.label)}${badge}</text>
        ${drawRow(boxY, row.items, 32, true, idx === customRows.length - 1)}`;
    })
    .join('');

  const svg = `<svg width="780" height="378" viewBox="0 0 780 378" xmlns="http://www.w3.org/2000/svg">
    <rect width="780" height="378" rx="18" fill="#1E1F22"/>
    <rect x="0" y="0" width="5" height="378" rx="2.5" fill="${accent}"/>
    <rect x="24" y="18" width="732" height="58" rx="12" fill="#111214" stroke="rgba(255,255,255,0.08)" stroke-width="1"/>
    <text x="44" y="42" font-family="Segoe UI, Arial, sans-serif" font-size="13.5" font-weight="800" fill="#FFFFFF">MULTI-ROW CUSTOM DECK BUILDER</text>
    <text x="44" y="61" font-family="Consolas, monospace" font-size="11.5" fill="#949BA4">Theme: ${themeName}  •  Active Rows: ${activeCount}/5</text>

    <!-- Filters Dropdown -->
    <text x="26" y="96" font-family="Consolas, monospace" font-size="10.5" font-weight="700" fill="#949BA4">ROW 1 • FILTERS DROPDOWN  •  ${hasFilters ? '<tspan fill="#22C55E">ON</tspan>' : '<tspan fill="#EF4444">OFF</tspan>'}</text>
    <g opacity="${hasFilters ? '1' : '0.28'}">
      <rect x="24" y="102" width="732" height="32" rx="7" fill="#141517" stroke="rgba(255,255,255,0.12)" stroke-width="1"/>
      <text x="40" y="122" font-family="Segoe UI, Arial, sans-serif" font-size="12" fill="#B5BAC1">Select audio filters (multi-select)</text>
      <text x="738" y="122" text-anchor="end" font-family="Segoe UI, Arial, sans-serif" font-size="12" fill="#B5BAC1">▾</text>
    </g>

    <!-- Core Playback -->
    <text x="26" y="152" font-family="Consolas, monospace" font-size="10.5" font-weight="700" fill="#949BA4">ROW 2 • CORE PLAYBACK  •  <tspan fill="#38BDF8">LOCKED ON</tspan></text>
    ${drawRow(158, ['Previous', 'Pause', 'Skip', 'Stop', 'Queue'], 32, true, false)}

    ${rowBlocks}
  </svg>`;

  return new Resvg(svg, { fitTo: { mode: 'width', value: 780 } }).render().asPng();
}

module.exports = { renderDeckPreview };

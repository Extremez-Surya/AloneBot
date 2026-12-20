const c = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  cyan: '\x1b[96m',
  blue: '\x1b[94m',
  green: '\x1b[92m',
  yellow: '\x1b[93m',
  red: '\x1b[91m',
  magenta: '\x1b[95m',
  gray: '\x1b[90m',
  white: '\x1b[97m',
};

function timestamp() {
  return new Date().toLocaleTimeString('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour12: false,
  });
}

function line(icon, color, tag, message) {
  const time = `${c.gray}${timestamp()}${c.reset}`;
  const glyph = `${color}${icon}${c.reset}`;
  const label = `${color}${c.bold}${String(tag).toUpperCase().padEnd(11)}${c.reset}`;
  return `  ${time}  ${glyph}  ${label}  ${c.white}${message}${c.reset}`;
}

function banner(title = 'ALONE BOT', subtitle = 'MODULAR CORE // V2') {
  console.clear();

  const width = 54;
  const top = `  ${c.cyan}╭${'─'.repeat(width)}╮${c.reset}`;
  const div = `  ${c.cyan}├${'─'.repeat(width)}┤${c.reset}`;
  const bot = `  ${c.cyan}╰${'─'.repeat(width)}╯${c.reset}`;

  const row1Plain = `  // ${title}  •  ${subtitle}`;
  const row1Pad = ' '.repeat(Math.max(1, width - row1Plain.length));
  const row1 =
    `  ${c.cyan}│${c.reset}  ${c.cyan}${c.bold}//${c.reset} ${c.bold}${c.white}${title}${c.reset}` +
    `  ${c.gray}•${c.reset}  ${c.blue}${subtitle}${c.reset}${row1Pad}${c.cyan}│${c.reset}`;

  const row2Plain = `  STATUS: ONLINE   THEME: PROFESSIONAL   MODE: SLASH`;
  const row2Pad = ' '.repeat(Math.max(1, width - row2Plain.length));
  const row2 =
    `  ${c.cyan}│${c.reset}  ${c.gray}STATUS:${c.reset} ${c.green}ONLINE${c.reset}   ` +
    `${c.gray}THEME:${c.reset} ${c.cyan}PROFESSIONAL${c.reset}   ` +
    `${c.gray}MODE:${c.reset} ${c.blue}SLASH${c.reset}${row2Pad}${c.cyan}│${c.reset}`;

  console.log(`\n${top}\n${row1}\n${div}\n${row2}\n${bot}\n`);
}

module.exports = {
  banner,
  info: (tag, msg) => console.log(line('◈', c.cyan, tag, msg)),
  success: (tag, msg) => console.log(line('✦', c.green, tag, msg)),
  warn: (tag, msg) => console.warn(line('▲', c.yellow, tag, msg)),
  error: (tag, msg) => console.error(line('✖', c.red, tag, msg)),
};

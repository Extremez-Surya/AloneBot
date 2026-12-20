# AloneBot — Non-Coder Friendly Guide

Ek super-simple Discord bot handler. Naye commands banane ke liye sirf `src/commands/<category>/` mein ek `.js` file banani hoti hai.

## Bot Kaise Chalayein?
1. [src/config.json](src/config.json) mein apna `clientToken` aur `developerIds` daalein.
2. Terminal mein run karein:
   ```bash
   npm start
   ```

---

## Har UI Ke Liye Kya-Kya Zaroori Hai?

### 1. Only Text (`bot.sendText`)
- **Required:** Sirf `text` (string)
- **Optional:** `secret: true` (sirf command chalane wale ko dikhega)

```js
// Simple text
await bot.sendText('Bot online hai!');

// Secret text
await bot.sendText({ text: 'Yeh sirf tumhe dikhega!', secret: true });
```

---

### 2. Classic Embed (`bot.sendEmbed`)
- **Required:** Kam se kam ek cheez: `title`, `description`, ya `fields`
- **Optional:** `color`, `footer`, `thumbnail`, `image`, `secret`

| Item | Kya karta hai | Zaroori? |
| :--- | :--- | :--- |
| `title` | Card ka heading | Optional* |
| `description` | Card ka main text | Optional* |
| `fields` | `[{ name: 'Label', value: 'Text', inline: true }]` | Optional* |
| `color` | Side bar color (`'blue'`, `'red'`, `'green'`, `'#hex'`, ya `'none'`) | Optional |
| `footer` | Niche chhota text | Optional |
| `thumbnail` | Top-right chhoti image URL | Optional |
| `image` | Niche badi image URL | Optional |
| `secret` | `true` = sirf user ko dikhega | Optional |

```js
await bot.sendEmbed({
  title: '🏓 Pong!',
  color: 'green',
  description: `**Bot Speed:** ${bot.ping}ms`,
  footer: 'AloneBot',
});
```

---

### 3. Container V2 (`bot.sendContainer`)
- **Required:** Kam se kam ek cheez: `title`, `description`, `fields`, ya `blocks`
- **Optional:** `color` (nahi doge toh **koi color bar nahi aayega**), `divider`, `thumbnail`, `footer`, `spoiler`, `secret`

| Item | Kya karta hai | Zaroori? |
| :--- | :--- | :--- |
| `title` | Top heading | Optional* |
| `divider` | `true` = heading ke niche line | Optional |
| `description` | Main text (markdown supported) | Optional* |
| `fields` | `[{ name: 'Label', value: 'Text' }]` | Optional* |
| `color` | Left bar color (omit ya `'none'` = no color) | Optional |
| `thumbnail` | Right-side image URL | Optional |
| `footer` | Niche divider + chhota text | Optional |
| `spoiler` | `true` = blur mein hide | Optional |
| `secret` | `true` = sirf user ko dikhega | Optional |
| `blocks` | Custom layout: `['Text', '---', { text, thumbnail }]` | Optional* |

```js
await bot.sendContainer({
  title: '🏓 Pong!',
  divider: true,
  fields: [
    { name: 'Bot Speed', value: `${bot.ping}ms` },
    { name: 'Response Time', value: `${bot.roundtrip}ms` },
  ],
});
```

---

## `bot.` Mein Aur Kya-Kya Milta Hai? (`Ctrl + Space`)
- `bot.user` — Jisne command chalaya
- `bot.member` — Server member object
- `bot.guild` — Jis server mein command chali
- `bot.ping` — WebSocket speed (ms)
- `bot.roundtrip` — Response time (ms)
- `bot.options.text('name')` / `.number('name')` / `.user('name')` / `.channel('name')` / `.role('name')` / `.boolean('name')`

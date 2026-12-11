// tools/fetch-font.mjs — 按片中实际用到的文字抓取 Noto Sans SC 子集（OFL 授权），写入 fonts/。
// 用法：node tools/fetch-font.mjs   （文案改动后重跑一次）
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const files = ['timeline.js', 'src/overlay.js', 'src/shots.js', 'src/models.js'];
const set = new Set();
for (const f of files) for (const ch of fs.readFileSync(path.join(root, f), 'utf8')) {
  const c = ch.codePointAt(0);
  if (c > 0x7f || (c >= 0x20 && c < 0x7f)) set.add(ch);
}
const text = [...set].sort().join('');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0 Safari/537.36';
const url = 'https://fonts.googleapis.com/css2?family=Noto+Sans+SC:wght@100..900&text=' + encodeURIComponent(text);
const css = await (await fetch(url, { headers: { 'User-Agent': UA } })).text();
const blocks = [...css.matchAll(/@font-face\s*{([^}]*)}/g)].map(m => m[1]);
fs.mkdirSync(path.join(root, 'fonts'), { recursive: true });
const out = [];
for (const b of blocks) {
  const w = (/font-weight:\s*([^;]+);/.exec(b) || [])[1] || '400';
  const u = (/url\((https:[^)]+)\)/.exec(b) || [])[1];
  if (!u) continue;
  const file = 'cn-' + w.trim().replace(/\s+/g, '-') + '.woff2';
  const buf = Buffer.from(await (await fetch(u, { headers: { 'User-Agent': UA } })).arrayBuffer());
  fs.writeFileSync(path.join(root, 'fonts', file), buf);
  out.push({ weight: w.trim(), file, bytes: buf.length });
}
fs.writeFileSync(path.join(root, 'fonts', 'fonts.json'), JSON.stringify({ chars: text, faces: out }, null, 1));
console.log('chars:', text.length, '\n' + text);
console.log(JSON.stringify(out, null, 1));

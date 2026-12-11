// 从 incompetech 曲库 JSON 里筛出动感、BPM 接近 120、时长够长的候选曲目
import fs from 'node:fs';
const p = JSON.parse(fs.readFileSync(new URL('./pieces.json', import.meta.url), 'utf8'));
const sec = s => { const a = s.split(':').map(Number); return a.length === 3 ? a[0] * 3600 + a[1] * 60 + a[2] : a[0] * 60 + a[1]; };
const feels = {};
for (const x of p) for (const f of (x.feel || '').split(',').map(s => s.trim()).filter(Boolean)) feels[f] = (feels[f] || 0) + 1;
console.log('FEELS', Object.entries(feels).sort((a, b) => b[1] - a[1]).slice(0, 45).map(e => e[0] + ':' + e[1]).join(' | '));
const want = /Driving|Action|Epic|Energetic|Uplifting|Powerful|Intense|Exciting|Bright|Heroic/;
const lo = +(process.argv[2] || 108), hi = +(process.argv[3] || 132);
const c = p.filter(x => { const b = +x.bpm; return b >= lo && b <= hi && sec(x.length) >= 125 && want.test(x.feel || ''); });
c.sort((a, b) => Math.abs(+a.bpm - 120) - Math.abs(+b.bpm - 120));
console.log('cands', c.length);
for (const x of c.slice(0, 45)) console.log([x.bpm, x.length, (x.feel || '').slice(0, 44), x.title, '|', (x.instruments || '').slice(0, 55)].join('  '));

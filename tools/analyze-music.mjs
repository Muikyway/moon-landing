// 分析候选配乐：实测 BPM、节拍相位、能量曲线与最强重音
// 用法：node tools/analyze-music.mjs <mp3> [bpmLo] [bpmHi]
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';

const file = process.argv[2];
const lo = +(process.argv[3] || 100), hi = +(process.argv[4] || 140);
const SR = 22050, N = 1024, HOP = 256;

const raw = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-f', 'f32le', '-ac', '1', '-ar', String(SR), '-'], { maxBuffer: 1 << 30 });
if (raw.status !== 0) { console.error('ffmpeg failed', raw.stderr?.toString()); process.exit(1); }
const pcm = new Float32Array(raw.stdout.buffer, raw.stdout.byteOffset, Math.floor(raw.stdout.length / 4));
const dur = pcm.length / SR;

// 朴素 radix-2 FFT
function fft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = -2 * Math.PI / len, wr = Math.cos(ang), wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1, ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k, b = a + len / 2;
        const xr = re[b] * cr - im[b] * ci, xi = re[b] * ci + im[b] * cr;
        re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi;
        const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t;
      }
    }
  }
}

const frames = Math.floor((pcm.length - N) / HOP);
const win = new Float32Array(N);
for (let i = 0; i < N; i++) win[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (N - 1));
const env = new Float32Array(frames), rms = new Float32Array(frames);
let prev = null;
const re = new Float32Array(N), im = new Float32Array(N);
for (let f = 0; f < frames; f++) {
  let s = 0;
  for (let i = 0; i < N; i++) { const v = pcm[f * HOP + i]; re[i] = v * win[i]; im[i] = 0; s += v * v; }
  rms[f] = Math.sqrt(s / N);
  fft(re, im);
  const mag = new Float32Array(N / 2);
  for (let k = 0; k < N / 2; k++) mag[k] = Math.log10(1 + 1000 * Math.hypot(re[k], im[k]) / N);
  if (prev) { let acc = 0; for (let k = 1; k < N / 2; k++) { const d = mag[k] - prev[k]; if (d > 0) acc += d; } env[f] = acc; }
  prev = mag;
}
// 去掉局部均值
const env2 = new Float32Array(frames);
for (let f = 0; f < frames; f++) { let s = 0, c = 0; for (let k = Math.max(0, f - 20); k < Math.min(frames, f + 21); k++) { s += env[k]; c++; } env2[f] = Math.max(0, env[f] - s / c); }
const FR = SR / HOP;
const at = t => env2[Math.min(frames - 1, Math.max(0, Math.round(t * FR)))];

// 梳状搜索：BPM × 相位
function score(bpm, t0, t1) {
  const per = 60 / bpm; let best = -1, bp = 0;
  for (let ph = 0; ph < per; ph += 0.004) {
    let s = 0, c = 0;
    for (let t = t0 + ph; t < t1; t += per) { s += at(t); c++; }
    s /= Math.max(1, c);
    if (s > best) { best = s; bp = ph; }
  }
  return { s: best, ph: bp };
}
let best = { s: -1, bpm: 0, ph: 0 };
for (let bpm = lo; bpm <= hi; bpm += 0.05) { const r = score(bpm, 0, Math.min(dur, 180)); if (r.s > best.s) best = { s: r.s, bpm, ph: r.ph }; }
console.log('file', file, 'dur', dur.toFixed(2) + 's');
console.log('measured bpm', best.bpm.toFixed(2), 'beat phase', best.ph.toFixed(3) + 's', 'score', best.s.toFixed(3));
// 分段相位，检查速度是否稳定
for (const [a, b] of [[0, dur / 3], [dur / 3, 2 * dur / 3], [2 * dur / 3, dur]]) {
  const r = score(best.bpm, a, b);
  console.log('  segment', a.toFixed(0) + '-' + b.toFixed(0) + 's phase', r.ph.toFixed(3) + 's score', r.s.toFixed(3));
}
// 能量曲线（每 4 秒）
let line = 'rms/4s:';
for (let t = 0; t < dur; t += 4) { let s = 0, c = 0; for (let f = Math.floor(t * FR); f < Math.min(frames, Math.floor((t + 4) * FR)); f++) { s += rms[f]; c++; } line += ' ' + (s / Math.max(1, c)).toFixed(3); }
console.log(line);
// 最强重音
const peaks = [];
for (let f = 2; f < frames - 2; f++) if (env2[f] > env2[f - 1] && env2[f] >= env2[f + 1] && env2[f] > env2[f - 2] && env2[f] > env2[f + 2]) peaks.push({ t: f / FR, v: env2[f] });
peaks.sort((a, b) => b.v - a.v);
console.log('top onsets:', peaks.slice(0, 20).map(p => p.t.toFixed(2) + '(' + p.v.toFixed(1) + ')').join(' '));
// 每 2 秒的平均起音强度（看段落变化）
line = 'onset/2s:';
for (let t = 0; t < Math.min(dur, 200); t += 2) { let s = 0, c = 0; for (let f = Math.floor(t * FR); f < Math.min(frames, Math.floor((t + 2) * FR)); f++) { s += env2[f]; c++; } line += ' ' + (s / Math.max(1, c)).toFixed(1); }
console.log(line);
// 拍内 / 小节内折叠：找出重音落在小节的哪个位置
const fold = (per, bins) => { const acc = new Float32Array(bins); for (let f = 0; f < frames; f++) { const t = f / FR; const b = Math.floor(((t % per) / per) * bins) % bins; acc[b] += env2[f]; } return Array.from(acc).map(v => (v / frames * bins).toFixed(1)); };
console.log('fold 0.5s (25ms bins):', fold(0.5, 20).join(' '));
console.log('fold 2.0s (50ms bins):', fold(2.0, 40).join(' '));
const w0 = +(process.argv[5] || 0), w1 = +(process.argv[6] || 0);
if (w1 > w0) console.log('peaks in ' + w0 + '-' + w1 + ':', peaks.filter(p => p.t >= w0 && p.t <= w1).sort((a, b) => a.t - b.t).map(p => p.t.toFixed(2) + '(' + p.v.toFixed(1) + ')').join(' '));

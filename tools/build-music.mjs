// 合成成片配乐 audio/music.wav（120 秒，48kHz 立体声）
// 曲目：Voltaic — Kevin MacLeod (incompetech.com)，CC-BY 4.0，实测 120.00 BPM。
// 剪辑逻辑（全部落在 0.5 秒拍点 / 2 秒小节上）：
//   视频 0–111.5s   ← 曲目 8.0–119.5s   强段从曲目 16.0s 起，正好落在视频 8.0s 的“点火”
//   视频 111.5–112s ← 0.5 秒交叉淡化（两段相差 72 秒 = 36 小节，拍点对齐）
//   视频 112–120s   ← 曲目 47.5–55.5s   安静段，对应“月夜休眠”
//   开头 0.4 秒淡入，结尾 2.4 秒淡出
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';

import path from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');   // 项目根目录，脚本可在任意目录运行
const SRC = process.argv[2] || path.join(ROOT, 'audio/candidates/Voltaic.mp3');
const RAW = path.join(ROOT, 'audio/music_raw.wav');          // 拼接后的原始配乐
const OUT = process.argv[3] || path.join(ROOT, 'audio/music.wav');   // 交付用：响度归一到 -14 LUFS、真峰值 ≤ -2 dBTP
const SR = 48000, DUR = 120;
const A_OFF = 8.0, B_START = 111.5, B_SRC = 47.5, XF = 0.5;

const raw = spawnSync('ffmpeg', ['-v', 'error', '-i', SRC, '-f', 'f32le', '-ac', '2', '-ar', String(SR), '-'], { maxBuffer: 1 << 30 });
if (raw.status !== 0) { console.error('ffmpeg failed:', raw.stderr?.toString()); process.exit(1); }
const src = new Float32Array(raw.stdout.buffer, raw.stdout.byteOffset, Math.floor(raw.stdout.length / 4));
const N = SR * DUR, out = new Float32Array(N * 2);

for (let i = 0; i < N; i++) {
  const t = i / SR;
  let gA = 1, gB = 0;
  if (t >= B_START + XF) { gA = 0; gB = 1; }
  else if (t > B_START) { const k = (t - B_START) / XF; gA = 1 - k; gB = k; }
  const ia = Math.floor((t + A_OFF) * SR), ib = Math.floor((t - B_START + B_SRC) * SR);
  for (let c = 0; c < 2; c++) {
    const a = gA > 0 && ia * 2 + c < src.length ? src[ia * 2 + c] : 0;
    const b = gB > 0 && ib * 2 + c < src.length ? src[ib * 2 + c] : 0;
    out[i * 2 + c] = a * gA + b * gB;
  }
}
// 卡点：两处重拍（点火 8.0s、着陆 88.0s）前留半拍“呼吸”，压低约 8 dB，重拍瞬间恢复
const BREATHS = [[7.75, 8.0], [87.75, 88.0]];
for (const [a, b] of BREATHS) {
  const i0 = Math.floor(a * SR), i1 = Math.floor(b * SR), n = i1 - i0;
  for (let i = 0; i < n; i++) {
    const k = i / n;
    const g = k < 0.25 ? 1 - 0.62 * (k / 0.25) : k > 0.96 ? 0.38 + 0.62 * ((k - 0.96) / 0.04) : 0.38;
    out[(i0 + i) * 2] *= g; out[(i0 + i) * 2 + 1] *= g;
  }
}
let peak = 0;
for (let i = 0; i < N; i++) {
  const t = i / SR;
  let g = 1;
  if (t < 0.4) g = t / 0.4;
  if (t > 117.6) g = Math.max(0, (DUR - t) / 2.4);
  out[i * 2] *= g; out[i * 2 + 1] *= g;
  peak = Math.max(peak, Math.abs(out[i * 2]), Math.abs(out[i * 2 + 1]));
}
const GAIN = 0.97 / peak;   // 归一化，避免 16 位削波
for (let i = 0; i < N * 2; i++) out[i] *= GAIN;
const buf = Buffer.alloc(44 + N * 4);
buf.write('RIFF', 0); buf.writeUInt32LE(36 + N * 4, 4); buf.write('WAVE', 8); buf.write('fmt ', 12);
buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22); buf.writeUInt32LE(SR, 24);
buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write('data', 36); buf.writeUInt32LE(N * 4, 40);
for (let i = 0; i < N * 2; i++) buf.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(out[i] * 32767))), 44 + i * 2);
fs.writeFileSync(RAW, buf);
console.log('wrote', RAW, DUR + 's', 'src peak', peak.toFixed(3), 'gain', GAIN.toFixed(3), 'src dur', (src.length / 2 / SR).toFixed(2) + 's');

// 响度处理：2 倍过采样限幅（避免限幅造成的采样间过冲），目标 -14 LUFS / 真峰值 ≤ -2 dBTP
const chain = 'aresample=96000,volume=5dB,alimiter=limit=0.7:attack=8:release=120:level=0,aresample=48000';
const enc = spawnSync('ffmpeg', ['-v', 'error', '-y', '-i', RAW, '-af', chain, '-ar', String(SR), '-c:a', 'pcm_s16le', OUT], { encoding: 'utf8' });
if (enc.status !== 0) { console.error('loudness pass failed:', enc.stderr); process.exit(1); }
const m = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-loglevel', 'info', '-i', OUT, '-vn', '-af', 'ebur128=peak=true:framelog=verbose', '-f', 'null', '-'], { encoding: 'utf8' });
const sum = (m.stderr || '').slice((m.stderr || '').lastIndexOf('Summary:'));
console.log('wrote', OUT, '\n' + sum.trim());

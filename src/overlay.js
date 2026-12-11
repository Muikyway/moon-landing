// src/overlay.js — DOM 叠加层：字幕、时间地点、阶段条、字卡、锚定标注。全部在 update(t) 里直接写样式。
import { CAPTIONS, STAMPS, RAIL, NOTE, ENDCARD, DUR } from '../timeline.js';
import { seg, clamp, lerp, ease } from '../motion.js';
import * as THREE from 'three';

export function buildOverlay(W, H) {
  const U = Math.min(W, H) / 1080;
  const ui = document.getElementById('ui');
  ui.style.width = W + 'px'; ui.style.height = H + 'px';
  const FONT = '"CN", "Microsoft YaHei", "PingFang SC", "Noto Sans CJK SC", sans-serif';
  const SH = `text-shadow:0 2px ${10 * U}px rgba(0,0,0,.85), 0 0 ${2 * U}px rgba(0,0,0,.6);`;
  const el = (css, text = '') => { const e = document.createElement('div'); e.style.cssText = css; e.textContent = text; ui.appendChild(e); return e; };
  const fade = document.getElementById('fade');
  fade.style.width = W + 'px'; fade.style.height = H + 'px';

  const capBand = el(`left:0;top:${H - 200 * U}px;width:${W}px;height:${200 * U}px;background:linear-gradient(to top, rgba(0,0,0,.66), rgba(0,0,0,0));`);
  const cap = el(`left:0;width:${W}px;top:${H - 122 * U}px;text-align:center;font:500 ${42 * U}px/1.25 ${FONT};letter-spacing:${2 * U}px;${SH}`);
  const stampBar = el(`left:${72 * U}px;top:${62 * U}px;width:${5 * U}px;height:${78 * U}px;background:#ff6a2b;`);
  const stamp1 = el(`left:${94 * U}px;top:${56 * U}px;font:600 ${36 * U}px/1.25 ${FONT};letter-spacing:${1.5 * U}px;${SH}`);
  const stamp2 = el(`left:${94 * U}px;top:${104 * U}px;font:400 ${26 * U}px/1.25 ${FONT};letter-spacing:${2 * U}px;${SH}`);

  const railW = 5 * 118 * U, railX = W - 72 * U - railW, railY = 68 * U;
  el(`left:${railX + 7 * U}px;top:${railY + 6 * U}px;width:${railW - 14 * U}px;height:${2 * U}px;background:rgba(255,255,255,.3);`);
  const railFill = el(`left:${railX + 7 * U}px;top:${railY + 6 * U}px;height:${2 * U}px;background:#ff6a2b;`);
  const railItems = RAIL.map((r, i) => {
    const x = railX + i * 118 * U;
    const dot = el(`left:${x}px;top:${railY}px;width:${14 * U}px;height:${14 * U}px;border-radius:50%;background:#fff;`);
    const lab = el(`left:${x - 4 * U}px;top:${railY + 24 * U}px;width:${110 * U}px;font:500 ${24 * U}px/1.25 ${FONT};text-align:center;letter-spacing:${2 * U}px;${SH}`, r.name);
    return { dot, lab };
  });

  const note = el(`right:${72 * U}px;top:${H - 64 * U}px;font:400 ${22 * U}px/1.2 ${FONT};letter-spacing:${2 * U}px;opacity:0;${SH}`, NOTE.text);
  const title = el(`left:${120 * U}px;top:${H - 334 * U}px;font:700 ${104 * U}px/1.1 ${FONT};letter-spacing:${8 * U}px;${SH}`, '嫦娥四号');
  const titleLine = el(`left:${124 * U}px;top:${H - 216 * U}px;width:${300 * U}px;height:${2 * U}px;background:#ff6a2b;`);
  const titleSub = el(`left:${124 * U}px;top:${H - 196 * U}px;font:400 ${40 * U}px/1.25 ${FONT};letter-spacing:${16 * U}px;${SH}`, '月背之旅');

  const endTitle = el(`left:0;width:${W}px;top:${H * 0.34}px;text-align:center;font:700 ${118 * U}px/1.1 ${FONT};letter-spacing:${12 * U}px;${SH}`, ENDCARD.title);
  const endLine = el(`left:${W / 2 - 160 * U}px;top:${H * 0.34 + 168 * U}px;width:${320 * U}px;height:${2 * U}px;background:#ff6a2b;`);
  const endSub = el(`left:0;width:${W}px;top:${H * 0.34 + 196 * U}px;text-align:center;font:400 ${46 * U}px/1.25 ${FONT};letter-spacing:${10 * U}px;${SH}`, ENDCARD.sub);

  const NS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('width', W); svg.setAttribute('height', H);
  svg.style.cssText = 'left:0;top:0;pointer-events:none'; ui.appendChild(svg);
  const labels = [], lines = [];
  for (let i = 0; i < 5; i++) {
    const l = el(`font:500 ${26 * U}px/1.25 ${FONT};padding:${5 * U}px ${12 * U}px;background:rgba(6,12,22,.6);border-left:${3 * U}px solid #8fe6ff;letter-spacing:${1 * U}px;opacity:0;`);
    const ln = document.createElementNS(NS, 'line'); ln.setAttribute('stroke', '#8fe6ff'); ln.setAttribute('stroke-width', 1.6 * U); ln.setAttribute('opacity', 0); svg.appendChild(ln);
    labels.push(l); lines.push(ln);
  }
  const v = new THREE.Vector3();

  function update(t, st, cam) {
    fade.style.opacity = st.fade || 0;
    const c = CAPTIONS.find(x => t >= x.t0 && t < x.t1);
    const co = c ? Math.min(seg(t, c.t0, c.t0 + 0.35), 1 - seg(t, c.t1 - 0.35, c.t1)) : 0;
    if (c) cap.textContent = c.text;
    cap.style.opacity = co; capBand.style.opacity = co;

    const s = STAMPS.find(x => t >= x.t0 && t < x.t1) || STAMPS[STAMPS.length - 1];
    const so = Math.min(seg(t, Math.max(s.t0, 1.2) + 0.1, Math.max(s.t0, 1.2) + 0.7), 1 - seg(t, s.t1 - 0.4, s.t1));
    stamp1.textContent = s.line1; stamp2.textContent = s.line2;
    stamp1.style.opacity = so; stamp2.style.opacity = so * 0.85; stampBar.style.opacity = so;

    const idx = RAIL.findIndex(r => t >= r.t0 && t < r.t1);
    const ro = Math.min(seg(t, 1.6, 2.4), 1);
    railFill.style.width = (railW - 14 * U) * clamp(t / DUR) + 'px';
    railFill.style.opacity = ro;
    railItems.forEach((it, i) => {
      const on = i === idx, done = i < idx;
      it.dot.style.opacity = ro * (on ? 1 : done ? 0.9 : 0.4);
      it.dot.style.background = on || done ? '#ff6a2b' : '#fff';
      it.dot.style.transform = on ? `scale(${1.25})` : 'scale(1)';
      it.lab.style.opacity = ro * (on ? 1 : done ? 0.75 : 0.45);
    });

    note.style.opacity = (t >= NOTE.t0 && t < NOTE.t1) ? Math.min(seg(t, NOTE.t0, NOTE.t0 + 0.5), 1 - seg(t, NOTE.t1 - 0.5, NOTE.t1)) * 0.75 : 0;

    const to = Math.min(seg(t, 0.9, 1.9), 1 - seg(t, 3.4, 4.0));   // 片名在切到国旗特写前收掉，不压住箭体
    const tx = `translateX(${(t - 0.9) * 3 * U}px)`;
    title.style.opacity = to; titleSub.style.opacity = to * 0.92; titleLine.style.opacity = to;
    title.style.transform = tx; titleSub.style.transform = tx; titleLine.style.transform = tx;

    const eo = seg(t, ENDCARD.t0, ENDCARD.t0 + 1.0);
    const sc = lerp(0.985, 1.0, ease.outCubic(eo));
    endTitle.style.opacity = eo; endSub.style.opacity = eo * 0.95; endLine.style.opacity = eo;
    endTitle.style.transform = `scale(${sc})`; endSub.style.transform = `scale(${sc})`;

    const ls = st.labels || [], la = st.labelAlpha || 0;
    cam.updateMatrixWorld();
    for (let i = 0; i < labels.length; i++) {
      const d = ls[i];
      if (!d) { labels[i].style.opacity = 0; lines[i].setAttribute('opacity', 0); continue; }
      v.copy(d.pos).project(cam);
      const x = (v.x * 0.5 + 0.5) * W, y = (-v.y * 0.5 + 0.5) * H;
      const lx = x + d.dx * U, ly = y + d.dy * U;
      labels[i].textContent = d.text;
      labels[i].style.left = lx + 'px'; labels[i].style.top = ly + 'px'; labels[i].style.opacity = la;
      lines[i].setAttribute('x1', x); lines[i].setAttribute('y1', y);
      lines[i].setAttribute('x2', lx + 4 * U); lines[i].setAttribute('y2', ly + (d.dy < 0 ? 34 * U : 2 * U));
      lines[i].setAttribute('opacity', la * 0.8);
    }
  }
  return { update };
}

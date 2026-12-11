// src/models.js — 程序化模型：长征三号乙、发射塔架、嫦娥四号着陆器、玉兔二号、鹊桥中继星。
// 所有动画参数通过 set(state) 由时间直接算出，不保存帧间状态。
import * as THREE from 'three';

let M = null;
export function mats() {
  if (M) return M;
  M = {
    white: new THREE.MeshStandardMaterial({ color: 0xe4e6ea, roughness: 0.5, metalness: 0.15 }),
    blue: new THREE.MeshStandardMaterial({ color: 0x1b4a9a, roughness: 0.5, metalness: 0.15 }),
    dark: new THREE.MeshStandardMaterial({ color: 0x22252b, roughness: 0.6, metalness: 0.6 }),
    nozzle: new THREE.MeshStandardMaterial({ color: 0x51463c, roughness: 0.45, metalness: 0.85, side: THREE.DoubleSide }),
    gold: new THREE.MeshStandardMaterial({ color: 0xd8a23c, roughness: 0.45, metalness: 0.8 }),
    silver: new THREE.MeshStandardMaterial({ color: 0x9aa0a8, roughness: 0.75, metalness: 0.25 }),
    panel: new THREE.MeshStandardMaterial({ color: 0x15254e, roughness: 0.6, metalness: 0.3 }),
    steel: new THREE.MeshStandardMaterial({ color: 0x56625d, roughness: 0.7, metalness: 0.45 }),
    concrete: new THREE.MeshStandardMaterial({ color: 0x4c4e52, roughness: 0.95, metalness: 0.0 }),
  };
  return M;
}

const UP = new THREE.Vector3(0, 1, 0);
export function beam(a, b, th, mat) {
  const d = new THREE.Vector3().subVectors(b, a), len = d.length();
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(th, len, th), mat);
  mesh.position.copy(a).addScaledVector(d, 0.5);
  mesh.quaternion.setFromUnitVectors(UP, d.normalize());
  return mesh;
}
const cyl = (r, h, mat, seg = 40, open = false) => new THREE.Mesh(new THREE.CylinderGeometry(r, r, h, seg, 1, open), mat);
export function setShadows(obj, cast = true, receive = true) {
  obj.traverse(o => { if (o.isMesh) { o.castShadow = cast; o.receiveShadow = receive; } });
  return obj;
}

// ───────────────────────── 国旗贴图（按 30×20 网格的标准比例绘制） ─────────────────────────
function flagTexture() {
  const W = 900, H = 600, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#DE2910'; g.fillRect(0, 0, W, H);
  const star = (cx, cy, R, rot) => {
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = rot + i * Math.PI / 5, r = i % 2 === 0 ? R : R * 0.381966;
      const x = cx + r * Math.cos(a), y = cy + r * Math.sin(a);
      if (i) g.lineTo(x, y); else g.moveTo(x, y);
    }
    g.closePath(); g.fill();
  };
  g.fillStyle = '#FFDE00';
  const bx = 150, by = 150;                       // 大星：旗面左上角起 (5,5)，外接圆半径 3
  star(bx, by, 90, -Math.PI / 2);
  for (const [x, y] of [[300, 60], [360, 120], [360, 210], [300, 270]]) star(x, y, 30, Math.atan2(by - y, bx - x));   // 四颗小星各有一角指向大星中心
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

// ───────────────────────── 长征三号乙 ─────────────────────────
export function buildRocket() {
  const m = mats(), g = new THREE.Group();
  const R = 1.675, H1 = 23.3, H2 = 11.6, H3 = 8.9, HF = 10.6;
  const y1 = H1, y2 = y1 + H2, y3 = y2 + H3;
  const nozzleGeo = (rt, rb, h) => new THREE.CylinderGeometry(rt, rb, h, 24, 1, true);

  // 一级
  const s1 = new THREE.Group();
  const b1 = cyl(R, H1, m.white); b1.position.y = H1 / 2; s1.add(b1);
  const band1 = cyl(R + 0.012, 0.9, m.blue); band1.position.y = H1 - 2.4; s1.add(band1);
  const band1b = cyl(R + 0.012, 0.25, m.blue); band1b.position.y = 4.2; s1.add(band1b);
  const skirt = cyl(R + 0.02, 1.3, m.dark); skirt.position.y = 0.65; s1.add(skirt);
  const s1Noz = [];
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4;
    const n = new THREE.Mesh(nozzleGeo(0.42, 0.82, 1.7), m.nozzle);
    n.position.set(Math.cos(a) * 0.85, -0.85, Math.sin(a) * 0.85); s1.add(n); s1Noz.push(n);
  }
  // 箭体文字
  const tc = document.createElement('canvas'); tc.width = 256; tc.height = 1536;
  const tg = tc.getContext('2d'); tg.clearRect(0, 0, 256, 1536);
  tg.fillStyle = '#1b4a9a'; tg.textAlign = 'center'; tg.textBaseline = 'middle';
  tg.font = '700 200px "CN", "Microsoft YaHei", sans-serif';
  ['中', '国', '航', '天'].forEach((ch, i) => tg.fillText(ch, 128, 200 + i * 370));
  const ttex = new THREE.CanvasTexture(tc); ttex.colorSpace = THREE.SRGBColorSpace; ttex.anisotropy = 8;
  const label = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.02, R + 0.02, 8.4, 16, 1, true, -0.42, 0.84),
    new THREE.MeshStandardMaterial({ map: ttex, transparent: true, roughness: 0.5, metalness: 0.1, depthWrite: false }));
  label.position.y = 12.5; label.rotation.y = Math.PI / 2; s1.add(label);
  g.add(s1);

  // 助推器 ×4
  const boosters = [];
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2;
    const b = new THREE.Group();
    const body = cyl(1.125, 14.1, m.white, 32); body.position.y = 7.05; b.add(body);
    const bandB = cyl(1.137, 0.5, m.blue, 32); bandB.position.y = 11.6; b.add(bandB);
    const skirtB = cyl(1.14, 1.0, m.dark, 32); skirtB.position.y = 0.5; b.add(skirtB);
    const pivot = new THREE.Group(); pivot.position.y = 14.1;
    const nose = new THREE.Mesh(new THREE.ConeGeometry(1.125, 2.7, 32), m.white); nose.position.y = 1.35; pivot.add(nose);
    pivot.quaternion.setFromAxisAngle(new THREE.Vector3(Math.sin(a), 0, -Math.cos(a)), -0.34);   // 斜头锥朝芯级倾斜
    b.add(pivot);
    const n = new THREE.Mesh(nozzleGeo(0.4, 0.78, 1.6), m.nozzle); n.position.y = -0.8; b.add(n);
    b.position.set(Math.cos(a) * 2.8, 0, Math.sin(a) * 2.8);
    g.add(b); boosters.push({ group: b, angle: a });
  }

  // 二级
  const s2 = new THREE.Group(); s2.position.y = y1;
  const b2 = cyl(R, H2, m.white); b2.position.y = H2 / 2; s2.add(b2);
  const band2 = cyl(R + 0.012, 0.6, m.blue); band2.position.y = H2 - 1.6; s2.add(band2);
  const ring2 = cyl(R + 0.02, 0.5, m.dark); ring2.position.y = 0.25; s2.add(ring2);
  const s2Noz = [];
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4;
    const n = new THREE.Mesh(nozzleGeo(0.36, 0.7, 1.5), m.nozzle);
    n.position.set(Math.cos(a) * 0.85, -0.75, Math.sin(a) * 0.85); s2.add(n); s2Noz.push(n);
  }
  g.add(s2);

  // 三级
  const s3 = new THREE.Group(); s3.position.y = y2;
  const b3 = cyl(R, H3, m.white); b3.position.y = H3 / 2; s3.add(b3);
  const band3 = cyl(R + 0.012, 0.5, m.blue); band3.position.y = H3 - 1.2; s3.add(band3);
  const ring3 = cyl(R + 0.02, 0.4, m.dark); ring3.position.y = 0.2; s3.add(ring3);
  const s3Noz = [];
  for (const sx of [-0.7, 0.7]) {
    const n = new THREE.Mesh(nozzleGeo(0.3, 0.62, 1.5), m.nozzle);
    n.position.set(sx, -0.75, 0); s3.add(n); s3Noz.push(n);
  }
  g.add(s3);

  // 整流罩（两瓣）
  const pts = [new THREE.Vector2(R, 0), new THREE.Vector2(2.0, 1.2), new THREE.Vector2(2.0, 7.2)];
  for (let i = 1; i <= 12; i++) { const k = i / 12; pts.push(new THREE.Vector2(2.0 * Math.cos(k * Math.PI / 2), 7.2 + 3.4 * Math.sin(k * Math.PI / 2))); }
  const fairMat = new THREE.MeshStandardMaterial({ color: 0xe4e6ea, roughness: 0.5, metalness: 0.15, side: THREE.DoubleSide });
  const fairings = [];
  for (const half of [0, 1]) {
    const f = new THREE.Group(); f.position.y = y3;
    const shell = new THREE.Mesh(new THREE.LatheGeometry(pts, 32, half * Math.PI, Math.PI), fairMat);
    const bandPts = [new THREE.Vector2(2.012, 5.4), new THREE.Vector2(2.012, 6.2)];
    const band = new THREE.Mesh(new THREE.LatheGeometry(bandPts, 32, half * Math.PI, Math.PI), new THREE.MeshStandardMaterial({ color: 0x1b4a9a, roughness: 0.5, metalness: 0.15, side: THREE.DoubleSide }));
    f.add(shell, band); g.add(f); fairings.push(f);
  }
  // 国旗：贴在整流罩第 0 瓣的圆柱段（方位角 0.05–1.45 rad），正对发射前夜的机位；不跨分离缝
  const flagTex = flagTexture();
  const flag = new THREE.Mesh(new THREE.CylinderGeometry(2.012, 2.012, 1.87, 24, 1, true, 0.05, 1.40),
    new THREE.MeshStandardMaterial({ map: flagTex, emissive: 0xffffff, emissiveMap: flagTex, emissiveIntensity: 0.2, roughness: 0.62, metalness: 0.05 }));
  flag.position.y = 3.3;
  fairings[0].add(flag);

  return { group: g, s1, s2, s3, boosters, fairings, s1Noz, s2Noz, s3Noz, dims: { R, H1, H2, H3, HF, y1, y2, y3, top: y3 + HF } };
}

// ───────────────────────── 发射塔架 ─────────────────────────
export function buildTower() {
  const m = mats(), g = new THREE.Group();
  const cx = -9.5, half = 5, H = 72;
  const corners = [[cx - half, -half], [cx + half, -half], [cx + half, half], [cx - half, half]];
  for (const [x, z] of corners) { const c = new THREE.Mesh(new THREE.BoxGeometry(0.9, H, 0.9), m.steel); c.position.set(x, H / 2, z); g.add(c); }
  for (let y = 6; y <= H; y += 6) {
    for (let i = 0; i < 4; i++) {
      const [x0, z0] = corners[i], [x1, z1] = corners[(i + 1) % 4];
      g.add(beam(new THREE.Vector3(x0, y, z0), new THREE.Vector3(x1, y, z1), 0.45, m.steel));
      if (y + 6 <= H) g.add(beam(new THREE.Vector3(x0, y, z0), new THREE.Vector3(x1, y + 6, z1), 0.28, m.steel));
    }
  }
  // 摆杆
  const arms = [];
  for (const y of [16, 31, 45, 52]) {
    const pivot = new THREE.Group(); pivot.position.set(cx + half, y, 0);
    const arm = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.5, 0.7), m.steel); arm.position.x = 2.3; pivot.add(arm);
    g.add(pivot); arms.push(pivot);
  }
  // 顶部吊机与避雷针
  const crane = new THREE.Mesh(new THREE.BoxGeometry(14, 1.2, 1.4), m.steel); crane.position.set(cx + 2, H + 0.6, 0); g.add(crane);
  const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.2, 12, 8), m.steel); rod.position.set(cx, H + 6, 0); g.add(rod);
  // 平台
  const base = new THREE.Mesh(new THREE.BoxGeometry(26, 1.2, 26), m.concrete); base.position.set(cx, 0.6, 0); g.add(base);
  return { group: g, arms, H };
}

// ───────────────────────── 发射场灯牌（MiniMax） ─────────────────────────
// 自发光灯牌，立在发射台右前方，朝向第一幕机位；随 pad 一起显隐。
export function buildSign() {
  const m = mats(), g = new THREE.Group();
  const W = 17, H = 6.8, yc = 16.1;
  const c = document.createElement('canvas'); c.width = 1360; c.height = 544;
  const x = c.getContext('2d');
  x.fillStyle = '#0a1630'; x.fillRect(0, 0, 1360, 544);
  x.strokeStyle = '#ff6a2b'; x.lineWidth = 12; x.strokeRect(6, 6, 1348, 532);
  x.fillStyle = '#ffffff'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = '700 260px "CN", "Segoe UI", "Microsoft YaHei", Arial, sans-serif';
  x.fillText('MiniMax', 680, 286);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(W, H), new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(0.95, 0.95, 0.95) }));
  face.position.set(0, yc, 0.17);
  const back = new THREE.Mesh(new THREE.BoxGeometry(W + 0.7, H + 0.7, 0.3), m.dark); back.position.set(0, yc, 0);
  g.add(face, back);
  for (const sx of [-W * 0.32, W * 0.32]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.45, yc - H / 2, 10), m.steel);
    post.position.set(sx, (yc - H / 2) / 2, -0.12); g.add(post);
  }
  g.position.set(38.9, 0, 16.2); g.rotation.y = 0.314;
  return g;
}

// ───────────────────────── 嫦娥四号着陆器 ─────────────────────────
export function buildLander() {
  const m = mats(), g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.5, 2.6), m.gold); g.add(body);
  const deck = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.08, 2.8), m.silver); deck.position.y = 0.79; g.add(deck);
  const belly = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 2.2), m.dark); belly.position.y = -0.8; g.add(belly);
  const eng = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.62, 0.9, 24, 1, true), m.nozzle); eng.position.y = -1.25; g.add(eng);

  // 着陆腿
  const legs = [];
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4;
    const leg = new THREE.Group(); leg.rotation.y = -a;
    const hinge = new THREE.Vector3(1.75, -0.6, 0), foot = new THREE.Vector3(3.15, -1.92, 0);
    const mid = new THREE.Vector3().lerpVectors(hinge, foot, 0.55);
    const pivot = new THREE.Group(); pivot.position.copy(hinge);
    const rel = v => v.clone().sub(hinge);
    pivot.add(beam(new THREE.Vector3(0, 0, 0), rel(foot), 0.11, m.silver));
    pivot.add(beam(rel(new THREE.Vector3(1.6, 0.4, 0.6)), rel(mid), 0.07, m.silver));
    pivot.add(beam(rel(new THREE.Vector3(1.6, 0.4, -0.6)), rel(mid), 0.07, m.silver));
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.47, 0.1, 24), m.silver); pad.position.copy(rel(foot)); pad.position.y -= 0.03; pivot.add(pad);
    leg.add(pivot); g.add(leg); legs.push(pivot);
  }

  // 太阳翼（两片一折）
  const wings = [];
  for (const sgn of [-1, 1]) {
    const w = new THREE.Group(); w.position.set(sgn * 1.42, 0.84, 0);
    const yoke = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.05, 0.2), m.silver); yoke.position.x = sgn * 0.25; w.add(yoke);
    const p1 = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.04, 1.3), m.panel); p1.position.x = sgn * (0.5 + 0.95); w.add(p1);
    const joint = new THREE.Group(); joint.position.x = sgn * (0.5 + 1.9 + 0.03);
    const p2 = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.04, 1.3), m.panel); p2.position.x = sgn * 0.95; joint.add(p2);
    w.add(joint); g.add(w); wings.push({ w, joint, sgn });
  }

  // 桅杆与相机
  const mastPivot = new THREE.Group(); mastPivot.position.set(-1.0, 0.84, -0.9);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.5, 12), m.silver); pole.position.y = 0.75; mastPivot.add(pole);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.2, 0.24), m.silver); head.position.y = 1.58; mastPivot.add(head);
  for (const sx of [-0.12, 0.12]) { const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.1, 16), m.dark); lens.rotation.x = Math.PI / 2; lens.position.set(sx, 1.58, 0.14); mastPivot.add(lens); }
  g.add(mastPivot);

  // 定向天线
  const antPivot = new THREE.Group(); antPivot.position.set(0.95, 0.84, -0.95);
  const antPole = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.7, 10), m.silver); antPole.position.y = 0.35; antPivot.add(antPole);
  const dishPts = []; for (let i = 0; i <= 10; i++) { const r = 0.42 * i / 10; dishPts.push(new THREE.Vector2(r, r * r * 0.9)); }
  const dish = new THREE.Mesh(new THREE.LatheGeometry(dishPts, 28), new THREE.MeshStandardMaterial({ color: 0xd8a23c, roughness: 0.4, metalness: 0.8, side: THREE.DoubleSide }));
  dish.position.y = 0.72; antPivot.add(dish);
  g.add(antPivot);

  // 低频射电频谱仪天线（三根 5 米鞭状）
  const whips = [];
  for (const [dx, dz] of [[-1, 0], [0, -1], [1, 0]]) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 5, 6), m.gold);
    w.geometry.translate(0, 2.5, 0);
    w.position.set(dx * 1.32, 0.35, dz * 1.32);
    w.rotation.set(dz * 0.5, 0, -dx * 0.5);
    g.add(w); whips.push(w);
  }

  // 驶离导轨（+Z 侧）
  const rampPivot = new THREE.Group(); rampPivot.position.set(0, 0.84, 1.4);
  const RL = 3.44;
  for (const x of [-0.07, 0.77]) { const rail = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.05, RL), m.silver); rail.position.set(x, 0, RL / 2); rampPivot.add(rail); }
  for (let i = 0; i < 6; i++) { const rung = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.03, 0.05), m.silver); rung.position.set(0.35, 0, 0.3 + i * 0.58); rampPivot.add(rung); }
  g.add(rampPivot);

  const state = { legs: 1, wings: 1, mast: 1, antenna: 1, whips: 1, ramps: 1 };
  function set(s = {}) {
    Object.assign(state, s);
    for (const p of legs) p.rotation.z = -(1 - state.legs) * 1.25;
    for (const { w, joint, sgn } of wings) { w.rotation.z = sgn * (1 - state.wings) * Math.PI / 2 * 0.98; joint.rotation.z = -sgn * (1 - state.wings) * Math.PI * 0.97; }
    mastPivot.rotation.x = -(1 - state.mast) * Math.PI / 2;
    antPivot.rotation.z = -(1 - state.antenna) * Math.PI / 2;
    for (const w of whips) w.scale.y = 0.02 + 0.98 * state.whips;
    rampPivot.rotation.x = -Math.PI / 2 * (1 - state.ramps) + 0.948 * state.ramps;
  }
  set();
  return { group: g, set, parts: { body, legs, wings, mastPivot, antPivot, rampPivot, whips, eng } };
}

// ───────────────────────── 玉兔二号 ─────────────────────────
export function buildRover() {
  const m = mats(), g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.42, 0.78), m.gold); body.position.y = 0.52; g.add(body);
  const wheels = [];
  const wg = new THREE.CylinderGeometry(0.15, 0.15, 0.13, 24); wg.rotateX(Math.PI / 2);
  for (const x of [-0.55, 0, 0.55]) for (const z of [-0.5, 0.5]) {
    const w = new THREE.Group(); w.position.set(x, 0.15, z);
    w.add(new THREE.Mesh(wg, m.silver));
    const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.27, 0.035, 0.145), m.dark); w.add(spoke);
    const spoke2 = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.27, 0.145), m.dark); w.add(spoke2);
    g.add(w); wheels.push(w);
  }
  for (const z of [-0.42, 0.42]) {
    g.add(beam(new THREE.Vector3(-0.55, 0.15, z), new THREE.Vector3(-0.12, 0.38, z), 0.04, m.silver));
    g.add(beam(new THREE.Vector3(0.55, 0.15, z), new THREE.Vector3(0.12, 0.38, z), 0.04, m.silver));
    g.add(beam(new THREE.Vector3(0, 0.15, z), new THREE.Vector3(0, 0.36, z), 0.04, m.silver));
  }
  const wings = [];
  for (const sgn of [-1, 1]) {
    const w = new THREE.Group(); w.position.set(-0.1, 0.75, sgn * 0.39);
    const p = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.025, 0.62), m.panel); p.position.z = sgn * 0.33; w.add(p);
    g.add(w); wings.push({ w, sgn });
  }
  const mast = new THREE.Group(); mast.position.set(0.42, 0.73, 0);
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.55, 10), m.silver); pole.position.y = 0.275; mast.add(pole);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.11, 0.38), m.silver); head.position.y = 0.6; mast.add(head);
  for (const sz of [-0.11, 0.11]) { const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.08, 14), m.dark); lens.rotation.z = Math.PI / 2; lens.position.set(0.08, 0.6, sz); mast.add(lens); }
  g.add(mast);
  const radar = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.06, 0.4), m.dark); radar.position.set(-0.1, 0.28, 0); g.add(radar);
  for (const sz of [-0.15, 0.15]) { const c = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.06, 12), m.dark); c.rotation.z = Math.PI / 2; c.position.set(0.6, 0.5, sz); g.add(c); }
  // 小机械臂
  g.add(beam(new THREE.Vector3(0.55, 0.45, 0.3), new THREE.Vector3(0.8, 0.55, 0.34), 0.04, m.silver));
  g.add(beam(new THREE.Vector3(0.8, 0.55, 0.34), new THREE.Vector3(0.95, 0.4, 0.3), 0.035, m.silver));
  function set({ roll = 0, mastYaw = 0, wings: wk = 1 } = {}) {
    for (const w of wheels) w.rotation.z = -roll;
    mast.rotation.y = mastYaw;
    for (const { w, sgn } of wings) w.rotation.x = sgn * (1 - wk) * 1.45;
  }
  set();
  return { group: g, set, wheels, mast, wings };
}

// ───────────────────────── 鹊桥中继星 ─────────────────────────
export function buildQueqiao() {
  const m = mats(), g = new THREE.Group();
  const body = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.1, 1.3), m.gold); g.add(body);
  const pts = []; for (let i = 0; i <= 14; i++) { const r = 2.1 * i / 14; pts.push(new THREE.Vector2(r, r * r * 0.22)); }
  const dish = new THREE.Mesh(new THREE.LatheGeometry(pts, 40), new THREE.MeshStandardMaterial({ color: 0xe0b85a, roughness: 0.45, metalness: 0.75, side: THREE.DoubleSide }));
  dish.rotation.z = -Math.PI / 2; dish.position.x = 0.75; g.add(dish);
  const feed = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.2, 8), m.silver); feed.rotation.z = Math.PI / 2; feed.position.x = 1.4; g.add(feed);
  for (const sgn of [-1, 1]) { const p = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.03, 2.4), m.panel); p.position.set(0, 0, sgn * 1.9); g.add(p); }
  return { group: g };
}

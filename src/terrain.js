// src/terrain.js — 月面高度场：近处精细、远处粗略的同一张网格（坐标非线性加密），保证近景有细节、远景无裂缝。
// 着陆点不是固定的原点：先在地形里搜索一块相对平整的月面，再把整片地形平移到该处（原点 = 着陆点）。
import * as THREE from 'three';
import { rng, fbm, clamp, smooth } from '../motion.js';

export function makeTerrain({ seed = 5, size = 2600, seg = 520 } = {}) {
  const r = rng(seed);
  const craters = [];
  // 远处的大撞击坑
  const big = [];
  for (let i = 0; i < 26; i++) {
    const a = r() * Math.PI * 2, d = 900 + r() * 5200, rad = 300 + Math.pow(r(), 2) * 1900;
    big.push({ x: Math.cos(a) * d, z: Math.sin(a) * d, rad, depth: rad * 0.16 });
  }
  // 中小撞击坑
  for (let i = 0; i < 150; i++) {
    const a = r() * Math.PI * 2, d = 40 + Math.pow(r(), 1.4) * 1100, rad = 6 + Math.pow(r(), 2.4) * 150;
    craters.push({ x: Math.cos(a) * d, z: Math.sin(a) * d, rad, depth: rad * 0.2 });
  }

  const far = (x, z) => {
    let y = (fbm(x * 0.00035 + 3.1, z * 0.00035 + 7.7, 4, seed) - 0.5) * 260;
    y += (fbm(x * 0.0016, z * 0.0016, 3, seed + 9) - 0.5) * 46;
    for (const c of big) {
      const d = Math.hypot(x - c.x, z - c.z) / c.rad;
      if (d < 1.5) {
        if (d < 1) y -= c.depth * (1 - d * d);
        y += c.depth * 0.38 * Math.exp(-(((d - 1) / 0.16) ** 2));
      }
    }
    return y;
  };
  // 大尺度细节（起伏 + 撞击坑）。rr 是到着陆点的距离：着陆点附近的起伏收掉，避免相机与月球车落在陡坡上。
  const detailBig = (x, z, rr) => {
    let y = (fbm(x * 0.006 + 1.3, z * 0.006 + 4.1, 4, seed + 2) - 0.5) * 9 * smooth(clamp((rr - 30) / 90));
    for (const c of craters) {
      const d = Math.hypot(x - c.x, z - c.z) / c.rad;
      if (d < 1.5) {
        if (d < 1) y -= c.depth * (1 - d * d);
        y += c.depth * 0.4 * Math.exp(-(((d - 1) / 0.18) ** 2));
      }
    }
    return y;
  };
  // 细碎起伏：波长约 20 m、幅度 ±0.28 m；着陆器占地（8 m 内）完全为 0
  const fine = (x, z, rr) => (fbm(x * 0.05, z * 0.05, 3, seed + 5) - 0.5) * 0.55 * smooth(clamp((rr - 8) / 25));
  const natural = (x, z, rr) => far(x, z) + detailBig(x, z, rr) * (1 - smooth(clamp((rr - 950) / 250)));

  // ── 选着陆点：在 ±240 m 内找一块相对平整的月面（着陆器 + 车辙走廊 + 机位都在里面）──
  const zonePts = [], corrPts = [];
  for (let x = -20; x <= 20; x += 5) for (let z = -15; z <= 45; z += 7.5) zonePts.push([x, z]);
  for (let z = 0; z <= 30; z += 3) for (const x of [-0.15, 0.35, 0.85]) corrPts.push([x, z]);
  const rough = (cx, cz) => {
    const hC = natural(cx, cz, 0);
    let zmax = 0, cmax = 0;
    for (const [dx, dz] of zonePts) zmax = Math.max(zmax, Math.abs(natural(cx + dx, cz + dz, Math.hypot(dx, dz)) - hC));
    for (const [dx, dz] of corrPts) cmax = Math.max(cmax, Math.abs(natural(cx + dx, cz + dz, Math.hypot(dx, dz)) - hC));
    return zmax + 4 * cmax;
  };
  let best = { x: 0, z: 0, score: Infinity };
  for (let cx = -480; cx <= 480; cx += 24) for (let cz = -480; cz <= 480; cz += 24) {
    const s = rough(cx, cz);
    if (s < best.score) best = { x: cx, z: cz, score: s };
  }
  for (let cx = best.x - 24; cx <= best.x + 24; cx += 6) for (let cz = best.z - 24; cz <= best.z + 24; cz += 6) {
    const s = rough(cx, cz);
    if (s < best.score) best = { x: cx, z: cz, score: s };
  }
  for (let cx = best.x - 6; cx <= best.x + 6; cx += 1) for (let cz = best.z - 6; cz <= best.z + 6; cz += 1) {
    const s = rough(cx, cz);
    if (s < best.score) best = { x: cx, z: cz, score: s };
  }
  const site = { x: best.x, z: best.z, score: best.score };
  const siteBase = natural(site.x, site.z, 0);

  // 着陆区与行驶路线：整块压平到 siteBase（保留细碎起伏与月壤贴图）。范围覆盖着陆器、车辙与全部机位。
  const siteK = (x, z) => 1 - smooth(clamp((Math.hypot(x / 50, (z - 18) / 85) - 0.7) / 0.8));
  const corrK = (x, z) => {          // 1 = 行驶走廊内：走廊里把细碎起伏压到 10%，车轮不会陷入月面
    const ax = Math.abs(x - 0.35), az = z < 0 ? -z : z > 45 ? z - 45 : 0;
    return (1 - smooth(clamp((ax - 2.5) / 3))) * (1 - smooth(clamp((az - 2) / 4)));
  };
  const h = (x, z) => {
    const rr = Math.hypot(x, z);
    const nat = natural(x + site.x, z + site.z, rr);
    const flat = siteBase + fine(x + site.x, z + site.z, rr) * (1 - 0.9 * corrK(x, z));
    return nat + (flat - nat) * siteK(x, z);
  };

  // 主网格：坐标非线性加密
  const geo = new THREE.PlaneGeometry(2, 2, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position, n = pos.count;
  const colors = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    const u = pos.getX(i), v = pos.getZ(i);            // -1..1
    const x = 150 * u + (size / 2 - 150) * u * u * u, z = 150 * v + (size / 2 - 150) * v * v * v;
    const y = h(x, z);
    pos.setXYZ(i, x, y, z);
    const tone = 0.82 + 0.36 * fbm((x + site.x) * 0.02, (z + site.z) * 0.02, 3, seed + 21);
    colors[i * 3] = 0.62 * tone; colors[i * 3 + 1] = 0.60 * tone; colors[i * 3 + 2] = 0.575 * tone;
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  // 远景网格（主网格之外）
  const fgeo = new THREE.PlaneGeometry(24000, 24000, 160, 160);
  fgeo.rotateX(-Math.PI / 2);
  const fp = fgeo.attributes.position;
  for (let i = 0; i < fp.count; i++) {
    const x = fp.getX(i), z = fp.getZ(i);
    // 主网格是 ±size/2 的方形：下沉量必须按方形距离算，否则方形角落（rr 最大到 1.41 倍半宽）里
    // 远景网格与主网格完全共面，150 m 的粗三角形会从主网格里刺出来形成块状色斑。
    const m = Math.max(Math.abs(x), Math.abs(z));
    const sink = 120 * (1 - smooth(clamp((m - size / 2) / 350)));
    fp.setY(i, far(x + site.x, z + site.z) - sink);
  }
  fgeo.computeVertexNormals();

  // 月壤细节贴图（程序生成，固定种子）
  const cs = 512, cv = document.createElement('canvas'); cv.width = cv.height = cs;
  const g = cv.getContext('2d'), img = g.createImageData(cs, cs), rr2 = rng(seed + 77);
  const base = new Float32Array(cs * cs);
  for (let i = 0; i < cs * cs; i++) base[i] = rr2();
  for (let y = 0; y < cs; y++) for (let x = 0; x < cs; x++) {
    const a = base[y * cs + x], b = base[((y + 1) % cs) * cs + x], c = base[y * cs + ((x + 1) % cs)], d = base[((y + 3) % cs) * cs + ((x + 5) % cs)];
    const v = 150 + (a * 0.5 + b * 0.2 + c * 0.2 + d * 0.1 - 0.5) * 90;
    const k = (y * cs + x) * 4; img.data[k] = img.data[k + 1] = img.data[k + 2] = v; img.data[k + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(90, 90); tex.anisotropy = 8;
  const tex2 = tex.clone(); tex2.needsUpdate = true; tex2.repeat.set(18, 18);

  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, map: tex, bumpMap: tex2, bumpScale: 1.6, roughness: 1, metalness: 0 });
  const mesh = new THREE.Mesh(geo, mat); mesh.receiveShadow = true;
  const fmat = new THREE.MeshStandardMaterial({ color: 0x8f8a84, roughness: 1, metalness: 0 });
  const farMesh = new THREE.Mesh(fgeo, fmat);
  return { mesh, farMesh, h, far, craters, big, site, siteBase };
}

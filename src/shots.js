// src/shots.js — 十个分镜的姿态函数。每个函数只依赖 t：任何一帧都能单独、任意顺序渲染。
import * as THREE from 'three';
import { seg, clamp, lerp, ease, noise1 } from '../motion.js';
import { SUN_E, sunE, MOON_POS, L2_POS } from './scenes.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
const YROT = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 2);
const UPV = new THREE.Vector3(0, 1, 0);
const sm = x => x * x * (3 - 2 * x);
const pose = (p, t) => ({ p, t });
const mixPose = (A, B, k) => ({ p: A.p.clone().lerp(B.p, k), t: A.t.clone().lerp(B.t, k) });

function pointScale(S, cam, Hpx) {
  const k = Hpx / (2 * Math.tan(cam.fov * Math.PI / 360));
  for (const s of [S.L.groundSmoke, S.L.trail, S.E.dust]) s.material.uniforms.uScale.value = k;
  for (const s of [S.L.stars, S.C.stars, S.E.stars]) s.material.uniforms.uScale.value = Hpx / 1080;
}

// ───────────────────────── 月面：月球车与车辙 ─────────────────────────
function placeRoverOnLander(E, local) {
  E.lander.group.updateMatrixWorld(true);
  _a.copy(local).applyMatrix4(E.lander.group.matrixWorld);
  E.rover.group.position.copy(_a);
  E.rover.group.quaternion.copy(E.lander.group.quaternion).multiply(YROT);
}
function roverOnPath(E, z) {
  const T = E.terrain, h0 = E.h0;
  const py = zz => zz <= 1.4 ? h0 + 2.83 : zz < 3.41 ? h0 + 2.84 + (zz - 1.4) * (-2.79 / 2.01) : T.h(0.35, zz);
  const yf = py(z + 0.55), yr = py(z - 0.55);
  E.rover.group.position.set(0.35, (yf + yr) / 2, z);
  E.rover.group.rotation.set(-Math.atan2(yf - yr, 1.1), -Math.PI / 2, 0);
}
function setTracks(E, z) {
  const n = Math.floor(clamp((z - 3.41) / E.TRACK_LEN) * E.TRACK_N);
  for (const m of E.tracks) { m.visible = n > 0; m.geometry.setDrawRange(0, n * 6); }
}
function landerRest(E, state) {
  const L = E.lander.group;
  L.position.set(0, E.h0 + 2.0, 0); L.rotation.set(0, 0, 0);
  E.fill.color.setRGB(0.541, 0.576, 0.659);
  E.lander.set(state);
  E.plume.visible = false; E.glow.visible = false; E.dust.visible = false;
  E.beam.visible = false; E.beamPulses.forEach(p => { p.visible = false; });
}

// 抬高相机直到与目标之间的视线不被地形挡住（确定性：只依赖高度函数）
function clearSight(E, cam, target, minClear = 0.25) {
  const T = E.terrain;
  let need = 0;
  for (let s = 0.15; s < 0.7; s += 0.08) {     // 靠近目标的一段不查：视线必然贴近地面
    const x = lerp(cam.position.x, target.x, s), z = lerp(cam.position.z, target.z, s), y = lerp(cam.position.y, target.y, s);
    const d = (T.h(x, z) + minClear - y) / (1 - s);   // 相机抬高 d 后，该采样点的视线刚好越过地形
    if (d > need) need = d;
  }
  // 抬升量是相机与目标位置的连续函数：相邻帧之间平滑变化，不会出现镜头跳变
  if (need > 0) cam.position.y += Math.min(need, 10);
  // 机位自身也不许低于地面（否则会从地下往上看，画面出现穿模）
  const ground = T.h(cam.position.x, cam.position.z) + minClear;
  if (cam.position.y < ground) cam.position.y = ground;
}

// ───────────────────────── S1 发射前夜（全景）+ S1b 箭体国旗特写 ─────────────────────────
function showStages(R, { s1 = true, boosters = true, s2 = true, fairings = true } = {}) {   // 各镜头显式设置各级可见性：任意顺序渲染都一致
  R.s1.visible = s1; R.s2.visible = s2;
  R.boosters.forEach(b => { b.group.visible = boosters; });
  R.fairings.forEach(f => { f.visible = fairings; });
}
function launchNight(S, t) {      // 第一幕两个镜头共用的场景状态
  const L = S.L;
  showStages(L.rocket); L.earth.group.visible = false;
  L.pad.visible = true; L.groundSmoke.visible = false; L.trail.visible = false;
  L.resetRocket();
  L.payload.set({ legs: 0, wings: 0, mast: 0, antenna: 0, whips: 0, ramps: 0 });
  L.payload.group.visible = false;          // 整流罩未分离时探测器完全在罩内：折叠的着陆腿与天线会穿出罩体，必须隐藏
  L.setFlames({}, t);
  L.flameLight.intensity = 0; L.sun.intensity = 0; L.amb.intensity = 0.22;
  L.sky.material.uniforms.uGlow.value = 0;
  L.sky.material.uniforms.uHorizon.value.setRGB(0.03, 0.065, 0.14); L.sky.material.uniforms.uZenith.value.setRGB(0.005, 0.01, 0.028);
  L.stars.material.uniforms.uOpacity.value = 0.6;
}
function s1(t, S, cam) {
  const L = S.L;
  launchNight(S, t);
  const k = ease.inOutSine(seg(t, 0, 8));
  cam.fov = 36; cam.near = 0.5; cam.far = 9000; cam.updateProjectionMatrix();
  cam.position.set(lerp(68, 44, k), lerp(7.5, 5.0, k), lerp(100, 66, k));
  cam.lookAt(0, lerp(25, 30, k), 0);
  return { scene: L.scene, exposure: 1.05, bloom: [0.4, 0.6, 0.92], fade: 0.6 * (1 - ease.outCubic(seg(t, 0, 1.5))) };   // 从 40% 亮度淡入：首帧不是纯黑
}
function s1b(t, S, cam) {         // 特写：国旗在整流罩圆柱段正中，机位缓慢推近并略微环绕
  const L = S.L;
  launchNight(S, t);
  const k = ease.inOutSine(seg(t, 4, 8));
  const az = lerp(0.68, 0.58, k), dist = lerp(24, 15.5, k), ty = 47.1;      // ty = 整流罩国旗中心高度
  cam.fov = 36; cam.near = 0.5; cam.far = 9000; cam.updateProjectionMatrix();
  cam.position.set(dist * Math.sin(az), ty + lerp(-1.4, -0.6, k), dist * Math.cos(az));
  cam.lookAt(0, ty, 0);
  return { scene: L.scene, exposure: 1.05, bloom: [0.4, 0.6, 0.92], fade: 0 };
}

// ───────────────────────── S2 点火起飞 ─────────────────────────
function s2(t, S, cam) {
  const L = S.L;
  L.pad.visible = true; L.sun.intensity = 0; L.amb.intensity = 0.22;
  L.resetRocket();
  showStages(L.rocket); L.earth.group.visible = false;
  L.payload.set({ legs: 0, wings: 0, mast: 0, antenna: 0, whips: 0, ramps: 0 });
  L.payload.group.visible = false;          // 同上：整流罩未分离
  const ign = ease.outCubic(seg(t, 8.0, 8.6));   // 点火在拍点上起爆
  const flick = 0.9 + 0.1 * noise1(t * 9, 3);
  const power = ign * flick;
  const y = 0.5 * 2.6 * Math.max(0, t - 9.5) ** 2;
  L.stack.position.set(0, y, 0);
  const ak = ease.inOutCubic(seg(t, 8.0, 9.5));
  L.tower.arms.forEach((a, i) => { a.rotation.y = ak * (1.25 + i * 0.07); });
  L.setFlames({ core: power, boosters: power }, t);
  L.flameLight.position.set(0, y - 5, 0);
  L.flameLight.intensity = power * 7000 * (1 + 0.14 * (noise1(t * 13, 9) - 0.5));
  L.groundSmoke.visible = t > 8.0; L.groundSmoke.material.uniforms.uT.value = t - 8.0;
  L.trail.visible = t > 9.5; const tu = L.trail.material.uniforms; tu.uT.value = t; tu.uT0.value = 9.5; tu.uAcc.value = 2.6;
  L.sky.material.uniforms.uGlow.value = power * Math.exp(-y / 170);
  L.sky.material.uniforms.uHorizon.value.setRGB(0.03, 0.065, 0.14); L.sky.material.uniforms.uZenith.value.setRGB(0.005, 0.01, 0.028);
  L.stars.material.uniforms.uOpacity.value = 0.6;
  const k = ease.inOutCubic(seg(t, 10.5, 18.5));
  cam.fov = 36; cam.near = 0.5; cam.far = 9000; cam.updateProjectionMatrix();
  cam.position.set(lerp(58, 152, k), lerp(4.0, 38, k), lerp(68, 176, k));
  cam.lookAt(0, y + lerp(14, 24, k), 0);
  // 曝光随火焰亮度平滑自适应：点火最亮时略收，火箭升高后恢复
  const expo = 1.0 - 0.14 * power * (1 - seg(t, 9.5, 15.5));
  return { scene: L.scene, exposure: expo, bloom: [0.35, 0.6, 1.0], fade: 0 };
}

// ───────────────────────── S3 多级分离 ─────────────────────────
function s3(t, S, cam) {
  const L = S.L, R = L.rocket, d = R.dims;
  L.pad.visible = false; L.groundSmoke.visible = false; L.trail.visible = false; L.flameLight.intensity = 0;
  L.resetRocket();
  showStages(R); L.earth.group.visible = false;
  const pitch = lerp(0, 0.36, ease.inOutSine(seg(t, 20, 40)));
  L.stack.rotation.set(0, 0, -pitch);
  const tb = t - 22.0, t1 = t - 25.5, tf = t - 29.0, t2 = t - 33.0;   // 分离时刻全部落在拍点
  R.boosters.forEach(({ group, angle }) => {
    if (tb > 0) {
      const out = 0.9 * tb + 0.5 * tb * tb, back = 1.3 * tb * tb;
      group.position.set(Math.cos(angle) * (2.8 + out), -back, Math.sin(angle) * (2.8 + out));
      group.rotation.set(Math.sin(angle) * tb * 0.28, 0, -Math.cos(angle) * tb * 0.28);
    }
  });
  if (t1 > 0) { R.s1.position.y = -2.4 * t1 * t1; R.s1.rotation.x = t1 * 0.07; }
  R.fairings.forEach((f, i) => {
    const sgn = i === 0 ? 1 : -1;
    if (tf > 0) { f.position.x = sgn * (1.3 * tf + 0.9 * tf * tf); f.position.y = d.y3 - 1.7 * tf * tf; f.rotation.z = -sgn * tf * 0.4; }
  });
  if (t2 > 0) { R.s2.position.y = d.y1 - 2.6 * t2 * t2; R.s2.rotation.x = t2 * 0.09; }
  L.payload.set({ legs: 0, wings: ease.inOutCubic(seg(t, 35.5, 37.0)), mast: 0, antenna: 0, whips: 0, ramps: 0 });
  L.payload.group.visible = tf > 0;          // 整流罩分离后才露出探测器
  const core = 1 - seg(t, 25.0, 25.5);
  const boost = 1 - seg(t, 21.5, 22.0);
  const f2 = seg(t, 25.5, 26.0) * (1 - seg(t, 32.5, 33.0));
  const f3 = seg(t, 33.25, 33.75) * (1 - seg(t, 34.5, 35.0)) + seg(t, 36.5, 37.0) * (1 - seg(t, 39.5, 40.0));   // 一次点火 33.25–35.0，滑行，36.5 二次点火
  L.setFlames({ core, boosters: boost, s2: f2, s3: f3 }, t);   // 修复：此前误传函数对象，三级氢氧火焰从未渲染
  const alt = seg(t, 20, 27);
  L.sky.material.uniforms.uHorizon.value.setRGB(lerp(0.03, 0, alt), lerp(0.065, 0, alt), lerp(0.14, 0.003, alt));
  L.sky.material.uniforms.uZenith.value.setRGB(lerp(0.005, 0, alt), lerp(0.01, 0, alt), lerp(0.028, 0.002, alt));
  L.sky.material.uniforms.uGlow.value = 0;
  L.stars.material.uniforms.uOpacity.value = lerp(0.35, 1.0, alt);
  L.sun.intensity = 3.0 * ease.inOutSine(seg(t, 23, 28));
  L.amb.intensity = lerp(0.22, 0.06, alt);
  const k = ease.inOutSine(seg(t, 20, 40));
  const kB = ease.inOutSine(seg(t, 32.5, 35.0));   // 三级段：拉远并下移取景，让氢氧尾焰与马赫环完整入画
  const az = lerp(0.55, 2.3, k), el = lerp(0.06, 0.22, k), dist = lerp(lerp(125, 40, ease.inOutCubic(seg(t, 22, 36))), 74, kB);
  const ty = lerp(lerp(26, 47.5, ease.inOutCubic(seg(t, 24, 34))), 31, kB);
  cam.fov = 36; cam.near = 0.5; cam.far = 9000; cam.updateProjectionMatrix();
  cam.position.set(dist * Math.cos(el) * Math.cos(az), ty + dist * Math.sin(el), dist * Math.cos(el) * Math.sin(az));
  cam.lookAt(0, ty, 0);
  return { scene: L.scene, exposure: 1.0, bloom: [0.4, 0.6, 1.0], fade: 0 };
}

// ───────────────────────── S3b 停泊轨道与变轨 ─────────────────────────
// 环绕地球的停泊轨道：三级一次关机（35.0s）后滑行，36.5s 二次点火进入地月转移轨道。
function s3b(t, S, cam) {
  const L = S.L, R = L.rocket, d = R.dims;
  L.pad.visible = false; L.groundSmoke.visible = false; L.trail.visible = false; L.flameLight.intensity = 0;
  L.resetRocket();
  showStages(R, { s1: false, boosters: false, fairings: false });   // 一级、助推器、整流罩早已分离远去
  L.earth.group.visible = true;
  const pitch = lerp(0, 0.36, ease.inOutSine(seg(t, 20, 40)));
  L.stack.rotation.set(0, 0, -pitch);
  const t2 = t - 33.0;
  if (t2 > 0) { R.s2.position.y = d.y1 - 2.6 * t2 * t2; R.s2.rotation.x = t2 * 0.09; }   // 二级继续后退
  L.payload.set({ legs: 0, wings: 0, mast: 0, antenna: 0, whips: 0, ramps: 0 });
  L.payload.group.visible = true;
  const f3 = seg(t, 33.25, 33.75) * (1 - seg(t, 34.5, 35.0)) + seg(t, 36.5, 37.0) * (1 - seg(t, 39.5, 40.0));
  L.setFlames({ s3: f3 }, t);
  L.sky.material.uniforms.uGlow.value = 0;
  L.sky.material.uniforms.uHorizon.value.setRGB(0, 0, 0.003); L.sky.material.uniforms.uZenith.value.setRGB(0, 0, 0.002);
  L.stars.material.uniforms.uOpacity.value = 1.0;
  L.sun.intensity = 3.0; L.amb.intensity = 0.06;
  // 地球在箭体「下方」（世界 -Z），机位从 +X 侧俯视：箭体水平横过画面，地球铺满下半幅
  const k = ease.inOutSine(seg(t, 34, 40));
  const yc = 41.7, a = _a.set(Math.sin(pitch), Math.cos(pitch), 0);
  const P = _b.set(yc * Math.sin(pitch), yc * Math.cos(pitch), 0);
  const R0 = 45, h = 6, dist = lerp(64, 57, k), tilt = lerp(0.52, 0.58, k), shift = lerp(6, 10, k);
  L.earth.group.position.set(P.x, P.y, -(R0 + h));
  _c.set(Math.cos(pitch), -Math.sin(pitch), 0);                        // 轨道面法向
  L.earth.group.quaternion.setFromAxisAngle(_c, 0.028 * (t - 34));   // 地面沿航向向后流动：表现轨道运动
  L.earth.surf.material.uniforms.uCloudShift.value = t * 0.0007;
  const tg = V(P.x - shift * a.x, P.y - shift * a.y, 0);
  cam.fov = 36; cam.near = 0.5; cam.far = 9000; cam.updateProjectionMatrix();
  cam.up.set(0, 0, 1);
  cam.position.set(tg.x + dist * Math.cos(tilt), tg.y, dist * Math.sin(tilt));
  cam.lookAt(tg);
  return { scene: L.scene, exposure: 1.0, bloom: [0.4, 0.6, 1.0], fade: 0 };
}

// ───────────────────────── S4 地月转移 ─────────────────────────
function s4(t, S, cam) {
  const C = S.C;
  C.setDiagram(false); C.orbit.visible = false; C.orbitThin.visible = false; C.pathLine.visible = true;
  const u = lerp(0.06, 0.72, seg(t, 40, 54));
  const p = C.path.getPointAt(u);
  C.probe.position.copy(p);
  C.probe.rotation.set(0, 0, -Math.PI / 2);                 // 发动机朝地球
  C.lander.set({ legs: 0, wings: 1, mast: 0, antenna: 0, whips: 0, ramps: 0 });
  C.rover.set({ roll: 0, mastYaw: 0, wings: 1 });
  const burn = seg(t, 47.0, 47.5) * (1 - seg(t, 49.5, 50.0));
  C.plume.visible = burn > 0.002; C.plume.material.uniforms.uPower.value = burn; C.plume.material.uniforms.uTime.value = t;
  C.glow.visible = burn > 0.002; C.glow.material.opacity = 0.9 * burn;
  C.earth.surf.material.uniforms.uCloudShift.value = t * 0.0007;
  C.pathLine.visible = t < 46.5;                       // 近景里轨道线过粗，隐藏
  cam.fov = 36; cam.near = 0.1; cam.far = 6000; cam.updateProjectionMatrix();
  if (t < 46.5) {
    const k = ease.inOutSine(seg(t, 40, 46.5));             // 广角：地球（含晨昏线）与月球同框
    cam.position.set(lerp(19, 21, k), lerp(6.2, 5.2, k), lerp(-54, -50, k));
    cam.lookAt(20, 0.8, 0);
  } else {
    const k = seg(t, 46.5, 54);                             // 近景：侧看探测器与中途修正羽流
    cam.position.set(p.x - 2.2 - 0.4 * k, p.y + 1.3, p.z + 5.0 - 0.4 * k);     // 站到向阳一侧：探测器受光，月球边缘在画面右侧
    cam.lookAt(p.x + 1.6, p.y + 0.05, p.z - 1.2);
  }
  return { scene: C.scene, exposure: 1.0, bloom: [0.3, 0.55, 1.0], fade: 0 };
}

// ───────────────────────── S5 中继示意 ─────────────────────────
function s5(t, S, cam) {
  const C = S.C, tau = t - 54;
  C.setDiagram(true); C.orbit.visible = true; C.orbitThin.visible = false; C.pathLine.visible = true;
  const w = tau * 0.5 + 0.5;
  const q = V(L2_POS.x, 3.6 * Math.sin(w), 5 * Math.cos(w));
  C.queqiao.position.copy(q);
  const p = C.path.getPointAt(0.9);
  C.probe.position.copy(p); C.probe.rotation.set(0, 0, -Math.PI / 2);
  C.lander.set({ legs: 0, wings: 1, mast: 0, antenna: 0, whips: 0, ramps: 0 });
  C.rover.set({ roll: 0, mastYaw: 0, wings: 1 });
  C.plume.visible = false; C.glow.visible = false;
  C.earth.surf.material.uniforms.uCloudShift.value = t * 0.0007;
  // 链路
  _a.copy(q).normalize().multiplyScalar(6.45); C.linkA.setEnds(_a, q);
  C.linkB.setEnds(q, C.site);
  _b.copy(C.site).normalize().multiplyScalar(6.45); C.linkC.setEnds(_b, C.site);
  for (const l of [C.linkA, C.linkB, C.linkC]) l.material.uniforms.uOffset.value = -t * 1.6;
  const f = (t * 0.33) % 1;
  C.pulses[0].position.copy(_a).lerp(q, f); C.pulses[1].position.copy(_a).lerp(q, (f + 0.5) % 1);
  C.pulses[2].position.copy(q).lerp(C.site, f); C.pulses[3].position.copy(q).lerp(C.site, (f + 0.5) % 1);
  const k = ease.inOutSine(seg(t, 54, 62));
  cam.fov = 36; cam.near = 0.1; cam.far = 6000; cam.updateProjectionMatrix();
  cam.position.set(lerp(27, 29, k), lerp(27, 25, k), lerp(-74, -71, k));
  cam.lookAt(28, 0.5, 0);
  const labels = [
    { text: '地球', pos: V(0, 7.0, 0), dx: -30, dy: -78 },
    { text: '月球', pos: V(MOON_POS.x, 4.6, 0), dx: -30, dy: -78 },
    { text: '鹊桥中继星', pos: q.clone(), dx: 34, dy: -70 },
    { text: '地月 L2 点', pos: V(L2_POS.x, -5.4, 0), dx: 26, dy: 30 },
    { text: '月背着陆区', pos: C.site.clone(), dx: 40, dy: 44 },
  ];
  return { scene: C.scene, exposure: 1.0, bloom: [0.3, 0.55, 1.0], fade: 0, labels, labelAlpha: Math.min(seg(t, 54.5, 55.3), 1 - seg(t, 61.4, 61.9)) };
}

// ───────────────────────── S6 近月制动 ─────────────────────────
function s6(t, S, cam) {
  const C = S.C;
  C.setDiagram(false); C.orbit.visible = false; C.orbitThin.visible = true; C.pathLine.visible = false;
  C.earth.surf.material.uniforms.uCloudShift.value = t * 0.0007;
  const phi = lerp(-0.8, 0.35, seg(t, 62, 72)), R = 6.6;
  const q = V(MOON_POS.x + R * Math.cos(phi), R * Math.sin(phi), 0);
  C.probe.position.copy(q);
  const tangent = V(-Math.sin(phi), Math.cos(phi), 0);
  C.probe.quaternion.setFromUnitVectors(UPV, tangent.negate());   // 发动机朝运动方向，制动
  C.lander.set({ legs: ease.inOutCubic(seg(t, 68, 71)), wings: 1, mast: 0, antenna: 0, whips: 0, ramps: 0 });
  C.rover.set({ roll: 0, mastYaw: 0, wings: 1 });
  const burn = seg(t, 63.0, 63.5) * (1 - seg(t, 66.5, 67.0));
  C.plume.visible = burn > 0.002; C.plume.material.uniforms.uPower.value = burn; C.plume.material.uniforms.uTime.value = t;
  C.glow.visible = burn > 0.002; C.glow.material.opacity = 0.9 * burn;
  const k = seg(t, 62, 72);
  cam.fov = 36; cam.near = 0.1; cam.far = 6000; cam.updateProjectionMatrix();
  cam.position.set(q.x + 1.6 - 0.8 * k, q.y + 1.1, q.z - 8.2 + 1.2 * k);   // 侧看：月球背面在身后，地球不入画
  cam.lookAt(q.x - 0.5, q.y + 0.15, q.z);
  return { scene: C.scene, exposure: 1.0, bloom: [0.3, 0.55, 1.0], fade: 0 };
}

// ───────────────────────── S7 动力下降与着陆 ─────────────────────────
function s7(t, S, cam) {
  const E = S.E, T = E.terrain, h0 = E.h0, L = E.lander.group;
  const alt = t < 76 ? lerp(320, 180, ease.outQuad(seg(t, 72, 76))) : t < 79.5 ? lerp(180, 100, ease.inOutSine(seg(t, 76, 79.5))) : t < 83.0 ? 100 : lerp(100, 0, ease.outCubic(seg(t, 83.0, 88.0)));
  const mv = ease.inOutSine(seg(t, 72, 79.5));
  const hx = lerp(-58, 0, mv), hz = lerp(-38, 0, mv);
  L.position.set(hx, h0 + 2.0 + alt, hz);
  L.rotation.order = 'YXZ';
  L.rotation.set(-lerp(0.62, 0, mv), 0.99 * (1 - mv), 0);
  E.lander.set({ legs: 1, wings: 1, mast: 0, antenna: 0, whips: 0, ramps: 0 });
  placeRoverOnLander(E, V(0.35, 0.83, 0));
  E.rover.set({ roll: 0, mastYaw: 0, wings: 0 });
  const power = 1 - seg(t, 88.0, 88.5);
  const throttle = t < 79.4 ? 1.0 : t < 83.2 ? 0.55 : 0.8;
  E.plume.visible = power > 0.002; E.plume.material.uniforms.uPower.value = power * throttle; E.plume.material.uniforms.uTime.value = t;
  E.glow.visible = power > 0.002; E.glow.material.opacity = 0.85 * power * throttle;
  const dustOn = clamp(1 - alt / 45) * (1 - seg(t, 88.5, 90.0));
  E.dust.visible = dustOn > 0.01; E.dust.position.set(hx, T.h(hx, hz) + 0.4, hz);
  E.dust.material.uniforms.uOpacity.value = 0.24 * dustOn; E.dust.material.uniforms.uT.value = t;
  setTracks(E, 0);
  E.beam.visible = false; E.beamPulses.forEach(p => { p.visible = false; });
  E.setSun(0.314, V(hx, h0, hz)); E.fill.color.setRGB(0.541, 0.576, 0.659);
  E.stars.material.uniforms.uOpacity.value = 0.25;
  const lp = L.position;
  const A = pose(V(lp.x - 16, lp.y + 7, lp.z - 11), V(lp.x + 7, lp.y - 9, lp.z + 5));
  const B = pose(V(lp.x + 17, lp.y + 3, lp.z + 15), V(lp.x, lp.y - 1, lp.z));
  const hk = seg(t, 79.0, 83.0);   // 悬停段缓慢推近，避免画面冻结
  const Cc = pose(V(lp.x + lerp(18, 12.5, hk), lp.y + lerp(9, 7, hk), lp.z + lerp(28, 23, hk)), V(lp.x, lp.y - 0.5, lp.z));   // 俯视：月面铺满画面，便于表现精避障
  const dk = seg(t, 83.0, 90);
  const D = pose(V(lerp(12.5, 9, dk), Math.max(h0 + 1.8, lp.y - 6.5), lerp(26, 20.5, dk)), V(lp.x, lp.y - 1.0, lp.z));   // 机位随着陆器一起下降，始终把月面留在画面里
  let cp = mixPose(A, B, sm(seg(t, 75.5, 76.5)));
  cp = mixPose(cp, Cc, sm(seg(t, 79.0, 80.0)));
  cp = mixPose(cp, D, sm(seg(t, 82.5, 84.0)));
  cam.fov = 36; cam.near = 0.3; cam.far = 30000; cam.updateProjectionMatrix();
  cam.position.copy(cp.p); clearSight(E, cam, lp); cam.lookAt(cp.t);
  return { scene: E.scene, exposure: 1.0, bloom: [0.28, 0.55, 1.0], fade: 0 };
}

// ───────────────────────── S8 月面展开 ─────────────────────────
function s8(t, S, cam) {
  const E = S.E, h0 = E.h0;
  landerRest(E, { legs: 1, wings: 1, mast: ease.inOutCubic(seg(t, 90.5, 92.5)), antenna: ease.inOutCubic(seg(t, 91.0, 93.0)), whips: ease.outCubic(seg(t, 91.5, 94.0)), ramps: ease.inOutCubic(seg(t, 92.0, 94.0)) });
  const z = lerp(0, 7.6, ease.inOutSine(seg(t, 94.5, 100.0)));
  if (z <= 0.001) placeRoverOnLander(E, V(0.35, 0.83, 0)); else roverOnPath(E, z);
  E.rover.set({ roll: z / 0.15, mastYaw: 0, wings: ease.inOutCubic(seg(t, 92.5, 94.0)) });
  setTracks(E, z);
  E.setSun(0.314, V(0, h0, 2));
  E.stars.material.uniforms.uOpacity.value = 0.25;
  const k = ease.inOutSine(seg(t, 90, 100));
  const az = lerp(1.0, 0.42, k), el = lerp(0.30, 0.17, k), dist = lerp(15.5, 12.0, k);
  const tg = V(0, h0 + 1.3, 1.3);
  cam.fov = 36; cam.near = 0.3; cam.far = 30000; cam.updateProjectionMatrix();
  cam.position.set(tg.x + dist * Math.cos(el) * Math.sin(az), tg.y + dist * Math.sin(el), tg.z + dist * Math.cos(el) * Math.cos(az));
  clearSight(E, cam, tg); cam.lookAt(tg);
  return { scene: E.scene, exposure: 1.0, bloom: [0.28, 0.55, 1.0], fade: 0 };
}

// ───────────────────────── S9 巡视探测 ─────────────────────────
function s9(t, S, cam) {
  const E = S.E, h0 = E.h0;
  landerRest(E, { legs: 1, wings: 1, mast: 1, antenna: 1, whips: 1, ramps: 1 });
  const z = lerp(7.6, 26, ease.inOutSine(seg(t, 100, 112)));
  roverOnPath(E, z);
  E.rover.set({ roll: z / 0.15, mastYaw: 0.9 * Math.sin((t - 100) * 0.9), wings: 1 });
  setTracks(E, z);
  const rp = E.rover.group.position;
  const k = seg(t, 100, 112);
  cam.fov = 36; cam.near = 0.3; cam.far = 30000; cam.updateProjectionMatrix();
  cam.position.set(rp.x + lerp(5.2, 5.8, k), rp.y + lerp(2.8, 3.2, k), rp.z + lerp(7.6, 8.4, k));
  clearSight(E, cam, _b.set(rp.x, rp.y + 0.8, rp.z));
  cam.lookAt(rp.x - 0.8, rp.y + 1.6, rp.z - 4.0);          // 回望：着陆器与回传光束留在画面里
  // 数据回传
  const bk = seg(t, 105.5, 106.5) * (1 - seg(t, 111.5, 112));
  E.beam.visible = bk > 0.01; E.beam.material.opacity = 0.5 * bk;
  const A = V(0.95, h0 + 3.6, -0.95), B = A.clone().addScaledVector(E.BEAM_DIR, 500);
  _a.subVectors(B, A); const len = _a.length();
  E.beam.position.copy(A).addScaledVector(_a, 0.5); E.beam.scale.set(1, len, 1); E.beam.quaternion.setFromUnitVectors(UPV, _a.normalize());
  E.beamPulses.forEach((p, i) => { const f = ((t * 0.45) + i / 3) % 1; p.visible = bk > 0.01; p.position.copy(A).addScaledVector(E.BEAM_DIR, 1.5 + f * f * 13); p.material.opacity = bk * (1 - f); });
  E.setSun(0.314, V(rp.x, rp.y, rp.z - 6));
  E.stars.material.uniforms.uOpacity.value = 0.25;
  return { scene: E.scene, exposure: 1.0, bloom: [0.28, 0.55, 1.0], fade: 0 };
}

// ───────────────────────── S10 月夜休眠 ─────────────────────────
function s10(t, S, cam) {
  const E = S.E, h0 = E.h0;
  landerRest(E, { legs: 1, wings: 1, mast: 1, antenna: 1, whips: 1, ramps: 1 });
  const z = 26 + 2.0 * ease.outCubic(seg(t, 112, 118));
  roverOnPath(E, z);
  E.rover.set({ roll: z / 0.15, mastYaw: 0.2, wings: 1 - ease.inOutCubic(seg(t, 113.0, 115.5)) });
  setTracks(E, z);
  const rp = E.rover.group.position;
  const el = lerp(0.314, 0.19, ease.inOutSine(seg(t, 112, 119.5)));      // 太阳西沉到约 11°：阴影明显拉长，着陆区仍在受光面内
  const cool = ease.inOutSine(seg(t, 113, 119.5));
  E.setSun(el, V(rp.x, rp.y, rp.z - 8), lerp(3.4, 2.0, cool));             // 月表降温：日光减弱
  E.fill.color.setRGB(lerp(0.541, 0.42, cool), lerp(0.576, 0.50, cool), lerp(0.659, 0.80, cool));
  E.stars.material.uniforms.uOpacity.value = lerp(0.25, 1.0, ease.inOutSine(seg(t, 112.5, 118.5)));
  const k = ease.inOutSine(seg(t, 112, 120));
  cam.fov = 36; cam.near = 0.3; cam.far = 30000; cam.updateProjectionMatrix();
  cam.position.set(rp.x + lerp(5.8, 4.0, k), rp.y + lerp(3.2, 2.2, k), rp.z + lerp(8.4, 30, k));   // 沿行驶方向向后拉远
  clearSight(E, cam, _b.set(rp.x, rp.y + 0.8, rp.z));
  cam.lookAt(rp.x - lerp(0.8, 0.5, k), rp.y + lerp(1.6, 7.5, k), rp.z - lerp(4.0, 10, k));   // 视线抬高：着陆器与月球车沉到字卡下方，不被片名压住
  return { scene: E.scene, exposure: 1.0, bloom: [0.28, 0.55, 1.0], fade: 0 };
}

const FN = { s1, s1b, s2, s3, s3b, s4, s5, s6, s7, s8, s9, s10 };
export function updateShot(id, t, S, cam, Hpx) {
  cam.up.set(0, 1, 0);                 // 每个镜头都从默认上方向开始，S3b 会改成自己的
  const st = FN[id](t, S, cam);
  pointScale(S, cam, Hpx);
  return st;
}

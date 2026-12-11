// src/scenes.js — 三个场景：发射场（L）、地月空间（C）、月面（E）。对象只构建一次，姿态全部由 shots.js 按时间设置。
import * as THREE from 'three';
import { mats, buildRocket, buildTower, buildSign, buildLander, buildRover, buildQueqiao, setShadows } from './models.js';
import { makeFlame, makeSmoke, makeStars, makeSkyDome, makeEarth, loadTexture, makeGlow } from './fx.js';
import { makeTerrain } from './terrain.js';
import { rng, fbm } from '../motion.js';

const UP = new THREE.Vector3(0, 1, 0);
const EL0 = 0.314, AZ = 1.047;                       // 太阳：高度角 18°，方位角 60°
export const sunE = el => new THREE.Vector3(Math.cos(el) * Math.sin(AZ), Math.sin(el), Math.cos(el) * Math.cos(AZ));
export const SUN_E = sunE(EL0);
export const SUN_C = SUN_E.clone();                  // 全片单一太阳方向：空间镜头与月面镜头共用
export const MOON_POS = new THREE.Vector3(40, 0, 0);
export const MOON_R = 4;
export const L2_POS = new THREE.Vector3(56, 0, 0);
export const SITE_DIR = new THREE.Vector3(0.9, -0.35, -0.25).normalize();

export async function buildScenes(envTex) {
  const [day, spec, clouds, lights, moonTex] = await Promise.all([
    loadTexture('assets/earth_atmos_2048.jpg'), loadTexture('assets/earth_specular_2048.jpg', false),
    loadTexture('assets/earth_clouds_1024.png', false), loadTexture('assets/earth_lights_2048.png'), loadTexture('assets/moon_1024.jpg'),
  ]);
  return { L: buildLaunch(envTex, { day, spec, clouds, lights }), C: buildCislunar(envTex, { day, spec, clouds, lights, moonTex }), E: buildLunar(envTex) };
}

function makeMountains(radius, color, height, seed) {
  const N = 200, pos = [], idx = [];
  for (let i = 0; i <= N; i++) {
    const a = i / N * Math.PI * 2;
    const hgt = height * (0.4 + 1.0 * fbm(Math.cos(a) * 2.4 + 5, Math.sin(a) * 2.4 + 5, 4, seed));
    const x = Math.cos(a) * radius, z = Math.sin(a) * radius;
    pos.push(x, -8, z, x, hgt, z);
    if (i < N) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
  m.frustumCulled = false;
  return m;
}

// ───────────────────────── 发射场 ─────────────────────────
function buildLaunch(envTex, tex) {
  const m = mats(), scene = new THREE.Scene();
  scene.environment = envTex; scene.environmentIntensity = 0.12;
  // 停泊轨道镜头用的地球：贴图平铺 3×3，近地俯视时仍然清晰；默认隐藏，只在 S3b 显示
  const eTex = {};
  for (const k of ['day', 'spec', 'clouds', 'lights']) { eTex[k] = tex[k].clone(); eTex[k].wrapT = THREE.RepeatWrapping; eTex[k].needsUpdate = true; }
  const earth = makeEarth({ radius: 45, ...eTex });
  const euv = earth.surf.geometry.attributes.uv;
  for (let i = 0; i < euv.count; i++) euv.setXY(i, euv.getX(i) * 3, euv.getY(i) * 3);
  earth.surf.material.uniforms.uSun.value.copy(SUN_C); earth.atmo.material.uniforms.uSun.value.copy(SUN_C);
  // 近地俯视下云贴图会露出硬边马赛克：LOD 偏置到 4.5–6.0 仍露块，拉到 6.5 以上才抹平但只剩均匀白雾。
  // 因此这个镜头关掉云层，只用昼夜贴图 + 大气辉光（陆地、海洋、极冰清晰，无块状）。
  earth.surf.material.uniforms.uCloudMix.value = 0;
  earth.group.visible = false; scene.add(earth.group);
  const sky = makeSkyDome(); scene.add(sky);
  const stars = makeStars({ count: 2400, radius: 3600, seed: 21, size: 1.7 }); scene.add(stars);

  const pad = new THREE.Group(); scene.add(pad);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000), new THREE.MeshStandardMaterial({ color: 0x1b1d20, roughness: 1 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; pad.add(ground);
  const apron = new THREE.Mesh(new THREE.CircleGeometry(150, 72), new THREE.MeshStandardMaterial({ color: 0x3b3e43, roughness: 0.92 }));
  apron.rotation.x = -Math.PI / 2; apron.position.y = 0.04; apron.receiveShadow = true; pad.add(apron);
  const trench = new THREE.Mesh(new THREE.BoxGeometry(26, 0.3, 9), new THREE.MeshStandardMaterial({ color: 0x101214, roughness: 1 }));
  trench.position.set(0, 0.1, 0); pad.add(trench);
  pad.add(makeMountains(2300, 0x0a1322, 320, 11), makeMountains(1500, 0x05080f, 210, 12));

  const tower = buildTower(); pad.add(tower.group); setShadows(tower.group);
  const sign = buildSign(); pad.add(sign); setShadows(sign);
  const lamps = [];
  for (const [x, z] of [[-54, -28], [-46, 44], [58, -44], [64, 26]]) {
    const l = new THREE.PointLight(0xdde6ff, 2400, 320, 2); l.position.set(x, 28, z); pad.add(l); lamps.push(l);
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.4, 28, 8), m.steel); post.position.set(x, 14, z); pad.add(post);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.9, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xfff4dc).multiplyScalar(3.2) }));
    lamp.position.set(x, 28.6, z); pad.add(lamp);
  }

  const stack = new THREE.Group(); scene.add(stack);
  const rocket = buildRocket(); stack.add(rocket.group); setShadows(rocket.group);
  const adapter = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.675, 1.85, 32, 1, true), m.dark); adapter.position.y = rocket.dims.y3 + 0.925; rocket.group.add(adapter);
  const payload = buildLander(); payload.group.position.y = rocket.dims.y3 + 2.6; rocket.group.add(payload.group);
  const proover = buildRover(); proover.group.position.set(0.35, 0.84, 0); proover.group.rotation.y = -Math.PI / 2; payload.group.add(proover.group);
  payload.set({ legs: 0, wings: 0, mast: 0, antenna: 0, whips: 0, ramps: 0 });

  const f1 = makeFlame({ kind: 0, length: 44, rNozzle: 1.5, rEnd: 6.0, intensity: 2.2, speed: 3.2, wobble: 0.5, seed: 1.3 });
  f1.position.y = -1.5; rocket.s1.add(f1);
  const fb = rocket.boosters.map((b, i) => {
    const f = makeFlame({ kind: 0, length: 36, rNozzle: 0.75, rEnd: 3.4, intensity: 2.0, speed: 3.5, wobble: 0.45, seed: 2.1 + i * 1.7 });
    f.position.y = -1.4; b.group.add(f); return f;
  });
  const f2 = makeFlame({ kind: 0, length: 30, rNozzle: 1.4, rEnd: 4.8, intensity: 2.0, speed: 3.2, wobble: 0.4, seed: 5.2 });
  f2.position.y = -1.4; rocket.s2.add(f2);
  const f3 = makeFlame({ kind: 1, length: 26, rNozzle: 1.0, rEnd: 3.6, intensity: 2.2, speed: 4.2, wobble: 0.1, seed: 8.4 });
  f3.position.y = -1.4; rocket.s3.add(f3);

  const flameLight = new THREE.PointLight(0xffa24a, 0, 1400, 1.7); scene.add(flameLight);
  const sun = new THREE.DirectionalLight(0xfff4e6, 0); sun.position.copy(SUN_C).multiplyScalar(1000); scene.add(sun);
  const amb = new THREE.AmbientLight(0x8fa6d8, 0.22); scene.add(amb);

  const groundSmoke = makeSmoke({ count: 700, seed: 31, life: 9, size: 8, drag: 0.42, rise: 0.5, wander: 1.2, speed: 22, opacity: 0.3 });
  groundSmoke.position.set(0, 3, 0); groundSmoke.renderOrder = 7; scene.add(groundSmoke);   // 画在尾焰之上：点火时遮住被地面截断的焰根
  const trail = makeSmoke({ count: 900, seed: 41, life: 7.5, size: 7, drag: 0.5, rise: 0.08, wander: 0.8, speed: 9, trail: true, opacity: 0.34 });
  scene.add(trail);

  function setFlames({ core = 0, boosters = 0, s2 = 0, s3 = 0 }, t) {
    const set = (f, p) => { f.visible = p > 0.002; f.material.uniforms.uPower.value = p; f.material.uniforms.uTime.value = t; };
    set(f1, core); fb.forEach(f => set(f, boosters)); set(f2, s2); set(f3, s3);
  }
  function resetRocket() {
    stack.position.set(0, 0, 0); stack.rotation.set(0, 0, 0);
    rocket.boosters.forEach(({ group, angle }) => { group.position.set(Math.cos(angle) * 2.8, 0, Math.sin(angle) * 2.8); group.rotation.set(0, 0, 0); });
    rocket.s1.position.set(0, 0, 0); rocket.s1.rotation.set(0, 0, 0);
    rocket.s2.position.set(0, rocket.dims.y1, 0); rocket.s2.rotation.set(0, 0, 0);
    rocket.fairings.forEach(f => { f.position.set(0, rocket.dims.y3, 0); f.rotation.set(0, 0, 0); });
    tower.arms.forEach(a => { a.rotation.y = 0; });
  }
  return { scene, sky, stars, pad, tower, lamps, stack, rocket, payload, setFlames, resetRocket, flameLight, sun, amb, groundSmoke, trail, earth };
}

// ───────────────────────── 地月空间 ─────────────────────────
function makeLink(color, radius = 0.05, dash = 0.9) {
  const geo = new THREE.CylinderGeometry(radius, radius, 1, 8, 1, true);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uLen: { value: 1 }, uDash: { value: dash }, uOpacity: { value: 1 }, uOffset: { value: 0 } },
    vertexShader: 'varying float vY; void main(){ vY = position.y + 0.5; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `precision highp float; uniform vec3 uColor; uniform float uLen, uDash, uOpacity, uOffset; varying float vY;
      void main(){ if (fract((vY * uLen + uOffset) / uDash) > 0.55) discard; gl_FragColor = vec4(uColor * uOpacity, 1.0); }`,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat); mesh.frustumCulled = false;
  const d = new THREE.Vector3();
  mesh.setEnds = (A, B) => {
    d.subVectors(B, A); const len = d.length();
    mesh.position.copy(A).addScaledVector(d, 0.5); mesh.scale.set(1, len, 1);
    mesh.quaternion.setFromUnitVectors(UP, d.normalize()); mat.uniforms.uLen.value = len;
  };
  return mesh;
}
class FnCurve extends THREE.Curve {
  constructor(fn) { super(); this.fn = fn; }
  getPoint(t, target = new THREE.Vector3()) { return target.copy(this.fn(t)); }
}
const lineMat = (color, opacity) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false });

function buildCislunar(envTex, tex) {
  const scene = new THREE.Scene();
  scene.environment = envTex; scene.environmentIntensity = 0.14;
  const stars = makeStars({ count: 3200, radius: 2200, seed: 51, size: 1.5 }); scene.add(stars);
  const earth = makeEarth({ radius: 6.371, day: tex.day, spec: tex.spec, clouds: tex.clouds, lights: tex.lights });
  earth.surf.material.uniforms.uSun.value.copy(SUN_C); earth.atmo.material.uniforms.uSun.value.copy(SUN_C);
  scene.add(earth.group);
  const moon = new THREE.Mesh(new THREE.SphereGeometry(MOON_R, 96, 64), new THREE.MeshStandardMaterial({ map: tex.moonTex, roughness: 1, metalness: 0 }));
  moon.position.copy(MOON_POS); moon.rotation.y = Math.PI; scene.add(moon);          // 近月面朝地球（-X）
  const sun = new THREE.DirectionalLight(0xfff6ea, 3.2); sun.position.copy(SUN_C).multiplyScalar(500); scene.add(sun);
  const fill = new THREE.AmbientLight(0x7080a8, 0.05); scene.add(fill);

  const probe = new THREE.Group(); scene.add(probe);
  const lander = buildLander(); probe.add(lander.group);
  const rover = buildRover(); rover.group.position.set(0.35, 0.84, 0); rover.group.rotation.y = -Math.PI / 2; lander.group.add(rover.group);
  probe.scale.setScalar(0.2);
  const plume = makeFlame({ kind: 2, length: 5.5, rNozzle: 0.3, rEnd: 2.4, intensity: 2.0, speed: 5, wobble: 0.05, seed: 3.3 });
  plume.position.y = -1.7; lander.group.add(plume);
  const glow = makeGlow(0xbfd4ff, 1.0, 0.5); glow.position.y = -1.85; lander.group.add(glow);

  const queqiao = buildQueqiao(); queqiao.group.scale.setScalar(0.5); queqiao.group.rotation.y = Math.PI; scene.add(queqiao.group);

  // 轨道与链路
  const path = new THREE.QuadraticBezierCurve3(new THREE.Vector3(8.5, 0.6, 0), new THREE.Vector3(22, 7, -4), new THREE.Vector3(35.5, 1.2, -1));
  const pathLine = new THREE.Mesh(new THREE.TubeGeometry(path, 160, 0.05, 6, false), lineMat(0x8fd3ff, 0.55)); scene.add(pathLine);
  const orbit = new THREE.Mesh(new THREE.TubeGeometry(new FnCurve(t => new THREE.Vector3(MOON_POS.x + 6.6 * Math.cos(t * Math.PI * 2), 6.6 * Math.sin(t * Math.PI * 2), 0)), 160, 0.035, 6, true), lineMat(0x8fd3ff, 0.45)); scene.add(orbit);
  const orbitThin = new THREE.Mesh(new THREE.TubeGeometry(new FnCurve(t => new THREE.Vector3(MOON_POS.x + 6.6 * Math.cos(t * Math.PI * 2), 6.6 * Math.sin(t * Math.PI * 2), 0)), 240, 0.011, 6, true), lineMat(0x8fd3ff, 0.5));
  orbitThin.visible = false; scene.add(orbitThin);
  const halo = new THREE.Mesh(new THREE.TubeGeometry(new FnCurve(t => new THREE.Vector3(L2_POS.x, 3.6 * Math.sin(t * Math.PI * 2), 5 * Math.cos(t * Math.PI * 2))), 120, 0.035, 6, true), lineMat(0xffc46b, 0.5)); scene.add(halo);
  const site = new THREE.Vector3().copy(MOON_POS).addScaledVector(SITE_DIR, MOON_R * 1.005);
  const siteMark = new THREE.Mesh(new THREE.SphereGeometry(0.16, 16, 12), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff7a3c).multiplyScalar(4) })); siteMark.position.copy(site); scene.add(siteMark);
  const linkA = makeLink(0x8fe6ff, 0.06, 1.0); scene.add(linkA);       // 地球 ↔ 鹊桥
  const linkB = makeLink(0x8fe6ff, 0.06, 1.0); scene.add(linkB);       // 鹊桥 ↔ 着陆区
  const linkC = makeLink(0xff5a4a, 0.045, 0.8); scene.add(linkC);      // 被月球遮挡的直连
  const pulses = [makeGlow(0xbff2ff, 1.3, 1), makeGlow(0xbff2ff, 1.3, 1), makeGlow(0xbff2ff, 1.0, 1), makeGlow(0xbff2ff, 1.0, 1)];
  pulses.forEach(p => scene.add(p));

  function setDiagram(on) {
    halo.visible = siteMark.visible = linkA.visible = linkB.visible = linkC.visible = on;
    pulses.forEach(p => { p.visible = on; });
    queqiao.group.visible = on;
  }
  return { scene, stars, earth, moon, sun, probe, lander, rover, plume, glow, queqiao: queqiao.group, path, pathLine, orbit, orbitThin, halo, site, siteMark, linkA, linkB, linkC, pulses, setDiagram };
}

// ───────────────────────── 月面 ─────────────────────────
function buildLunar(envTex) {
  const scene = new THREE.Scene();
  scene.environment = envTex; scene.environmentIntensity = 0.08;
  const terrain = makeTerrain({}); scene.add(terrain.mesh, terrain.farMesh);
  for (const m of [terrain.mesh.material, terrain.farMesh.material]) { m.envMap = envTex; m.envMapIntensity = 0; }   // 阴影里不留暖色环境光
  const h0 = terrain.h(0, 0);

  // 岩石
  const rockGeo = new THREE.SphereGeometry(1, 18, 12);
  { const p = rockGeo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      const k = 0.74 + 0.42 * fbm(x * 1.7 + z * 0.9 + 3, y * 1.7 - z * 0.6 + 3, 3, 5);   // 只依赖位置，接缝处也连续
      p.setXYZ(i, x * k, y * k, z * k);
    }
    rockGeo.computeVertexNormals(); }
  const r = rng(91), rocks = new THREE.InstancedMesh(rockGeo, new THREE.MeshStandardMaterial({ color: 0x8a8680, roughness: 1, metalness: 0 }), 520);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < 520; i++) {
    const a = r() * Math.PI * 2, d = 6 + Math.pow(r(), 1.6) * 420, x = Math.cos(a) * d, z = Math.sin(a) * d;
    const s = 0.08 + Math.pow(r(), 2.6) * 0.9;
    const blocked = (Math.hypot(x, z) < 9) || (Math.abs(x - 0.35) < 5 && z > -6 && z < 240);
    dummy.position.set(x, terrain.h(x, z) + s * 0.25, z);
    dummy.rotation.set(r() * 6.28, r() * 6.28, r() * 6.28);
    dummy.scale.set(blocked ? 0.0001 : s * (0.7 + r() * 0.6), blocked ? 0.0001 : s * (0.5 + r() * 0.4), blocked ? 0.0001 : s * (0.7 + r() * 0.6));
    dummy.updateMatrix(); rocks.setMatrixAt(i, dummy.matrix);
  }
  rocks.castShadow = true; rocks.receiveShadow = true; scene.add(rocks);

  const lander = buildLander(); lander.group.position.set(0, h0 + 2.0, 0); scene.add(lander.group); setShadows(lander.group);
  const rover = buildRover(); rover.group.rotation.order = 'XYZ'; scene.add(rover.group); setShadows(rover.group);
  const plume = makeFlame({ kind: 2, length: 7, rNozzle: 0.3, rEnd: 2.6, intensity: 2.0, speed: 5, wobble: 0.04, seed: 6.1 });
  plume.position.y = -1.75; lander.group.add(plume);
  const glow = makeGlow(0xcfdcff, 1.1, 0.45); glow.position.y = -1.9; lander.group.add(glow);
  const dust = makeSmoke({ count: 520, seed: 61, life: 2.6, size: 1.1, drag: 1.1, rise: 0.02, wander: 0.2, speed: 17, colorLit: 0xa39e96, colorCool: 0x7c7872, opacity: 0.24 });
  scene.add(dust);

  // 车辙
  const TRACK_N = 420, TRACK_LEN = 230, tracks = [];
  for (const x0 of [-0.15, 0.85]) {
    const pos = [], idx = [];
    for (let i = 0; i <= TRACK_N; i++) {
      const z = 3.41 + i * (TRACK_LEN / TRACK_N), y = terrain.h(x0, z) + 0.03;
      pos.push(x0 - 0.085, y, z, x0 + 0.085, y, z);
      if (i < TRACK_N) { const k = i * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: 0x4b4641, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    mesh.receiveShadow = true; scene.add(mesh); tracks.push(mesh);
  }

  const sun = new THREE.DirectionalLight(0xfff8ee, 3.4);
  sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096);
  const sc = sun.shadow.camera; sc.left = -75; sc.right = 75; sc.top = 75; sc.bottom = -75; sc.near = 10; sc.far = 900;
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.06;
  scene.add(sun, sun.target);
  const fill = new THREE.AmbientLight(0x8a93a8, 0.8); scene.add(fill);
  const stars = makeStars({ count: 2600, radius: 3200, seed: 71, size: 1.4 }); scene.add(stars);

  // 数据回传光束
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1, 8, 1, true), new THREE.MeshBasicMaterial({ color: 0x7fe9ff, transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false }));
  beam.frustumCulled = false; scene.add(beam);
  const beamPulses = [makeGlow(0xbff6ff, 1.2, 1), makeGlow(0xbff6ff, 1.2, 1), makeGlow(0xbff6ff, 1.2, 1)]; beamPulses.forEach(p => scene.add(p));
  const BEAM_DIR = new THREE.Vector3(-0.5, 0.6, -0.62).normalize();

  function setSun(el, focus, intensity = 3.4) {
    const d = sunE(el);
    const fx = Math.round(focus.x), fz = Math.round(focus.z), fy = focus.y;
    sun.target.position.set(fx, fy, fz); sun.position.set(fx + d.x * 320, fy + d.y * 320, fz + d.z * 320);
    sun.intensity = intensity;
  }
  return { scene, terrain, h0, lander, rover, plume, glow, dust, tracks, sun, fill, stars, beam, beamPulses, BEAM_DIR, setSun, TRACK_N, TRACK_LEN };
}

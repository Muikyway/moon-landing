// src/fx.js — 尾焰、烟尘、地球大气、星空等着色器材质。全部由时间参数驱动，不保存帧间状态。
import * as THREE from 'three';
import { rng, clamp } from '../motion.js';

const NOISE_GLSL = `
float hash21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  float a = hash21(i), b = hash21(i+vec2(1.0,0.0)), c = hash21(i+vec2(0.0,1.0)), d = hash21(i+vec2(1.0,1.0));
  return mix(mix(a,b,f.x), mix(c,d,f.x), f.y); }
float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++){ v += a * vnoise(p); p = p * 2.03 + 17.1; a *= 0.5; } return v; }
`;

// ───────────────────────── 尾焰 ─────────────────────────
// kind 0 煤油（橙黄带烟） · 1 氢氧（淡蓝 + 马赫环） · 2 真空羽流（发散、迅速变暗）
export function makeFlame({ kind = 0, length = 30, rNozzle = 1, rEnd = 4, intensity = 6, speed = 3, wobble = 0.3, seed = 1 } = {}) {
  const geo = new THREE.CylinderGeometry(rNozzle, rEnd, length, 64, 48, true);
  geo.translate(0, -length / 2, 0);                       // 喷口在原点，羽流沿 -Y
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 }, uPower: { value: 1 }, uKind: { value: kind }, uIntensity: { value: intensity },
      uSpeed: { value: speed }, uWobble: { value: wobble }, uSeed: { value: seed },
    },
    vertexShader: `
      uniform float uTime, uWobble, uSeed;
      varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      void main(){
        vUv = uv;
        float a = 1.0 - uv.y;
        vec3 p = position;
        float w = sin(a * 9.0 - uTime * 7.0 + p.x * 1.7 + uSeed) * 0.5 + sin(a * 15.0 - uTime * 11.0 + p.z * 2.3) * 0.5;
        p.x += w * uWobble * a * a;
        p.z += cos(a * 11.0 - uTime * 9.0 + uSeed * 1.7) * uWobble * a * a;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        vN = normalize(normalMatrix * normal);
        vV = normalize(-mv.xyz);
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      precision highp float;
      uniform float uTime, uPower, uKind, uIntensity, uSpeed, uSeed;
      varying vec2 vUv; varying vec3 vN; varying vec3 vV;
      ${NOISE_GLSL}
      void main(){
        float a = 1.0 - vUv.y;                              // 0 喷口 → 1 尾端
        float facing = abs(dot(normalize(vN), normalize(vV)));
        float ang = vUv.x * 6.2831853;
        vec2 circ = vec2(cos(ang), sin(ang));
        vec2 q = circ * 1.6 + vec2(uSeed, a * 5.0 - uTime * uSpeed);
        float n1 = fbm(q);
        float n2 = fbm(q * 2.1 + vec2(4.2, -uTime * uSpeed * 1.6));
        float turb = n1 * 0.65 + n2 * 0.35;
        float edgeK = (uKind > 1.5) ? 2.6 : ((uKind > 0.5) ? 2.2 : 1.6);
        float edge = pow(facing, edgeK);
        float I; vec3 col;
        if (uKind < 0.5) {
          float core = exp(-a * 3.0);
          I = uPower * edge * (0.35 + 1.1 * turb) * (0.22 + 0.78 * core) * (1.0 - smoothstep(0.7, 1.0, a));
          float T = clamp(I, 0.0, 1.6);
          col = mix(vec3(0.55, 0.10, 0.03), vec3(1.0, 0.38, 0.08), smoothstep(0.05, 0.45, T));
          col = mix(col, vec3(1.0, 0.78, 0.32), smoothstep(0.40, 0.85, T));
          col = mix(col, vec3(1.0, 0.96, 0.86), smoothstep(0.85, 1.30, T));
        } else if (uKind < 1.5) {
          float core = exp(-a * 2.0);
          float d = pow(max(0.0, cos(a * 6.2831853 * 4.5 - 0.6)), 10.0) * exp(-a * 2.6);
          I = uPower * edge * ((0.16 + 0.5 * turb) * core * 0.85 + d * 1.5) * (1.0 - smoothstep(0.78, 1.0, a));
          col = mix(vec3(0.22, 0.42, 1.0), vec3(0.78, 0.92, 1.0), clamp(I * 1.2, 0.0, 1.0));
        } else {
          // 真空羽流：发散、迅速变暗、尾端淡出，不留可见的截断边
          float core = exp(-a * 3.4);
          float tail = 1.0 - smoothstep(0.5, 0.98, a);
          I = uPower * edge * (0.6 + 0.4 * turb) * core * 0.75 * tail;
          col = mix(vec3(0.30, 0.48, 0.95), vec3(0.95, 0.90, 0.84), clamp(I * 1.4, 0.0, 1.0));
        }
        gl_FragColor = vec4(col * I * uIntensity, 1.0);
      }`,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  return mesh;
}

// ───────────────────────── 烟 / 蒸汽 / 月尘（解析粒子） ─────────────────────────
export function makeSmoke({ count = 600, seed = 7, life = 6, size = 6, drag = 0.9, rise = 0.6, wander = 0.6, colorLit = 0xffb070, colorCool = 0x9a9a9a, additive = false, opacity = 0.5, speed = 20, trail = false } = {}) {
  const r = rng(seed);
  const pos = new Float32Array(count * 3), aSeed = new Float32Array(count * 4), aDir = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    aSeed[i * 4] = r(); aSeed[i * 4 + 1] = r(); aSeed[i * 4 + 2] = r(); aSeed[i * 4 + 3] = r();
    const th = r() * Math.PI * 2, el = (r() - 0.5) * 0.9, sp = 0.35 + r() * 0.65;
    aDir[i * 4] = Math.cos(th) * Math.cos(el) * sp; aDir[i * 4 + 1] = Math.sin(el) * sp * 0.5; aDir[i * 4 + 2] = Math.sin(th) * Math.cos(el) * sp;
    aDir[i * 4 + 3] = r();                               // 出生相位
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(aSeed, 4));
  geo.setAttribute('aDir', new THREE.BufferAttribute(aDir, 4));
  const mat = new THREE.ShaderMaterial({
    uniforms: {
      uT: { value: 0 }, uLife: { value: life }, uSize: { value: size }, uDrag: { value: drag }, uRise: { value: rise },
      uWander: { value: wander }, uScale: { value: 1000 }, uSpeed: { value: speed }, uOpacity: { value: opacity }, uTrail: { value: trail ? 1 : 0 }, uT0: { value: 0 }, uAcc: { value: 2.6 },
      uLit: { value: new THREE.Color(colorLit) }, uCool: { value: new THREE.Color(colorCool) }, uHeat: { value: 2.2 },
    },
    vertexShader: `
      attribute vec4 aSeed; attribute vec4 aDir;
      uniform float uT, uLife, uSize, uDrag, uRise, uWander, uScale, uSpeed, uHeat, uTrail, uT0, uAcc;
      varying float vAlpha; varying float vHeat; varying float vShade;
      void main(){
        float life = uLife * (0.6 + 0.8 * aSeed.x);
        float age = mod(uT - aDir.w * life * 0.35, life);        // 循环出生，位置只由 uT 决定
        float k = (1.0 - exp(-age * uDrag)) / uDrag;
        float birth = uT - age;
        float y0 = uTrail > 0.5 ? uAcc * pow(max(0.0, birth - uT0), 2.0) * 0.5 : 0.0;
        vec3 p = aDir.xyz * (uSpeed * k);
        p.y += y0 - (uTrail > 0.5 ? 3.0 : 0.0);
        p.y += uRise * age * age * 0.5 * (0.5 + aSeed.y);
        p.x += sin(age * 1.3 + aSeed.z * 6.2831853) * uWander * age * 0.4;
        p.z += cos(age * 1.1 + aSeed.w * 6.2831853) * uWander * age * 0.4;
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        float u = age / life;
        gl_PointSize = min(uScale * 0.26, uSize * (0.35 + 1.5 * u) * (0.7 + 0.6 * aSeed.y) * uScale / max(0.001, -mv.z));
        vAlpha = smoothstep(0.0, 0.07, u) * (1.0 - smoothstep(0.45, 1.0, u));
        if (birth < uT0) vAlpha = 0.0;                          // 点火/起飞之前出生的粒子不显示：烟从起爆时刻自然生长，不突然出现
        vHeat = exp(-age * uHeat);
        vShade = 0.75 + 0.5 * aSeed.z;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      precision highp float;
      uniform vec3 uLit, uCool; uniform float uOpacity;
      varying float vAlpha; varying float vHeat; varying float vShade;
      void main(){
        vec2 c = gl_PointCoord - 0.5;
        float d = length(c) * 2.0;
        float a = smoothstep(1.0, 0.15, d) * vAlpha * uOpacity;
        if (a < 0.002) discard;
        vec3 col = mix(uCool, uLit, clamp(vHeat, 0.0, 1.0)) * vShade;
        gl_FragColor = vec4(col, a);
      }`,
    transparent: true, depthWrite: false,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  pts.renderOrder = 4;
  return pts;
}

// ───────────────────────── 星空 ─────────────────────────
export function makeStars({ count = 2500, radius = 900, seed = 11, size = 1.0 } = {}) {
  const r = rng(seed);
  const pos = new Float32Array(count * 3), col = new Float32Array(count * 3), siz = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    const u = r() * 2 - 1, th = r() * Math.PI * 2, s = Math.sqrt(1 - u * u);
    pos[i * 3] = Math.cos(th) * s * radius; pos[i * 3 + 1] = u * radius; pos[i * 3 + 2] = Math.sin(th) * s * radius;
    const b = Math.pow(r(), 2.6) * 1.3 + 0.12, tint = r();
    col[i * 3] = b * (tint < 0.2 ? 1.0 : 0.86); col[i * 3 + 1] = b * 0.92; col[i * 3 + 2] = b * (tint > 0.8 ? 1.0 : 0.9);
    siz[i] = (0.8 + r() * 1.8) * size;
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setAttribute('aSize', new THREE.BufferAttribute(siz, 1));
  const mat = new THREE.ShaderMaterial({
    uniforms: { uScale: { value: 1 }, uOpacity: { value: 1 } },
    vertexShader: `
      attribute float aSize; attribute vec3 color; uniform float uScale; varying vec3 vC;
      void main(){ vC = color; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_PointSize = aSize * uScale; }`,
    fragmentShader: `
      precision highp float; uniform float uOpacity; varying vec3 vC;
      void main(){ vec2 c = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.05, length(c)); gl_FragColor = vec4(vC * a * uOpacity, 1.0); }`,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
  });
  const pts = new THREE.Points(geo, mat);
  pts.frustumCulled = false;
  return pts;
}

// ───────────────────────── 夜空穹顶（发射场） ─────────────────────────
export function makeSkyDome() {
  const geo = new THREE.SphereGeometry(4000, 48, 24);
  const mat = new THREE.ShaderMaterial({
    uniforms: { uZenith: { value: new THREE.Color(0x02040a) }, uHorizon: { value: new THREE.Color(0x0b1730) }, uGlow: { value: 0 }, uGlowCol: { value: new THREE.Color(0xff8a3c) } },
    vertexShader: `varying vec3 vD; void main(){ vD = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `
      precision highp float; uniform vec3 uZenith, uHorizon, uGlowCol; uniform float uGlow; varying vec3 vD;
      void main(){
        float h = clamp(vD.y, -0.2, 1.0);
        vec3 col = mix(uHorizon, uZenith, smoothstep(-0.05, 0.55, h));
        col += uGlowCol * uGlow * exp(-max(h, 0.0) * 11.0) * 0.22;
        gl_FragColor = vec4(col, 1.0);
      }`,
    side: THREE.BackSide, depthWrite: false,
  });
  const m = new THREE.Mesh(geo, mat);
  m.frustumCulled = false;
  m.renderOrder = -10;
  return m;
}

// ───────────────────────── 地球（昼夜、云、晨昏线、海洋高光） ─────────────────────────
export function loadTexture(url, srgb = true) {
  return new Promise((res, rej) => {
    new THREE.TextureLoader().load(url, t => {
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.wrapS = THREE.RepeatWrapping;
      t.anisotropy = 8;
      res(t);
    }, undefined, rej);
  });
}

export function makeEarth({ radius = 6.371, day, spec, clouds, lights }) {
  const group = new THREE.Group();
  const surf = new THREE.Mesh(new THREE.SphereGeometry(radius, 96, 64), new THREE.ShaderMaterial({
    uniforms: {
      uDay: { value: day }, uSpec: { value: spec }, uClouds: { value: clouds }, uNight: { value: lights },
      uSun: { value: new THREE.Vector3(1, 0, 0) }, uCloudShift: { value: 0 }, uGain: { value: 1 }, uCloudLod: { value: 0 }, uCloudMix: { value: 0.9 },
    },
    vertexShader: `
      varying vec2 vUv; varying vec3 vN; varying vec3 vWN; varying vec3 vV;
      void main(){
        vUv = uv; vN = normalize(normalMatrix * normal); vWN = normalize(mat3(modelMatrix) * normal);
        vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      precision highp float;
      uniform sampler2D uDay, uSpec, uClouds, uNight; uniform vec3 uSun; uniform float uCloudShift, uGain, uCloudLod, uCloudMix;
      varying vec2 vUv; varying vec3 vN; varying vec3 vWN; varying vec3 vV;
      void main(){
        vec3 N = normalize(vWN), L = normalize(uSun), V = normalize(vV);
        float ndl = dot(N, L);
        float day = smoothstep(-0.10, 0.22, ndl);
        vec3 dayCol = texture2D(uDay, vUv).rgb;
        float ocean = texture2D(uSpec, vUv).r;
        float cl = texture2D(uClouds, vec2(vUv.x + uCloudShift, vUv.y), uCloudLod).r;      // uCloudLod：近地俯视时把低分辨率云图采样平滑
        float cl2 = texture2D(uClouds, vec2(vUv.x + uCloudShift * 1.6 + 0.37, vUv.y * 1.02), uCloudLod).r;
        cl = clamp(cl * 0.8 + cl2 * 0.35, 0.0, 1.0);
        vec3 H = normalize(L + V);
        float s = pow(max(dot(N, H), 0.0), 70.0) * ocean * (1.0 - cl) * 0.9 * day;
        vec3 surf = mix(dayCol, vec3(0.95, 0.97, 1.0), cl * uCloudMix) * (0.05 + 0.95 * day);
        float tw = exp(-pow(ndl / 0.13, 2.0));                      // 晨昏线暖色带
        surf += vec3(0.95, 0.38, 0.14) * tw * 0.12 * (0.35 + cl);
        vec3 night = texture2D(uNight, vUv).rgb * (1.0 - day) * (1.0 - cl * 0.75) * 1.6;
        float rim = pow(1.0 - max(dot(N, V), 0.0), 2.6);
        vec3 col = surf * 0.74 + s * 0.8 + night * vec3(1.0, 0.82, 0.55) + vec3(0.22, 0.42, 0.95) * rim * day * 0.42;
        gl_FragColor = vec4(col * uGain, 1.0);
      }`,
  }));
  const atmo = new THREE.Mesh(new THREE.SphereGeometry(radius * 1.035, 96, 64), new THREE.ShaderMaterial({
    uniforms: { uSun: { value: new THREE.Vector3(1, 0, 0) }, uPower: { value: 0.95 } },
    vertexShader: `
      varying vec3 vN; varying vec3 vWN; varying vec3 vV;
      void main(){ vN = normalize(normalMatrix * normal); vWN = normalize(mat3(modelMatrix) * normal);
        vec4 mv = modelViewMatrix * vec4(position, 1.0); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `
      precision highp float; uniform vec3 uSun; uniform float uPower;
      varying vec3 vN; varying vec3 vWN; varying vec3 vV;
      void main(){
        float d = -dot(normalize(vN), normalize(vV));              // 背面：外缘 0 → 行星边缘 ~0.26
        float k = clamp(d / 0.27, 0.0, 1.0);
        float glow = pow(k, 2.0);
        float lit = smoothstep(-0.30, 0.30, dot(normalize(vWN), normalize(uSun)));
        vec3 col = mix(vec3(0.16, 0.40, 1.0), vec3(0.72, 0.86, 1.0), pow(k, 5.0));
        gl_FragColor = vec4(col * glow * lit * uPower, 1.0);
      }`,
    side: THREE.BackSide, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  atmo.renderOrder = 3;
  group.add(surf, atmo);
  return { group, surf, atmo };
}

// ───────────────────────── 径向光晕贴图 ─────────────────────────
let _glowTex = null;
export function glowTexture() {
  if (_glowTex) return _glowTex;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d'), gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(255,255,255,0.55)');
  gr.addColorStop(0.6, 'rgba(255,255,255,0.12)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  _glowTex = new THREE.CanvasTexture(c);
  return _glowTex;
}
export function makeGlow(color = 0xffffff, scale = 10, opacity = 1) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture(), color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
  s.scale.set(scale, scale, 1);
  s.renderOrder = 6;
  return s;
}

export { clamp };

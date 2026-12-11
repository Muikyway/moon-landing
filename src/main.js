// src/main.js — 渲染入口：window.render(t) 只依赖 t，任意顺序、任意帧都能复现。
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { DUR, SHOTS } from '../timeline.js';
import { stageSize, loadFonts, clamp } from '../motion.js';
import { buildScenes } from './scenes.js';
import { updateShot } from './shots.js';
import { buildOverlay } from './overlay.js';

const { W, H } = stageSize();
const dpr = window.devicePixelRatio || 1;
const stage = document.getElementById('stage');
stage.style.width = W + 'px'; stage.style.height = H + 'px';
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(dpr); renderer.setSize(W, H, false);
canvas.style.width = W + 'px'; canvas.style.height = H + 'px';
renderer.setClearColor(0x000000, 1);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;

// 字体先加载完，箭体上的 Canvas 文字才会用到它
try { await loadFonts(['500 40px "CN"', '700 100px "CN"']); } catch (e) { console.warn('font load failed, using system font'); }

const pmrem = new THREE.PMREMGenerator(renderer);
const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;

const rt = new THREE.WebGLRenderTarget(Math.round(W * dpr), Math.round(H * dpr), { type: THREE.HalfFloatType, samples: 4 });
const composer = new EffectComposer(renderer, rt);
composer.setPixelRatio(dpr); composer.setSize(W, H);
const cam = new THREE.PerspectiveCamera(36, W / H, 0.5, 9000);
const renderPass = new RenderPass(new THREE.Scene(), cam);
const bloom = new UnrealBloomPass(new THREE.Vector2(W, H), 0.5, 0.6, 0.9);
composer.addPass(renderPass); composer.addPass(bloom); composer.addPass(new OutputPass());

const S = await buildScenes(envTex);
const overlay = buildOverlay(W, H);

window.DUR = DUR;
window.__S = S; window.__cam = cam;                    // 仅供开发期调试脚本读取
window.render = t => {
  t = clamp(t, 0, DUR - 1e-4);
  const shot = SHOTS.find(s => t >= s.t0 && t < s.t1) || SHOTS[SHOTS.length - 1];
  const st = updateShot(shot.id, t, S, cam, Math.round(H * dpr));
  renderPass.scene = st.scene; renderPass.camera = cam;
  bloom.strength = st.bloom[0]; bloom.radius = st.bloom[1]; bloom.threshold = st.bloom[2];
  renderer.toneMappingExposure = st.exposure;
  composer.render();
  overlay.update(t, st, cam);
};
window.render(0);
window.READY = true;

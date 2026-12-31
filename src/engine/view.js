// 描画の土台：レンダラー、光、カメラ、後処理、画質の自動調整
import { store } from '../core/store.js';
import * as THREE from 'three';
import CameraControls from 'camera-controls';
import { EffectComposer, RenderPass, EffectPass, BloomEffect, VignetteEffect, ToneMappingEffect, ToneMappingMode, HueSaturationEffect } from 'postprocessing';
import { TH, params } from '../core/config.js';
import { W } from '../core/state.js';

export const canvas = document.getElementById('c');
export const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance', stencil: false });
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.info.autoReset = false;
export const scene = new THREE.Scene();
scene.background = new THREE.Color(TH.sky);
scene.fog = new THREE.Fog(TH.sky, 62, 120);
scene.matrixWorldAutoUpdate = false; // parts.js がまとめて更新する

const FOV = 35;
export const YAW = 30 * Math.PI / 180; // 広告のように斜めから見下ろす
const ELEV = 55 * Math.PI / 180;
export const camera = new THREE.PerspectiveCamera(FOV, 1, 4, 220);
const CAM_DIR = new THREE.Vector3(Math.sin(YAW) * Math.cos(ELEV), Math.sin(ELEV), Math.cos(YAW) * Math.cos(ELEV));
export const camTarget = new THREE.Vector3();
let camDist = 50;

// ---- 光 ----
export const hemi = new THREE.HemisphereLight(TH.hemiSky, TH.hemiGround, 1.5);
export const sun = new THREE.DirectionalLight(TH.sun, 2.15);
const SUN_DIR = new THREE.Vector3(-9, 15, 5).normalize();
sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.04; sun.shadow.radius = 2.5; sun.shadow.intensity = 0.72;
export const stoveLight = new THREE.PointLight(0xff8a35, 12, 17, 1.3);
stoveLight.position.set(0, 4.4, 0);
scene.add(hemi, sun, sun.target, stoveLight);

// ---- 後処理 ----
let composer = null, bloom = null, vignette = null;
function makeComposer(msaa) {
  composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType, multisampling: msaa });
  composer.addPass(new RenderPass(scene, camera));
  bloom = new BloomEffect({ mipmapBlur: true, luminanceThreshold: 1.15, luminanceSmoothing: 0.25, intensity: 0.9, radius: 0.62, levels: 5 });
  vignette = new VignetteEffect({ offset: 0.32, darkness: 0.42 });
  composer.addPass(new EffectPass(camera, bloom, new HueSaturationEffect({ saturation: 0.08 }), vignette, new ToneMappingEffect({ mode: ToneMappingMode.NEUTRAL })));
}

// ---- 画質：high（影・光のにじみ・滑らかな輪郭）／ mid（少し軽く）／ low（影と後処理なし） ----
const LEVELS = {
  high: { dpr: 2, msaa: 4, post: true, shadow: 2048 },
  mid: { dpr: 1.5, msaa: 2, post: true, shadow: 1024 },
  low: { dpr: 1.25, msaa: 0, post: false, shadow: 0 },
};
const ORDER = ['high', 'mid', 'low'];
export const quality = { mode: params.get('q') || store.getItem('shirokuma-quality') || 'auto', level: null, onChange: null };
if (quality.mode !== 'auto' && !LEVELS[quality.mode]) quality.mode = 'auto';
function applyLevel(lv) {
  if (quality.level === lv) return;
  quality.level = lv;
  const q = LEVELS[lv];
  if (composer) { composer.dispose(); composer = null; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.dpr));
  renderer.shadowMap.enabled = sun.castShadow = q.shadow > 0;
  if (q.shadow) {
    sun.shadow.mapSize.set(q.shadow, q.shadow);
    if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; }
  }
  renderer.toneMapping = q.post ? THREE.NoToneMapping : THREE.NeutralToneMapping;
  if (q.post) makeComposer(q.msaa);
  scene.traverse(o => { if (o.material) for (const m of [].concat(o.material)) m.needsUpdate = true; });
  resize();
  quality.onChange && quality.onChange(lv);
}
export function setQuality(mode) {
  quality.mode = mode;
  try { store.setItem('shirokuma-quality', mode); } catch (e) { /* 続行 */ }
  resetProbe();
  applyLevel(mode === 'auto' ? 'high' : mode);
}
// 自動：遅い状態が続いたら1段下げる。省電力モードの30fps固定（間隔がそろっている）では下げない
let probe = [], probeWait = 2;
function resetProbe() { probe = []; probeWait = 2; }
export function probeFrame(ms) {
  if (quality.mode !== 'auto' || quality.level === 'low' || document.hidden) return;
  if (probeWait > 0) { probeWait -= ms / 1000; return; }
  if (ms > 400) return;
  probe.push(ms);
  if (probe.length < 120) return;
  const s = probe.slice().sort((a, b) => a - b), med = s[60], capped = med > 31 && med < 35.5 && s[108] - s[12] < 4;
  if (med > 21 && !capped) applyLevel(ORDER[ORDER.indexOf(quality.level) + 1]);
  resetProbe();
}

// ---- 画面の大きさ ----
export function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  if (composer) composer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  const t = Math.tan(FOV / 2 * Math.PI / 180);
  camDist = Math.min(Math.max(7.2 / (t * camera.aspect), 11 / t), 76);
  // 影が届く範囲を、見えている地面に合わせる
  const half = Math.min(34, Math.max(14, camDist * t * Math.max(1, camera.aspect) * 1.25));
  Object.assign(sun.shadow.camera, { left: -half, right: half, top: half, bottom: -half, near: 1, far: 90 });
  sun.shadow.camera.updateProjectionMatrix();
}
window.addEventListener('resize', resize);

// ---- カメラ（camera-controls で滑らかに追う） ----
CameraControls.install({ THREE });
export const controls = new CameraControls(camera);
controls.smoothTime = 0.16;
controls.minDistance = 5; controls.maxDistance = 120;
const look = new THREE.Vector3(), eye = new THREE.Vector3(), want = new THREE.Vector3();
let zoom = 1;
export function followCamera(pos, vel, dt, snap = false, zoomTo = 1) {
  zoom += (zoomTo - zoom) * Math.min(1, dt * 1.5);
  // 進む方向を少し先まで見せる
  look.lerp(want.set(vel.x * 0.22, 0, vel.z * 0.22), Math.min(1, dt * 2.5));
  want.copy(pos).add(look);
  eye.copy(want).addScaledVector(CAM_DIR, camDist * zoom);
  controls.setLookAt(eye.x, eye.y, eye.z, want.x, 0.5, want.z, !snap);
  controls.update(snap ? 0.001 : dt);
  controls.getTarget(camTarget); camTarget.y = 0;
  if (W.shake > 0) {
    W.shake = Math.max(0, W.shake - dt);
    const a = W.shake * W.shake * 2.2 + W.shake * 0.5;
    camera.position.x += Math.sin(W.clock * 91) * a; camera.position.y += Math.sin(W.clock * 77 + 1) * a;
  }
  // 影の範囲も一緒に動かす（ちらつかないよう格子に合わせる）
  const g = 0.5, sx = Math.round(camTarget.x / g) * g, sz = Math.round(camTarget.z / g) * g;
  sun.target.position.set(sx, 0, sz);
  sun.position.set(sx, 0, sz).addScaledVector(SUN_DIR, 45);
}

// ---- 夜の色 ----
const skyDay = new THREE.Color(TH.sky), skyNight = new THREE.Color(TH.skyNight);
const sunDay = new THREE.Color(TH.sun), moon = new THREE.Color(0x86aaff);
const hemiDay = new THREE.Color(TH.hemiSky), hemiNight = new THREE.Color(0x7c97dc);
export function applyNight(k, flick) {
  hemi.intensity = 1.5 - 0.85 * k; hemi.color.copy(hemiDay).lerp(hemiNight, k);
  sun.intensity = 2.15 - 1.5 * k; sun.color.copy(sunDay).lerp(moon, k);
  scene.background.copy(skyDay).lerp(skyNight, k); scene.fog.color.copy(scene.background);
  stoveLight.intensity = (12 + 60 * k) * flick; stoveLight.distance = 17 + 9 * k;
  if (vignette) vignette.darkness = 0.42 + 0.22 * k;
  if (bloom) bloom.intensity = 0.9 + 0.5 * k;
}

export function draw(dt) {
  renderer.info.reset();
  if (composer) composer.render(dt); else renderer.render(scene, camera);
}
applyLevel(quality.mode === 'auto' ? 'high' : quality.mode);

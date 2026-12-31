// 演出：ポンと出る、破片、けむり、輪、紙吹雪、足あと
import { JUNGLE } from '../core/config.js';
import { inZone } from '../core/state.js';
import { scene } from '../engine/view.js';
import { Part } from '../engine/parts.js';
import { ground } from '../engine/ground.js';
import * as THREE from 'three';
const pops = [];
export function pop(obj, dur = 0.45) { const i = pops.findIndex(p => p.obj === obj); if (i >= 0) pops.splice(i, 1); obj.scale.setScalar(0.01); pops.push({ obj, t: 0, dur }); }
export function updatePops(dt) {
  for (let i = pops.length - 1; i >= 0; i--) {
    const p = pops[i]; p.t += dt;
    const k = Math.min(1, p.t / p.dur), e = 1 + 2.4 * Math.pow(k - 1, 3) + 1.4 * Math.pow(k - 1, 2);
    p.obj.scale.setScalar(Math.max(0.01, e));
    if (k >= 1) { p.obj.scale.setScalar(1); pops.splice(i, 1); }
  }
}
// 使い回す小さな部品
const bitGeo = new THREE.IcosahedronGeometry(0.1, 0), puffGeo = new THREE.IcosahedronGeometry(0.5, 1), confGeo = new THREE.PlaneGeometry(0.2, 0.13);
const free = { bit: [], puff: [], conf: [] }, parts = [];
const take = (k) => { const m = free[k].pop() || (k === 'bit' ? new Part(bitGeo) : k === 'puff' ? new Part(puffGeo) : new Part(confGeo, 'flat')); scene.add(m); return m; };
export function burst(x, y, z, n, color = 0xff5a5f) {
  for (let i = 0; i < n && parts.length < 260; i++) {
    const m = take('bit').setTint(color), a = Math.random() * Math.PI * 2, sp = 2 + Math.random() * 3.4, s = 0.6 + Math.random() * 0.9;
    m.position.set(x, y, z);
    parts.push({ m, k: 'bit', vx: Math.cos(a) * sp, vy: 3 + Math.random() * 3.5, vz: Math.sin(a) * sp, t: 0, life: 0.5, s });
  }
}
export function puff(x, z, size = 1, n = 7, color = JUNGLE ? 0xe8d9b8 : 0xffffff, y = 0.35) {
  for (let i = 0; i < n && parts.length < 300; i++) {
    const m = take('puff').setTint(color), a = i / n * Math.PI * 2 + Math.random();
    m.position.set(x + Math.cos(a) * 0.4 * size, y * size, z + Math.sin(a) * 0.4 * size); m.rotation.y = a;
    parts.push({ m, k: 'puff', vx: Math.cos(a) * 2.3 * size, vy: 0.9, vz: Math.sin(a) * 2.3 * size, t: 0, life: 0.5 + Math.random() * 0.2, s: size * (0.6 + Math.random() * 0.5) });
  }
}
// 煙突や焼き台から上る煙
export function smoke(x, y, z, s = 0.5, color = 0xe6ebf2) {
  const m = take('puff').setTint(color); m.position.set(x, y, z);
  parts.push({ m, k: 'smoke', vx: 0.5 + Math.random() * 0.3, vy: 1.3, vz: -0.2, t: 0, life: 1.9, s });
}
export function confetti(x, z) {
  const colors = [0xff5a5a, 0xffd54a, 0x4cc25a, 0x4aa8ff, 0xff8a2a];
  for (let i = 0; i < 26; i++) {
    const m = take('conf').setTint(colors[i % 5]), a = Math.random() * Math.PI * 2, s = 1 + Math.random() * 2.5;
    m.position.set(x, 0.5, z);
    parts.push({ m, k: 'conf', vx: Math.cos(a) * s, vy: 6 + Math.random() * 4, vz: Math.sin(a) * s, t: 0, life: 1.4, s: 1 });
  }
}
export function updateParts(dt) {
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i]; p.t += dt;
    const k = p.t / p.life, q = p.m.position;
    if (k >= 1) { scene.remove(p.m); free[p.k === 'smoke' ? 'puff' : p.k].push(p.m); parts[i] = parts[parts.length - 1]; parts.pop(); continue; }
    if (p.k === 'bit') { p.vy -= 20 * dt; p.m.scale.setScalar(p.s * (1 - k * 0.8)); p.m.rotation.x += dt * 9; }
    else if (p.k === 'puff') { p.vx *= 1 - dt * 4; p.vz *= 1 - dt * 4; p.m.scale.setScalar(p.s * Math.sin(Math.min(1, 0.25 + k * 0.75) * Math.PI) * 1.25); }
    else if (p.k === 'smoke') p.m.scale.setScalar(p.s * (0.35 + k * 1.1) * Math.min(1, (1 - k) * 2.2));
    else { p.vy -= 12 * dt; p.vx *= 0.98; p.vz *= 0.98; p.m.scale.setScalar(1); p.m.rotation.x += dt * 8; p.m.rotation.y += dt * 6; }
    q.x += p.vx * dt; q.y = Math.max(0.05, q.y + p.vy * dt); q.z += p.vz * dt;
  }
}
// 衝撃波の輪
const shockGeo = new THREE.RingGeometry(0.82, 1.0, 40).rotateX(-Math.PI / 2), shocks = [];
export function shockwave(x, z, r, color = 0xffd54a) {
  const m = new THREE.Mesh(shockGeo, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(1.6), transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide }));
  m.position.set(x, 0.15, z); m.renderOrder = 6; scene.add(m); shocks.push({ m, t: 0, r });
}
export function updateShocks(dt) {
  for (let i = shocks.length - 1; i >= 0; i--) {
    const s = shocks[i]; s.t += dt; const k = s.t / 0.4;
    s.m.scale.setScalar(0.3 + (1 - (1 - k) * (1 - k)) * s.r); s.m.material.opacity = Math.max(0, 0.9 * (1 - k));
    if (k >= 1) { scene.remove(s.m); s.m.material.dispose(); shocks.splice(i, 1); }
  }
}
// 雪の上の足あと（古いものから使い回し、だんだん小さくなって消える）
const printGeo = new THREE.CircleGeometry(0.11, 10).rotateX(-Math.PI / 2).scale(1, 1, 1.6), prints = [];
let pi = 0;
export function footprint(x, z, rot, s = 1) {
  if (inZone(x, z, 0.8) && ground.baseTo) return;
  let p = prints[pi]; if (!p) { p = prints[pi] = { m: new Part(printGeo, 'print'), t: 0, s: 1 }; scene.add(p.m); }
  pi = (pi + 1) % 150;
  p.m.visible = true; p.m.position.set(x, 0.03, z); p.m.rotation.y = rot; p.t = 0; p.s = s; p.m.scale.setScalar(s);
}
export function updatePrints(dt) { for (const p of prints) if (p.m.visible) { p.t += dt; if (p.t > 9) p.m.visible = false; else if (p.t > 6) p.m.scale.setScalar(p.s * (9 - p.t) / 3); } }

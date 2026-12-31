// 人と道具の形
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { Part, build, model, part, blob } from '../engine/parts.js';

export const rbox = (w, h, d, r = 0.08, seg = 2) => Math.min(w, h, d) < 0.1 ? new THREE.BoxGeometry(w, h, d) : new RoundedBoxGeometry(w, h, d, w * h * d < 0.12 ? 1 : seg, r);
export const ball = (r, a = 12, b = 9) => new THREE.SphereGeometry(r, a, b);
export const cyl = (a, b, h, n = 12) => new THREE.CylinderGeometry(a, b, h, n);
export const ring = (r, t, n = 12) => new THREE.TorusGeometry(r, t, 5, n).rotateX(Math.PI / 2);
const FUR = 0xfff3e2, SKIN = 0xf6c9a4, BOOT = 0x5a3b2a;
const dark = (c, k = 0.72) => new THREE.Color(c).multiplyScalar(k).getHex();

function bodyGeo(coat, hat, pom, pack) {
  return build([
    [cyl(0.23, 0.36, 0.6, 14), coat, [0, 0.72, 0]],
    [ring(0.345, 0.065), FUR, [0, 0.45, 0]],
    [ring(0.3, 0.035), dark(coat, 0.5), [0, 0.68, 0]],
    [rbox(0.1, 0.09, 0.05, 0.02), 0xffd35a, [0, 0.68, 0.31]],
    [ring(0.2, 0.075), FUR, [0, 1.02, 0]],
    [ball(0.27, 12, 9), SKIN, [0, 1.26, 0.01]],
    [ball(0.045, 6, 4), 0xefad86, [0, 1.23, 0.275]],
    [ball(0.034, 5, 4), 0x2b2430, [0.1, 1.29, 0.243]], [ball(0.034, 5, 4), 0x2b2430, [-0.1, 1.29, 0.243]],
    [ball(0.05, 5, 4), 0xf59a86, [0.165, 1.21, 0.2], [0, 0, 0], [1, 0.7, 0.4]], [ball(0.05, 5, 4), 0xf59a86, [-0.165, 1.21, 0.2], [0, 0, 0], [1, 0.7, 0.4]],
    [new THREE.SphereGeometry(0.29, 12, 5, 0, 7, 0, Math.PI / 2), hat, [0, 1.33, -0.02], [-0.12, 0, 0], [1, 1.05, 1]],
    [ring(0.265, 0.07), FUR, [0, 1.36, -0.015], [-0.12, 0, 0]],
    [ball(0.1, 9, 7), pom, [0, 1.68, -0.06]],
    ...(pack ? [[rbox(0.62, 0.07, 0.42, 0.03), 0x9a6a3c, [0, 0.6, -0.5]], [rbox(0.06, 0.55, 0.05, 0.02), 0x7a5230, [0.2, 0.84, -0.3]], [rbox(0.06, 0.55, 0.05, 0.02), 0x7a5230, [-0.2, 0.84, -0.3]]] : []),
  ], [0.35, 1.0, 0.72]);
}
const legGeo = () => build([[cyl(0.09, 0.1, 0.26, 9), 0x454b5e, [0, -0.12, 0]], [rbox(0.19, 0.17, 0.3, 0.06), BOOT, [0, -0.33, 0.04]], [ring(0.1, 0.035, 10), FUR, [0, -0.23, 0]]], [-0.45, 0, 0.75]);
const armGeo = (coat) => build([[new THREE.CapsuleGeometry(0.085, 0.26, 3, 9), coat, [0, -0.17, 0]], [ring(0.085, 0.032, 10), FUR, [0, -0.33, 0]], [ball(0.095, 9, 7), dark(coat, 0.55), [0, -0.41, 0]]], [-0.45, 0, 0.8]);

export function makePerson(coat, hatColor, pomColor = 0xffffff, pack = false) {
  const g = new THREE.Group(), key = `${coat}/${hatColor}/${pomColor}/${pack}`;
  const lL = part('leg', legGeo, 0.13, 0.44, 0), lR = part('leg', legGeo, -0.13, 0.44, 0);
  const body = part('body' + key, () => bodyGeo(coat, hatColor, pomColor, pack));
  const aL = part('arm' + coat, () => armGeo(coat), 0.34, 0.96, 0), aR = part('arm' + coat, () => armGeo(coat), -0.34, 0.96, 0);
  aL.rotation.z = 0.22; aR.rotation.z = -0.22;
  g.add(lL, lR, body, aL, aR, blob(0.45));
  return { g, lL, lR, aL, aR, body, phase: Math.random() * 6, swing: 0 };
}
export function animPerson(p, speed, dt) {
  p.phase += dt * (4 + speed * 2.2);
  const run = speed > 0.2, s = run ? Math.sin(p.phase) * 0.75 : 0;
  p.lL.rotation.x = s; p.lR.rotation.x = -s;
  p.aL.rotation.x = -s * 0.8;
  // 歩くと弾み、少し前に傾く。止まると息をする
  p.body.position.y = run ? Math.abs(Math.cos(p.phase)) * 0.06 : Math.sin(p.phase * 0.5) * 0.008;
  p.body.rotation.x += ((run ? Math.min(0.16, speed * 0.025) : 0) - p.body.rotation.x) * Math.min(1, dt * 10);
  p.body.rotation.z = run ? Math.sin(p.phase) * 0.05 : 0;
  if (p.swing > 0) {
    p.swing = Math.max(0, p.swing - dt);
    if (p.sweep) {
      // 振りかぶる → 一気に横へ振り抜く → 振り切って戻す
      const D = p.swingDur || 0.22, k = 1 - p.swing / D;
      p.aR.rotation.order = 'YXZ';
      let show = false;
      if (k < 0.35) { const e = k / 0.35, ee = e * (2 - e); p.aR.rotation.x = -0.3 - ee * 2.2; p.aR.rotation.y = ee * 1.9; p.body.rotation.y = -ee * 0.35; }
      else if (k < 0.6) { const e = (k - 0.35) / 0.25, ee = e * e; p.aR.rotation.x = -2.5 + ee * 1.05; p.aR.rotation.y = 1.9 - ee * 3.6; p.body.rotation.y = -0.35 + ee * 0.8; show = true; }
      else { const e = (k - 0.6) / 0.4, ee = e * e * (3 - 2 * e); p.aR.rotation.x = -1.45 + ee * 1.3; p.aR.rotation.y = -1.7 + ee * 1.7; p.body.rotation.y = 0.45 * (1 - ee); show = e < 0.35; }
      if (p.trail) {
        p.trail.mesh.visible = show;
        p.trail.mesh.material.opacity = k < 0.6 ? 0.75 : 0.75 * (1 - (k - 0.6) / 0.14);
        p.trail.holder.rotation.y = p.aR.rotation.y - Math.PI / 2;
      }
    } else p.aR.rotation.x = -2.4 * Math.sin(p.swing / 0.22 * Math.PI);
  } else {
    p.aR.rotation.x = s * 0.8; p.aR.rotation.y = 0; p.body.rotation.y = 0;
    if (p.trail) p.trail.mesh.visible = false;
  }
}
const trailGeo = (() => {
  const g = new THREE.RingGeometry(0.75, 1.85, 24, 1, 0, 2.0).rotateX(-Math.PI / 2), n = g.attributes.position.count, c = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) { const x = g.attributes.position.getX(i), z = g.attributes.position.getZ(i), r = Math.hypot(x, z); c.set([1, 1, 1, r > 1.3 ? 1 : 0], i * 4); }
  g.setAttribute('color', new THREE.BufferAttribute(c, 4)); return g;
})();
export function addTrail(p) {
  const m = new THREE.Mesh(trailGeo, new THREE.MeshBasicMaterial({ color: 0xeaf6ff, vertexColors: true, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
  m.visible = false; m.renderOrder = 6;
  const holder = new THREE.Group(); holder.position.y = 0.95; holder.add(m); p.g.add(holder);
  p.trail = { mesh: m, holder }; p.sweep = true;
}
export function faceTo(obj, dx, dz, dt, rate = 14) {
  if (Math.abs(dx) + Math.abs(dz) < 1e-4) return;
  let d = Math.atan2(dx, dz) - obj.rotation.y;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  obj.rotation.y += d * Math.min(1, dt * rate);
}
// 目標へ歩く。残り距離を返す
export function walkTo(obj, tx, tz, speed, dt, stopAt = 0.05) {
  const dx = tx - obj.position.x, dz = tz - obj.position.z, d = Math.hypot(dx, dz);
  if (d <= stopAt) return d;
  const step = Math.min(d - stopAt, speed * dt);
  obj.position.x += dx / d * step; obj.position.z += dz / d * step;
  faceTo(obj, dx, dz, dt);
  return d - step;
}
// 斧：木の柄、革の握り、鉄の頭
function axeGeo() {
  const sh = new THREE.Shape();
  sh.moveTo(0, -0.08); sh.lineTo(0.1, -0.07); sh.quadraticCurveTo(0.22, -0.12, 0.3, -0.25); sh.quadraticCurveTo(0.42, -0.02, 0.32, 0.19); sh.quadraticCurveTo(0.2, 0.08, 0.08, 0.085); sh.lineTo(0, 0.085);
  const blade = new THREE.ExtrudeGeometry(sh, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.014, bevelSize: 0.014, bevelSegments: 1, curveSegments: 5 }).translate(0, 0, -0.025);
  const edge = new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(0.3, -0.25, 0), new THREE.Vector3(0.42, -0.02, 0), new THREE.Vector3(0.32, 0.19, 0)), 8, 0.022, 4);
  const R = [Math.PI / 2, 0, Math.PI / 2];
  return build([[cyl(0.034, 0.046, 1.0, 8), 0x9a6433, [0, -0.78, 0]], [cyl(0.052, 0.052, 0.2, 8), 0x8c2f2a, [0, -0.38, 0]], [blade, 0x8d99a8, [0, -1.18, 0], R], [edge, 0xffffff, [0, -1.18, 0], R, 1, 1.15], [rbox(0.12, 0.13, 0.1, 0.02), 0x59626e, [0, -1.18, 0]]]);
}
export const makeAxe = () => part('axe', axeGeo);
export const makeGun = () => part('gun', () => build([
  [rbox(0.1, 0.12, 0.62, 0.03), 0x3a414c, [0, -0.42, 0.28]], [cyl(0.045, 0.055, 0.35, 8), 0x59626e, [0, -0.4, 0.68], [Math.PI / 2, 0, 0]], [rbox(0.09, 0.22, 0.13, 0.03), 0x8a5a33, [0, -0.5, -0.02]], [rbox(0.1, 0.05, 0.2, 0.02), 0xffc34a, [0, -0.33, 0.25]]]));

// ---------------- 見張り台 ----------------
import { scene } from '../engine/view.js';
import { Part, blob } from '../engine/parts.js';
import { solidBox } from '../engine/physics.js';
import { sfx } from '../engine/audio.js';
import { faceTo, makeGun, makePerson } from '../art/people.js';
import { makeTowerModel } from '../art/things.js';
import { tmpV } from './items.js';
import { pop } from './fx.js';
import { sk } from './village.js';
import { bears, hitBear } from './enemies.js';
import * as THREE from 'three';
export const towers = [];
export function addTower(x, z, instant) {
  if (towers.some(t => t.x === x && t.z === z)) return;
  const g = new THREE.Group();
  const model = makeTowerModel(); g.add(model);
  solidBox(x, z, 0.75, 0.75, 3);
  const guard = makePerson(0x2f6fb5, 0x1f4f8a);
  guard.g.position.y = 2.7;
  const gun = makeGun(); guard.aR.add(gun); guard.aR.rotation.x = -1.4;
  g.add(guard.g);
  g.add(blob(1.3));
  g.position.set(x, 0, z);
  scene.add(g);
  if (!instant) pop(g);
  towers.push({ x, z, g, model, guard, cd: 0 });
}
export function updateTowers(dt) {
  for (const t of towers) {
    t.cd -= dt;
    let best = null, bd = 7.5;
    for (const b of bears) if (b.alive) {
      const d = Math.hypot(b.g.position.x - t.x, b.g.position.z - t.z);
      if (d < bd) { bd = d; best = b; }
    }
    if (best) {
      faceTo(t.guard.g, best.g.position.x - t.x, best.g.position.z - t.z, dt, 10);
      if (t.cd <= 0) {
        t.cd = 0.8;
        shoot(new THREE.Vector3(t.x, 3.6, t.z), best, 1 + sk('tower'));
      }
    }
  }
}
// 弾（黄色い球）
const bulletGeo = new THREE.SphereGeometry(0.1, 8, 6);
const BULLET = new THREE.Color(0xffd23a).multiplyScalar(3.5);
const bullets = [];
export function shoot(from, bear, dmg, byPlayer = false) {
  const m = new Part(bulletGeo, 'flat'); m.tint = BULLET;
  m.position.copy(from); scene.add(m);
  m.lookAt(bear.g.position.x, 1, bear.g.position.z); m.scale.set(1, 1, 3.4);
  bullets.push({ m, from: from.clone(), bear, t: 0, dmg, byPlayer });
  sfx('shot');
}
export function updateBullets(dt) {
  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i]; b.t += dt;
    const k = Math.min(1, b.t / 0.12);
    tmpV.set(b.bear.g.position.x, 1, b.bear.g.position.z);
    b.m.position.lerpVectors(b.from, tmpV, k);
    if (k >= 1) {
      scene.remove(b.m); bullets.splice(i, 1);
      hitBear(b.bear, b.dmg, b.from.x, b.from.z, b.byPlayer);
    }
  }
}


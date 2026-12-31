// 物理（Rapier）：落ちる荷物、倒れた敵、プレイヤーと建物の当たり
import RAPIER from '@dimforge/rapier3d-compat';
export async function initPhysics() {
  await RAPIER.init();
  world = new RAPIER.World({ x: 0, y: -24, z: 0 });
  world.timestep = 1 / 60;
  world.createCollider(RAPIER.ColliderDesc.cuboid(200, 1, 200).setTranslation(0, -1, 0).setFriction(0.9).setRestitution(0.25).setCollisionGroups(G_STATIC));
  mover = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(0, 0.7, 3));
  world.createCollider(RAPIER.ColliderDesc.capsule(0.35, 0.34).setCollisionGroups(G_MOVER), mover);
}
let world = null, mover = null;
// 種類分け（上16ビット＝自分、下16ビット＝当たる相手）
const g = (me, hit) => (me << 16) | hit;
const G_STATIC = g(1, 0xffff), G_ITEM = g(2, 1 | 2 | 4), G_MOVER = g(4, 2 | 8), G_CORPSE = g(8, 1 | 4);
const live = new Set();
export function physicsCount() { return live.size; }

// 箱として落とす。obj の位置と向きが物理に従って動く
export function dropBox(obj, hx, hy, hz, vel, spin, { corpse = false, bounce = 0.3, lift = 0 } = {}) {
  const p = obj.position, q = obj.quaternion;
  const b = world.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(p.x, p.y + lift, p.z).setRotation({ x: q.x, y: q.y, z: q.z, w: q.w })
    .setLinvel(vel.x, vel.y, vel.z).setAngvel(spin).setLinearDamping(0.25).setAngularDamping(0.8));
  const r = Math.min(hx, hy, hz) * 0.3;
  world.createCollider(RAPIER.ColliderDesc.roundCuboid(hx - r, hy - r, hz - r, r).setDensity(corpse ? 0.6 : 1).setFriction(0.8).setRestitution(bounce).setCollisionGroups(corpse ? G_CORPSE : G_ITEM), b);
  const h = { b, obj, lift, still: 0 };
  live.add(h);
  return h;
}
export function endBody(h) { if (live.delete(h)) world.removeRigidBody(h.b); }

// 建物の当たり（円柱か箱）
const solids = [];
export function solidCylinder(x, z, r, h = 3) {
  const c = world.createCollider(RAPIER.ColliderDesc.cylinder(h / 2, r).setTranslation(x, h / 2, z).setCollisionGroups(G_STATIC));
  solids.push(c); return c;
}
export function solidBox(x, z, hx, hz, h = 1) {
  const c = world.createCollider(RAPIER.ColliderDesc.cuboid(hx, h / 2, hz).setTranslation(x, h / 2, z).setCollisionGroups(G_STATIC));
  solids.push(c); return c;
}
export function removeSolid(c) { const i = solids.indexOf(c); if (i >= 0) { solids.splice(i, 1); world.removeCollider(c, false); } }
// 人（半径 r）が建物にめり込んでいたら、いちばん近い外側へ押し出す
export function pushOut(pos, r) {
  for (const c of solids) {
    const hit = c.projectPoint({ x: pos.x, y: 0.5, z: pos.z }, false);
    if (!hit) continue;
    let dx = pos.x - hit.point.x, dz = pos.z - hit.point.z;
    const d = Math.hypot(dx, dz);
    if (hit.isInside) { if (d < 1e-5) { pos.z += r; continue; } pos.x = hit.point.x - dx / d * r; pos.z = hit.point.z - dz / d * r; }
    else if (d < r && d > 1e-5) { pos.x = hit.point.x + dx / d * r; pos.z = hit.point.z + dz / d * r; }
  }
}
let acc = 0;
export function stepPhysics(dt, playerPos) {
  mover.setNextKinematicTranslation({ x: playerPos.x, y: 0.7, z: playerPos.z });
  acc = Math.min(acc + dt, 0.05);
  while (acc >= 1 / 60) { acc -= 1 / 60; world.step(); }
  for (const h of live) {
    const t = h.b.translation(), q = h.b.rotation(), v = h.b.linvel();
    h.obj.position.set(t.x - 2 * (q.x * q.y - q.w * q.z) * h.lift, t.y - (1 - 2 * (q.x * q.x + q.z * q.z)) * h.lift, t.z - 2 * (q.y * q.z + q.w * q.x) * h.lift); h.obj.quaternion.set(q.x, q.y, q.z, q.w);
    h.still = h.b.isSleeping() || Math.abs(v.x) + Math.abs(v.y) + Math.abs(v.z) < 0.35 ? h.still + dt : 0;
  }
}

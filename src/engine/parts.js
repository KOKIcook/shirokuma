// たくさんの物を軽く描く仕組み。
// ゲーム側は Part（形＋位置＋色）を木構造で置くだけ。毎フレーム、同じ形をまとめて1回で描く。
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { scene, camera } from './view.js';

const rim = { value: new THREE.Color(0.2, 0.26, 0.34) };
export const rimColor = rim.value;
function rimMaterial() {
  const m = new THREE.MeshLambertMaterial({ vertexColors: true });
  // 輪郭をふんわり明るくして、形を読み取りやすくする
  m.onBeforeCompile = (s) => {
    s.uniforms.uRim = rim;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uRim;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nfloat rimK = 1.0 - saturate(dot(normalize(vViewPosition), normal)); totalEmissiveRadiance += uRim * rimK * rimK * rimK * (0.35 + diffuseColor.rgb);');
  };
  return m;
}
const KINDS = {
  lit: { mat: rimMaterial(), shadow: true },
  shiny: { mat: new THREE.MeshPhongMaterial({ vertexColors: true, shininess: 80, specular: 0xffffff, flatShading: true }), shadow: true },
  flat: { mat: new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), shadow: false },
  dangerRing: { mat: new THREE.MeshBasicMaterial({ color: 0xff2d2d, transparent: true, opacity: 0.85, depthWrite: false, depthTest: false }), shadow: false, order: 5 },
  danger: { mat: new THREE.MeshBasicMaterial({ color: 0xff3a3a, transparent: true, opacity: 0.32, depthWrite: false }), shadow: false, order: 4 },
  print: { mat: new THREE.MeshBasicMaterial({ color: 0x7f9cc4, transparent: true, opacity: 0.34, depthWrite: false }), shadow: false, order: 1 },
  blob: { mat: new THREE.MeshBasicMaterial({ color: 0x1b2a3a, transparent: true, opacity: 0.17, depthWrite: false }), shadow: false, order: 2 },
};
const WHITE = new THREE.Color(1, 1, 1);
const pools = [];
class Pool {
  constructor(geo, kind) {
    if (!geo.attributes.color) geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 3).fill(1), 3));
    if (!geo.boundingSphere) geo.computeBoundingSphere();
    this.geo = geo; this.kind = kind; this.k = KINDS[kind]; this.n = 0; this.cap = 0; this.mesh = null;
    pools.push(this);
  }
  grow() {
    const cap = this.cap ? this.cap * 2 : 8, old = this.mesh;
    const m = new THREE.InstancedMesh(this.geo, this.k.mat, cap);
    m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3), 3);
    m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.instanceColor.setUsage(THREE.DynamicDrawUsage);
    m.frustumCulled = false; m.matrixAutoUpdate = false;
    m.castShadow = m.receiveShadow = this.k.shadow; m.renderOrder = this.k.order || 0;
    m.userData.pool = this;
    if (old) { m.instanceMatrix.array.set(old.instanceMatrix.array); m.instanceColor.array.set(old.instanceColor.array); scene.remove(old); old.dispose(); }
    scene.add(m); this.mesh = m; this.cap = cap;
  }
  push(mw, c) {
    if (this.n >= this.cap) this.grow();
    mw.toArray(this.mesh.instanceMatrix.array, this.n * 16);
    c.toArray(this.mesh.instanceColor.array, this.n * 3);
    this.n++;
  }
}
export class Part extends THREE.Object3D {
  constructor(geo, kind = 'lit') {
    super();
    this.isPart = true; this.geo = geo; this.tint = WHITE;
    const ps = geo.userData.pools || (geo.userData.pools = {});
    this.pool = ps[kind] || (ps[kind] = new Pool(geo, kind));
  }
  setTint(c) { if (this.tint === WHITE) this.tint = new THREE.Color(); this.tint.set(c); return this; }
}
export const blobsOn = { value: false };
const fr = new THREE.Frustum(), pm = new THREE.Matrix4(), sph = new THREE.Sphere();
function walk(o) {
  if (!o.visible) return;
  if (o.isPart && (o.pool.kind !== 'blob' || blobsOn.value)) {
    const e = o.matrixWorld.elements, r = o.geo.boundingSphere.radius;
    const s = Math.sqrt(Math.max(e[0] * e[0] + e[1] * e[1] + e[2] * e[2], e[4] * e[4] + e[5] * e[5] + e[6] * e[6], e[8] * e[8] + e[9] * e[9] + e[10] * e[10]));
    sph.center.set(e[12], e[13], e[14]); sph.radius = r * s + o.geo.boundingSphere.center.length() * s + 2.5; // 画面の外から伸びる影の分を足す
    if (fr.intersectsSphere(sph)) o.pool.push(o.matrixWorld, o.tint);
  }
  const ch = o.children;
  for (let i = 0; i < ch.length; i++) walk(ch[i]);
}
// 描く直前に1回呼ぶ
export function flushParts() {
  camera.updateMatrixWorld();
  scene.updateMatrixWorld();
  fr.setFromProjectionMatrix(pm.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
  for (const p of pools) p.n = 0;
  walk(scene);
  for (const p of pools) if (p.mesh) {
    const m = p.mesh; m.count = p.n; m.visible = p.n > 0;
    if (!p.n) continue;
    m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, p.n * 16); m.instanceMatrix.needsUpdate = true;
    m.instanceColor.clearUpdateRanges(); m.instanceColor.addUpdateRange(0, p.n * 3); m.instanceColor.needsUpdate = true;
  }
}

// ---- 形を作る道具 ----
const col = new THREE.Color(), mx = new THREE.Matrix4(), q = new THREE.Quaternion(), eu = new THREE.Euler();
const v1 = new THREE.Vector3(), v2 = new THREE.Vector3();
// 部品のリスト [形, 色, 位置, 回転, 拡大, 明るさ] を1つの形にまとめる。明るさ > 1 は光って見える
// shade: [下の高さ, 上の高さ, 下の暗さ] で足元をほんのり暗くする
export function build(list, shade = null) {
  const gs = list.map(([geo, color, p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1], glow = 1]) => {
    let g = geo.index ? geo.toNonIndexed() : geo.clone();
    for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal') g.deleteAttribute(k);
    g.userData = {};
    if (typeof s === 'number') s = [s, s, s];
    g.applyMatrix4(mx.compose(v1.fromArray(p), q.setFromEuler(eu.set(...r)), v2.fromArray(s)));
    const n = g.attributes.position.count, c = new Float32Array(n * 3);
    col.set(color).multiplyScalar(glow);
    for (let i = 0; i < n; i++) {
      let k = 1;
      if (shade && glow === 1) { const y = g.attributes.position.getY(i); k = shade[2] + (1 - shade[2]) * THREE.MathUtils.smoothstep(y, shade[0], shade[1]); }
      c[i * 3] = col.r * k * k; c[i * 3 + 1] = col.g * k; c[i * 3 + 2] = col.b * Math.sqrt(k);
    }
    g.setAttribute('color', new THREE.BufferAttribute(c, 3));
    return g;
  });
  return mergeVertices(mergeGeometries(gs), 1e-4);
}
const models = new Map();
// 同じ名前の形は1度だけ作って使い回す
export function model(key, make) { if (!models.has(key)) models.set(key, make()); return models.get(key); }
export function part(key, make, x = 0, y = 0, z = 0, kind = 'lit') {
  const p = new Part(model(key, make), kind); p.position.set(x, y, z); return p;
}
// 動かない物は位置の計算を省く
export function freeze(o) { o.updateMatrix(); o.matrixAutoUpdate = false; return o; }
const blobGeo = new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2);
export function blob(r) { const b = new Part(blobGeo, 'blob'); b.scale.set(r, 1, r); b.position.y = 0.035; return b; }

// 置いた物の大きさ（重なり検査で使う）
const bx = new THREE.Box3();
export function boundsOf(root) {
  root.updateWorldMatrix(true, true);
  const out = new THREE.Box3();
  root.traverse(o => {
    const g = o.isPart ? (o.pool.kind === 'lit' || o.pool.kind === 'shiny' ? o.geo : null) : null; if (!g) return;
    if (!g.boundingBox) g.computeBoundingBox();
    out.union(bx.copy(g.boundingBox).applyMatrix4(o.matrixWorld));
  });
  return out;
}

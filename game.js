// 白熊ストーブ村 — アーケード放置（本人専用）
import * as THREE from './lib/three.module.js';

const DEBUG = new URLSearchParams(location.search).has('debug');
// ステージ：snow（雪原）／ jungle（ジャングル）。セーブは別々
const STAGE = new URLSearchParams(location.search).get('stage') || localStorage.getItem('shirokuma-stage') || 'snow';
const JUNGLE = STAGE === 'jungle';
const SAVE_KEY = JUNGLE ? 'shirokuma-jungle-v1' : 'shirokuma-v1';
const TH = JUNGLE ? {
  sky: 0xa9dcc6, ground: 0x7cc36a, rock: 0x9a9184, pine: 0x2f8f45, pineCap: 0x5cc25c,
  stove: [0x8a7f70, 0x8a5a33, 0x5c3a1e, 0x3f8a3a, 0xd9b24a], snow: 0xfff3a0, snowSize: 0.12, snowSpeed: 0.25,
  bear: 0x8b5a3c, snout: 0xd9a38a, bearHp: 4, priceMul: 1.5,
} : {
  sky: 0xd3dee9, ground: 0xe6edf5, rock: 0xa9b3bf, pine: 0x2e6f78, pineCap: 0xffffff,
  stove: [0x8d97a3, 0x4f6684, 0x3a4a60, 0x394860, 0xc9a64a], snow: 0xffffff, snowSize: 0.16, snowSpeed: 1,
  bear: 0xffffff, snout: 0xe3e7ec, bearHp: 3, priceMul: 1,
};
// 文言の置き換え（ジャングルでは敵の名前が変わる）
const WORDS = JUNGLE ? [['雪男イエティ', '大ゴリラ'], ['イエティ', 'ゴリラ'], ['白熊', 'イノシシ'], ['雪だるま', 'サル'], ['雪玉', 'ヤシの実'], ['ストーブ', 'たき火'], ['❄️', '🦍']] : [];
if (JUNGLE) WORDS.push(['オオカミ', '黒ヒョウ'], ['セイウチ', 'カバ']);
const META_KEY = 'shirokuma-meta';
const META = (() => { try { return Object.assign({ stars: 0, perks: {} }, JSON.parse(localStorage.getItem(META_KEY) || '{}')); } catch (e) { return { stars: 0, perks: {} }; } })();
function perk(k) { return META.perks[k] || 0; }
function saveMeta() { try { localStorage.setItem(META_KEY, JSON.stringify(META)); } catch (e) { /* 続行 */ } }
function T(str) { for (const [a, b] of WORDS) str = str.split(a).join(b); return str; }
if (JUNGLE) {
  document.title = 'ジャングルたき火村';
  const tt = document.getElementById('title'); if (tt) tt.innerHTML = 'ジャングル<small>たき火村</small>';
}

// ---------------- レンダラー・カメラ ----------------
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
const scene = new THREE.Scene();
scene.background = new THREE.Color(TH.sky);
scene.fog = new THREE.Fog(TH.sky, 60, 130);
const FOV = 35;
const camera = new THREE.PerspectiveCamera(FOV, 1, 1, 300);
const ELEV = 57 * Math.PI / 180;
const YAW = 30 * Math.PI / 180; // 広告のように斜めから見下ろす
const CAM_DIR = new THREE.Vector3(Math.sin(YAW) * Math.cos(ELEV), Math.sin(ELEV), Math.cos(YAW) * Math.cos(ELEV));
let camDist = 50;
const camTarget = new THREE.Vector3();

const hemi = new THREE.HemisphereLight(0xffffff, 0x7f93ab, 1.35);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffffff, 2.1);
sun.position.set(-8, 14, 7);
scene.add(sun);

function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  const t = Math.tan(FOV / 2 * Math.PI / 180);
  const distW = 7.4 / (t * camera.aspect);
  const distH = 11 / t;
  camDist = Math.min(Math.max(distW, distH), 80);
}
window.addEventListener('resize', resize);
resize();

// ---------------- 素材ヘルパー ----------------
const matCache = new Map();
function mat(color) {
  if (!matCache.has(color)) matCache.set(color, new THREE.MeshLambertMaterial({ color }));
  return matCache.get(color);
}
function mesh(geo, color, x = 0, y = 0, z = 0) {
  const m = new THREE.Mesh(geo, typeof color === 'number' ? mat(color) : color);
  m.position.set(x, y, z);
  return m;
}
const G = {
  leg: new THREE.BoxGeometry(0.17, 0.42, 0.19).translate(0, -0.21, 0),
  arm: new THREE.BoxGeometry(0.14, 0.44, 0.15).translate(0, -0.2, 0),
  body: new THREE.CylinderGeometry(0.29, 0.36, 0.62, 10),
  head: new THREE.SphereGeometry(0.24, 14, 10),
  hat: new THREE.SphereGeometry(0.265, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2),
  pom: new THREE.SphereGeometry(0.09, 8, 6),
  shadow: new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2),
};
const shadowMat = new THREE.MeshBasicMaterial({ color: 0x1b2a3a, transparent: true, opacity: 0.16, depthWrite: false });
function blob(r) {
  const s = new THREE.Mesh(G.shadow, shadowMat);
  s.scale.set(r, 1, r);
  s.position.y = 0.03;
  return s;
}

// テキスト入りのテクスチャ（吹き出し・マス）
const texCache = new Map();
function bubbleTex(text, bg = '#ffffff', fg = '#222') {
  const key = text + bg + fg;
  if (texCache.has(key)) return texCache.get(key);
  const c = document.createElement('canvas');
  c.width = 256; c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = bg;
  roundRect(x, 8, 8, 240, 100, 40); x.fill();
  x.beginPath(); x.moveTo(110, 106); x.lineTo(128, 124); x.lineTo(146, 106); x.fill();
  x.fillStyle = fg;
  x.font = '800 60px -apple-system, "Hiragino Sans", sans-serif';
  x.textAlign = 'center'; x.textBaseline = 'middle';
  x.fillText(text, 128, 60);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  texCache.set(key, t);
  return t;
}
function roundRect(x, l, t, w, h, r) {
  x.beginPath();
  x.moveTo(l + r, t); x.arcTo(l + w, t, l + w, t + h, r); x.arcTo(l + w, t + h, l, t + h, r);
  x.arcTo(l, t + h, l, t, r); x.arcTo(l, t, l + w, t, r); x.closePath();
}
function makeSprite(tex, w, h) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true }));
  s.scale.set(w, h, 1);
  s.renderOrder = 10;
  return s;
}

// 体力バー
function makeBar(w) {
  const g = new THREE.Group();
  const bg = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0x222222, depthTest: false }));
  bg.center.set(0, 0.5); bg.scale.set(w, 0.16, 1); bg.position.x = -w / 2; bg.renderOrder = 11;
  const fg = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0xff4444, depthTest: false }));
  fg.center.set(0, 0.5); fg.scale.set(w, 0.12, 1); fg.position.x = -w / 2; fg.renderOrder = 12;
  g.add(bg, fg);
  g.userData = { fg, w };
  g.visible = false;
  return g;
}
function setBar(bar, ratio, color) {
  bar.userData.fg.scale.x = Math.max(0.001, bar.userData.w * ratio);
  if (color) bar.userData.fg.material.color.setHex(color);
  bar.visible = ratio < 0.999;
}

// ---------------- 音 ----------------
let actx = null;
let soundOn = localStorage.getItem('shirokuma-sound') !== '0';
const lastPlay = {};
const SFX = {
  pop: [700, 0.06, 'sine', 0.13, 1.5],
  coin: [1300, 0.07, 'square', 0.035, 1.25],
  hit: [160, 0.09, 'sawtooth', 0.1, 0.5],
  build: [200, 0.35, 'triangle', 0.3, 2.2],
  pay: [900, 0.04, 'triangle', 0.07, 1.15],
  hurt: [110, 0.18, 'square', 0.08, 0.6],
  shot: [420, 0.05, 'square', 0.04, 0.4],
  sell: [520, 0.08, 'sine', 0.1, 1.8],
  boom: [90, 0.45, 'sawtooth', 0.22, 0.3],
  zap: [1800, 0.1, 'sawtooth', 0.05, 0.3],
  jackpot: [520, 0.5, 'square', 0.07, 3],
  ufo: [300, 0.6, 'sine', 0.09, 2.6],
};
function initAudio() {
  try {
    if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === 'suspended') actx.resume();
  } catch (e) { /* 音なしで続行 */ }
}
function sfx(name) {
  if (!soundOn || !actx) return;
  const now = actx.currentTime;
  if (lastPlay[name] && now - lastPlay[name] < 0.05) return;
  lastPlay[name] = now;
  const [f, d, type, vol, mul] = SFX[name];
  const o = actx.createOscillator(), g = actx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f, now);
  o.frequency.exponentialRampToValueAtTime(f * mul, now + d);
  g.gain.setValueAtTime(vol, now);
  g.gain.exponentialRampToValueAtTime(0.0001, now + d);
  o.connect(g); g.connect(actx.destination);
  o.start(now); o.stop(now + d + 0.02);
}

// ---------------- 地面・飾り ----------------
const snowGround = mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), TH.ground);
scene.add(snowGround);

const zone = { minX: -6, maxX: 6, minZ: -6, maxZ: 6 };
function inZone(x, z, m = 0) {
  return x > zone.minX - m && x < zone.maxX + m && z > zone.minZ - m && z < zone.maxZ + m;
}
const baseGround = mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), 0xe2955c, 0, 0.02, 0);
const baseEdge = mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), 0xeec09c, 0, 0.015, 0);
baseGround.visible = baseEdge.visible = false;
scene.add(baseGround, baseEdge);
function updateBaseGround() {
  const w = zone.maxX - zone.minX, d = zone.maxZ - zone.minZ;
  const cx = (zone.maxX + zone.minX) / 2, cz = (zone.maxZ + zone.minZ) / 2;
  baseGround.scale.set(w, 1, d); baseGround.position.set(cx, 0.02, cz);
  baseEdge.scale.set(w + 1.4, 1, d + 1.4); baseEdge.position.set(cx, 0.015, cz);
}
updateBaseGround();

// 暖気の円
const glowTex = (() => {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const x = c.getContext('2d');
  const gr = x.createRadialGradient(128, 128, 10, 128, 128, 128);
  gr.addColorStop(0, 'rgba(255,150,70,0.75)');
  gr.addColorStop(0.55, 'rgba(255,140,60,0.35)');
  gr.addColorStop(1, 'rgba(255,140,60,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
})();
const glow = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({ map: glowTex, transparent: true, depthWrite: false }));
glow.position.y = 0.03; glow.scale.set(15, 1, 15);
scene.add(glow);

// 飾り（岩・雪の山・枯れ木）を、拠点が広がる範囲の外に置く
let seed = 7;
function rnd() { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }
const decor = [];
function hideDecorInZone() {
  for (const o of decor) o.visible = !inZone(o.position.x, o.position.z, 2.2);
}
(function decorate() {
  const rockGeo = new THREE.DodecahedronGeometry(1, 0);
  const coneGeo = new THREE.ConeGeometry(1, 1, 8);
  const trunkGeo = new THREE.CylinderGeometry(0.15, 0.2, 0.6, 6);
  for (let i = 0; i < 160; i++) {
    const x = -45 + rnd() * 90, z = -40 + rnd() * 75;
    if (x > -14 && x < 26 && z > -14 && z < 12) continue;
    const r = rnd();
    if (r < 0.35) {
      const m = mesh(rockGeo, TH.rock, x, 0.3, z);
      const s = 0.5 + rnd() * 1.1; m.scale.set(s * 1.3, s * 0.8, s); m.rotation.y = rnd() * 6;
      scene.add(m); decor.push(m);
    } else if (r < 0.8) {
      const g = new THREE.Group();
      const s = 0.8 + rnd() * 0.7;
      g.add(mesh(trunkGeo, 0x6b4a32, 0, 0.3, 0));
      for (const [cr, ch, cy] of [[1.0, 1.3, 1.0], [0.78, 1.1, 1.6], [0.52, 0.9, 2.2]]) {
        const c = mesh(coneGeo, TH.pine, 0, cy, 0); c.scale.set(cr, ch, cr); g.add(c);
        const w = mesh(coneGeo, TH.pineCap, 0, cy + ch * 0.33, 0); w.scale.set(cr * 0.55, ch * 0.38, cr * 0.55); g.add(w);
      }
      g.position.set(x, 0, z); g.scale.setScalar(s); scene.add(g); decor.push(g);
    } else {
      const g = new THREE.Group();
      g.add(mesh(new THREE.CylinderGeometry(0.06, 0.12, 2.2, 6), 0x8b3e2f, 0, 1.1, 0));
      const b = mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.8, 5), 0x8b3e2f, 0.2, 1.5, 0); b.rotation.z = -0.8; g.add(b);
      g.position.set(x, 0, z); g.rotation.y = rnd() * 6;
      scene.add(g); decor.push(g);
    }
  }
})();

// ---------------- ストーブ塔 ----------------
const stove = new THREE.Group();
(function buildStove() {
  stove.add(mesh(new THREE.CylinderGeometry(1.7, 1.9, 0.5, 16), TH.stove[0], 0, 0.25, 0));
  stove.add(mesh(new THREE.CylinderGeometry(1.15, 1.25, 2.3, 16), TH.stove[1], 0, 1.6, 0));
  for (const y of [0.9, 1.7, 2.5]) stove.add(mesh(new THREE.CylinderGeometry(1.28, 1.28, 0.13, 16), TH.stove[2], 0, y, 0));
  const win = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.6, 0.2),
    new THREE.MeshLambertMaterial({ color: 0xffa040, emissive: 0xff7a1a, emissiveIntensity: 0.9 }));
  win.position.set(0, 1.3, 1.15); stove.add(win);
  stove.add(mesh(new THREE.ConeGeometry(1.45, 0.8, 16), TH.stove[3], 0, 3.15, 0));
  stove.add(mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.3, 14), TH.stove[4], 0, 3.55, 0));
  const fire = new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 10),
    new THREE.MeshLambertMaterial({ color: 0xffcf5a, emissive: 0xffa21a, emissiveIntensity: 1 }));
  fire.position.y = 3.95; fire.name = 'fire'; stove.add(fire);
  const light = new THREE.PointLight(0xff9a40, 6, 14, 1.4);
  light.position.y = 3.5; stove.add(light);
  stove.add(blob(2.1));
})();
scene.add(stove);
const STOVE_R = 1.9;
const stoveBar = makeBar(2.6); stoveBar.position.y = 5.2; stove.add(stoveBar);

// ---------------- 人の形 ----------------
function makePerson(coat, hatColor, pomColor = 0xffffff) {
  const g = new THREE.Group();
  const legMat = mat(0x3a3f4b);
  const lL = new THREE.Mesh(G.leg, legMat); lL.position.set(0.13, 0.44, 0);
  const lR = new THREE.Mesh(G.leg, legMat); lR.position.set(-0.13, 0.44, 0);
  const body = mesh(G.body, coat, 0, 0.74, 0);
  const head = mesh(G.head, 0xf1c9a5, 0, 1.22, 0);
  const hat = mesh(G.hat, hatColor, 0, 1.24, 0);
  const pom = mesh(G.pom, pomColor, 0, 1.53, 0);
  const aL = new THREE.Mesh(G.arm, mat(coat)); aL.position.set(0.39, 0.98, 0);
  const aR = new THREE.Mesh(G.arm, mat(coat)); aR.position.set(-0.39, 0.98, 0);
  g.add(lL, lR, body, head, hat, pom, aL, aR, blob(0.45));
  return { g, lL, lR, aL, aR, phase: Math.random() * 6, swing: 0 };
}
function animPerson(p, speed, dt) {
  p.phase += dt * (4 + speed * 2.2);
  const s = speed > 0.2 ? Math.sin(p.phase) * 0.65 : 0;
  p.lL.rotation.x = s; p.lR.rotation.x = -s;
  p.aL.rotation.x = -s * 0.7;
  if (p.swing > 0) {
    p.swing = Math.max(0, p.swing - dt);
    if (p.sweep) {
      // 振りかぶる → 一気に横へ振り抜く → 振り切って戻す
      const D = p.swingDur || 0.22, k = 1 - p.swing / D;
      p.aR.rotation.order = 'YXZ';
      let showTrail = false;
      if (k < 0.35) {           // 振りかぶり（肩の後ろへ）
        const e = k / 0.35, ee = e * (2 - e);
        p.aR.rotation.x = -0.3 - ee * 2.2;
        p.aR.rotation.y = ee * 1.9;
      } else if (k < 0.6) {     // 振り抜き（速い）
        const e = (k - 0.35) / 0.25, ee = e * e;
        p.aR.rotation.x = -2.5 + ee * 1.05;
        p.aR.rotation.y = 1.9 - ee * 3.6;
        showTrail = true;
      } else {                  // 振り切り → 戻す
        const e = (k - 0.6) / 0.4, ee = e * e * (3 - 2 * e);
        p.aR.rotation.x = -1.45 + ee * 1.3;
        p.aR.rotation.y = -1.7 + ee * 1.7;
        showTrail = e < 0.35;
      }
      p.g.rotation.z = 0;
      if (p.trail) {
        p.trail.mesh.visible = showTrail;
        p.trail.mesh.material.opacity = k < 0.6 ? 0.7 : 0.7 * (1 - (k - 0.6) / 0.14);
        p.trail.holder.rotation.y = p.aR.rotation.y - Math.PI / 2;
      }
    } else {
      const k = p.swing / 0.22;
      p.aR.rotation.x = -2.4 * Math.sin(k * Math.PI);
    }
  } else {
    p.aR.rotation.x = s * 0.7; p.aR.rotation.y = 0;
    if (p.trail) p.trail.mesh.visible = false;
  }
}
const trailGeo = new THREE.RingGeometry(1.0, 1.75, 20, 1, 0, 1.9).rotateX(-Math.PI / 2);
function addTrail(p) {
  const m = new THREE.Mesh(trailGeo, new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }));
  m.visible = false;
  const holder = new THREE.Group(); holder.position.y = 0.95; holder.add(m);
  p.g.add(holder);
  p.trail = { mesh: m, holder };
  p.sweep = true;
}
function faceTo(obj, dx, dz, dt, rate = 14) {
  if (Math.abs(dx) + Math.abs(dz) < 1e-4) return;
  const target = Math.atan2(dx, dz);
  let d = target - obj.rotation.y;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  obj.rotation.y += d * Math.min(1, dt * rate);
}
// 目標へ歩く。残り距離を返す
function walkTo(obj, tx, tz, speed, dt, stopAt = 0.05) {
  const dx = tx - obj.position.x, dz = tz - obj.position.z;
  const d = Math.hypot(dx, dz);
  if (d <= stopAt) return d;
  const step = Math.min(d - stopAt, speed * dt);
  obj.position.x += dx / d * step; obj.position.z += dz / d * step;
  faceTo(obj, dx, dz, dt);
  return d - step;
}
// 斧：木の柄（少し細くなる）＋革の握り＋鉄の頭（ひげ付きの刃・光る刃先・峰）
const axeBladeGeo = (() => {
  const sh = new THREE.Shape();
  sh.moveTo(0, -0.07);
  sh.lineTo(0.1, -0.06);
  sh.quadraticCurveTo(0.2, -0.1, 0.27, -0.2);   // ひげ（下に垂れる部分）
  sh.quadraticCurveTo(0.36, -0.02, 0.29, 0.15); // 弧を描く刃
  sh.quadraticCurveTo(0.18, 0.07, 0.08, 0.075);
  sh.lineTo(0, 0.075);
  sh.lineTo(0, -0.07);
  const g = new THREE.ExtrudeGeometry(sh, { depth: 0.05, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 1, curveSegments: 6 });
  g.translate(0, 0, -0.025);
  return g;
})();
const axeEdgeGeo = (() => {
  const curve = new THREE.QuadraticBezierCurve3(new THREE.Vector3(0.27, -0.2, 0), new THREE.Vector3(0.36, -0.02, 0), new THREE.Vector3(0.29, 0.15, 0));
  return new THREE.TubeGeometry(curve, 10, 0.014, 4, false);
})();
function makeAxe() {
  const g = new THREE.Group();
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.042, 1.0, 8), mat(0x8b5a2b));
  handle.position.set(0, -0.78, 0); g.add(handle);
  g.add(mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.2, 8), 0x3b2a1e, 0, -0.38, 0)); // 握り
  g.add(mesh(new THREE.SphereGeometry(0.05, 8, 6), 0x6b4423, 0, -0.27, 0));               // 柄尻
  const head = new THREE.Group();
  const blade = new THREE.Mesh(axeBladeGeo, mat(0x7d8792));
  const edge = new THREE.Mesh(axeEdgeGeo, mat(0xeef3f8));
  const poll = mesh(new THREE.BoxGeometry(0.1, 0.13, 0.085), 0x5a626c, -0.05, 0, 0); // 峰
  head.add(blade, edge, poll);
  head.position.set(0, -1.18, 0);
  head.rotation.z = Math.PI / 2; // 刃を柄と直角に
  head.rotation.x = Math.PI / 2;
  g.add(head);
  return g;
}
function makeGun() {
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(0.12, 0.14, 0.7), 0x2b2f36, 0, -0.42, 0.2));
  g.add(mesh(new THREE.BoxGeometry(0.1, 0.22, 0.12), 0x5a3a22, 0, -0.5, -0.05));
  return g;
}

// ---------------- 荷物の見た目 ----------------
const ITEM = {
  meat: { geo: new THREE.BoxGeometry(0.56, 0.2, 0.42), color: 0xd9484a, h: 0.205 },
  wood: { geo: new THREE.CylinderGeometry(0.13, 0.13, 0.62, 8).rotateZ(Math.PI / 2), color: 0xa06e44, h: 0.255 },
  cash: { geo: new THREE.BoxGeometry(0.56, 0.11, 0.32), color: 0x4cc25a, h: 0.115 },
  cooked: { geo: new THREE.BoxGeometry(0.56, 0.2, 0.42), color: 0x8a4a22, h: 0.205 },
  gold: { geo: new THREE.BoxGeometry(0.5, 0.22, 0.3), color: 0xffc83a, h: 0.225 },
};
// お金の山が貯まったときの姿（お札 → 金の延べ棒 → ダイヤ → 虹の結晶）
const shiny = (color, emissive) => new THREE.MeshPhongMaterial({ color, emissive, shininess: 90, specular: 0xffffff, flatShading: true });
ITEM.ingot = { geo: new THREE.CylinderGeometry(0.17, 0.25, 0.18, 4).rotateY(Math.PI / 4).scale(1.6, 1, 0.92), mat: shiny(0xffc21f, 0x7a4a00), h: 0.19 };
ITEM.gem = { geo: new THREE.CylinderGeometry(0.14, 0.24, 0.12, 8).translate(0, 0.15, 0), mat: shiny(0x7fe6ff, 0x1a6a90), h: 0.36 };
{ // ダイヤの形：上の台形＋下のとがり
  const top = ITEM.gem.geo.toNonIndexed(), bot = new THREE.CylinderGeometry(0.24, 0, 0.26, 8).translate(0, -0.04, 0).toNonIndexed();
  const g = new THREE.BufferGeometry();
  for (const k of ['position', 'normal']) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array([...top.attributes[k].array, ...bot.attributes[k].array]), 3));
  ITEM.gem.geo = g.translate(0, 0.12, 0);
}
ITEM.crystal = { geo: new THREE.IcosahedronGeometry(0.34, 0).scale(0.85, 1.15, 0.85).translate(0, 0.33, 0), mat: shiny(0xff7ad9, 0x7a1a6a), h: 0.72 };
{ // 王冠：輪＋5つのとがり
  const parts = [new THREE.CylinderGeometry(0.34, 0.3, 0.2, 10).translate(0, 0.1, 0)];
  for (let k = 0; k < 5; k++) { const a = k / 5 * Math.PI * 2; parts.push(new THREE.ConeGeometry(0.11, 0.28, 5).translate(Math.cos(a) * 0.25, 0.32, Math.sin(a) * 0.25)); }
  const ps = parts.map(p => p.toNonIndexed()), g = new THREE.BufferGeometry();
  for (const k of ['position', 'normal']) g.setAttribute(k, new THREE.BufferAttribute(new Float32Array(ps.flatMap(p => [...p.attributes[k].array])), 3));
  ITEM.crown = { geo: g, mat: shiny(0xffd23a, 0x8a4a00), h: 0.42 };
}
const ICON_ITEM = { meat: '🥩', wood: '🪵', cooked: '🍖', gold: '🪙' };
const pools = { meat: [], wood: [], cash: [], cooked: [], gold: [], ingot: [], gem: [], crystal: [], crown: [] };
function takeItemMesh(t) {
  const m = pools[t].pop() || new THREE.Mesh(ITEM[t].geo, ITEM[t].mat || mat(ITEM[t].color));
  m.rotation.set(0, 0, 0); m.scale.set(1, 1, 1); m.visible = true;
  scene.add(m);
  return m;
}
function giveItemMesh(t, m) { scene.remove(m); pools[t].push(m); }

// 背中に積む塔（種類ごとに列を分ける）
const STACK_TYPES = ['meat', 'cooked', 'wood', 'gold', 'cash'];
class Stack {
  constructor(parent, baseY = 0.75, backZ = -0.5) {
    this.parent = parent; this.baseY = baseY; this.backZ = backZ;
    this.cols = {}; for (const t of STACK_TYPES) this.cols[t] = [];
    this.sx = 0; this.sz = 0; this.vx = 0; this.vz = 0;
  }
  sync(counts) {
    for (const t of STACK_TYPES) {
      const arr = this.cols[t], n = Math.min(counts[t] || 0, 260);
      while (arr.length < n) {
        const m = new THREE.Mesh(ITEM[t].geo, mat(ITEM[t].color));
        this.parent.add(m); arr.push(m);
      }
      while (arr.length > n) this.parent.remove(arr.pop());
    }
  }
  colX(t) {
    const act = STACK_TYPES.filter(k => this.cols[k].length > 0);
    const i = act.indexOf(t);
    if (act.length <= 1 || i < 0) return 0;
    return (i - (act.length - 1) / 2) * 0.44;
  }
  update(dt, localVx, localVz) {
    // 動いた方向と逆に、上ほど遅れて揺れる
    const tx = -localVx * 0.11, tz = -localVz * 0.11;
    this.vx += ((tx - this.sx) * 32 - this.vx * 3.6) * dt;
    this.vz += ((tz - this.sz) * 32 - this.vz * 3.6) * dt;
    this.sx += this.vx * dt; this.sz += this.vz * dt;
    for (const t of STACK_TYPES) {
      const arr = this.cols[t]; if (!arr.length) continue;
      const cx = this.colX(t), h = ITEM[t].h;
      for (let i = 0; i < arr.length; i++) {
        const y = i * h;
        // 上ほど大きく遅れて曲がる（広告の「しなる塔」）
        const k = y * y / (8 + y) * 0.16;
        const sl = y * (16 + y) / ((8 + y) * (8 + y)) * 0.16;
        arr[i].position.set(cx + this.sx * k, this.baseY + y, this.backZ + this.sz * k);
        arr[i].rotation.set(this.sz * sl, (i % 2) * 0.08, -this.sx * sl);
      }
    }
  }
  topWorld(t, out = new THREE.Vector3()) {
    const n = this.cols[t].length;
    out.set(this.colX(t), this.baseY + n * ITEM[t].h, this.backZ);
    return this.parent.localToWorld(out);
  }
  height() {
    let h = 0;
    for (const t of STACK_TYPES) h = Math.max(h, this.cols[t].length * ITEM[t].h);
    return h;
  }
}

// ---------------- 飛ぶ荷物・落ちている荷物 ----------------
const flyers = [];
function fly(type, from, toFn, dur, onDone, arc = 1.4) {
  const m = takeItemMesh(type);
  m.position.copy(from);
  m.rotation.set(0, Math.random() * 6, 0);
  flyers.push({ type, m, from: from.clone(), toFn, t: 0, dur, onDone, arc, spin: (Math.random() < 0.5 ? -1 : 1) * (8 + Math.random() * 6) });
}
const tmpV = new THREE.Vector3();
function updateFlyers(dt) {
  for (let i = flyers.length - 1; i >= 0; i--) {
    const f = flyers[i];
    f.t += dt;
    const k = Math.min(1, f.t / f.dur);
    const e = k * k * (3 - 2 * k);
    const p = f.toFn(tmpV);
    f.m.position.lerpVectors(f.from, p, e);
    f.m.position.y += f.arc * 4 * k * (1 - k);
    f.m.rotation.y += dt * 9;
    f.m.rotation.x += dt * f.spin; // くるくる回りながら飛ぶ
    if (k >= 1) {
      f.m.rotation.set(0, 0, 0);
      giveItemMesh(f.type, f.m);
      flyers.splice(i, 1);
      f.onDone && f.onDone();
    }
  }
}

const groundItems = [];
function dropItem(type, x, y, z, vx, vy, vz) {
  const m = takeItemMesh(type);
  m.position.set(x, y, z);
  m.rotation.y = Math.random() * 6;
  const it = { type, m, vel: new THREE.Vector3(vx, vy, vz), settled: false, alive: true, claim: null, age: 0 };
  groundItems.push(it);
  if (groundItems.length > 320) removeGround(groundItems[0]);
  return it;
}
function removeGround(it) {
  it.alive = false;
  giveItemMesh(it.type, it.m);
  const i = groundItems.indexOf(it);
  if (i >= 0) groundItems.splice(i, 1);
}
function updateGround(dt) {
  for (const it of groundItems) {
    it.age += dt;
    if (it.settled) continue;
    it.m.rotation.x += dt * 10 * Math.sign(it.vel.x || 1);
    it.vel.y -= 22 * dt;
    it.m.position.addScaledVector(it.vel, dt);
    const floor = ITEM[it.type].h / 2 + 0.03;
    if (it.m.position.y <= floor) {
      it.m.position.y = floor;
      if (it.vel.y < -3) { it.vel.y *= -0.3; it.vel.x *= 0.5; it.vel.z *= 0.5; }
      else { it.settled = true; it.m.rotation.x = 0; }
    }
  }
}

// ---------------- 状態 ----------------
const S = { meat: 0, wood: 0, money: 0, cooked: 0, gold: 0 };
const player = {
  p: makePerson(0xff8a2a, 0xff8a2a, 0xffffff),
  hp: 40, maxHp: 40, cap: 20, weapon: 'axe', speed: 5.2,
  incoming: 0, cd: 0, vel: new THREE.Vector3(), hurtT: 0, magnet: 3.2, strike: null,
};
let carrierLv = 0;
player.g = player.p.g;
player.g.position.set(0, 0, 3);
scene.add(player.g);
player.stack = new Stack(player.g);
player.axe = makeAxe(); player.p.aR.add(player.axe);
addTrail(player.p);
// 足元の水色の輪
const playerRing = new THREE.Mesh(new THREE.RingGeometry(0.5, 0.62, 28).rotateX(-Math.PI / 2),
  new THREE.MeshBasicMaterial({ color: 0x3fe0ff, transparent: true, opacity: 0.85, depthWrite: false }));
playerRing.position.y = 0.04; player.g.add(playerRing);
player.gun = makeGun(); player.gun.visible = false; player.p.aR.add(player.gun);
player.bar = makeBar(1.1); player.bar.position.y = 2.3; player.g.add(player.bar);
const maxSprite = makeSprite(bubbleTex('MAX', '#ff4d4d', '#fff'), 1.1, 0.55);
maxSprite.visible = false; scene.add(maxSprite);

function carried() { return S.meat + S.wood + S.cooked + S.gold + player.incoming; }

// ---------------- 白熊 ----------------
const bears = [];
let bearTarget = 38;
const bearGeo = {
  body: new THREE.BoxGeometry(0.95, 0.8, 1.45),
  head: new THREE.BoxGeometry(0.62, 0.56, 0.6),
  snout: new THREE.BoxGeometry(0.32, 0.24, 0.26),
  ear: new THREE.BoxGeometry(0.14, 0.14, 0.08),
  leg: new THREE.BoxGeometry(0.26, 0.5, 0.28),
  nose: new THREE.BoxGeometry(0.12, 0.09, 0.06),
};
function makeBear() {
  const g = new THREE.Group();
  const m = new THREE.MeshLambertMaterial({ color: TH.bear, emissive: 0x000000 });
  const add = (geo, x, y, z, mm = m) => { const k = new THREE.Mesh(geo, mm); k.position.set(x, y, z); g.add(k); return k; };
  add(bearGeo.body, 0, 0.78, 0);
  add(bearGeo.head, 0, 1.0, 0.88);
  add(bearGeo.snout, 0, 0.9, 1.25, mat(TH.snout));
  if (JUNGLE) for (const s of [-1, 1]) { const t = add(new THREE.ConeGeometry(0.05, 0.3, 5), s * 0.17, 0.95, 1.3, mat(0xfffbe8)); t.rotation.x = -0.5; t.rotation.z = -s * 0.3; }
  add(bearGeo.nose, 0, 0.97, 1.39, mat(0x222222));
  add(bearGeo.ear, 0.22, 1.32, 0.8); add(bearGeo.ear, -0.22, 1.32, 0.8);
  const legs = [add(bearGeo.leg, 0.3, 0.25, 0.48), add(bearGeo.leg, -0.3, 0.25, 0.48),
    add(bearGeo.leg, 0.3, 0.25, -0.48), add(bearGeo.leg, -0.3, 0.25, -0.48)];
  g.add(blob(0.9));
  const bar = makeBar(1.2); bar.position.y = 2.0; g.add(bar);
  g.scale.setScalar(1.15);
  return { g, m, legs, bar };
}
// 白熊は群れで出る（広告と同じく、画面に何頭もかたまっている）
const herds = [];
function herdSpot(near) {
  let x = 0, z = 0;
  for (let tries = 0; tries < 40; tries++) {
    const a = Math.random() * Math.PI * 2;
    const cx = (zone.minX + zone.maxX) / 2, cz = (zone.minZ + zone.maxZ) / 2;
    const half = Math.max(zone.maxX - zone.minX, zone.maxZ - zone.minZ) / 2;
    const r = half + (near ? 2.5 : 3.5) + Math.random() * (near ? 4 : 10);
    x = cx + Math.cos(a) * r; z = cz + Math.sin(a) * r;
    if (inZone(x, z, 2.5)) continue;
    if (!near && Math.hypot(x - player.g.position.x, z - player.g.position.z) < 8) continue;
    break;
  }
  return [x, z];
}
function spawnHerd(n, near) {
  const [hx, hz] = herdSpot(near);
  const herd = { tx: hx, tz: hz, wait: 1 + Math.random() * 2 };
  herds.push(herd);
  const kind = pickKind();
  const cnt = kind === 'wolf' ? 5 + Math.floor(Math.random() * 3) : kind === 'walrus' ? 3 : kind === 'snowman' ? 4 : n;
  for (let i = 0; i < cnt; i++) spawnBear(herd, hx, hz, false, kind);
}
function spawnBear(herd, hx, hz, boss = false, kind = 'bear') {
  const ox = boss ? 0 : (Math.random() - 0.5) * 3.2, oz = boss ? 0 : (Math.random() - 0.5) * 3.2;
  const b = kind === 'bear' ? makeBear() : makeMonster(kind);
  b.g.position.set(hx + ox, 0, hz + oz);
  b.g.rotation.y = Math.random() * 6;
  Object.assign(b, { squash: 0, baseS: b.g.scale.x, hp: TH.bearHp, maxHp: TH.bearHp, alive: true, state: 'wander', herd, ox, oz, cd: Math.random(), flash: 0, dieT: 0, phase: Math.random() * 6, boss, r: 0.75, spinCd: 0, kind });
  if (kind !== 'bear') {
    Object.assign(b, MONSTER[kind]); b.maxHp = b.hp;
    if (kind === 'snowman') b.custom = snowmanAI;
    if (kind === 'yeti') b.custom = yetiAI;
  }
  if (boss) {
    // ボス：大きく、王冠つき、体力40
    b.g.scale.setScalar(2.5); b.baseS = 2.5;
    b.hp = b.maxHp = 40; b.r = 1.7;
    const crown = new THREE.Group();
    crown.add(mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.16, 10), 0xffc83a, 0, 0, 0));
    for (let k = 0; k < 5; k++) {
      const a = k / 5 * Math.PI * 2;
      crown.add(mesh(new THREE.ConeGeometry(0.07, 0.2, 4), 0xffc83a, Math.cos(a) * 0.26, 0.16, Math.sin(a) * 0.26));
    }
    crown.position.set(0, 1.4, 0.85);
    b.g.add(crown);
  }
  b.hp = b.maxHp = Math.round(b.hp * (1 + 0.25 * (village - 1)));
  scene.add(b.g);
  bears.push(b);
  return b;
}
function updateHerds(dt) {
  for (let i = herds.length - 1; i >= 0; i--) {
    const h = herds[i];
    if (!bears.some(b => b.alive && b.herd === h)) { herds.splice(i, 1); continue; }
    if (h.raid) continue;
    h.wait -= dt;
    if (h.wait <= 0) {
      h.wait = 3 + Math.random() * 3;
      for (let t = 0; t < 10; t++) {
        const a = Math.random() * Math.PI * 2, r = 2 + Math.random() * 5;
        const nx = h.tx + Math.cos(a) * r, nz = h.tz + Math.sin(a) * r;
        if (!inZone(nx, nz, 2.5) && Math.hypot(nx - zoneCenterX(), nz - zoneCenterZ()) < 34) { h.tx = nx; h.tz = nz; break; }
      }
    }
  }
}
// ---- 襲撃：群れが本丸へ攻めてくる ----
let raidT = 25;
const stoveState = { hp: 100, max: 100, flash: 0 };
function startRaid(n = 6, opt = {}) {
  // 画面で見えるよう、南・東・西から来る（北から来るとストーブの陰になる）
  const a = (-0.15 + Math.random() * 1.3) * Math.PI;
  const half = Math.max(zone.maxX - zone.minX, zone.maxZ - zone.minZ) / 2;
  const r = half + 6;
  const hx = zoneCenterX() + Math.cos(a) * r, hz = Math.max(zone.maxZ + 5, zoneCenterZ() + Math.sin(a) * r * 0.8) * (Math.sin(a) > 0.2 ? 1 : 0) + (Math.sin(a) > 0.2 ? 0 : zoneCenterZ() + Math.sin(a) * r);
  const herd = { tx: hx, tz: hz, wait: 999, raid: true };
  herds.push(herd);
  for (let i = 0; i < n; i++) { const b = spawnBear(herd, hx, hz, false, done.size >= 6 && i % 4 === 3 ? 'wolf' : 'bear'); b.raid = true; b.state = 'raid'; }
  if (done.size >= 10) for (let i = 0; i < 2; i++) { const b = spawnBear(herd, hx, hz, false, 'snowman'); b.raid = true; b.state = 'raid'; }
  if (opt.boss) { const b = opt.boss === 'yeti' ? spawnBear(herd, hx, hz, false, 'yeti') : spawnBear(herd, hx, hz, true); b.raid = true; b.state = 'raid'; }
  // 夜が進むほど固くなる
  const nn = Math.min(cyc.night, 30), k = 1 + 0.1 * nn + 0.04 * nn * nn;
  for (const b of bears) if (b.herd === herd) b.hp = b.maxHp = Math.round(b.hp * k);
  toast(opt.boss === 'yeti' ? '❄️ イエティが攻めてくる！' : opt.boss ? '👑 ボス白熊が攻めてくる！' : opt.scout ? `⚠️ 白熊${n}頭が様子を見に来た` : `⚠️ 白熊${n}頭が本丸に攻めてくる！`);
  sfx('hurt');
  raidAlert = { x: hx, z: hz, t: 6 };
}
let raidAlert = null;
function damageStove(n, b) {
  stoveState.hp -= n; stoveState.flash = 0.12;
  sfx('hit'); shake = Math.max(shake, 0.06);
  setBar(stoveBar, Math.max(0, stoveState.hp / stoveState.max), 0xffa53a);
  if (stoveState.hp <= 0) {
    stoveState.hp = stoveState.max;
    setBar(stoveBar, 1);
    let lost = 0;
    for (const sh of Object.values(shops)) {
      const take = Math.floor(sh.stock / 2), takeC = Math.floor(sh.cash / 2);
      sh.stock -= take; sh.cash -= takeC; lost += takeC;
      sh.syncStock(); sh.syncCash();
      for (let k = 0; k < Math.min(take, 12); k++) {
        const a = Math.random() * 6.28;
        dropItem(sh.item, b.g.position.x, 1, b.g.position.z, Math.cos(a) * 3, 6, Math.sin(a) * 3);
      }
    }
    toast(lost > 0 ? `💥 ストーブが荒らされた！ 売り場のお金が${lost}取られた` : '💥 ストーブが荒らされた！');
    shake = 0.3;
    if (cyc.phase === 'night') endNight(false);
  }
}
function updateRaids(dt) {
  updateCycle(dt);
  if (stoveState.flash > 0) stoveState.flash -= dt;
  const raiding = bears.some(b => b.alive && b.raid);
  updateFences(dt, raiding);
  if (!raiding && stoveState.hp < stoveState.max) {
    stoveState.hp = Math.min(stoveState.max, stoveState.hp + dt * 8);
    setBar(stoveBar, stoveState.hp / stoveState.max, 0xffa53a);
  }
  if (raidAlert) raidAlert.t -= dt;
}
function zoneCenterX() { return (zone.minX + zone.maxX) / 2; }
function zoneCenterZ() { return (zone.minZ + zone.maxZ) / 2; }
function hitBear(b, dmg, fromX, fromZ) {
  if (!b.alive) return;
  b.hp -= dmg; b.flash = 0.16; b.squash = 0.14;
  burst(b.g.position.x, (b.boss ? 2.2 : 1.0), b.g.position.z, b.boss ? 10 : 5);
  setBar(b.bar, Math.max(0, b.hp / b.maxHp), 0xff4444);
  sfx('hit');
  if (b.hp <= 0) {
    b.alive = false; b.dieT = b.boss ? 1.8 : 1.2; b.bar.visible = false; b.m.color.setHex(0xaab2bc);
    const n = (b.drop != null ? b.drop : b.boss ? 24 : 3 + (Math.random() < 0.5 ? 1 : 0)) + (b.dropType === 'cash' ? 0 : sk('meat'));
    if (b.boss) { toast(b.kind === 'yeti' ? '❄️ イエティを倒した！ 肉とお金どっさり！' : '👑 ボス白熊を倒した！ 肉どっさり！'); confetti(b.g.position.x, b.g.position.z); shake = 0.4; sfx('build'); }
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2, s = (b.boss ? 2.5 : 1.5) + Math.random() * 2;
      const it = dropItem(b.dropType === 'cash' ? 'cash' : 'meat', b.g.position.x, b.boss ? 2.6 : 1.3, b.g.position.z, Math.cos(a) * s * 0.7, 7 + Math.random() * 3, Math.sin(a) * s * 0.7);
      if (b.dropType === 'cash') it.val = 15;
    }
    shake = Math.max(shake, 0.12);
    onBearKilled(b);
  } else if (!b.boss) {
    // ノックバック
    const dx = b.g.position.x - fromX, dz = b.g.position.z - fromZ, d = Math.hypot(dx, dz) || 1;
    const kb = 0.25;
    tryMoveBear(b, dx / d * kb, dz / d * kb);
  }
}
function tryMoveBear(b, dx, dz) {
  const nx = b.g.position.x + dx, nz = b.g.position.z + dz;
  if (!b.raid && inZone(nx, nz, 0.9)) return false;
  if (b.raid) { const fs = fenceBlock(b.g.position.x, b.g.position.z, nx, nz); if (fs) { b.atFence = fs; return false; } }
  if (Math.hypot(nx, nz) < STOVE_R * stove.scale.x + 0.9 + (b.boss ? 1 : 0)) return false;
  b.g.position.x = nx; b.g.position.z = nz;
  return true;
}
function updateBears(dt) {
  const px = player.g.position.x, pz = player.g.position.z;
  const playerOut = !inZone(px, pz, 0.3);
  for (let i = bears.length - 1; i >= 0; i--) {
    const b = bears[i];
    if (b.flash > 0) { b.flash -= dt; b.m.emissive.setHex(b.flash > 0 ? 0xff4060 : 0x000000); }
    if (!b.alive) {
      b.dieT -= dt;
      b.g.rotation.z = Math.min(Math.PI / 2, b.g.rotation.z + dt * 6);
      if (b.dieT < 0.4) b.g.position.y -= dt * 2.5;
      if (b.dieT <= 0) { scene.remove(b.g); bears.splice(i, 1); }
      continue;
    }
    if (b.custom && b.custom(b, dt)) continue;
    const dx = px - b.g.position.x, dz = pz - b.g.position.z, d = Math.hypot(dx, dz);
    const spd = b.spd || (b.boss ? 0.75 : 1), reachP = b.boss ? 2.8 : b.kind === 'walrus' ? 1.8 : 1.35;
    b.atFence = null;
    if (b.raid) b.state = d < 7 ? 'chase' : 'raid';
    else if (playerOut && d < (b.sight === undefined ? 6 : b.sight)) b.state = 'chase';
    else if (b.state === 'chase' && (d > 10 || !playerOut)) { b.state = 'wander'; b.herd.tx = b.g.position.x - b.ox; b.herd.tz = b.g.position.z - b.oz; }
    let moving = false;
    if (b.state === 'chase') {
      if (d > reachP) {
        moving = tryMoveBear(b, dx / d * 2.6 * spd * dt, dz / d * 2.6 * spd * dt);
        if (!moving && b.raid) moving = tryMoveBear(b, -dz / d * 2.6 * spd * dt, dx / d * 2.6 * spd * dt);
        faceTo(b.g, dx, dz, dt, 8);
      } else {
        faceTo(b.g, dx, dz, dt, 8);
        b.cd -= dt;
        if (b.cd <= 0) {
          b.cd = b.atkCd || 1.6;
          player.hp -= b.dmg || (b.boss ? 3 : 1); player.hurtT = 0.15; sfx('hurt');
          if (b.boss) shake = Math.max(shake, 0.2);
          setBar(player.bar, Math.max(0, player.hp / player.maxHp), 0x55dd55);
          if (player.hp <= 0) respawnPlayer();
        }
      }
    } else if (b.state === 'raid') {
      // 本丸（ストーブ）を襲う
      const sx = -b.g.position.x, sz = -b.g.position.z, sd = Math.hypot(sx, sz);
      const reach = STOVE_R * stove.scale.x + (b.boss ? 2.6 : 1.3);
      if (sd > reach) {
        moving = tryMoveBear(b, sx / sd * 2.2 * spd * dt, sz / sd * 2.2 * spd * dt);
        if (!moving && !b.atFence) moving = tryMoveBear(b, -sz / sd * 2.2 * spd * dt, sx / sd * 2.2 * spd * dt); // 回り込む
        faceTo(b.g, sx, sz, dt, 6);
      } else {
        faceTo(b.g, sx, sz, dt, 8);
        b.cd -= dt;
        if (b.cd <= 0) { b.cd = 1.6; damageStove(b.boss ? 6 : 2, b); }
      }
    } else {
      const tx = b.herd.tx + b.ox - b.g.position.x, tz = b.herd.tz + b.oz - b.g.position.z, td = Math.hypot(tx, tz);
      if (td > 0.3) {
        moving = tryMoveBear(b, tx / td * (b.wander || 1.3) * dt, tz / td * (b.wander || 1.3) * dt);
        faceTo(b.g, tx, tz, dt, 5);
      }
    }
    // 柵に止められたら柵を叩く
    if (b.atFence && !moving) {
      b.cd -= dt;
      b.g.position.y = Math.max(0, Math.sin(Math.max(0, b.cd - 0.9) * 10) * 0.25);
      if (b.cd <= 0) { b.cd = 1.2; damageFence(b.atFence, b.boss ? 10 : 2); }
    } else if (b.g.position.y > 0) b.g.position.y = 0;
    // 叩かれたら一瞬つぶれる・歩くと左右に揺れる
    if (b.squash > 0) {
      b.squash -= dt; const q = Math.max(0, b.squash) / 0.14;
      b.g.scale.set(b.baseS * (1 + 0.12 * q), b.baseS * (1 - 0.18 * q), b.baseS * (1 + 0.12 * q));
    }
    b.g.rotation.z = moving ? Math.sin(b.phase) * 0.08 : b.g.rotation.z * 0.8;
    // 歩きの脚
    b.phase += dt * (moving ? (b.legRate || 10) : 0);
    const s = moving ? Math.sin(b.phase) * 0.5 : 0;
    b.legs[0].rotation.x = s; b.legs[3].rotation.x = s; b.legs[1].rotation.x = -s; b.legs[2].rotation.x = -s;
  }
  // 白熊同士が重ならないように
  for (let i = 0; i < bears.length; i++) for (let j = i + 1; j < bears.length; j++) {
    const A = bears[i], C = bears[j];
    const a = A.g.position, c = C.g.position;
    const dx = c.x - a.x, dz = c.z - a.z, d = Math.hypot(dx, dz), want = (A.r + C.r) * 1.0;
    if (d > 0 && d < want) {
      const push = (want - d) * 0.5;
      tryMoveBear(A, -dx / d * push, -dz / d * push);
      tryMoveBear(C, dx / d * push, dz / d * push);
    }
  }
  // 補充
  spawnTimer -= dt;
  const living = bears.filter(b => b.alive).length;
  if (living <= (cyc.phase === 'night' ? 20 : bearTarget) - 5 && spawnTimer <= 0) { spawnHerd(6 + Math.floor(Math.random() * 5), false); spawnTimer = 1; }
  updateHerds(dt);
}
let spawnTimer = 0;
function respawnPlayer() {
  player.hp = player.maxHp;
  setBar(player.bar, 1);
  player.g.position.set(0, 0, 3);
  toast('ストーブで温まって復活！');
}

// ---------------- 木（拡張後） ----------------
const trees = [];
function makeTree(x, z) {
  const g = new THREE.Group();
  const top = new THREE.Group();
  if (JUNGLE) makePalm(top); else {
  top.add(mesh(new THREE.CylinderGeometry(0.16, 0.2, 0.7, 7), 0x7a4e2d, 0, 0.35, 0));
  const cones = [[1.0, 1.3, 1.0], [0.8, 1.1, 1.65], [0.55, 0.9, 2.25]];
  for (const [r, h, y] of cones) {
    top.add(mesh(new THREE.ConeGeometry(r, h, 8), 0x2f8a55, 0, y, 0));
    top.add(mesh(new THREE.ConeGeometry(r * 0.55, h * 0.35, 8), 0xffffff, 0, y + h * 0.36, 0));
  }
  }
  const stump = mesh(new THREE.CylinderGeometry(0.2, 0.24, 0.25, 7), 0x7a4e2d, 0, 0.12, 0);
  stump.visible = false;
  g.add(top, stump, blob(0.9));
  g.position.set(x, 0, z);
  scene.add(g);
  const t = { g, top, stump, hp: 3, alive: true, regrow: 0, shakeT: 0, claim: null };
  trees.push(t);
  return t;
}
let treeGrow = 1, forestBig = false;
// 森を広げる：敷地を東へ伸ばして木を18本足す
function growForest(instant) {
  forestBig = true;
  zone.maxX = 30;
  updateBaseGround(); rebuildFence(); pushBearsOut(); hideDecorInZone();
  addTower(30, -10, instant);
  for (let gx = 0; gx < 3; gx++) for (let gz = 0; gz < 6; gz++) {
    const t = makeTree(24.4 + gx * 1.9, -7.2 + gz * 2 + (gx % 2) * 0.6);
    if (!instant) pop(t.g);
  }
}
function hitTree(t, dmg, byPlayer) {
  if (!t.alive) return 0;
  t.hp -= dmg; t.shakeT = 0.2; sfx('hit');
  if (t.hp <= 0) {
    t.alive = false; t.top.visible = false; t.stump.visible = true; t.regrow = (trait().id === 'forest' ? 4 : 9) / treeGrow; stats.wood += 3;
    if (byPlayer) {
      for (let i = 0; i < 3; i++) {
        const a = Math.random() * Math.PI * 2;
        dropItem('wood', t.g.position.x, 1, t.g.position.z, Math.cos(a) * 1.5, 6, Math.sin(a) * 1.5);
      }
    }
    return 3;
  }
  return 0;
}
function updateTrees(dt) {
  for (const t of trees) {
    if (t.shakeT > 0) { t.shakeT -= dt; t.top.rotation.z = Math.sin(t.shakeT * 60) * 0.06; }
    if (!t.alive) {
      t.regrow -= dt;
      if (t.regrow <= 0) {
        t.alive = true; t.hp = 3; t.top.visible = true; t.stump.visible = false;
        t.top.scale.setScalar(0.01); pop(t.top);
      }
    }
  }
}

// ---------------- ポン！と出る演出 ----------------
const pops = [];
// 血しぶき・煙
const parts = [];
const bloodGeo = new THREE.BoxGeometry(0.14, 0.14, 0.14);
const bloodMat = new THREE.MeshBasicMaterial({ color: 0xe0303a });
const puffGeo = new THREE.SphereGeometry(0.5, 8, 6);
const puffMat = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x666666 });
const burstMats = new Map();
function burst(x, y, z, n, color = 0xe0303a) {
  if (!burstMats.has(color)) burstMats.set(color, new THREE.MeshBasicMaterial({ color }));
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(bloodGeo, burstMats.get(color));
    m.position.set(x, y, z);
    const a = Math.random() * Math.PI * 2, sp = 2 + Math.random() * 3;
    parts.push({ m, vx: Math.cos(a) * sp, vy: 3 + Math.random() * 3, vz: Math.sin(a) * sp, t: 0, life: 0.45, kind: 'blood' });
    scene.add(m);
  }
}
function puff(x, z, size = 1, n = 7) {
  for (let i = 0; i < n; i++) {
    const m = new THREE.Mesh(puffGeo, puffMat);
    const a = i / n * Math.PI * 2;
    m.position.set(x + Math.cos(a) * 0.4 * size, 0.4 * size, z + Math.sin(a) * 0.4 * size);
    parts.push({ m, vx: Math.cos(a) * 2.2 * size, vy: 0.8, vz: Math.sin(a) * 2.2 * size, t: 0, life: 0.55, kind: 'puff', size });
    scene.add(m);
  }
}
function updateParts(dt) {
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i]; p.t += dt;
    const k = p.t / p.life;
    if (k >= 1) { scene.remove(p.m); parts.splice(i, 1); continue; }
    if (p.kind === 'blood') {
      p.vy -= 20 * dt;
      p.m.scale.setScalar(1 - k * 0.7);
    } else {
      p.vx *= 1 - dt * 4; p.vz *= 1 - dt * 4;
      p.m.scale.setScalar(p.size * (0.6 + Math.sin(Math.min(1, k * 1.4) * Math.PI) * 0.9) * (1 - k * 0.5));
    }
    p.m.position.x += p.vx * dt; p.m.position.y = Math.max(0.05, p.m.position.y + p.vy * dt); p.m.position.z += p.vz * dt;
  }
}
function pop(obj, dur = 0.45) { obj.scale.setScalar(0.01); pops.push({ obj, t: 0, dur }); }
function updatePops(dt) {
  for (let i = pops.length - 1; i >= 0; i--) {
    const p = pops[i]; p.t += dt;
    const k = Math.min(1, p.t / p.dur);
    p.obj.scale.setScalar(Math.max(0.01, k < 0.5 ? k * 2 * 1.15 : 1 + (1 - k) * 0.3));
    if (k >= 1) { p.obj.scale.setScalar(1); pops.splice(i, 1); }
  }
}

// ---------------- 柵 ----------------
const fenceSides = new Set();
const fenceGaps = [];
const FENCE_MAX = 80;
const fenceHp = { N: FENCE_MAX, S: FENCE_MAX, W: FENCE_MAX, E: FENCE_MAX };
const fenceBroken = new Set();
const fenceBars = {};
function fenceSideMid(s) {
  if (s === 'N') return [(zone.minX + zone.maxX) / 2, zone.minZ];
  if (s === 'S') return [(zone.minX + zone.maxX) / 2, zone.maxZ];
  if (s === 'W') return [zone.minX, (zone.minZ + zone.maxZ) / 2];
  return [zone.maxX, (zone.minZ + zone.maxZ) / 2];
}
function damageFence(side, n) {
  if (fenceBroken.has(side)) return;
  fenceHp[side] = Math.max(0, fenceHp[side] - n * Math.pow(0.8, sk('fence')));
  sfx('hit');
  if (fenceHp[side] <= 0) {
    fenceBroken.add(side); rebuildFence();
    shake = Math.max(shake, 0.2);
    toast('💥 柵が壊された！ 白熊が入ってくる！');
  }
  updateFenceBars();
}
function updateFenceBars() {
  for (const s of ['N', 'S', 'W', 'E']) {
    const bar = fenceBars[s]; if (!bar) continue;
    bar.visible = fenceSides.has(s) && !fenceBroken.has(s) && fenceHp[s] < FENCE_MAX;
    if (bar.visible) setBar(bar, fenceHp[s] / FENCE_MAX, 0x5bd96a);
  }
}
// 柵をまたぐか判定。壊れていない柵ならその面を返す
function fenceBlock(ox, oz, nx, nz) {
  if (inZone(ox, oz, 0.2) || !inZone(nx, nz, 0.2)) return null;
  let side = null;
  if (oz < zone.minZ + 0.2) side = 'N'; else if (oz > zone.maxZ - 0.2) side = 'S';
  else if (ox < zone.minX + 0.2) side = 'W'; else if (ox > zone.maxX - 0.2) side = 'E';
  if (!side || !fenceSides.has(side) || fenceBroken.has(side)) return null;
  return side;
}
function updateFences(dt, raiding) {
  if (raiding) return;
  let changed = false;
  for (const s of ['N', 'S', 'W', 'E']) if (fenceHp[s] < FENCE_MAX) {
    fenceHp[s] = Math.min(FENCE_MAX, fenceHp[s] + dt * 15); changed = true;
    if (fenceBroken.has(s) && fenceHp[s] >= FENCE_MAX) { fenceBroken.delete(s); rebuildFence(); }
  }
  if (changed) updateFenceBars();
}
let fenceGroup = new THREE.Group();
scene.add(fenceGroup);
const postGeo = new THREE.CylinderGeometry(0.11, 0.13, 1.1, 6);
const capGeo = new THREE.SphereGeometry(0.15, 6, 4, 0, Math.PI * 2, 0, Math.PI / 2);
function rebuildFence() {
  scene.remove(fenceGroup);
  fenceGroup = new THREE.Group();
  const posts = [];
  const rails = [];
  const sides = {
    N: [[zone.minX, zone.minZ], [zone.maxX, zone.minZ]],
    S: [[zone.minX, zone.maxZ], [zone.maxX, zone.maxZ]],
    W: [[zone.minX, zone.minZ], [zone.minX, zone.maxZ]],
    E: [[zone.maxX, zone.minZ], [zone.maxX, zone.maxZ]],
  };
  for (const s of ['N', 'S', 'W', 'E']) {
    if (!fenceBars[s]) { fenceBars[s] = makeBar(3); fenceBars[s].visible = false; scene.add(fenceBars[s]); }
    const [mx, mz] = fenceSideMid(s); fenceBars[s].position.set(mx, 1.9, mz);
  }
  for (const s of fenceSides) {
    if (fenceBroken.has(s)) continue;
    const [[x1, z1], [x2, z2]] = sides[s];
    const len = Math.hypot(x2 - x1, z2 - z1), n = Math.round(len / 0.75);
    let run = null;
    for (let i = 0; i <= n; i++) {
      const x = x1 + (x2 - x1) * i / n, z = z1 + (z2 - z1) * i / n;
      const gap = s === 'S' && fenceGaps.some(g => Math.abs(g - x) < (shopLanes > 1 ? 1.8 : 1.4));
      if (gap) { if (run) { rails.push(run); run = null; } continue; }
      posts.push([x, z]);
      if (!run) run = { a: [x, z], b: [x, z] }; else run.b = [x, z];
    }
    if (run) rails.push(run);
  }
  const im = new THREE.InstancedMesh(postGeo, mat(0xb07a4a), posts.length);
  const ic = new THREE.InstancedMesh(capGeo, mat(JUNGLE ? 0x6b4a2b : 0xffffff), posts.length);
  const m4 = new THREE.Matrix4();
  posts.forEach(([x, z], i) => {
    m4.makeTranslation(x, 0.55, z); im.setMatrixAt(i, m4);
    m4.makeTranslation(x, 1.1, z); ic.setMatrixAt(i, m4);
  });
  fenceGroup.add(im, ic);
  for (const r of rails) {
    const dx = r.b[0] - r.a[0], dz = r.b[1] - r.a[1], len = Math.hypot(dx, dz);
    if (len < 0.1) continue;
    for (const y of [0.4, 0.8]) {
      const m = mesh(new THREE.BoxGeometry(len, 0.12, 0.08), 0xc98d55, (r.a[0] + r.b[0]) / 2, y, (r.a[1] + r.b[1]) / 2);
      m.rotation.y = -Math.atan2(dz, dx);
      fenceGroup.add(m);
    }
  }
  scene.add(fenceGroup);
}

// ---------------- 見張り台 ----------------
const towers = [];
function addTower(x, z, instant) {
  if (towers.some(t => t.x === x && t.z === z)) return;
  const g = new THREE.Group();
  for (const [lx, lz] of [[0.6, 0.6], [-0.6, 0.6], [0.6, -0.6], [-0.6, -0.6]])
    g.add(mesh(new THREE.CylinderGeometry(0.09, 0.11, 2.6, 6), 0x8a5a33, lx, 1.3, lz));
  g.add(mesh(new THREE.BoxGeometry(1.8, 0.18, 1.8), 0xb07a4a, 0, 2.6, 0));
  for (const [lx, lz, w, d] of [[0, 0.85, 1.8, 0.1], [0, -0.85, 1.8, 0.1], [0.85, 0, 0.1, 1.8], [-0.85, 0, 0.1, 1.8]])
    g.add(mesh(new THREE.BoxGeometry(w, 0.4, d), 0xc98d55, lx, 2.9, lz));
  const guard = makePerson(0x2f6fb5, 0x1f4f8a);
  guard.g.position.y = 2.7;
  const gun = makeGun(); guard.aR.add(gun); guard.aR.rotation.x = -1.4;
  g.add(guard.g);
  g.add(blob(1.3));
  g.position.set(x, 0, z);
  scene.add(g);
  if (!instant) pop(g);
  towers.push({ x, z, g, guard, cd: 0 });
}
function updateTowers(dt) {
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
const bulletGeo = new THREE.SphereGeometry(0.1, 6, 4);
const bulletMat = new THREE.MeshBasicMaterial({ color: 0xffe066 });
const bullets = [];
function shoot(from, bear, dmg) {
  const m = new THREE.Mesh(bulletGeo, bulletMat);
  m.position.copy(from); scene.add(m);
  bullets.push({ m, from: from.clone(), bear, t: 0, dmg });
  sfx('shot');
}
function updateBullets(dt) {
  for (let i = bullets.length - 1; i >= 0; i--) {
    const b = bullets[i]; b.t += dt;
    const k = Math.min(1, b.t / 0.12);
    tmpV.set(b.bear.g.position.x, 1, b.bear.g.position.z);
    b.m.position.lerpVectors(b.from, tmpV, k);
    if (k >= 1) {
      scene.remove(b.m); bullets.splice(i, 1);
      hitBear(b.bear, b.dmg, b.from.x, b.from.z);
    }
  }
}

// ---------------- お店（カウンター＋行列） ----------------
function zoneMarker(icon, color = 'rgba(255,255,255,0.9)') {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d');
  x.strokeStyle = color; x.lineWidth = 8; x.setLineDash([18, 12]);
  roundRect(x, 8, 8, 112, 112, 18); x.stroke();
  x.font = '56px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.globalAlpha = 0.75;
  x.fillText(icon, 64, 68);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 1.6).rotateX(-Math.PI / 2),
    new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false }));
  m.position.y = 0.05;
  return m;
}
const shops = {};
// お金の山：金額によらず約0.6秒で一気に吸い込む。山は残りに合わせて減って見える
const CASH_SEC = 0.6;
// from 円たまったら、その姿に換算して積み直す（unit = 1個の値打ち、cols×rows = 1段の並び）
const CASH_TIERS = [
  { type: 'cash', from: 0, unit: 3, max: 100, cols: 2, rows: 2, dx: 0.62, dz: 0.38 },
  { type: 'ingot', from: 300, unit: 50, max: 60, cols: 2, rows: 3, dx: 0.66, dz: 0.4, name: '🟨 お札が金の延べ棒になった！（1本 💵50）' },
  { type: 'gem', from: 3000, unit: 500, max: 60, cols: 3, rows: 3, dx: 0.5, dz: 0.5, name: '💎 金の延べ棒がダイヤになった！（1個 💵500）' },
  { type: 'crystal', from: 30000, unit: 5000, max: 24, cols: 2, rows: 2, dx: 0.68, dz: 0.68, name: '🔮 ダイヤが虹の結晶になった！（1個 💵5000）' },
  { type: 'crown', from: 300000, unit: 50000, max: 24, cols: 2, rows: 2, dx: 0.74, dz: 0.74, name: '👑 虹の結晶が王冠になった！（1個 💵5万）' },
];
function cashTier(cash) { let k = 0; while (k + 1 < CASH_TIERS.length && cash >= CASH_TIERS[k + 1].from) k++; return k; }
function cashPile(s) {
  const t = CASH_TIERS[s.tier || 0], n = Math.min(t.max, Math.ceil(s.cash / t.unit));
  return s.takeRate ? Math.min(n, Math.ceil(s.takeN * Math.min(1, s.cash / s.takeCash))) : n;
}
function cashSpotOf(s, i, out = new THREE.Vector3()) {
  const t = CASH_TIERS[s.tier || 0], per = t.cols * t.rows, r = i % per;
  return out.set(s.cashPos.x + (r % t.cols - (t.cols - 1) / 2) * t.dx, 0.06 + Math.floor(i / per) * ITEM[t.type].h, s.cashPos.z + (Math.floor(r / t.cols) - (t.rows - 1) / 2) * t.dz);
}
const toldTier = new Set();
function syncCashPile(s) {
  // 拾っている間は姿を変えない（ダイヤが途中で延べ棒に戻って増えて見えるのを防ぐ）
  const k = s.takeRate ? s.tier : cashTier(s.cash), t = CASH_TIERS[k], up = s.tier !== undefined && k > s.tier;
  if (k !== s.tier) {
    while (s.cashMeshes.length) giveItemMesh(CASH_TIERS[s.tier].type, s.cashMeshes.pop());
    s.tier = k;
  }
  const n = cashPile(s);
  while (s.cashMeshes.length < n) {
    const m = takeItemMesh(t.type);
    cashSpotOf(s, s.cashMeshes.length, m.position);
    s.cashMeshes.push(m);
    if (up) pop(m, 0.35);
  }
  while (s.cashMeshes.length > n) giveItemMesh(t.type, s.cashMeshes.pop());
  if (up) {
    puff(s.cashPos.x, s.cashPos.z, 1, 6); sfx('sell');
    if (!toldTier.has(k)) { toldTier.add(k); toast(t.name); }
  }
}
function shineCash() { ITEM.crystal.mat.color.setHSL((clock * 0.12) % 1, 0.75, 0.68); ITEM.crystal.mat.emissive.setHSL((clock * 0.12) % 1, 0.8, 0.22); }
function collectCash(s, dt) {
  const pp = player.g.position;
  if (s.cash <= 0 || Math.hypot(pp.x - s.cashPos.x, pp.z - s.cashPos.z) > 2 * rangeK()) { if (s.takeRate) { s.takeRate = 0; s.syncCash(); } s.cashT = 0; return; }
  const rate = Math.max(60, s.cash / CASH_SEC);
  if (!s.takeRate || rate > s.takeRate) { s.takeRate = 0; s.takeN = cashPile(s); s.takeCash = s.cash; s.takeRate = rate; }
  s.cashT -= dt;
  while (s.cashT <= 0 && s.cash > 0) {
    s.cashT += 0.03;
    const chunk = Math.min(s.cash, Math.ceil(s.takeRate * 0.03)), before = s.cashMeshes.length;
    s.cash -= chunk; s.syncCash();
    // 減った分の束がまとめて飛ぶ（最大4つ）。金額は最初の1つに載せる
    const n = Math.max(1, Math.min(4, before - s.cashMeshes.length)), type = CASH_TIERS[s.tier].type;
    for (let k = 0; k < n; k++) fly(type, s.cashSpot(s.cashMeshes.length + k), (o) => player.stack.topWorld('cash', o), 0.2 + k * 0.03,
      k ? null : () => { S.money += chunk; syncPlayer(); sfx('coin'); }, 1.0 + k * 0.3);
  }
}
// 売り場の列：全部の売り場に同時に効く（1〜3列）
let shopLanes = 1;
const LANE_GAP = 1.15, LANE_MAX = [11, 11, 8, 6];
function setLanes(n) {
  shopLanes = Math.max(shopLanes, n);
  for (const s of Object.values(shops)) { s.syncLanes(); }
  rebuildFence();
}
class Shop {
  constructor(item, x, z, price) {
    this.item = item; this.price = price; this.x = x; this.z = z;
    this.stock = 0; this.cash = 0; this.reserved = 0;
    this.stockMeshes = []; this.cashMeshes = [];
    this.lanes = [{ q: [], saleT: 0 }]; this.leaving = [];
    this.spawnT = 0; this.dropT = 0; this.cashT = 0; this.fast = false;
    this.drop = new THREE.Vector3(x, 0, z - 1.35);
    this.cashPos = new THREE.Vector3(x + 2.1, 0, z - 1.3);
    const g = new THREE.Group();
    const stand = new THREE.Group(); this.stand = stand; g.add(stand);
    stand.add(mesh(new THREE.BoxGeometry(2.4, 0.85, 1.0), 0xa8744a, 0, 0.42, 0));
    stand.add(mesh(new THREE.BoxGeometry(2.6, 0.1, 1.15), 0xd9a46d, 0, 0.88, 0));
    for (const px of [-1.15, 1.15]) stand.add(mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.6, 6), 0x7a5232, px, 1.6, 0.4));
    stand.add(mesh(new THREE.BoxGeometry(2.5, 0.35, 0.08), ({ meat: 0xd94a4a, wood: 0x3f8f5a, cooked: 0xe67e22 })[item], 0, 2.35, 0.4));
    const sign = makeSprite(bubbleTex(ICON_ITEM[item]), 1.1, 0.55);
    sign.position.set(0, 3.1, 0.1); g.add(sign);
    g.add(blob(1.4));
    g.position.set(x, 0, z);
    scene.add(g);
    this.g = g;
    this.dropMark = zoneMarker(ICON_ITEM[item]); this.dropMark.position.set(x, 0.05, z - 1.35);
    this.cashMark = zoneMarker('💵'); this.cashMark.position.set(x + 2.1, 0.05, z - 1.3);
    scene.add(this.dropMark, this.cashMark);
    this.syncLanes();
  }
  syncLanes() {
    while (this.lanes.length < shopLanes) this.lanes.push({ q: [], saleT: 0 });
    this.stand.scale.x = this.lanes.length > 1 ? 1.34 : 1;
    this.stockMeshes.forEach((m, i) => this.tableTop(i, m.position));
  }
  slot(i, l = 0) { return [this.x + (l - (this.lanes.length - 1) / 2) * LANE_GAP, this.z + 1.5 + i * 1.05]; }
  tableTop(i, out = new THREE.Vector3()) {
    const layer = Math.floor(i / 6), r = i % 6;
    const col = r % 3, row = Math.floor(r / 3);
    const h = ITEM[this.item].h;
    return out.set(this.x + (col - 1) * 0.65 * this.stand.scale.x, 0.98 + layer * h, this.z + (row - 0.5) * 0.44);
  }
  syncStock() {
    const n = Math.min(this.stock, 36);
    while (this.stockMeshes.length < n) {
      const m = new THREE.Mesh(ITEM[this.item].geo, mat(ITEM[this.item].color));
      this.tableTop(this.stockMeshes.length, m.position);
      scene.add(m); this.stockMeshes.push(m);
    }
    while (this.stockMeshes.length > n) scene.remove(this.stockMeshes.pop());
  }
  cashSpot(i, out) { return cashSpotOf(this, i, out); }
  syncCash() { syncCashPile(this); }
  // 閉店：台と列をなくし、残りの品とお金は焼き台・焼き肉屋へ移す（焼き肉屋ができたら生肉は売らない）
  close() {
    if (this.closed) return;
    this.closed = true;
    this.g.visible = this.dropMark.visible = this.cashMark.visible = false;
    for (const L of this.lanes) for (const c of L.q) { c.leaveT = 0; c.bubble.visible = false; this.leaving.push(c); }
    this.lanes.forEach(L => { L.q = []; });
    const k = fenceGaps.indexOf(this.x); if (k >= 0) fenceGaps.splice(k, 1);
    rebuildFence();
    for (const w of workers) if (w.kind === 'cashier') placeCashier(w);
  }
  moveOut() {
    if (this.stock > 0 && grill) { grill.raw += this.stock; this.stock = 0; this.syncStock(); grill.sync(); }
    if (this.cash > 0 && shops.cooked) { shops.cooked.cash += this.cash; this.cash = 0; this.syncCash(); shops.cooked.syncCash(); }
  }
  // 荷物を受け取る（プレイヤーや作業員から）
  receive(fromPos) {
    if (this.closed && grill) { grill.receive(fromPos); return; }
    const idx = this.stock + this.reserved;
    this.reserved++;
    const to = this.tableTop(Math.min(idx, 35));
    fly(this.item, fromPos, (o) => o.copy(to), 0.22, () => { this.reserved--; this.stock++; this.syncStock(); }, 1.2);
  }
  serve(dt) {
    // 客を呼ぶ
    this.spawnT -= dt;
    // 一番短い列に並ぶ
    let li = 0; this.lanes.forEach((L, i) => { if (L.q.length < this.lanes[li].q.length) li = i; });
    if (this.spawnT <= 0 && this.lanes[li].q.length < LANE_MAX[this.lanes.length]) {
      this.spawnT = 0.9 / this.lanes.length;
      const p = makePerson(({ meat: 0xc0392b, wood: 0x7d4fa0, cooked: 0x2c7fb8 })[this.item], 0x5a1d1d, 0xffe0e0);
      const [sx, sz] = this.slot(this.lanes[li].q.length + 2, li);
      p.g.position.set(sx + 2.5, 0, sz + 1.5);
      scene.add(p.g);
      const want = this.item === 'meat' ? 2 + Math.floor(Math.random() * 4) : 2 + Math.floor(Math.random() * 3);
      const bubble = makeSprite(bubbleTex(`${ICON_ITEM[this.item]}${want}`), this.lanes.length > 1 ? 1.0 : 1.2, this.lanes.length > 1 ? 0.5 : 0.6);
      bubble.position.y = 2.25; bubble.visible = false; p.g.add(bubble);
      this.lanes[li].q.push({ p, want, got: 0, coming: 0, bubble, shownLeft: -1 });
    }
    this.lanes.forEach((lane, l) => {
    // 並ぶ
    lane.q.forEach((c, i) => {
      const [tx, tz] = this.slot(i, l);
      const left = walkTo(c.p.g, tx, tz, 2.6, dt);
      animPerson(c.p, left > 0.06 ? 2.6 : 0, dt);
      if (left <= 0.06) faceTo(c.p.g, 0, -1, dt, 8);
      c.arrived = left <= 0.06;
    });
    // 先頭の客に売る
    const c = lane.q[0];
    if (c && c.arrived) {
      const remain = c.want - c.got;
      if (c.shownLeft !== remain) {
        c.shownLeft = remain;
        c.bubble.material.map = bubbleTex(`${ICON_ITEM[this.item]}${remain}`);
        c.bubble.visible = true;
      }
      lane.saleT -= dt;
      if (lane.saleT <= 0 && this.stock > 0 && c.got + c.coming < c.want) {
        lane.saleT = this.fast ? 0.1 : 0.22;
        this.stock--; this.syncStock();
        c.coming++;
        const from = this.tableTop(this.stock);
        fly(this.item, from, (o) => o.set(c.p.g.position.x, 1.0, c.p.g.position.z), 0.2, () => { c.coming--; c.got++; sfx('pop'); }, 0.8);
      }
      if (c.got >= c.want) {
        lane.q.shift();
        const pay = Math.round(c.want * this.price * saleMul(this.item)); stats.sold += pay;
        c.bubble.material = c.bubble.material.clone();
        c.bubble.material.map = bubbleTex('✅', '#ffffff');
        const pieces = Math.min(c.want, 5);
        for (let k = 0; k < pieces; k++) {
          const share = Math.floor(pay / pieces) + (k < pay % pieces ? 1 : 0);
          const from = new THREE.Vector3(c.p.g.position.x, 1.2, c.p.g.position.z);
          setTimeout(() => fly('cash', from, (o) => this.cashSpot(this.cashMeshes.length, o), 0.3,
            () => { this.cash += share; this.syncCash(); sfx('coin'); }, 1.6), k * 60);
        }
        sfx('sell');
        c.leaveT = 0;
        this.leaving.push(c);
      }
    }
    });
  }
  update(dt) {
    if (this.closed) this.moveOut(); else this.serve(dt);
    // 帰る客
    for (let i = this.leaving.length - 1; i >= 0; i--) {
      const L = this.leaving[i]; L.leaveT += dt;
      const left = walkTo(L.p.g, this.x - 6, this.z + 4, 2.8, dt);
      animPerson(L.p, 2.8, dt);
      if (L.leaveT > 0.8) L.bubble.visible = false;
      if (left < 0.1 || L.leaveT > 6) { scene.remove(L.p.g); this.leaving.splice(i, 1); }
    }
    if (this.closed) return;
    // プレイヤーが近くにいれば荷物を置く・お金を拾う
    const pp = player.g.position;
    if (Math.hypot(pp.x - this.drop.x, pp.z - this.drop.z) < 1.25 && S[this.item] > 0 && !(this.item === 'meat' && grill && shops.cooked)) {
      this.dropT -= dt;
      while (this.dropT <= 0 && S[this.item] > 0) {
        this.dropT += 0.035;
        const from = player.stack.topWorld(this.item);
        S[this.item]--; syncPlayer();
        this.receive(from);
        sfx('pay');
      }
    } else this.dropT = 0;
    collectCash(this, dt);
  }
}

// ---------------- 作業員 ----------------
const workers = [];
const WORKER_COLOR = { carrier: 0x2f6fb5, hunter: 0x51606f, lumberjack: 0x3f8f5a, cashier: 0xf2b134, server: 0xe67e22, miner: 0x8c6d3f };
function placeCashier(w) {
  const s = shops.meat && !shops.meat.closed ? shops.meat : shops.cooked;
  if (!s) return;
  w.g.position.set(s.x - 1.5, 0, s.z - 0.8);
  s.fast = true;
}
function addWorker(kind, instant) {
  const p = makePerson(WORKER_COLOR[kind], 0x1f3550, 0xffffff);
  const w = { kind, p, g: p.g, carry: { meat: 0, wood: 0, cooked: 0, gold: 0 }, target: null, cd: 0, t: 0 };
  w.stack = new Stack(p.g, 0.75, -0.45);
  if (kind === 'hunter' || kind === 'lumberjack' || kind === 'miner') { const axe = makeAxe(); p.aR.add(axe); addTrail(p); }
  if (kind === 'cashier') {
    placeCashier(w);
  } else if (kind === 'miner') p.g.position.set(6, 0, -11);
  else p.g.position.set(1.5, 0, 2.5);
  scene.add(p.g);
  if (!instant) pop(p.g);
  workers.push(w);
}
function updateWorkers(dtAll) {
  for (const w of workers) {
    const dt = dtAll * Math.min(3, 1 + 0.2 * (craft[w.kind] || 0));
    const pos = w.g.position;
    let speed = 0;
    if (w.kind === 'cashier') { faceTo(w.g, 1, 0.3, dt); animPerson(w.p, 0, dt); continue; }
    if (w.kind === 'carrier') {
      const shop = shops.meat;
      const total = w.carry.meat;
      const CAP = carrierLv ? 30 : 15, SPD = carrierLv ? 5.8 : 4.6, VAC = carrierLv ? 2.8 : 1.6;
      if (w.target && (!w.target.alive || w.target.claim !== w)) w.target = null;
      // 近くの肉はまとめて吸い寄せる
      if (total < CAP && !w.delivering) {
        let n = 0;
        for (let j = groundItems.length - 1; j >= 0 && n < 2; j--) {
          const it = groundItems[j];
          if (it.type !== 'meat' || !it.settled || (it.claim && it.claim !== w)) continue;
          if (Math.hypot(it.m.position.x - pos.x, it.m.position.z - pos.z) > VAC) continue;
          if (w.target === it) w.target = null;
          const from = it.m.position.clone(); removeGround(it); n++;
          w.coming = (w.coming || 0) + 1;
          fly('meat', from, (o) => w.stack.topWorld('meat', o), 0.22, () => { w.coming--; w.carry.meat++; w.stack.sync(w.carry); }, 1.0);
        }
      }
      if (total < CAP && !w.delivering) {
        if (!w.target) {
          let best = null, bd = 1e9;
          for (const it of groundItems) if (it.type === 'meat' && it.settled && !it.claim) {
            const d = Math.hypot(it.m.position.x - pos.x, it.m.position.z - pos.z);
            if (d < bd) { bd = d; best = it; }
          }
          if (best) { best.claim = w; w.target = best; }
        }
      }
      if (!w.target && total > 0 && total < CAP && !w.delivering && !groundItems.some(it => it.type === 'meat' && it.settled && !it.claim)) w.delivering = true;
      if (w.target && total < CAP && !w.delivering) {
        const left = walkTo(w.g, w.target.m.position.x, w.target.m.position.z, SPD, dt, 0.4);
        speed = SPD;
        if (left <= 0.45) { removeGround(w.target); w.target = null; w.carry.meat++; w.stack.sync(w.carry); sfx('pop'); }
      } else if (total > 0 && shop) {
        if (!w.delivering) w.dest = hopper ? hopper : (grill && shops.cooked) ? grill : shop; // 回収所があればそこへ
        w.delivering = true;
        const dshop = w.dest || shop;
        const left = walkTo(w.g, dshop.drop.x - 0.5, dshop.drop.z, SPD, dt, 0.1);
        speed = left > 0.1 ? SPD : 0;
        if (left <= 0.15) {
          w.cd -= dt;
          if (w.cd <= 0) {
            w.cd = 0.06;
            const from = w.stack.topWorld('meat');
            w.carry.meat--; w.stack.sync(w.carry);
            (w.dest || shop).receive(from);
            if (w.carry.meat <= 0) w.delivering = false;
          }
        }
      } else {
        w.delivering = false;
        if (shop) { const k = workers.filter(o => o.kind === 'carrier').indexOf(w); const l = walkTo(w.g, shop.drop.x - 1.5 - (k % 5) * 0.85, shop.drop.z - 1.5 + Math.floor(k / 5) * 0.85, 3, dt, 0.1); speed = l > 0.1 ? 3 : 0; }
      }
    } else if (w.kind === 'server') {
      speed = updateServer(w, dt);
    } else if (w.kind === 'miner') {
      speed = updateMiner(w, dt);
    } else if (w.kind === 'hunter') {
      if (!w.target || !w.target.alive) {
        let best = null, bd = 1e9;
        for (const b of bears) if (b.alive) {
          // 他の狩人が狙っている敵は後回し（みんなで同じ1頭に群がらない）
          const d = Math.hypot(b.g.position.x - pos.x, b.g.position.z - pos.z) + (b.hunter && b.hunter !== w && b.hunter.target === b ? 12 : 0);
          if (d < bd) { bd = d; best = b; }
        }
        w.target = best; if (best) best.hunter = w;
      }
      if (w.target) {
        const bp = w.target.g.position;
        const left = walkTo(w.g, bp.x, bp.z, 3.6, dt, 1.4);
        speed = left > 1.45 ? 3.6 : 0;
        w.cd -= dt;
        if (left <= 1.5 && w.cd <= 0) {
          w.cd = 0.75; w.p.swing = 0.22;
          faceTo(w.g, bp.x - pos.x, bp.z - pos.z, 1, 1);
          hitBear(w.target, 1, pos.x, pos.z);
        }
      }
    } else if (w.kind === 'lumberjack') {
      const shop = shops.wood;
      const dest = shop ? shop.drop : woodPile;
      if (w.carry.wood >= (forestBig ? 18 : 9) || (w.delivering && w.carry.wood > 0)) {
        w.delivering = true;
        const left = walkTo(w.g, dest.x + 0.5, dest.z, 4, dt, 0.1);
        speed = left > 0.1 ? 4 : 0;
        if (left <= 0.15) {
          w.cd -= dt;
          if (w.cd <= 0) {
            w.cd = 0.06;
            const from = w.stack.topWorld('wood');
            w.carry.wood--; w.stack.sync(w.carry);
            if (shop) shop.receive(from);
            else {
              const a = Math.random() * 6;
              const it = dropItem('wood', from.x, from.y, from.z, Math.cos(a) * 0.8, 3, Math.sin(a) * 0.8);
              void it;
            }
            if (w.carry.wood <= 0) w.delivering = false;
          }
        }
      } else {
        w.delivering = false;
        if (!w.target || !w.target.alive || (w.target.claim && w.target.claim !== w)) {
          let best = null, bd = 1e9;
          for (const t of trees) if (t.alive && (!t.claim || t.claim === w)) {
            const d = Math.hypot(t.g.position.x - pos.x, t.g.position.z - pos.z);
            if (d < bd) { bd = d; best = t; }
          }
          if (w.target && w.target.claim === w) w.target.claim = null;
          w.target = best; if (best) best.claim = w;
        }
        if (w.target) {
          const tp = w.target.g.position;
          const left = walkTo(w.g, tp.x, tp.z, 3.6, dt, 1.0);
          speed = left > 1.05 ? 3.6 : 0;
          w.cd -= dt;
          if (left <= 1.1 && w.cd <= 0) {
            w.cd = 0.7; w.p.swing = 0.22;
            const got = hitTree(w.target, 1, false);
            if (got) { w.carry.wood += got; w.stack.sync(w.carry); w.target.claim = null; w.target = null; }
          }
        }
      }
    }
    w.stack.update(dt, 0, speed);
    animPerson(w.p, speed, dt);
  }
}
const woodPile = new THREE.Vector3(9.5, 0, 2.5);

// ================= 追加：焼き台・焼き肉屋 =================
let grill = null;
class Grill {
  constructor(x, z) {
    this.x = x; this.z = z; this.raw = 0; this.cooked = 0; this.reserved = 0; this.coming = 0;
    this.cookT = 0; this.dropT = 0; this.pickT = 0;
    this.drop = new THREE.Vector3(x, 0, z - 1.5);
    this.output = new THREE.Vector3(x + 1.9, 0, z);
    this.rawMeshes = []; this.cookedMeshes = [];
    const g = new THREE.Group();
    g.add(mesh(new THREE.BoxGeometry(1.9, 0.8, 1.2), 0x4a4f57, 0, 0.4, 0));
    const fire = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.08, 1.0),
      new THREE.MeshLambertMaterial({ color: 0xff8a2a, emissive: 0xff5a00, emissiveIntensity: 0.9 }));
    fire.position.y = 0.82; g.add(fire);
    for (let k = -3; k <= 3; k++) g.add(mesh(new THREE.BoxGeometry(0.05, 0.05, 1.1), 0x1e2126, k * 0.25, 0.88, 0));
    g.add(mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.4, 8), 0x3a3f46, 0.7, 1.3, -0.45));
    const sign = makeSprite(bubbleTex('🔥🍖'), 1.3, 0.65); sign.position.set(0, 2.4, 0); g.add(sign);
    g.add(blob(1.3));
    g.position.set(x, 0, z);
    scene.add(g);
    this.g = g; this.fire = fire;
    const m1 = zoneMarker('🥩'); m1.position.set(this.drop.x, 0.05, this.drop.z);
    const m2 = zoneMarker('🍖'); m2.position.set(this.output.x, 0.05, this.output.z);
    scene.add(m1, m2);
  }
  topSpot(i, out = new THREE.Vector3()) {
    const r = i % 8;
    return out.set(this.x + (r % 4 - 1.5) * 0.42, 0.98 + Math.floor(i / 8) * 0.2, this.z + (Math.floor(r / 4) - 0.5) * 0.45);
  }
  outSpot(i, out = new THREE.Vector3()) {
    const layer = Math.floor(i / 4), r = i % 4;
    return out.set(this.output.x + (r % 2 - 0.5) * 0.6, 0.12 + layer * ITEM.cooked.h, this.output.z + (Math.floor(r / 2) - 0.5) * 0.44);
  }
  sync() {
    const n1 = Math.min(this.raw, 16), n2 = Math.min(this.cooked, 60);
    while (this.rawMeshes.length < n1) { const m = new THREE.Mesh(ITEM.meat.geo, mat(ITEM.meat.color)); this.topSpot(this.rawMeshes.length, m.position); scene.add(m); this.rawMeshes.push(m); }
    while (this.rawMeshes.length > n1) scene.remove(this.rawMeshes.pop());
    while (this.cookedMeshes.length < n2) { const m = new THREE.Mesh(ITEM.cooked.geo, mat(ITEM.cooked.color)); this.outSpot(this.cookedMeshes.length, m.position); scene.add(m); this.cookedMeshes.push(m); }
    while (this.cookedMeshes.length > n2) scene.remove(this.cookedMeshes.pop());
  }
  receive(from) {
    const to = this.topSpot(Math.min(this.raw + this.reserved, 15));
    this.reserved++;
    fly('meat', from, (o) => o.copy(to), 0.22, () => { this.reserved--; this.raw++; this.sync(); }, 1.2);
  }
  takeOne(toFn, onDone) {
    if (this.cooked <= 0) return false;
    this.cooked--; this.sync();
    fly('cooked', this.outSpot(this.cookedMeshes.length), toFn, 0.22, onDone, 1.0);
    return true;
  }
  update(dt) {
    this.fire.material.emissiveIntensity = this.raw > 0 ? 0.8 + Math.sin(clock * 20) * 0.3 : 0.3;
    if (this.raw > 0) {
      this.cookT -= dt;
      if (this.cookT <= 0) {
        this.cookT = 0.15;
        this.raw--; this.sync();
        this.coming++;
        const to = this.outSpot(Math.min(this.cooked + this.coming, 59));
        fly('cooked', this.topSpot(this.raw), (o) => o.copy(to), 0.3, () => { this.coming--; this.cooked++; this.sync(); sfx('pop'); }, 1.0);
      }
    }
    const pp = player.g.position;
    if (Math.hypot(pp.x - this.drop.x, pp.z - this.drop.z) < 1.25 && S.meat > 0) {
      this.dropT -= dt;
      while (this.dropT <= 0 && S.meat > 0) {
        this.dropT += 0.035;
        const from = player.stack.topWorld('meat');
        S.meat--; syncPlayer(); this.receive(from); sfx('pay');
      }
    } else this.dropT = 0;
    if (Math.hypot(pp.x - this.output.x, pp.z - this.output.z) < 1.25 && this.cooked > 0 && carried() < player.cap) {
      this.pickT -= dt;
      while (this.pickT <= 0 && this.cooked > 0 && carried() < player.cap) {
        this.pickT += 0.04;
        player.incoming++;
        this.takeOne((o) => player.stack.topWorld('cooked', o), () => { player.incoming--; S.cooked++; syncPlayer(); sfx('pop'); });
      }
    } else this.pickT = 0;
  }
}
function addGrill(instant) {
  grill = new Grill(4.6, 2.4);
  if (!instant) pop(grill.g);
  document.getElementById('r-cooked').classList.remove('hide');
}
// 店員：焼き台の焼き肉を焼き肉屋へ運ぶ
function updateServer(w, dt) {
  const shop = shops.cooked;
  if (!grill || !shop) return 0;
  if (w.carry.cooked >= 8 || (w.delivering && w.carry.cooked > 0) || (grill.cooked === 0 && w.carry.cooked > 0)) {
    w.delivering = true;
    const left = walkTo(w.g, shop.drop.x - 0.5, shop.drop.z, 4, dt, 0.1);
    if (left <= 0.15) {
      w.cd -= dt;
      if (w.cd <= 0) {
        w.cd = 0.06;
        const from = w.stack.topWorld('cooked');
        w.carry.cooked--; w.stack.sync(w.carry);
        shop.receive(from);
        if (w.carry.cooked <= 0) w.delivering = false;
      }
      return 0;
    }
    return 4;
  }
  w.delivering = false;
  const left = walkTo(w.g, grill.output.x + 0.6, grill.output.z + 0.3, 4, dt, 0.1);
  if (left <= 0.15) {
    w.cd -= dt;
    if (w.cd <= 0 && grill.cooked > 0) {
      w.cd = 0.08;
      w.coming = (w.coming || 0) + 1;
      grill.takeOne((o) => w.stack.topWorld('cooked', o), () => { w.coming--; w.carry.cooked++; w.stack.sync(w.carry); });
    }
    return 0;
  }
  return 4;
}

// ================= 追加：鉱山・トロッコ・金 =================
let mine = null;
const ORE_SPOTS = [[2, -13], [4.4, -15.6], [6.2, -12.6], [8.3, -15.2], [10.2, -12.8], [2.6, -17], [6.8, -17.2], [11, -16.6]];
const oreGeo = new THREE.DodecahedronGeometry(0.9, 0);
const nuggetGeo = new THREE.BoxGeometry(0.22, 0.22, 0.22);
function makeOre(x, z) {
  const g = new THREE.Group();
  const top = new THREE.Group();
  const r = mesh(oreGeo, 0x8f98a3, 0, 0.55, 0); r.scale.set(1.25, 0.85, 1.1); top.add(r);
  for (const [nx, ny, nz] of [[0.6, 0.8, 0.4], [-0.5, 0.95, 0.3], [0.1, 1.2, -0.3], [-0.2, 0.6, 0.8], [0.7, 0.5, -0.4]]) {
    const n = new THREE.Mesh(nuggetGeo, new THREE.MeshLambertMaterial({ color: 0xffc83a, emissive: 0x6a4a00 }));
    n.position.set(nx, ny, nz); n.rotation.set(nx, ny, nz); top.add(n);
  }
  const rubble = mesh(new THREE.CylinderGeometry(0.6, 0.8, 0.2, 7), 0x8f98a3, 0, 0.1, 0); rubble.visible = false;
  g.add(top, rubble, blob(1.1));
  g.position.set(x, 0, z);
  scene.add(g);
  return { g, top, rubble, hp: 4, alive: true, regrow: 0, shakeT: 0, claim: null, spinCd: 0 };
}
function hitOre(o, dmg, drop) {
  if (!o.alive) return 0;
  o.hp -= dmg; o.shakeT = 0.2; sfx('hit');
  if (o.hp <= 0) {
    o.alive = false; o.top.visible = false; o.rubble.visible = true; o.regrow = trait().id === 'gold' ? 6 : 12; stats.gold += 2;
    if (drop) for (let i = 0; i < 2; i++) {
      const a = Math.random() * Math.PI * 2;
      dropItem('gold', o.g.position.x, 1, o.g.position.z, Math.cos(a) * 1.5, 6, Math.sin(a) * 1.5);
    }
    return 2;
  }
  return 0;
}
class Mine {
  constructor(instant) {
    this.ores = ORE_SPOTS.map(([x, z]) => { const o = makeOre(x, z); if (!instant) pop(o.g); return o; });
    this.path = [new THREE.Vector3(14, 0, -14), new THREE.Vector3(20, 0, -14), new THREE.Vector3(20, 0, -3.5)];
    this.segLen = [6, 10.5]; this.L = 16.5;
    // 線路
    const rails = new THREE.Group();
    for (let k = 0; k < 2; k++) {
      const a = this.path[k], b = this.path[k + 1];
      const dx = b.x - a.x, dz = b.z - a.z, len = Math.hypot(dx, dz), ang = -Math.atan2(dz, dx);
      for (const off of [-0.35, 0.35]) {
        const r = mesh(new THREE.BoxGeometry(len + 0.7, 0.08, 0.08), 0x5d6672, (a.x + b.x) / 2 + Math.sin(-ang) * 0 + (dz ? off : 0), 0.1, (a.z + b.z) / 2 + (dx ? off : 0));
        r.rotation.y = ang; rails.add(r);
      }
      const n = Math.round(len / 0.7);
      for (let i = 0; i <= n; i++) {
        const sl = mesh(new THREE.BoxGeometry(0.22, 0.06, 1.0), 0x7a5232, a.x + dx * i / n, 0.05, a.z + dz * i / n);
        sl.rotation.y = ang; rails.add(sl);
      }
    }
    scene.add(rails);
    // トロッコ
    const cart = new THREE.Group();
    cart.add(mesh(new THREE.BoxGeometry(1.2, 0.5, 0.9), 0x7a5232, 0, 0.5, 0));
    cart.add(mesh(new THREE.BoxGeometry(1.3, 0.1, 1.0), 0x5d6672, 0, 0.78, 0));
    for (const [wx, wz] of [[0.4, 0.42], [-0.4, 0.42], [0.4, -0.42], [-0.4, -0.42]])
      cart.add(mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.08, 10).rotateX(Math.PI / 2), 0x2b2f36, wx, 0.18, wz));
    cart.add(blob(0.8));
    scene.add(cart);
    this.cart = { g: cart, s: 0, state: 'wait', count: 0, coming: 0, idle: 0, meshes: [] };
    this.loadPos = new THREE.Vector3(14, 0, -12.4);
    // 金の買取所
    const st = new THREE.Group();
    st.add(mesh(new THREE.BoxGeometry(2.2, 1.6, 1.6), 0xa8744a, 0, 0.8, 0));
    st.add(mesh(new THREE.ConeGeometry(1.7, 0.9, 4), 0x6b3a2a, 0, 2.05, 0)).rotation.y = Math.PI / 4;
    const sign = makeSprite(bubbleTex('🪙→💵'), 1.4, 0.7); sign.position.y = 3.1; st.add(sign);
    st.add(blob(1.6));
    st.position.set(21.0, 0, -1.6);
    scene.add(st);
    if (!instant) { pop(st); pop(cart); }
    this.cash = 0; this.cashMeshes = []; this.cashT = 0; this.loadT = 0;
    this.cashPos = new THREE.Vector3(18.0, 0, -2.0);
    const m1 = zoneMarker('🪙'); m1.position.set(this.loadPos.x, 0.05, this.loadPos.z);
    const m2 = zoneMarker('💵'); m2.position.set(this.cashPos.x, 0.05, this.cashPos.z);
    scene.add(m1, m2);
    this.placeCart();
  }
  posAt(s, out) {
    if (s <= this.segLen[0]) return out.lerpVectors(this.path[0], this.path[1], s / this.segLen[0]);
    return out.lerpVectors(this.path[1], this.path[2], Math.min(1, (s - this.segLen[0]) / this.segLen[1]));
  }
  placeCart() {
    const c = this.cart;
    this.posAt(c.s, c.g.position);
    c.g.rotation.y = c.s < this.segLen[0] ? 0 : Math.PI / 2;
    const n = Math.min(c.count, 16);
    while (c.meshes.length < n) { const m = new THREE.Mesh(ITEM.gold.geo, mat(ITEM.gold.color)); const i = c.meshes.length; m.position.set((i % 2 - 0.5) * 0.5, 0.82 + Math.floor(i / 4) * 0.2, (Math.floor(i / 2) % 2 - 0.5) * 0.36); c.g.add(m); c.meshes.push(m); }
    while (c.meshes.length > n) c.g.remove(c.meshes.pop());
  }
  cartTop(out) { return this.cart.g.localToWorld(out.set(0, 1.0 + Math.min(this.cart.count, 16) / 4 * 0.2, 0)); }
  canLoad() { return this.cart.state === 'wait' && this.cart.count + this.cart.coming < 30; }
  loadFrom(from) {
    const c = this.cart; c.coming++; c.idle = 0;
    fly('gold', from, (o) => this.cartTop(o), 0.22, () => { c.coming--; c.count++; this.placeCart(); sfx('pop'); }, 1.2);
  }
  cashSpot(i, out) { return cashSpotOf(this, i, out); }
  syncCash() { syncCashPile(this); }
  update(dt) {
    for (const o of this.ores) {
      if (o.shakeT > 0) { o.shakeT -= dt; o.top.position.x = Math.sin(o.shakeT * 70) * 0.06; }
      if (!o.alive) { o.regrow -= dt; if (o.regrow <= 0) { o.alive = true; o.hp = 4; o.top.visible = true; o.rubble.visible = false; pop(o.top); } }
    }
    const c = this.cart;
    if (c.state === 'wait') {
      if (c.count > 0 && c.coming === 0) { c.idle += dt; if (c.count >= 30 || c.idle > 2.5) { c.state = 'go'; sfx('build'); } }
    } else if (c.state === 'go') {
      c.s = Math.min(this.L, c.s + dt * 5);
      if (c.s >= this.L) {
        const pay = Math.round(c.count * 15 * saleMul('gold')), pieces = Math.min(c.count, 6);
        for (let k = 0; k < pieces; k++) {
          const share = Math.floor(pay / pieces) + (k < pay % pieces ? 1 : 0);
          const from = c.g.position.clone(); from.y = 1;
          setTimeout(() => fly('cash', from, (o) => this.cashSpot(this.cashMeshes.length, o), 0.35,
            () => { this.cash += share; this.syncCash(); sfx('coin'); }, 1.6), k * 70);
        }
        stats.sold += pay;
        c.count = 0; c.state = 'back'; sfx('sell');
      }
    } else if (c.state === 'back') {
      c.s = Math.max(0, c.s - dt * 6);
      if (c.s <= 0) { c.state = 'wait'; c.idle = 0; }
    }
    this.placeCart();
    const pp = player.g.position;
    if (Math.hypot(pp.x - this.loadPos.x, pp.z - this.loadPos.z) < 1.25 && S.gold > 0 && this.canLoad()) {
      this.loadT -= dt;
      while (this.loadT <= 0 && S.gold > 0 && this.canLoad()) {
        this.loadT += 0.04;
        const from = player.stack.topWorld('gold');
        S.gold--; syncPlayer(); this.loadFrom(from); sfx('pay');
      }
    } else this.loadT = 0;
    collectCash(this, dt);
  }
}
function openMine(instant) {
  zone.minZ = -18;
  updateBaseGround(); rebuildFence(); pushBearsOut(); hideDecorInZone();
  addTower(-10, -18, instant); addTower(22, -18, instant);
  mine = new Mine(instant);
  document.getElementById('r-gold').classList.remove('hide');
}
// 鉱夫：金の岩を掘ってトロッコに積む
function updateMiner(w, dt) {
  if (!mine) return 0;
  const pos = w.g.position;
  if (w.carry.gold >= 10 || (w.delivering && w.carry.gold > 0)) {
    w.delivering = true;
    const left = walkTo(w.g, mine.loadPos.x - 0.5, mine.loadPos.z, 4, dt, 0.1);
    if (left <= 0.15) {
      w.cd -= dt;
      if (w.cd <= 0 && mine.canLoad()) {
        w.cd = 0.06;
        const from = w.stack.topWorld('gold');
        w.carry.gold--; w.stack.sync(w.carry);
        mine.loadFrom(from);
        if (w.carry.gold <= 0) w.delivering = false;
      }
      return 0;
    }
    return 4;
  }
  w.delivering = false;
  if (!w.target || !w.target.alive || (w.target.claim && w.target.claim !== w)) {
    if (w.target && w.target.claim === w) w.target.claim = null;
    let best = null, bd = 1e9;
    for (const o of mine.ores) if (o.alive && (!o.claim || o.claim === w)) {
      const d = Math.hypot(o.g.position.x - pos.x, o.g.position.z - pos.z);
      if (d < bd) { bd = d; best = o; }
    }
    w.target = best; if (best) best.claim = w;
  }
  if (!w.target) return 0;
  const tp = w.target.g.position;
  const left = walkTo(w.g, tp.x, tp.z, 3.6, dt, 1.3);
  w.cd -= dt;
  if (left <= 1.35 && w.cd <= 0) {
    w.cd = 0.7; w.p.swing = 0.22;
    const got = hitOre(w.target, 1, false);
    if (got) { w.carry.gold += got; w.stack.sync(w.carry); w.target.claim = null; w.target = null; }
  }
  return left > 1.35 ? 3.6 : 0;
}


// ================= 自動化：回収所・ベルトコンベア =================
let hopper = null;
const belts = [];
let beltSpeed = 2.2;
// 回収所：外に落ちた肉を自動で吸い寄せてためる
class Hopper {
  constructor(x, z) {
    this.x = x; this.z = z; this.count = 0; this.coming = 0; this.meshes = []; this.sucT = 0;
    this.drop = new THREE.Vector3(x + 1.2, 0, z);
    const g = new THREE.Group();
    g.add(mesh(new THREE.BoxGeometry(1.6, 0.7, 1.4), 0x9c6b3f, 0, 0.35, 0));
    for (const zz of [-0.72, 0.72]) g.add(mesh(new THREE.BoxGeometry(1.7, 0.12, 0.08), 0x6b4423, 0, 0.62, zz));
    for (const xx of [-0.82, 0.82]) g.add(mesh(new THREE.BoxGeometry(0.08, 0.12, 1.5), 0x6b4423, xx, 0.62, 0));
    const sign = makeSprite(bubbleTex('🧲🥩'), 1.3, 0.65); sign.position.y = 2.2; g.add(sign);
    this.label = makeSprite(bubbleTex('0'), 0.9, 0.45); this.label.position.y = 1.6; g.add(this.label);
    g.add(blob(1.2));
    g.position.set(x, 0, z); scene.add(g);
    this.g = g;
    const m = zoneMarker('🥩'); m.position.set(this.drop.x, 0.05, this.drop.z); scene.add(m);
    this.shown = -1;
  }
  spot(i, out = new THREE.Vector3()) {
    const layer = Math.floor(i / 6), r = i % 6;
    return out.set(this.x + (r % 3 - 1) * 0.45, 0.82 + layer * ITEM.meat.h, this.z + (Math.floor(r / 3) - 0.5) * 0.5);
  }
  sync() {
    const n = Math.min(this.count, 36);
    while (this.meshes.length < n) { const m = new THREE.Mesh(ITEM.meat.geo, mat(ITEM.meat.color)); this.spot(this.meshes.length, m.position); scene.add(m); this.meshes.push(m); }
    while (this.meshes.length > n) scene.remove(this.meshes.pop());
    if (this.shown !== this.count) { this.shown = this.count; this.label.material.map = bubbleTex(String(this.count)); }
  }
  receive(from, dur = 0.25, arc = 1.2) {
    this.coming++;
    fly('meat', from, (o) => this.spot(Math.min(this.meshes.length, 35), o), dur, () => { this.coming--; this.count++; this.sync(); }, arc);
  }
  take() { if (this.count <= 0) return false; this.count--; this.sync(); return true; }
  update(dt) {
    // 地面に2.5秒以上ある肉を吸い寄せる（外で倒した分もそのまま回収）
    let n = 0;
    for (let j = groundItems.length - 1; j >= 0 && n < 4; j--) {
      const it = groundItems[j];
      if (it.type !== 'meat' || !it.settled || it.claim || it.age < 2.5) continue;
      const from = it.m.position.clone();
      const d = Math.hypot(from.x - this.x, from.z - this.z);
      removeGround(it); n++;
      this.receive(from, Math.min(1.3, 0.35 + d * 0.035), 1.5 + d * 0.12);
    }
    // プレイヤーが近くにいれば生肉を置ける
    const pp = player.g.position;
    if (Math.hypot(pp.x - this.drop.x, pp.z - this.drop.z) < 1.25 && S.meat > 0) {
      this.sucT -= dt;
      while (this.sucT <= 0 && S.meat > 0) { this.sucT += 0.035; const from = player.stack.topWorld('meat'); S.meat--; syncPlayer(); this.receive(from); sfx('pay'); }
    } else this.sucT = 0;
  }
}
// ベルトコンベア：src() で1個取り出し、終点で dst(from) に渡す
const beltTexBase = (() => {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const x = c.getContext('2d');
  x.fillStyle = '#3d434b'; x.fillRect(0, 0, 64, 64);
  x.fillStyle = '#59616b'; for (let i = 0; i < 64; i += 16) x.fillRect(i, 0, 7, 64);
  return c;
})();
class Belt {
  constructor(type, points, src, dst) {
    this.type = type; this.src = src; this.dst = dst; this.items = []; this.spawnT = 0; this.group = null; this.texs = [];
    this.setPath(points);
  }
  setPath(points) {
    this.pts = points.map(([x, z]) => new THREE.Vector3(x, 0, z));
    this.seg = []; this.L = 0;
    for (let i = 0; i < this.pts.length - 1; i++) { const l = this.pts[i].distanceTo(this.pts[i + 1]); this.seg.push(l); this.L += l; }
    if (this.group) scene.remove(this.group);
    this.group = new THREE.Group(); this.texs = [];
    for (let i = 0; i < this.pts.length - 1; i++) {
      const a = this.pts[i], b = this.pts[i + 1], l = this.seg[i];
      const dx = b.x - a.x, dz = b.z - a.z, ang = -Math.atan2(dz, dx);
      const tex = new THREE.CanvasTexture(beltTexBase); tex.wrapS = tex.wrapT = THREE.RepeatWrapping; tex.repeat.set(l / 0.6, 1); tex.colorSpace = THREE.SRGBColorSpace;
      this.texs.push(tex);
      const top = new THREE.Mesh(new THREE.BoxGeometry(l + 0.7, 0.16, 0.7), [mat(0x2b2f36), mat(0x2b2f36), new THREE.MeshLambertMaterial({ map: tex }), mat(0x2b2f36), mat(0x2b2f36), mat(0x2b2f36)]);
      top.position.set((a.x + b.x) / 2, 0.22, (a.z + b.z) / 2); top.rotation.y = ang;
      this.group.add(top);
      for (const off of [-0.4, 0.4]) {
        const rail = mesh(new THREE.BoxGeometry(l + 0.7, 0.1, 0.07), 0xf2b134, 0, 0, 0);
        rail.position.set((a.x + b.x) / 2 + Math.sin(ang) * off, 0.33, (a.z + b.z) / 2 + Math.cos(ang) * off); rail.rotation.y = ang;
        this.group.add(rail);
      }
      for (let k = 0; k <= Math.floor(l / 1.2); k++) {
        const t = k / Math.max(1, Math.floor(l / 1.2));
        this.group.add(mesh(new THREE.BoxGeometry(0.12, 0.16, 0.12), 0x2b2f36, a.x + dx * t, 0.08, a.z + dz * t));
      }
    }
    scene.add(this.group);
  }
  posAt(s, out) {
    let rest = s;
    for (let i = 0; i < this.seg.length; i++) {
      if (rest <= this.seg[i] || i === this.seg.length - 1) return out.lerpVectors(this.pts[i], this.pts[i + 1], Math.min(1, rest / this.seg[i]));
      rest -= this.seg[i];
    }
    return out.copy(this.pts[this.pts.length - 1]);
  }
  update(dt) {
    for (const t of this.texs) t.offset.x -= dt * beltSpeed / 0.6;
    const gap = 0.55;
    this.spawnT -= dt;
    if (this.spawnT <= 0 && (!this.items.length || this.items[this.items.length - 1].s > gap) && this.src()) {
      const m = takeItemMesh(this.type); m.rotation.set(0, 0, 0);
      this.items.push({ s: 0, m });
      this.spawnT = 0.02;
    }
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      it.s += beltSpeed * dt;
      this.posAt(it.s, it.m.position); it.m.position.y = 0.32 + ITEM[this.type].h / 2;
      if (it.s >= this.L) {
        const from = it.m.position.clone();
        giveItemMesh(this.type, it.m); this.items.splice(i, 1);
        this.dst(from);
      }
    }
  }
  count() { return this.items.length; }
}
// 生肉ライン：回収所 → 肉の売り場（焼き肉屋ができたら焼き台へ）
const MEAT_PATH_SHOP = [[-4.6, 3.3], [-4.6, 4.0], [1.6, 4.0]];
const MEAT_PATH_GRILL = [[-4.6, 3.3], [-4.6, 4.0], [3.3, 4.0], [3.3, 0.9], [3.8, 0.9]];
let meatBelt = null, cookedBelt = null, meatBeltMode = '';
function meatBeltTarget() { return (grill && shops.cooked) ? 'grill' : 'shop'; }
function addHopper(instant) {
  hopper = new Hopper(-4.6, 2.4);
  if (!instant) pop(hopper.g);
}
function addMeatBelt(instant) {
  meatBeltMode = meatBeltTarget();
  meatBelt = new Belt('meat', meatBeltMode === 'grill' ? MEAT_PATH_GRILL : MEAT_PATH_SHOP,
    () => hopper && hopper.take(),
    (from) => { if (meatBeltTarget() === 'grill') grill.receive(from); else if (shops.meat) shops.meat.receive(from); else hopper.receive(from); });
  belts.push(meatBelt);
  if (!instant) pop(meatBelt.group);
}
function addCookedBelt(instant) {
  cookedBelt = new Belt('cooked', [[6.5, 3.0], [6.5, 4.0], [7.9, 4.0]],
    () => { if (!grill || grill.cooked <= 0) return false; grill.cooked--; grill.sync(); return true; },
    (from) => shops.cooked.receive(from));
  belts.push(cookedBelt);
  if (!instant) pop(cookedBelt.group);
}
function updateBelts(dt) {
  if (meatBelt && meatBeltMode !== meatBeltTarget()) { meatBeltMode = meatBeltTarget(); meatBelt.setPath(meatBeltMode === 'grill' ? MEAT_PATH_GRILL : MEAT_PATH_SHOP); }
  for (const b of belts) b.update(dt);
}
// ================= 追加：回転する斧 =================
const spinAxes = [];
let spinN = 0, spinR = 2.2;
function makeSpinAxe() {
  const pivot = new THREE.Group();
  const g = new THREE.Group();
  g.add(mesh(new THREE.BoxGeometry(0.14, 0.14, 1.3), 0x7a5232, 0, 0, 0));
  g.add(mesh(new THREE.BoxGeometry(0.7, 0.1, 0.5), 0xdfe8f2, 0.2, 0, 0.55));
  g.add(mesh(new THREE.BoxGeometry(0.7, 0.1, 0.5), 0xdfe8f2, -0.2, 0, -0.55));
  g.add(blob(0.5));
  pivot.add(g);
  pivot.userData.inner = g;
  scene.add(pivot);
  return pivot;
}
function setSpin(n, r) {
  spinN = n; spinR = r;
  while (spinAxes.length < n) spinAxes.push(makeSpinAxe());
}
function updateSpin(dt) {
  for (const b of bears) if (b.spinCd > 0) b.spinCd -= dt;
  for (const t of trees) if (t.spinCd > 0) t.spinCd -= dt;
  if (mine) for (const o of mine.ores) if (o.spinCd > 0) o.spinCd -= dt;
  if (!spinN) return;
  const pp = player.g.position;
  for (let i = 0; i < spinN; i++) {
    const ang = clock * 4.2 + i * Math.PI * 2 / spinN;
    const x = pp.x + Math.cos(ang) * spinR, z = pp.z + Math.sin(ang) * spinR;
    const ax = spinAxes[i];
    ax.position.set(x, 0.9, z);
    ax.userData.inner.rotation.y = clock * 16;
    for (const b of bears) if (b.alive && b.spinCd <= 0 && Math.hypot(b.g.position.x - x, b.g.position.z - z) < 1.0 + b.r) {
      b.spinCd = 0.3; hitBear(b, dmgP(), pp.x, pp.z);
    }
    for (const t of trees) if (t.alive && (t.spinCd || 0) <= 0 && Math.hypot(t.g.position.x - x, t.g.position.z - z) < 1.1) {
      t.spinCd = 0.35; hitTree(t, 1, true);
    }
    if (mine) for (const o of mine.ores) if (o.alive && o.spinCd <= 0 && Math.hypot(o.g.position.x - x, o.g.position.z - z) < 1.3) {
      o.spinCd = 0.35; hitOre(o, 1, true);
    }
  }
}

// ================= 夜・強化カード・目標・引っ越し =================
const CASH_VAL = 15;
const bannerEl = document.getElementById('banner');
function banner(text) {
  bannerEl.textContent = T(text);
  bannerEl.classList.remove('show'); void bannerEl.offsetWidth; bannerEl.classList.add('show');
}
function cashShower(x, y, z, n, val, spread = 1) {
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, s = (1 + Math.random() * 3.5) * spread;
    const it = dropItem('cash', x, y, z, Math.cos(a) * s, 7 + Math.random() * 5, Math.sin(a) * s);
    it.val = val;
  }
}
function bearLegs(b, moving, dt, rate = 10) {
  if (b.squash > 0) {
    b.squash -= dt; const q = Math.max(0, b.squash) / 0.14;
    b.g.scale.set(b.baseS * (1 + 0.12 * q), b.baseS * (1 - 0.18 * q), b.baseS * (1 + 0.12 * q));
  }
  b.phase += dt * (moving ? rate : 0);
  const s = moving ? Math.sin(b.phase) * 0.6 : 0;
  b.legs[0].rotation.x = s; b.legs[3].rotation.x = s; b.legs[1].rotation.x = -s; b.legs[2].rotation.x = -s;
  b.g.rotation.z = moving ? Math.sin(b.phase) * 0.1 : 0;
}

const stats = { kill: 0, wolf: 0, boss: 0, sold: 0, wood: 0, gold: 0 };
function onBearKilled(b) {
  stats.kill++;
  if (b.kind === 'wolf') stats.wolf++;
  if (b.boss) { stats.boss++; cashShower(b.g.position.x, 2.2, b.g.position.z, 12, 20); }
}
// ---- 衝撃波の輪 ----
const shockGeo = new THREE.RingGeometry(0.8, 1.0, 32).rotateX(-Math.PI / 2);
const shocks = [];
function shockwave(x, z, r, color = 0xffd54a) {
  const m = new THREE.Mesh(shockGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide }));
  m.position.set(x, 0.15, z); scene.add(m); shocks.push({ m, t: 0, r });
}
function updateShocks(dt) {
  for (let i = shocks.length - 1; i >= 0; i--) {
    const s = shocks[i]; s.t += dt; const k = s.t / 0.4;
    s.m.scale.setScalar(0.3 + k * s.r); s.m.material.opacity = Math.max(0, 0.9 * (1 - k));
    if (k >= 1) { scene.remove(s.m); s.m.material.dispose(); shocks.splice(i, 1); }
  }
}

// ---- 村の特徴（引っ越すたびに変わる） ----
let village = 1;
const TRAITS = [
  { id: 'none', name: 'はじまりの村', desc: 'ふつうの村' },
  { id: 'wolf', name: 'オオカミの谷', desc: 'オオカミが多い。肉が1.3倍で売れる' },
  { id: 'forest', name: '深い森', desc: '木がすぐ生える。木材が2倍で売れる' },
  { id: 'night', name: '長い夜の村', desc: '夜の波が1つ多い。強化は4つから選べる' },
  { id: 'gold', name: '金脈の村', desc: '鉱石がすぐ復活する。夜の敵が1.3倍' },
];
function traitOf(v) { return v <= 1 ? TRAITS[0] : TRAITS[1 + (v - 2) % 4]; }
function trait() { return traitOf(village); }

// ---- 夜明けに選ぶ強化（この村にいる間ずっと効く） ----
const skills = {};
const SKILL_MAX = 5;
const SKILLS = {
  atk: ['⚔️', '武器の威力', '自分の攻撃 +1'],
  rate: ['💨', '攻撃の速さ', '攻撃の間隔 -15%'],
  range: ['🎯', '届く範囲', '攻撃と拾う範囲 +15%'],
  foot: ['👟', '足の速さ', '移動 +10%'],
  hp: ['❤️', '体力', '自分の体力 +15'],
  sale: ['💰', '商売上手', '売値 +12%'],
  meat: ['🥩', 'さばき上手', '敵1頭の肉 +1'],
  crew: ['🧑‍🔧', '働き者', '働き手全員の速さ +15%'],
  tower: ['🗼', '見張りの腕', '見張り台の威力 +1'],
  stove: ['🔥', 'ストーブの守り', 'ストーブの耐久 +40'],
  fence: ['🚧', '頑丈な柵', '柵が受けるダメージ -20%'],
};
function sk(k) { return skills[k] || 0; }
function dmgP() { return 1 + sk('atk') + perk('atk'); }
function atkMul() { return Math.pow(0.85, sk('rate')); }
function rangeK() { return 1 + 0.15 * sk('range'); }
function saleMul(item) {
  const t = trait().id;
  return Math.pow(PRICE_UP, priceLv) * (1 + 0.12 * sk('sale') + 0.1 * perk('sale')) * (1 + 0.2 * (village - 1)) *
    (t === 'wolf' && item !== 'wood' && item !== 'gold' ? 1.3 : 1) * (t === 'forest' && item === 'wood' ? 2 : 1);
}
function applySkills() {
  player.speed = 5.2 * (1 + 0.1 * sk('foot'));
  const gain = 40 + 15 * sk('hp') - player.maxHp;
  player.maxHp += gain; player.hp += gain;
  setBar(player.bar, player.hp / player.maxHp, 0x55dd55);
  const g2 = 100 + 40 * sk('stove') - stoveState.max;
  stoveState.max += g2; stoveState.hp += g2;
}
let paused = false;
function pauseGame(on) {
  paused = on;
  if (on) { input.active = false; input.x = input.y = 0; joyEl.style.display = 'none'; }
}
const cardsEl = document.getElementById('cards'), perksEl = document.getElementById('perks');
function sheetButton(box, icon, title, sub, onClick) {
  const b = document.createElement('button');
  b.innerHTML = `<span class="e">${icon}</span><span>${T(title)}<small>${T(sub)}</small></span>`;
  b.addEventListener('click', onClick); box.appendChild(b);
  return b;
}
function openCards() {
  cyc.card = true;
  const n = trait().id === 'night' ? 4 : 3;
  // 読み込み直しても同じ候補が出るように、候補も保存する
  if (!cyc.offer) {
    const pool = Object.keys(SKILLS).filter(k => sk(k) < SKILL_MAX);
    cyc.offer = [];
    while (cyc.offer.length < n && pool.length) cyc.offer.push(pool.splice(Math.floor(Math.random() * pool.length), 1)[0]);
  }
  const box = cardsEl.firstElementChild; box.innerHTML = `<h2>🌅 ${cyc.night}回目の夜を越えた！</h2><p>強化を1つ選ぼう</p>`;
  const opened = performance.now();
  const choose = (fn) => () => {
    if (performance.now() - opened < 400 || !cyc.card) return; // 押し間違い防止
    fn(); cyc.card = false; cyc.offer = null; cardsEl.style.display = 'none'; pauseGame(false); sfx('build'); save();
  };
  for (const k of cyc.offer) {
    const [icon, name, desc] = SKILLS[k];
    sheetButton(box, icon, `${name} Lv${sk(k) + 1}`, desc, choose(() => { skills[k] = sk(k) + 1; applySkills(); toast(`${icon} ${name} が Lv${sk(k)} になった！`); }));
  }
  if (!cyc.offer.length) sheetButton(box, '💵', 'ごほうび', '強化は全部最大！ お金 +1000', choose(() => { S.money += 1000; syncPlayer(); }));
  pauseGame(true); cardsEl.style.display = 'flex';
}

// ---- 昼と夜 ----
const DAY_LEN = 60, WAVE_GAP = 14;
const cyc = { phase: 'early', t: 0, night: 0, wave: 0, scout: false, card: false, offer: null };
let nightK = 0;
const skyDay = new THREE.Color(TH.sky), skyNight = new THREE.Color(JUNGLE ? 0x12303a : 0x1d2b4d);
function nightWaves() { return trait().id === 'night' ? 4 : 3; }
function startNight() {
  cyc.phase = 'night'; cyc.t = 0; cyc.wave = 0;
  banner('🌙 夜が来た！ 本丸を守ろう'); sfx('hurt');
}
function endNight(win) {
  for (const b of bears) if (b.alive && b.raid) { puff(b.g.position.x, b.g.position.z, 1, 4); b.alive = false; b.g.visible = false; b.dieT = 0; }
  cyc.phase = 'day'; cyc.t = 0; cyc.scout = false;
  if (!win) { banner('🌅 守りきれなかった… 今夜もう一度'); return; }
  cyc.night++;
  const gain = Math.round((50 + 30 * cyc.night) * saleMul('gold'));
  S.money += gain; syncPlayer();
  toast(`🌅 朝が来た！ ごほうび 💵${fmt(gain)}`);
  openCards(); save();
}
function updateCycle(dt) {
  if (cyc.phase === 'early') {
    // 設備5つまでは練習：少しずつ攻めてくるだけ
    if (done.size >= 5) { cyc.phase = 'day'; cyc.t = 0; }
    else { raidT -= dt; if (raidT <= 0) { raidT = 35; startRaid(4 + done.size); } }
  } else if (cyc.phase === 'day') {
    cyc.t += dt;
    if (!cyc.scout && cyc.t > DAY_LEN / 2) { cyc.scout = true; startRaid(Math.min(10, 4 + Math.floor(cyc.night / 2)), { scout: true }); }
    if (cyc.t >= DAY_LEN) startNight();
  } else {
    cyc.t += dt;
    const W = nightWaves();
    if (cyc.wave < W && cyc.t > 2 + cyc.wave * WAVE_GAP) {
      cyc.wave++;
      const last = cyc.wave === W, no = cyc.night + 1;
      const boss = last && no % 3 === 0 ? (no % 6 === 0 ? 'yeti' : 'bear') : null;
      startRaid(Math.min(20, Math.round((6 + no * 1.3) * (trait().id === 'gold' ? 1.3 : 1))), { boss });
    }
    if (cyc.wave >= W && (!bears.some(b => b.alive && b.raid) || cyc.t > 2 + W * WAVE_GAP + 60)) endNight(true);
  }
  const target = cyc.phase === 'night' ? 1 : 0;
  if (Math.abs(nightK - target) > 0.001) {
    nightK += Math.sign(target - nightK) * Math.min(Math.abs(target - nightK), dt / 2);
    hemi.intensity = 1.35 - 0.7 * nightK; sun.intensity = 2.1 - 1.7 * nightK;
    hemi.color.setRGB(1 - 0.35 * nightK, 1 - 0.22 * nightK, 1);
    scene.background.copy(skyDay).lerp(skyNight, nightK); scene.fog.color.copy(scene.background);
  }
  updateDayUI();
}
const dayEl = document.getElementById('day'), dayTx = dayEl.querySelector('span'), dayBar = dayEl.querySelector('i');
let dayShown = null;
function updateDayUI() {
  const W = nightWaves();
  const tx = cyc.phase === 'early' ? '' : cyc.phase === 'day' ? `☀️ ${cyc.night + 1}日目` : `🌙 夜 波${Math.max(1, cyc.wave)}/${W}`;
  if (tx !== dayShown) { dayShown = tx; dayTx.textContent = tx; dayEl.style.display = tx ? 'block' : 'none'; }
  dayBar.style.width = Math.min(100, 100 * (cyc.phase === 'day' ? cyc.t / DAY_LEN : cyc.wave / W)) + '%';
}

// ---- 目標：いつも1つ、すぐ届くものを出す ----
const QUESTS = [
  ['kill', 10, 30], ['build', 5, 50], ['night', 1, 100], ['wolf', 6, 80], ['build', 10, 150], ['kill', 80, 150], ['night', 3, 250],
  ['sold', 500, 200], ['wood', 60, 200], ['boss', 1, 400], ['build', 15, 400], ['night', 5, 500], ['sold', 2000, 600], ['gold', 20, 600],
  ['build', 22, 800], ['night', 8, 900], ['boss', 1, 900], ['build', 32, 1500], ['night', 10, 2000],
];
const LOOP_QUESTS = [['kill', 300, 1000], ['sold', 5000, 1200], ['nights', 2, 1500], ['wood', 150, 1000], ['gold', 50, 1200], ['boss', 1, 1500]];
const Q_TEXT = {
  kill: n => `敵を${n}頭倒す`, wolf: n => `オオカミを${n}匹倒す`, boss: n => `ボスを${n}頭倒す`, sold: n => `売上 💵${fmt(n)}`, wood: n => `木材を${n}本切る`,
  gold: n => `金を${n}個掘る`, build: n => `設備を${n}個つくる`, night: n => `${n}回目の夜を越える`, nights: n => `夜をあと${n}回越える`,
};
const quest = { i: 0, base: null, mul: 1 }; // mul = 始めた時点の売値の倍率（売上の目標とごほうびに掛ける）
function questDef() {
  if (quest.i < QUESTS.length) { const [type, n, reward] = QUESTS[quest.i]; return { type, n, reward }; }
  const k = quest.i - QUESTS.length, [type, n, reward] = LOOP_QUESTS[k % LOOP_QUESTS.length], m = 1 + 0.4 * Math.floor(k / LOOP_QUESTS.length);
  return { type, n: type === 'boss' || type === 'nights' ? n : Math.round(n * m * (type === 'sold' ? quest.mul : 1)), reward: Math.round(reward * m * quest.mul) };
}
function questValue(type) { return type === 'build' ? done.size : type === 'night' || type === 'nights' ? cyc.night : stats[type]; }
function startQuest(resume) {
  for (;;) {
    const d = questDef();
    const locked = (d.type === 'wood' && !done.has(10)) || (d.type === 'gold' && !done.has(18));
    const already = (d.type === 'build' || d.type === 'night') && questValue(d.type) >= d.n;
    if (!locked && !already) break;
    quest.i++; quest.base = null;
  }
  if (!resume || quest.base === null) { quest.mul = Math.pow(PRICE_UP, priceLv); const d = questDef(); quest.base = d.type === 'build' || d.type === 'night' ? 0 : questValue(d.type); }
  questShown = '';
}
const questEl = document.getElementById('quest'), questTx = questEl.querySelector('span'), questRw = questEl.querySelector('small'), questBar = questEl.querySelector('i');
let questShown = '';
function updateQuest() {
  const d = questDef(), v = Math.max(0, questValue(d.type) - quest.base);
  if (v >= d.n) {
    S.money += d.reward; syncPlayer(); sfx('build');
    toast(`🎯 目標達成！ 💵${fmt(d.reward)}`);
    quest.i++; startQuest(false); save();
    return;
  }
  const key = quest.i + ':' + v;
  if (key === questShown) return;
  questShown = key;
  questTx.textContent = '🎯 ' + T(Q_TEXT[d.type](d.n)); questRw.textContent = `${fmt(v)}/${fmt(d.n)}`;
  questBar.style.width = 100 * v / d.n + '%';
}

// ---- 引っ越し：村を手放し、⭐で力を受け継ぐ ----
const MOVE_NIGHT = 10, MOVE_BUILD = 32;
const PERKS = {
  start: ['💵', '開始資金', '引っ越した村で +💵150', 5],
  cheap: ['🏷️', '値切り上手', '設備の値段 -6%', 5],
  sale: ['💰', '評判', '売値 +10%', 5],
  atk: ['⚔️', '鍛えた腕', '自分の攻撃 +1', 3],
  crew: ['🧑‍🔧', '良い仲間', '働き手の速さ +10%', 5],
};
function canMove() { return done.size >= MOVE_BUILD && cyc.night >= MOVE_NIGHT; }
function moveStars() { return 2 + Math.floor(cyc.night / 5); }
let movedIn = false; // 引っ越した直後の1回だけ、受け継ぐ力の画面を出す
function updateMoveUI() {
  document.getElementById('b-perks').textContent = `⭐ 受け継ぐ力（⭐${META.stars}）`;
  const b = document.getElementById('b-move');
  b.disabled = !canMove();
  b.textContent = canMove() ? `🚚 次の村へ引っ越す（⭐+${moveStars()}）` : `🚚 引っ越し：設備${Math.min(done.size, MOVE_BUILD)}/${MOVE_BUILD}・夜${Math.min(cyc.night, MOVE_NIGHT)}/${MOVE_NIGHT}`;
  document.getElementById('b-stage-now').textContent = `今：${JUNGLE ? 'ジャングル' : '雪原'}・${T(trait().name)}`;
}
function moveVillage(ask = true) {
  if (!canMove()) return;
  const nx = traitOf(village + 1), st = moveStars();
  if (ask && !confirm(T(`次は「${nx.name}」（${nx.desc}）。\n今の村の設備・お金・強化は手放し、⭐${st}をもらって最初から始めます。敵は強くなりますが、売値も上がります。引っ越しますか？`))) return;
  META.stars += st; saveMeta();
  resetting = true;
  localStorage.setItem(SAVE_KEY, JSON.stringify({ v: 3, tc: TILE_DEFS.length, done: [], paid: {}, S: { meat: 0, wood: 0, money: 150 * perk('start'), cooked: 0, gold: 0 }, shops: {}, px: 0, pz: 3, village: village + 1, movedIn: true }));
  location.reload();
}
function openPerks() {
  document.getElementById('menu').style.display = 'none';
  let changed = false;
  const box = perksEl.firstElementChild;
  const draw = () => {
    box.innerHTML = `<h2>⭐ 受け継ぐ力</h2><p>${T(`${village}つ目の村「${trait().name}」<br>${trait().desc}`)}</p><p>持っている ⭐${META.stars}（引っ越すともらえる）</p>`;
    for (const [k, [icon, name, desc, max]] of Object.entries(PERKS)) {
      const lv = perk(k), cost = lv + 1;
      const b = sheetButton(box, icon, `${name} Lv${lv}`, lv >= max ? '最大' : `${desc}　⭐${cost}`, () => {
        if (META.stars < cost) return;
        META.stars -= cost; META.perks[k] = lv + 1; changed = true; saveMeta(); sfx('build');
        if (k === 'start') { S.money += 150; syncPlayer(); }
        draw();
      });
      b.disabled = lv >= max || META.stars < cost;
    }
    const c = document.createElement('button'); c.className = 'go'; c.textContent = '閉じる';
    c.addEventListener('click', () => {
      perksEl.style.display = 'none'; pauseGame(false);
      if (changed) { save(); location.reload(); } // 値段などを計算し直す
    });
    box.appendChild(c);
  };
  draw(); pauseGame(true); perksEl.style.display = 'flex';
}
document.getElementById('b-perks').addEventListener('click', openPerks);
document.getElementById('b-move').addEventListener('click', () => moveVillage());

function metaState() { return { village, skills: { ...skills }, stats: { ...stats }, quest: { ...quest }, cyc: { night: cyc.night, card: cyc.card, offer: cyc.offer } }; }
function loadMetaState(d) {
  village = d.village || 1; movedIn = !!d.movedIn;
  Object.assign(skills, d.skills || {}); Object.assign(stats, d.stats || {}); Object.assign(quest, d.quest || {}); Object.assign(cyc, d.cyc || {});
}

// ================= 白熊以外の敵 =================
const MONSTER = {
  wolf: { hp: 2, spd: 1.7, sight: 9, atkCd: 1.0, dmg: 1, r: 0.6, drop: 2, dropType: 'meat', wander: 1.9, legRate: 16 },
  walrus: { hp: 10, spd: 0.5, sight: 3, atkCd: 2.0, dmg: 2, r: 1.1, drop: 9, dropType: 'meat', wander: 0.7, legRate: 6 },
  snowman: { hp: 4, spd: 0.5, sight: 0, r: 0.7, drop: 5, dropType: 'cash' },
  yeti: { hp: 70, spd: 0.6, sight: 7, atkCd: 1.4, dmg: 4, r: 1.8, drop: 30, dropType: 'meat', boss: true, legRate: 7 },
};
function makeMonster(kind) {
  const g = new THREE.Group();
  let m, legs, barY = 2.0, sc = 1;
  const add = (geo, color, x, y, z, mm) => { const k = new THREE.Mesh(geo, mm || mat(color)); k.position.set(x, y, z); g.add(k); return k; };
  if (kind === 'snowman' && JUNGLE) {
    // サル（ヤシの実を投げる）
    m = new THREE.MeshLambertMaterial({ color: 0x7a4e2d, emissive: 0x000000 });
    const body = add(new THREE.SphereGeometry(0.42, 12, 10), 0, 0, 0.75, 0, m); body.scale.set(1, 1.15, 0.9);
    add(new THREE.SphereGeometry(0.34, 12, 10), 0, 0, 1.4, 0.05, m);
    const face = add(new THREE.SphereGeometry(0.24, 10, 8), 0xe8c39a, 0, 1.36, 0.22); face.scale.set(1.1, 0.9, 0.6);
    for (const s of [-1, 1]) {
      add(new THREE.SphereGeometry(0.12, 8, 6), 0xe8c39a, s * 0.36, 1.45, 0);
      add(new THREE.BoxGeometry(0.06, 0.06, 0.03), 0x222222, s * 0.09, 1.42, 0.37);
    }
    const tail = add(new THREE.TorusGeometry(0.25, 0.05, 6, 12, Math.PI * 1.4), 0, -0.2, 0.7, -0.35, m); tail.rotation.y = Math.PI / 2;
    const armG = new THREE.CylinderGeometry(0.07, 0.07, 0.7, 6), legG = new THREE.CylinderGeometry(0.08, 0.08, 0.45, 6);
    const aL = add(armG, 0, 0.45, 0.95, 0, m), aR = add(armG, 0, -0.45, 0.95, 0, m); aL.rotation.z = -0.5; aR.rotation.z = 0.5;
    legs = [aL, aR, add(legG, 0, 0.18, 0.25, 0, m), add(legG, 0, -0.18, 0.25, 0, m)];
    g.add(blob(0.6)); barY = 2.1;
  } else if (kind === 'wolf') {
    m = new THREE.MeshLambertMaterial({ color: 0x8a95a5, emissive: 0x000000 });
    add(new THREE.BoxGeometry(0.55, 0.5, 1.15), 0, 0, 0.75, 0, m);
    add(new THREE.BoxGeometry(0.44, 0.4, 0.45), 0, 0, 0.98, 0.72, m);
    add(new THREE.BoxGeometry(0.22, 0.18, 0.32), 0xd8dde4, 0, 0.9, 1.02);
    add(new THREE.BoxGeometry(0.09, 0.07, 0.05), 0x222222, 0, 0.97, 1.19);
    for (const s of [-1, 1]) {
      add(new THREE.ConeGeometry(0.08, 0.24, 4), 0, s * 0.13, 1.3, 0.64, m);
      add(new THREE.BoxGeometry(0.07, 0.05, 0.03), 0xffd030, s * 0.11, 1.06, 0.95);
    }
    const tail = add(new THREE.BoxGeometry(0.14, 0.14, 0.55), 0, 0, 0.9, -0.75, m); tail.rotation.x = 0.6;
    const leg = new THREE.BoxGeometry(0.15, 0.5, 0.16);
    legs = [add(leg, 0, 0.18, 0.25, 0.4, m), add(leg, 0, -0.18, 0.25, 0.4, m), add(leg, 0, 0.18, 0.25, -0.4, m), add(leg, 0, -0.18, 0.25, -0.4, m)];
    g.add(blob(0.6)); barY = 1.75;
  } else if (kind === 'walrus') {
    m = new THREE.MeshLambertMaterial({ color: 0x9b6a4f, emissive: 0x000000 });
    const body = add(new THREE.SphereGeometry(0.8, 12, 10), 0, 0, 0.75, 0, m); body.scale.set(1.1, 0.85, 1.5);
    add(new THREE.SphereGeometry(0.5, 12, 10), 0, 0, 1.2, 1.0, m);
    const mz = add(new THREE.SphereGeometry(0.28, 10, 8), 0xc79a7a, 0, 1.02, 1.4); mz.scale.set(1.5, 0.8, 0.8);
    for (const s of [-1, 1]) {
      const t = add(new THREE.ConeGeometry(0.06, 0.55, 6), 0xfffbe8, s * 0.14, 0.7, 1.5); t.rotation.x = Math.PI;
      add(new THREE.BoxGeometry(0.08, 0.08, 0.04), 0x222222, s * 0.2, 1.36, 1.4);
    }
    const fl = new THREE.BoxGeometry(0.5, 0.12, 0.38);
    legs = [add(fl, 0, 0.8, 0.14, 0.55, m), add(fl, 0, -0.8, 0.14, 0.55, m), add(fl, 0, 0.42, 0.12, -1.1, m), add(fl, 0, -0.42, 0.12, -1.1, m)];
    g.add(blob(1.3)); barY = 2.3;
  } else if (kind === 'snowman') {
    m = new THREE.MeshLambertMaterial({ color: 0xffffff, emissive: 0x000000 });
    add(new THREE.SphereGeometry(0.62, 12, 10), 0, 0, 0.6, 0, m);
    add(new THREE.SphereGeometry(0.45, 12, 10), 0, 0, 1.45, 0, m);
    add(new THREE.SphereGeometry(0.32, 12, 10), 0, 0, 2.08, 0, m);
    const nose = add(new THREE.ConeGeometry(0.07, 0.38, 6), 0xff8a2a, 0, 2.06, 0.45); nose.rotation.x = Math.PI / 2;
    for (const s of [-1, 1]) add(new THREE.BoxGeometry(0.07, 0.07, 0.04), 0x222222, s * 0.12, 2.17, 0.29);
    for (const y of [1.55, 1.32]) add(new THREE.BoxGeometry(0.07, 0.07, 0.04), 0x222222, 0, y, 0.44);
    add(new THREE.CylinderGeometry(0.36, 0.36, 0.05, 12), 0x2a2a30, 0, 2.33, 0);
    add(new THREE.CylinderGeometry(0.24, 0.26, 0.32, 12), 0x2a2a30, 0, 2.5, 0);
    add(new THREE.TorusGeometry(0.33, 0.07, 6, 14).rotateX(Math.PI / 2), 0xd83a3a, 0, 1.82, 0);
    const stick = new THREE.CylinderGeometry(0.03, 0.04, 0.85, 5);
    const aL = add(stick, 0x6b4423, 0.62, 1.55, 0); aL.rotation.z = -1.0;
    const aR = add(stick, 0x6b4423, -0.62, 1.55, 0); aR.rotation.z = 1.0;
    legs = [aL, aR, new THREE.Object3D(), new THREE.Object3D()];
    g.add(blob(0.7)); barY = 2.95;
  } else {
    // イエティ（二本足の雪男・ボス）
    m = new THREE.MeshLambertMaterial({ color: 0xe8f0fa, emissive: 0x000000 });
    add(new THREE.BoxGeometry(1.1, 1.2, 0.8), 0, 0, 1.5, 0, m);
    add(new THREE.BoxGeometry(0.75, 0.7, 0.7), 0, 0, 2.45, 0.05, m);
    add(new THREE.BoxGeometry(0.52, 0.44, 0.06), 0x5d7396, 0, 2.42, 0.42);
    for (const s of [-1, 1]) {
      add(new THREE.BoxGeometry(0.1, 0.08, 0.03), 0xffffff, s * 0.12, 2.52, 0.46);
      const h = add(new THREE.ConeGeometry(0.08, 0.38, 5), 0xcfc6a0, s * 0.32, 2.92, 0); h.rotation.z = -s * 0.4;
    }
    add(new THREE.BoxGeometry(0.3, 0.07, 0.03), 0x23283a, 0, 2.3, 0.46);
    const lg = new THREE.BoxGeometry(0.38, 0.9, 0.42), ar = new THREE.BoxGeometry(0.3, 1.15, 0.32);
    const legL = add(lg, 0, 0.3, 0.45, 0, m), legR = add(lg, 0, -0.3, 0.45, 0, m);
    const armL = add(ar, 0, 0.75, 1.45, 0.05, m), armR = add(ar, 0, -0.75, 1.45, 0.05, m);
    legs = [legL, legR, armL, armR];
    g.add(blob(0.9)); barY = 3.4; sc = 2.0;
  }
  if (JUNGLE) {
    // ジャングル版の色：オオカミ→黒ヒョウ、セイウチ→カバ、イエティ→ゴリラ
    if (kind === 'wolf') m.color.setHex(0x2b2b33);
    if (kind === 'walrus') m.color.setHex(0x8f8aa6);
    if (kind === 'yeti') { m.color.setHex(0x3d3d48); g.children.forEach(c => { if (c.geometry && c.geometry.type === 'ConeGeometry') c.visible = false; }); }
  }
  const bar = makeBar(1.2); bar.position.y = barY; g.add(bar);
  g.scale.setScalar(sc);
  return { g, m, legs, bar };
}
function pickKind() {
  const r = Math.random(), d = done.size;
  if (d >= 3 && r < (trait().id === 'wolf' ? 0.6 : 0.22)) return 'wolf';
  if (d >= 6 && r < 0.36) return 'walrus';
  if (d >= 10 && r < 0.5) return 'snowman';
  return 'bear';
}
function hurtPlayer(n) {
  player.hp -= n; player.hurtT = 0.15; sfx('hurt');
  setBar(player.bar, Math.max(0, player.hp / player.maxHp), 0x55dd55);
  if (player.hp <= 0) respawnPlayer();
}
// 雪だるま：近づくと雪玉を投げてくる。襲撃のときはストーブを狙う
const snowballs = [];
const snowballGeo = new THREE.SphereGeometry(0.2, 8, 6);
function snowmanAI(b, dt) {
  const bp = b.g.position, pp = player.g.position;
  b.throwT = (b.throwT === undefined ? 1.5 : b.throwT) - dt;
  let tx = 0, tz = 0, target = null, moving = false;
  if (b.raid) {
    const sd = Math.hypot(bp.x, bp.z);
    if (sd > 9) {
      moving = tryMoveBear(b, -bp.x / sd * 1.4 * dt, -bp.z / sd * 1.4 * dt);
      faceTo(b.g, -bp.x, -bp.z, dt, 6);
    }
    if (!moving) target = 'stove';
  } else {
    const d = Math.hypot(pp.x - bp.x, pp.z - bp.z);
    if (d < 10 && !inZone(pp.x, pp.z, 0.3)) { tx = pp.x; tz = pp.z; target = 'player'; }
  }
  if (target) {
    faceTo(b.g, tx - bp.x, tz - bp.z, dt, 8);
    if (b.throwT <= 0) {
      b.throwT = 2.2;
      const from = new THREE.Vector3(bp.x, 1.9, bp.z), d = Math.hypot(tx - bp.x, tz - bp.z);
      const sm = new THREE.Mesh(snowballGeo, mat(JUNGLE ? 0x6b4423 : 0xffffff)); sm.position.copy(from); scene.add(sm);
      snowballs.push({ m: sm, from, tx, tz, t: 0, dur: 0.45 + d * 0.05, arc: 1.5 + d * 0.15, target, b });
      b.legs[0].rotation.x = -1.6; b.squash = 0.1;
    }
  }
  b.legs[0].rotation.x *= 0.9;
  bearLegs(b, moving, dt, 6);
  return true;
}
function updateSnowballs(dt) {
  for (let i = snowballs.length - 1; i >= 0; i--) {
    const s = snowballs[i]; s.t += dt; const k = Math.min(1, s.t / s.dur);
    s.m.position.set(s.from.x + (s.tx - s.from.x) * k, s.from.y * (1 - k) + 0.3 * k + s.arc * 4 * k * (1 - k), s.from.z + (s.tz - s.from.z) * k);
    if (k >= 1) {
      scene.remove(s.m); snowballs.splice(i, 1);
      burst(s.tx, 0.5, s.tz, 6, JUNGLE ? 0x8a5a33 : 0xffffff); puff(s.tx, s.tz, 0.6, 4);
      if (s.target === 'stove') damageStove(2, s.b);
      else if (Math.hypot(player.g.position.x - s.tx, player.g.position.z - s.tz) < 1.4) { hurtPlayer(1); shake = Math.max(shake, 0.08); }
    }
  }
}
// イエティ：近くを踏みつけて衝撃波
function yetiAI(b, dt) {
  b.stompT = (b.stompT === undefined ? 2 : b.stompT) - dt;
  const bp = b.g.position, pp = player.g.position, d = Math.hypot(pp.x - bp.x, pp.z - bp.z);
  if (b.stompT <= 0 && d < 4.5) {
    b.stompT = 3.2; b.squash = 0.14;
    shockwave(bp.x, bp.z, 4.5, 0xbfe8ff); puff(bp.x, bp.z, 2, 10); shake = Math.max(shake, 0.35); sfx('boom');
    if (d < 4.2) hurtPlayer(4);
  }
  return false; // 移動はふつうの襲撃と同じ
}

// ヤシの木（ジャングル）
function makePalm(top) {
  let x = 0, y = 0;
  for (let k = 0; k < 5; k++) {
    const seg = mesh(new THREE.CylinderGeometry(0.14 - k * 0.012, 0.17 - k * 0.012, 0.6, 7), k % 2 ? 0x8a6a45 : 0x9c7a52, x, y + 0.3, 0);
    seg.rotation.z = -0.08 * k; top.add(seg);
    x += 0.05 * k; y += 0.56;
  }
  const leafGeo = new THREE.BoxGeometry(0.32, 0.05, 1.4);
  for (let k = 0; k < 7; k++) {
    const piv = new THREE.Group(); piv.position.set(x, y + 0.05, 0); piv.rotation.y = k / 7 * Math.PI * 2;
    const leaf = mesh(leafGeo, k % 2 ? 0x3fae4a : 0x2f9a40, 0, -0.15, 0.62); leaf.rotation.x = 0.45; piv.add(leaf);
    top.add(piv);
  }
  for (let k = 0; k < 3; k++) { const a = k / 3 * Math.PI * 2; top.add(mesh(new THREE.SphereGeometry(0.13, 8, 6), 0x5a3a20, x + Math.cos(a) * 0.16, y - 0.12, Math.sin(a) * 0.16)); }
}
// ---------------- 開放マス ----------------
const ICON = { meat: '🥩', money: '💵', wood: '🪵', cooked: '🍖', gold: '🪙' };
const TILE_DEFS = [
  { name: '見張り台', icon: '🗼', cur: 'meat', cost: 10, x: -3.2, z: -3.2, apply: (i) => { addTower(-6, -6, i); } },
  { name: '北の柵', icon: '🚧', cur: 'meat', cost: 15, x: 0.5, z: -4.2, apply: (i) => { fenceSides.add('N'); showBase(i); rebuildFence(); } },
  { name: '西の柵', icon: '🚧', cur: 'meat', cost: 15, x: -4.2, z: 0.5, apply: () => { fenceSides.add('W'); rebuildFence(); } },
  { name: '東の柵と見張り台', icon: '🗼', cur: 'meat', cost: 20, x: 4.2, z: 0, apply: (i) => { fenceSides.add('E'); rebuildFence(); addTower(6, -6, i); } },
  { name: '肉の売り場', icon: '🏪', cur: 'meat', cost: 20, x: 2.5, z: 3.4, apply: (i) => { addShop('meat', 2.5, 6, 3, i); } },
  { name: '運び屋', icon: '🧑‍🔧', cur: 'money', cost: 20, x: -2.2, z: 3.4, needs: 4, apply: (i) => addWorker('carrier', i) },
  { name: '背負える数 40', icon: '🎒', cur: 'money', cost: 40, x: -3.8, z: -1.5, apply: () => { player.cap = 40; } },
  { name: '狩人', icon: '🪓', cur: 'money', cost: 60, x: -1.2, z: -3.6, apply: (i) => addWorker('hunter', i) },
  { name: 'レジ係', icon: '🧾', cur: 'money', cost: 80, x: -0.4, z: 3.4, needs: 4, apply: (i) => addWorker('cashier', i) },
  { name: '銃に持ち替え', icon: '🔫', cur: 'money', cost: 120, x: -3.8, z: 2.2, apply: () => setWeapon('gun') },
  { name: '敷地を東へ広げる', icon: '🌲', cur: 'money', cost: 200, x: 3.8, z: -3.0, apply: (i) => expandEast(i) },
  { name: '木こり', icon: '🪓', cur: 'money', cost: 150, x: 8.3, z: -0.6, needs: 10, always: true, apply: (i) => addWorker('lumberjack', i) },
  { name: '木材の売り場', icon: '🏪', cur: 'wood', cost: 30, x: 12.5, z: 3.4, needs: 10, always: true, apply: (i) => addShop('wood', 12.5, 6, 4, i) },
  { name: '背負える数 80＋運び屋', icon: '🎒', cur: 'money', cost: 300, x: -3.6, z: -4.9, needs: 10, apply: (i) => { player.cap = 80; addWorker('carrier', i); } },
  { name: 'ストーブ強化', icon: '🔥', cur: 'wood', cost: 100, x: 2.2, z: -2.6, needs: 12, apply: (i) => stoveUpgrade(i) },
  { name: '回転する斧', icon: '🌀', cur: 'money', cost: 400, x: 16.5, z: 2.0, needs: 10, always: true, apply: () => setSpin(3, 2.2) },
  { name: '焼き台', icon: '🔥', cur: 'money', cost: 250, x: 4.6, z: 2.4, needs: 10, always: true, apply: (i) => addGrill(i) },
  { name: '焼き肉屋＋店員（生肉の売り場は閉店）', icon: '🍖', cur: 'money', cost: 350, x: 8.5, z: 3.4, needs: 16, always: true, apply: (i) => { addShop('cooked', 8.5, 6, 8, i); addWorker('server', i); shops.meat.close(); } },
  { name: '鉱山を開く', icon: '⛏️', cur: 'money', cost: 800, x: 6, z: -8.5, needs: 14, apply: (i) => openMine(i) },
  { name: '鉱夫', icon: '⛏️', cur: 'money', cost: 500, x: -3, z: -12, needs: 18, always: true, apply: (i) => addWorker('miner', i) },
  { name: '回転する斧 ×5', icon: '🌀', cur: 'money', cost: 1500, x: 16.5, z: 2.0, needs: 15, apply: () => setSpin(5, 2.7) },
];
TILE_DEFS.push(
  { name: '肉の回収所', icon: '🧲', cur: 'money', cost: 300, x: -4.6, z: 2.4, needs: 10, always: true, apply: (i) => addHopper(i) },
  { name: 'ベルトコンベア', icon: '🛤️', cur: 'money', cost: 400, x: -2.0, z: 2.6, needs: 21, always: true, apply: (i) => addMeatBelt(i) },
  { name: '焼き肉コンベア', icon: '🛤️', cur: 'money', cost: 500, x: 5.8, z: -1.0, needs: [22, 17], always: true, apply: (i) => addCookedBelt(i) },
  { name: '運び屋の大きなかご', icon: '🧺', cur: 'money', cost: 250, x: -4.6, z: -0.2, needs: 10, always: true, apply: () => { carrierLv = 1; } },
  { name: '運び屋を2人増やす', icon: '🧑‍🔧', cur: 'money', cost: 300, x: -4.6, z: -0.2, needs: 24, always: true, apply: (i) => { addWorker('carrier', i); addWorker('carrier', i); } },
  { name: '磁石（拾う範囲 2倍）', icon: '🧲', cur: 'money', cost: 350, x: -1.0, z: -4.6, needs: 10, always: true, apply: () => { player.magnet = 6; } },
  { name: 'コンベアの速さ 2倍', icon: '⚡', cur: 'money', cost: 800, x: -2.0, z: 2.6, needs: 22, always: true, apply: () => { beltSpeed = 4.4; } },
  { name: '売り場を全部2列に', icon: '🧍🧍', cur: 'money', cost: 400, x: 8.2, z: -3.6, needs: 10, always: true, apply: () => setLanes(2) },
  { name: '売り場を全部3列に', icon: '👨‍👩‍👦', cur: 'money', cost: 1200, x: 8.2, z: -3.6, needs: 28, always: true, apply: () => setLanes(3) },
  { name: '森を広げる（木 +18本・木こり +2人）', icon: '🌲', cur: 'money', cost: 800, x: 20, z: 3, needs: 14, always: true, apply: (i) => { growForest(i); addWorker('lumberjack', i); addWorker('lumberjack', i); } },
  { name: '木の育つ速さ 2倍', icon: '🌱', cur: 'money', cost: 1000, x: 20, z: 3, needs: 30, always: true, apply: () => { treeGrow = 2; } },
);
// 値段を全体的に安く（お金と木は3割、肉は5割）
const PRICE_RATE = { money: 0.3, wood: 0.3, meat: 0.5 };
for (const d of TILE_DEFS) d.cost = Math.max(5, Math.round(d.cost * PRICE_RATE[d.cur] * (1 - 0.06 * perk('cheap')) / 5) * 5);
const OLD_TILE_COUNT = 15; // 保存データ v1 のときの数（無限マスの番号を付け替えるため）
function needsMet(d) { return d.needs === undefined || (Array.isArray(d.needs) ? d.needs.every(n => done.has(n)) : done.has(d.needs)); }
// 全設備のあとに続く強化。売値は掛け算で伸び続けるので、収入が頭打ちにならない
const PRICE_UP = 1.15, CREW_MAX = { hunter: 8, lumberjack: 8, miner: 6, carrier: 8 };
let priceLv = 0;
const craft = { hunter: 0, lumberjack: 0, miner: 0, carrier: 0 }; // 人数が上限になった後の腕前（速さ +20% ずつ、最大3倍）
const ENDLESS = [
  { name: '売値 +15%（全部の売り場と鉱山）', icon: '💹', kind: 'price' },
  { name: '狩人', icon: '🪓', kind: 'hunter' },
  { name: '木こり', icon: '🌲', kind: 'lumberjack' },
  { name: '売値 +15%（全部の売り場と鉱山）', icon: '💹', kind: 'price' },
  { name: '鉱夫', icon: '⛏️', kind: 'miner' },
  { name: '運び屋', icon: '🧑‍🔧', kind: 'carrier' },
];
function crewFull(kind) { return workers.filter(w => w.kind === kind).length >= CREW_MAX[kind]; }
function applyEndless(kind, inst) {
  if (kind === 'price') { priceLv++; if (!inst) setTimeout(() => toast(`💹 売値が上がった！ 今は最初の ${Math.pow(PRICE_UP, priceLv).toFixed(1)}倍`), 900); return; }
  if (kind === 'carrier') player.cap += 60;
  if (crewFull(kind)) craft[kind]++; else addWorker(kind, inst);
}
function fmt(n) { return n < 100000 ? String(n) : n < 1e8 ? (n / 1e4).toFixed(n < 1e6 ? 1 : 0) + '万' : (n / 1e8).toFixed(1) + '億'; }
const ENDLESS_SPOTS = [[-7, -3], [15, -8.6], [20, 3]];
function tileDef(i) {
  if (i < TILE_DEFS.length) return TILE_DEFS[i];
  const k = i - TILE_DEFS.length, e = ENDLESS[k % ENDLESS.length], [x, z] = ENDLESS_SPOTS[k % ENDLESS_SPOTS.length];
  return {
    name: e.kind === 'price' ? e.name : crewFull(e.kind) ? `${e.name}の腕を上げる（速さ +20%）` : `${e.name}を増やす`, icon: e.icon, cur: 'money', cost: Math.round(80 * Math.pow(1.13, k) * (1 - 0.06 * perk('cheap')) / 10) * 10, x, z, needs: TILE_DEFS.length - 1,
    apply: (inst) => applyEndless(e.kind, inst),
  };
}
const done = new Set();
const paid = {};
const tiles = new Map(); // i -> {def, mesh, ctx, tex}
function tileVisible() {
  const out = [];
  for (let i = 0; out.length < 2 && i < 400; i++) {
    if (done.has(i)) continue;
    const d = tileDef(i);
    if (!needsMet(d)) { if (out.length === 0) continue; else break; }
    out.push(i);
  }
  // 森の木こり・木材の売り場は、敷地を広げたらすぐ出す（前のマスが残っていても）
  for (let i = 0; i < TILE_DEFS.length; i++) {
    const d = TILE_DEFS[i];
    if (d.always && !done.has(i) && needsMet(d) && !out.includes(i)) out.push(i);
  }
  return out;
}
function drawTile(t) {
  const { ctx, def } = t;
  const remain = Math.max(0, def.cost - (paid[t.i] || 0));
  ctx.clearRect(0, 0, 256, 256);
  ctx.fillStyle = 'rgba(70,45,30,0.55)';
  roundRect(ctx, 14, 14, 228, 228, 30); ctx.fill();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 10; ctx.lineCap = 'round';
  for (const [x, y, dx, dy] of [[14, 14, 1, 1], [242, 14, -1, 1], [14, 242, 1, -1], [242, 242, -1, -1]]) {
    ctx.beginPath(); ctx.moveTo(x + dx * 50, y); ctx.lineTo(x, y); ctx.lineTo(x, y + dy * 50); ctx.stroke();
  }
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = '84px sans-serif';
  ctx.fillText(def.icon, 128, 98);
  ctx.fillStyle = '#fff';
  ctx.font = '900 54px -apple-system, "Hiragino Sans", sans-serif';
  ctx.fillText(`${ICON[def.cur]}${fmt(remain)}`, 128, 192);
  t.tex.needsUpdate = true;
}
function refreshTiles(animate = true) {
  const vis = new Set(tileVisible());
  for (const [i, t] of tiles) if (!vis.has(i)) { scene.remove(t.mesh); tiles.delete(i); }
  for (const i of vis) {
    if (tiles.has(i)) continue;
    const def = tileDef(i);
    const c = document.createElement('canvas'); c.width = c.height = 256;
    const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.4).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false }));
    m.position.set(def.x, 0.06, def.z);
    scene.add(m);
    const t = { i, def, mesh: m, ctx: c.getContext('2d'), tex, payT: 0, shown: -1 };
    tiles.set(i, t);
    drawTile(t);
    if (animate) pop(m);
  }
}
function updateTiles(dt) {
  const pp = player.g.position;
  for (const [i, t] of tiles) {
    const def = t.def;
    const on = Math.abs(pp.x - def.x) < 1.25 && Math.abs(pp.z - def.z) < 1.25;
    // 枠がふわふわ脈打つ。乗ると少し沈む
    const sc = on ? 0.93 + Math.sin(clock * 18) * 0.02 : 1 + Math.sin(clock * 5 + i) * 0.04;
    t.mesh.scale.set(sc, 1, sc);
    if (!on) { t.payT = 0; continue; }
    if ((paid[i] || 0) >= def.cost) { completeTile(i); return; } // 値下げ前に払い過ぎていた分
    t.payT -= dt;
    while (t.payT <= 0) {
      t.payT += 0.035;
      const remain = def.cost - (paid[i] || 0);
      const owned = def.cur === 'money' ? S.money : S[def.cur];
      if (remain <= 0 || owned <= 0) break;
      const step = Math.max(1, Math.ceil(def.cost / 30));
      const amt = Math.min(step, owned, remain);
      S[def.cur] -= amt;
      paid[i] = (paid[i] || 0) + amt;
      const type = def.cur === 'money' ? 'cash' : def.cur;
      const from = player.stack.topWorld(def.cur === 'money' ? 'cash' : def.cur);
      syncPlayer();
      fly(type, from, (o) => o.set(def.x, 0.2, def.z), 0.2, null, 1.0);
      sfx('pay');
      drawTile(t);
      if (paid[i] >= def.cost) { completeTile(i); return; }
    }
  }
}
function completeTile(i) {
  const def = tileDef(i);
  done.add(i); delete paid[i];
  const t = tiles.get(i);
  if (t) { scene.remove(t.mesh); tiles.delete(i); }
  def.apply(false);
  puff(def.x, def.z, 1.4, 9);
  sfx('build'); shake = Math.max(shake, 0.15);
  toast(`${def.icon} ${def.name} ができた！`);
  confetti(def.x, def.z);
  refreshTiles();
  save();
}

// ---------------- 拡張・強化 ----------------
function showBase(instant) {
  baseGround.visible = baseEdge.visible = true;
  if (!instant) { baseGround.scale.y = 1; }
}
function addShop(item, x, z, price, instant) {
  const s = new Shop(item, x, z, Math.round(price * TH.priceMul));
  shops[item] = s;
  fenceGaps.push(x);
  fenceSides.add('S');
  rebuildFence();
  if (!instant) pop(s.g);
  document.getElementById('r-' + item).classList.remove('hide');
}
function setWeapon(w) {
  player.weapon = w;
  player.axe.visible = w === 'axe';
  player.gun.visible = w === 'gun';
  player.p.sweep = w === 'axe';
}
function pushBearsOut() {
  for (const h of herds) {
    if (h.raid || !inZone(h.tx, h.tz, 2.5)) continue;
    const [nx, nz] = herdSpot(true);
    for (const b of bears) if (b.herd === h) b.g.position.set(nx + b.ox, 0, nz + b.oz);
    h.tx = nx; h.tz = nz;
  }
  for (const b of bears) if (!b.raid && inZone(b.g.position.x, b.g.position.z, 1)) {
    b.g.position.set(b.herd.tx + b.ox, 0, b.herd.tz + b.oz);
  }
}
function expandEast(instant) {
  zone.maxX = 18;
  fenceSides.add('N'); fenceSides.add('E'); fenceSides.add('S'); fenceSides.add('W');
  updateBaseGround(); rebuildFence(); pushBearsOut(); hideDecorInZone();
  addTower(18, -6, instant);
  for (let gx = 0; gx < 4; gx++) for (let gz = 0; gz < 3; gz++) {
    const tx = 10.5 + gx * 1.9 + (gz % 2) * 0.6, tz = -4.6 + gz * 1.9;
    if (Math.hypot(tx - 18, tz + 6) < 2.8) continue; // 見張り台と重ならない
    const t = makeTree(tx, tz);
    if (!instant) pop(t.g);
  }
  document.getElementById('r-wood').classList.remove('hide');
}
function stoveUpgrade(instant) {
  zone.minX = -10; zone.maxX = 22; zone.minZ = -10;
  updateBaseGround(); rebuildFence(); pushBearsOut(); hideDecorInZone();
  addTower(-10, -10, instant); addTower(22, -10, instant);
  stove.scale.setScalar(1.3);
  glow.scale.set(24, 1, 24);
  bearTarget = 56;
  player.cap = Math.max(player.cap, 200);
  if (!instant) {
    for (let k = 0; k < 3; k++) spawnHerd(8, true);
    setTimeout(() => toast('🎉 本丸が大きくなった！ 白熊の大群が来た！'), 1500);
  }
}

// 紙吹雪
const confettiBits = [];
const confGeo = new THREE.PlaneGeometry(0.18, 0.12);
function confetti(x, z) {
  const colors = [0xff5a5a, 0xffd54a, 0x4cc25a, 0x4aa8ff, 0xff8a2a];
  for (let i = 0; i < 26; i++) {
    const m = new THREE.Mesh(confGeo, new THREE.MeshBasicMaterial({ color: colors[i % 5], side: THREE.DoubleSide }));
    m.position.set(x, 0.5, z);
    const a = Math.random() * Math.PI * 2, s = 1 + Math.random() * 2.5;
    confettiBits.push({ m, v: new THREE.Vector3(Math.cos(a) * s, 6 + Math.random() * 4, Math.sin(a) * s), t: 1.4 });
    scene.add(m);
  }
}
function updateConfetti(dt) {
  for (let i = confettiBits.length - 1; i >= 0; i--) {
    const c = confettiBits[i];
    c.t -= dt; c.v.y -= 12 * dt; c.v.multiplyScalar(0.98);
    c.m.position.addScaledVector(c.v, dt);
    c.m.rotation.x += dt * 8; c.m.rotation.y += dt * 6;
    if (c.t <= 0 || c.m.position.y < 0) { scene.remove(c.m); c.m.material.dispose(); confettiBits.splice(i, 1); }
  }
}

// ---------------- 雪 ----------------
const SNOW_N = 450;
const snowGeo = new THREE.BufferGeometry();
const snowPos = new Float32Array(SNOW_N * 3);
for (let i = 0; i < SNOW_N; i++) {
  snowPos[i * 3] = (Math.random() - 0.5) * 40; snowPos[i * 3 + 1] = Math.random() * 22; snowPos[i * 3 + 2] = (Math.random() - 0.5) * 40;
}
snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPos, 3));
const snow = new THREE.Points(snowGeo, new THREE.PointsMaterial({ color: TH.snow, size: TH.snowSize, transparent: true, opacity: 0.9, depthWrite: false }));
scene.add(snow);
function updateSnow(dt) {
  for (let i = 0; i < SNOW_N; i++) {
    snowPos[i * 3 + 1] -= dt * (1.6 + (i % 5) * 0.3) * TH.snowSpeed;
    snowPos[i * 3] += Math.sin(i + clock * 0.7) * dt * 0.3;
    if (snowPos[i * 3 + 1] < 0) snowPos[i * 3 + 1] = 22;
  }
  snowGeo.attributes.position.needsUpdate = true;
  snow.position.set(camTarget.x, 0, camTarget.z);
}

// ---------------- 入力（どこでもドラッグ） ----------------
const joyEl = document.getElementById('joy'), knobEl = document.getElementById('knob'), hintEl = document.getElementById('hint');
const input = { active: false, id: null, ox: 0, oy: 0, x: 0, y: 0 };
const JOY_R = 55;
let hinted = false;
function uiTarget(e) { return e.target.closest && e.target.closest('#gear, #menu, #cards, #perks'); }
window.addEventListener('pointerdown', (e) => {
  initAudio();
  if (uiTarget(e) || input.active) return;
  input.active = true; input.id = e.pointerId; input.ox = e.clientX; input.oy = e.clientY; input.x = input.y = 0;
  joyEl.style.display = 'block'; joyEl.style.left = e.clientX + 'px'; joyEl.style.top = e.clientY + 'px';
  knobEl.style.transform = 'translate(0,0)';
});
window.addEventListener('pointermove', (e) => {
  if (!input.active || e.pointerId !== input.id) return;
  let dx = e.clientX - input.ox, dy = e.clientY - input.oy;
  const d = Math.hypot(dx, dy);
  if (d > JOY_R) { dx = dx / d * JOY_R; dy = dy / d * JOY_R; }
  input.x = dx / JOY_R; input.y = dy / JOY_R;
  knobEl.style.transform = `translate(${dx}px,${dy}px)`;
  if (!hinted && d > 10) { hinted = true; hintEl.style.display = 'none'; }
});
function endPointer(e) {
  if (e.pointerId !== input.id) return;
  input.active = false; input.x = input.y = 0; joyEl.style.display = 'none';
}
window.addEventListener('pointerup', endPointer);
window.addEventListener('pointercancel', endPointer);
document.addEventListener('touchmove', (e) => e.preventDefault(), { passive: false });
document.addEventListener('gesturestart', (e) => e.preventDefault());
// パソコンで試すとき用のキー操作
const keys = {};
window.addEventListener('keydown', (e) => { keys[e.key] = true; initAudio(); });
window.addEventListener('keyup', (e) => { keys[e.key] = false; });

// ---------------- HUD・トースト・メニュー ----------------
const HUD_KEYS = ['meat', 'cooked', 'wood', 'gold', 'money'];
const hudEls = Object.fromEntries(HUD_KEYS.map(k => [k, document.querySelector(`#r-${k} .v`)]));
const shownHud = Object.fromEntries(HUD_KEYS.map(k => [k, -1]));
function hud() {
  for (const k of HUD_KEYS) {
    if (shownHud[k] !== S[k]) {
      const up = S[k] > shownHud[k];
      shownHud[k] = S[k];
      hudEls[k].textContent = k === 'money' && S[k] >= 1e6 ? fmt(S[k]) : S[k];
      if (up) {
        const el = hudEls[k].parentElement; el.classList.add('bump');
        clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('bump'), 120);
      }
    }
  }
}
function syncPlayer() { stackCounts.meat = S.meat; stackCounts.cooked = S.cooked; stackCounts.wood = S.wood; stackCounts.gold = S.gold; stackCounts.cash = Math.min(S.money, 260); player.stack.sync(stackCounts); hud(); }
const stackCounts = {};
let toastT = null;
function toast(msg) {
  const el = document.getElementById('toast');
  el.textContent = T(msg); el.style.opacity = 1;
  clearTimeout(toastT); toastT = setTimeout(() => { el.style.opacity = 0; }, 2200);
}
const menu = document.getElementById('menu');
document.getElementById('gear').addEventListener('click', () => { updateMoveUI(); menu.style.display = 'flex'; });
document.getElementById('b-close').addEventListener('click', () => { menu.style.display = 'none'; });
const bSound = document.getElementById('b-sound');
bSound.textContent = soundOn ? '音：オン' : '音：オフ';
bSound.addEventListener('click', () => {
  soundOn = !soundOn; localStorage.setItem('shirokuma-sound', soundOn ? '1' : '0');
  bSound.textContent = soundOn ? '音：オン' : '音：オフ';
});
const bStage = document.getElementById('b-stage');
bStage.textContent = JUNGLE ? '🏔️ 雪原ステージへ' : '🌴 ジャングルステージへ';
document.getElementById('b-stage-now').textContent = (JUNGLE ? '今：ジャングル' : '今：雪原');
bStage.addEventListener('click', () => {
  save();
  localStorage.setItem('shirokuma-stage', JUNGLE ? 'snow' : 'jungle');
  location.href = location.pathname;
});
document.getElementById('b-reset').addEventListener('click', () => {
  if (confirm('このステージを最初からやり直しますか？（今の進み具合は消えます。⭐と受け継ぐ力は残ります）')) {
    resetting = true; localStorage.removeItem(SAVE_KEY); location.reload();
  }
});
let resetting = false;

// 画面の外にある次のマスへの矢印
const arrowEl = document.getElementById('arrow');
function updateArrow() {
  const vis = tileVisible();
  let d = vis.length ? tileDef(vis[0]) : null;
  const raider = bears.find(b => b.alive && b.raid);
  if (raider) d = { x: raider.g.position.x, z: raider.g.position.z };
  arrowEl.style.borderBottomColor = raider ? '#ff4d4d' : '#ffd54a';
  if (!d) { arrowEl.style.display = 'none'; return; }
  const v = new THREE.Vector3(d.x, 0, d.z).project(camera);
  if (Math.abs(v.x) < 0.9 && Math.abs(v.y) < 0.85 && v.z < 1) { arrowEl.style.display = 'none'; return; }
  const ang = Math.atan2(v.y, v.x);
  const w = window.innerWidth, h = window.innerHeight;
  const ex = Math.cos(ang), ey = Math.sin(ang);
  const k = Math.min(0.85 / Math.abs(ex || 1e-6), 0.8 / Math.abs(ey || 1e-6));
  const sx = (ex * k + 1) / 2 * w, sy = (1 - ey * k) / 2 * h;
  arrowEl.style.display = 'block';
  arrowEl.style.left = sx + 'px'; arrowEl.style.top = sy + 'px';
  arrowEl.style.transform = `rotate(${Math.PI / 2 - ang}rad)`;
}

// ---------------- 保存 ----------------
function save() {
  if (resetting) return;
  const data = {
    ...metaState(), v: 3, tc: TILE_DEFS.length, done: [...done], paid, S: { ...S },
    hopper: hopper ? hopper.count + hopper.coming + (meatBelt ? meatBelt.count() : 0) : 0,
    grill: grill ? { raw: grill.raw + grill.reserved, cooked: grill.cooked + grill.coming } : null,
    mine: mine ? { cash: mine.cash, cart: mine.cart.count + mine.cart.coming } : null,
    shops: Object.fromEntries(Object.entries(shops).map(([k, s]) => [k, { stock: s.stock + s.reserved, cash: s.cash }])),
    px: player.g.position.x, pz: player.g.position.z,
  };
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(data)); } catch (e) { /* 保存できなくても続行 */ }
}
function load() {
  let data = null;
  try { data = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch (e) { data = null; }
  if (!data) return false;
  let savedTc = data.tc || ((data.v || 1) < 2 ? OLD_TILE_COUNT : 21);
  let refund = 0;
  if (savedTc === 38 || savedTc === 29) {
    // 外した設備（28 = 金庫、29〜37 = 派手な設備）は代金を返し、無限マスの番号を詰める
    const COST = [600, 750, 450, 1250, 1000, 600, 250, 1500, 2000, 1000], F = 28, cut = savedTc - F;
    const np = {};
    for (const i of data.done) if (i >= F && i < savedTc) refund += COST[i - F];
    for (const [k, v] of Object.entries(data.paid || {})) { const i = +k; if (i >= F && i < savedTc) refund += v; else np[i >= savedTc ? i - cut : i] = v; }
    data.done = data.done.filter(i => i < F || i >= savedTc).map(i => i >= savedTc ? i - cut : i);
    data.paid = np; savedTc = F;
  }
  if (savedTc < TILE_DEFS.length) {
    // マスが増えた分、無限マスの番号をずらす
    const shift = TILE_DEFS.length - savedTc;
    data.done = data.done.map(i => i >= savedTc ? i + shift : i);
    const np = {};
    for (const [k, v] of Object.entries(data.paid || {})) { const i = +k; np[i >= savedTc ? i + shift : i] = v; }
    data.paid = np;
  }
  const list = [...data.done].sort((a, b) => a - b);
  for (const i of list) { done.add(i); tileDef(i).apply(true); }
  Object.assign(paid, data.paid || {});
  Object.assign(S, data.S || {});
  S.money += refund;
  if (refund) setTimeout(() => toast(`外した設備の代金 💵${refund} を返しました`), 1200);
  loadMetaState(data);
  for (const [k, v] of Object.entries(data.shops || {})) if (shops[k]) {
    shops[k].stock = v.stock; shops[k].cash = v.cash; shops[k].syncStock(); shops[k].syncCash();
  }
  if (grill && data.grill) { grill.raw = data.grill.raw; grill.cooked = data.grill.cooked; grill.sync(); }
  if (hopper && data.hopper) { hopper.count = data.hopper; hopper.sync(); }
  if (mine && data.mine) { mine.cash = data.mine.cash; mine.cart.count = data.mine.cart; mine.syncCash(); mine.placeCart(); }
  player.g.position.set(data.px || 0, 0, data.pz || 3);
  return true;
}
document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
window.addEventListener('pagehide', save);

// ---------------- プレイヤーの更新 ----------------
let attackTargetsTmp = [];
function updatePlayer(dt) {
  let ix = input.x, iy = input.y;
  if (keys.ArrowLeft || keys.a) ix -= 1; if (keys.ArrowRight || keys.d) ix += 1;
  if (keys.ArrowUp || keys.w) iy -= 1; if (keys.ArrowDown || keys.s) iy += 1;
  const mag = Math.min(1, Math.hypot(ix, iy));
  const pos = player.g.position;
  let vx = 0, vz = 0;
  if (mag > 0.08) {
    const n = Math.hypot(ix, iy);
    const sx = ix / n, sy = iy / n, cy = Math.cos(YAW), sn = Math.sin(YAW);
    vx = (sx * cy + sy * sn) * player.speed * mag; vz = (-sx * sn + sy * cy) * player.speed * mag;
    pos.x += vx * dt; pos.z += vz * dt;
    // ストーブにはめり込まない
    const sd = Math.hypot(pos.x, pos.z), sr = STOVE_R * stove.scale.x + 0.3;
    if (sd < sr) { pos.x = pos.x / sd * sr; pos.z = pos.z / sd * sr; }
    pos.x = Math.max(-40, Math.min(50, pos.x)); pos.z = Math.max(-40, Math.min(30, pos.z));
    faceTo(player.g, vx, vz, dt, 16);
    if (!hinted && mag > 0.2) { hinted = true; hintEl.style.display = 'none'; }
  }
  player.vel.set(vx, 0, vz);
  // 背中の揺れ（体の向きに合わせて変換）
  const r = player.g.rotation.y, c = Math.cos(r), s = Math.sin(r);
  const lvx = vx * c - vz * s, lvz = vx * s + vz * c;
  player.stack.update(dt, lvx, lvz);
  animPerson(player.p, Math.hypot(vx, vz), dt);

  // 自動攻撃
  player.cd -= dt;
  if (player.cd <= 0) {
    const range = (player.weapon === 'gun' ? 6 : 1.9) * rangeK();
    attackTargetsTmp.length = 0;
    let nearest = null, nd = 1e9;
    for (const b of bears) if (b.alive) {
      const d = Math.hypot(b.g.position.x - pos.x, b.g.position.z - pos.z);
      if (d < range + (b.boss ? 1.4 : 0)) attackTargetsTmp.push(b);
      if (d < nd) { nd = d; nearest = b; }
    }
    if (attackTargetsTmp.length) {
      if (player.weapon === 'gun') {
        player.cd = 0.3 * atkMul(); player.p.swing = 0.12;
        const tgt = attackTargetsTmp.sort((a, b) =>
          Math.hypot(a.g.position.x - pos.x, a.g.position.z - pos.z) - Math.hypot(b.g.position.x - pos.x, b.g.position.z - pos.z))[0];
        faceTo(player.g, tgt.g.position.x - pos.x, tgt.g.position.z - pos.z, 1, 1);
        shoot(new THREE.Vector3(pos.x, 1.1, pos.z), tgt, dmgP());
        if (attackTargetsTmp[1]) shoot(new THREE.Vector3(pos.x, 1.1, pos.z), attackTargetsTmp[1], dmgP());
      } else {
        player.cd = 0.42 * atkMul(); player.p.swing = player.p.swingDur = 0.36;
        if (mag <= 0.08 && nearest) faceTo(player.g, nearest.g.position.x - pos.x, nearest.g.position.z - pos.z, 1, 1);
        // 振り抜いた瞬間に当たる（斧は周りをまとめて）
        player.strike = { t: 0.14, bears: attackTargetsTmp.slice() };
      }
    } else {
      // 白熊がいなければ木を切る
      let hit = false;
      for (const t of trees) if (t.alive && Math.hypot(t.g.position.x - pos.x, t.g.position.z - pos.z) < 1.6) {
        player.cd = 0.42; player.p.swing = player.p.swingDur = 0.36;
        faceTo(player.g, t.g.position.x - pos.x, t.g.position.z - pos.z, 1, 1);
        player.strike = { t: 0.14, tree: t }; hit = true;
        break;
      }
      if (!hit && mine) for (const o of mine.ores) if (o.alive && Math.hypot(o.g.position.x - pos.x, o.g.position.z - pos.z) < 1.9) {
        player.cd = 0.42; player.p.swing = player.p.swingDur = 0.36;
        faceTo(player.g, o.g.position.x - pos.x, o.g.position.z - pos.z, 1, 1);
        player.strike = { t: 0.14, ore: o };
        break;
      }
    }
  }
  // 斧が当たる瞬間
  if (player.strike) {
    player.strike.t -= dt;
    if (player.strike.t <= 0) {
      const st = player.strike; player.strike = null;
      let any = false;
      if (st.bears) for (const b of st.bears) if (b.alive && Math.hypot(b.g.position.x - pos.x, b.g.position.z - pos.z) < 2.6 * rangeK() + (b.boss ? 1.4 : 0)) { hitBear(b, dmgP(), pos.x, pos.z); any = true; }
      if (st.tree) { hitTree(st.tree, 1, true); burst(st.tree.g.position.x, 1.0, st.tree.g.position.z, 5, 0xc8955a); any = true; }
      if (st.ore) { hitOre(st.ore, 1, true); burst(st.ore.g.position.x, 1.0, st.ore.g.position.z, 5, 0xbfc6cf); any = true; }
      if (any) { hitStop = 0.05; shake = Math.max(shake, 0.06); }
    }
  }
  // 拾う
  let picks = 0;
  for (let i = groundItems.length - 1; i >= 0 && picks < 4; i--) {
    const it = groundItems[i];
    if (!it.alive) break;
    const isCash = it.type === 'cash';
    if (!isCash && carried() >= player.cap) continue;
    const d = Math.hypot(it.m.position.x - pos.x, it.m.position.z - pos.z);
    if (d > player.magnet * rangeK() + (isCash ? 3 : 0) || it.age < 0.3) continue; // 少し宙に浮いてから吸い寄せられる
    picks++;
    const type = it.type;
    const from = it.m.position.clone();
    if (it.claim && it.claim.target === it) it.claim.target = null;
    removeGround(it);
    player.incoming++;
    if (isCash) { player.incoming--; const v = it.val || CASH_VAL; fly('cash', from, (o) => player.stack.topWorld('cash', o), 0.3, () => { S.money += v; syncPlayer(); sfx('coin'); }, 1.6); }
    else fly(type, from, (o) => player.stack.topWorld(type, o), 0.3, () => { player.incoming--; S[type]++; syncPlayer(); sfx('pop'); }, 1.6);
  }
  // 体力（拠点の中では回復）
  if (player.hurtT > 0) player.hurtT -= dt;
  const bearNear = bears.some(b => b.alive && Math.hypot(b.g.position.x - pos.x, b.g.position.z - pos.z) < 6);
  if (!bearNear && (inZone(pos.x, pos.z, 0) || Math.hypot(pos.x, pos.z) < 8)) {
    if (player.hp < player.maxHp) {
      player.hp = Math.min(player.maxHp, player.hp + dt * 6);
      setBar(player.bar, player.hp / player.maxHp, 0x55dd55);
    }
  }
  // MAX 表示
  const full = carried() >= player.cap;
  maxSprite.visible = full;
  if (full) {
    player.g.localToWorld(tmpV.set(0, 0.95 + player.stack.height(), -0.5));
    maxSprite.position.copy(tmpV);
  }
}

// ---------------- メインループ ----------------
let shake = 0;
let hitStop = 0;
let clock = 0;
let saveT = 0;
let fpsT = 0, fpsN = 0;
const fpsEl = DEBUG ? Object.assign(document.createElement('div'), { id: 'fps' }) : null;
if (fpsEl) document.body.appendChild(fpsEl);

function init() {
  const loaded = load();
  if (!loaded) toast('白熊を倒して肉を集めよう！');
  else { hinted = true; hintEl.style.display = 'none'; }
  if (DEBUG) { S.money += 2000; S.meat += 30; S.wood += 150; }
  applySkills(); updateDayUI(); startQuest(true);
  if (cyc.card) openCards();
  else if (movedIn) openPerks();
  syncPlayer();
  refreshTiles(false);
  // 最初から画面に群れが見えるように、北と東の近くに置く
  for (const [hx, hz, n] of [[0, -9.5, 6], [9, 1, 5]]) {
    if (inZone(hx, hz, 2.5)) continue;
    const herd = { tx: hx, tz: hz, wait: 2 + Math.random() * 2 };
    herds.push(herd);
    for (let i = 0; i < n; i++) spawnBear(herd, hx, hz);
  }
  while (bears.length < bearTarget) spawnHerd(6 + Math.floor(Math.random() * 5), false);
  setBar(player.bar, player.hp / player.maxHp, 0x55dd55);
  camTarget.copy(player.g.position);
}
init();

let last = performance.now();
function frame(now) {
  const rdt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (paused) { renderer.render(scene, camera); requestAnimationFrame(frame); return; } // 選んでいる間は止まる
  // ヒットストップ：当たった瞬間だけ時間をほぼ止める
  const dt = hitStop > 0 ? rdt * 0.12 : rdt;
  if (hitStop > 0) hitStop -= rdt;
  clock += dt;
  updatePlayer(dt);
  updateBears(dt);
  updateRaids(dt);
  updateTowers(dt);
  updateBullets(dt);
  updateTrees(dt);
  updateWorkers(dt * (1 + 0.15 * sk('crew') + 0.1 * perk('crew')));
  for (const s of Object.values(shops)) s.update(dt);
  if (grill) grill.update(dt);
  if (mine) mine.update(dt);
  if (hopper) hopper.update(dt);
  updateBelts(dt);
  updateSpin(dt);
  updateShocks(dt);
  shineCash();
  updateSnowballs(dt);
  updateQuest(dt);
  updateTiles(dt);
  updateGround(dt);
  updateFlyers(dt);
  updatePops(dt);
  updateParts(dt);
  updateConfetti(dt);
  updateSnow(dt);
  // 炎のゆらぎ
  const fire = stove.getObjectByName('fire');
  fire.scale.setScalar(1 + Math.sin(clock * 9) * 0.08 + Math.sin(clock * 23) * 0.05);
  // 光るマス
  for (const t of tiles.values()) {
    const owned = t.def.cur === 'money' ? S.money : S[t.def.cur];
    t.mesh.material.opacity = owned > 0 ? 0.85 + Math.sin(clock * 6) * 0.15 : 0.75;
  }
  // カメラ
  camTarget.lerp(player.g.position, Math.min(1, dt * 6));
  camera.position.copy(camTarget).addScaledVector(CAM_DIR, camDist);
  if (shake > 0) {
    shake = Math.max(0, shake - dt);
    camera.position.x += (Math.random() - 0.5) * shake * 2;
    camera.position.y += (Math.random() - 0.5) * shake * 2;
  }
  camera.lookAt(camTarget.x, camTarget.y + 0.5, camTarget.z);
  updateArrow();
  renderer.render(scene, camera);
  saveT += dt;
  if (saveT > 3) { saveT = 0; save(); }
  if (fpsEl) {
    fpsT += dt; fpsN++;
    if (fpsT > 0.5) { fpsEl.textContent = `${Math.round(fpsN / fpsT)}fps  bears:${bears.length} items:${groundItems.length}`; fpsT = 0; fpsN = 0; }
  }
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// テスト用（自動確認スクリプトから使う）
window.__game = { scene, THREE, renderer, camera, ENDLESS_SPOTS, tileDef, cyc, skills, stats, quest, META, startNight, endNight, openCards, openPerks, moveVillage, canMove, saleMul, save, get village() { return village; }, get paused() { return paused; }, get hopper() { return hopper; }, belts, fenceHp, fenceBroken, get grill() { return grill; }, get mine() { return mine; }, trees, zone, craft, get priceLv() { return priceLv; }, spawnBear, hitBear, herds, startRaid, stoveState, S, player, bears, done, tiles, shops, workers, completeTile, tileVisible, groundItems };

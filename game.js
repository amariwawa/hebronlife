import * as THREE from './three.module.js';

// ---------- helpers
const $ = id => document.getElementById(id);
const rand = (a, b) => a + Math.random() * (b - a);
const pick = a => a[Math.floor(Math.random() * a.length)];
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const DAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI'];
const fmt = t => String(Math.floor(t / 60) % 24).padStart(2, '0') + ':' + String(Math.floor(t % 60)).padStart(2, '0');
const naira = n => '₦' + Math.round(n).toLocaleString('en-US');
const lerpAngle = (a, b, k) => { let d = ((b - a + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; return a + d * Math.min(1, k); };
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

let AC;
function beep(f = 440, d = .15, type = 'square', v = .04) {
  try {
    AC = AC || new AudioContext();
    const o = AC.createOscillator(), g = AC.createGain();
    o.type = type; o.frequency.value = f; g.gain.value = v;
    g.gain.exponentialRampToValueAtTime(.0001, AC.currentTime + d);
    o.connect(g).connect(AC.destination); o.start(); o.stop(AC.currentTime + d);
  } catch (e) { }
}
const whistle = () => { beep(2100, .25, 'sine', .08); setTimeout(() => beep(2400, .35, 'sine', .08), 180); };
const bell = () => { beep(330, 1.4, 'triangle', .09); setTimeout(() => beep(262, 1.8, 'triangle', .09), 500); };
const thud = () => beep(70, .5, 'sawtooth', .12);
const smack = () => { beep(140, .09, 'square', .1); beep(60, .14, 'sawtooth', .1); };

// ---------- world data
const B = [
  { id: 'hall', name: 'DANIEL HALL', x: -80, z: 70, w: 44, d: 18, h: 14, door: [-80, 59], wall: '#e3d3b0', roof: 0x9c4a2f },
  { id: 'chapel', name: 'CHAPEL', x: 0, z: -80, w: 50, d: 36, h: 18, door: [0, -60], wall: '#f1ede4', roof: 0x3f5f8a },
  { id: 'cst', name: 'LECTURE THEATRE', x: 85, z: 5, w: 28, d: 44, h: 16, door: [69, 5], wall: '#d9c6a3', roof: 0x9c4a2f },
  { id: 'cafe', name: 'CAFETERIA', x: -20, z: 25, w: 26, d: 16, h: 7, door: [-20, 15], wall: '#e8c98f', roof: 0x7a3524 },
  { id: 'shop', name: 'BUTTERY', x: 22, z: 24, w: 16, d: 12, h: 6, door: [22, 16], wall: '#cfe0c0', roof: 0x356b45 },
  { id: 'barber', name: 'BARBING SALON', x: -90, z: -15, w: 12, d: 10, h: 5, door: [-82, -15], wall: '#c9d6e8', roof: 0x394e6e },
  { id: 'sa', name: 'STUDENT AFFAIRS', x: 75, z: -65, w: 22, d: 16, h: 9, door: [75, -55], wall: '#d2cfc8', roof: 0x55565c },
  { id: 'esther', name: 'ESTHER HALL · FEMALE', x: 70, z: 85, w: 44, d: 18, h: 14, door: [70, 74], wall: '#ecd3cf', roof: 0x9c4a2f },
  { id: 'lib', name: 'LIBRARY', x: -22, z: -15, w: 24, d: 20, h: 12, door: [-22, -3], wall: '#d8d2c2', roof: 0x6e4a2c },
  { id: 'senate', name: 'SENATE', x: 30, z: 70, w: 20, d: 14, h: 24, wall: '#e6e2d6', roof: 0x3f5f8a },
];
const byId = Object.fromEntries(B.map(b => [b.id, b]));
const SPOTS = [{ id: 'pitch', name: 'FOOTBALL PITCH · TRAIN', door: [-80, 18] }], DOORS = [...B.filter(b => b.door), ...SPOTS];
const NODES = [[-110, 50], [-50, 50], [0, 50], [45, 50], [110, 50], [-110, -45], [-50, -45], [0, -45], [45, -45], [110, -45],
[-80, 57], [0, -58], [67, 5], [-20, 13], [-80, -15], [75, -53], [70, 72], [0, 0], [-50, 0], [45, 0], [22, 14], [-110, 0], [110, 0], [0, 100], [-22, -3]];

function segRect(x0, z0, x1, z1, minx, minz, maxx, maxz) {
  let t0 = 0, t1 = 1; const dx = x1 - x0, dz = z1 - z0;
  for (const [p, q] of [[-dx, x0 - minx], [dx, maxx - x0], [-dz, z0 - minz], [dz, maxz - z0]]) {
    if (p === 0) { if (q < 0) return false; }
    else { const r = q / p; if (p < 0) { if (r > t1) return false; if (r > t0) t0 = r; } else { if (r < t0) return false; if (r < t1) t1 = r; } }
  }
  return true;
}
function los(ax, az, bx, bz, pad = 0) {
  for (const b of B) if (segRect(ax, az, bx, bz, b.x - b.w / 2 - pad, b.z - b.d / 2 - pad, b.x + b.w / 2 + pad, b.z + b.d / 2 + pad)) return false;
  return true;
}
const ADJ = NODES.map((a, i) => NODES.map((b, j) => j).filter(j => j !== i && Math.hypot(a[0] - NODES[j][0], a[1] - NODES[j][1]) < 120 && los(a[0], a[1], NODES[j][0], NODES[j][1], 1)));
function collide(e, r = .6) {
  for (const b of B) {
    const hx = b.w / 2 + r, hz = b.d / 2 + r, px = e.x - b.x, pz = e.z - b.z;
    if (Math.abs(px) < hx && Math.abs(pz) < hz) {
      const ox = hx - Math.abs(px), oz = hz - Math.abs(pz);
      if (ox < oz) e.x = b.x + (px < 0 ? -1 : 1) * hx; else e.z = b.z + (pz < 0 ? -1 : 1) * hz;
    }
  }
  e.x = clamp(e.x, -122, 122); e.z = clamp(e.z, -122, 122);
}

// ---------- three setup
const renderer = new THREE.WebGLRenderer({ canvas: $('gl'), antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x8ec5ee);
scene.fog = new THREE.Fog(0x8ec5ee, 90, 420);
const camera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.1, 800);
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });
const hemi = new THREE.HemisphereLight(0xffffff, 0x6d7f55, 1); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff1d0, 1.2); sun.position.set(80, 140, 60); scene.add(sun);

const std = (c, o = {}) => new THREE.MeshStandardMaterial({ color: c, roughness: .9, ...o });
const flat = (x, z, w, d, c, y = .03) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), std(c)); m.rotation.x = -Math.PI / 2; m.position.set(x, y, z); scene.add(m); return m; };
const ground = new THREE.Mesh(new THREE.PlaneGeometry(900, 900), std(0x5f9148)); ground.rotation.x = -Math.PI / 2; scene.add(ground);
function road(x, z, w, d) {
  flat(x, z, w + 3, d + 3, 0xb9b2a2, .02); flat(x, z, w, d, 0x494a52, .04);
  const horiz = w > d, len = horiz ? w : d;
  for (let s = -len / 2 + 3; s < len / 2; s += 8) flat(horiz ? x + s : x, horiz ? z : z + s, horiz ? 3.5 : .3, horiz ? .3 : 3.5, 0xf2f2f2, .06);
}
road(0, 50, 236, 9); road(0, -45, 236, 9); road(-110, 2.5, 9, 95); road(-50, 2.5, 9, 95); road(0, 2.5, 9, 95); road(45, 2.5, 9, 95); road(110, 2.5, 9, 95); road(0, 87, 9, 66);
flat(0, -55, 60, 12, 0xcfc8b8, .05); flat(-80, 57, 30, 6, 0xcfc8b8, .05); flat(68, 5, 8, 26, 0xcfc8b8, .05);
// football pitch
flat(-80, 18, 44, 28, 0x4c8a3c, .05);
for (const [x, z, w, d] of [[-80, 4.5, 44, .4], [-80, 31.5, 44, .4], [-101.8, 18, .4, 28], [-58.2, 18, .4, 28], [-80, 18, .4, 28]]) flat(x, z, w, d, 0xffffff, .07);
for (const gx of [-101.5, -58.5]) { const g = new THREE.Mesh(new THREE.BoxGeometry(.3, 2.6, 7), std(0xffffff)); g.position.set(gx, 1.3, 18); scene.add(g); }

const glowMats = [];
function wallMat(color, rx, ry) {
  const c = document.createElement('canvas'), e = document.createElement('canvas'); c.width = c.height = e.width = e.height = 128;
  const x = c.getContext('2d'), y = e.getContext('2d');
  x.fillStyle = color; x.fillRect(0, 0, 128, 128); y.fillStyle = '#000'; y.fillRect(0, 0, 128, 128);
  x.fillStyle = 'rgba(0,0,0,.08)'; x.fillRect(0, 120, 128, 8);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) {
    x.fillStyle = '#3d5166'; x.fillRect(i * 32 + 7, j * 32 + 6, 18, 20); x.fillStyle = '#6f8ca6'; x.fillRect(i * 32 + 9, j * 32 + 8, 6, 16);
    if (Math.random() < .6) { y.fillStyle = Math.random() < .8 ? '#ffd27a' : '#fff2cc'; y.globalAlpha = rand(.5, 1); y.fillRect(i * 32 + 7, j * 32 + 6, 18, 20); }
  }
  const t = new THREE.CanvasTexture(c), et = new THREE.CanvasTexture(e);
  for (const k of [t, et]) { k.wrapS = k.wrapT = THREE.RepeatWrapping; k.repeat.set(rx, ry); }
  t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.MeshStandardMaterial({ map: t, emissive: 0xffffff, emissiveMap: et, emissiveIntensity: 0, roughness: .9 }); glowMats.push(m); return m;
}
function label(text, size = 1, color = '#ffffff', bg) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 96; const x = c.getContext('2d');
  x.font = 'italic 900 56px Impact, "Arial Black", sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  if (bg) { x.fillStyle = bg; const w = Math.min(500, x.measureText(text).width + 40); x.fillRect(256 - w / 2, 8, w, 80); }
  x.lineWidth = 9; x.strokeStyle = '#12061f'; x.strokeText(text, 256, 50, 490); x.fillStyle = color; x.fillText(text, 256, 50, 490);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false, fog: false }));
  s.scale.set(16 * size, 3 * size, 1); return s;
}
for (const b of B) {
  const mx = wallMat(b.wall, b.d / 7, b.h / 5), mz = wallMat(b.wall, b.w / 7, b.h / 5), top = std(0x777777);
  const m = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), [mx, mx, top, top, mz, mz]); m.position.set(b.x, b.h / 2, b.z); scene.add(m);
  const r = new THREE.Mesh(new THREE.BoxGeometry(b.w + 2.4, 1.2, b.d + 2.4), std(b.roof)); r.position.set(b.x, b.h + .6, b.z); scene.add(r);
  const r2 = new THREE.Mesh(new THREE.BoxGeometry(b.w * .7, 1.4, b.d * .6), std(b.roof)); r2.position.set(b.x, b.h + 1.8, b.z); scene.add(r2);
  const L = label(b.name, Math.max(1, b.w / 22), '#ffffff', 'rgba(60,20,110,.85)'); L.position.set(b.x, b.h + 5.5, b.z); scene.add(L);
  if (b.door) {
    const dx = b.door[0] - b.x, dz = b.door[1] - b.z, side = Math.abs(dx) > Math.abs(dz);
    const d = new THREE.Mesh(new THREE.BoxGeometry(side ? .6 : 3.6, 4.4, side ? 3.6 : .6), std(0x3a2414));
    d.position.set(side ? b.x + Math.sign(dx) * (b.w / 2) : b.door[0], 2.2, side ? b.door[1] : b.z + Math.sign(dz) * (b.d / 2)); scene.add(d);
    const aw = new THREE.Mesh(new THREE.BoxGeometry(side ? 3 : 6, .3, side ? 6 : 3), std(0x7c3aed));
    aw.position.set(side ? b.x + Math.sign(dx) * (b.w / 2 + 1.4) : b.door[0], 4.8, side ? b.door[1] : b.z + Math.sign(dz) * (b.d / 2 + 1.4)); scene.add(aw);
  }
}
{ // chapel tower
  const c = byId.chapel;
  const t = new THREE.Mesh(new THREE.BoxGeometry(9, 36, 9), std(0xf1ede4)); t.position.set(c.x, 18, c.z + 10); scene.add(t);
  const s = new THREE.Mesh(new THREE.ConeGeometry(7, 16, 4), std(0x3f5f8a)); s.position.set(c.x, 44, c.z + 10); s.rotation.y = Math.PI / 4; scene.add(s);
  const r = new THREE.Mesh(new THREE.TorusGeometry(7.5, .35, 8, 40), new THREE.MeshBasicMaterial({ color: 0xa855f7 })); r.rotation.x = Math.PI / 2; r.position.set(c.x, 35, c.z + 10); scene.add(r);
}
for (const [x, z, w, d] of [[0, -125, 252, 2], [-125, 0, 2, 252], [125, 0, 2, 252], [-66, 125, 118, 2], [66, 125, 118, 2]]) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, 7, d), std(0xbdb5a4)); m.position.set(x, 3.5, z); scene.add(m);
  const t = new THREE.Mesh(new THREE.BoxGeometry(w, .3, d + .4), std(0x2b2b30)); t.position.set(x, 7.2, z); scene.add(t);
}
{ const g = new THREE.Mesh(new THREE.BoxGeometry(14, 6, .4), std(0x2b2b30, { wireframe: true })); g.position.set(0, 3, 125); scene.add(g);
  const L = label('NO EXEAT · NO EXIT', 1.2, '#ffffff', 'rgba(160,20,50,.9)'); L.position.set(0, 10, 124); scene.add(L); }
// lamps
const bulbMat = new THREE.MeshBasicMaterial({ color: 0xfff2c0 }), poleMat = std(0x2b2b30), pools = [];
function lamp(x, z) {
  const p = new THREE.Mesh(new THREE.CylinderGeometry(.12, .16, 6, 6), poleMat); p.position.set(x, 3, z); scene.add(p);
  const b = new THREE.Mesh(new THREE.SphereGeometry(.4, 8, 6), bulbMat); b.position.set(x, 6.1, z); scene.add(b);
  const g = new THREE.Mesh(new THREE.CircleGeometry(8, 20), new THREE.MeshBasicMaterial({ color: 0xffc860, transparent: true, opacity: .25, depthWrite: false, blending: THREE.AdditiveBlending }));
  g.rotation.x = -Math.PI / 2; g.position.set(x, .08, z); scene.add(g); pools.push(g);
}
for (let x = -100; x <= 100; x += 25) { lamp(x, 56.5); lamp(x + 12, -51.5); }
for (let z = -30; z <= 35; z += 22) for (const x of [-116.5, -56.5, 6.5, 51.5, 116.5]) lamp(x, z);
// trees, cars
const trunkG = new THREE.CylinderGeometry(.35, .45, 3, 6), leafG = new THREE.SphereGeometry(2.6, 7, 6), trunkM = std(0x5a3d25), leafMs = [std(0x2f7a36), std(0x3d8f3f), std(0x276b3a)];
for (let i = 0; i < 110; i++) {
  const x = rand(-120, 120), z = rand(-120, 120);
  if (!los(x - 4, z - 4, x + 4, z + 4, 3) || NODES.some(n => Math.abs(n[0] - x) < 8 || Math.abs(n[1] - z) < 8) || (x > -104 && x < -56 && z > 2 && z < 34)) continue;
  const s = rand(.8, 1.5), t = new THREE.Mesh(trunkG, trunkM), l = new THREE.Mesh(leafG, pick(leafMs));
  t.position.set(x, 1.5, z); l.position.set(x, 4.2 * s, z); l.scale.set(s, s * 1.1, s); scene.add(t, l);
}
const cars = [], RN = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 17, 18, 19, 21, 22];
const CADJ = NODES.map((a, i) => RN.filter(j => j !== i && (Math.abs(a[0] - NODES[j][0]) < 1 || Math.abs(a[1] - NODES[j][1]) < 1) && los(a[0], a[1], NODES[j][0], NODES[j][1], 1)));
function mkCar(x, z, rot, color, kind, node) {
  const g = new THREE.Group(), b = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1, 4.6), std(color, { roughness: .4 })), k = new THREE.Mesh(new THREE.BoxGeometry(2, .9, 2.4), std(0x1b2430, { roughness: .2 }));
  b.position.y = .8; k.position.set(0, 1.7, -.2); g.add(b, k);
  for (const [wx, wz] of [[-1.1, 1.4], [1.1, 1.4], [-1.1, -1.4], [1.1, -1.4]]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(.45, .45, .3, 10), std(0x111111)); w.rotation.z = Math.PI / 2; w.position.set(wx, .45, wz); g.add(w); }
  for (const hx of [-.7, .7]) { const h = new THREE.Mesh(new THREE.BoxGeometry(.4, .25, .1), new THREE.MeshBasicMaterial({ color: 0xfff6c8 })); h.position.set(hx, .9, 2.32); g.add(h); }
  if (kind === 'mss') { const bx = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.1, 3.3), std(0xfafafa, { roughness: .5 })); bx.position.set(0, 1.75, -.75); g.add(bx); const l = new THREE.Mesh(new THREE.BoxGeometry(1.4, .25, .4), new THREE.MeshBasicMaterial({ color: 0xff2222 })); l.position.set(0, 2.3, 1.1); g.add(l); const st = new THREE.Mesh(new THREE.BoxGeometry(2.44, .28, 3.34), std(0xc81e1e)); st.position.set(0, 1.5, -.75); g.add(st); const tg = label('MSS', .3, '#ffffff', 'rgba(170,20,30,.95)'); tg.position.set(0, 3.6, -.5); g.add(tg); }
  scene.add(g); g.position.set(x, 0, z); g.rotation.y = rot;
  const moving = node != null;
  const c = { kind, x, z, rot, v: 0, hp: 100, g, home: { x, z, rot }, moving, driver: moving, node: moving ? node : 0, homeNode: node, prev: -1, stuck: 0, phase: 0, ram: 0, on: false };
  cars.push(c); return c;
}
for (const [x, z, c, r] of [[14, 62, 0xc0392b, 0], [14, 68, 0xeeeeee, 0], [14, 74, 0x1f3a5f, 0], [58, -60, 0x222222, 0], [58, -66, 0xb8b8b8, 0], [-50, 80, 0xf1c40f, 1.57], [103, -30, 0x3b6ea5, 0]]) mkCar(x, z, r, c, 'staff');
mkCar(NODES[0][0], NODES[0][1], 0, 0x8e44ad, 'staff', 0); mkCar(NODES[8][0], NODES[8][1], 0, 0x16a085, 'staff', 8); mkCar(NODES[4][0], NODES[4][1], 0, 0xd35400, 'staff', 4); mkCar(NODES[17][0], NODES[17][1], 0, 0xecf0f1, 'staff', 17);
mkCar(63, -52, 3.14, 0xf4f4f4, 'mss'); mkCar(87, -52, 3.14, 0xf4f4f4, 'mss');
const beacon = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.2, 90, 20, 1, true), new THREE.MeshBasicMaterial({ color: 0xa855f7, transparent: true, opacity: .3, side: THREE.DoubleSide, depthWrite: false, fog: false }));
beacon.position.y = 45; scene.add(beacon);

// ---------- characters
const CM = {}, cmat = c => CM[c] || (CM[c] = new THREE.MeshStandardMaterial({ color: c, roughness: .78 }));
const lathe = pts => new THREE.LatheGeometry(pts.map(q => new THREE.Vector2(q[0], q[1])), 16);
const cyl = (rt, rb, len) => new THREE.CylinderGeometry(rt, rb, len, 10).translate(0, -len / 2, 0);
const G = {
  torsoM: lathe([[0, -.03], [.17, -.03], [.18, .06], [.195, .2], [.235, .36], [.25, .45], [.21, .51], [.08, .56], [0, .56]]),
  torsoF: lathe([[0, -.03], [.17, -.03], [.15, .08], [.155, .17], [.2, .33], [.205, .42], [.17, .5], [.07, .55], [0, .55]]),
  pelvis: new THREE.SphereGeometry(.2, 12, 8), neck: new THREE.CylinderGeometry(.055, .068, .16, 8), head: new THREE.SphereGeometry(.15, 18, 14),
  upArm: cyl(.07, .054, .31), foreArm: cyl(.054, .04, .27), hand: new THREE.SphereGeometry(.05, 8, 6), joint: new THREE.SphereGeometry(.078, 8, 6),
  thigh: cyl(.108, .076, .55), shin: cyl(.074, .048, .5), foot: new THREE.BoxGeometry(.1, .08, .27),
  hair: new THREE.SphereGeometry(.158, 14, 8, 0, Math.PI * 2, 0, Math.PI * .56), longHair: new THREE.SphereGeometry(.17, 12, 10), bun: new THREE.SphereGeometry(.085, 8, 6),
  eyeW: new THREE.SphereGeometry(.03, 8, 6), pupil: new THREE.SphereGeometry(.015, 6, 5), nose: new THREE.ConeGeometry(.024, .06, 6), ear: new THREE.SphereGeometry(.036, 6, 5), mouth: new THREE.BoxGeometry(.075, .014, .012), brow: new THREE.BoxGeometry(.055, .013, .012),
  beret: new THREE.SphereGeometry(.17, 12, 6, 0, Math.PI * 2, 0, Math.PI * .45), sash: new THREE.BoxGeometry(.62, .08, .36), skirt: new THREE.CylinderGeometry(.18, .3, .62, 14), tie: new THREE.BoxGeometry(.06, .34, .02), belt: new THREE.CylinderGeometry(.186, .186, .05, 14), collar: new THREE.BoxGeometry(.2, .05, .06)
};
const SKIN = [0x8d5a3b, 0x6e4530, 0x5c3a28, 0x7b4d33, 0x4a2e20];
function makeChar({ shirt, pants, hat, sash, skirt, tie, female }) {
  const g = new THREE.Group(), body = new THREE.Group(), skin = cmat(pick(SKIN)), sh = cmat(shirt), pa = cmat(pants), dark = cmat(0x0b0806), shoe = cmat(0x101012), u = g.userData;
  g.add(body); u.body = body;
  const add = (par, geo, mat, x, y, z) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); par.add(m); return m; };
  const piv = (par, x, y, z) => { const q = new THREE.Group(); q.position.set(x, y, z); par.add(q); return q; };
  const up = u.upper = piv(body, 0, 1.3, 0);
  add(up, female ? G.torsoF : G.torsoM, sh, 0, 0, 0).scale.set(1, 1, female ? .7 : .64);
  add(up, G.neck, skin, 0, .6, 0);
  if (!sash) add(up, G.collar, cmat(0xf4f4f4), 0, .535, .06);
  const head = u.head = piv(up, 0, .58, 0);
  add(head, G.head, skin, 0, .2, 0).scale.set(.9, 1.18, 1);
  const face = u.face = piv(head, 0, .2, 0), wh = cmat(0xf2efe8);
  for (const ex of [-.055, .055]) { add(face, G.eyeW, wh, ex, .02, .118).scale.set(1, .7, .5); add(face, G.pupil, dark, ex, .02, .134); add(face, G.brow, dark, ex, .062, .132); add(face, G.ear, skin, ex * 2.5, 0, 0).scale.set(.4, 1, .7); }
  add(face, G.nose, skin, 0, -.02, .15).rotation.x = Math.PI / 2;
  add(face, G.mouth, cmat(female ? 0x8a2f3a : 0x4a2420), 0, -.082, .132);
  if (female) { u.hair = add(head, G.longHair, dark, 0, .2, -.035); u.hair.scale.set(1, 1.12, 1); add(head, G.bun, dark, 0, .37, -.06); add(head, G.longHair, dark, 0, .06, -.09).scale.set(.85, .9, .5); }
  else { u.hair = add(head, G.hair, dark, 0, .2, 0); u.hair.scale.set(.93, 1.2, 1.03); }
  if (hat) { const b = add(head, G.beret, cmat(hat), .02, .25, 0); b.scale.set(1.12, .75, 1.12); b.rotation.z = -.25; }
  if (tie) add(up, G.tie, cmat(tie), 0, .34, female ? .145 : .158);
  if (sash) add(up, G.sash, cmat(sash), 0, .25, 0).rotation.z = .8;
  add(body, G.pelvis, pa, 0, 1.18, 0).scale.set(.95, .75, .68);
  add(body, G.belt, shoe, 0, 1.28, 0).scale.set(1, 1, female ? .7 : .64);
  if (skirt) add(body, G.skirt, pa, 0, .99, 0).scale.set(1, 1, .8);
  const sw = female ? .225 : .262;
  for (const [k, sx] of [['L', -1], ['R', 1]]) {
    const a = u['arm' + k] = piv(up, sx * sw, .47, 0); add(a, G.joint, sh, 0, 0, 0); add(a, G.upArm, sh, 0, 0, 0);
    const e = u['elb' + k] = piv(a, 0, -.31, 0); add(e, G.foreArm, female ? skin : sh, 0, 0, 0);
    const h = u['hand' + k] = piv(e, 0, -.29, 0); add(h, G.hand, skin, 0, 0, 0).scale.set(.75, 1.25, .5);
    const l = u['leg' + k] = piv(body, sx * .1, 1.14, 0); add(l, G.thigh, skirt ? skin : pa, 0, 0, 0);
    const n = u['knee' + k] = piv(l, 0, -.55, 0); add(n, G.shin, skirt ? skin : pa, 0, 0, 0); add(n, G.foot, shoe, 0, -.52, .06);
  }
  scene.add(g); return g;
}
function pose(e, moving) {
  const u = e.g.userData, now = performance.now(), down = e.state === 'ko' || e.stun > 0;
  e.g.position.set(e.x, 0, e.z); e.g.rotation.set(0, e.rot, 0);
  const f = e.flash > 0 ? 1.1 : 1; e.g.scale.set(f, f, f);
  let bx = 0, by = 0, upx = 0, upy = 0, aL = 0, aR = 0, eL = .12, eR = .12, lL = 0, lR = 0, kL = 0, kR = 0, zA = .1, hd = 0;
  if (down) {
    if (!e.wasDown) { e.wasDown = true; e.downAt = now; }
    let k = Math.min(1, (now - e.downAt) / 280); if (e.state !== 'ko' && e.stun < .5) k = Math.min(k, e.stun / .5);
    bx = -Math.PI / 2 * k; by = .14 * k; zA = 1.15 * k; lL = -.3 * k; lR = .15 * k; kL = .7 * k; eL = .7; eR = .3; hd = -.3 * k;
  } else {
    e.wasDown = false;
    const sp = moving ? (e.fast ? 1 : .6) : 0, s = Math.sin(e.phase) * sp, c = Math.cos(e.phase) * sp;
    lL = s * .95; lR = -s * .95; kL = Math.max(0, -c) * 1.3 + (moving ? .12 : 0); kR = Math.max(0, c) * 1.3 + (moving ? .12 : 0);
    aL = -s * .85; aR = s * .85; eL = eR = moving ? .3 + sp * .9 : .12; by = Math.abs(c) * .05; upx = e.fast && moving ? .24 : sp * .1;
    if (e.guard) { aL = -1.05; aR = -.9; eL = 1.95; eR = 1.9; upx += .1; upy = -.25; }
    if (e.block) { aL = aR = -1.55; eL = eR = 2.25; upx = .18; upy = 0; }
    if (e.wind > 0) { aR = .55; eR = 2.0; upy = -.5; }
    else if (e.swing > 0) { aR = -1.55; eR = .05; upy = .55; upx += .14; }
    if (e.kickT > 0) { lR = -1.5; kR = .08; upx = -.28; aL = -.8; aR = .7; eL = eR = 1.2; }
    if (e.flash > 0) { upx = -.38; hd = -.45; }
  }
  u.body.rotation.x = bx; u.body.position.y = by; u.upper.rotation.set(upx, upy, 0); u.head.rotation.x = hd;
  u.armL.rotation.set(aL, 0, -zA); u.armR.rotation.set(aR, 0, zA); u.elbL.rotation.x = -eL; u.elbR.rotation.x = -eR;
  u.legL.rotation.x = lL; u.legR.rotation.x = lR; u.kneeL.rotation.x = kL; u.kneeR.rotation.x = kR;
}
function cone(radius, half, color) {
  const m = new THREE.Mesh(new THREE.CircleGeometry(radius, 24, -Math.PI / 2 - half, half * 2), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: .22, depthWrite: false, side: THREE.DoubleSide }));
  m.rotation.x = -Math.PI / 2; m.position.y = .1; return m;
}

const player = { x: -80, z: 57, rot: Math.PI, phase: 0, g: makeChar({ shirt: 0x8b5cf6, pants: 0x1a1426, tie: 0xffffff }) };
let camYaw = Math.PI, camPitch = .32;
const ALL = [], npcs = [], mss = [], council = [];
const MALE = ['Tobi', 'Chidi', 'Emeka', 'David', 'Samuel', 'Tunde', 'Kelechi', 'Femi', 'Seun', 'Joshua', 'Bolu', 'Nonso', 'Dami', 'Uche', 'Timi', 'Ebuka', 'Jide', 'Obinna', 'Korede', 'Ayo'];
const FEMALE = ['Ada', 'Temi', 'Chioma', 'Tolu', 'Ife', 'Deborah', 'Precious', 'Favour', 'Ngozi', 'Simi', 'Kemi', 'Amaka', 'Ruth', 'Zina'];
const VIPD = ["Senator's", "Bishop's", "Commissioner's", "Bank MD's", "Governor's"];
const SHIRTS = [0xffffff, 0xcfe3f7, 0xf7d6e0, 0xe8f0c8, 0xd9d2e9, 0xbfd8d2, 0xf2e2c4];
function mk(kind, o, list, nodeSet) {
  const set = nodeSet || NODES.map((_, k) => k), ni = pick(set);
  const e = { kind, ...o, x: NODES[ni][0] + rand(-3, 3), z: NODES[ni][1] + rand(-3, 3), rot: rand(0, 6), phase: rand(0, 6), node: ni, set: nodeSet, state: o.reserve ? 'off' : 'patrol', cool: 0, lost: 0, stuck: 0, atk: 0, wind: 0, swing: 0, flash: 0, idle: 0, hp: o.max, g: makeChar(o) };
  e.bar = new THREE.Sprite(new THREE.SpriteMaterial({ color: 0xff3344, depthTest: false, fog: false })); e.bar.position.y = 2.5; e.bar.visible = false; e.g.add(e.bar);
  if (o.range) { e.cone = cone(o.range, o.half, o.coneColor); e.g.add(e.cone); }
  e.tag = label(o.tag, .24, o.tagColor, o.tagBg); e.tag.position.y = 2.82; e.g.add(e.tag);
  if (o.reserve) e.g.visible = false;
  list.push(e); ALL.push(e); return e;
}
{
  let mi = 0, fi = 0;
  for (let i = 0; i < 34; i++) {
    const female = i % 5 < 2, vip = i % 9 === 4, name = female ? FEMALE[fi++ % FEMALE.length] : MALE[mi++ % MALE.length];
    mk('stu', { female, vip, name, clique: vip ? 'BIG BOYS' : !female && i % 7 % 5 === 0 ? 'HALL BOYS' : i % 7 === 3 ? 'FELLOWSHIP' : null, desc: vip ? `${pick(VIPD)} ${female ? 'daughter' : 'son'}` : `${pick([100, 200, 300, 400])}L student`, stat: vip ? 85 : Math.round(rand(5, 60)), courage: Math.random(), rel: 0, max: female ? 30 : Math.round(rand(35, 60)), speed: rand(2.2, 3.4), shirt: vip ? 0x111111 : pick(SHIRTS), pants: female ? pick([0x1f2a44, 0x3b1f3f, 0x2d2d2d]) : pick([0x1a1a22, 0x2b3148, 0x3a2f26]), skirt: female, tie: vip ? 0xfbbf24 : female ? 0 : pick([0x8b1a1a, 0x1a3a8b, 0x333333]), tag: name + (vip ? ' ★' : ''), tagColor: vip ? '#fbbf24' : '#ffffff' }, npcs);
  }
  for (const nm of ['Dr. Okafor', 'Prof. Adeyemi', 'Dr. Bello', 'Engr. Nwosu']) mk('stu', { lect: true, reserve: true, name: nm, desc: 'Lecturer', courage: 0, rel: 0, stat: 90, max: 40, speed: 3, shirt: 0x4a4f5c, pants: 0x2a2d36, tie: 0x7a1010, tag: nm, tagColor: '#ffe9a8' }, npcs);
  const M = { shirt: 0x0c0c10, pants: 0x0c0c10, hat: 0xc81e1e, speed: 3.2, range: 23, half: .62, coneColor: 0xff3344, tag: 'MSS', tagColor: '#ffffff', tagBg: 'rgba(170,20,30,.9)', max: 70 };
  for (let i = 0; i < 6; i++) mk('mss', M, mss);
  for (let i = 0; i < 6; i++) mk('mss', { ...M, reserve: true }, mss);
  const C = { shirt: 0xffffff, pants: 0x14141c, sash: 0x9333ea, speed: 1.8, range: 13, half: .6, coneColor: 0x9333ea, tag: 'COUNCIL', tagColor: '#ffffff', tagBg: 'rgba(110,40,200,.9)', max: 40 };
  mk('sc', C, council, [11, 7, 6, 8]); mk('sc', C, council, [11, 7, 6, 8]); mk('sc', C, council, [10, 1, 0]); mk('sc', C, council, [12, 19, 3]);
}

function stepTo(e, tx, tz, speed, dt) {
  const dx = tx - e.x, dz = tz - e.z, d = Math.hypot(dx, dz);
  if (d < .01) return d;
  const ox = e.x, oz = e.z;
  e.x += dx / d * speed * dt; e.z += dz / d * speed * dt; collide(e);
  if (Math.hypot(e.x - ox, e.z - oz) < speed * dt * .3) { e.stuck += dt; e.x += -dz / d * speed * dt; e.z += dx / d * speed * dt; collide(e); } else e.stuck = Math.max(0, e.stuck - dt);
  e.rot = lerpAngle(e.rot, Math.atan2(dx, dz), 9 * dt); e.phase += dt * speed * (speed > 5 ? 1.25 : 1.9); e.fast = speed > 5;
  return d;
}
function navTo(e, tx, tz, speed, dt) {
  if (los(e.x, e.z, tx, tz, .7)) { e.nav = null; return stepTo(e, tx, tz, speed, dt); }
  e.navT = (e.navT || 0) - dt;
  if (e.nav == null || e.navT <= 0 || Math.hypot(NODES[e.nav][0] - e.x, NODES[e.nav][1] - e.z) < 2) {
    e.navT = 1.5; let best = null, bs = 1e9;
    for (let i = 0; i < NODES.length; i++) {
      const n = NODES[i], dn = Math.hypot(n[0] - e.x, n[1] - e.z);
      if (dn < 2.5 || !los(e.x, e.z, n[0], n[1], .7)) continue;
      const sc = dn + Math.hypot(n[0] - tx, n[1] - tz) * 1.4; if (sc < bs) { bs = sc; best = i; }
    }
    e.nav = best;
  }
  if (e.nav == null) return stepTo(e, tx, tz, speed, dt);
  stepTo(e, NODES[e.nav][0], NODES[e.nav][1], speed, dt); return Math.hypot(tx - e.x, tz - e.z);
}
function wander(e, dt) {
  if (e.idle > 0) { e.idle -= dt; return false; }
  const n = NODES[e.node];
  if (stepTo(e, n[0], n[1], e.speed, dt) < 2.5 || e.stuck > 3) {
    e.stuck = 0; if (e.kind === 'stu' && Math.random() < .4) e.idle = rand(1, 7);
    let opts = ADJ[e.node]; if (e.set) opts = opts.filter(j => e.set.includes(j));
    if (opts.length) e.node = pick(opts);
  }
  return true;
}
function runFrom(e, dt, sp) {
  const d = dist(e, player) || 1; stepTo(e, e.x + (e.x - player.x) / d * 10, e.z + (e.z - player.z) / d * 10, sp, dt);
}
function sees(e) {
  const dx = player.x - e.x, dz = player.z - e.z, d = Math.hypot(dx, dz);
  if (d > e.range) return false;
  let a = Math.atan2(dx, dz) - e.rot; a = Math.atan2(Math.sin(a), Math.cos(a));
  return (Math.abs(a) < e.half || d < 3) && los(e.x, e.z, player.x, player.z);
}
const nearestNode = e => { let best = 0, bd = 1e9; NODES.forEach((n, i) => { const q = Math.hypot(n[0] - e.x, n[1] - e.z); if (q < bd && (!e.set || e.set.includes(i))) { bd = q; best = i; } }); return best; };
const active = e => e.state !== 'off' && e.state !== 'ko';

// ---------- game state
const S = { started: false, paused: true, over: false, session: null };
const keys = {}, joy = { on: false, x: 0, y: 0 };
const BG = [{ name: 'Scholarship kid', money: 8000, allow: 5000, base: 0 }, { name: 'Regular student', money: 30000, allow: 15000, base: 10 }, { name: "Big man's child", money: 250000, allow: 80000, base: 45 }];
const TIERS = ['NOBODY', 'KNOWN FACE', 'BIG BOY', 'UNTOUCHABLE'];
const status = () => Math.round(clamp(S.bg.base + S.rep + Math.min(30, S.money / 10000) + (S.clique === 'BIG BOYS' ? 15 : 0), 0, 100));
const tier = () => { const s = status(); return s >= 80 ? 3 : s >= 50 ? 2 : s >= 25 ? 1 : 0; };
const stars = () => Math.max(0, Math.ceil(S.heat - .001));
const violent = () => S.assault || S.heat >= 3;
function addRep(n) { S.rep = clamp(S.rep + n, -20, 70); }
const grow = (k, n) => { S[k] = clamp(S[k] + n, 0, 100); };
function addMind(n) {
  S.mind = clamp(S.mind + n, 0, 100);
  if (S.mind <= 0 && S.rage <= 0) { S.rage = 9; S.mind = 30; if (S.car) exitCar(true); thud(); toast('SOMETHING SNAPS. For a few seconds you are not in control of yourself.', true); }
}
function joinClique(c) {
  const ok = c === 'BIG BOYS' ? tier() >= 2 || S.money >= 100000 : c === 'HALL BOYS' ? S.str >= 58 || S.rep >= 10 : S.forms === 0;
  if (!ok) return toast(c === 'BIG BOYS' ? 'Big Boys: "Come back when your account is talking." (Need BIG BOY status or ₦100,000)' : c === 'HALL BOYS' ? 'Hall Boys: "You never show yourself." (Need STR 58 or reputation 10)' : 'Fellowship: "We cannot have someone with offence forms."', true);
  S.clique = c; addRep(5); toast(c === 'BIG BOYS' ? 'You roll with the BIG BOYS now. Status +15, settlements cost half.' : c === 'HALL BOYS' ? 'You are HALL BOYS now. They will jump in when anyone fights you.' : 'You joined the FELLOWSHIP. Student Council will leave you alone, as long as you behave.', 'good');
}
function newGame(weeks, bg) {
  Object.assign(S, { started: true, over: false, paused: false, session: null, weeks, bg: BG[bg], money: BG[bg].money, rep: 0, hp: 100, week: 0, day: 0, t: 345, forms: 0, heat: 0, peak: 0, assault: false, unseen: 0, ping: 0, known: { x: 0, z: 0 }, energy: 100, stamina: 100, groom: 82, hasID: true, hasPhone: true, unkempt: false, noLight: false, noWater: false, grace: 0, sprinting: false, nearGirl: false, girlWarn: 0, gateWarn: 0, atkCd: 0, gf: null, gifts: 0, hurt: 0, str: 50, agi: 50, int: 50, mind: 80, weapon: null, car: null, clique: null, evT: 50, job: null, rage: 0, seenCd: 0, nearCar: null, nearItem: null, today: [], log: Array.from({ length: weeks }, () => ({ classes: 0, void: false, why: '' })) });
  for (const n of npcs) n.rel = 0;
  $('title').style.display = 'none'; $('end').style.display = 'none'; $('hud').style.display = 'block'; $('touch').classList.add('on');
  startDay();
}
function stats() {
  const total = S.weeks * 10; let valid = 0;
  S.log.forEach(w => { if (!w.void) valid += w.classes; });
  let rem = (S.weeks - 1 - S.week) * 10;
  if (!S.log[S.week].void) rem += S.today.filter(e => e.type === 'class' && (e.status === 'pending' || e.status === 'in')).length + (4 - S.day) * 2;
  return { valid, total, pct: valid / total * 100, max: (valid + rem) / total * 100 };
}

// ---------- UI
function toast(msg, cls) {
  const d = document.createElement('div'); d.className = 'toast' + (cls === true ? ' bad' : cls ? ' ' + cls : ''); d.textContent = msg; $('toasts').appendChild(d);
  while ($('toasts').children.length > 5) $('toasts').firstChild.remove();
  setTimeout(() => d.remove(), 6500);
}
function modal(title, text, btns) {
  S.paused = true; document.exitPointerLock && document.exitPointerLock();
  for (const k in keys) keys[k] = false;
  $('mT').textContent = title; $('mP').textContent = text; const box = $('mB'); box.innerHTML = '';
  for (const b of btns) {
    const el = document.createElement('button'); el.innerHTML = b.label + (b.sub ? `<small>${b.sub}</small>` : '');
    el.onclick = () => { $('modal').style.display = 'none'; S.paused = false; b.fn && b.fn(); }; box.appendChild(el);
  }
  $('modal').style.display = 'flex';
}
const info = (title, text, fn, label = 'Okay') => modal(title, text, [{ label, fn }]);
function pay(n) { if (S.money < n) { toast(`Insufficient funds. You need ${naira(n)}.`, true); return false; } S.money -= n; return true; }
function endGame(kind) {
  if (S.over) return; S.over = true; S.session = null; $('sess').style.display = 'none'; $('modal').style.display = 'none';
  document.exitPointerLock && document.exitPointerLock(); thud();
  const st = stats(), voided = S.log.filter(w => w.void).length;
  const T = { fail: 'STRAIGHT Fs', suspended: 'SUSPENDED', expelled: 'EXPELLED', escaped: 'ABSCONDED', win: 'CLEARED' }[kind];
  const P = {
    fail: `Your best possible attendance is now ${st.max.toFixed(0)}%. The line is 75%.\nYou will not write a single exam this semester.\n\nWeeks erased: ${voided}. You were in class for most of them. Nobody is going to look at that.`,
    suspended: `Three offence forms.\nThe disciplinary panel met for four minutes. You are suspended for four weeks, which erases four weeks of attendance, which means you will not write exams either.`,
    expelled: `You laid hands on an official and they caught you.\n\nNo panel. No letter of appeal. Your parents are called to come and carry your load. You are walked to the gate, and for the first time nobody asks for an exeat.\n\nFinal status: ${TIERS[tier()]}. They will tell stories about you in the hall for years.`,
    escaped: `You put your foot down and the gate folded like cardboard.\n\nNo exeat. No attendance. No exams. A stolen car and an open road.\nYou are expelled in absentia and, for the first time this semester, nobody is counting you.`,
    win: `Final attendance: ${st.pct.toFixed(0)}%. You are permitted to write your exams.\n\nThat is the whole prize. You get to sit the exams you paid for.\nYou finished as: ${TIERS[tier()]} · ${naira(S.money)} in the bank${S.gf ? ' · dating ' + S.gf.name : ''}.`
  }[kind];
  $('touch').classList.remove('on'); joy.on = false;
  $('endT').textContent = T; $('endP').textContent = P; $('end').style.display = 'flex'; $('hud').style.display = 'none';
}
function addForm(why) {
  S.forms++; thud(); addMind(-12); const fine = Math.min(S.money, 2000); S.money -= fine; addRep(-2);
  toast(`OFFENCE FORM ${S.forms}/3 — ${why}. Fine: ${naira(fine)}`, true);
  if (S.forms >= 3) { endGame('suspended'); return true; }
  return false;
}
function voidWeek(why) {
  const w = S.log[S.week];
  if (!w.void) { w.void = true; w.why = why; thud(); addMind(-20); toast(`WEEK ${S.week + 1} CLASS ATTENDANCE ERASED — ${why}`, true); }
  if (stats().max < 75) setTimeout(() => endGame('fail'), 900);
}
function miss(ev, note) {
  ev.status = 'missed';
  if (ev.type === 'class') { toast(note || `${ev.name}: door locked. Marked absent.`, true); if (stats().max < 75) setTimeout(() => endGame('fail'), 900); }
  else voidWeek(ev.type === 'chapel' ? 'missed chapel' : 'missed roll call');
}
function advance(mins) {
  if (mins <= 0) return;
  S.t += mins; S.energy = clamp(S.energy - mins * 4 / 60, 0, 100);
  for (const ev of S.today) if (ev.status === 'pending' && S.t > ev.lock) miss(ev);
}

// ---------- wanted level
function raise(to, why) {
  const before = stars(); S.heat = clamp(Math.max(S.heat, to), 0, 5); S.peak = Math.max(S.peak, stars()); S.unseen = 0; S.known = { x: player.x, z: player.z };
  if (stars() > before) { whistle(); if (why) toast(`${'★'.repeat(stars())} ${why}`, true); }
}
function clearWanted(escaped) {
  if (escaped && S.peak) { addRep(3 * S.peak); addMind(8); toast(`You lost them. Word spreads fast. Reputation +${3 * S.peak}`, 'good'); }
  S.heat = 0; S.peak = 0; S.assault = false; S.unseen = 0;
  for (const m of mss) { if (m.reserve && m.state !== 'off') { m.state = 'off'; m.g.visible = false; } else if (m.state === 'chase') toPatrol(m, 10); }
  for (const c of council) if (c.state === 'flee' || c.state === 'chase') toPatrol(c, 10);
}
function toPatrol(e, cool = 6) { e.tgt = null; e.state = 'patrol'; e.cool = cool; e.node = nearestNode(e); e.lost = 0; e.wind = 0; if (e.cone) e.cone.material.opacity = .22; }
function reserves() {
  const want = [0, 0, 0, 2, 4, 6][stars()]; let on = mss.filter(m => m.reserve && m.state !== 'off').length;
  for (const m of mss) if (m.reserve && m.state === 'off' && on < want) {
    const far = NODES.filter(n => Math.hypot(n[0] - player.x, n[1] - player.z) > 55), n = pick(far.length ? far : NODES);
    m.x = n[0]; m.z = n[1]; m.hp = m.max; m.state = 'chase'; m.reason = 'wanted'; m.g.visible = true; m.tag.visible = true; m.cone.visible = true; on++;
    toast('MSS reinforcements are on campus.', true);
  }
}

// ---------- weapons
const WT = [{ name: 'PLANK', dmg: 8, reach: .6, dur: 12, c: 0x8a5a2b, s: [.12, .08, 1.4] }, { name: 'BOTTLE', dmg: 11, reach: 0, dur: 3, c: 0x2e8b57, s: [.14, .14, .5] }, { name: 'BROOM', dmg: 5, reach: 1.1, dur: 16, c: 0xd9b36c, s: [.07, .07, 1.9] }, { name: 'CHAIR LEG', dmg: 13, reach: .3, dur: 7, c: 0x666a70, s: [.1, .1, .9] }, { name: 'BELT', dmg: 6, reach: .7, dur: 30, c: 0x2a1a10, s: [.08, .03, 1.1] }];
const items = [];
for (let i = 0; i < 14; i++) { const t = WT[i % WT.length], m = new THREE.Mesh(new THREE.BoxGeometry(...t.s), std(t.c)); scene.add(m); items.push({ ...t, m, x: 0, z: 0, held: false, max: t.dur }); }
function scatter() {
  for (const it of items) { const n = pick(NODES); it.x = n[0] + rand(-10, 10); it.z = n[1] + rand(-10, 10); collide(it); it.dur = it.max; it.held = false; scene.add(it.m); it.m.visible = true; it.m.position.set(it.x, .15, it.z); it.m.rotation.set(0, rand(0, 6), 0); }
}
function pickup() {
  if (S.car) return;
  if (S.weapon) return dropWeapon();
  if (!S.nearItem) return;
  const it = S.nearItem; it.held = true; S.weapon = it; player.g.userData.handR.add(it.m); it.m.position.set(0, -.04, .3); it.m.rotation.set(0, 0, 0);
  toast(`Picked up: ${it.name}. Do not let an official see you holding it.`);
}
function dropWeapon(broken, x = player.x, z = player.z) {
  const it = S.weapon; if (!it) return; S.weapon = null; it.held = false; scene.add(it.m);
  if (broken) { it.m.visible = false; it.x = 9999; return; }
  it.x = x; it.z = z; it.m.position.set(x, .15, z); it.m.rotation.set(0, rand(0, 6), 0);
}
function throwWeapon() {
  const w = S.weapon; if (!w || S.car || S.atkCd > 0) return;
  let best = null, bd = 16;
  for (const e of ALL) { if (!active(e)) continue; const d = dist(e, player); let a = Math.atan2(e.x - player.x, e.z - player.z) - player.rot; a = Math.abs(Math.atan2(Math.sin(a), Math.cos(a))); if (d < bd && a < .8) { bd = d; best = e; } }
  S.atkCd = .5; player.swing = .25;
  if (!best) return dropWeapon(false, player.x + Math.sin(player.rot) * 8, player.z + Math.cos(player.rot) * 8);
  if (Math.random() < .5 + S.agi / 220) { dropWeapon(false, best.x, best.z); toast(`The ${w.name.toLowerCase()} catches ${best.name || 'him'} clean.`); damage(best, 10 + w.dmg, 'kick'); }
  else { dropWeapon(false, best.x + rand(-3, 3), best.z + rand(-3, 3)); toast('You missed.'); }
}
function grab() {
  if (S.car || S.atkCd > 0 || S.stamina < 12) return;
  let best = null, bd = 2.4; for (const e of ALL) { if (!active(e)) continue; const d = dist(e, player); if (d < bd) { bd = d; best = e; } }
  S.atkCd = .6; S.stamina -= 12; player.swing = .25; if (!best) return;
  player.rot = Math.atan2(best.x - player.x, best.z - player.z);
  if (Math.random() < clamp(.5 + (S.str - best.max) / 80, .1, .95)) {
    best.stun = 2.4; grow('str', .4); toast(`You lift ${best.name || 'him'} and slam ${best.female ? 'her' : 'him'} on the ground.`); damage(best, 7, 'kick');
    if (active(best)) { const d = dist(best, player) || 1; best.x += (best.x - player.x) / d * 2.5; best.z += (best.z - player.z) / d * 2.5; collide(best); }
  } else { toast(`${best.name || 'He'} shrugs you off.`, true); if (best.kind === 'stu') hitStudent(best); else hitOfficial(best); }
}

// ---------- cars
function board(c) { const m = mss.filter(x => active(x) && !x.reserve).sort((a, b) => dist(a, c) - dist(b, c))[0]; if (m) { m.state = 'off'; m.g.visible = false; c.crew = m; } }
function unboard(c) { const m = c.crew; if (!m) return; c.crew = null; m.x = c.x + Math.cos(c.rot) * 2.6; m.z = c.z - Math.sin(c.rot) * 2.6; collide(m); m.g.visible = true; m.hp = m.max; if (S.heat > 0) { m.state = 'chase'; m.reason = 'wanted'; } else toPatrol(m); }
function resetCars() { for (const c of cars) { unboard(c); c.x = c.home.x; c.z = c.home.z; c.rot = c.home.rot; c.v = 0; c.hp = 100; c.wreck = c.stolen = c.on = false; c.driver = c.moving; c.node = c.moving ? c.homeNode : 0; c.prev = -1; c.g.rotation.set(0, c.rot, 0); c.g.position.set(c.x, 0, c.z); } }
function enterCar(c) {
  if (c.driver) {
    const l = npcs.find(n => n.lect && n.state === 'off');
    if (l) { l.x = c.x + Math.cos(c.rot) * 2.6; l.z = c.z - Math.sin(c.rot) * 2.6; l.hp = l.max; l.state = 'flee'; l.fleeT = 9; l.snitch = false; l.g.visible = true; l.tag.visible = true; l.stun = 1.4; }
    c.driver = false; addRep(6); smack(); raise(3, `YOU THREW ${l ? l.name.toUpperCase() : 'A LECTURER'} OUT OF THE CAR`);
  } else if (c.kind === 'mss') { unboard(c); addRep(8); raise(4, 'YOU STOLE THE MSS WHITE BOX'); }
  else if (witnessed()) raise(2, 'Car theft. Students are not permitted to drive.');
  else toast('The key is in the ignition. Staff never imagine a student would dare.');
  S.car = c; c.stolen = true; c.on = false; c.v = 0; player.g.visible = false; beep(90, .5, 'sawtooth', .08);
}
function exitCar(force) {
  const c = S.car; if (!c) return; if (!force && Math.abs(c.v) > 6) return toast('Slow down first.');
  S.car = null; c.v = 0; player.x = c.x + Math.cos(c.rot) * 2.4; player.z = c.z - Math.sin(c.rot) * 2.4; collide(player); player.g.visible = true;
}
function driveUpdate(dt) {
  const c = S.car, acc = joy.on ? (Math.abs(joy.y) > .3 ? -Math.sign(joy.y) : 0) : (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0), steer = joy.on ? (Math.abs(joy.x) > .3 ? -Math.sign(joy.x) : 0) : (keys.KeyA || keys.ArrowLeft ? 1 : 0) - (keys.KeyD || keys.ArrowRight ? 1 : 0), top = c.hp < 30 ? 15 : 27;
  c.v = clamp(c.v + acc * (acc * c.v < 0 ? 30 : 13) * dt, -8, top); c.v *= 1 - (keys.Space ? 2.5 : .35) * dt;
  c.rot += steer * 1.9 * dt * clamp(c.v / 7, -1, 1);
  const nx = c.x + Math.sin(c.rot) * c.v * dt, nz = c.z + Math.cos(c.rot) * c.v * dt; c.x = nx; c.z = nz; collide(c, 1.7);
  let hit = Math.hypot(c.x - nx, c.z - nz) > .01;
  for (const o of cars) if (o !== c) { const d = dist(o, c) || 1; if (d < 3.2) { c.x += (c.x - o.x) / d * (3.2 - d); c.z += (c.z - o.z) / d * (3.2 - d); c.v *= 1 - 1.2 * dt; } }
  if (hit) { const imp = Math.abs(c.v); if (imp > 7) { c.hp -= imp * .8; thud(); S.hurt = .12; c.v *= -.3; } else c.v *= 1 - 4 * dt; }
  S.sprinting = false; S.blocking = false; S.stamina = clamp(S.stamina + 6 * dt, 0, 100);
  player.x = c.x; player.z = c.z; player.rot = c.rot; c.g.position.set(c.x, 0, c.z); c.g.rotation.y = c.rot;
  if (c.z > 120 && Math.abs(c.x) < 7 && c.v > 17) return endGame('escaped');
  for (const e of ALL) if (active(e) && !(e.stun > 0) && dist(e, c) < 2.3 && Math.abs(c.v) > 5) { e.stun = 1.6; const dmg = Math.abs(c.v) * 2.4; c.v *= .85; damage(e, dmg, 'kick'); }
  if (c.hp <= 0) { c.wreck = true; c.g.rotation.z = .14; toast('The car is finished. Smoke everywhere. Run.', true); exitCar(true); S.hp = Math.max(5, S.hp - 15); }
}
function traffic(c, dt) {
  const n = NODES[c.node], dx = n[0] - c.x, dz = n[1] - c.z, d = Math.hypot(dx, dz);
  if (d < 2) { const o = CADJ[c.node].filter(j => j !== c.prev); c.prev = c.node; c.node = pick(o.length ? o : CADJ[c.node]); return; }
  const fx = dx / d, fz = dz / d; let blocked = dist(c, player) < 8 && (player.x - c.x) * fx + (player.z - c.z) * fz > 0;
  if (!blocked) for (const e of ALL) { if (e.state === 'off') continue; const ex = e.x - c.x, ez = e.z - c.z, f = ex * fx + ez * fz; if (f > 0 && f < 7 && Math.abs(ex * fz - ez * fx) < 1.8) { blocked = true; break; } }
  c.v += ((blocked ? 0 : 9) - c.v) * Math.min(1, 3 * dt);
  c.x += fx * c.v * dt; c.z += fz * c.v * dt; c.rot = lerpAngle(c.rot, Math.atan2(fx, fz), 5 * dt);
}
function truck(c, dt) {
  c.ram -= dt;
  if (!(S.heat >= 3 || (S.heat > 0 && S.car))) { c.on = false; unboard(c); if (Math.hypot(c.home.x - c.x, c.home.z - c.z) > 3) navTo(c, c.home.x, c.home.z, 9, dt); else c.rot = c.home.rot; return; }
  if (!c.on) { c.on = true; board(c); toast('MSS pile into the white box. It is coming for you.', true); whistle(); }
  const d = dist(c, player);
  if (!S.car && d < 7) { unboard(c); return; }
  if (S.car && !c.crew) board(c);
  if (!S.car || d > 3.5) navTo(c, S.car ? player.x : S.known.x, S.car ? player.z : S.known.z, 16 + stars(), dt);
  if (S.car && d < 3.7 && c.ram <= 0) { c.ram = 1.6; S.car.hp -= 7; S.car.v *= .75; thud(); S.hurt = .15; toast('The white box rams you.', true); }
}

// ---------- combat
function attack(kind) {
  const cost = kind === 'kick' ? 9 : 4;
  if (S.car) return;
  if (S.atkCd > 0 || S.stamina < cost) return;
  S.atkCd = kind === 'kick' ? .7 : .33; S.stamina -= cost; if (kind === 'kick') player.kickT = .25; else player.swing = .18;
  const w = S.weapon; let best = null, bd = 2.6 + (w ? w.reach : 0);
  for (const e of ALL) {
    if (!active(e)) continue; const d = dist(e, player); if (d > bd) continue;
    let a = Math.atan2(e.x - player.x, e.z - player.z) - player.rot; a = Math.abs(Math.atan2(Math.sin(a), Math.cos(a)));
    if (a < 1.2 || d < 1.3) { bd = d; best = e; }
  }
  if (!best) { beep(300, .06, 'sine', .03); return; }
  player.rot = Math.atan2(best.x - player.x, best.z - player.z);
  grow('str', .2);
  damage(best, ((kind === 'kick' ? 18 : 9) * (.6 + S.str / 125) + (w && kind !== 'kick' ? w.dmg : 0)) * (S.energy < 20 ? .7 : 1), kind);
  if (w && kind !== 'kick' && --w.dur <= 0) { toast(`Your ${w.name.toLowerCase()} breaks.`); dropWeapon(true); }
}
function damage(e, dmg, kind) {
  smack(); e.hp -= dmg; e.flash = .14;
  const d = dist(e, player) || 1, kb = kind === 'kick' ? 1.8 : .5; e.x += (e.x - player.x) / d * kb; e.z += (e.z - player.z) / d * kb; collide(e);
  if (e.kind === 'stu') hitStudent(e); else hitOfficial(e);
  if (e.hp <= 0) ko(e);
}
function witnessed() { return [...mss, ...council].some(o => active(o) && dist(o, player) < 40 && los(o.x, o.z, player.x, player.z)); }
function hitStudent(n) {
  if (n.lect) { if (n.state !== 'flee') { n.state = 'flee'; n.fleeT = 10; } addRep(3); return raise(4, `YOU LAID HANDS ON ${n.name.toUpperCase()}`); }
  if (n === S.gf) { S.gf = null; n.rel = 0; addRep(-10); toast(`You hit your own girlfriend. ${n.name} is gone and everyone saw. Reputation −10`, true); }
  if (n.state !== 'fight' && n.state !== 'flee') {
    n.rel = 0;
    if (n.vip) { n.state = 'flee'; n.fleeT = 12; toast(`${n.name}: "Do you know who my father is?!"`, true); raise(4, `You touched the ${n.desc}. One phone call and the whole security unit is out.`); }
    else if (n.female || n.courage < .35) { n.state = 'flee'; n.fleeT = 9; n.snitch = Math.random() < .65; toast(`${n.name} screams and runs.`); }
    else {
      n.state = 'fight'; toast(`${n.name}: "${pick(['You dey mad?', 'Ah! You want to try me?', 'Today today, you will explain.'])}"`);
      for (const f of npcs) if (f !== n && !f.female && !f.vip && f.state === 'patrol' && dist(f, n) < 10 && Math.random() < .3) { f.state = 'fight'; toast(`${f.name} jumps in for his guy.`, true); }
    }
    if (S.clique === 'HALL BOYS' && n.state === 'fight') for (const a of npcs) if (a.clique === 'HALL BOYS' && a.state === 'patrol' && dist(a, player) < 28) { a.state = 'fight'; a.tgt = n; toast(`${a.name}: "Who touched our guy?"`, 'good'); }
    if (S.clique === 'FELLOWSHIP') { S.clique = null; toast('The Fellowship has removed you from the WhatsApp group.', true); }
    if (witnessed()) raise(Math.max(1, S.heat + .5), 'An official saw you fighting.');
  }
}
function hitOfficial(o) {
  if (!S.assault) toast(o.kind === 'mss' ? 'You hit an MSS officer. There is no going back from this. If they catch you now, you are expelled.' : 'You hit a Student Council member. He is already on the radio.', true);
  S.assault = true; addRep(o.kind === 'mss' ? 2 : 1); raise(Math.max(3, S.heat + .5), 'ASSAULT ON AN OFFICIAL');
  if (o.kind === 'mss') { o.state = 'chase'; o.reason = 'wanted'; o.cool = 0; } else { o.state = 'flee'; o.fleeT = 14; }
}
function ko(e, quiet) {
  e.state = 'ko'; e.koT = e.kind === 'stu' ? 28 : 35; e.bar.visible = false; if (e.cone) e.cone.visible = false; e.tag.visible = false;
  e.flash = 0; e.wind = 0; e.swing = 0; thud();
  if (S.job && S.job.tgt === e) { S.money += S.job.pay; addRep(3); toast(`Job done. ${S.job.from} sends you ${naira(S.job.pay)}.`, 'good'); S.job = null; }
  if (quiet) return;
  if (e.kind === 'stu' && !e.female) addMind(5);
  if (e.kind === 'stu') {
    const cash = Math.round(e.vip ? rand(8000, 20000) : rand(200, 1800)); addRep(e.vip ? 12 : e.female ? -6 : 4);
    if (e.female) toast(`You knocked out ${e.name}. People are staring. Reputation −6`, true);
    else { S.money += cash; toast(`${e.name} is down. You took ${naira(cash)} off him. Reputation +${e.vip ? 12 : 4}`, 'good'); }
  } else if (e.kind === 'mss') { addRep(12); raise(S.heat + 1, 'OFFICER DOWN'); toast('MSS officer knocked out. The whole hall will hear about this tonight. Reputation +12', 'good'); }
  else { addRep(6); raise(S.heat + .5); toast('Council member knocked out. Reputation +6', 'good'); }
}
function revive(e) { e.hp = e.max; e.g.rotation.set(0, e.rot, 0); e.tag.visible = true; if (e.cone) e.cone.visible = true; e.state = 'patrol'; e.cool = 8; e.node = nearestNode(e); if (e.kind === 'mss' && S.heat > 0) { e.state = 'chase'; e.reason = 'wanted'; } }
function melee(e, dt, dmg, cd) {
  const d = dist(e, player);
  if (e.wind > 0) { e.wind -= dt; if (e.wind <= 0) { e.swing = .15; e.atk = cd; if (d < 2.5) hurt(dmg, e); } }
  else if (e.atk <= 0 && d < 1.9) e.wind = .3; else e.atk -= dt;
}
function hurt(dmg, e) {
  if (S.car) return;
  if (S.blocking) { dmg *= .22; beep(500, .05, 'square', .05); } else { smack(); S.hurt = .3; }
  S.hp -= dmg;
  if (S.hp > 0) return;
  for (const n of npcs) if (n.state === 'fight') toPatrol(n);
  if (e.kind !== 'stu') {
    if (S.assault) return endGame('expelled');
    clearWanted(false); S.hp = 50; S.grace = 12; addRep(-5);
    if (addForm('fighting on campus')) return;
    marchTo('sa', 90);
    return info('BUSTED', 'Three of them carry you to Student Affairs by your belt. Offence form, a fine, and ninety minutes of being shouted at.');
  }
  const lost = Math.round(S.money * .15); S.money -= lost; addRep(-8); addMind(-15); S.hp = 55; clearWanted(false); marchTo('hall', 120); S.grace = 10;
  info('KNOCKED OUT', `${e.name} put you on the floor in front of everybody.\n\nYou wake up in your room two hours later. ${naira(lost)} is missing from your pocket. Reputation −8.`);
}

// ---------- day flow
function startDay() {
  const first = S.week === 0 && S.day === 0;
  S.noLight = !first && Math.random() < .28; S.noWater = !first && Math.random() < .28;
  if (S.car) exitCar(true); S.job = null; S.rage = 0; resetCars(); if (S.weapon) dropWeapon(); scatter(); addMind(12 - (S.noLight ? 8 : 0) - (S.noWater ? 8 : 0));
  S.t = S.noLight ? 375 : 345; S.unkempt = false; clearWanted(false); S.grace = 5;
  S.energy = clamp(S.energy + (S.noLight ? 38 : 55), 0, 100); S.stamina = 100; S.hp = clamp(S.hp + 50, 0, 100); S.groom = clamp(S.groom - 9, 0, 100);
  S.today = [];
  if (S.day === 1 || S.day === 3) S.today.push({ type: 'chapel', name: 'CHAPEL SERVICE', place: 'chapel', open: 390, lock: 420, end: 480, status: 'pending' });
  S.today.push({ type: 'class', name: 'MORNING LECTURE', place: 'cst', open: 525, lock: 550, end: 660, status: 'pending' });
  S.today.push({ type: 'class', name: 'AFTERNOON LECTURE', place: 'cst', open: 765, lock: 790, end: 900, status: 'pending' });
  S.today.push({ type: 'roll', name: 'ROLL CALL', place: 'hall', open: 1260, lock: 1290, end: 1290, status: 'pending' });
  player.x = -80; player.z = 57; player.rot = Math.PI; camYaw = Math.PI;
  for (const e of ALL) {
    if (e.state === 'ko') revive(e);
    if (e.state !== 'off') { e.state = 'patrol'; e.hp = e.max; e.cool = 0; }
    e.borrowed = false;
    if (e.kind !== 'stu' && e.state !== 'off' && dist(e, player) < 32) { const n = pick(e.set ? e.set.filter(i => Math.hypot(NODES[i][0] + 80, NODES[i][1] - 57) > 30) : [4, 9, 3, 8, 22]); e.node = n; e.x = NODES[n][0]; e.z = NODES[n][1]; }
  }
  let txt = `Today: ${S.today.map(e => `${e.name} ${fmt(e.type === 'roll' ? e.open : e.lock)}`).join(' · ')}\n`;
  if (first) txt += `\nYou are a ${S.bg.name.toLowerCase()} with ${naira(S.money)}.\n\n• Below 75% class attendance, you do not write exams.\n• Miss ONE chapel (Tue, Thu) or ONE roll call (every night) and that whole week of classes is erased.\n• MSS (red beret) and Student Council (purple sash) will come for you every time they see you. Avoid the cones, talk your way out, pay, or fight.\n• Fight an official and get caught, and you are expelled.\n• Train at the pitch, read at the library, pick up what is lying around, and yes, the staff cars have keys in them.\n\nF punch · G kick · R grab · Space block · Q pick up · T throw · E talk / enter / drive · H handbook`;
  if (S.day === 0 && !first) { S.money += S.bg.allow; txt += `\nAllowance from home: +${naira(S.bg.allow)}.`; }
  if (S.gf) { S.gf.rel -= 9; if (S.gf.rel < 30) { txt += `\n${S.gf.name} sent a long message at 2am. It ends with "I think we should just focus on our books." You are single. Reputation −8.`; S.gf = null; addRep(-8); } }
  if (S.noLight) txt += `\nNO LIGHT. The generator is "being serviced". Your alarm died. It is already ${fmt(S.t)} and you barely slept in the heat.`;
  if (S.groom < 40) txt += `\nYour hair is past regulation height. The barbing salon opens at 08:00.`;
  const title = `WEEK ${S.week + 1} · ${DAYS[S.day]} · ${fmt(S.t)}`;
  if (S.noWater) {
    txt += `\nNO WATER. The taps are dry. There is one working tap behind the block and forty boys with buckets.`;
    modal(title, txt, [
      { label: 'Queue for water', sub: 'Lose 25 minutes. The timetable does not move.', fn: () => advance(25) },
      { label: 'Skip the bath', sub: 'UNKEMPT all day. You may be refused at chapel, and nobody will let you toast them.', fn: () => { S.unkempt = true; } }]);
  } else info(title, txt, null, 'Step out');
  if (S.today[0].type === 'chapel') bell();
}
function endDay() {
  if (S.over) return;
  if (S.day < 4) { S.day++; startDay(); return; }
  const w = S.log[S.week], st = stats();
  const txt = `Classes attended: ${w.classes}/10\nWeek status: ${w.void ? 'ERASED (' + w.why + ')' : 'COUNTED'}\nCredited this week: ${w.void ? 0 : w.classes}/10\n\nBanked: ${st.valid}/${st.total} classes (${st.pct.toFixed(0)}%)\nBest case from here: ${st.max.toFixed(0)}%   ·   Line: 75%\nOffence forms: ${S.forms}/3 · Bank: ${naira(S.money)} · Status: ${TIERS[tier()]} (${status()})`;
  info(`WEEK ${S.week + 1} REPORT`, txt, () => {
    if (S.week === S.weeks - 1) return endGame(stats().pct >= 75 ? 'win' : 'fail');
    S.week++; S.day = 0; startDay();
  }, S.week === S.weeks - 1 ? 'See the result' : 'Next week');
}

// ---------- sessions
function startSession(label, sub, until, onDone, o = {}) {
  if (S.heat > 0 && !S.assault) clearWanted(false);
  S.session = { label, sub, from: S.t, until, onDone, real: clamp((until - S.t) / 40, 2.5, 7), el: 0, qte: o.qte || [], onFail: o.onFail, q: null };
  document.exitPointerLock && document.exitPointerLock();
  $('sessL').textContent = label; $('sessS').textContent = sub; $('qte').style.display = 'none'; $('sess').style.display = 'flex';
}
function closeSession() { S.session = null; $('sess').style.display = 'none'; }
function updSession(dt) {
  const s = S.session; if (S.paused) return;
  if (s.q) { s.q.left -= dt; $('qteB').firstChild.style.width = clamp(s.q.left / s.q.max * 100, 0, 100) + '%'; if (s.q.left <= 0) failQte(); return; }
  s.el += dt; const p = Math.min(1, s.el / s.real);
  advance(s.from + (s.until - s.from) * p - S.t);
  if (S.over || S.session !== s) return;
  $('sessT').textContent = S.hasPhone ? fmt(S.t) : '--:--'; $('sessB').firstChild.style.width = p * 100 + '%';
  if (s.qte.length && p >= s.qte[0]) {
    s.qte.shift(); const max = 1.0 + 1.6 * S.energy / 100 + S.int / 160;
    s.q = { key: pick(['F', 'G', 'J', 'K']), left: max, max }; $('qteK').textContent = s.q.key; $('qte').style.display = 'block'; beep(180, .3, 'sawtooth', .05); return;
  }
  if (p >= 1) { closeSession(); s.onDone(); }
}
function failQte() { const s = S.session; closeSession(); s.onFail && s.onFail(); }

function checkIn(ev) {
  if (!S.hasID) return info('NO ID CARD', `"No ID card, no entry. I don't know you."\n\nYour ID was seized. Collect it at Student Affairs (08:00–16:00). ${ev.name} will be marked absent.`, null, 'But I am standing right here');
  if (ev.type === 'chapel' && S.unkempt && Math.random() < .5) return info('SENT OUT', `The council member at the door looks you up and down.\n\n"You did not bathe. You cannot enter the presence like this. Go back."\n\nThere was no water. He knows there was no water.`, () => miss(ev));
  ev.status = 'in';
  if (ev.type === 'chapel') {
    const n = 1 + (S.energy < 55 ? 1 : 0) + (S.energy < 30 ? 1 : 0);
    startSession('CHAPEL', 'Stay awake. A Student Council member is standing at the end of your row, counting heads and watching eyes.', ev.end, () => { ev.status = 'done'; toast('Chapel attendance captured. This week still counts.', 'good'); }, {
      qte: [.25, .5, .75].slice(0, n),
      onFail: () => info('SENT OUT OF CHAPEL', `Your eyes closed for two seconds.\n\nA hand on your shoulder. Purple sash. "Step outside."\n\nBeing sent out is the same as never coming.`, () => miss(ev))
    });
  } else startSession(ev.name, 'The lecturer reads the slides. The attendance sheet goes round. You sign it like your life depends on it.', ev.end, () => { ev.status = 'done'; S.log[S.week].classes++; grow('int', 1.5); toast(S.log[S.week].void ? 'Attendance signed. This week is already erased, so it counts for nothing.' : 'Attendance signed.', 'good'); });
}
function menu(title, text, items) {
  modal(title, text + `\n\nBank: ${naira(S.money)}`, [...items.map(i => ({ label: i.name + (i.cost ? ' — ' + naira(i.cost) : ''), sub: i.sub, fn: () => { if (pay(i.cost)) i.fn(); } })), { label: 'Leave' }]);
}
function interact(b) {
  if (ALL.some(e => (e.state === 'fight' || e.state === 'chase') && !e.tgt && dist(e, player) < 20 && los(e.x, e.z, player.x, player.z))) return toast('You cannot slip inside with them right on top of you.', true);
  const ev = S.today.find(e => e.place === b.id && e.status === 'pending');
  if (b.id === 'chapel' || b.id === 'cst') {
    if (!ev) return toast('Nothing for you here right now.');
    if (S.t < ev.open) return startSession('WAITING', `Standing outside until the doors open for ${ev.name}.`, ev.open, () => checkIn(ev));
    return checkIn(ev);
  }
  if (b.id === 'hall') {
    const roll = S.today.find(e => e.type === 'roll');
    const sleep = () => { roll.status = 'done'; toast('"Present." The porter ticks your name.', 'good'); startSession('LIGHTS OUT', S.noLight ? 'No light. The room is an oven. You sleep in pieces.' : 'Six hours. Then it starts again.', 1320, endDay); };
    if (roll.status === 'missed') return startSession('LIGHTS OUT', 'You were marked absent. You sleep anyway.', Math.max(S.t + 1, 1320), endDay);
    if (S.t >= roll.open) return sleep();
    const lose = S.today.filter(e => e.status === 'pending' && e.type !== 'roll');
    return modal('DANIEL HALL', lose.length ? `Roll call is at 21:00.\n\nIf you stay in your room until then you will miss: ${lose.map(e => e.name).join(', ')}.` : 'Roll call is at 21:00. Nothing else is required of you today.', [
      { label: 'Stay in your room until roll call', sub: 'Skips to 21:00. Resting heals you.', fn: () => startSession('IN YOUR ROOM', 'Waiting for the porter and his clipboard.', roll.open, () => { S.hp = clamp(S.hp + 30, 0, 100); sleep(); }) },
      { label: 'Not yet' }]);
  }
  if (b.id === 'cafe') {
    if (S.t < 420 || S.t > 1200) return toast('Cafeteria is closed (07:00–20:00).');
    const eat = (mins, en, hp, what) => () => startSession('CAFETERIA', what, S.t + mins, () => { S.energy = clamp(S.energy + en, 0, 100); S.hp = clamp(S.hp + hp, 0, 100); addMind(8); toast('You ate. Energy restored.', 'good'); });
    return menu('CAFETERIA', 'The queue bends twice. The woman serving decides how much meat you deserve.', [
      { name: 'Jollof rice & chicken', cost: 1500, sub: '+50 energy, +25 health · 30 min', fn: eat(30, 50, 25, 'Jollof, one chicken, plantain if she likes your face.') },
      { name: 'Indomie & egg', cost: 700, sub: '+28 energy · 20 min', fn: eat(20, 28, 8, 'Two packs, one egg, pepper.') },
      { name: 'Bread & tea', cost: 300, sub: '+14 energy · 10 min', fn: eat(10, 14, 0, 'It is food. Technically.') },
      { name: 'Work a shift washing plates', cost: 0, sub: 'Earn ₦1,500 · 60 min · −12 energy', fn: () => startSession('CAFETERIA', 'Grey water up to your elbows. The supervisor counts every plate.', S.t + 60, () => { S.money += 1500; S.energy = clamp(S.energy - 12, 0, 100); toast('Shift done. +₦1,500', 'good'); }) }]);
  }
  if (b.id === 'shop') {
    if (S.t < 480 || S.t > 1230) return toast('Buttery is closed (08:00–20:30).');
    return menu('BUTTERY', 'A fridge, a shelf, a POS machine that works when it wants to.', [
      { name: 'Meat pie & Coke', cost: 800, sub: '+18 energy, eaten on the move', fn: () => { S.energy = clamp(S.energy + 18, 0, 100); toast('Meat pie. Mostly pie.', 'good'); } },
      { name: 'Energy drink', cost: 600, sub: 'Stamina refilled, +8 energy', fn: () => { S.stamina = 100; S.energy = clamp(S.energy + 8, 0, 100); toast('Your heart is beating in your ears.', 'good'); } },
      { name: 'Painkillers & plaster', cost: 500, sub: '+45 health', fn: () => { S.hp = clamp(S.hp + 45, 0, 100); toast('Patched up.', 'good'); } },
      { name: 'Chocolate & a card', cost: 2000, sub: 'A gift. Makes toasting much easier.', fn: () => { S.gifts++; toast('Gift bought. Now find someone to give it to.', 'good'); } }]);
  }
  if (b.id === 'barber') {
    if (S.t < 480 || S.t > 1080) return toast('Barbing salon is closed (08:00–18:00).');
    if (!pay(500)) return;
    return startSession('BARBING SALON', 'Low cut. Everything off. Regulation. ₦500.', S.t + 40, () => { S.groom = 100; toast('Hair and beard are regulation again.', 'good'); });
  }
  if (b.id === 'sa') {
    if (S.hasID && S.hasPhone) return toast('Student Affairs has nothing of yours. For now.');
    if (S.t < 480 || S.t > 960) return toast('Student Affairs is closed (08:00–16:00). Your things stay seized.', true);
    if (!pay(1000)) return;
    return startSession('STUDENT AFFAIRS', 'A ₦1,000 "processing fee", then an apology letter in triplicate. "I am deeply sorry for my actions and promise to be of good conduct..."', S.t + 60, () => { S.hasID = S.hasPhone = true; toast('ID card and phone returned.', 'good'); });
  }
  if (b.id === 'lib') {
    if (S.t < 480 || S.t > 1200) return toast('Library is closed (08:00–20:00).');
    return menu('LIBRARY', 'Silence, air conditioning that works, and a librarian who hates the sound of pages.', [
      { name: 'Read for your courses', cost: 0, sub: '+3 INT, calms the mind · 45 min', fn: () => startSession('LIBRARY', 'For forty-five minutes nobody shouts at you.', S.t + 45, () => { grow('int', 3); addMind(6); toast('Intelligence +3', 'good'); }) },
      { name: 'Tutor someone for money', cost: 0, sub: S.int >= 60 ? `Earn ${naira(1500 + S.int * 30)} · 45 min` : 'Needs INT 60. Nobody pays for what you know yet.', fn: () => { if (S.int < 60) return toast('You are not sharp enough to charge for it. Read more.', true); startSession('LIBRARY', 'Explaining integration to someone who paid to not understand it.', S.t + 45, () => { const c = 1500 + S.int * 30; S.money += c; grow('int', .5); toast(`Tutoring paid ${naira(c)}.`, 'good'); }); } }]);
  }
  if (b.id === 'pitch') {
    const tr = (k, what, lbl) => () => { if (S.energy < 15) return toast('You are too tired to train. Eat something.', true); startSession('TRAINING', what, S.t + 30, () => { grow(k, 3); S.energy = clamp(S.energy - 15, 0, 100); addMind(3); toast(`${lbl} +3`, 'good'); }); };
    return menu('FOOTBALL PITCH', 'The only place on campus where sweating is allowed.', [
      { name: 'Push-ups and bar work', cost: 0, sub: '+3 STR (hit harder, win grabs) · 30 min · −15 energy', fn: tr('str', 'Push-ups until your arms shake.', 'Strength') },
      { name: 'Sprint laps', cost: 0, sub: '+3 AGI (run faster, throw straighter) · 30 min · −15 energy', fn: tr('agi', 'Corner flag to corner flag. Again.', 'Agility') }]);
  }
  if (b.id === 'esther') toast('MALE STUDENTS ARE NOT PERMITTED HERE. Walk away before someone sees you.', true);
}

// ---------- people
function talk(n) {
  n.idle = 4; n.rot = Math.atan2(player.x - n.x, player.z - n.z);
  const above = n.stat > status() + 25, late = S.t >= 1140 && n.female, opts = [];
  const hdr = `${n.desc}${n.clique ? ' · ' + n.clique : ''} · ${n.female ? 'she' : 'he'} ${n.rel >= 70 ? 'really likes you' : n.rel >= 40 ? 'is your friend' : n.rel >= 15 ? 'knows you' : 'does not know you'}.` + (late ? '\n\nIt is after 19:00. If an official sees you two standing here, that is an offence.' : '');
  opts.push({ label: 'Gist', sub: '10 min. Builds the friendship.', fn: () => {
    advance(10);
    if (above && Math.random() < .6) { addRep(-1); return toast(`${n.name} looks through you. "Sorry, do I know you?" People at that level do not gist with a ${TIERS[tier()].toLowerCase()}.`, true); }
    n.rel = clamp(n.rel + 12, 0, 100); addRep(n.vip ? 2 : .5); addMind(4);
    toast(`${n.name}: "${pick(['MSS seized six phones in my hall last night. Six.', 'They sent my roommate out of chapel for crossing his legs.', 'No water in our block since Sunday. I bathed with sachet water.', 'If you see red beret near the cafeteria, just turn back.', 'One guy slapped a council member last semester. Legend. Also expelled.', 'My attendance is on 76%. I am not breathing till exams.', 'They said my trousers are too tight. I have worn them since 100 level.'])}"`);
  } });
  if (n.female && n !== S.gf) {
    opts.push({ label: S.gifts ? 'Toast her (give the gift)' : 'Toast her', sub: S.unkempt ? 'You did not bathe today. This will not go well.' : 'Status, friendship and a gift all help.', fn: () => {
      advance(8); const p = S.unkempt ? .03 : .22 + n.rel / 220 + tier() * .13 + (S.gifts ? .3 : 0) - (n.vip ? .25 : 0); if (S.gifts) S.gifts--;
      if (Math.random() < p) { n.rel = clamp(n.rel + 22, 0, 100); toast(`${n.name} laughs. "You're not serious." She is still standing there, though.`, 'good'); }
      else { n.rel = clamp(n.rel - 6, 0, 100); addRep(-1); toast(`${n.name}: "${pick(['Please I have a class.', 'Is it me you are talking to like that?', 'God forbid.'])}" Her friends heard.`, true); }
    } });
    if (n.rel >= 70 && !S.gf) opts.push({ label: 'Ask her to be your girlfriend', sub: 'Big move.', fn: () => {
      if (Math.random() < .55 + tier() * .12) { S.gf = n; n.rel = 100; addRep(10); toast(`${n.name} said yes. The whole block will know by roll call. Reputation +10`, 'good'); }
      else { n.rel -= 25; addRep(-3); toast(`${n.name}: "I see you as a brother in Christ."`, true); }
    } });
  }
  if (n === S.gf) {
    opts.push({ label: `Take her to lunch — ${naira(2500)}`, sub: '30 min. She stays happy, you both eat.', fn: () => { if (pay(2500)) { advance(30); n.rel = 100; S.energy = clamp(S.energy + 40, 0, 100); addRep(1); addMind(15); toast(`Lunch with ${n.name}. For half an hour this place is almost normal.`, 'good'); } } });
    opts.push({ label: 'Break up', fn: () => { S.gf = null; n.rel = 10; addRep(-4); toast(`${n.name} walks away without a word.`); } });
  }
  if (n.rel >= 40 && !n.borrowed) opts.push({ label: 'Borrow money', sub: 'Friends only. Once a day.', fn: () => { n.borrowed = true; const c = Math.round(rand(1, 4)) * (n.vip ? 5000 : 500); S.money += c; n.rel -= 8; toast(`${n.name} sends you ${naira(c)}. "Pay me back o."`, 'good'); } });
  if (n.clique && !S.clique && n.rel >= 40) opts.push({ label: `Ask to join the ${n.clique}`, sub: n.clique === 'BIG BOYS' ? 'Money and name. Status +15, cheaper settlements.' : n.clique === 'HALL BOYS' ? 'Muscle. They fight for you.' : 'Clean record. Council leaves you alone.', fn: () => joinClique(n.clique) });
  opts.push({ label: 'Insult ' + (n.female ? 'her' : 'him'), sub: 'Looking for trouble.', fn: () => {
    n.rel = 0;
    if (n.female) { S.hp = Math.max(1, S.hp - 4); S.hurt = .2; smack(); addRep(-2); return toast(`${n.name} slaps you and walks off. Everyone saw. Reputation −2`, true); }
    if (n.vip) { n.state = 'fight'; for (const f of npcs) if (!f.female && f.state === 'patrol' && dist(f, n) < 14) f.state = 'fight'; return toast(`${n.name} snaps his fingers. His boys step forward.`, true); }
    if (n.courage < .35) { addRep(1); return toast(`${n.name} looks at the floor and walks away. Reputation +1`); }
    n.state = 'fight'; toast(`${n.name}: "Say it again."`, true);
  } });
  opts.push({ label: 'Walk away' });
  modal(n.name.toUpperCase() + (n === S.gf ? ' ♥' : ''), hdr, opts);
}

function openEvent(n) {
  const N = n.name.toUpperCase(), ev = [];
  if (!S.hasID || !S.hasPhone) ev.push(() => modal(N, `${n.name} falls into step beside you.\n\n"I heard they collected your things. I know somebody inside Student Affairs. ${naira(4000)} and you get them back today. No letter."`, [{ label: `Pay ${naira(4000)}`, fn: () => { if (pay(4000)) { S.hasID = S.hasPhone = true; toast('An hour later your ID and phone are under your pillow.', 'good'); } } }, { label: 'No' }]));
  if (!n.female && n.courage > .45 && tier() < 2 && S.clique !== 'HALL BOYS') ev.push(() => modal(N, `${n.name} blocks your path with two others behind him.\n\n"You know you have not settled the boys this week. ${naira(1500)}."`, [{ label: `Pay ${naira(1500)}`, sub: 'It will happen again.', fn: () => { if (pay(1500)) { addRep(-2); addMind(-4); } else n.state = 'fight'; } }, { label: 'Refuse', sub: 'He will not take it well.', fn: () => { n.state = 'fight'; addRep(1); toast(`${n.name}: "Okay. No problem." He swings.`, true); } }]));
  const tgt = pick(npcs.filter(x => !x.female && !x.vip && !x.lect && x !== n && x.state === 'patrol'));
  if (tgt && !S.job) ev.push(() => modal(N, `${n.name} speaks without moving ${n.female ? 'her' : 'his'} lips.\n\n"${tgt.name} has been running his mouth about me. Deal with him before lights out. ${naira(6000)}. Nobody needs to know it was me."`, [{ label: 'Take the job', sub: `Knock out ${tgt.name} today.`, fn: () => { S.job = { tgt, pay: 6000, from: n.name }; toast(`Job: knock out ${tgt.name} before lights out.`); } }, { label: 'Not my business' }]));
  ev.push(() => modal(N, `"Abeg, borrow me ${naira(1000)}. I will pay back on Monday. You know me."\n\nYou do not really know ${n.female ? 'her' : 'him'}.`, [{ label: `Give ${naira(1000)}`, fn: () => { if (pay(1000)) { n.rel = clamp(n.rel + 25, 0, 100); addRep(1); addMind(2); toast(`${n.name} will remember that.`, 'good'); } } }, { label: 'Refuse', fn: () => { n.rel = clamp(n.rel - 10, 0, 100); } }]));
  ev.push(() => modal(N, `"You look like somebody that knows book. Help me do this assignment. ${naira(3000)}, due by two."`, [{ label: 'Do it', sub: '40 min. Needs INT 55 to do it well.', fn: () => { advance(40); if (S.int >= 55) { S.money += 3000; grow('int', 1); n.rel = clamp(n.rel + 15, 0, 100); toast(`${n.name} got 17/20. +${naira(3000)}`, 'good'); } else { addRep(-2); n.rel = 0; toast(`${n.name} got 4/20 and is telling everybody whose fault it was. Reputation −2`, true); } } }, { label: 'No time' }]));
  if (n.clique && !S.clique) ev.push(() => modal(N, `"We have been watching you. The ${n.clique} could use someone like you."`, [{ label: `Join the ${n.clique}`, fn: () => joinClique(n.clique) }, { label: 'I walk alone' }]));
  ev.push(() => modal(N, `${n.name} opens a palm. Two small tablets.\n\n"Something to keep your eyes open in chapel. ${naira(1000)}. You did not get it from me."`, [{ label: `Buy — ${naira(1000)}`, sub: '+35 energy, full stamina. Your head will pay for it.', fn: () => { if (pay(1000)) { S.energy = clamp(S.energy + 35, 0, 100); S.stamina = 100; addMind(-6); toast('Your teeth are buzzing.', 'good'); } } }, { label: 'No' }]));
  if (!n.female && n.courage > .6) ev.push(() => modal(N, `"They say you can fight. I say they are lying. Show me."\n\nA small crowd is already forming.`, [{ label: 'Square up', fn: () => { n.state = 'fight'; } }, { label: 'Walk away', sub: 'People will talk.', fn: () => { addRep(-2); toast('Somebody laughs. Reputation −2', true); } }]));
  ev.push(() => { addMind(2); toast(`${n.name}: "${pick(['MSS are doing gadget check by the cafeteria. Hide your phone.', 'Council is writing names at the chapel door today. Tuck in.', 'That white box at Student Affairs? If you see it moving, start running.', 'Dr. Okafor leaves his key in the car. I am just saying.'])}"`); });
  pick(ev)();
}

// ---------- encounters
function marchTo(id, mins) { if (S.car) exitCar(true); const b = byId[id]; player.x = b.door[0]; player.z = b.door[1]; advance(mins); S.grace = 10; }
function stopModal(o, title, text, opts) {
  const cost = (o.kind === 'mss' ? 3000 : 1000) * (S.clique === 'BIG BOYS' ? .5 : 1), t = tier(), fallback = opts[0].fn;
  const extra = [];
  if (S.money >= cost) extra.push({ label: `Settle him — ${naira(cost)}`, sub: 'Fold the notes small. Shake his hand.', fn: () => { S.money -= cost; if (Math.random() < (o.kind === 'mss' ? .8 : .95)) toast('He looks away. You were never here.', 'good'); else { toast('He pockets the money and carries on anyway.', true); fallback(); } } });
  if (t >= 2) extra.push({ label: '"Do you know who I am?"', sub: t >= 3 ? 'He does. That is the point.' : 'Your name carries some weight. Maybe enough.', fn: () => { if (Math.random() < (t >= 3 ? .9 : .55)) { addRep(1); toast('He hesitates. "...Sorry. You can go."', 'good'); } else { addRep(-3); toast('"I don\'t care who your father is." Reputation −3', true); fallback(); } } });
  extra.push({ label: 'Punch him', sub: 'No going back. More will come, and if they catch you, you are expelled.', fn: () => { S.grace = 0; player.rot = Math.atan2(o.x - player.x, o.z - player.z); player.swing = .18; damage(o, 12, 'punch'); } });
  modal(title, text, [...opts, ...extra]);
}
function mssStop(m, reason) {
  for (const e of mss) if (e.state === 'chase') toPatrol(e, e === m ? 40 : 15);
  const ran = S.heat >= 1; clearWanted(false); S.grace = 9; thud(); addMind(-6);
  let pre = '';
  if (ran) { addRep(-3); if (addForm('running from / fighting in front of an MSS officer')) return; pre = '"So you can run. Write your name here." That is an offence form.\n\n'; }
  if (reason === 'curfew') {
    return stopModal(m, 'MSS — 7PM RULE', pre + `"What are you doing with a female student at ${fmt(S.t)}? You know the time."\n\nYou were standing near her. That is not a defence.`, [{ label: 'Take the offence form', fn: () => { addForm('with the opposite sex after 19:00'); } }]);
  }
  if (reason === 'late') return stopModal(m, 'MSS — AFTER HOURS', pre + '"Why are you not in your hall?"', [{ label: 'Take the offence form', fn: () => { addForm('outside hall after hours'); } }]);
  const pool = ['drug', 'dress'];
  if (S.groom < 40) pool.push('hair', 'hair', 'hair'); else pool.push('hair');
  if (S.hasID) pool.push('id', 'id'); if (S.hasPhone) pool.push('phone', 'phone');
  const k = pick(pool), plead = (p, ok, bad) => { addRep(-.5); Math.random() < p + tier() * .08 + (S.int - 50) / 250 ? toast(ok, 'good') : bad(); };
  if (k === 'hair') {
    const cut = () => { marchTo('barber', 45); S.groom = 100; toast('Marched to the barber. 45 minutes gone.', true); };
    stopModal(m, 'MSS — HAIR', pre + (S.groom < 40 ? '"Your hair is too high. And shave that beard."' : '"Your hair is too high."\n\nIt is not. You cut it days ago. He is holding a ruler.'), [
      { label: 'Comply', sub: 'He walks you to the barbing salon himself. −45 min', fn: cut },
      { label: 'Plead', sub: S.groom < 40 ? 'Unlikely.' : 'Maybe he lets it go. Maybe it gets worse.', fn: () => plead(S.groom < 40 ? .15 : .5, '"Next time I see you, it should be lower. Go."', () => { if (!addForm('arguing about hair')) info('MSS', '"You are arguing with me?" Offence form. Then the barber anyway.', cut); }) }]);
  } else if (k === 'id') {
    stopModal(m, 'MSS — ID CARD', pre + '"Give me your ID card."\n\nNo reason is given. Without it you cannot enter chapel or class.', [
      { label: 'Hand it over', sub: 'Collect at Student Affairs, 08:00–16:00, ₦1,000 and an apology letter', fn: () => { S.hasID = false; toast('ID CARD SEIZED. No ID, no chapel, no class.', true); } },
      { label: 'Plead', sub: '"Sir, please, I have chapel."', fn: () => plead(.3, 'He looks at you for a long time. "Disappear."', () => { S.hasID = false; advance(15); info('MSS', '"You are telling me about chapel?" He takes the card and lectures you for fifteen minutes.'); }) }]);
  } else if (k === 'phone') {
    stopModal(m, 'MSS — GADGET CHECK', pre + '"Bring your phone. Unlock it."\n\nHe wants to scroll through your gallery, your chats, your music.', [
      { label: 'Unlock it', sub: 'Depends what he decides to find', fn: () => plead(.5, 'He scrolls for five minutes, reading your messages out loud. He hands it back, disappointed.', () => { S.hasPhone = false; advance(10); info('MSS', '"What is this song? Worldly music." Phone seized.\n\nYour clock and your map are gone until you collect it at Student Affairs.'); }) },
      { label: 'Refuse', sub: 'It is your phone.', fn: () => { S.hasPhone = false; if (!addForm('refusing a gadget search')) info('MSS', 'It was your phone. Now it is in his pocket, and you have an offence form.'); } }]);
  } else if (k === 'drug') {
    stopModal(m, 'MSS — DRUG TEST', pre + '"Your eyes are red. Follow me for a drug test."\n\nYour eyes are red because you slept four hours.', [
      { label: 'Go with him', sub: '−2 hours. Whatever was scheduled, you miss.', fn: () => { marchTo('sa', 120); toast('Negative. Nobody apologises. Two hours gone.', true); } },
      { label: 'Refuse', sub: 'Refusal is an admission.', fn: () => { if (!addForm('refusing a drug test')) { marchTo('sa', 120); info('MSS', 'Offence form for refusing. Then they test you anyway. Negative.'); } } }]);
  } else stopModal(m, 'MSS — DRESS CODE', pre + '"Why are you wearing this? Is this how a student dresses? Go back to your hall and change."\n\nIt is the uniform.', [{ label: 'Go and change', sub: 'He walks you back to make sure. −30 min', fn: () => { marchTo('hall', 30); toast('Sent back to hall to change. 30 minutes gone.', true); } }]);
}
function councilStop(c) {
  toPatrol(c, 40); S.grace = 6; thud(); addMind(-4);
  const why = S.unkempt ? '"You, come here. Did you bathe today? You are smelling."' : S.sprinting ? '"Why are you running? Is something chasing you? Walk like a student."' : pick(['"Come here. Tuck in properly. Where is your tag?"', '"Why are your hands in your pockets? Remove them."', '"You did not greet. Go back and pass again."', '"Is that a chain I am seeing on your neck?"']);
  stopModal(c, 'STUDENT COUNCIL', why + '\n\nHe is in your set. You sat next to him in 100 level. He takes out a notebook.', [
    { label: 'Apologise and wait', sub: 'He takes his time. −15 min', fn: () => { advance(15); addRep(-.5); } },
    { label: 'Ignore him and keep walking', sub: 'He cannot hold you. He can report you.', fn: () => { if (Math.random() < .6) raise(1.5, 'He is on the radio. MSS are looking for you.'); else { addRep(1); toast('He shouts after you, then gives up. Reputation +1'); } } }]);
}

// ---------- update
function update(dt) {
  advance(dt * 2);
  if (S.over) return;
  if (S.t >= 1320) {
    const out = Math.hypot(player.x + 80, player.z - 59) > 10;
    if (out && addForm('found outside after lights out')) return;
    clearWanted(false);
    return info('22:00 — LIGHTS OUT', out ? 'A torch in your face. "Why are you outside?" Offence form. You are escorted to your hall.' : 'The porter locks the door behind you.', endDay, 'Sleep');
  }
  S.grace = Math.max(0, S.grace - dt); S.girlWarn -= dt; S.gateWarn -= dt; S.atkCd -= dt; S.hurt = Math.max(0, S.hurt - dt);
  for (const k of ['swing', 'kickT', 'flash']) player[k] = Math.max(0, (player[k] || 0) - dt);
  // player
  if (S.car) { driveUpdate(dt); if (S.over) return; } else {
  let f = (keys.KeyW || keys.ArrowUp ? 1 : 0) - (keys.KeyS || keys.ArrowDown ? 1 : 0), r = (keys.KeyD ? 1 : 0) - (keys.KeyA ? 1 : 0);
  camYaw += ((keys.ArrowLeft ? 1 : 0) - (keys.ArrowRight ? 1 : 0)) * 2.2 * dt;
  if (joy.on) { f = -joy.y; r = joy.x; }
  if (S.rage > 0) { S.rage -= dt; const t = ALL.filter(active).sort((a, b) => dist(a, player) - dist(b, player))[0]; if (t) { camYaw = lerpAngle(camYaw, Math.atan2(t.x - player.x, t.z - player.z), 6 * dt); f = 1; r = 0; if (dist(t, player) < 2.2) attack('punch'); } }
  const moving = f || r; S.blocking = !!keys.Space; player.block = S.blocking;
  S.sprinting = moving && !S.blocking && (keys.ShiftLeft || keys.ShiftRight || S.rage > 0) && S.stamina > 1;
  if (moving) {
    const l = Math.hypot(f, r), sp = S.blocking ? 2.4 : S.sprinting ? 8.5 + S.agi * .03 : 5.5 * (S.energy < 15 ? .8 : 1);
    const vx = (Math.sin(camYaw) * f - Math.cos(camYaw) * r) / l, vz = (Math.cos(camYaw) * f + Math.sin(camYaw) * r) / l;
    player.x += vx * sp * dt; player.z += vz * sp * dt; collide(player);
    if (S.atkCd <= 0) player.rot = lerpAngle(player.rot, Math.atan2(vx, vz), 12 * dt);
    player.phase += dt * sp * (S.sprinting ? 1.25 : 1.9);
  }
  S.stamina = clamp(S.stamina + (S.sprinting ? -9 : 9 * (.35 + .65 * S.energy / 100)) * dt, 0, 100);
  if (S.heat <= 0) S.hp = clamp(S.hp + dt * .5, 0, 100);
  if (S.sprinting) grow('agi', dt * .06);
  player.fast = S.sprinting; player.guard = S.atkCd > -2.5 || !!S.weapon; player.flash = Math.max(player.flash, S.hurt > .2 ? .1 : 0);
  pose(player, moving);
  }
  const hu = player.g.userData.hair; const hg = 1 + (100 - S.groom) / 120; hu.scale.set(.93 * hg, 1.2 * hg * hg, 1.03 * hg);
  if (player.z > 108 && Math.abs(player.x) < 10 && S.gateWarn <= 0 && S.car) { S.gateWarn = 8; toast('The gate is only sheet metal. A car going fast enough would not even slow down.'); }
  if (player.z > 114 && Math.abs(player.x) < 10 && S.gateWarn <= 0) { S.gateWarn = 8; toast('The gate. "Where is your exeat?" Nobody leaves without a signed exeat.', true); }
  for (const c of cars) { if (c === S.car || c.wreck) continue; if (c.kind === 'mss' && !c.stolen) truck(c, dt); else if (c.moving && c.driver) traffic(c, dt); c.g.position.set(c.x, 0, c.z); c.g.rotation.y = c.rot; }
  S.nearCar = null; S.nearItem = null;
  if (!S.car) { for (const c of cars) if (!c.wreck && dist(c, player) < 3.6) S.nearCar = c; if (!S.weapon) for (const it of items) if (!it.held && Math.hypot(it.x - player.x, it.z - player.z) < 2.4) S.nearItem = it; }
  S.seenCd -= dt;
  if (S.seenCd <= 0 && (S.weapon || S.car) && S.heat < 2 && !S.grace && witnessed()) { S.seenCd = 6; raise(S.car ? 2 : Math.max(1, S.heat + .5), S.car ? 'Students are not permitted to drive.' : 'Carrying a weapon on campus.'); }
  S.evT -= dt;
  if (S.evT <= 0 && !S.car && S.heat <= 0) { S.evT = rand(40, 75); const c = npcs.filter(n => n.state === 'patrol' && !n.lect && n !== S.gf && dist(n, player) < 45); if (c.length) { const n = pick(c); n.state = 'approach'; n.apT = 16; n.idle = 0; } }
  // pursuit bookkeeping
  if (S.heat > 0) {
    const seen = cars.some(c => c.on && dist(c, player) < 45 && los(c.x, c.z, player.x, player.z)) || [...mss, ...council].some(o => active(o) && dist(o, player) < 45 && los(o.x, o.z, player.x, player.z));
    if (seen) { S.unseen = 0; S.known = { x: player.x, z: player.z }; } else S.unseen += dt;
    S.ping -= dt; if (stars() >= 4 && S.ping <= 0) { S.ping = 5; S.known = { x: player.x, z: player.z }; }
    if (S.unseen > 6) { S.heat -= dt * .28; if (S.heat <= 0) clearWanted(true); }
  }
  if (S.heat > 0) {
    reserves();
    const order = mss.filter(active).sort((a, b) => dist(a, player) - dist(b, player)), N = [0, 2, 3, 5, 8, 12][stars()];
    order.forEach((m, i) => { m.assigned = i < N; });
  }
  const st = stars();
  // everyone
  S.nearGirl = false; let chased = S.heat > 0; S.talkTo = null; let tb = 2.8;
  for (const e of ALL) {
    if (e.state === 'off') continue;
    e.flash = Math.max(0, e.flash - dt); e.swing = Math.max(0, e.swing - dt); e.cool = Math.max(0, e.cool - dt);
    if (e.state === 'ko') { e.koT -= dt; if (e.koT <= 0) revive(e); else pose(e, false); continue; }
    if (e.stun > 0) { e.stun -= dt; pose(e, false); continue; }
    const d = dist(e, player); let mv = true;
    if (e.kind === 'stu') {
      if (e.state === 'approach') {
        e.apT -= dt; navTo(e, player.x, player.z, 5.2, dt);
        if (e.apT <= 0 || S.car || S.heat > 0) toPatrol(e);
        else if (d < 2.2) { toPatrol(e); pose(e, false); openEvent(e); return; }
      } else if (e.state === 'fight' && e.tgt) {
        const t = e.tgt, td = dist(e, t);
        if (!active(t) || t.state !== 'fight' || td > 40) toPatrol(e);
        else { if (td > 1.6) navTo(e, t.x, t.z, 6.4, dt); else mv = false; e.atk -= dt; if (td < 2 && e.atk <= 0) { e.atk = 1; e.swing = .15; t.hp -= 9; t.flash = .14; smack(); if (t.hp <= 0) { ko(t, true); toast(`${e.name} drops ${t.name} for you.`, 'good'); } } }
      } else if (e.state === 'fight') {
        if (d > 1.6) navTo(e, player.x, player.z, 6.4, dt); else { mv = false; e.rot = lerpAngle(e.rot, Math.atan2(player.x - e.x, player.z - e.z), 10 * dt); }
        melee(e, dt, e.vip ? 6 : 8, 1.1); if (S.over || S.paused) return;
        if (d > 40 || (e.hp < e.max * .25 && e.courage < .7)) { e.state = 'flee'; e.fleeT = 8; e.snitch = Math.random() < .4; }
      } else if (e.state === 'flee') {
        runFrom(e, dt, 7); e.fleeT -= dt;
        if (e.fleeT <= 0) { if (e.snitch) raise(Math.max(1, S.heat), `${e.name} reported you to MSS.`); e.snitch = false; toPatrol(e); }
      } else {
        mv = wander(e, dt);
        if (e.lect) { e.state = 'off'; e.g.visible = false; continue; }
        if (e.female && S.t >= 1140 && d < 3.5) S.nearGirl = true;
        if (d < tb) { tb = d; S.talkTo = e; }
      }
      e.tag.visible = d < 16;
    } else if (e.kind === 'sc') {
      if (e.state === 'flee') { runFrom(e, dt, 7); e.fleeT -= dt; if (e.fleeT <= 0) toPatrol(e, 20); }
      else if (e.state === 'chase') {
        if (violent()) { e.state = 'flee'; e.fleeT = 10; }
        else {
          navTo(e, player.x, player.z, 6.3, dt);
          if (d < 1.9 && !S.car) { pose(e, false); councilStop(e); return; }
          if (d > 30) { toPatrol(e, 15); if (Math.random() < .5) raise(1, 'The council member you dodged reported you.'); }
        }
      } else {
        mv = wander(e, dt);
        if (!e.cool && !S.grace && !violent() && S.clique !== 'FELLOWSHIP' && sees(e)) { e.state = 'chase'; beep(900, .2, 'square', .05); toast(pick(['COUNCIL: "Hey! You! Come here."', 'COUNCIL: "Excuse me. Yes, you. Come."', 'COUNCIL: "Stop there, let me see you."'])); }
      }
    } else {
      const wanted = S.heat > 0;
      if (e.state === 'patrol') {
        mv = wander(e, dt);
        if (wanted && e.assigned) { e.state = 'chase'; e.reason = 'wanted'; }
        else if (!wanted && !e.cool && !S.grace && sees(e)) {
          e.state = 'chase'; e.lost = 0; e.lx = player.x; e.lz = player.z; e.reason = S.t >= 1140 && S.nearGirl ? 'curfew' : S.t > 1295 ? 'late' : 'stop';
          whistle(); toast(pick(['MSS: "HEY! YOU THERE! STOP!"', 'MSS: "My friend, will you come here!"', 'MSS: "You! Yes, you. Don\'t move."']), true);
        }
      } else {
        chased = true; e.cone.material.opacity = .45;
        if (S.car && d < 3.4 && Math.abs(S.car.v) < 2.5) { exitCar(true); toast('They drag you out of the car.', true); }
        const clear = d < 45 && los(e.x, e.z, player.x, player.z);
        if (wanted) {
          if (!e.assigned && !e.reserve) { toPatrol(e); pose(e, true); continue; }
          const tx = clear ? player.x : S.known.x, tz = clear ? player.z : S.known.z, sp = 8.2 + .35 * st;
          if (violent()) {
            if (d > 1.6) navTo(e, tx, tz, sp, dt); else { mv = false; e.rot = lerpAngle(e.rot, Math.atan2(player.x - e.x, player.z - e.z), 10 * dt); }
            melee(e, dt, 13, .85); if (S.over || S.paused) return;
          } else { navTo(e, tx, tz, sp, dt); if (d < 1.8 && !S.car) { pose(e, false); mssStop(e, e.reason === 'wanted' ? 'stop' : e.reason); return; } }
          if (!clear && Math.hypot(tx - e.x, tz - e.z) < 3) { e.idle = 0; wander(e, dt); }
        } else {
          if (clear) { e.lost = 0; e.lx = player.x; e.lz = player.z; if (S.sprinting && d < 35) { S.heat = Math.min(5, S.heat + dt * .8); S.peak = Math.max(S.peak, stars()); S.known = { x: player.x, z: player.z }; } } else e.lost += dt;
          navTo(e, e.lx, e.lz, 7.6, dt);
          if (d < 1.8 && !S.car) { pose(e, false); mssStop(e, e.reason); return; }
          if (e.lost > 5) { toPatrol(e); toast('He lost you. He will remember your face.'); }
        }
      }
    }
    e.g.userData.face.visible = d < 32;
    e.guard = e.state === 'fight' || (e.kind === 'mss' && e.state === 'chase' && violent());
    pose(e, mv);
    const hb = e.hp < e.max; e.bar.visible = hb; if (hb) e.bar.scale.set(1.3 * Math.max(.02, e.hp / e.max), .13, 1);
  }
  if (S.nearGirl && S.girlWarn <= 0) { S.girlWarn = 6; toast('It is after 19:00. Step away from her before an official sees you.', true); }
  S.chased = chased;
}

// ---------- render
const sky = new THREE.Color(), skyN = new THREE.Color(0x0d1530), skyD = new THREE.Color(0x8ec5ee), skyO = new THREE.Color(0xf0935a);
const mini = $('mini').getContext('2d');
function target() { const ev = S.today.find(e => e.status === 'pending'); return ev ? { ev, b: byId[ev.place] } : null; }
function render(dt, now) {
  const k = S.started ? clamp(Math.sin((S.t - 330) / 930 * Math.PI) * 1.8, 0, 1) : 1, dusk = S.started ? clamp(1 - Math.abs(k - .35) / .35, 0, 1) * .55 : 0;
  sky.copy(skyN).lerp(skyD, k).lerp(skyO, dusk); scene.background.copy(sky); scene.fog.color.copy(sky);
  hemi.intensity = .55 + k * .75; sun.intensity = .1 + k * 1.2; sun.color.setHex(dusk > .2 ? 0xffc48a : 0xfff1d0);
  const night = 1 - k, lit = S.started && S.noLight ? 0 : 1;
  for (const m of glowMats) m.emissiveIntensity = night * 1.1 * lit;
  for (const p of pools) p.visible = night > .4 && !!lit;
  bulbMat.color.setHex(night > .4 && lit ? 0xfff2c0 : 0x8a8a80);
  if (!S.started) camYaw += dt * .06;
  let cd = S.started ? (S.car ? 14 : 9) : 70; if (S.started && S.car && !S.paused && !S.over) camYaw = lerpAngle(camYaw, S.car.rot, 3.5 * dt); const px = S.started ? player.x : 0, pz = S.started ? player.z : -10;
  if (S.started) while (cd > 1.5 && !los(px, pz, px - Math.sin(camYaw) * cd, pz - Math.cos(camYaw) * cd, .8)) cd -= .5;
  const ch = S.started ? 2 + camPitch * cd : 34;
  camera.position.set(px - Math.sin(camYaw) * cd, ch, pz - Math.cos(camYaw) * cd); camera.lookAt(px, S.started ? 2 : 6, pz);
  const tg = S.started ? target() : null;
  beacon.visible = !!tg; if (tg) { beacon.position.x = tg.b.door[0]; beacon.position.z = tg.b.door[1]; beacon.material.opacity = .26 + Math.sin(now / 300) * .1; }
  renderer.render(scene, camera);
  if (S.started && !S.over) hud(tg, now);
}
let near = null;
const setH = (id, h) => { const el = $(id); if (el._h !== h) { el._h = h; el.innerHTML = h; } };
function hud(tg, now) {
  const phone = S.hasPhone;
  $('cd').textContent = `WEEK ${S.week + 1}/${S.weeks} · ${DAYS[S.day]}`;
  $('ct').textContent = phone ? fmt(S.t) : '--:--';
  $('money').textContent = naira(S.money); $('status').textContent = `${TIERS[tier()]} · STATUS ${status()}`;
  $('attrs').textContent = `STR ${S.str | 0} · AGI ${S.agi | 0} · INT ${S.int | 0}` + (S.clique ? ' · ' + S.clique : '') + (S.weapon ? ' · ' + S.weapon.name : '') + (S.job ? ' · JOB: ' + S.job.tgt.name.toUpperCase() : '');
  const tags = [];
  if (S.gf) tags.push([`♥ ${S.gf.name.toUpperCase()}`, 'good']); if (S.gifts) tags.push([`GIFT ×${S.gifts}`, '']);
  if (S.noLight) tags.push(['NO LIGHT', 'bad']); if (S.noWater) tags.push(['NO WATER', 'bad']); if (S.unkempt) tags.push(['UNKEMPT', 'bad']);
  if (!S.hasID) tags.push(['ID SEIZED', 'bad']); if (!phone) tags.push(['PHONE SEIZED', 'bad']); if (S.groom < 40) tags.push(['HAIR TOO HIGH', 'bad']);
  if (S.t >= 1140) tags.push(['7PM RULE ACTIVE', '']); if (S.log[S.week].void) tags.push(['WEEK ERASED', 'bad']); if (S.assault) tags.push(['EXPULSION IF CAUGHT', 'bad']);
  setH('tags', tags.map(t => `<span class="tag ${t[1]}">${t[0]}</span>`).join(''));
  if (tg) {
    const ev = tg.ev, left = Math.ceil(ev.lock - S.t), dd = Math.round(Math.hypot(tg.b.door[0] - player.x, tg.b.door[1] - player.z));
    $('ob').textContent = `${ev.name} · ${tg.b.name}`;
    $('oc').textContent = !phone ? `${dd}m away. You have no phone, so you do not know what time it is.` : S.t < ev.open ? `Opens ${fmt(ev.open)} · doors lock ${fmt(ev.lock)} · ${dd}m` : `DOORS LOCK IN ${left} MIN · ${dd}m`;
    $('oc').className = 'c' + (phone && left < 25 ? ' urgent' : '');
  } else { $('ob').textContent = 'NOTHING REQUIRED'; $('oc').textContent = 'Go to sleep.'; }
  const st = stats();
  $('attv').textContent = `${st.valid}/${st.total}`;
  $('attcur').style.width = st.pct + '%'; $('attmax').style.width = st.max + '%';
  setH('attsub', `BEST CASE <b>${st.max.toFixed(0)}%</b> · LINE 75%<br>THIS WEEK: ${S.log[S.week].void ? '<b style="color:#ff3d6e">ERASED</b>' : S.log[S.week].classes + ' CLASSES, STILL COUNTS'}`);
  const hs = stars(); let sh = ''; for (let i = 0; i < 5; i++) sh += i < hs ? '<b>★</b>' : '★'; setH('stars', sh);
  setH('forms', 'OFFENCE FORMS' + [0, 1, 2].map(i => `<span class="${i < S.forms ? 'on' : ''}"></span>`).join(''));
  for (const [id, v] of [['bH', S.hp], ['bM', S.mind], ['bE', S.energy], ['bS', S.stamina], ['bG', S.groom]]) { $(id).querySelector('i').style.width = clamp(v, 0, 100) + '%'; $(id).className = 'bar' + (v < 35 ? ' low' : ''); }
  $('alarm').style.opacity = S.chased ? .3 + Math.sin(now / 90) * .2 : 0; $('hurt').style.opacity = S.hurt > 0 ? 1 : 0;
  near = null; for (const b of DOORS) if (Math.hypot(b.door[0] - player.x, b.door[1] - player.z) < 5) near = b;
  const show = !S.paused && !S.session && (S.car || near || S.nearCar || S.talkTo || S.nearItem || S.weapon);
  $('prompt').style.display = show ? 'block' : 'none';
  if (show) setH('prompt', S.car ? `<b>E</b><span>GET OUT</span><span>${Math.round(Math.abs(S.car.v) * 3.6)} KM/H · CAR ${Math.max(0, Math.round(S.car.hp))}%</span>`
    : near ? `<b>E</b><span>${near.name}</span>`
    : S.nearCar ? `<b>E</b><span>${S.nearCar.driver ? 'THROW THE LECTURER OUT' : S.nearCar.kind === 'mss' ? 'STEAL THE WHITE BOX' : 'TAKE THE CAR'}</span>`
    : S.talkTo ? `<b>E</b><span>TALK TO ${S.talkTo.name.toUpperCase()}</span><b>F</b><span>PUNCH</span><b>R</b><span>GRAB</span>`
    : S.nearItem ? `<b>Q</b><span>PICK UP ${S.nearItem.name}</span>`
    : `<b>T</b><span>THROW ${S.weapon.name}</span><b>Q</b><span>DROP</span>`);
  // minimap
  const M = 190, sc = M / 256, X = x => (x + 128) * sc, Z = z => (z + 128) * sc;
  mini.fillStyle = '#16301a'; mini.fillRect(0, 0, M, M);
  if (!phone) { mini.fillStyle = '#07030d'; mini.fillRect(0, 0, M, M); mini.fillStyle = '#ff3d6e'; mini.font = 'bold 13px Impact'; mini.textAlign = 'center'; mini.fillText('PHONE SEIZED', M / 2, M / 2 - 4); mini.fillStyle = '#c4b5fd'; mini.font = '10px Arial'; mini.fillText('no map · no clock', M / 2, M / 2 + 12); return; }
  mini.fillStyle = '#4a4a52';
  for (const z of [50, -45]) mini.fillRect(X(-118), Z(z) - 2, 236 * sc, 4);
  for (const x of [-110, -50, 0, 45, 110]) mini.fillRect(X(x) - 2, Z(-45), 4, 95 * sc);
  for (const b of B) { mini.fillStyle = tg && tg.b === b ? '#c084fc' : '#d9c9a8'; mini.fillRect(X(b.x - b.w / 2), Z(b.z - b.d / 2), b.w * sc, b.d * sc); }
  if (tg && Math.sin(now / 150) > 0) { mini.strokeStyle = '#fff'; mini.lineWidth = 1.5; mini.strokeRect(X(tg.b.x - tg.b.w / 2) - 2, Z(tg.b.z - tg.b.d / 2) - 2, tg.b.w * sc + 4, tg.b.d * sc + 4); }
  for (const c of cars) { mini.fillStyle = c.kind === 'mss' ? '#ff3d4e' : c === S.car ? '#ffffff' : '#9ca3af'; mini.fillRect(X(c.x) - 2, Z(c.z) - 2, 4, 4); }
  const dot = (e, c, r) => { mini.fillStyle = c; mini.beginPath(); mini.arc(X(e.x), Z(e.z), r, 0, 7); mini.fill(); };
  for (const o of [...council, ...mss]) {
    if (!active(o)) continue; const hot = o.state === 'chase';
    mini.fillStyle = o.kind === 'mss' ? (hot ? 'rgba(255,60,80,.5)' : 'rgba(255,60,80,.25)') : 'rgba(168,85,247,.3)'; mini.beginPath(); mini.moveTo(X(o.x), Z(o.z));
    const a0 = Math.PI / 2 - o.rot; mini.arc(X(o.x), Z(o.z), o.range * sc, a0 - o.half, a0 + o.half); mini.fill();
    dot(o, o.kind === 'mss' ? (hot ? '#fff' : '#ff3d4e') : '#a855f7', hot ? 3.5 : 2.8);
  }
  if (S.gf) dot(S.gf, '#f9a8d4', 3);
  mini.save(); mini.translate(X(player.x), Z(player.z)); mini.rotate(-player.rot); mini.fillStyle = '#fff'; mini.strokeStyle = '#000'; mini.beginPath(); mini.moveTo(0, 7); mini.lineTo(-4.5, -4); mini.lineTo(4.5, -4); mini.closePath(); mini.fill(); mini.stroke(); mini.restore();
}

// ---------- input + loop
addEventListener('keydown', e => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) e.preventDefault();
  if (e.repeat) return; keys[e.code] = true;
  if (!S.started || S.over) return;
  if (S.session && S.session.q && /^Key[A-Z]$/.test(e.code)) {
    if (e.code === 'Key' + S.session.q.key) { S.session.q = null; $('qte').style.display = 'none'; beep(660, .1); } else failQte();
    return;
  }
  if (S.session || S.paused) { if (e.code === 'KeyH' && $('book').style.display === 'flex') closeBook(); return; }
  if (e.code === 'KeyF') attack('punch');
  if (e.code === 'KeyG') attack('kick');
  if (e.code === 'KeyR') grab();
  if (e.code === 'KeyQ') pickup();
  if (e.code === 'KeyT') throwWeapon();
  if (e.code === 'KeyE') doAct();
  if (e.code === 'KeyH') { S.paused = true; document.exitPointerLock && document.exitPointerLock(); $('book').style.display = 'flex'; }
});
function doAct() { if (S.car) exitCar(); else if (near) interact(near); else if (S.nearCar) enterCar(S.nearCar); else if (S.talkTo) talk(S.talkTo); else if (S.nearItem || S.weapon) pickup(); }
function closeBook() { $('book').style.display = 'none'; S.paused = false; }
$('bookX').onclick = closeBook;
addEventListener('keyup', e => keys[e.code] = false);
addEventListener('blur', () => { for (const k in keys) keys[k] = false; });
$('gl').addEventListener('click', () => { if (S.started && !S.paused && !S.session) { if (document.pointerLockElement === $('gl')) attack('punch'); else $('gl').requestPointerLock && $('gl').requestPointerLock(); } });
let drag = false;
addEventListener('mousedown', () => drag = true); addEventListener('mouseup', () => drag = false);
addEventListener('mousemove', e => {
  if (document.pointerLockElement === $('gl') || (drag && S.started && !S.paused)) { camYaw -= e.movementX * .0032; camPitch = clamp(camPitch + e.movementY * .002, .05, 1.1); }
});
// ---------- touch controls
const isTouch = matchMedia('(pointer: coarse)').matches;
function touchOn() { document.body.classList.add('touch'); renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5)); }
if (isTouch || Math.min(innerWidth, innerHeight) < 520) touchOn(); addEventListener('touchstart', touchOn, { once: true, passive: true });
const live = () => S.started && !S.over && !S.session && !S.paused;
{
  const pad = $('joy'), nub = $('nub'); let jid = null;
  const move = t => { const r = pad.getBoundingClientRect(), R = r.width / 2; let x = (t.clientX - r.left - R) / R, y = (t.clientY - r.top - R) / R; const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; } joy.x = x; joy.y = y; joy.on = l > .18; nub.style.transform = `translate(${x * R * .55}px,${y * R * .55}px)`; };
  const end = () => { jid = null; joy.on = false; joy.x = joy.y = 0; nub.style.transform = ''; };
  pad.addEventListener('touchstart', e => { e.preventDefault(); const t = e.changedTouches[0]; jid = t.identifier; move(t); }, { passive: false });
  pad.addEventListener('touchmove', e => { e.preventDefault(); for (const t of e.changedTouches) if (t.identifier === jid) move(t); }, { passive: false });
  for (const ev of ['touchend', 'touchcancel']) pad.addEventListener(ev, e => { for (const t of e.changedTouches) if (t.identifier === jid) end(); });
  const acts = { punch: () => attack('punch'), kick: () => attack('kick'), grab, use: doAct, pick: pickup, throw: throwWeapon, book: () => { S.paused = true; $('book').style.display = 'flex'; } };
  for (const b of document.querySelectorAll('#touch button')) {
    const a = b.dataset.a, down = e => {
      e.preventDefault(); if (!live()) return; beep(500, .03, 'sine', .02);
      if (a === 'run') { keys.ShiftLeft = !keys.ShiftLeft; b.classList.toggle('held', !!keys.ShiftLeft); }
      else if (a === 'block') { keys.Space = true; b.classList.add('held'); }
      else acts[a]();
    };
    b.addEventListener('touchstart', down, { passive: false }); b.addEventListener('mousedown', down);
    if (a === 'block') for (const ev of ['touchend', 'touchcancel', 'mouseup', 'mouseleave']) b.addEventListener(ev, () => { keys.Space = false; b.classList.remove('held'); });
  }
  let lid = null, lx = 0, ly = 0;
  $('gl').addEventListener('touchstart', e => { const t = e.changedTouches[0]; lid = t.identifier; lx = t.clientX; ly = t.clientY; }, { passive: true });
  $('gl').addEventListener('touchmove', e => { e.preventDefault(); for (const t of e.changedTouches) if (t.identifier === lid) { if (live()) { camYaw -= (t.clientX - lx) * .007; camPitch = clamp(camPitch + (t.clientY - ly) * .004, .05, 1.1); } lx = t.clientX; ly = t.clientY; } }, { passive: false });
  $('prompt').addEventListener('touchstart', e => { e.preventDefault(); if (live()) doAct(); }, { passive: false });
  $('qteK').addEventListener('touchstart', e => { e.preventDefault(); if (S.session && S.session.q) { S.session.q = null; $('qte').style.display = 'none'; beep(660, .1); } }, { passive: false });
}
let pendingWeeks = 4;
for (const b of document.querySelectorAll('#s1 button')) b.onclick = () => { beep(220, .2); pendingWeeks = +b.dataset.w; $('s1').style.setProperty('display', 'none', 'important'); $('s2').style.setProperty('display', document.body.classList.contains('touch') ? 'grid' : 'flex', 'important'); };
const goFull = () => { const el = document.documentElement; if (!document.body.classList.contains('touch') || document.fullscreenElement || !el.requestFullscreen) return; el.requestFullscreen({ navigationUI: 'hide' }).then(() => screen.orientation && screen.orientation.lock && screen.orientation.lock('landscape')).catch(() => {}); };
for (const b of document.querySelectorAll('#s2 button')) b.onclick = () => { beep(330, .2); goFull(); newGame(pendingWeeks, +b.dataset.bg); };
$('again').onclick = () => { $('end').style.display = 'none'; S.started = false; $('s1').style.removeProperty('display'); $('s2').style.removeProperty('display'); $('title').style.display = 'flex'; };
$('title').style.display = 'flex';

let last = performance.now();
function frame(now) {
  const dt = clamp((now - last) / 1000, 0, .05); last = now;
  if (S.started && !S.over) { if (S.session) updSession(dt); else if (!S.paused) update(dt); }
  render(dt, now); requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// SPIKE (T-411, round 2): compact city, global view first, drag = orbit, hover tooltip (mouse) /
// always-on labels (touch), click a district = travel there, Escape or Overview = back.
import * as THREE from 'three';
import { planCity } from './plan.js';
import { fake } from './data.js';

const qs = new URLSearchParams(location.search);
const n = Number(qs.get('n') ?? 6);
const touchUI = qs.has('touch') ? qs.get('touch') !== '0' : matchMedia('(hover: none)').matches;
const NAMES = { center: 'About me', financial: 'Work experience', campus: 'Education', leisure: 'Skills', industrial: 'Projects' };
const plan = planCity(fake(n));
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xdfe9f3);
scene.add(new THREE.HemisphereLight(0xffffff, 0x8899aa, 1.1));
const sun = new THREE.DirectionalLight(0xffffff, 1.2); sun.position.set(30, 50, 20); scene.add(sun);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(800, 800), new THREE.MeshLambertMaterial({ color: 0xc9d6c0 }));
ground.rotation.x = -Math.PI / 2; scene.add(ground);

const pickable = []; // meshes that map to a district
const plaza = new THREE.Mesh(new THREE.CylinderGeometry(plan.plaza.size, plan.plaza.size, 0.2, 32), new THREE.MeshLambertMaterial({ color: 0xe8dcc0 }));
plaza.userData.district = 'center'; scene.add(plaza); pickable.push(plaza);
const tower = new THREE.Mesh(new THREE.BoxGeometry(2.6, 6, 2.6), new THREE.MeshLambertMaterial({ color: 0xcf6a4e }));
tower.position.y = 3; tower.userData.district = 'center'; scene.add(tower); pickable.push(tower);

const roadMat = new THREE.MeshLambertMaterial({ color: 0x555b63 });
const targets = [{ name: 'center', x: 0, z: 0, size: 12, top: 7 }];
let extent = plan.plaza.size;
for (const d of plan.districts) {
  const [, [x, z]] = d.avenue; const len = Math.hypot(x, z);
  const road = new THREE.Mesh(new THREE.BoxGeometry(2, 0.1, len), roadMat);
  road.position.set(x / 2, 0.05, z / 2); road.rotation.y = Math.atan2(x, z); scene.add(road);
  const pad = new THREE.Mesh(new THREE.BoxGeometry(d.width + 2, 0.12, d.depth + 2), new THREE.MeshLambertMaterial({ color: 0xb8c4b0 }));
  pad.position.set(d.cx, 0.06, d.cz); pad.userData.district = d.name; scene.add(pad); pickable.push(pad);
  const top = Math.max(...d.buildings.map((b) => b.h));
  targets.push({ name: d.name, x: d.cx, z: d.cz, size: Math.max(d.width, d.depth) / 2 + 5, top, count: d.buildings.length });
  extent = Math.max(extent, Math.hypot(d.cx, d.cz) + Math.max(d.width, d.depth) / 2 + 2);
}
const overview = { name: 'overview', x: 0, z: 0, size: 30 };
targets.unshift(overview);

const picks = [];
const unit = new THREE.BoxGeometry(1, 1, 1);
for (const d of plan.districts) {
  const mesh = new THREE.InstancedMesh(unit, new THREE.MeshLambertMaterial({ color: 0xffffff }), d.buildings.length);
  const m = new THREE.Matrix4(), c = new THREE.Color();
  d.buildings.forEach((b, i) => {
    m.compose(new THREE.Vector3(b.x, b.h / 2, b.z), new THREE.Quaternion(), new THREE.Vector3(b.w, b.h, b.d));
    mesh.setMatrixAt(i, m);
    mesh.setColorAt(i, c.setHSL(b.hue / 360, b.current ? 0.85 : 0.5, b.current ? 0.5 : 0.58));
    picks.push({ mesh, i, b, district: d.name });
  });
  mesh.userData.district = d.name; scene.add(mesh); pickable.push(mesh);
}

// ---- camera: orthographic, isometric, orbiting a look-at point ----
const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, -1000, 1000);
let yaw = Math.PI / 4, zoom = 30, zoomTo = 30;
const look = new THREE.Vector3(), from = new THREE.Vector3(), to = new THREE.Vector3();
let t = 1, current = 'overview', fromZoom = 30;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const fitZoom = () => { const a = innerWidth / innerHeight; return Math.max(extent * 0.58 + 6, extent / a) * 1.08; };
overview.size = fitZoom(); zoom = zoomTo = overview.size;
function frame() {
  const a = innerWidth / innerHeight; cam.left = -zoom * a; cam.right = zoom * a; cam.top = zoom; cam.bottom = -zoom;
  cam.position.set(look.x + Math.sin(yaw) * 56, 40, look.z + Math.cos(yaw) * 56); cam.lookAt(look); cam.updateProjectionMatrix();
}
function travel(name) {
  const tg = targets.find((x) => x.name === name); if (!tg) return;
  if (name === 'overview') tg.size = fitZoom();
  from.copy(look); fromZoom = zoom; to.set(tg.x, 0, tg.z); zoomTo = tg.size; current = name;
  if (reduced) { look.copy(to); zoom = zoomTo; t = 1; } else t = 0;
  setPanel(null); mark(); tip.hidden = true;
}
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); if (current === 'overview') { zoomTo = zoom = fitZoom(); } });
renderer.setSize(innerWidth, innerHeight);

// ---- input: drag orbits, a still click picks ----
const ray = new THREE.Raycaster(), p2 = new THREE.Vector2();
function pick(x, y) {
  p2.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1); ray.setFromCamera(p2, cam);
  const hit = ray.intersectObjects(pickable)[0];
  if (!hit) return null;
  const district = hit.object.userData.district;
  const b = hit.object.isInstancedMesh ? picks.find((q) => q.mesh === hit.object && q.i === hit.instanceId)?.b : null;
  return { district, b };
}
let down = null;
canvas.style.touchAction = 'none';
canvas.addEventListener('pointerdown', (e) => { down = { x: e.clientX, y: e.clientY, lx: e.clientX, moved: false }; canvas.setPointerCapture(e.pointerId); });
canvas.addEventListener('pointermove', (e) => {
  if (down) {
    if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) down.moved = true;
    if (down.moved) { yaw -= (e.clientX - down.lx) * 0.008; tip.hidden = true; }
    down.lx = e.clientX; return;
  }
  if (!touchUI) hover(e.clientX, e.clientY);
});
canvas.addEventListener('pointerup', (e) => {
  const d = down; down = null; if (!d || d.moved) return;
  const hit = pick(e.clientX, e.clientY);
  if (current === 'overview') { if (hit) travel(hit.district); }
  else if (hit?.b) setPanel(hit.b, hit.district);
  else if (hit && hit.district !== current) travel(hit.district);
  else if (!hit) travel('overview');
});
canvas.addEventListener('pointerleave', () => { if (!touchUI) tip.hidden = true; });

// ---- tooltip (mouse) and labels (touch) ----
const tip = document.getElementById('tip'), panel = document.getElementById('panel');
function hover(x, y) {
  const hit = pick(x, y); canvas.style.cursor = hit ? 'pointer' : 'grab';
  if (!hit) { tip.hidden = true; return; }
  const inOverview = current === 'overview';
  const text = inOverview || !hit.b ? tipFor(hit.district) : hit.b.label;
  tip.textContent = text; tip.hidden = false; tip.style.left = `${x + 14}px`; tip.style.top = `${y + 14}px`;
}
const tipFor = (name) => { const tg = targets.find((q) => q.name === name); return `${NAMES[name]}${tg?.count ? ` · ${tg.count}` : ''}`; };
const labels = touchUI ? targets.filter((q) => q.name !== 'overview').map((tg) => { const el = document.createElement('div'); el.className = 'label'; el.textContent = tipFor(tg.name); document.body.append(el); return { tg, el }; }) : [];
const v = new THREE.Vector3();
function placeLabels() {
  for (const { tg, el } of labels) {
    el.hidden = current !== 'overview';
    if (el.hidden) continue;
    v.set(tg.x, tg.top + 1, tg.z).project(cam); el.style.left = `${(v.x * 0.5 + 0.5) * innerWidth}px`; el.style.top = `${(-v.y * 0.5 + 0.5) * innerHeight}px`;
  }
}
function setPanel(b, district) { panel.hidden = !b; if (b) panel.textContent = `${NAMES[district]}: ${b.label}`; }

// ---- menu, minimap, keyboard ----
const menu = document.getElementById('menu');
for (const tg of targets) { const bt = document.createElement('button'); bt.textContent = tg.name === 'overview' ? 'Overview' : NAMES[tg.name]; bt.dataset.name = tg.name; bt.onclick = () => travel(tg.name); menu.append(bt); }
const mark = () => [...menu.children].forEach((bt) => bt.setAttribute('aria-current', String(bt.dataset.name === current)));
const mm = document.getElementById('mini').getContext('2d');
function mini() {
  mm.clearRect(0, 0, 140, 140); const s = 62 / extent;
  for (const tg of targets) { if (tg.name === 'overview') continue; mm.fillStyle = tg.name === current ? '#cf6a4e' : '#556'; mm.fillRect(70 + tg.x * s - 4, 70 + tg.z * s - 4, 8, 8); }
  mm.strokeStyle = '#000'; mm.strokeRect(70 + look.x * s - 6, 70 + look.z * s - 6, 12, 12);
}
addEventListener('keydown', (e) => {
  const order = targets.map((x) => x.name), k = order.indexOf(current);
  if (e.key === 'ArrowRight') travel(order[(k + 1) % order.length]);
  if (e.key === 'ArrowLeft') travel(order[(k + order.length - 1) % order.length]);
  if (e.key === 'Escape') travel('overview');
});

const stats = { frames: 0, cpuMs: 0, calls: 0 };
Object.assign(window, { __stats: stats, __fly: travel, __targets: targets, __yaw: () => yaw, __current: () => current });
function loop() {
  requestAnimationFrame(loop);
  if (t < 1) { t = Math.min(1, t + 0.025); const u = t * t * (3 - 2 * t); look.lerpVectors(from, to, u); zoom = fromZoom + (zoomTo - fromZoom) * u; }
  const t0 = performance.now(); frame(); renderer.render(scene, cam); stats.cpuMs += performance.now() - t0; stats.frames++;
  stats.calls = renderer.info.render.calls; stats.tris = renderer.info.render.triangles; mini(); placeLabels();
}
frame(); mark(); loop();
window.__project = (name) => { const tg = targets.find((q) => q.name === name); const w = new THREE.Vector3(tg.x, 1, tg.z).project(cam); return [(w.x * 0.5 + 0.5) * innerWidth, (-w.y * 0.5 + 0.5) * innerHeight]; };

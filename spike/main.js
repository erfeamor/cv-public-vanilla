// SPIKE (T-411, round 2): compact city, global view first, drag = orbit, hover tooltip (mouse) /
// always-on labels (touch), click a district = travel there, Escape or Overview = back.
import * as THREE from 'three';
import { planCity, toWorld } from './plan.js';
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
const unitBox = new THREE.BoxGeometry(1, 1, 1);
// gable: triangle section (x span, y apex), ridge along z, base on y=0, unit size
const gable = (() => { const sh = new THREE.Shape(); sh.moveTo(-0.5, 0); sh.lineTo(0.5, 0); sh.lineTo(0, 1); sh.closePath();
  const g = new THREE.ExtrudeGeometry(sh, { depth: 1, bevelEnabled: false }); g.translate(0, 0, -0.5); return g; })();
const mat = (c) => new THREE.MeshLambertMaterial({ color: c });
const padMat = mat(0xb8c4b0), roadMat = mat(0x555b63);
const names = ['center', 'financial', 'campus', 'leisure', 'industrial'];
const targets = [{ name: 'overview', x: 0, z: 0, size: 30 }];
const picks = [];
let extent = plan.size / 2;
const dummy = new THREE.Object3D(), parent = new THREE.Matrix4(), local = new THREE.Matrix4(), world = new THREE.Matrix4(), col = new THREE.Color();
for (const d of plan.districts) {
  const g = new THREE.Group(); g.position.set(d.base[0], 0, d.base[1]); g.rotation.y = d.theta; g.updateMatrixWorld(true); scene.add(g);
  parent.copy(g.matrixWorld);
  const pad = new THREE.Mesh(new THREE.BoxGeometry(d.pad.w, 0.12, d.pad.l), padMat); pad.position.set(d.pad.x, 0.06, d.pad.z); pad.userData.district = d.name; g.add(pad); pickable.push(pad);
  for (const r of d.roads) { const m = new THREE.Mesh(new THREE.BoxGeometry(r.w, 0.06, r.l), roadMat); m.position.set(r.x, 0.14, r.z); g.add(m); }
  // parts per building kind: body + roof pieces, each an InstancedMesh with `per` instances per building
  const B = d.buildings, parts = [];
  const part = (geo, color, per, fn) => { const mesh = new THREE.InstancedMesh(geo, mat(0xffffff), B.length * per); mesh.userData.district = d.name; mesh.userData.per = per;
    B.forEach((b, i) => { for (let j = 0; j < per; j++) { const o = fn(b, j); dummy.position.set(...o.p); dummy.rotation.set(0, o.ry ?? 0, 0); dummy.scale.set(...o.s); dummy.updateMatrix(); world.multiplyMatrices(parent, dummy.matrix); mesh.setMatrixAt(i * per + j, world); mesh.setColorAt(i * per + j, color(b)); } });
    scene.add(mesh); pickable.push(mesh); parts.push(mesh); return mesh; };
  const body = (b) => col.clone().setHSL(b.hue / 360, b.current ? 0.8 : 0.45, b.current ? 0.5 : 0.62);
  const dark = (b) => col.clone().setHSL(b.hue / 360, 0.35, 0.36);
  part(unitBox, body, 1, (b) => ({ p: [b.lx, b.h / 2 + 0.12, b.lz], s: [b.w, b.h, b.d] }));
  if (d.buildings.some((b) => b.kind === 'house')) part(gable, () => col.clone().setHex(0xb5483a), 1, (b) => ({ p: [b.lx, b.h + 0.12, b.lz], s: [b.w * 1.15, 0.9, b.d * 1.1] }));
  if (d.buildings.some((b) => b.kind === 'flat')) part(unitBox, dark, 1, (b) => ({ p: [b.lx, b.h + 0.18, b.lz], s: [b.w * 1.12, 0.12, b.d * 1.12] }));
  if (d.buildings.some((b) => b.kind === 'factory')) part(gable, dark, 3, (b, j) => ({ p: [b.lx, b.h + 0.12, b.lz - b.d / 2 + (j + 0.5) * (b.d / 3)], ry: Math.PI / 2, s: [b.d / 3, 0.7, b.w] }));
  B.forEach((b, i) => picks.push({ district: d.name, b, parts, i }));
  const tg = { name: d.name, x: d.base[0] + (Math.cos(d.theta) * d.labelAt[0] + Math.sin(d.theta) * d.labelAt[1]), z: d.base[1] + (-Math.sin(d.theta) * d.labelAt[0] + Math.cos(d.theta) * d.labelAt[1]),
    size: Math.max(d.pad.w, d.pad.l) / 2 + 4, top: d.top, count: d.count };
  targets.push(tg);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const [cx, cz] = toWorld(d, d.pad.x + sx * d.pad.w / 2, d.pad.z + sz * d.pad.l / 2); extent = Math.max(extent, Math.hypot(cx, cz)); }
}
const overview = targets[0];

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
  const b = hit.object.isInstancedMesh ? picks.find((q) => q.parts.includes(hit.object) && q.i === Math.floor(hit.instanceId / hit.object.userData.per) && q.district === hit.object.userData.district)?.b : null;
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

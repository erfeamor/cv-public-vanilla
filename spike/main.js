// SPIKE (T-411): throwaway. Look 1 scene, isometric camera, click-to-fly along roads, minimap, menu, keyboard.
import * as THREE from 'three';
import { planCity } from './plan.js';
import { fake } from './data.js';

const n = Number(new URLSearchParams(location.search).get('n') ?? 5);
const plan = planCity(fake(n));
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
const scene = new THREE.Scene();
scene.background = new THREE.Color(0xdfe9f3);
scene.add(new THREE.HemisphereLight(0xffffff, 0x8899aa, 1.1));
const sun = new THREE.DirectionalLight(0xffffff, 1.2); sun.position.set(30, 50, 20); scene.add(sun);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.MeshLambertMaterial({ color: 0xc9d6c0 }));
ground.rotation.x = -Math.PI / 2; scene.add(ground);

// Plaza + person landmark
const plaza = new THREE.Mesh(new THREE.CylinderGeometry(plan.plaza.size, plan.plaza.size, 0.2, 32), new THREE.MeshLambertMaterial({ color: 0xe8dcc0 }));
scene.add(plaza);
const tower = new THREE.Mesh(new THREE.BoxGeometry(4, 9, 4), new THREE.MeshLambertMaterial({ color: 0xcf6a4e }));
tower.position.y = 4.5; scene.add(tower);

// Roads
const roadMat = new THREE.MeshLambertMaterial({ color: 0x555b63 });
const targets = [{ name: 'center', x: 0, z: 0, size: 30 }];
for (const d of plan.districts) {
  const [, [x, z]] = d.avenue; const len = Math.hypot(x, z);
  const road = new THREE.Mesh(new THREE.BoxGeometry(3, 0.1, len), roadMat);
  road.position.set(x / 2, 0.05, z / 2); road.rotation.y = Math.atan2(x, z); scene.add(road);
  const pad = new THREE.Mesh(new THREE.BoxGeometry(d.width + 4, 0.12, d.depth + 4), new THREE.MeshLambertMaterial({ color: 0xb8c4b0 }));
  pad.position.set(d.cx, 0.06, d.cz); scene.add(pad);
  targets.push({ name: d.name, x: d.cx, z: d.cz, size: Math.max(d.width, d.depth) / 2 + 10 });
}

// Buildings: one InstancedMesh per district (the draw-call budget is districts, not items)
const picks = []; // { mesh, index, b }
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
  mesh.userData.district = d; scene.add(mesh);
}

// Isometric camera, flown by moving a target; roads are the waypoints (centre -> district)
const aspect = () => innerWidth / innerHeight;
const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, -500, 500);
let zoom = 30, look = new THREE.Vector3(), from = look.clone(), to = look.clone(), t = 1, path = [], reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
function frame() {
  const a = aspect(); cam.left = -zoom * a; cam.right = zoom * a; cam.top = zoom; cam.bottom = -zoom;
  cam.position.set(look.x + 40, 40, look.z + 40); cam.lookAt(look); cam.updateProjectionMatrix();
}
function fly(target) {
  const tg = targets.find((x) => x.name === target); if (!tg) return;
  const dest = new THREE.Vector3(tg.x, 0, tg.z);
  path = reduced ? [dest] : [new THREE.Vector3(), dest]; // via the plaza, then along the avenue
  from = look.clone(); t = 0; zoomTo = tg.size; current = target; select(null, target); mark();
}
let zoomTo = 30, current = 'center';
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); frame(); }); renderer.setSize(innerWidth, innerHeight);

// Picking
const ray = new THREE.Raycaster(), p2 = new THREE.Vector2();
canvas.addEventListener('click', (e) => {
  p2.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1); ray.setFromCamera(p2, cam);
  const hit = ray.intersectObjects(scene.children.filter((o) => o.isInstancedMesh))[0];
  if (hit) { const pk = picks.find((q) => q.mesh === hit.object && q.i === hit.instanceId); select(pk.b, pk.district); }
  else { const g = ray.intersectObject(ground)[0]; if (g) { const near = targets.reduce((a, b) => Math.hypot(a.x - g.point.x, a.z - g.point.z) < Math.hypot(b.x - g.point.x, b.z - g.point.z) ? a : b); fly(near.name); } }
});
const panel = document.getElementById('panel');
function select(b, district) { panel.hidden = !b; if (b) panel.textContent = `${district}: ${b.label}`; }

// Menu, minimap, keyboard
const menu = document.getElementById('menu');
for (const tg of targets) { const bt = document.createElement('button'); bt.textContent = tg.name; bt.onclick = () => fly(tg.name); menu.append(bt); }
const mark = () => [...menu.children].forEach((bt) => bt.setAttribute('aria-current', String(bt.textContent === current)));
const mm = document.getElementById('mini').getContext('2d');
function mini() {
  mm.clearRect(0, 0, 140, 140); const s = 140 / 160;
  for (const tg of targets) { mm.fillStyle = tg.name === current ? '#cf6a4e' : '#556'; mm.fillRect(70 + tg.x * s - 5, 70 + tg.z * s - 5, 10, 10); }
  mm.strokeStyle = '#000'; mm.strokeRect(70 + look.x * s - 8, 70 + look.z * s - 8, 16, 16);
}
addEventListener('keydown', (e) => {
  const order = targets.map((x) => x.name), k = order.indexOf(current);
  if (e.key === 'ArrowRight') fly(order[(k + 1) % order.length]);
  if (e.key === 'ArrowLeft') fly(order[(k + order.length - 1) % order.length]);
  if (e.key === 'Escape') fly('center');
});

// Loop with frame stats exposed for the measurements
const stats = { frames: 0, cpuMs: 0, calls: 0 };
window.__stats = stats; window.__fly = fly; window.__targets = targets;
function loop() {
  requestAnimationFrame(loop);
  if (t < 1) { t = Math.min(1, t + 0.02); const seg = path.length === 1 ? 1 : (t < 0.5 ? 0 : 1); const u = path.length === 1 ? t : (t < 0.5 ? t * 2 : (t - 0.5) * 2);
    const a = path.length === 1 ? from : (seg ? path[0] : from), b = path.length === 1 ? path[0] : path[seg]; look.lerpVectors(a, b, u * u * (3 - 2 * u)); zoom += (zoomTo - zoom) * 0.08; }
  const t0 = performance.now(); frame(); renderer.render(scene, cam); stats.cpuMs += performance.now() - t0; stats.frames++; stats.calls = renderer.info.render.calls; stats.tris = renderer.info.render.triangles; mini();
}
frame(); mark(); loop();

// SPIKE (T-411, round 3): pure layout. CV payload -> plan. No three import, no randomness.
// Every district lives in a local frame: +z runs OUTWARD from the centre square, +x is lateral.
// u (local z) = distance from the centre square: items closer to now sit closer to the centre.
const MONTH = 30.4 * 864e5;
const T = (d) => (d ? Date.parse(d) : Date.now());
const months = (s, e) => Math.max(1, Math.round((T(e) - (s ? Date.parse(s) : T(e) - 6 * MONTH)) / MONTH));
const PROF = { BEGINNER: 1, INTERMEDIATE: 2, ADVANCED: 3, EXPERT: 4 };
export const STREET = 1.2, HP = 2.6, S = 2 * (2 * HP) + STREET; // centre square: 4 blocks of 2x2 lots
const BASE_HUE = { center: 25, financial: 205, campus: 35, leisure: 130, industrial: 0 };
const hash = (str) => { let h = 7; for (const c of String(str)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h; };
const tint = (name, label) => (BASE_HUE[name] + (hash(label) % 40) - 20 + 360) % 360;
const recent = (a, b) => (T(b.item.endDate ?? b.item.startDate) - T(a.item.endDate ?? a.item.startDate)) || (T(b.item.startDate) - T(a.item.startDate));

const KINDS = {
  financial: { source: 'experiences', kind: 'tower', theta: Math.PI, base: [0, -S / 2],
    shape: (e) => ({ w: 1.5, d: 1.5, h: Math.min(16, 2.5 + months(e.startDate, e.endDate) / 8), label: `${e.role} · ${e.company}`, current: !e.endDate }) },
  campus: { source: 'education', kind: 'campus', theta: Math.PI / 2, base: [S / 2, 0],
    shape: (e) => ({ w: 2 + Math.min(1.6, months(e.startDate, e.endDate) / 36), d: 1.8, h: 1 + Math.min(0.8, months(e.startDate, e.endDate) / 60), label: `${e.degree} · ${e.institution}`, current: !e.endDate }) },
  leisure: { source: 'skills', kind: 'flat', theta: 0, base: [0, S / 2],
    shape: (s) => ({ w: 0.7 + PROF[s.proficiency] * 0.3, d: 0.7 + PROF[s.proficiency] * 0.3, h: 0.5 + PROF[s.proficiency] * 0.3, label: `${s.name} · ${s.proficiency.toLowerCase()}`, level: PROF[s.proficiency] }) },
  industrial: { source: 'projects', kind: 'factory', theta: -Math.PI / 2, base: [-S / 2, 0],
    shape: (p) => ({ w: 1.8, d: 2.4 + Math.min(2, months(p.startDate, p.endDate) / 12), h: 1.2 + Math.min(1, months(p.startDate, p.endDate) / 24), label: p.name, current: !p.endDate }) },
};

function centre(cv) {
  const fields = [['Name', cv.name], ['Headline', cv.headline], ['Address', cv.location], ['Summary', cv.summary], ['Phone', cv.phone], ['Email', cv.email]].filter(([, v]) => v);
  const q = (S - STREET) / 2, slots = [];
  for (const [qx, qz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) for (const [ox, oz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) slots.push([qx * (STREET / 2 + q / 2) + ox * HP / 2, qz * (STREET / 2 + q / 2) + oz * HP / 2]);
  const buildings = fields.map(([k, v], i) => ({ kind: 'house', lx: slots[i][0], lz: slots[i][1], w: 1.8, d: 1.8, h: 1.3, label: `${k}: ${v}`, hue: tint('center', k), index: i }));
  return { name: 'center', theta: 0, base: [0, 0], pad: { x: 0, z: 0, w: S, l: S },
    roads: [{ x: 0, z: 0, w: STREET, l: S }, { x: 0, z: 0, w: S, l: STREET }], buildings, count: buildings.length,
    top: 3, labelAt: [0, 0] };
}

export function planCity(cv) {
  const districts = [];
  if (cv.name || cv.headline) districts.push(centre(cv));
  for (const [name, K] of Object.entries(KINDS)) {
    const items = cv[K.source] ?? [];
    if (!items.length) continue; // empty section => the district does not exist
    let list = items.map((item, index) => ({ ...K.shape(item), item, index }));
    // Closest to the centre = closest to now; skills have no date, so the best skills come first.
    list = name === 'leisure'
      ? list.sort((a, b) => b.level - a.level || (a.item.category ?? '').localeCompare(b.item.category ?? '') || a.index - b.index)
      : list.sort(recent);
    const bw = Math.max(...list.map((b) => b.w)), pitch = Math.max(...list.map((b) => b.d)) + 0.9;
    const lat = 2 * bw + STREET + 0.8;               // lateral room of one street with its two rows
    const k = Math.max(1, Math.floor(S / lat));       // parallel streets, capped so the district never outgrows the centre's side
    const rows = Math.ceil(list.length / (2 * k)), L = 0.6 + rows * pitch + 0.4;
    const streetsV = Array.from({ length: k }, (_, i) => (i - (k - 1) / 2) * lat);
    const buildings = list.map((b, r) => {
      const slot = Math.floor(r / (2 * k)), pos = r % (2 * k), v = streetsV[Math.floor(pos / 2)], side = pos % 2 ? 1 : -1;
      return { ...b, kind: K.kind, lx: v + side * (STREET / 2 + 0.4 + b.w / 2), lz: 0.6 + slot * pitch + pitch / 2, hue: tint(name, b.label) };
    });
    const w = k * lat;
    districts.push({ name, theta: K.theta, base: K.base, pad: { x: 0, z: L / 2, w, l: L },
      roads: [...streetsV.map((v) => ({ x: v, z: L / 2, w: STREET, l: L })), { x: 0, z: 0.3, w, l: STREET * 0.6 }],
      buildings, count: buildings.length, top: Math.max(...buildings.map((b) => b.h)) + 1, labelAt: [0, L / 2], length: L });
  }
  return { size: S, districts };
}

// local (x lateral, z outward) -> world, for one district
export const toWorld = (d, lx, lz) => {
  const c = Math.cos(d.theta), s = Math.sin(d.theta);
  return [d.base[0] + lx * c + lz * s, d.base[1] - lx * s + lz * c];
};

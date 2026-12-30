// SPIKE (T-411): pure layout. CV payload -> plan. No three import, no randomness.
const MONTH = 30.4 * 864e5;
const months = (s, e) => Math.max(1, Math.round(((e ? Date.parse(e) : Date.now()) - Date.parse(s)) / MONTH));
const PROF = { BEGINNER: 1, INTERMEDIATE: 2, ADVANCED: 3, EXPERT: 4 };
export const hue = (str) => { let h = 7; for (const c of str) h = (h * 31 + c.charCodeAt(0)) >>> 0; return h % 360; };
export const CELL = 4, STREET = 1.2, PLAZA = 5;
const K = 0.62; // footprint scale: compact city

// How an item becomes a building, per district. One footprint cell per item;
// height/width carry the data. Items stay in the order received.
const SHAPES = {
  financial: (e) => ({ w: 3 * K, d: 3 * K, h: Math.min(16, 2.5 + months(e.startDate, e.endDate) / 8), current: !e.endDate, label: `${e.role} · ${e.company}` }),
  campus: (e) => ({ w: 4.5 * K, d: 4.5 * K, h: Math.min(4, 1.5 + months(e.startDate, e.endDate) / 24), current: !e.endDate, label: `${e.degree} · ${e.institution}` }),
  leisure: (s) => ({ w: (1.2 + PROF[s.proficiency] * 0.8) * K, d: (1.2 + PROF[s.proficiency] * 0.8) * K, h: 0.8 + PROF[s.proficiency] * 0.4, label: s.name, group: s.category }),
  industrial: (p) => ({ w: 5 * K, d: 3 * K, h: Math.min(7, 1.5 + months(p.startDate, p.endDate) / 10), current: !p.endDate, chimney: true, label: p.name }),
};
const SOURCES = { financial: 'experiences', campus: 'education', leisure: 'skills', industrial: 'projects' };
// Avenue direction per district (unit vectors); a fifth, "others", takes the diagonal.
const DIRS = { financial: [0, -1], campus: [1, 0], leisure: [0, 1], industrial: [-1, 0], others: [0.7071, -0.7071] };

const BASE_HUE = { financial: 210, campus: 35, leisure: 130, industrial: 0, others: 280 };
export function planCity(cv) {
  const districts = [];
  const sizes = [];
  for (const [name, key] of Object.entries(SOURCES)) {
    const items = cv[key] ?? [];
    if (!items.length) continue; // empty section => the district does not exist
    // Leisure keeps skills of one category together (blocks), the rest keep arrival order.
    const shapes = items.map((it, i) => ({ ...SHAPES[name](it), item: it, index: i }));
    if (name === 'leisure') shapes.sort((a, b) => (a.group ?? '').localeCompare(b.group ?? '') || a.index - b.index);
    const cols = Math.ceil(Math.sqrt(shapes.length));
    const rows = Math.ceil(shapes.length / cols);
    const cell = CELL + STREET;
    const width = cols * cell, depth = rows * cell;
    const [dx, dz] = DIRS[name];
    sizes.push({ name, dx, dz, width, depth, shapes, cols, cell });
  }
  // Placement needs every district's size: a district's near edge must clear the
  // largest neighbour's half-extent, or perpendicular districts overlap (seen at n=40).
  const rmax = Math.max(0, ...sizes.map((z) => Math.max(z.width, z.depth) / 2));
  for (const { name, dx, dz, width, depth, shapes, cols, cell } of sizes) {
    const half = (Math.abs(dx) > Math.abs(dz) ? width : depth) / 2;
    const reach = PLAZA + 2.5 + rmax + half; // grows with the data
    const cx = dx * reach, cz = dz * reach;
    const buildings = shapes.map((s, k) => {
      const c = k % cols, r = Math.floor(k / cols);
      return { ...s, x: cx - width / 2 + c * cell + cell / 2, z: cz - depth / 2 + r * cell + cell / 2, hue: (BASE_HUE[name] + (hue(s.label) % 40) - 20 + 360) % 360 };
    });
    districts.push({ name, cx, cz, width, depth, buildings, avenue: [[0, 0], [cx, cz]] });
  }
  return { plaza: { size: PLAZA, person: { name: cv.name, headline: cv.headline } }, districts };
}

// The Brooklyn Bridge and the Statue of Liberty, from their real proportions.
// The bridge: granite towers with twin pointed arches, four cables, hanging ropes crossed by a fan of diagonal stays, and a boardwalk above the road.
import * as THREE from './vendor/three.module.min.js';
const { PI, sin, cos, min, max, abs, hypot, floor, atan2, round, sqrt } = Math;
const clamp = (v, a, b) => max(a, min(b, v)), smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

const A = [67, 1.6], E = [109, -10.6], LEN = hypot(E[0] - A[0], E[1] - A[1]), DX = (E[0] - A[0]) / LEN, DZ = (E[1] - A[1]) / LEN, TURN = atan2(-DZ, DX);
const T1 = 13, T2 = LEN - 13, MID = (T1 + T2) / 2, TOP = 12.4, HALF = 2.75;
const deck = (u) => (u < T1 ? 2.9 * smooth(-1.5, T1 + 1.5, u) : u > T2 ? 2.9 * smooth(LEN + 1.5, T2 - 1.5, u) : 2.9) + 0.5 * max(0, 1 - ((u - MID) / (MID - T1)) ** 2);
export const along = (u, v = 0) => [A[0] + DX * u - DZ * v, A[1] + DZ * u + DX * v]; // a point on the deck: u along it, v to the south of the middle
const inside = (x, z) => { const a = x - A[0], b = z - A[1], u = a * DX + b * DZ, v = -a * DZ + b * DX; return [u, v]; };
export const groundY = (x, z) => { const [u, v] = inside(x, z); return u > -1.5 && u < LEN + 1.5 && abs(v) < 3.6 ? deck(u) : 0; };
// the walk keeps to the south side of the boardwalk, through the near arch of each tower
export const LANE = 1.62, WALK = [1, 9, 17, 25, 33, LEN - 1].map((u) => along(u, LANE));

export default function landmarks({ at, add, box, cyl, stroke, ring, pane, glowing, block, rnd }) {
  const soft = (list, c) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(list.flat(2), 3)); g.computeVertexNormals(); g.type = 'Lathe'; add(g, c); };
  const flat = (list, c) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(list.flat(2), 3)); g.computeVertexNormals(); g.type = 'Circle'; add(g, c); };
  const quad = (a, b, c, d) => [[a, b, c], [a, c, d]];
  const tube = (pts, r, c, n = 40, k = 10) => add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), n, r, k), c);

  function brooklynBridge() {
    const plank = '#d2ab7e', tan = '#c7a47a', dark = '#8d7355', stone = '#e0cfae', pale = '#efe2c8', joint = '#c9b48f', steel = '#d5d9d6';
    // everything is built in stretches, so that it is drawn as the walk reaches it. o is where the stretch starts.
    const from = (o) => { const [x, z] = along(o); at(x, z, TURN); };
    for (let u = 1; u < LEN; u += 2) { const [x, z] = along(u); block(x, z, 2.6, 7.2); }
    const cable = (u) => (u < T1 ? TOP - (TOP - deck(3.4) - 0.35) * (1 - (u - 3.4) / (T1 - 3.4)) ** 0.93 : u > T2 ? TOP - (TOP - deck(LEN - 3.4) - 0.35) * (1 - (LEN - 3.4 - u) / (LEN - 3.4 - T2)) ** 0.93 : deck(MID) + 0.62 + (TOP - deck(MID) - 0.62) * ((u - MID) / (MID - T1)) ** 2);
    for (let o = -1.5; o < LEN + 1.4; o += 2.5) {
      from(o); const e = min(o + 2.5, LEN + 1.5), n = 6, U = Array.from({ length: n + 1 }, (_, i) => (e - o) * i / n), y = (u) => deck(o + u), top = [], side = [], road = [], lip = [];
      for (let i = 0; i < n; i++) { const [a, b] = [U[i], U[i + 1]];
        top.push(...quad([a, y(a), HALF], [b, y(b), HALF], [b, y(b), -HALF], [a, y(a), -HALF]));
        for (const s of [-1, 1]) { const q = quad([a, y(a) - 0.22, s * HALF], [b, y(b) - 0.22, s * HALF], [b, y(b), s * HALF], [a, y(a), s * HALF]); side.push(...(s > 0 ? q : q.map((t) => [...t].reverse())));
          const w = s * (HALF + 0.62), r = quad([a, y(a) - 0.5, s > 0 ? w : -HALF], [b, y(b) - 0.5, s > 0 ? w : -HALF], [b, y(b) - 0.5, s > 0 ? HALF : w], [a, y(a) - 0.5, s > 0 ? HALF : w]); road.push(...r);
          const l = quad([a, y(a) - 0.72, w], [b, y(b) - 0.72, w], [b, y(b) - 0.5, w], [a, y(a) - 0.5, w]); lip.push(...(s > 0 ? l : l.map((t) => [...t].reverse()))); } }
      flat(top, plank); flat(side, dark); flat(road, '#a9a39b'); flat(lip, tan);
      for (let u = 0; u < e - o; u += 0.21) stroke([[u, y(u) + 0.012, -HALF], [u, y(u) + 0.012, HALF]], 0.32); // the boards
      for (const v of [-HALF, HALF]) stroke(U.map((u) => [u, y(u) + 0.01, v]), 0.8); for (const v of [-HALF - 0.62, HALF + 0.62]) for (const h of [-0.5, -0.72]) stroke(U.map((u) => [u, y(u) + h, v]), 0.8);
      stroke(U.map((u) => [u, y(u) + 0.014, 0.2]), 0.7); // the line between walkers and bicycles
      if (o > 2.4 && e < LEN - 2.4) { // the stiffening truss below the road, and the railings above
        const v = HALF + 0.62; for (const s of [-1, 1]) { stroke(U.map((u) => [u, y(u) - 1.42, s * v]), 1.1); for (let i = 0; i < 4; i++) { const a = (e - o) * i / 4, b = (e - o) * (i + 1) / 4; stroke([[a, y(a) - 1.42, s * v], [a, y(a) - 0.72, s * v]], 0.8); if (s > 0) { stroke([[a, y(a) - 1.42, v], [b, y(b) - 0.72, v]], 0.45); stroke([[a, y(a) - 0.72, v], [b, y(b) - 1.42, v]], 0.45); } } }
        const q = []; for (let i = 0; i < n; i++) q.push(...quad([U[i], y(U[i]) - 1.5, v], [U[i + 1], y(U[i + 1]) - 1.5, v], [U[i + 1], y(U[i + 1]) - 1.4, v], [U[i], y(U[i]) - 1.4, v])); flat(q, tan);
      }
      for (const s of [-1, 1]) { for (const h of [0.2, 0.38, 0.55]) stroke(U.map((u) => [u, y(u) + h, s * HALF]), h > 0.5 ? 0.9 : 0.4); for (let i = 0; i < 5; i++) { const u = (e - o) * i / 5; stroke([[u, y(u), s * HALF], [u, y(u) + 0.55, s * HALF]], 0.6); } }
    }
    // the cables, the hanging ropes and the stays
    for (const v of [-HALF - 0.45, -0.42, 0.42, HALF + 0.45]) for (const [a, b] of [[3.4, T1], [T1, T2], [T2, LEN - 3.4]]) {
      const n = 4; for (let k = 0; k < n; k++) { const o = a + (b - a) * k / n, e = a + (b - a) * (k + 1) / n; from(o); tube(Array.from({ length: 7 }, (_, i) => { const u = o + (e - o) * i / 6; return [u - o, cable(u), v]; }), 0.065, steel, 14, 8);
        for (let u = o + 0.2; u < e; u += 0.46) if (cable(u) > deck(u) + 0.3) stroke([[u - o, cable(u), v], [u - o, deck(u) - 0.45, v]], abs(v) > 1 ? 0.5 : 0.34);
        if (abs(v) > 1) for (let u = o + 0.6; u < e; u += 1.4) glowing(2, () => add(new THREE.IcosahedronGeometry(0.07, 1), '#fff0c4', u - o, cable(u) + 0.12, v)); }
    }
    for (const [t, s] of [[T1, -1], [T1, 1], [T2, -1], [T2, 1]]) { from(t); for (const v of [-HALF - 0.45, HALF + 0.45, 0.42]) for (let i = 1; i < 13; i++) { const d = 0.6 + i * 0.56, u = t + s * d; if (cable(u) > deck(u) + 0.4) stroke([[s * 0.5, TOP - 0.15 - i * 0.05, v], [s * d, deck(u) - 0.4, v]], v > 1 ? 0.5 : 0.3); } }
    // the towers
    for (const t of [T1, T2]) {
      from(t); const y0 = deck(t), foot = -2.2, W = 4.1, D = 1.9, spring = y0 + 3.7, tip = y0 + 5.7, gap = [0.46, 2.72];
      const face = new THREE.Shape([[-W, foot], [W, foot], [W - 0.12, TOP], [-W + 0.12, TOP]].map((p) => new THREE.Vector2(...p)));
      for (const s of [-1, 1]) { const a = gap[0], b = gap[1], m = (a + b) / 2, h = new THREE.Path(), P = [[a, y0 - 0.6], [a, spring]]; for (let i = 1; i <= 8; i++) { const q = i / 8; P.push([a + (m - a) * (1 - sqrt(1 - q * q * 0.9)) / (1 - sqrt(0.1)), spring + (tip - spring) * q]); } for (let i = 7; i >= 0; i--) { const q = i / 8; P.push([b - (b - m) * (1 - sqrt(1 - q * q * 0.9)) / (1 - sqrt(0.1)), spring + (tip - spring) * q]); } P.push([b, y0 - 0.6]);
        h.setFromPoints(P.map(([p, q]) => new THREE.Vector2(p * s, q))); face.holes.push(h);
        for (const x of [-1, 1]) { stroke(P.slice(1, -1).map(([p, q]) => [x * (D / 2 + 0.03), q, -p * s]), 1.1); stroke(P.slice(1, -1).map(([p, q]) => [x * (D / 2 + 0.03), q + 0.14, -(m + (p - m) * 1.13) * s]), 0.5); for (let i = 3; i < 16; i++) { const [p, q] = P[i]; stroke([[x * (D / 2 + 0.03), q, -p * s], [x * (D / 2 + 0.03), q + 0.13, -(m + (p - m) * 1.13) * s]], 0.4); } } }
      const g = new THREE.ExtrudeGeometry(face, { depth: D, bevelEnabled: false }).translate(0, 0, -D / 2).rotateY(PI / 2).toNonIndexed(); g.type = 'Crisp'; add(g, stone);
      // buttresses, courses of stone, cornice
      for (const x of [-1, 1]) for (const z of [-3.42, 0, 3.42]) box(pale, x * (D / 2 + 0.08), foot, z, 0.2, TOP - foot - 0.7, z ? 0.62 : 0.5);
      for (const s of [-1, 1]) box(pale, 0, foot, s * (W - 0.02), 0.9, TOP - foot - 0.7, 0.24);
      box(joint, 0, foot, 0, D + 0.7, y0 - foot - 1.2, W * 2 + 0.6); box(pale, 0, y0 - 1.25, 0, D + 0.5, 0.2, W * 2 + 0.36);
      for (let y = foot + 0.3; y < TOP - 0.7; y += 0.3) { for (const x of [-1, 1]) { const o = x * (D / 2 + 0.012), open = y > y0 - 0.6 && y < tip, w = open ? (y < spring ? 1 : sqrt(max(0, 1 - ((y - spring) / (tip - spring)) ** 2))) : 0, a = 1.59 - 1.13 * w, b = 1.59 + 1.13 * w; for (const s of [-1, 1]) { stroke([[o, y, s * 0.26], [o, y, s * a]], 0.36); if (b < 3.1) stroke([[o, y, s * b], [o, y, s * 3.1]], 0.36); stroke([[o, y, s * 3.74], [o, y, s * W]], 0.36); } }
        for (const s of [-1, 1]) { stroke([[-D / 2, y, s * W], [-0.46, y, s * W]], 0.36); stroke([[0.46, y, s * W], [D / 2, y, s * W]], 0.36); const j = (round(y / 0.3) % 2) * 0.22; stroke([[-0.72 + j, y, s * W], [-0.72 + j, y + 0.3, s * W]], 0.32); stroke([[0.6 + j, y, s * W], [0.6 + j, y + 0.3, s * W]], 0.32); } }
      box(pale, 0, tip + 0.62, 0, D + 0.24, 0.12, W * 2 + 0.1); box(pale, 0, TOP - 0.7, 0, D + 0.4, 0.2, W * 2 + 0.3); box(stone, 0, TOP - 0.5, 0, D + 0.6, 0.34, W * 2 + 0.5); box(pale, 0, TOP - 0.16, 0, D + 0.86, 0.18, W * 2 + 0.76); box(joint, 0, TOP + 0.02, 0, D + 0.3, 0.26, W * 2 + 0.2);
      // the flag
      cyl('#c9cfd1', 0, TOP + 0.28, 0, 0.035, 0.05, 2.3, 10); const fly = (a, b, y, h, c) => { const q = []; for (let i = 0; i < 8; i++) { const u = a + (b - a) * i / 8, w = a + (b - a) * (i + 1) / 8, f = (k) => sin(k * 4) * 0.09 * k; q.push(...quad([u, y, f(u)], [w, y, f(w)], [w, y + h, f(w)], [u, y + h, f(u)])); q.push(...quad([u, y + h, f(u) - 0.01], [w, y + h, f(w) - 0.01], [w, y, f(w) - 0.01], [u, y, f(u) - 0.01])); } flat(q, c); };
      for (let i = 0; i < 7; i++) fly(i > 3 ? 0.62 : 0.04, 1.5, TOP + 1.62 + i * 0.125, 0.125, i % 2 ? '#ffffff' : '#d0353a'); fly(0.04, 0.62, TOP + 2.12, 0.375, '#2f4f8f');
    }
    // the masonry at each end: the anchorage, and arches under the approach
    for (const [o, s] of [[0, 1], [LEN, -1]]) {
      from(o); const y = (u) => deck(o + s * u), side = HALF + 0.72;
      const wall = new THREE.Shape([[-1.4, -0.4], [6.2, -0.4], [6.2, y(6.2) - 0.52], [3.6, y(3.6) - 0.52], [1.6, y(1.6) - 0.5], [-1.4, 0]].map(([a, b]) => new THREE.Vector2(a * s, max(-0.4, b)))), g = new THREE.ExtrudeGeometry(wall, { depth: side * 2, bevelEnabled: false }).translate(0, 0, -side).toNonIndexed(); g.computeVertexNormals(); g.type = 'Crisp'; add(g, stone);
      for (const [u, h, w] of [[5.2, 0.8, 0.5], [4, 0.52, 0.42]]) { const c = [[u - w, -0.2], [u - w, h * 0.55]]; for (let i = 1; i < 8; i++) c.push([u - cos(i / 8 * PI) * w, h * 0.55 + sin(i / 8 * PI) * w * 0.8]); c.push([u + w, h * 0.55], [u + w, -0.2]); const p = new THREE.ShapeGeometry(new THREE.Shape(c.map(([a, b]) => new THREE.Vector2(a, b)))); if (s < 0) p.translate(-2 * u, 0, 0); add(p, '#7d6d5c', 0, 0, side + 0.01); stroke(c.map(([a, b]) => [a * s, b, side + 0.02]), 0.9); }
      for (let k = 0.1; k < 2; k += 0.24) { let a = 6.2; while (a > 0 && y(a) - 0.55 < k) { a -= 0.2; } const b = [...Array(32)].map((_, i) => i * 0.2).find((q) => y(q) - 0.55 > k); if (b !== undefined) stroke([[b * s, k, side + 0.012], [6.2 * s, k, side + 0.012]], 0.34); }
    }
  }

  function liberty(x, z, k = 0.066) { // in metres: the star fort, the granite pedestal and the copper figure, 93 metres in all
    at(x, z, 0.16, 0, k); const wall = '#d8c8aa', stone = '#eadcc2', pale = '#f5ebd8', copper = '#93cdb7', light = '#a9dcc8', deep = '#6fae9b', gold = '#f3bf45';
    const star = (r, q) => Array.from({ length: 22 }, (_, i) => { const a = i / 22 * PI * 2 + 0.14, d = i % 2 ? q : r; return [cos(a) * d, sin(a) * d]; }), solid = (pts, y, h, c) => { const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, -b))), { depth: h, bevelEnabled: false }).rotateX(-PI / 2).toNonIndexed(); g.type = 'Crisp'; add(g, c, 0, y, 0); };
    solid(star(34, 25), 0, 5, wall); solid(star(35, 25.8), 5, 0.8, pale); solid(star(31, 23), 5.8, 0.3, '#a9c98a'); const pts = star(34.1, 25.1); for (const y of [1.3, 2.6, 3.9]) stroke([...pts, pts[0]].map(([a, b]) => [a, y, b]), 0.35);
    const frustum = (y, h, a, b, c) => { const g = new THREE.CylinderGeometry(b / 1.4142, a / 1.4142, h, 4, 1).rotateY(PI / 4).toNonIndexed(); g.computeVertexNormals(); g.type = 'Crisp'; add(g, c, 0, y + h / 2, 0); };
    frustum(6, 4, 27, 25, wall); frustum(10, 6.4, 22, 19.5, stone); for (let i = 0; i < 6; i++) box('#d5c9b2', 0, 6, 17 - i * 0.9, 7, 0.6 + i * 0.65, 0.9);
    // the pedestal: rough base, ten shields, the loggia with its columns, cornice and balcony
    frustum(16.4, 1.1, 20.4, 19.6, pale); frustum(17.5, 7.5, 17.4, 15.8, stone); frustum(25, 0.9, 17, 17, pale); frustum(25.9, 9.6, 14.6, 13.4, stone); frustum(35.5, 0.8, 15.2, 16.4, pale); frustum(36.3, 1.3, 15.6, 15.6, stone); frustum(37.6, 0.5, 16.4, 16.4, pale); frustum(38.1, 2, 11.6, 10.6, stone);
    for (const ry of [0, PI / 2, -PI / 2]) { const on = (u, y, o) => [cos(ry) * u + sin(ry) * o, y, -sin(ry) * u + cos(ry) * o], b = (c, u, y, o, w, h, d) => { const [p, , q] = on(u, y, o); box(c, p, y, q, w, h, d, ry); };
      for (let i = 0; i < 5; i++) stroke([on(-8.6 + i * 0.12, 18.6 + i * 1.3, 8.72 - i * 0.15), on(8.6 - i * 0.12, 18.6 + i * 1.3, 8.72 - i * 0.15)], 0.4); for (let i = 0; i < 10; i++) { const g = new THREE.CircleGeometry(0.62, 18).rotateY(ry); add(g, pale, ...on(-6.3 + i * 1.4, 23.6, 8.1)); }
      { const [p, y, q] = on(0, 19.4, 8.72); pane(p, y + 0.4, q, 2.6, 3.6, ry, '#6b5b48', true); } b('#6f8a8c', 0, 26.6, 6.75, 8.4, 7.6, 0.5); b(pale, 0, 34.2, 7.05, 9.6, 1, 0.9); b(pale, 0, 25.9, 7.2, 9.6, 1.1, 1); for (const u of [-3.9, -1.3, 1.3, 3.9]) { b(pale, u, 27, 7.15, 0.85, 7.2, 0.8); }
      for (const u of [-5.8, 5.8]) for (let i = 0; i < 7; i++) stroke([on(u - 0.9, 27 + i * 1.2, 7.2 - i * 0.07), on(u + 0.9, 27 + i * 1.2, 7.2 - i * 0.07)], 0.35); for (let i = 0; i < 12; i++) stroke([on(-7.3 + i * 1.33, 36.4, 7.85), on(-7.3 + i * 1.33, 37.5, 7.85)], 0.4); }
    // the figure. r(a, y) is how far the robe stands from her spine: deep folds that fall from the shoulder and gather at the hem
    const B = 40.1, table = [[0, 5.3, 4.6], [3, 4.9, 4.2], [9, 4.45, 3.7], [15, 4.1, 3.2], [19, 3.95, 3.05], [21.6, 3.75, 2.75], [23.6, 3.05, 2.3], [25, 1.95, 1.75], [25.9, 1.32, 1.35], [28, 1.2, 1.25]];
    const size = (y) => { let i = 0; while (i < table.length - 2 && table[i + 1][0] < y) i++; const [a, b] = [table[i], table[i + 1]], t = smooth(a[0], b[0], y); return [a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; };
    const hem = (a) => 9.2 - 3.6 * sin(a) + 1.6 * cos(a * 1), sash = (a) => 17.5 + 4.6 * cos(a); // the edge of the cloak, and the band that crosses from her left shoulder
    const at3 = (a, y) => { const [rx, rz] = size(y), low = 1 - smooth(14, 25, y), folds = (0.34 * sin(a * 11 + sin(y * 0.24) * 1.3) + 0.2 * sin(a * 19 - y * 0.1)) * (0.3 + 0.7 * low), over = y > hem(a) ? 0.5 * smooth(25, 20, y) : 0, band = 0.55 * Math.exp(-(((y - sash(a)) / 1.1) ** 2)) * (sin(a) > -0.2 ? 1 : 0), k = 1 + (folds * 0.75 + over + band) / 4.2; return [cos(a) * rx * k, B + y, sin(a) * rz * k]; };
    { const n = 96, m = 56, q = []; for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) { const a = i / n * PI * 2, b = (i + 1) / n * PI * 2, y = j / m * 28, w = (j + 1) / m * 28; q.push(...quad(at3(b, y), at3(a, y), at3(a, w), at3(b, w))); } soft(q, copper); }
    for (let i = 0; i < 19; i++) { const a = (i + 0.5) / 19 * PI, lo = 0.3 + (i % 3) * 0.5, hi = i % 2 ? hem(a) - 0.3 : 6 + (i % 4); stroke(Array.from({ length: 8 }, (_, j) => { const [p, y, r] = at3(a + sin(j * 0.5) * 0.03, lo + (hi - lo) * j / 7); return [p * 1.012, y, r * 1.012]; }), 0.45); if (i % 2) stroke(Array.from({ length: 8 }, (_, j) => { const y0 = hem(a) + 0.4, y1 = min(sash(a) - 1, 22), [p, y, r] = at3(a + j * 0.03, y0 + (y1 - y0) * j / 7); return [p * 1.012, y, r * 1.012]; }), 0.4); }
    for (const f of [hem, (a) => sash(a) - 0.9, (a) => sash(a) + 0.9]) stroke(Array.from({ length: 25 }, (_, i) => { const a = 0.1 + i / 24 * (PI - 0.2), [p, y, r] = at3(a, f(a)); return [p * 1.02, y, r * 1.02]; }), 0.6);
    for (const s of [-1, 1]) add(new THREE.SphereGeometry(1, 16, 10).scale(0.95, 0.45, 1.5), light, s * 1.9 + 0.3, B + 0.3, 4.9); for (let i = 0; i < 5; i++) add(new THREE.TorusGeometry(0.5, 0.17, 6, 14), deep, -3.4 + i * 0.75, B + 0.25, 5.2 + (i % 2) * 0.3, i % 2 ? 1.2 : 0.3); // her sandals and the broken chain
    // her right arm and the torch
    const S = [-2.7, B + 22.6, 0], EL = [-4.75, B + 29.3, 0.5], HA = [-4.75, B + 35, 0.9]; tube([S, [-4, B + 26, 0.2], EL], 1.12, copper, 12, 16); tube([EL, [-4.85, B + 32, 0.75], HA], 0.82, light, 12, 14); add(new THREE.LatheGeometry([[1.25, -2.8], [1.5, -1.3], [1.2, 0.7], [0.9, 1.7]].map((p) => new THREE.Vector2(...p)), 24), copper, -4.62, B + 28.4, 0.45, 0, 0, 0.06);
    for (let i = 0; i < 5; i++) stroke([[-5.9 + i * 0.5, B + 26 + i * 0.1, 1.7 - abs(i - 2) * 0.2], [-5.5 + i * 0.4, B + 29.8, 1.4 - abs(i - 2) * 0.15]], 0.4); add(new THREE.SphereGeometry(1, 18, 14).scale(0.95, 1.05, 0.95), light, HA[0], HA[1] + 0.5, HA[2]);
    { const [p, y, q] = [HA[0], HA[1], HA[2]], turn = (l, c) => add(new THREE.LatheGeometry(l.map((v) => new THREE.Vector2(...v)), 28), c, p, y, q); turn([[0.12, -2.6], [0.4, -2], [0.5, 1.6], [0.75, 2.2], [1.3, 2.7], [1.75, 3]], copper); turn([[1.75, 3], [1.8, 3.2], [0.9, 3.25]], light); turn([[0.85, 3.2], [0.95, 4], [1.15, 4.3], [0.6, 4.4]], copper); ring(p, y + 4, q, 1.75, 0.6, 24); ring(p, y + 3.2, q, 1.8, 0.7, 24); for (let i = 0; i < 16; i++) { const a = i / 16 * PI * 2; stroke([[p + cos(a) * 1.75, y + 3.2, q + sin(a) * 1.75], [p + cos(a) * 1.75, y + 4, q + sin(a) * 1.75]], 0.4); }
      glowing(2, () => { turn([[0, 4.3], [0.85, 4.5], [1.2, 5.3], [1.05, 6.2], [0.6, 7.1], [0.25, 7.9], [0, 8.6]], gold); }); for (const s of [-1, 0, 1]) stroke([[p + s * 0.6, y + 4.6, q + 1], [p + s * 0.75, y + 5.6, q + 0.95], [p + s * 0.2, y + 7.2, q + 0.45]], 0.5); }
    // her left arm and the tablet
    tube([[2.7, B + 22.6, 0.1], [4.3, B + 20.2, 0.3], [5, B + 17.6, 0.9]], 1.2, copper, 12, 16); tube([[5.1, B + 17.4, 0.9], [5, B + 16.4, 2.4], [4.4, B + 16, 3.7]], 0.92, light, 12, 14); add(new THREE.SphereGeometry(1, 16, 12).scale(0.9, 0.6, 0.8), light, 4.5, B + 15.9, 4.2);
    { const m = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-0.12, 0.42, -0.2)), v = new THREE.Vector3(), on = (a, b, c) => { v.set(a, b, c).applyMatrix4(m); return [v.x + 5, v.y + B + 19.6, v.z + 2.9]; }, g = new THREE.BoxGeometry(4.2, 7.3, 0.65).applyMatrix4(m).toNonIndexed(); g.type = 'Crisp'; add(g, light, 5, B + 19.6, 2.9); stroke([[-1.75, -3.3], [1.75, -3.3], [1.75, 3.3], [-1.75, 3.3], [-1.75, -3.3]].map(([a, b]) => on(a, b, 0.35)), 0.4); [[1.6, 0.8], [0.5, 0.45], [-0.6, 1.2], [-1.6, 0.9]].forEach(([y, w]) => { for (let i = -3; i <= 3; i++) if (abs(i) * 0.4 < w + 0.1) stroke([on(i * 0.38, y - 0.25, 0.36), on(i * 0.38, y + 0.25, 0.36)], 0.5); }); }
    // the head, a little over five metres from chin to crown as on the real one: a straight nose, deep eyes and full lips, wavy hair parted in the middle and tied at the back, the diadem and its seven rays
    const H = B + 30.1, K = 1.2, put = (g, c, x = 0, y = 0, z = 0) => { g = g.index ? g.toNonIndexed() : g; g.translate(x, y, z).scale(K, K, K); if (g.type !== 'Crisp') g.type = 'Lathe'; add(g, c, 0, H, 0.1); }, ink = (list, w) => stroke(list.map(([a, b, c]) => [a * K, H + b * K, 0.1 + c * K]), w), bump = (x, y, a, b, r, t) => Math.exp(-(((x - a) / r) ** 2) - (((y - b) / t) ** 2));
    const mould = (n, m, f) => { const g = new THREE.SphereGeometry(1, n, m), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setXYZ(i, ...f(p.getX(i), p.getY(i), p.getZ(i))); g.computeVertexNormals(); return g; };
    const face = (x, y, z) => { const jaw = 1 - 0.3 * smooth(-0.1, -1, y) ** 1.3, X = x * 1.42 * jaw, Y = y * 2.12, f = smooth(0.1, 0.6, z), e = abs(X); // where each feature lifts or hollows the front of the face
      return [X, Y, z * 1.55 * (1 - 0.1 * smooth(-0.4, -1, y)) + f * (0.42 * bump(X, 0, 0, 0, 0.17, 9) * smooth(-0.62, -0.42, Y) * smooth(0.75, -0.3, Y) + 0.12 * bump(X, Y, 0, 0.62, 0.7, 0.16) - 0.2 * bump(e, Y, 0.52, 0.34, 0.26, 0.17) + 0.07 * bump(e, Y, 0.52, 0.3, 0.17, 0.09) + 0.1 * bump(e, Y, 0.75, -0.25, 0.3, 0.35) + 0.16 * bump(X, Y, 0, -0.86, 0.32, 0.1) + 0.14 * bump(X, Y, 0, -1.08, 0.26, 0.09) - 0.08 * bump(X, Y, 0, -0.97, 0.36, 0.05) + 0.2 * bump(X, Y, 0, -1.62, 0.34, 0.26))]; };
    put(mould(64, 56, face), light); put(new THREE.CylinderGeometry(0.88, 1.08, 2.4, 28), light, 0, -2.1, -0.35);
    put(mould(72, 40, (x, y, z) => { const a = Math.atan2(z, x), wave = 1 + 0.05 * sin(y * 13 + abs(x) * 7), front = smooth(0.1, 0.7, z), up = y * 1.98 + 0.42; return [x * 1.66 * wave * (y < 0 ? 1 - 0.18 * smooth(0, -1, y) : 1), up + front * 0.5 * smooth(0.45, 0, abs(x)), z * 1.62 * wave - 0.32 - front * 0.5 * smooth(0.55, -0.25, y) - 0 * a]; }), copper);
    for (const s of [-1, 1]) { put(mould(24, 20, (x, y, z) => [s * 1.36 + x * 0.36 * (1 + 0.14 * sin(y * 12)), y * 1.05 + 0.05, z * 0.72 + 0.1]), copper); ink([[s * 0.2, 0.6, 1.62], [s * 0.55, 0.72, 1.52], [s * 0.95, 0.55, 1.22]], 0.7); ink([[s * 0.32, 0.36, 1.46], [s * 0.54, 0.41, 1.43], [s * 0.8, 0.33, 1.28]], 0.7); ink([[s * 0.17, -0.42, 1.78], [s * 0.2, 0.3, 1.62]], 0.35); for (let i = 0; i < 4; i++) ink(Array.from({ length: 7 }, (_, k) => { const t = k / 6; return [s * (0.25 + t * (1.25 + i * 0.06)), 1.35 - t * t * (0.6 + i * 0.42), 1.5 - t * (1 + i * 0.08) + 0.03 * sin(k * 2)]; }), 0.4); }
    ink([[-0.36, -0.95, 1.55], [-0.12, -0.96, 1.7], [0.12, -0.96, 1.7], [0.36, -0.95, 1.55]], 0.8); put(mould(20, 16, (x, y, z) => [x * 0.62, y * 0.62 - 0.2, z * 0.6 - 2]), copper);
    { const g = new THREE.LatheGeometry([[1.5, 0], [1.74, 0.06], [1.86, 0.3], [1.92, 0.78], [1.84, 0.98], [1.5, 0.95]].map((p) => new THREE.Vector2(...p)), 40).rotateX(-0.1); put(g, light, 0, 1.02, -0.12); } for (let i = 0; i < 13; i++) { const a = PI * (0.08 + 0.84 * i / 12); pane(cos(a) * 1.93 * K, H + (1.6 + sin(a) * 0.12) * K, 0.1 + (sin(a) * 1.92 - 0.14) * K, 0.22, 0.4, PI / 2 - a, '#4d7f72', true); }
    put(mould(28, 14, (x, y, z) => [x * 1.5, max(0, y) * 0.75 + 1.75, z * 1.45 - 0.2]), copper);
    for (let i = 0; i < 7; i++) { const a = (i - 3) * 0.46, d = new THREE.Vector3(sin(a), cos(a) * 0.95, -0.1).normalize(), g = new THREE.ConeGeometry(0.21, 2.7, 4).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d)).toNonIndexed(); g.computeVertexNormals(); g.type = 'Crisp'; put(g, light, d.x * 3.05, 1.35 + d.y * 2.05, d.z * 2 - 0.15); }
  }
  return { brooklynBridge, liberty };
}

// The landmarks, built from their real proportions: every edge, pier and window is there to be drawn.
// y is height. New York is drawn at about 1:23 and Toronto at 1:31, in units of a metre.
import * as THREE from './vendor/three.module.min.js';
const { PI, sin, cos, min, max, abs, hypot, floor, atan2, round } = Math;

export default function monuments({ at, add, box, cyl, stroke, ring, pane, glowing, block, rnd }) {
  // flat faces and sharp edges, so that the pen finds every one of them
  const crisp = (g, c, ...o) => { g = g.index ? g.toNonIndexed() : g; g.computeVertexNormals(); g.type = 'Crisp'; add(g, c, ...o); };
  const slab = (pts, h, c, y = 0) => crisp(new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z))), { depth: h, bevelEnabled: false }).rotateX(-PI / 2), c, 0, y, 0);
  const slabUp = (pts, d, c, y = 0) => crisp(new THREE.ExtrudeGeometry(new THREE.Shape(pts.map((p) => new THREE.Vector2(...p))), { depth: d, bevelEnabled: false }), c, 0, y, -d / 2);
  const faces = (list, c) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(list.flat(2), 3)); crisp(g, c); };
  const grown = (pts, k) => pts.map(([x, z]) => [x * k, z * k]);
  // one wall: x, y, z is the middle of its foot and ry the way it faces. Bays of windows run between stone piers, floor by floor.
  function wall(x, y, z, w, h, ry, { bay = 0.42, floor: fl = 0.25, each = 2, ww = 0.12, wh = 0.15, strip = null, piers = true, lines = false, glass = '#4a5560', skip = 0 } = {}) {
    const ux = cos(ry), uz = -sin(ry), nx = sin(ry), nz = cos(ry), n = max(1, round(w / bay)), b = w / n, F = max(1, round(h / fl)), f = h / F;
    const on = (u, v, o = 0.015) => [x + ux * u + nx * o, y + v, z + uz * u + nz * o];
    for (let i = 0; i < n; i++) {
      const m = -w / 2 + (i + 0.5) * b, gap = b * 0.86 / each;
      if (strip) for (let k = 0; k < each; k++) pane(...on(m + (k - (each - 1) / 2) * gap, h / 2 + f * 0.1, 0.012), ww * 1.12, h - f * 0.55, ry, strip, false);
      for (let j = 0; j < F; j++) for (let k = 0; k < each; k++) if (rnd() >= skip) pane(...on(m + (k - (each - 1) / 2) * gap, (j + 0.55) * f, 0.018), ww, wh, ry, glass);
      if (piers) for (const s of [-1, 1]) stroke([on(m + s * b * 0.44, 0.02), on(m + s * b * 0.44, h - 0.02)], 0.5);
    }
    if (lines) for (let j = 1; j < F; j++) stroke([on(-w / 2, j * f), on(w / 2, j * f)], 0.4);
  }
  // a block of masonry with windows on the walls that can be seen
  function mass(c, x, y, z, w, h, d, o = {}) {
    box(c, x, y, z, w, h, d); const top = o.top ?? 0.12; if (top) box(o.trim || '#fff8e6', x, y + h - top, z, w + 0.07, top, d + 0.07);
    wall(x, y + (o.foot || 0), z + d / 2, w * 0.96, h - top - (o.foot || 0), 0, o); for (const s of [-1, 1]) wall(x + s * w / 2, y + (o.foot || 0), z, d * 0.94, h - top - (o.foot || 0), s * PI / 2, o);
  }

  function empireState(x, z) {
    at(x, z); block(x, z, 5.8, 3); const stone = '#fff0cf', o = { strip: '#dccdab' };
    mass(stone, 0, 0, 0, 5.8, 1.15, 3, { ...o, foot: 0.3 }); // five storeys that fill the whole lot
    mass(stone, 0, 1.15, -0.05, 4.9, 2.2, 2.7, o); mass(stone, 0, 3.35, -0.05, 4.3, 0.7, 2.5, o); mass(stone, 0, 4.05, -0.05, 3.75, 0.95, 2.3, o); // setbacks at floors 21, 25 and 30
    mass(stone, 0, 5, -0.05, 3.1, 6.7, 1.9, o); mass(stone, 0, 5, -0.05, 1.75, 8.1, 2.2, o); // the shaft, with its middle bays running higher
    mass(stone, 0, 11.7, -0.05, 2.65, 1.4, 1.75, o); mass(stone, 0, 13.1, -0.05, 2.2, 0.75, 1.55, o); // floors 72, 81 and 85
    for (const s of [-1, 1]) for (const [w, y] of [[3.1, 11.7], [2.65, 13.1]]) box('#fff8e6', s * (w / 2 - 0.16), y, 0.6, 0.24, 0.24, 0.3);
    box('#dcd3c0', 0, 13.85, -0.05, 1.7, 0.16, 1.3); for (let i = 0; i < 12; i++) stroke([[-0.85 + i * 0.1545, 14.01, 0.6], [-0.85 + i * 0.1545, 14.2, 0.6]], 0.5); stroke([[-0.85, 14.2, 0.6], [0.85, 14.2, 0.6]], 0.6); // the 86th-floor deck
    const metal = '#cfd6d8'; box(metal, 0, 14.01, -0.05, 1.15, 0.42, 0.95); box(metal, 0, 14.43, -0.05, 0.92, 0.26, 0.8);
    glowing(2, () => cyl('#dbe1e2', 0, 14.69, -0.05, 0.3, 0.34, 1.35, 24)); // the mooring mast and its four wings
    for (let i = 0; i < 4; i++) { const a = PI / 4 + i * PI / 2; crisp(new THREE.ExtrudeGeometry(new THREE.Shape([[0.2, 0], [0.56, 0], [0.5, 0.75], [0.4, 1.2], [0.2, 1.3]].map((p) => new THREE.Vector2(...p))), { depth: 0.07, bevelEnabled: false }).translate(0, 0, -0.035).rotateY(a), metal, 0, 14.69, -0.05); }
    for (let i = -2; i <= 2; i++) stroke([[i * 0.09, 14.75, 0.29 - abs(i) * 0.025], [i * 0.085, 15.98, 0.27 - abs(i) * 0.025]], 0.5);
    for (const [y, r] of [[16.04, 0.36], [16.14, 0.36], [16.26, 0.3], [16.4, 0.22]]) ring(0, y, -0.05, r, 0.7, 24);
    cyl('#dbe1e2', 0, 16.04, -0.05, 0.36, 0.36, 0.1, 24); cyl('#c3cccf', 0, 16.14, -0.05, 0.14, 0.32, 0.38, 24);
    for (const [y, r, h] of [[16.5, 0.085, 0.8], [17.3, 0.06, 0.7], [18, 0.035, 0.6], [18.6, 0.015, 0.5]]) { box('#9aa5aa', 0, y, -0.05, r * 2, h, r * 2); for (let k = 0; k < h * 5; k++) stroke([[-r * 1.7, y + k * 0.2, 0.05], [r * 1.7, y + k * 0.2, 0.05]], 0.4); }
    // the Fifth Avenue doors
    box('#e0cfae', 0, 0, 1.52, 1.5, 1.35, 0.12); pane(0, 0.52, 1.6, 0.62, 0.95, 0, '#6b5636', true); for (const s of [-1, 1]) { pane(s * 0.52, 0.5, 1.6, 0.22, 0.8, 0, '#6b5636', true); stroke([[s * 0.12, 0.06, 1.61], [s * 0.12, 0.98, 1.61]], 0.5); } stroke([[-0.3, 0.6, 1.61], [0.3, 0.6, 1.61]], 0.5);
  }

  function chrysler(x, z) {
    at(x, z); block(x, z, 2.8, 2.8); const brick = '#fbf4e4', dark = '#b9b5ac', o = { strip: '#c9c4b8', bay: 0.36, each: 1, ww: 0.15, wh: 0.14 };
    mass(brick, 0, 0, 0, 2.9, 2.6, 2.8, o); mass(brick, 0, 2.6, 0, 2.5, 0.75, 2.4, o); mass(brick, 0, 3.35, 0, 2.15, 0.8, 2.1, o); mass(brick, 0, 4.15, 0, 1.85, 0.75, 1.8, { ...o, trim: dark });
    for (const s of [-1, 1]) for (const k of [-1, 1]) { box('#cfd6d8', s * 0.94, 4.9, k * 0.9, 0.2, 0.22, 0.2); ring(s * 0.94, 5.16, k * 0.9, 0.12, 0.7, 14); } // radiator caps at floor 31
    const H = 4.2, y0 = 4.9, w = 1.5; box(brick, 0, y0, 0, w, H, w);
    for (const ry of [0, PI / 2, -PI / 2]) {
      const n = [sin(ry), cos(ry)], u = [cos(ry), -sin(ry)], p = (a, y, k = 0.01) => [u[0] * a + n[0] * (w / 2 + k), y, u[1] * a + n[1] * (w / 2 + k)];
      wall(n[0] * w / 2, y0, n[1] * w / 2, 0.66, H, ry, { bay: 0.22, each: 1, ww: 0.1, wh: 0.14, strip: '#aaa8a2' }); // three columns of windows up the middle
      for (let y = y0 + 0.12; y < y0 + H - 0.1; y += 0.25) for (const s of [-1, 1]) { pane(...p(s * 0.55, y, 0.02), 0.26, 0.13, ry); stroke([p(s * 0.36, y - 0.1), p(s * 0.74, y - 0.1)], 0.4); }
    }
    box(dark, 0, y0 + H, 0, w + 0.1, 0.14, w + 0.1);
    for (const a of [-1, 1]) for (const b of [-1, 1]) { const g = new THREE.BoxGeometry(0.46, 0.12, 0.1).translate(0.2, 0, 0).rotateY(-atan2(b, a)); add(g, '#cfd6d8', a * w / 2, y0 + H + 0.08, b * w / 2); stroke([[a * (w / 2 + 0.1), y0 + H + 0.2, b * (w / 2 + 0.1)], [a * (w / 2 + 0.32), y0 + H + 0.14, b * (w / 2 + 0.32)]], 0.9); } // the eagles
    // the crown: seven steel arches, each inside the last, with triangular windows that light up
    const yc = y0 + H + 0.14, steel = ['#f1f5f6', '#e2e9ec'];
    for (let i = 0; i < 7; i++) {
      const a = 0.75 * (1 - i * 0.125), y = yc + i * 0.4 - 0.02, k = 1.72, pts = [[-a, 0], ...Array.from({ length: 25 }, (_, j) => { const t = PI - j / 24 * PI; return [cos(t) * a, 0.1 + sin(t) * a * k]; }), [a, 0]];
      const arch = () => new THREE.ExtrudeGeometry(new THREE.Shape(pts.map((p) => new THREE.Vector2(...p))), { depth: a * 2, bevelEnabled: false }).translate(0, 0, -a);
      crisp(arch(), steel[i % 2], 0, y, 0); crisp(arch().rotateY(PI / 2), steel[i % 2], 0, y, 0);
      for (const ry of [0, PI / 2, -PI / 2]) {
        const q = (r, t, o = 0.012) => { const u = cos(t) * a * r, v = y + 0.1 + sin(t) * a * k * r; return [cos(ry) * u + sin(ry) * (a + o), v, -sin(ry) * u + cos(ry) * (a + o)]; };
        stroke(Array.from({ length: 21 }, (_, j) => q(0.93, j / 20 * PI)), 0.5);
        if (i < 6) for (let j = 0, n = 9 - i; j < n; j++) { const t = PI * (j + 0.5) / n, d = 1.05 / n; glowing(1, () => faces([[q(0.64, t - d), q(0.64, t + d), q(0.9, t)]], '#59636a')); }
      }
    }
    const tip = yc + 2.4 + 0.1 + 0.75 * 0.25 * 1.72; crisp(new THREE.ConeGeometry(0.1, 2.5, 8), '#cfd6d8', 0, tip + 1.1, 0); ring(0, tip + 0.2, 0, 0.12, 0.6, 14); ring(0, tip + 0.5, 0, 0.09, 0.6, 14);
  }

  function timesBuilding(x, z) { // 52 floors in the shape of a cross, behind screens of white ceramic rods
    at(x, z); block(x, z, 4.4, 4.2); block(x + 2.4, z, 2.2, 3.8);
    const H = 10.3, F = 32, f = (H - 1.7) / F, rod = '#ffffff', steel = '#8f9698';
    box('#dfe9ec', 0, 0, 0, 3, H, 4); box('#d3dfe4', 0, 0, 0, 4.2, H, 2.8);
    const screen = (cx, cz, ry, w, y1, bays) => {
      const ux = cos(ry), uz = -sin(ry), nx = sin(ry), nz = cos(ry), on = (u, y, o) => [cx + ux * u + nx * o, y, cz + uz * u + nz * o];
      for (let j = 0; j < F; j++) { const y = 1.7 + j * f;
        for (let i = 0; i < bays; i++) pane(...on(-w / 2 + (i + 0.5) * w / bays, y + f * 0.26, 0.02), w / bays * 0.84, f * 0.44, ry, '#6f8593');
        pane(...on(0, y + f * 0.76, 0.09), w, f * 0.46, ry, rod, false); for (let k = 0; k < 3; k++) stroke([on(-w / 2, y + f * (0.55 + k * 0.2), 0.1), on(w / 2, y + f * (0.55 + k * 0.2), 0.1)], 0.42);
      }
      for (let y = H + 0.03; y < y1; y += f / 3) stroke([on(-w / 2, y, 0.1), on(w / 2, y, 0.1)], 0.45); // the screens run on past the roof
      for (let i = 0; i <= 4; i++) stroke([on(-w / 2 + w * i / 4, 1.6, 0.11), on(-w / 2 + w * i / 4, y1, 0.11)], i % 4 ? 0.6 : 1);
    };
    screen(0, 2, 0, 2.9, 11.7, 10); for (const s of [-1, 1]) screen(s * 2.1, 0, s * PI / 2, 2.7, 11.7, 9);
    for (const s of [-1, 1]) for (const [px, pz] of [[1.8, 1.42]]) for (let j = 0; j < 8; j++) { // the notched corners, with rods crossed in an X
      const y = 0.3 + j * 1.24, a = s * 1.54, b = s * 2.06; stroke([[a, y, pz + 0.02], [b, y + 1.24, pz + 0.02]], 0.9); stroke([[b, y, pz + 0.02], [a, y + 1.24, pz + 0.02]], 0.9); stroke([[a, y, pz + 0.02], [b, y, pz + 0.02]], 0.7);
      for (let k = 1; k < 5; k++) stroke([[a, y + k * 0.248, pz + 0.015], [b, y + k * 0.248, pz + 0.015]], 0.35);
    }
    box(steel, 0, H, 0, 1.9, 0.6, 1.9); for (const [y, r, h] of [[H + 0.6, 0.07, 1.5], [H + 2.1, 0.045, 1.2], [H + 3.3, 0.02, 0.9]]) box('#d9dcda', 0, y, 0, r * 2, h, r * 2); // roof garden room and mast
    // lobby and canopy, and the low podium to the east
    box('#dfe6e6', 0, 0, 2.02, 2.9, 1.5, 0.16); for (let i = 0; i < 8; i++) { const u = -1.27 + i * 0.363; if (abs(u) > 0.4) pane(u, 0.7, 2.12, 0.3, 1.2, 0, '#5d6d77', true); stroke([[u - 0.18, 0.05, 2.13], [u - 0.18, 1.45, 2.13]], 0.6); }
    pane(0, 0.62, 2.13, 0.66, 1.1, 0, '#ffd98a', true); stroke([[0, 0.07, 2.14], [0, 1.17, 2.14]], 0.7); box(steel, 0, 1.42, 2.4, 3.3, 0.07, 0.6);
    box('#c3cdd0', 2.8, 0, 0, 1.3, 1.5, 3.7); for (let j = 0; j < 4; j++) { const y = 0.12 + j * 0.35; for (let i = 0; i < 4; i++) pane(2.36 + i * 0.29, y + 0.13, 1.87, 0.22, 0.17, 0, '#5d6d77'); for (let k = 0; k < 2; k++) stroke([[2.15, y + 0.26 + k * 0.05, 1.9], [3.45, y + 0.26 + k * 0.05, 1.9]], 0.45); }
  }

  // one lit screen, with a made-up picture on it
  const inks = ['#e2574c', '#2f86c1', '#f4c430', '#3fa77a', '#8a63b8', '#f08a3c', '#e96a9b', '#fbfaf6', '#25303f']; let art = 0;
  function screenAd(x, y, z, w, h) {
    const n = art++, a = inks[n * 5 % 9], b = inks[(n * 5 + 3) % 9], c = inks[(n * 5 + 7) % 9], f = z + 0.056, flat = (g, col, u, v, k = 1) => add(g, col, x + u, y + h / 2 + v, f + k * 0.006);
    glowing(2, () => {
      box(a, x, y, z, w, h, 0.1);
      if (n % 5 === 0) { flat(new THREE.CircleGeometry(min(w, h) * 0.34, 28), b, -w * 0.16, 0); flat(new THREE.CircleGeometry(min(w, h) * 0.2, 24), c, w * 0.18, h * 0.08, 2); }
      else if (n % 5 === 1) for (let i = 0; i < 4; i++) flat(new THREE.PlaneGeometry(w * 0.13, h * (0.3 + 0.16 * ((i * 2 + n) % 4))), i % 2 ? b : c, -w * 0.3 + i * w * 0.2, -h * 0.06);
      else if (n % 5 === 2) flat(new THREE.ShapeGeometry(new THREE.Shape([[-w / 2, -h / 2], [w * 0.3, -h / 2], [-w * 0.05, h / 2], [-w / 2, h / 2]].map((p) => new THREE.Vector2(...p)))), b, 0, 0);
      else if (n % 5 === 3) { flat(new THREE.PlaneGeometry(w, h * 0.3), b, 0, -h * 0.35); flat(new THREE.CircleGeometry(h * 0.22, 24), c, 0, h * 0.12); }
      else for (let i = 0; i < 3; i++) flat(new THREE.PlaneGeometry(w * (0.72 - i * 0.16), h * 0.13), i ? c : b, -w * 0.08 * i, h * (0.24 - i * 0.24));
    });
    for (let i = 0; i < 2; i++) stroke([[x - w * 0.3, y + h * (0.12 + i * 0.07), f + 0.02], [x + w * (0.1 + i * 0.12), y + h * (0.12 + i * 0.07), f + 0.02]], 0.5);
  }
  function timesSquare(x, z) { // One Times Square under its stack of screens, a lit canyon on either side, and the red steps
    at(x, z, 0, 0, 1.15); block(x, z + 0.6, 4.9, 6.2); const o = { bay: 0.3, floor: 0.25, each: 1, ww: 0.13, wh: 0.14 };
    slab([[-0.62, 0.8], [0.62, 0.8], [0.85, -1], [-0.85, -1]], 6.1, '#f3eee2'); slab([[-0.7, 0.87], [0.7, 0.87], [0.93, -1.05], [-0.93, -1.05]], 0.14, '#fffaf0', 6.1);
    for (const [y, h] of [[0.62, 0.62], [1.3, 1.02], [2.38, 0.7], [3.14, 1.12], [4.32, 0.62], [5, 0.98]]) screenAd(0, y, 0.86, 1.18, h);
    pane(0, 0.28, 0.82, 0.9, 0.44, 0, '#ffd98a', true); for (let i = -2; i <= 2; i++) stroke([[i * 0.18, 0.05, 0.84], [i * 0.18, 0.5, 0.84]], 0.45);
    box('#c9cdcc', 0, 6.24, -0.1, 0.5, 0.2, 0.5); box('#aab2b5', 0, 6.44, -0.1, 0.05, 1.5, 0.05); glowing(2, () => add(new THREE.IcosahedronGeometry(0.2, 1), '#fff3c4', 0, 7.7, -0.1)); for (const r of [0.12, 0.2]) ring(0, 7.7 + (r < 0.15 ? 0.14 : 0), -0.1, r, 0.5, 16); // the New Year's Eve ball
    mass('#f1e2c8', -1.5, 0, -0.5, 1.3, 3.9, 1.9, o); mass('#e8d3b4', -1.55, 3.9, -0.6, 0.95, 1, 1.5, o); mass('#efe9dd', 1.5, 0, -0.6, 1.3, 4.7, 1.9, o); mass('#e0dccf', 1.5, 4.7, -0.7, 0.9, 0.6, 1.4, o);
    screenAd(-1.5, 0.75, 0.52, 1.14, 0.8); screenAd(-1.5, 1.68, 0.52, 1.14, 1.35); screenAd(-1.7, 3.16, 0.52, 0.66, 0.6); screenAd(1.5, 0.75, 0.42, 1.14, 1.3); screenAd(1.5, 2.2, 0.42, 1.14, 0.72); screenAd(1.32, 3.06, 0.42, 0.76, 1.3);
    for (const s of [-1, 1]) { box(s < 0 ? '#e2574c' : '#2f86c1', s * 1.5, 0.52, 0.62, 1.24, 0.1, 0.5); for (let i = 0; i < 3; i++) pane(s * 1.5 - 0.36 + i * 0.36, 0.27, s < 0 ? 0.465 : 0.365, 0.28, 0.42, 0, '#ffd98a', true); }
    for (let i = 0; i < 8; i++) { glowing(2, () => box('#d63a33', 0, 0, 2.75 - i * 0.15, 1.7, 0.09 + i * 0.09, 0.15)); stroke([[-0.85, 0.09 + i * 0.09, 2.83 - i * 0.15], [0.85, 0.09 + i * 0.09, 2.83 - i * 0.15]], 0.5); } // the red steps
    for (const s of [-1, 1]) { stroke([[s * 0.87, 0.3, 2.85], [s * 0.87, 1.02, 1.62]], 0.7); for (let i = 0; i < 4; i++) stroke([[s * 0.87, i * 0.24, 2.85 - i * 0.41], [s * 0.87, 0.3 + i * 0.24, 2.85 - i * 0.41]], 0.45); }
    for (const [u, k, c] of [[-0.5, 1, '#2f6b8c'], [0.15, 3, '#e8a93b'], [0.52, 2, '#4f8f8b'], [-0.2, 5, '#7a4a63'], [0.35, 6, '#33383c']]) { const y = 0.09 + k * 0.09, q = 2.75 - k * 0.15; add(new THREE.CylinderGeometry(0.035, 0.06, 0.16, 10), c, u, y + 0.08, q); add(new THREE.IcosahedronGeometry(0.045, 1), '#e8b898', u, y + 0.2, q); } // people sitting on them
  }

  function flatiron(x, z) { // the narrow prow looks at you
    at(x, z); block(x, z - 0.4, 3.2, 4.2);
    const P = [[-0.32, 2], [0.32, 2], [1.75, -2], [-1.75, -2]], c = '#ffe9c4', trim = '#fff5df', H = 6.6;
    slab(grown(P, 1.02), 1.3, '#f6dcb4'); slab(grown(P, 1.06), 0.12, trim, 1.3); slab(P, H - 2.6, c, 1.42); slab(grown(P, 1.05), 0.1, trim, H - 1.18); slab(P, 0.9, c, H - 1.08);
    slab(grown(P, 1.07), 0.09, trim, H - 0.18); slab(grown(P, 1.16), 0.13, trim, H - 0.09); slab(grown(P, 1.09), 0.12, '#f0d6ae', H + 0.04); // the heavy cornice
    const side = (s, y, h, o, k = 1) => { const a = [s * 0.32 * k, 2 * k], b = [s * 1.75 * k, -2 * k], dx = b[0] - a[0], dz = b[1] - a[1], L = hypot(dx, dz), n = [-dz * s / L * 1, dx * s / L]; wall((a[0] + b[0]) / 2, y, (a[1] + b[1]) / 2, L * 0.95, h, atan2(n[0], n[1]), o); };
    const o = { bay: 0.3, floor: 0.27, each: 1, ww: 0.13, wh: 0.17, lines: true, piers: false };
    for (const s of [-1, 1]) { side(s, 0.1, 1.2, { ...o, floor: 0.4, wh: 0.27, ww: 0.17, piers: true }, 1.02); side(s, 1.5, H - 2.7, o); side(s, H - 1.02, 0.8, { ...o, floor: 0.4, wh: 0.26, piers: true }); }
    for (let y = 1.62; y < H - 0.3; y += 0.27) { pane(0, y, 2.02, 0.17, 0.17); for (const s of [-1, 1]) pane(s * 0.21, y, 2.02, 0.08, 0.17); if (rnd() < 0.8) stroke([[-0.31, y - 0.12, 2.01], [0.31, y - 0.12, 2.01]], 0.4); }
    for (let y = 0.24; y < 1.3; y += 0.13) stroke([[-0.33, y, 2.05], [0.33, y, 2.05]], 0.4); pane(0, 0.45, 2.06, 0.3, 0.66, 0, '#6b5636', true);
    for (let i = -3; i <= 3; i++) stroke([[i * 0.105, H - 0.18, 2.16], [i * 0.115, H - 0.04, 2.3]], 0.5);
  }

  function oneWorldTrade(x, z) { // a square that turns by 45 degrees on its way up
    at(x, z); block(x, z, 2.2, 2.2); const a = 1.05, y0 = 1.5, y1 = 13, b = [[-a, a], [a, a], [a, -a], [-a, -a]], t = [[0, a], [a, 0], [0, -a], [-a, 0]].map(([p, q]) => [p * 1.0, q * 1.0]);
    box('#dfe8ec', 0, 0, 0, 2.1, y0, 2.1); for (let i = 0; i < 15; i++) for (const s of [0, 1]) stroke([[-0.98 + i * 0.14, 0.05 + s * 0.75, 1.06], [-0.98 + i * 0.14, 0.7 + s * 0.75, 1.06]], 0.45);
    const L = ([p, q], y) => [p, y, q];
    for (let i = 0; i < 4; i++) { const n = (i + 1) % 4; // t[i] sits above the middle of the edge from b[i] to b[n]
      faces([[L(b[i], y0), L(b[n], y0), L(t[i], y1)]], i % 2 ? '#b9ced8' : '#d3e2e9'); faces([[L(b[n], y0), L(t[n], y1), L(t[i], y1)]], '#c3d6df');
      for (let k = 1; k < 26; k++) { const u = k / 26, y = y0 + (y1 - y0) * u, mixp = (p, q) => [p[0] + (q[0] - p[0]) * u, p[1] + (q[1] - p[1]) * u]; const c = mixp(b[i], t[i]), d = mixp(b[n], t[i]), e = mixp(b[n], t[n]); stroke([L(c, y), L(d, y)].map(([p, h, q]) => [p * 1.006, h, q * 1.006]), 0.35); stroke([L(d, y), L(e, y)].map(([p, h, q]) => [p * 1.006, h, q * 1.006]), 0.35); } }
    slab(t, 0.3, '#dfe8ec', y1); ring(0, y1 + 0.45, 0, 0.6, 0.9, 30); ring(0, y1 + 0.58, 0, 0.6, 0.6, 30); cyl('#dfe8ec', 0, y1 + 0.3, 0, 0.58, 0.5, 0.26, 24);
    for (const [y, r, h] of [[y1 + 0.5, 0.07, 1.5], [y1 + 2, 0.045, 1.3], [y1 + 3.3, 0.02, 0.8]]) { box('#b7c1c5', 0, y, 0, r * 2, h, r * 2); ring(0, y + h, 0, r * 2.2, 0.5, 10); } for (const s of [-1, 1]) stroke([[s * 0.5, y1 + 0.5, 0], [0, y1 + 1.8, 0]], 0.45);
  }

  function launchPad(x, z) { // a round pad at the water's edge, with a red gantry beside the rocket
    at(x, z); block(x, z, 7, 5.6); cyl('#e4e1d8', 0, 0, 0, 2.9, 3.05, 0.14, 48); for (const [r, w] of [[3.05, 0.8], [2.9, 0.9], [2.45, 0.5], [2.36, 0.5]]) ring(0, r > 3 ? 0.02 : 0.15, 0, r, w, 56);
    for (let i = 0; i < 24; i++) { const a = i / 24 * PI * 2; stroke([[cos(a) * 2.45, 0.15, sin(a) * 2.45], [cos(a + 0.1) * 2.88, 0.15, sin(a + 0.1) * 2.88]], 0.6); }
    const X = 2.75, Z = -1.1, H = 7.4, s = 0.42, red = '#d8564a'; for (const a of [-s, s]) for (const b of [-s, s]) box(red, X + a, 0, Z + b, 0.09, H, 0.09);
    for (let i = 0; i < 9; i++) { const y = i * H / 9, t = y + H / 9; for (const b of [-s, s]) { stroke([[X - s, y, Z + b], [X + s, t, Z + b]], 0.7); stroke([[X + s, y, Z + b], [X - s, t, Z + b]], 0.7); stroke([[X - s, t, Z + b], [X + s, t, Z + b]], 0.7); } for (const a of [-s, s]) { stroke([[X + a, y, Z - s], [X + a, t, Z + s]], 0.55); stroke([[X + a, t, Z - s], [X + a, t, Z + s]], 0.6); } }
    box(red, X, H, Z, 1.15, 0.12, 1.15); box('#aab2b5', X, H, Z, 0.05, 1.1, 0.05); glowing(2, () => add(new THREE.IcosahedronGeometry(0.1, 1), '#ff6a55', X, H + 1.15, Z)); // the lamp on top
    box(red, X - 1.05, 2.95, Z + 0.2, 1.3, 0.1, 0.4); for (let i = 0; i < 5; i++) stroke([[X - 1.65 + i * 0.28, 3.05, Z + 0.4], [X - 1.65 + i * 0.28, 3.35, Z + 0.4]], 0.45); stroke([[X - 1.65, 3.35, Z + 0.4], [X - 0.4, 3.35, Z + 0.4]], 0.6);
  }

  function cnTower(x, z) { // three tapering legs around a hexagonal core
    at(x, z); block(x, z, 3.6, 3.6); const grey = '#e9e2d3', Y = 10.6, R = (y) => 0.3 + 1.15 * (1 - y / Y) ** 2.1, glass = '#4c6c86', white = '#fdfcf8', ledge = '#e3e6e6', red = '#d9382c';
    crisp(new THREE.CylinderGeometry(0.27, 0.42, Y, 6, 1), grey, 0, Y / 2, 0);
    for (let i = 0; i < 3; i++) {
      const a = PI / 2 + 0.35 + i * PI * 2 / 3, out = Array.from({ length: 19 }, (_, j) => new THREE.Vector2(R(j / 18 * Y), j / 18 * Y)), leg = new THREE.Shape([new THREE.Vector2(0, 0), ...out, new THREE.Vector2(0, Y)]);
      crisp(new THREE.ExtrudeGeometry(leg, { depth: 0.3, bevelEnabled: false }).translate(0, 0, -0.15).rotateY(-a), grey);
      const on = (y, k, s, o = 0) => { const r = 0.2 + (R(y) - 0.2) * k + o; return [cos(a) * r - sin(a) * s, y, sin(a) * r + cos(a) * s]; };
      for (const s of [-0.16, 0.16]) for (const k of [0.45, 0.72]) stroke(Array.from({ length: 15 }, (_, j) => on(0.05 + j / 14 * (Y - 0.4), k, s)), 0.4);
      for (let j = 1; j < 34; j++) { const y = j * 0.31; stroke([on(y, 1, -0.15, 0.01), on(y, 1, 0.15, 0.01)], 0.4); if (j % 3 === 0) for (const s of [-0.16, 0.16]) stroke([on(y, 0.35, s), on(y, 0.98, s)], 0.28); } // the lifts of the concrete pour
    }
    for (const q of [0.12, 2.1]) for (let i = 0; i < 32; i++) { const y = 0.7 + i * 0.31, r = 0.43 - 0.16 * y / Y; glowing(i % 4 === 1 ? 2 : 1, () => box(i % 4 === 1 ? red : '#6f9dbb', cos(q) * r, y, sin(q) * r, 0.1, 0.28, 0.1, -q)); } // glass lift shafts, lit at night
    const turn = (pts, c) => add(new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(...p)), 56), c), bands = (list) => { for (const [r, y, w = 0.7] of list) ring(0, y, 0, r + 0.008, w, 56); };
    // the main pod: ribs that flare out of the shaft, the fat white collar, then glass decks between thin ledges
    turn([[0.3, 10.1], [0.5, 10.32], [0.92, 10.5]], '#cbc4b6'); for (let i = 0; i < 24; i++) { const a = i / 24 * PI * 2; stroke([[cos(a) * 0.31, 10.12, sin(a) * 0.31], [cos(a) * 0.51, 10.32, sin(a) * 0.51], [cos(a) * 0.92, 10.49, sin(a) * 0.92]], 0.4); }
    turn([[0.9, 10.48], [1.18, 10.53], [1.34, 10.66], [1.38, 10.8], [1.33, 10.93], [1.18, 11.02], [1.1, 11.03]], white);
    glowing(1, () => { turn([[1.2, 11.03], [1.25, 11.2]], glass); turn([[1.29, 11.27], [1.3, 11.44]], glass); turn([[1.22, 11.52], [1.22, 11.7]], glass); turn([[0.8, 11.92], [0.78, 12.06]], glass); });
    for (const [r, y] of [[1.36, 11.2], [1.38, 11.44], [1.28, 11.7]]) turn([[r - 0.2, y], [r, y], [r + 0.01, y + 0.04], [r, y + 0.08], [r - 0.2, y + 0.08]], ledge);
    turn([[1.12, 11.78], [1.12, 11.86]], red); turn([[1.12, 11.86], [1.02, 11.9], [0.78, 11.92]], ledge); turn([[0.86, 12.06], [0.84, 12.12], [0.6, 12.2], [0.3, 12.3]], ledge);
    bands([[0.92, 10.49], [1.18, 10.53, 0.5], [1.38, 10.8, 0.6], [1.18, 11.02, 0.5], [1.36, 11.2], [1.37, 11.28], [1.38, 11.44], [1.39, 11.52], [1.28, 11.7], [1.28, 11.78], [1.12, 11.86], [0.86, 12.06], [0.84, 12.12, 0.5]]);
    for (let i = 0; i < 60; i++) { const a = i / 60 * PI * 2, c = cos(a), t = sin(a); for (const [r, y, h] of [[1.22, 11.04, 0.16], [1.3, 11.28, 0.16], [1.225, 11.53, 0.16], [0.8, 11.93, 0.12]]) stroke([[c * r, y, t * r], [c * r, y + h, t * r]], 0.35); if (i % 2) stroke([[c * 1.38, 11.52, t * 1.38], [c * 1.38, 11.61, t * 1.38]], 0.35); } ring(0, 11.61, 0, 1.38, 0.45, 56); // the rail of the outdoor walk
    for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2 + 0.3; box('#cfd3d2', cos(a) * 0.42, 12.26, sin(a) * 0.42, 0.17, 0.3, 0.14, -a); }
    crisp(new THREE.CylinderGeometry(0.18, 0.26, 2.2, 6, 1), grey, 0, 13.2, 0); for (let i = 1; i < 9; i++) ring(0, 12.4 + i * 0.22, 0, 0.255 - i * 0.008, 0.3, 6); for (let i = 0; i < 7; i++) stroke([[0.22, 12.8 + i * 0.12, 0.1], [0.32, 12.86 + i * 0.12, 0.14]], 0.4); stroke([[0.31, 12.7, 0.14], [0.31, 13.7, 0.14]], 0.5);
    turn([[0.17, 14.16], [0.34, 14.32], [0.38, 14.4]], '#d5d0c4'); glowing(1, () => turn([[0.38, 14.4], [0.4, 14.52]], glass)); turn([[0.42, 14.52], [0.42, 14.58], [0.34, 14.68], [0.16, 14.8]], white); bands([[0.17, 14.16, 0.5], [0.38, 14.4], [0.42, 14.52], [0.42, 14.58, 0.5], [0.34, 14.68, 0.4]]); // the SkyPod
    for (let i = 0; i < 24; i++) { const a = i / 24 * PI * 2; stroke([[cos(a) * 0.39, 14.41, sin(a) * 0.39], [cos(a) * 0.41, 14.52, sin(a) * 0.41]], 0.35); stroke([[cos(a) * 0.41, 14.59, sin(a) * 0.41], [cos(a) * 0.17, 14.8, sin(a) * 0.17]], 0.28); }
    // the mast: white sleeves, each narrower than the last, banded in red where they meet
    [[14.8, 0.15, 1.05], [15.85, 0.115, 0.62], [16.47, 0.068, 0.8], [17.27, 0.062, 0.6]].forEach(([y, r, h], i) => { cyl(i === 3 ? '#e2573c' : white, 0, y, 0, r * 0.94, r, h, 14); cyl(red, 0, y + 0.03, 0, r + 0.012, r + 0.012, 0.08, 14); ring(0, y, 0, r + 0.02, 0.9, 14); for (let k = 1; k < h * 8; k++) ring(0, y + k * 0.125, 0, r, 0.26, 14); for (const s of [-1, 1]) stroke([[s * r, y, 0.02], [s * r * 0.94, y + h, 0.02]], 0.8); });
    stroke([[0, 17.87, 0], [0, 18.1, 0]], 0.9);
    // the glass entrance hall at its feet
    cyl('#efe9dc', 0, 0, 0, 1.72, 1.78, 0.12, 40); cyl('#dfeaf0', 0, 0.12, 0, 1.5, 1.5, 0.4, 40); cyl('#ffffff', 0, 0.52, 0, 1.62, 1.62, 0.09, 40); for (let i = 0; i < 26; i++) { const a = (i + 0.5) / 26 * PI, c = cos(a), t = sin(a); pane(c * 1.51, 0.32, t * 1.51, 0.16, 0.34, PI / 2 - a, i % 5 === 2 ? '#ffd98a' : '#7fb0c8'); } for (const [r, y] of [[1.78, 0.02], [1.72, 0.12], [1.62, 0.52], [1.62, 0.61]]) ring(0, y, 0, r + 0.01, 0.7, 48);
    person(-0.7, 2.1, '#d8574a'); person(0.5, 2.25, '#2f6fb0'); person(0.75, 2.2, '#e2a13b');
  }

  function cityHall(x, z) { // two curved towers of different heights, cupped around a saucer-shaped council chamber
    at(x, z); block(x, z, 8, 6.4); const stone = '#f2ede1', podium = 0.95, roof = '#6d7376';
    // the podium: dark glass set back behind thin columns, under a long white slab
    box('#8fa3ad', 0, 0, 0.1, 7.1, podium - 0.14, 4.7); box('#fbf9f3', 0, podium - 0.14, 0.2, 7.7, 0.14, 5.3); box('#fbf9f3', 0, 0.44, 0.15, 7.3, 0.07, 4.96);
    for (let i = 0; i < 36; i++) { const u = -3.5 + (i + 0.5) * 0.1944; pane(u, 0.24, 2.46, 0.165, 0.38, 0, '#546c78', i % 5 < 2); pane(u, 0.66, 2.46, 0.165, 0.26, 0, '#6b8794', i % 4 === 1); } for (let i = 0; i < 13; i++) box('#ffffff', -3.6 + i * 0.6, 0, 2.7, 0.07, podium - 0.14, 0.07);
    box('#a9c48a', 0, podium, 0.1, 7.2, 0.03, 4.6); for (const u of [-2.9, -2.3, 2.4, 3]) box('#c9d8a0', u, podium + 0.03, 1.9, 0.4, 0.04, 0.6); // the garden on its roof
    { const N = 16, p = Array.from({ length: N + 1 }, (_, i) => { const t = i / N; return [3.55 + sin(t * PI) * 0.75, podium * (1 - t) ** 1.2, 1.9 + t * 1.9]; }); for (let i = 0; i < N; i++) { const [a, b] = [p[i], p[i + 1]], q = [a[0] + 0.55, a[1], a[2]], s = [b[0] + 0.55, b[1], b[2]]; faces([[a, b, s], [a, s, q]], '#fbf9f3'); faces([[a, [a[0], 0, a[2]], [b[0], 0, b[2]]], [a, [b[0], 0, b[2]], b]], '#d9d3c6'); } stroke(p.map(([a, b, c]) => [a, b + 0.14, c]), 0.8); stroke(p.map(([a, b, c]) => [a + 0.55, b + 0.14, c]), 0.8); } // the ramp that sweeps up from the square
    for (const [s, H, sweep] of [[-1, 6.4, 0.86], [1, 8.2, 0.9]]) {
      const N = 18, F = H > 7 ? 27 : 20, R = 2.6, ang = (i) => (s < 0 ? PI + 0.38 : -0.38) + (sweep - 2 * sweep * i / N) * s, thick = (i) => 0.2 + 0.42 * sin(i / N * PI), p = (i, r) => [cos(ang(i)) * r - s * 0.1, sin(ang(i)) * r];
      const inner = Array.from({ length: N + 1 }, (_, i) => p(i, R)), outer = Array.from({ length: N + 1 }, (_, i) => p(i, R + thick(i))), all = [...inner, ...[...outer].reverse()]; slab(all, H, stone, podium); slab(all, 0.12, roof, podium + H);
      const mid = Array.from({ length: N - 5 }, (_, i) => p(i + 3, R + 0.1)), rim = Array.from({ length: N - 5 }, (_, i) => p(i + 3, R + thick(i + 3) - 0.1)).reverse(); slab([...mid, ...rim], 0.2, '#8b9295', podium + H + 0.12);
      for (let i = 0; i < N; i++) { // glass on the inside of the curve, between white floors
        const [a, b] = [inner[i], inner[i + 1]], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], L = hypot(b[0] - a[0], b[1] - a[1]), h = i + 0.5, cx = cos(ang(h)), sz = sin(ang(h)), ry = atan2(-cx, -sz);
        for (let j = 0; j < F; j++) { const y = podium + 0.06 + (j + 0.5) * (H - 0.2) / F, f = (H - 0.2) / F, dark = F > 20 ? j === 9 || j === 18 : j === 9; pane(m[0] - cx * 0.014, y + f * 0.1, m[1] - sz * 0.014, L * 0.94, f * 0.62, ry, dark ? '#3c4a52' : ['#5f8596', '#739bab', '#557988'][(i * 3 + j * 5 + i * j) % 3], !dark && (i * 7 + j * 3 + i * j) % 5 < 2); }
        stroke([[a[0] - cos(ang(i)) * 0.02, podium, a[1] - sin(ang(i)) * 0.02], [a[0] - cos(ang(i)) * 0.02, podium + H, a[1] - sin(ang(i)) * 0.02]], 0.4);
      }
      for (let i = 0; i <= N * 3; i++) { const k = i / 3, q = p(k, R + thick(k) + 0.015); stroke([[q[0], podium, q[1]], [q[0], podium + H, q[1]]], i % 3 ? 0.28 : 0.5); } // ribbed concrete on the outside, in three great lifts
      for (const t of [1 / 3, 2 / 3]) for (const o of [0, 0.05]) stroke(outer.map(([a, b], i) => [a + cos(ang(i)) * 0.02, podium + H * t + o, b + sin(ang(i)) * 0.02]), 0.6);
      for (let j = 1; j < F; j++) stroke(inner.map(([a, b], i) => [a - cos(ang(i)) * 0.02, podium + j * H / F, b - sin(ang(i)) * 0.02]), 0.3);
      for (const q of [0, N]) { const a = p(q, R), b = p(q, R + thick(q)); for (const u of [0.25, 0.5, 0.75]) stroke([[a[0] + (b[0] - a[0]) * u, podium, a[1] + (b[1] - a[1]) * u + 0.02], [a[0] + (b[0] - a[0]) * u, podium + H, a[1] + (b[1] - a[1]) * u + 0.02]], 0.4); }
    }
    const turn = (pts, c) => add(new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(...p)), 56), c, 0, podium, 0.35);
    turn([[0.42, 0], [0.34, 0.28], [0.85, 0.46], [1.5, 0.66]], '#e2ddd0'); turn([[1.5, 0.66], [1.56, 0.7], [1.52, 0.74]], '#ffffff'); glowing(1, () => turn([[1.38, 0.74], [1.38, 0.92]], '#5d7f90')); turn([[1.38, 0.92], [1.62, 0.92], [1.63, 0.97], [1.5, 1.05], [1.1, 1.23], [0.55, 1.35], [0, 1.39]], '#ffffff');
    for (const [r, y, w] of [[1.5, 0.66, 0.6], [1.57, 0.7, 0.8], [1.63, 0.93, 0.9], [1.63, 0.98, 0.5], [1.1, 1.24, 0.3], [0.55, 1.36, 0.3]]) ring(0, podium + y, 0.35, r, w, 56);
    for (let i = 0; i < 23; i++) { const a = i / 23 * PI * 2; for (const o of [-0.09, 0.09]) stroke([[cos(a) * 1.45, podium + 0.74, 0.35 + sin(a) * 1.45], [cos(a + o) * 1.52, podium + 0.92, 0.35 + sin(a + o) * 1.52]], 0.8); } // the dome stands on twenty-three pairs of props
    for (let i = 0; i < 28; i++) { const a = i / 28 * PI * 2, c = cos(a), t = sin(a); stroke([[c * 1.6, podium + 0.99, 0.35 + t * 1.6], [c * 1.1, podium + 1.24, 0.35 + t * 1.1], [c * 0.55, podium + 1.36, 0.35 + t * 0.55]], 0.28); stroke([[c * 1.48, podium + 0.65, 0.35 + t * 1.48], [c * 0.36, podium + 0.29, 0.35 + t * 0.36]], 0.32); }
  }
  function nathanPhillipsSquare(x, z) { // the pool that mirrors the sign, and the arches over it
    at(x, z); block(x, z, 11.2, 3.4); box('#eceae4', 0, 0, 0, 10.9, 0.07, 1.9); glowing(0, () => box('#a9dbe6', 0, 0.02, 0, 10.6, 0.07, 1.6));
    for (const u of [-3.6, 0, 3.6]) { // three concrete arches, slimmer at the crown, with a row of lamps along each
      const arc = (a, b) => Array.from({ length: 29 }, (_, i) => { const t = PI * i / 28; return new THREE.Vector2(-cos(t) * a, sin(t) * b); });
      crisp(new THREE.ExtrudeGeometry(new THREE.Shape([...arc(1.85, 2.86), ...arc(1.6, 2.72).reverse()]), { depth: 0.22, bevelEnabled: false }), '#fbf9f3', u, 0.03, -1.5);
      for (let i = 1; i < 14; i++) { const t = PI * i / 14; glowing(2, () => add(new THREE.CircleGeometry(0.035, 10), '#ffe2a0', u - cos(t) * 1.725, 0.03 + sin(t) * 2.79, -1.27)); }
    }
    add(new THREE.CylinderGeometry(0.62, 0.62, 0.3, 32).rotateX(PI / 2), '#ffffff', -5.1, 0.95, -1.05); // the medicine wheel at one end of the letters, a maple leaf at the other
    [['#f0c33c', 0], ['#d8412f', 1], ['#33383c', 2], ['#fbfaf6', 3]].forEach(([c, i]) => glowing(2, () => add(new THREE.CircleGeometry(0.52, 12, i * PI / 2, PI / 2), c, -5.1, 0.95, -0.89))); 
    const leaf = [[0, 1], [0.2, 0.62], [0.42, 0.74], [0.34, 0.2], [0.6, 0.46], [0.68, 0.3], [0.98, 0.34], [0.86, 0.06], [0.98, -0.04], [0.5, -0.42], [0.56, -0.6], [0.06, -0.52], [0.06, -1], [0, -1]], all = [...leaf, ...leaf.slice(1, -1).reverse().map(([a, b]) => [-a, b])];
    glowing(2, () => crisp(new THREE.ExtrudeGeometry(new THREE.Shape(all.map(([a, b]) => new THREE.Vector2(a * 0.78, b * 0.78))), { depth: 0.26, bevelEnabled: false }), '#e0466a', 5.1, 0.92, -1.2));
  }

  function royThomsonHall(x, z) { // a skirt of mirrored diamonds hung from a pale concrete rim, over terraces
    at(x, z); block(x, z, 6, 6); const con = '#f0ebdf', sky = ['#8fb0c8', '#b7d0de', '#dcebf2', '#f8fcfd', '#a5c2d4', '#7898b2'], Y0 = 0.86, Y1 = 3.05, r = (t) => 1.72 + 0.93 * (1 - t) ** 1.35;
    cyl(con, 0, 0, 0, 2.86, 2.9, 0.12, 56); cyl('#6f8794', 0, 0.12, 0, 2.62, 2.62, 0.3, 56); cyl(con, 0, 0.42, 0, 2.92, 2.92, 0.13, 56); cyl('#7d97a5', 0, 0.55, 0, 2.6, 2.6, 0.22, 56); cyl(con, 0, 0.77, 0, 2.76, 2.76, 0.09, 56);
    for (const [q, y, w] of [[2.9, 0.02, 0.8], [2.86, 0.12, 0.6], [2.92, 0.42, 0.8], [2.92, 0.55, 0.8], [2.76, 0.77, 0.7], [2.76, 0.86, 0.7]]) ring(0, y, 0, q + 0.01, w, 64);
    for (let i = 0; i < 44; i++) { const a = (i + 0.5) / 44 * PI, c = cos(a), t = sin(a); pane(c * 2.63, 0.27, t * 2.63, 0.16, 0.24, PI / 2 - a, '#56707d', i % 4 < 2); pane(c * 2.61, 0.66, t * 2.61, 0.16, 0.17, PI / 2 - a, '#6b8794', i % 5 === 1); if (i % 4 === 0) stroke([[c * 2.88, 0.13, t * 2.88], [c * 2.88, 0.42, t * 2.88]], 1); if (i % 2) stroke([[c * 2.9, 0.55, t * 2.9], [c * 2.9, 0.68, t * 2.9]], 0.35); } ring(0, 0.68, 0, 2.9, 0.5, 64);
    add(new THREE.LatheGeometry(Array.from({ length: 9 }, (_, i) => new THREE.Vector2(r(i / 8) - 0.02, Y0 + (Y1 - Y0) * i / 8)), 48), '#a9c1d0');
    const n = 38, rows = 10, p = (i, j) => { const a = (i + (j % 2) / 2) / n * PI * 2, t = j / rows, q = r(t); return [cos(a) * q, Y0 + (Y1 - Y0) * t, sin(a) * q]; };
    for (let j = 0; j < rows; j++) for (let i = -2; i < n / 2 + 2; i++) { // each pane stands between the rows below and above it
      const o = j % 2, A = p(i, j), B = j ? p(i + o - 1, j - 1 + 2) : p(i - 1 + 0, 1), C = p(i + o, j + 1), D = j + 2 <= rows ? p(i, j + 2) : null, L = p(i + o - 1, j + 1), a = (i + o / 2) / n * PI * 2, k = sky[(floor((cos(a * 2.3 + 1) + 1) * 2.4) + (i * 5 + j * 3) % 3) % 6];
      glowing((i * 5 + j * 7 + i * j) % 7 === 0 ? 1 : 0, () => faces(D ? [[A, L, C], [L, D, C]] : [[A, L, C]], k)); if (!j) faces([[A, C, p(i + 1, 0)]], sky[1]);
    }
    cyl(con, 0, Y1, 0, 1.76, 1.76, 0.07, 48); cyl(con, 0, Y1 + 0.07, 0, 1.5, 1.6, 0.24, 48); cyl('#d9d3c6', 0, Y1 + 0.31, 0, 1.38, 1.44, 0.06, 48); for (const [q, y, w] of [[1.77, Y1, 0.9], [1.77, Y1 + 0.07, 0.6], [1.61, Y1 + 0.08, 0.5], [1.51, Y1 + 0.31, 0.7]]) ring(0, y, 0, q, w, 56); box('#c9c4b8', 0.3, Y1 + 0.37, -0.2, 0.7, 0.16, 0.5);
    // doors under a glass canopy, and the sunken pool beside them
    for (let i = 0; i < 4; i++) pane(-0.42 + i * 0.28, 0.27, 2.68, 0.24, 0.32, 0, '#ffd98a', true); box('#dbe8ee', 0, 0.44, 3.05, 1.5, 0.05, 0.5); for (const s of [-1, 1]) box('#7f8b90', s * 0.68, 0, 3.25, 0.05, 0.44, 0.05); person(0.3, 3.5, '#33383c'); person(0.6, 3.45, '#b9434e');
  }
  function rogersCentre(x, z) { // a ring of concrete under four roof panels: one fixed, two that slide and one that turns
    at(x, z); block(x, z, 8.6, 8.6); const R = 4.05, W = 1.6, c = '#efe8da', white = '#fbfbf9', cool = '#e8eef1';
    add(new THREE.CylinderGeometry(R, R, W, 80, 1), c, 0, W / 2, 0); add(new THREE.CylinderGeometry(R + 0.05, R + 0.05, 0.14, 80, 1), white, 0, W + 0.07, 0); add(new THREE.CylinderGeometry(R + 0.06, R + 0.06, 0.07, 80, 1), white, 0, 1.1, 0);
    for (const [y, w] of [[0.02, 0.8], [0.24, 0.4], [1.07, 0.6], [1.14, 0.6], [1.36, 0.35], [W, 1], [W + 0.14, 0.9]]) ring(0, y, 0, R + 0.06, w, 80);
    const rim = (a, q = R) => [cos(a) * q, sin(a) * q];
    for (let i = 0; i < 52; i++) { const a = (i + 0.5) / 52 * PI, [u, v] = rim(a, R + 0.02), ry = PI / 2 - a; for (const y of [1.26, 1.47]) pane(u, y, v, 0.19, 0.11, ry, '#51606a', i % 6 === 2); const bay = i % 13; // two rows of slots around the concourse
      if (bay > 1 && bay < 11) { for (let k = 0; k < 3; k++) pane(u, 0.36 + k * 0.255, v, 0.215, 0.235, ry, ['#4f93c4', '#72b1d8', '#8fc6e2', '#3f82b6'][(i + k * 2) % 4], (i * 3 + k) % 4 < 2); } else pane(u, 0.3, v, 0.17, 0.4, ry, '#59656f'); if (i % 13 === 0 || i % 13 === 2 || i % 13 === 11) { const b = i / 52 * PI, [p, q] = rim(b, R + 0.05); box(white, p, 0, q, 0.12, W, 0.16, PI / 2 - b); } }
    // square stair towers between the great windows, the gates at their feet, and the big screens
    for (const a of [PI * 0.25, PI * 0.5, PI * 0.75]) { const ry = PI / 2 - a, [u, v] = rim(a, R + 0.02), on = (l, o) => [u + cos(ry) * l + sin(ry) * o, v - sin(ry) * l + cos(ry) * o]; box(c, u, 0, v, 1.02, W + 0.02, 0.62, ry); box(white, u, W, v, 1.1, 0.1, 0.7, ry); { const [p, q] = on(0, 0.42); box(white, p, 0.5, q, 1.14, 0.06, 0.36, ry); }
      for (let k = 0; k < 4; k++) { const [p, q] = on(-0.36 + k * 0.24, 0.32); pane(p, 0.27, q, 0.2, 0.42, ry, '#ffd98a', k % 2 > 0); } const [p, q] = on(0, 0.325); pane(p, 1.02, q, 0.86, 0.46, ry, '#1f5fae', true); { const [m, n] = on(-0.2, 0.335); pane(m, 1.02, n, 0.3, 0.3, ry, '#fdfcf8', true); const [f, g] = on(0.2, 0.335); pane(f, 1.09, g, 0.32, 0.06, ry, '#fdfcf8', true); pane(f, 0.96, g, 0.24, 0.06, ry, '#e2483c', true); } for (const y of [1.36, 1.46]) { const [m, n] = on(-0.51, 0.32), [f, g] = on(0.51, 0.32); stroke([[m, y, n], [f, y, g]], 0.35); } }
    // roof: arched vaults across the middle, a quarter dome at each end
    const y0 = W + 0.14, vault = (r, h, z0, z1, col) => { const pts = Array.from({ length: 41 }, (_, i) => { const t = PI - i / 40 * PI; return new THREE.Vector2(cos(t) * r, sin(t) * h); }); crisp(new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: z1 - z0, bevelEnabled: false }).translate(0, 0, z0), col, 0, y0, 0);
      for (let k = 1; k < 5; k++) { const q = z0 + (z1 - z0) * k / 5; stroke(pts.slice(1, -1).map((p) => [p.x * 1.003, y0 + p.y * 1.004, q]), 0.3); } for (let i = 2; i < 40; i += 2) { const t = i / 40 * PI, u = cos(t) * r * 1.003, v = y0 + sin(t) * h * 1.004; stroke([[u, v, z0], [u, v, z1]], 0.28); } };
    const cap = (r, h, zc, s) => { // panel seams run up to the crown and around it
      const g = new THREE.SphereGeometry(1, 48, 14, s > 0 ? PI : 0, PI, 0, PI / 2); add(g.scale(r, h, r), white, 0, y0, zc);
      const p = (a, e) => [cos(a) * cos(e) * r * 1.004, y0 + sin(e) * h * 1.004, zc + s * sin(a) * cos(e) * r * 1.004];
      for (let i = 1; i < 24; i++) stroke(Array.from({ length: 13 }, (_, j) => p(i / 24 * PI, j / 12 * PI / 2 * (i % 2 ? 0.72 : 0.97))), i % 4 ? 0.28 : 0.5); for (const e of [0.12, 0.3, 0.5, 0.72, 0.95, 1.18, 1.36]) stroke(Array.from({ length: 37 }, (_, j) => p(j / 36 * PI, e)), 0.3);
    };
    cap(3.35, 2.15, 0.62, 1); vault(3.62, 2.5, -0.35, 0.62, white); vault(3.85, 2.8, -1.4, -0.35, cool); cap(3.5, 2.45, -0.5, -1);
    const lip = (k, h, q, w) => stroke(Array.from({ length: 41 }, (_, i) => { const t = i / 40 * PI; return [cos(t) * k, y0 + sin(t) * h, q]; }), w); lip(3.62, 2.5, 0.63, 1.1); lip(3.4, 2.3, 0.63, 0.5); lip(3.85, 2.8, -0.34, 1); lip(3.7, 2.62, -0.34, 0.4);
    for (let i = 1; i < 40; i++) { const t = i / 40 * PI, k = i % 2; stroke([[cos(t) * (k ? 3.62 : 3.4), y0 + sin(t) * (k ? 2.5 : 2.3), 0.635], [cos(t + PI / 40) * (k ? 3.4 : 3.62), y0 + sin(t + PI / 40) * (k ? 2.3 : 2.5), 0.635]], 0.35); } // the truss at the open edge
    for (const s of [-1, 1]) box('#cfd4d4', s * 3.85, y0 - 0.02, -0.4, 0.4, 0.2, 2.2); person(-1.1, 5, '#1f5fae'); person(-0.8, 5.05, '#f4f2ec'); person(1.3, 4.95, '#1f5fae');
  }

  function panel(w, h, rise) { // a black board with a slanted top
    slabUp([[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h - rise]], 0.2, '#26262b', 0.12);
  }
  // small things that say how big a building is
  const bar = (c, a, b, t) => { const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), L = d.length(), g = new THREE.CylinderGeometry(t, t, L, 10).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); g.type = 'Cylinder'; A.addScaledVector(d, L / 2); add(g, c, A.x, A.y, A.z); };
  const bikes = (x, z, n, gap = 0.34) => { for (let i = 0; i < n; i++) { const u = x + i * gap, hoop = (a) => Array.from({ length: 13 }, (_, k) => { const t = k / 12 * PI * 2; return [u + a + cos(t) * 0.1, 0.13 + sin(t) * 0.1, z]; }); stroke(hoop(-0.13), 0.55); stroke(hoop(0.13), 0.55); stroke([[u - 0.13, 0.13, z], [u - 0.06, 0.3, z], [u + 0.09, 0.3, z], [u, 0.13, z], [u - 0.06, 0.3, z]], 0.55); stroke([[u + 0.13, 0.13, z], [u + 0.08, 0.36, z], [u + 0.14, 0.38, z]], 0.55); stroke([[u - 0.11, 0.34, z], [u - 0.02, 0.34, z]], 0.9); } };
  const person = (x, z, c, y = 0) => { add(new THREE.CylinderGeometry(0.045, 0.085, 0.36, 10), c, x, y + 0.18, z); add(new THREE.IcosahedronGeometry(0.065, 1), '#e8b898', x, y + 0.43, z); };
  const louvres = (x, y, z, w, h, d) => { box('#5d666d', x, y, z, w, h, d); box('#7b858c', x, y + h, z, w + 0.06, 0.05, d + 0.06); for (let i = 1, n = round(w / 0.14); i < n; i++) stroke([[x - w / 2 + i * w / n, y + 0.03, z + d / 2 + 0.01], [x - w / 2 + i * w / n, y + h - 0.02, z + d / 2 + 0.01]], 0.32); };
  // Engineering 5 and 7: every floor is a row of wide, shallow glass pyramids, dark below and pale above
  function pyramids(map, w, cols, rows, y0, rh, warm = 0, open = []) {
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      if (open.includes(j * 10 + i)) continue; const l = -w / 2 + i * w / cols, r = l + w / cols, b = y0 + j * rh + 0.035, t = b + rh - 0.07, m = [(l + r) / 2, b + (t - b) * 0.6, 0.13], q = [[l, b, 0], [r, b, 0], [r, t, 0], [l, t, 0]], lit = (i * 5 + j * 3 + i * j) % 11 < warm;
      glowing(lit ? 1 : 0, () => { for (let k = 0; k < 4; k++) faces([[map(q[k]), map(q[(k + 1) % 4]), map(m)]], ['#6fa9c4', '#c4e1ec', '#f4fafc', '#d9edf4'][k]); });
    }
    for (let j = 0; j <= rows; j++) stroke([map([-w / 2, y0 + j * rh, 0.02]), map([w / 2, y0 + j * rh, 0.02])], 0.7);
  }
  function glassWall(x, y, z, w, h, cols, rows, tones, lit = 2) { // clear glass with thin white bars
    const cw = w / cols, ch = h / rows; for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) pane(x - w / 2 + (i + 0.5) * cw, y + (j + 0.5) * ch, z, cw - 0.03, ch - 0.03, 0, tones[(i * 2 + j * 3) % tones.length], (i + j * 2) % 3 < lit);
    for (let i = 0; i <= cols; i++) stroke([[x - w / 2 + i * cw, y, z + 0.01], [x - w / 2 + i * cw, y + h, z + 0.01]], 0.45);
  }
  const clear = ['#8fd3e6', '#a9e0ee', '#74c2dc'];
  function engineering7(x, z) {
    at(x, z); const W = 6.8, D = 5, F = D / 2, g = 1.3, rows = 11, rh = 0.55, H = g + rows * rh; block(x, z, W, D + 2.6);
    box('#d6e8ee', 0, 0, 0, W, H, D); box('#f7fbfc', 0, H, 0, W + 0.12, 0.14, D + 0.12); louvres(-1.1, H + 0.14, -0.6, 4, 0.5, 2.6); louvres(2.2, H + 0.14, -0.7, 1.6, 0.75, 2); box('#8d979d', -2.2, H + 0.69, -0.6, 0.7, 0.2, 0.7); for (const u of [-0.6, 0.1]) cyl('#aab3b8', u, H + 0.69, -0.5, 0.13, 0.13, 0.26, 12);
    pyramids(([a, y, o]) => [a - 1.15, y, F + 0.02 + o], 4.4, 4, rows, g, rh, 1, [100, 62, 31]); pyramids(([a, y, o]) => [a + 2.75, y, F + 0.02 + o], 1.2, 1, rows, g, rh, 1, [20, 30, 60, 70, 80, 90]);
    pyramids(([a, y, o]) => [W / 2 + 0.02 + o, y, -a], D, 4, rows, g, rh, 1); pyramids(([a, y, o]) => [-W / 2 - 0.02 - o, y, a], D, 4, rows, g, rh, 1);
    // rooms cut through the pattern, with their ceiling lights
    for (const [u, j, w] of [[-2.8, 10, 1.05], [-0.6, 6, 0.9], [-1.7, 3, 1.05]]) { const y = g + j * rh; box('#f7fbfc', u, y + 0.03, F + 0.1, w, rh - 0.06, 0.1); for (let k = 0; k < 4; k++) pane(u - w / 2 + (k + 0.5) * w / 4, y + rh / 2, F + 0.16, w / 4 - 0.03, rh - 0.14, 0, '#ffe0a0', true); stroke([[u - w * 0.4, y + rh * 0.7, F + 0.17], [u + w * 0.3, y + rh * 0.62, F + 0.17]], 0.5); }
    for (const j of [2, 6, 8]) { const y = g + j * rh; box('#46535c', 2.75, y + 0.03, F + 0.1, 1.1, rh * 2 - 0.06, 0.1); for (let k = 0; k < 4; k++) for (let q = 0; q < 2; q++) pane(2.75 - 0.39 + k * 0.26, y + 0.29 + q * 0.51, F + 0.16, 0.22, 0.45, 0, q ? '#8fc4d8' : '#6ba6bf', (k + q) % 3 < 2); }
    // the atrium: a tall sheet of blue glass with lit landings behind it
    box('#e8f3f7', 1.6, g, F + 0.02, 1.12, H - g, 0.06); glassWall(1.6, g, F + 0.07, 1.06, H - g - 0.05, 5, 22, ['#59b9e2', '#7fcdec', '#46a8d6', '#8ed6f0'], 1); for (let k = 0; k < 5; k++) { pane(1.62, g + 0.62 + k * 1.15, F + 0.075, 0.66, 0.62, 0, '#ffe9b8', true); stroke([[1.08, g + 0.24 + k * 1.15, F + 0.085], [2.12, g + 0.24 + k * 1.15, F + 0.085]], 0.9); }
    glassWall(-1.15, 0.05, F + 0.03, 4.4, g - 0.1, 16, 3, clear, 2); glassWall(2.75, 0.05, F + 0.03, 1.2, g - 0.1, 4, 3, clear, 2); box('#f7fbfc', 0, g - 0.06, F + 0.05, W + 0.08, 0.1, 0.12);
    for (const u of [1.24, 1.6, 1.96]) { pane(u, 0.58, F + 0.07, 0.33, 1.06, 0, '#ffd98a', true); stroke([[u + 0.12, 0.5, F + 0.08], [u + 0.12, 0.72, F + 0.08]], 0.7); }
    // the long bicycle shelter in front, with tubes of light on its posts
    const P = F + 1.15; box('#565d61', -0.3, 1.18, P - 0.1, 6.2, 0.07, 0.95); for (let i = 0; i < 21; i++) stroke([[-3.3 + i * 0.3, 1.26, P - 0.56], [-3.3 + i * 0.3, 1.26, P + 0.37]], 0.4);
    for (let i = 0; i < 6; i++) { const u = -3.25 + i * 1.18; box('#565d61', u, 0, P + 0.3, 0.09, 1.18, 0.09); if (i < 4) glowing(2, () => box('#ffd58a', u + 0.12, 0.12, P + 0.3, 0.05, 0.86, 0.05)); } bikes(-2.85, P + 0.05, 9); person(1.35, P + 0.75, '#2f6fb0'); person(1.75, P + 0.6, '#d8574a');
    for (let i = 0; i < 2; i++) box('#e4e1d8', 1.6, 0, F + 0.62 - i * 0.18, 1.3, 0.05 + i * 0.05, 0.4);
  }
  function engineering5(x, z) {
    at(x, z); const W = 5, D = 5, F = D / 2, g = 1.5, rows = 8, rh = 0.555, H = g + rows * rh; block(x, z, W, D + 2.4);
    box('#d6e8ee', 0, 0, 0, W, H, D); box('#f7fbfc', 0, H, 0, W + 0.12, 0.14, D + 0.12); louvres(0.2, H + 0.14, -0.6, 4, 0.42, 2.6); box('#8d979d', 1.2, H + 0.61, -0.6, 0.9, 0.18, 0.9);
    pyramids(([a, y, o]) => [a, y, F + 0.02 + o], W, 4, rows, g, rh, 1, [21, 31, 41, 51]); pyramids(([a, y, o]) => [W / 2 + 0.02 + o, y, -a], D, 4, rows, g, rh, 1); pyramids(([a, y, o]) => [-W / 2 - 0.02 - o, y, a], D, 4, rows, g, rh, 1);
    // the great opening above the stairs: two storeys deep, with a column, railings and blue lights under its ceiling
    const u0 = -0.625, w = 1.1, y0 = g + 2 * rh, h = rh * 4; box('#f7fbfc', u0, y0, F + 0.02, w + 0.14, h, 0.36); box('#28323c', u0, y0 + 0.07, F + 0.03, w, h - 0.14, 0.38);
    for (let k = 0; k < 3; k++) { const y = y0 + 0.34 + k * 0.64; for (let i = 0; i < 5; i++) pane(u0 - w / 2 + 0.11 + i * 0.22, y, F + 0.225, 0.19, 0.42, 0, [['#ffcf7a', '#ffe0a0'], ['#8fcbe4', '#ffd98a'], ['#4d86e0', '#3f6fd8']][k][i % 2], true); stroke([[u0 - w / 2, y - 0.1, F + 0.24], [u0 + w / 2, y - 0.1, F + 0.24]], 0.6); stroke([[u0 - w / 2, y + 0.27, F + 0.24], [u0 + w / 2, y + 0.27, F + 0.24]], 0.9); } box('#e7e4dc', u0 + 0.26, y0 + 0.07, F + 0.2, 0.1, h - 0.14, 0.1);
    // clear glass at the bottom, with coloured rooms inside, pushed forward on the right
    glassWall(-1.6, 0.05, F + 0.04, 1.8, g - 0.1, 8, 3, clear, 2); box('#eef6f8', 0.95, 0.72, F + 0.2, 3.1, 0.92, 0.42); glassWall(0.95, 0.76, F + 0.42, 3.04, 0.84, 14, 2, ['#8fd3e6', '#ffd98a', '#a9e0ee', '#ff9f7b'], 3); glassWall(0.95, 0.05, F + 0.04, 3.1, 0.66, 12, 1, ['#ffd98a', '#8fd3e6', '#ffc56b'], 3); box('#f7fbfc', 0.95, 1.64, F + 0.2, 3.2, 0.08, 0.5);
    // the planted bank and the wide stairs
    const B = F + 1.25; faces([[[-0.1, 0.62, F + 0.44], [-0.1, 0.02, B], [2.5, 0.02, B]], [[-0.1, 0.62, F + 0.44], [2.5, 0.02, B], [2.5, 0.62, F + 0.44]]], '#9cc168'); faces([[[2.5, 0.62, F + 0.44], [2.5, 0.02, B], [2.5, 0.02, F + 0.44]]], '#86aa57'); for (let i = 0; i < 26; i++) { const t = rnd(), u = rnd() * 2.4, y = 0.62 - t * 0.6, q = F + 0.44 + t * 0.81; stroke([[u - 0.04, y + 0.11, q], [u, y, q], [u + 0.05, y + 0.12, q]], 0.6); }
    for (let i = 0; i < 9; i++) { box('#e4dfd4', -0.62, 0, F + 1.2 - i * 0.11, 0.9, 0.07 + i * 0.07, 0.11); } for (const s of [-1, 1]) slabUp([[0, 0], [0.09, 0], [0.09, 0.8], [0, 0.8]].map(([a, b]) => [a - 0.665 + s * 0.52, b]), 0.09, '#d5cfc2'); for (const s of [-1, 1]) stroke([[-0.62 + s * 0.46, 0.34, F + 1.24], [-0.62 + s * 0.46, 0.96, F + 0.3]], 0.8);
    person(-0.75, F + 1.5, '#3b4a63'); person(-0.45, F + 1.55, '#e2a13b'); bikes(-2.3, F + 0.7, 3);
  }
  function glassBridge(x0, x1, z, y) { // the glazed walkway that joins them, up on a concrete column
    const L = x1 - x0, n = round(L / 0.2); at((x0 + x1) / 2, z); box('#a9dbe4', 0, y, 0, L, 1.1, 1.3); box('#ffffff', 0, y + 1.1, 0, L, 0.12, 1.5); box('#dfe5e6', 0, y + 1.22, 0, L, 0.05, 1.2); box('#ffffff', 0, y - 0.2, 0, L, 0.2, 1.46);
    for (let i = 0; i < n; i++) { const u = -L / 2 + (i + 0.5) * L / n; pane(u, y + 0.36, 0.67, L / n - 0.03, 0.64, 0, ['#8fcfe0', '#b4e2ec', '#79bfd4'][i % 3], i % 3 < 2); pane(u, y + 0.88, 0.67, L / n - 0.03, 0.34, 0, i % 4 === 1 ? '#ffe9b8' : '#c9ebf2', i % 2 > 0); stroke([[u - L / n / 2, y, 0.68], [u - L / n / 2, y + 1.1, 0.68]], 0.5); } stroke([[-L / 2, y + 0.45, 0.69], [L / 2, y + 0.45, 0.69]], 0.6);
    for (let i = 1; i < 5; i++) stroke([[-L / 2 + i * L / 5, y - 0.19, 0.74], [-L / 2 + i * L / 5, y - 0.02, 0.74]], 0.4);
    cyl('#d9d2c6', 0, 0, 0, 0.24, 0.26, y - 0.2, 20); for (const v of [0.6, 1.25, 1.9]) ring(0, v, 0, 0.25, 0.35, 20); block((x0 + x1) / 2, z, 0.6, 0.6);
  }
  function mathematics(x, z) { // from photographs: raw concrete floors with white window hoods, raised on broad piers beside a blank stair tower, with the pink tie hung on it
    at(x, z, 0, 0, 1.12); const D = 4.6, F = D / 2, stone = '#d3c5b0', pale = '#e6dccb', shade = '#7d7165', brick = '#a8674e', hood = '#fdfaf2'; block(x, z, 7.3 * 1.12, D * 1.12 + 1.4);
    // a row of deep windows, each behind a white hood that leans out over it
    const hoods = (cx, y, cz, w, n, ry = 0, h = 0.5) => { const on = (u, v, o) => ry ? [cx + o, y + v, cz - u] : [cx + u, y + v, cz + o], s = w / n; pane(...on(0, h / 2, 0.012), w, h, ry, '#34444f', false);
      for (let i = 0; i < n; i++) { const m = -w / 2 + (i + 0.5) * s, l = m - s * 0.27, r = m + s * 0.27, a = on(l, 0.05, 0.03), b = on(r, 0.05, 0.03), c = on(r, h * 0.66, 0.17), d = on(l, h * 0.66, 0.17), e = on(r, h * 0.93, 0.1), f = on(l, h * 0.93, 0.1);
        faces([[a, b, c], [a, c, d], [d, c, e], [d, e, f]], hood); if (i % 3 === 0) pane(...on(m + s * 0.5, h * 0.45, 0.02), s * 0.4, h * 0.7, ry, '#ffd98a', true); }
      stroke([on(-w / 2, -0.03, 0.02), on(w / 2, -0.03, 0.02)], 0.5); stroke([on(-w / 2, h + 0.03, 0.02), on(w / 2, h + 0.03, 0.02)], 0.5); };
    const cast = (l, r, y0, y1, zf, dx = 0.62, dy = 0.7) => { // the marks the formwork left: joints between the pours, and tie holes
      for (let y = y0 + dy; y < y1 - 0.1; y += dy) stroke([[l, y, zf], [r, y, zf]], 0.4); for (let u = l + dx; u < r - 0.1; u += dx) stroke([[u, y0, zf], [u, y1, zf]], 0.4);
      for (let y = y0 + dy / 2; y < y1; y += dy) for (let u = l + dx / 2; u < r; u += dx / 2) stroke([[u - 0.012, y, zf], [u + 0.012, y, zf]], 0.9); };
    // the long wing on the right: glazed hall, piers, a ledge of small windows, and two floors of offices
    box(brick, 1.65, 0, -0.5, 3.6, 2.4, D - 1.6); glassWall(1.7, 0.08, F - 1.28, 3.3, 1.1, 12, 2, ['#ffd98a', '#7fa9ba', '#5f8b9f'], 2); for (let i = 0; i < 9; i++) stroke([[-0.1, 1.34 + i * 0.09, F - 1.29], [3.4, 1.34 + i * 0.09, F - 1.29]], 0.3);
    for (const u of [0.12, 1.2, 2.28, 3.32]) { box(pale, u, 0, F - 0.32, 0.42, 2.42, 0.5); stroke([[u, 0.05, F - 0.06], [u, 2.4, F - 0.06]], 0.35); } box(stone, 2.3, 1.42, F - 0.42, 2.6, 0.26, 0.34); // piers, and the balcony between them
    box(stone, 1.8, 2.42, -0.08, 3.75, 0.62, D + 0.1); for (let i = 0; i < 17; i++) pane(0.1 + i * 0.212, 2.84, F - 0.015, 0.13, 0.13, 0, '#3f4f5a'); for (let i = 0; i < 18; i++) pane(3.69, 2.84, 1.95 - i * 0.23, 0.14, 0.13, PI / 2, '#3f4f5a'); stroke([[-0.1, 2.68, F - 0.01], [3.67, 2.68, F - 0.01]], 0.5); cast(0, 3.6, 2.42, 2.68, F - 0.01, 0.7, 9);
    box(shade, 1.65, 3.04, -0.1, 3.7, 0.1, D - 0.3); box(stone, 1.65, 3.14, 0, 3.9, 2.04, D); box(pale, 1.65, 5.18, 0, 3.98, 0.1, D + 0.08); hoods(1.72, 3.3, F + 0.005, 3.5, 17); hoods(1.72, 4.16, F + 0.005, 3.5, 17); hoods(3.605, 3.3, 0, D - 0.5, 19, PI / 2); hoods(3.605, 4.16, 0, D - 0.5, 19, PI / 2);
    for (const y of [4.02, 4.94]) stroke([[-0.3, y, F + 0.02], [3.6, y, F + 0.02]], 0.45); for (let i = 1; i < 6; i++) stroke([[-0.3 + i * 0.65, 4.94, F + 0.02], [-0.3 + i * 0.65, 5.16, F + 0.02]], 0.4);
    // the shorter wing on the left, ending in its own small stair tower
    box(brick, -2.7, 0, -0.9, 1.7, 2.3, D - 2); for (let i = 0; i < 12; i++) stroke([[-3.5, 0.2 + i * 0.17, F - 1.88], [-1.9, 0.2 + i * 0.17, F - 1.88]], 0.3); for (const u of [-3.02, -2.3]) box(pale, u, 0, F - 0.95, 0.34, 2.3, 0.46); box(stone, -2.6, 2.3, -0.5, 1.75, 2.05, D - 0.7); box(pale, -2.6, 4.35, -0.5, 1.82, 0.1, D - 0.62); hoods(-2.42, 2.5, F - 0.845, 1.3, 7); hoods(-2.42, 3.36, F - 0.845, 1.3, 7); stroke([[-3.1, 4.14, F - 0.83], [-1.9, 4.14, F - 0.83]], 0.45);
    box(stone, -3.42, 0, -0.35, 0.62, 4.62, D - 0.8); cast(-3.73, -3.11, 0, 4.6, F - 0.73, 0.62, 0.7);
    // the tower, in three thicknesses, and its tie
    box(stone, -0.72, 0, -0.5, 1.15, 6.55, D - 1.3); box(pale, -0.72, 6.55, -0.5, 1.21, 0.08, D - 1.24); box(stone, -1.05, 0, 0.12, 1.8, 6.05, D - 0.1); box(pale, -1.05, 6.05, 0.12, 1.86, 0.08, D - 0.04); box(stone, -1.08, 0, F + 0.2, 1.3, 5.75, 0.36); box(pale, -1.08, 5.75, F + 0.2, 1.36, 0.07, 0.4);
    cast(-1.73, -0.43, 0, 5.7, F + 0.39, 0.65, 0.72); cast(-1.95, -1.73, 0, 6, F + 0.18, 9, 0.72); cast(-0.43, -0.15, 0, 6, F + 0.18, 9, 0.72);
    const tz = F + 0.39, cloth = (pts, c, o) => crisp(new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, b))), { depth: 0.09, bevelEnabled: false }), c, -1.08, 5.55, tz + o);
    cloth([[-0.27, -0.5], [0.27, -0.5], [0.5, -3.6], [0, -4.25], [-0.5, -3.6]], '#ff4fa6', 0.02); cloth([[-0.34, 0], [0.34, 0], [0.24, -0.56], [-0.24, -0.56]], '#ff2f93', 0.08); for (const k of [0.9, 1.45, 2, 2.55, 3.1]) stroke([[-1.08 - 0.23 - k * 0.07, 5.55 - k, tz + 0.12], [-1.08 + 0.23 + k * 0.07, 5.55 - k - 0.32, tz + 0.12]], 0.5); for (const s of [-1, 1]) stroke([[-1.08 + s * 0.3, 5.55, tz + 0.05], [-1.08 + s * 0.42, 5.74, tz - 0.1]], 0.6);
    // plant and aerials on the roofs, and life at the foot of it
    louvres(1.9, 5.28, -0.8, 1.8, 0.4, 1.7); box('#b9ab97', 0.7, 5.28, -1, 0.6, 0.26, 0.8); louvres(-2.6, 4.45, -0.8, 0.9, 0.3, 1); for (const u of [-0.95, -0.7, -0.5]) { stroke([[u, 6.63, 0], [u, 7.15, 0]], 0.7); stroke([[u - 0.08, 7.05, 0], [u + 0.08, 7.05, 0]], 0.6); }
    for (let i = 0; i < 3; i++) box('#dcd3c4', 0.68, 0, F + 0.5 - i * 0.16, 0.95, 0.05 + i * 0.05, 0.3); box('#b9ab97', 2.6, 0, F + 0.35, 1.5, 0.22, 0.24); person(0.5, F + 0.95, '#2d3b55'); person(2.3, F + 0.75, '#c9544a'); person(2.9, F + 0.72, '#4f8f8b'); bikes(-3.3, F - 0.2, 4);
  }
  function davisCentre(x, z) { // from photographs: a long wall of glass that curves over into the roof, big teal ducts looping over it, a red steel gateway and a low concrete pavilion
    at(x, z, 0, 0, 1.12); const W = 10.2, D = 5, F = D / 2 - 0.3, V = 2.9, r = 1.75, H = V + r, N = 24, w = W / N, teal = '#12938f', red = '#ec2418', yellow = '#ffc400', pink = '#ff9d98', stone = '#e6d9c6', glass = ['#86d2d8', '#62bccb', '#a6e2e0', '#4fa9bf', '#94dbd2'], smoked = ['#5f8f98', '#7a8f92', '#8f8580', '#4d7f8c'];
    block(x, z, W * 1.12, D * 1.12 + 2.6);
    const side = [[-D / 2, 0], [F, 0], [F, V]]; for (let i = 1; i <= 8; i++) side.push([F - r + cos(i * PI / 16) * r, V + sin(i * PI / 16) * r]); side.push([-D / 2, H]);
    crisp(new THREE.ExtrudeGeometry(new THREE.Shape(side.map((p) => new THREE.Vector2(...p))), { depth: W, bevelEnabled: false }).rotateY(-PI / 2), stone, W / 2, 0, 0);
    // where the glass runs: up the wall, then over the curve. k counts the rows from the ground.
    const low = 7, rows = 12, vh = (V - 0.12) / low, on = (u, k, o = 0) => { if (k <= low) return [u, 0.12 + k * vh, F + o]; const t = (k - low) / (rows - low) * PI / 2; return [u, V + sin(t) * (r + o), F - r + cos(t) * (r + o)]; };
    const door = 0.2, warm = (i, k) => (i * 7 + k * 5 + i * k) % 5 < 2;
    for (let i = 0; i < N; i++) { const l = -W / 2 + i * w, m = l + w / 2, way = abs(m - door) < 1.15;
      for (let k = 0; k < rows; k++) { const c = m < -2 && (k + (i >> 1)) % 4 === 0 ? smoked[(i + k) % 4] : glass[(i * 3 + k * 2 + (i * k) % 3) % 5];
        if (k < low) { const a = on(m, k); if (!(way && k < 3)) pane(m, a[1] + vh / 2, F + 0.03, w - 0.03, vh - 0.03, 0, c, warm(i, k)); }
        else glowing(warm(i, k) ? 1 : 0, () => { const q = [on(l, k, 0.03), on(l + w, k, 0.03), on(l + w, k + 1, 0.03), on(l, k + 1, 0.03)]; faces([[q[0], q[1], q[2]], [q[0], q[2], q[3]]], c); });
      } }
    // the frame: heavy at every storey and every third rib, fine in between
    for (let i = 0; i <= N; i++) { const u = -W / 2 + i * w, t = i % 3 ? 0.03 : 0.065; box(teal, u, 0.12, F + 0.05, t, V - 0.12, i % 3 ? 0.04 : 0.09); stroke(Array.from({ length: 11 }, (_, q) => on(u, low + q / 2, 0.05)), i % 3 ? 0.6 : 1.3); }
    for (let k = 0; k <= rows; k++) { const [, y, zz] = on(0, k, 0.05); box(teal, 0, y - 0.02, zz, W, k % 2 ? 0.03 : 0.06, 0.05); }
    // seen through it: floors, walkways with yellow rails, stairs and rows of lamps
    for (const k of [2, 4, 6]) for (const [a, b] of [[-W / 2, -1.2], [1.4, W / 2]]) { const [, y] = on(0, k); pane((a + b) / 2, y + 0.12, F + 0.035, b - a, 0.1, 0, '#efe0c4', false); for (let u = a + 0.25; u < b; u += 0.5) pane(u, y + 0.31, F + 0.036, 0.2, 0.035, 0, '#fff0b8', true); }
    for (const [u, k, l] of [[-0.6, 5, 1.6], [2.4, 5, 1.9], [3.7, 3, 1.6], [0.8, 6, 1.7], [-3.4, 6, 1.6], [2.2, 3, 0.9]]) { const [, y] = on(0, k); box(yellow, u, y, F + 0.06, l, 0.05, 0.05); box(yellow, u, y + 0.16, F + 0.06, l, 0.03, 0.04); for (let i = 0; i < 6; i++) stroke([[u - l / 2 + i * l / 5, y, F + 0.09], [u - l / 2 + i * l / 5, y + 0.17, F + 0.09]], 0.45); }
    stroke([[1.5, 0.95, F + 0.08], [2.4, 1.78, F + 0.08], [2.9, 1.78, F + 0.08], [3.6, 2.5, F + 0.08]], 1);
    // the block behind, with its pink and green lines, and vents on the roof
    box(pink, 0, H, -1.75, W - 0.5, 0.75, 1.5); for (const y of [H + 0.12, H + 0.56]) box('#16a877', 0, y, -0.98, W - 0.5, 0.07, 0.06); for (let i = 0; i < 26; i++) pane(-4.65 + i * 0.372, H + 0.38, -0.99, 0.24, 0.2, 0, '#5f8794'); box(stone, 0, H + 0.75, -1.75, W - 0.34, 0.12, 1.66);
    for (const u of [-3.2, 0.4, 3.6]) { box(yellow, u, H + 0.87, -1.8, 1.1, 0.4, 0.8); for (let i = 1; i < 7; i++) stroke([[u - 0.55 + i * 0.157, H + 0.92, -1.39], [u - 0.55 + i * 0.157, H + 1.22, -1.39]], 0.4); cyl(red, u + 0.95, H + 0.87, -1.7, 0.17, 0.17, 0.62); ring(u + 0.95, H + 1.4, -1.7, 0.19, 0.7, 20); cyl('#cfd6d8', u - 0.95, H + 0.87, -1.7, 0.1, 0.1, 0.45, 12); }
    for (const s of [-1, 1]) { for (const y of [0.9, 2.3, 3.7]) box(pink, s * (W / 2 + 0.01), y, -1, 0.06, 0.24, 2.8); for (let j = 0; j < 3; j++) for (let i = 0; i < 7; i++) pane(s * (W / 2 + 0.015), 0.55 + j * 1.4, 0.2 - i * 0.38, 0.26, 0.42, s * PI / 2, '#5f8f9c'); }
    // the low pavilion in front, with its rounded corners and scored concrete
    { const px = -3.55, pw = 3.1, pd = 1.35, pz = F + 0.67, R = 0.3, rounded = (g) => { const a = pw / 2 + g, b = pd / 2 + g, o = []; for (const [sx, sz, t0] of [[1, -1, -PI / 2], [1, 1, 0], [-1, 1, PI / 2], [-1, -1, PI]]) for (let i = 0; i <= 5; i++) { const t = t0 + i / 5 * PI / 2; o.push([px + sx * (a - R) + cos(t) * R, pz + sz * (b - R) + sin(t) * R]); } return o; };
      slab(rounded(0), 1.12, stone); slab(rounded(0.05), 0.06, '#c9b9a2', 0.98); slab(rounded(0.08), 0.22, '#f3e9da', 1.12); for (const y of [0.12, 0.88, 0.94]) stroke([...rounded(0.01), rounded(0.01)[0]].map(([a, b]) => [a, y, b]), 0.45); for (let i = 1; i < 6; i++) stroke([[px - pw / 2 + i * pw / 6, 1.13, pz + pd / 2 + 0.09], [px - pw / 2 + i * pw / 6, 1.33, pz + pd / 2 + 0.09]], 0.4);
      for (const [a, n] of [[-1.05, 3], [0.28, 4]]) { box('#4a4038', px + a + (n - 1) * 0.15, 0.2, pz + pd / 2, n * 0.3 + 0.08, 0.66, 0.05); for (let i = 0; i < n; i++) for (const [v, h] of [[0.43, 0.38], [0.74, 0.16]]) pane(px + a + i * 0.3, v, pz + pd / 2 + 0.035, 0.26, h, 0, '#ffd98a', (i + n) % 3 > 0); } }
    // ducts, up the glass and over the edge of the roof
    for (const [u, y0] of [[-4.55, 1.3], [-2.4, 1.3], [3.75, 0]]) {
      const c = new THREE.CatmullRomCurve3([[y0, 0.42], [2, 0.42], [3.6, 0.42], [4.4, 0.27], [5.02, -0.3], [5.2, -0.95], [5.02, -1.6], [H - 0.1, -1.95]].map(([y, o]) => new THREE.Vector3(u, y, F + o)));
      add(new THREE.TubeGeometry(c, 56, 0.29, 18), '#2fb3ae'); for (let y = y0 + 0.05; y < 3.7; y += 0.62) add(new THREE.TorusGeometry(0.3, 0.035, 8, 24), '#0f7f7c', u, y, F + 0.42, PI / 2);
      for (const t of [0.52, 0.6, 0.68, 0.76, 0.84]) { const p = c.getPointAt(t), d = c.getTangentAt(t); add(new THREE.TorusGeometry(0.3, 0.03, 8, 24).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), d)), '#0f7f7c', p.x, p.y, p.z); } if (!y0) box('#cfc4b2', u, 0, F + 0.42, 0.8, 0.14, 0.7); for (const y of [2.1, 3.3]) box('#0f7f7c', u, y, F + 0.16, 0.1, 0.06, 0.2);
    }
    // the red gateway: posts in pairs like ladders, a beam, and a truss that slopes down across it
    for (const u of [door - 0.75, door - 0.25, door + 0.25, door + 0.75]) { pane(u, 0.68, F + 0.04, 0.45, 1.1, 0, '#ffd98a', true); stroke([[u + 0.16, 0.55, F + 0.05], [u + 0.16, 0.8, F + 0.05]], 0.8); stroke([[u - 0.24, 0.12, F + 0.05], [u - 0.24, 1.25, F + 0.05]], 0.6); }
    const G = F + 1.05, B = F + 0.35, l = door - 1.35, e = door + 1.7; for (const zz of [G, B]) { bar(red, [l, 0, zz], [l, 3.4, zz], 0.07); bar(red, [l + 0.42, 1.5, zz], [l + 0.42, 3.1, zz], 0.045); bar(red, [e - 0.35, 0, zz], [e - 0.35, 1.5, zz], 0.06); bar(red, [e, 0, zz], [e, 1.5, zz], 0.07); bar(red, [l, 1.5, zz], [e + 0.18, 1.5, zz], 0.075); bar(red, [l, 1.38, zz], [e, 1.38, zz], 0.035); bar(red, [l + 0.42, 2.45, zz], [e, 1.62, zz], 0.05); bar(red, [l + 0.42, 2.05, zz], [e - 0.7, 1.5, zz], 0.04);
      for (let i = 0; i < 4; i++) { const t = 0.12 + i * 0.22, u = l + 0.42 + (e - l - 0.42) * t, y = 2.45 - 0.83 * t; bar(red, [u, y, zz], [u + 0.2, 1.5, zz], 0.022); } for (const u of [l, e - 0.35, e]) cyl('#f6f3ec', u, 0, zz, 0.1, 0.12, 0.14, 12); }
    for (const [u, y] of [[l, 3.3], [l, 2.9], [l, 2.5], [l, 2.05], [l, 1.5], [e, 1.5], [door + 0.6, 1.5], [door - 0.4, 1.5]]) bar(red, [u, y, B], [u, y, G], 0.045); for (const y of [2.9, 2.45, 2.05]) bar(red, [l, y, G], [l + 0.42, y, G], 0.035); bar(red, [l - 0.78, 0, G], [l - 0.78, 4.05, G], 0.085); cyl('#f6f3ec', l - 0.78, 0, G, 0.12, 0.14, 0.2, 14);
    for (let i = 0; i < 2; i++) box('#e4e1d8', door, 0, F + 0.5 - i * 0.16, 2.6, 0.05 + i * 0.05, 0.4);
    // the brick plaza, bicycles against the pavilion, and people on their way in
    add(new THREE.PlaneGeometry(9.8, 1.7).rotateX(-PI / 2), '#dcb09a', 0.1, 0.02, F + 1.75); for (let i = 0; i <= 8; i++) stroke([[-4.8, 0.025, F + 0.9 + i * 0.2125], [5, 0.025, F + 0.9 + i * 0.2125]], 0.35); for (let i = 0; i <= 30; i++) stroke([[-4.8 + i * 0.3267, 0.025, F + 0.9], [-4.8 + i * 0.3267, 0.025, F + 2.6]], 0.3);
    bikes(-4.7, F + 1.55, 8); bikes(2.3, F + 0.6, 3); bikes(4.25, F + 0.7, 2); person(-0.1, F + 1.7, '#2f6fb0'); person(0.75, F + 1.95, '#f0a531'); person(-1.75, F + 2.1, '#7a4a83'); person(3.1, F + 1.6, '#3e8b4f');
  }
  return { person, panel, empireState, chrysler, timesBuilding, timesSquare, flatiron, oneWorldTrade, launchPad, cnTower, cityHall, nathanPhillipsSquare, rogersCentre, royThomsonHall, engineering5, engineering7, glassBridge, davisCentre, mathematics, crisp };
}

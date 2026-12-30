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
    at(x, z); block(x, z, 3, 3); const grey = '#f6f3ea', Y = 10.9, R = (y) => 0.3 + 1.15 * (1 - y / Y) ** 2.1;
    crisp(new THREE.CylinderGeometry(0.26, 0.42, Y, 6, 1), grey, 0, Y / 2, 0);
    for (let i = 0; i < 3; i++) {
      const a = PI / 2 + 0.35 + i * PI * 2 / 3, out = Array.from({ length: 19 }, (_, j) => new THREE.Vector2(R(j / 18 * Y), j / 18 * Y)), leg = new THREE.Shape([new THREE.Vector2(0, 0), ...out, new THREE.Vector2(0, Y)]);
      crisp(new THREE.ExtrudeGeometry(leg, { depth: 0.3, bevelEnabled: false }).translate(0, 0, -0.15).rotateY(-a), grey);
      for (const s of [-0.16, 0.16]) for (const k of [0.45, 0.72]) stroke(Array.from({ length: 15 }, (_, j) => { const y = 0.05 + j / 14 * (Y - 0.4), r = 0.2 + (R(y) - 0.2) * k; return [cos(a) * r - sin(a) * s, y, sin(a) * r + cos(a) * s]; }), 0.4);
    }
    glowing(2, () => { for (const q of [0.12, 2.1]) for (let i = 0; i < 12; i++) { const y = 0.8 + i * 0.84, r = 0.42 - 0.16 * y / Y + 0.02; box('#c9544a', cos(q) * r, y, sin(q) * r, 0.08, 0.46, 0.08, -q); } }); // glass lifts, lit red at night
    const turn = (pts, c) => add(new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(...p)), 48), c), bands = (list) => { for (const [r, y, w = 0.7] of list) ring(0, y, 0, r + 0.008, w, 48); };
    // the main pod: a white collar, then the decks and the revolving restaurant
    turn([[0.3, 10.35], [0.62, 10.5], [0.8, 10.62]], '#cfccc4'); turn([[0.8, 10.6], [1.12, 10.68], [1.24, 10.82], [1.24, 10.92], [1.12, 11.04], [0.95, 11.08]], '#fbfaf6');
    glowing(1, () => { turn([[1.08, 11.08], [1.14, 11.32]], '#6d7f8a'); turn([[1.02, 11.42], [1.06, 11.66]], '#6d7f8a'); turn([[0.78, 11.76], [0.78, 11.94]], '#6d7f8a'); });
    turn([[1.2, 11.32], [1.22, 11.36], [1.2, 11.42], [0.9, 11.42]], '#eceae4'); turn([[1.1, 11.66], [1.1, 11.74], [0.75, 11.78]], '#eceae4'); turn([[0.84, 11.94], [0.82, 12.02], [0.3, 12.22]], '#eceae4');
    bands([[0.8, 10.6], [1.12, 10.68, 0.5], [1.24, 10.87], [1.12, 11.04, 0.5], [1.2, 11.33], [1.2, 11.42], [1.1, 11.67], [1.1, 11.74], [0.84, 11.95], [0.82, 12.02]]);
    for (let i = 0; i < 44; i++) { const a = i / 44 * PI * 2; for (const [r, s, y, h] of [[1.09, 1.15, 11.09, 0.23], [1.03, 1.07, 11.43, 0.22], [0.79, 0.79, 11.77, 0.17]]) stroke([[cos(a) * r, y, sin(a) * r], [cos(a) * s, y + h, sin(a) * s]], 0.4); }
    crisp(new THREE.CylinderGeometry(0.17, 0.25, 2.4, 6, 1), grey, 0, 13.3, 0);
    turn([[0.17, 14.2], [0.34, 14.36], [0.36, 14.44]], '#eceae4'); glowing(1, () => turn([[0.36, 14.44], [0.38, 14.6]], '#6d7f8a')); turn([[0.4, 14.6], [0.38, 14.68], [0.14, 14.86]], '#eceae4'); bands([[0.36, 14.44], [0.4, 14.6], [0.38, 14.68, 0.5], [0.17, 14.2, 0.5]]); // the SkyPod
    for (let i = 0; i < 20; i++) { const a = i / 20 * PI * 2; stroke([[cos(a) * 0.37, 14.45, sin(a) * 0.37], [cos(a) * 0.39, 14.6, sin(a) * 0.39]], 0.35); }
    [[14.8, 0.12, 0.9], [15.7, 0.09, 0.8], [16.5, 0.06, 0.7], [17.2, 0.03, 0.7]].forEach(([y, r, h], i) => { cyl(i % 2 ? '#d8564a' : '#f4f2ec', 0, y, 0, r * 0.85, r, h, 10); ring(0, y, 0, r + 0.03, 0.6, 12); for (const s of [-1, 1]) stroke([[s * r, y, 0.02], [s * r * 0.85, y + h, 0.02]], 0.8); });
    for (let i = 0; i < 9; i++) crisp(new THREE.BoxGeometry(0.62, 0.5, 0.1), '#eceae4', -1.1 + (i % 3) * 1.1, 0.25, 1.6 - floor(i / 3) * 0.02);
  }

  function cityHall(x, z) { // two curved towers of different heights, cupped around a saucer-shaped council chamber
    at(x, z); block(x, z, 8, 6.4); const stone = '#f4f0e6', podium = 0.75;
    box(stone, 0, 0, 0.2, 7.4, podium, 5); for (const y of [0.32, 0.68]) stroke([[-3.7, y, 2.72], [3.7, y, 2.72]], 0.6); for (let i = 0; i < 37; i++) { const u = -3.6 + i * 0.2; stroke([[u, 0.02, 2.72], [u, 0.32, 2.72]], 0.4); if (i < 36) pane(u + 0.1, 0.5, 2.715, 0.13, 0.22); }
    for (const [s, H, sweep] of [[-1, 6.4, 0.86], [1, 8.2, 0.9]]) {
      const N = 18, R = 2.6, ang = (i) => (s < 0 ? PI + 0.38 : -0.38) + (sweep - 2 * sweep * i / N) * s, thick = (i) => 0.2 + 0.42 * sin(i / N * PI), p = (i, r) => [cos(ang(i)) * r - s * 0.1, sin(ang(i)) * r];
      const inner = Array.from({ length: N + 1 }, (_, i) => p(i, R)), outer = Array.from({ length: N + 1 }, (_, i) => p(i, R + thick(i))); slab([...inner, ...outer.reverse()], H, stone, podium); outer.reverse();
      for (let i = 0; i < N; i++) { // glass on the inside of the curve
        const [a, b] = [inner[i], inner[i + 1]], m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], L = hypot(b[0] - a[0], b[1] - a[1]), ry = atan2(-cos(ang(i + 0.5)), -sin(ang(i + 0.5)));
        pane(m[0] - cos(ang(i + 0.5)) * 0.012, podium + H / 2, m[1] - sin(ang(i + 0.5)) * 0.012, L, H - 0.24, ry, '#7f97a6', false); wall(m[0], podium + 0.1, m[1], L, H - 0.24, ry, { bay: L, floor: H > 6 ? 0.262 : 0.27, each: 2, ww: L * 0.38, wh: 0.13, piers: false });
        stroke([[a[0] - cos(ang(i)) * 0.02, podium, a[1] - sin(ang(i)) * 0.02], [a[0] - cos(ang(i)) * 0.02, podium + H, a[1] - sin(ang(i)) * 0.02]], 0.4);
      }
      for (let i = 0; i <= N * 2; i++) { const k = i / 2, q = p(k, R + thick(k) + 0.015); stroke([[q[0], podium, q[1]], [q[0], podium + H, q[1]]], 0.4); } // ribbed concrete on the outside
      for (let j = 1; j < (H > 6 ? 27 : 20); j++) stroke(inner.map(([a, b], i) => [a - cos(ang(i)) * 0.02, podium + j * H / (H > 6 ? 27 : 20), b - sin(ang(i)) * 0.02]), 0.32);
      for (const [q, r] of [[0, 0], [N, 0]]) { const a = p(q, R + r), b = p(q, R + thick(q)); for (const u of [0.33, 0.66]) stroke([[a[0] + (b[0] - a[0]) * u, podium, a[1] + (b[1] - a[1]) * u + 0.02], [a[0] + (b[0] - a[0]) * u, podium + H, a[1] + (b[1] - a[1]) * u + 0.02]], 0.4); }
    }
    const turn = (pts, c) => add(new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(...p)), 48), c, 0, podium, 0.35);
    turn([[0.34, 0], [0.3, 0.32], [0.9, 0.52], [1.5, 0.74]], '#e6e2d8'); glowing(1, () => turn([[1.46, 0.74], [1.46, 0.86]], '#6d7f8a')); turn([[1.56, 0.86], [1.5, 0.95], [1.1, 1.16], [0.55, 1.29], [0, 1.33]], '#ffffff');
    for (const [r, y, w] of [[1.51, 0.74, 0.7], [1.57, 0.87, 0.9], [1.1, 1.17, 0.35], [0.55, 1.3, 0.35]]) ring(0, podium + y, 0.35, r, w, 48);
    for (let i = 0; i < 28; i++) { const a = i / 28 * PI * 2, c = cos(a), t = sin(a); stroke([[c * 1.56, podium + 0.88, 0.35 + t * 1.56], [c * 1.1, podium + 1.17, 0.35 + t * 1.1], [c * 0.55, podium + 1.3, 0.35 + t * 0.55]], 0.32); stroke([[c * 1.5, podium + 0.73, 0.35 + t * 1.5], [c * 0.32, podium + 0.33, 0.35 + t * 0.32]], 0.32); }
  }
  function nathanPhillipsSquare(x, z) { // the pool that mirrors the sign, and the arches over it
    at(x, z); block(x, z, 11.2, 3.4); box('#eceae4', 0, 0, 0, 10.9, 0.07, 1.9); glowing(0, () => box('#a9dbe6', 0, 0.02, 0, 10.6, 0.07, 1.6));
    for (const u of [-3.6, 0, 3.6]) for (const o of [0, 0.09]) stroke(Array.from({ length: 25 }, (_, i) => { const t = PI * i / 24; return [u - cos(t) * 1.7, 0.05 + sin(t) * (2.75 + o), -1.35 + o]; }), 0.9);
    add(new THREE.CylinderGeometry(0.62, 0.62, 0.3, 32).rotateX(PI / 2), '#ffffff', -5.1, 0.95, -1.05); // the medicine wheel at one end of the letters, a maple leaf at the other
    [['#f0c33c', 0], ['#d8412f', 1], ['#33383c', 2], ['#fbfaf6', 3]].forEach(([c, i]) => glowing(2, () => add(new THREE.CircleGeometry(0.52, 12, i * PI / 2, PI / 2), c, -5.1, 0.95, -0.89))); 
    const leaf = [[0, 1], [0.2, 0.62], [0.42, 0.74], [0.34, 0.2], [0.6, 0.46], [0.68, 0.3], [0.98, 0.34], [0.86, 0.06], [0.98, -0.04], [0.5, -0.42], [0.56, -0.6], [0.06, -0.52], [0.06, -1], [0, -1]], all = [...leaf, ...leaf.slice(1, -1).reverse().map(([a, b]) => [-a, b])];
    glowing(2, () => crisp(new THREE.ExtrudeGeometry(new THREE.Shape(all.map(([a, b]) => new THREE.Vector2(a * 0.78, b * 0.78))), { depth: 0.26, bevelEnabled: false }), '#e0466a', 5.1, 0.92, -1.2));
  }

  function rogersCentre(x, z) { // a ring of concrete under four roof panels: one fixed, two that slide and one that turns
    at(x, z); block(x, z, 8.4, 8); const R = 4.05, W = 1.55, c = '#f8f4ea', white = '#fbfaf7';
    add(new THREE.CylinderGeometry(R, R, W, 72, 1), c, 0, W / 2, 0); for (const [y, w] of [[0.02, 0.8], [0.42, 0.5], [0.5, 0.5], [1.18, 0.5], [W, 1.1], [W + 0.12, 0.9]]) ring(0, y, 0, R + 0.02, w, 72);
    add(new THREE.CylinderGeometry(R + 0.02, R + 0.02, 0.12, 72, 1), white, 0, W + 0.06, 0);
    for (let i = 0; i < 40; i++) { const a = (i + 0.5) / 40 * PI, s = [cos(a), sin(a)], ry = PI / 2 - a; pane(s[0] * (R + 0.02), 0.84, s[1] * (R + 0.02), 0.24, 0.5, ry, '#59656f'); if (i % 2) pane(s[0] * (R + 0.02), 0.2, s[1] * (R + 0.02), 0.26, 0.3, ry, '#59656f'); if (i % 4 === 0) box(white, s[0] * (R + 0.05), 0, s[1] * (R + 0.05), 0.13, W, 0.14, ry); }
    // roof: arched vaults across the middle, a quarter dome at each end
    const y0 = W + 0.12, vault = (r, h, z0, z1, col) => { const pts = Array.from({ length: 41 }, (_, i) => { const t = PI - i / 40 * PI; return new THREE.Vector2(cos(t) * r, sin(t) * h); }); crisp(new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: z1 - z0, bevelEnabled: false }).translate(0, 0, z0), col, 0, y0, 0);
      for (let k = 1; k < 6; k++) { const q = z0 + (z1 - z0) * k / 6; stroke(pts.slice(1, -1).map((p) => [p.x * 1.003, y0 + p.y * 1.004, q]), 0.35); } };
    const cap = (r, h, zc, s) => { // panel seams run up to the crown and around it
      const g = new THREE.SphereGeometry(1, 48, 14, s > 0 ? PI : 0, PI, 0, PI / 2); add(g.scale(r, h, r), white, 0, y0, zc);
      const p = (a, e) => [cos(a) * cos(e) * r * 1.004, y0 + sin(e) * h * 1.004, zc + s * sin(a) * cos(e) * r * 1.004];
      for (let i = 1; i < 16; i++) stroke(Array.from({ length: 13 }, (_, j) => p(i / 16 * PI, j / 12 * PI / 2 * 0.97)), 0.42); for (const e of [0.22, 0.5, 0.8, 1.1, 1.32]) stroke(Array.from({ length: 37 }, (_, j) => p(j / 36 * PI, e)), 0.42);
    };
    cap(3.35, 2.15, 0.62, 1); vault(3.62, 2.5, -0.35, 0.62, white); vault(3.85, 2.8, -1.4, -0.35, '#f3f1ec'); cap(3.5, 2.45, -0.5, -1);
    stroke(Array.from({ length: 41 }, (_, i) => { const t = i / 40 * PI; return [cos(t) * 3.62, y0 + sin(t) * 2.5, 0.63]; }), 1.1); stroke(Array.from({ length: 41 }, (_, i) => { const t = i / 40 * PI; return [cos(t) * 3.4, y0 + sin(t) * 2.3, 0.63]; }), 0.5);
  }

  function panel(w, h, rise) { // a black board with a slanted top
    slabUp([[-w / 2, 0], [w / 2, 0], [w / 2, h], [-w / 2, h - rise]], 0.2, '#26262b', 0.12);
  }
  // Engineering 5 and 7: every floor is a row of wide, shallow glass pyramids
  function pyramids(map, w, cols, rows, y0, rh, warm = 0) {
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      const l = -w / 2 + i * w / cols, r = l + w / cols, b = y0 + j * rh + 0.02, t = b + rh - 0.04, m = [(l + r) / 2, b + rh * 0.56, 0.16], q = [[l, b, 0], [r, b, 0], [r, t, 0], [l, t, 0]], lit = (i * 5 + j * 3 + i * j) % 11 < warm;
      glowing(lit ? 1 : 0, () => { for (let k = 0; k < 4; k++) faces([[map(q[k]), map(q[(k + 1) % 4]), map(m)]], ['#7fbcd6', '#b4ddeb', '#f2fafc', '#cbe8f1'][k]); });
    }
  }
  function glassWall(x, y, z, w, h, cols, rows, tones, lit = 2) { // clear glass with thin white bars
    const cw = w / cols, ch = h / rows; for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) pane(x - w / 2 + (i + 0.5) * cw, y + (j + 0.5) * ch, z, cw - 0.03, ch - 0.03, 0, tones[(i * 2 + j * 3) % tones.length], (i + j * 2) % 3 < lit);
    for (let i = 0; i <= cols; i++) stroke([[x - w / 2 + i * cw, y, z + 0.01], [x - w / 2 + i * cw, y + h, z + 0.01]], 0.45);
  }
  const clear = ['#8fd3e6', '#a9e0ee', '#74c2dc'], warmed = ['#ffd98a', '#8fd3e6', '#ff9f6b', '#a9e0ee'];
  function engineering7(x, z) {
    at(x, z); const W = 6.8, D = 5, F = D / 2, g = 1.35, rows = 8, rh = 0.74, H = g + rows * rh; block(x, z, W, D + 0.4);
    box('#cfe6ee', 0, 0, 0, W, H, D); box('#f7fbfc', 0, H, 0, W + 0.12, 0.14, D + 0.12); box('#59636b', -0.9, H + 0.14, -0.6, 3.6, 0.5, 2.4); box('#59636b', 2, H + 0.14, -0.9, 1.2, 0.75, 1.8);
    pyramids(([a, y, o]) => [a - 1.15, y, F + 0.02 + o], 4.4, 3, rows, g, rh, 1); pyramids(([a, y, o]) => [a + 2.75, y, F + 0.02 + o], 1.2, 1, rows, g, rh, 1);
    pyramids(([a, y, o]) => [W / 2 + 0.02 + o, y, -a], D, 3, rows, g, rh, 1); pyramids(([a, y, o]) => [-W / 2 - 0.02 - o, y, a], D, 3, rows, g, rh, 1);
    glassWall(1.6, g, F + 0.05, 1.06, H - g - 0.05, 3, 12, ['#59b9e2', '#7fcdec', '#46a8d6'], 2); // the atrium
    glassWall(-1.15, 0.05, F + 0.03, 4.4, g - 0.1, 11, 2, clear, 2); glassWall(2.75, 0.05, F + 0.03, 1.2, g - 0.1, 3, 2, clear, 2); box('#f7fbfc', 0, g - 0.06, F + 0.03, W + 0.06, 0.08, 0.1);
    for (const u of [1.34, 1.86]) pane(u, 0.6, F + 0.07, 0.48, 1.1, 0, '#ffd98a', true); box('#4a545c', 1.6, 1.32, F + 0.5, 2, 0.1, 1); for (const u of [0.7, 2.5]) box('#4a545c', u, 0, F + 0.92, 0.08, 1.32, 0.08);
    for (let i = 0; i < 2; i++) box('#e4e1d8', 1.6, 0, F + 0.62 - i * 0.18, 1.7, 0.05 + i * 0.05, 0.4);
  }
  function engineering5(x, z) {
    at(x, z); const W = 5, D = 5, F = D / 2, g = 1.5, rows = 6, rh = 0.74, H = g + rows * rh; block(x, z, W, D + 0.4);
    box('#cfe6ee', 0, 0, 0, W, H, D); box('#f7fbfc', 0, H, 0, W + 0.12, 0.14, D + 0.12); box('#59636b', 0.3, H + 0.14, -0.7, 3.4, 0.45, 2.2);
    pyramids(([a, y, o]) => [a, y, F + 0.02 + o], W, 3, rows, g, rh, 1); pyramids(([a, y, o]) => [W / 2 + 0.02 + o, y, -a], D, 3, rows, g, rh, 1); pyramids(([a, y, o]) => [-W / 2 - 0.02 - o, y, a], D, 3, rows, g, rh, 1);
    box('#f7fbfc', -0.83, g + 2 * rh, F + 0.02, 1.7, rh * 3, 0.44); box('#26303a', -0.83, g + 2 * rh + 0.08, F + 0.03, 1.54, rh * 3 - 0.16, 0.46); // the tall opening, lit blue
    for (let k = 0; k < 3; k++) pane(-0.83, g + 2 * rh + 0.42 + k * 0.7, F + 0.27, 1.4, 0.5, 0, ['#ffc56b', '#59b9e2', '#3f7be0'][k], true);
    glassWall(0, 0.05, F + 0.04, W, g - 0.1, 12, 2, warmed, 3); box('#f7fbfc', 0, g - 0.06, F + 0.04, W + 0.06, 0.08, 0.1);
  }
  function glassBridge(x0, x1, z, y) { // the glazed walkway that joins them, up on a concrete column
    const L = x1 - x0, n = round(L / 0.3); at((x0 + x1) / 2, z); box('#8fdccb', 0, y, 0, L, 1.1, 1.3); box('#ffffff', 0, y + 1.1, 0, L, 0.14, 1.46); box('#ffffff', 0, y - 0.18, 0, L, 0.18, 1.46);
    for (let i = 0; i < n; i++) { const u = -L / 2 + (i + 0.5) * L / n; pane(u, y + 0.55, 0.67, L / n - 0.05, 1, 0, ['#7fd6c4', '#a5e6da', '#66c8b8'][i % 3], i % 3 < 2); stroke([[u - L / n / 2, y, 0.68], [u - L / n / 2, y + 1.1, 0.68]], 0.6); }
    cyl('#d9d2c6', 0, 0, 0, 0.24, 0.24, y - 0.18); block((x0 + x1) / 2, z, 0.6, 0.6);
  }
  function mathematics(x, z) { // heavy concrete floors raised on columns beside a blank stair tower, with the pink tie hung on it
    at(x, z, 0, 0, 1.12); const D = 4.6, F = D / 2, stone = '#d9c0a2', pale = '#ecdcc6', shade = '#a98b70', brick = '#c4614a'; block(x, z, 7.3 * 1.12, D * 1.12 + 0.5);
    const floors = (cx, y, w, zf, n) => { for (let j = 0; j < 2; j++) { const b = y + 0.24 + j * 0.92; box(shade, cx, b, zf - 0.02, w - 0.3, 0.56, 0.08); // two rows of deep little windows
      for (let i = 0; i < n; i++) { const u = cx - w / 2 + 0.15 + (i + 0.5) * (w - 0.3) / n; pane(u, b + 0.28, zf + 0.04, (w - 0.3) / n - 0.1, 0.46, 0, '#46708c'); box('#fffaf0', u + (w - 0.3) / n / 2, b, zf + 0.06, 0.08, 0.56, 0.1); } } };
    // the long wing on the right
    box(brick, 1.6, 0, -0.35, 3.7, 2.3, D - 1.3); glassWall(1.6, 0.08, F - 0.98, 3.4, 1.9, 8, 2, ['#ffd98a', '#7fb4c8', '#5f9cb5'], 2); for (let i = 0; i < 5; i++) box(pale, -0.05 + i * 0.86, 0, F - 0.2, 0.26, 2.3, 0.36);
    box(stone, 1.75, 2.3, -0.1, 3.9, 0.42, D - 0.1); box(shade, 1.65, 2.72, -0.2, 3.7, 0.26, D - 0.5); box(stone, 1.65, 2.98, 0, 3.9, 2.08, D); box(pale, 1.65, 5.06, 0, 4, 0.12, D + 0.1); floors(1.65, 2.98, 3.9, F + 0.02, 11);
    for (let j = 0; j < 2; j++) for (let i = 0; i < 9; i++) pane(3.62, 3.5 + j * 0.92, -1.9 + i * 0.47, 0.34, 0.46, PI / 2, '#46708c');
    // the shorter wing on the left
    box(brick, -2.7, 0, -0.7, 1.8, 2.1, D - 1.6); for (const u of [-3.45, -2.7]) box(pale, u, 0, F - 0.75, 0.26, 2.2, 0.34); box(stone, -2.72, 2.2, -0.45, 1.9, 2.05, D - 0.7); box(pale, -2.72, 4.25, -0.45, 2, 0.12, D - 0.6); floors(-2.72, 2.2, 1.8, F - 0.78, 5);
    // the tower and its tie
    box(stone, -1.05, 0, 0.3, 1.8, 5.95, D - 0.2); box(pale, -1.05, 5.95, 0.3, 1.88, 0.1, D - 0.12); for (const u of [-0.55, 0.55]) stroke([[-1.05 + u, 0.05, F + 0.21], [-1.05 + u, 5.9, F + 0.21]], 0.6); for (let y = 0.9; y < 5.8; y += 0.98) stroke([[-1.95, y, F + 0.21], [-0.15, y, F + 0.21]], 0.4);
    const cloth = (pts, c, o) => crisp(new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([a, b]) => new THREE.Vector2(a, b))), { depth: 0.09, bevelEnabled: false }), c, -1.05, 5.72, F + o);
    cloth([[-0.3, -0.5], [0.3, -0.5], [0.52, -3.6], [0, -4.3], [-0.52, -3.6]], '#ff4fa6', 0.22); cloth([[-0.36, 0], [0.36, 0], [0.26, -0.56], [-0.26, -0.56]], '#ff2f93', 0.28); for (const k of [1.2, 2, 2.8]) stroke([[-1.05 - 0.3 - k * 0.055, 5.72 - k, F + 0.33], [-1.05 + 0.3 + k * 0.055, 5.72 - k - 0.35, F + 0.33]], 0.5);
    box('#6f655c', 1.9, 5.18, -0.8, 1.6, 0.45, 1.6); box('#6f655c', -1.05, 6.05, -0.5, 0.9, 0.3, 1);
  }
  function davisCentre(x, z) { // from photographs: a long wall of glass that curves over into the roof, big teal ducts looping over it, a red steel gateway and a low concrete pavilion
    at(x, z, 0, 0, 1.12); const W = 10.2, D = 5, F = D / 2 - 0.3, V = 2.9, r = 1.75, H = V + r, N = 17, w = W / N, teal = '#12938f', red = '#ec2418', yellow = '#ffc400', pink = '#ff9d98', stone = '#e6d9c6', glass = ['#86d2d8', '#62bccb', '#a6e2e0', '#4fa9bf', '#94dbd2'];
    block(x, z, W * 1.12, D * 1.12 + 0.8);
    const side = [[-D / 2, 0], [F, 0], [F, V]]; for (let i = 1; i <= 6; i++) side.push([F - r + cos(i * PI / 12) * r, V + sin(i * PI / 12) * r]); side.push([-D / 2, H]);
    crisp(new THREE.ExtrudeGeometry(new THREE.Shape(side.map((p) => new THREE.Vector2(...p))), { depth: W, bevelEnabled: false }).rotateY(-PI / 2), stone, W / 2, 0, 0);
    // where the glass runs: up the wall, then over the curve. k counts the rows from the ground.
    const rows = 9, on = (u, k, o = 0) => { if (k <= 5) return [u, 0.12 + k * (V - 0.12) / 5, F + o]; const t = (k - 5) / 4 * PI / 2; return [u, V + sin(t) * (r + o), F - r + cos(t) * (r + o)]; };
    const door = 0.2, warm = (i, k) => (i * 7 + k * 5 + i * k) % 5 < 2;
    for (let i = 0; i < N; i++) { const l = -W / 2 + i * w, m = l + w / 2, way = abs(m - door) < 1.3;
      for (let k = 0; k < rows; k++) { const c = glass[(i * 3 + k * 2 + (i * k) % 3) % 5];
        if (k < 5) { const a = on(m, k), h = (V - 0.12) / 5; if (!(way && k < 2)) pane(m, a[1] + h / 2, F + 0.03, w - 0.03, h - 0.03, 0, c, warm(i, k)); }
        else glowing(warm(i, k) ? 1 : 0, () => { const q = [on(l, k, 0.03), on(l + w, k, 0.03), on(l + w, k + 1, 0.03), on(l, k + 1, 0.03)]; faces([[q[0], q[1], q[2]], [q[0], q[2], q[3]]], c); });
      } }
    const bar = (c, a, b, t) => { const A = new THREE.Vector3(...a), d = new THREE.Vector3(...b).sub(A), L = d.length(), g = new THREE.CylinderGeometry(t, t, L, 10).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); g.type = 'Cylinder'; A.addScaledVector(d, L / 2); add(g, c, A.x, A.y, A.z); };
    for (let i = 0; i <= N; i++) { const u = -W / 2 + i * w; box(teal, u, 0.12, F + 0.05, 0.05, V - 0.12, 0.05); stroke(Array.from({ length: 9 }, (_, q) => on(u, 5 + q / 2, 0.05)), 0.9); }
    for (let k = 0; k <= rows; k++) { const [, y, zz] = on(0, k, 0.05); box(teal, 0, y - 0.025, zz, W, 0.05, 0.05); }
    for (const [u, k, l] of [[-0.6, 3.5, 1.5], [1.9, 3.5, 1.6], [3.7, 2.5, 1.4], [0.8, 4.5, 1.3], [-3.6, 4.5, 1.5]]) { const [, y] = on(0, k); box(yellow, u, y, F + 0.06, l, 0.07, 0.05); } // the yellow rails of the walkways inside
    // the block behind, with its pink and green lines, and vents on the roof
    box(pink, 0, H, -1.75, W - 0.5, 0.75, 1.5); for (const y of [H + 0.12, H + 0.56]) box('#16a877', 0, y, -0.98, W - 0.5, 0.07, 0.06); box(stone, 0, H + 0.75, -1.75, W - 0.34, 0.12, 1.66);
    for (const u of [-3.2, 0.4, 3.6]) { box(yellow, u, H + 0.87, -1.8, 1.1, 0.4, 0.8); cyl(red, u + 0.95, H + 0.87, -1.7, 0.17, 0.17, 0.62); }
    for (const s of [-1, 1]) for (const y of [0.9, 2.3, 3.7]) box(pink, s * (W / 2 + 0.01), y, -1, 0.06, 0.24, 2.8);
    // the low pavilion in front
    { const px = -3.55, pw = 3.1, pz = F + 0.62; box(stone, px, 0, pz, pw, 1.12, 1.25); box('#f3e9da', px, 1.12, pz, pw + 0.14, 0.2, 1.39); for (let i = 0; i < 6; i++) pane(px - 1.2 + i * 0.48, 0.52, pz + 0.65, 0.4, 0.66, 0, '#ffd98a', i % 3 > 0); for (const y of [0.98, 1.05]) stroke([[px - pw / 2, y, pz + 0.64], [px + pw / 2, y, pz + 0.64]], 0.4); }
    // ducts, up the glass and over the edge of the roof
    for (const [u, y0] of [[-4.55, 1.3], [-2.4, 1.3], [3.75, 0]]) {
      const c = new THREE.CatmullRomCurve3([[y0, 0.4], [2, 0.4], [3.6, 0.4], [4.35, 0.26], [4.95, -0.3], [5.12, -0.95], [4.95, -1.6], [H - 0.1, -1.95]].map(([y, o]) => new THREE.Vector3(u, y, F + o)));
      add(new THREE.TubeGeometry(c, 48, 0.27, 16), '#2fb3ae'); for (const y of [y0 + 0.05, 2.35, 3.5]) add(new THREE.TorusGeometry(0.28, 0.045, 8, 24), '#0f7f7c', u, y, F + 0.4, PI / 2);
    }
    // the red gateway
    for (const u of [door - 0.6, door, door + 0.6]) pane(u, 0.68, F + 0.04, 0.55, 1.08, 0, '#ffd98a', true);
    const G = F + 1.05, B = F + 0.35, l = door - 1.35, e = door + 1.6; for (const zz of [G, B]) { bar(red, [l, 0, zz], [l, 3.3, zz], 0.075); bar(red, [e, 0, zz], [e, 1.5, zz], 0.075); bar(red, [l, 1.5, zz], [e + 0.15, 1.5, zz], 0.075); bar(red, [l, 2.5, zz], [e, 1.62, zz], 0.055); bar(red, [l, 1.95, zz], [e - 0.9, 1.5, zz], 0.045); }
    for (const [u, y] of [[l, 3.2], [l, 2.5], [l, 1.5], [e, 1.5], [door + 0.6, 1.5], [door - 0.4, 1.5]]) bar(red, [u, y, B], [u, y, G], 0.055); bar(red, [l - 0.75, 0, G], [l - 0.75, 3.95, G], 0.085);
    for (let i = 0; i < 2; i++) box('#e4e1d8', door, 0, F + 0.5 - i * 0.16, 2.6, 0.05 + i * 0.05, 0.4);
  }
  function rezOne(x, z) {
    at(x, z); block(x, z, 7.2, 5.2); const o = { bay: 0.6, floor: 0.53, each: 2, ww: 0.19, wh: 0.3, piers: false, lines: true };
    mass('#e8a78c', -1.9, 1.6, 0, 3.5, 8, 5, { ...o, trim: '#f4e9dc' }); mass('#fffaf0', 1.7, 1.6, 0.15, 3.5, 9.2, 5, { ...o, bay: 0.58, trim: '#fbf8f0' });
    for (let i = 2; i < 16; i++) { const y = 1.98 + i * 0.53; box('#ffffff', 1.7, y, 2.85, 1.5, 0.05, 0.42); stroke([[0.96, y + 0.24, 3.05], [2.44, y + 0.24, 3.05]], 0.7); for (const k of [0.96, 1.7, 2.44]) stroke([[k, y + 0.03, 3.05], [k, y + 0.24, 3.05]], 0.4); } // balconies
    box('#dbe3e4', -0.1, 0, 0.05, 7.1, 1.6, 5.1); box('#fbf8f0', -0.1, 1.5, 0.05, 7.25, 0.14, 5.25); for (let i = 0; i < 18; i++) { const u = -3.5 + i * 0.4; if (abs(u) > 0.95) pane(u + 0.02, 0.7, 2.62, 0.32, 1.1, 0, '#6b7a83'); stroke([[u - 0.18, 0.04, 2.63], [u - 0.18, 1.5, 2.63]], 0.45); }
    for (const s of [-1, 1]) pane(s * 0.4, 0.62, 2.64, 0.74, 1.1, 0, '#ffd98a', true); box('#2f8f83', 0, 1.42, 3.05, 3, 0.1, 0.9);
    box('#eceae4', -1.9, 9.6, -0.4, 1.4, 0.5, 1.6); box('#eceae4', 1.7, 10.8, -0.4, 1.4, 0.5, 1.6);
  }
  return { panel, empireState, chrysler, timesBuilding, timesSquare, flatiron, oneWorldTrade, launchPad, cnTower, cityHall, nathanPhillipsSquare, rogersCentre, engineering5, engineering7, glassBridge, davisCentre, mathematics, rezOne, crisp };
}

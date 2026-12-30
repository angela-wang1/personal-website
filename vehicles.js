// The ION train in Waterloo, the TTC streetcar in Toronto and New York's yellow cabs, from the proportions of the real ones.
// Each is built from many small parts, then fused into one mesh per colour. x is forward.
import * as THREE from './vendor/three.module.min.js';
const { PI } = Math;
export const LIT = '#33424d'; // glass that lights up from inside at night

export default function vehicles({ part, B, Y, board }) {
  const cut = (pts, d, bevel = 0) => new THREE.ExtrudeGeometry(new THREE.Shape(pts.map((p) => new THREE.Vector2(...p))), { depth: d - bevel * 2, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 3 }).translate(0, 0, -d / 2 + bevel);
  const slim = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  function fuse(build) { // one mesh for each colour
    return (g) => {
      const loose = new THREE.Group(), kinds = new Map(); build(loose); loose.updateMatrixWorld(true);
      for (const m of [...loose.children]) { if (m.material.map) { g.add(m); continue; }
        if (!kinds.has(m.material)) kinds.set(m.material, [[], []]); const q = (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(m.matrix), [p, n] = kinds.get(m.material); p.push(q.attributes.position.array); n.push(q.attributes.normal.array); }
      for (const [mat, [p, n]] of kinds) { const join = (l) => { const o = new Float32Array(l.reduce((a, b) => a + b.length, 0)); let i = 0; for (const a of l) { o.set(a, i); i += a.length; } return new THREE.BufferAttribute(o, 3); }, q = new THREE.BufferGeometry(); q.setAttribute('position', join(p)); q.setAttribute('normal', join(n)); const m = new THREE.Mesh(q, mat); m.castShadow = true; g.add(m); }
    };
  }
  const decal = (g, w, h, x, y, z, paint, back) => { for (const s of back ? [1, -1] : [1]) { const m = board(w, h, paint, 200); m.position.set(x * s, y, z * s); if (s < 0) m.rotation.y = PI; g.add(m); } };

  // five short cars joined by black bellows, low to the ground, with raked glass noses
  const flexity = ({ body, line, low, sign, mark, ink }) => fuse((g) => {
    const W = 1.24, dark = '#20272d', roof = '#4b545b', cars = [2.3, 1.75, 2, 1.75, 2.3], gap = 0.13; let x = -(cars.reduce((a, b) => a + b) + gap * 4) / 2;
    cars.forEach((L, i) => {
      const c = x + L / 2, end = i === 0 ? -1 : i === 4 ? 1 : 0, flat = end ? L - 0.62 : L, m = c - end * 0.31, door = i === 1 || i === 3 ? 0 : end ? end * 0.34 : null;
      part(g, slim(flat, 0.82, W - 0.05), LIT, m, 1.1, 0); part(g, slim(flat, 0.12, W - 0.06), dark, m, 0.23, 0); part(g, slim(flat, 0.12, W), body, m, 1.54, 0); part(g, B(flat, 0.14, W + 0.02), line, m, 1.66, 0); part(g, slim(flat - 0.1, 0.09, W - 0.12), roof, m, 1.76, 0);
      const sides = door === null ? [[m, flat]] : (() => { const l = m - flat / 2, r = m + flat / 2, a = m + door - 0.3, b = m + door + 0.3; return [[(l + a) / 2, a - l], [(b + r) / 2, r - b]]; })();
      for (const [u, w] of sides) { part(g, slim(w, 0.42, W), body, u, 0.49, 0); if (low) part(g, slim(w, 0.05, W + 0.012), low, u, 0.66, 0); part(g, slim(w, 0.02, W + 0.012), dark, u, 0.29, 0); }
      if (door !== null) { part(g, slim(0.6, 1.2, W - 0.02), LIT, m + door, 0.89, 0); for (const u of [-0.3, 0, 0.3]) part(g, slim(0.028, 1.2, W + 0.012), dark, m + door + u, 0.89, 0); for (const u of [-0.05, 0.05]) part(g, slim(0.016, 0.42, W + 0.03), '#f3c93b', m + door + u, 0.86, 0); part(g, slim(0.6, 0.03, W + 0.03), '#d8dcdc', m + door, 0.29, 0); }
      for (let k = 1, n = Math.round(flat / 0.5); k < n; k++) { const u = m - flat / 2 + k * flat / n; if (door === null || Math.abs(u - m - door) > 0.33) part(g, slim(0.03, 0.8, W), dark, u, 1.1, 0); } part(g, slim(flat, 0.022, W), dark, m, 1.32, 0);
      for (let k = 0; k < (end ? 2 : 3); k++) { part(g, B(0.42, 0.14, 0.78), ['#8b959b', '#6e787e', '#9aa4a9'][(k + i) % 3], m - flat * 0.3 + k * flat * 0.3, 1.86, 0); for (let q = -1; q < 2; q++) part(g, slim(0.02, 0.02, 0.7), dark, m - flat * 0.3 + k * flat * 0.3 + q * 0.1, 1.935, 0); }
      if (i % 2 === 0) for (const u of [-0.36, 0.36]) for (const s of [-1, 1]) { part(g, Y(0.17, 0.17, 0.08), '#2b2f36', m + u, 0.17, s * 0.5, PI / 2); part(g, Y(0.07, 0.07, 0.09), '#aab2b5', m + u, 0.17, s * 0.505, PI / 2); }
      if (end) { // the nose
        const o = m + end * flat / 2, turn = (pts) => pts.map(([a, b]) => [a * end, b]);
        part(g, cut(turn([[0, 0.19], [0.62, 0.21], [0.74, 0.36], [0.7, 0.62], [0, 0.7]]), W, 0.03), body, o, 0, 0); part(g, cut(turn([[0, 0.68], [0.68, 0.62], [0.36, 1.42], [0.16, 1.66], [0, 1.68]]), W - 0.05, 0.03), LIT, o, 0, 0);
        for (const s of [-1, 1]) { part(g, cut(turn([[0.56, 0.56], [0.71, 0.56], [0.39, 1.45], [0.17, 1.73], [0, 1.74], [0, 1.6], [0.13, 1.57], [0.3, 1.36]]), 0.05), line, o, 0, s * (W / 2 - 0.01)); part(g, B(0.05, 0.07, 0.2), '#ffffff', o + end * 0.73, 0.49, s * 0.4); part(g, B(0.05, 0.05, 0.12), '#e2483c', o + end * 0.735, 0.38, s * 0.45); part(g, B(0.05, 0.16, 0.05), dark, o + end * 0.48, 1.2, s * 0.68); }
        part(g, slim(0.05, 0.14, 0.7), '#ffb43c', o + end * 0.26, 1.53, 0); part(g, B(0.08, 0.07, 1), dark, o + end * 0.72, 0.24, 0);
      }
      if (i < 4) { part(g, slim(gap, 1.42, W - 0.12), '#15191d', x + L + gap / 2, 0.98, 0); for (const u of [0.03, 0.065, 0.1]) part(g, slim(0.012, 1.42, W - 0.08), '#3a4249', x + L + u, 0.98, 0); }
      x += L + gap;
    });
    // the pantograph
    for (const s of [-0.24, 0.24]) { part(g, slim(0.62, 0.025, 0.025), '#3a4249', 0.2, 2.1, s, 0, 0, 0.62); part(g, slim(0.72, 0.025, 0.025), '#3a4249', 0.13, 2.45, s * 0.6, 0, 0, -0.6); } part(g, slim(0.06, 0.03, 0.95), '#3a4249', -0.17, 2.66, 0); part(g, B(0.4, 0.1, 0.6), '#6e787e', 0.4, 1.9, 0);
    decal(g, 1.1, 0.2, -3.6, 1.36, W / 2 + 0.006, (c) => { c.fillStyle = '#15191d'; c.fillRect(0, 0, 1.1, 0.2); c.fillStyle = '#ffb43c'; c.font = '800 0.15px Overpass'; c.fillText(sign, 0.55, 0.155); }, true);
    decal(g, 0.9, 0.3, 0, 0.49, W / 2 + 0.012, (c) => { c.fillStyle = ink; c.font = '800 0.28px Overpass'; c.fillText(mark, 0.45, 0.25); }, true);
  });
  const ion = flexity({ body: '#fbfcfb', line: '#1c6fd0', sign: '301 Conestoga', mark: 'ION', ink: '#1c6fd0' }), ttc = flexity({ body: '#d9252a', line: '#c41f25', low: '#fbfbf8', sign: '510 Spadina', mark: 'TTC', ink: '#ffffff' });

  const taxi = fuse((g) => { // a Crown Victoria, the shape everybody draws
    const yellow = '#ffc414', dark = '#20272d', chrome = '#c9cfd1', W = 1.22, arch = (c) => Array.from({ length: 9 }, (_, i) => { const t = i / 8 * PI; return [c + Math.cos(t) * 0.3, 0.26 + Math.sin(t) * 0.3]; });
    part(g, cut([[-1.62, 0.3], [-1.66, 0.6], [-1.58, 0.74], [-1.05, 0.79], [0.62, 0.78], [1.32, 0.71], [1.58, 0.62], [1.64, 0.42], [1.6, 0.28], ...arch(1.02), ...arch(-1.02)], W, 0.06), yellow);
    part(g, cut([[-1.12, 0.74], [-0.72, 1.13], [-0.55, 1.17], [0.1, 1.17], [0.26, 1.1], [0.72, 0.74]], W - 0.2, 0.04), LIT); part(g, cut([[-0.8, 1.12], [-0.62, 1.2], [0.12, 1.2], [0.28, 1.12]], W - 0.18, 0.03), yellow);
    for (const s of [-1, 1]) {
      const z = s * (W / 2 - 0.09), post = (pts) => part(g, cut(pts, 0.04), yellow, 0, 0, z); post([[-1.2, 0.76], [-1.02, 0.76], [-0.64, 1.16], [-0.76, 1.16]]); post([[0.7, 0.76], [0.8, 0.76], [0.28, 1.16], [0.2, 1.16]]); post([[-0.24, 0.76], [-0.15, 0.76], [-0.15, 1.16], [-0.23, 1.16]]);
      const f = s * (W / 2 + 0.002); for (const u of [-0.98, -0.2, 0.6]) part(g, slim(0.018, 0.4, 0.012), '#8a6a10', u, 0.55, f); part(g, slim(1.5, 0.045, 0.02), dark, -0.12, 0.42, f); for (const u of [-0.38, 0.42]) part(g, slim(0.13, 0.03, 0.03), dark, u, 0.66, f); part(g, slim(1.42, 0.016, 0.014), '#8a6a10', -0.2, 0.27, f);
      for (const u of [-1.02, 1.02]) { part(g, Y(0.255, 0.255, 0.18), '#2b2f36', u, 0.255, s * 0.53, PI / 2); part(g, Y(0.155, 0.155, 0.19), chrome, u, 0.255, s * 0.532, PI / 2); part(g, Y(0.05, 0.05, 0.2), '#6e787e', u, 0.255, s * 0.534, PI / 2); }
      part(g, B(0.14, 0.09, 0.12), yellow, 0.56, 0.84, s * 0.63); part(g, B(0.05, 0.11, 0.28), '#ffffff', 1.6, 0.58, s * 0.4); part(g, slim(0.05, 0.1, 0.08), '#ff9b3c', 1.58, 0.57, s * 0.57); part(g, B(0.05, 0.13, 0.32), '#d9252a', -1.645, 0.62, s * 0.4);
    }
    part(g, B(0.05, 0.13, 0.42), dark, 1.63, 0.56, 0); for (let i = 0; i < 6; i++) part(g, slim(0.02, 0.11, 0.015), chrome, 1.66, 0.56, -0.17 + i * 0.068); part(g, B(0.1, 0.11, W - 0.04), dark, 1.63, 0.35, 0); part(g, B(0.1, 0.12, W - 0.04), dark, -1.65, 0.38, 0); part(g, slim(0.03, 0.09, 0.26), '#f4f2ec', -1.7, 0.52, 0); for (const s of [-0.3, 0.3]) part(g, slim(0.7, 0.012, 0.012), '#8a6a10', 1.05, 0.757, s, 0, 0, -0.1);
    part(g, B(0.2, 0.12, 0.42), '#ffffff', 0.02, 1.27, 0); part(g, cut([[-0.68, 1.22], [-0.12, 1.22], [-0.12, 1.5], [-0.68, 1.5]], 0.07), dark); for (const u of [-0.6, -0.2]) part(g, slim(0.05, 0.06, 0.4), dark, u, 1.21, 0);
    decal(g, 0.5, 0.22, -0.4, 1.36, 0.04, (c) => { c.fillStyle = '#e2483c'; c.fillRect(0, 0, 0.5, 0.22); c.fillStyle = '#ffffff'; c.font = '800 0.13px Overpass'; c.fillText('THE CATS', 0.25, 0.155, 0.44); }, true);
    decal(g, 0.62, 0.24, 0.2, 0.555, W / 2 + 0.012, (c) => { c.fillStyle = '#17171a'; c.font = '800 0.2px Overpass'; c.fillText('NYC', 0.2, 0.2, 0.36); c.beginPath(); c.arc(0.5, 0.13, 0.1, 0, 7); c.fill(); c.fillStyle = '#ffc414'; c.font = '800 0.16px Overpass'; c.fillText('T', 0.5, 0.19); }, true);
    decal(g, 0.34, 0.09, 0.02, 1.27, 0.216, (c) => { c.fillStyle = '#17171a'; c.font = '800 0.09px Overpass'; c.fillText('7C42', 0.17, 0.076); }, true);
  });
  return { ion, ttc, taxi };
}

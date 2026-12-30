// Trees that grow: a trunk that forks into limbs, branches and twigs, with single leaves at the ends. A few of each kind are grown once and then planted many times.
import * as THREE from './vendor/three.module.min.js';
const { PI, sin, cos, min, max, abs } = Math, V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);

export default function trees(light) { // light: fewer leaves, for phones
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, some = (a, b) => a + (b - a) * rnd();
  function sheet() {
    const p = [], n = [], c = [], put = (v, m, k) => { p.push(v.x, v.y, v.z); n.push(m.x, m.y, m.z); c.push(k.r, k.g, k.b); };
    return { put, geometry() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3)); return g; } };
  }
  const tint = (c, k = 1) => new THREE.Color(c).multiplyScalar(k);
  // a tapering length of wood along a list of points
  function limb(s, pts, r0, r1, sides, bark, snow) {
    const rings = pts.map((p, i) => {
      const t = pts[min(i + 1, pts.length - 1)].clone().sub(pts[max(i - 1, 0)]).normalize(), a = V(abs(t.y) > 0.9 ? 1 : 0, abs(t.y) > 0.9 ? 0 : 1, 0).cross(t).normalize(), b = t.clone().cross(a), r = r0 + (r1 - r0) * i / (pts.length - 1);
      return Array.from({ length: sides }, (_, k) => { const w = k / sides * PI * 2, m = a.clone().multiplyScalar(cos(w)).addScaledVector(b, sin(w)); return [p.clone().addScaledVector(m, r), m]; });
    });
    const col = (m, k) => (snow && m.y > 0.35 ? tint('#ffffff') : tint(bark, 0.86 + (k % 2) * 0.2));
    for (let i = 1; i < rings.length; i++) for (let k = 0; k < sides; k++) { const j = (k + 1) % sides, [a, b, d, e] = [rings[i - 1][k], rings[i - 1][j], rings[i][j], rings[i][k]]; for (const q of [a, d, b, a, e, d]) s.put(...q, col(q[1], k)); }
  }
  // one leaf: pointed at both ends and folded a little along its vein
  function leaf(s, at, dir, size, wide, normal, c, round) {
    const side = dir.clone().cross(V(some(-1, 1), some(-1, 1), some(-1, 1))).normalize(), lift = side.clone().cross(dir), mid = at.clone().addScaledVector(dir, size * 0.42), tip = at.clone().addScaledVector(dir, size), l = mid.clone().addScaledVector(side, wide).addScaledVector(lift, wide * 0.3), r = mid.clone().addScaledVector(side, -wide).addScaledVector(lift, wide * 0.3);
    if (round) { // rounder, with a real leaf's outline
      const on = (u, w) => at.clone().addScaledVector(dir, size * u).addScaledVector(side, w).addScaledVector(lift, abs(w) * 0.35), e = c.clone().multiplyScalar(0.9);
      for (const w of [wide, -wide]) { const a = on(0.24, w * 0.95), b = on(0.62, w * 0.85), k = w > 0 ? c : e; for (const q of [at, a, b, at, b, tip]) s.put(q, normal, k); } return;
    }
    for (const q of [at, l, tip]) s.put(q, normal, c); const d = c.clone().multiplyScalar(0.9); for (const q of [at, tip, r]) s.put(q, normal, d);
  }
  const bend = (d, spread, roll) => { const a = V(1, 0, 0).cross(d).lengthSq() > 0.01 ? V(1, 0, 0).cross(d).normalize() : V(0, 0, 1); return d.clone().applyAxisAngle(a, spread).applyAxisAngle(d, roll).normalize(); };

  function broadleaf({ height = 1.15, spread = 0.6, reach = 0.8, forks = 4, levels = 3, bark = '#7d6350', leaves = 9, size = 0.24, wide = 0.075, lift = 0.12, snow = false, far = false }) {
    const wood = sheet(), green = sheet(), tips = [];
    (function grow(p, d, len, r, level) {
      const joints = level < 2 && !far ? 3 : 2, pts = [p.clone()], q = p.clone(), dir = d.clone();
      for (let i = 1; i <= joints; i++) { q.addScaledVector(dir, len / joints); pts.push(q.clone()); dir.add(V(some(-0.16, 0.16), lift * 0.5, some(-0.16, 0.16))).normalize(); }
      const end = level >= levels, thin = end ? 0.009 : r * 0.66; limb(wood, pts, r, thin, far ? 3 : level ? (level > 1 ? 3 : 5) : 7, bark, snow);
      if (!level) for (let i = 0; i < 5; i++) { const a = i / 5 * PI * 2 + some(0, 0.5); if (!far) limb(wood, [p.clone().add(V(0, 0.22, 0)), p.clone().add(V(cos(a) * r * 1.9, -0.02, sin(a) * r * 1.9))], r * 0.62, r * 0.2, 4, bark); } // roots
      if (end) { tips.push([pts, dir]); return; }
      const n = level ? (far ? 2 : 3) : forks, roll = some(0, 6);
      for (let i = 0; i < n; i++) grow(i && level ? pts[joints - 1].clone().lerp(q, some(0.2, 1)) : q, bend(dir, (level ? some(0.4, 0.85) : some(0.75, 1.15)) * spread * (level === 0 && !i ? 0.35 : 1.15), roll + i / n * PI * 2 + some(-0.4, 0.4)).add(V(0, lift, 0)).normalize(), len * reach * some(0.8, 1.1), r * (level ? 0.6 : 0.58), level + 1);
    })(V(0, -0.03, 0), V(some(-0.05, 0.05), 1, some(-0.05, 0.05)).normalize(), height, height * 0.105, 0);
    const mid = tips.reduce((a, [pts]) => a.add(pts[pts.length - 1]), V()).multiplyScalar(1 / tips.length), out = max(...tips.map(([pts]) => pts[pts.length - 1].distanceTo(mid)));
    for (const [pts, dir] of tips) for (let i = 0; i < leaves; i++) {
      const at = pts[0].clone().lerp(pts[pts.length - 1], some(0.15, 1.08)), d = V(some(-1, 1), some(-0.75, 0.7), some(-1, 1)).add(dir.clone().multiplyScalar(0.7)).normalize(); at.addScaledVector(d, size * 0.35);
      const from = at.clone().sub(mid), deep = min(1, from.length() / out); leaf(green, at, d, size * some(0.75, 1.25), wide * some(0.8, 1.2), from.normalize().addScaledVector(d, 0.35).add(V(0, 0.25, 0)).normalize(), tint('#ffffff', 0.76 + deep * 0.24 + some(-0.1, 0.1)), !far);
    }
    return { wood: wood.geometry(), leaf: leaves ? green.geometry() : null };
  }
  function spruce(far) { // whorls of drooping boughs, each fringed with needles, a little snow lying on top
    const wood = sheet(), green = sheet(), H = 3.9, rows = far ? 9 : 13; limb(wood, [V(0, -0.03, 0), V(0, H * 0.5, 0), V(0, H, 0)], 0.12, 0.012, far ? 4 : 6, '#6d5646');
    for (let i = 0; i < rows; i++) {
      const t = i / rows, y = 0.5 + t * (H - 0.6), L = (1 - t) ** 0.85 * 1.2 + 0.12, n = far ? 6 : 8;
      for (let k = 0; k < n; k++) {
        const a = k / n * PI * 2 + i * 0.7 + some(-0.15, 0.15), l = L * some(0.85, 1.1), o = V(cos(a), 0, sin(a)), on = (u) => V(o.x * l * u, y - l * 0.34 * u + l * 0.12 * u * u, o.z * l * u), side = V(-o.z, 0, o.x), m = far ? 4 : 6; limb(wood, [on(0), on(0.95)], 0.022, 0.006, 3, '#6d5646');
        for (let j = 0; j <= m; j++) for (const s of j === m ? [0] : [-1, 1]) { const u = 0.16 + j / m * 0.78, white = rnd() < 0.34; leaf(green, on(u), o.clone().multiplyScalar(0.75).addScaledVector(side, s * 0.8).add(V(0, some(-0.35, 0.02), 0)).normalize(), (far ? 0.42 : 0.33) * (1.1 - u * 0.4) * min(1, l + 0.35), far ? 0.075 : 0.05, V(o.x * 0.6, 0.8, o.z * 0.6).normalize(), white ? tint('#f4f8fa') : tint(['#4d7a5c', '#5b8a66', '#416b52'][(i + j + k) % 3])); }
      }
    }
    for (let i = 0; i < 4; i++) leaf(green, V(0, H - 0.2, 0), V(cos(i * 1.6) * 0.25, 1, sin(i * 1.6) * 0.25).normalize(), 0.3, 0.03, UP, tint('#5b8a66'));
    return { wood: wood.geometry(), leaf: green.geometry() };
  }
  const k = light ? 0.7 : 1, L = (n) => Math.round(n * k), S = 1 / Math.sqrt(k), sorts = {
    maple: [{ height: 1.15, leaves: L(17) }, { height: 1.3, spread: 0.52, leaves: L(17) }, { height: 1.05, spread: 0.68, forks: 5, reach: 0.78, leaves: L(14) }].map((o) => ({ ...o, size: 0.23 * S, wide: 0.08 * S })),
    cherry: [{ height: 0.95, spread: 0.8, lift: 0.05, forks: 5, reach: 0.88, leaves: L(16) }, { height: 1, spread: 0.74, lift: 0.08, forks: 4, reach: 0.9, leaves: L(19) }].map((o) => ({ ...o, bark: '#6b5049', size: 0.17 * S, wide: 0.075 * S })),
    bare: [{ height: 1.1, leaves: 0, snow: true, spread: 0.55, reach: 0.82 }, { height: 1.2, leaves: 0, snow: true, spread: 0.65 }].map((o) => ({ ...o, bark: '#75645a' })),
  }, grown = {};
  for (const [name, list] of Object.entries(sorts)) { grown[name] = list.map(broadleaf); grown[name + 'Far'] = [broadleaf({ ...list[0], far: true, leaves: list[0].leaves && 24, size: 0.34, wide: 0.13 })]; }
  grown.spruce = [spruce(false)]; grown.spruceFar = [spruce(true)];
  return grown;
}

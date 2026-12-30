// Round, leafy trees: a short trunk under a full crown of single leaves, and spruces for the snow. A few of each kind are made once and then planted many times.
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
  // a short trunk under a full round crown: soft mounds of foliage, covered in single leaves that lie over each other like shingles
  function broadleaf({ trunk = 0.75, round = 1.25, squash = 0.86, mounds = 7, bark = '#7d6350', leaves = 520, size = 0.24, wide = 0.085, snow = false, far = false }) {
    const wood = sheet(), green = sheet(), H = round * squash, mid = V(0, trunk + H * 0.82, 0), r = round * 0.115, lean = V(some(-0.08, 0.08), 0, some(-0.08, 0.08));
    limb(wood, [V(0, -0.03, 0), V(0, 0.16, 0), V(lean.x, trunk * 0.7, lean.z), V(lean.x * 2, trunk + H * 0.5, lean.z * 2)], r * 1.35, r * 0.6, far ? 5 : 8, bark);
    if (!far) for (let i = 0; i < 4; i++) { const a = i / 4 * PI * 2 + some(0, 0.6), o = V(cos(a), 0, sin(a)); limb(wood, [V(lean.x, trunk * 0.72, lean.z), o.clone().multiplyScalar(round * 0.26).setY(trunk + H * 0.16), o.clone().multiplyScalar(round * 0.5).setY(trunk + H * 0.5)], r * 0.55, r * 0.25, 5, bark); }
    // one big mound in the middle and smaller ones around it, kept close so the whole stays round
    const lobes = [[mid, round * 0.84]]; for (let i = 0; i < mounds; i++) { const a = i * 2.4 + some(-0.3, 0.3), y = 0.75 - 1.25 * (i + 0.5) / mounds, w = Math.sqrt(1 - y * y); lobes.push([mid.clone().add(V(cos(a) * w * round * 0.52, y * H * 0.56, sin(a) * w * round * 0.52)), round * some(0.46, 0.56)]); }
    const shade = (at, k = 1) => { const t = min(1, max(0, (at.y - mid.y) / H * 0.5 + 0.5)); return snow && rnd() < t * t * 1.1 ? tint('#ffffff', 0.98) : (snow ? tint('#7f9f86') : tint('#ffffff')).multiplyScalar((0.72 + t * 0.28) * k); }; // darker underneath
    const out = (at, c) => at.clone().sub(c).normalize().multiplyScalar(0.55).add(at.clone().sub(mid).normalize().multiplyScalar(0.6)).add(V(0, 0.15, 0)).normalize();
    for (const [c, R] of lobes) { // what is behind the leaves
      const g = new THREE.IcosahedronGeometry(1, far ? 1 : 2), q = g.attributes.position; for (let i = 0; i < q.count; i++) { const at = V().fromBufferAttribute(q, i).multiply(V(R, R * squash, R)).multiplyScalar(0.95).add(c); s0(at, c); } g.dispose();
    }
    function s0(at, c) { const t = min(1, max(0, (at.y - mid.y) / H * 0.5 + 0.5)); green.put(at, out(at, c), (snow ? tint('#7f9f86').lerp(tint('#ffffff'), t * 0.6) : tint('#ffffff')).multiplyScalar(0.64 + t * 0.24)); }
    for (let n = 0, tries = 0; n < leaves && tries < leaves * 6; tries++) {
      const [c, R] = lobes[tries % lobes.length], y = some(-1, 1), a = some(0, PI * 2), w = Math.sqrt(1 - y * y), u = V(cos(a) * w, y, sin(a) * w), at = u.clone().multiply(V(R, R * squash, R)).add(c);
      if (lobes.some(([d, Q]) => d !== c && at.clone().sub(d).divide(V(Q, Q * squash, Q)).length() < 0.93)) continue; n++;
      const d = V(some(-1, 1), some(-1, 0.45), some(-1, 1)); d.addScaledVector(u, -d.dot(u)).normalize().addScaledVector(u, some(0.12, 0.5)).normalize();
      leaf(green, at.addScaledVector(d, -size * 0.4), d, size * some(0.75, 1.2), wide * some(0.85, 1.2), out(at, c), shade(at, some(0.88, 1.06)), true);
    }
    return { wood: wood.geometry(), leaf: green.geometry() };
  }
  function spruce(far) { // whorls of drooping boughs, each fringed with needles, a little snow lying on top
    const wood = sheet(), green = sheet(), H = 3.3, rows = far ? 10 : 14; limb(wood, [V(0, -0.03, 0), V(0, H * 0.5, 0), V(0, H, 0)], 0.12, 0.012, far ? 4 : 6, '#6d5646');
    for (let i = 0; i < rows; i++) {
      const t = i / rows, y = 0.42 + t * (H - 0.55), L = Math.sqrt(1 - t * t) * (0.72 + 0.28 * min(1, t * 5)) * 1.12 + 0.1, n = far ? 7 : 10;
      for (let k = 0; k < n; k++) {
        const a = k / n * PI * 2 + i * 0.7 + some(-0.15, 0.15), l = L * some(0.85, 1.1), o = V(cos(a), 0, sin(a)), on = (u) => V(o.x * l * u, y - l * 0.34 * u + l * 0.12 * u * u, o.z * l * u), side = V(-o.z, 0, o.x), m = far ? 4 : 6; limb(wood, [on(0), on(0.95)], 0.022, 0.006, 3, '#6d5646');
        for (let j = 0; j <= m; j++) for (const s of j === m ? [0] : [-1, 1]) { const u = 0.16 + j / m * 0.78, white = rnd() < 0.34; leaf(green, on(u), o.clone().multiplyScalar(0.75).addScaledVector(side, s * 0.8).add(V(0, some(-0.35, 0.02), 0)).normalize(), (far ? 0.46 : 0.36) * (1.1 - u * 0.4) * min(1, l + 0.35), far ? 0.12 : 0.085, V(o.x * 0.6, 0.8, o.z * 0.6).normalize(), white ? tint('#f4f8fa') : tint(['#4d7a5c', '#5b8a66', '#416b52'][(i + j + k) % 3]), true); }
      }
    }
    for (let i = 0; i < 4; i++) leaf(green, V(0, H - 0.2, 0), V(cos(i * 1.6) * 0.25, 1, sin(i * 1.6) * 0.25).normalize(), 0.3, 0.03, UP, tint('#5b8a66'));
    return { wood: wood.geometry(), leaf: green.geometry() };
  }
  const k = light ? 0.7 : 1, L = (n) => Math.round(n * k), S = 1 / Math.sqrt(k), sorts = {
    maple: [{}, { round: 1.35, squash: 0.92, trunk: 0.8 }, { round: 1.4, squash: 0.78, mounds: 8, trunk: 0.7 }],
    cherry: [{ round: 1.35, squash: 0.74, mounds: 8 }, { round: 1.25, squash: 0.8 }].map((o) => ({ ...o, bark: '#6b5049', size: 0.19, wide: 0.085, leaves: 620 })),
    bare: [{ round: 1.15 }, { round: 1.25, squash: 0.92 }].map((o) => ({ ...o, bark: '#75645a', snow: true })),
  }, grown = {};
  for (const [name, list] of Object.entries(sorts)) { grown[name] = list.map((o) => broadleaf({ ...o, leaves: L(o.leaves || 520), size: (o.size || 0.24) * S, wide: (o.wide || 0.085) * S })); grown[name + 'Far'] = [broadleaf({ ...list[0], far: true, mounds: 5, leaves: L(110), size: 0.36, wide: 0.14 })]; }
  grown.spruce = [spruce(false)]; grown.spruceFar = [spruce(true)];
  return grown;
}

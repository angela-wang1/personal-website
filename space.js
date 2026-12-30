// The end of the walk: a rocket, and the quiet dark it flies into. Everything here follows u, how far through the launch the scroll is
// (0 at the pad, 1 out among the stars), so it plays forwards and backwards.
import * as THREE from './vendor/three.module.min.js';
const { PI, sin, cos, min, max, floor, sqrt } = Math;
const clamp = (v, a, b) => max(a, min(b, v)), smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const HIGH = 300; // how far up the space scene is
export const PAD = { x: 118.2, z: -9.2 };
const height = (u) => 42 * clamp((u - 0.13) / 0.29, 0, 1) ** 2 + (HIGH - 42) * smooth(0.4, 0.78, u);

export default function makeSpace({ scene, part, pen, light, night, soft }) {
  /* ---------- the rocket: a round body, three fins and a glass dome for the cat ---------- */
  const ship = new THREE.Group(), turn = (pts) => new THREE.LatheGeometry(pts.map((p) => new THREE.Vector2(...p)), 48);
  const red = '#d8564a', white = '#fbf7ee', grey = '#8f9698';
  part(ship, turn([[0, 0.75], [0.8, 0.75], [1.12, 1.15], [1.42, 1.9], [1.56, 2.75], [1.6, 3.3], [0, 3.3]]), white); part(ship, turn([[1.59, 2.84], [1.61, 3], [1.62, 3.16]]), red);
  part(ship, turn([[0.82, 0.72], [0.66, 0.4], [0.86, 0.2], [0.6, 0.24], [0.5, 0.72]]), grey); part(ship, new THREE.TorusGeometry(1.61, 0.09, 12, 56), red, 0, 3.32, 0, PI / 2);
  const fin = new THREE.ExtrudeGeometry(new THREE.Shape([[1.0, 1.15], [1.42, 2.05], [2.1, 1.3], [2.3, 0.1], [1.9, 0.1], [1.55, 0.62]].map((p) => new THREE.Vector2(...p))), { depth: 0.16, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 2 }).translate(0, 0, -0.08);
  for (const a of [0.12, PI - 0.12, PI / 2]) part(ship, fin, red, 0, 0, 0, 0, a);
  for (const x of [-0.62, 0, 0.62]) { const z = sqrt(1.5 * 1.5 - x * x); part(ship, new THREE.TorusGeometry(0.19, 0.05, 10, 28), grey, x, 2.28, z - 0.02, -0.2, x / 1.5); part(ship, new THREE.CircleGeometry(0.18, 24), '#3d5563', x, 2.28, z - 0.02, -0.2, x / 1.5); }
  const dome = new THREE.Group(); dome.position.set(1.56, 3.34, 0); ship.add(dome); // hinged on the right
  const glass = new THREE.Mesh(new THREE.SphereGeometry(1.6, 48, 24, 0, PI * 2, 0, PI / 2).scale(1, 1.42, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { night },
    blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
    vertexShader: 'varying vec3 n, e; void main(){ vec4 p = modelViewMatrix * vec4(position, 1.); n = normalMatrix * normal; e = -p.xyz; gl_Position = projectionMatrix * p; }',
    fragmentShader: `uniform float night; varying vec3 n, e; void main(){ vec3 N = normalize(n); float f = 1. - abs(dot(N, normalize(e))), rim = smoothstep(.72, .9, f), shine = smoothstep(.965, .985, dot(abs(N), normalize(vec3(.55, .55, .63))));
      gl_FragColor = vec4(mix(mix(vec3(.62, .8, .86), vec3(.35, .45, .75), night), mix(vec3(.05), vec3(.8), night), rim), .1 + rim * .75 + shine * .3 * step(0., N.x)); }` }));
  glass.position.x = -1.56; glass.renderOrder = 6; dome.add(glass); part(dome, new THREE.SphereGeometry(0.15, 16, 12), red, -1.56, 2.32, 0);
  const flame = new THREE.Group(); flame.position.y = 0.3; ship.add(flame);
  for (const [r, h, c] of [[0.6, 2.6, '#f08a3c'], [0.36, 1.7, '#ffe08a']]) { const m = new THREE.Mesh(turn([[0, -h], [r * 0.45, -h * 0.62], [r, -h * 0.16], [r * 0.8, 0], [0, 0]]), pen(new THREE.MeshBasicMaterial({ color: c, side: THREE.DoubleSide }))); m.position.z = r < 0.5 ? 0.3 : 0; flame.add(m); }
  ship.position.set(PAD.x, 0, PAD.z); scene.add(ship);

  /* ---------- smoke, placed by u so that it billows out and is drawn back in ---------- */
  const N = 46, puffs = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 20, 14), pen(new THREE.MeshLambertMaterial({ color: '#ffffff', emissive: '#8f8f96', emissiveIntensity: 0.4 })), N), m4 = new THREE.Matrix4(); puffs.position.set(PAD.x, 0, PAD.z); puffs.frustumCulled = false; scene.add(puffs);
  function smoke(u, t) {
    for (let i = 0; i < N; i++) {
      const low = i < 24, born = low ? 0.1 + i * 0.0025 : 0.135 + (i - 24) * 0.0125, age = clamp((u - born) / (low ? 0.24 : 0.16), 0, 1), a = i * 2.4, k = age ? (low ? 1.5 : 1.15) * smooth(0, 0.3, age) * (1 - smooth(0.45, 1, age)) * (0.7 + (i % 5) * 0.12) : 0;
      const r = low ? 0.7 + 5.2 * sqrt(age) * (0.6 + (i % 3) * 0.25) : 0.3 + age * 1.4;
      m4.makeScale(k, k, k).setPosition(cos(a) * r, (low ? k * 0.7 + age * 1.6 : height(born) - 1 + age) + sin(t * 1.3 + i) * 0.06, sin(a) * r * 0.75); puffs.setMatrixAt(i, m4);
    }
    puffs.visible = u > 0.09 && u < 0.6; puffs.instanceMatrix.needsUpdate = true;
  }

  /* ---------- far away: stars, a ringed planet, a small blue one, and now and then a comet ---------- */
  const sky = new THREE.Group(); scene.add(sky); let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647, px = min(devicePixelRatio, 2);
  // mostly faint pinpricks, a few brighter ones, and a denser haze of them across the sky like the Milky Way
  const star = (() => { // a hard bright point in a faint glow
    const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), f = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    for (const [at, a] of [[0, 1], [0.16, 1], [0.3, 0.32], [0.55, 0.08], [1, 0]]) f.addColorStop(at, `rgba(255,255,255,${a})`);
    g.fillStyle = f; g.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(c);
  })();
  const tones = ['#ffffff', '#cdd9ff', '#fff1dc', '#ffdcc0', '#e6ecff'].map((c) => new THREE.Color(c));
  const field = (n, size, low, high, band) => {
    const p = [], q = []; for (let i = 0; i < n; i++) {
      const u = (rnd() - 0.5) * 2.6, v = band ? u * 0.42 + 0.1 + (rnd() + rnd() + rnd() - 1.5) * 0.2 : (rnd() - 0.5) * 1.6, a = u - PI / 2, k = low + (high - low) * rnd() ** 4, c = tones[floor(rnd() * 5)];
      p.push(cos(a) * cos(v) * 260, sin(v) * 260, sin(a) * cos(v) * 260); q.push(c.r * k, c.g * k, c.b * k);
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(q, 3));
    const m = new THREE.Points(g, new THREE.PointsMaterial(light({ map: star, vertexColors: true, sizeAttenuation: false, fog: false, size: size * px }))); m.frustumCulled = false; sky.add(m); return m;
  };
  const stars = [field(1500, 2.2, 0.15, 1.6), field(320, 3.2, 0.3, 2.2), field(40, 5.5, 1.2, 3.5), field(2600, 1.8, 0.1, 0.8, true)];
  const painted = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d')); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return pen(new THREE.MeshLambertMaterial({ map: t, fog: false })); };
  const ringed = new THREE.Group(), blue = new THREE.Group(); scene.add(ringed, blue);
  ringed.add(new THREE.Mesh(new THREE.SphereGeometry(9, 64, 40), painted(256, 256, (x) => { let y = 0; const cs = ['#e9c9a0', '#dba982', '#f0dcb8', '#cf8f78', '#ecd0a4', '#d99b84', '#f3e3c4']; for (let i = 0; y < 256; i++) { const h = 10 + rnd() * 26; x.fillStyle = cs[i % 7]; x.fillRect(0, y, 256, h + 1); y += h; } })));
  for (const [a, b, c] of [[11.6, 13.4, '#e6d2ad'], [13.8, 16.6, '#c9a78c']]) { const r = new THREE.Mesh(new THREE.RingGeometry(a, b, 96), pen(new THREE.MeshLambertMaterial({ color: c, side: THREE.DoubleSide, fog: false, emissive: c, emissiveIntensity: 0.18 }))); r.rotation.x = PI / 2; ringed.add(r); } ringed.rotation.set(0.42, 0, -0.32);
  blue.add(new THREE.Mesh(new THREE.SphereGeometry(5, 48, 32), painted(512, 256, (x) => { x.fillStyle = '#5fa3c4'; x.fillRect(0, 0, 512, 256); for (let i = 0; i < 26; i++) { const u = rnd() * 512, v = 50 + rnd() * 150; x.fillStyle = i % 3 ? '#8dbb72' : '#d9c890'; for (let k = 0; k < 7; k++) { x.beginPath(); x.ellipse(u + (rnd() - 0.5) * 50, v + (rnd() - 0.5) * 34, 8 + rnd() * 18, 6 + rnd() * 13, rnd() * 3, 0, 7); x.fill(); } } x.fillStyle = '#f7f7f2'; x.fillRect(0, 0, 512, 20); x.fillRect(0, 240, 512, 16); }))); blue.rotation.z = 0.35;
  const comets = Array.from({ length: 3 }, (_, i) => { // a bright head and a tail that thins away
    const g = new THREE.Group(), L = 15 + i * 4, tail = new THREE.BufferGeometry(); tail.setAttribute('position', new THREE.Float32BufferAttribute([0, 0.11, 0, 0, -0.11, 0, -L, 0, 0], 3)); tail.setAttribute('color', new THREE.Float32BufferAttribute([0.8, 0.85, 1, 0.8, 0.85, 1, 0, 0, 0], 3));
    const m = new THREE.Mesh(tail, new THREE.MeshBasicMaterial(light({ map: null, vertexColors: true, color: new THREE.Color(2.2, 2.2, 2.2), side: THREE.DoubleSide, fog: false }))), head = new THREE.Sprite(new THREE.SpriteMaterial(light({ map: soft, color: new THREE.Color(4, 4, 4), fog: false }))); head.scale.setScalar(0.9); g.add(m, head); scene.add(g); return { g, m, head, every: 7 + i * 4.5, phase: 3 + i * 2.7 };
  });

  const seat = new THREE.Vector3(0, 3.12, 0.12), yaw = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), 0.38), from = new THREE.Vector3();
  return {
    ship,
    update(u, t, tall, calm, eye) {
      const float = smooth(0.7, 0.92, u), rumble = calm ? 0 : smooth(0.1, 0.13, u) * (1 - smooth(0.22, 0.4, u)), lit = smooth(0.1, 0.135, u);
      ship.position.set(PAD.x + sin(t * 71) * 0.035 * rumble, height(u) + (calm ? 0 : sin(t * 0.8) * 0.4 * float) + 0.14, PAD.z); ship.rotation.set(0.12 * float, (calm ? 0 : sin(t * 0.37) * 0.16) * float, -0.36 * float + (calm ? 0 : sin(t * 0.53) * 0.05 * float));
      dome.rotation.z = -1.5 * (1 - smooth(0.075, 0.105, u)); flame.visible = lit > 0; const k = lit * (1 - 0.62 * float) * (calm ? 1 : 1 + sin(t * 43) * 0.07 + sin(t * 29) * 0.06); flame.scale.set(0.7 + 0.3 * k, max(0.01, k), 0.7 + 0.3 * k);
      ship.updateMatrixWorld(); smoke(u, t);
      const dark = smooth(0.5, 0.74, u); sky.visible = dark > 0; sky.position.copy(eye); stars.forEach((s, i) => { s.material.opacity = dark * (calm ? 0.9 : 0.82 + sin(t * (0.9 + i * 0.6)) * 0.14); });
      const far = u > 0.6, z = PAD.z - 95; ringed.visible = blue.visible = far; ringed.position.set(PAD.x + (tall ? 10 : 42), HIGH + (tall ? 21 : 24), z); blue.position.set(PAD.x - (tall ? 11 : 24), HIGH - (tall ? 21 : 21), z);
      if (!calm) { ringed.children[0].rotation.y = t * 0.05; blue.children[0].rotation.y = t * 0.08; } ringed.scale.setScalar(tall ? 0.3 : 0.42); blue.scale.setScalar(tall ? 0.36 : 0.44);
      for (const c of comets) {
        const n = floor((t + c.phase) / c.every), s = ((t + c.phase) % c.every) / 2.6, h = (k) => { const q = sin(n * 12.9 + k * 78.2 + c.every) * 43758.5; return q - floor(q); }; c.g.visible = far && !calm && s < 1; if (!c.g.visible) continue;
        const dir = h(1) < 0.5 ? -1 : 1, a = -(0.22 + h(2) * 0.4), w = tall ? 34 : 74, x = (s * 2 - 1) * w * dir, y = (tall ? 14 : 8) + h(3) * 22 + (s - 0.5) * 2 * w * Math.tan(a) * 0.7;
        c.g.position.set(PAD.x - 6 + x, HIGH + y, z + 20); c.g.rotation.z = Math.atan2(Math.tan(a) * 0.7, dir); c.m.material.opacity = c.head.material.opacity = sin(PI * s) * dark;
      }
    },
    // where the cat is: a hop from the end of the path into the seat, then along for the ride
    carry(cat, u, start) {
      const c = clamp((u - 0.015) / 0.06, 0, 1); from.copy(seat).applyMatrix4(ship.matrixWorld); if (!c) return;
      cat.position.lerpVectors(start, from, c); cat.position.y += sin(PI * c) * 1.9; if (c === 1) cat.quaternion.copy(ship.quaternion).multiply(yaw); else cat.rotation.set(-sin(PI * 2 * c) * 0.3, cat.rotation.y + (0.38 - cat.rotation.y) * c, 0);
    },
    HIGH, height,
  };
}

// Water that moves, grass with blades in it, soft clouds, and Niagara Falls.
import * as THREE from './vendor/three.module.min.js';
const { PI, sin, cos, min, max, abs, floor } = Math;

export const tide = { value: 0 }; // seconds, for everything that flows
const NOISE = `
  uniform float tide;
  float chance(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float cloudy(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(chance(i), chance(i + vec2(1., 0.)), f.x), mix(chance(i + vec2(0., 1.)), chance(i + vec2(1., 1.)), f.x), f.y); }`;
const flow = (m, main) => { // adds a few lines to a material's own colour. vAt is the place in the world, which the pen passes along
  m.onBeforeCompile = (sh) => { sh.uniforms.tide = tide; sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>' + NOISE).replace('#include <color_fragment>', '#include <color_fragment>\n' + main); }; return m;
};

// the surface: clear enough to see the bottom, with crests that wander across it
export const surface = () => flow(new THREE.MeshLambertMaterial({ color: '#3d8db6', transparent: true, opacity: 0.5 }), `
  { vec2 w = vAt.xz; float far = smoothstep(.15, .8, fwidth(w.y * 3.)), swell = cloudy(w * vec2(.16, .34) + vec2(tide * .05, -tide * .03));
    float crest = sin(w.y * 3. + sin(w.x * .5 + tide * .4) * 2.1 + sin(w.x * 1.6 - tide * .6) * .55 - tide * .9), broken = smoothstep(.42, .72, cloudy(w * vec2(.55, 1.5) + vec2(-tide * .12, tide * .09)));
    float line = smoothstep(.92, 1., crest) * broken * (1. - far);
    diffuseColor.rgb = mix(diffuseColor.rgb, mix(vec3(.12, .36, .52), vec3(.36, .66, .78), swell), .55); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.86, .95, .99), line * .65); diffuseColor.a += line * .4 + (swell - .5) * .12; }`);
// the ground: blades of grass wherever it is green, and light playing over the bottom where it is under water
export const ground = () => flow(new THREE.MeshLambertMaterial({ vertexColors: true }), `
  { vec2 w = vAt.xz; float green = smoothstep(.05, .2, vColor.g - max(vColor.r, vColor.b) + .1 * step(vColor.r, vColor.g)), near = 1. - smoothstep(.25, 1.1, fwidth(w.x * 6.));
    if (vAt.y > -.2 && green > .01) {
      float patches = cloudy(w * .55) * .6 + cloudy(w * 1.7 + 9.) * .4, blades = 0.;
      for (int i = 0; i < 3; i++) { float k = float(i); vec2 q = w * vec2(6. + k * 1.7, 2.3 + k * .5) + k * 17.; q.x += sin(q.y * 1.3 + k) * .25; vec2 c = floor(q), f = fract(q) - .5; float r = chance(c); f.x += (r - .5) * .5 + f.y * (r - .5) * .7; blades += smoothstep(.13, .02, abs(f.x)) * smoothstep(.5, .1, abs(f.y)) * (r > .5 ? 1. : -.8) * step(.25, fract(r * 7.)); }
      diffuseColor.rgb *= 1. + green * ((patches - .5) * .34 + blades * .17 * near); }
    float under = smoothstep(-.45, -.9, vAt.y) * smoothstep(-2.2, -1.2, vAt.y); if (under > 0.) { vec2 q = w * 1.5 + vec2(sin(w.y * 1.4 + tide * .5), cos(w.x * 1.3 - tide * .4)) * .35; float net = abs(cloudy(q + tide * .08) - cloudy(q * 1.1 - tide * .07 + 5.)); diffuseColor.rgb += under * smoothstep(.09, 0., net) * .16 * near; } }`);

// a tuft of grass, five blades leaning apart
export function tuft() {
  const p = [], n = []; for (let i = 0; i < 6; i++) { const a = i * 2.4, h = 0.2 + (i % 3) * 0.07, r = 0.03 + (i % 2) * 0.03, x = cos(a) * r, z = sin(a) * r, l = 0.1 + (i % 3) * 0.03; p.push(x - sin(a) * 0.017, 0, z + cos(a) * 0.017, x + sin(a) * 0.017, 0, z - cos(a) * 0.017, x + cos(a) * l, h, z + sin(a) * l); for (let k = 0; k < 3; k++) n.push(0, 1, 0); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n, 3)); return g;
}

// clouds: soft white blurs, a little blue underneath, with no outline
let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
export function blur(shape) { // shape(put): put(x, y, radius, strength) in a box of 2 by 1
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d'); shape((u, v, r, a, tone = 255) => { const X = u * 256, Y = v * 256, R = r * 256, g = x.createRadialGradient(X, Y, 0, X, Y, R), t = tone === 255 ? '255,255,255' : tone; g.addColorStop(0, `rgba(${t},${a})`); g.addColorStop(0.45, `rgba(${t},${a * 0.55})`); g.addColorStop(1, `rgba(${t},0)`); x.fillStyle = g; x.fillRect(X - R, Y - R, R * 2, R * 2); });
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
export const cloudShapes = () => Array.from({ length: 4 }, () => blur((put) => {
  const hump = Array.from({ length: 6 }, () => [0.5 + rnd(), 0.12 + rnd() * 0.24]);
  const top = (u) => max(0.05, ...hump.map(([c, h]) => h * max(0, 1 - ((u - c) / 0.34) ** 2)));
  for (let i = 0; i < 34; i++) { const u = 0.28 + rnd() * 1.44; put(u, 0.68 + rnd() * 0.06, 0.12 + rnd() * 0.1, 0.2 * max(0, 1 - ((u - 1) / 0.8) ** 2), '176,202,222'); }
  for (let i = 0; i < 90; i++) { const u = 0.26 + rnd() * 1.48, edge = max(0, 1 - ((u - 1) / 0.78) ** 2), r = 0.07 + rnd() * 0.1; put(u, 0.64 - rnd() * top(u) * 1.15, r * (0.6 + edge * 0.6), 0.3 * edge); }
}));

// Niagara: the Horseshoe Falls. Heights and widths are squeezed, but the bend, the green lip and the mist are the real thing
export const FALLS = { H: 6.2, W: 7, D: 5.8 };
export function horseshoe(X, Z, { H, W, D }) {
  const lip = (t) => { const a = PI * (1 - t); return [X + cos(a) * W * (1 + 0.06 * sin(t * 17)), Z - sin(a) ** 0.8 * D * (1 + 0.05 * sin(t * 23 + 1))]; }; // t from west to east around the bend
  const sheet = (n, m, f, c, way = 1) => { const p = [], k = [], uv = [], ix = [], col = new THREE.Color(); for (let j = 0; j <= m; j++) for (let i = 0; i <= n; i++) { p.push(...f(i / n, j / m)); col.set(c(i / n, j / m)); k.push(col.r, col.g, col.b); uv.push(i / n, way * j / m); if (i < n && j < m) { const a = j * (n + 1) + i; ix.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(k, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(ix); g.computeVertexNormals(); return g; };
  const mid = [X, Z + 1], falling = sheet(120, 14, (t, v) => { const [x, z] = lip(t), q = min(1, v * 1.6) ** 0.6 * 0.09 + 0.012 * sin(t * 160) * v; return [x + (mid[0] - x) * q, H * (1 - v ** 1.5), z + (mid[1] - z) * q]; }, (t, v) => new THREE.Color('#3f9d92').lerp(new THREE.Color('#f4fbfb'), min(1, 0.05 + v * 2.2 + 0.25 * abs(sin(t * 40)) + 0.5 * abs(t - 0.5))));
  const river = sheet(60, 12, (t, v) => { const [x, z] = lip(t); return [x + (x - X) * v * 0.75, H + 0.02 + v * 0.35, z - v * (15 + sin(PI * t) * 3)]; }, (t, v) => new THREE.Color('#4aa79c').lerp(new THREE.Color('#79b9c4'), v), -1); // the river runs towards the lip, so its pattern counts down to nothing there
  const pool = sheet(40, 10, (t, v) => { const [x, z] = lip(t); return [X + (x - X) * (1 - v) * 1.0 + (t - 0.5) * 2 * v * 6.4, 0.06, z + (Z + 12 - z) * v]; }, (t, v) => new THREE.Color('#dff3f1').lerp(new THREE.Color('#2f8f8c'), min(1, v * 2.4)));
  const water = flow(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), `
    { float down = vUvF.y, across = vUvF.x; vec2 q = vec2(across * 110., down * 2. - tide * 1.7); float streak = cloudy(q) * .6 + cloudy(q * vec2(2.3, 1.5) + 7.) * .4; diffuseColor.rgb *= .8 + streak * .42; diffuseColor.rgb += smoothstep(.62, .85, streak) * .16; }`);
  const before = water.onBeforeCompile; water.onBeforeCompile = (sh) => { before(sh); sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vUvF;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvUvF = uv;'); sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vUvF;'); };
  return { lip, falling, river, pool, water, H, W, D };
}

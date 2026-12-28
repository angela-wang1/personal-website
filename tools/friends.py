# Builds models/bear.glb, goose.glb, raccoon.glb and pigeon.glb.
# pip install bpy pillow, then: python tools/friends.py bear   (or goose, raccoon, pigeon)
import math, os, sys, tempfile
import bpy, bmesh, numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree
from PIL import Image

WHO = sys.argv[1]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'models', WHO + '.glb')
TMP = tempfile.mkdtemp()
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.world = bpy.data.worlds.new('w')
S = 2048
st = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
srgb = lambda h: np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)], np.float32)

class Clay:
    """Overlapping balls and tubes that get melted into one smooth skin. Front is -Y, up is Z."""
    def __init__(self): self.bm = bmesh.new()
    def ball(self, c, r, tilt=0):
        r = (r,) * 3 if isinstance(r, (int, float)) else r
        bmesh.ops.create_icosphere(self.bm, subdivisions=4, radius=1, matrix=Matrix.Translation(c) @ Matrix.Rotation(tilt, 4, 'X') @ Matrix.Diagonal((*r, 1)))
    def tube(self, pts, n=10):
        P = [Vector(p[:3]) for p in pts]; R = [p[3] for p in pts]
        for i in range(len(P) - 1):
            a, b, c, d = P[max(i - 1, 0)], P[i], P[i + 1], P[min(i + 2, len(P) - 1)]
            for k in range(n + 1):
                t = k / n
                self.ball(0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3), R[i] + (R[i + 1] - R[i]) * t)
    def fire(self, name, paint, tris=8000, tex=768, voxel=.018, smooth=14, rough=.95):
        me = bpy.data.meshes.new(name); self.bm.to_mesh(me); o = bpy.data.objects.new(name, me); sc.collection.objects.link(o)
        bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
        def mod(kind, **k):
            m = o.modifiers.new('m', kind)
            for a, v in k.items(): setattr(m, a, v)
            bpy.ops.object.modifier_apply(modifier='m')
        mod('REMESH', mode='VOXEL', voxel_size=voxel); mod('SMOOTH', factor=.5, iterations=smooth)
        mod('DECIMATE', ratio=min(1, tris / sum(len(p.vertices) - 2 for p in o.data.polygons)))
        bpy.ops.object.shade_smooth(); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=.004); bpy.ops.object.mode_set(mode='OBJECT')
        mat = bpy.data.materials.new(name); mat.use_nodes = True; nt = mat.node_tree; o.data.materials.append(mat); node = nt.nodes.new('ShaderNodeTexImage'); nt.nodes.active = node
        def bake(kind, samples):
            im = bpy.data.images.new(kind, S, S, float_buffer=True); im.colorspace_settings.name = 'Non-Color'; node.image = im; sc.cycles.samples = samples
            bpy.ops.object.bake(type=kind, margin=10); a = np.empty(S * S * 4, np.float32); im.pixels.foreach_get(a); return a.reshape(S, S, 4)
        p = Paint(bake('POSITION', 1)[..., :3]); ao = bake('AO', 20)[..., 0]
        paint(p); shade = .72 + .28 * np.clip(ao, 0, 1) ** .8
        fur = 1 + p.noise(150, 5, (1, 1, .45)) * .022 + p.noise(5, 6) * .018
        col = np.clip(p.col * fur[..., None] * np.stack([shade ** .75, shade, shade ** 1.05], -1), 0, 1)
        path = f'{TMP}/{name}.jpg'; Image.fromarray((col[::-1] * 255).astype(np.uint8)).resize((tex, tex), Image.LANCZOS).save(path, quality=87)
        node.image = bpy.data.images.load(path); b = nt.nodes['Principled BSDF']; nt.links.new(node.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = rough
        tree = BVHTree.FromObject(o, bpy.context.evaluated_depsgraph_get())
        o['tris'] = len(o.data.polygons)
        return lambda x, z: tree.ray_cast(Vector((x, -3, z)), Vector((0, 1, 0)))[0].y  # how far forward the skin is

class Paint:
    """Colours chosen by position in space, so markings never follow the mesh."""
    def __init__(self, pos):
        self.p = pos; self.x, self.y, self.z = pos[..., 0], pos[..., 1], pos[..., 2]
        self.wob = self.noise(9, 1) * .05 + self.noise(24, 2) * .025 + self.noise(95, 3) * .012
    def noise(self, f, seed, k=(1, 1, 1)):
        r = np.random.default_rng(seed); q = self.p * np.array(k, np.float32); out = 0
        for _ in range(6): d = r.normal(size=3); d /= np.linalg.norm(d); out = out + np.sin((q @ d.astype(np.float32)) * f + r.uniform(0, 6.28))
        return out / 6
    def base(self, h): self.col = np.broadcast_to(srgb(h), (S, S, 3)).copy()
    def on(self, m, h): m = np.asarray(m, np.float32)[..., None]; self.col = self.col * (1 - m) + srgb(h) * m
    def spot(self, c, r, h, soft=.12, wob=1, where=1):
        d = np.sqrt(sum(((v - q) / k) ** 2 for v, q, k in zip((self.x, self.y, self.z), c, r))); self.on(st(1 + soft, 1 - soft, d + self.wob * wob / min(r)) * where, h)
    def smile(self, front, z, w=.05, h='#4a302a', gap=None):
        for q in (-1, 1):
            u = (self.x - q * w) / w; self.on(st(.0125, .006, abs(self.z - (z + .026 * u * u - .026))) * (abs(u) < 1.02) * (self.y < front), h)
        if gap: self.on(st(.0115, .005, abs(self.x)) * (self.z > z) * (self.z < gap) * (self.y < front), h)

def flat(name, h, rough):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name); m.use_nodes = True; b = m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value = (*[float(v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4) for v in srgb(h)], 1); b.inputs['Roughness'].default_value = rough; return m
def bead(name, mat, blobs):
    k = bmesh.new()
    for c, r, *tilt in blobs: bmesh.ops.create_uvsphere(k, u_segments=20, v_segments=12, radius=1, matrix=Matrix.Translation(c) @ Matrix.Rotation(tilt[0] if tilt else 0, 4, 'X') @ Matrix.Rotation(tilt[1] if len(tilt) > 1 else 0, 4, 'Y') @ Matrix.Diagonal((*r, 1)))
    d = bpy.data.meshes.new(name); k.to_mesh(d); d.materials.append(mat); d.polygons.foreach_set('use_smooth', [True] * len(d.polygons)); sc.collection.objects.link(bpy.data.objects.new(name, d))
def eyes(front, x, z, r, sink=.008):
    dark, glint = flat('eye', '#241a1c', .12), flat('glint', '#ffffff', .3); w = r * .8
    ys = {q: front(q * x, z) + sink for q in (-1, 1)}
    bead('eyes', dark, [((q * x, ys[q], z), (w, r * .5, r)) for q in (-1, 1)])
    bead('glints', glint, [b for q in (-1, 1) for b in (((q * x + r * .26, ys[q] - r * .43, z + r * .4), (r * .23, r * .12, r * .26)), ((q * x - r * .28, ys[q] - r * .42, z - r * .4), (r * .12, r * .08, r * .13)))])

def bear():
    c = Clay()
    c.ball((0, .03, .6), (.69, .62, .58)); c.ball((0, .0, .92), (.52, .47, .38)); c.ball((0, -.06, 1.42), (.5, .44, .4)); c.ball((0, -.42, 1.32), (.165, .1, .115)); c.ball((0, .63, .42), .13)
    for s in (-1, 1):
        c.ball((s * .2, -.12, 1.32), (.31, .33, .27)); c.ball((s * .35, .0, 1.75), (.14, .095, .14)); c.ball((s * .32, -.2, .14), (.225, .3, .15))
        c.tube([(s * .5, -.1, .94, .17), (s * .54, -.42, .8, .16), (s * .27, -.65, .74, .145)])
    def paint(p):
        p.base('#7d4e33')
        p.spot((0, -.55, .54), (.43, .34, .4), '#e3bd8f', .1, .5, p.y < -.2); p.spot((0, -.56, 1.31), (.18, .19, .125), '#f0d5ae', .1, .3, (p.y < -.34) * (p.z > 1.12))
        for q in (-1, 1):
            p.spot((q * .35, -.12, 1.76), (.08, .09, .085), '#e0a98a', .14, .25, p.y < -.03); p.spot((q * .33, -.42, 1.28), (.1, .25, .062), '#e88f7c', .55, 0, p.y < -.15)
            p.spot((q * .32, -.51, .15), (.1, .09, .075), '#e3bd8f', .14, .3)
            for dx in (-.085, 0, .085): p.spot((q * .32 + dx, -.5, .245 - abs(dx) * .25), (.032, .1, .026), '#e3bd8f', .2, .1)
        p.smile(-.42, 1.262, .037, '#4a2c20', 1.32)
    front = c.fire('bear', paint, 9000); eyes(front, .19, 1.425, .06)
    bead('nose', flat('nose', '#3a241d', .25), [((0, front(0, 1.36) - .005, 1.36), (.05, .034, .035))])
    m = Clay(); m.ball((0, -.83, .8), (.2, .175, .215)); m.ball((.03, -.83, .69), (.155, .15, .16)); m.ball((-.02, -.83, .9), (.15, .13, .14))
    def skin(p):
        p.base('#ffb02e'); p.on(st(-.05, .24, p.x * .8 + (p.z - .8) * .75 + p.wob), '#f2643c'); p.on(st(-.02, -.22, p.x * .7 + (p.z - .78) * .8 + p.wob) * .55, '#ffd34a')
        p.on(st(.8, .93, p.noise(70, 9) * 1.6) * .35, '#ffe59a')
    m.fire('mango', skin, 1800, 256, .012, 8, .45)
    bead('stem', flat('stem', '#6b4a2e', .9), [((-.02, -.83, 1.05), (.018, .018, .05))]); bead('leaf', flat('leaf', '#5fa646', .7), [((.09, -.81, 1.085), (.12, .05, .016), .35, -.3)])

def raccoon():
    c = Clay()
    c.ball((0, .12, .54), (.5, .54, .44)); c.ball((0, -.1, .62), (.42, .4, .4)); c.ball((0, -.4, 1.0), (.52, .42, .4)); c.ball((0, -.77, .9), (.15, .14, .11))
    for s in (-1, 1):
        c.ball((s * .24, -.5, .9), (.3, .28, .23)); c.tube([(s * .33, -.36, 1.27, .16), (s * .4, -.35, 1.43, .075)], 6)
        for y in (-.3, .4): c.tube([(s * .27, y, .42, .19), (s * .28, y, .16, .15)], 5); c.ball((s * .28, y - .06, .11), (.16, .2, .11))
    c.tube([(0, .6, .5, .15), (0, .88, .56, .2), (0, 1.1, .82, .215), (0, 1.12, 1.12, .18), (0, 1.02, 1.32, .09)], 8)
    def paint(p):
        p.base('#9da1ab'); head = p.y - (p.z - .85) * .5 < -.12
        p.spot((0, -.2, .3), (.3, .5, .28), '#c9cbd0', .2)
        line = np.array([(.6, .5), (.76, .5), (.9, .57), (1.02, .69), (1.1, .84), (1.13, 1.0), (1.12, 1.14), (1.02, 1.36)]); near = np.full(p.x.shape, 9.); along = np.zeros(p.x.shape)
        for i, (g, h) in enumerate(zip(line, line[1:])):
            v = h - g; t = np.clip(((p.y - g[0]) * v[0] + (p.z - g[1]) * v[1]) / (v @ v), 0, 1); d = np.hypot(p.y - g[0] - t * v[0], p.z - g[1] - t * v[1]); hit = d < near; along[hit] = (i + t)[hit]; near = np.minimum(near, d)
        p.on(st(.66, .74, p.y + p.wob * .4) * np.maximum(st(-.1, .25, np.sin(along * 2.9 - 2.2) + p.wob), st(6.2, 6.4, along)), '#4d4a55')
        for q in (-1, 1):
            p.spot((q * .16, -.78, 1.14), (.23, .3, .07), '#f3f1ee', .22, .6, head); p.spot((q * .3, -.72, .985), (.25, .32, .125), '#45414c', .14, .7, head)
            p.spot((q * .37, -.5, 1.35), (.085, .1, .11), '#5a5560', .2, .3, p.y < -.42)
        p.spot((0, -.86, .86), (.2, .22, .12), '#f3f1ee', .16, .4, head); p.spot((0, -.8, 1.1), (.055, .3, .15), '#6b6772', .3, .3, head)
        p.on(st(.27, .21, p.z + p.wob * .6), '#4d4a55'); p.smile(-.7, .825, .042, '#4a3a3e', .89)
    front = c.fire('raccoon', paint, 9000); eyes(front, .22, 1.0, .07); bead('nose', flat('nose', '#2f272c', .25), [((0, front(0, .94) - .005, .94), (.052, .036, .038))])

def goose():
    c = Clay()
    c.ball((0, .1, .58), (.43, .58, .4)); c.ball((0, -.18, .62), (.36, .36, .36)); c.tube([(0, .5, .66, .22), (0, .78, .8, .1), (0, .9, .87, .06)], 6)
    c.tube([(0, -.32, .75, .22), (0, -.45, 1.02, .145), (0, -.42, 1.25, .135)], 8); c.ball((0, -.48, 1.42), (.215, .24, .2))
    for s in (-1, 1): c.ball((s * .37, .16, .62), (.11, .46, .25), .12)
    def paint(p):
        p.base('#a08464'); p.on(st(.1, .7, np.sin(p.z * 34 + np.sin(p.y * 16) * 1.3)) * .22, '#6f573f')
        p.spot((0, -.42, .5), (.42, .34, .34), '#eadcc4', .25); p.spot((0, .62, .42), (.4, .34, .26), '#fbf6ec', .2)
        wing = (abs(p.x) > .3) * st(.62, .55, np.sqrt(((p.y - .16) / .8) ** 2 + ((p.z - .63) / .46) ** 2)); p.on(wing * .8, '#7d6349'); p.on(wing * st(.3, .8, np.sin(p.y * 24 + p.z * 9)) * .45, '#c9b091')
        neck = st(.86, .93, p.z - (p.y + .4) * .25 + p.wob * .5) * (p.y < -.08); p.on(neck, '#2f2a31')
        for q in (-1, 1): p.spot((q * .2, -.45, 1.35), (.12, .115, .12), '#fbf8f2', .14, .4)
        p.spot((0, -.5, 1.24), (.13, .13, .07), '#fbf8f2', .2, .3)
    front = c.fire('goose', paint, 8000)
    dark = flat('bill', '#3b3339', .5); y = front(0, 1.38); bead('bill', dark, [((0, y - .06, 1.385), (.085, .16, .05)), ((0, y - .05, 1.35), (.07, .13, .035))])
    bead('legs', dark, [b for q in (-1, 1) for b in (((q * .17, .06, .16), (.035, .035, .16)), ((q * .17, -.03, .03), (.12, .16, .03)))])
    eyes(front, .125, 1.475, .05)

def pigeon():
    c = Clay()
    c.ball((0, .08, .5), (.4, .47, .38)); c.ball((0, -.12, .6), (.33, .32, .34)); c.tube([(0, -.16, .74, .24), (0, -.24, .95, .2)], 6); c.ball((0, -.27, 1.0), (.235, .235, .22))
    c.tube([(0, .42, .5, .2), (0, .7, .5, .11), (0, .86, .49, .07)], 6)
    for s in (-1, 1): c.ball((s * .34, .14, .54), (.1, .4, .23), .1)
    def paint(p):
        p.base('#9fb0c6'); p.spot((0, -.3, .4), (.3, .3, .24), '#c3cedd', .3)
        neck = st(.66, .74, p.z + p.wob * .5) * st(.93, .85, p.z + p.wob * .5) * (p.y < .15); p.on(neck, '#5fa39a'); p.on(neck * st(.77, .7, p.z + p.wob * .4), '#a286b8')
        p.on(st(.86, .92, p.z + p.wob * .4) * (p.y < .1), '#8496b0')
        side = (abs(p.x) > .27); p.on(side * st(.66, .58, np.sqrt(((p.y - .14) / .7) ** 2 + ((p.z - .55) / .42) ** 2)) * .8, '#bac7d8')
        for b in (.17, .34): p.on(side * st(.045, .03, abs(p.y - b - (p.z - .55) * .35 + p.wob * .3)) * (p.z < .72) * (p.z > .36), '#4b5468')
        p.on(st(.74, .8, p.y), '#59647a')
        for q in (-1, 1): p.spot((q * .2, -.42, .955), (.07, .12, .045), '#ee9d95', .5, 0, p.y < -.2)
    front = c.fire('pigeon', paint, 7000); y = front(0, .985)
    bead('beak', flat('beak', '#f0a24e', .5), [((0, y - .045, .975), (.045, .1, .036))]); bead('cere', flat('cere', '#fbf6ee', .7), [((q * .022, y - .025, 1.012), (.028, .035, .02)) for q in (-1, 1)])
    bead('legs', flat('legs', '#e5796f', .7), [b for q in (-1, 1) for b in (((q * .14, .04, .13), (.026, .026, .13)), ((q * .14, -.03, .022), (.075, .11, .022)))])
    eyes(front, .12, 1.04, .052)

globals()[WHO]()
print(WHO, 'triangles', sum(len(p.vertices) - 2 for o in sc.objects for p in o.data.polygons))
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_image_format='JPEG', export_jpeg_quality=87, export_animations=False, export_yup=True)

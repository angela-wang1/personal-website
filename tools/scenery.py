# Builds models/scenery.glb: trees, the CN Tower, the dome and the Statue of Liberty.
# Colours are stored on the vertices. pip install bpy, then: python tools/scenery.py
import math, os
import bpy, bmesh, numpy as np
from mathutils import Matrix, Vector

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'models', 'scenery.glb')
bpy.ops.wm.read_factory_settings(use_empty=True)
sc = bpy.context.scene; sc.render.engine = 'CYCLES'; sc.cycles.samples = 48; sc.world = bpy.data.worlds.new('w')
def lin(h): c = np.array([int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]); return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
st = lambda a, b, v: (lambda t: t * t * (3 - 2 * t))(np.clip((v - a) / (b - a), 0, 1))
solid, glow = bpy.data.materials.new('solid'), bpy.data.materials.new('glow')

def finish(name, bm, colour, tris=None, voxel=None, smooth=10, mat=solid, ao=.45, angle=None):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free(); o = bpy.data.objects.new(name, me); sc.collection.objects.link(o)
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active = o
    def mod(kind, **k):
        m = o.modifiers.new('m', kind)
        for a, v in k.items(): setattr(m, a, v)
        bpy.ops.object.modifier_apply(modifier='m')
    if voxel: mod('REMESH', mode='VOXEL', voxel_size=voxel); mod('SMOOTH', factor=.5, iterations=smooth)
    if tris: mod('DECIMATE', ratio=min(1, tris / sum(len(p.vertices) - 2 for p in o.data.polygons)))
    bpy.ops.object.shade_smooth() if angle is None else bpy.ops.object.shade_smooth_by_angle(angle=angle)
    me = o.data; me.materials.clear(); me.materials.append(mat)
    a = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); me.color_attributes.active_color = a; n = len(me.vertices)
    shade = np.ones(n)
    if ao: bpy.ops.object.bake(type='AO', target='VERTEX_COLORS'); b = np.empty(n * 4, np.float32); a.data.foreach_get('color', b); shade = (1 - ao) + ao * np.clip(b[::4], 0, 1)
    P = np.array([v.co[:] for v in me.vertices]); Nn = np.array([v.normal[:] for v in me.vertices])
    c = np.clip(colour(P, Nn) * shade[:, None], 0, 1); a.data.foreach_set('color', np.concatenate([c, np.ones((n, 1))], 1).astype(np.float32).ravel())
    # other modifiers may have changed the origin: keep everything standing on zero
    print(name, 'triangles', sum(len(p.vertices) - 2 for p in me.polygons)); return o

def ball(bm, c, r, sub=3, rot=None):
    r = (r,) * 3 if isinstance(r, (int, float)) else r
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1, matrix=Matrix.Translation(c) @ (rot or Matrix()) @ Matrix.Diagonal((*r, 1)))
def tube(bm, pts, n=8):
    for (a, b) in zip(pts, pts[1:]):
        for k in range(n + 1): t = k / n; ball(bm, [a[i] + (b[i] - a[i]) * t for i in range(3)], a[3] + (b[3] - a[3]) * t)
def loft(bm, rings, seg, close=True):  # rings: list of (z, function of angle giving radius)
    R = [[bm.verts.new((r(t) * math.cos(t), r(t) * math.sin(t), z)) for t in [2 * math.pi * j / seg for j in range(seg)]] for z, r in rings]
    for a, b in zip(R, R[1:]):
        for j in range(seg): bm.faces.new((a[j], a[(j + 1) % seg], b[(j + 1) % seg], b[j]))
    if close: bm.faces.new(R[0][::-1]); bm.faces.new(R[-1])
def lathe(bm, prof, seg=40): loft(bm, [(z, lambda t, r=r: r) for r, z in prof], seg)
one = lambda h: (lambda P, N: np.tile(lin(h), (len(P), 1)))

# leafy crowns, near white so each tree can be tinted: brighter on top, deeper underneath
def leafy(P, N): t = st(-.75, .9, N[:, 2])[:, None]; return np.array([.8, .76, .8]) * (1 - t) + np.array([1.12, 1.1, 1.06]) * t
def crown(name, lumps):
    bm = bmesh.new()
    for c, r in lumps: ball(bm, c, r)
    finish(name, bm, leafy, 1100, .06, 7, ao=.25)
crown('crownA', [((0, 0, 2.0), (.95, .9, .84)), ((.62, -.18, 1.72), .6), ((-.6, -.22, 1.75), .62), ((.1, -.55, 1.62), .52), ((-.18, .5, 1.8), .62), ((.34, .2, 2.45), .56), ((-.38, -.05, 2.42), .52), ((.72, .32, 2.05), .46)])
crown('crownB', [((0, 0, 1.95), (.86, .82, .8)), ((.1, -.05, 2.55), (.66, .64, .58)), ((-.62, .05, 1.62), .52), ((.6, -.1, 1.65), .56), ((0, -.5, 1.7), .52), ((.05, .5, 1.75), .55), ((-.42, -.2, 2.25), .5)])
bm = bmesh.new(); tube(bm, [(0, 0, .0, .27), (0, 0, .14, .19), (.02, 0, .8, .13), (0, 0, 1.6, .12)], 7); tube(bm, [(.01, 0, .95, .09), (.36, -.06, 1.42, .06)], 5); tube(bm, [(.0, 0, 1.05, .08), (-.34, .04, 1.5, .055)], 5)
for a in (.4, 2.3, 4.5): ball(bm, (.2 * math.cos(a), .2 * math.sin(a), .03), (.15, .15, .08))
finish('trunk', bm, one('#80573e'), 420, .035, 5)
bm = bmesh.new()
for i, (z, r, h) in enumerate([(.62, 1.08, 1.15), (1.28, .86, 1.05), (1.92, .62, 1.05)]):  # drooping, scalloped skirts
    loft(bm, [(z - .1 + h * (u ** 1.15), lambda t, u=u, i=i, r=r: max(.02, r * (1 - u) ** .8 * (1 + .07 * (1 - u) * math.cos(9 * t + i)))) for u in np.linspace(0, .985, 9)], 40)
def pine(P, N):
    snow = st(.52, .7, N[:, 2] + .1 * np.sin(P[:, 0] * 11 + P[:, 1] * 9) + .06 * np.sin(P[:, 1] * 23)); return lin('#3f8169') * (1 - snow[:, None]) + np.array([.97, .98, 1.0]) * snow[:, None]
finish('pine', bm, pine, 2000, .035, 5, ao=.4)

# CN Tower: one tapering shaft with three smooth ribs
bm = bmesh.new()
def shaft(z): u = z / 12.4; return .4 + 1.0 * (1 - u) ** 2.1, .36 * (1 - u) ** .8 + .05
loft(bm, [(z, lambda t, z=z: shaft(z)[0] * (1 + shaft(z)[1] * math.cos(3 * t - math.pi / 2 + math.pi))) for z in np.linspace(0, 12.4, 26)], 48)
finish('cn_shaft', bm, one('#e2e1dc'), ao=.3)
bm = bmesh.new(); lathe(bm, [(.45, 11.8), (.8, 11.95), (1.35, 12.2), (1.8, 12.45), (1.96, 12.62), (2.0, 12.74), (1.96, 12.84)], 48); lathe(bm, [(1.92, 13.34), (1.95, 13.4), (1.88, 13.52), (1.6, 13.68), (1.15, 13.82), (.7, 13.9), (.42, 14.02), (.38, 14.4), (.33, 17.1)], 48)
lathe(bm, [(.34, 17.0), (.5, 17.12), (.56, 17.32), (.5, 17.5), (.3, 17.6), (.16, 17.72)], 32); finish('cn_pod', bm, one('#f6f5f1'), ao=.3, angle=.9)
bm = bmesh.new(); lathe(bm, [(1.9, 12.84), (1.93, 13.1), (1.9, 13.34)], 48); finish('cn_glass', bm, one('#4a6878'), ao=0)
bm = bmesh.new(); lathe(bm, [(1.93, 13.3), (2.02, 13.36), (2.02, 13.44), (1.93, 13.5)], 48); lathe(bm, [(.14, 17.7), (.1, 19.2), (.05, 20.6), (.02, 21.4)], 16)
finish('cn_red', bm, one('#d8412f'), ao=0, mat=glow)

# the dome: nested roof panels over a ring of concrete
bm = bmesh.new(); lathe(bm, [(3.72, 0), (3.78, .08), (3.78, .42), (3.68, .5), (3.68, 1.45), (3.8, 1.52), (3.82, 1.72), (3.7, 1.82), (3.4, 1.85)], 72); finish('dome_ring', bm, one('#cfd8db'), ao=.25, angle=.8)
bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=96, v_segments=40, radius=1); bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < -.02], context='VERTS')
for v in bm.verts:
    x = abs(v.co.x + .12); k = 1 + .018 * float(st(.33, .29, x)) + .018 * float(st(.7, .66, x)); v.co = (v.co.x * 3.5 * k, v.co.y * 3.5 * k, 1.78 + v.co.z * 2.25 * k)
finish('dome_roof', bm, one('#fcfdfd'), ao=0)

# Statue of Liberty
bm = bmesh.new()
loft(bm, [(z, lambda t, r=r, f=f: r * (1 + f * math.cos(11 * t))) for z, r, f in [(1.85, .6, .09), (2.1, .54, .1), (2.6, .47, .09), (3.1, .42, .07), (3.5, .39, .04), (3.8, .33, .02), (3.95, .18, 0)]], 66)
ball(bm, (0, -.02, 4.22), (.235, .25, .29)); ball(bm, (0, .06, 4.25), (.27, .24, .27)); tube(bm, [(0, 0, 3.9, .13), (0, 0, 4.1, .12)], 3)
tube(bm, [(.3, 0, 3.68, .17), (.47, -.02, 4.2, .125), (.56, -.03, 4.85, .085)], 9); tube(bm, [(-.32, 0, 3.6, .16), (-.46, -.2, 3.2, .13), (-.3, -.38, 3.12, .1)], 7)
ball(bm, (.56, -.03, 4.95), (.15, .15, .06)); g = '#7fbca6'
finish('liberty', bm, one(g), 5200, .026, 3)
bm = bmesh.new()
for i in range(-3, 4):
    a = i * .42; bmesh.ops.create_cone(bm, cap_ends=True, segments=10, radius1=.045, radius2=.006, depth=.42, matrix=Matrix.Translation((math.sin(a) * .46, -.02, 4.42 + math.cos(a) * .34)) @ Matrix.Rotation(a, 4, 'Y'))
bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Translation((-.36, -.42, 3.32)) @ Matrix.Rotation(.25, 4, 'X') @ Matrix.Diagonal((.36, .09, .52, 1))); lathe_z = [(.19, 4.46), (.27, 4.5), (.27, 4.56), (.2, 4.6)]; lathe(bm, lathe_z, 24)
finish('liberty_trim', bm, one(g), ao=0, angle=.7)
bm = bmesh.new(); ball(bm, (.56, -.03, 5.16), (.12, .12, .2)); finish('liberty_flame', bm, one('#ffc62e'), ao=0, mat=glow)
bm = bmesh.new()
def slab(z, h, w, b=.05):
    r = bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Translation((0, 0, z + h / 2)) @ Matrix.Diagonal((w, w, h, 1))); bmesh.ops.bevel(bm, geom=list({e for v in r['verts'] for e in v.link_edges}), offset=b, segments=3, affect='EDGES', profile=.5)
slab(0, .35, 2.3, .08); slab(.35, .25, 1.8, .06); slab(.6, 1.0, 1.15); slab(1.55, .2, 1.35, .06); slab(1.72, .16, 1.2)
finish('liberty_base', bm, one('#d9c6ab'), ao=.3, angle=.7)

bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=OUT, export_format='GLB', export_animations=False, export_yup=True, export_vertex_color='ACTIVE', export_texcoords=False)

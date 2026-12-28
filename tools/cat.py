# Builds models/cat.glb. Run with Blender's Python package: pip install bpy pillow, then python tools/cat.py
import os, tempfile
import bpy, bmesh, math, numpy as np
from mathutils import Matrix, Vector
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','models','cat.glb'); TMP=tempfile.mkdtemp()
bpy.ops.wm.read_factory_settings(use_empty=True)
sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.device='CPU'
def link(o): sc.collection.objects.link(o); return o
def active(o):
    bpy.ops.object.select_all(action='DESELECT'); o.select_set(True); bpy.context.view_layer.objects.active=o
bm=bmesh.new()
def ell(c,r,rot=None):
    M=Matrix.Translation(c)@(rot or Matrix())@Matrix.Diagonal((*((r,)*3 if isinstance(r,(int,float)) else r),1))
    bmesh.ops.create_icosphere(bm,subdivisions=4,radius=1,matrix=M)
def tube(pts,n=14):
    P=[Vector(p[:3]) for p in pts]; R=[p[3] for p in pts]
    for i in range(len(P)-1):
        for k in range(n):
            t=k/n; p=[P[max(i-1,0)],P[i],P[i+1],P[min(i+2,len(P)-1)]]
            c=0.5*((2*p[1])+(p[2]-p[0])*t+(2*p[0]-5*p[1]+4*p[2]-p[3])*t*t+(3*p[1]-p[0]-3*p[2]+p[3])*t**3)
            ell(c,R[i]+(R[i+1]-R[i])*t)
    ell(P[-1],R[-1])
# front is -Y, up is Z
ell((0,.08,.66),(.76,.82,.62)); ell((0,-.2,.74),(.62,.54,.55))                 # loaf of a body, chest
ell((0,-.5,1.27),(.65,.52,.5)); 
for s in(-1,1):
    ell((s*.28,-.65,1.13),(.33,.31,.27)); ell((s*.085,-.955,1.12),(.125,.095,.095))   # cheeks, muzzle
    tube([(s*.33,-.47,1.58,.21),(s*.41,-.46,1.76,.13),(s*.46,-.45,1.92,.045)],8)        # ears
    for y in(-.42,.46):
        tube([(s*.36,y,.5,.22),(s*.38,y-.01,.32,.19),(s*.38,y-.02,.17,.175)],6); ell((s*.38,y-.075,.12),(.195,.235,.125))
ell((0,-.965,1.04),(.1,.07,.06))
TAIL=[(0,.78,.72,.15),(0,1.06,.82,.135),(0,1.21,1.12,.13),(0,1.13,1.45,.13),(0,.98,1.66,.125)]
tube(TAIL,10)
me=bpy.data.meshes.new('cat'); bm.to_mesh(me); bm.free(); o=link(bpy.data.objects.new('cat',me)); active(o)
m=o.modifiers.new('r','REMESH'); m.mode='VOXEL'; m.voxel_size=.02; bpy.ops.object.modifier_apply(modifier='r')
m=o.modifiers.new('s','SMOOTH'); m.factor=.5; m.iterations=14; bpy.ops.object.modifier_apply(modifier='s')
m=o.modifiers.new('d','DECIMATE'); m.ratio=11000/max(1,sum(len(p.vertices)-2 for p in o.data.polygons)); bpy.ops.object.modifier_apply(modifier='d')
bpy.ops.object.shade_smooth()
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.15,island_margin=.004); bpy.ops.object.mode_set(mode='OBJECT')
print('tris',sum(len(p.vertices)-2 for p in o.data.polygons),'verts',len(o.data.vertices))
# bake where each texel is, and soft contact shading, then paint in 3D
S=2048
mat=bpy.data.materials.new('fur'); mat.use_nodes=True; nt=mat.node_tree; o.data.materials.append(mat); tex=nt.nodes.new('ShaderNodeTexImage'); nt.nodes.active=tex
def bake(kind,samples):
    im=bpy.data.images.new(kind,S,S,float_buffer=True); im.colorspace_settings.name='Non-Color'; tex.image=im; sc.cycles.samples=samples
    active(o); bpy.ops.object.bake(type=kind,margin=10); a=np.empty(S*S*4,np.float32); im.pixels.foreach_get(a); return a.reshape(S,S,4)
sc.world=bpy.data.worlds.new('w'); 
pos=bake('POSITION',1)[...,:3]; ao=bake('AO',24)[...,0]
x,y,z=pos[...,0],pos[...,1],pos[...,2]
def noise(p,f,seed):
    r=np.random.default_rng(seed); out=0
    for k in range(6): d=r.normal(size=3); d/=np.linalg.norm(d); out=out+np.sin((p@d.astype(np.float32))*f+r.uniform(0,6.28))
    return out/6
wob=noise(pos,9,1)*.09+noise(pos,24,2)*.03+noise(pos,95,3)*.014
st=lambda a,b,v:(lambda t:t*t*(3-2*t))(np.clip((v-a)/(b-a),0,1))
def dist(c,r=(1,1,1)): return np.sqrt(((x-c[0])/r[0])**2+((y-c[1])/r[1])**2+((z-c[2])/r[2])**2)
srgb=lambda h:np.array([int(h[i:i+2],16)/255 for i in(1,3,5)],np.float32)
col=np.broadcast_to(srgb('#fff4e6'),(S,S,3)).copy()
def paint(m,c): 
    global col; col=col*(1-m[...,None])+srgb(c)*m[...,None]
def patch(c,size,h,r=(1,1,1),lim=1): paint(st(.03,-.03,dist(c,r)+wob-size)*lim,h)
gin,dk,pk='#eb9a4f','#4b3a40','#f4a6a6'
bodyM=st(-.12,.0,y-(z-1.0)*.5+.02)                       # keep body patches off the face
patch((-.45,.35,1.05),.5,gin,lim=bodyM); patch((.62,.25,.95),.46,dk,lim=bodyM); patch((-.3,.8,.55),.2,dk,lim=bodyM); patch((-.66,-.05,.5),.24,gin,lim=bodyM)
headM=1-bodyM
patch((-.42,-.5,1.72),.44,gin,lim=headM); patch((.43,-.48,1.73),.42,dk,lim=headM)
patch((0,-.05,1.62),.2,gin,lim=headM)
# tail: ginger with soft bands, dark tip; one dark sock, one ginger
tl=np.maximum(st(.87,.93,y+wob*.4),st(1.28,1.34,z)*(y>.5)); s=np.arctan2(z-1.15,1.45-y); paint(tl,gin); paint(tl*st(.2,.6,np.sin(z*19+y*9)+wob*2)*.45,'#c9702f'); paint(tl*st(1.5,1.56,z+wob*.6),dk)
sock=lambda sx,yy:((np.sign(x)==sx)*(abs(y-yy)<.32)*st(.3,.24,z+wob*.7)*(z<.42)).astype(np.float32)
paint(sock(1,-.46),dk); paint(sock(-1,.42),gin)
# face paint
for q in(-1,1):
    ax=(x-q*.33)/1; f=np.sqrt(((x-q*(.345+(z-1.6)*.36))/.095)**2+((z-1.71)/.14)**2)
    paint(st(1.05,.85,f+wob)*st(-.5,-.56,y)*(z>1.5),pk)
    paint(st(1,.2,np.sqrt(((x-q*.4)/.13)**2+((z-1.12)/.085)**2))*(y<-.6)*.65,'#f59a90')
    u=(x-q*.062)/.062; mz=1.058+.028*(u*u)-.028; paint((st(.0125,.006,abs(z-mz))*(abs(u)<1.02)*(y<-.8)).astype(np.float32),'#6b4640')
paint((st(.0115,.005,abs(x))*(z>1.03)*(z<1.12)*(y<-.8)).astype(np.float32),'#6b4640')
fur=1+noise(pos*np.array([1,1,.45],np.float32),150,5)*.022+noise(pos,5,6)*.018
shade=.70+.30*np.clip(ao,0,1)**.8
warm=np.stack([shade**.75,shade,shade**1.05],-1)
col=np.clip(col*fur[...,None]*warm,0,1)
img=bpy.data.images.new('cat_fur',S,S); img.pixels.foreach_set(np.concatenate([col,np.ones((S,S,1),np.float32)],-1).astype(np.float32).ravel())
img.filepath_raw=TMP+'/fur.png'; img.file_format='PNG'; img.save()
from PIL import Image as I; I.open(TMP+'/fur.png').convert('RGB').resize((1024,1024),I.LANCZOS).save(TMP+'/fur.jpg',quality=86)
tex.image=bpy.data.images.load(TMP+'/fur.jpg'); b=nt.nodes['Principled BSDF']; nt.links.new(tex.outputs[0],b.inputs['Base Color']); b.inputs['Roughness'].default_value=.95
# skeleton: every bone points up, so turning one in code is easy to reason about
B={'body':(None,(0,.1,.6)),'head':('body',(0,-.3,1.0)),'tail1':('body',(0,.8,.72)),'tail2':('tail1',(0,1.18,.95)),'tail3':('tail2',(0,1.18,1.35)),
 'legFL':('body',(-.31,-.42,.5)),'legFR':('body',(.31,-.42,.5)),'legBL':('body',(-.31,.46,.5)),'legBR':('body',(.31,.46,.5))}
arm=bpy.data.armatures.new('rig'); ao_=link(bpy.data.objects.new('rig',arm)); active(ao_); bpy.ops.object.mode_set(mode='EDIT')
for n,(p,h) in B.items():
    e=arm.edit_bones.new(n); e.head=h; e.tail=(h[0],h[1],h[2]+.15); e.roll=0
    if p: e.parent=arm.edit_bones[p]
bpy.ops.object.mode_set(mode='OBJECT')
V=np.array([v.co[:] for v in o.data.vertices]); X,Y,Z=V.T; W={}
hd=st(-.16,.16,(Z-1.0)*.8-(Y+.18)*.75)*(Y<.35); tw=np.maximum(st(.76,.92,Y),st(1.28,1.36,Z)*(Y>.5))
t2=tw*st(.8,1.05,Z)*st(.9,1.0,Y+Z*.1); t3=tw*st(1.2,1.45,Z)
W['head']=hd; W['tail3']=t3; W['tail2']=np.clip(t2-t3,0,1); W['tail1']=np.clip(tw-t2-t3*(t2<t3),0,1)
for n in('legFL','legFR','legBL','legBR'):
    h=B[n][1]; W[n]=st(.52,.26,Z)*(np.sign(X)==np.sign(h[0]))*(abs(Y-h[1])<.44)
W['body']=np.clip(1-sum(W.values()),0,1)
for n,w in W.items():
    g=o.vertex_groups.new(name=n)
    for i in np.nonzero(w>.004)[0]: g.add([int(i)],float(w[i]),'REPLACE')
o.parent=ao_; o.modifiers.new('a','ARMATURE').object=ao_
# glossy eyes, nose and whiskers, fixed to the head
def flat(n,h,r): 
    q=bpy.data.materials.new(n); q.use_nodes=True; p=q.node_tree.nodes['Principled BSDF']; c=srgb(h); p.inputs['Base Color'].default_value=(*[float((v/12.92) if v<=.04045 else ((v+.055)/1.055)**2.4) for v in c],1); p.inputs['Roughness'].default_value=r; return q
def child(n,m,build,at):
    k=bmesh.new(); build(k); d=bpy.data.meshes.new(n); k.to_mesh(d); k.free(); d.materials.append(m); d.polygons.foreach_set('use_smooth',[True]*len(d.polygons)); c=link(bpy.data.objects.new(n,d)); c.parent=ao_; c.parent_type='BONE'; c.parent_bone='head'; bpy.context.view_layer.update(); c.matrix_world=Matrix.Translation(at); return c
sph=lambda c,r:(lambda k:bmesh.ops.create_uvsphere(k,u_segments=20,v_segments=12,radius=1,matrix=Matrix.Translation(c)@Matrix.Diagonal((*r,1))))
from mathutils.bvhtree import BVHTree
tree=BVHTree.FromObject(o,bpy.context.evaluated_depsgraph_get()); front=lambda x,z:tree.ray_cast(Vector((x,-3,z)),Vector((0,1,0)))[0].y
eye=flat('eye','#2a1d22',.12); wh=flat('glint','#ffffff',.3); 
for q,n in((-1,'L'),(1,'R')):
    ey=front(q*.225,1.3)
    def e(k,ey=ey): sph((0,0,0),(.082,.05,.105))(k)
    child('eye'+n,eye,e,(q*.225,ey+.008,1.3)); 
    child('glint'+n,wh,lambda k:(sph((.026,-.046,.042),(.024,.012,.027))(k),sph((-.028,-.043,-.042),(.012,.008,.013))(k)),(q*.225,ey+.008,1.3))
nm=flat('nose','#e27f86',.35); child('nose',nm,lambda k:(sph((0,0,0),(.05,.032,.03))(k),sph((0,.0,-.018),(.026,.028,.024))(k)),(0,front(0,1.15)-.002,1.15))
wm=flat('whisker','#fffaf2',.6)
def whisk(k):
    for q in(-1,1):
        for dz in(.05,0,-.05):
            rings=[]
            for t in range(8):
                u=t/7; w=.0095*(1-u*.75); p=Vector((q*(.27+.5*u),-.93+.25*u,1.12+dz*.8+dz*1.8*u+.05*u-.09*u*u))
                rings.append([k.verts.new(p+Vector((0,math.cos(g*2.094)*w,math.sin(g*2.094)*w))) for g in range(3)])
            for i in range(7):
                for g in range(3): k.faces.new((rings[i][g],rings[i][(g+1)%3],rings[i+1][(g+1)%3],rings[i+1][g]))
    bmesh.ops.recalc_face_normals(k,faces=k.faces)
child('whiskers',wm,whisk,(0,0,0))
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(filepath=OUT,export_format='GLB',export_image_format='JPEG',export_jpeg_quality=86,export_animations=False,export_yup=True,export_apply=False)

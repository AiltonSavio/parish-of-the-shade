"""Run blender -b --factory-startup -P model/build.py from the project root."""
import bpy, bmesh, sys, os, random, json, struct
from pathlib import Path
from math import *
from mathutils import Vector, Matrix
import numpy as np

root=Path(__file__).resolve().parent
os.chdir(root.parent)
for folder in ('public/models','public/cards'):
    Path(folder).mkdir(parents=True,exist_ok=True)
random.seed(821)
rnd=random.uniform
tau=2*pi
cream='ffe3b4'; white='fff2cf'; sand='e5ad78'; stone='cd8765'; clay='b9573a'
red='993936'; scarlet='d66a40'; wine='652936'; plum='382032'; black='231728'
gold='ffa632'; brass='ca6632'; wood='854334'; oak='be7041'; dark='522938'
sea='117978'; aqua='54d7bf'; teal='154751'; glow='92ffda'; orange='ff6916'
greens=['75932c','acc236','50732f','cfce48','386340']
def rgb(h):
    return tuple(((v/255+.055)/1.055)**2.4 if v>10 else v/3294.6 for v in bytes.fromhex(h))

class Part:
    def __init__(self,name,joint):
        self.name,self.joint=name,Vector(joint)
        self.v=[]; self.f=[]; self.sm=[]; self.c=[]
def part(name,joint=(0,0,0)):
    global P
    P=Part(name,joint)
    parts.append(P)

def solid(v,f,c,smooth=(),shade=.22):
    offset=len(P.v)
    z=[p[2] for p in v]
    lo=min(z); span=max(max(z)-lo,.00001)
    for i,p in enumerate(v):
        P.v.append(Vector(p)-P.joint)
        h=c[i%len(c)] if isinstance(c,list) else c
        P.c.append(tuple(min(1,x*(1-shade*(1-(p[2]-lo)/span))) for x in rgb(h)))
    for i,face in enumerate(f):
        P.f.append(tuple(offset+j for j in face))
        P.sm.append(i in smooth)

def loft(rings,c,sm=False,loop=False,shade=.22):
    n=len(rings[0]); N=len(rings)*n
    f=[(k+i,k+(i+1)%n,(k+(i+1)%n+n)%N,(k+i+n)%N)
       for k in range(0,N if loop else N-n,n) for i in range(n)]
    sides=len(f)
    if not loop: f+=[tuple(reversed(range(n))),tuple(range(N-n,N))]
    solid(sum(rings,[]),f,c,range(sides) if sm else (),shade)

def circle(n,phase=0):
    return [(sin(i*tau/n+phase),-cos(i*tau/n+phase)) for i in range(n)]
def turn(p,a):
    x,y,z=p
    return (x*cos(a)-y*sin(a),x*sin(a)+y*cos(a),z)
def lathe(x,y,rings,c,n=12,sm=True,phase=0,loop=False,shade=.22):
    rows=[]
    for z,r,*more in rings:
        ry,dx,dy=(more+[0,0])[:3] if more else (r,0,0)
        rows.append([(x+dx+r*u,y+dy+ry*v,z) for u,v in circle(n,phase)])
    loft(rows,c,sm,loop,shade)
def rect(w,d,b=0):
    a=w/2; h=d/2
    if not b:return [(-a,-h),(a,-h),(a,h),(-a,h)]
    b=min(b,a*.85,h*.85)
    return [(-a+b,-h),(a-b,-h),(a,-h+b),(a,h-b),(a-b,h),(-a+b,h),(-a,h-b),(-a,-h+b)]
def block(x,y,z,w,d,h,c,b=0,a=0,lean=0,tilt=0,taper=1):
    loft([[turn((x+u*s+t*lean,y+v*s,z+h*t+tilt*u),a) for u,v in rect(w,d,b)]
          for t,s in [(0,1),(1,taper)]],c)
def tube(path,r,c,n=7,sm=True):
    rows=[]; axis=None
    path=list(map(Vector,path))
    for i,p in enumerate(path):
        t=(path[min(i+1,len(path)-1)]-path[max(0,i-1)]).normalized()
        if axis is None:axis=t.orthogonal()
        b=t.cross(axis).normalized(); axis=b.cross(t)
        rad=r[i] if isinstance(r,list) else r
        rows.append([tuple(p+rad*(axis*u+b*v)) for u,v in circle(n)])
    loft(rows,c,sm)
def rod(p,q,r,c,n=6):tube([p,q],r,c,n)
def panel(points,y,d,c,a=0):
    loft([[turn((x,y+dy,z),a) for x,z in points] for dy in (-d/2,d/2)],c)
def arch(x,y,z,w,h,c,d=.02,a=0,n=6,point=False):
    r=w/2
    shape=[(-r,0),(r,0)]
    if point:shape += [(r,h-w),(.8*r,h-.53*w),(0,h),(-.8*r,h-.53*w),(-r,h-w)]
    else:shape += [(r*cos(i*pi/n),h-r+r*sin(i*pi/n)) for i in range(n+1)]
    panel([(x+u,z+v) for u,v in shape],y,d,c,a)
def door(x,y,z,w,h,a=0,trim=sand,inside=plum,point=False):
    arch(x,y,z,w*1.34,h+w*.18,trim,.045,a,point=point)
    arch(x,y-.018,z,w,h,inside,.028,a,point=point)
def drop(x,y,z,w,h,c,a=0,d=.018):
    pts=[(0,1),(.4,.52),(.5,.3),(.41,.12),(.2,.025),(0,0),(-.2,.025),(-.41,.12),(-.5,.3),(-.4,.52)]
    panel([(x+u*w,z+v*h) for u,v in pts],y,d,c,a)
def leaf(p,q,r,c,n=4):
    x,y,z=p; u,v,w=q
    tube([p,((u+x)/2,(y+v)/2,z+(w-z)*.74),q],[r*.18,r,r*.09],c,n,False)
def bush(x,y,z,s,count=6):
    for i in range(count):
        a=i*2.4; t=s*rnd(.45,1)
        leaf((x,y,z),(x+t*sin(a),y+t*cos(a)*.62,z+s*rnd(.65,1.65)),s*.31,greens[i%5])
def jar(x,y,z,s=1,c=clay,n=8):
    lathe(x,y,[(z+t*s,r*s) for t,r in [(0,.055),(.04,.078),(.115,.083),(.16,.046),(.18,.05)]],c,n)
    lathe(x,y,[(z+.17*s,.055*s),(z+.19*s,.055*s)],gold,n)
    lathe(x,y,[(z+.189*s,.04*s),(z+.191*s,.04*s)],dark,n)

# Export Blender's triangulation and split normals directly, keeping float linear colours.
def export(name,height=None,width=None):
    def world():
        return np.array([tuple(v+p.joint) for p in parts for v in p.v])
    xyz=world(); low=xyz.min(0); high=xyz.max(0)
    scale=np.ones(3); shift=np.zeros(3)
    if name not in ('water_yoke','digger_pick'):
        shift=-(low+high)/2;shift[2]=-low[2]
        if height:scale[2]=height/(high[2]-low[2])
        if width:scale[:2]=width/max(high[:2]-low[:2])
    data=bytearray()
    doc=dict(asset=dict(version="2.0",generator="Parish / Blender 4.2"),scene=0,
             scenes=[dict(nodes=list(range(len(parts))))],nodes=[],meshes=[],accessors=[],bufferViews=[],
             materials=[dict(name="Matte",pbrMetallicRoughness=dict(metallicFactor=0,roughnessFactor=1))])
    def put(arr,kind):
        a=np.array(arr,dtype='<I' if kind=='SCALAR' else '<f')
        idx=len(doc['accessors'])
        doc['bufferViews'].append(dict(buffer=0,byteOffset=len(data),byteLength=a.nbytes))
        data.extend(a.tobytes())
        acc=dict(bufferView=idx,componentType=5125 if kind=='SCALAR' else 5126,count=len(a),type=kind)
        if kind=='VEC3':acc.update(min=a.min(0).tolist(),max=a.max(0).tolist())
        doc['accessors'].append(acc)
        return idx
    def yup(v):return (float(v[0]),float(v[2]),float(-v[1]))
    total=0
    for k,p in enumerate(parts):
        mesh=bpy.data.meshes.new(p.name)
        move=(np.array(p.joint)+shift)*scale if len(parts)>1 else np.zeros(3)
        mesh.from_pydata((np.array(p.v)+p.joint+shift)*scale-move,[],p.f)
        bm=bmesh.new();bm.from_mesh(mesh)
        for f,s in zip(bm.faces,p.sm):f.smooth=s
        assert all(e.is_manifold for e in bm.edges),name
        bmesh.ops.recalc_face_normals(bm,faces=list(bm.faces))
        # Check every disconnected component independently before splitting normals.
        pending=set(bm.faces)
        while pending:
            stack=[pending.pop()]
            volume=0
            while stack:
                face=stack.pop()
                a=face.verts[0].co
                for j in range(1,len(face.verts)-1):
                    volume+=a.dot(face.verts[j].co.cross(face.verts[j+1].co))
                for edge in face.edges:
                    for other in edge.link_faces:
                        if other in pending:
                            pending.remove(other)
                            stack.append(other)
            assert volume>0,(name,'inverted or empty component',volume)
        bm.to_mesh(mesh);bm.free();mesh.update()
        indices=[]; coords=[]; norms=[]; cols=[]; cache={}
        normals=mesh.corner_normals
        for tri in mesh.loop_triangles:
            for i,j in zip(tri.vertices,tri.loops):
                normal=yup(normals[j].vector)
                key=(i,normal)
                if key not in cache:
                    cache[key]=len(coords)
                    coords.append(yup(mesh.vertices[i].co)); norms.append(normal);cols.append(p.c[i])
                indices.append(cache[key])
        total+=len(indices)//3
        attrs=dict(POSITION=put(coords,'VEC3'),NORMAL=put(norms,'VEC3'),COLOR_0=put(cols,'VEC3'))
        doc['meshes'].append(dict(name=p.name,primitives=[dict(attributes=attrs,indices=put(indices,'SCALAR'),material=0)]))
        node=dict(name=p.name,mesh=k)
        if any(move):node['translation']=yup(move)
        doc['nodes'].append(node)
        bpy.data.meshes.remove(mesh)
    doc['buffers']=[dict(byteLength=len(data))]
    js=json.dumps(doc,separators=(',',':')).encode()
    js+=b' '*(-len(js)%4)
    Path('public/models/'+name+'.glb').write_bytes(struct.pack('<4sIII4s',b'glTF',2,28+len(js)+len(data),len(js),b'JSON')+js+struct.pack('<I4s',len(data),b'BIN\0')+data)
    print(name,total)
    parts.clear()
parts=[]
for module in ['buildings','figures','scenery']:
    file=root/(module+'.py')
    if file.exists():exec(compile(file.read_text(),str(file),'exec'))

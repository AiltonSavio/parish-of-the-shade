"""Render exported meshes in Blender Cycles. Only the previews receive ink."""
import bpy, sys, math, os, random
from pathlib import Path
import numpy as np
from mathutils import Vector, Euler
from math import sin,cos,pi
sys.dont_write_bytecode=True
root=Path(__file__).resolve().parent
sys.path.insert(0,str(root))
from check import read,limits,buildings
random.seed(512)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.render.engine='CYCLES'
scene.cycles.samples=6
scene.cycles.max_bounces=0
scene.cycles.use_denoising=False
scene.cycles.use_adaptive_sampling=False
scene.render.film_transparent=True
scene.view_settings.view_transform='Standard'
scene.world=bpy.data.worlds.new('Sky')
scene.world.color=(0,0,0)
def obj(name,data):
    ob=bpy.data.objects.new(name,data); scene.collection.objects.link(ob)
    return ob
sun=obj('sun',bpy.data.lights.new('sun','SUN'))
sun.rotation_euler=Vector((.62,.36,-.81)).to_track_quat('-Z','Y').to_euler()
sun.data.energy=3.05;sun.data.color=(1,.864,.666);sun.data.angle=.115
cam=scene.camera=obj('camera',bpy.data.cameras.new('ortho'))
cam.data.type='ORTHO'
material=bpy.data.materials.new('paint')
material.use_nodes=True
nodes=material.node_tree.nodes
shader=nodes['Principled BSDF']
shader.inputs['Roughness'].default_value=1
color=nodes.new('ShaderNodeVertexColor')
color.layer_name='paint'
material.node_tree.links.new(color.outputs[0],shader.inputs[0])
ambient=nodes.new('ShaderNodeMixRGB')
ambient.blend_type='MULTIPLY'
ambient.inputs[0].default_value=1
ambient.inputs[2].default_value=(.56,.447,.619,1)
material.node_tree.links.new(color.outputs[0],ambient.inputs[1])
material.node_tree.links.new(ambient.outputs[0],shader.inputs['Emission Color'])
shader.inputs['Emission Strength'].default_value=.85
material.cycles.emission_sampling='NONE'
def mesh(name,points,faces,colors,normals=None):
    m=bpy.data.meshes.new(name)
    m.from_pydata(points,[],faces)
    m.materials.append(material)
    attr=m.color_attributes.new(name='paint',type='FLOAT_COLOR',domain='POINT')
    attr.data.foreach_set('color',np.c_[colors,np.ones(len(points))].astype('f').ravel())
    if normals is not None:
        m.polygons.foreach_set('use_smooth',np.ones(len(faces),dtype=bool))
        m.normals_split_custom_set_from_vertices(normals)
    return m
def blender(pts):return [(x,-z,y) for x,y,z in pts]
assets={name:[mesh(name,blender(v),f,c,blender(n)) for _,v,n,c,f in read(name)] for name in limits}
def place(name,x,y,a=0,scale=1,z=0):
    for m in assets[name]:
        if name=='parishioner' and m==assets[name][0] and scale==1.2:
            m=m.copy()
            robe=rgb(random.choice(['c35135','ffdc98','fff0ca','a1392b']))**2.4
            for v,col in zip(m.vertices,m.color_attributes['paint'].data):
                tint=rgb('3fb0a3')**2.4 if v.index>=40 else robe
                col.color=(*[col.color[k]*tint[k] for k in range(3)],1.)
        ob=obj(name,m); ob.location=(x,y,z);ob.rotation_euler.z=a
        ob.scale=(scale,)*3
def view(angle,size,center):
    cam.rotation_euler=(pi/2-angle,0,0)
    cam.location=Vector(center)+Vector((0,-cos(angle),sin(angle)))*30
    cam.data.ortho_scale=size
scene.use_nodes=True
scene.view_layers[0].use_pass_z=True
tree=scene.node_tree
out=tree.nodes.new('CompositorNodeOutputFile')
out.base_path=str(root)
out.file_slots[0].path='depth'
out.format.file_format='OPEN_EXR';out.format.color_depth='32'
tree.links.new(tree.nodes.get('Render Layers').outputs['Depth'],out.inputs[0])
def load(path):
    img=bpy.data.images.load(str(path))
    arr=np.empty(len(img.pixels),dtype='f')
    img.pixels.foreach_get(arr)
    arr=arr.reshape(img.size[1],img.size[0],4)
    bpy.data.images.remove(img)
    path.unlink()
    return arr
def rgb(h):return (np.array(list(bytes.fromhex(h)),dtype='f')/255+.055)/1.055
ink=rgb('2a1f2d')**2.4
def save(path,pixels):
    h,w,_=pixels.shape
    import zlib,struct
    def chunk(tag,data):
        return struct.pack('>I',len(data))+tag+data+struct.pack('>I',zlib.crc32(tag+data))
    linear=pixels[:,:,:3]/np.maximum(1e-9,pixels[:,:,3:])
    linear=np.clip(linear,0,1)
    srgb=np.where(linear>.0031308,1.055*linear**(1/2.4)-.055,12.92*linear)
    rgba=np.dstack([srgb,pixels[:,:,3]])
    rgba=np.rint(np.clip(rgba[::-1],0,1)*255).astype('u1')
    rows=b''.join(b'\0'+row.tobytes() for row in rgba)
    path.write_bytes(b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('>IIBBBBB',w,h,8,6,0,0,0))+
                     chunk(b'sRGB',b'\0')+chunk(b'IDAT',zlib.compress(rows,8))+chunk(b'IEND',b''))
def render(w,h,thick,edge):
    scene.render.resolution_x=w;scene.render.resolution_y=h
    scene.render.resolution_percentage=100
    path=root/'light.exr'
    scene.render.image_settings.file_format='OPEN_EXR'
    scene.render.image_settings.color_mode='RGBA'
    scene.render.filepath=str(path)
    bpy.ops.render.render(write_still=True)
    rgba=load(path)
    depth=load(root/'depth0001.exr')[:,:,0].copy()
    depth[rgba[:,:,3]<.25]=1e5
    # depth breaks receive fine inner marks and a wider outside silhouette
    border=np.zeros_like(depth)
    for i in range(-thick,thick+1):
        for j in range(-thick,thick+1):
            if 0<i*i+j*j<=thick*thick:
                diff=depth-np.roll(depth,(i,j),(0,1))
                if i*i+j*j<=max(2,(thick-2)**2):
                    border=np.maximum(border,.82*np.clip((diff-edge)/edge,0,1))
                border[diff>100]=1
    for k in range(4):rgba[:,:,k]=rgba[:,:,k]*(1-border)+border*(ink[k] if k<3 else 1)
    return rgba
def reduce2(pic):
    return (pic[::2,::2]+pic[1::2,::2]+pic[::2,1::2]+pic[1::2,1::2])*.25
def atlas():
    size=10
    angle=.32
    view(angle,size,(0,0,0))
    for i,name in enumerate(limits):
        rot=-.4 if name not in ("tower","screen","chapel") else -.23
        mat=Euler((0,0,rot)).to_matrix()
        vs=[mat@v.co for m in assets[name] for v in m.vertices]
        pts=np.array([(v.x,v.y*sin(angle)+v.z*cos(angle)) for v in vs])
        lo=pts.min(0);hi=pts.max(0)
        scale=1.73/max(hi-lo)
        x,y=np.array([i%5-2,2-i//5])*2-(hi+lo)*.5*scale
        place(name,x,y*sin(angle),rot,scale,y*cos(angle))
    # render by row to bound memory
    sheet=np.empty((1280,1280,4),dtype='f')
    for row in range(5):
        y=(2-row)*2
        view(angle,size,(0,y*sin(angle),y*cos(angle)))
        pic=reduce2(render(2560,512,5,.048))
        for col in range(5):
            name=list(limits)[row*5+col]
            tile=pic[:,col*256:col*256+256]
            if name in buildings and name not in ['tower','dormitory_b']:
                save(root.parent/'public/cards'/(name+'.png'),tile)
            tile[:,:,:3]+=(1-tile[:,:,3:])*(rgb(['ffedcf','f9dfbe'][(row+col)%2])**2.4)
            tile[:,:,3]=1
        sheet[(4-row)*256:(5-row)*256]=pic
    save(root/'contact.png',sheet)
    for ob in list(scene.objects):
        if ob.type=='MESH':bpy.data.objects.remove(ob,do_unlink=True)
def settlement():
    view(.405,13.35,(0,-.19,1.03))
    def floor(r,z,c,n=80):
        points=[(r*sin(i*2*pi/n),r*cos(i*2*pi/n),z) for i in range(n)]
        obj('floor',mesh('floor',points,[list(reversed(range(n)))],[rgb(c)**2.4]*n))
    floor(30,-.048,'ffdeae')
    floor(5.83,-.039,'c6885b')
    floor(5.79,-.033,'ffe3bd')
    floor(4.38,-.027,'eeb681')
    floor(3.35,-.021,'fae4be')
    floor(2.64,-.015,'74b9a2')
    floor(1.49,-.009,'188b88')
    # Broken radial paving with narrow sand joints.
    stones=[]; colours=[]; faces=[]
    for row in range(10):
        r=1+row*.478
        n=int((r+.2)*9.6)
        for i in range(n):
            h=(i+.5*(row%2))*2*pi/n
            f=len(stones)
            for rad,angle in [(r,h),(r+.466,h),(r+.466,h+6.24/n),(r,h+6.24/n)]:
                stones.append((rad*cos(angle),rad*sin(angle),-.006))
            faces.append((f,f+1,f+2,f+3))
            base=random.choice(['77beb0','82cdb3','96d2bd','6fb8ad']) if row<4 else random.choice(['ffe5bd','ffebcf','ffdfaf','fff0d7'])
            colours.extend([rgb(base)**2.4]*4)
    obj('paving',mesh('paving',stones,faces,colours))
    place('tower',0,0,-.083)
    for i in range(15):
        a=i*.151-.26
        place('screen',-5.48*cos(a),5.48*sin(a),a-pi/2)
    for i in range(7):
        a=i*.151-.41
        place('screen',5.48*cos(a),5.48*sin(a),pi/2-a)
    for i in range(21):
        a=i*.301
        kind=random.choice(['rock_a','rock_b'] if sin(a)>-.14 else ['dune_a','dune_b','dune_c'])
        if sin(a)<-.65 and cos(a)<-.21: continue
        place(kind,7.42*cos(a),7.42*sin(a),a)
    for n,x,y,a in [
        ('chapel',3.18,2.93,.21),('lookout',-3.51,2.67,-.215),
        ('dormitory',-2.66,-.784,-.21),('dormitory_b',1.91,-.31,.136),
        ('dormitory',2.965,-1.189,.267),('dormitory',-2.13,2.13,-.44),
        ('brickworks',1.327,1.632,.21),('brickworks',3.84,1.17,.374),
        ('garden',-1.43,1.14,-.11),('garden',-2.39,-2.12,-.33),
        ('garden',-3.46,-1.54,-.23),('garden',2.002,-1.67,.17),
        ('garden',-3.7,.76,-.633),('garden',1.52,3.36,.16),
        ('cistern',3.98,-.453,.47),('cistern',-1.847,-3.49,-.279),
        ('infirmary',-3.69,-2.776,-.27),('infirmary',3.43,-2.65,.299),
        ('duct',-1.529,-2.498,-.141),('duct',4.161,.554,.95),
        ('bench',.69,-3.693,.173),('laundry',1.792,-3.096,.171),
        ('lamp',-.995,-2.091,0),('lamp',2.969,-2.845,0),('cart',-3.31,-4.891,-.45),
        ('jars',-2.441,-3.651,0),('jars',3.992,-1.327,0)]:
        place(n,x,y,a)
    for i,(x,y) in enumerate([(-4.51,-.67),(-3.09,-3.57),(-2.78,-4.221),(-1.601,-1.347),
                (-1.205,.055),(1.227,-1.109),(1.179,.585),(.463,-2.278),
                (-.661,-3.68),(.145,-4.501),(2.34,-4.181),(4.36,-1.929),(4.567,1.18)]):
        a=random.uniform(-.54,.54)
        place('parishioner',x,y,a,1.2)
        if i in [0,6,9]:place('water_yoke',x,y,a,1.2,.308)
    place('husk',4.889,-4.54,-.64)
    place('parishioner',-3.869,-4.82,-.41,1.2)
    place('digger_pick',-3.726,-4.903,-.41,1.24,.21)
    place('parishioner',3.488,-4.488,.227,1.2)
    place('digger_pick',3.624,-4.594,.227,1.24,.21)
    save(root/'scene.png',render(1600,900,2,.075))
if '--scene' not in sys.argv:atlas()
if '--atlas' not in sys.argv:settlement()

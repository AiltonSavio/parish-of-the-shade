"""Run python model/check.py. Reads the exported GLBs without Blender or dependencies."""
from pathlib import Path
import json, struct, math
from collections import Counter

base=Path(__file__).resolve().parents[1]
buildings=dict(tower=(5000,3.5),dormitory=(1500,2),dormitory_b=(1500,2),
               screen=(900,2.5),brickworks=(1500,1.3),garden=(1800,.75),
               duct=(700,.35),chapel=(1600,3),cistern=(1200,.9),
               infirmary=(1500,1.1),lookout=(1300,2.8))
limits={k:v[0] for k,v in buildings.items()}
limits.update(parishioner=700,digger_pick=200,water_yoke=200,husk=900)
limits.update({'dune_'+x:350 for x in 'abc'})
limits.update({'rock_'+x:500 for x in 'ab'})
limits.update({k:300 for k in 'jars lamp laundry bench cart'.split()})
parts={'parishioner':'body head arm_l arm_r leg_l leg_r'.split(),
       'husk':'body head leg_1 leg_2 leg_3 leg_4 leg_5 leg_6'.split()}

def read(name):
    raw=(base/'public/models'/(name+'.glb')).read_bytes()
    magic,version,size,length,kind=struct.unpack_from('<4sIII4s',raw)
    assert (magic,version,size,kind)==(b'glTF',2,len(raw),b'JSON')
    doc=json.loads(raw[20:20+length])
    data=memoryview(raw)[28+length:]
    def array(i):
        a=doc['accessors'][i]; view=doc['bufferViews'][a['bufferView']]
        fmt={5126:'<3f',5125:'<I'}[a['componentType']]
        start=view.get('byteOffset',0)+a.get('byteOffset',0)
        return list(struct.iter_unpack(fmt,data[start:start+a['count']*struct.calcsize(fmt)]))
    assert len(doc['materials'])==1 and not any(doc.get(k) for k in ['textures','cameras','images','extensions'])
    assert len(doc['meshes'])==len(doc['nodes'])==len(parts.get(name,[name]))
    assert sorted(doc['scenes'][0]['nodes'])==list(range(len(doc['nodes'])))
    assert sorted(n['mesh'] for n in doc['nodes'])==list(range(len(doc['meshes'])))
    for node in doc['nodes']:
        assert 'scale' not in node and 'rotation' not in node and 'matrix' not in node
        prim,=doc['meshes'][node['mesh']]['primitives']
        assert prim['material']==0
        attrs=prim['attributes']
        assert set(attrs)=={'POSITION','NORMAL','COLOR_0'},'missing or extra vertex attributes'
        points,normals,colors=[array(attrs[k]) for k in ['POSITION','NORMAL','COLOR_0']]
        shift=node.get('translation',[0]*3)
        points=[tuple(a+b for a,b in zip(p,shift)) for p in points]
        assert len(points)==len(normals)==len(colors)
        assert all(0<=x<=1 for c in colors for x in c)
        if name=='parishioner' and node['name']=='body':
            assert all(r==g==b and r>.46 for r,g,b in colors),'non-neutral clothing'
        assert all(math.isclose(math.hypot(*n),1,abs_tol=.001) for n in normals),'invalid normals'
        idx=[x for x, in array(prim['indices'])]
        assert len(idx)%3==0 and max(idx)<len(points)
        yield node['name'],points,normals,colors,list(zip(*[iter(idx)]*3))

def check(name):
    items=list(read(name))
    assert sorted(i[0] for i in items)==sorted(parts.get(name,[name])),'missing named part'
    count=sum(len(i[-1]) for i in items)
    assert count<=limits[name],f'{count} triangles > {limits[name]}'
    for _,v,_,_,faces in items:
        edges=Counter()
        for i,j,k in faces:
            a,b,c=v[i],v[j],v[k]
            edges.update([(a,b),(b,c),(c,a)])
            x,y,z=(b[t]-a[t] for t in range(3))
            u,w,r=(c[t]-a[t] for t in range(3))
            assert math.hypot(y*r-z*w,z*u-x*r,x*w-y*u)>1e-10,'zero-area triangle'
        assert all(edges[b,a]==n for (a,b),n in edges.items()),'open edge or winding'
    coords=list(zip(*(p for i in items for p in i[1])))
    if name in buildings:
        radius=1 if name=='tower' else .43
        assert max(abs(v) for axis in [0,2] for v in coords[axis])<=radius+.00001,'footprint'
    if name not in ['digger_pick','water_yoke']:
        assert abs(min(coords[1]))<.00001,'ground'
        h=buildings.get(name,(None,{'parishioner':.46,'lamp':.55}.get(name)))[1]
        if h:assert abs(max(coords[1])-h)<.00001,'height'
        for axis in (0,2):
            assert abs(min(coords[axis])+max(coords[axis]))<.00001,'centering'
        extent={'husk':(2,.6),'laundry':(0,.7),'rock':(0,2.5),'dune':(0,1)}.get(name.split('_')[0])
        if extent:
            axis,size=extent
            assert abs(max(coords[axis])-min(coords[axis])-size)<.00001,'length' 
    print(f'{name:15} {count:4}/{limits[name]:4}')
if __name__=='__main__':
    if not __debug__:raise SystemExit('Run without -O to enable geometry assertions')
    errors=[]
    for name in limits:
        try:check(name)
        except Exception as e:errors.append(f'{name}: {e!r}')
    if errors:raise SystemExit('\n'.join(errors))
    print(f'{len(limits)} GLBs passed')

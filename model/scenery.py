for i,name in enumerate(['dune_a','dune_b','dune_c','rock_a','rock_b']):
    part(name)
    big=i>=3
    if not big:
        # Three wind directions, with a stepped bright crust and a buried lee side.
        for k in range(2):
            rows=[]
            for t,r in [(0,1),(.45,.89),(.59,.8),(.63,.79),(1,.39)]:
                row=[]
                for u,v in circle(8,.18):
                    dx=.17*(i-1)
                    x=(k-.5)*.26+u*(.39-k*.11)*r+t*dx
                    y=(k-.5)*.18+v*(.27-k*.07)*r+.06*t
                    z=t*(.243-k*.061)*(1+.22*sin(u*3+i)+.14*v)
                    row.append((x,y,z))
                rows.append(row)
            loft(rows,[c for c in (stone,sand,cream,white,white) for _ in range(8)])
    for j in range(4 if big else 0):
        x=(j-1)*.212; y=rnd(-.106,.103)
        w=rnd(.232,.34);h=rnd(.125,.27) if not big else rnd(.21,.39)
        lean=rnd(-.145,.133)
        rows=[]
        for t,r in [(0,1),(.53,.845),(1,.306)]:
            rows.append([(x+u*w*r*rnd(.88,1.14)+lean*t,y+v*w*r,z) for u,v in circle(7) for z in [h*t*rnd(.77,1.17)]])
        loft(rows,[c for c in (stone if big else sand,cream,white) for _ in range(7)])
    for j in range(10 if big else 7):
        x=rnd(-.326,.294);y=rnd(-.165,.122)
        h=rnd(.195,.49);r=rnd(.039,.105); dx=rnd(-.097,.132)
        if not big:
            x=(j-3)*.109
            y=.12*sin(j*.79+i)
            h=.173+.229*exp(-((j-i*1.37-1.35)/1.7)**2)
            dx=(i-1)*.098+.035*sin(j)
            r*=.81
        else:
            dx*=1.47
            if j<3:h+=.166
        lathe(x,y,[(0,r),(h*.72,r*.844,r*.714,dx*.71,0),(h,.013,.015,dx,0)],[c for c in (stone,cream,white) for _ in range(5)],5,False)
    export(name,1.2 if big else .45,2.5 if big else 1)
part('jars')
jar(-.069,.017,0,1,clay,6)
jar(.058,.062,0,.834,oak,6)
jar(.051,-.066,0,.704,sea,6)
export('jars')
part('lamp')
block(0,0,0,.104,.107,.081,sand,.013)
rod((0,0,.045),(.013,0,.545),.021,wood)
rod((-.058,0,.49),(.177,0,.511),.017,oak)
rod((0,0,.351),(.098,0,.496),.011,wood)
rod((.132,0,.398),(.132,0,.512),.007,wood)
lathe(.132,0,[(.236,.021),(.311,.058),(.388,.041)],'ffcb44',8)
lathe(.132,0,[(.378,.063),(.419,.023)],brass,7)
lathe(.132,0,[(.227,.028),(.245,.039)],brass,7)
for i in range(4):
    a=pi/4+i*pi/2
    tube([(.132+r*sin(a),r*cos(a),z) for r,z in [(.025,.237),(.058,.314),(.049,.38)]],.005,wood,4)
export('lamp',.55)
part('laundry')
for s in [-1,1]:
    block(s*.315,0,0,.044,.052,.491,wood,lean=s*.012)
tube([(-.336,0,.452),(0,0,.387),(.336,0,.455)],.008,wood,5)
for i,c in enumerate([red,cream,aqua,white]):
    x=(i-1.5)*.149
    rows=[]
    for j in range(4):
        u=x+(j-1.5)*.04;z=.394+.19*abs(u)
        y=.013*sin(j*3.7)
        rows.append([(u,y+v,z+h) for v,h in [(0,0),(.016,0),(.042,-.168-i*.023),(.023,-.168-i*.023)]])
    loft(rows,c)
    block(x,-.011,.373+.19*abs(x),.017,.028,.041,oak)
export('laundry',.49,.7)
part('bench')
for s in [-1,1]:
    for t in [-1,1]:block(s*.226,t*.065,0,.043,.037,.135,wood,lean=-s*.016)
    block(0,s*.052,.129,.58,.098,.034,oak,.011)
    block(s*.226,.08,.134,.034,.034,.159,wood)
block(0,.081,.205,.562,.035,.089,oak,.01,tilt=.028)
for x in [-.228,.228]:
    rod((x,.052,.251),(x,.067,.251),.011,brass,6)
    rod((x,0,.054),(x*.61,0,.136),.016,wood,5)
block(0,0,.047,.457,.026,.036,wood)
export('bench')
part('cart')
block(0,0,.101,.481,.289,.061,oak,.023)
for s in [-1,1]:
    for x in [-.151,.151]:
        rod((x,.119*s,.081),(x,.169*s,.081),.081,plum,8)
        rod((x,.16*s,.081),(x,.182*s,.081),.04,sand,5)
    block(.21,.083*s,.116,.36,.021,.031,wood)
for j in range(2):
    for i in range(3-j):
        block((i-1+.46*j)*.135,0,.162+j*.075,.129,.231,.072,[clay,red,scarlet][i])
block(-.011,0,.154,.45,.297,.023,brass)
export('cart')

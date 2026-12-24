part('tower')
# A continuous rolled lip folds back inside the cooling basin.
profile=[(.78,.98),(.93,.935),(1.12,.785),(1.39,.654),(1.72,.575),(2.06,.55),
         (2.46,.575),(2.88,.665),(3.25,.8),(3.4,.89),(3.475,.89),(3.5,.854),
         (3.5,.735),(3.435,.695),(3.21,.614),(2.86,.51),(2.84,.42),(.78,.42)]
lathe(0,0,profile,[c for c in [sand,cream,white,cream,cream,white,cream,cream,white,sand,cream,white,white,sea,aqua,glow,sea,teal] for _ in range(32)],32,True,0,True,.1)
lathe(0,0,[(2.83,.515),(2.91,.52),(2.96,.4)],glow,20)
lathe(0,0,[(0,.59),(.12,.58),(.5,.5),(.79,.56)],[c for c in [glow,glow,aqua,sea] for _ in range(16)],16)
def radial(a,r,z):return (r*sin(a),-r*cos(a),z)
for i in range(8):
    a=i*pi/4
    # adjoining vaults. Each cross section spans intrados to springing wall.
    curve=[(-pi/8,0),(-.306,0)]+[(-.306*cos(t*pi/10),.293+.432*sin(t*pi/10)) for t in range(11)]+[(.306,0),(pi/8,0)]
    # jambs and arch form one U-shaped strip
    rows=[]
    for j,(da,z) in enumerate(curve[1:-1]):
        edge=pi/8*(-1 if da<0 else 1)
        b=edge if j in (0,1,11,12) else da*1.15
        top=0 if j in (0,12) else (.325 if j in (1,11) else .81)
        rows.append([radial(a+da,.73,z),radial(a+da,.977,z),radial(a+da*1.045,1,z*1.055),
                     radial(a+b,.98,top),radial(a+b,.73,top)])
    # fill shoulders above the jambs
    for j in (1,11):
        rows[j][3]=radial(a+(-1 if j==1 else 1)*pi/8,.98,.81)
        rows[j][4]=radial(a+(-1 if j==1 else 1)*pi/8,.73,.81)
    loft(rows,[sea,sand,white,cream,sea])
    rod(radial(a,.81,.71),radial(a,.81,.51),.012,wood,5)
    lathe(*radial(a,.81,0)[:2],[(.4,.018),(.47,.048),(.53,.024)],'ffce57',6)
    for angle,size,col,depth in [(a+pi/8,.074,stone,.009),(a+pi/8,.052,sea,.019)]:
        band=[]
        for z,r in profile[1:10]:
            w=size/r*(1 if z<3 else .8)
            band.append([radial(angle+u*w,r+v,z) for u,v in [(-1,-.035),(1,-.035),(1,depth),(-1,depth)]])
        loft(band,col,True)
    for side in (-1,1):
        if i%2:
            leaf(radial(a+side*.032,.691,1.324),radial(a+side*.151,.635,1.552),.041,sea)
    if i%2:
        drop(0,-.616,1.529,.094,.21,sea,a,.061)
    if i%4==0:
        for y,z,w,h,c in [(-.581,1.83,.408,.69,sand),(-.599,1.87,.344,.60,plum),(-.615,1.935,.25,.46,sea),(-.63,1.977,.103,.197,aqua),(-.642,1.995,.049,.09,white)]:
            drop(0,y,z,w,h,c,a,.036)
        for sign in (-1,1):
            for j in range(2):
                leaf(turn((0,-.71+j*.045,1.25+j*.15),a),turn((sign*(.17-j*.038),-.65+j*.03,1.46+j*.14),a),.046,sea)
        drop(0,-.613,1.555,.097,.198,sea,a,.063)
        for j in (-1,0,1):
            leaf(turn((j*.075,-.64,2.635),a),turn((j*.21,-.78,3.18-abs(j)*.095),a),.052,brass)
export('tower',3.5,2)

def roof(x,y,z,w,d,h,n=12,shape=.46):
    rows=[]
    for t,s in [(0,.9),(.16,1),(.47,1),(.84,.85),(1,.55)]:
        def curve(u):return copysign(abs(u)**shape,u)
        rows.append([(x+w*s*curve(u)/2+t*.015,y+d*s*curve(v)/2,z+t*h+.025*u) for u,v in circle(n,pi/n)])
    loft(rows,[c for c in [wine,wine,red,red,clay] for _ in range(n)],True)
    for i in [n-1,n//2-1]:
        tube([rows[j][i] for j in (1,2,3,4)],.0075,scarlet,4,False)
    for i in [1,n-2]:
        tube([rows[j][i] for j in (1,2,3,4)],.006,sand,3,False)
def window(x,y,z,w,h,a):
    if a==0:arch(x,y+.008,z-.009,w+.034,h+.037,white,.034,a,n=5)
    arch(x,y,z,w,h,plum,.035,a,n=5)
    block(x,y-.03,z-.022,w*1.38,.064,.036,sand,a=a)
    for s in ([-1,1] if abs(a)<.01 else []):
        block(x+s*.105*w,y-.036,z+h*.36,.016,.015,.022,cream,a=a)
for rounded in [False,True]:
    name='dormitory'+('_b' if rounded else '')
    part(name)
    if rounded:
        lathe(0,0,[(0,.384),(.14,.39),(1.16,.369),(1.78,.374)],cream,18,True,pi/18)
        for z in [.55,1.73]:
            lathe(0,0,[(z,.385),(z+.03,.385)],sand,16)
        for i in range(5):
            for j in range(4):
                a=tau*i/5
                if j==0 and i:continue
                if j==0:door(0,-.382,0,.188,.39,a,stone)
                else:window(0,-.371,.613+.408*(j-1),.156,.253,a)
        for s in [-1,1]:bush(s*.226,-.302,.016,.151,4)
        roof(0,0,1.737,.85,.85,.255,16,.84)
    else:
        block(0,0,0,.745,.62,1.78,cream,.045,lean=.02,taper=.97)
        for z in [.1,.525,.932,1.34,1.732]:
            block(.01,0,z,.752,.632,.026,sand,tilt=.013)
        for i in range(4):
            a=i*pi/2
            y=-.314 if not i%2 else -.373
            if i%4==0:door(.01,y-.003,0,.178,.39,a,stone)
            for j in range(3):
                for x in ([-.154,.163] if i==0 else [0]):
                    window(x,y,.6+j*.405+.03*x,.133,.256,a)
        roof(.008,0,1.742,.84,.73,.25)
        for s in [-1,1]:bush(s*.267,-.342,.014,.172,4)
        for x,z in [(-.251,.382),(.263,.22),(-.055,1.294),(.255,.93),(-.24,1.67)]:
            block(x,-.309,z,.106,.021,.056,'efbc89')
    export(name,2,.85)

part('screen')
for j in range(2):
    for i in range(5-j):
        w=.83/(5-j)
        block((i-2+j*.5)*w,0,j*.228,w-.004,.265-j*.043,.226+rnd(-.01,.01),random.choice([cream,white,cream,sand]),.018,tilt=rnd(-.1,.1))
for s in (-1,1):
    tube([(s*.325,0,.38),(s*.341,0,1.57),(s*.37,0,2.43+s*.07)], [.034,.024,.029],wood)
    for z in [.52,2.27+s*.07]:
        rod((s*(.33 if z<1 else .365),0,z),(s*(.33 if z<1 else .365),0,z+.055),.037,brass)
    rod((s*.365,0,2.29+s*.07),(s*.41,-.151,.05),.009,oak,4)
rows=[]; cord=[]
for i in range(13):
    t=(i-6)/6; z=2.09+t*t*.2+.07*t
    y=-.048*(1-t*t)+.012*cos(i*2)
    cord.append((t*.365,y,z))
    rows.append([(t*w,y+v,h) for w,v,h in [(.33,0,.375+.117*t*t),(.338,-.036,1.24+.13*t*t),(.365,0,z),(.365,.022,z),(.338,-.014,1.24+.13*t*t),(.33,.022,.375+.117*t*t)]])
loft(rows,[c for i in range(13) for c in [sand,cream if i%3 else 'f7cb93',white,white,cream,sand]])
tube(cord,.014,wood,5)
drop(0,-.098,.899,.308,.823,sea,d=.044)
for s in [-1,1]:
    for j in range(2):
        leaf((0,-.126,1.016+.165*j),(s*(.121-.038*j),-.126,1.221+j*.154),.023,cream)
rod((0,-.13,.84),(0,-.13,1.53),.012,cream)
export('screen',2.5,.85)

part('brickworks')
block(-.066,.04,0,.628,.565,.755,clay,.039,lean=-.014)
roof(-.058,.04,.718,.702,.621,.153,12,.3)
block(-.118,.116,.845,.46,.324,.15,red,.035)
block(-.118,.116,.96,.486,.342,.045,scarlet,.028)
for x in [-.223,.082]:
    door(x,-.249,0,.202,.531,0,red)
    arch(x,-.286,.018,.146,.241,brass,.012)
    drop(x,-.301,.021,.089,.198,gold)
    for j in [-1,0,1]:
        block(x+j*.095,-.281,.532-abs(j)*.045,.056,.036,.074,scarlet)
block(.286,-.145,0,.214,.269,1.25,red,.015,lean=.023,taper=.72)
for z in [.07,.52,.843,1.19]:
    block(.289+z*.016,-.149,z,.23-z*.03,.289-z*.04,.058,clay,.014)
block(.309,-.148,1.244,.147,.201,.01,plum)
for i in range(16):
    z=.111+i*.057
    block(.291+.038*(-1)**i,-.281+.029*z,z,.075,.026,.045,random.choice([clay,scarlet,wine]))
for j in range(2):
    for i in range(5):
        block(-.306+i*.127,-.245,.603+j*.061,.118,.022,.052,[red,clay,scarlet][(i+j)%3])
for i in range(11):
    block(.249,.045+rnd(-.181,.18),.09+i*.053,.022,.121,.047,random.choice([scarlet,red]))
for i in range(3):
    for j in range(4-i):
        block(-.334+j*.135+i*.019,-.373,.083*i,.13,.127,.08,random.choice([red,clay,scarlet]),.009,tilt=rnd(-.026,.026))
export('brickworks',1.3,.85)

def canopy(w,y0,y1,z0,z1,colors,n=5):
    for i in range(n):
        rows=[]
        for j in range(5):
            t=j/4; y=y0+(y1-y0)*t
            z=z0+t*(z1-z0)-.056*sin(pi*t)
            rows.append([((i+u-n/2)*w/n,y,z+v+.018*(i+u-n/2)**2/n)
                         for u,v in [(0,0),(1,0),(1,.023),(0,.023)]])
        loft(rows,colors[i%len(colors)])
        x=(i+.5-n/2)*w/n; s=w/n
        panel([(x+u*s,z1+v+.018*(i+.5+u-n/2)**2/n) for u,v in [(-.5,.023),(.5,.023),(.48,-.038),(0,-.066),(-.48,-.038)]],y1,.022,colors[i%len(colors)])
part('garden')
block(0,0,0,.765,.642,.207,clay,.024)
block(0,0,.196,.782,.663,.041,oak,.012)
block(0,0,.23,.731,.619,.023,dark)
for x in (-.356,.356):
    for y in (-.292,.292):
        rod((x,y,0),(x+.018,y,.602+.32*y),.028,wood)
    rod((x+.018,-.338,.515),(x+.018,.336,.681),.018,oak)
for i in range(5):
    block(-.302+i*.151,-.324,.016,.142,.024,.169,[red,clay,scarlet][i%3],tilt=.035)
for i in range(4):
    for j in range(2):
        bush(-.27+i*.181,-.269+j*.45,.218,.195,7)
for i in range(6):
    x=-.29+.114*i
    leaf((x,-.27,.303),(x+.068*cos(3*i),-.397,.16+.059*sin(i*4)),.051,greens[i%5])
canopy(.824,.355,-.32,.716,.575,[white,'ffdda0'])
export('garden',.75,.85)

part('duct')
for s in (-1,1):
    x=s*.306
    block(x,0,0,.243,.315,.134,cream,.025)
    block(x,0,.11,.214,.281,.052,sand,.018)
    block(x+.042,-.157,.043,.078,.013,.052,stone)
    lathe(x,0,[(.147,.101),(.172,.107),(.193,.086)],wood,10)
path=[(-.305,0,.166),(-.305,0,.223),(-.287,0,.264),(-.248,0,.285),(-.19,0,.285)]
tube(path+[(-x,y,z) for x,y,z in path[::-1]],.066,brass,10)
for x in (-.184,0,.184):
    tube([(x+u,0,.285) for u in (-.024,-.018,.018,.024)],[.069,.081,.081,.069],wood,8)
    rod((x-.009,0,.285),(x+.009,0,.285),.083,gold,6)
export('duct',.35,.85)

part('chapel')
# pointed arch with splayed foot and inset inner reveal
outline=[(.423,0,.234,0),(.39,.83,.214,.83),(.346,1.622,.193,1.582),
         (.292,2.093,.162,1.99),(.189,2.451,.102,2.217),(.11,2.634,.052,2.34),(0,2.796,0,2.453)]
rows=[]
for x,z,u,h in outline[:-1]+[(-x,z,-u,h) for x,z,u,h in outline[::-1]]:
    rows.append([(x,-.214,z),(.8*x+.2*u,-.26,.8*z+.2*h),(u,-.26,h),(u,-.205,h),(u,.21,h),(x,.21,z)])
loft(rows,[cream,white,cream,stone,wine,sand])
for s in [-1,1]:
    tube([(s*(x*.7+u*.3),-.259,z*.7+h*.3) for x,z,u,h in outline],.014,gold,5)
    tube([(s*x,.108,z) for x,z,u,h in outline[1:]],.041,red,6)
block(0,0,0,.53,.466,1.309,cream,.021)
block(0,0,1.28,.58,.51,.076,sand,.025)
door(0,-.247,0,.206,.91,trim=stone,point=True)
arch(0,-.282,0,.124,.71,wood,point=True)
drop(0,-.284,.945,.091,.231,sea)
rod((0,0,2.017),(0,0,2.53),.03,wood)
lathe(0,0,[(1.563,.177),(1.626,.193),(1.687,.132),(1.926,.107),(2.009,.079),(2.048,.025)],gold,12)
lathe(0,0,[(1.572,.189),(1.616,.196)],brass,12)
lathe(0,0,[(1.44,.018),(1.488,.05),(1.564,.033)],brass,8)
halo=[(.357*u,.055,2.511+.377*v) for u,v in circle(23)]
tube(halo+[halo[0]],.023,gold,5)
for i in range(-9,10):
    t=i*pi/12
    leaf((.371*sin(t),.055,2.511+.384*cos(t)),(.431*sin(t),.055,2.511+(.549-.098*(i%2))*cos(t)),.022,gold)
for s in [-1,1]:bush(s*.297,-.304,.005,.173,3)
export('chapel',3,.85)

part('cistern')
lathe(0,.06,[(0,.386),(.078,.403),(.13,.377),(.527,.369),(.593,.39)],cream,14)
for z,r,c in [(.067,.406,sand),(.493,.378,sea),(.562,.4,stone)]:
    lathe(0,.06,[(z,r),(z+.043,r)],c,14)
lathe(0,.06,[(.601,.376),(.686,.35),(.781,.272),(.834,.163),(.853,.069)],aqua,16)
lathe(0,.06,[(.831,.106),(.858,.105),(.9,.047)],gold,10)
for i in range(9):
    a=i*tau/9
    block(0,-.322,.196+.127*(i%2),.119,.031,.086,sand,a=a)
tube([(0,-.279,.365),(0,-.41,.365),(0,-.464,.327),(0,-.464,.269)],.041,brass,9)
rod((0,-.315,.365),(0,-.345,.365),.073,wood,9)
lathe(0,-.464,[(.251,.053),(.283,.053)],gold,9)
jar(-.222,-.328,0,1.21,red,7)
jar(.242,-.302,0,.99,oak,7)
for i in range(6):
    a=i*pi/3
    tube([(r*sin(a),.06-r*cos(a),z) for r,z in [(.38,.599),(.352,.689),(.275,.784),(.164,.838),(.095,.855)]],.009,sea,3)
drop(0,-.321,.423,.077,.122,sea)
export('cistern' ,.9,.85)

part('infirmary')
block(0,.156,0,.761,.493,.931,white,.037,lean=.016)
block(0,.149,.864,.799,.532,.085,sand,.018)
roof(.009,.151,.919,.827,.568,.17,12,.32)
door(0,-.1,0,.195,.681,trim=cream)
for s in [-1,1]:
    arch(s*.244,-.098,.427,.115,.227,teal)
    rod((s*.365,-.368,0),(s*.373,-.362,.72),.021,wood)
    x=s*.196
    for y in [-.379,-.132]:
        block(x,y,.024,.221,.038,.148,oak)
    block(x,-.264,.131,.245,.314,.061,wood,.021)
    block(x,-.264,.184,.228,.321,.071,cream,.034)
    block(x,-.161,.247,.187,.086,.047,white,.027)
    block(x,-.349,.221,.234,.092,.048,red,.01)
    block(x,-.35,.269,.237,.017,.004,scarlet)
    arch(0,-.384,.296,.161,.392,teal,.045,s*pi/2)
block(.009,-.153,.853,.043,.054,.167,red)
block(.009,-.155,.916,.139,.058,.047,red)
canopy(.819,-.078,-.408,.814,.679,[red,white],7)
export('infirmary',1.1,.85)

part('lookout')
for i in range(4):
    a=i*pi/2
    f=lambda x,y,z:turn((x,y,z),a)
    block(.274,-.274,0,.122,.122,.17,sand,.018,a)
    rod(f(.274,-.274,.113),f(.204,-.204,2.467),.046,wood)
    rod(f(.264,-.265,.198),f(-.229,-.24,1.056),.024,oak,5)
    rod(f(-.229,-.24,1.056),f(.22,-.222,1.805),.024,wood,5)
    rod(f(-.246,-.245,1.044),f(.246,-.245,1.044),.036,oak,5)
    for z in (.223,1.037,1.784,2.074):
        x=.274-.027*z
        rod(f(x,-x,z),f(x,-x,z+.051),.052,sand,5)
    block(0,-.268,1.731,.672,.072,.124,wood,a=a)
    block(0,-.245,2.075,.528,.052,.061,oak,a=a)
    if i: block(0,-.249,1.913,.431,.025,.133,clay,a=a)
block(0,0,1.844,.658,.633,.056,oak,.02)
for x in [-.107,.107]:rod((x,-.406,.02),(x,-.324,1.93),.021,wood,5)
for j in range(9):
    rod((-.126,-.407+j*.009,.194+j*.195),(.126,-.407+j*.009,.194+j*.195),.017,sand,5)
rows=[]
for z,w,t in [(2.36,.414,0),(2.414,.418,0),(2.528,.201,.027),(2.764,.037,.068)]:
    rows.append([(t+w*u,w*v,z+(.065 if u*v else 0)*(w/.42)) for u,v in [(-1,-1),(0,-1),(1,-1),(1,0),(1,1),(0,1),(-1,1),(-1,0)]])
loft(rows,[c for c in (red,cream,white,sand) for _ in range(8)])
rod((.068,0,2.724),(.068,0,2.827),.042,brass)
panel([(.07,2.827),(.36,2.806),(.069,2.708)],0,.024,red)
for i in range(4):
    a=i*pi/2
    tube([turn((u,-u,z),a) for u,z in [(.418,2.463),(.201,2.564),(.05,2.763)]],.013,red,4)
export('lookout' ,2.8,.85)

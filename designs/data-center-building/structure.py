"""Structural floor groups and the removable roof assembly."""
from math import ceil, cos, hypot, pi, sin, tan, tau

from mathutils import Quaternion, Vector

from geometry import bevel, box, group, instance, mesh, punch, revolved, sweep, tube
from parts import tile_field


def floor_slab(name, parent, at, size, mats):
    slab = box(name,parent,at,size,mats['concrete'],uv=1.2)
    slab.data.materials.append(mats['floor'])
    for face in slab.data.polygons:
        if face.normal.z > .99:
            face.material_index = 1
    return slab


def floors(ground, upper, config, mats):
    width, _, depth = config['size']
    grade, second = config['levels']
    bevel(floor_slab('Ground slab',ground,(0,0,grade/2),(width,depth,grade),mats),.014)
    slab = floor_slab('Second-storey structural slab',upper,(0,0,second-.113),(width-.11,depth-.10,.226),mats)
    # Roof and upper floor can be hidden independently in the GLB.
    stair_well = box('Temporary stairwell opening', upper, (-12.38,5.115,second), (2.60,5.17,.58), mats['trim'])
    punch(slab,stair_well)
    bevel(slab,.012)
    for level, z, top in ((ground,grade,second-.22),(upper,second,10.18)):
        for x in (-6.1,.0,6.1,12.2):
            for y in (-.40,5.98):
                box('Frame column', level, (x,y,(z+top)/2), (.36,.36,top-z), mats['lining'], .018)
                box('Column foot', level, (x,y,z+.052), (.43,.43,.104), mats['concrete'], .013, 1.1)
    foyer = group('PEDESTRIAN_VESTIBULE', ground)
    tile_field(foyer, 'Vestibule porcelain flags', -11.25, -9.30, -5.67, -5.96, grade+.009, mats['tile'], 202)
    for x in (-11.26,-5.65):
        box('Vestibule return partition', foyer, (x,-7.62,1.67), (.122,3.47,2.98), mats['lining'], .012)
        box('Vestibule skirting', foyer, (x,-7.62,.238), (.153,3.42,.106), mats['metal'], .008)
    for left,right in ((-11.30,-9.40),(-7.50,-5.61)):
        box('Inner vestibule wall',foyer,((left+right)/2,-5.91,1.67),(right-left,.123,2.98),mats['lining'],.009)
    box('Open passage lintel',foyer,(-8.45,-5.91,2.798),(1.98,.15,.724),mats['lining'],.008)
    for at in (-9.37,-7.53):
        box('Interior passage jamb', foyer, (at,-5.91,1.31), (.091,.16,2.26), mats['trim'], .01)

    receiving = group('EQUIPMENT_RECEIVING_ZONE', ground)
    box('Receiving floor finish', receiving, (10.17,-4.65,grade+.006), (10.46,4.44,.014), mats['dock'], .002, 1.3)
    for y in (-6.79,-2.51):
        box('Receiving lane edge paint', receiving, (10.16,y,grade+.015),
            (10.48,.068,.005), mats['edge'], .001)
    box('Receiving floor joint', receiving, (6.53,-4.65,grade+.0155), (.025,4.35,.004), mats['trim'], .001)
    box('Interior delivery partition', receiving, (10.26,-2.40,1.52), (6.8,.155,2.68), mats['lining'], .013)
    stairs(ground,upper,grade,second,mats)
    access_ladder(upper,second,config['size'][1],mats)


def bent_rail(name, parent, points, plane_normal, radius, mat):
    """Sweep a round rail in one plane, rounding each corner on its centreline."""
    points = [Vector(point) for point in points]
    directions = [(b-a).normalized() for a,b in zip(points, points[1:])]
    stations = [(points[0], directions[0])]
    for i, corner in enumerate(points[1:-1], 1):
        incoming, outgoing = directions[i-1], directions[i]
        angle = incoming.angle(outgoing)
        if angle < .001:
            continue
        # Shorten the radius on short returns so two neighbouring arcs can meet.
        trim = min(.072*tan(angle/2), (corner-points[i-1]).length*.45, (points[i+1]-corner).length*.45)
        axis = incoming.cross(outgoing).normalized()
        start = corner - incoming*trim
        center = start + axis.cross(incoming)*(trim/tan(angle/2))
        steps = max(2, ceil(angle/(pi/12)))
        for step in range(steps+1):
            rotation = Quaternion(axis, angle*step/steps)
            stations.append((center + rotation @ (start-center), rotation @ incoming))
    stations.append((points[-1], directions[-1]))

    across = Vector(plane_normal)
    rings = []
    for point, tangent in stations:
        radial = tangent.cross(across)
        rings.append([point + radius*(across*cos(j*tau/12) + radial*sin(j*tau/12)) for j in range(12)])
    return sweep(name, parent, rings, mat, smooth=True)


def stairs(ground,upper,grade,second,mats):
    stair = group('GROUND_STAIR',ground)
    rise = (second-grade)/30
    pitch, start = .280, 2.53
    turn = start+14*pitch
    landing = grade+15*rise
    back = turn+1.15
    box('Intermediate stair landing',stair,(-12.37,(turn+back)/2,landing-.093),
        (2.32,back-turn,.186),mats['concrete'],.008,.8)
    underside=landing-.186
    for x in (-13.38,-11.35):
        for y in (turn+.09,back-.11):
            box('Stair landing support',stair,(x,y,(underside+grade)/2),
                (.099,.099,underside-grade),mats['metal'],.006)

    for center,y0,sign,z0 in ((-12.96,start,1,grade),(-11.78,turn,-1,landing)):
        def post_y(step):
            return y0+sign*(step-.5)*pitch
        for step in range(1,15):
            top = z0+step*rise
            box('Stair tread',stair,(center,post_y(step),top-rise/2),
                (1.10,pitch+.002,rise+.001),mats['concrete'],.005,.72)
        for x in (center-.40,center+.40):
            stringer(stair,x,y0,sign,z0,rise,pitch,.186 if sign==1 else .226,mats)
            if sign==-1:
                # The intermediate landing carries the low end of the return flight.
                box('Landing edge bearing angle',stair,(x,y0-.072,z0-.052),
                    (.136,.196,.104),mats['metal'],.004)
        for side in (-1,1):
            x = center+side*.50
            for step in (1,5,10,14):
                top = z0+step*rise
                box('Stair rail stanchion',stair,(x,post_y(step),top+.47),
                    (.041,.041,.944),mats['metal'],.004)
            rails = []
            for h in (.48,.94):
                points=[(x,post_y(step),z0+step*rise+h) for step in (1,14)]
                # At the turn the outside rails bend onto the landing; the inside
                # rails end beside the last nosing and leave the crossover clear.
                if center < -12 and side==-1:
                    points.extend([(x,turn,landing+h),(x,back-.055,landing+h)])
                if center > -12 and side==1:
                    points = [(x,back-.055,landing+h),(x,turn,landing+h)]+points
                if center > -12:
                    points.extend([(x,start,second+h),(x,start-.17,second+h)])
                rails.append(points)
            if center > -12:
                # The handrail returns to the midrail at the upper landing.
                rails = [rails[1]+rails[0][::-1]]
            for points in rails:
                bent_rail('Stair flight rail',stair,points,(1,0,0),.023,mats['trim'])
    for x in (-13.46,-11.28):
        box('Turn landing guard post',stair,(x,back-.055,landing+.47),(.045,.045,.944),mats['metal'],.004)
    for h in (.48,.94):
        tube('Turn landing return rail',stair,[(-13.46,back-.055,landing+h),(-11.28,back-.055,landing+h)],
             [.023,.023],mats['trim'],sides=10)

    # The front rail ends at the upper-flight exit. Corner uprights are shared by adjacent runs.
    perimeter=[(-12.34,start-.05),(-13.73,start-.05),(-13.73,7.75),(-11.03,7.75),(-11.03,start-.05)]
    post_points=set(perimeter)
    for (x0,y0),(x1,y1) in zip(perimeter,perimeter[1:]):
        spans=max(1,round(hypot(x1-x0,y1-y0)/1.15))
        for i in range(1,spans):
            post_points.add((x0+(x1-x0)*i/spans,y0+(y1-y0)*i/spans))
    for x,y in sorted(post_points):
        box('Stairwell guard stanchion',upper,(x,y,second+.52),(.05,.05,1.044),mats['metal'],.004)
    for h in (.49,1.04):
        bent_rail('Stairwell guard rail',upper,[(x,y,second+h) for x,y in perimeter],
                  (0,0,1),.024,mats['trim'])


def stringer(root,x,y0,sign,z0,rise,pitch,landing_depth,mats):
    # Cut horizontal seats into each side plate. A step bears on its underside,
    # and the straight lower flange terminates flat on the departure platform.
    run=14*pitch
    profile=[(0,z0+.006)]
    for i in range(14):
        end=(i+1)*pitch
        profile.append((end,z0+i*rise+.006))
        if i<13:
            profile.append((end,z0+(i+1)*rise+.006))
    support=z0+15*rise-landing_depth+.008
    end=run+.14
    profile.extend([(run,support),(end,support)])
    slope=rise/pitch
    depth=rise+.17
    profile.extend([(end,z0+end*slope-depth),(depth/slope,z0),(0,z0)])
    n=len(profile)
    vertices=[(u,y0+sign*t,z) for u in (x-.045,x+.045) for t,z in profile]
    faces=[tuple(range(n)),tuple(reversed(range(n,2*n)))]
    faces.extend(((i+1)%n,i,i+n,(i+1)%n+n) for i in range(n))
    if sign < 0:
        faces=[tuple(reversed(face)) for face in faces]
    bevel(mesh('Folded steel stair stringer',root,vertices,faces,mats['metal']),.002)


# The hatch sits behind the stair opening, directly above the accessible upper floor.
HATCH_X, HATCH_Y = -12.38, 8.55
COWL_CENTERS = (-4.70,3.70)
SCUPPERS = (-9.40,9.40)
PIPE_OFFSET = .186


def access_ladder(upper,second,height,mats):
    root = group('ROOF_ACCESS_LADDER',upper)
    y = HATCH_Y+.30
    # Keep the ladder with the upper storey when the roof is removed.
    top = height-.234
    for x in (HATCH_X-.264,HATCH_X+.264):
        box('Fixed ladder stile',root,(x,y,(second+top)/2),(.045,.062,top-second),
            mats['metal'],.004)
        for z in (second+.42, second+2.38,top-.45):
            box('Ladder wall bracket',root,(x,(y+9.315)/2,z),(.046,9.315-y,.059),mats['trim'],.005)
            box('Ladder bracket wall plate',root,(x,9.305,z),(.105,.023,.144),mats['metal'],.003)
    pitch = (top-second-.21)/17
    rung = box('Fixed ladder rung',root,(0,0,0),(.537,.047,.032),mats['stainless'],.005)
    rung.location = (HATCH_X,y-.017,second+pitch)
    for i in range(2,18):
        copy = rung.copy()
        rung.users_collection[0].objects.link(copy)
        copy.location.z = second+i*pitch


def roof_height(height,x,y):
    # Fall toward the north eave and across to the two scupper valleys.
    return height-.328-.008*y+.0035*min(abs(x-c) for c in SCUPPERS)


def roof_sheet(root,width,height,depth,holes,mats):
    # The same tessellation supplies the sloped deck, membrane and their opening reveals.
    x0,x1 = -width/2+.188,width/2-.188
    y0,y1 = -depth/2+.188,depth/2-.188
    xs=sorted({x0,x1,0,*SCUPPERS,*(v for l,r,_,_ in holes for v in (l,r))})
    ys=sorted({y0,y1,*(v for _,_,b,t in holes for v in (b,t))})
    rows=len(xs)
    points=[(x,y,roof_height(height,x,y)) for y in ys for x in xs]
    faces=[]
    edges=set()
    for j,(b,t) in enumerate(zip(ys,ys[1:])):
        for i,(l,r) in enumerate(zip(xs,xs[1:])):
            if any(xl <= l and r <= xr and yl <= b and t <= yr for xl,xr,yl,yr in holes):
                continue
            at=j*rows+i
            face=(at,at+1,at+rows+1,at+rows)
            faces.append(face)
            for a,c in zip(face,(*face[1:],face[0])):
                if (c,a) in edges:
                    edges.remove((c,a))
                else:
                    edges.add((a,c))
    mesh('Sloped roof membrane',root,points,faces,mats['membrane'],uv_scale=1.4)
    count=len(points)
    skins=[tuple(reversed(face)) for face in faces]+[tuple(idx+count for idx in face) for face in faces]
    reveals=[(a,c,c+count,a+count) for a,c in sorted(edges)]
    mesh('Continuous roof deck',root,[(x,y,height-.50) for x,y,_ in points]+[(x,y,z-.003) for x,y,z in points],
         skins+reveals,mats['lining'])
    for i in range(15):
        x=-14.5+i*2.05
        interrupted=sorted((b,t) for l,r,b,t in holes if l-.018 < x < r+.018)
        cursor=y0
        for stop,resume in [*interrupted,(y1,y1)]:
            coords=[(x-.018,cursor),(x+.018,cursor),(x+.018,stop),(x-.018,stop)]
            if stop>cursor:
                mesh('Welded membrane lap',root,[(u,v,roof_height(height,u,v)+.004) for u,v in coords],
                     [(0,1,2,3)],mats['lap'])
            cursor=resume


def curb(root,name,x,y,outer,clear,bottom,top,mat):
    # Matched rectangular loops leave an unobstructed well and share the corners.
    verts=[]
    for z in (bottom,top):
        for w,d in (outer,clear):
            verts.extend((x+dx*w/2,y+dy*d/2,z) for dx,dy in ((-1,-1),(1,-1),(1,1),(-1,1)))
    faces=[]
    for i in range(4):
        j=(i+1)%4
        faces.extend([(i,j,j+8,i+8),(i+4,i+12,j+12,j+4),(i+8,j+8,j+12,i+12),(i,i+4,j+4,j)])
    return bevel(mesh(name,root,verts,faces,mat),.004)


def roof(root, config, mats):
    width,height,depth=config['size']
    outer,rail=depth/2,width/2
    holes=[(x-1.82,x+1.82,.49-.43,.49+.43) for x in COWL_CENTERS]
    holes.append((HATCH_X-.53,HATCH_X+.53,HATCH_Y-.46,HATCH_Y+.46))
    roof_sheet(root,width,height,depth,holes,mats)
    # Wrap the wall core all the way to the roof membrane. Copings lap both
    # faces; the two end caps fit between full-length side caps at the corners.
    wall=.336
    # The cladding ends partway up the parapet. Set the backing behind its
    # outside face, keeping the membrane on the original inside line.
    setback=.018
    depth_of_backing=wall-setback
    cap=.399
    inside=.366
    axis=(wall+setback)/2
    top=height-.044
    bottom=height-.505
    def backing(name,at,size,inner):
        part=box(name,root,at,size,mats['metal'],.006,1.4)
        part.data.materials.append(mats['membrane'])
        for face in part.data.polygons:
            if face.normal.dot(inner)>.99:
                face.material_index=1
    for side in (-1,1):
        x=side*(rail-axis)
        backing('Side parapet backing',(x,0,(top+bottom)/2),
                (depth_of_backing,depth-2*setback,top-bottom),(-side,0,0))
        box('Side parapet coping',root,(side*(rail-inside+cap/2),0,height-.036),
            (cap,depth+.066,.072),mats['trim'],.006)
    backing('Front parapet and membrane upstand',(0,-outer+axis,(top+bottom)/2),
            (width-2*wall,depth_of_backing,top-bottom),(0,1,0))
    for name,side in (('Front coping with drip fold',-1),('North coping',1)):
        box(name,root,(0,side*(outer-inside+cap/2),height-.036),
            (width-2*inside,cap,.072),mats['trim'],.006)
    for lo,hi in ((-rail+wall,-9.59),(-9.21,9.21),(9.59,rail-wall)):
        backing('North parapet return',((lo+hi)/2,outer-axis,(top+bottom)/2),
                (hi-lo,depth_of_backing,top-bottom),(0,-1,0))
    for x in SCUPPERS:
        scupper(root,x,outer,height,mats)
    first, second = COWL_CENTERS
    first_cowl = group('Roof exhaust cowl',root,(first,.49,roof_height(height,first,.49)))
    cowl(first_cowl,0,0,0,mats)
    instance(first_cowl,root,'Roof exhaust cowl',(second,.49,roof_height(height,second,.49)))
    access_hatch(root,roof_height(height,HATCH_X,HATCH_Y),mats)


def access_hatch(root,z,mats):
    # The inner flashing laps 6 mm over each cut edge of the structural deck.
    curb(root,'Raised roof access hatch frame',HATCH_X,HATCH_Y,(1.22,1.08),(1.048,.908),
         z-.023,z+.196,mats['metal'])
    curb(root,'Hatch compression gasket',HATCH_X,HATCH_Y,(1.197,1.055),(1.09,.95),
         z+.193,z+.209,mats['seal'])
    # Both pintles share an axis on the side opposite the ladder. Only the cover,
    # its centre knuckles and its operating handles rotate about this line.
    hinge=group('HATCH_HINGE_AXIS',root,(HATCH_X,HATCH_Y-.596,z+.265))
    lid=group('HATCH_COVER',hinge)
    box('Roof access hatch lid',lid,(0,.596,-.022),(1.28,1.14,.075),mats['trim'],.015)

    def knuckle(name,parent,x,length):
        left,right=x-length/2,x+length/2
        sleeve=tube(name,parent,[(left,0,0),(right,0,0)],[.021,.021],mats['metal'],sides=20)
        bore=tube('Temporary hinge bore',parent,[(left-.005,0,0),(right+.005,0,0)],
                  [.0082,.0082],mats['metal'],sides=20)
        punch(sleeve,bore)

    for x in (-.38,.38):
        knuckle('Hatch cover knuckle',lid,x,.058)
        box('Hatch cover hinge strap',lid,(x,.073,.018),(.056,.146,.012),mats['metal'],.003)
        for ear in (x-.047,x+.047):
            knuckle('Hatch fixed knuckle',hinge,ear,.030)
            box('Hatch hinge ear',hinge,(ear,0,-.064),(.029,.018,.107),mats['metal'],.003)
            box('Hatch hinge curb foot',hinge,(ear,.028,-.112),(.031,.075,.016),mats['metal'],.002)
        # Formed ends retain the pin outside the two fixed knuckles.
        pin_profile=[(-.067,.010),(-.064,.010),(-.063,.0075),(.063,.0075),(.064,.010),(.067,.010)]
        tube('Hatch continuous hinge pin',hinge,[(x+offset,0,0) for offset,_ in pin_profile],
             [radius for _,radius in pin_profile],mats['stainless'],sides=20)
        for seat in (.067,.112):
            revolved('Hatch strap rivet',lid,(x,seat),[(.021,.004),(.024,.007),(.027,.006),(.028,.003)],
                     mats['stainless'],sides=12)

    # The interior and exterior controls share the spindle through the insulated lid.
    x,y=.15,.982
    box('Hatch latch case',lid,(x,y,-.084),(.106,.106,.055),mats['metal'],.006)
    box('Hatch handle escutcheon',lid,(x,y,.019),(.081,.078,.009),mats['metal'],.007)
    tube('Hatch handle spindle',lid,[(x,y,-.130),(x,y,.044)],[.010,.010],mats['stainless'],sides=16)
    for elevation in (-.129,.044):
        box('Hatch turn handle',lid,(x+.046,y,elevation),(.128,.024,.017),mats['stainless'],.006)


def cowl(root,x,y,z,mats):
    curb(root,'Flashed roof curb',x,y,(4.18,1.33),(3.628,.848),z-.025,z+.148,mats['metal'])
    for side in (-1,1):
        box('Cowl end cheek',root,(x+side*1.932,y,z+.291),(.064,1.07,.31),mats['vent'],.009)
    box('Roof extract cowl folded top',root,(x,y,z+.471),(4.01,1.19,.09),mats['trim'],.014)
    for side in (-1,1):
        for station in (-1.37,-.46,.46,1.37):
            box('Cowl louver mullion',root,(x+station,y+side*.47,z+.285),(.035,.052,.283),mats['metal'],.003)
        for center in (.185,.277,.369):
            # Each blade falls outwards and turns down at the lip. Air passes between blades.
            section=[(-.038,center+.036),(.063,center-.013),(.063,center-.036),
                     (.055,center-.036),(.055,center-.018),(-.038,center+.027)]
            verts=[(u,y+side*(.486+offset),z+elev) for u in (x-1.91,x+1.91) for offset,elev in section]
            n=len(section)
            faces=[tuple(range(n)),tuple(reversed(range(n,2*n)))]
            faces.extend((i,i+n,(i+1)%n+n,(i+1)%n) for i in range(n))
            if side < 0:
                faces=[tuple(reversed(face)) for face in faces]
            mesh('Sloped cowl weather blade',root,verts,faces,mats['vent'])


def scupper(root,x,rear,height,mats):
    # An open top-to-back box: the roof-side throat feeds a hole through the invert.
    z=roof_height(height,x,rear-.201)
    throat=group('Roof scupper with open throat',root)
    for side in (-1,1):
        box('Scupper folded side cheek',throat,(x+side*.17,rear-.048,(z+height-.051)/2),
            (.04,.664,height-.051-z),mats['metal'],.003)
    box('Scupper throat lintel',throat,(x,rear-.050,height-.146),(.352,.656,.196),mats['metal'],.005)
    box('Scupper outer back',throat,(x,rear+.264,(z+height-.225)/2),(.35,.019,height-.225-z),mats['metal'],.004)
    invert = box('Scupper invert with drop outlet',throat,(x,rear-.0515,z-.009),(.376,.649,.018),mats['metal'])
    opening=box('Temporary drop outlet',throat,(x,rear+PIPE_OFFSET,z-.009),(.139,.126,.080),mats['void'])
    punch(invert,opening)
    bevel(invert,.002)
    # Close the reveal between the cut panel edge and the metal invert.
    box('Scupper apron return',throat,(x,rear+.005,(10.15+z-.017)/2),
        (.378,.032,z-.017-10.15+.004),mats['metal'],.002)
    for offset in (-.112,-.054,.054,.112):
        tube('Scupper leaf stop',throat,[(x+offset,rear-.342,z+.006),(x+offset,rear-.342,height-.239)],
             [.006,.006],mats['trim'],sides=8)


def discharge_shoe(ground,x,rear,mats):
    # Same inside section as the straight downpipe. Three mitred sections turn
    # the opening away from the wall, with rims only around the actual flow path.
    yc=rear+PIPE_OFFSET
    verts=[]
    for y,z,ny,nz in ((yc,.338,1,0),(yc,.238,1,.4142),(yc+.096,.142,.4142,1),(yc+.198,.142,0,1)):
        for w,d in ((.180,.164),(.139,.126)):
            verts.extend((x+dx*w/2,y+dd*d/2*ny,z+dd*d/2*nz)
                         for dx,dd in ((-1,-1),(1,-1),(1,1),(-1,1)))
    faces=[]
    for i in range(4):
        j=(i+1)%4
        faces.extend([(i,j,j+4,i+4),(24+i,28+i,28+j,24+j)])
        for a in (0,8,16):
            faces.extend([(a+i,a+i+8,a+j+8,a+j),(a+i+4,a+j+4,a+j+12,a+i+12)])
    bevel(mesh('Rainwater discharge shoe',ground,verts,faces,mats['metal']),.002)


def rainwater(ground,upper,config,mats):
    _,height,depth=config['size']
    second=config['levels'][1]
    rear=depth/2
    for x in SCUPPERS:
        discharge_shoe(ground,x,rear,mats)
        invert=roof_height(height,x,rear-.201)-.018
        for level,lo,hi in ((ground,.338,second),(upper,second,invert)):
            pipe=box('Rectangular rainwater downpipe',level,(x,rear+PIPE_OFFSET,(lo+hi)/2),
                     (.18,.164,hi-lo),mats['vent'])
            bore=box('Temporary rainwater bore',level,(x,rear+PIPE_OFFSET,(lo+hi)/2),(.139,.126,hi-lo+.06),mats['metal'])
            punch(pipe,bore)
            bevel(pipe,.004)
            z=lo+.70
            while z<hi-.25:
                band=box('Downpipe wall clip',level,(x,rear+PIPE_OFFSET,z),(.228,.226,.061),mats['trim'])
                cutter=box('Temporary clip opening',level,(x,rear+PIPE_OFFSET,z),(.18,.166,.15),mats['metal'])
                punch(band,cutter)
                bevel(band,.004)
                box('Downpipe clip wall stand-off',level,(x,rear+.042,z),(.067,.088,.047),mats['metal'],.004)
                box('Downpipe backing plate',level,(x,rear+.004,z),(.12,.017,.104),mats['metal'],.003)
                z+=1.62
        curb(upper,'Scupper receiver flange',x,rear+PIPE_OFFSET,(.318,.236),(.18,.164),invert-.089,invert,mats['metal'])

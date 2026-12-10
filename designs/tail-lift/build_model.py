"""Build two standalone animated GLBs in metres from a shared tail-lift rig."""
import json
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(HERE.parent / "campus-section"))
from campus_surfaces import grain, project_uv

D = json.loads((HERE / "dimensions.json").read_text())
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = "METRIC"
textured = set()


def finish(name, color, roughness, metallic=0, seed=None):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    rgb = [int(color[i:i+2], 16) / 255 for i in (0, 2, 4)]
    rgba = tuple(v/12.92 if v <= .04045 else ((v+.055)/1.055)**2.4 for v in rgb) + (1,)
    mat.diffuse_color = rgba
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if seed:
        grain(mat, color, seed=seed, mottling=.018, granules=.036)
        textured.add(mat)
    return mat


galv = finish("Zinc plated frame and pressed brackets", "777c73", .46, .66, 27)
steel = finish("Graphite painted structural steel", "343d3c", .49, .42, 56)
aluminum = finish("Brushed extruded aluminium", "848f89", .40, .74, 42)
machined = finish("Machined edges and exposed pins", "bcc4bc", .31, .79)
piston = finish("Hard chromed piston rods", "b4bdbe", .22, .93)
tread = finish("Milled aluminium traction", "566c65", .58, .55)
rubber = finish("Tire rubber and seals", "242826", .76, .06, 43)
black = finish("Molded graphite trim", "333934", .57, .17)
red = finish("Red reflector and rear lamps", "b23222", .33, .22)
cream = finish("Pale reflector inlays", "ddd9c3", .57, .23)
amber = finish("Amber signal lenses", "d79332", .35, .15)
paint = finish("Warm stone-grey vehicle paint", "a4b1ac", .32, .23)
paint_dark = finish("Van cargo door metal returns", "949b96", .48, .26)
glass = finish("Smoked cab glazing", "293832", .20, .33)
light = finish("Clear headlamp insert", "bdc5bd", .22, .62)
lining = finish("Cargo compartment wall lining", "77776b", .81, .05, 123)
ply = finish("Pressed beech door lining", "a1977e", .63, .07, 516)
floor = finish("Cargo floor phenolic anti-slip deck", "4b4b3e", .87, .02, 190)


def node(name, parent=None, location=(0,0,0), **extras):
    item = bpy.data.objects.new(name, None)
    scene.collection.objects.link(item)
    item.parent, item.location = parent, location
    for key,value in extras.items():
        item[key] = value
    return item


def mesh(name, parent, verts, faces, mat, bevel=0):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    data.update()
    data.materials.append(mat)
    if mat in textured:
        project_uv(data, {0: .30})
    item = bpy.data.objects.new(name, data)
    scene.collection.objects.link(item)
    item.parent = parent
    if bevel:
        mod = item.modifiers.new("Manufactured edge radius", "BEVEL")
        mod.width, mod.segments, mod.harden_normals = bevel, 3, True
        item.modifiers.new("Weighted corner normals", "WEIGHTED_NORMAL").keep_sharp = True
    return item


def extrude(name, parent, outline, lo, hi, mat, bevel=0):
    outline = list(outline)
    signed_area = sum(a[0]*b[1] - a[1]*b[0] for a,b in zip(outline, outline[1:]+outline[:1]))
    if signed_area < 0:
        outline.reverse()
    n = len(outline)
    verts = [(x, y, z) for z in (lo, hi) for x,y in outline]
    faces = [tuple(reversed(range(n))), tuple(range(n, n*2))]
    faces.extend((i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n))
    return mesh(name,parent,verts,faces,mat,bevel)


def box(name,parent,pos,size,mat,bevel=0):
    x,y,z = (v/2 for v in size)
    item = extrude(name,parent,[(-x,-y),(x,-y),(x,y),(-x,y)],-z,z,mat,bevel)
    item.location = pos
    return item


def profile(name,parent,outline,across,thickness,mat,bevel=0):
    item = extrude(name,parent,outline,-thickness/2,thickness/2,mat,bevel)
    item.rotation_euler.x = math.pi / 2
    item.location.y = across
    return item


def axle(name,parent,a,b,sections,mat,sides=24):
    start, delta = Vector(a), Vector(b)-Vector(a)
    rotation = delta.to_track_quat("Z","Y")
    verts, faces = [], [tuple(reversed(range(sides)))]
    for distance, radius in sections:
        for i in range(sides):
            angle = math.tau*i/sides
            verts.append(start+rotation @ Vector((radius*math.cos(angle),radius*math.sin(angle),distance*delta.length)))
    for k in range(len(sections)-1):
        lo,hi = k*sides,(k+1)*sides
        faces.extend((lo+i,lo+(i+1)%sides,hi+(i+1)%sides,hi+i) for i in range(sides))
    top = (len(sections)-1)*sides
    faces.append(tuple(top+i for i in range(sides)))
    item = mesh(name,parent,verts,faces,mat)
    if sides > 12:
        for poly in item.data.polygons[1:-1]:
            poly.use_smooth = True
    return item


def cylinder(name,parent,a,b,radius,mat,sides=24):
    return axle(name,parent,a,b,[(0,radius*.91),(.06,radius),(.94,radius),(1,radius*.91)],mat,sides)


def tube(name,parent,points,radius,mat,sides=10):
    points = [Vector(point) for point in points]
    verts, faces = [], []
    lateral = Vector((0,1,0))
    for i,point in enumerate(points):
        axis = (points[min(i+1,len(points)-1)]-points[max(0,i-1)]).normalized()
        lateral = (lateral - axis*lateral.dot(axis)).normalized()
        up = axis.cross(lateral)
        for j in range(sides):
            angle = math.tau*j/sides
            verts.append(point + radius * (math.cos(angle)*lateral + math.sin(angle)*up))
        if i:
            a,b = (i-1)*sides,i*sides
            faces.extend((a+j,a+(j+1)%sides,b+(j+1)%sides,b+j) for j in range(sides))
    end = (len(points)-1)*sides
    faces += [tuple(reversed(range(sides))),tuple(end+j for j in range(sides))]
    item = mesh(name,parent,verts,faces,mat)
    for poly in item.data.polygons[:-2]:
        poly.use_smooth = True
    return item


def cut(item,cutter):
    mod = item.modifiers.new("Wheel arch opening", "BOOLEAN")
    mod.operation, mod.object = "DIFFERENCE", cutter
    item.modifiers.move(len(item.modifiers)-1,0)
    bpy.context.view_layer.objects.active = item
    bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.data.objects.remove(cutter,do_unlink=True)


def studs(name,parent,pos,sizes,mat):
    box(name,parent,pos,sizes,mat,.003)


def build_van(root):
    van = node("VAN_BODY",root)
    ends = D["vehicleLength"]
    # Original short commercial van. Section changes describe the shoulder, windscreen and nose.
    sections = [
        (-ends, .705, .43, 1.12), (-4.60,.824,.388,1.22),(-4.51,.895,.366,1.298),
        (-4.39,.927,.356,1.357),(-4.17,.949,.358,1.392),(-4.01,.955,.363,1.410),
        (-3.925,.959,.363,1.434),(-3.82,.964,.369,1.563),(-3.66,.968,.375,1.755),
        (-3.48,.971,.378,1.955),(-3.29,.970,.381,2.032),(-3.05,.970,.384,2.060),
        (-2.70,.970,.391,2.060),(-1.18,.969,.395,2.048),(-.30,.964,.412,2.038),
        (-.12,.949,.438,2.024),(-.045,.925,.490,1.995),
    ]
    cab_section = [(-3.891,1.424),(-3.829,1.484),(-3.465,1.902),(-3.406,1.940),
                   (-3.060,1.933),(-3.014,1.888),(-3.012,1.477),(-3.052,1.424)]

    def dimensions_at(x):
        for first, second in zip(sections,sections[1:]):
            if first[0] <= x <= second[0]:
                t = (x-first[0])/(second[0]-first[0])
                return tuple(a+(b-a)*t for a,b in zip(first[1:],second[1:]))
        return sections[-1][1:]

    def side_at(x,z):
        w,base,roof = dimensions_at(x)
        stations = [(base,.85),(base+.095,.95),(.77,.986),(.96,1),(roof-.33,.99),(roof-.122,.935),(roof,.84)]
        for (a,ua),(b,ub) in zip(stations,stations[1:]):
            if a <= z <= b:
                return w*(ua+(ub-ua)*(z-a)/(b-a))
        return .85*w if z < .77 else .84*w

    verts, faces = [], []
    n = 14
    for x,w,base,roof in sections:
        # Open at the rear, with a broad shoulder and rounded roof transition.
        section = [(-.85,base),(.85,base),(.95,base+.095),(.986,.77),(1,.96),(.99,roof-.33),
                   (.935,roof-.122),(.84,roof),(-.84,roof),(-.935,roof-.122),
                   (-.99,roof-.33),(-1,.96),(-.986,.77),(-.95,base+.095)]
        verts.extend((x,w*y,z) for y,z in section)
    for k in range(len(sections)-1):
        # Outward normals for CCW sections along the vehicle's longitudinal axis.
        a,b = k*n,(k+1)*n
        faces.extend((a+i,a+(i+1)%n,b+(i+1)%n,b+i) for i in range(n))
    faces.append(tuple(reversed(range(n))))
    # Fold inward at the cargo aperture and line the inside so the colour stays coherent
    # when the doors open. The cabin and hold geometry can be seen through the back.
    a = (len(sections)-1)*n
    for inset,x in ((.067,-.042),(.078,-.235)):
        b = len(verts)
        verts.extend((x, y*(1-inset), .56+(z-.56)*.915) for _,y,z in verts[a:a+n])
        faces.extend((a+i,a+(i+1)%n,b+(i+1)%n,b+i) for i in range(n))
        a = b
    hull = mesh("Stamped van skin and open rear flange",van,verts,faces,paint)
    # Thickness gives the arch cutters a closed surface while preserving the open cargo aperture.
    thick = hull.modifiers.new("Thin stamped shell","SOLIDIFY")
    thick.thickness = .012
    thick.offset = -1
    bpy.context.view_layer.objects.active = hull
    bpy.ops.object.modifier_apply(modifier=thick.name)
    for x in (-3.68,-1.05):
        wheel_radius = .366
        cutter = axle("Arch cutting tool",van,(x,-1.15,wheel_radius),(x,1.15,wheel_radius),
                      [(0,.414),(1,.414)],black,48)
        cut(hull,cutter)
    for side in (-1,1):
        die = profile("Cab side glazing die",van,cab_section,side*.951,.38,black,.009)
        cut(hull,die)
    die = box("Windscreen aperture die",van,(-3.680,0,1.822),(.515,1.490,.904),black,.027)
    cut(hull,die)
    for poly in hull.data.polygons:
        poly.use_smooth = True
    bevel = hull.modifiers.new("Small stamped panel edges","BEVEL")
    bevel.limit_method, bevel.width, bevel.segments = "ANGLE", .006, 2
    bevel.harden_normals = True
    hull.modifiers.new("Body panel normals","WEIGHTED_NORMAL")

    box("Load floor",van,(-1.535,0,D["cargoFloor"]-.030),(3.07,1.70,.060),floor,.012)
    box("Rear floor sill",van,(-.018,0,D["cargoFloor"]-.021),(.090,1.69,.042),aluminum,.010)
    box("Bulkhead behind the cab",van,(-2.92,0,1.19),(.065,1.61,1.19),lining,.095)
    box("Interior roof panel",van,(-1.50,0,1.858),(2.68,1.46,.046),lining,.020)
    for side in (-1,1):
        box("Lower cargo lining",van,(-1.45,side*.845,.963),(2.78,.038,.70),lining,.019)
        for x in (-.31,-.92,-1.58,-2.24,-2.75):
            box("Cargo body inner stiffener",van,(x,side*.850,1.27),(.035,.035,1.08),paint_dark,.012)
        box("Moulded cargo wheel arch cover",van,(-1.05,side*.717,.660),(.815,.235,.28),black,.087)
        box("Side lower rub strip",van,(-2.401,side*.950,.775),(2.23,.025,.079),black,.018)
        for path in [[(-.255,.72),(-.258,1.07),(-.280,1.49),(-.300,1.77),(-.316,1.87)],
                     [(-2.545,.675),(-2.535,.920),(-2.532,1.24),(-2.556,1.64),(-2.588,1.79)],
                     [(-3.873,1.425),(-3.652,1.142),(-3.612,.891),(-3.557,.692)]]:
            tube("Folded side door shut line",van,[(x,side*(side_at(x,z)+.008),z) for x,z in path],.0032,black)
        box("Sliding door recessed handle",van,(-2.37,side*.973,1.119),(.162,.034,.049),black,.015)
        box("Cab handle",van,(-2.96,side*.974,1.157),(.140,.031,.046),black,.014)
        box("Sliding door upper track",van,(-1.025,side*.970,1.25),(1.22,.016,.016),steel,.004)
        centre_x = sum(x for x,z in cab_section)/len(cab_section)
        centre_z = sum(z for x,z in cab_section)/len(cab_section)
        seal_points = [(x,side*(side_at(x,z)+.004),z) for x,z in cab_section]
        glass_points = []
        for x,z in cab_section:
            u,v = centre_x+(x-centre_x)*.969,centre_z+(z-centre_z)*.953
            glass_points.append((u,side*(side_at(u,v)-.007),v))
        order = tuple(range(len(cab_section)))
        signed_area = sum(x*end[1]-z*end[0] for (x,z),end in zip(cab_section,cab_section[1:]+cab_section[:1]))
        if signed_area*side > 0:
            order = tuple(reversed(order))
        center = tuple(sum(point[i] for point in glass_points)/len(glass_points) for i in range(3))
        n = len(order)
        mesh("Recessed cab glazing",van,[*glass_points,center],[(i,order[(j+1)%n],n) for j,i in enumerate(order)],glass)
        tube("Raised cab window gasket",van,[*seal_points,seal_points[0]],.010,black)
        box("Mirror arm",van,(-3.635,side*.981,1.367),(.105,.123,.043),black,.013)
        box("Exterior mirror housing",van,(-3.653,side*1.077,1.430),(.115,.122,.142),black,.043)
        box("Rear tail-light body",van,(-.049,side*.883,1.401),(.088,.091,.443),black,.024)
        for z,h,mat in [(1.541,.115,red),(1.406,.115,red),(1.317,.049,cream),(1.244,.078,red)]:
            box("Rear light lens segment",van,(-.006,side*.887,z),(.026,.069,h),mat,.009)
        for xx in (-3.68,-1.05):
            points = []
            for i in range(29):
                angle = .235+i*(math.pi-.470)/28
                x,z = xx+.418*math.cos(angle),.366+.418*math.sin(angle)
                points.append((x,side*(side_at(x,z)+.005),z))
            tube("Molded wheel opening lip",van,points,.010,black)
            wheel = node("Tire and wheel",van,(xx,side*.828,.366))
            axle("Commercial radial tire",wheel,(0,-.100,0),(0,.100,0),
                 [(0,.307),(.07,.344),(.18,.366),(.82,.366),(.93,.344),(1,.307)],rubber,64)
            for across in (-.062,-.023,.023,.062):
                curve = [( .3642*math.cos(i*math.tau/65), across, .3642*math.sin(i*math.tau/65)) for i in range(66)]
                tube("Fine circumferential tire groove",wheel,curve,.0018,black,6)
            a,b = side*.094,side*.109
            cylinder("Pressed wheel flange",wheel,(0,a,0),(0,b,0),.224,steel,42)
            cylinder("Satin steel wheel face",wheel,(0,a,0),(0,side*.114,0),.196,aluminum,42)
            for i in range(10):
                angle = i*math.tau/10
                x,z = .157*math.cos(angle),.157*math.sin(angle)
                cylinder("Recessed steel wheel vent",wheel,(x,side*.112,z),(x,side*.116,z),.020,black,12)
            cylinder("Wheel centre recess",wheel,(0,side*.112,0),(0,side*.119,0),.087,black)
            cylinder("Centre dust cap",wheel,(0,side*.117,0),(0,side*.126,0),.047,paint_dark)
            for i in range(5):
                angle = i*math.tau/5
                x,z = .065*math.cos(angle),.065*math.sin(angle)
                cylinder("Wheel bolts",wheel,(x,side*.117,z),(x,side*.126,z),.0085,machined,6)
        # Bumper end caps leave the central lift path and threshold clear.
        box("Rear bumper corner",van,(-.047,side*.828,.484),(.134,.269,.112),black,.042)
        box("Underfloor chassis rail",van,(-2.16,side*.52,.460),(3.5,.083,.130),steel,.011)

    # The separate glazing follows the skin in profile through the windscreen opening.
    wind_x = [-3.946,-3.925,-3.82,-3.66,-3.48,-3.411]
    wind = [(x,sign*.756,dimensions_at(x)[2]-.005) for x in wind_x for sign in (-1,1)]
    mesh("Laminated windscreen",van,wind,[(i,i+2,i+3,i+1) for i in range(0,len(wind)-2,2)],glass)
    seal = [(x,-.746,dimensions_at(x)[2]+.001) for x in wind_x]
    seal += [(x,.746,dimensions_at(x)[2]+.001) for x in reversed(wind_x)]
    tube("Windscreen perimeter seal",van,[*seal,seal[0]],.009,black)
    for y in (-.39,.39):
        tube("Windscreen wiper arm",van,[(-3.908,y,.005+dimensions_at(-3.908)[2]),
             (-3.865,y+.10,.006+dimensions_at(-3.865)[2]),
             (-3.832,y+.15,.008+dimensions_at(-3.832)[2])],.007,black)
    for side in (-1,1):
        box("Front headlamp housing",van,(-4.574,side*.617,1.078),(.097,.375,.190),black,.035)
        box("Front headlamp reflector",van,(-4.627,side*.620,1.090),(.027,.303,.133),light,.026)
        box("Headlamp lower light bar",van,(-4.645,side*.635,1.036),(.012,.239,.024),cream,.006)
    box("Front bumper and intake",van,(-4.553,0,.632),(.148,1.65,.279),black,.067)
    box("Upper radiator grille",van,(-4.616,0,1.056),(.071,.807,.238),black,.044)
    for z in (.985,1.032,1.079,1.121):
        box("Recessed grille blade",van,(-4.656,0,z),(.014,.711,.017),steel,.005)
    box("Lower intake insert",van,(-4.628,0,.650),(.019,.805,.112),rubber,.024)
    box("Plain front number plate",van,(-4.650,0,.765),(.015,.287,.072),cream,.008)
    box("Roof antenna",van,(-2.93,0,2.051),(.113,.036,.019),black,.009)

    doors = []
    for side,suffix in ((-1,"L"),(1,"R")):
        door = node("REAR_DOOR_"+suffix,root,(-.018,side*.872,.634))
        span = .858
        # The cargo doors are steel skins with a recessed service panel and a real inner return.
        outline = [(-.02,.018),(span-.016,.018),(span,.055),(span,1.270),(span-.04,1.316),
                   (.107,1.307),(.038,1.252),(-.02,1.165)]
        verts = [(x,-side*y,z) for x in (-.058,.018) for y,z in outline]
        n = len(outline)
        polys = [tuple(reversed(range(n))), tuple(range(n,n*2))]
        polys += [(j,(j+1)%n,(j+1)%n+n,j+n) for j in range(n)]
        if side > 0:
            polys = [tuple(reversed(face)) for face in polys]
        mesh("Pressed rear door shell",door,verts,polys,paint,.016)
        box("Door perimeter rubber gasket",door,(-.060,-side*.422,.657),(.021,.792,1.242),rubber,.028)
        box("Recessed inner door lining",door,(-.074,-side*.422,.663),(.032,.749,1.180),paint_dark,.058)
        box("Lower load-facing protection panel",door,(-.095,-side*.430,.342),(.014,.632,.506),ply,.031)
        box("Upper pressed door inset",door,(.020,-side*.441,.843),(.021,.622,.694),paint,.041)
        box("Rear door outer grab",door,(.044,-side*.735,.612),(.051,.108,.036),black,.012)
        for z in (.144,1.120):
            box("Bolted hinge leaf",door,(.022,-side*.026,z),(.071,.138,.078),steel,.014)
            cylinder("Vertical hinge barrel",door,(.056,0,z-.050),(.056,0,z+.050),.016,galv)
        for y in (.164,.713):
            for z in (.131,.545):
                cylinder("Door lining rivet",door,(-.099,-side*y,z),(-.106,-side*y,z),.0052,machined,10)
        box("Door retaining contact",door,(-.105,-side*.745,.666),(.026,.043,.067),black,.003)
        doors.append((door,side))
    return doors


def platform_surface(parent):
    width, depth = D["platformWidth"], D["platformDepth"]
    offset = D["deckOffset"]
    base = [(0,.017), (depth-.232,.019),(depth-.061,.016),(depth,D["toeBottom"]),
            (depth,.023),(depth-.072,.036),(depth-.205,offset),(0,offset)]
    profile("Extruded aluminium platform",parent,base,0,width,aluminum,.004)
    profile("Replaceable toe contact strip",parent,
            [(depth-.034,.013),(depth,D["toeBottom"]),(depth,.022),(depth-.034,.028)],
            0,width-.044,machined,.00055)
    for side in (-1,1):
        profile("Bevelled side extrusion and return channel",parent,
                [(0,.011),(depth-.216,.011),(depth-.080,.011),(depth-.016,.012),
                 (depth-.016,.026),(depth-.216,.077),(0,.077)],
                side*(width/2-.016),.027,machined,.003)
        for i in range(9):
            x = .125 + i*.112
            # Reflective strip lives on the vertical extrusion; it follows the deck through every pose.
            y = side*(width/2-.0009)
            z = .040
            verts = [(x-.047,y,z-.016),(x+.007,y,z-.016),(x+.035,y,z+.015),(x-.019,y,z+.015)]
            mesh("Rearward visibility reflector",parent,verts,[(0,1,2,3) if side<0 else (3,2,1,0)],red)
        box("Sealed side warning lens",parent,(depth-.22,side*(width/2-.016),.034),(.092,.031,.022),amber,.005)
    for x in (.085,.53,.92):
        box("Underside transverse stiffener",parent,(x,0,.020),(.044,width-.084,.028),aluminum,.004)
    for y in (-.42,0,.42):
        box("Underdeck longitudinal extrusion",parent,(.552,y,.024),(1.02,.056,.025),aluminum,.005)
    # Subtle cross-milled texture over longitudinal aluminium extrusion seams.
    v, f = [], []
    for j in range(9):
        y = -.58 + j*.145
        box("Longitudinal extrusion joint",parent,(.556,y,offset+.0003),(1.015,.0020,.0007),tread)
        for i in range(23):
            x = .082+i*.044
            for sign in (-1,1):
                u = len(v)
                v.extend(((x-.002,y+sign*.007,offset+.0007),(x+.015,y+sign*.021,offset+.0007),
                          (x+.016,y+sign*.018,offset+.0007),(x,y+sign*.004,offset+.0007)))
                f.append(tuple(u+k for k in ((0,1,2,3) if sign<0 else (3,2,1,0))))
    mesh("Cross-milled anti-slip pattern",parent,v,f,tread)
    for side in (-1,1):
        box("Flush toe-protection insert",parent,(depth-.106,side*.442,.039),
            (.121,.152,.012),galv,.008)
    node("DECK_TIP_TOP",parent,(depth,0,.023))
    node("DECK_TIP_BOTTOM",parent,(depth,0,D["toeBottom"]))
    node("DECK_EDGE_TOP",parent,(0,0,offset))


def build_lift(root):
    beam = node("MOUNTING_FRAME",root)
    box("Zinc coated crossmember",beam,(-.417,0,.306),(.139,1.27,.142),galv,.011)
    box("Compact arm mounting channel",beam,(-.465,0,.356),(.285,.795,.078),steel,.012)
    pivot = Vector((D["armPivotX"],0,D["armPivotHeight"]))
    arm_l = D["armLength"]
    half = D["armSpacing"]/2
    arms, lift_cylinders = [], []
    for side,suffix in ((-1,"L"),(1,"R")):
        y = side*half
        for offset in (-.033,.033):
            profile("Welded pivot mounting cheek",beam,
                    [(-.542,.250),(-.336,.251),(-.298,.304),(-.339,.382),(-.516,.412),(-.565,.363)],
                    y+offset,.018,galv,.006)
        cylinder("Main horizontal pivot pin",beam,(pivot.x,y-.053,pivot.z),(pivot.x,y+.053,pivot.z),.026,machined)
        for z in (.365,.464):
            for x in (-.54,-.30):
                cylinder("Chassis adapter hex bolt",beam,(x,side*.536,z),(x,side*.566,z),.010,machined,6)
        box("Chassis-side mounting plate",beam,(-.432,side*.529,.419),(.355,.027,.196),galv,.013)
        arm = node("LIFT_ARM_"+suffix,root,(pivot.x,y,pivot.z))
        shape = [(-.038,-.032),(.083,-.055),(.232,-.097),(.377,-.119),(.476,-.109),(.557,-.072),
                 (.628,-.035),(.669,-.013),(.668,.037),(.627,.054),(.574,.039),(.490,.006),
                 (.405,-.014),(.247,-.010),(.114,.027),(.026,.043),(-.026,.039)]
        profile("Swept channel lift arm",arm,shape,0,.052,steel,.011)
        profile("Reinforced outer web",arm,[(.088,-.028),(.238,-.073),(.410,-.082),(.488,-.065),
                (.579,-.024),(.578,.007),(.453,-.037),(.326,-.046),(.178,-.017),(.101,.001)],
                side*.029,.012,galv,.004)
        cylinder("Platform eye pivot",arm,(arm_l,-.049,0),(arm_l,.049,0),.019,machined)
        cylinder("Lift cylinder arm pin",arm,(.365,-.047,.024),(.365,.047,.024),.018,machined)
        arms.append(arm)
        lift_cylinders.append((make_cylinder(root,"LIFT_CYL_"+suffix,.343,.342,.032),
                               Vector((-.636,y,.403)), Vector((.365,y,.024))))

    pump = node("PUMP_AND_CONTROLS",root,(-.52,.470,.294))
    box("Hydraulic power pack weather shield",pump,(0,0,0),(.260,.200,.151),steel,.021)
    cylinder("Motor end and fastener flange",pump,(-.074,0,-.005),(-.149,0,-.005),.059,black)
    box("Cartridge block end",pump,(.142,0,.016),(.058,.135,.092),galv,.010)
    for z,y in ((.033,.039),(.039,-.016),(.012,-.056)):
        cylinder("Hydraulic outlet hex fitting",pump,(.153,y,z),(.191,y,z),.012,machined,6)
    tube("Protected frame-side hydraulic hoses",root,[( -.35,.455,.323),(-.302,.430,.289),
         (-.392,.394,.254),(-.526,.357,.270),(-.642,.349,.393)],.008,rubber)
    tube("Supply hose across the frame",root,[(-.37,.437,.340),(-.432,.402,.382),(-.476,.251,.377),
         (-.479,-.255,.380),(-.507,-.369,.387),(-.635,-.347,.398)],.007,rubber)
    box("External operator control box",root,(-.122,.914,.708),(.103,.091,.194),black,.016)
    for index in range(3):
        cylinder("Sealed lift switch",root,(-.105,.958,.663+index*.042),(-.105,.972,.663+index*.042),.010,
                 red if index == 2 else cream)
    box("Spring-latched control box bracket",root,(-.139,.858,.710),(.125,.033,.141),galv,.011)
    tube("Clipped control cable between switch and power pack",root,
         [(-.162,.898,.626),(-.176,.895,.586),(-.191,.861,.537),(-.224,.825,.476),
          (-.291,.751,.439),(-.385,.622,.424),(-.476,.545,.397),(-.517,.497,.359)],.006,rubber)
    for x,y,z in [(-.201,.850,.518),(-.311,.725,.434),(-.420,.591,.416)]:
        box("Cable saddle clip",root,(x,y,z),(.021,.021,.014),black,.003)

    platform = node("LIFT_PLATFORM",root)
    platform_surface(platform)
    for y in (-half,half):
        for extra in (-.034,.034):
            profile("Platform hinge cheek",platform,
                    [(-.035,-.016),(.027,-.018),(.091,.012),(.091,.051),(-.020,.046),(-.043,.012)],
                    y+extra,.014,galv,.005)
    for y in (-.050,.050):
        profile("Tilt actuator mounting lug under deck",platform,
                [(.242,.008),(.328,-.009),(.359,.009),(.365,.037),(.263,.045)],
                y,.013,galv,.004)
    cylinder("Tilt linkage deck pin",platform,(.320,-.060,.012),(.320,.060,.012),.015,machined)
    tilt_cyl = make_cylinder(root,"TILT_CYLINDER",.210,.254,.025)
    bridge = node("BRIDGE_PLATE",platform,(.011,0,D["deckOffset"]+.006))
    profile("Hinged threshold bridge plate",bridge,
            [(-.290,-.012),(.012,-.009),(.018,.003),(-.287,-.006)],0,1.28,aluminum,.002)
    for y in (-.56,0,.56):
        cylinder("Bridge hinge barrel",bridge,(0,y-.051,-.003),(0,y+.051,-.003),.010,machined)
    for x in (-.23,-.19,-.15,-.11,-.07):
        box("Bridge anti-slip rib",bridge,(x,0,.0038+(x-.018)*.031),(.006,1.20,.0020),tread,.0008)
    node("BRIDGE_EDGE_TOP",bridge,(-.287,0,-.006))
    return pivot,arms,platform,bridge,tilt_cyl,lift_cylinders


def make_cylinder(root,name,barrel_length,rod_length,radius):
    body = node(name,root)
    body.rotation_mode = "QUATERNION"
    cylinder("Hydraulic cylinder barrel",body,(.023,0,0),(barrel_length,0,0),radius,steel,36)
    for x in (.047,barrel_length-.041):
        cylinder("Cylinder end band",body,(x-.006,0,0),(x+.006,0,0),radius+.003,galv)
    cylinder("Threaded wiper gland",body,(barrel_length-.005,0,0),(barrel_length+.012,0,0),
             radius*.77,machined)
    cylinder("Cylinder base pivot block",body,(0,-radius,0),(0,radius,0),radius*.84,galv)
    cylinder("Cylinder base pin",body,(0,-radius-.009,0),(0,radius+.009,0),.013,machined)
    rod = node(name+"_ROD",body)
    cylinder("Polished piston rod",rod,(-rod_length,0,0),(-.011,0,0),radius*.48,piston,32)
    cylinder("Rod end clevis and pressed pin",rod,(0,-radius,0),(0,radius,0),radius*.68,galv)
    cylinder("Rod end exposed pin",rod,(0,-radius-.008,0),(0,radius+.008,0),.013,machined)
    return body, rod


def aim(cylinder, a, b):
    body,rod = cylinder
    direction = b-a
    body.location = a
    body.rotation_quaternion = Vector((1,0,0)).rotation_difference(direction.normalized())
    rod.location.x = direction.length


def ease(start,end,time):
    t = max(0,min(1,(time-start)/(end-start)))
    return t*t*(3-2*t)


def animate(root,rig,doors):
    pivot,arms,platform,bridge,tilt_cyl,lift_cylinders = rig
    arm_l = D["armLength"]
    depth = D["platformDepth"]
    pitch_ground = D["groundPitch"]
    ground_h = -(depth*math.sin(pitch_ground)+D["toeBottom"]*math.cos(pitch_ground))
    dock_h = D["cargoFloor"] - D["deckOffset"]
    scene.render.fps = 30
    scene.frame_start,scene.frame_end = 1,112

    def polar(point,angle,center):
        x,y,z = point
        return center + Vector((x*math.cos(angle)-z*math.sin(angle),y,x*math.sin(angle)+z*math.cos(angle)))

    for frame in range(scene.frame_start,scene.frame_end+1):
        t = (frame-1)/30
        angle_open = ease(0,.77,t)
        door_open = ease(.79,1.50,t)
        lowered = ease(2.64,3.70,t)
        bridge_open = ease(1.60,2.00,t) * (1-ease(2.14,2.61,t))
        platform_pitch = math.pi/2*(1-angle_open) + pitch_ground*ease(3.36,3.70,t)
        h = dock_h+(ground_h-dock_h)*lowered
        angle = math.asin((h-pivot.z)/arm_l)
        platform.location = polar((arm_l,0,0),angle,pivot)
        platform.rotation_euler.y = -platform_pitch
        bridge.rotation_euler.y = math.pi*(1-bridge_open)
        for arm in arms:
            arm.rotation_euler.y = -angle
            arm.keyframe_insert(data_path="rotation_euler",frame=frame)
        for group,base,end in lift_cylinders:
            anchor = polar(end,angle,pivot)
            aim(group,base,anchor)
        tilt_base = polar((.557,0,-.012),angle,pivot)
        tilt_end = polar((.320,0,.012),platform_pitch,platform.location)
        aim(tilt_cyl,tilt_base,tilt_end)
        platform.keyframe_insert(data_path="location",frame=frame)
        platform.keyframe_insert(data_path="rotation_euler",frame=frame)
        bridge.keyframe_insert(data_path="rotation_euler",frame=frame)
        for cylinder_model in [*(group for group,_,_ in lift_cylinders),tilt_cyl]:
            body,rod = cylinder_model
            body.keyframe_insert(data_path="location",frame=frame)
            body.keyframe_insert(data_path="rotation_quaternion",frame=frame)
            rod.keyframe_insert(data_path="location",frame=frame)
        for door,side in doors:
            door.rotation_euler.z = side*math.radians(103)*door_open
            door.keyframe_insert(data_path="rotation_euler",frame=frame)
        root["platform_height_at_dock_m"] = D["cargoFloor"]
    scene.frame_set(1)


root = node("TAIL_LIFT_DH_LSP_TYPE_04",metres=True,positive_x="behind vehicle",
            mount_reference="rear sill projected to ground")
node("CARGO_THRESHOLD",root,(0,0,D["cargoFloor"]))
rig = build_lift(root)
animate(root,rig,[])


def export(filename):
    bpy.ops.export_scene.gltf(filepath=str(HERE/filename), export_format="GLB", export_yup=True,
                             export_apply=True, export_extras=True, export_cameras=False,
                             export_lights=False, export_animations=True, export_animation_mode="SCENE",
                             export_frame_range=True, export_anim_slide_to_zero=True,
                             export_anim_scene_split_object=False)


scene.world = None
export("tail-lift.glb")
assembly = node("PANEL_VAN_WITH_TAIL_LIFT",metres=True,positive_x="behind vehicle",
                mount_reference="rear sill projected to ground")
root.parent = assembly
doors = build_van(assembly)
animate(root,rig,doors)
export("van-with-tail-lift.glb")

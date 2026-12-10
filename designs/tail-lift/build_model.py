"""Build two standalone animated GLBs in metres from a shared tail-lift rig."""
import json
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree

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
sill_metal = finish("Satin aluminium cargo sill", "818c87", .54, .62)
machined = finish("Machined edges and exposed pins", "bcc4bc", .31, .79)
piston = finish("Hard chromed piston rods", "b4bdbe", .22, .93)
tread = finish("Milled aluminium traction", "566c65", .58, .55)
rubber = finish("Tire rubber and seals", "242826", .76, .06, 43)
black = finish("Molded graphite trim", "333934", .57, .17)
red = finish("Red reflector and rear lamps", "b23222", .33, .22)
cream = finish("Pale reflector inlays", "ddd9c3", .57, .23)
amber = finish("Amber signal lenses", "d79332", .35, .15)
paint = finish("Metallic blue-grey automotive basecoat", "465761", .31, .62)
paint.node_tree.nodes.get("Principled BSDF").inputs["Coat Weight"].default_value = .31
paint.node_tree.nodes.get("Principled BSDF").inputs["Coat Roughness"].default_value = .21
paint_dark = finish("Stamped blue-grey painted inner panels", "475664", .43, .43)
window_seal = finish("Black EPDM glazing surrounds and wipers", "191d1f", .67)
glass = finish("Blue-green laminated automotive glazing", "21353c", .245, .02)
glass.node_tree.nodes.get("Principled BSDF").inputs["Alpha"].default_value = .58
glass.node_tree.nodes.get("Principled BSDF").inputs["Specular IOR Level"].default_value = .34
glass.surface_render_method = "BLENDED"
lamp_clear = finish("Clear automotive polycarbonate", "a8b4b6", .18, .12)
lamp_clear.node_tree.nodes.get("Principled BSDF").inputs["Alpha"].default_value = .36
lamp_clear.surface_render_method = "BLENDED"
panel_gap = finish("Shadow inside panel seams and grilles", "202528", .68, .05)
bumper = finish("Grained unpainted bumper and sill polypropylene", "363c40", .63, .09, 755)
wheel_steel = finish("Silver painted pressed steel rims", "858c88", .39, .70)
seat_fabric = finish("Charcoal automotive woven upholstery", "3a4147", .89, .01, 818)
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


def mesh(name, parent, verts, faces, mat, bevel=0, segments=3):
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
        mod.width, mod.segments, mod.harden_normals = bevel, segments, True
        item.modifiers.new("Weighted corner normals", "WEIGHTED_NORMAL").keep_sharp = True
    return item


def extrude(name, parent, outline, lo, hi, mat, bevel=0, segments=3):
    outline = list(outline)
    signed_area = sum(a[0]*b[1] - a[1]*b[0] for a,b in zip(outline, outline[1:]+outline[:1]))
    if signed_area < 0:
        outline.reverse()
    n = len(outline)
    verts = [(x, y, z) for z in (lo, hi) for x,y in outline]
    faces = [tuple(reversed(range(n))), tuple(range(n, n*2))]
    faces.extend((i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n))
    return mesh(name,parent,verts,faces,mat,bevel,segments)


def box(name,parent,pos,size,mat,bevel=0,segments=3):
    x,y,z = (v/2 for v in size)
    item = extrude(name,parent,[(-x,-y),(x,-y),(x,y),(-x,y)],-z,z,mat,bevel,segments)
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
        lateral = lateral - axis*lateral.dot(axis)
        if lateral.length < 1e-6:
            guide = Vector((1,0,0)) if abs(axis.x) < .8 else Vector((0,0,1))
            lateral = guide - axis*guide.dot(axis)
        lateral.normalize()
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
    """Standard-roof 2013 Vivaro SWB, with the rear sill as assembly datum."""
    van = node("VAN_BODY",root,vehicle="Opel Vivaro A SWB standard roof",wheelbase_m=D["wheelbase"],drive="left-hand")
    rear_axle = -D["rearOverhang"]
    front_axle = rear_axle - D["wheelbase"]
    tire_radius = D["tireRadius"]
    cargo = D["cargoFloor"]

    # Stations traced from the 2013 factory side elevation. The high cab
    # crown drops into the shallower load bay behind the sliding door.
    sections = [
        (-D["vehicleLength"]+.025,.700,.316,.764),(-4.751,.778,.282,.835),
        (-4.698,.844,.271,.899),(-4.607,.883,.266,.977),(-4.489,.912,.267,1.070),
        (-4.350,.938,.276,1.161),(-4.178,.947,.287,1.249),(-4.010,.952,.293,1.300),
        (-3.862,.952,.309,1.410),(-3.641,.950,.320,1.581),(-3.409,.948,.328,1.751),
        (-3.196,.950,.328,1.874),(-3.031,.951,.325,1.936),(-2.901,.951,.322,1.960),
        (-2.755,.952,.321,1.957),(-2.563,.952,.320,1.932),(-2.325,.952,.320,1.926),
        (-1.849,.952,.321,1.926),(-1.106,.952,.325,1.925),(-.530,.950,.328,1.919),
        (-.293,.944,.332,1.915),(-.167,.931,.338,1.910),(-.086,.908,.346,1.895),
        (-.076,.886,.373,1.881),
    ]

    # The sill datum is 51 mm forward of the rearmost closed-door hardware.
    # Place the body nose accordingly so its total length includes the bumpers.
    nose_setback = .067
    sections = [
        (x+nose_setback*max(0,min(1,(-4.20-x)/.49)),width,base,roof)
        for x,width,base,roof in sections
    ]

    def section_at(x):
        for i in range(len(sections)-1):
            a,b = sections[i:i+2]
            if a[0] <= x <= b[0]:
                p,q = sections[max(0,i-1)],sections[min(len(sections)-1,i+2)]
                f = (x-a[0])/(b[0]-a[0])
                difference = b[0]-a[0]
                h00,h10 = (2*f**3-3*f**2+1),(f**3-2*f**2+f)
                h01,h11 = (-2*f**3+3*f**2),(f**3-f**2)
                values = []
                for j in range(1,4):
                    slope_a = (b[j]-p[j])/(b[0]-p[0])
                    slope_b = (q[j]-a[j])/(q[0]-a[0])
                    values.append(h00*a[j]+h10*difference*slope_a+h01*b[j]+h11*difference*slope_b)
                values[0] = min(D["vehicleWidth"]/2,values[0])
                values[2] = min(D["vehicleHeight"],values[2])
                return tuple(values)
        return sections[-1][1:]

    # The rounded shoulder, sash and lower sill each have a distinct curvature.
    half_section = [
        (.79,0),(.846,.029),(.900,.065),(.945,.107),(.977,.149),(.994,.214),
        (1,.292),(.998,.401),(.993,.477),(.980,.507),(.978,.537),(.980,.605),
        (.973,.693),(.962,.758),(.952,.820),(.938,.874),(.920,.921),(.888,.956),
        (.846,.978),(.780,.989),(.690,.995),(.520,.999),(.30,1),(0,1),
    ]

    def relief(x,z):
        if x < -2.694 or x > -.238:
            return 0
        # Broad, softly pressed panel recess in the load area.
        dx = max(-2.601-x,x+.337,0)
        dz = max(1.196-z,z-1.751,0)
        edge = math.hypot(dx,dz)
        t = max(0,min(1,(.074-edge)/.044))
        return .014*t*t*(3-2*t)

    def side_at(x,z):
        w,base,roof = section_at(x)
        f = max(0,min(.999,(z-base)/(roof-base)))
        for (a,ta),(b,tb) in zip(half_section,half_section[1:]):
            if ta <= f <= tb and tb > ta:
                t = (f-ta)/(tb-ta)
                return w*(a+(b-a)*t)-relief(x,z)
        return .79*w

    # Draw the full shell in cross-sections, leaving a separate rear portal, lamps and glazing.
    stations = []
    for a,b in zip(sections,sections[1:]):
        spacing = .020 if a[0] < -2.75 else .039
        samples = max(1,math.ceil((b[0]-a[0])/spacing))
        stations.extend(a[0]+(b[0]-a[0])*i/samples for i in range(samples))
    stations.append(sections[-1][0])
    # The rear rocker skirts sit lower than the inboard floor pan. Model
    # the raised pan between them where the lift mount fits under the body.
    coords = [(-.79,0),(-.71,-.6),(-.60,-1),(.60,-1),(.71,-.6),*half_section,
              *((-u,v) for u,v in reversed(half_section[1:-1]))]
    n = len(coords)
    verts,faces = [],[]
    for x in stations:
        w,base,roof = section_at(x)
        underfloor = .075*max(0,min(1,(x+1.10)/.38))
        for u,v in coords:
            z = base+((roof-base)*v if v >= 0 else -underfloor*v)
            y = math.copysign(max(0,abs(u)*w-relief(x,z)),u)
            verts.append((x,y,z))
    for k in range(len(stations)-1):
        a,b = k*n,(k+1)*n
        faces.extend((a+i,a+(i+1)%n,b+(i+1)%n,b+i) for i in range(n))
    faces.append(tuple(reversed(range(n))))
    cab_skin = BVHTree.FromPolygons(verts,faces)
    shell = mesh("Rounded steel body and pressed cargo panels",van,verts,faces,paint)
    for face in shell.data.polygons[:-1]:
        face.use_smooth = True
    solidify = shell.modifiers.new("Stamped body sheet edge","SOLIDIFY")
    solidify.thickness,solidify.offset = .009,-1
    bpy.context.view_layer.objects.active = shell
    bpy.ops.object.modifier_apply(modifier=solidify.name)

    for x in (front_axle,rear_axle):
        cut(shell,axle("Wheel opening die",van,(x,-1.12,tire_radius),(x,1.12,tire_radius),
                      [(0,.380),(1,.380)],black,64))

    wind_point = fit_cab_glazing(van,shell,cab_skin)
    bevel = shell.modifiers.new("Slight radius at panel cut-outs","BEVEL")
    bevel.limit_method,bevel.width,bevel.segments = "ANGLE",.003,2
    bevel.harden_normals = True

    bpy.context.view_layer.update()
    body_surface = BVHTree.FromObject(shell,bpy.context.evaluated_depsgraph_get())

    def stitch_side(name,side,points,mat,radius=.0035):
        surface = []
        for (xa,za),(xb,zb) in zip(points,points[1:]):
            count = max(1,math.ceil(math.hypot(xb-xa,zb-za)/.026))
            for i in range(count):
                x,z = xa+(xb-xa)*i/count,za+(zb-za)*i/count
                hit = body_surface.ray_cast((x,side*1.24,z),(0,-side,0),.53)[0]
                y = abs(hit.y) if hit is not None else side_at(x,z)
                surface.append((x,side*(y+.0017),z))
        x,z = points[-1]
        surface.append((x,side*(side_at(x,z)+.0017),z))
        tube(name,van,surface,radius,mat,10)

    def ring_fan(name,points,parent,mat,invert=False):
        count = len(points)
        center = tuple(sum(point[i] for point in points)/count for i in range(3))
        faces = [(i,(i+1)%count,count) for i in range(count)]
        if invert:
            faces = [tuple(reversed(face)) for face in faces]
        item = mesh(name,parent,[*points,center],faces,mat)
        for face in item.data.polygons:
            face.use_smooth = True
        return item

    vent_x, vent_y = -4.245, -.205
    intake = [wind_point(x,y,.003)
              for x,y in [(vent_x-.041,vent_y-.149),(vent_x+.041,vent_y-.149),
                          (vent_x+.041,vent_y+.149),(vent_x-.041,vent_y+.149)]]
    mesh("Recessed offset hood intake",van,intake,[(0,1,2,3)],panel_gap)
    for i in range(12):
        y = vent_y-.132+i*.024
        tube("Flush louvre in offset hood intake",van,
             [wind_point(x,y,.006) for x in (vent_x-.030,vent_x,vent_x+.030)],.0022,bumper,8)
    for side in (-1,1):
        stitch_side("Cab door shut line",side,[(-3.914,1.209),(-3.995,1.084),(-4.067,.955),
                    (-4.061,.829),(-3.557,.724),(-3.444,.498),(-3.407,.367),(-2.611,.353),
                    (-2.561,.400),(-2.546,1.855),(-2.606,1.884),(-2.994,1.884)],panel_gap,.0038)
        stitch_side("Load side door perimeter seam",side,[(-2.522,.343),(-2.486,1.835),
                    (-.335,1.827),(-.282,1.751),(-.265,1.192),(-.245,.725),(-.257,.405)],panel_gap,.0035)
        # Series-correct vertical handles and sliding door rail.
        for x in (-2.592,-2.392):
            z = 1.088
            y = side*(side_at(x,z)+.013)
            box("Vertical moulded handle recess",van,(x,y,z),(.072,.025,.204),panel_gap,.030)
            box("Vertical door grip",van,(x+.005,y+side*.014,z),(.035,.027,.152),black,.014)
        box("Sliding door runner",van,(-.785,side*.938,1.115),(1.104,.023,.057),black,.011)
        box("Recessed runner steel bar",van,(-.791,side*.951,1.119),(1.029,.011,.017),steel,.002)
        for x,width in [(-3.009,.719),(-1.856,1.273),(-.523,.294)]:
            body_side = side*(side_at(x,.431)+.005)
            box("Lower grey door rub panel",van,(x,body_side,.430),(width,.027,.185),bumper,.012)

        arm_base = (-3.829,side*.882,1.197)
        box("Fixed mirror mounting foot",van,arm_base,(.117,.062,.121),bumper,.023,6)
        tube("Folding mirror arms",van,[arm_base,(-3.799,side*.997,1.222),(-3.741,side*1.055,1.275)],
             .028,black,16)
        box("Moulded mirror shell",van,(-3.747,side*1.052,1.352),(.167,.102,.224),bumper,.047,7)
        box("Inset reflective mirror glass",van,(-3.658,side*1.052,1.355),(.011,.076,.163),machined,.027)

        for x in (front_axle,rear_axle):
            arch = []
            for i in range(39):
                angle = .23+(math.pi-.46)*i/38
                xx,z = x+.389*math.cos(angle),tire_radius+.389*math.sin(angle)
                arch.append((xx,side*(side_at(xx,z)+.003),z))
            tube("Painted inward wheel arch flange",van,arch,.011,paint,14)
            well = [(x+.367*math.cos(i*math.pi/30),side*.770,tire_radius+.367*math.sin(i*math.pi/30))
                    for i in range(31)]
            tube("Sound-deadening inside the wheel well",van,well,.016,rubber,12)
            build_van_wheel(van,x,side,tire_radius)
        box("Underfloor longitudinal rail",van,(-2.18,side*.503,.405),(3.47,.087,.142),steel,.012)

    # Curved rear portal with a hard rubber seal, realistic load-space floor
    # and folded wheel tub sections visible when the two doors swing out.
    opening = [(-.695,cargo),(.695,cargo),(.714,cargo+.066),(.714,1.753),
               (.690,1.832),(.621,cargo+D["rearApertureHeight"]),(-.621,cargo+D["rearApertureHeight"]),
               (-.690,1.832),(-.714,1.753),(-.714,cargo+.066)]
    outer = [(-.873,.389),(.873,.389),(.896,.545),(.876,1.772),(.847,1.879),
             (.748,1.919),(-.748,1.919),(-.847,1.879),(-.876,1.772),(-.896,.545)]
    verts = [(-.091,y,z) for y,z in outer]+[(-.077,y,z) for y,z in opening]+[(-.155,y,z) for y,z in opening]
    n = len(opening)
    faces = [(i,(i+1)%n,(i+1)%n+n,n+i) for i in range(n)]
    faces += [(i+n,(i+1)%n+n,(i+1)%n+n*2,n*2+i) for i in range(n)]
    mesh("Pressed rear doorway surround and inner fold",van,verts,faces,paint,.006)
    seal = [(-.054,y,z) for y,z in opening]
    tube("Compressible rear door perimeter seal",van,[*seal,seal[0]],.013,rubber,16)
    box("Original rear bumper with central step",van,(-.107,0,.382),(.210,1.824,.212),bumper,.072,8)
    box("Rear step tread insert under doors",van,(-.026,0,.494),(.115,1.371,.024),black,.012)
    for side in (-1,1):
        box("Reflector recessed in rear bumper",van,(.002,side*.662,.387),(.018,.086,.024),red,.009)

    # Stop the floor before the threshold extrusion. Its traction channels
    # are part of one profile, so no highlights fight with a coplanar surface.
    floor_front,floor_rear = -2.472,-.094
    box("Phenolic load floor panel",van,((floor_front+floor_rear)/2,0,cargo-.023),
        (floor_rear-floor_front,1.654,.046),floor,.006)
    sill = [(-.091,cargo-.028),(.027,cargo-.028),(.027,cargo-.007),(.021,cargo)]
    for x in (.012,-.006,-.024,-.042,-.060,-.078):
        sill.extend([(x+.002,cargo),(x,cargo-.0025),(x-.004,cargo-.0025),(x-.006,cargo)])
    sill.extend([(-.089,cargo),(-.091,cargo-.002)])
    profile("Grooved single-piece rear cargo sill",van,sill,0,1.38,sill_metal,.00075)
    box("Dark backing in floor to sill joint",van,(-.0925,0,cargo-.015),
        (.012,1.38,.012),window_seal,.002)
    box("Cab partition behind the seats",van,(-2.465,0,1.163),(.087,1.672,1.204),paint_dark,.074)
    box("Perforated upper cargo roof liner",van,(-1.31,0,1.838),(2.299,1.492,.024),lining,.023)
    for x in (-.175,-.697,-1.289,-1.875,-2.413):
        box("Stamped cargo roof cross bracing",van,(x,0,1.805),(.083,1.475,.046),paint_dark,.017)
    for side in (-1,1):
        # The liner ends inside the folded jamb, clear of the exterior pillar.
        liner_front,liner_rear = -2.405,-.168
        box("Load-side lower protection lining",van,((liner_front+liner_rear)/2,side*.814,.885),
            (liner_rear-liner_front,.027,.619),ply,.024)
        profile("Pressed original rear wheel tub",van,
                [(rear_axle-.412,cargo-.016),(rear_axle-.395,cargo+.101),
                 (rear_axle-.317,cargo+.183),(rear_axle-.184,cargo+.211),
                 (rear_axle+.180,cargo+.211),(rear_axle+.311,cargo+.174),
                 (rear_axle+.410,cargo+.084),(rear_axle+.419,cargo-.011)],
                 side*.734,.225,paint_dark,.023)
        for x in (-.217,-.653,-1.067,-1.49,-1.883,-2.306):
            box("Load bay rib return",van,(x,side*.825,1.48),(.048,.051,.61),paint_dark,.015)
        for x in (-.369,-1.265,-2.210):
            end_y = side*.683
            tube("Floor tie-down rings",van,[(x-.027,end_y,cargo+.006),(x-.016,end_y,cargo+.025),
                (x+.016,end_y,cargo+.025),(x+.027,end_y,cargo+.006)],.0049,galv)
        box("Cargo bay light diffuser",van,(-.38,side*.421,1.796),(.144,.052,.017),lamp_clear,.007)
        tail = [(.749,.940),(.846,.949),(.900,1.106),(.892,1.655),
                (.858,1.820),(.818,1.872),(.774,1.799),(.757,1.401)]
        def rear_face(z):
            return .020-(max(z-1.559,0)*.095)
        def lens_side(y):
            return side*(.817+(y-.749)*.62)
        pts = [(rear_face(z),lens_side(y),z) for y,z in tail]
        rear_light_n = len(pts)
        housing = [(-.109,y,z) for _,y,z in pts]+[(x-.005,y,z) for x,y,z in pts]
        walls = [(i,(i+1)%rear_light_n,(i+1)%rear_light_n+rear_light_n,i+rear_light_n)
                 for i in range(rear_light_n)]
        back = tuple(range(rear_light_n))
        if side>0:
            walls = [tuple(reversed(wall)) for wall in walls]
            back = tuple(reversed(back))
        mesh("Rear lamp moulded housing seated in the pillar",van,housing,[*walls,back],bumper,.003)
        ring_fan("Tall rear light lens wrapping the pillar",pts,van,red,side<0)
        tube("Tall rear lamp perimeter seal",van,[*pts,pts[0]],.007,panel_gap)
        for z,material in [(1.064,red),(1.183,lamp_clear),(1.290,red),(1.436,red),(1.574,red),(1.664,red)]:
            width = .043 if z < 1.55 else .037
            box("Faceted rear lamp reflector band",van,(rear_face(z)+.003,lens_side(.813),z),
                (.007,width,.062),material,.010)
            for index in range(5):
                box("Fine rear lens prism",van,(rear_face(z)+.008,lens_side(.785+index*.014),z),
                    (.003,.0015,.043),material,.0005)

    build_van_cab(van,wind_point)
    build_van_nose(van,body_surface)

    # Outer door skins receive the same metallic paint, and the inner skins
    # follow the real pressed panel, lower molded trim and latch recess.
    doors = []
    for side,suffix in ((-1,"L"),(1,"R")):
        door = node("REAR_DOOR_"+suffix,root,(-.016,side*.775,cargo+.030))
        span = .769
        outline = [(-.006,.021),(.035,.008),(span-.024,.010),(span,.045),
                   (span,1.271),(span-.025,1.296),(.109,1.294),(.055,1.277),
                   (.024,1.231),(-.011,1.113)]
        verts = [(x,-side*y,z) for x in (-.055,.014) for y,z in outline]
        n = len(outline)
        polys = [tuple(reversed(range(n))),tuple(range(n,n*2))]
        polys += [(j,(j+1)%n,(j+1)%n+n,j+n) for j in range(n)]
        if side>0:
            polys = [tuple(reversed(face)) for face in polys]
        mesh("Pressed rear steel door skin",door,verts,polys,paint,.017)
        box("Rear door inner sound pad rim",door,(-.064,-side*.393,.660),
            (.021,.624,1.166),rubber,.036)
        box("Stamped rear door inner structure",door,(-.078,-side*.393,.662),
            (.028,.598,1.146),paint_dark,.053)
        box("Stamped upper steel return",door,(-.096,-side*.385,.871),
            (.019,.536,.632),paint,.054)
        box("Molded lower dark door liner",door,(-.102,-side*.400,.342),
            (.032,.556,.504),bumper,.051)
        box("Integrated lower hand recess",door,(-.123,-side*.421,.198),(.013,.294,.126),rubber,.038)
        hinge_offset = .053
        for z in (.193,1.116):
            box("Stamped outer hinge leaf",door,(.022,-side*.035,z),(.044,.089,.048),paint_dark,.011)
            barrel = cylinder("Door-side hinge barrel",door,(hinge_offset,0,z-.025),
                              (hinge_offset,0,z+.025),.014,steel,24)
            bore = cylinder("Hinge pin bore",door,(hinge_offset,0,z-.036),
                            (hinge_offset,0,z+.036),.008,steel,24)
            cut(barrel,bore)
            axis = Vector((door.location.x+hinge_offset,door.location.y,door.location.z+z))
            box("Rear body hinge support",van,(axis.x-.058,side*.821,axis.z),
                (.065,.048,.095),paint_dark,.012)
            for direction in (-1,1):
                foot = axis+Vector((0,0,direction*.036))
                box("Fixed hinge collar support",van,(foot.x-.014,foot.y+side*.026,foot.z),
                    (.040,.039,.016),paint_dark,.004)
                cylinder("Fixed body-side hinge collar",van,foot-Vector((0,0,.008)),
                    foot+Vector((0,0,.008)),.0158,paint_dark,24)
            cylinder("Exposed rear door hinge pin",van,axis-Vector((0,0,.049)),
                axis+Vector((0,0,.049)),.0072,machined,20)
        box("Rear door inner latch",door,(-.115,-side*.706,.654),(.040,.064,.106),black,.011)
        box("Rear door latch striker tongue",door,(-.131,-side*.716,.658),(.032,.043,.036),machined,.005)
        if side > 0:
            box("Recessed rear license panel",door,(.025,-side*.498,.544),(.027,.387,.134),bumper,.023)
            box("Rear license plate",door,(.044,-side*.490,.539),(.010,.311,.085),cream,.008)
            box("Rear painted grab and latch handle",door,(.035,-side*.516,.672),(.037,.298,.036),black,.012)
        for child in door.children:
            child.location.x -= hinge_offset
        door.location.x += hinge_offset
        doors.append((door,side))
    return doors


def rounded_outline(corners, corner_fraction=.18, spacing=.018):
    """Sample straight edges and rounded corners of an aperture in its projection plane."""
    corners = [Vector(point) for point in corners]
    starts = [point.lerp(corners[i-1],corner_fraction) for i,point in enumerate(corners)]
    ends = [point.lerp(corners[(i+1)%len(corners)],corner_fraction) for i,point in enumerate(corners)]
    outline = []
    for i,corner in enumerate(corners):
        start,end = starts[i],ends[i]
        samples = max(3,math.ceil(((corner-start).length+(end-corner).length)/spacing))
        for j in range(samples):
            t = j/samples
            outline.append(start.lerp(corner,t).lerp(corner.lerp(end,t),t))
        next_start = starts[(i+1)%len(corners)]
        samples = max(1,math.ceil((next_start-end).length/spacing))
        outline.extend(end.lerp(next_start,j/samples) for j in range(samples))
    return outline


def fit_cab_glazing(van,shell,skin):
    # Windows, paint cut-outs and seals all come from the same projected
    # aperture. Sampling the uncut shell keeps the curved A pillars continuous.
    def wind_point(x,y,offset=0):
        hit = skin.ray_cast((x,y,2.3),(0,0,-1),1.35)[0]
        if hit is None:
            raise ValueError(f"Windscreen projection outside cab: {x:.3f}, {y:.3f}")
        return (x,y,hit.z+offset)

    def side_point(x,z,offset=0):
        hit = skin.ray_cast((x,1.18,z),(0,-1,0),.65)[0]
        if hit is None:
            raise ValueError(f"Side window projection outside cab: {x:.3f}, {z:.3f}")
        return (x,hit.y+offset,z)

    def install(name,outline,project,cutter,reverse=False):
        center = sum(outline,Vector((0,0)))/len(outline)
        n = len(outline)
        # The cut is between the outer rubber lip and the glass-bearing flange.
        # Both faces include the cut contour so interpolated triangles stay flush.
        def ring(scale,offset):
            return [project(*center.lerp(point,scale),offset) for point in outline]

        cut(shell,cutter([tuple(center.lerp(point,.987)) for point in outline]))

        def surface(part,verts,faces,mat):
            if reverse:
                faces = [tuple(reversed(face)) for face in faces]
            item = mesh(f"{name} {part}",van,verts,faces,mat)
            for polygon in item.data.polygons:
                polygon.use_smooth = True
            return item

        def strips(inner,outer):
            return [(i+inner,(i+1)%n+inner,(i+1)%n+outer,i+outer) for i in range(n)]

        scales = [i*.953/16 for i in range(1,17)]
        pane = [project(*center,-.0055)]
        for scale in scales:
            pane.extend(ring(scale,-.0055))
        pane_faces = [(0,1+i,1+(i+1)%n) for i in range(n)]
        for i in range(len(scales)-1):
            pane_faces.extend(strips(1+(i+1)*n,1+i*n))
        surface("curved glass",pane,pane_faces,glass)
        surface("bonded black edge seal",ring(1.007,.0033)+ring(.987,.0034)+ring(.949,-.0045),
                strips(0,n)+strips(n,2*n),window_seal)

    wind = rounded_outline([
        (-4.075,-.688),(-4.075,.688),(-3.940,.722),(-3.414,.710),
        (-3.085,.654),(-3.033,.615),(-3.033,-.615),(-3.085,-.654),
        (-3.414,-.710),(-3.940,-.722),
    ])
    install("Windscreen", wind, wind_point,
            lambda shape: extrude("Windscreen opening die",van,shape,1.069,2.10,black),
            reverse=True)

    side_window = rounded_outline([
        (-3.906,1.226),(-3.875,1.332),(-3.630,1.506),(-3.339,1.697),
        (-3.148,1.797),(-3.047,1.805),(-2.985,1.734),(-2.980,1.417),
        (-3.033,1.341),(-3.732,1.199),
    ])
    for side,label in ((-1,"Left"),(1,"Right")):
        def on_side(x,z,offset):
            _,y,_ = side_point(x,z,offset)
            return (x,side*y,z)

        install(f"{label} cab door window",side_window,on_side,
                lambda shape: profile("Cab door window opening die",van,shape,side*.88,.32,black),
                reverse=side<0)
        divider = []
        for i in range(25):
            t = i/24
            divider.append(on_side(-3.575+.038*t,1.222+.350*t,.002))
        tube("Quarterlight division bar",van,divider,.0095,window_seal,12)

        # Paint and glass free-space both need to be clear at the roof shoulder.
        # Fail the build if a later aperture edit brings the two edges together.
        outer_wind = [Vector(wind_point(*point)) for point in wind if side*point.y>0]
        outer_side = [Vector(on_side(*point,0)) for point in side_window]
        separation = min((a-b).length for a in outer_wind for b in outer_side)
        if separation < .041:
            raise ValueError(f"{label} A-pillar clearance is {separation*1000:.0f} mm")

    cowl = rounded_outline([
        (-4.145,-.697),(-4.145,.697),(-4.076,.713),(-4.047,.682),(-4.055,-.682),(-4.076,-.713),
    ], .22)
    center = Vector((-4.100,0))
    verts = [wind_point(*center,.005)]
    verts.extend(wind_point(*center.lerp(point,.5),.005) for point in cowl)
    verts.extend(wind_point(*point,.004) for point in cowl)
    n = len(cowl)
    faces = [(0,1+(i+1)%n,1+i) for i in range(n)]
    faces.extend((1+i,1+(i+1)%n,1+n+(i+1)%n,1+n+i) for i in range(n))
    mesh("Moulded cowl and concealed wiper linkage",van,verts,faces,window_seal)

    # Both blades park along the base at rest. The arm pivots are set in the
    # cowl and each curved blade is sampled over the actual windshield skin.
    for name,pivot,start,end in [
        ("Driver",(-4.103,-.539),(-4.022,-.646),(-3.963,-.053)),
        ("Passenger",(-4.103,.139),(-4.034,.005),(-3.988,.573)),
    ]:
        blade = []
        for i in range(25):
            t = i/24
            x = start[0]+(end[0]-start[0])*t + .009*math.sin(t*math.pi)
            y = start[1]+(end[1]-start[1])*t
            blade.append(wind_point(x,y,.006))
        tube(f"{name} wiper parked blade",van,blade,.0058,window_seal,12)
        pivot_base = wind_point(*pivot,.005)
        pivot_top = wind_point(*pivot,.023)
        cylinder(f"{name} wiper pivot at cowl",van,pivot_base,pivot_top,.014,window_seal,20)
        coupling = Vector(blade[12])
        coupling.z += .004
        arm = [pivot_top]
        arm.append(tuple(Vector(pivot_top).lerp(coupling,.32)+Vector((0,0,.016))))
        arm.append(tuple(Vector(pivot_top).lerp(coupling,.72)+Vector((0,0,.013))))
        arm.append(coupling)
        tube(f"{name} wiper articulated arm",van,arm,.005,window_seal,12)

    return wind_point


def build_van_wheel(parent,x,side,radius):
    wheel = node("Commercial road wheel",parent,(x,side*.807,radius))
    width = D["tireWidth"]
    half = width/2
    cross = [(0,.846),(.055,.926),(.117,.981),(.162,1),
             (.238,1),(.247,.989),(.290,.989),(.299,1),
             (.432,1),(.442,.986),(.473,.986),(.482,1),
             (.523,1),(.532,.986),(.561,.986),(.571,1),
             (.698,1),(.708,.989),(.748,.989),(.757,1),
             (.838,1),(.884,.983),(.943,.925),(1,.846)]
    axle("205-65 R16 rubber tire and actual tread valleys",wheel,(0,-half,0),(0,half,0),
         [(d,radius*r) for d,r in cross],rubber,92)
    for pos,r in [(half-.001,.277),(half-.002,.290)]:
        points = [(r*math.cos(i*math.tau/96),side*pos,r*math.sin(i*math.tau/96)) for i in range(97)]
        tube("Moulded raised sidewall rings",wheel,points,.0018,rubber,6)
    outer = side*(half+.010)
    cylinder("Black backing plate behind wheel vents",wheel,(0,outer-side*.030,0),(0,outer-side*.020,0),.205,black,44)
    n = 120
    v,f = [],[]
    for r,offset in [(.223,.002),(.208,.006),(.181,-.013),(.161,-.015),(.127,-.010),(.103,-.003),(.071,.004)]:
        for i in range(n):
            angle = math.tau*i/n
            v.append((r*math.cos(angle),outer+side*offset,r*math.sin(angle)))
    for ring in range(6):
        for i in range(n):
            if ring == 3 and 2 <= i%10 <= 6:
                continue
            a,b = ring*n,(ring+1)*n
            f.append((a+i,a+(i+1)%n,b+(i+1)%n,b+i))
    if side>0:
        f = [tuple(reversed(face)) for face in f]
    disc = mesh("Pressed steel wheel disc with twelve open vents",wheel,v,f,wheel_steel,.0011)
    for face in disc.data.polygons:
        face.use_smooth = True
    cylinder("Dark axle dust cover",wheel,(0,outer+side*.001,0),(0,outer+side*.016,0),.072,bumper)
    cylinder("Central hub badge ring",wheel,(0,outer+side*.016,0),(0,outer+side*.020,0),.025,machined)
    for i in range(5):
        angle = i*math.tau/5
        x,z = .057*math.cos(angle),.057*math.sin(angle)
        cylinder("Wheel fastening bolts",wheel,(x,outer+side*.015,z),(x,outer+side*.024,z),.0091,machined,6)


def build_van_cab(parent,wind_point):
    cockpit = node("CAB_INTERIOR",parent)
    driver_y = -.432
    # One moulded dashboard with a low, swept top and the cluster brow
    # blended in above the steering column.
    dash_sections = [(-3.842,1.230),(-3.737,1.247),(-3.615,1.234),
                     (-3.468,1.201),(-3.338,1.155),(-3.296,1.067),
                     (-3.305,.954),(-3.356,.888)]
    verts = []
    for x,z in dash_sections:
        for i in range(35):
            y = (i/34*2-1)*.827
            arch = math.exp(-((y-driver_y)/.159)**4)
            raised = .058*arch*math.exp(-((x+3.488)/.185)**2)
            end_roll = (abs(y)/.827)**8
            verts.append((x+.045*end_roll,y,z+raised-.059*end_roll))
    faces = []
    for j in range(len(dash_sections)-1):
        a,b = j*35,(j+1)*35
        faces.extend((a+i,b+i,b+i+1,a+i+1) for i in range(34))
    dash = mesh("One-piece curved molded dashboard",cockpit,verts,faces,bumper)
    for face in dash.data.polygons:
        face.use_smooth = True

    # The defroster tray closes the gap under the base of the glass and
    # merges into the curved dashboard. Vent openings stay on this interior surface.
    def defroster(x,y):
        _,_,z = wind_point(x,y)
        return (x,y,1.215+(z-1.215)*.20-.038*(abs(y)/.70)**6)

    verts = [defroster(-4.077+i*.036,-.70+j*.035) for i in range(9) for j in range(41)]
    faces = []
    for i in range(8):
        a,b = i*41,(i+1)*41
        faces.extend((a+j,b+j,b+j+1,a+j+1) for j in range(40))
    panel = mesh("Dash demister tray below windscreen",cockpit,verts,faces,window_seal)
    for face in panel.data.polygons:
        face.use_smooth = True
    for y in (-.51,-.42,-.33,-.24,-.15,.15,.24,.33,.42,.51):
        x,_,z = defroster(-3.916,y)
        box("Recessed defroster grille slit",cockpit,(x,y,z+.001),(.043,.054,.002),panel_gap,.0008)

    cluster = node("INSTRUMENT_CLUSTER",cockpit,(-3.316,driver_y,1.123))
    box("Inset instrument cluster housing",cluster,(-.027,0,0),(.077,.282,.097),window_seal,.024,6)
    for y in (-.076,.073):
        cylinder("Recessed instrument dial",cluster,(.011,y,.004),(.016,y,.004),.041,steel,36)
        tube("Instrument dial needle",cluster,[(.017,y,.004),(.017,y+.012,.027)],.0019,cream,6)
    box("Central instrument information display",cluster,(.014,0,-.018),(.007,.041,.022),paint_dark,.004)
    box("Center audio and heating console",cockpit,(-3.286,0,1.009),(.139,.309,.312),bumper,.047,7)
    box("Inset radio control face",cockpit,(-3.213,0,1.074),(.014,.173,.081),panel_gap,.011)
    box("Radio recessed display",cockpit,(-3.205,0,1.092),(.003,.107,.024),paint_dark,.004)
    for y in (-.061,0,.061):
        cylinder("Cab climate control knob",cockpit,(-3.209,y,.995),(-3.195,y,.995),.017,black,20)
    for y in (-.727,-.128,.128,.727):
        x,z = -3.313 if abs(y)>.5 else -3.212,1.111
        box("Recessed vertical dash vent",cockpit,(x,y,z),(.028,.049,.110),window_seal,.012)
        for j in range(5):
            box("Vent vane",cockpit,(x+.016,y,z-.034+j*.017),(.007,.035,.005),steel,.0014)
    box("Passenger glovebox and pull",cockpit,(-3.317,.463,1.004),(.036,.400,.174),bumper,.031)
    box("Passenger glovebox pull recess",cockpit,(-3.297,.462,1.026),(.008,.065,.022),window_seal,.008)
    tube("Gear shift lever",cockpit,[(-3.212,-.055,.941),(-3.165,-.063,.997),(-3.140,-.061,1.036)],.008,steel)
    box("Gear shift handle",cockpit,(-3.139,-.061,1.048),(.045,.059,.062),window_seal,.022,6)

    for side in (-1,1):
        y = side*.469
        box("Seat lower pedestal",cockpit,(-2.846,y,.622),(.350,.382,.147),black,.044)
        base = box("Fabric seat cushion",cockpit,(-2.929,y,.752),(.479,.464,.164),seat_fabric,.065,7)
        base.rotation_euler.y = -.09
        back = box("Tall sculpted seatback",cockpit,(-2.672,y,1.026),(.171,.467,.465),seat_fabric,.071,7)
        back.rotation_euler.y = .11
        for bias in (-.147,.147):
            box("Upholstered seat side bolster",cockpit,(-2.738,y+bias,.987),(.060,.107,.357),seat_fabric,.030,6)
        for bias in (-.066,.066):
            cylinder("Headrest mounting rods",cockpit,(-2.638,y+bias,1.21),
                     (-2.633,y+bias,1.359),.008,machined,12)
        box("Upholstered head restraint",cockpit,(-2.635,y,1.401),(.146,.245,.144),seat_fabric,.056,8)

    steering = node("STEERING_WHEEL",cockpit,(-3.190,driver_y,1.085))
    ring = [( .068*math.sin(t*math.tau/72), .176*math.cos(t*math.tau/72), .163*math.sin(t*math.tau/72))
            for t in range(73)]
    tube("Driver steering wheel rim",steering,ring,.014,window_seal,16)
    cylinder("Steering column to dash",steering,(-.138,0,-.031),(.015,0,0),.036,window_seal)
    box("Steering wheel airbag",steering,(.014,0,-.004),(.053,.148,.112),bumper,.039,8)
    for side in (-1,1):
        tube("Steering wheel side spoke",steering,[(.008,side*.048,.014),(.004,side*.103,.037),
             (.009,side*.158,.043)],.021,window_seal,14)
    tube("Steering wheel lower spoke",steering,[(.009,0,-.040),(-.024,0,-.091),
         (-.058,0,-.145)],.018,window_seal,14)
    for y in (driver_y-.053,driver_y+.052,driver_y+.145):
        box("Driver pedal",cockpit,(-3.603,y,.569),(.070,.048,.026),window_seal,.009)


def build_van_nose(van, body):
    def point(y,z,offset):
        hit = body.ray_cast((-5.2,y,z),(1,0,0),1.62)[0]
        if hit is None:
            # The lower valance rolls under the front sheet metal.
            base = body.ray_cast((-5.2,y,.358),(1,0,0),1.62)[0]
            x = base.x if base is not None else -4.45 + .13*abs(y)
            x += max(0,.316-z)*.72
        else:
            x = hit.x
        return (x-offset,y,z)

    def skin(name,outline,mat,offset=.006,crown=0):
        edge = []
        for (ay,az),(by,bz) in zip(outline,outline[1:]+outline[:1]):
            count = max(1,math.ceil(math.hypot(by-ay,bz-az)/.035))
            edge.extend((ay+(by-ay)*i/count,az+(bz-az)*i/count) for i in range(count))
        n = len(edge)
        cy = sum(y for y,_ in outline)/len(outline)
        cz = sum(z for _,z in outline)/len(outline)
        verts = [point(cy,cz,offset+crown)]
        for ring in range(1,10):
            t = ring/9
            verts.extend(point(cy+(y-cy)*t,cz+(z-cz)*t,offset+crown*(1-t*t)) for y,z in edge)
        faces = [(0,1+(i+1)%n,1+i) for i in range(n)]
        for ring in range(8):
            a,b = 1+ring*n,1+(ring+1)*n
            faces.extend((a+i,a+(i+1)%n,b+(i+1)%n,b+i) for i in range(n))
        if sum(a[0]*b[1]-b[0]*a[1] for a,b in zip(outline,outline[1:]+outline[:1])) < 0:
            faces = [tuple(reversed(face)) for face in faces]
        item = mesh(name,van,verts,faces,mat)
        for polygon in item.data.polygons:
            polygon.use_smooth = True

    def bar(name,start,end,radius,mat,offset):
        count = max(2,math.ceil(math.dist(start,end)/.038))
        ay,az = start
        by,bz = end
        tube(name,van,[point(ay+(by-ay)*i/count,az+(bz-az)*i/count,offset)
                       for i in range(count+1)],radius,mat,10)

    def ellipse(name,cy,cz,ry,rz,mat,offset,crown=0):
        outline = [(cy+ry*math.cos(i*math.tau/32),cz+rz*math.sin(i*math.tau/32)) for i in range(32)]
        skin(name,outline,mat,offset,crown)

    # Original unpainted bumper wraps into both wheel arches. The body-colour
    # bridge below the headlamps divides it from the upper radiator grille.
    lower = [(-.833,.332),(-.738,.265),(-.410,.250),(.410,.250),(.738,.265),(.833,.332),
             (.869,.402),(.877,.526),(.858,.609),(.808,.642),(.642,.608),(.475,.591),
             (-.475,.591),(-.642,.608),(-.808,.642),(-.858,.609),(-.877,.526),(-.869,.402)]
    skin("Wraparound graphite bumper with rolled lower valance",lower,bumper,.009,.006)
    grille = [(-.521,.800),(-.494,.759),(-.431,.729),(-.342,.715),(.342,.715),(.431,.729),
              (.494,.759),(.521,.800),(.485,.891),(.390,.879),(0,.861),(-.390,.879),(-.485,.891)]
    skin("Recessed upper grille backing",grille,panel_gap,.007,.005)
    intake = [(-.459,.347),(-.393,.294),(.393,.294),(.459,.347),(.482,.437),(.518,.594),
              (.405,.590),(-.405,.590),(-.518,.594),(-.482,.437)]
    skin("Black lower cooling air inlet",intake,panel_gap,.013,.005)
    for z,half in [(.738,.381),(.767,.458),(.797,.480),(.828,.484),(.322,.388),(.355,.419),
                   (.390,.445),(.421,.452),(.571,.494)]:
        bar("Grille louvre slat",(-half,z),(half,z),.007,bumper,.022)
    for side in (-1,1):
        bar("Upper grille slit at number plate recess",(side*.247,.536),(side*.473,.536),.006,bumper,.022)
    for y in (-.410,-.27,.27,.41):
        bar("Dark vertical lower grille support",(y,.357),(y,.566),.0045,black,.020)
    for y in (-.14,0,.14):
        bar("Lower grille support below licence plinth",(y,.357),(y,.429),.0045,black,.020)
        bar("Lower grille support above licence plinth",(y,.551),(y,.566),.0045,black,.020)
    for y in (-.776,.776):
        ellipse("Recessed fog lamp pocket",y,.364,.076,.057,panel_gap,.014,.002)
        ellipse("Fog lamp silver rim",y,.365,.053,.046,machined,.019,.002)
        ellipse("Fog lamp glass",y,.365,.043,.037,lamp_clear,.025,.007)

    # The continental Opel fascia carries one broad chrome crossbar
    # and a round inset badge over the same horizontal radiator grille.
    crossbar = [(-.492,.850),(-.476,.820),(-.358,.811),(0,.805),
                (.358,.811),(.476,.820),(.492,.850),(.465,.872),
                (.325,.861),(0,.853),(-.325,.861),(-.465,.872)]
    skin("Continental Opel satin grille crossbar",crossbar,machined,.021,.003)
    ellipse("Round grille badge surround",0,.829,.057,.055,machined,.028,.007)
    ellipse("Recess in grille badge",0,.829,.038,.037,panel_gap,.031,.004)
    skin("Grille badge raised lightning stroke",
         [(-.049,.833),(-.008,.842),(.017,.841),(.010,.831),(.049,.836),
          (.008,.814),(-.016,.813),(-.009,.825),(-.051,.823)],machined,.038,.002)
    skin("Dark licence mounting plinth",[(-.230,.437),(.230,.437),(.230,.546),(-.230,.546)],bumper,.024,.002)
    skin("Inset plate face",[(-.189,.455),(.189,.455),(.189,.523),(-.189,.523)],cream,.028)

    for side in (-1,1):
        outline = [(.526,.785),(.625,.785),(.744,.814),(.824,.860),(.874,.929),
                   (.869,.986),(.839,1.019),(.787,1.035),(.732,1.031),(.672,1.001),(.614,.919)]
        def lamp(scale):
            return [(side*(.729+(y-.729)*scale),.926+(z-.926)*scale) for y,z in outline]
        skin("Teardrop headlamp black perimeter seal",lamp(1.024),panel_gap,.008,.007)
        skin("Silver reflector bowl behind headlamp lens",lamp(.974),light,.012,.009)
        for y,z,r in [(.678,.896,.040),(.770,.957,.068),(.810,.881,.028)]:
            ellipse("Separate headlamp reflector bucket",side*y,z,r,r*.76,steel,.021,.005)
            ellipse("Chromed headlamp reflector lip",side*y,z,r*.86,r*.63,machined,.024,.005)
            ellipse("Headlamp bulb or indicator aperture",side*y,z,r*.37,r*.34,
                    amber if y == .810 else light,.028,.008)
        for i in range(9):
            y = side*(.573+i*.0205)
            z = .807+.0037*i
            bar("Optical prism cut into lamp reflector",(y,z),(y,z+.014),.0027,machined,.027)
        skin("Clear compound-moulded headlamp lens",lamp(.978),lamp_clear,.021,.022)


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
    # Split the inboard rib at the centre clevis so the tilt barrel clears it.
    rib_half = (width-.084)/2
    tilt_gap = .037
    for side in (-1,1):
        box("Inboard stiffener beside tilt clevis",parent,(.085,side*(rib_half+tilt_gap)/2,.020),
            (.044,rib_half-tilt_gap,.028),aluminum,.004)
    for x in (.53,.92):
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
        # The pressed arm drops below the bumper before curving back up to
        # the platform hinge. The adjacent ram anchors on an extended pin.
        shape = [(-.039,-.030),(.021,-.036),(.088,-.070),(.179,-.119),(.299,-.159),
                 (.363,-.160),(.426,-.147),(.496,-.114),(.561,-.072),(.626,-.035),
                 (.669,-.013),(.668,.035),(.629,.044),(.568,.015),(.492,-.024),
                 (.426,-.061),(.367,-.108),(.294,-.112),(.176,-.081),(.084,-.030),(.025,.032),(-.030,.035)]
        profile("Swept channel lift arm",arm,shape,0,.051,steel,.007)
        profile("Reinforced outer web",arm,[(.073,-.054),(.176,-.108),(.299,-.150),(.359,-.149),
                (.420,-.138),(.487,-.107),(.550,-.073),(.549,-.052),(.488,-.081),
                (.426,-.112),(.359,-.128),(.298,-.127),(.178,-.092),(.080,-.042)],
                side*.027,.008,galv,.0035)
        cylinder("Platform eye pivot",arm,(arm_l,-.049,0),(arm_l,.049,0),.018,machined)
        rod_y = side*.085
        rod_anchor = Vector((.365,rod_y,-.127))
        pin_limits = sorted((side*.018,side*.114))
        cylinder("Lift cylinder arm pin",arm,(rod_anchor.x,pin_limits[0],rod_anchor.z),
                 (rod_anchor.x,pin_limits[1],rod_anchor.z),.013,machined)
        node("LIFT_CYL_"+suffix+"_ANCHOR",arm,rod_anchor)
        arms.append(arm)

        base = Vector((-.645,y+rod_y,.284))
        for offset in (-.044,.044):
            profile("Lower ram chassis clevis",beam,
                    [(-.679,.265),(-.638,.256),(-.600,.279),(-.556,.339),
                     (-.571,.366),(-.635,.349),(-.667,.320)],
                    base.y+offset,.012,galv,.005)
        lift_cylinders.append((make_cylinder(root,"LIFT_CYL_"+suffix,.350,.343,.028),
                               base,rod_anchor))

    pump = node("PUMP_AND_CONTROLS",root,(-.52,.470,.294))
    box("Hydraulic power pack weather shield",pump,(0,0,0),(.260,.200,.151),steel,.021)
    cylinder("Motor end and fastener flange",pump,(-.074,0,-.005),(-.149,0,-.005),.059,black)
    box("Cartridge block end",pump,(.142,0,.016),(.058,.135,.092),galv,.010)
    for z,y in ((.033,.039),(.039,-.016),(.012,-.056)):
        cylinder("Hydraulic outlet hex fitting",pump,(.153,y,z),(.191,y,z),.012,machined,6)
    tube("Protected frame-side hydraulic hose",root,[(-.35,.455,.323),(-.376,.449,.288),
         (-.478,.477,.283),(-.566,.474,.272),(-.630,.437,.277)],.0075,rubber)
    tube("Supply hose across the frame",root,[(-.37,.437,.340),(-.452,.403,.346),
         (-.502,.249,.366),(-.552,-.255,.355),(-.592,-.442,.336),(-.630,-.437,.277)],.0065,rubber)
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
    for y in (-.031,.031):
        profile("Tilt actuator mounting lug under deck",platform,
                [(.263,.020),(.327,.021),(.351,.010),(.338,-.015),(.297,-.020),(.276,-.006)],
                y,.012,galv,.003)
    tilt_deck_pin = Vector((.320,0,-.009))
    cylinder("Tilt linkage deck pin",platform,(tilt_deck_pin.x,-.042,tilt_deck_pin.z),
             (tilt_deck_pin.x,.042,tilt_deck_pin.z),.010,machined)
    node("TILT_DECK_ANCHOR",platform,tilt_deck_pin)
    cross_link = node("TILT_CROSS_LINK",root)
    cylinder("Transverse tube tying both lift arms to the tilt bracket",cross_link,
             (0,-half,0),(0,half,0),.011,steel)
    for y in (-half,half):
        profile("Cross tube end plate on the lift arm",cross_link,
                [(-.055,.004),(-.033,.025),(.008,.014),(.013,-.011),(-.005,-.015)],
                y,.012,galv,.003)
    for side in (-1,1):
        box("Central tilt clevis cheek",cross_link,(0,side*.024,0),(.041,.010,.025),galv,.006)
    tilt_arm_pin = Vector((arm_l+.036,0,-.019))
    tilt_cyl = make_cylinder(root,"TILT_CYLINDER",.157,.185,.017)

    # OAM008 hinges on the load floor. Its tapered nose meets the top of
    # the platform at sill height while the rest of the plate spans the gap.
    bridge_mount = node("SILL_BRIDGE_INSTALLATION",root)
    bridge = node("BRIDGE_PLATE",bridge_mount,(-.064,0,D["cargoFloor"]+.007),
                  mount="fixed to vehicle sill")
    length,width = .370,1.236
    profile("Hinged threshold bridge plate",bridge,
            [(0,-.004),(.026,-.004),(.312,.0006),(length,0),(length,.0024),
             (.336,.006),(.021,.006),(0,.005)],0,width,aluminum,.0011)
    for y in (-.54,0,.54):
        box("Flush vehicle-side bridge hinge leaf",bridge_mount,(bridge.location.x-.039,y,D["cargoFloor"]-.002),
            (.087,.081,.010),galv,.002)
        cylinder("Fixed bridge hinge pin",bridge_mount,
                 (bridge.location.x,y-.050,bridge.location.z),
                 (bridge.location.x,y+.050,bridge.location.z),.0048,machined,24)
        for offset in (-.031,.031):
            cylinder("Fixed sill hinge knuckle",bridge_mount,
                     (bridge.location.x,y+offset-.012,bridge.location.z),
                     (bridge.location.x,y+offset+.012,bridge.location.z),.0075,galv,24)
        cylinder("Bridge plate hinge knuckle",bridge,(0,y-.017,0),(0,y+.017,0),.0073,galv,24)
    for i in range(8):
        x = .044+i*.031
        box("Bridge milled traction line",bridge,(x,0,.0064),(.004,width-.075,.0011),tread,.00035)
    node("BRIDGE_EDGE_TOP",bridge,(length,0,.0024))
    node("BRIDGE_TIP_SUPPORT",bridge,(length,0,0))
    return pivot,arms,platform,bridge,tilt_cyl,lift_cylinders,cross_link,tilt_arm_pin,tilt_deck_pin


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
    pivot,arms,platform,bridge,tilt_cyl,lift_cylinders,cross_link,tilt_arm_pin,tilt_deck_pin = rig
    arm_l = D["armLength"]
    depth = D["platformDepth"]
    pitch_ground = D["groundPitch"]
    ground_h = -(depth*math.sin(pitch_ground)+D["toeBottom"]*math.cos(pitch_ground))
    dock_h = D["cargoFloor"] - D["dockDrop"] - D["deckOffset"]
    half_h = (dock_h+ground_h)/2
    bridge_tip = bpy.data.objects["BRIDGE_TIP_SUPPORT"].location.x
    bridge_down = math.asin((D["cargoFloor"]-D["dockDrop"]-bridge.location.z)/bridge_tip)
    bridge_folded = math.pi-.024
    scene.render.fps = 30
    scene.frame_start = 1
    scene.frame_end = round(D["positions"]["ground"]*scene.render.fps)+1

    def polar(point,angle,center):
        x,y,z = point
        return center + Vector((x*math.cos(angle)-z*math.sin(angle),y,x*math.sin(angle)+z*math.cos(angle)))

    for frame in range(scene.frame_start,scene.frame_end+1):
        t = (frame-1)/30
        angle_open = ease(0,.76,t)
        lowered_for_doors = ease(.78,1.13,t)
        door_open = ease(1.16,1.58,t)
        bridge_open = ease(1.60,1.95,t)
        raised_to_sill = ease(1.96,2.28,t)
        lowered_to_ground = ease(2.51,3.43,t)
        ground_tilt = ease(3.43,D["positions"]["ground"],t)
        platform_pitch = math.pi/2*(1-angle_open) + pitch_ground*ground_tilt
        h = (dock_h + (half_h-dock_h)*lowered_for_doors*(1-raised_to_sill)
             + (ground_h-dock_h)*lowered_to_ground)
        angle = math.asin((h-pivot.z)/arm_l)
        platform.location = polar((arm_l,0,0),angle,pivot)
        platform.rotation_euler.y = -platform_pitch
        bridge.rotation_euler.y = -(bridge_folded+(bridge_down-bridge_folded)*bridge_open)
        for arm in arms:
            arm.rotation_euler.y = -angle
            arm.keyframe_insert(data_path="rotation_euler",frame=frame)
        for arm,(group,base,end) in zip(arms,lift_cylinders):
            anchor = polar(end,angle,arm.location)
            aim(group,base,anchor)
        cross_link.location = polar(tilt_arm_pin,angle,pivot)
        cross_link.rotation_euler.y = -angle
        tilt_end = polar(tilt_deck_pin,platform_pitch,platform.location)
        aim(tilt_cyl,cross_link.location,tilt_end)
        cross_link.keyframe_insert(data_path="location",frame=frame)
        cross_link.keyframe_insert(data_path="rotation_euler",frame=frame)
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

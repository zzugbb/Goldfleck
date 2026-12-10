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
glass = finish("Blue-green laminated automotive glazing", "283e49", .18, .08)
glass.node_tree.nodes.get("Principled BSDF").inputs["Alpha"].default_value = .67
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
    van = node("VAN_BODY",root,vehicle="Vivaro A SWB standard roof",wheelbase_m=D["wheelbase"])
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
        (-.046,.886,.373,1.881),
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

    def roof_at(x,y):
        w,base,roof = section_at(x)
        ratio = min(.978,abs(y)/w)
        for (a,ta),(b,tb) in zip(half_section[8:],half_section[9:]):
            if b <= ratio <= a and a>b:
                f = ta+(tb-ta)*(a-ratio)/(a-b)
                return base + (roof-base)*f
        return roof

    # Draw the full shell in cross-sections, leaving a separate rear portal, lamps and glazing.
    stations = []
    for a,b in zip(sections,sections[1:]):
        samples = max(1,math.ceil((b[0]-a[0])/.039))
        stations.extend(a[0]+(b[0]-a[0])*i/samples for i in range(samples))
    stations.append(sections[-1][0])
    coords = [(-half_section[0][0],half_section[0][1]),*half_section,
              *((-u,v) for u,v in reversed(half_section[1:-1]))]
    n = len(coords)
    verts,faces = [],[]
    for x in stations:
        w,base,roof = section_at(x)
        for u,v in coords:
            z = base+(roof-base)*v
            y = math.copysign(max(0,abs(u)*w-relief(x,z)),u)
            verts.append((x,y,z))
    for k in range(len(stations)-1):
        a,b = k*n,(k+1)*n
        faces.extend((a+i,a+(i+1)%n,b+(i+1)%n,b+i) for i in range(n))
    faces.append(tuple(reversed(range(n))))
    shell = mesh("Rounded steel body and pressed cargo panels",van,verts,faces,paint)
    solidify = shell.modifiers.new("Stamped body sheet edge","SOLIDIFY")
    solidify.thickness,solidify.offset = .009,-1
    bpy.context.view_layer.objects.active = shell
    bpy.ops.object.modifier_apply(modifier=solidify.name)

    for x in (front_axle,rear_axle):
        cut(shell,axle("Wheel opening die",van,(x,-1.12,tire_radius),(x,1.12,tire_radius),
                      [(0,.380),(1,.380)],black,64))

    window = [(-3.909,1.210),(-3.868,1.354),(-3.630,1.559),(-3.314,1.791),
              (-3.194,1.852),(-3.001,1.842),(-2.960,1.791),(-2.958,1.466),
              (-2.988,1.387),(-3.063,1.361),(-3.722,1.204)]
    for side in (-1,1):
        cut(shell,profile("Side window opening die",van,window,side*.92,.36,black,.006))
    wind = [(-4.021,-.642),(-4.011,-.688),(-3.889,-.732),(-3.289,-.724),
            (-3.068,-.681),(-3.015,-.636),(-3.007,.635),(-3.074,.684),
            (-3.285,.723),(-3.889,.732),(-4.011,.688),(-4.021,.642)]
    cut(shell,extrude("Windscreen opening die",van,wind,1.09,2.06,black,.004))
    for face in shell.data.polygons:
        face.use_smooth = len(face.vertices)==4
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

    # Shape glazing to the body and give both the windscreen and windows dark rubber surrounds.
    wind_verts,wind_faces = [],[]
    steps = 20
    for i in range(steps+1):
        t = i/steps
        x = -4.024+1.024*t
        width = .692+.048*math.sin(math.pi*t)
        if i in (0,steps):
            width -= .037
        for j in range(19):
            y = (j/18*2-1)*width
            wind_verts.append((x,y,roof_at(x,y)-.004))
    for i in range(steps):
        a,b = i*19,(i+1)*19
        wind_faces.extend((a+j,b+j,b+j+1,a+j+1) for j in range(18))
    glass_mesh = mesh("Compound-curved laminated windscreen",van,wind_verts,wind_faces,glass)
    for face in glass_mesh.data.polygons:
        face.use_smooth = True
    wind_seal = [(x,y,roof_at(x,y)+.002) for x,y in wind]
    tube("Windscreen perimeter bead",van,[*wind_seal,wind_seal[0]],.009,black)
    for y in (-.42,.16):
        blade = [(-3.960,y,roof_at(-3.960,y)+.013),
                 (-3.942,y+.19,roof_at(-3.942,y+.19)+.013),
                 (-3.927,y+.41,roof_at(-3.927,y+.41)+.013)]
        tube("Long windscreen wiper blade",van,blade,.0075,rubber)
        tube("Windscreen wiper articulated arm",van,[(-4.026,y-.012,roof_at(-4.026,y-.012)+.016),
             (-3.977,y+.073,roof_at(-3.977,y+.073)+.015),blade[1]],.0052,black)
    vent_x, vent_y = -4.195, .218
    intake = [(x,y,roof_at(x,y)+.003)
              for x,y in [(vent_x-.045,vent_y-.165),(vent_x+.045,vent_y-.165),
                          (vent_x+.045,vent_y+.165),(vent_x-.045,vent_y+.165)]]
    mesh("Recessed offset cowl intake",van,intake,[(0,1,2,3)],panel_gap)
    for i in range(12):
        y = vent_y-.142+i*.026
        tube("Flush louvre in offset cowl intake",van,
             [(x,y,roof_at(x,y)+.006) for x in (vent_x-.034,vent_x,vent_x+.034)],.0025,bumper,8)
    for side in (-1,1):
        seal = [(x,side*(side_at(x,z)+.003),z) for x,z in window]
        tube("Inset cab side window gasket",van,[*seal,seal[0]],.0095,black)
        panel = [(x,side*(side_at(x,z)-.004),z) for x,z in window]
        ring_fan("Translucent cabin side glass",panel,van,glass,side<0)
        stitch_side("Vertical fixed quarterlight divider",side,[(-3.550,1.280),(-3.507,1.670)],black,.011)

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

        arm_base = (-3.826,side*.946,1.289)
        tube("Folding mirror arms",van,[arm_base,(-3.776,side*1.019,1.255),(-3.734,side*1.056,1.279)],
             .028,black,16)
        box("Moulded mirror shell",van,(-3.747,side*1.052,1.352),(.167,.102,.224),bumper,.047)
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
    verts = [(-.048,y,z) for y,z in outer]+[(-.027,y,z) for y,z in opening]+[(-.145,y,z) for y,z in opening]
    n = len(opening)
    faces = [(i,(i+1)%n,(i+1)%n+n,n+i) for i in range(n)]
    faces += [(i+n,(i+1)%n+n,(i+1)%n+n*2,n*2+i) for i in range(n)]
    mesh("Pressed rear doorway surround and inner fold",van,verts,faces,paint,.006)
    seal = [(-.016,y,z) for y,z in opening]
    tube("Compressible rear door perimeter seal",van,[*seal,seal[0]],.013,rubber,16)
    box("Original rear bumper with central step",van,(-.107,0,.376),(.210,1.824,.224),bumper,.072,8)
    box("Rear step tread insert under doors",van,(-.026,0,.494),(.115,1.371,.024),black,.012)
    for side in (-1,1):
        box("Reflector recessed in rear bumper",van,(.002,side*.662,.387),(.018,.086,.024),red,.009)

    box("Phenolic load floor panel",van,(-1.236,0,cargo-.023),(2.472,1.654,.046),floor,.009)
    box("Steel sill beneath the rear doors",van,(-.030,0,cargo-.017),(.108,1.38,.034),aluminum,.008)
    for i in range(10):
        x = -.075+i*.0105
        box("Rear threshold stamped grip ridges",van,(x,0,cargo+.0005),(.005,1.31,.0033),machined,.0011)
    box("Cab partition behind the seats",van,(-2.465,0,1.163),(.087,1.672,1.204),paint_dark,.074)
    box("Perforated upper cargo roof liner",van,(-1.31,0,1.838),(2.299,1.492,.024),lining,.023)
    for x in (-.175,-.697,-1.289,-1.875,-2.413):
        box("Stamped cargo roof cross bracing",van,(x,0,1.805),(.083,1.475,.046),paint_dark,.017)
    for side in (-1,1):
        box("Load-side lower protection lining",van,(-1.24,side*.814,.885),(2.330,.027,.619),ply,.024)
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
        pts = [(rear_face(z),side*y,z) for y,z in tail]
        ring_fan("Tall rear light lens wrapping the pillar",pts,van,red,side<0)
        tube("Tall rear lamp perimeter seal",van,[*pts,pts[0]],.007,panel_gap)
        for z,material in [(1.064,red),(1.183,lamp_clear),(1.290,red),(1.436,red),(1.574,red),(1.664,red)]:
            width = .076 if z < 1.55 else .062
            box("Faceted rear lamp reflector band",van,(rear_face(z)+.003,side*.813,z),
                (.007,width,.062),material,.010)
            for index in range(5):
                box("Fine rear lens prism",van,(rear_face(z)+.008,side*(.785+index*.014),z),
                    (.003,.0015,.043),material,.0005)

    build_van_cab(van)
    build_van_nose(van,body_surface)

    # Outer door skins receive the same metallic paint, and the inner skins
    # follow the real pressed panel, lower molded trim and latch recess.
    doors = []
    for side,suffix in ((-1,"L"),(1,"R")):
        door = node("REAR_DOOR_"+suffix,root,(-.016,side*.775,cargo+.030))
        span = .769
        outline = [(-.011,.021),(.035,.008),(span-.024,.010),(span,.045),
                   (span,1.271),(span-.025,1.312),(.109,1.310),(.055,1.285),
                   (.024,1.231),(-.011,1.113)]
        verts = [(x,-side*y,z) for x in (-.055,.014) for y,z in outline]
        n = len(outline)
        polys = [tuple(reversed(range(n))),tuple(range(n,n*2))]
        polys += [(j,(j+1)%n,(j+1)%n+n,j+n) for j in range(n)]
        if side>0:
            polys = [tuple(reversed(face)) for face in polys]
        mesh("Pressed rear steel door skin",door,verts,polys,paint,.017)
        box("Rear door inner sound pad rim",door,(-.064,-side*.393,.660),
            (.021,.693,1.237),rubber,.036)
        box("Stamped rear door inner structure",door,(-.078,-side*.393,.662),
            (.028,.656,1.189),paint_dark,.053)
        box("Stamped upper steel return",door,(-.096,-side*.385,.871),
            (.019,.536,.632),paint,.054)
        box("Molded lower dark door liner",door,(-.102,-side*.400,.342),
            (.032,.556,.504),bumper,.051)
        box("Integrated lower hand recess",door,(-.123,-side*.421,.198),(.013,.294,.126),rubber,.038)
        for z in (.193,1.116):
            box("Stamped outer hinge leaf",door,(.025,-side*.036,z),(.058,.125,.068),paint_dark,.014)
            cylinder("Hinge pivot barrel",door,(.053,0,z-.041),(.053,0,z+.041),.014,steel,20)
            box("Rear body hinge support",van,(.002,side*.794,cargo+.030+z),
                (.059,.077,.075),paint_dark,.010)
        box("Rear door inner latch",door,(-.115,-side*.706,.654),(.040,.064,.106),black,.011)
        box("Rear door latch striker tongue",door,(-.131,-side*.716,.658),(.032,.043,.036),machined,.005)
        if side > 0:
            box("Recessed rear license panel",door,(.025,-side*.498,.544),(.027,.387,.134),bumper,.023)
            box("Rear license plate",door,(.044,-side*.490,.539),(.010,.311,.085),cream,.008)
            box("Rear painted grab and latch handle",door,(.035,-side*.516,.672),(.037,.298,.036),black,.012)
        doors.append((door,side))
    return doors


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
            if ring in (3,) and 2 <= i%10 <= 6:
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


def build_van_cab(parent):
    cockpit = node("CAB_INTERIOR",parent)
    box("Broad textured dashboard",cockpit,(-3.449,0,1.095),(.503,1.616,.153),bumper,.060)
    box("Raised speedometer hood",cockpit,(-3.342,.434,1.183),(.202,.366,.107),black,.049)
    box("Center audio and heating stack",cockpit,(-3.210,0,1.055),(.142,.310,.270),black,.039)
    box("Inset stereo control face",cockpit,(-3.130,0,1.117),(.019,.218,.081),steel,.011)
    for side in (-1,1):
        box("Seat lower pedestal",cockpit,(-2.846,side*.469,.622),(.350,.382,.147),black,.044)
        base = box("Fabric seat cushion",cockpit,(-2.929,side*.469,.752),(.479,.464,.164),seat_fabric,.065)
        base.rotation_euler.y = -.09
        back = box("Tall sculpted seatback",cockpit,(-2.672,side*.469,1.026),(.171,.467,.465),seat_fabric,.071)
        back.rotation_euler.y = .11
        for bias in (-.147,.147):
            box("Upholstered seat side bolster",cockpit,(-2.738,side*.469+bias,.987),(.060,.107,.357),bumper,.030)
        for bias in (-.066,.066):
            cylinder("Headrest mounting rods",cockpit,(-2.638,side*.469+bias,1.21),
                     (-2.633,side*.469+bias,1.359),.008,machined,12)
        box("Upholstered head restraint",cockpit,(-2.635,side*.469,1.401),(.146,.245,.152),seat_fabric,.047)
    center = Vector((-3.165,.414,1.141))
    ring = [center+Vector((.092*math.sin(i*math.tau/49),.171*math.cos(i*math.tau/49),.148*math.sin(i*math.tau/49))) for i in range(50)]
    tube("Driver steering wheel rim",cockpit,ring,.015,black,14)
    box("Steering wheel airbag and spokes",cockpit,center,(.077,.212,.102),bumper,.028)
    for y in (-.655,-.192,.196,.658):
        box("Dashboard ventilation outlet",cockpit,(-3.229,y,1.177),(.102,.093,.032),black,.014)
    tube("Gear shift lever",cockpit,[(-3.125,0,.922),(-3.099,0,1.002),(-3.067,0,1.049)],.008,steel)
    box("Gear shift handle",cockpit,(-3.067,0,1.059),(.039,.044,.046),black,.017)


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
                   (.390,.445),(.435,.452),(.541,.480),(.571,.494)]:
        bar("Grille louvre slat",(-half,z),(half,z),.007,bumper,.022)
    for y in (-.410,-.27,-.14,0,.14,.27,.41):
        bar("Dark vertical lower grille support",(y,.357),(y,.566),.0045,black,.020)
    for y in (-.776,.776):
        ellipse("Recessed fog lamp pocket",y,.364,.076,.057,panel_gap,.014,.002)
        ellipse("Fog lamp silver rim",y,.365,.053,.046,machined,.019,.002)
        ellipse("Fog lamp glass",y,.365,.043,.037,lamp_clear,.025,.007)

    # The chrome bar follows the grille; the center sweeps down into the V.
    for side in (-1,1):
        bar("Satin upper grille crossbar",(side*.475,.865),(side*.105,.848),.014,machined,.024)
        bar("Chromed V badge surround",(side*.106,.848),(0,.758),.014,machined,.027)
    ellipse("Circular inset badge bezel",0,.820,.043,.040,light,.032,.002)
    ellipse("Round dark badge center",0,.820,.030,.028,bumper,.036,.002)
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
            [(-.320,-.012),(.012,-.009),(.018,.003),(-.317,-.006)],0,1.28,aluminum,.002)
    for y in (-.56,0,.56):
        cylinder("Bridge hinge barrel",bridge,(0,y-.051,-.003),(0,y+.051,-.003),.010,machined)
    for x in (-.23,-.19,-.15,-.11,-.07):
        box("Bridge anti-slip rib",bridge,(x,0,.0038+(x-.018)*.031),(.006,1.20,.0020),tread,.0008)
    node("BRIDGE_EDGE_TOP",bridge,(-.317,0,-.006))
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

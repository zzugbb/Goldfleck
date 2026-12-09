"""Build the Centum Force exterior in metres. Pass --blend to save the editable source."""

import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

SOURCE = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(SOURCE.parent / "campus-section"))
from campus_surfaces import grain, project_uv


bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = "METRIC"
LENGTH, WIDTH, BODY_HEIGHT = 12.192, 2.438, 2.896
# Cap height is scaled from photographs; the data sheet gives the 40 ft HC shell only.
MODEL_HEIGHT = 3.400
X, Y = LENGTH / 2, WIDTH / 2


def material(name, rgb, roughness, metallic=0):
    channels = [int(rgb[i:i+2], 16) / 255 for i in (0, 2, 4)]
    color = tuple(c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4 for c in channels)
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*color, 1)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    return mat


paint = material("Off-white powder-coated enclosure steel", "b2b3b0", .54, .08)
frame = material("Satin off-white folded structural steel", "a5a8a4", .48, .16)
blade = material("Satin galvanized louvre blades", "9b9f9d", .48, .43)
seal = material("EPDM compression seal", "30332f", .87)
recess = material("Charcoal duct wall and acoustic lining", "232925", .91)
silver = material("Satin zinc hardware and fasteners", "939993", .37, .69)
stack = material("Heat-resistant graphite exhaust steel", "464b4d", .51, .66)
stack_cap = material("Dark formed exhaust cap steel", "394043", .47, .60)
fan = material("Dark cast fan blades", "4a5652", .64, .30)
glass = material("Smoked inspection window", "263a37", .28, .16)
screen = material("Unlit controller display", "385754", .4, .18)
yellow = material("Safety identification yellow", "cda649", .59)
red = material("Safety identification red", "a13f36", .58)
blue = material("Safety identification blue", "497488", .60)
grain(paint, "b2b3b0", seed=2059, mottling=.018, granules=.023)
grain(stack, "464b4d", seed=2078, mottling=.033, granules=.024)


def group(name, parent=None, location=(0, 0, 0), angle=0, **extras):
    obj = bpy.data.objects.new(name, None)
    scene.collection.objects.link(obj)
    obj.parent, obj.location, obj.rotation_euler.z = parent, location, angle
    for key, value in extras.items():
        obj[key] = value
    return obj


def mesh(name, parent, vertices, faces, mat, bevel=0):
    geo = bpy.data.meshes.new(name)
    geo.from_pydata(vertices, [], faces)
    geo.update()
    geo.materials.append(mat)
    if mat in (paint, stack):
        project_uv(geo, {0: 1.12 if mat == paint else .47})
    obj = bpy.data.objects.new(name, geo)
    scene.collection.objects.link(obj)
    obj.parent = parent
    if bevel:
        edge = obj.modifiers.new("Formed edge", "BEVEL")
        edge.width, edge.segments, edge.harden_normals = bevel, 2, True
        obj.modifiers.new("Weighted normals", "WEIGHTED_NORMAL").keep_sharp = True
    return obj


def box(name, parent, center, size, mat, bevel=0):
    x, y, z = (axis / 2 for axis in size)
    points = [(-x,-y,-z), (x,-y,-z), (x,y,-z), (-x,y,-z),
              (-x,-y,z), (x,-y,z), (x,y,z), (-x,y,z)]
    faces = [(3,2,1,0), (4,5,6,7), (0,1,5,4), (1,2,6,5), (2,3,7,6), (3,0,4,7)]
    obj = mesh(name, parent, points, faces, mat, bevel)
    obj.location = center
    return obj


def prism(name, parent, profile, low, high, mat, bevel=0):
    """Extrude a counterclockwise XY profile along Z."""
    n = len(profile)
    vertices = [(x,y,z) for z in (low,high) for x,y in profile]
    faces = [tuple(reversed(range(n))), tuple(range(n, 2*n))]
    faces.extend((i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n))
    return mesh(name, parent, vertices, faces, mat, bevel)


def ring_mesh(name, parent, rings, mat, smooth=False):
    """Connect equal-length rings around a section. The first and last rings can meet."""
    n = len(rings[0])
    faces = [(j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i)
             for j in range(len(rings)-1) for i in range(n)]
    obj = mesh(name, parent, [p for ring in rings for p in ring], faces, mat)
    if smooth:
        for face in obj.data.polygons:
            face.use_smooth = True
    return obj


def tube(name, parent, center, outer, inner, height, mat, n=24):
    rings = [[(r*math.cos(a), r*math.sin(a), z) for a in (math.tau*i/n for i in range(n))]
             for r,z in [(outer,0),(outer,height),(inner,height),(inner,0),(outer,0)]]
    obj = ring_mesh(name, parent, rings, mat)
    obj.location = center
    for face in obj.data.polygons:
        face.use_smooth = (face.index // n) in (0,2)
    return obj


def rod(name, parent, start, end, radius, mat, n=12):
    direction = Vector(end) - Vector(start)
    profile = [(radius*math.cos(math.tau*i/n), radius*math.sin(math.tau*i/n)) for i in range(n)]
    obj = prism(name, parent, profile, 0, direction.length, mat)
    obj.location, obj.rotation_mode = start, "QUATERNION"
    obj.rotation_quaternion = direction.to_track_quat("Z", "Y")
    for face in obj.data.polygons[2:]:
        face.use_smooth = True
    return obj


def panel(name, parent, x0, x1, z0, z1, mat=paint, depth=.075, offset=0):
    return box(name, parent, ((x0+x1)/2,offset,(z0+z1)/2), (x1-x0,depth,z1-z0), mat, .004)


def corrugated(parent, left, right, low, high):
    count = max(1, round((right-left)/.205))
    pitch = (right-left)/count
    front = [(left, .045)]
    for i in range(count):
        x = left+i*pitch
        front.extend((x+pitch*f, y) for f,y in ((.17,.045),(.31,.002),(.68,.002),(.82,.045)))
    front.append((right,.045))
    prism("Pressed trapezoidal steel cladding", parent,
          front+[(right,.068),(left,.068)], low, high, paint, .002)


def face_plate(name, parent, profile, depth, thickness, mat, bevel=0):
    plate = prism(name,parent,profile,depth,depth+thickness,mat,bevel)
    plate.rotation_euler.x = math.pi/2
    return plate


def hinge(parent, x, z, leaf):
    part = group("Door hinge", parent, (x,0,z))
    panel("Folded jamb hinge seat",part,min(-leaf*.061,0),max(-leaf*.061,0),-.049,.049,
          frame,.026,-.044)
    profile = [(leaf*u,v) for u,v in ((-.021,-.033),(.041,-.033),(.104,-.021),
                                      (.104,.021),(.041,.033),(-.021,.033))]
    if leaf < 0:
        profile.reverse()
    face_plate("Tapered pressed hinge strap",part,profile,.048,.022,frame,.004)
    for a,b in ((-.054,-.031),(-.027,.027),(.031,.054)):
        rod("Exposed zinc hinge barrel",part,(0,-.081,a),(0,-.081,b),.0135,silver)
    for local_x, local_z in ((-leaf*.029,-.035),(-leaf*.029,.035),(leaf*.076,0)):
        rod("Hinge attachment head",part,(local_x,-.056,local_z),(local_x,-.074,local_z),
            .0075,silver,8)


def lock_hardware(parent, x, z, low, high, side, locking):
    part = group("Door locking assembly",parent)
    if locking:
        rod("Vertical door locking rod",part,(x,-.077,low-.036),(x,-.077,high+.036),.012,silver)
        for h in (low+.19,high-.19):
            box("Rod bearing plate",part,(x,-.047,h),(.072,.011,.048),frame,.003)
            tube("Rod bearing collar",part,(x,-.077,h-.018),.021,.0124,.036,silver,16)
            for dx in (-.027,.027):
                rod("Bearing screw",part,(x+dx,-.052,h),(x+dx,-.059,h),.007,silver,6)
        for h in (low-.040,high+.040):
            box("Cam striker bed",part,(x,-.052,h),(.087,.049,.027),frame,.004)
            box("Rolled cam ear",part,(x,-.087,h),(.054,.026,.025),silver,.003)
            for dx in (-.033,.033):
                rod("Cam striker screw",part,(x+dx,-.072,h),(x+dx,-.080,h),.007,silver,6)
    else:
        box("Quarter-turn latch escutcheon",part,(x,-.049,z),(.053,.016,.061),frame,.005)
    rod("Lock handle spindle",part,(x,-.049,z),(x,-.098,z),.019,silver)
    profile = [(x-side*u,z+v) for u,v in ((-.024,-.012),(.040,-.012),(.079,-.018),
                 (.146,-.018),(.162,-.010),(.162,.011),(.138,.020),(.077,.018),(.040,.012),(-.024,.012))]
    if side > 0:
        profile.reverse()
    face_plate("Pressed operating lever",part,profile,.093,.018,silver,.003)
    box("Keeper bracket on door leaf",part,(x-side*.096,-.058,z),(.050,.029,.045),frame,.003)
    rod("Keeper pivot",part,(x-side*.096,-.071,z),(x-side*.096,-.099,z),.010,silver,10)


def symbols(parent, x, z):
    for index, mat in enumerate((blue, yellow, red)):
        center = x+index*.045
        box("Safety decal backing", parent, (center,-.047,z), (.039,.003,.044), paint)
        if mat == yellow:
            vertices = [(center-.016,-.050,z-.016),(center+.016,-.050,z-.016),
                        (center,-.050,z+.016)]
            mesh("High voltage triangle",parent,vertices,[(0,1,2)],mat)
        else:
            rod("Safety decal", parent, (center,-.048,z), (center,-.050,z), .015, mat, 16)


def door(parent, name, left, right, low, high, *, leaves=2, locking=True,
         hinge_count=3, hinge_on_right=False):
    part = group(name,parent,piece="service door")
    panel("Folded door jamb",part,left-.049,right+.049,low-.054,high+.054,frame,.056,-.007)
    panel("Continuous EPDM door gasket",part,left-.014,right+.014,low-.021,high+.021,
          seal,.067,-.012)
    pitch = (right-left)/leaves
    for i in range(leaves):
        start,end = left+i*pitch+.008,left+(i+1)*pitch-.008
        panel("Folded steel door leaf",part,start,end,low,high,paint,.048,-.022)
        right_hinge = i == 1 or hinge_on_right
        outer = end-.008 if right_hinge else start+.008
        side = -1 if right_hinge else 1
        positions = (.09,.30,.62,.89) if hinge_count == 4 else (.13,.50,.86)
        for height in positions:
            hinge(part,outer,low+(high-low)*height,side)
        x = start+.074 if right_hinge else end-.074
        z = low+(high-low)*.47
        lock_hardware(part,x,z,low,high,side,locking)
        symbols(part,x-side*.280,z+.112)
    return part


def rounded_profile(x,z,w,h,r):
    return [(x+sx*(w/2-r)+r*math.cos(a), z+sz*(h/2-r)+r*math.sin(a))
            for k,(sx,sz) in enumerate(((1,1),(-1,1),(-1,-1),(1,-1)))
            for a in (math.pi/2*(k+i/6) for i in range(7))]


def window(parent, x, z, width, height, radius, glazing=glass):
    local = group("Gasketed inspection window",parent,(0,-.040,0),0)
    local.rotation_euler.x = math.pi/2
    prism("Raised rubber surround",local,rounded_profile(x,z,width,height,radius),0,.022,seal,.003)
    prism("Recessed smoked glass",local,rounded_profile(x,z,width-.040,height-.040,min(radius-.018, (width-.040)/2)),
          .020,.023,glazing,.002)


def louvres(parent, name, x0, x1, z0, z1, rows, columns, hinge_side=0):
    part = group(name,parent,piece="louvre assembly")
    panel("Recessed air duct",part,x0,x1,z0,z1,recess,.032,.230)
    border = .049
    for x in (x0,x1-border):
        panel("Louvre vertical outer return",part,x,x+border,z0,z1,frame,.072,.011)
    for z in (z0,z1-border):
        panel("Louvre horizontal weather frame",part,x0+border,x1-border,z,z+border,frame,.072,.011)
    clear = x1-x0-2*border
    bay = clear/columns
    pitch = (z1-z0-2*border)/rows
    for col in range(columns):
        x = x0+border+col*bay
        if col:
            panel("Intermediate blade support",part,x-.015,x+.015,z0+border,z1-border,frame,.055,.001)
        for row in range(rows):
            z = z0+border+(row+.50)*pitch
            # An outward drip lip, pitched blade, and bent rear stiffener, with air gaps.
            profile = [(-.025,z-.019),(-.016,z-.019),(-.016,z-.009),(.086,z+.023),
                       (.086,z+.034),(.076,z+.034),(.076,z+.029),(-.025,z-.004)]
            fin = prism("Formed rain-shedding blade",part,profile,x+.013,x+bay-.013,blade)
            fin.rotation_euler = (math.pi/2, 0, math.pi/2)  # local (depth,height,span) -> (span,depth,height)
    for x in (x0+.023,x1-.023):
        for z in (z0+.096,(z0+z1)/2,z1-.096):
            rod("Louvre frame fastener",part,(x,-.024,z),(x,-.029,z),.009,silver,8)
    if hinge_side:
        x = x0+.031 if hinge_side == 1 else x1-.031
        for height in (.11,.39,.64,.90):
            hinge(part,x,z0+(z1-z0)*height,hinge_side)
    return part


root = group("CENTUM_FORCE_C2500D5A_PB", model="Cummins C2500D5A-PB", unit="m",
             body_dimensions_mm=[12192,2438,2896], service_face="+Z", origin="bottom centre",
             cap_height="estimated from photographs")
chassis = group("ISO_CONTAINER_FRAME",root)
for sign in (-1,1):
    for z in (.084,BODY_HEIGHT-.079):
        box("Continuous side sill",chassis,(0,sign*(Y-.040),z),(LENGTH-.25,.080,.154),frame,.007)
        box("Continuous end cross member",chassis,(sign*(X-.043),0,z),(.086,WIDTH-.23,.154),frame,.007)
    for side in (-1,1):
        x, y = sign*(X-.074), side*(Y-.072)
        box("Corner post",chassis,(x,y,BODY_HEIGHT/2),(.133,.128,2.70),paint,.007)
        for z in (0,BODY_HEIGHT-.160):
            # Castings are open around a true oval aperture on the long side.
            outer = [(0,-.080),(.059,-.080),(.074,-.065),(.074,0),(.074,.065),
                     (.059,.080),(0,.080),(-.059,.080),(-.074,.065),(-.074,0),(-.074,-.065),(-.059,-.080)]
            inner = [(.027*math.cos(a),.045*math.sin(a)) for a in (-math.pi/2+math.tau*i/12 for i in range(12))]
            direction = -1 if side < 0 else 1
            local = group("ISO corner casting",chassis,(x,side*Y,z+.080))
            local.rotation_euler.x = direction*math.pi/2
            ring_mesh("Cast corner block with lifting aperture",local,
                      [[(u,v,d) for u,v in points] for points,d in
                       [(outer,.078),(outer,0),(inner,0),(inner,.052)]], frame)
            end_casting = group("ISO end aperture",chassis,(sign*X,y,z+.080),sign*math.pi/2)
            end_casting.rotation_euler.x = -math.pi/2
            ring_mesh("Cast block end face with lifting aperture",end_casting,
                      [[(u*.965,v,d) for u,v in points] for points,d in
                       [(outer,.064),(outer,0),(inner,0),(inner,.028)]], frame)
            if z > 0:
                ring_mesh("Roof corner casting top opening",chassis,
                          [[(x+u,y+v*.90,z+d) for u,v in points] for points,d in
                           [(outer,.151),(outer,.160),(inner,.160),(inner,.133)]], frame)
            box("Inside of corner casting",chassis,(x,y,z+.080),(.125,.052,.146),recess,.006)
            for index in range(5):
                stripe = box("Corner handling caution marking",chassis,
                             (x-sign*(.128+.035*index),side*(Y-.0025),z+.126),
                             (.019,.003,.038),yellow,.0009)
                stripe.rotation_euler.y = -.42
box("Inset underfloor deck",chassis,(0,0,.112),(LENGTH-.18,WIDTH-.14,.095),recess,.006)
for x in (-5.62,-4.47,-3.32,-2.17,-1.02,.13,1.28,2.43,3.58,4.73,5.64):
    box("Underframe crossmember",chassis,(x,0,.064),(.094,WIDTH-.11,.080),frame,.003)

front = group("CONTROL_AND_SERVICE_SIDE", root, (0,-Y+.129,0))
rear = group("OPPOSITE_SERVICE_SIDE",root,(0,Y-.129,0))
for side in (front,rear):
    panel("Continuous side liner behind cladding",side,-2.34,5.23,.109,2.800,paint,.022,.093)
    panel("Lower liner behind cooling service covers",side,-5.98,-2.32,.109,.986,paint,.022,.092)
    panel("Upper liner behind radiator bay",side,-5.98,-2.32,2.541,2.800,paint,.022,.092)
    corrugated(side,-.222,.420,.584,2.045)
    corrugated(side,5.104,5.194,.185,2.744)
    vents = group("COOLING_AIR_INTAKES",side)
    for left,right in ((-5.962,-5.880),(-2.402,-2.307)):
        panel("Recessed radiator bay jamb",vents,left,right,1.01,2.556,frame,.054,.109)
    panel("Joining channel behind paired frames",vents,-4.233,-4.059,1.009,2.557,frame,.072,.065)
    for i,(left,right,hinge_side) in enumerate(((-5.90,-4.158,1),(-4.124,-2.382,-1)),1):
        louvres(vents,f"RADIATOR_INTAKE_{i}",left,right,1.01,2.55,20,2,hinge_side)
    for a,b in [(-5.91,-5.16),(-5.145,-4.03),(-4.016,-3.24),(-3.224,-2.36)]:
        cover = panel("Lower removable access cover",side,a,b,.211,.899,paint,.052,-.003)
        if side == front and a == -5.145:
            interface_cover = cover
        for x in (a+.037,b-.037):
            for z in (.247,.860):
                rod("Access cover captive screw",side,(x,-.028,z),(x,-.033,z),.009,silver,8)
    if side == front:
        interface = group("CAPPED_FUEL_INTERFACE",side)
        for x,z in ((-4.97,.781),(-4.82,.319),(-4.24,.551)):
            cutter = rod("Temporary cover bore",interface,(x,-.073,z),(x,.057,z),.063,recess,32)
            hole = interface_cover.modifiers.new("Recessed tank interface opening", "BOOLEAN")
            hole.operation, hole.solver, hole.object = "DIFFERENCE", "EXACT", cutter
            bpy.context.view_layer.objects.active = interface_cover
            bpy.ops.object.modifier_apply(modifier=hole.name)
            bpy.data.objects.remove(cutter, do_unlink=True)
            plate = group("Recessed capped interface",interface,(x,.008,z))
            plate.rotation_euler.x = math.pi/2
            tube("Rolled edge of recessed port",plate,(0,0,0),.065,.050,.040,frame,32)
            rod("Recessed protective blind",plate,(0,0,-.007),(0,0,.005),.054,recess,28)
    panel("Structural transom below radiator louvres",side,-5.93,-2.31,.904,1.008,frame)
    panel("Folded header above cooling bay",side,-5.93,-2.31,2.548,2.748,frame,.050,.005)
    panel("Folded sill closure above base rail",side,-5.96,5.95,.148,.214,frame,.051,.048)
    corrugated(side,-2.30,-1.12,.21,2.74)
    panel("Lower service cover",side,-2.22,-1.17,.28,1.22)
    symbols(side,-1.75,1.02)
    panel("Cooling compartment division post",side,-1.13,-1.008,.175,2.75,frame)
    small = door(side,"AUXILIARY_ACCESS_DOOR",-.99,-.27,.64,1.96,leaves=1,locking=False,hinge_on_right=True)
    window(small,-.65,1.59,.38,.29,.084)
    panel("Recessed emergency control surround",side,-.202,.12,1.345,1.772,frame)
    panel("Recessed emergency control",side,-.166,.084,1.39,1.725,recess,.022,-.040)
    rod("Emergency stop",side,(-.04,-.053,1.61),(-.04,-.095,1.61),.035,red)
    corrugated(side,-.99,.43,.183,.58)
    corrugated(side,-.99,.43,2.05,2.74)
    door(side,"ENGINE_DOUBLE_DOOR",.50,2.19,.475,2.47)
    panel("Door lintel",side,.45,2.25,2.502,2.731)
    rod("Alarm lens",side,(1.35,-.04,2.613),(1.35,-.065,2.613),.038,red,16)
    corrugated(side,.42,2.25,.18,.405)
    corrugated(side,2.23,5.05,.18,.995)
    corrugated(side,2.23,5.05,2.09,2.74)
    corrugated(side,4.46,5.10,.995,2.09)
    if side == front:
        controls = group("RECESSED_CONTROL_WINDOWS",side)
        panel("Formed control panel surround",controls,2.26,4.43,1.015,2.082,frame)
        for x in (2.82,3.88):
            panel("Control access hatch",controls,x-.506,x+.506,1.093,2.004,paint,.052,-.018)
            window(controls,x,1.568,.810,.578,.137)
            panel("Recessed controller surround",controls,x-.268,x+.268,1.418,1.740,seal,.008,-.067)
            panel("Display glass",controls,x-.198,x+.198,1.489,1.687,screen,.003,-.073)
            for a in (-.134,-.067,0,.067,.134):
                rod("Controller membrane keys",controls,(x+a,-.071,1.454),(x+a,-.076,1.454),.012,frame,12)
            symbols(controls,x-.06,1.21)
    else:
        door(side,"REAR_ELECTRICAL_ACCESS",2.28,4.42,1.03,2.06,locking=False)
    panel("Recessed lifting hardpoint surround",side,4.79,5.145,.265,.534,frame)
    for x in (4.885,5.042):
        rod("Recessed fitting cover",side,(x,-.04,.398),(x,-.052,.398),.061,silver)
    louvres(side,"ENGINE_VENTILATION_LOUVRE",5.20,5.92,.183,2.74,36,1)

# Both side panels share a station along the length; face the second one outward.
rear.scale.y = -1

service_end = group("END_ELECTRICAL_DOUBLE_DOOR",root,(X-.129,0,0),math.pi/2)
door(service_end,"END_SERVICE_LEAVES",-1.005,1.005,.192,2.68,hinge_count=4)
radiator_end = group("RADIATOR_END_ACCESS",root,(-X+.129,0,0),-math.pi/2)
for x in (-.925,-.695,.695,.925):
    panel("Pressed end cheek",radiator_end,x-.109,x+.109,.171,2.71)
    for z in (.46,.81,1.16,1.51,1.86,2.21,2.55):
        panel("End cheek cross fold",radiator_end,x-.107,x+.107,z,z+.034,frame,.022,-.047)
top_hatch = door(radiator_end,"RADIATOR_END_UPPER_HATCH",-.636,.636,.971,2.68,leaves=1,locking=False,hinge_on_right=True)
bottom_hatch = door(radiator_end,"RADIATOR_END_LOWER_HATCH",-.636,.636,.210,.921,leaves=1,locking=False,hinge_on_right=True)
for part,z in ((top_hatch,1.684),(bottom_hatch,.53)):
    window(part,.10,z,.127,.486,.062)
    panel("Fluid sight gauge",part,.086,.114,z-.172,z+.144,red,.008,-.066)
window(radiator_end,-.830,1.66,.122,.422,.061)
window(radiator_end,.830,1.52,.122,.422,.061)

roof = group("SEGMENTED_ROOF",root)
box("Removable engine roof",roof,(1.784,0,2.821),(8.462,WIDTH-.151,.090),paint,.012)
for x in (-1.058,5.974):
    box("Raised roof seam",roof,(x,0,2.864),(.055,WIDTH-.173,.030),frame,.008)
for y in (-1.028,1.028):
    box("Cooling pack longitudinal covers",roof,(-4.43,y,2.814),(3.108,.214,.055),paint,.006)
box("Cooling pack end support",roof,(-5.971,0,2.812),(.082,WIDTH-.16,.054),frame,.006)
box("Dark radiator core under fan outlets",roof,(-4.43,0,2.545),(3.04,1.86,.058),recess,.009)
for y in (-.927,0,.927):
    box("Between-fan structural support",roof,(-4.43,y,2.803),(3.024,.026,.065),frame,.003)

cooling = group("ROOF_VERTICAL_COOLING_FANS",root,airflow="upward cooling air")
for ix,x in enumerate((-5.43,-4.43,-3.43)):
    for iy,y in enumerate((-.463,.463)):
        unit = group(f"ROOF_FAN_{ix*2+iy+1:02}",cooling,(x,y,2.842))
        # Squared flange and actual open throat, with the fan rotor set below the guard.
        diagonal = math.atan2(.459,.5)
        circle = sorted([math.tau*i/48 for i in range(48)] +
                        [diagonal, math.pi-diagonal, math.pi+diagonal, math.tau-diagonal])
        outer = [(math.cos(a)*min(.50/max(abs(math.cos(a)),.001),.459/max(abs(math.sin(a)),.001)),
                  math.sin(a)*min(.50/max(abs(math.cos(a)),.001),.459/max(abs(math.sin(a)),.001)),0) for a in circle]
        hole = [(.370*math.cos(a),.370*math.sin(a),0) for a in circle]
        ring_mesh("Stamped flat fan tray with round opening",unit,[outer,hole,
                  [(x,y,-.068) for x,y,_ in hole]],frame)
        tube("Inset cooling shroud",unit,(0,0,-.155),.371,.356,.139,recess,48)
        rod("Fan motor hub",unit,(0,0,-.163),(0,0,-.073),.104,fan,24)
        for i in range(7):
            a = math.tau*i/7
            profile = [(r*math.cos(a+offset),r*math.sin(a+offset))
                       for r,offset in [(.091,-.21),(.337,-.42),(.345,-.11),(.18,.28),(.091,.19)]]
            prism("Swept rotor blade",unit,profile,-.121,-.103,fan,.002)
        for radius in (.107,.141,.176,.212,.248,.284,.320,.356):
            tube("Concentric guard wire",unit,(0,0,.013),radius,radius-.007,.005,silver,48)
        for i in range(12):
            a = math.tau*i/12
            rod("Radial fan guard brace",unit,(0,0,.015),(.383*math.cos(a),.383*math.sin(a),.015),.0045,silver,8)

exhaust = group("TWIN_VERTICAL_EXHAUST",root,airflow="combustion exhaust",
                projection_above_body_mm=504, dimension_basis="photo estimate")
deck = group("EXHAUST_SERVICE_GRATING",exhaust)
box("Set-back deck beneath grating",deck,(-2.665,0,2.782),(.55,2.25,.052),recess,.004)
for x in (-2.929,-2.448):
    box("Long edge of pressed grating frame",deck,(x,0,2.843),(.028,2.245,.033),frame,.003)
for y in (-1.105,0,1.105):
    box("Cross edge of pressed grating frame",deck,(-2.689,y,2.843),(.49,.022,.032),frame,.003)

for i,y in enumerate((-.520,.520)):
    # Each panel surrounds a lower, square exhaust mounting plate.
    part = group(f"EXHAUST_STACK_{i+1}",exhaust,(-2.70,y,0))
    box("Recessed square mounting plate",part,(0,0,2.826),(.426,.444,.035),stack_cap,.004)
    tube("Bolted exhaust collar",part,(0,0,2.842),.201,.160,.034,stack,48)
    tube("Exhaust vertical tube with open bore",part,(0,0,2.866),.170,.154,.510,stack,48)
    tube("Dark rolled steel rim",part,(0,0,3.357),.176,.151,.018,stack_cap,48)
    cap_outline = [(.181*math.cos(a),.181*math.sin(a)) for a in (math.tau*j/48 for j in range(48))]
    prism("Folded closed rain cap",part,cap_outline,3.375,MODEL_HEIGHT,stack_cap,.004)
    # An axle bracket fastened to the tube and a bent lever anchored to the lid.
    for side in (-1,1):
        box("Cap axle bracket cheek",part,(.174,side*.028,3.345),(.045,.014,.050),stack_cap,.003)
    rod("Rain cap cross pin",part,(.188,-.041,3.356),(.188,.041,3.356),.009,silver)
    box("Rain cap welded pivot tab",part,(.172,0,3.376),(.046,.033,.018),stack_cap,.003)
    box("Counterweight lever from cap pivot",part,(.222,0,3.369),(.113,.032,.014),stack_cap,.005)
    rod("Rounded counterweight",part,(.271,-.022,3.365),(.271,.022,3.365),.016,stack_cap,16)
    for x in (-.175,.175):
        for offset in (-.183,.183):
            rod("Square plate hex fixing",part,(x,offset,2.843),(x,offset,2.858),.010,silver,6)

    # Cross straps sit below the bearing bars and leave real openings.
    for dy in (-.530,-.421,-.313,-.247,.247,.313,.421,.530):
        box("Grating load bar",deck,(-2.689,y+dy,2.853),(.454,.009,.021),silver)
    for dx in (-.193,-.137,-.081,-.027,.028,.084,.139,.194):
        for direction in (-1,1):
            box("Grating cross strap",deck,(-2.689+dx,y+direction*.382,2.843),
                (.006,.319,.009),silver)
    for x in (-2.921,-2.465):
        box("Grating strip beside stack collar",deck,(x,y,2.850),(.012,.49,.017),silver)

bpy.context.view_layer.update()
dependency_graph = bpy.context.evaluated_depsgraph_get()
coordinates = [part.matrix_world @ vertex.co for obj in scene.objects if obj.type == "MESH"
               for part in [obj.evaluated_get(dependency_graph)] for vertex in part.data.vertices]
bounds = [(min(p[i] for p in coordinates),max(p[i] for p in coordinates)) for i in range(3)]
for actual, expected in zip(bounds, ((-X,X),(-Y,Y),(0,MODEL_HEIGHT))):
    assert all(abs(a-b) < 1e-5 for a,b in zip(actual,expected)), bounds
print("Centum Force bounds in metres:", bounds)

args = sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
if args == ["--blend"]:
    bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE / "centum-force.blend"), compress=True)

# Keep semantic groups while reducing the number of meshes imported by a park scene.
bpy.ops.object.select_all(action="DESELECT")
geometry = [obj for obj in scene.objects if obj.type == "MESH"]
for obj in geometry:
    obj.select_set(True)
bpy.context.view_layer.objects.active = geometry[0]
bpy.ops.object.convert(target="MESH")
bpy.ops.object.select_all(action="DESELECT")
for parent in [obj for obj in scene.objects if obj.type == "EMPTY"]:
    pieces = sorted((obj for obj in parent.children if obj.type == "MESH"), key=lambda obj: obj.name)
    if len(pieces) < 2:
        continue
    for obj in pieces:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = pieces[0]
    bpy.ops.object.join()
    pieces[0].name = parent.name + "_GEOMETRY"
    pieces[0].select_set(False)

# Identical units share the same baked geometry without giving up independent parent nodes.
fan_parts = [bpy.data.objects[f"ROOF_FAN_{i:02}_GEOMETRY"] for i in range(1,7)]
stack_parts = [bpy.data.objects[f"EXHAUST_STACK_{i}_GEOMETRY"] for i in (1,2)]
for parts in (fan_parts,stack_parts):
    for piece in parts[1:]:
        piece.data = parts[0].data

bpy.ops.export_scene.gltf(filepath=str(SOURCE / "centum-force.glb"), export_format="GLB",
                          export_yup=True, export_extras=True, export_animations=False,
                          export_cameras=False, export_lights=False)

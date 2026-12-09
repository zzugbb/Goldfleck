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


paint = material("Off-white powder-coated enclosure steel", "bcbdb7", .61, .12)
frame = material("Satin off-white folded structural steel", "aaada8", .53, .20)
blade = material("Galvanized louvre blades", "929791", .52, .32)
seal = material("EPDM compression seal", "30332f", .87)
recess = material("Charcoal duct wall and acoustic lining", "232925", .91)
silver = material("Satin zinc hardware and fasteners", "828980", .41, .71)
stack = material("Heat-resistant graphite exhaust finish", "353937", .72, .45)
fan = material("Dark cast fan blades", "4a5652", .64, .30)
glass = material("Smoked inspection window", "263a37", .28, .16)
screen = material("Unlit controller display", "385754", .4, .18)
yellow = material("Safety identification yellow", "cda649", .59)
red = material("Safety identification red", "a13f36", .58)
blue = material("Safety identification blue", "497488", .60)
grain(paint, "bcbdb7", seed=2059, mottling=.021, granules=.019)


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
    if mat == paint:
        project_uv(geo, {0: 1.12})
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


def hinge(parent, x, z, leaf):
    panel("Hinge fixed leaf", parent, x-.047, x+.047, z-.030, z+.030, frame, .031, -.044)
    panel("Moving hinge tongue", parent, x+min(0,leaf*.084), x+max(0,leaf*.084),
          z-.021, z+.021, paint, .034, -.060)
    for a,b in [(-.041,-.020),(-.017,.017),(.020,.041)]:
        rod("Hinge barrel", parent, (x,-.083,z+a), (x,-.083,z+b), .013, silver)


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


def door(parent, name, left, right, low, high, leaves=2, locking=True):
    part = group(name, parent, piece="service door")
    panel("Raised welded jamb", part, left-.040, right+.040, low-.046, high+.045, frame, .052, -.004)
    panel("Continuous gasket", part, left-.009, right+.009, low-.015, high+.014, seal, .064, -.010)
    pitch = (right-left)/leaves
    for i in range(leaves):
        start, end = left+i*pitch+.006, left+(i+1)*pitch-.006
        panel("Folded steel door leaf", part, start, end, low, high, paint, .052, -.018)
        outer = start+.009 if i == 0 else end-.009
        side = 1 if i == 0 else -1
        for z in (low+.135, (high+low)/2, high-.135):
            hinge(part,outer,z,side)
        rod_x = end-.067 if i == 0 else start+.067
        z = low+(high-low)*.43
        if locking:
            rod("Vertical door locking rod",part,(rod_x,-.073,low-.041),(rod_x,-.073,high+.041),.013,silver)
            for h in (low+.19,high-.19,low-.031,high+.031):
                box("Rod guides and end keepers",part,(rod_x,-.053,h),(.057,.050,.036),frame,.003)
        rod("Lock handle spindle",part,(rod_x,-.047,z),(rod_x,-.113,z),.018,silver)
        rod("Folded operating lever",part,(rod_x,-.111,z),(rod_x-side*.142,-.111,z-.006),.012,silver)
        box("Handle catch",part,(rod_x-side*.096,-.050,z-.008),(.046,.034,.042),frame,.003)
        symbols(part,rod_x-side*.228,z+.108)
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


def louvres(parent, name, x0, x1, z0, z1, rows, columns):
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
    for i,x in enumerate((-5.90,-4.10)):
        louvres(vents,f"RADIATOR_INTAKE_{i+1}",x,x+1.72,1.01,2.55,19,2)
    for a,b in [(-5.91,-5.16),(-5.145,-4.03),(-4.016,-3.24),(-3.224,-2.36)]:
        panel("Lower removable access cover",side,a,b,.211,.899,paint,.052,-.003)
        for x in (a+.037,b-.037):
            for z in (.247,.860):
                rod("Access cover captive screw",side,(x,-.028,z),(x,-.033,z),.009,silver,8)
    if side == front:
        interface = group("CAPPED_FUEL_INTERFACE",side)
        for x,z in ((-4.97,.781),(-4.82,.319),(-4.24,.551)):
            plate = group("Recessed capped interface",interface,(x,-.025,z))
            plate.rotation_euler.x = math.pi/2
            tube("Recessed protection rim",plate,(0,0,0),.067,.050,.006,frame,24)
            rod("Dark protective blank",plate,(0,0,0),(0,0,.004),.050,recess,24)
    panel("Structural transom below radiator louvres",side,-5.93,-2.31,.904,1.008,frame)
    corrugated(side,-5.93,-2.31,2.56,2.74)
    corrugated(side,-2.30,-1.12,.21,2.74)
    panel("Lower service cover",side,-2.22,-1.17,.28,1.22)
    symbols(side,-1.75,1.02)
    panel("Cooling compartment division post",side,-1.13,-1.008,.175,2.75,frame)
    small = door(side,"AUXILIARY_ACCESS_DOOR",-.99,-.27,.64,1.96,1,False)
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
        door(side,"REAR_ELECTRICAL_ACCESS",2.28,4.42,1.03,2.06,2,False)
    panel("Recessed lifting hardpoint surround",side,4.79,5.145,.265,.534,frame)
    for x in (4.885,5.042):
        rod("Recessed fitting cover",side,(x,-.04,.398),(x,-.052,.398),.061,silver)
    louvres(side,"ENGINE_VENTILATION_LOUVRE",5.20,5.92,.183,2.74,36,1)

# Both side panels share a station along the length; face the second one outward.
rear.scale.y = -1

service_end = group("END_ELECTRICAL_DOUBLE_DOOR",root,(X-.129,0,0),math.pi/2)
door(service_end,"END_SERVICE_LEAVES",-1.005,1.005,.192,2.68)
radiator_end = group("RADIATOR_END_ACCESS",root,(-X+.129,0,0),-math.pi/2)
for x in (-.925,-.695,.695,.925):
    panel("Pressed end cheek",radiator_end,x-.109,x+.109,.171,2.71)
    for z in (.46,.81,1.16,1.51,1.86,2.21,2.55):
        panel("End cheek cross fold",radiator_end,x-.107,x+.107,z,z+.034,frame,.022,-.047)
top_hatch = door(radiator_end,"RADIATOR_END_UPPER_HATCH",-.636,.636,.971,2.68,1,False)
bottom_hatch = door(radiator_end,"RADIATOR_END_LOWER_HATCH",-.636,.636,.210,.921,1,False)
for part,z in ((top_hatch,1.684),(bottom_hatch,.53)):
    window(part,.10,z,.127,.486,.062)
    panel("Fluid sight gauge",part,.086,.114,z-.172,z+.144,red,.008,-.066)
window(radiator_end,-.830,1.66,.122,.422,.061)
window(radiator_end,.830,1.52,.122,.422,.061)

roof = group("SEGMENTED_ROOF",root)
box("Removable engine roof",roof,(1.65,0,2.821),(8.73,WIDTH-.151,.090),paint,.012)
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
box("Exhaust service deck",exhaust,(-2.824,0,2.820),(.236,WIDTH-.18,.092),paint,.008)
for i,y in enumerate((-.520,.520)):
    part = group(f"EXHAUST_STACK_{i+1}",exhaust,(-2.70,y,0))
    # Independent mounting pads and collars beneath each rain-capped open tube.
    box("Removable exhaust seal plate",part,(0,0,2.840),(.521,.468,.092),paint,.008)
    tube("Bolted deck flange",part,(0,0,2.884),.244,.160,.018,stack,48)
    tube("Exhaust vertical tube with open bore",part,(0,0,2.884),.180,.163,.490,stack,48)
    tube("Rolled rim",part,(0,0,3.353),.187,.158,.020,silver,48)
    cap_outline = [(.192*math.cos(a),.192*math.sin(a)) for a in (math.tau*j/48 for j in range(48))]
    prism("Closed rain cap disc",part,cap_outline,3.377,MODEL_HEIGHT,stack,.003)
    box("Rain cap hinge mount",part,(.185,0,3.351),(.070,.065,.056),stack,.004)
    rod("Rain cap hinge pin",part,(.202,-.047,3.366),(.202,.047,3.366),.011,silver)
    box("Counterweight hinge arm",part,(.218,0,3.360),(.062,.037,.015),stack,.003)
    for j in range(8):
        a = math.tau*j/8
        x,y = .218*math.cos(a),.218*math.sin(a)
        rod("Exhaust flange hex bolt",part,(x,y,2.899),(x,y,2.912),.012,silver,6)

# A narrow roof strip behind the twin stack mounting plates closes the visible deck.
for y,w in ((0,.55),(-.903,.29),(.903,.29)):
    box("Roof seams between exhaust mounting plates",roof,(-2.697,y,2.821),(.465,w,.086),paint,.006)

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

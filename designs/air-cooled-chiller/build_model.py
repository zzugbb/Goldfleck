"""Build the Trane RTAF 245 SE SN exterior. Pass --blend to save the editable model."""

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
LENGTH, WIDTH, HEIGHT = 6.770, 2.200, 2.584
X, Y = LENGTH/2, WIDTH/2
BANKS, DECK = 6, 2.438
PITCH = (LENGTH-.114)/BANKS
FIRST = -PITCH*(BANKS-1)/2
LOW, HIGH = 1.205, 2.365


def finish(name, rgb, roughness, metallic=0, grain_seed=None):
    values = [int(rgb[i:i+2],16)/255 for i in (0,2,4)]
    color = tuple(v/12.92 if v <= .04045 else ((v+.055)/1.055)**2.4 for v in values)
    material = bpy.data.materials.new(name)
    material.diffuse_color = (*color,1)
    material.use_nodes = True
    shader = material.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = (*color,1)
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Metallic"].default_value = metallic
    if grain_seed is not None:
        grain(material,rgb,seed=grain_seed,mottling=.013,granules=.023)
    return material


paint = finish("Warm-grey powder-coated casing steel","b7bcb4",.62,.13,417)
fold = finish("Folded steel returns","a4aba7",.47,.37)
base = finish("Dark blue-grey coated steel skid","313f49",.57,.32)
zinc = finish("Satin zinc bolts and angles","899595",.43,.68)
coil = finish("Dark anodized microchannel aluminium","283337",.52,.48)
fin_finish = finish("Microchannel flat tube edges","475557",.52,.51)
core = finish("Recessed microchannel fin pack","323e3f",.67,.37)
black = finish("Dark painted fan guard wire","252e30",.48,.45)
blade_finish = finish("Satin grey airfoil","555f60",.47,.49)
iron = finish("Semi-hermetic cast compressor shell","788b81",.65,.30,421)
shadow = finish("Black insulation and gasket","252b2b",.83,.08)
steel = finish("Machined steel and grooved water stubs","82928f",.40,.72)
tube_mat = finish("Dark coated refrigerant tubing","364142",.52,.39)
copper = finish("Dark copper sensing line","836552",.56,.59)
red = finish("Enamel red identification","a5473d",.55,.17)
yellow = finish("Lifting point yellow","c7a047",.54,.22)
glass = finish("Smoked unlit control display","233637",.28,.18)
grey = finish("Display inset","455454",.55,.17)

def fin_texture():
    """Tile the louver pattern between the true flat-tube edges."""
    width,height = 128,64
    pixels = []
    for row in range(height):
        v = (row+.5)/height
        for column in range(width):
            u = (column+.5)/width
            pleat = math.cos(math.tau*(6*u+.14*math.sin(math.tau*v)))
            louver = math.cos(math.tau*(4*v+.12*math.sin(math.tau*6*u)))
            light = .83+.18*pleat+.065*louver+.041*pleat*louver
            pixels.extend((.23*light,.28*light,.28*light,1.))
    image = bpy.data.images.new("Brazed aluminium louver fins",width=width,height=height,alpha=False)
    image.colorspace_settings.name = "sRGB"
    image.pixels.foreach_set(pixels)
    image.pack()
    nodes = core.node_tree.nodes
    tile = nodes.new("ShaderNodeTexImage")
    tile.image = image
    core.node_tree.links.new(tile.outputs["Color"],nodes["Principled BSDF"].inputs["Base Color"])


fin_texture()


def node(name,parent=None,position=(0,0,0),**details):
    obj = bpy.data.objects.new(name,None)
    scene.collection.objects.link(obj)
    obj.parent, obj.location = parent, position
    for key,value in details.items():
        obj[key] = value
    return obj


def mesh(name,parent,vertices,faces,material,edge=0):
    geo = bpy.data.meshes.new(name)
    geo.from_pydata(vertices,[],faces)
    geo.update()
    geo.materials.append(material)
    if material in (paint,iron):
        project_uv(geo,{0: .58})
    obj = bpy.data.objects.new(name,geo)
    scene.collection.objects.link(obj)
    obj.parent = parent
    if edge:
        bevel = obj.modifiers.new("Formed edges","BEVEL")
        bevel.width,bevel.segments,bevel.harden_normals = edge,2,True
        obj.modifiers.new("Weighted normals","WEIGHTED_NORMAL").keep_sharp = True
    return obj


def box(name,parent,center,size,material,edge=0):
    a,b,c = (v/2 for v in size)
    points = [(-a,-b,-c),(a,-b,-c),(a,b,-c),(-a,b,-c),
              (-a,-b,c),(a,-b,c),(a,b,c),(-a,b,c)]
    faces = [(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]
    obj = mesh(name,parent,points,faces,material,edge)
    obj.location = center
    return obj


def ring(name,parent,profile,material,sides=64,smooth=True):
    vertices = [(r*math.cos(a),r*math.sin(a),z) for r,z in profile
                for a in (math.tau*i/sides for i in range(sides))]
    faces = [(k*sides+i,k*sides+(i+1)%sides,(k+1)*sides+(i+1)%sides,(k+1)*sides+i)
             for k in range(len(profile)-1) for i in range(sides)]
    obj = mesh(name,parent,vertices,faces,material)
    if smooth:
        for face in obj.data.polygons:
            face.use_smooth = True
    return obj


def tube(name,parent,start,end,outer,inner,material,sides=32):
    delta = Vector(end)-Vector(start)
    h = delta.length
    obj = ring(name,parent,[(outer,0),(outer,h),(inner,h),(inner,0),(outer,0)],material,sides,False)
    for face in obj.data.polygons:
        face.use_smooth = face.index // sides in (0,2)
    obj.location = start
    obj.rotation_mode = "QUATERNION"
    obj.rotation_quaternion = delta.to_track_quat("Z","Y")
    return obj


def shaft(name,parent,start,end,radius,material,sides=18):
    delta = Vector(end)-Vector(start)
    vertices = [(radius*math.cos(a),radius*math.sin(a),z) for z in (0,delta.length)
                for a in (math.tau*i/sides for i in range(sides))]
    faces = [tuple(reversed(range(sides))),tuple(range(sides,2*sides))]
    faces.extend((i,(i+1)%sides,(i+1)%sides+sides,i+sides) for i in range(sides))
    obj = mesh(name,parent,vertices,faces,material)
    for face in obj.data.polygons[2:]:
        face.use_smooth = True
    obj.location = start
    obj.rotation_mode = "QUATERNION"
    obj.rotation_quaternion = delta.to_track_quat("Z","Y")
    return obj


def sweep(name,parent,points,radius,material,sides=18):
    path = [Vector(p) for p in points]
    vertices = []
    for i,point in enumerate(path):
        tangent = path[min(len(path)-1,i+1)]-path[max(0,i-1)]
        rotation = tangent.to_track_quat("Z","Y")
        for a in (math.tau*j/sides for j in range(sides)):
            vertices.append(point+rotation @ Vector((radius*math.cos(a),radius*math.sin(a),0)))
    faces = [(k*sides+i,k*sides+(i+1)%sides,(k+1)*sides+(i+1)%sides,(k+1)*sides+i)
             for k in range(len(path)-1) for i in range(sides)]
    obj = mesh(name,parent,vertices,faces,material)
    for face in obj.data.polygons:
        face.use_smooth = True
    return obj


def bends(points,radius):
    points = [Vector(p) for p in points]
    result = [points[0]]
    for i in range(1,len(points)-1):
        current = points[i]
        before,after = points[i-1]-current,points[i+1]-current
        inset = min(radius,before.length*.45,after.length*.45)
        start,end = current+before.normalized()*inset,current+after.normalized()*inset
        result.extend((1-t)**2*start+2*t*(1-t)*current+t*t*end for t in (j/10 for j in range(11)))
    return [*result,points[-1]]


def profile(name,parent,section,first,last,material,axis="y",edge=0):
    """Extrude a counterclockwise XZ profile or a YZ profile."""
    n = len(section)
    vertices = [(u,d,v) if axis=="y" else (d,u,v)
                for d in (first,last) for u,v in section]
    faces = [tuple(reversed(range(n))),tuple(range(n,n*2))]
    faces.extend((i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n))
    if axis=="y":
        faces = [tuple(reversed(face)) for face in faces]
    return mesh(name,parent,vertices,faces,material,edge)


def cylinder_profile(name,parent,radial,position,material,axis=1,sides=48):
    """A turned part on the longitudinal X axis."""
    item = ring(name,parent,radial,material,sides)
    for edge in item.data.edges:
        i,j = (v // sides for v in edge.vertices)
        if i != j or i == 0 or i == len(radial)-1:
            continue
        before = Vector(radial[i])-Vector(radial[i-1])
        after = Vector(radial[i+1])-Vector(radial[i])
        if before.angle(after, 0) > math.radians(38):
            edge.use_edge_sharp = True
    item.location = position
    item.rotation_euler.y = axis*math.pi/2
    return item


def bolt(name,parent,direction,position,radius=.010,depth=.006):
    end = Vector(position)+depth*Vector(direction)
    return shaft(name,parent,position,end,radius,zinc,6)


def text(name,parent,label,position,size,material,face):
    font = bpy.data.curves.new(name,"FONT")
    font.body,font.align_x,font.align_y,font.size = label,"CENTER","CENTER",size
    font.materials.append(material)
    obj = bpy.data.objects.new(name,font)
    scene.collection.objects.link(obj)
    obj.parent,obj.location = parent,position
    obj.rotation_euler.x = math.pi/2
    obj.rotation_euler.z = (math.pi/2 if face=="+X" else -math.pi/2 if face=="-X" else math.pi if face=="back" else 0)


root = node("TRANE_RTAF_245_SE_SN",unit="m",model="Trane RTAF 245 SE SN",
            dimensions_mm=[6770,2200,2584],anchor="skid bottom centre",
            waterside="+X",control_end="-X",fans=12)
skid = node("EQUIPMENT_SKID",root)
for side in (-1,1):
    y = side*(Y-.069)
    box("Longitudinal skid channel bottom flange",skid,(0,y,.024),(LENGTH,.138,.048),base,.005)
    box("Longitudinal skid channel web",skid,(0,y,.115),(LENGTH-.014,.042,.142),base,.004)
    box("Longitudinal skid upper flange",skid,(0,y,.188),(LENGTH,.138,.035),base,.005)
    for x in (-X+.060,X-.060):
        box("End cross brace",skid,(x,0,.113),(.095,WIDTH-.19,.180),base,.005)
    for x in (-2.80,-.55,1.70,2.82):
        plate = node("Lifting lug",skid,(x,side*(Y-.036),.221))
        tube("Open lifting eye",plate,(0,0,.060),(0,side*.014,.060),.056,.024,yellow,40)
        box("Lifting lug welded foot",plate,(0,0,-.034),(.116,.019,.129),yellow,.006)
        for dx in (-.031,.031):
            bolt("Lug attachment bolt",plate,(0,side,0),(dx,side*.012,-.043),.009)
for x in (-2.86,-2.47,-1.72,-.54,.55,1.72,2.50,2.86):
    box("Lower transverse support",skid,(x,0,.128),(.075,2.00,.116),base,.004)

frame = node("PAINTED_STRUCTURAL_FRAME",root)
for side in (-1,1):
    y = side*(Y-.034)
    for z in (1.195,2.393):
        box("Continuous folded side channel",frame,(0,y,z),(LENGTH-.059,.068,.084),paint,.006)
    for bank in range(BANKS):
        x = FIRST+PITCH*bank
        box("Side upright",frame,(x,y,.693),(.146,.068,1.008),paint,.006)
        box("Upright folded lower bracket",frame,(x,side*(Y-.047),.231),(.198,.093,.063),fold,.004)
        for z in (.292,1.157):
            for dx in (-.045,.045):
                bolt("Upright rivet",frame,(0,side,0),(x+dx,side*(Y-.008),z),.007)
    for x in (-X+.049,X-.049):
        box("Folded end corner post",frame,(x,y,1.295),(.096,.068,2.327),paint,.006)
        for z in (.304,1.171,2.349):
            bolt("End post rivet",frame,(0,side,0),(x,side*(Y-.006),z),.009)
for x in (-X+.052,X-.052):
    for z in (1.180,2.393):
        box("End cross member",frame,(x,0,z),(.078,2.06,.092),fold,.004)
    box("Recessed upper end blank",frame,(x,0,1.787),(.048,2.056,1.131),paint,.007)
    for y in (-.586,.586):
        box("Upper end skin vertical fold",frame,(x, y,1.787),(.059,.020,1.125),fold,.002)

# Two longitudinally inclined microchannel faces per bay. Folded outer baffles
# separate the side air inlets from the plenums above each A/B fan pair.
condensers = node("MICROCHANNEL_CONDENSERS",root,count=12)
bank = node("CONDENSER_BANK_01",condensers,(FIRST,0,0))
for face in (-1,1):
    normal_y = face*(Y-.038)
    cover = [(-PITCH*.487,HIGH),(-.075,LOW),(.075,LOW),(PITCH*.487,HIGH)]
    profile("Folded triangular air baffle",bank,cover,normal_y-.021,normal_y+.021,paint,edge=.004)
    for sign in (-1,1):
        start = (sign*.112,normal_y,LOW+.105)
        end = (sign*PITCH*.447,normal_y,HIGH-.067)
        for j in (.06,.29,.54,.78,.95):
            at = Vector(start).lerp(Vector(end),j)
            at.y += face*.021
            bolt("Baffle fastener",bank,(0,face,0),at,.008,.003)
# The inner folded divider blocks a straight sight line between the two banks
# of intake openings. Air still reaches both sloped cores from their own side.
divider = [(.072,LOW+.028),(PITCH-.072,LOW+.028),(PITCH/2,HIGH-.018)]
for i in range(BANKS-1):
    x = FIRST+i*PITCH
    profile("Recessed centre air divider",condensers,[(x+u,z) for u,z in divider],
            -.013,.013,coil,edge=.003)
profile("Left divider return",condensers,
        [(-X+.064,LOW+.028),(FIRST-.072,LOW+.028),(-X+.064,HIGH-.018)],
        -.013,.013,coil,edge=.003)
profile("Right divider return",condensers,
        [(FIRST+(BANKS-1)*PITCH+.072,LOW+.028),(X-.064,LOW+.028),(X-.064,HIGH-.018)],
        -.013,.013,coil,edge=.003)
for sign in (-1,1):
    # Black flange is an actual solid face with stepped flat tubes in front.
    start = Vector((sign*.072,0,LOW+.025))
    end = Vector((sign*(PITCH*.48),0,HIGH-.011))
    slope = end-start
    outside = Vector((sign*slope.z,0,-abs(slope.x))).normalized()
    a,b = start-.033*outside,end-.033*outside
    skin_section = [(a.x,a.z),(b.x,b.z),(b.x+.031*outside.x,b.z+.031*outside.z),
                    (a.x+.031*outside.x,a.z+.031*outside.z)]
    if sign > 0:
        skin_section.reverse()
    matrix = profile("Inclined dark microchannel matrix",bank,skin_section,-.969,.969,core)
    rows = 85
    cells = matrix.data.uv_layers.new(name="Surface grain")
    for loop in matrix.data.loops:
        point = matrix.data.vertices[loop.vertex_index].co
        cells.uv[loop.index].vector = (point.y/.056, (point-start).dot(slope)*rows/slope.length_squared)
    verts,faces = [],[]
    for row in range(rows):
        where = start+slope*((row+.5)/rows)
        outside_edge = where+.003*outside
        inside_edge = where-.004*outside
        step = slope.normalized()*.0018
        section = [outside_edge-step,outside_edge+step,inside_edge+step,inside_edge-step]
        offset = len(verts)
        for depth in (-.969,.969):
            verts.extend((p.x,depth,p.z) for p in section)
        quads = ((0,1,2,3),(7,6,5,4),(0,4,5,1),(1,5,6,2),(2,6,7,3),(3,7,4,0))
        faces.extend(tuple(offset+i for i in (quad if sign>0 else tuple(reversed(quad)))) for quad in quads)
    mesh("Fine horizontal microchannel flat tubes",bank,verts,faces,fin_finish)
    for side in (-1,1):
        header_start = start.copy()
        header_end = end.copy()
        header_start.y = header_end.y = side*.994
        shaft("Closed aluminium coil header",bank,header_start,header_end,.026,coil,24)
        shaft("Header crimped end cap",bank,header_start-.009*slope.normalized(),
              header_start+.003*slope.normalized(),.027,fold,24)
    box("Bottom coil support cross rail",bank,(start.x,0,start.z-.025),(.096,2.028,.056),fold,.004)

fans = node("CONDENSER_FANS",root,count=12,fan_diameter_mm=800,airflow="up")
fan = node("AXIAL_FAN_01",fans,(FIRST,-.525,DECK),diameter_mm=800)
count = 64
angles = [math.tau*i/count for i in range(count)]
outer = []
for a in angles:
    c,s = math.cos(a),math.sin(a)
    radius = min((PITCH/2-.007)/max(abs(c),.0001),.518/max(abs(s),.0001))
    outer.append((radius*c,radius*s,-.004))
inner = [(.419*math.cos(a),.419*math.sin(a),-.004) for a in angles]
faces = [(i,(i+1)%count,(i+1)%count+count,i+count) for i in range(count)]
fan_deck = mesh("Stiffened fan mounting plate with open throat",fan,outer+inner,faces,paint)
fan_deck.modifiers.new("Sheet thickness","SOLIDIFY").thickness = .006
tube("Formed fan inlet ring",fan,(0,0,-.060),(0,0,.043),.432,.417,black,64)
tube("Guard bolting rim",fan,(0,0,.043),(0,0,.054),.447,.408,black,64)
box("Fan motor saddle",fan,(0,0,-.146),(.817,.045,.036),base,.004)
shaft("Stub motor and rotor hub",fan,(0,0,-.143),(0,0,.047),.083,black,36)
shaft("Fan guard centre plate",fan,(0,0,.133),(0,0,HEIGHT-DECK),.072,black,32)
# Cambered radial sections keep each blade smooth in close-ups.
for i in range(7):
    a = math.tau*i/7
    sections = [(.064,-.27,.30,.010),(.139,-.28,.27,.009),(.244,-.340,.217,.004),
                (.337,-.333,.091,.002),(.400,-.257,-.051,-.011)]
    vertices = []
    for r,left,right,z in sections:
        for j in range(8):
            t = j/7
            angle = a+left+(right-left)*t
            vertices.append((r*math.cos(angle),r*math.sin(angle),z+.043*(.5-t)+.011*math.sin(math.pi*t)))
    polygons = [(r*8+j,(r+1)*8+j,(r+1)*8+j+1,r*8+j+1) for r in range(4) for j in range(7)]
    foil = mesh("Axial airfoil blade",fan,vertices,polygons,blade_finish)
    for face in foil.data.polygons:
        face.use_smooth = True
    thickness = foil.modifiers.new("Formed blade thickness","SOLIDIFY")
    thickness.thickness = .004
for radius in [.090,.135,.176,.216,.255,.292,.328,.362,.391,.416,.432]:
    h = .141-.042*(radius/.432)**2
    wire = [(radius+.0027*math.cos(a),h+.0027*math.sin(a))
            for a in (math.tau*i/8 for i in range(9))]
    ring("Welded concentric guard wire",fan,wire,black,72)
for i in range(12):
    a = math.tau*i/12
    sweep("Radial guard strut",fan,[(r*math.cos(a),r*math.sin(a),h) for r,h in
          ((.064,.140),(.182,.135),(.291,.122),(.397,.106),(.439,.095),(.443,.048))],.0037,black,8)
for i in range(6):
    a = math.tau*(i+.5)/6
    bolt("Guard rim fixing",fan,(0,0,1),(.428*math.cos(a),.428*math.sin(a),.053),.007,.006)
for side in (-1,1):
    for x in (-.469,.469):
        bolt("Fan deck mounting fastener",fan,(0,0,1),(x,side*.453,-.004),.009)

for x in (-X+.045,X-.045):
    box("Folded roof end flashing",frame,(x,0,DECK-.020),(.079,2.142,.032),paint,.003)
box("Centre roof seam cover",frame,(0,0,DECK-.008),(LENGTH-.094,.044,.022),fold,.003)
for i in range(BANKS-1):
    x = FIRST+PITCH*(i+.5)
    box("Standing fan deck seam",frame,(x,0,DECK-.010),(.036,2.11,.020),fold,.002)

evaporator = node("EVAPORATOR",root,(0,0,.625),type="two pass shell and tube")
cylinder_profile("Insulated shell",evaporator,
                 [(0,-2.87),(.275,-2.87),(.287,-2.85),(.287,3.024),(.272,3.043),(0,3.043)],
                 (0,0,0),shadow,sides=64)
cylinder_profile("Fixed end cover",evaporator,
                 [(0,0),(.292,0),(.302,.012),(.302,.069),(.282,.080),(0,.080)],
                 (-2.83,0,0),base,axis=-1,sides=64)
for x in (-2.71,-1.94,-.87,.87,1.94,2.73):
    cylinder_profile("Insulation jacket strap",evaporator,
                     [(.279,-.017),(.289,-.017),(.290,-.014),(.290,.014),(.288,.017),(.279,.017)],
                     (x,0,0),tube_mat,sides=48)
for x in (-2.47,2.50):
    box("Evaporator saddle foot",evaporator,(x,0,-.409),(.225,.676,.082),base,.005)
    box("Evaporator saddle web",evaporator,(x,0,-.319),(.100,.618,.138),base,.008)
    for y in (-.267,.267):
        bolt("Saddle anchor",evaporator,(0,0,1),(x,y,-.365),.015,.013)

water_box = node("WATER_BOX",evaporator,(3.023,0,0),face="+X")
cylinder_profile("Bolted evaporator flange and cast water box",water_box,
                 [(0,0),(.302,0),(.327,.014),(.327,.057),(.315,.064),(.315,.078),
                  (.327,.078),(.327,.107),(.308,.121),(.301,.166),(.275,.184),(0,.184)],
                 (0,0,0),base,sides=64)
for i in range(16):
    angle = math.tau*(i+.5)/16
    y,z = .310*math.cos(angle),.310*math.sin(angle)
    shaft("Water box bolt washer",water_box,(.108,y,z),(.118,y,z),.013,steel,16)
    bolt("Water box bolt head",water_box,(1,0,0),(.118,y,z),.010,.011)

for name,z,direction in (("WATERBOX_AIR_VENT",.290,1),("WATERBOX_DRAIN",-.290,-1)):
    fitting = node(name,water_box,(.151,-.070,z),role="vent" if direction > 0 else "drain")
    shaft("Welded threaded boss",fitting,(0,0,0),(0,0,direction*.033),.026,base,24)
    shaft("Sealing washer",fitting,(0,0,direction*.030),(0,0,direction*.035),.022,steel,20)
    shaft("Hexagonal service plug",fitting,(0,0,direction*.034),(0,0,direction*.048),.016,zinc,6)

for name,y,role in (("CHILLED_WATER_OUTLET",-.154,"leaving chilled water"),
                    ("CHILLED_WATER_INLET",.154,"entering chilled water")):
    port = node(name,water_box,(.185,y,0),nominal_mm=150,connection="grooved",port_role=role)
    # DN150 using the 168.3 mm steel pipe outside diameter. The cut groove and
    # front chamfer are part of the mesh, not painted rings.
    cylinder_profile("Grooved steel nozzle",port,
                     [(.073,-.009),(.102,-.009),(.102,.017),(.086,.034),(.08415,.041),
                      (.08415,.134),(.081,.137),(.081,.149),(.08415,.152),
                      (.08415,.173),(.08215,.177),(.0745,.177),(.0725,.171),
                      (.0725,-.009),(.073,-.009)],(0,0,0),steel,sides=56)
    shaft("Interior of water header",port,(-.014,0,0),(.001,0,0),.074,shadow,48)

compressors = node("SCREW_COMPRESSORS",root,count=2)
circuits = node("REFRIGERANT_CIRCUITS",root,count=2)
for number,cx,y in ((1,-2.17,-.600),(2,1.10,.600)):
    comp = node(f"SCREW_COMPRESSOR_{number:02}",compressors,(cx,y,.630),type="semi-hermetic screw")
    circuit = node(f"REFRIGERANT_CIRCUIT_{number:02}",circuits)
    side = -1 if y < 0 else 1
    for dy in (-.180,.180):
        box("Longitudinal compressor carrier",skid,(cx,y+dy,.184),(1.54,.087,.037),base,.004)
    body = [(0,-.583),(.153,-.583),(.171,-.574),(.192,-.535),(.197,-.490),
            (.205,-.472),(.205,-.444),(.192,-.438),(.180,-.418),(.180,-.159),
            (.218,-.108),(.228,-.073),(.228,.247),(.223,.278),(.218,.432),
            (.235,.447),(.235,.485),(.217,.497),(.214,.558),(.184,.580),
            (.128,.606),(0,.606)]
    cylinder_profile("Cast motor and screw casing",comp,body,(0,0,0),iron,sides=48)
    for x,radius,direction in ((-.475,.189,-1),(.490,.221,1)):
        for i in range(10):
            a = math.tau*(i+.5)/10
            bolt("End flange cap screw",comp,(direction,0,0),
                 (x,radius*math.sin(a),radius*math.cos(a)),.012,.010)
    for x in (-.364,.326):
        box("Cast foot",comp,(x,0,-.203),(.146,.403,.121),iron,.020)
        box("Elastomer vibration isolator",comp,(x,0,-.302),(.195,.415,.062),shadow,.012)
        box("Slotted compressor mounting rail",comp,(x,0,-.379),(.203,.511,.109),base,.006)
        for dy in (-.178,.178):
            bolt("Compressor foot stud",comp,(0,0,1),(x,dy,-.153),.015,.011)
    for z in (-.088,-.026,.036,.098):
        y_edge = math.sqrt(.179**2-z**2)
        box("Integral motor housing rib",comp,(-.287,side*y_edge,z),(.321,.030,.026),iron,.010)
    box("Cast junction enclosure",comp,(.184,side*.029,.255),(.309,.273,.141),iron,.018)
    box("Junction cover with gasket",comp,(.184,side*.029,.328),(.290,.271,.028),fold,.006)
    for x in (.063,.306):
        for dy in (-.096,.096):
            bolt("Cover screw",comp,(0,0,1),(x,side*.029+dy,.342),.007)
    box("Compressor identification plate",comp,(.071,side*.224,.003),(.116,.006,.056),grey,.002)

    suction = [(cx-.575,y,.630),(cx-.730,y,.630),(cx-.770,y,.859),
               (cx-.660,side*.165,.899),(cx-.590,side*.101,.883)]
    sweep("Insulated suction from evaporator",circuit,bends(suction,.135),.096,shadow,30)
    shaft("Suction joint collar",circuit,(cx-.655,y,.630),(cx-.571,y,.630),.114,steel,30)
    sx,sy = cx+.984,side*.742
    separator = node(f"OIL_SEPARATOR_{number:02}",circuit,(sx,sy,0))
    ring("Welded oil separator vessel",separator,
         [(0,.332),(.058,.335),(.106,.351),(.127,.389),(.127,.923),
          (.117,.970),(.078,.993),(0,1.000)],tube_mat,44)
    for height in (.405,.908):
        tube("Oil vessel shell weld band",separator,(0,0,height-.005),(0,0,height+.005),
             .129,.120,tube_mat,40)
    for dy in (-.083,.083):
        box("Oil separator foot",separator,(0,dy,.273),(.118,.063,.168),base,.009)
        box("Oil separator cross member shim",separator,(0,dy,.190),(.193,.078,.034),base,.004)
        for dx in (-.046,.046):
            bolt("Separator mount",separator,(0,0,1),(dx,dy,.211),.008)
    separator_rail = FIRST+PITCH*(1 if number == 1 else 5)
    for dy in (-.083,.083):
        box("Oil separator carrier rail",skid,((sx+separator_rail)/2,sy+dy,.156),
            (abs(sx-separator_rail)+.189,.076,.052),base,.004)
    box("Oil separator saddle cross rail",skid,(separator_rail,0,.133),(.090,2.02,.105),base,.004)

    discharge = [(cx+.540,y,.776),(cx+.540,y,.902),(sx-.233,sy,.894),(sx-.106,sy,.862)]
    sweep("Compressor discharge to oil separator",circuit,bends(discharge,.079),.045,tube_mat,24)
    shaft("Compressor discharge service collar",circuit,
          (cx+.540,y,.786),(cx+.540,y,.850),.067,steel,24)
    shaft("Welded oil separator inlet neck",separator,(-.145,0,.862),(-.112,0,.862),.056,tube_mat,24)

    coil_tap_x = (-1.537,1.535)[number-1]
    gas_outlet = [(sx,sy,.979),(sx,sy,1.063),(coil_tap_x,side*.905,1.062),
                  (coil_tap_x,side*.987,1.170),(coil_tap_x,side*.987,1.364)]
    sweep("Separated hot gas to condenser",circuit,bends(gas_outlet,.071),.042,tube_mat,24)
    shaft("Discharge pipe fitting at condenser header",circuit,
          (coil_tap_x,side*.987,1.325),(coil_tap_x,side*.987,1.364),.055,steel,20)
    oil_return = [(sx,sy,.342),(sx,sy,.284),(sx-.204,sy,.284),
                  (cx+.431,y+side*.148,.342),(cx+.431,y+side*.148,.483)]
    sweep("Oil return to compressor",circuit,bends(oil_return,.034),.012,copper,16)
    shaft("Oil return isolation fitting",circuit,(sx,sy,.290),(sx,sy,.333),.022,steel,20)
    liquid_x = coil_tap_x+.026
    liquid_line = [(liquid_x,side*.965,1.355),(liquid_x,side*.948,1.204),
                   (liquid_x,side*.422,1.048),(liquid_x,side*.105,.899)]
    sweep("Condenser liquid line to evaporator",circuit,bends(liquid_line,.073),.019,tube_mat,18)
    a,b = Vector(liquid_line[2]),Vector(liquid_line[3])
    shaft("Liquid line filter drier",circuit,a.lerp(b,.18),a.lerp(b,.54),.037,base,24)
    sweep("Pressure tap service loop",circuit,
          bends([(cx+.538,y+side*.048,.912),(cx+.538,y+side*.138,.912),
                 (cx+.670,y+side*.138,.912),(cx+.670,y+side*.138,.822)],.028),.005,copper,12)
    sweep("Junction lead in protective sleeve",circuit,
          bends([(cx+.297,y-side*.110,.873),(cx+.297,y-side*.222,.873),
                 (cx+.108,y-side*.222,1.126),(cx+.108,y-side*.304,1.126)],.060),.013,shadow,14)

control = node("ELECTRICAL_CONTROL_CABINET",root,(-3.217,0,.687),face="-X")
box("Gasketed enclosure",control,(.063,0,0),(.318,1.974,1.001),fold,.012)
for index,(y,width) in enumerate(((-.717,.491),(0,.929),(.717,.491)),1):
    door = node(f"CABINET_DOOR_{index:02}",control,(-.101,y,0))
    box("Door weather seal",door,(.003,0,0),(.022,width,.943),shadow,.006)
    box("Folded sheet steel door",door,(-.012,0,0),(.029,width-.009,.933),paint,.008)
    for z in (-.316,.318):
        box("Bolted hinge leaf",door,(-.017,-width*.48,z),(.023,.041,.077),zinc,.003)
        shaft("Hinge knuckle",door,(-.022,-width*.51,z-.029),(-.022,-width*.51,z+.029),.010,fold,16)
    if index != 2:
        handle_y = width*.33
        box("Recessed lock backplate",door,(-.027,handle_y,.028),(.008,.047,.160),grey,.005)
        box("Lockable quarter-turn handle",door,(-.044,handle_y,.039),(.037,.025,.119),black,.007)
        shaft("Lock barrel",door,(-.040,handle_y,-.011),(-.062,handle_y,-.011),.010,zinc,18)
    else:
        text("Identification lettering",door,"TRANE",(-.028,0,.326),.085,red,"-X")
        box("Revision and electrical data plate",door,(-.028,0,.195),(.004,.205,.037),grey,.002)

display = node("CONTROLLER_HMI",frame,(-3.335,-.846,1.384))
box("Weather resistant display bezel",display,(-.015,0,0),(.036,.217,.139),black,.009)
box("Inset smoked HMI window",display,(-.036,.007,.011),(.007,.179,.095),glass,.003)
for y in (-.098,.098):
    for z in (-.056,.056):
        bolt("Recessed display mounting screw",display,(-1,0,0),(-.032,y,z),.004,.003)

for y in (-Y+.015,Y-.015):
    text("Face identification",frame,"TRANE",(FIRST-.140,y,2.270),.079,red,"front" if y < 0 else "back")

# Bake bevels and keep the separately named placement nodes. Repeating coil
# banks and fans share mesh data so there is only one embedded copy of each.
bpy.ops.object.select_all(action="DESELECT")
geometry = [obj for obj in scene.objects if obj.type in ("MESH","FONT")]
for obj in geometry:
    obj.select_set(True)
bpy.context.view_layer.objects.active = geometry[0]
bpy.ops.object.convert(target="MESH")
bpy.ops.object.select_all(action="DESELECT")
for parent in [obj for obj in scene.objects if obj.type=="EMPTY"]:
    pieces = sorted((obj for obj in parent.children if obj.type=="MESH"),key=lambda obj:obj.name)
    if len(pieces)<2:
        continue
    for obj in pieces:
        obj.select_set(True)
    bpy.context.view_layer.objects.active = pieces[0]
    bpy.ops.object.join()
    pieces[0].name = parent.name+"_GEOMETRY"
    pieces[0].select_set(False)

for template,parent,positions in (
    (bank,bank.parent,[(FIRST+i*PITCH,0,0) for i in range(1,BANKS)]),
    (fan,fans,[(FIRST+i*PITCH,side*.525,DECK)
               for i in range(BANKS) for side in (-1,1) if (i,side)!=(0,-1)]),
):
    for index,position in enumerate(positions,2):
        instance = node(f"{template.name[:-2]}{index:02}",parent,position,**dict(template.items()))
        for original in template.children:
            item = original.copy()
            scene.collection.objects.link(item)
            item.parent = instance

bpy.context.view_layer.update()
points = [obj.matrix_world @ vert.co for obj in scene.objects
          if obj.type=="MESH" for vert in obj.data.vertices]
bounds = [(min(p[i] for p in points),max(p[i] for p in points)) for i in range(3)]
expected = ((-X,X),(-Y,Y),(0,HEIGHT))
assert all(abs(a-b)<1e-5 for actual,target in zip(bounds,expected) for a,b in zip(actual,target)), bounds
print("RTAF exterior bounds in metres:",bounds)

if "--blend" in sys.argv:
    bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE/"trane-rtaf-245.blend"),compress=True)

bpy.ops.export_scene.gltf(filepath=str(SOURCE/"trane-rtaf-245.glb"),export_format="GLB",
                          export_yup=True,export_extras=True,export_animations=False,
                          export_cameras=False,export_lights=False)

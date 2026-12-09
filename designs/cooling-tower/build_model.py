"""Build the BAC FXV exterior asset. Pass --blend to also save the editable model."""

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
INCH = .0254
# BAC B18/B19: W 8 ft 6 in, L 6 ft, H 12 ft 7 in, A 6 ft 5 in, P 18 in.
WIDTH, DEPTH, HEIGHT = (n * INCH for n in (102, 72, 151))
SPLIT, PROJECTION = 77 * INCH, 18 * INCH
X, Y = WIDTH / 2, DEPTH / 2
FRONT = -Y
ROOF = HEIGHT - .163
FAN_X = -.481
SPRAY_X = .153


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
        grain(material,rgb,seed=grain_seed,mottling=.013,granules=.027)
    return material


zinc = finish("Galvanized casing steel", "a4acae", .47, .67, 72)
fold = finish("Formed galvanized tracks and fasteners", "9aa4a8", .40, .77)
basin_coat = finish("Basin protective coating", "697575", .67, .18)
steel = finish("Weld-end steel tubing", "7c898e", .36, .76)
silver = finish("Brushed aluminium fan blades", "89979c", .42, .76)
guard = finish("Weathered galvanized fan guard", "747f83", .47, .75)
rubber = finish("Dark EPDM coupling gasket", "202628", .88)
shield = finish("Dark UV-resistant inlet shield", "30383a", .76)
fill_mat = finish("Dark corrugated fill media", "242c2f", .86)
pump_mat = finish("Dark cast-iron pump", "303b40", .50, .38)
pvc = finish("Satin light-grey spray riser", "b7bab4", .62, .02)
gloss = finish("Blue enamel identity badge", "26627b", .42, .15)
badge_white = finish("White enamel lettering", "e5eceb", .55)
warm = finish("Yellow safety label", "d2ae53", .64)
bronze = finish("Brass connection body", "907f55", .51, .70)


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
    if material == zinc:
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


def casing_panel(face,left,right,low,high,material=zinc,offset=.021):
    return box("Folded rectangular casing skin",face,((left+right)/2,offset,(low+high)/2),
              (right-left,.029,high-low),material,.004)


def front_plane(name,parent,y):
    return node(name,parent,(0,y,0))


def seam_angle(face,left,right,z):
    casing_panel(face,left,right,z-.036,z+.033,fold,.010)
    casing_panel(face,left+.034,right-.034,z+.033,z+.043,fold,.025)
    for x in (left+.11,(left+right)/2,right-.11):
        shaft("Seam bolt head",face,(x,-.004,z),(x,-.013,z),.008,fold,6)


root = node("BAC_FXV_0806A_16D_H",unit="m",origin="basin support centre",
            model="BAC FXV-0806A-16D-H",body_mm=[2591,1829,3835],pump_projection_mm=457,
            connection_face="+Z",air_intake="+X")
base = node("COLLECTION_BASIN",root)
# Base channels live inside the factory footprint. No site foundation is included.
for side in (-1,1):
    box("Bottom channel toe",base,(side*(X-.050),0,.026),(.100,DEPTH,.052),fold,.005)
    box("Channel web",base,(side*(X-.041),0,.073),(.022,DEPTH-.055,.105),zinc,.004)
    box("Top channel return",base,(side*(X-.058),0,.125),(.104,DEPTH-.025,.023),fold,.003)
    end_sill = box("End pan sill",base,(0,side*(Y-.016),.150),(WIDTH-.13,.032,.24),zinc,.006)
    if side < 0:
        front_pan_sill = end_sill
box("Inset basin pan",base,(0,0,.080),(WIDTH-.156,DEPTH-.14,.034),basin_coat,.010)
for x in (-.89,-.31,.31,.89):
    box("Under-pan stiffening channel",base,(x,0,.037),(.085,DEPTH-.10,.064),fold,.004)

shell = node("GALVANIZED_CASING",root)
front = front_plane("Connection face",shell,FRONT+.017)
back = front_plane("Back plating",shell,Y-.017)
back.rotation_euler.z = math.pi
blind = front_plane("Blind end plating",shell,0)
blind.location.x = -X+.017
blind.rotation_euler.z = -math.pi/2
intake_end = front_plane("Air intake end screen frame",shell,0)
intake_end.location.x = X-.017
intake_end.rotation_euler.z = math.pi/2
for face,half in ((front,X),(back,X),(blind,Y),(intake_end,Y)):
    for edge in (-1,1):
        casing_panel(face,edge*(half-.049)-.043,edge*(half-.049)+.043,.226,ROOF,fold,.017)
    for z in (SPLIT+.070,ROOF-.075):
        seam_angle(face,-half+.025,half-.025,z)
    ranges = ((-half+.096,-.013),(.013,half-.096))
    casing_panel(face,-.029,.029,SPLIT+.090,ROOF-.096,fold,.044)
    for left,right in ranges:
        casing_panel(face,left,right,SPLIT+.109,ROOF-.113)
        # Two intermediate folded joints leave a narrow reveal.
        if face != intake_end:
            for z in (SPLIT+.157,ROOF-.482):
                seam_angle(face,left,right,z)
    if face in (back,blind):
        casing_panel(face,-.029,.029,.424,SPLIT+.036,fold,.044)
        for left,right in ranges:
            casing_panel(face,left,right,.430,SPLIT+.029)
    lower_panel = casing_panel(face,-half+.061,half-.061,.214,.451)
    if face == front:
        front_lower_panel = lower_panel
    seam_angle(face,-half+.022,half-.022,.425)

# The door openings and their wall surround are on the connection side.
for left,right in ((-1.200,-.943),(-.278,-.048),(.014,.925),(.948,1.199)):
    casing_panel(front,left,right,.448,SPLIT+.021)
casing_panel(front,-.945,-.278,1.680,SPLIT+.020)
casing_panel(front,-.945,-.278,.448,.493)
door = node("BASIN_ACCESS_DOOR",root,(-.613,FRONT-.002,1.070),face="+Z")
box("Folded steel door jamb",door,(0,.028,0),(.716,.044,1.230),fold,.007)
box("Compression seal behind door",door,(0,.005,0),(.655,.029,1.179),rubber,.008)
box("Galvanized access panel",door,(0,-.015,0),(.632,.036,1.157),zinc,.008)
for h in (-.378,.383):
    box("Pressed hinge strap",door,(.311,-.031,h),(.110,.027,.051),fold,.004)
    shaft("Stainless hinge pin",door,(.348,-.051,h-.046),(.348,-.051,h+.046),.010,steel,18)
    for x in (.279,.331):
        shaft("Hinge attachment fastener",door,(x,-.043,h),(x,-.048,h),.006,fold,6)
box("Latch mounting escutcheon",door,(-.241,-.037,.037),(.060,.016,.103),fold,.006)
shaft("Quarter-turn latch spindle",door,(-.241,-.043,.042),(-.241,-.079,.042),.014,steel)
box("Bent door lever",door,(-.205,-.079,.042),(.100,.019,.019),fold,.006)
box("Cabinet caution plate",door,(-.220,-.035,.310),(.084,.003,.051),warm,.003)
for x in (-.035,.91):
    casing_panel(front,x-.021,x+.021,.439,1.98,fold,.013)

# One inlet only. Individual shared honeycomb walls run through the louvre depth.
intake = node("SINGLE_AIR_INTAKE",root,(X-.026,0,1.108),direction="air inward from +X")
span, aperture_low, aperture_high = .776,-.634,.576
for y in (-.806,.806):
    box("Inlet vertical keeper",intake,(-.014,y,-.031),(.049,.060,1.272),fold,.004)
for z in (-.654,.599):
    box("Inlet upper and lower retention rails",intake,(-.014,0,z),(.054,1.58,.045),fold,.004)
box("Upper closure above the inlet",intake,(-.018,0,.728),(.047,1.66,.207),zinc,.004)

def honeycomb(parent,radius):
    edges = {}
    for col in range(-16,17):
        for row in range(-14,15):
            y = col*radius*1.5
            z = ((row+.5*(col%2))*math.sqrt(3)*radius)-.026
            verts = [(y+radius*math.cos(i*math.pi/3),z+radius*math.sin(i*math.pi/3))
                     for i in range(6)]
            for i,p in enumerate(verts):
                q = verts[(i+1)%6]
                if any(abs(s[0])>span or not aperture_low<s[1]<aperture_high for s in (p,q)):
                    continue
                key = tuple(sorted(tuple(round(v,5) for v in s) for s in (p,q)))
                edges[key] = (p,q)
    vertices,faces = [],[]
    for (py,pz),(qy,qz) in edges.values():
        dy,dz = qy-py,qz-pz
        ratio = .00165/math.hypot(dy,dz)
        ty,tz = -dz*ratio,dy*ratio
        start = len(vertices)
        for sx in (0,-.044):
            vertices.extend(((sx,py-ty,pz-tz),(sx,qy-ty,qz-tz),
                             (sx,qy+ty,qz+tz),(sx,py+ty,pz+tz)))
        faces.extend(tuple(start+i for i in f) for f in
                     ((3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)))
    mesh("Open-cell combined inlet shield",parent,vertices,faces,shield)


honeycomb(intake,.033)
for edge in (-1,1):
    box("Dark shield side channel",intake,(-.022,edge*.776,-.030),(.047,.044,1.265),shield,.003)
for height in (-.623,.572):
    box("Dark shield end channel",intake,(-.022,0,height),(.047,1.557,.044),shield,.003)
box("Fill bank recessed behind inlet",intake,(-.178,0,-.022),(.135,1.561,1.19),fill_mat,.014)
for y in (-.515,0,.515):
    box("Removable shield mullion",intake,(.002,y,-.031),(.019,.018,1.231),shield,.002)
    for z in (-.636,.574):
        shaft("Shield retainer screw",intake,(.012,y,z),(.021,y,z),.006,fold,6)

for x in (-X+.125,X-.125):
    box("Roof edge curb",shell,(x,0,ROOF-.021),(.246,DEPTH-.10,.045),zinc,.006)
for y in (-Y+.079,Y-.079):
    box("Roof end curb",shell,(0,y,ROOF-.020),(WIDTH-.20,.154,.045),zinc,.006)

# The single induced-draft fan is on the left half, beside the upper spray module.
fan_set = node("INDUCED_DRAFT_FAN",root,(FAN_X,.016,ROOF),direction="air upward")
ring("Rolled fan shroud",fan_set,[(.766,-.105),(.783,-.093),(.781,.060),(.778,.077),
     (.764,.082),(.755,.075),(.754,-.101),(.766,-.105)],zinc,80)
angles = [math.tau*i/64 for i in range(64)]
def rectangular_curb(parent):
    edge = []
    for a in angles:
        r = .780/max(abs(math.cos(a)),abs(math.sin(a)))
        edge.append((r*math.cos(a),r*math.sin(a),-.024))
    vertices = edge+[(.764*math.cos(a),.764*math.sin(a),-.024) for a in angles]
    faces = [(i,(i+1)%64,(i+1)%64+64,i+64) for i in range(64)]
    mesh("Fan curb roof transition",parent,vertices,faces,zinc)

rectangular_curb(fan_set)
box("Formed weather joint between fan and coil roof",shell,(.320,0,ROOF-.032),
    (.104,1.629,.036),fold,.005)
box("Deep baffle seen through fan throat",fan_set,(0,0,-.477),(1.533,1.536,.075),fill_mat,.006)
for y in (-.503,.50):
    box("Recessed fan deck stiffener",fan_set,(0,y,-.423),(1.475,.081,.053),basin_coat,.003)
box("Fan support cross rail",fan_set,(0,0,-.297),(1.45,.101,.073),fold,.006)
shaft("Fan shaft",fan_set,(0,0,-.291),(0,0,-.050),.032,steel)
shaft("Hub and blade mounting plate",fan_set,(0,0,-.108),(0,0,-.041),.146,steel,32)
def fan_blade(parent, azimuth):
    # Radial sections change sweep, pitch and camber continuously along the foil.
    sections = [
        (.108,-.244,.234,-.075,.020,.004),
        (.237,-.264,.224,-.078,.028,.009),
        (.433,-.302,.183,-.081,.034,.013),
        (.605,-.290,.108,-.088,.033,.011),
        (.711,-.224,.013,-.095,.021,.008),
        (.729,-.159,-.015,-.096,.012,.004),
    ]
    chords = 8
    vertices = []
    for underside in (False,True):
        for radius,leading,trailing,height,pitch,camber in sections:
            for index in range(chords):
                t = index/(chords-1)
                angle = azimuth+(1-t)*leading+t*trailing
                thickness = .0025+.005*math.sin(math.pi*t) if underside else 0
                z = height+pitch*(.5-t)*2+camber*math.sin(math.pi*t)-thickness
                vertices.append((radius*math.cos(angle),radius*math.sin(angle),z))
    n = chords*len(sections)
    surface = [(j*chords+i,(j+1)*chords+i,(j+1)*chords+i+1,j*chords+i+1)
               for j in range(len(sections)-1) for i in range(chords-1)]
    faces = surface+[tuple(v+n for v in reversed(quad)) for quad in surface]
    edge = [*range(chords),*[j*chords+chords-1 for j in range(1,len(sections))],
            *range(n-2,n-chords-1,-1),*[j*chords for j in range(len(sections)-2,0,-1)]]
    faces.extend((q,p,p+n,q+n) for p,q in zip(edge,edge[1:]+edge[:1]))
    foil = mesh("Cambered axial aluminium fan blade",parent,vertices,faces,silver)
    for polygon in foil.data.polygons[:2*len(surface)]:
        polygon.use_smooth = True


for i in range(6):
    a = math.tau*i/6
    fan_blade(fan_set,a)
    x,y = .104*math.cos(a),.104*math.sin(a)
    shaft("Fan hub fastener",fan_set,(x,y,-.042),(x,y,-.032),.009,fold,6)
for r in (.109,.174,.241,.311,.384,.458,.532,.610,.683,.751):
    level = .159-.073*(r/.751)**2
    ring("Concentric wire of raised fan guard",fan_set,
         [(r+.004,level-.002),(r+.004,level+.003),(r-.004,level+.003),
          (r-.004,level-.002),(r+.004,level-.002)],guard,72)
for i in range(12):
    a = math.tau*i/12
    points = [(r*math.cos(a),r*math.sin(a),.159-.073*(r/.751)**2) for r in (.14,.31,.46,.61,.77)]
    sweep("Domed radial guard wire",fan_set,points,.0045,guard,8)
shaft("Centre guard badge",fan_set,(0,0,.148),(0,0,.163),.146,guard,36)

upper = node("UPPER_SPRAY_MODULE",root,(.790,0,ROOF-.048))
box("Recessed spray module tray",upper,(0,0,-.079),(.852,1.43,.037),basin_coat,.006)
for x in (-.426,.427):
    box("Spray module side return",upper,(x,0,.018),(.049,1.66,.099),fold,.007)
for y in (-.767,.767):
    box("Spray header bridge",upper,(0,y,.012),(.906,.094,.097),zinc,.006)
for i in range(5):
    y = -.565+i*.2825
    shaft("Water distribution branch",upper,(-.392,y,.003),(.388,y,.003),.034,pvc,20)
    for x in (-.328,.318):
        tube("Branch socket",upper,(x-.018,y,.003),(x+.018,y,.003),.046,.032,fold,20)
for x in (-.393,.390):
    box("Capped distribution manifold",upper,(x,0,.002),(.098,1.397,.108),pvc,.016)
box("Spray feed box",upper,(-.457,-.741,.003),(.317,.269,.198),zinc,.008)

def port(name,x,z,role):
    attachment = node(name,root,(x,FRONT-.003,z),port_role=role,nominal="4 in",face="+Z")
    tube("Welded casing collar",attachment,(0,.022,0),(0,-.016,0),.081,.053,fold)
    tube("Hollow weld-end coil stub",attachment,(0,.027,0),(0,-.126,0),.0572,.0523,steel,48)
    bevel = ring("Machined bevel at open pipe end",attachment,
                  [(.0572,0),(.0544,.005),(.0523,.005),(.0523,0),(.0572,0)],steel,48)
    bevel.location.y = -.125
    bevel.rotation_euler.x = math.pi/2
    shaft("Recessed dark bore termination",attachment,(0,.018,0),(0,.023,0),.0520,recess_pipe,30)


recess_pipe = finish("Recessed pipe interior", "20282a", .89, .13)
port("PROCESS_OUTLET",.752,3.331,"process fluid out")
port("PROCESS_INLET",.752,2.250,"process fluid in")

pump = node("EXTERNAL_SPRAY_PUMP",root,service="basin to spray distribution")
PUMP_Y = FRONT-PROJECTION+.146
PUMP_Z = .166
box("Pump and motor foot plate",pump,(.294,PUMP_Y,.041),(.561,.239,.042),fold,.005)
for x in (.109,.507):
    box("Pump tray support from basin rail",pump,(x,FRONT-.153,.025),
        (.055,.352,.035),fold,.005)
for x in (.100,.457):
    for y in (PUMP_Y-.074,PUMP_Y+.074):
        box("Folded pump foot",pump,(x,y,.064),(.083,.064,.021),pump_mat,.004)
        shaft("Pump fixing bolt",pump,(x,y,.074),(x,y,.091),.010,steel,6)

volute = ring("Bolted cast volute",pump,[(.095,0),(.132,.017),(.146,.049),
    (.143,.105),(.111,.145),(.073,.162),(0,.162),(0,0),(.095,0)],pump_mat,48)
volute.rotation_euler.y = math.pi/2
volute.location = (.123,PUMP_Y,PUMP_Z)
tube("Suction flange",pump,(.088,PUMP_Y,PUMP_Z),(.129,PUMP_Y,PUMP_Z),.091,.047,fold)
tube("Dark suction gasket",pump,(.084,PUMP_Y,PUMP_Z),(.088,PUMP_Y,PUMP_Z),.084,.048,rubber)
for j in range(6):
    a = math.tau*j/6
    y,z = PUMP_Y+.075*math.cos(a),PUMP_Z+.075*math.sin(a)
    shaft("Suction flange bolt",pump,(.076,y,z),(.131,y,z),.007,steel,6)
shaft("Motor coupling housing",pump,(.266,PUMP_Y,PUMP_Z),(.351,PUMP_Y,PUMP_Z),.082,pump_mat)
shaft("Motor stator casting",pump,(.341,PUMP_Y,PUMP_Z),(.603,PUMP_Y,PUMP_Z),.095,pump_mat,28)
for j in range(22):
    a = math.tau*j/22
    fin = box("Motor cooling fin",pump,(.464,PUMP_Y+.092*math.cos(a),PUMP_Z+.092*math.sin(a)),
              (.199,.029,.008),pump_mat,.002)
    fin.rotation_euler.x = a
shaft("Motor end cover",pump,(.585,PUMP_Y,PUMP_Z),(.629,PUMP_Y,PUMP_Z),.106,pump_mat,28)
box("Sealed motor terminal box",pump,(.438,PUMP_Y+.006,.279),(.132,.122,.059),pump_mat,.008)
box("Motor nameplate",pump,(.436,PUMP_Y-.109,.166),(.109,.004,.048),fold,.002)

suction = node("BASIN_SUCTION",pump)
sweep("Basin suction pipe",suction,bends([(-.522,FRONT+.013,PUMP_Z),
      (-.522,PUMP_Y,PUMP_Z),(.087,PUMP_Y,PUMP_Z)],.104),.055,pvc)
tube("Pan suction flanged boss",suction,(-.522,FRONT+.020,PUMP_Z),(-.522,FRONT-.042,PUMP_Z),
     .086,.051,fold)
for j in range(6):
    a = math.tau*j/6
    x,z = -.522+.069*math.cos(a),PUMP_Z+.069*math.sin(a)
    shaft("Basin flange fastener",suction,(x,FRONT-.043,z),(x,FRONT-.054,z),.006,steel,6)

riser = node("EXTERNAL_SPRAY_RISER",root,service="pump discharge to upper feed box")
shaft("Tangential pump discharge neck",riser,(SPRAY_X,PUMP_Y,.235),(SPRAY_X,PUMP_Y,.359),.062,pump_mat)
for level,thickness,radius,material in ((.311,.020,.081,fold),(.334,.008,.076,rubber),(.343,.023,.081,fold)):
    tube("Discharge union and seal",riser,(SPRAY_X,PUMP_Y,level),(SPRAY_X,PUMP_Y,level+thickness),
         radius,.051,material)
path = [(SPRAY_X,PUMP_Y,.342),(SPRAY_X,PUMP_Y,.696),(SPRAY_X,FRONT-.103,.954),
        (SPRAY_X,FRONT-.103,ROOF-.165),(SPRAY_X,FRONT+.137,ROOF-.165)]
sweep("Continuous off-white spray riser and high feed elbow",riser,bends(path,.097),.056,pvc)
for z in (1.079,2.004,3.364):
    collar_y = FRONT-.103
    tube("Split riser coupling",riser,(SPRAY_X,collar_y,z-.024),(SPRAY_X,collar_y,z+.024),
         .071,.052,fold,26)
    tube("Black coupling seat",riser,(SPRAY_X,collar_y,z-.005),(SPRAY_X,collar_y,z+.005),
         .072,.051,rubber,26)
    box("Coupling ear",riser,(SPRAY_X+.069,collar_y,z),(.038,.031,.044),fold,.004)
    shaft("Coupling screw",riser,(SPRAY_X+.083,collar_y-.019,z),
          (SPRAY_X+.083,collar_y+.019,z),.007,steel,6)
for z in (1.269,2.262):
    box("Riser hanger welded to casing frame",riser,(SPRAY_X,FRONT-.028,z),
        (.144,.093,.061),fold,.005)
    tube("Riser hanger rubber liner",riser,(SPRAY_X,FRONT-.103,z-.019),
         (SPRAY_X,FRONT-.103,z+.019),.063,.055,rubber,28)
box("Upper pipe weather collar",riser,(SPRAY_X,FRONT+.013,ROOF-.165),
    (.176,.085,.166),fold,.008)

services = node("BASIN_UTILITY_CONNECTIONS",root,face="+Z")
for name,x,z,r,skins in (
    ("MPT make-up",-.874,.313,.025,(front_lower_panel,)),
    ("FPT overflow",-.726,.253,.047,(front_pan_sill,front_lower_panel)),
    ("FPT drain",-1.102,.079,.033,(front_pan_sill,)),
):
    fitting = node(name,services,(x,FRONT,z))
    bore = r-.006
    cutter = shaft("Temporary basin bore",fitting,(0,-.075,0),(0,.102,0),bore,fold,32)
    for skin in skins:
        difference = skin.modifiers.new("Basin service bore","BOOLEAN")
        difference.operation,difference.solver,difference.object = "DIFFERENCE","EXACT",cutter
        bpy.context.view_layer.objects.active = skin
        bpy.ops.object.modifier_apply(modifier=difference.name)
    bpy.data.objects.remove(cutter,do_unlink=True)
    tube("Welded support collar",fitting,(0,.048,0),(0,-.019,0),r+.012,bore,fold,32)
    tube("Recessed service coupling mouth",fitting,(0,-.018,0),(0,-.056,0),
         r,bore,bronze if name.startswith("MPT") else steel,32)
    shaft("Dark interior beyond service socket",fitting,(0,.055,0),(0,.060,0),bore,fill_mat,32)

# Small raised cabinet and nameplate details on the photographed connection face.
badge = node("MANUFACTURER_BADGE",shell,(.949,FRONT+.022,2.916))
shaft("Round enamel badge",badge,(0,0,0),(0,-.010,0),.135,gloss,60)
tube("Badge enamel rim",badge,(0,-.010,0),(0,-.012,0),.124,.119,badge_white,60)
lettering = bpy.data.curves.new("BAC lettering","FONT")
lettering.body,lettering.align_x,lettering.align_y,lettering.size = "BAC","CENTER","CENTER",.110
lettering.materials.append(badge_white)
badge_text = bpy.data.objects.new("BAC badge lettering",lettering)
scene.collection.objects.link(badge_text)
badge_text.parent = badge
badge_text.location.y = -.013
badge_text.rotation_euler = (math.pi/2,.18,0)
for x in (-1.162,1.141):
    for z in (.427,SPLIT+.073,ROOF-.077):
        shaft("External casing bolt",shell,(x,FRONT+.003,z),(x,FRONT-.010,z),.0075,fold,6)

bpy.context.view_layer.update()
depsgraph = bpy.context.evaluated_depsgraph_get()
points = [part.matrix_world @ vert.co for obj in scene.objects if obj.type=="MESH"
          for part in [obj.evaluated_get(depsgraph)] for vert in part.data.vertices]
bounds = [(min(p[i] for p in points),max(p[i] for p in points)) for i in range(3)]
expected = ((-X,X),(-Y-PROJECTION,Y),(0,HEIGHT))
assert all(abs(a-b)<1e-5 for actual,target in zip(bounds,expected) for a,b in zip(actual,target)), bounds
print("FXV exterior bounds in metres:",bounds)

if "--blend" in sys.argv:
    bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE/"bac-fxv-0806.blend"),compress=True)

# Bake metallic edges and group meshes for draw-call cost while keeping useful placement nodes.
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
bpy.ops.export_scene.gltf(filepath=str(SOURCE/"bac-fxv-0806.glb"),export_format="GLB",
                          export_yup=True,export_extras=True,export_animations=False,
                          export_cameras=False,export_lights=False)

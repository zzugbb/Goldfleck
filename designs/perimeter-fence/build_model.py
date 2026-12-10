"""Build independent Nylofor 3D and Robusta reference GLBs in metres."""

import json
import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

SOURCE = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(SOURCE.parent / "campus-section"))
from campus_surfaces import grain, project_uv

D = json.loads((SOURCE / "dimensions.json").read_text())
P, G = D["panel"], D["gate"]
PITCH = P["pitch"]
TOP = 1.775
CLAMPS = (.305, .905, 1.505)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = "METRIC"


def finish(name, rgb, roughness, metal, seed=None):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    rgb_values = [int(rgb[i:i+2], 16)/255 for i in (0,2,4)]
    linear = [v/12.92 if v <= .04045 else ((v+.055)/1.055)**2.4 for v in rgb_values]
    mat.diffuse_color = (*linear,1)
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*linear,1)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metal
    if seed is not None:
        grain(mat,rgb,seed=seed,mottling=.018,granules=.031)
    return mat


coat = finish("Moss green polyester over galvanized steel","30483b",.51,.24,181)
wire_mat = finish("Moss green coated steel wire","375043",.46,.22)
steel = finish("Hot-dip galvanized hinge and fasteners","a2aaa4",.48,.74)
zinc = finish("Satin stainless striker","a9aea8",.37,.77)
dark = finish("Black polyamide caps and lock trim","292e29",.68,.06,492)


def node(name, parent=None, pos=(0,0,0), **extras):
    item = bpy.data.objects.new(name,None)
    scene.collection.objects.link(item)
    item.parent, item.location = parent,pos
    for key,value in extras.items():
        item[key] = value
    return item


def mesh(name, parent, verts, faces, material, edge=0):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts,[],faces)
    data.update()
    data.materials.append(material)
    if material in (coat,dark):
        project_uv(data,{0:.34})
    item = bpy.data.objects.new(name,data)
    scene.collection.objects.link(item)
    item.parent = parent
    if edge:
        bevel = item.modifiers.new("Soft edges","BEVEL")
        bevel.width, bevel.segments, bevel.harden_normals = edge,3,True
        item.modifiers.new("Weighted corner normals","WEIGHTED_NORMAL").keep_sharp = True
    return item


def box(name,parent,pos,size,mat,edge=0):
    x,y,z = (v/2 for v in size)
    verts = [(-x,-y,-z),(x,-y,-z),(x,y,-z),(-x,y,-z),
             (-x,-y,z),(x,-y,z),(x,y,z),(-x,y,z)]
    faces = [(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]
    item = mesh(name,parent,verts,faces,mat,edge)
    item.location = pos
    return item


def append_tube(verts, faces, path, radius, sides):
    path = [Vector(point) for point in path]
    offset = len(verts)
    for i, point in enumerate(path):
        axis = path[min(len(path)-1,i+1)]-path[max(0,i-1)]
        rot = axis.to_track_quat("Z","Y")
        for j in range(sides):
            a = math.tau*j/sides
            verts.append(point+rot @ Vector((radius*math.cos(a),radius*math.sin(a),0)))
    faces.append(tuple(offset+i for i in reversed(range(sides))))
    for i in range(len(path)-1):
        a,b = offset+i*sides,offset+(i+1)*sides
        faces.extend((a+j,a+(j+1)%sides,b+(j+1)%sides,b+j) for j in range(sides))
    end = offset+(len(path)-1)*sides
    faces.append(tuple(end+i for i in range(sides)))


def pipe(name,parent,path,radius,mat,sides=16):
    verts,faces = [],[]
    append_tube(verts,faces,path,radius,sides)
    item = mesh(name,parent,verts,faces,mat)
    for face in item.data.polygons[1:-1]:
        face.use_smooth = True
    return item


def bolt(parent,pos,direction,r=.006,length=.008):
    end = Vector(pos)+length*Vector(direction)
    return pipe("Hex fastener",parent,[pos,end],r,steel,6)


def round_fold(shape,width=.011):
    points = [Vector(p) for p in shape]
    result = [points[0]]
    for i in range(1,len(points)-1):
        current = points[i]
        before,after = points[i-1]-current,points[i+1]-current
        inset = min(width,before.length*.33,after.length*.33)
        a,b = current+before.normalized()*inset,current+after.normalized()*inset
        result.extend((1-t)**2*a+2*t*(1-t)*current+t*t*b for t in (0,.25,.5,.75,1))
    return [*result,points[-1]]


def welded_panel(parent,name,span,height,bottom,face=0,diameter=.005,overhang=True):
    panel = node(name,parent,panel_width_mm=round(span*1000),wire_diameter_mm=diameter*1000)
    radius = diameter/2
    if overhang:
        # Nylofor 3D+ TDS-04-129, figure 2: four 200 mm bays below the
        # middle fold, three above, and 100 mm across each of the three folds.
        folds = ((radius,.050,.100),(.900,.950,1.000),(1.600,1.650,1.700))
        flats = (.300,.500,.700,1.200,1.400)
    else:
        # The gate uses its own cut infill to fit the welded mitred frame.
        folds = ((radius,.052,.102),(.902,.952,1.002),(height-.106,height-.056,height-.006))
        flats = (.302,.502,.702,1.202,1.402)
    tips = [(0,face,bottom),(0,face,bottom+height)]
    path = [tips[0]]
    for low,crown,high in folds:
        path.extend(((0,face,bottom+low),(0,face+.040,bottom+crown),(0,face,bottom+high)))
    path.append(tips[1])
    path = round_fold(path)
    v,f = [],[]
    bars = round((span-diameter)/.05)
    for j in range(bars+1):
        x = radius+(span-2*radius)*j/bars
        append_tube(v,f,[(x,p.y,p.z) for p in path],radius,8)
    rows = sorted([*flats,*(level for fold in folds for level in fold)])
    for level in rows:
        row_height = bottom+level
        start,end = next((a,b) for a,b in zip(path,path[1:]) if a.z<=row_height<=b.z+1e-7)
        wire_y = start.y+(end.y-start.y)*(row_height-start.z)/(end.z-start.z)
        y = wire_y+diameter*.88
        append_tube(v,f,[(0,y,bottom+level),(span,y,bottom+level)],radius,10)
    body = mesh("Round welded wires and three V folds",panel,v,f,wire_mat)
    for face in body.data.polygons:
        if len(face.vertices)==4:
            face.use_smooth = True
    return panel


# 70 mm front-to-back and 44 mm across the panel line. Curved flanges give the
# clips their side recesses. The holes are punched into both inner webs.
H_PROFILE = [
    (-.022,-.032),(-.014,-.035),(.014,-.035),(.022,-.032),
    (.021,-.027),(.010,-.026),(.007,-.023),(.007,.023),(.010,.026),(.021,.027),
    (.022,.032),(.014,.035),(-.014,.035),(-.022,.032),(-.021,.027),(-.010,.026),
    (-.007,.023),(-.007,-.023),(-.010,-.026),(-.021,-.027),
]


def upright(name,parent,outline,bottom,top,mat):
    n = len(outline)
    verts = [(x,y,z) for z in (bottom,top) for x,y in outline]
    faces = [tuple(reversed(range(n))),tuple(range(n,n*2))]
    faces.extend((i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n))
    return mesh(name,parent,verts,faces,mat)


def punched_slots(body,parent):
    # Cut the small clip sockets through the web before the cap goes on.
    cutters = []
    for level in (.105,.305,.505,.705,.905,1.105,1.305,1.505,1.705):
        cutters.append(box("Temporary slot",parent,(0,0,level),(.03,.010,.027),steel,.002))
    bpy.ops.object.select_all(action="DESELECT")
    for item in cutters:
        item.select_set(True)
    bpy.context.view_layer.objects.active = cutters[0]
    bpy.ops.object.convert(target="MESH")
    bpy.ops.object.join()
    hole = bpy.context.view_layer.objects.active
    bpy.context.view_layer.objects.active = body
    boolean = body.modifiers.new("Punched clip slots","BOOLEAN")
    boolean.object,boolean.operation,boolean.solver = hole,"DIFFERENCE","EXACT"
    bpy.ops.object.modifier_apply(modifier=boolean.name)
    bpy.data.objects.remove(hole,do_unlink=True)
    if body.data.uv_layers:
        body.data.uv_layers.remove(body.data.uv_layers.active)
    project_uv(body.data,{0:.34})


def post(parent,name,pos,angle=0):
    item = node(name,parent,pos,section_mm=[70,44],fixing="baseplate")
    item.rotation_euler.z = angle
    body = upright("Roll formed Bekafix post",item,H_PROFILE,.010,TOP-.012,coat)
    punched_slots(body,item)
    cap = upright("Moulded profile cap",item,[(x*1.07,y*1.04) for x,y in H_PROFILE],
                  TOP-.018,TOP,dark)
    edge = cap.modifiers.new("Rounded cap edge","BEVEL")
    edge.width,edge.segments = .0015,3
    box("Welded footplate",item,(0,0,.006),(.130,.142,.012),coat,.003)
    for x in (-.044,.044):
        for y in (-.052,.052):
            pipe("Anchor washer",item,[(x,y,.012),(x,y,.015)],.011,steel)
            bolt(item,(x,y,.015),(0,0,1),.008,.008)
    return item


def clip_at(parent,position,angle):
    clip = node("Type 1 coated steel clip",parent,position)
    clip.rotation_euler.z = angle
    # Thin folded plate across the panel end wire with twin formed catches.
    box("Stamped clamp saddle",clip,(.015,-.009,0),(.044,.005,.039),coat,.002)
    for h in (-.013,.013):
        box("Bent retaining ear",clip,(.021,.001,h),(.021,.019,.006),coat,.0018)
        box("Returned claw",clip,(.012,.010,h),(.006,.005,.009),coat,.0015)
    pipe("Retaining washer",clip,[(.002,-.010,0),(.002,-.014,0)],.007,steel)
    bolt(clip,(.002,-.014,0),(0,-1,0),.0047,.004)


def clips(parent,x,y,angle):
    local = node("Panel fixing set",parent,(x,y,0))
    for z in CLAMPS:
        clip_at(local,(0,0,z),angle)


straight = node("NYLOFOR_STRAIGHT",unit="m",post_pitch_mm=2520,ground="top of slab")
post(straight,"POST_START",(0,0,0))
post(straight,"POST_END",(PITCH,0,0))
section = welded_panel(straight,"STRAIGHT_PANEL",P["width"],P["height"],.045)
section.location.x = .010
clips(section,-.010,0,0)
clips(section,PITCH-.010,0,math.pi)

corner = node("NYLOFOR_RIGHT_CORNER",unit="m",corner_angle=90,ground="top of slab")
post(corner,"POST_CORNER",(0,0,0),math.pi/4)
post(corner,"POST_ARM_X",(-PITCH,0,0))
post(corner,"POST_ARM_Z",(0,-PITCH,0),-math.pi/2)
for name,angle in (("PANEL_ARM_X",math.pi),("PANEL_ARM_Z",-math.pi/2)):
    arm = node(name,corner)
    arm.rotation_euler.z = angle
    panel = welded_panel(arm,"CORNER_ARM_MESH",P["width"],P["height"],.045)
    panel.location.x = .014
    clips(arm,0,0,0)
    clips(arm,PITCH,0,math.pi)


gate = node("ROBUSTA_SINGLE_GATE",unit="m",free_passage_mm=985,post_centres_mm=1065,
            maximum_opening_deg=180,ground="finished ground")
for name,x in (("HINGE_POST",0),("LATCH_POST",G["postCenters"])):
    item = node(name,gate,(x,0,0))
    post_size = G["postSize"]
    box("80 mm square embedded gate post",item,(0,0,(G["groundGap"]+G["wingHeight"]-.008)/2),
        (post_size,post_size,G["groundGap"]+G["wingHeight"]-.008),coat,.003)
    box("Press fit post cap",item,(0,0,G["groundGap"]+G["wingHeight"]-.006),
        (.080,.080,.012),dark,.003)

px,pz = G["hingeX"],G["hingeZ"]
leaf = node("GATE_HINGE_PIVOT",gate,(px,-pz,0),opening_axis="Y in glTF",positive_swing="+Z")
frame = node("WELDED_GATE_FRAME",leaf,(G["wingStart"]-px,pz,G["groundGap"]))
w,h,depth = G["wingWidth"],G["wingHeight"],G["leafDepth"]
miter = .060
# Mitred frame members have diagonal end seams instead of overlapping tubes.
for label,outline in (
    ("Bottom",[(0,0),(w,0),(w-miter,miter),(miter,miter)]),
    ("Right",[(w,0),(w,h),(w-miter,h-miter),(w-miter,miter)]),
    ("Top",[(w,h),(0,h),(miter,h-miter),(w-miter,h-miter)]),
    ("Left",[(0,h),(0,0),(miter,miter),(miter,h-miter)]),
):
    verts = [(x,y,z) for y in (-depth/2,depth/2) for x,z in outline]
    mesh(label+" mitred tube",frame,verts,[(0,1,2,3),(7,6,5,4),(1,0,4,5),(2,1,5,6),(3,2,6,7),(0,3,7,4)],coat,.0016)
infill = welded_panel(frame,"WELDED_GATE_INFILL",w-.10,h-.064,.032,depth/2+.002,.0045,False)
infill.location.x = .05

for label,height in (("LOWER",.215),("UPPER",1.610)):
    fixed = node(f"FIXED_HINGE_{label}",gate,(0,-pz,height))
    box("Galvanized backing plate",fixed,(.041,.017,0),(.009,.057,.081),steel,.004)
    for z in (-.030,.030):
        bolt(fixed,(.046,.010,z),(1,0,0),.006)
    box("Pressed clevis top lug",fixed,(px-.006,0,.019),(.048,.036,.007),steel,.003)
    box("Pressed clevis bottom lug",fixed,(px-.006,0,-.019),(.048,.036,.007),steel,.003)
    pipe("Vertical pivot pin",fixed,[(px,0,-.025),(px,0,.024)],.008,zinc)
    bolt(fixed,(px,0,.024),(0,0,1),.011,.005)
    moving = node("Adjustable eye and M16 spindle",leaf,(0,0,height))
    pipe("Rounded hinge eye",moving,[(0,0,-.014),(0,0,.014)],.017,steel)
    pipe("Threaded hinge shank",moving,[(.012,0,0),(.047,0,0)],.008,steel)
    bolt(moving,(.026,0,0),(1,0,0),.012,.013)
    box("Welded wing-side hinge plate",moving,(.047,.018,0),(.046,.034,.057),coat,.003)
    for side in (-1,1):
        bolt(moving,(.052,.001,side*.018),(0,-1,0),.005)

lock = node("GATE_LOCK_AND_HANDLE",frame,(w-.073,0,.947))
box("Pressed lock housing",lock,(.010,0,0),(.086,.053,.144),coat,.005)
box("Stainless latch front",lock,(.071,0,0),(.007,.033,.106),steel,.002)
box("Bevelled latch bolt",lock,(.080,0,.020),(.020,.020,.021),zinc,.004)
for side in (-1,1):
    pipe("Handle rose",lock,[(.001,side*.027,.027),(.001,side*.033,.027)],.018,dark)
    pipe("Coated lever with return",lock,round_fold([(.001,side*.031,.027),(.001,side*.066,.027),
                                                     (-.100,side*.066,.027),(-.106,side*.057,.027)],.012),
         .009,steel)
    pipe("Cylinder rim",lock,[(.001,side*.027,-.025),(.001,side*.035,-.025)],.010,zinc)
    box("Cylinder key slot",lock,(.001,side*.0355,-.025),(.0017,.002,.007),dark,.0004)

catch = node("ADJUSTABLE_SLAM_PLATE",gate,(G["postCenters"]-G["postSize"]/2,0,.997))
box("Receiver mounting carrier",catch,(-.002,0,0),(.010,.048,.164),dark,.004)
for z in (-.061,.061):
    box("Stainless receiver end bridge",catch,(-.010,0,z),(.015,.050,.029),zinc,.003)
    bolt(catch,(-.017,-.012,z),(-1,0,0),.0045)
for side in (-1,1):
    box("Receiver side lip",catch,(-.013,side*.019,0),(.018,.008,.100),zinc,.002)
box("Adjustable rubber stop",catch,(-.022,.021,0),(.016,.010,.079),dark,.003)


def children(root):
    return [root,*root.children_recursive]


def bake(root):
    bpy.ops.object.select_all(action="DESELECT")
    meshes = [item for item in children(root) if item.type=="MESH"]
    for item in meshes:
        item.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    bpy.ops.object.convert(target="MESH")
    bpy.ops.object.select_all(action="DESELECT")
    for parent in [item for item in children(root) if item.type=="EMPTY"]:
        pieces = sorted((item for item in parent.children if item.type=="MESH"),key=lambda item:item.name)
        if len(pieces)<2:
            continue
        for item in pieces:
            item.select_set(True)
        bpy.context.view_layer.objects.active = pieces[0]
        bpy.ops.object.join()
        pieces[0].name = parent.name+"_GEOMETRY"
        pieces[0].select_set(False)


for model,file in ((straight,"nylofor-straight"),(corner,"nylofor-corner"),(gate,"robusta-gate")):
    bake(model)
    bpy.ops.object.select_all(action="DESELECT")
    for item in children(model):
        item.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(SOURCE/(file+".glb")),export_format="GLB",
                             use_selection=True,export_yup=True,export_extras=True,
                             export_animations=False,export_cameras=False,export_lights=False)

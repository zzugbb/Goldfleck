"""Build two stand-alone S200K reference drain assemblies. Blender Z is up."""
import json
import math
import sys
from pathlib import Path

import bpy

HERE = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(HERE.parent / "campus-section"))
from campus_surfaces import grain, project_uv

D = json.loads((HERE / "dimensions.json").read_text())
C, G, O = D["channel"], D["grate"], D["outlet"]
textured = set()


def finish(name, color, roughness, metal=0, seed=None):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    node = material.node_tree.nodes["Principled BSDF"]
    channels = [int(color[i:i+2], 16)/255 for i in (0, 2, 4)]
    rgba = (*(v/12.92 if v <= .04045 else ((v+.055)/1.055)**2.4 for v in channels), 1)
    material.diffuse_color = node.inputs["Base Color"].default_value = rgba
    node.inputs["Roughness"].default_value = roughness
    node.inputs["Metallic"].default_value = metal
    if seed is not None:
        grain(material, color, seed=seed, mottling=.048, granules=.089)
        textured.add(material)
    return material


def node(name, parent=None, at=(0,0,0), **extras):
    obj = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(obj)
    obj.parent, obj.location = parent, at
    for key, value in extras.items():
        obj[key] = value
    return obj


def finish_edges(obj, edge=.001, segments=3):
    bevel = obj.modifiers.new("Casting edge radius", "BEVEL")
    bevel.width, bevel.segments, bevel.harden_normals = edge, segments, True
    obj.modifiers.new("Weighted corner normals", "WEIGHTED_NORMAL").keep_sharp = True
    return obj


def mesh(name, parent, verts, faces, material=None, edge=0):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    data.update()
    obj = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(obj)
    obj.parent = parent
    if material:
        data.materials.append(material)
        if material in textured:
            project_uv(data, {0:.16})
    if edge:
        finish_edges(obj, edge)
    return obj


def prism_buffers(outline, start, end, along_x=False):
    """CCW outline in local YZ for along X, or XY for along Z."""
    outline = list(outline)
    if sum(a[0]*b[1]-b[0]*a[1] for a,b in zip(outline,outline[1:]+outline[:1])) < 0:
        outline.reverse()
    n = len(outline)
    verts = [(w,u,v) if along_x else (u,v,w) for w in (start,end) for u,v in outline]
    faces = [tuple(reversed(range(n))),tuple(range(n,2*n))]
    faces += [(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
    return verts,faces


def profile(name,parent,outline,left,right,material,edge=0):
    return mesh(name,parent,*prism_buffers(outline,left,right,True),material,edge)


def box(name,parent,at,size,material,edge=0):
    x,y,z = (v/2 for v in size)
    obj = mesh(name,parent,*prism_buffers([(-x,-y),(x,-y),(x,y),(-x,y)],-z,z),material,edge)
    obj.location = at
    return obj


def subtract(obj,cutter):
    modifier = obj.modifiers.new("Through openings", "BOOLEAN")
    modifier.operation,modifier.object = "DIFFERENCE",cutter
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    bpy.data.objects.remove(cutter,do_unlink=True)


def capsule(x,y,length,width):
    rotate = length < width
    span,diameter = sorted((length,width),reverse=True)
    radius = diameter/2
    offset = (span-diameter)/2
    coords = []
    for direction, start in ((1,-math.pi/2),(-1,math.pi/2)):
        for step in range(9):
            theta = start+math.pi*step/8
            u,v = direction*offset+radius*math.cos(theta),radius*math.sin(theta)
            coords.append((x+v,y+u) if rotate else (x+u,y+v))
    return coords


def channel(parent, concrete, iron, abs_plastic, pvc):
    shell = node("CHANNEL_BODY",parent,clear_width_m=C["opening"],invert_depth_m=C["invert"])
    w,t,depth = C["width"]/2,C["opening"]/2,C["depth"]
    outline = [
        (-.129,-.038),(-.129,-.057),(-.121,-.061),(-.121,-.075),(-w,-.081),
        (-.128,-.130),(-.118,-.137),(-.118,-.161),(-.109,-.187),(-.086,-.215),
        (-.060,-depth),(.060,-depth),(.086,-.215),(.109,-.187),(.118,-.161),
        (.118,-.137),(.128,-.130),(w,-.081),(.121,-.075),(.121,-.061),
        (.129,-.057),(.129,-.038),(.102,-.038),(t,-.052),(t,-.150),(.093,-.169),(.078,-.184),
        (.051,-.196),(.031,-C["invert"]),(-.031,-C["invert"]),
        (-.051,-.196),(-.078,-.184),(-.093,-.169),(-t,-.150),(-t,-.052),(-.102,-.038),
    ]
    profile("Polymer concrete trough with radiused invert and bedding keys",shell,outline,
            -C["length"]/2,C["length"]/2,concrete,.0022)
    frame = node("EDGE_RAILS",parent)
    for side in (-1,1):
        profile("Cast iron edge rail with inset grate seat",frame,
                [(side*y,z) for y,z in [(.100,-.034),(.100,-.025),(.1195,-.025),(.1195,0),
                                        (w,0),(w,-.039),(.112,-.047),(.107,-.038)]],
                -.4995,.4995,iron,.0012)
        for x in (-.375,-.125,.125,.375):
            box("Rail-side locking lug",frame,(x,side*.118,-.019),(.014,.010,.006),iron,.0007)
    end = node("END_STOP",parent)
    cap_outline = [(-.128,-.002),(.128,-.002),(.128,-.093),(.113,-.163),
                   (.091,-.207),(.069,-.223),(-.069,-.223),(-.091,-.207),
                   (-.113,-.163),(-.128,-.093)]
    profile("Trimmed grey ABS closing end cap",end,cap_outline,-.505,-.5,abs_plastic,.0009)
    outlet_y = -C["invert"]+O["bore"]/2
    drain = node("END_OUTLET",parent,(.5,0,outlet_y),pipe_bore_m=O["bore"])
    bore, outer = O["bore"]/2,O["pipeDiameter"]/2
    cap = profile("Trimmed ABS outlet end cap",drain,[(y,z-outlet_y) for y,z in cap_outline],0,.005,abs_plastic)
    hole = profile("Pipe aperture tool",drain,circle(bore),-.004,.009,None)
    subtract(cap,hole)
    finish_edges(cap,.0008)
    # The plain pipe seats against a stop inside the molded bell, with its bore
    # flush with the channel invert. The two exterior lips remain distinct.
    tube("Molded ABS bell with pipe stop",drain,[
        (.004,.067),(.008,.066),(.012,.063),(.035,.063),(.037,.061),
        (.037,outer+.00035),(.021,outer+.00035),(.021,bore),(.005,bore),
    ],abs_plastic)
    tube("Inserted 4-inch PVC pipe",drain,[
        (.0215,outer),(.142,outer),(.144,outer-.001),(.144,bore+.0006),
        (.143,bore),(.0215,bore),
    ],pvc)


def circle(radius, segments=96):
    return [(math.cos(i*math.tau/segments)*radius,math.sin(i*math.tau/segments)*radius) for i in range(segments)]


def tube(name, parent, rings, material):
    sides = 96
    points = [(x,y,z) for x,r in rings for y,z in circle(r,sides)]
    faces = [(k*sides+i,k*sides+(i+1)%sides,((k+1)%len(rings))*sides+(i+1)%sides,((k+1)%len(rings))*sides+i)
             for k in range(len(rings)) for i in range(sides)]
    pipe = mesh(name,parent,points,faces,material)
    for face in pipe.data.polygons:
        a,b = rings[face.index//sides],rings[(face.index//sides+1)%len(rings)]
        face.use_smooth = a[0] != b[0]
    return pipe


def slot_layout(kind):
    spec = D["patterns"][kind]
    if kind == "transverse":
        slots = [(i*.034+.017,0,spec["slotX"],spec["slotZ"]) for i in range(-7,7)]
        for side in (-1,1):
            for i in range(-7,8):
                x = i*.034
                if side < 0 and min(abs(x-.125),abs(x+.125)) < .018:
                    continue
                center,width = (.078,.050) if side < 0 else (.081,.037)
                slots.append((x,side*center,spec["slotX"],width))
    else:
        slots = []
        for x in [(i+.5)*spec["pitchX"] for i in range(-5,5)]:
            for y in [(i+.5)*spec["pitchZ"] for i in range(-5,5)]:
                if y<-.060 and min(abs(x-.125),abs(x+.125))<.020:
                    continue
                slots.append((x,y,spec["slotX"],spec["slotZ"]))
    return slots


def grate(parent,kind,iron,steel):
    slots = slot_layout(kind)
    spec=D["patterns"][kind]
    half_length,half_width = (G["length"]-.001)/2,G["width"]/2
    seat = -G["seatDepth"]
    top = profile("Slotted ductile iron deck with integral bearing shoulders",parent,[
        (-half_width,0),(half_width,0),(half_width,seat),(.099,seat),(.099,-.019),
        (-.099,-.019),(-.099,seat),(-half_width,seat),
    ],-half_length,half_length,iron)
    verts,faces = [],[]
    for x,y,l,w in slots:
        points,polys = prism_buffers(capsule(x,y,l,w),-.031,.010)
        faces.extend(tuple(i+len(verts) for i in face) for face in polys)
        verts.extend(points)
    subtract(top,mesh("Open slot tool",parent,verts,faces))
    for x in (-.125,.125):
        recess = [(x-.012,-.123),(x+.012,-.123),(x+.012,-.081),(x+.008,-.072),
                  (x-.008,-.072),(x-.012,-.081)]
        subtract(top,mesh("PowerLok access pocket tool",parent,*prism_buffers(recess,-.030,.010)))
        subtract(top,box("Rail lug recess tool",parent,(x,.119,-.012),(.022,.017,.038),None))
    finish_edges(top,.00075,2)
    # Deep stiffening ribs lie directly below the webs between adjacent holes.
    rib_xs = [i*.034 for i in range(-7,8)] if kind=="transverse" else [i*.05 for i in range(-4,5)]
    for x in rib_xs:
        outer = .052 if kind == "transverse" else .100
        bottom = outer*.58
        profile("Tapered undergrate casting rib",parent,
                [(-outer,-.015),(outer,-.015),(outer*.88,-.027),(bottom,-spec["depth"]),
                 (-bottom,-spec["depth"]),(-outer*.88,-.027)],x-.0028,x+.0028,iron,.001)
    for x in (-.125,.125):
        box("Boltless lock carrier below the access pocket",parent,(x,-.093,-.028),(.027,.038,.008),iron,.0012)
        profile("PowerLok spring engaging below rail lug",parent,
                [(-.119,-.0255),(-.114,-.024),(-.110,-.025),(-.105,-.018),
                 (-.098,-.016),(-.096,-.018),(-.103,-.020),(-.109,-.029),
                 (-.115,-.028),(-.119,-.0285)],x-.0065,x+.0065,steel,.0006)
        profile("Folded release lever leg",parent,
                [(-.102,-.020),(-.097,-.012),(-.090,-.009),(-.089,-.010),
                 (-.095,-.014),(-.099,-.020)],x-.003,x+.003,steel,.0004)
        release = [(x-.008,-.111),(x-.006,-.092),(x,-.085),(x+.006,-.092),
                   (x+.008,-.111),(x+.0045,-.111),(x+.003,-.094),(x,-.091),
                   (x-.003,-.094),(x-.0045,-.111)]
        mesh("Recessed V-shaped PowerLok release",parent,*prism_buffers(release,-.011,-.006),steel,.00065)
    for x in (-.213,-.170,-.069,-.023,.023,.069,.170,.213):
        if kind=="longitudinal":
            y = .109
        else:
            y = .111
        for side in (-1,1):
            box("Rounded traction lug on casting rim",parent,(x,side*y,0),(.013,.004,.0014),iron,.00065)
    font = bpy.data.curves.new("Cast part number",type="FONT")
    font.body = "S200K  /  " + spec["part"]
    font.size,font.extrude,font.bevel_depth = .009,.00016,.00009
    mark = bpy.data.objects.new("Raised casting identification",font)
    bpy.context.scene.collection.objects.link(mark)
    mark.parent, mark.location = parent,(-.165,.108,.00022)
    bpy.ops.object.select_all(action='DESELECT')
    mark.select_set(True)
    bpy.context.view_layer.objects.active = mark
    bpy.ops.object.convert(target='MESH')
    mark.data.materials.append(iron)
    project_uv(mark.data,{0:.16})


def build(kind):
    textured.clear()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system = "METRIC"
    concrete = finish("Polymer concrete warm fine aggregate","8c8170",.89,0,359)
    iron = finish("Fine sand-cast coated ductile iron","3d3e3b",.64,.44,246)
    stainless = finish("Dark satin spring steel","686d67",.53,.72)
    abs_plastic = finish("Molded grey ABS end cap and bell","3b403d",.64)
    pvc = finish("Extruded grey PVC pipe","555b5a",.58)
    root = node("TRENCH_DRAIN_S200K",pattern=kind,metres=True,top_datum="Y=0",outlet_axis="+X")
    channel(root,concrete,iron,abs_plastic,pvc)
    properties = {"pattern":kind,"part_number":D["patterns"][kind]["part"]}
    first = node("GRATE_01",root,(-.25,0,0),**properties)
    second = node("GRATE_02",root,(.25,0,0),**properties)
    grate(first,kind,iron,stainless)
    # Both half-metre grates use the same meshes, with independent transforms.
    for part in first.children:
        bpy.context.view_layer.objects.active = part
        for modifier in list(part.modifiers):
            bpy.ops.object.modifier_apply(modifier=modifier.name)
        copy = part.copy()
        bpy.context.scene.collection.objects.link(copy)
        copy.parent = second
    bpy.context.scene.world = None
    bpy.ops.export_scene.gltf(filepath=str(HERE/f"drain-{kind}.glb"),export_format="GLB",
                             export_apply=True,export_yup=True,export_extras=True,export_animations=False)


for variant in ("transverse","longitudinal"):
    build(variant)

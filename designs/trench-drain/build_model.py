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


def channel(parent, concrete, iron, stainless, pvc, rubber):
    shell = node("CHANNEL_BODY",parent,clear_width_m=C["opening"],invert_depth_m=C["invert"])
    w,t,depth = C["width"]/2,C["opening"]/2,C["depth"]
    outline = [
        (-w,-.025),(-w,-.057),(-.121,-.061),(-.121,-.075),(-.130,-.081),
        (-.128,-.130),(-.118,-.137),(-.118,-.161),(-.109,-.187),(-.086,-.215),
        (-.060,-depth),(.060,-depth),(.086,-.215),(.109,-.187),(.118,-.161),
        (.118,-.137),(.128,-.130),(.130,-.081),(.121,-.075),(.121,-.061),
        (w,-.057),(w,-.025),(t,-.025),(t,-.150),(.093,-.169),(.078,-.184),
        (.051,-.196),(.031,-C["invert"]),(-.031,-C["invert"]),
        (-.051,-.196),(-.078,-.184),(-.093,-.169),(-t,-.150),(-t,-.025),
    ]
    profile("Polymer concrete trough with radiused invert and bedding keys",shell,outline,
            -C["length"]/2,C["length"]/2,concrete,.0022)
    frame = node("EDGE_RAILS",parent)
    for side in (-1,1):
        profile("Cast iron edge rail with inset grate seat",frame,
                [(side*y,z) for y,z in [(.100,-.034),(.100,-.025),(.1195,-.025),(.1195,0),
                                        (.130,0),(.130,-.039),(.112,-.047),(.107,-.038)]],
                -.5,.5,iron,.0012)
        for x in (-.375,-.125,.125,.375):
            box("Rail-side locking lug",frame,(x,side*.114,-.032),(.038,.029,.012),iron,.0016)
    end = node("END_STOP",parent)
    profile("Closed polymer concrete end cap",end,
            [(-.129,-.026),(.129,-.026),(.126,-.108),(.112,-.180),(.068,-.222),
             (-.068,-.222),(-.112,-.180),(-.126,-.108)],-.510,-.5,concrete,.001)
    outlet_y = -C["invert"]+O["bore"]/2
    drain = node("END_OUTLET",parent,(.5,0,outlet_y),pipe_bore_m=O["bore"])
    cap_outline = [(y,z-outlet_y) for y,z in [(-.128,-.024),(.128,-.024),(.124,-.115),(.109,-.179),
                                             (.080,-.221),(-.080,-.221),(-.109,-.179),(-.124,-.115)]]
    cap = profile("Sealed outlet end plate",drain,cap_outline,0,.022,iron)
    circle = lambda radius:[(math.cos(i*math.tau/72)*radius,math.sin(i*math.tau/72)*radius) for i in range(72)]
    hole = profile("Pipe aperture tool",drain,circle(O["bore"]/2),-.004,.036,None)
    subtract(cap,hole)
    finish_edges(cap,.0014)
    # Pipe, socket and seal share the same through bore and outlet axis.
    rings = [(.014,.067),(.036,.067),(.043,.064),(.053,.064),(.060,O["pipeDiameter"]/2),
             (.132,O["pipeDiameter"]/2),(.142,.056),(.144,.054),(.144,O["bore"]/2),
             (.040,O["bore"]/2),(.014,O["bore"]/2)]
    n = 72
    points = [(x,y,z) for x,r in rings for y,z in circle(r)]
    faces = [(k*n+i,k*n+(i+1)%n,((k+1)%len(rings))*n+(i+1)%n,((k+1)%len(rings))*n+i)
              for k in range(len(rings)) for i in range(n)]
    pipe = mesh("Short 4-inch outlet socket with open bore",drain,points,faces,pvc)
    pipe.data.materials.append(rubber)
    for face in pipe.data.polygons:
        face.use_smooth = True
        if face.index >= 8*n:
            face.material_index = 1
    for x,r,material in [(.019,.068,rubber),(.050,.065,stainless)]:
        outline = circle(r)
        inner = circle(r-.0035)
        verts = [(xx,y,z) for xx,ring in [(x-.002,outline),(x+.002,outline),(x+.002,inner),(x-.002,inner)] for y,z in ring]
        faces = [(k*n+i,k*n+(i+1)%n,((k+1)%4)*n+(i+1)%n,((k+1)%4)*n+i) for k in range(4) for i in range(n)]
        band = mesh("Sealing ring" if material==rubber else "Socket retention band",drain,verts,faces,material)
        for face in band.data.polygons:
            face.use_smooth = True


def slot_layout(kind):
    spec = D["patterns"][kind]
    if kind == "transverse":
        slots = [(i*.034+.017,0,spec["slotX"],spec["slotZ"]) for i in range(-7,7)]
        for side in (-1,1):
            for i in range(-7,8):
                x = i*.034
                if side < 0 and min(abs(x-.125),abs(x+.125)) < .018:
                    continue
                slots.append((x,side*.079,spec["slotX"],.048 if side<0 else .037))
    else:
        slots = []
        for x in [i*.05+.025 for i in range(-5,5)]:
            for y in [i*.020+.010 for i in range(-5,5)]:
                if y<-.060 and min(abs(x-.125),abs(x+.125))<.020:
                    continue
                slots.append((x,y,spec["slotX"],spec["slotZ"]))
    return slots


def grate(parent,kind,iron,steel):
    slots = slot_layout(kind)
    spec=D["patterns"][kind]
    top = box("Slotted ductile iron top",parent,(0,0,-.0095),(G["length"]-.001,G["width"],.019),iron)
    verts,faces = [],[]
    for x,y,l,w in slots:
        points,polys = prism_buffers(capsule(x,y,l,w),-.024,.010)
        faces.extend(tuple(i+len(verts) for i in face) for face in polys)
        verts.extend(points)
    subtract(top,mesh("Open slot tool",parent,verts,faces))
    finish_edges(top,.00075,2)
    for side in (-1,1):
        box("Grate bearing skirt",parent,(0,side*.108,-.022),(.493,.020,.006),iron,.001)
    # Deep stiffening ribs lie directly below the webs between adjacent holes.
    rib_xs = [i*.034 for i in range(-7,8)] if kind=="transverse" else [i*.05 for i in range(-4,5)]
    for x in rib_xs:
        outer = .052 if kind == "transverse" else .100
        bottom = outer*.58
        profile("Tapered undergrate casting rib",parent,
                [(-outer,-.015),(outer,-.015),(outer*.88,-.027),(bottom,-spec["depth"]),
                 (-bottom,-spec["depth"]),(-outer*.88,-.027)],x-.0028,x+.0028,iron,.001)
    for x in (-.125,.125):
        box("Boltless lock body",parent,(x,-.094,-.026),(.029,.035,.022),iron,.0022)
        profile("PowerLok-style curved spring clip",parent,
                [(-.1189,-.029),(-.114,-.023),(-.104,-.027),(-.096,-.038),
                 (-.086,-.040),(-.087,-.044),(-.099,-.043),(-.108,-.033)],
                x-.007,x+.007,steel,.00075)
        tab_outline = [(x-.004,-.109),(x+.004,-.109),(x+.006,-.093),(x,-.084),(x-.006,-.093)]
        mesh("Recessed lock release plate",parent,*prism_buffers(tab_outline,-.004,.0007),steel,.0007)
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
    concrete = finish("Polymer concrete warm fine aggregate","938472",.88,.02,359)
    iron = finish("Fine sand-cast coated ductile iron","4d5353",.58,.47,246)
    stainless = finish("Satin spring and retaining steel","8f9a96",.42,.73)
    pvc = finish("Dark blue grey PVC outlet","3a5153",.46,.04,541)
    rubber = finish("Black EPDM socket gasket","292e2b",.82)
    root = node("TRENCH_DRAIN_S200K",pattern=kind,metres=True,top_datum="Y=0",outlet_axis="+X")
    channel(root,concrete,iron,stainless,pvc,rubber)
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

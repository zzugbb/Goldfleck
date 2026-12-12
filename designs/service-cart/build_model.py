"""Build the original unbranded inspection cart with Blender, then losslessly pack the GLB.

All construction dimensions below are millimetres in Blender XYZ (Z is up).
Overall dimensions and the tray heights come from fetra 4822. The caster envelope
and plate drilling come from the 71614/71624 data sheets. Undisclosed pressings,
tube joints and underside returns are reconstructed from the manufacturer's photos.
"""
from math import cos, pi, radians, sin
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

import bmesh
import numpy as np
import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
MM = .001
bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)


def material(name, srgb, roughness, metallic=0):
    def linear(value):
        c = int(value, 16) / 255
        return c / 12.92 if c <= .04045 else ((c + .055) / 1.055) ** 2.4

    color = tuple(linear(srgb[i:i + 2]) for i in (0, 2, 4)) + (1,)
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = color
    shader.inputs['Metallic'].default_value = metallic
    shader.inputs['Roughness'].default_value = roughness
    mat.diffuse_color = color
    return mat


paint = material('Brilliant blue | powder coat', '315788', .29)
zinc = material('Zinc passivated steel', 'C0C4C6', .30, .91)
stamped = material('Pressed brake steel', 'BDC2C4', .265, .91)
bright = material('Fastener | bright zinc', 'D5D9D9', .25, .85)
tire = material('Graphite grey TPE', '555254', .78)
rim = material('Wheel centre | grey polymer', '848386', .47)
cap = material('Tube end stopper', '282C2E', .60)
seal = material('Bearing seal | oxide red', 'A74B3E', .58)


def group(name, parent=None, at=(0, 0, 0)):
    obj = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(obj)
    obj.parent = parent
    obj.location = Vector(at) * MM
    return obj


def mesh(name, parent, pts, faces, mat, smooth=False):
    data = bpy.data.meshes.new(name)
    data.from_pydata([tuple(c * MM for c in point) for point in pts], [], faces)
    bm = bmesh.new()
    bm.from_mesh(data)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.to_mesh(data)
    bm.free()
    data.materials.append(mat)
    for face in data.polygons:
        face.use_smooth = smooth
    if smooth:
        data.set_sharp_from_angle(angle=radians(42))
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    obj.parent = parent
    return obj


def loft(name, parent, loops, mat, smooth=False, closed=False):
    n = len(loops[0])
    turns = len(loops) if closed else len(loops) - 1
    faces = []
    for turn in range(turns):
        base, nxt = turn * n, (turn + 1) % len(loops) * n
        for i in range(n):
            j = (i + 1) % n
            faces.append((base + i, base + j, nxt + j, nxt + i))
    if not closed:
        faces.extend((tuple(range(n - 1, -1, -1)), tuple(turns * n + i for i in range(n))))
    obj = mesh(name, parent, [point for loop in loops for point in loop], faces, mat, smooth)
    # Large planar end faces must not interpolate the normals of the rim.
    if smooth and not closed:
        for poly in obj.data.polygons:
            if len(poly.vertices) == n and n > 4:
                poly.use_smooth = False
    return obj


def rectangle(w, d, r, segments=6):
    pts = []
    for x, y, a in [(1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)]:
        for i in range(segments + 1):
            ang = radians(a + 90 * i / segments)
            pts.append((x * (w / 2 - r) + r * cos(ang), y * (d / 2 - r) + r * sin(ang)))
    return pts


def plan_loop(center, w, d, r, z):
    return [(center[0] + x, center[1] + y, z) for x, y in rectangle(w, d, r)]


def plate(name, parent, center, w, d, r, z, height, mat, edge=.45):
    seq = [(edge, z), (0, z + edge), (0, z + height - edge), (edge, z + height)]
    loops = [plan_loop(center, w - 2 * e, d - 2 * e, max(.2, r - e), h) for e, h in seq]
    return loft(name, parent, loops, mat, True)


def turn(name, parent, center, profile, mat, axis='Y', n=80, closed=True, smooth=True, phase=0):
    loops = []
    for axial, radius in profile:
        ring = []
        for i in range(n):
            a = phase + 2 * pi * i / n
            u, v = radius * cos(a), radius * sin(a)
            p = {'Y': (u, axial, v), 'Z': (u, v, axial), 'X': (axial, u, v)}[axis]
            ring.append(tuple(x + y for x, y in zip(center, p)))
        loops.append(ring)
    return loft(name, parent, loops, mat, smooth, closed)


def rod(name, parent, start, end, radius, mat, samples=32):
    a, b = Vector(start), Vector(end)
    v = (b - a).normalized()
    helper = Vector((0, 1, 0)) if abs(v.y) < .8 else Vector((1, 0, 0))
    u = v.cross(helper).normalized()
    w = v.cross(u)
    rings = [[center + radius * (u * cos(2*pi*i/samples) + w * sin(2*pi*i/samples))
              for i in range(samples)] for center in (a, b)]
    return loft(name, parent, rings, mat, True)


def difference(obj, cutter):
    bpy.context.view_layer.objects.active = obj
    mod = obj.modifiers.new('Through hole', 'BOOLEAN')
    mod.object = cutter
    mod.operation = 'DIFFERENCE'
    mod.solver = 'EXACT'
    bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.data.objects.remove(cutter, do_unlink=True)


def soften(obj, width=.7):
    bpy.context.view_layer.objects.active = obj
    bevel = obj.modifiers.new('Stamped edge', 'BEVEL')
    bevel.width, bevel.segments = width * MM, 3
    bpy.ops.object.modifier_apply(modifier=bevel.name)
    for p in obj.data.polygons:
        p.use_smooth = True
    obj.data.set_sharp_from_angle(angle=radians(42))
    normal = obj.modifiers.new('Flat faces', 'WEIGHTED_NORMAL')
    bpy.ops.object.modifier_apply(modifier=normal.name)


def sheet(name, parent, shape, y0, y1, mat):
    return loft(name, parent, [[(x, y, z) for x, z in shape] for y in (y0, y1)], mat)


def washer(name, parent, pos, r, hole, depth, axis='Z'):
    side, width = (1 if depth > 0 else -1), abs(depth)
    profile = [(0, hole), (.15, r-.3), (.4, r), (width-.25, r), (width, r-.3), (width, hole)]
    turn(name, parent, pos, [(side*z, radius) for z, radius in profile], bright, axis, 36)


def hex_head(parent, pos, radius, height, axis='Z'):
    turn('Chamfered hex', parent, pos, [(0, .91*radius), (.55, radius),
         (height-.85, radius), (height, radius*.87)], bright, axis, 6, False, False, pi/6)


def combine(parent, name):
    """Join stationary detail while preserving articulated/pickable subgroups."""
    objs = [o for o in parent.children if o.type == 'MESH']
    if not objs:
        return
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    objs[0].name = name


def duplicate(src, name, parent, at):
    dup = src.copy()
    dup.name = name
    bpy.context.collection.objects.link(dup)
    dup.parent, dup.location = parent, Vector(at) * MM
    for child in src.children:
        nested_name = child.name.replace('NEAR', 'FAR') if 'FAR' in name else child.name
        duplicate(child, nested_name, dup, child.location / MM)
    return dup


root = group('SERVICE_CART')
deck_x = -51.5


def clamp_screw_mesh():
    # A full hex socket and its curved head are shared by all eight clamps.
    segments=36
    head=[]
    for axial,r in [(0,5.7),(.8,6.2),(2.1,5.65),(3.4,4),(3.75,3)]:
        head.append([(axial,r*cos(2*pi*i/segments),r*sin(2*pi*i/segments)) for i in range(segments)])
    # Seat at 17 mm from the post axis. Keep the socket floor outside
    # the 18.6 mm collar even at the crown of its curved surface.
    for axial,flat in [(3.75,2.2),(3.35,1.9),(1.7,1.9)]:
        ring=[]
        for i in range(segments):
            a=2*pi*i/segments
            r=flat/cos((a+pi/6) % (pi/3)-pi/6)
            ring.append((axial,r*cos(a),r*sin(a)))
        head.append(ring)
    master=loft('Socket button head',None,head,bright,True)
    data=master.data
    bpy.data.objects.remove(master,do_unlink=True)
    return data


clamp_screw = clamp_screw_mesh()


def tray(name, floor):
    part = group(name, root, (deck_x, 0, floor))
    # The closed pan is a sheet with radiused wall/floor transitions and a hem.
    sections = [(4.2,-1.65),(2.6,-1.35),(1.0,-.2),(.20,1.15),(0,2.6),
                (0,38.35),(.29,39.3), (1.05,39.9),(1.8,40),
                (2.6,39.72),(3.3,39.05),(3.55,38.3),(3.55,34.4),
                (3.25,34.1),(2.0,34.1),(1.65,34.45),(1.65,2.65),
                (1.9,1.55),(2.75,.60),(4.25,0)]
    loops = [plan_loop((0,0),1000-2*d,700-2*d,max(1.5,6-d),z) for d,z in sections]
    pan = loft('Folded oil-tight pan',part,loops,paint,True)
    # The returned lips are relieved where adjacent folds meet. The outside
    # wall and the continuous bottom bend remain intact below the return.
    for sx in (-1, 1):
        for sy in (-1, 1):
            relief = [(sx*(494+(r-t)*.5**.5), sy*(344+(r+t)*.5**.5))
                      for r,t in [(1.7,-.4),(5.15,-.4),(5.15,.4),(1.7,.4)]]
            cutter = loft('Mitre relief', part, [[(x,y,z) for x,y in relief]
                          for z in (34.15,41)], paint)
            difference(pan,cutter)

    # Inverted hat channels support the pan from below. Their open ends show
    # the actual sheet thickness; the clip at each corner laps the tubular leg.
    for y in (-276,276):
        contour = [(-27,-1.6),(-27,-3.5),(-18,-3.5),(-15,-10.95),
                   (15,-10.95),(18,-3.5),(27,-3.5),(27,-1.6),
                   (16.6,-1.6),(13.6,-9.05),(-13.6,-9.05),(-16.6,-1.6)]
        loft('Undertray folded channel',part,
             [[(x,y+dy,z) for dy,z in contour] for x in (-490,490)],paint)
    combine(part,'Pressed tray and underside supports')
    collar_offset = -36 if floor > 500 else 0
    clips = group('Post brackets', part)
    screws = group('Clamp screws', clips)
    for sx in (-1,1):
        for sy in (-1,1):
            # The saddle wraps the foot of the lip, then follows the end post.
            x, y = (516 if sx > 0 else -513.25), sy*331.4
            loop = []
            for r in (18.6,16.25):
                angles = range(-107,108,7) if r>18 else range(103,-108,-7)
                loop += [(x+sx*r*cos(radians(a)),y+r*sin(radians(a))) for a in angles]
            bottom = -5 + collar_offset
            top = 37 + collar_offset
            saddle = loft('Corner post collar',clips,[[(u,v,z) for u,v in loop] for z in (bottom,top)],paint,True)
            if collar_offset and sx == 1:
                cutter = loft('Coped handle opening', clips,
                              [[(u,y+14.9*cos(2*pi*i/64),-34+24.4*sin(2*pi*i/64))
                                for i in range(64)] for u in (x-2,x+26)],paint)
                difference(saddle,cutter)
                # The cope cuts long cylindrical faces. Interpolating its new
                # concave n-gon normals introduces a false crease in the paint.
                normals = []
                for poly in saddle.data.polygons:
                    center = poly.center / MM
                    radial = Vector((center.x-x, center.y-y, 0)).normalized()
                    sign = poly.normal.dot(radial)
                    for j in poly.vertices:
                        pt = saddle.data.vertices[j].co / MM
                        normal = poly.normal
                        if abs(sign) > .86 and abs(poly.normal.z) < .02:
                            normal = Vector((pt.x-x, pt.y-y, 0)).normalized() * (1 if sign>0 else -1)
                        normals.append(normal)
                saddle.data.normals_split_custom_set(normals)
            # A forked foot meets both ends of the saddle around the post.
            toe = plate('Collar welded toe',clips,(x-sx*12.5,y),39,36.8,2,-5,5,paint)
            difference(toe, rod('Clear post through foot',clips,(x,y,-6),(x,y,1),16.25,paint,64))
            pos = (x+sx*17,y,-4.3 if collar_offset else 17)
            screw = bpy.data.objects.new('Post clamp screw', clamp_screw)
            bpy.context.collection.objects.link(screw)
            screw.parent = screws
            screw.location = Vector(pos)*MM
            screw.rotation_euler.z = 0 if sx > 0 else pi
    combine(clips,'Wrapped brackets and socket screws')
    return part


upper = tray('UPPER_TRAY',870)
lower = tray('LOWER_TRAY',248)
# Both pan pressings are identical; retain one mesh in the download.
next(o for o in lower.children if o.type == 'MESH').data = next(o for o in upper.children if o.type == 'MESH').data
frame = group('FRAME',root)
post=group('Upright',frame,(-564.75,-331.4,0))
turn('Post tube',post,(0,0,0),[(246,16),(869,16)],paint,'Z',48,False)
turn('Top tube stopper',post,(0,0,869),[(0,16),(1.2,16),(2.2,15.2),(2.6,12.5)],cap,'Z',48,False)
turn('Bottom tube stopper',post,(0,0,245),[(0,14),(1,16),(3,16)],cap,'Z',40,False)
combine(post,'Painted upright and end plugs')
for x,y in [(-564.75,331.4),(464.5,-331.4),(464.5,331.4)]:
    duplicate(post,'Upright',frame,(x,y,0))

# Planar swept push bar with mandrel bends, joined to each upright.
push = group('PUSH_HANDLE',root,(569.5,0,836))
# The short returns flare vertically and flatten across the tube as they
# approach the post. The end loops sit on its cylindrical surface.
bar_path = [(464.5+x,-331.4) for x in (0,20,30,45,59)]
for i in range(1,19):
    a = -pi/2 + pi*i/36
    bar_path.append((523.5+46*cos(a),-285.4+46*sin(a)))
bar_path.append((569.5,285.4))
for i in range(1,19):
    a = pi*i/36
    bar_path.append((523.5+46*cos(a),285.4+46*sin(a)))
bar_path += [(464.5+x,331.4) for x in (45,30,20,0)]
bar_rings=[]
for i,(x,y) in enumerate(bar_path):
    tangent = (Vector(bar_path[min(i+1,len(bar_path)-1)]) - Vector(bar_path[max(i-1,0)])).normalized()
    if abs(y) >= 331.4 - .0001:
        tangent = Vector((1,0)) if y < 0 else Vector((-1,0))
    if abs(x-569.5) < .0001:
        tangent=Vector((0,1))
    q = min(1, max(0, (x-464.5-12)/42))
    flare = 1-q*q*(3-2*q)
    ring=[]
    for j in range(64):
        a=2*pi*j/64
        across=(16-2.4*flare)*cos(a)
        coped=(16**2-across**2)**.5-.08 if i in (0,len(bar_path)-1) else 0
        ring.append((x-569.5+coped-tangent.y*across, y+tangent.x*across,
                     (16+5.2*flare)*sin(a)))
    bar_rings.append(ring)
loft('Continuous bent tubular push bar',push,bar_rings,paint,True)

# A fillet runs out onto each tube surface. The slight variation of its throat
# sits under the powder coat; the ends of the fillet overlap the parent steel.
def weld_mesh():
    weld_loops=[]
    for i in range(128):
        a=2*pi*i/128
        depth=1+.10*cos(23*a)+.045*cos(11*a+.6)
        wide, high = 13.6, 21.2
        profile=[(-.14,1.99),(.04,1.72),(.28,1.24),(.63,.77),(1.10,.41),
                 (1.65,.16),(2.30,-.05),(1.5,-.19),(-.20,-.13)]
        verts=[]
        for run, rise in profile:
            dy=(wide+rise*depth)*cos(a)
            dz=(high+rise*depth)*sin(a)
            xx=(16**2-dy**2)**.5
            verts.append((464.5-569.5+xx+run*depth, dy,dz))
        weld_loops.append(verts)
    return loft('Cope weld fillet',push,weld_loops,paint,True,True)

fillet = weld_mesh()
fillet.location.y = -331.4*MM
duplicate(fillet,'Cope weld fillet',push,(0,331.4,0))

def rolling_assembly(parent):
    rolling = group('Rolling wheel', parent)
    turn('TPE tyre',rolling,(0,0,0),
         [(-16,87),(-18.8,87.5),(-19.8,89),(-20,93),(-19.3,95.6),
          (-17.2,98),(-13,99.5),(-8,99.9),(0,100),(8,99.9),(13,99.5),
          (17.2,98),(19.3,95.6),(20,93),(19.8,89),(18.8,87.5),(16,87)], tire,n=112)
    turn('Wheel rim lips',rolling,(0,0,0),
         [(-19.4,82),(-19.8,84),(-19.4,87),(-18.1,88),(18.1,88),
          (19.4,87),(19.8,84),(19.4,82),(17.8,81.25),(-17.8,81.25)],rim,n=96)
    turn('Dished polymer web',rolling,(0,0,0),
         [(-13,13),(-11.7,20),(-4,36),(-2.9,68),(-7.8,82.4),
          (7.8,82.4),(2.9,68),(4,36),(11.7,20),(13,13)],rim,n=96)
    for i in range(10):
        a=2*pi*i/10
        for side in (-1,1):
            rings=[]
            # Tapered spoke gussets stiffen the moulded dished centre.
            for r,d,b,h in [(13,3.25,9.5,17.4),(22,2.65,6,17.0),(56,1.85,2.9,15.5),
                            (75,1.75,3.3,16.3),(82.3,2.8,6.75,18)]:
                points=[(-d,b),(d,b),(d,h-.85),(.65*d,h),(-.65*d,h),(-d,h-.85)]
                rings.append([(r*cos(a)-w*sin(a),side*z,r*sin(a)+w*cos(a)) for w,z in points])
            loft('Moulded radial reinforcing web',rolling,rings,rim,True)
    turn('Hub and thread guards',rolling,(0,0,0),
         [(-24.5,6.5),(-24.5,11),(-23.6,13.8),(-21,16.6),(-18.4,20),
          (-16.7,20.5),(-14.5,18),(-12,17),(12,17),(14.5,18),(16.7,20.5),
          (18.4,20),(21,16.6),(23.6,13.8),(24.5,11),(24.5,6.5)],rim,n=64)
    combine(rolling,'TPE tyre, moulded rim and hub')
    return rolling


def hex_nut(name, parent, center, axis, height, radius, bore):
    # Keep the bore circular through the flats, including the lead-in chamfers.
    rings = []
    for depth, outer, inner in [
        (0, None, bore + .45), (0, radius - .9, None),
        (.85, radius, None), (height - .85, radius, None),
        (height, radius - .9, None), (height, None, bore + .45),
        (height - .45, None, bore), (.45, None, bore),
    ]:
        ring = []
        for i in range(24):
            angle = 2*pi*i/24
            r = inner if inner is not None else outer*cos(pi/6)/cos((angle + pi/6) % (pi/3) - pi/6)
            x, y = r*cos(angle), r*sin(angle)
            offset = (x, -depth, y) if axis == '-Y' else (x, y, depth)
            ring.append(tuple(a+b for a,b in zip(center, offset)))
        rings.append(ring)
    loft(name, parent, rings, bright, smooth=True, closed=True)


def axle_hardware(parent):
    # One continuous shoulder bolt from the head to the exposed chamfer.
    turn('Wheel axle',parent,(0,0,0),
         [(-41,5.15),(-40.4,5.75),(-29.85,5.75),(-29.4,6),(29.85,6)],
         zinc,'Y',32,False)
    for side in (-1,1):
        washer('Axle washer',parent,(0,side*28.1,0),12,6.25,1.75*side,'Y')
    hex_head(parent,(0,29.85,0),10.5,7,'Y')
    hex_nut('Axle nut', parent, (0,-29.85,0), '-Y', 8.7, 10.5, 5.92)


def mounting_plate(parent, pivot):
    mount = group('Caster mount',parent,(pivot,0,0))
    # Catalogue: 237 installed height, 135 x 110, 105 x 75/80, 11 dia.
    flange=plate('Pressed mounting plate',mount,(0,0),135,110,9,132.5,4.5,zinc,.55)
    bolt = group('Caster mounting bolt',mount)
    washer('Mounting washer',bolt,(0,0,130.65),9.6,5.4,1.85)
    hex_head(bolt,(0,0,124.55),9.15,6.1)
    for x in (-52.5,52.5):
        for side in (-1,1):
            y = side*38.75
            slot=loft('Slotted through-hole',mount,[plan_loop((x,y),11,13.5,5.46,z)
                      for z in (131,139)],zinc)
            difference(flange,slot)
    # Formed repairable mounting doubler between the caster plate and the tray.
    # The two fore/aft flanges meet the sheet underside, straddling the longitudinal channel.
    for side in (-1,1):
        section=[(side*y,z) for y,z in [(15.8,137),(55,137),(59.5,144.3),
                   (64,144.3),(64,146.35),(58.1,146.35),(53.5,139.1),(15.8,139.1)]]
        saddle = loft('Folded mounting saddle',mount,[[(x,y,z) for y,z in section]
                      for x in (-68.2,68.2)],paint)
        for x in (-52.5,52.5):
            y=side*38.75
            difference(saddle,rod('Bolt clearance',mount,(x,y,136),(x,y,140),5.5,paint,48))
    # The nut is captured above the saddle. The head and the washer remain
    # accessible from below. All sixteen fasteners instance the same mesh.
    turn('Mounting bolt shank',bolt,(0,0,0),[(129.6,4.95),(144.9,4.95),(145.6,4.35)],bright,'Z',32,False)
    hex_nut('Captive nut', bolt, (0,0,139.1), 'Z', 5.4, 9.55, 5.08)
    combine(bolt,'Plate bolt, washer and captive nut')
    bolt.location=Vector((-52.5,-38.75,0))*MM
    for x,y in [(-52.5,38.75),(52.5,-38.75),(52.5,38.75)]:
        duplicate(bolt,'Caster mounting bolt',mount,(x,y,0))
    combine(mount,'Drilled mounting plate and saddle')
    return mount


def press_cheek(obj):
    # Form a shallow shoulder in the sheet, with a flat seat at the axle.
    # Cutting both skins together preserves thickness through the drawing.
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    for normal, offsets in [((1,0,.36),(-29,-17,-7,4,14)),
                            ((0,0,1),(18,42,90,112))]:
        for offset in offsets:
            vert = Vector((offset*MM,0,0)) if normal[0] else Vector((0,0,offset*MM))
            bmesh.ops.bisect_plane(bm,geom=[*bm.verts,*bm.edges,*bm.faces],
                                   dist=.0000001,plane_co=vert,plane_no=Vector(normal))
    for v in bm.verts:
        x, _, z = v.co / MM
        run = x + .36*z
        taper = max(0,min(1,(z-18)/24,(112-z)/22))
        shoulder = max(0,min(1,(run+29)/22,(14-run)/21))
        v.co.y += 2.9*MM*taper*shoulder
    bm.to_mesh(obj.data)
    bm.free()


def fork_cheek(parent, swivel):
    # Align each cheek bore to the wheel axle, with the dished crown sloping
    # towards the swivel race. The two cheeks are separated by the hub.
    if swivel:
        outline=[(-91,104),(-87,111),(-35,115),(-23,111),(-11,103),
                 (37,92),(71,86),(81,83),(82,79),(77,76),
                 (32,79),(25,76),(20,66),(18,12),(15,-4),
                 (8,-12),(-1,-15),(-11,-12),(-17,-6),(-29,11),
                 (-62,56),(-84,85)]
    else:
        outline=[(-44,130),(-38,132.5),(38,132.5),(44,130),(42,116),
                 (25,41),(17,5),(14,-5),(9,-11),(1,-14),(-7,-12),
                 (-14,-6),(-18,5),(-26,41),(-43,119)]
    # Cheek spans 24.8–28.1 mm from the wheel centre.
    fork = sheet('Pressed outer fork cheek',parent,outline,24.8,28.1,zinc)
    if swivel:
        press_cheek(fork)
        difference(fork,rod('Brake pivot bore',parent,(33,20,86),(33,32,86),3.4,zinc,32))
    bore = rod('Axle bore cutter',parent,(0,22,0),(0,32,0),6.3,zinc,40)
    difference(fork,bore)
    soften(fork,1.2)
    if swivel:
        # The shallow central depression is visible on the staked head.
        turn('Brake pivot rivet',parent,(33,28,86),
             [(0,4.9),(.7,5.2),(1.7,4.7),(2.1,3.3),
              (1.8,1.9),(.7,1.3)],bright,'Y',32,False)
    else:
        # A shallow tapered return stiffens each long edge on the fixed pressing.
        for sign in (-1,1):
            path=[(sign*41,25,123),(sign*39.5,22,113),(sign*18.7,22,28),
                  (sign*17,25,20)]
            thick=[(x-sign*3,y,z) for x,y,z in path]
            loft('Folded fork stiffener',parent,[path,thick],zinc)


def add_forks(parent, swivel):
    # Both cheeks come from the same stamping, handed across the wheel.
    outer = group('Fork cheek',parent)
    fork_cheek(outer,swivel)
    combine(outer,'Pressed fork cheek with its hardware')
    other = duplicate(outer,'Opposite fork cheek',parent,(0,0,0))
    other.scale.y = -1


def pressed_pedal(parent):
    # The visible treadle has a free, upturned toe, a stamped raised patch
    # and side flanges. Two coaxial shoulder rivets connect it to the fork.
    part=group('BRAKE_PEDAL_NEAR',parent,(111,0,80))
    # Stamp the shallow relief into the treadle. The closed loops describe
    # both surfaces of a single pressing of essentially uniform thickness.
    sections=[(19,102,0),(29,105,0),(45,104,0),(65,99.7,0),
              (68,99.05,.20),(71,98.4,.8),(73,98,1),
              (102,88.65,1),(104,88,.8),(107,87,.20),(110,86,0),
              (128,80,0),(136,82.5,0)]
    cross=[(-23,0),(-20,0),(-14,0),(-11,.22),(-9,1),
           (9,1),(11,.22),(14,0),(20,0),(23,0)]
    rings=[]
    for x,z,press in sections:
        top = [(x-111,y,z-80+2.0*factor*press) for y,factor in cross]
        rings.append(top + [(u,v,w-2.15) for u,v,w in reversed(top)])
    body=loft('Drawn treadle',part,rings,stamped)
    soften(body,.55)
    for side in (-1,1):
        # Integral ears dip below the top skin to support the pivot at 33,86.
        outline=[(19,101),(29,104),(45,103),(73,97),(104,87),(128,79),
                 (135,81),(135,77.4),(128,75),(107,81.4),(73,90.4),(48,96),
                 (42,93),(39,84),(36.4,80.6),(32,79.7),(28.5,81),(26.5,84.5),
                 (26.2,95),(19,97.5)]
        flange=sheet('Pierced treadle ear',part,[(x-111,z-80) for x,z in outline],
                     side*20.8,side*23,stamped)
        difference(flange,rod('Pedal ear bore',part,(-78,side*19,6),(-78,side*24,6),3.4,stamped,32))
        soften(flange,.65)
        # Independent shoulder rivets stop just inside each ear. A continuous
        # pin at this height would pass through the outer tyre.
        turn('Pivot shoulder rivet',part,(-78,0,6),
             [(side*20.25,3.22),(side*23,3.22),(side*23,4.8),(side*24.8,4.8),
              (side*24.8,3.22),(side*28.5,3.22)],bright,'Y',32,False)
    # Wheel-brake follower is tucked under the lever just above the tread.
    shoe=sheet('Brake linkage shoe',part,[(-91,23),(-85,22),(-59,12),(-55,9),
               (-57,7),(-72,13),(-87,17),(-91,18)],-13,13,stamped)
    shoe.location.z += 2.65*MM
    soften(shoe,.65)
    combine(part,'Pressed treadle with hinge and follower')


swivel=group('BRAKED_CASTER_NEAR',root,(432.5,-276,100))
wheel=rolling_assembly(swivel)
mount=mounting_plate(swivel,-52)
axle=group('Axle fasteners',swivel)
axle_hardware(axle)
combine(axle,'Wheel axle and washers')
# Visible courses of the swivel race are concentric about the displaced kingpin.
turn('Swivel race crown',swivel,(-52,0,0),
     [(108,20),(108.5,32),(109.3,38),(111,41),(114.4,41.5),
      (115.5,39),(124,39),(125.5,43),(128,44),(130.6,41),(132.5,37),
      (132.5,15),(128.6,12),(112,12)],zinc,'Z',72)
turn('Red swivel dust seal',swivel,(-52,0,0),
     [(115.1,38.5),(116,40.3),(118.6,40.6),(123.6,40.25),
      (125.1,38.8),(124.2,37.8),(116.2,37.8)],seal,'Z',72)
turn('Kingpin underside',swivel,(-52,0,0),
     [(104.7,8.6),(105,11.5),(106,12),(109,12)],bright,'Z',48,False)
add_forks(swivel,True)
bridge=sheet('Swivel fork crown',swivel,[(-87,105),(-83,111),(-72,113.1),
             (-37,113.1),(-25,110),(-23,106),(-38,108.7),(-71,108.7)],
             -25.2,25.2,zinc)
soften(bridge,.7)
pressed_pedal(swivel)
combine(swivel,'Swivel bearing, fork and axle')
duplicate(swivel,'BRAKED_CASTER_FAR',root,(432.5,276,100))

fixed=group('FIXED_CASTER_NEAR',root,(-483.5,-276,100))
duplicate(wheel,'Rolling wheel',fixed,(0,0,0))
duplicate(mount,'Caster mount',fixed,(0,0,0))
duplicate(axle,'Axle fasteners',fixed,(0,0,0))
add_forks(fixed,False)
plate('Fixed fork crown',fixed,(0,0),87,55,4.2,128.6,4,zinc)
combine(fixed,'Fixed fork and axle')
duplicate(fixed,'FIXED_CASTER_FAR',root,(-483.5,276,100))

# Fine material response at close range. The original tile is synthesized in
# memory, packed in the GLB and mapped in physical units (one tile per 36 mm).
def add_microfinish(mat, name, rgb):
    height, width = rgb.shape[:2]
    img = bpy.data.images.new(name, width=width, height=height, alpha=False)
    img.colorspace_settings.name = 'Non-Color'
    rgba = np.ones((height,width,4), dtype=np.float32)
    rgba[:,:,:3] = rgb
    img.pixels.foreach_set(rgba.ravel())
    img.pack()
    nodes, links = mat.node_tree.nodes, mat.node_tree.links
    tex = nodes.new('ShaderNodeTexImage')
    tex.image = img
    split = nodes.new('ShaderNodeSeparateColor')
    links.new(tex.outputs['Color'], split.inputs['Color'])
    links.new(split.outputs['Green'], nodes.get('Principled BSDF').inputs['Roughness'])
    links.new(split.outputs['Blue'], nodes.get('Principled BSDF').inputs['Metallic'])


random = np.random.default_rng(4822)
grain = random.normal(size=(96,96))
def blur(field, axis):
    return (np.roll(field,1,axis) + 2*field + np.roll(field,-1,axis))/4

powder = blur(blur(grain,0),1)
# Zinc's broad rolling sheen survives at normal viewing distance. The
# variation in the microsurface remains much lower than on uncoated castings.
zinc_grain = blur(blur(blur(blur(grain,1),1),1),0)
for mat, label, roughness, variation, grain_field, metal in [
    (paint,'Powder coat | fine grain',.29,.018,powder,0),
    (zinc,'Passivated zinc | rolling grain',.30,.036,zinc_grain,.91),
    (tire,'TPE | mould finish',.765,.050,grain,0),
]:
    pattern=np.ones((96,96,3),dtype=np.float32)
    pattern[:,:,1] = np.clip(roughness+variation*grain_field,0,1)
    pattern[:,:,2] = metal
    add_microfinish(mat,label,pattern)

for data in {o.data for o in bpy.context.scene.objects if o.type=='MESH'}:
    uv = data.uv_layers.new(name='Physical surface UV')
    for poly in data.polygons:
        axis = max(range(3), key=lambda i: abs(poly.normal[i]))
        a,b = ((1,2),(0,2),(0,1))[axis]
        for loop in poly.loop_indices:
            v = data.vertices[data.loops[loop].vertex_index].co
            uv.data[loop].uv = (v[a]/.036, v[b]/.036)

bpy.context.view_layer.update()
with TemporaryDirectory() as temp:
    raw = Path(temp) / 'raw.glb'
    packed = Path(temp) / 'packed.glb'
    bpy.ops.export_scene.gltf(filepath=str(raw), export_format='GLB',
                              export_yup=True, export_texcoords=True,
                              export_animations=False, export_cameras=False,
                              export_lights=False)
    scripts = HERE.parents[1] / 'scripts'
    subprocess.run(['node', str(scripts / 'pack-glb.mjs'), str(raw), str(packed)], check=True)
    subprocess.run(['node', str(scripts / 'meshopt-glb.mjs'), 'compress', str(packed),
                    str(HERE / 'service-cart.glb')], check=True)

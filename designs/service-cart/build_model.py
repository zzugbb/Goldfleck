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


paint = material('Brilliant blue | powder coat', '396997', .32, .14)
zinc = material('Zinc passivated steel', 'BDC3C4', .34, .82)
stamped = material('Pressed brake steel', 'A3ADAF', .29, .79)
bright = material('Fastener | bright zinc', 'D5D9D9', .25, .85)
tire = material('Graphite grey TPE', '555254', .78)
rim = material('Wheel centre | grey polymer', '98999A', .48)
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


def tray(name, floor):
    part = group(name, root, (deck_x, 0, floor))
    # The closed pan is a sheet with radiused wall/floor transitions and a hem.
    sections = [(4.2,-1.65),(2.6,-1.35),(1.0,-.2),(.20,1.15),(0,2.6),
                (0,38.35),(.29,39.3), (1.05,39.9),(1.8,40),
                (2.6,39.72),(3.3,39.05),(3.55,38.3),(3.55,34.4),
                (3.25,34.1),(2.0,34.1),(1.65,34.45),(1.65,2.65),
                (1.9,1.55),(2.75,.60),(4.25,0)]
    loops = [plan_loop((0,0),1000-2*d,700-2*d,max(1.5,6-d),z) for d,z in sections]
    loft('Folded oil-tight pan',part,loops,paint,True)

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
                cutter = rod('Coped handle opening',clips,(x-2,y,-34),(x+26,y,-34),18.4,paint,48)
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
            plate('Collar welded toe',clips,(sx*501,sy*331.4),31,27,3,-5,5,paint)
            # Exposed button head on the end face of the saddle.
            pos = (x+sx*17,y,-5.8 if collar_offset else 17)
            prof = [(sx*t,r) for t,r in [(0,5.7),(.8,6.2),(2.1,5.65),(3.4,4),(3.75,3)]]
            # Internal hex socket below the crown, built into the screw face.
            segments = 36
            head = []
            for axial, radius in prof:
                head.append([(pos[0]+axial, pos[1]+radius*cos(2*pi*i/segments),
                              pos[2]+radius*sin(2*pi*i/segments)) for i in range(segments)])
            for axial, flat_radius in [(3.75,2.20),(3.35,1.90),(1.3,1.90)]:
                ring=[]
                for i in range(segments):
                    ang=2*pi*i/segments
                    radius=flat_radius/cos((ang+pi/6) % (pi/3)-pi/6)
                    ring.append((pos[0]+sx*axial, pos[1]+radius*cos(ang),pos[2]+radius*sin(ang)))
                head.append(ring)
            loft('Button screw with hex recess',clips,head,bright,True)
    combine(clips,'Wrapped brackets and socket screws')
    return part


upper = tray('UPPER_TRAY',870)
lower = tray('LOWER_TRAY',248)
# Both pan pressings are identical; retain one mesh in the download.
next(o for o in lower.children if o.type == 'MESH').data = next(o for o in upper.children if o.type == 'MESH').data
frame = group('FRAME',root)
for x in (-564.75,464.5):
    for y in (-331.4,331.4):
        turn('Upright',frame,(x,y,0),[(246,16),(869,16)],paint,'Z',48,False)
        turn('Top tube stopper',frame,(x,y,869),[(0,16),(1.2,16.0),(2.2,15.2),
             (2.6,12.5)],cap,'Z',48,False)
        turn('Bottom tube stopper',frame,(x,y,245),[(0,14),(1,16),(3,16)],cap,'Z',40,False)
combine(frame,'Four tubular uprights and end plugs')

# Planar swept push bar with mandrel bends, joined to each upright.
push = group('PUSH_HANDLE',root,(569.5,0,836))
bar_path = [(464.5,-331.4),(523.5,-331.4)]
for i in range(1,19):
    a = -pi/2 + pi*i/36
    bar_path.append((523.5+46*cos(a),-285.4+46*sin(a)))
bar_path.append((569.5,285.4))
for i in range(1,19):
    a = pi*i/36
    bar_path.append((523.5+46*cos(a),285.4+46*sin(a)))
bar_path += [(464.5,331.4)]
bar_rings=[]
for i,(x,y) in enumerate(bar_path):
    tangent = (Vector(bar_path[min(i+1,len(bar_path)-1)]) - Vector(bar_path[max(i-1,0)])).normalized()
    # Use the exact tangent at the straight/arc junction to keep the specified span.
    if i in (1,len(bar_path)-2): tangent = Vector((1,0)) if i==1 else Vector((-1,0))
    if i in (19,20): tangent=Vector((0,1))
    bar_rings.append([(x-569.5-16*tangent.y*cos(2*pi*j/40),
                       y+16*tangent.x*cos(2*pi*j/40),16*sin(2*pi*j/40)) for j in range(40)])
loft('Continuous bent tubular push bar',push,bar_rings,paint,True)

# Smooth closed cope welds at the intersecting cylindrical handle/upright joints.
for y0 in (-331.4,331.4):
    weld_loops=[]
    for i in range(64):
        a=2*pi*i/64
        sy, sz=15.85*cos(a),15.85*sin(a)
        xx=(16**2-sy**2)**.5
        weld_loops.append([(464.5-569.5+xx+1.25*cos(2*pi*j/10),
                            y0+sy+1.15*sin(2*pi*j/10)*cos(a),
                            sz+1.15*sin(2*pi*j/10)*sin(a)) for j in range(10)])
    loft('Cope weld bead',push,weld_loops,paint,True,True)
combine(push,'Horizontal push bow and welded joints')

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


def axle_hardware(parent):
    turn('Axle sleeve',parent,(0,0,0),[(-30,6),(31.5,6)],bright,'Y',32,False)
    for side in (-1,1):
        washer('Axle washer',parent,(0,side*28.1,0),12,6.25,1.75*side,'Y')
    hex_head(parent,(0,29.85,0),10.5,7,'Y')
    # Nut has an actual open bore around the exposed end of the shaft.
    turn('Axle nut', parent,(0,-29.85,0),
         [(0,6.0),(0,9.4),(-1.0,10.5),(-7.5,10.5),(-8.7,9.2),(-8.7,6.0)],
         bright,'Y',6,True,False,pi/6)
    turn('Proud axle end',parent,(0,-37,0),[(0,5.75),(-3.4,5.75),(-4,5.15)],
         zinc,'Y',24,False)


def mounting_plate(parent, pivot):
    mount = group('Caster mount',parent,(pivot,0,0))
    # Catalogue: 237 installed height, 135 x 110, 105 x 75/80, 11 dia.
    flange=plate('Pressed mounting plate',mount,(0,0),135,110,9,132.5,4.5,zinc,.55)
    for x in (-52.5,52.5):
        for side in (-1,1):
            y = side*38.75
            slot=loft('Slotted through-hole',mount,[plan_loop((x,y),11,13.5,5.46,z)
                      for z in (131,139)],zinc)
            difference(flange,slot)
            washer('Mounting washer',mount,(x,y,130.65),9.6,5.4,1.85)
            hex_head(mount,(x,y,124.55),9.15,6.1)
    # Formed repairable mounting doubler between the caster plate and the tray.
    # The two fore/aft flanges meet the sheet underside, straddling the longitudinal channel.
    for side in (-1,1):
        section=[(side*y,z) for y,z in [(15.8,137),(55,137),(59.5,144.3),
                   (64,144.3),(64,146.35),(58.1,146.35),(53.5,139.1),(15.8,139.1)]]
        loft('Folded mounting saddle',mount,[[(x,y,z) for y,z in section]
             for x in (-68.2,68.2)],paint)
    combine(mount,'Drilled mounting plate, doubler and fasteners')
    return mount


def fork_cheek(parent, swivel, side):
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
    fork = sheet('Pressed outer fork cheek',parent,outline,side*24.8,side*28.1,zinc)
    bore = rod('Axle bore cutter',parent,(0,side*22,0),(0,side*32,0),6.3,zinc,40)
    difference(fork,bore)
    soften(fork,1.2)
    if swivel:
        for x,z in ((33,86),):
            turn('Brake pivot rivet',parent,(x,side*28,z),
                 [(0,4.9),(side*.8,5.4),(side*2.2,4.8),(side*2.8,3.0)],bright,
                 'Y',32,False)
    else:
        # A shallow tapered return stiffens each long edge on the fixed pressing.
        for sign in (-1,1):
            path=[(sign*41,side*25,123),(sign*39.5,side*22,113),(sign*18.7,side*22,28),
                  (sign*17,side*25,20)]
            thick=[(x-sign*3,y,z) for x,y,z in path]
            loft('Folded fork stiffener',parent,[path,thick],zinc)


def pressed_pedal(parent):
    # The visible treadle has a free, upturned toe, a stamped raised patch
    # and side flanges. A separate cross pin connects it to the fork.
    part=group('BRAKE_PEDAL_NEAR',parent,(111,0,80))
    # The rocker does not cover the tyre: it rises above its circular crown.
    profile=[(19,102),(29,105),(45,104),(73,98),(104,88),(128,80),
             (136,82.5),(137,79.5),(128,76.8),(103,84.8),(72,94.8),
             (45,100.8),(29,101.8),(19,98.8)]
    profile=[(x-111,z-80) for x,z in profile]
    body=sheet('Bent treadle',part,profile,-21.5,21.5,stamped)
    soften(body,.95)
    for side in (-1,1):
        p=[(21,101),(43,102),(74,95),(108,84.6),(127,78),
           (127,73),(111,76),(76,86),(47,93),(32,93),(25,89)]
        flange=sheet('Turned-down treadle flank',part,[(x-111,z-80) for x,z in p],
                     side*19.1,side*21.5,stamped)
        soften(flange,.9)
    # The manufacturer's broad metal toe is smooth with a drawn oblong boss.
    theta = radians(-17)
    for w,d,h,x,z in [(30,23,2.35,91,92.3)]:
        badge=plate('Pressed heel dimple',part,(0,0),w,d,5.5,0,h,stamped,.8)
        badge.rotation_euler.y=-theta
        badge.location=Vector((x-111,0,z-80))*MM
    rod('Treadle pivot pin',part,(-78,-27,6),(-78,27,6),3.2,bright)
    # Wheel-brake follower is tucked under the lever just above the tread.
    shoe=sheet('Brake linkage shoe',part,[(-91,23),(-85,22),(-59,12),(-55,9),
               (-57,7),(-72,13),(-87,17),(-91,18)],-13,13,stamped)
    soften(shoe,.65)
    combine(part,'Pressed treadle with hinge and follower')


swivel=group('BRAKED_CASTER_NEAR',root,(432.5,-276,100))
wheel=rolling_assembly(swivel)
mount=mounting_plate(swivel,-52)
axle_hardware(swivel)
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
for side in (-1,1):
    fork_cheek(swivel,True,side)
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
axle_hardware(fixed)
for side in (-1,1):
    fork_cheek(fixed,False,side)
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
zinc_grain = blur(blur(blur(grain,1),1),1)
for mat, label, roughness, variation, grain_field, metal in [
    (paint,'Powder coat | fine grain',.325,.045,powder,.14),
    (zinc,'Passivated zinc | rolling grain',.345,.09,zinc_grain,.82),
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

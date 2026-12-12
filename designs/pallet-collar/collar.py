"""Two single-board pallet collars. Timber dimensions in metres, presswork in mm."""
from math import atan2, cos, exp, pi, sin, tau

import bmesh
import bpy
from mathutils import Vector


BOARD = .0195
HEIGHT = .195
SHEET = 1.25
BORE = 2.025
OUTER = BORE + SHEET
# The folded return passes over the sawn end. The spindle sits just inside
# the wall so two boards can close face-to-face when lifted off the pallet.
INSET = BOARD * 1000 + OUTER
PRESS_RADIUS = 3.0
END_SETBACK = (INSET + OUTER + PRESS_RADIUS + .45) * .001
# Hole centres along the wing and up from the bottom edge of the timber.
RIVETS = ((40, 33), (49, 72), (32, 118), (47, 157))


def group(name, parent, position):
    obj = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(obj)
    obj.parent, obj.location = parent, position
    return obj


def make_mesh(name, vertices, faces, material=None, smooth=False):
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.to_mesh(mesh)
    bm.free()
    if material:
        mesh.materials.append(material)
    if smooth:
        for poly in mesh.polygons:
            poly.use_smooth = True
    mesh.update()
    return mesh


def part(parent, mesh):
    obj = bpy.data.objects.new(mesh.name, mesh)
    bpy.context.collection.objects.link(obj)
    obj.parent = parent
    return obj


def local_point(along, depth, z, wing):
    """Origin at the pintle axis, halfway up the board. Positive depth faces the wood."""
    x, y = (along, depth) if wing == 0 else (depth, along)
    return Vector((x * .001, y * .001, z * .001 - HEIGHT / 2))


def drill(obj, holes):
    """One boolean per timber or plate, with disjoint 5 mm drill cylinders."""
    vertices, faces = [], []
    for center, direction in holes:
        normal = direction.normalized()
        tangent = Vector((0, 0, 1))
        bitangent = normal.cross(tangent).normalized()
        start = len(vertices)
        for end in (-.035, .035):
            for i in range(24):
                angle = i * tau / 24
                rim = .0025 * (tangent * cos(angle) + bitangent * sin(angle))
                vertices.append(center + end * normal + rim)
        for i in range(24):
            a, b = start + i, start + (i + 1) % 24
            faces.append((a, b, b + 24, a + 24))
        faces.extend([tuple(range(start, start + 24)), tuple(range(start + 24, start + 48))])
    cutter_mesh = make_mesh('Temporary rivet drills', vertices, faces)
    cutter = part(obj.parent, cutter_mesh)
    cutter.matrix_basis = obj.matrix_basis.copy()
    mod = obj.modifiers.new('Rivet through holes', 'BOOLEAN')
    mod.operation, mod.object, mod.solver = 'DIFFERENCE', cutter, 'EXACT'
    evaluated = obj.evaluated_get(bpy.context.evaluated_depsgraph_get())
    old = obj.data
    replacement = bpy.data.meshes.new_from_object(evaluated)
    obj.modifiers.remove(mod)
    obj.data = replacement
    old_name = old.name
    bpy.data.meshes.remove(old)
    replacement.name = old_name
    bpy.data.objects.remove(cutter, do_unlink=True)
    bpy.data.meshes.remove(cutter_mesh)


def map_zinc(mesh, distances, wing):
    """Use the same physical strip of stock on the stamped leaf and its rolled fingers."""
    uv = mesh.uv_layers.new(name='Sheet mill finish')
    for loop in mesh.loops:
        i = loop.vertex_index
        uv.data[loop.index].uv = (distances[i] / 100 + wing * .37,
                                  mesh.vertices[i].co.z / .1 + wing * .23)


def presswork(parent, wing, mats):
    """A 1.25 mm sheet with three shallow stiffening ribs and a flared locating tab."""
    # Each level is a profile across the wing. Below the board, the centre four
    # columns continue as a tapered tab. Its inner face is already outboard of
    # the lower wing by 1.75 mm where it crosses the stacked timber joint.
    # Section of the wood-facing skin from the curled fingers, across the
    # end grain, around the bend and onto the outside face of the board.
    # Last two entries are the outward unit normal. Units throughout are mm.
    section = [(OUTER, -4.6, -1, 0), (OUTER, -10, -1, 0)]
    for sample in range(7):
        a = pi / 2 * sample / 6
        section.append((OUTER + PRESS_RADIUS * (1 - cos(a)),
                        -INSET + PRESS_RADIUS * (1 - sin(a)), -cos(a), -sin(a)))
    flat_begin = len(section)
    section.extend((x, -INSET, 0, -1) for x in (10, 15, 34, 45, 54, 63))
    # Broad, rounded pressings like the raised swages in the reference
    # photographs. Smooth bead run-outs leave uninterrupted seats for rivets.
    ribs = (52.5, 96.5, 141)
    levels = [-30, -29.3, -27, -19, .8, 3, 11, 16, 187, 191, 193]
    levels += [center + step for center in ribs for step in (-3.5,-2.5,-1.2,0,1.2,2.5,3.5)]
    levels.sort()
    vertices, faces, indices = [], [], {}
    boundary = {}

    def vertex(i, j, face):
        key = (i, j, face)
        if key not in indices:
            z = levels[j]
            x, depth, nx, ny = section[i]
            if z < 0:
                taper = min(1, -z / 28)
                x += (5.5, 2, -1.5, -5.5)[i-flat_begin] * taper
                # Ease off the two bottom corners of the locating tongue.
                if z < -27 and i in (flat_begin, flat_begin+3):
                    x += (1 if i == flat_begin else -1) * (-27-z) * .6
            elif i == len(section)-1:
                x -= max(0, z-189) + max(0, 4-z)
            # Only the locating tongue flares outwards. The return along the
            # sawn end stays straight and shares its edge with the fingers.
            tab = max(0, min(1, (11-z)/10.2))
            flare = min(1, max(0, (i-flat_begin+1)/2))
            offset = flare * (3*tab + max(0, -19-z)*.135)
            bead = max((exp(-((z-c)/1.8)**2) if abs(z-c) < 3.5 else 0) for c in ribs)
            # Stop before the curled hem and fade ahead of the sheared edge.
            runout = min(1, i/3, (len(section)-1-i)/1.5)
            distance = face*SHEET + offset + bead*1.28*runout
            indices[key] = len(vertices)
            vertices.append(local_point(x+nx*distance, depth+ny*distance, z, wing))
        return indices[key]

    for j in range(len(levels)-1):
        cells = range(flat_begin, flat_begin+3) if levels[j] < .8 else range(len(section)-1)
        for i in cells:
            quad = [(i,j), (i+1,j), (i+1,j+1), (i,j+1)]
            for face in (0,1):
                faces.append(tuple(vertex(*p, face) for p in quad))
            for a,b in zip(quad, quad[1:]+quad[:1]):
                if (b,a) in boundary:
                    del boundary[b,a]
                else:
                    boundary[a,b] = None
    for a,b in boundary:
        faces.append((vertex(*a,0), vertex(*b,0), vertex(*b,1), vertex(*a,1)))
    leaf = part(parent, make_mesh('Stamped corner leaf and nesting tab', vertices, faces, mats['zinc_sheet']))
    normal = Vector((0, 1, 0) if wing == 0 else (1, 0, 0))
    drill(leaf, [(local_point(u, -INSET, z, wing), normal) for u, z in RIVETS])
    # Project after drilling so the rim vertices and the folded tongue carry
    # the same physical zinc-crystal scale as the unbroken stamped sheet.
    for polygon in leaf.data.polygons:
        polygon.use_smooth = True
    leaf.data.set_sharp_from_angle(angle=pi/4)
    # Unroll the 90 degree return around its mid-thickness radius. Distance
    # zero is the seam where the rolled fingers continue from this leaf.
    bend_x, bend_y = OUTER + PRESS_RADIUS, -INSET + PRESS_RADIUS
    straight = -4.6 - bend_y
    bend_radius = PRESS_RADIUS + SHEET / 2
    distances = []
    for vertex in leaf.data.vertices:
        x, y = vertex.co[wing] * 1000, vertex.co[1-wing] * 1000
        if x >= bend_x:
            distance = straight + bend_radius * pi / 2 + x - bend_x
        elif y >= bend_y:
            distance = -4.6 - y
        else:
            distance = straight + bend_radius * atan2(bend_y-y, bend_x-x)
        distances.append(distance)
    map_zinc(leaf.data, distances, wing)

    # Alternating fingers are curled from the sheared end of the leaf. The
    # free edge leaves a visible longitudinal seam; the bore clears the pin.
    vertices, faces, distances = [], [], []
    for i in range(wing, 7, 2):
        lower, upper = 3.6 + i * 27, 3.6 + (i + 1) * 27 - .65
        start = len(vertices)
        rings = []
        for radius in (OUTER, BORE):
            ring = [(radius, -4.6, 0)]
            for step in range(21):
                angle = (pi * 1.59) * step / 20
                ring.append((cos(angle)*radius, sin(angle)*radius,
                             -4.6 - angle * (BORE + SHEET/2)))
            rings.append(ring)
        section = rings[0] + list(reversed(rings[1]))
        count = len(section)
        for z in (lower, upper):
            vertices.extend(local_point(a, b, z, wing) for a, b, _ in section)
            distances.extend(s for _, _, s in section)
        faces += [tuple(range(start, start+count)), tuple(range(start+count, start+2*count))]
        for j in range(count):
            a, b = start+j, start+(j+1) % count
            faces.append((a, b, b+count, a+count))
    fingers = make_mesh('Interleaved rolled hinge fingers', vertices, faces, mats['zinc_sheet'], smooth=True)
    fingers.set_sharp_from_angle(angle=pi/4)
    map_zinc(fingers, distances, wing)
    part(parent, fingers)


def turned_hardware(parent, zinc):
    """A captive pin and eight aligned through-rivets with formed inner tails."""
    # Cross-sections follow the circumference, including the blind depression
    # left by the flare tool inside each board.
    pin = [(2.2,.35), (2.35,1.9), (2.7,2.55), (3.4,2.55), (3.55,1.85),
           (192.05,1.85), (192.2,2.5), (192.8,2.5), (193.1,1.6), (193.2,.35)]
    rivet = [(-.80,.50),(-.76,1.9),(-.51,3.4),(.18,4.85),(.78,5.35),(1.65,5.35),
             (2.00,4.7),(2.025,2.43),(22.76,2.43),(22.775,4.3),(23.12,4.75),
             (23.82,4.56),(24.00,3.32),(23.84,2.04),(22.65,1.52),(20.4,1.28)]
    vertices, faces = [], []

    def revolve(profile, locate):
        first = len(vertices)
        sides = 24
        for height, radius in profile:
            for i in range(sides):
                angle = tau*i/sides
                vertices.append(locate(height, radius*cos(angle), radius*sin(angle)))
        for row in range(len(profile) - 1):
            for i in range(sides):
                a = first + row*sides + i
                b = first + row*sides + (i+1) % sides
                faces.append((a,b,b+sides,a+sides))
        top = first + (len(profile)-1)*sides
        faces.extend([tuple(range(first,first+sides)), tuple(range(top,top+sides))])

    revolve(pin, lambda z, x, y: local_point(x,y,z,0))
    for wing in (0,1):
        for along, z in RIVETS:
            revolve(rivet, lambda d,x,y: local_point(along+x,d-OUTER-INSET,z+y,wing))
    part(parent, make_mesh('Captured pintle and through rivets', vertices, faces, zinc, smooth=True))


def build_collars(root, wood_box, mats):
    """Add removable lower/upper collars; their origins are the timber bearing planes."""
    prototype = None
    for tier, label in enumerate(('LOWER', 'UPPER')):
        collar = group('COLLAR_' + label, root, (0,0,.144 + HEIGHT*tier))
        timbers = []
        for sign, end in ((-1,'Front'),(1,'Rear')):
            timbers.append(wood_box(label + ' ' + end + ' long collar board',
                                    (0,sign*(.4-BOARD/2),HEIGHT/2), (1.2-2*END_SETBACK,BOARD,HEIGHT), 'X', collar))
        for sign, end in ((-1,'Left'),(1,'Right')):
            timbers.append(wood_box(label + ' ' + end + ' end collar board',
                                    (sign*(.6-BOARD/2),0,HEIGHT/2), (BOARD,.8-2*END_SETBACK,HEIGHT), 'Y', collar))
        drills = [[] for _ in timbers]
        corners = ((-1,-1,0,'FRONT_LEFT'), (1,-1,pi/2,'FRONT_RIGHT'),
                   (1,1,pi,'REAR_RIGHT'), (-1,1,-pi/2,'REAR_LEFT'))
        for sx, sy, rotation, corner in corners:
            hinge = group('HINGE_' + label + '_' + corner, collar,
                          (sx*(.6-INSET*.001), sy*(.4-INSET*.001), HEIGHT/2))
            hinge.rotation_euler.z = rotation
            if prototype is None:
                for wing in (0,1):
                    presswork(hinge, wing, mats)
                turned_hardware(hinge, mats['zinc'])
                prototype = hinge
            else:
                for original in prototype.children:
                    part(hinge, original.data)
            for wing in (0,1):
                # Transform the shared hardware hole pattern back into each board.
                normal = Vector((0,1,0) if wing == 0 else (1,0,0))
                normal.rotate(hinge.rotation_euler)
                index = (2 + int(sx > 0)) if abs(normal.x) > .5 else int(sy > 0)
                for u,z in RIVETS:
                    center = local_point(u, -INSET, z, wing)
                    center.rotate(hinge.rotation_euler)
                    center += hinge.location - timbers[index].location
                    drills[index].append((center, normal))
        for timber, holes in zip(timbers, drills):
            drill(timber, holes)

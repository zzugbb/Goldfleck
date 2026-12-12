"""Two single-board pallet collars. Timber dimensions in metres, presswork in mm."""
from math import cos, pi, sin, tau

import bmesh
import bpy
from mathutils import Vector


BOARD = .0195
HEIGHT = .195
SHEET = 1.25
BORE = 2.025
OUTER = BORE + SHEET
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


def presswork(parent, wing, mats):
    """A 1.25 mm sheet with two shallow rolled ribs and an integral, flared locating tab."""
    # Each level is a profile across the wing. Below the board, the centre four
    # columns continue as a tapered tab. Its inner face is already outboard of
    # the lower wing by 1.75 mm where it crosses the stacked timber joint.
    columns = [4.6, 10, 16, 38, 45, 54, 63]
    levels = [-30, -27, -19, .8, 3, 11, 16, 51, 52.6, 54, 55.4, 97,
              98.6, 100, 101.4, 187, 191, 193]
    vertices, faces, indices = [], [], {}
    boundary = {}

    def vertex(i, j, face):
        key = (i, j, face)
        if key not in indices:
            z = levels[j]
            x = columns[i]
            if z < 0:
                taper = min(1, -z / 29)
                x += {1: 6, 2: 2, 3: -2, 4: -6}[i] * taper
            elif i == 6:
                # Sheared corners on the free edge of the stamping.
                x -= max(0, z - 189) + max(0, 4 - z)
            offset = 3 * max(0, min(1, (11 - z) / 10.2))
            if z < -19:
                offset += (-19 - z) * .135
            rib = max(0, 1 - abs(z - 53.4) / 2.1, 1 - abs(z - 99.4) / 2.1)
            runout = (0, .15, 1, 1, 1, .65, 0)[i]
            depth = OUTER - offset - 1.15 * rib * runout - face * SHEET
            indices[key] = len(vertices)
            vertices.append(local_point(x, depth, z, wing))
        return indices[key]

    for j in range(len(levels) - 1):
        cells = range(1, 4) if levels[j] < .8 else range(len(columns) - 1)
        for i in cells:
            quad = [(i,j), (i+1,j), (i+1,j+1), (i,j+1)]
            for side in (0, 1):
                faces.append(tuple(vertex(*p, side) for p in quad))
            for a, b in zip(quad, quad[1:] + quad[:1]):
                if (b, a) in boundary:
                    del boundary[b, a]
                else:
                    boundary[a, b] = None
    for a, b in boundary:
        faces.append((vertex(*a, 0), vertex(*b, 0), vertex(*b, 1), vertex(*a, 1)))
    leaf = part(parent, make_mesh('Stamped corner leaf and nesting tab', vertices, faces, mats['zinc_sheet']))
    normal = Vector((0, 1, 0) if wing == 0 else (1, 0, 0))
    drill(leaf, [(local_point(u, OUTER, z, wing), normal) for u, z in RIVETS])
    # Project after drilling so the rim vertices and the folded tongue carry
    # the same physical zinc-crystal scale as the unbroken stamped sheet.
    uv = leaf.data.uv_layers.new(name='Sheet mill finish')
    for loop in leaf.data.loops:
        point = leaf.data.vertices[loop.vertex_index].co
        uv.data[loop.index].uv = (point[wing] / .1, point.z / .1)

    # Alternating fingers are curled from the sheared end of the leaf. The
    # free edge leaves a visible longitudinal seam; the bore clears the pin.
    vertices, faces = [], []
    for i in range(wing, 7, 2):
        lower, upper = 16 + i * 25, 16 + (i + 1) * 25 - .65
        start = len(vertices)
        rings = []
        for radius in (OUTER, BORE):
            ring = [(4.6, radius)]
            for step in range(21):
                angle = pi / 2 + (pi * 1.59) * step / 20
                ring.append((cos(angle)*radius, sin(angle)*radius))
            rings.append(ring)
        section = rings[0] + list(reversed(rings[1]))
        count = len(section)
        for z in (lower, upper):
            vertices.extend(local_point(a, b, z, wing) for a, b in section)
        faces += [tuple(range(start, start+count)), tuple(range(start+count, start+2*count))]
        for j in range(count):
            a, b = start+j, start+(j+1) % count
            faces.append((a, b, b+count, a+count))
    part(parent, make_mesh('Interleaved rolled hinge fingers', vertices, faces, mats['zinc']))


def turned_hardware(parent, zinc):
    """A captive pin and eight aligned through-rivets with formed inner tails."""
    # Cross-sections follow the circumference, including the blind depression
    # left by the flare tool inside each board.
    pin = [(14.6,.35), (14.75,1.9), (15.1,2.55), (15.8,2.55), (15.95,1.85),
           (190.65,1.85), (190.8,2.5), (191.4,2.5), (191.7,1.6), (191.8,.35)]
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
            revolve(rivet, lambda d,x,y: local_point(along+x,d,z+y,wing))
    part(parent, make_mesh('Captured pintle and through rivets', vertices, faces, zinc, smooth=True))


def build_collars(root, wood_box, mats):
    """Add removable lower/upper collars; their origins are the timber bearing planes."""
    prototype = None
    for tier, label in enumerate(('LOWER', 'UPPER')):
        collar = group('COLLAR_' + label, root, (0,0,.144 + HEIGHT*tier))
        timbers = []
        for sign, end in ((-1,'Front'),(1,'Rear')):
            timbers.append(wood_box(label + ' ' + end + ' long collar board',
                                    (0,sign*(.4-BOARD/2),HEIGHT/2), (1.2,BOARD,HEIGHT), 'X', collar))
        for sign, end in ((-1,'Left'),(1,'Right')):
            # Small end clearance keeps each short board separate from the two long boards.
            timbers.append(wood_box(label + ' ' + end + ' end collar board',
                                    (sign*(.6-BOARD/2),0,HEIGHT/2), (BOARD,.8-2*BOARD-.0006,HEIGHT), 'Y', collar))
        drills = [[] for _ in timbers]
        corners = ((-1,-1,0,'FRONT_LEFT'), (1,-1,pi/2,'FRONT_RIGHT'),
                   (1,1,pi,'REAR_RIGHT'), (-1,1,-pi/2,'REAR_LEFT'))
        for sx, sy, rotation, corner in corners:
            hinge = group('HINGE_' + label + '_' + corner, collar,
                          (sx*(.6+OUTER*.001), sy*(.4+OUTER*.001), HEIGHT/2))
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
                    center = local_point(u, OUTER, z, wing)
                    center.rotate(hinge.rotation_euler)
                    center += hinge.location - timbers[index].location
                    drills[index].append((center, normal))
        for timber, holes in zip(timbers, drills):
            drill(timber, holes)

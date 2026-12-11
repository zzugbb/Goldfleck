"""Precast edges, modular paving, and surface-mounted streetscape hardware."""

from math import cos, pi, sin
from random import Random

from mathutils import Vector

from geometry import bevel, box, group, mesh, punch, revolved, sweep, tube

CURB_LENGTH = .78
CURB_WIDTH = .125
CURB_RADIUS = 1.20
WALK_WIDTH = 1.80
WALK_RUN = 2.40
WALK_LEVEL = .15


def curb_profile(top=.15):
    return [(0, top - .255), (CURB_WIDTH, top - .255), (CURB_WIDTH, top),
            (.045, top), (0, top - .074)]


def straight_curb(material, name='Curb-straight', length=CURB_LENGTH, heights=(.15, .15)):
    root = group(name)
    rings = [[(x, y, z) for y, z in curb_profile(top)]
             for x, top in zip((0, length), heights)]
    return root, bevel(sweep('Precast splayed curb', root, rings, material, uv=.75), .0045)


def curved_curb(material):
    root = group('Curb-corner')
    for piece in range(3):
        gap = .003 / CURB_RADIUS
        angles = [-pi / 2 + piece * pi / 6 + i * (pi / 6) / 12 for i in range(13)]
        angles[0] += gap if piece else 0
        angles[-1] -= gap if piece < 2 else 0
        rings = [[((CURB_RADIUS - y) * cos(a), CURB_RADIUS + (CURB_RADIUS - y) * sin(a), z)
                  for y, z in curb_profile(.15)] for a in angles]
        block = sweep(f'Radius segment {piece + 1}', root, rings, material, uv=.75, smooth=True)
        bevel(block, .0035)
    return root


def tile_field(parent, name, x0, y0, x1, y1, surface, mats, seed, level=lambda x, y: 0):
    """Build staggered, bevelled concrete flags around the extent of a placement."""
    rng = Random(seed)
    groups = [([], []) for _ in mats]
    row = 0
    y = y0
    while y < y1 - .02:
        end_y = min(y + .45, y1)
        x = x0
        while x < x1 - .02:
            pitch = .30 if row % 2 and x == x0 else .60
            end_x = min(x + pitch, x1)
            if end_x - x < .025:
                break
            rgba_index = rng.randrange(len(mats))
            vertices, faces = groups[rgba_index]
            base = len(vertices)
            inset = .0028
            chamfer = .0026
            for z, edge in [(-.064, inset), (-.003, inset), (0, inset + chamfer)]:
                ring = [(x + edge, y + edge), (end_x - edge, y + edge),
                        (end_x - edge, end_y - edge), (x + edge, end_y - edge)]
                vertices.extend((u, v, surface + z + level(u, v)) for u, v in ring)
            faces.extend([(base + 3, base + 2, base + 1, base), (base + 8, base + 9, base + 10, base + 11)])
            faces.extend((i, j, j + 4, i + 4)
                         for offset in (base, base + 4)
                         for i, j in [(offset + k, offset + (k + 1) % 4) for k in range(4)])
            x = end_x
        y = end_y
        row += 1
    for index, (vertices, faces) in enumerate(groups):
        if vertices:
            mesh(f'{name} · tone {index + 1}', parent, vertices, faces, mats[index], uv_scale=1.25)


def sidewalk(mats, joints):
    root = group('Sidewalk')
    tile_field(root, 'Staggered slabs', -1.2, -.9, 1.2, .9, 0, mats, 281)
    box('Joint bed', root, (0, 0, -.040), (WALK_RUN, WALK_WIDTH, .046), joints, .001, 1.0)
    return root


def fasteners(parent, x, y, z, radius, steel, name):
    revolved(f'{name} · washer', parent, (x, y),
             [(z, radius * 1.62), (z + .0035, radius * 1.62)], steel, sides=20)
    revolved(f'{name} · hex nut', parent, (x, y),
             [(z + .0035, radius * 1.44), (z + radius * .91, radius * 1.44),
              (z + radius * 1.04, radius * 1.24)], steel, sides=6, smooth=False)
    revolved(f'{name} · stud', parent, (x, y),
             [(z + radius, radius * .81), (z + radius * 1.55, radius * .81),
              (z + radius * 1.67, radius * .65)], steel, sides=16)
    for n in range(3):
        line_z = z + radius * (1.15 + n * .12)
        revolved(f'{name} · thread crest {n + 1}', parent, (x, y),
                 [(line_z, radius * .81), (line_z + .0008, radius * .88),
                  (line_z + .0016, radius * .81)], steel, sides=16)


def plate(parent, name, width, thickness, spacing, radius, coat, zinc, wireway=False):
    foot = box(name, parent, (0, 0, thickness / 2), (width, width, thickness), coat)
    for index, (x, y) in enumerate([(x, y) for x in (-spacing, spacing) for y in (-spacing, spacing)]):
        bore = revolved('Temporary bore', parent, (x, y), [(-.015, radius), (thickness + .018, radius)], zinc)
        punch(foot, bore)
        fasteners(parent, x, y, thickness, radius, zinc, f'Anchor {index + 1}')
    if wireway:
        bore = revolved('Temporary cable opening', parent, (0, 0), [(-.02, .041), (thickness + .019, .041)], zinc)
        punch(foot, bore)
    return bevel(foot, .002)


def lamp(mats):
    root = group('Lamp')
    coat, zinc = mats['post'], mats['zinc']
    plate(root, 'Anchor plate with four bores and cable opening', .28, .019, .10, .012, coat, zinc, wireway=True)
    collar = revolved('Pole root weld', root, (0, 0), [(.019, .085), (.025, .084), (.034, .077)], coat)
    bore = revolved('Temporary collar bore', root, (0, 0), [(0, .068), (.06, .068)], zinc)
    punch(collar, bore)
    body = revolved('Tapered steel shaft', root, (0, 0), [(.019, .078), (.26, .077), (2.35, .060), (3.70, .046)], coat)
    bore = revolved('Temporary shaft bore', root, (0, 0), [(0, .068), (.26, .067), (2.35, .051), (3.72, .037)], zinc)
    punch(body, bore)
    opening = box('Temporary handhole cutter', root, (0, -.089, .56), (.069, .095, .188), zinc, .015)
    punch(body, opening)
    gasket = box('Gasket around access hatch', root, (0, -.073, .56), (.080, .020, .201), mats['rubber'], .008)
    cutter = box('Temporary gasket cutter', root, (0, -.073, .56), (.064, .044, .180), zinc, .012)
    punch(gasket, cutter)
    box('Curved access hatch', root, (0, -.088, .56), (.079, .018, .199), mats['post_face'], .008)
    for z in (.483, .638):
        screw = group('Countersunk access screw', root, (0, -.099, z))
        screw.rotation_euler.x = pi / 2
        revolved('Head', screw, (0, 0), [(0, .0064), (.003, .0056)], zinc, sides=20)
        box('Slot', screw, (0, 0, .00315), (.007, .0016, .00055), mats['rubber'])
    tube('Swept lamp arm', root, [(0, 0, 3.51), (0, 0, 3.72), (0, -.035, 3.85), (0, -.13, 3.96),
                                  (0, -.27, 4.03), (0, -.46, 4.049), (0, -.76, 4.05)],
         [.044, .044, .042, .04, .037, .035, .034], coat, sides=28)
    head = group('Luminaire-head', root)
    box('Luminaire mounting collar', head, (0, -.716, 4.047), (.111, .152, .085), mats['post_face'], .017)
    housing = box('Luminaire cast body', head, (0, -.947, 4.060), (.263, .455, .080), coat, .019)
    recess = box('Temporary optic recess', head, (0, -.983, 4.014), (.202, .298, .054), zinc, .012)
    punch(housing, recess)
    gasket = box('Lower lens gasket', head, (0, -.983, 4.022), (.205, .303, .015), mats['rubber'], .010)
    opening = box('Temporary optical opening', head, (0, -.983, 4.020), (.181, .275, .027), zinc, .009)
    punch(gasket, opening)
    box('Recessed frosted optic carrier', head, (0, -.983, 4.027), (.184, .278, .011), mats['lens'], .005)
    for x in (-.052, 0, .052):
        for y in (-1.080, -1.032, -.983, -.934, -.886):
            box('Prismatic optic cell', head, (x, y, 4.019), (.035, .033, .006), mats['optic'], .005)
    for x in (-.103, .103):
        for y in (-1.098, -.867):
            revolved('Retained lens fastener', head, (x, y), [(4.013, .0044), (4.015, .0058),
                                                            (4.022, .0058)], zinc, sides=20)
    for x in (-.038, .038):
        box('Cast cooling rib', head, (x, -.787, 4.092), (.009, .087, .014), mats['post_face'], .002)
    return root


def bollard(mats):
    root = group('Bollard')
    coat, zinc = mats['post'], mats['zinc']
    plate(root, 'Base plate with four bores', .19, .011, .068, .008, coat, zinc)
    revolved('Tube root weld', root, (0, 0), [(.011, .060), (.016, .059), (.022, .057)], coat)
    revolved('Powder-coated tube', root, (0, 0), [(.014, .057), (.98, .057), (.987, .055)], coat)
    revolved('Pressed cap', root, (0, 0), [(.983, .057), (.99, .057), (.997, .054), (1, .047)], mats['post_face'])
    for index, level in enumerate((.775, .884), 1):
        revolved(f'Reflective yellow band {index}', root, (0, 0), [(level, .05715), (level + .0007, .05755),
                                                                 (level + .0433, .05755), (level + .044, .05715)],
                 mats['reflective'], sides=48)
        box(f'Film overlap seam {index}', root, (0, .05748, level + .022), (.0028, .0007, .0431),
            mats['reflective'], .0002)
    return root


def path_polygon(name, root, points, base, top, mat, uv=1.0):
    vertices = [(x, y, z) for z in (base, top) for x, y in points]
    count = len(points)
    faces = [tuple(reversed(range(count))), tuple(range(count, 2 * count))]
    faces.extend((i, (i + 1) % count, (i + 1) % count + count, i + count) for i in range(count))
    return mesh(name, root, vertices, faces, mat, uv_scale=uv)

"""Assemble the dropped curb approach with a sloped run and flush warning panel."""

from math import cos, sin, tau

from geometry import mesh
from parts import WALK_LEVEL


RAMP_LEFT, RAMP_RIGHT = 1.82, 3.26
WING_LEFT, WING_RIGHT = .98, 4.10
RAMP_START, RAMP_END = -.875, .805
ROAD_LIP = .012


def elevation(y):
    return ROAD_LIP + (WALK_LEVEL - ROAD_LIP) * (y - RAMP_START) / (RAMP_END - RAMP_START)


def slab(parent, name, points, mat, bottom=None):
    count = len(points)
    vertices = ([(x, y, -.180 if bottom is None else z - bottom) for x, y, z in points] + points)
    faces = [tuple(reversed(range(count))), tuple(range(count, count * 2))]
    faces.extend((i, (i + 1) % count, (i + 1) % count + count, i + count) for i in range(count))
    return mesh(name, parent, vertices, faces, mat, uv_scale=.82)


def rectangular(x0, x1, y0, y1, recess=0):
    return [(x, y, elevation(y) - recess) for x, y in [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]]


def finish_warning_panel(root, mats):
    left, right = RAMP_LEFT + .025, RAMP_RIGHT - .025
    y0, y1 = RAMP_START + .024, RAMP_START + .485
    segments = [(left, left + .455), (left + .463, left + .919), (left + .927, right)]
    vertices, faces = [], []
    for x0, x1 in segments:
        slab(root, 'Tinted tactile panel', rectangular(x0, x1, y0, y1), mats['warning'], bottom=.045)
        across = int((x1 - x0) / .067)
        for i in range(across):
            x = x0 + (x1 - x0) * (i + 1) / (across + 1)
            for j in range(7):
                y = y0 + .036 + j * .065
                offset = len(vertices)
                for radius, dz in ((.0124, 0), (.0088, .0046)):
                    for index in range(12):
                        angle = index * tau / 12
                        px, py = x + cos(angle) * radius, y + sin(angle) * radius
                        vertices.append((px, py, elevation(py) + dz))
                faces.append(tuple(offset + 12 + k for k in range(12)))
                faces.extend((offset + k, offset + (k + 1) % 12,
                              offset + 12 + (k + 1) % 12, offset + 12 + k) for k in range(12))
    mesh('Raised tactile studs', root, vertices, faces, mats['warning'], uv_scale=.59)


def approach(root, mats):
    insert_end = RAMP_START + .50
    slab(root, 'Ramp supporting slab under warning panel',
         rectangular(RAMP_LEFT, RAMP_RIGHT, RAMP_START, insert_end, .045), mats['base'])
    for a, b in ((RAMP_START, RAMP_START + .023), (RAMP_START + .486, insert_end)):
        slab(root, 'Warning panel threshold', rectangular(RAMP_LEFT, RAMP_RIGHT, a, b), mats['paving'][1])
    for a, b in ((RAMP_LEFT, RAMP_LEFT + .024), (RAMP_RIGHT - .024, RAMP_RIGHT)):
        slab(root, 'Warning panel edge strip',
             rectangular(a, b, RAMP_START + .023, RAMP_START + .486), mats['paving'][1])
    slab(root, 'Continuous ramp surface', rectangular(RAMP_LEFT, RAMP_RIGHT, insert_end, RAMP_END),
         mats['paving'][1])
    slab(root, 'Left sloped flare', [(WING_LEFT, RAMP_START, WALK_LEVEL), (RAMP_LEFT, RAMP_START, ROAD_LIP),
                                   (RAMP_LEFT, RAMP_END, WALK_LEVEL)], mats['paving'][0])
    slab(root, 'Right sloped flare', [(RAMP_RIGHT, RAMP_START, ROAD_LIP), (WING_RIGHT, RAMP_START, WALK_LEVEL),
                                    (RAMP_RIGHT, RAMP_END, WALK_LEVEL)], mats['paving'][0])
    slab(root, 'Full-depth left paver infill', [(WING_LEFT, RAMP_START, WALK_LEVEL),
                                                (RAMP_LEFT, RAMP_END, WALK_LEVEL),
                                                (WING_LEFT, RAMP_END, WALK_LEVEL)], mats['paving'][3])
    slab(root, 'Full-depth right paver infill', [(WING_RIGHT, RAMP_START, WALK_LEVEL),
                                                 (WING_RIGHT, RAMP_END, WALK_LEVEL),
                                                 (RAMP_RIGHT, RAMP_END, WALK_LEVEL)], mats['paving'][3])
    finish_warning_panel(root, mats)

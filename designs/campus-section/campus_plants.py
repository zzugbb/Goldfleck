"""Generate branching trees and open foliage from metre-scale geometry."""

import math

from mathutils import Vector


_GOLDEN_ANGLE = math.pi * (3 - math.sqrt(5))


def _branch(part, bark, start, tip, radius, rng):
    """Bend a tapered branch through one elbow."""
    elbow = start.lerp(tip, .53)
    elbow.z += (tip - start).length * rng.uniform(.03, .12)
    part.stem(bark, start, elbow, radius, radius * .70, 6)
    part.stem(bark, elbow, tip, radius * .70, radius * .27, 5)
    return elbow


def _trunk(part, bark, path, height, phase, rng):
    taper = [(0, .042), (.09, .029), (.42, .022), (.65, .015), (.84, .009), (.96, .0028)]
    sides = 12
    profiles = [rng.uniform(.87, 1.14) for _ in range(sides)]
    vertices = []
    for elevation, radius in taper:
        center = path(elevation)
        for i, profile in enumerate(profiles):
            angle = phase + i * math.tau / sides
            r = radius * height * profile
            vertices.append(center + Vector((r * math.cos(angle), r * math.sin(angle), 0)))
    faces = [tuple(reversed(range(sides)))]
    for row in range(len(taper) - 1):
        for i in range(sides):
            a = row * sides + i
            b = row * sides + (i + 1) % sides
            faces.append((a, b, b + sides, a + sides))
    faces.append(tuple(range(len(vertices) - sides, len(vertices))))
    part.mesh(bark, vertices, faces)


def _leaf(part, color, center, length, angle, tilt, roll):
    horizontal = Vector((math.cos(angle), math.sin(angle), 0))
    across = Vector((-horizontal.y, horizontal.x, 0))
    vertical = Vector((0, 0, 1))
    axis = horizontal * math.cos(tilt) + vertical * math.sin(tilt)
    normal = axis.cross(across)
    across = across * math.cos(roll) + normal * math.sin(roll)
    crease = axis.cross(across) * length * .06
    # Folded outline with a broad shoulder and a narrow, drooping tip.
    vertices = [
        center - axis * length * .45,
        center - axis * length * .09 - across * length * .29,
        center + axis * length * .56 - crease,
        center - axis * length * .09 + across * length * .29,
        center + crease,
    ]
    part.mesh(color, vertices, [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)])


def _spray(part, palette, center, radii, count, leaf_length, direction, rng):
    """Orient individual leaves in a porous, slightly outward-facing spray."""
    for i in range(count):
        distance = rng.random() ** .36
        azimuth = direction + i * _GOLDEN_ANGLE + rng.uniform(-.17, .17)
        z = rng.uniform(-1, 1)
        horizontal = distance * math.sqrt(1 - z * z)
        position = center + Vector((
            math.cos(azimuth) * horizontal * radii[0],
            math.sin(azimuth) * horizontal * radii[1],
            z * distance * radii[2],
        ))
        color = rng.choices(palette, (4, 6, 2, 3))[0]
        _leaf(part, color, position, leaf_length * rng.uniform(.58, 1.28),
              direction + rng.uniform(-2.1, 2.1), rng.uniform(-.97, .73), rng.uniform(-.62, .62))


def shrub(part, x, y, z, rx, ry, rz, *, bark, palette, rng):
    center = Vector((x, y, z))
    root = center - Vector((0, 0, rz * .78))
    phase = rng.uniform(0, math.tau)
    spread = max(rx, ry)
    for i in range(5):
        angle = phase + i * math.tau / 5
        tip = center + Vector((math.cos(angle) * rx * .51, math.sin(angle) * ry * .51,
                               rz * rng.uniform(-.15, .46)))
        part.stem(bark, root, tip, spread * .034, spread * .012, 4)
        _spray(part, palette, tip, (rx * .62, ry * .62, rz * .57), 15,
               max(.092, spread * .51), angle, rng)
    _spray(part, palette, center + Vector((0, 0, rz * .39)), (rx * .65, ry * .62, rz * .59),
           16, max(.082, spread * .42), phase, rng)


def tree(part, x, y, ground, height, *, bark, palette, rng):
    base = Vector((x, y, ground))
    lean = Vector((rng.uniform(-.089, .089), rng.uniform(-.089, .089), 0)) * height
    phase = rng.uniform(0, math.tau)
    wide = rng.uniform(.90, 1.12)
    oval = rng.uniform(.81, 1.06)
    leaf_size = rng.uniform(.93, 1.12)

    def trunk_at(t):
        return base + Vector((0, 0, height * t)) + lean * (t * t)

    _trunk(part, bark, trunk_at, height, phase, rng)

    # Mature branches begin lower and reach farther. Upper ones rise into an
    # irregular crown, leaving patches of sky between individual branch fans.
    for i, start_height in enumerate((.42, .46, .49, .54, .57, .62, .66, .69, .74, .79)):
        angle = phase + i * _GOLDEN_ANGLE + rng.uniform(-.22, .22)
        spread = height * (.31 - .13 * i / 9) * wide * rng.uniform(.81, 1.18)
        start = trunk_at(start_height)
        tip_height = height * rng.uniform(.14, .23) * (1 - .28 * i / 9)
        tip = start + Vector((math.cos(angle) * spread, math.sin(angle) * spread * oval, tip_height))
        elbow = _branch(part, bark, start, tip, height * (.013 - .00063 * i), rng)
        for side, attachment in [(-1, .12), (1, .46), (-1, .78)]:
            twig_start = elbow.lerp(tip, attachment)
            twig_angle = angle + side * rng.uniform(.54, 1.41)
            reach = height * rng.uniform(.064, .127)
            twig_tip = twig_start + Vector((math.cos(twig_angle) * reach,
                                             math.sin(twig_angle) * reach, height * rng.uniform(.037, .103)))
            _branch(part, bark, twig_start, twig_tip, height * .003, rng)
            _spray(part, palette, twig_tip, (height * .079, height * .073, height * .093),
                   rng.randrange(26, 39), max(.13, height * .052 * leaf_size), twig_angle, rng)
        if i % 3 != 1:
            upper = elbow.lerp(tip, .66) + Vector((0, 0, height * .075))
            _spray(part, palette, upper, (height * .064, height * .071, height * .078),
                   26, max(.128, height * .057 * leaf_size), angle, rng)
        _spray(part, palette, tip, (height * .095, height * .074, height * .085),
               38, max(.128, height * .054 * leaf_size), angle, rng)

    for i in range(4):
        direction = phase + i * _GOLDEN_ANGLE
        center = trunk_at(.91 + i * .018) + Vector((math.cos(direction) * height * .08,
                                                     math.sin(direction) * height * .08, 0))
        _spray(part, palette, center, (height * .088, height * .085, height * .067),
               35, max(.114, height * .048 * leaf_size), direction, rng)

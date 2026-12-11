"""Branching nursery stock with a shared crown silhouette at two mesh densities."""

import math
import random

from mathutils import Vector

from geometry import color, group, mesh, material

ANGLE = math.pi * (3 - math.sqrt(5))


def radial(angle, spread, height):
    return Vector((spread * math.cos(angle), spread * math.sin(angle), height))


class Plant:
    def __init__(self, name, seed, bark, leaf_colors):
        self.root = group(name)
        self.leaf_colors = [color(value) for value in leaf_colors]
        self.bark = bark
        self.random = random.Random(seed)
        self.wood, self.wood_faces, self.bark_uvs = [], [], []
        self.leaves, self.leaf_faces, self.leaf_tints = [], [], []

    def stem(self, points, radii, sides):
        start = len(self.wood)
        phases = [self.random.uniform(.87, 1.12) for _ in range(sides)]
        height_uv = 0
        for row, point in enumerate(points):
            delta = (points[min(row + 1, len(points) - 1)] - points[max(row - 1, 0)]).normalized()
            across = delta.cross(Vector((.11, .98, .16))).normalized()
            normal = delta.cross(across)
            for col in range(sides):
                angle = col * math.tau / sides
                self.wood.append(point + (across * math.cos(angle) + normal * math.sin(angle)) * radii[row] * phases[col])
            if row == 0:
                continue
            next_uv = height_uv + (points[row] - points[row - 1]).length / .95
            for col in range(sides):
                i = start + (row - 1) * sides + col
                j = start + (row - 1) * sides + (col + 1) % sides
                self.wood_faces.append((i, j, j + sides, i + sides))
                self.bark_uvs.append(((col / sides, height_uv), ((col + 1) / sides, height_uv),
                                      ((col + 1) / sides, next_uv), (col / sides, next_uv)))
            height_uv = next_uv
        end = len(self.wood) - sides
        self.wood_faces.extend((tuple(range(start + sides - 1, start - 1, -1)), tuple(range(end, end + sides))))
        self.bark_uvs.extend(([(0, 0)] * sides, [(0, 0)] * sides))

    def leaf(self, center, length, yaw, tilt, roll, variation, shoot, lite):
        axis = radial(yaw, math.cos(tilt), math.sin(tilt))
        tangential = radial(yaw + math.pi / 2, 1, 0)
        across = tangential * math.cos(roll) + axis.cross(tangential) * math.sin(roll)
        normal = axis.cross(across)
        loft = normal * length * .065
        coords = [(-.43, 0), (-.25, -.22), (.11, -.29), (.37, -.18), (.57, 0),
                  (.34, .18), (.11, .27), (-.25, .19)]
        start = len(self.leaves)
        for x, y in coords:
            self.leaves.append(center + (axis * x + across * y) * length - loft * abs(x))
        self.leaves.append(center + loft)
        self.leaf_faces.extend((start + i, start + (i + 1) % 8, start + 8) for i in range(8))
        tint = self.leaf_colors[variation % len(self.leaf_colors)]
        self.leaf_tints.extend([tint] * 8 + [tuple(min(1, x * 1.12) for x in tint[:3]) + (1,)])
        if lite:
            return
        # A tapered side shoot brings the petiole into the blade on the midrib.
        base = self.leaves[start]
        direction = base - shoot
        if direction.length < .003:
            return
        width = max(.00115, length * .0139)
        tangent = direction.normalized()
        across = tangent.cross(axis.cross(across)).normalized() * width
        if across.length < .0002:
            across = Vector((width, 0, 0))
        twig = len(self.leaves)
        tip = base + axis * (length * .055)
        elbow = shoot.lerp(tip, .67) - Vector((0, 0, length * .065))
        self.leaves.extend((shoot - across, shoot + across, elbow + across * .58, elbow - across * .58, tip))
        self.leaf_faces.extend(((twig, twig + 1, twig + 2, twig + 3), (twig + 3, twig + 2, twig + 4)))
        self.leaf_tints.extend([color('525c37')] * 2 + [color('687847')] * 2 + [color('7d8753')])

    def spray(self, seed, start, tip, width, count, leaf_size, lite):
        rng = random.Random(seed)
        angle = math.atan2(tip.y - start.y, tip.x - start.x)
        for i in range(count):
            t = .17 + .89 * i / (count - 1)
            fan = t * math.pi / 2
            side = -1 if i % 2 else 1
            leaf_angle = angle + side * rng.uniform(.62, 1.77)
            shoot = start.lerp(tip, min(1, t))
            center = shoot + radial(leaf_angle, width * math.sin(fan) * rng.uniform(.32, 1.10),
                                    rng.uniform(-.13, .15) * width * 2)
            length = leaf_size * rng.uniform(.71, 1.31)
            tilt, roll = rng.uniform(-.76, .45), rng.uniform(-1.06, .96)
            variation = rng.randrange(7)
            if not lite or i % 3 == 0:
                self.leaf(center, length * (1.25 if lite else 1), leaf_angle, tilt, roll, variation, shoot, lite)

    def finish(self, leaf_mat):
        mesh('Trunk and branches', self.root, self.wood, self.wood_faces, self.bark,
             uv_faces=self.bark_uvs, smooth=True)
        crown = mesh('Individual leaves', self.root, self.leaves, self.leaf_faces, leaf_mat, smooth=True)
        attr = crown.data.color_attributes.new(name='Leaf tones', type='FLOAT_COLOR', domain='POINT')
        attr.data.foreach_set('color', [channel for tint in self.leaf_tints for channel in tint])
        return self.root


def tree(bark, *, lite=False):
    plant = Plant('Tree', 29131, bark, ['4d6635', '657b40', '566e37', '728548', '405930', '7b8c4f', '5e753b'])
    rng = random.Random(4209)
    height = 4.9

    def center(fraction):
        return Vector((.21 * fraction ** 1.9, -.23 * fraction ** 2.1, height * fraction))

    trunk_levels = (0, .015, .07, .22, .40, .56, .68, .78, .87, .94, 1)
    plant.stem([center(t) for t in trunk_levels], [.22, .165, .122, .104, .093, .072, .054, .041, .027, .014, .003], 16)
    for i in range(6):
        angle = i * ANGLE
        plant.stem([center(.055), radial(angle, .15, .10), radial(angle + .14, .26, .028),
                    radial(angle + .25, .35, .003)], [.065, .054, .027, .005], 8)

    for i in range(17):
        band = i / 16
        z = .39 + band * .52 + rng.uniform(-.019, .019)
        yaw = .8 + i * ANGLE + rng.uniform(-.28, .28)
        length = (.62 + 1.09 * math.sin(math.pi * (.16 + band * .79))) * rng.uniform(.82, 1.12)
        start = center(z)
        knuckle = start + radial(yaw - .12, length * .30, .31)
        elbow = start + radial(yaw + .15, length * .63, .33 + length * .12)
        tip = start + radial(yaw, length, rng.uniform(.28, .68) + length * .14)
        base_r = (.046 - .028 * band) * rng.uniform(.85, 1.2)
        plant.stem([start, knuckle, elbow, tip], [base_r, base_r * .77, base_r * .49, .003], 10)
        for j in range(6):
            side = -1 if j % 2 else 1
            origin = knuckle.lerp(elbow, .22 + .38 * j) if j < 2 else elbow.lerp(tip, .16 + .20 * (j - 2))
            direction = yaw + side * rng.uniform(.43, 1.15)
            length2 = rng.uniform(.30, .65) * (1.0 - band * .36)
            end = origin + radial(direction, length2, rng.uniform(.14, .39))
            mid = origin.lerp(end, .51) + radial(direction + .4, .052, -.025)
            plant.stem([origin, mid, end], [.012 * (1 - band * .46), .006, .0014], 6)
            for k in range(6):
                branch = mid.lerp(end, (k % 3) * .35)
                azimuth = direction + (-1 if k % 2 == 0 else 1) * rng.uniform(.38, 1.3)
                shoot = branch + radial(azimuth, rng.uniform(.22, .39), rng.uniform(-.04, .23))
                plant.stem([branch, shoot], [.0032, .0009], 4)
                plant.spray(2581 * i + 130 * j + k, branch, shoot, .14, 14, .133 * rng.uniform(.9, 1.16), lite)
        plant.spray(601 + i, elbow, tip, .21, 20, .145, lite)

    for index, yaw in enumerate((.41, 1.65, 2.78, 4.11, 5.38)):
        root = center(.79 + .026 * index)
        tip = root + radial(yaw, rng.uniform(.32, .57), rng.uniform(.47, .79))
        plant.stem([root, root.lerp(tip, .51), tip], [.016, .010, .0022], 7)
        for j in range(6):
            start = root.lerp(tip, .32 + .125 * j)
            direction = yaw + (-1 if j % 2 == 0 else 1) * rng.uniform(.5, 1.6)
            end = start + radial(direction, rng.uniform(.16, .36), rng.uniform(.08, .16))
            plant.stem([start, end], [.004, .0012], 5)
            plant.spray(859 + index * 47 + j, start, end, .16, 14, .128, lite)

    leaf_mat = material('Tree leaf · satin', 'ffffff', .81)
    return plant.finish(leaf_mat)


def shrub(bark):
    plant = Plant('Shrub', 37, bark, ['485c35', '566f3c', '708342', '4e6836', '647944', '798b4b', '3d5731'])
    rng = random.Random(9371)
    for i in range(21):
        angle = i * ANGLE
        extent = rng.uniform(.19, .54)
        z = rng.uniform(.36, .70) * (1 - max(0, extent - .32))
        start = radial(angle, rng.uniform(0, .13), 0)
        joint = radial(angle - .08, extent * .44, z * .53)
        end = radial(angle, extent, z)
        plant.stem([start, joint, end], [.014, .009, .0013], 6)
        for j in range(8):
            origin = start.lerp(joint, .79) if j < 2 else joint.lerp(end, (j - 1) * .14)
            sway = angle + (-1 if j % 2 else 1) * rng.uniform(.43, 1.74)
            tip = origin + radial(sway, rng.uniform(.11, .25), rng.uniform(-.035, .16))
            plant.stem([origin, tip], [.0037, .001], 4)
            plant.spray(100 * i + j, origin, tip, .10, 14, .064, False)
    return plant.finish(material('Shrub leaf · waxy', 'ffffff', .66))

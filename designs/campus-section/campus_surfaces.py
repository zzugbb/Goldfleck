"""Make small, seamless material maps and assign UVs in metres."""

import random

import bpy


def _octave(count, rng):
    grid = [rng.uniform(-1, 1) for _ in range(count * count)]

    def sample(u, v):
        x, y = u * count, v * count
        i, j = int(x), int(y)
        fx, fy = x - i, y - j
        sx, sy = fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)
        a = grid[j * count + i]
        b = grid[j * count + (i + 1) % count]
        c = grid[((j + 1) % count) * count + i]
        d = grid[((j + 1) % count) * count + (i + 1) % count]
        return (a * (1 - sx) + b * sx) * (1 - sy) + (c * (1 - sx) + d * sx) * sy

    return sample


def grain(material, rgb, seed, mottling, granules):
    """Embed a repeatable color map. Geometry and seed are sufficient to rebuild it."""
    rng = random.Random(seed)
    broad = _octave(5, rng)
    aggregate = _octave(57, rng)
    size = 192
    color = [int(rgb[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    pixels = []
    for row in range(size):
        for column in range(size):
            u, v = column / size, row / size
            intensity = 1 + broad(u, v) * mottling + granules * (
                .68 * aggregate(u, v) + .32 * rng.uniform(-1, 1)
            )
            pixels.extend([min(1, channel * intensity) for channel in color])
            pixels.append(1)

    image = bpy.data.images.new(material.name + ' grain', width=size, height=size, alpha=False)
    image.colorspace_settings.name = 'sRGB'
    image.pixels.foreach_set(pixels)
    image.pack()
    nodes = material.node_tree.nodes
    source = nodes.new('ShaderNodeTexImage')
    source.image = image
    material.node_tree.links.new(source.outputs['Color'], nodes.get('Principled BSDF').inputs['Base Color'])


def project_uv(mesh, scales):
    coords = [0.] * (len(mesh.loops) * 2)
    for face in mesh.polygons:
        scale = scales.get(face.material_index)
        if scale is None:
            continue
        projection = max(range(3), key=lambda index: abs(face.normal[index]))
        u, v = ((1, 2), (0, 2), (0, 1))[projection]
        for index in face.loop_indices:
            point = mesh.vertices[mesh.loops[index].vertex_index].co
            coords[index * 2] = point[u] / scale
            coords[index * 2 + 1] = point[v] / scale
    uv = mesh.uv_layers.new(name='Surface grain')
    uv.uv.foreach_set('vector', coords)

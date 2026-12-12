"""Bake original board faces and end grain, then cut and UV-map the timbers in metres."""
from math import pi
from pathlib import Path
from struct import pack
from zlib import compress, crc32

import bmesh
import bpy
import numpy as np
from mathutils import Vector


def noise(rng, width, height, columns, rows):
    """Smooth a coarse lattice over the requested bitmap."""
    grid = rng.uniform(-1, 1, (rows + 1, columns + 1))
    x = np.arange(width) * columns / width
    y = np.arange(height) * rows / height
    ix, iy = x.astype(int), y.astype(int)[:, None]
    tx, ty = x % 1, (y % 1)[:, None]
    tx, ty = tx * tx * (3 - 2 * tx), ty * ty * (3 - 2 * ty)
    lo = grid[iy, ix] * (1 - tx) + grid[iy, ix + 1] * tx
    hi = grid[iy + 1, ix] * (1 - tx) + grid[iy + 1, ix + 1] * tx
    return lo * (1 - ty) + hi * ty


def board_face(rng, width, height):
    # One broad, flat-sawn conifer flitch. Growth rings follow the cutting
    # plane, narrowing into elongated loops around occasional branch knots.
    x = (np.arange(width) / width)[None, :]
    y = (np.arange(height) / height)[:, None]
    drift = .009 * noise(rng, width, height, 3, 5)
    bend = .025 * np.sin(2 * pi * (x * .91 + .08)) + drift
    lateral = y + bend
    offset = .071 + .023 * np.cos(2 * pi * (x * .83 + .06))
    radial = np.hypot(lateral - .47, offset)
    phase = radial * 142 + .16 * np.sin(radial * 104) + .11 * np.sin(radial * 319)
    knot = np.zeros_like(phase)
    for cx, cy, rx, ry in [
        (.19, .26, .015, .014), (.68, .74, .022, .015), (.87, .40, .008, .012),
        (.39, .95, .018, .012), (.58, .10, .009, .012), (.15, .62, .012, .009),
    ]:
        d = np.hypot((x - cx) / rx, (y - cy) / ry)
        phase += 1.3 * np.exp(-.27 * d) * np.sin((y - cy) / ry * .45)
        knot += np.exp(-.52 * d ** 2) * (.48 + .44 * np.cos(d * 7) ** 2)
    latewood = ((1 + np.cos(phase * 2 * pi)) * .5) ** 4.2
    bands = noise(rng, width, height, 5, 44)
    fibres = noise(rng, width, height, 64, 420)
    tone = 3.6 * bands + 3.4 * fibres + 4.3 * noise(rng, width, height, 4, 9)
    tone += 1.65 * rng.normal(size=(height, width)) - 12.8 * latewood - 64 * knot
    return np.array([199, 164, 119]) + tone[..., None] * [1.0, 1.08, 1.13]


def end_face(rng, width, height):
    # The pith is offset so the small sawn ends include mostly partial arcs.
    x = np.arange(width)[None, :] / width - .34
    y = np.arange(height)[:, None] / height - .56
    r = np.hypot(x * 1.04, y) + .006 * noise(rng, width, height, 7, 6)
    angle = np.arctan2(y, x)
    latewood = ((1 + np.cos(2 * pi * (r * 79 + .18 * np.sin(100 * r)))) * .5) ** 3
    rays = (np.cos(angle * 59 + r * 11) * .5 + .5) ** 70
    saw = np.sin((x * .73 + y * .30) * width * 2.6)
    tone = 6.8 * noise(rng, width, height, 5, 5) - 19 * latewood - 4.2 * rays
    tone += 1.8 * saw + 2.5 * rng.normal(size=(height, width))
    return np.array([183, 147, 103]) + tone[..., None] * [1.02, 1.1, 1.13]


def roughness_image(directory, name, pixels):
    # Red and blue are constant in this ORM map. Index the unique RGB triples
    # exactly so the embedded PNG needs only one byte per pixel before deflate.
    normalized = np.float32(np.clip(pixels / 255, 0, 1))
    rgb = np.uint8(normalized * np.float32(255) + np.float32(.5))
    palette, indices = np.unique(rgb.reshape(-1, 3), axis=0, return_inverse=True)
    h, w = pixels.shape[:2]
    rows = indices.reshape(h, w).astype('uint8')

    def chunk(tag, payload):
        return pack('>I', len(payload)) + tag + payload + pack('>I', crc32(tag + payload))

    path = Path(directory) / (name + '.png')
    path.write_bytes(b'\x89PNG\r\n\x1a\n'
                     + chunk(b'IHDR', pack('>IIBBBBB', w, h, 8, 3, 0, 0, 0))
                     + chunk(b'PLTE', palette.tobytes())
                     + chunk(b'IDAT', compress(b''.join(b'\0' + row.tobytes() for row in rows), 9))
                     + chunk(b'IEND', b''))
    image = bpy.data.images.load(str(path))
    image.name = name
    image.colorspace_settings.name = 'Non-Color'
    image.pack()
    return image


def baked_image(directory, name, pixels):
    h, w = pixels.shape[:2]
    image = bpy.data.images.new(name, width=w, height=h, alpha=False)
    rgba = np.ones((h, w, 4), dtype=np.float32)
    rgba[:, :, :3] = np.clip(pixels / 255, 0, 1)
    image.pixels.foreach_set(rgba.ravel())
    image.file_format = 'JPEG'
    image.filepath_raw = str(Path(directory) / (name + '.jpg'))
    image.save()
    image.pack()
    return image

def baked_material(directory, name, pixels):
    image = baked_image(directory, name, pixels)
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    shader = material.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Roughness'].default_value = .78
    texture = material.node_tree.nodes.new('ShaderNodeTexImage')
    texture.image = image
    material.node_tree.links.new(texture.outputs['Color'], shader.inputs['Base Color'])
    return material


def zinc_sheet(directory):
    """A 100 mm repeat of small crystal facets with orientation-dependent sheen."""
    rng = np.random.default_rng(827)
    size, cells = 320, 34
    py, px = np.indices((size, size)) * cells / size
    bx, by = px.astype(int), py.astype(int)
    centers = rng.uniform(.05, .95, (cells, cells, 2))
    light = rng.uniform(-1, 1, (cells, cells))
    direction = rng.uniform(0, 2 * pi, (cells, cells))
    distances = np.full((size, size), np.inf)
    shade, facet = np.zeros_like(distances), np.zeros_like(distances)
    # Repeated neighbour indices give matching cells and facets at tile edges.
    for ox in (-1, 0, 1):
        for oy in (-1, 0, 1):
            ix, iy = (bx + ox) % cells, (by + oy) % cells
            dx = px - bx - ox - centers[iy, ix, 0]
            dy = py - by - oy - centers[iy, ix, 1]
            d = dx * dx + dy * dy
            closer = d < distances
            relative = np.arctan2(dy, dx) - direction[iy, ix]
            facet[closer] = np.cos(relative * 3)[closer]
            shade[closer] = light[iy, ix][closer]
            distances[closer] = d[closer]
    variation = shade * 5.8 + facet * 2.8
    color = np.array([184, 187, 182]) + variation[..., None]
    mat = baked_material(directory, 'Spangled zinc sheet', color)
    packed = np.empty((size, size, 3))
    packed[:, :, 0] = 255
    packed[:, :, 1] = 255 * (.405 + .054 * shade - .023 * facet)
    packed[:, :, 2] = 255 * .72
    maps = mat.node_tree.nodes.new('ShaderNodeTexImage')
    maps.image = roughness_image(directory, 'Zinc microfacet roughness and metallic', packed[::-1])
    channels = mat.node_tree.nodes.new('ShaderNodeSeparateColor')
    shader = mat.node_tree.nodes.get('Principled BSDF')
    mat.node_tree.links.new(maps.outputs['Color'], channels.inputs[0])
    mat.node_tree.links.new(channels.outputs['Green'], shader.inputs['Roughness'])
    mat.node_tree.links.new(channels.outputs['Blue'], shader.inputs['Metallic'])
    return mat


class Timber:
    def __init__(self, directory):
        rng = np.random.default_rng(23971)
        self.side = baked_material(directory, 'Planed softwood long grain', board_face(rng, 2048, 768))
        self.end = baked_material(directory, 'Sawn softwood end grain', end_face(rng, 448, 448))

    def box(self, name, center, size, grain_axis, parent, cuts=()):
        """Optional local half-planes clip runner entry bevels and outer corners."""
        mesh = bpy.data.meshes.new(name)
        bm = bmesh.new()
        bmesh.ops.create_cube(bm, size=1.0)
        for vert in bm.verts:
            for i in range(3):
                vert.co[i] *= size[i]
        for point, normal in cuts:
            result = bmesh.ops.bisect_plane(
                bm, geom=[*bm.verts, *bm.edges, *bm.faces],
                plane_co=point, plane_no=normal, clear_outer=True, dist=.000001)
            edges = [edge for edge in result['geom_cut']
                     if isinstance(edge, bmesh.types.BMEdge) and edge.is_boundary]
            if edges:
                bmesh.ops.holes_fill(bm, edges=edges, sides=0)
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=.00065, segments=1,
                        affect='EDGES', profile=.5)
        bm.to_mesh(mesh)
        bm.free()
        mesh.update()
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.collection.objects.link(obj)
        obj.parent, obj.location = parent, center
        mesh.materials.append(self.side)
        mesh.materials.append(self.end)
        grain = 'XYZ'.index(grain_axis)
        cross = [i for i in range(3) if i != grain]
        rng = np.random.default_rng(crc32(name.encode()))
        uv = mesh.uv_layers.new()
        # Each side of a board starts in a different patch of the same flitch.
        # UV spans use physical size; the saw-cut ends have their own mapping.
        offsets = rng.uniform(.02, .95, (3, 2, 2))
        for face in mesh.polygons:
            normal_axis = max(range(3), key=lambda i: abs(face.normal[i]))
            sign = int(face.normal[normal_axis] > 0)
            is_end = normal_axis == grain
            face.material_index = int(is_end)
            axes = cross if is_end else (grain, next(a for a in cross if a != normal_axis))
            span = (.48, .48) if is_end else (2.6, .83)
            shift = [offsets[normal_axis, sign, k] * (1 - size[a] / span[k])
                     for k, a in enumerate(axes)]
            for li in face.loop_indices:
                point = mesh.vertices[mesh.loops[li].vertex_index].co
                uv.data[li].uv = [(point[a] + size[a] / 2) / span[k] + shift[k]
                                  for k, a in enumerate(axes)]
        return obj

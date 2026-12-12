"""Bake original board faces and end grain, then cut and UV-map the timbers in metres."""
from math import pi
from pathlib import Path
from shutil import which
from struct import pack
from subprocess import run
from zlib import compress, crc32

import bmesh
import bpy
import numpy as np
from mathutils import Vector


class Softwood:
    """A cut through one trunk; each face samples the same rings and branch knots."""

    def __init__(self, name, size, grain):
        rng = np.random.default_rng(crc32(name.encode()))
        # Longitudinal, broad and thin axes of the stock.
        across = sorted((i for i in range(3) if i != grain), key=lambda i: size[i], reverse=True)
        self.axes = (grain, *across)
        self.pith = (rng.uniform(-.085, .085), rng.uniform(.018, .112) * rng.choice([-1, 1]))
        self.taper = rng.uniform(-.038, .038, 2)
        self.angle = rng.uniform(-pi, pi)
        # Each year's earlywood and latewood have a different width and density.
        widths = np.clip(rng.lognormal(np.log(.0036), .32, 240), .0015, .007)
        self.radii = np.r_[0, np.cumsum(widths)]
        self.contrast = rng.uniform(.55, 1.2, len(self.radii))
        shade = rng.uniform(-8, 7)
        self.colour = np.array([207., 179., 137.]) + shade * np.array([1.0, 1.17, 1.37])
        self.field = rng.uniform(-1, 1, (32, 32, 32))
        self.knots = []
        length, breadth = size[grain], size[across[0]]
        x = -length / 2 + rng.uniform(.05, .39)
        while x < length / 2:
            self.knots.append((x, rng.uniform(-.58, .58)*breadth, rng.uniform(.008, .031),
                               rng.uniform(.0045, .014), rng.uniform(-.9, .9)))
            x += .13 + rng.exponential(.32)

    def noise(self, x, y, z):
        # Continuous, repeatable fibre detail, also at the meeting of two cut faces.
        x0, y0, z0 = np.floor(x), np.floor(y), np.floor(z)
        tx, ty, tz = x - x0, y - y0, z - z0
        x0, y0, z0 = x0.astype(int), y0.astype(int), z0.astype(int)
        result = 0.
        for k in (0, 1):
            for j in (0, 1):
                edge = self.field[(z0+k)%32, (y0+j)%32, x0%32]
                next_edge = self.field[(z0+k)%32, (y0+j)%32, (x0+1)%32]
                result += (edge + tx * (next_edge - edge)) * (ty if j else 1-ty) * (tz if k else 1-tz)
        return result

    def sample(self, xyz, ends):
        x, y, z = (xyz[..., axis] for axis in self.axes)
        fibres = self.noise(x * 40, y * 670, z * 670)
        mottling = self.noise(x * 4.2, y * 42, z * 42)
        radius_y = y - self.pith[0] - x*self.taper[0] + .004*np.sin(x*5 + self.angle)
        radius_z = z - self.pith[1] - x*self.taper[1] + .002*np.sin(x*9 - self.angle)
        dark_knot = 0.
        for cx, cy, length, breadth, slope in self.knots:
            # A branch runs obliquely through the timber. Its mouth shifts between
            # inside and outside faces; surrounding fibres bend around its edge.
            u = (x - cx - 1.25*z) / length
            v = (y - cy - slope*z) / breadth - .24*np.tanh(u) + .12*np.sin(1.9*u)
            d = np.hypot(u, v*(1 + .24*np.tanh(u)))
            deflection = np.exp(-.23*d*d)
            radius_y -= 1.7*breadth * np.tanh(2*v) * deflection
            radius_z += .65*breadth * deflection
            outline = d + .1*mottling + .03*fibres
            core = np.clip((1.05-outline)/.28, 0, 1)
            # Local grain on the oblique branch section runs at a different
            # angle to the stem. A short dark resin streak sits off centre.
            branch = np.sin(10*v + 2.3*u + 2*np.sin(2*u-v)) + .42*fibres
            streak = np.exp(-((v-.19*u+.24)/.19)**2 - ((u-.18)/.51)**2)
            dark_knot += core * (28 + 8*branch + 30*streak)
            dark_knot += 13 * np.exp(-((outline-.96)/.15)**2)
        angle = np.arctan2(radius_y, radius_z)
        radius = np.hypot(radius_y, radius_z) * (1 + .029*np.sin(3*angle+self.angle))
        radius += .00045 * mottling
        year = np.searchsorted(self.radii, radius).clip(1, len(self.radii)-1)
        t = (radius-self.radii[year-1]) / (self.radii[year]-self.radii[year-1])
        latewood = ((1+np.cos(2*pi*(t-.78)))*.5)**2.1 * self.contrast[year]
        heart = np.exp(-(radius/.079)**2)
        tone = 6.3*mottling + 4.6*fibres - (18+5*ends)*latewood - dark_knot
        # The sawn end scatters light differently to the planed faces. Include
        # shallow saw strokes only where the surface cuts across the fibres.
        saw = self.noise(x*300, y*345 + z*220, z*13) if ends > .1 else 0.
        tone += ends * (-6.2 + 5.6*saw)
        colour = self.colour + tone[..., None]*[.91, 1.05, 1.14] - heart[..., None]*[.3, 4.4, 8.5]
        roughness = .69 + ends*.15 - .032*latewood + .02*mottling - .001*dark_knot
        return colour, roughness


def indexed_data_image(directory, name, pixels, filter_rows=False):
    # These linear data maps use at most 256 distinct RGB triples.
    # Index them exactly so the packed PNG retains each input byte.
    normalized = np.float32(np.clip(pixels / 255, 0, 1))
    rgb = np.uint8(normalized * np.float32(255) + np.float32(.5))
    palette, indices = np.unique(rgb.reshape(-1, 3), axis=0, return_inverse=True)
    assert len(palette) <= 256, name
    h, w = pixels.shape[:2]
    rows = indices.reshape(h, w).astype('uint8')
    filter_byte = b'\0'
    if filter_rows:
        # The PNG Sub predictor reduces correlation between neighbouring
        # fibre and finish samples without changing any palette index.
        rows[:, 1:] = np.diff(rows, axis=1)
        filter_byte = b'\1'

    def chunk(tag, payload):
        return pack('>I', len(payload)) + tag + payload + pack('>I', crc32(tag + payload))

    path = Path(directory) / (name + '.png')
    path.write_bytes(b'\x89PNG\r\n\x1a\n'
                     + chunk(b'IHDR', pack('>IIBBBBB', w, h, 8, 3, 0, 0, 0))
                     + chunk(b'PLTE', palette.tobytes())
                     + chunk(b'IDAT', compress(b''.join(filter_byte + row.tobytes() for row in rows), 9))
                     + chunk(b'IEND', b''))
    image = bpy.data.images.load(str(path))
    image.name = name
    image.colorspace_settings.name = 'Non-Color'
    image.pack()
    return image


def baked_image(directory, name, pixels, optimize_jpeg=False):
    h, w = pixels.shape[:2]
    image = bpy.data.images.new(name, width=w, height=h, alpha=False)
    rgba = np.ones((h, w, 4), dtype=np.float32)
    rgba[:, :, :3] = np.clip(pixels / 255, 0, 1)
    image.pixels.foreach_set(rgba.ravel())
    image.file_format = 'JPEG'
    path = Path(directory) / (name + '.jpg')
    image.filepath_raw = str(path)
    image.save()
    if optimize_jpeg and (tool := which('jpegtran')):
        # Optimize only the entropy tables. Reopen the actual JPEG so the
        # glTF exporter embeds its lossless-transcoded bytes without re-encoding.
        result = run([tool, '-copy', 'all', '-optimize', str(path)], capture_output=True)
        if result.returncode == 0 and len(result.stdout) < path.stat().st_size:
            path.write_bytes(result.stdout)
            bpy.data.images.remove(image)
            image = bpy.data.images.load(str(path))
            image.name = name
    image.pack()
    return image

def baked_material(directory, name, pixels, optimize_jpeg=False):
    image = baked_image(directory, name, pixels, optimize_jpeg)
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
    maps.image = indexed_data_image(directory, 'Zinc microfacet roughness and metallic', packed[::-1])
    channels = mat.node_tree.nodes.new('ShaderNodeSeparateColor')
    shader = mat.node_tree.nodes.get('Principled BSDF')
    mat.node_tree.links.new(maps.outputs['Color'], channels.inputs[0])
    mat.node_tree.links.new(channels.outputs['Green'], shader.inputs['Roughness'])
    mat.node_tree.links.new(channels.outputs['Blue'], shader.inputs['Metallic'])
    return mat


def wood_finish(material, directory, atlas_width, atlas_height, roughness):
    """A tangent-space fibre tile and a coarse cut-specific roughness atlas."""
    nodes = material.node_tree.nodes
    links = material.node_tree.links
    shader = nodes.get('Principled BSDF')
    h, w = roughness.shape
    # Box-filter the finish map. Keep the original UV footprint at the top
    # and right edges when its dimensions are not multiples of four.
    reduced_h, reduced_w = (h+3)//4, (w+3)//4
    rows = np.arange(reduced_h) * h // reduced_h
    columns = np.arange(reduced_w) * w // reduced_w
    summed = np.add.reduceat(np.add.reduceat(roughness.astype(np.uint32), rows, axis=0), columns, axis=1)
    count = np.diff(np.r_[rows, h])[:, None] * np.diff(np.r_[columns, w])
    packed = np.zeros((reduced_h, reduced_w, 3), dtype=np.uint8)
    packed[:, :, 0] = 255
    packed[:, :, 1] = np.rint(summed / count)
    finish = nodes.new('ShaderNodeTexImage')
    finish.image = indexed_data_image(directory, 'Wood cut finish', packed[::-1], filter_rows=True)
    channels = nodes.new('ShaderNodeSeparateColor')
    links.new(finish.outputs['Color'], channels.inputs[0])
    links.new(channels.outputs['Green'], shader.inputs['Roughness'])
    links.new(channels.outputs['Blue'], shader.inputs['Metallic'])

    # A small periodic height field follows the length of the fibres. Heights
    # are in millimetres, distinct from growth rings already in the base colour.
    size, span_mm = 256, 80
    rng = np.random.default_rng(5472)
    y, x = np.indices((size, size))

    def periodic_field(nx, ny):
        gx, gy = x*nx/size, y*ny/size
        ix, iy = gx.astype(int), gy.astype(int)
        u, v = gx-ix, gy-iy
        u, v = u*u*(3-2*u), v*v*(3-2*v)
        lattice = rng.uniform(-1, 1, (ny, nx))
        bottom = lattice[iy, ix]*(1-u) + lattice[iy, (ix+1)%nx]*u
        top = lattice[(iy+1)%ny, ix]*(1-u) + lattice[(iy+1)%ny, (ix+1)%nx]*u
        return bottom*(1-v) + top*v

    height = .027*periodic_field(13, 98) + .014*periodic_field(26, 64) + .015*periodic_field(76, 66)
    dx = (np.roll(height, 1, axis=1) - np.roll(height, -1, axis=1)) * size/(2*span_mm)
    dy = (np.roll(height, 1, axis=0) - np.roll(height, -1, axis=0)) * size/(2*span_mm)
    normals = np.stack((dx, dy, np.ones_like(dx)), axis=-1)
    normals /= np.linalg.norm(normals, axis=-1, keepdims=True)
    fibre = nodes.new('ShaderNodeTexImage')
    fibre.image = indexed_data_image(directory, 'Fine wood fibres', (normals[::-1]+1)*127.5, filter_rows=True)
    mapping = nodes.new('ShaderNodeMapping')
    mapping.inputs['Scale'].default_value = (atlas_width/(.080*410), atlas_height/(.080*860), 1)
    links.new(nodes.new('ShaderNodeTexCoord').outputs['UV'], mapping.inputs['Vector'])
    links.new(mapping.outputs['Vector'], fibre.inputs['Vector'])
    normal = nodes.new('ShaderNodeNormalMap')
    links.new(fibre.outputs['Color'], normal.inputs['Color'])
    links.new(normal.outputs['Normal'], shader.inputs['Normal'])


class Timber:
    def __init__(self, directory):
        self.directory = directory
        self.boards = []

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
        grain = 'XYZ'.index(grain_axis)
        planes = [(Vector(base)*sign, size[axis]/2)
                  for axis, base in enumerate(np.eye(3)) for sign in (-1, 1)]
        for point, normal in cuts:
            normal = Vector(normal).normalized()
            planes.append((normal, normal.dot(Vector(point))))
        self.boards.append((obj, Softwood(name, size, grain), planes))
        return obj

    def finish(self):
        """Lay out the sawn faces once, after the drilled holes and nail seats exist."""
        gutter = 6
        atlas_width = 1536
        charts = []
        for obj, timber, planes in self.boards:
            mesh = obj.data
            uv = mesh.uv_layers.active or mesh.uv_layers.new()
            cuts = [[] for _ in planes]
            for face in mesh.polygons:
                # At small bevels two cut planes meet. Shallow nail seats stay
                # with the surrounding plank face, including their steep rims.
                distances = [abs(n.dot(face.center)-offset) for n, offset in planes]
                near = min(distances) + .0009
                candidates = (i for i, distance in enumerate(distances) if distance <= near)
                nearest = max(candidates, key=lambda i: face.normal.dot(planes[i][0]))
                cuts[nearest].extend(face.loop_indices)
            for (normal, offset), loops in zip(planes, cuts):
                if not loops:
                    continue
                n = np.array(normal)
                grain = np.eye(3)[timber.axes[0]]
                ends = abs(n @ grain)
                axis_u = np.eye(3)[timber.axes[1]] if ends > .999 else grain - n*(n @ grain)
                axis_u /= np.linalg.norm(axis_u)
                axis_v = np.cross(n, axis_u)
                positions = np.array([mesh.vertices[mesh.loops[i].vertex_index].co for i in loops])
                coords = np.stack((positions @ axis_u, positions @ axis_v), axis=1)
                start = coords.min(axis=0)
                # Allocate more texels across the annual rings than along a board.
                density = np.array([410 + 470*ends, 860])
                pixels = (coords-start) * density
                width, height = np.ceil(pixels.max(axis=0)).astype(int) + 1 + 2*gutter
                plane = n * offset
                charts.append((width, height, timber, ends, plane, axis_u, axis_v, start, density,
                               uv, loops, pixels))

        # Pack the longest strips into horizontal shelves. Shared texture and
        # padded borders keep the close-up and mipmapped distant model identical.
        shelves, layout = [], []
        atlas_height = 0
        for chart in sorted(charts, key=lambda chart: (-chart[1], -chart[0])):
            width, height = chart[:2]
            shelf = next((s for s in shelves if s[0]+width <= atlas_width and height <= s[2]), None)
            if shelf is None:
                shelf = [0, atlas_height, height]
                shelves.append(shelf)
                atlas_height += height
            layout.append((shelf[0], shelf[1], chart))
            shelf[0] += width

        atlas = np.empty((atlas_height, atlas_width, 3), dtype=np.uint8)
        atlas[:] = (203, 174, 132)
        roughness = np.full((atlas_height, atlas_width), 176, dtype=np.uint8)
        for left, bottom, chart in layout:
            width, height, timber, ends, plane, axis_u, axis_v, start, density, uv, loops, pixels = chart
            y, x = np.indices((height, width))
            s = (x-gutter)/density[0] + start[0]
            t = (y-gutter)/density[1] + start[1]
            xyz = plane + s[..., None]*axis_u + t[..., None]*axis_v
            colour, finish = timber.sample(xyz, ends)
            atlas[bottom:bottom+height, left:left+width] = np.uint8(np.clip(colour, 0, 255))
            roughness[bottom:bottom+height, left:left+width] = np.rint(255*finish)
            uv_coords = (pixels + [left+gutter+.5, bottom+gutter+.5]) / [atlas_width, atlas_height]
            for li, coord in zip(loops, uv_coords):
                uv.data[li].uv = coord

        material = baked_material(self.directory, 'Sawn and planed softwood', atlas, optimize_jpeg=True)
        wood_finish(material, self.directory, atlas_width, atlas_height, roughness)
        for obj, _, _ in self.boards:
            obj.data.materials.clear()
            obj.data.materials.append(material)

"""Original unbranded wheel stop, in metres. Build with Blender --background --python."""
import argparse
import json
import math
from pathlib import Path
from struct import pack
import sys
from tempfile import TemporaryDirectory
from zlib import crc32, compress

import bmesh
import bpy
import numpy as np
from mathutils import Vector

HERE = Path(__file__).resolve().parent
SPEC = json.loads((HERE / 'profile.json').read_text())
PROFILE = SPEC['frontProfileMm'][:-1]
HALF_LENGTH = SPEC['lengthMm'] / 2
HALF_WIDTH = max(z for z, _ in PROFILE)
MM = .001
RUBBER_TILE = 48 * MM


def mesh(name, points, faces):
    data = bpy.data.meshes.new(name)
    data.from_pydata([tuple(c * MM for c in p) for p in points], [], faces)
    bm = bmesh.new()
    bm.from_mesh(data)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.to_mesh(data)
    bm.free()
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    return obj


def loft(name, rings):
    count = len(rings[0])
    faces = [tuple(reversed(range(count)))]
    for row in range(len(rings) - 1):
        first = row * count
        for i in range(count):
            a, b = first + i, first + (i + 1) % count
            faces.append((a, b, b + count, a + count))
    last = (len(rings) - 1) * count
    faces.append(tuple(last + i for i in range(count)))
    return mesh(name, [point for ring in rings for point in ring], faces)


def empty(name, parent=None):
    group = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(group)
    group.parent = parent
    return group


def difference(obj, tool):
    cutter = obj.modifiers.new(tool.name, 'BOOLEAN')
    cutter.object = tool
    cutter.operation = 'DIFFERENCE'
    cutter.solver = 'EXACT'
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=cutter.name)
    bpy.data.objects.remove(tool, do_unlink=True)


def half_length_at(width, height):
    if height < 29:
        return HALF_LENGTH - (HALF_WIDTH - width)
    # The end bevel is longer than the longitudinal side bevel in the factory drawing.
    return HALF_LENGTH - (HALF_WIDTH - width) * 1.21


def rounded_rectangle(x, y, radius):
    result = []
    for sx, sy, start in [(1, 1, 0), (-1, 1, 90), (-1, -1, 180), (1, -1, 270)]:
        for k in range(7):
            a = math.radians(start + 90 * k / 6)
            result.append((sx*(x-radius) + radius*math.cos(a), sy*(y-radius) + radius*math.sin(a)))
    return result


def housing():
    rings = []
    for width, height in PROFILE:
        half = half_length_at(width, height)
        radius = 3.5 - .011 * height
        rings.append([(x, y, height) for x, y in rounded_rectangle(half, width, radius)])
    stock = loft('BODY', rings)
    for x in SPEC['fixingXMm']:
        # Shoulder supports the washer. The lower bore is open all the way through the sole.
        shank = SPEC['boreRadiusMm']
        exit_radius = SPEC['exitRadiusMm']
        well = SPEC['counterboreRadiusMm']
        seat = SPEC['seatHeightMm']
        lip = SPEC['mouthRadiusMm']
        section = [(exit_radius, -2), (exit_radius, 0), (shank, .5), (shank, seat-.4),
                   (shank+.4, seat), (well-.5, seat), (well, seat+.5),
                   (well, 98.8), (lip, 100), (lip, 103)]
        rings = [[(x + r*math.cos(a*math.tau/72), r*math.sin(a*math.tau/72), h)
                  for a in range(72)] for r, h in section]
        difference(stock, loft('Stepped bore', rings))
    return stock


def rounded_polygon(points, clip=2.2):
    outline = []
    for i, corner in enumerate(points):
        start, end, corner = Vector(points[i-1]), Vector(points[(i+1) % len(points)]), Vector(corner)
        before = corner + (start-corner).normalized()*clip
        after = corner + (end-corner).normalized()*clip
        for j in range(6):
            f = j/5
            outline.append(before*(1-f)**2 + 2*corner*f*(1-f) + after*f*f)
    return outline


def inserts(stock, holder, material):
    # Side and end patches occupy actual moulded recesses, including the
    # trapezoidal patches towards the two ends. All dimensions here are mm.
    def patch(name, axis, sign, outline):
        w0, h0 = PROFILE[5]
        w1, h1 = PROFILE[6]
        if axis == 'end':
            w0, w1 = half_length_at(w0, h0), half_length_at(w1, h1)
        slope = (w1-w0)/(h1-h0)
        rise = math.hypot(1, slope)
        normal = Vector((0, sign, -slope) if axis == 'side' else (sign, 0, -slope)).normalized()
        corners = [Vector((s,h*rise)) for s,h in outline]
        # Offset in the plane of the moulding, including on the diagonal end
        # marks. Each inset corner lies the same distance from both edges.
        inward = []
        for i, point in enumerate(corners):
            edge = (corners[(i+1) % len(corners)]-point).normalized()
            inward.append(Vector((-edge.y,edge.x)))
        miters = [(inward[i-1]+n)/(1+inward[i-1].dot(n)) for i,n in enumerate(inward)]

        def ring(clearance, depth):
            result = []
            points = [p+clearance*m for p,m in zip(corners,miters)]
            for s, along in rounded_polygon(points, clip=2.6-clearance):
                h = along/rise
                w = sign*(w0 + slope*(h-h0))
                p = Vector((s,w,h) if axis == 'side' else (w,s,h))
                result.append(p + depth*normal)
            return result

        # The narrow rubber lip visible in the product photo slopes into a
        # flat-bottomed seat. The lower straight wall leaves a small reveal
        # around the film. Extend the cutter past the skin for a clean edge.
        seat_depth = -1.60
        difference(stock, loft('Moulded reflector seat',
                               [ring(1.10,seat_depth), ring(1.10,-.72), ring(-.55,.36)]))
        obj = loft(name, [ring(1.40,seat_depth),ring(1.40,-.76)])
        obj.data.materials.append(material)
        obj.parent = holder

    for sign, side in [(-1,'FRONT'),(1,'REAR')]:
        for index, cx in enumerate([-728,-364,0,364,728], start=1):
            if cx == 728:
                shape = [(653,44),(803,44),(771,86),(653,86)]
            elif cx == -728:
                shape = [(-803,44),(-653,44),(-653,86),(-771,86)]
            else:
                shape = [(cx-74,44),(cx+74,44),(cx+74,86),(cx-74,86)]
            patch(f'{side}_MARK_{index:02}', 'side', sign, shape)
        patch(('LEFT' if sign<0 else 'RIGHT')+'_END_MARK', 'end', sign,
              [(-54,44),(54,44),(28,86),(-28,86)])


def texture(directory, name, rgb, colorspace):
    # Palette data stays lossless for the limited-colour retroreflective pattern.
    # Use ordinary lossless RGB for detailed random rubber normals.
    def chunk(tag, value):
        return pack('>I', len(value)) + tag + value + pack('>I', crc32(tag+value))
    rgb = np.uint8(np.clip(np.rint(rgb), 0, 255))
    h, w, _ = rgb.shape
    palette, indices = np.unique(rgb.reshape(-1,3), axis=0, return_inverse=True)
    indexed = len(palette) <= 256
    raw = indices.reshape(h,w).astype(np.uint8) if indexed else rgb
    # Try the horizontal and vertical PNG predictors without changing any texels.
    candidates = []
    for kind in (0,1,2):
        rows = raw.copy()
        if kind == 1:
            rows[:,1:] -= raw[:,:-1]
        if kind == 2:
            rows[1:] -= raw[:-1]
        candidates.append(compress(b''.join(bytes([kind])+row.tobytes() for row in rows),9))
    data = chunk(b'IHDR',pack('>2I5B',w,h,8,3 if indexed else 2,0,0,0))
    if indexed:
        data += chunk(b'PLTE',palette.tobytes())
    path = Path(directory)/(name+'.png')
    path.write_bytes(b'\x89PNG\r\n\x1a\n'+data+chunk(b'IDAT',min(candidates,key=len))+chunk(b'IEND',b''))
    img = bpy.data.images.load(str(path))
    img.name = name
    img.colorspace_settings.name = colorspace
    img.pack()
    return img


def material(name, roughness):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get('Principled BSDF')
    shader.inputs['Roughness'].default_value = roughness
    return mat, shader


def attach_texture(mat, image, target):
    node = mat.node_tree.nodes.new('ShaderNodeTexImage')
    node.image = image
    mat.node_tree.links.new(node.outputs['Color'], target)


def periodic_noise(rng, size, cells):
    """Smooth, repeating variation at a larger scale than individual grains."""
    y, x = (np.indices((size, size)) + .5) * cells / size
    iy, ix = y.astype(int), x.astype(int)
    fy, fx = y - iy, x - ix
    fy, fx = fy*fy*(3-2*fy), fx*fx*(3-2*fx)
    samples = rng.normal(0, 1, (cells, cells))
    upper = samples[iy, ix]*(1-fx) + samples[iy, (ix+1)%cells]*fx
    lower = samples[(iy+1)%cells, ix]*(1-fx) + samples[(iy+1)%cells, (ix+1)%cells]*fx
    return upper*(1-fy) + lower*fy


def rubber(directory):
    # Most recycled crumb lies flush in a compressed binder. Sparse depressions
    # remain distinct from both the fine skin and the larger grain boundaries.
    rng = np.random.default_rng(4271)
    size, cells = 320, 42
    py, px = (np.indices((size,size))+.5) * cells/size
    iy, ix = py.astype(int), px.astype(int)
    centers = rng.uniform(.12,.88,(cells,cells,2))
    shades = rng.normal(0,3.3,(cells,cells))
    first, second = np.full(px.shape,np.inf), np.full(px.shape,np.inf)
    chip = np.zeros(px.shape)
    for v in (-1,0,1):
        for u in (-1,0,1):
            gy,gx = (iy+v)%cells,(ix+u)%cells
            d = (px-ix-u-centers[gy,gx,0])**2 + (py-iy-v-centers[gy,gx,1])**2
            take = d < first
            second = np.minimum(second,np.where(take,first,d))
            chip = np.where(take,shades[gy,gx],chip)
            first = np.minimum(first,d)
    seam = np.exp(-12*(np.sqrt(second)-np.sqrt(first)))
    micro = rng.normal(0,1,px.shape)
    binder = periodic_noise(rng, size, 9)
    seeds = np.where(micro < -2.75, 1.0, 0.0)
    pores = seeds.copy()
    for axis in (0,1):
        pores += .45*(np.roll(seeds,1,axis=axis) + np.roll(seeds,-1,axis=axis))
    level = 37 + 1.8*binder + .56*chip - 1.7*seam + 1.25*micro - 8*pores
    mat, shader = material('Moulded recycled rubber', .75)
    colour = np.stack((level-.5,level,level+1),axis=-1)
    attach_texture(mat,texture(directory,'Rubber binder and crumb',colour,'sRGB'),shader.inputs['Base Color'])
    relief = .008*chip - .021*seam + .0085*micro - .075*pores
    step = RUBBER_TILE / MM / size
    nx = -(np.roll(relief,-1,axis=1)-np.roll(relief,1,axis=1))/(2*step)
    ny = (np.roll(relief,-1,axis=0)-np.roll(relief,1,axis=0))/(2*step)
    normals = np.stack((nx,ny,np.ones_like(nx)),axis=-1)
    normals /= np.linalg.norm(normals,axis=-1,keepdims=True)
    bump = mat.node_tree.nodes.new('ShaderNodeNormalMap')
    attach_texture(mat,texture(directory,'Rubber microrelief',(normals+1)*127.5,'Non-Color'),bump.inputs['Color'])
    mat.node_tree.links.new(bump.outputs['Normal'],shader.inputs['Normal'])
    return mat


def reflector(directory):
    # Daylight appearance of the fine irregular stipple in the yellow markings.
    # The outer film carries the highlight. The reflective grains do not emit.
    rng = np.random.default_rng(682)
    size = 144
    grain = rng.normal(0, 1, (size, size))
    light = 3*grain + 7*periodic_noise(rng, size, 45)
    colours = np.stack((233+light*.62,143+light,10+light*.25),axis=-1)
    mat, shader = material('Yellow reflective film', .39)
    attach_texture(mat, texture(directory,'Reflective stipple',colours,'sRGB'),shader.inputs['Base Color'])
    return mat


def surface_uv(obj, size):
    # Planar faces use their natural physical axes. Cylindrical bore walls share
    # a cylindrical unwrap, so the rubber grains continue around the holes.
    uv = obj.data.uv_layers.new(name='Surface metres')
    for poly in obj.data.polygons:
        normal = poly.normal
        hole = next((x*MM for x in SPEC['fixingXMm']
                     if math.hypot(poly.center.x-x*MM,poly.center.y)<.018 and abs(normal.z)<.95), None)
        if hole is None:
            tangent = Vector((1,0,0)) if abs(normal.x)<.85 else Vector((0,1,0))
            tangent = (tangent-normal*normal.dot(tangent)).normalized()
            across = normal.cross(tangent)
        else:
            # One turn must land on exactly the same repeat, including along
            # the moulded lip at the top of each bore.
            mid = math.atan2(poly.center.y,poly.center.x-hole)
            radius = math.hypot(poly.center.x-hole,poly.center.y)
            repeats = max(1, round(math.tau*radius/size))
        for i in poly.loop_indices:
            p = obj.data.vertices[obj.data.loops[i].vertex_index].co
            if hole is None:
                u,v = p.dot(tangent),p.dot(across)
            else:
                angle = math.atan2(p.y,p.x-hole)
                angle = mid + (angle-mid+math.pi)%math.tau-math.pi
                u,v = size*repeats*angle/math.tau,p.z
            uv.data[i].uv = (u/size,v/size)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--out', type=Path, required=True)
    args = parser.parse_args(sys.argv[sys.argv.index('--')+1:])
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system = 'METRIC'
    with TemporaryDirectory() as directory:
        root = empty('WHEEL_STOP')
        stock = housing()
        stock.parent = root
        marks = empty('REFLECTORS',root)
        inserts(stock, marks, reflector(directory))
        stock.data.materials.clear()
        stock.data.materials.append(rubber(directory))
        for face in stock.data.polygons:
            face.material_index = 0
        surface_uv(stock, RUBBER_TILE)
        for obj in marks.children:
            surface_uv(obj, .012)
        args.out.parent.mkdir(parents=True, exist_ok=True)
        bpy.ops.export_scene.gltf(filepath=str(args.out), export_format='GLB',
                                  export_yup=True, export_texcoords=True, export_normals=True)


if __name__ == '__main__':
    main()

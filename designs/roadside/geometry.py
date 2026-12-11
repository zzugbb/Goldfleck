"""Mesh and material helpers for the roadside assets, in Blender's metre space."""

from math import cos, sin, tau

import bpy
from mathutils import Vector


def color(value):
    rgb = [int(value[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple(v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4 for v in rgb) + (1,)


def material(name, tint, roughness, metal=0, diffuse=None, normal=None, *, relief=.62):
    item = bpy.data.materials.new(name)
    item.use_nodes = True
    nodes = item.node_tree.nodes
    links = item.node_tree.links
    shader = nodes.get('Principled BSDF')
    shader.inputs['Base Color'].default_value = color(tint)
    shader.inputs['Roughness'].default_value = roughness
    shader.inputs['Metallic'].default_value = metal
    if diffuse:
        texture = nodes.new('ShaderNodeTexImage')
        texture.image = diffuse
        links.new(texture.outputs['Color'], shader.inputs['Base Color'])
    if normal:
        texture = nodes.new('ShaderNodeTexImage')
        texture.image = normal
        reader = nodes.new('ShaderNodeNormalMap')
        reader.inputs['Strength'].default_value = relief
        links.new(texture.outputs['Color'], reader.inputs['Color'])
        links.new(reader.outputs['Normal'], shader.inputs['Normal'])
    return item


def group(name, parent=None, at=(0, 0, 0)):
    obj = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(obj)
    obj.parent = parent
    obj.location = at
    return obj


def mesh(name, parent, vertices, faces, mat, *, uv_scale=None, uv_faces=None, smooth=False):
    data = bpy.data.meshes.new(name)
    data.from_pydata(vertices, [], faces)
    data.update()
    obj = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(obj)
    obj.parent = parent
    data.materials.append(mat)
    for face in data.polygons:
        face.use_smooth = smooth
    if uv_scale or uv_faces:
        uv = data.uv_layers.new(name='Surface')
        for face in data.polygons:
            axis = max(range(3), key=lambda i: abs(face.normal[i]))
            u, v = ((1, 2), (0, 2), (0, 1))[axis]
            for index, loop in enumerate(face.loop_indices):
                point = data.vertices[data.loops[loop].vertex_index].co
                uv.data[loop].uv = uv_faces[face.index][index] if uv_faces else (point[u] / uv_scale, point[v] / uv_scale)
    return obj


def bevel(obj, width, segments=2):
    if width <= 0:
        return obj
    rounded = obj.modifiers.new('Edge radius', 'BEVEL')
    rounded.width = width
    rounded.segments = segments
    normals = obj.modifiers.new('Weighted surface normals', 'WEIGHTED_NORMAL')
    normals.keep_sharp = True
    return obj


def box(name, parent, at, size, mat, radius=0, uv=None):
    hx, hy, hz = (d / 2 for d in size)
    x, y, z = at
    vertices = [(x + dx, y + dy, z + dz) for dz in (-hz, hz)
                for dx, dy in ((-hx, -hy), (hx, -hy), (hx, hy), (-hx, hy))]
    faces = [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    return bevel(mesh(name, parent, vertices, faces, mat, uv_scale=uv), radius)


def sweep(name, parent, rings, mat, *, uv=None, smooth=False, cap=True):
    stride = len(rings[0])
    faces = []
    if cap:
        faces.append(tuple(reversed(range(stride))))
    for offset in range(0, (len(rings) - 1) * stride, stride):
        for i in range(stride):
            j = (i + 1) % stride
            faces.append((offset + i, offset + j, offset + j + stride, offset + i + stride))
    if cap:
        faces.append(tuple(range((len(rings) - 1) * stride, len(rings) * stride)))
    obj = mesh(name, parent, [vertex for ring in rings for vertex in ring], faces, mat, uv_scale=uv, smooth=smooth)
    if smooth and cap:
        obj.data.polygons[0].use_smooth = False
        obj.data.polygons[-1].use_smooth = False
    return obj


def revolved(name, parent, at, profile, mat, *, sides=48, smooth=True, uv=None):
    x, y = at
    rings = [[(x + radius * cos(i * tau / sides), y + radius * sin(i * tau / sides), height)
              for i in range(sides)] for height, radius in profile]
    return sweep(name, parent, rings, mat, uv=uv, smooth=smooth)


def tube(name, parent, points, radii, mat, *, sides=20):
    points = [Vector(point) for point in points]
    rings = []
    for i, point in enumerate(points):
        tangent = (points[min(i + 1, len(points) - 1)] - points[max(i - 1, 0)]).normalized()
        across = tangent.cross(Vector((1, 0, 0))).normalized() if abs(tangent.x) < .88 else tangent.cross(Vector((0, 1, 0))).normalized()
        normal = tangent.cross(across)
        rings.append([point + radii[i] * (across * cos(j * tau / sides) + normal * sin(j * tau / sides))
                      for j in range(sides)])
    return sweep(name, parent, rings, mat, smooth=True)


def punch(obj, tool):
    modifier = obj.modifiers.new('Through hole', 'BOOLEAN')
    modifier.operation = 'DIFFERENCE'
    modifier.object = tool
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    bpy.data.objects.remove(tool, do_unlink=True)


def instance(source, parent, name, at, angle=0):
    root = group(name, parent, at)
    root.rotation_euler.z = angle
    def copy_children(original, target):
        for child in original.children:
            duplicate = child.copy()
            bpy.context.collection.objects.link(duplicate)
            duplicate.parent = target
            copy_children(child, duplicate)

    copy_children(source, root)
    return root

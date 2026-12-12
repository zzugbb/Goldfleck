"""Build the unbranded two-tier pallet collar case in metres and export a GLB."""
import argparse
import math
import sys
import tempfile
from pathlib import Path

import bpy
import numpy as np
from mathutils import Vector

HERE = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(HERE))

from collar import build_collars, make_mesh
from wood import Timber, zinc_sheet


def group(name, parent=None):
    obj = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(obj)
    obj.parent = parent
    return obj


def metal(name, rgb, roughness, metallic):
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*rgb, 1)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (*rgb, 1)
    bsdf.inputs['Metallic'].default_value = metallic
    bsdf.inputs['Roughness'].default_value = roughness
    return mat


def corner_clips(center, size):
    """24 mm plan-view clips pass through all timbers at the four outer corners."""
    cuts = []
    for sx in (-1, 1):
        for sy in (-1, 1):
            limit = .6 + .4 - .024 - sx * center[0] - sy * center[1]
            if limit < (size[0] + size[1]) / 2 - 1e-6:
                cuts.append(((sx * limit, 0, 0), Vector((sx, sy, 0)).normalized()))
    return cuts


NAIL_SIDES = 24
SEAT_DEPTH = .0005


def nail_steel(directory):
    """A light chequer from the heading die, fading before the smooth rolled lip."""
    mat = metal('Drawn steel pallet nails', (.21, .205, .194), .42, .78)
    size = 96
    y, x = (np.indices((size, size)) + .5) / size - .5
    # Two sets of shallow grooves on a nominal 8 mm head. Work in mm so the
    # slope, and hence the normal, represents the depth of the actual imprint.
    pitch = .83
    marks = [(.5 + .5 * np.cos(math.tau * (x + sign*y) * 8 / (math.sqrt(2)*pitch)))**5
             for sign in (-1, 1)]
    fade = np.clip((.43 - np.hypot(x, y)) / .10, 0, 1)
    height = -.055 * fade * (1 - (1 - marks[0]) * (1 - marks[1]))
    dy, dx = np.gradient(height, 8 / size)
    normal = np.stack((-dx, -dy, np.ones_like(dx)), axis=-1)
    normal /= np.linalg.norm(normal, axis=-1, keepdims=True)
    pixels = np.ones((size, size, 4), dtype=np.float32)
    pixels[:, :, :3] = .5 + .5 * normal
    image = bpy.data.images.new('Cold-formed nail face', width=size, height=size, alpha=False)
    image.colorspace_settings.name = 'Non-Color'
    image.pixels.foreach_set(pixels.ravel())
    image.file_format = 'PNG'
    image.filepath_raw = str(Path(directory) / 'nail-face.png')
    image.save()
    image.pack()
    nodes = mat.node_tree.nodes
    tex = nodes.new('ShaderNodeTexImage')
    tex.image = image
    bump = nodes.new('ShaderNodeNormalMap')
    mat.node_tree.links.new(tex.outputs['Color'], bump.inputs['Color'])
    mat.node_tree.links.new(bump.outputs['Normal'], nodes.get('Principled BSDF').inputs['Normal'])
    return mat


def lathe(vertices, faces, x, y, profile):
    """Append a closed surface of revolution from bottom to top."""
    start = len(vertices)
    for radius, z in profile:
        for i in range(NAIL_SIDES):
            angle = math.tau * i / NAIL_SIDES
            vertices.append((x + radius * math.cos(angle), y + radius * math.sin(angle), z))
    faces.append(tuple(start + i for i in reversed(range(NAIL_SIDES))))
    for ring in range(len(profile) - 1):
        lo = start + ring * NAIL_SIDES
        for i in range(NAIL_SIDES):
            j = (i + 1) % NAIL_SIDES
            faces.append((lo + i, lo + j, lo + j + NAIL_SIDES, lo + i + NAIL_SIDES))
    top = start + (len(profile) - 1) * NAIL_SIDES
    faces.append(tuple(top + i for i in range(NAIL_SIDES)))


def nail_mesh(length, head, shank, material):
    # Model the embedded shank at nominal diameter; the three lengths share
    # their geometry across every board. The small dish is visible in its seat.
    radius = head / 2
    profile = [(.0001, -length - SEAT_DEPTH), (shank / 2, .0035 - length - SEAT_DEPTH),
               (shank / 2, -.0015), (radius * .94, -.0011), (radius, -.00069),
               (radius * .87, -SEAT_DEPTH), (radius * .34, -.00052)]
    vertices, faces = [], []
    lathe(vertices, faces, 0, 0, profile)
    mesh = make_mesh('Pallet nail %d mm' % round(length * 1000), vertices, faces, material)
    uv = mesh.uv_layers.new(name='Heading die')
    for poly in mesh.polygons:
        for li in poly.loop_indices:
            x, y, z = mesh.vertices[mesh.loops[li].vertex_index].co
            # The buried shank only samples the unmarked margin of the stamp.
            if poly.normal.z > .75:
                uv.data[li].uv = (.5 + x / head, .5 + y / head)
            else:
                uv.data[li].uv = (.5 + x / head, .025 + .009*y/head + .01*z/length)
    return mesh


def seat_heads(board, nails, sign):
    """Compress the entry face around each installed head in this board."""
    vertices, faces = [], []
    board_face = sign * .011
    for x, y, diameter in nails:
        radius = diameter / 2
        # A tapered seat closes against the underside of the head. At the
        # surface its lip extends less than a millimetre beyond the steel.
        profile = [(radius * .88, -.0011), (radius, -.00069),
                   (radius + .0008, 0), (radius + .0008, .002)]
        local = [(r, board_face + sign * h) for r, h in profile]
        lathe(vertices, faces, x - board.location.x, y - board.location.y,
              local if sign > 0 else list(reversed(local)))
    mesh = make_mesh('Temporary nail seats', vertices, faces)
    cutter = bpy.data.objects.new('Temporary nail seats', mesh)
    bpy.context.collection.objects.link(cutter)
    cutter.parent = board
    mod = board.modifiers.new('Form pressed wood seats', 'BOOLEAN')
    mod.operation, mod.object, mod.solver = 'DIFFERENCE', cutter, 'EXACT'
    bpy.context.view_layer.objects.active = board
    bpy.ops.object.modifier_apply(modifier=mod.name)
    bpy.data.objects.remove(cutter, do_unlink=True)
    bpy.data.meshes.remove(mesh)


def nail_pattern(parent, deck, runners, steel):
    heads = group('PALLET_NAILS', parent)
    nails = {length: nail_mesh(length, head, shank, steel)
             for length, head, shank in [(.09, .0081, .0034), (.07, .0081, .0034), (.04, .0063, .0028)]}
    seats = {board: [] for board in [*deck, *runners]}

    def head(length, x, y, underside=False):
        board = min(runners if underside else deck, key=lambda obj: abs(obj.location.y - y))
        seats[board].append((x, y, .0063 if length == .04 else .0081))
        obj = bpy.data.objects.new('Pallet nail %02d' % (len(heads.children) + 1), nails[length])
        bpy.context.collection.objects.link(obj)
        obj.parent = heads
        obj.location = (x, y, 0 if underside else .144)
        # Whole rim segments preserve the registration with the pressed seat.
        obj.rotation_euler.z = (len(heads.children) * 7 % NAIL_SIDES) * math.tau / NAIL_SIDES
        if underside:
            obj.rotation_euler.x = math.pi

    for row, stringer_x in enumerate((-.5275, 0, .5275)):
        rev = -1 if row == 2 else 1
        for side in (-1, 1):
            # End deck boards span beyond the blocks; their fourth, shorter
            # nail joins the deck to the free edge of the stringer.
            for dx, y in [(-.042, .368), (.040, .351), (-.028, .321)]:
                head(.09, stringer_x + rev * dx, side * y)
            head(.04, stringer_x + rev * .003, side * .277)
            for dx, dy in [(-.037, .023), (.034, .010), (-.014, -.024)]:
                head(.04, stringer_x + rev * dx, side * (.16375 + dy))
        for dx, dy in [(-.044, .036), (.041, .012), (-.025, -.044)]:
            head(.09, stringer_x + rev * dx, dy)
        for y in [-.35, 0, .35]:
            side = -1 if y < 0 else 1
            for dx, dy in [(-.037, -.009), (.034, .026), (.004, -.023)]:
                head(.07, stringer_x + rev * dx, y + side * dy, True)

    for board, positions in seats.items():
        seat_heads(board, positions, 1 if board in deck else -1)


def build_pallet(root, timber, steel):
    pallet = group('PALLET', root)
    pallet['unloaded_dimensions_m'] = [1.2, .8, .144]

    def board(name, center, size, grain='X', runner=False):
        cuts = corner_clips(center, size)
        if runner:
            # Lower runner cross-section AA: both long upper edges have a
            # 14 x 14 mm lead-in for pallet-truck wheels entering from the side.
            for side in (-1, 1):
                cuts.append(((0, side * (size[1] / 2 - .014), size[2] / 2),
                             Vector((0, side, 1)).normalized()))
        return timber.box(name, center, size, grain, pallet, cuts=cuts)

    runners, deck = [], []
    for i, (y, width) in enumerate([(-.35, .100), (0, .145), (.35, .100)]):
        runners.append(board('Lower runner %d' % (i + 1), (0, y, .011), (1.2, width, .022), runner=True))
        for j, x in enumerate((-.5275, 0, .5275)):
            board('Support block %d.%d' % (i + 1, j + 1),
                  (x, y, .061), (.145, width, .078))
    for i, x in enumerate((-.5275, 0, .5275)):
        board('Transverse bearer %d' % (i + 1), (x, 0, .111), (.145, .8, .022), 'Y')
    for i, (y, width) in enumerate([(-.3275, .145), (-.16375, .100),
                                     (0, .145), (.16375, .100), (.3275, .145)]):
        deck.append(board('Upper deck board %d' % (i + 1), (0, y, .133), (1.2, width, .022)))
    nail_pattern(pallet, deck, runners, steel)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--out', type=Path, default=HERE / 'case.glb')
    args = parser.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [])
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system = 'METRIC'
    root = group('PALLET_CASE')
    root['units'] = 'metres'
    with tempfile.TemporaryDirectory() as textures:
        timber = Timber(textures)
        mats = {
            'zinc_sheet': zinc_sheet(textures),
            'zinc': metal('Bright formed zinc pins and rivets', (.47, .48, .452), .34, .68),
        }
        build_pallet(root, timber, nail_steel(textures))
        build_collars(root, timber.box, mats)
        timber.finish()
        args.out.parent.mkdir(parents=True, exist_ok=True)
        bpy.ops.export_scene.gltf(filepath=str(args.out), export_format='GLB',
                                  export_extras=True, export_apply=True,
                                  export_yup=True, export_tangents=False)


if __name__ == '__main__':
    main()

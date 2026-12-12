"""Build the unbranded two-tier pallet collar case in metres and export a GLB."""
import argparse
import math
import sys
import tempfile
from pathlib import Path

import bpy
from mathutils import Vector

HERE = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(HERE))

from collar import build_collars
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


def nail_mesh(name, diameter, material):
    # A shallow dished head and a rolled rim, sunk flush with the timber.
    sides = 16
    rings = [(.5, -.0006), (.5, .00002), (.445, .00009),
             (.34, .00012), (.20, .00004)]
    verts = [(math.cos(2 * math.pi * i / sides) * radius * diameter,
              math.sin(2 * math.pi * i / sides) * radius * diameter, z)
             for radius, z in rings for i in range(sides)]
    faces = [tuple(reversed(range(sides)))]
    for r in range(len(rings) - 1):
        for i in range(sides):
            j = (i + 1) % sides
            faces.append((r * sides + i, r * sides + j,
                          (r + 1) * sides + j, (r + 1) * sides + i))
    faces.append(tuple(range((len(rings) - 1) * sides, len(rings) * sides)))
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts, [], faces)
    mesh.materials.append(material)
    mesh.update()
    return mesh


def nail_pattern(parent):
    heads = group('PALLET_NAILS', parent)
    steel = metal('Dark galvanized fastener heads', (.21, .192, .154), .46, .68)
    ring = nail_mesh('Wide ring-shank head', .0081, steel)
    small = nail_mesh('Short deck nail head', .0063, steel)

    def head(mesh, x, y, underside=False):
        obj = bpy.data.objects.new('Pallet nail %02d' % (len(heads.children) + 1), mesh)
        bpy.context.collection.objects.link(obj)
        obj.parent = heads
        obj.location = (x, y, 0 if underside else .144)
        if underside:
            obj.rotation_euler.x = math.pi

    for row, stringer_x in enumerate((-.5275, 0, .5275)):
        rev = -1 if row == 2 else 1
        for side in (-1, 1):
            # End deck boards span beyond the blocks; their fourth, shorter
            # nail joins the deck to the free edge of the stringer.
            for dx, y in [(-.042, .368), (.040, .351), (-.028, .321)]:
                head(ring, stringer_x + rev * dx, side * y)
            head(small, stringer_x + rev * .003, side * .277)
            for dx, dy in [(-.037, .023), (.034, .010), (-.014, -.024)]:
                head(small, stringer_x + rev * dx, side * (.16375 + dy))
        for dx, dy in [(-.044, .036), (.041, .012), (-.025, -.044)]:
            head(ring, stringer_x + rev * dx, dy)
        for y in [-.35, 0, .35]:
            for dx, dy in [(-.036, .021), (.038, .015), (-.007, -.024)]:
                head(ring, stringer_x + rev * dx, y + dy, True)


def build_pallet(root, timber):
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

    for i, (y, width) in enumerate([(-.35, .100), (0, .145), (.35, .100)]):
        board('Lower runner %d' % (i + 1), (0, y, .011), (1.2, width, .022), runner=True)
        for j, x in enumerate((-.5275, 0, .5275)):
            board('Support block %d.%d' % (i + 1, j + 1),
                  (x, y, .061), (.145, width, .078))
    for i, x in enumerate((-.5275, 0, .5275)):
        board('Transverse bearer %d' % (i + 1), (x, 0, .111), (.145, .8, .022), 'Y')
    for i, (y, width) in enumerate([(-.3275, .145), (-.16375, .100),
                                     (0, .145), (.16375, .100), (.3275, .145)]):
        board('Upper deck board %d' % (i + 1), (0, y, .133), (1.2, width, .022))
    nail_pattern(pallet)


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
        build_pallet(root, timber)
        build_collars(root, timber.box, mats)
        args.out.parent.mkdir(parents=True, exist_ok=True)
        bpy.ops.export_scene.gltf(filepath=str(args.out), export_format='GLB',
                                  export_extras=True, export_apply=True,
                                  export_yup=True, export_tangents=False)


if __name__ == '__main__':
    main()

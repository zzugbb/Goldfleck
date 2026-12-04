"""Convert the CC BY 4.0 NVIDIA GB300 SimReady rack to a web GLB.

blender -b --factory-startup --python-exit-code 1 --python convert_model.py -- /path/to/gb300.usda rack.glb
"""

from collections import Counter
from math import pi
from pathlib import Path
from tempfile import TemporaryDirectory
import argparse
import sys

import bpy
from mathutils import Matrix, Vector
from pxr import Gf, Sdf, Usd, UsdGeom, UsdShade


ASSET = 'https://huggingface.co/datasets/nvidia/simready-dsx/tree/02ea814c6e0cdf47e277569b4b5d0bb66bf9be9d/GB300'
LICENSE = 'https://creativecommons.org/licenses/by/4.0/'
PORT_NAMES = ('spt_liq_supply', 'spt_liq_return')


def shader_value(shaders, names, fallback):
    for name in names:
        for shader in shaders:
            slot = shader.GetInput(name)
            if slot and slot.Get() is not None:
                return slot.Get()
    return fallback


def configure_surface(stage, prim):
    material = UsdShade.Material(prim)
    if material.GetSurfaceOutput().HasConnectedSource():
        return 'preview'

    shaders = [UsdShade.Shader(p) for p in Usd.PrimRange(prim) if p.IsA(UsdShade.Shader)]
    if not shaders:
        return 'no shader'

    color = shader_value(shaders, ('diffuse_color_constant', 'base_color', 'baseColor',
                                  'diffuseColor', 'diffuse_color', 'base_color_factor'), (.32, .32, .32))
    roughness = shader_value(shaders, ('reflection_roughness_constant', 'roughness',
                                      'roughness_constant', 'roughness_factor'), .55)
    metallic = shader_value(shaders, ('metallic_constant', 'metallic', 'metallic_factor',
                                     'metallic_amount', 'metalness'), 0)
    opacity = shader_value(shaders, ('opacity_constant', 'opacity', 'opacity_factor'), 1)
    if shader_value(shaders, ('enable_opacity',), True) is False:
        opacity = 1
    emission = shader_value(shaders, ('emissive_color', 'emissive_color_constant', 'emissiveColor'), (0, 0, 0))
    if shader_value(shaders, ('enable_emission',), True) is False:
        emission = (0, 0, 0)

    preview = UsdShade.Shader.Define(stage, prim.GetPath().AppendChild('GoldfleckPreview'))
    preview.CreateIdAttr('UsdPreviewSurface')
    preview.CreateInput('diffuseColor', Sdf.ValueTypeNames.Color3f).Set(Gf.Vec3f(*tuple(color)[:3]))
    preview.CreateInput('roughness', Sdf.ValueTypeNames.Float).Set(float(roughness))
    preview.CreateInput('metallic', Sdf.ValueTypeNames.Float).Set(float(metallic))
    preview.CreateInput('opacity', Sdf.ValueTypeNames.Float).Set(float(opacity))
    preview.CreateInput('emissiveColor', Sdf.ValueTypeNames.Color3f).Set(Gf.Vec3f(*tuple(emission)[:3]))
    preview.CreateOutput('surface', Sdf.ValueTypeNames.Token)
    material.CreateSurfaceOutput().ConnectToSource(preview.ConnectableAPI(), 'surface')
    return 'converted'


def prepare_stage(source, overlay, include_internal):
    stage = Usd.Stage.CreateNew(str(overlay))
    if not include_internal:
        stage.OverridePrim('/GB300/internal').GetPayloads().SetPayloads([])
    stage.GetRootLayer().subLayerPaths = [str(source)]
    rack = stage.GetPrimAtPath('/GB300')
    if not rack:
        raise RuntimeError(f'{source} does not contain /GB300')
    if include_internal:
        stage.GetPrimAtPath('/GB300/internal').SetActive(True)
        if not stage.GetPrimAtPath('/GB300/internal').GetChildren():
            raise RuntimeError('The internal layer is incomplete. Check payloads/internal.usd.')
    stage.SetDefaultPrim(rack)
    UsdGeom.SetStageMetersPerUnit(stage, 1)
    UsdGeom.SetStageUpAxis(stage, UsdGeom.Tokens.z)
    results = Counter()
    for prim in list(stage.Traverse()):
        if prim.IsA(UsdShade.Material):
            results[configure_surface(stage, prim)] += 1
    print('USD materials:', dict(results), flush=True)

    transform = UsdGeom.XformCache(Usd.TimeCode.Default())
    ports = {}
    for prim in stage.Traverse():
        if prim.GetName() in PORT_NAMES:
            ports[prim.GetName()] = tuple(transform.GetLocalToWorldTransform(prim).ExtractTranslation())
    if ports.keys() != set(PORT_NAMES):
        raise RuntimeError('The original NVIDIA connection points layer is missing thermal anchors')
    box = UsdGeom.BBoxCache(Usd.TimeCode.Default(), ['default', 'render'])
    bounds = box.ComputeWorldBound(stage.GetPrimAtPath('/GB300/external')).ComputeAlignedBox()
    if bounds.IsEmpty():
        raise RuntimeError('The external model is incomplete. Check payloads/external.usd.')
    stage.GetRootLayer().Save()
    return ports, (tuple(bounds.GetMin()), tuple(bounds.GetMax()))


def import_rack(filepath, include_internal):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    result = bpy.ops.wm.usd_import(
        filepath=str(filepath),
        prim_path_mask='/GB300' if include_internal else '/GB300/external',
        set_frame_range=False,
        import_cameras=False,
        import_curves=False,
        import_lights=False,
        import_shapes=False,
        import_volumes=False,
        import_points=False,
        import_skeletons=False,
        import_blendshapes=False,
        import_guide=False,
        import_proxy=False,
        support_scene_instancing=True,
        import_all_materials=False,
        create_world_material=False,
    )
    if 'FINISHED' not in result:
        raise RuntimeError('Blender could not import the composed GB300 stage')
    return list(bpy.context.scene.objects)


def normalize_rack(objects, ports, bounds):
    bpy.context.view_layer.update()
    # USD +X is the front. Blender's glTF exporter maps −Y to glTF +Z.
    rotate = Matrix.Rotation(-pi / 2, 4, 'Z')
    source_root = bpy.data.objects.get('GB300')
    if not source_root:
        raise RuntimeError('The external model has no mesh data. Check that payloads/external.usd is present.')
    low, high = bounds
    points = [rotate @ Vector((x, y, z)) for x in (low[0], high[0])
              for y in (low[1], high[1]) for z in (low[2], high[2])]
    minimum = Vector([min(v[axis] for v in points) for axis in range(3)])
    maximum = Vector([max(v[axis] for v in points) for axis in range(3)])
    origin = (minimum + maximum) / 2
    origin.z = minimum.z
    placement = Matrix.Translation(-origin) @ rotate

    rack = bpy.data.objects.new('GB300_NVL72', None)
    bpy.context.scene.collection.objects.link(rack)
    rack['model'] = 'NVIDIA DGX GB300 NVL72'
    rack['creator'] = 'NVIDIA Corporation'
    rack['source'] = ASSET
    rack['license'] = LICENSE
    rack['adaptation'] = 'USD to glTF, omitted service guides, unit-aligned rack origin'
    transform = source_root.matrix_world.copy()
    source_root.parent = rack
    source_root.matrix_world = placement @ transform
    for child in source_root.children_recursive:
        if child.name.startswith('tn__ASSYDGXRACKREARBEZEL'):
            child['role'] = 'rear_bezel'
            child.name = 'REAR_BEZEL'
            break
    # The USD importer links prototype collections as hidden backing data.
    # Instances retain their references after unlinking the non-rendered source
    # collection, so no coincident CAD prototypes are exported at the origin.
    scene = bpy.context.scene
    for collection in list(scene.collection.children):
        if collection.name == 'prototypes' and collection.hide_render:
            scene.collection.children.unlink(collection)
    for name, position in ports.items():
        point = bpy.data.objects.new(name, None)
        bpy.context.scene.collection.objects.link(point)
        point.parent = rack
        point.location = placement @ Vector(position)
        print('Port', name, tuple(point.location), flush=True)
    print('Dimensions (m), width / depth / height:', tuple(maximum - minimum), flush=True)
    meshes = [obj for obj in objects if obj.type == 'MESH']
    print('Imported meshes:', len(meshes), 'unique mesh data:', len({o.data for o in meshes}), flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('--include-internal', action='store_true')
    parser.add_argument('--meshopt', action='store_true', help='Use EXT_meshopt_compression')
    options = parser.parse_args(sys.argv[sys.argv.index('--') + 1:])
    source = options.source.resolve()
    output = options.output.resolve()
    with TemporaryDirectory(prefix='goldfleck-gb300-') as directory:
        overlay = Path(directory) / 'preview.usda'
        ports, bounds = prepare_stage(source, overlay, options.include_internal)
        objects = import_rack(overlay, options.include_internal)
    normalize_rack(objects, ports, bounds)
    result = bpy.ops.export_scene.gltf(
        filepath=str(output), export_format='GLB', export_yup=True,
        export_copyright='NVIDIA Corporation. Licensed CC BY 4.0. Converted by Goldfleck.',
        export_meshopt_compression_enable=options.meshopt,
        export_extras=True, export_texcoords=True, export_tangents=False,
        export_animations=False, export_cameras=False, export_lights=False,
    )
    if 'FINISHED' not in result:
        raise RuntimeError('The GLB export did not finish')
    print('Exported', output, output.stat().st_size, 'bytes', flush=True)


if __name__ == '__main__':
    main()

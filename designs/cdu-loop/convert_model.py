"""Convert Vertiv's XDU2300 Top SimReady package to a GLB.

blender -b --factory-startup --python-exit-code 1 --python convert_model.py -- /path/to/XDU2300_Top_main.usd cdu.glb
"""

from math import pi
from pathlib import Path
from tempfile import TemporaryDirectory
import argparse
import sys

import bpy
from mathutils import Matrix, Vector
from pxr import Gf, Sdf, Usd, UsdGeom, UsdShade


MODEL = 'XDU2300_Top'
REVISION = '3d05077747b7867ab998f55bfc6ac92fec41e356'
SOURCE = f'https://huggingface.co/datasets/Vertiv/simready-assets/tree/{REVISION}/{MODEL}'
LICENSE = 'https://creativecommons.org/licenses/by/4.0/'
PORTS = {
    'vertiv_fws_supply_primary_piping_connection_top': 'fws_supply',
    'vertiv_fws_return_primary_piping_connection_top': 'fws_return',
    'vertiv_tcs_supply_piping_connection_main': 'tcs_supply',
    'vertiv_tcs_return_piping_connection_main': 'tcs_return',
    'vertiv_electrical_nominal_voltage_main': 'electrical_input',
}
RISERS = {
    'AC00014_14': 'CDU_RISER_TCS_RETURN',
    'AC00014_14_1': 'CDU_RISER_TCS_SUPPLY',
    'AC00014_14_2': 'CDU_RISER_FWS_SUPPLY',
    'AC00014_14_3': 'CDU_RISER_FWS_RETURN',
}


def prepare_stage(source, overlay):
    stage = Usd.Stage.CreateNew(str(overlay))
    stage.GetRootLayer().subLayerPaths = [str(source)]
    model = stage.GetPrimAtPath(f'/{MODEL}')
    exterior = stage.GetPrimAtPath(f'/{MODEL}/external')
    interior = stage.GetPrimAtPath(f'/{MODEL}/internal')
    if not (model and exterior and interior):
        raise RuntimeError('Expected the Vertiv XDU2300 Top package.')
    interior.SetActive(True)
    if not (exterior.GetChildren() and interior.GetChildren()):
        raise RuntimeError('Check that both original payloads are present.')

    stage.SetDefaultPrim(model)
    UsdGeom.SetStageMetersPerUnit(stage, 1)
    UsdGeom.SetStageUpAxis(stage, UsdGeom.Tokens.z)

    # The two `vertiv_black` materials already use UsdPreviewSurface.
    # WhiteMode is the MDL-only diffuse material. Preserve its authored color.
    lettering = UsdShade.Material.Get(stage, f'/{MODEL}/Looks/WhiteMode')
    white = UsdShade.Shader.Define(stage, lettering.GetPath().AppendChild('GLTFPreview'))
    white.CreateIdAttr('UsdPreviewSurface')
    white.CreateInput('diffuseColor', Sdf.ValueTypeNames.Color3f).Set(Gf.Vec3f(.99))
    white.CreateInput('roughness', Sdf.ValueTypeNames.Float).Set(1)
    white.CreateInput('ior', Sdf.ValueTypeNames.Float).Set(1)
    white.CreateOutput('surface', Sdf.ValueTypeNames.Token)
    lettering.CreateSurfaceOutput().ConnectToSource(white.ConnectableAPI(), 'surface')

    xforms = UsdGeom.XformCache(Usd.TimeCode.Default())
    ports = {}
    for name in PORTS:
        prim = stage.GetPrimAtPath(f'/{MODEL}/ConnectionPoints/{name}')
        if not prim:
            raise RuntimeError(f'The original connection point is missing: {name}')
        matrix = xforms.GetLocalToWorldTransform(prim)
        ports[name] = (
            tuple(matrix.ExtractTranslation()),
            tuple(matrix.TransformDir(Gf.Vec3d(0, 0, 1)).GetNormalized()),
            {key: prim.GetAttribute(f'simready:connectionPoint:{key}').Get()
             for key in ('direction', 'domain', 'system', 'disconnectType')},
        )

    bbox = UsdGeom.BBoxCache(Usd.TimeCode.Default(), ['default', 'render'])
    bounds = bbox.ComputeWorldBound(exterior).ComputeAlignedBox()
    if bounds.IsEmpty():
        raise RuntimeError('The original XDU2300 exterior has no visible geometry.')
    minimum, maximum = bounds.GetMin(), bounds.GetMax()
    center = (minimum + maximum) / 2
    print('USD extent (m), depth / width / height:', tuple(maximum - minimum), flush=True)
    stage.GetRootLayer().Save()
    return (center[0], center[1], minimum[2]), ports


def import_cdu(overlay):
    result = bpy.ops.wm.usd_import(
        filepath=str(overlay), prim_path_mask=f'/{MODEL}', set_frame_range=False,
        import_cameras=False, import_lights=False, import_curves=False, import_shapes=False,
        import_volumes=False, import_points=False, import_guide=False, import_proxy=False,
        merge_parent_xform=False,
        support_scene_instancing=True, import_all_materials=False, create_world_material=False,
    )
    if 'FINISHED' not in result or not bpy.data.objects.get(MODEL):
        raise RuntimeError('Blender did not import the Vertiv model.')


def empty(name, parent=None):
    obj = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(obj)
    obj.parent = parent
    return obj


def arrange(origin, ports):
    model = bpy.data.objects[MODEL]
    layers = {obj.name: obj for obj in model.children}
    exterior = layers['external']
    assembly = next(obj for obj in exterior.children if obj.name.split('.')[0] == 'XDU2300A_ASM_20')
    risers = {obj.name: obj for obj in assembly.children}
    layers['internal'].name = 'CDU_INTERNAL'
    exterior.name = 'CDU_EXTERNAL'
    for cad_name, semantic_name in RISERS.items():
        riser = risers[cad_name]
        riser['sourceName'] = cad_name
        riser.name = semantic_name

    # Original +X faces the display. Three.js receives +Z front and +Y up.
    # The horizontal origin is the cabinet's center and the base rests on y=0.
    placement = Matrix.Rotation(-pi / 2, 4, 'Z') @ Matrix.Translation(-Vector(origin))
    model.matrix_world = placement @ model.matrix_world
    model['creator'] = 'Vertiv'
    model['source'] = SOURCE
    model['license'] = LICENSE
    model['adaptation'] = 'USD to glTF; retained both payloads, named risers and ports, centered base'

    anchor_root = empty('CDU_CONNECTIONS', model)
    for name, (position, normal, metadata) in ports.items():
        anchor = empty(PORTS[name], anchor_root)
        anchor['sourceName'] = name
        anchor.location = position
        anchor.rotation_mode = 'QUATERNION'
        anchor.rotation_quaternion = Vector(normal).to_track_quat('Z', 'Y')
        for key, value in metadata.items():
            anchor[key] = value
        anchor['outward'] = (normal[1], normal[2], normal[0])
        centered = Vector(position) - Vector(origin)
        print('glTF port:', name, (centered.y, centered.z, centered.x), flush=True)

    # Imported USD prototypes can be used by instances without emitting an
    # extra copy of the unplaced prototype collection into the glTF scene.
    scene = bpy.context.scene
    for collection in list(scene.collection.children):
        if collection.name == 'prototypes' and collection.hide_render:
            scene.collection.children.unlink(collection)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('output', type=Path)
    parser.add_argument('--uncompressed', action='store_true')
    options = parser.parse_args(sys.argv[sys.argv.index('--') + 1:])
    source, output = options.source.resolve(), options.output.resolve()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    with TemporaryDirectory(prefix='goldfleck-cdu-') as directory:
        overlay = Path(directory) / 'preview.usda'
        origin, ports = prepare_stage(source, overlay)
        import_cdu(overlay)
        arrange(origin, ports)
        result = bpy.ops.export_scene.gltf(
            filepath=str(output), export_format='GLB', export_yup=True,
            export_copyright='Vertiv, CC BY 4.0. Converted by Goldfleck.',
            # USD displayColor is fallback CAD data in this package. Emitting
            # it as COLOR_0 would tint the explicitly bound black/white shaders.
            export_vertex_color='NONE',
            export_extras=True, export_texcoords=True, export_meshopt_compression_enable=not options.uncompressed,
            export_animations=False, export_cameras=False, export_lights=False,
        )
    if 'FINISHED' not in result:
        raise RuntimeError('GLB export did not finish.')
    print('Exported', output, output.stat().st_size, 'bytes', flush=True)


if __name__ == '__main__':
    main()

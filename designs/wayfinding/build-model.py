"""Export the courtyard and four separate, metre-scale wayfinding assets."""

import argparse
import json
import sys
from math import radians
from pathlib import Path
from tempfile import TemporaryDirectory

import bpy

HERE = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path[:0] = [str(HERE), str(HERE.parent / 'roadside')]

from geometry import instance, material
from hardware import post_sign, wall_sign
from place import site
from surfaces import asphalt


def raster(name, path, data=False):
    image = bpy.data.images.load(str(path), check_existing=True)
    image.name = name
    if data:
        image.colorspace_settings.name = 'Non-Color'
    return image


def finishes(folder):
    scans = HERE.parent / 'cable-entry' / 'materials'
    concrete = raster('Rough Concrete colour', scans / 'concrete-color.jpg')
    concrete_n = raster('Rough Concrete normal', scans / 'concrete-normal.jpg', True)
    road, road_n = asphalt(folder)
    glazing = material('Laminated solar-control glazing', '75978f', .22, .21)
    glazing.node_tree.nodes.get('Principled BSDF').inputs['Alpha'].default_value = .66
    glazing.surface_render_method = 'BLENDED'
    return {
        'steel': material('Satin stainless hardware', 'a0adab', .35, .82),
        'coat': material('Powder coated aluminium · deep blue graphite', '243b44', .47, .43),
        'coat_edge': material('Powder coated die-cast end caps', '3a5360', .49, .36),
        'rail': material('Anodized capture rails and frames', '657174', .41, .61),
        'dark': material('Window, roof and joinery metal', '3d4949', .47, .56),
        'cap': material('Roof fascia', '66776f', .55, .45),
        'panel': material('Factory-finished precast wall panels', 'b8bcb2', .83, normal=concrete_n, relief=.16),
        'glazing': glazing,
        'rubber': material('EPDM · glazing seals and isolators', '293333', .86),
        'interior': material('Vestibule · warm gray acoustic finish', '979c90', .80),
        'interior_floor': material('Vestibule · matte porcelain', 'b5b4a6', .69, normal=concrete_n, relief=.13),
        'door': material('Coated aluminium shutter', '85918c', .52, .32),
        'concrete': material('Pavement · brushed concrete', 'ffffff', .92, diffuse=concrete, normal=concrete_n, relief=.32),
        'stone': material('Concrete · compact mineral finish', 'ffffff', .92, diffuse=concrete, normal=concrete_n, relief=.25),
        'pavers': [material('Paver · ' + tint, tint, .85, normal=concrete_n, relief=.11) for tint in
                   ('cbc9b8', 'd0cdbb', 'c5c5b6', 'dedacb', 'd6cfbd')],
        'asphalt': material('Asphalt · fine aggregate', 'ffffff', .95, diffuse=road, normal=road_n, relief=.29),
        'paint': material('Dry pavement marking', 'e3e0c9', .87),
        'seam': material('Joint and roof lap', '797d72', .96),
        'roof': material('Roof membrane and rolled edges', '8e968c', .92, normal=concrete_n, relief=.16),
        'lens': material('Recessed soffit diffuser', 'dee9de', .30, .12),
    }


def artwork(faces, name):
    return material('Replaceable graphic · ' + name, 'ffffff', .52, .02,
                    diffuse=raster('Artwork ' + name, faces / f'{name}.png'))


def export(root, target):
    bpy.ops.object.select_all(action='DESELECT')
    for item in [root, *root.children_recursive]:
        item.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(target), export_format='GLB', use_selection=True,
                             export_apply=True, export_extras=True, export_yup=True,
                             export_tangents=False, export_materials='EXPORT')


def args():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--faces', required=True, type=Path)
    parser.add_argument('--out', type=Path, default=HERE)
    return parser.parse_args(sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else [])


def main():
    config = args()
    config.out.mkdir(parents=True, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system = 'METRIC'
    signed = json.loads((HERE / 'signs.json').read_text(encoding='utf-8'))
    with TemporaryDirectory(prefix='wayfinding-maps-') as folder:
        mats = finishes(folder)
        models = {}
        for id_, item in signed.items():
            if id_ == 'junction':
                faces = [artwork(config.faces, f'junction-{row}') for row in range(len(item['faces']))]
                models[id_] = post_sign(item, mats, faces)
            else:
                models[id_] = wall_sign(item, mats, artwork(config.faces, id_))
            models[id_]['units'] = 'metres'
            models[id_]['mountOrigin'] = 'ground-contact' if id_ == 'junction' else 'centre-back-of-wall'
            export(models[id_], config.out / (item['file'] + '.glb'))

        diorama = site(mats, signed['junction']['placement'])
        for id_, item in signed.items():
            group = instance(models[id_], diorama, item['node'] + '-mounted', item['placement'],
                             radians(item['rotation']))
            group['part'] = id_
        export(diorama, config.out / 'wayfinding.glb')


if __name__ == '__main__':
    main()

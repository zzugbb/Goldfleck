"""Export the reusable, independently grouped two-storey building."""
import argparse
import json
import sys
from pathlib import Path

import bpy

HERE = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path[:0] = [str(HERE), str(HERE.parent/'roadside'), str(HERE.parent/'wayfinding')]

from envelope import envelope
from geometry import group, material
from structure import floors, rainwater, roof


def load_image(path, name, data=False):
    image = bpy.data.images.load(str(path), check_existing=True)
    image.name = name
    if data:
        image.colorspace_settings.name = 'Non-Color'
    return image


def finishes(artwork):
    concrete = HERE.parent/'cable-entry'/'materials'
    color = load_image(concrete/'concrete-color.jpg','Rough Concrete colour')
    normal = load_image(concrete/'concrete-normal.jpg','Rough Concrete normal',True)
    profile = load_image(artwork/'cladding-normal.png','Formed cladding profile',True)
    def glass(name, tint, alpha):
        pane = material(name, tint, .16)
        pane.node_tree.nodes.get('Principled BSDF').inputs['Alpha'].default_value = alpha
        pane.surface_render_method = 'BLENDED'
        return pane

    mats = {
        'plating': [material('Powder-coated wall panel '+tint,tint,.52,.04,normal=profile,relief=.82) for tint in
                    ('a5aaa2','a8ada3','afb2a9','abb1a8','a7afa8')],
        'accent': material('Deep green folded aluminium','405b50',.63,.24),
        'lining': material('Warm mineral interior lining','bbb8aa',.81),
        'trim': material('Charcoal anodized trim','343f3b',.46,.58),
        'metal': material('Weathered gray powder-coated flashing','67736b',.54,.43),
        'concrete': material('Precast concrete and slab edges','ffffff',.89,diffuse=color,normal=normal,relief=.23),
        'floor': material('Sealed interior slab finish','9a9e97',.58,normal=normal,relief=.065),
        'dock': material('Brushed concrete receiving lane','a8aaa1',.83,normal=normal,relief=.18),
        'membrane': material('Matte gray roof membrane','767d72',.93,normal=normal,relief=.11),
        'lap': material('Welded membrane edge','636d63',.88),
        'tile': [material('Porcelain flag '+tint,tint,.74,normal=normal,relief=.09) for tint in
                 ('c9c4b4','bebcb0','d0cabb')],
        'stainless': material('Brushed stainless steel','b8bfba',.44,.82),
        'edge': material('Ochre floor paint','bda363',.76),
        'seal': material('Charcoal flexible seal','292f2b',.91),
        'glass': glass('Laminated green entry glazing','769994',.50),
        'window': glass('Tinted insulated window','526e69',.57),
        'shutter': material('Galvanized rolling curtain','828f87',.52,.43),
        'vent': material('Weathered louver blade','69756d',.57,.47),
        'void': material('Recess shading','242d27',.84),
        'light': material('Recessed opal diffuser','e5ddc8',.36,.12),
    }
    art = {key: material('Replaceable signage · '+key,'ffffff',.60,
                        diffuse=load_image(artwork/(key+'.png'), 'Sign artwork · '+key))
           for key in ('building','walk','service')}
    return mats,art


def main():
    cli=argparse.ArgumentParser(description=__doc__)
    cli.add_argument('--artwork',type=Path,required=True)
    cli.add_argument('--out',type=Path,default=HERE/'building.glb')
    args=cli.parse_args(sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else [])
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.unit_settings.system='METRIC'
    config=json.loads((HERE/'layout.json').read_text())
    mats,art=finishes(args.artwork)
    building=group('BUILDING')
    building['units']='metres'
    lower=group('LEVEL_01',building)
    upper=group('LEVEL_02',building)
    top=group('ROOF',building)
    lower['elevation'],upper['elevation']=config['levels']
    floors(lower,upper,config,mats)
    envelope(lower,upper,config,mats,art)
    roof(top,config,mats)
    rainwater(lower,upper,config,mats)
    args.out.parent.mkdir(parents=True,exist_ok=True)
    bpy.ops.export_scene.gltf(filepath=str(args.out),export_format='GLB',export_apply=True,
                             export_extras=True,export_yup=True,export_tangents=False,export_materials='EXPORT')


if __name__=='__main__':
    main()

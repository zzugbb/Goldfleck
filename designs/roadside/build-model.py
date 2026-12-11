"""Export a campus streetscape and its independently placeable GLB parts."""

import json
import math
import struct
import sys
from tempfile import TemporaryDirectory
from pathlib import Path
from random import Random

import bpy

HERE = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(HERE))

from approach import RAMP_END, RAMP_LEFT, RAMP_RIGHT, RAMP_START, ROAD_LIP, WING_LEFT, WING_RIGHT, approach  # noqa: E402
from geometry import color, box, group, instance, material, mesh  # noqa: E402
from parts import (CURB_LENGTH, CURB_RADIUS, WALK_LEVEL, bollard, curved_curb,
                   lamp, path_polygon, sidewalk, straight_curb, tile_field)  # noqa: E402
from planting import shrub, tree  # noqa: E402
from surfaces import asphalt, bark  # noqa: E402


def image(filename, data=False):
    location = HERE.parent / 'cable-entry' / 'materials' / filename
    picture = bpy.data.images.load(str(location), check_existing=True)
    if data:
        picture.colorspace_settings.name = 'Non-Color'
    return picture


def textures(folder):
    concrete = image('concrete-color.jpg')
    mineral = image('concrete-normal.jpg', True)
    earth = image('earth-color.jpg')
    earth_normal = image('earth-normal.jpg', True)
    asphalt_color, asphalt_normal = asphalt(folder)
    bark_color, bark_normal = bark(folder)

    def make(name, tint, roughness, metal=0, diffuse=None, normal=None, relief=.62):
        result = material(name, tint, roughness, metal, diffuse, normal, relief=relief)
        if diffuse and tint != 'ffffff':
            result['Diffuse tint'] = color(tint)
        return result

    return {
        'paving': [make(f'Concrete slab · tone {i+1}', tint, .94, diffuse=concrete, normal=mineral)
                   for i, tint in enumerate(('e7e4d9', 'f0e8d9', 'faf7ee', 'dedfd9', 'edebdf'))],
        'curb': make('Precast curb · dense concrete', 'ddd9cc', .92, diffuse=concrete, normal=mineral, relief=.27),
        'base': make('Cast concrete · plinth and site edge', 'ada89a', .94, diffuse=concrete, normal=mineral, relief=.32),
        'subsoil': make('Subsoil · compacted planting mix', 'aca18c', .98, diffuse=earth, normal=earth_normal, relief=.38),
        'soil': make('Planting bed · exposed loam', 'd3cbc0', .99, diffuse=earth, normal=earth_normal),
        'bark': make('Bark · longitudinal relief', 'ffffff', .96, diffuse=bark_color, normal=bark_normal),
        'asphalt': make('Asphalt · fine aggregate', 'ffffff', .96, diffuse=asphalt_color, normal=asphalt_normal),
        'joint': material('Paving joints', '766e60', .98),
        'line': make('Road marking · granular white paint', 'ede9dd', .87, normal=mineral, relief=.22),
        'warning': make('Textured warning pavers · oxide beige', 'd5b78a', .87, diffuse=concrete, normal=mineral, relief=.31),
        'post': material('Powdercoat · deep green gray', '354245', .54, .41),
        'post_face': material('Powdercoat · exposed edges', '455356', .57, .34),
        'rubber': material('EPDM seal', '202727', .87),
        'zinc': material('Anchor hardware · zinc', 'b0b6b2', .51, .71),
        'lens': material('Luminaire · frosted glass', 'd5dfd7', .32, .12),
        'optic': material('Luminaire · prismatic lens', 'b4c6bb', .36, .19),
        'ceiling': material('Entrance · soffit liner', 'c1bca7', .69, .13),
        'interior': make('Vestibule · porcelain floor', '9d9a89', .82, diffuse=concrete, normal=mineral, relief=.16),
        'reflective': material('Retroreflective film · ochre', 'dfad44', .39, .30),
        'cladding': material('Facade · warm anodised panel', 'b7b9a9', .58, .34),
        'glass': material('Entrance · tinted glazing', '637777', .18, .23),
        'frame': material('Entrance · anodised frame', '3a4848', .46, .55),
    }


def attach(root, parent, at, direction=0):
    root.parent = parent
    root.location = at
    root.rotation_euler.z = direction


def curb_run(root, mat, x, y, length, direction=0, tag='Curb'):
    offset = 0
    number = 0
    while offset < length - .014:
        step = min(CURB_LENGTH + .006, length - offset)
        number += 1
        piece, _ = straight_curb(mat, f'{tag} block {number:02}', step - .006)
        attach(piece, root, (x + math.cos(direction) * offset, y + math.sin(direction) * offset, 0), direction)
        offset += step


def facade(root, mats):
    entry = group('Building entrance', root, (4.17, 4.26, .15))
    frame, glass = mats['frame'], mats['glass']
    box('Floor and threshold support', entry, (0, .103, -.08), (3.56, .54, .16), mats['base'], .009, .9)
    box('Recessed entrance back wall', entry, (0, .313, 1.40), (3.53, .13, 2.80), mats['cladding'], .008)
    box('Vestibule floor inset', entry, (0, .125, .011), (3.17, .30, .022), mats['interior'], .002, .68)
    box('Interior perimeter kick trim', entry, (0, .244, .065), (3.19, .022, .091), frame, .003)
    for x in (-1.04, 0, 1.04):
        sash = 'Entrance door' if abs(x) < .01 else 'Glazed sidelight'
        box(sash + ' · tinted glass pane', entry, (x, -.023, 1.328), (.971, .014, 2.353), glass, .002)
        for jamb in (x - .49, x + .49):
            box(sash + ' · gasket bead', entry, (jamb, -.037, 1.36), (.024, .027, 2.31), mats['rubber'], .003)
        box(sash + ' · kick plate', entry, (x, -.056, .106), (.994, .057, .168), frame, .005)
    for x in (-1.58, -.52, .52, 1.58):
        box('Mullion', entry, (x, -.053, 1.30), (.053, .12, 2.60), frame, .005)
    for z in (.022, 2.528):
        box('Horizontal entrance trim', entry, (0, -.06, z), (3.22, .14, .064), frame, .004)
    for x in (-1.70, 1.70):
        box('Facade return and splash panel', entry, (x, .045, 1.42), (.24, .41, 2.84), mats['cladding'], .008)
        box('Facade stone plinth', entry, (x, -.123, .174), (.24, .17, .348), mats['base'], .007, .7)
    for y in (-.128, .088):
        box('Pull handle', entry, (.35, y, 1.18), (.028, .032, .56), mats['zinc'], .008)
        for z in (.945, 1.415):
            box('Handle standoff', entry, (.35, y * .67, z), (.024, .057, .023), mats['zinc'], .005)
    box('Insulated top spandrel', entry, (0, .028, 2.72), (3.36, .38, .26), mats['cladding'], .014)
    box('Entrance canopy', entry, (0, -.555, 2.86), (3.72, 1.13, .115), frame, .015)
    box('Folded canopy coping', entry, (0, -.558, 2.931), (3.74, 1.16, .032), mats['cladding'], .007)
    box('Canopy front drip edge', entry, (0, -1.109, 2.906), (3.72, .036, .063), mats['ceiling'], .004)
    box('Soffit liner', entry, (0, -.585, 2.802), (3.45, .982, .023), mats['ceiling'], .004)
    for x in (-1.48, 1.48):
        box('Canopy structural channel', entry, (x, -.545, 2.769), (.065, 1.003, .073), frame, .004)
        box('Channel backplate', entry, (x, -.02, 2.745), (.11, .031, .182), frame, .005)
    for x in (-.92, .92):
        box('Recessed canopy light trim', entry, (x, -.69, 2.791), (.39, .058, .016), frame, .005)
        box('Recessed canopy lens', entry, (x, -.69, 2.781), (.357, .036, .008), mats['lens'], .002)
    box('Rear panel lower flashing', entry, (0, .391, .135), (3.55, .074, .270), mats['base'], .006, .72)
    box('Rear panel upper flashing', entry, (0, .393, 2.837), (3.61, .085, .052), frame, .006)
    for row, (z, height) in enumerate([(0.425, .29), (1.168, 1.18), (2.321, 1.111)]):
        for col, x in enumerate((-1.22, -.407, .407, 1.22)):
            box(f'Rear rainscreen panel {row + 1}-{col + 1}', entry, (x, .405, z), (.805, .049, height),
                mats['cladding'], .004)
    for x in (-1.69, 1.69):
        box('Rainscreen return flashing', entry, (x, .391, 1.52), (.065, .065, 2.51), frame, .005)
    return entry


def landscape(root, mats):
    bed = group('Planting bed', root)
    angles = [-math.pi / 2 + i * math.pi / 64 for i in range(33)]
    edge = [(1.10 + (CURB_RADIUS - .128) * math.cos(a), 2.20 + (CURB_RADIUS - .128) * math.sin(a))
            for a in angles]
    points = [(-6, 1.128), *edge, (2.172, 4.69), (-6, 4.69)]
    path_polygon('Compacted planting layer', bed, points, -.135, .092, mats['subsoil'], .99)
    path_polygon('Loam finish inside rounded edge', bed, points, .09, .206, mats['soil'], 1.80)
    # Irregular organic chips lie on top of the macro surface, clear of pavement.
    rng = Random(380)
    vertices, faces = [], []
    tints = ['54463a', '453a30', '665344', '76604b']
    for tint in tints:
        vertices.clear()
        faces.clear()
        for _ in range(360):
            x, y = rng.uniform(-5.97, 2.13), rng.uniform(1.16, 4.65)
            if x > 1.09 and y < 2.2 and math.hypot(x - 1.10, y - 2.20) > 1.033:
                continue
            length, width, high = rng.uniform(.022, .093), rng.uniform(.012, .031), rng.uniform(.004, .014)
            angle = rng.uniform(0, math.tau)
            u = (math.cos(angle), math.sin(angle))
            v = (-u[1], u[0])
            base = len(vertices)
            vertices.extend((x + dx * u[0] + dy * v[0], y + dx * u[1] + dy * v[1], z)
                            for dx, dy, z in [(-length/2, -width/2, .208), (length/2, -width*.37, .208),
                                              (length*.41, width/2, .21), (-length*.34, width/2, .207),
                                              (0, 0, .207 + high)])
            faces.extend((base + j, base + (j + 1) % 4, base + 4) for j in range(4))
        mesh('Bark mulch chips', bed, vertices, faces, material('Mulch · ' + tint, tint, .96))
    return bed


def site(mats, models):
    root = group('Roadside-site')
    box('Continuous concrete presentation base', root, (0, -.65, -.35), (12, 10.7, .43), mats['base'], .025, 1.6)
    box('Asphalt parking apron', root, (0, -3.50, -.11), (11.99, 5, .22), mats['asphalt'], .006, 1.45)
    # Three bay outlines and a pedestrian lead-in next to the dropped edge.
    for x in (-5.70, -3.20, -.70, 1.80):
        box('Painted parking bay divider', root, (x, -3.59, .0015), (.082, 4.65, .002), mats['line'], .001, .6)
    for i in range(6):
        box('Pedestrian lead-in · white marking', root, (2.54, -1.32 - i * .47, .0015), (1.31, .22, .002), mats['line'], .001, .55)
    curb_run(root, mats['curb'], -6, -1, 6 + WING_LEFT, tag='Parking curb')
    for index, (a, b, za, zb) in enumerate([(WING_LEFT, RAMP_LEFT, WALK_LEVEL, ROAD_LIP),
                                           (RAMP_LEFT, 2.54, ROAD_LIP, ROAD_LIP),
                                           (2.54, RAMP_RIGHT, ROAD_LIP, ROAD_LIP),
                                           (RAMP_RIGHT, WING_RIGHT, ROAD_LIP, WALK_LEVEL)]):
        piece, _ = straight_curb(mats['curb'], f'Dropped curb segment {index + 1}', b - a - .004, (za, zb))
        attach(piece, root, (a, -1, 0))
    curb_run(root, mats['curb'], WING_RIGHT, -1, 6 - WING_RIGHT, tag='Parking curb east')
    curb_run(root, mats['curb'], -6, 1.0, 7.10, tag='Plant bed curb')
    # The plant bed is above the walk. Shift these curb pieces one exposed course up.
    for child in root.children:
        if child.name.startswith('Plant bed curb'):
            child.location.z += WALK_LEVEL
    instance(models['curb-corner'], root, 'Corner curb', (1.10, 1.0, WALK_LEVEL))
    curb_run(root, mats['curb'], 2.3, 2.2, 2.50, math.pi / 2, tag='Plant bed return')
    for child in root.children:
        if child.name.startswith('Plant bed return'):
            child.location.z += WALK_LEVEL

    box('Grout field west', root, (-2.51, .0625, .097), (6.98, 1.875, .063), mats['joint'], .001, 1)
    box('Grout field east', root, (5.05, 1.91, .100), (1.90, 5.58, .060), mats['joint'], .001, 1)
    for x, name in [(-4.8, 'Sidewalk-west'), (-2.4, 'Sidewalk-main')]:
        instance(models['sidewalk'], root, name, (x, .025, .15))
    tile_field(root, 'Parking sidewalk edge', -6, .925, WING_LEFT, 1.0, .15, mats['paving'], 12)
    tile_field(root, 'Parking sidewalk transition', -1.2, RAMP_START, WING_LEFT, .925, .15, mats['paving'], 16)
    tile_field(root, 'Entry court east edge', WING_RIGHT, RAMP_START, 6, RAMP_END, .15, mats['paving'], 15)
    tile_field(root, 'Entry court east', RAMP_RIGHT, RAMP_END, 6, 4.7, .15, mats['paving'], 33)
    box('Paving foundation below parking walk', root, (-2.51, .0625, -.066), (6.98, 1.875, .298), mats['base'], .002, 1.0)
    box('Paving foundation below entrance apron', root, (5.05, -.035, -.066), (1.90, 1.68, .298), mats['base'], .002, 1.0)
    box('Paving foundation below entrance court', root, (4.63, 2.75, -.066), (2.74, 3.89, .298), mats['base'], .002, 1.0)

    # Form the continuous paved route around the kerb, with each tile field
    # clipped at the east-facing outer radius by a short ring of cut slabs.
    for index in range(3):
        y0 = 1 + index * .4
        y1 = y0 + .4
        xx = 1.10 + math.sqrt(max(0, CURB_RADIUS**2 - (y1 - 2.20)**2))
        tile_field(root, 'Paving beside curved bed', xx, y0, RAMP_RIGHT, y1, .15, mats['paving'], 50 + index)
        arc = [(1.10 + math.sqrt(max(0, CURB_RADIUS**2 - (y - 2.20)**2)), y)
               for y in [y0 + (y1 - y0) * i / 18 for i in range(19)]]
        arc = [(x + .004, y) for x, y in arc]
        wedge = [(arc[0][0], y0 + .003), (xx + .001, y0 + .003), (xx + .001, y1 - .003)]
        wedge.extend((x, y) for x, y in reversed(arc[1:-1]))
        if len(wedge) >= 3:
            path_polygon('Scribed paver along curb', root, wedge, .078, .149, mats['paving'][index], 1.25)
    tile_field(root, 'Entry court west', 2.3, 2.2, RAMP_RIGHT, 4.7, .15, mats['paving'], 70)
    tile_field(root, 'Approach landing', WING_LEFT, RAMP_END, RAMP_RIGHT, 1.0, .15, mats['paving'], 29)
    path_polygon('Approach base', root, [(WING_LEFT, RAMP_END), (RAMP_RIGHT, RAMP_END),
                                         (RAMP_RIGHT, 4.70), (2.17, 4.70), (1.10, 1.00),
                                         (WING_LEFT, 1.00)], -.24, .077, mats['base'], 1.5)
    approach(group('Dropped approach', root), mats)

    landscape(root, mats)
    instance(models['tree'], root, 'Tree-main', (-2.54, 2.93, .206))
    for index, (x, y, angle) in enumerate([(-4.82, 2.03, 16), (-3.95, 1.84, 141), (-1.32, 2.06, -22),
                                            (-.42, 2.39, 46), (.44, 2.81, 113), (-5.17, 3.21, 191)]):
        item = instance(models['shrub'], root, 'Shrub-main' if index == 4 else f'Shrub-{index + 1:02}', (x, y, .206), math.radians(angle))
        if index != 4:
            item.scale = (1.0, .93, .81 + .045 * index)
    box('Lamp foundation cap', root, (4.83, .79, -.042), (.344, .344, .420), mats['base'], .004, .65)
    instance(models['lamp'], root, 'Lamp-main', (4.83, .79, .168))
    instance(models['bollard'], root, 'Bollard-main', (3.24, 2.66, .15))
    instance(models['bollard'], root, 'Bollard-east', (5.14, 2.66, .15))
    facade(root, mats)
    return root


def export(root, filename):
    bpy.ops.object.select_all(action='DESELECT')
    for item in [root, *root.children_recursive]:
        item.select_set(True)
    bpy.ops.export_scene.gltf(filepath=str(HERE / filename), export_format='GLB',
                             use_selection=True, export_apply=True, export_extras=True,
                             export_image_format='AUTO', export_yup=True, export_vertex_color='ACTIVE',
                             export_tangents=False, export_materials='EXPORT')
    record_material_tints(HERE / filename)


def record_material_tints(path):
    # Image links override the default Principled colour during export.
    # Use glTF's factor so pavers can share one embedded texture.
    data = path.read_bytes()
    size = struct.unpack_from('<I', data, 12)[0]
    document = json.loads(data[20:20 + size])
    for mat in document['materials']:
        tint = mat.get('extras', {}).pop('Diffuse tint', None)
        if tint:
            mat['pbrMetallicRoughness']['baseColorFactor'] = tint
        if mat['name'] == 'Entrance · tinted glazing':
            mat['alphaMode'] = 'BLEND'
            mat['pbrMetallicRoughness']['baseColorFactor'][3] = .66
        if mat.get('extras') == {}:
            del mat['extras']
    encoded = json.dumps(document, separators=(',', ':')).encode()
    encoded += b' ' * (-len(encoded) % 4)
    binary = data[20 + size:]
    header = struct.pack('<4sIII4s', b'glTF', 2, len(encoded) + len(binary) + 20, len(encoded), b'JSON')
    path.write_bytes(header + encoded + binary)


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = 'METRIC'
    with TemporaryDirectory(prefix='roadside-maps-') as folder:
        mats = textures(folder)
    straight, _ = straight_curb(mats['curb'])
    models = {'curb-straight': straight, 'curb-corner': curved_curb(mats['curb']),
              'sidewalk': sidewalk(mats['paving'], mats['joint']),
              'tree': tree(mats['bark']), 'shrub': shrub(mats['bark']),
              'lamp': lamp(mats), 'bollard': bollard(mats)}
    for key, obj in models.items():
        export(obj, f'{key}.glb')
    export(tree(mats['bark'], lite=True), 'tree-lite.glb')
    export(site(mats, models), 'roadside.glb')


if __name__ == '__main__':
    main()

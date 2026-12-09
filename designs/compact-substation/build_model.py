"""Build the exterior asset in Blender. Specify --blend to also save the editable model."""

import math
import sys
from pathlib import Path

import bpy
from mathutils import Vector

SOURCE = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(SOURCE.parent / "campus-section"))
from campus_surfaces import grain, project_uv


bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = "METRIC"
scene.unit_settings.scale_length = 1

# Exterior envelope of the 6-degree roof variant from ABB's product sheet.
LENGTH, DEPTH, HEIGHT = 2.734, 1.534, 1.997
BODY_LENGTH, BODY_DEPTH = 2.630, 1.430
BODY_TOP = 1.873
PLINTH = .302
X, Y = BODY_LENGTH / 2, BODY_DEPTH / 2


def material(name, hex_rgb, roughness, metallic=0):
    channels = [int(hex_rgb[i:i+2], 16) / 255 for i in (0, 2, 4)]
    color = tuple(v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4 for v in channels)
    result = bpy.data.materials.new(name)
    result.diffuse_color = (*color, 1)
    result.use_nodes = True
    bsdf = result.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1)
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    return result


paint = material("Oxide red painted galvanized steel", "68382d", .63, .18)
fold = material("Shaded steel folds", "583023", .73, .21)
blades = material("Recessed painted louvre blades", "502c24", .76, .14)
roof_paint = material("Dark coated roof sheet", "2c2d29", .57, .37)
gasket = material("Black EPDM seal", "262422", .88)
steel = material("Satin stainless fittings", "a9a5a0", .39, .69)
lock = material("Brushed lock body", "918977", .47, .55)
baffle = material("Recessed dark baffle", "251d1a", .92)
concrete = material("Fine-grained concrete plinth", "989590", .91)
grain(concrete, "989590", seed=628, mottling=.061, granules=.072)
grain(paint, "68382d", seed=519, mottling=.018, granules=.008)


def group(name, parent=None, **extras):
    item = bpy.data.objects.new(name, None)
    scene.collection.objects.link(item)
    item.parent = parent
    item.empty_display_type = "PLAIN_AXES"
    item.empty_display_size = .12
    for key, value in extras.items():
        item[key] = value
    return item


def mesh(name, parent, vertices, faces, finish, bevel=0, uv=None):
    geometry = bpy.data.meshes.new(name)
    geometry.from_pydata(vertices, [], faces)
    geometry.update()
    geometry.materials.append(finish)
    if uv or finish == paint:
        project_uv(geometry, {0: uv or .81})
    item = bpy.data.objects.new(name, geometry)
    scene.collection.objects.link(item)
    item.parent = parent
    if bevel:
        edge = item.modifiers.new("Folded or dressed edges", "BEVEL")
        edge.width, edge.segments = bevel, 2
        edge.harden_normals = True
        normals = item.modifiers.new("Weighted normals", "WEIGHTED_NORMAL")
        normals.keep_sharp = True
    return item


def box(name, parent, center, size, finish, bevel=0, uv=None):
    a, b, c = (v / 2 for v in size)
    vertices = [
        (-a, -b, -c), (a, -b, -c), (a, b, -c), (-a, b, -c),
        (-a, -b, c), (a, -b, c), (a, b, c), (-a, b, c),
    ]
    faces = [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    item = mesh(name, parent, vertices, faces, finish, bevel, uv)
    item.location = center
    return item


def span(name, parent, first, last, width, finish):
    a, b = Vector(first), Vector(last)
    piece = box(name, parent, (a+b)/2, (width, width, (b-a).length), finish, width*.13)
    piece.rotation_mode = "QUATERNION"
    piece.rotation_quaternion = (b-a).to_track_quat("Z", "Y")
    return piece


def hinge(parent, u, height, opening_side):
    box("Hinge mounting leaf", parent, (u-opening_side*.012, -.006, height),
        (.032, .004, .043), fold, .001)
    box("Door hinge leaf", parent, (u+opening_side*.014, -.0075, height),
        (.023, .005, .038), paint, .001)
    for offset, length in [(-.016, .013), (0, .017), (.016, .013)]:
        bpy.ops.mesh.primitive_cylinder_add(vertices=16, radius=.0065, depth=length)
        barrel = bpy.context.object
        barrel.name = "Stainless hinge pin barrel"
        barrel.parent = parent
        barrel.location = (u, -.014, height+offset)
        barrel.data.materials.append(steel)
        for face in barrel.data.polygons:
            face.use_smooth = len(face.vertices) == 4


def panel_span(parent, u0, u1, low, high, finish, name="Folded cladding panel"):
    return box(name, parent, ((u0+u1)/2, .004, (low+high)/2), (u1-u0, .022, high-low), finish, .0014)


def keeper_eye(parent, u, t, z):
    """Make the steel eye as a ring with an open bore in its centre."""
    count = 20
    vertices = [
        (r*math.cos(math.tau*i/count), r*math.sin(math.tau*i/count), offset)
        for offset, r in [(-.002, .010), (-.002, .0045), (.002, .010), (.002, .0045)]
        for i in range(count)
    ]
    faces = []
    for i in range(count):
        j = (i+1)%count
        faces.extend([
            (i, count+i, count+j, j),
            (2*count+i, 2*count+j, 3*count+j, 3*count+i),
            (i, j, 2*count+j, 2*count+i),
            (count+i, 3*count+i, 3*count+j, count+j),
        ])
    item = mesh("Perforated hasp eye", parent, vertices, faces, steel, .00035)
    item.location = (u, t, z)


def lock_shackle(parent, u, t, z):
    radius = .008
    path = [
        (u-radius, z-.027, -1, 0),
        *[(u+radius*math.cos(a), z-.013+radius*math.sin(a), math.cos(a), math.sin(a))
          for a in (math.pi*(1-i/16) for i in range(17))],
        (u+radius, z-.027, 1, 0),
    ]
    sides = 10
    vertices = [
        (x+.0018*nx*math.cos(a), t+.0018*math.sin(a), height+.0018*nz*math.cos(a))
        for x, height, nx, nz in path for a in (math.tau*i/sides for i in range(sides))
    ]
    faces = []
    for ring in range(len(path)-1):
        for i in range(sides):
            j = (i+1)%sides
            faces.append((ring*sides+i, (ring+1)*sides+i, (ring+1)*sides+j, ring*sides+j))
    item = mesh("Bent padlock shackle", parent, vertices, faces, steel)
    for face in item.data.polygons:
        face.use_smooth = True


def door_hardware(parent, u, z):
    hardware = group("DOOR_HARDWARE", parent)
    box("Handle mounting plate", hardware, (u, -.009, z+.017), (.039, .014, .083), fold, .002)
    box("Handle pivot hub", hardware, (u, -.023, z+.019), (.017, .016, .019), steel, .0028)
    span("Steel operating lever", hardware, (u, -.033, z+.014), (u, -.034, z+.068), .009, steel)
    # The keeper projects from the mounting plate and surrounds one shackle leg.
    box("Hasp mounting plate", hardware, (u-.008, -.009, z-.021), (.028, .014, .036), fold, .0015)
    box("Hasp folded tongue", hardware, (u-.008, -.023, z-.019), (.017, .021, .004), steel, .0006)
    keeper_eye(hardware, u-.008, -.040, z-.019)
    lock_shackle(hardware, u, -.040, z)
    box("Padlock body", hardware, (u, -.043, z-.037), (.027, .016, .030), lock, .002)


def door_set(parent, u0, u1, low, high, seam):
    box("Recess behind access door", parent, ((u0+u1)/2, .025, (low+high)/2),
        (u1-u0+.011, .035, high-low+.011), gasket, .0018)
    for left, right in [(u0, seam-.004), (seam+.004, u1)]:
        panel_span(parent, left, right, low, high, paint, "Closed access door leaf")
        box("Folded door return", parent, ((left+right)/2, -.008, low+.016),
            (right-left-.013, .004, .012), fold, .001)
    for u, opening_side in [(u0+.009, 1), (u1-.009, -1)]:
        for height in [low+.174, low+.466, high-.169]:
            hinge(parent, u, height, opening_side)
    door_hardware(parent, seam+.032, low+.738)


def louvre(parent, center, width, height, row_count):
    u, z = center
    edge = .018
    pitch = (height-2*edge)/row_count
    for sign in (-1, 1):
        box("Louvre pressed stile", parent, (u+sign*(width-edge)/2, -.005, z), (edge, .032, height), fold, .0016)
        box("Louvre weather rail", parent, (u, -.005, z+sign*(height-edge)/2), (width-2*edge, .036, edge), fold, .0016)
    box("Louvre cavity setback", parent, (u, .050, z), (width-.015, .011, height-.015), baffle)
    for i in range(row_count):
        blade_z = z+((i+.5)-row_count/2)*pitch
        blade = box("Downward facing pressed louvre blade", parent, (u, .008, blade_z),
                    (width-2*edge, .033, .0042), blades, .0012)
        blade.rotation_euler.x = math.radians(30)


root = group("TERRA_6C", meters=True, model="Terra 6C", drawing="1VNA000001X0304",
             envelope_mm=[2734, 1534, 1997], asset="Exterior", asset_anchor="base-centre")
foundation = group("CONCRETE_PLINTH", root)
box("Formed concrete base", foundation, (0, 0, PLINTH/2),
    (BODY_LENGTH-.017, BODY_DEPTH-.024, PLINTH), concrete, .009, uv=.79)

case = group("STEEL_ENCLOSURE", root)
box("Galvanized base-frame skirt", case, (0, 0, PLINTH+.023), (BODY_LENGTH, BODY_DEPTH, .046), fold, .0025)
for x in [-X+.018, X-.018]:
    for y in [-Y+.018, Y-.018]:
        box("Seamed enclosure corner", case, (x, y, (PLINTH+BODY_TOP)/2),
            (.034, .034, BODY_TOP-PLINTH), paint, .0024)

# Use a face-local coordinate system. Negative local Y faces the viewer outside.
def face(name, location, yaw):
    wall = group(name, case)
    wall.location = location
    wall.rotation_euler.z = yaw
    return wall


bottom, top = PLINTH+.042, BODY_TOP
vent_face = face("VENTILATED_LONG_SIDE", (0, -Y, 0), 0)
vent_left, vent_right = -.724, -.246
vent_low, vent_high = 1.146, 1.475
for limits in [
    (-X+.018, vent_left, bottom, top), (vent_right, X-.018, bottom, top),
    (vent_left, vent_right, bottom, vent_low), (vent_left, vent_right, vent_high, top)
]:
    panel_span(vent_face, *limits, paint)
for index, offset in enumerate([-.121, .121], 1):
    louvre(group("VENT_LOUVRE_"+str(index), vent_face),
           ((vent_left+vent_right)/2+offset, (vent_low+vent_high)/2), .236, .329, 13)
box("Louvre meeting mullion", vent_face, ((vent_left+vent_right)/2, -.005, (vent_low+vent_high)/2),
    (.019, .039, .328), fold, .0012)

end_face = face("END_ACCESS_DOORS", (X, 0, 0), math.pi/2)
door_set(end_face, -Y+.040, Y-.040, bottom+.039, top-.056, .256)
panel_span(end_face, -Y+.017, Y-.017, bottom, bottom+.032, paint, "End sill")
panel_span(end_face, -Y+.017, Y-.017, top-.049, top, paint, "End door header")

other_end = face("OPPOSITE_END_PANEL", (-X, 0, 0), -math.pi/2)
panel_span(other_end, -Y+.016, Y-.016, bottom, top, paint)

service_face = face("OPPOSITE_LONG_SIDE", (0, Y, 0), math.pi)
panel_span(service_face, -X+.018, -X+.366, bottom, top, paint, "End bay cladding")
panel_span(service_face, X-.167, X-.018, bottom, top, paint, "Return bay cladding")
door_set(service_face, -X+.371, X-.172, bottom+.037, top-.049, -.337)
panel_span(service_face, -X+.371, X-.172, bottom, bottom+.031, paint, "Lower removable access strip")
panel_span(service_face, -X+.371, X-.172, top-.044, top, paint, "Long side header")

roof = group("FOLDED_ROOF", root)
half_length, half_depth = LENGTH/2, DEPTH/2
rise = math.tan(math.radians(6)) * half_depth
eave = HEIGHT-rise
edge_depth = .031
side_top = HEIGHT-edge_depth-math.tan(math.radians(6))*Y-.006
for side in [-1, 1]:
    cap = [(-Y, BODY_TOP-.008), (Y, BODY_TOP-.008), (Y, side_top),
           (0, HEIGHT-edge_depth-.006), (-Y, side_top)]
    if side < 0:
        cap.reverse()
    mesh("Folded gable closure", roof, [(side*X, y, z) for y, z in cap],
         [(0, 1, 2, 3, 4)], fold)
profile = [(-half_depth, eave-edge_depth), (0, HEIGHT-edge_depth), (half_depth, eave-edge_depth),
           (half_depth, eave), (0, HEIGHT), (-half_depth, eave)]
vertices = [(x, y, z) for x in [-half_length, half_length] for y, z in profile]
sides = [(i, (i+1)%6, (i+1)%6+6, i+6) for i in range(6)]
mesh("Six degree folded roof cap", roof, vertices, [(5, 4, 3, 2, 1, 0), (6, 7, 8, 9, 10, 11), *sides],
     roof_paint, .0017)
for y in [-half_depth+.009, half_depth-.009]:
    box("Continuous downturned drip edge", roof, (0, y, eave-.025),
        (LENGTH-.012, .016, .032), roof_paint, .0014)
for x in [-half_length+.009, half_length-.009]:
    for sign in (-1, 1):
        span("Sloping gable trim", roof, (x, 0, HEIGHT-.031),
             (x, sign*(half_depth-.009), eave-.029), .014, roof_paint)

# Pin the documented envelope and asset origin independently of the export axis conversion.
bpy.context.view_layer.update()
depsgraph = bpy.context.evaluated_depsgraph_get()
extent = [
    item.matrix_world @ vertex.co
    for original in scene.objects if original.type == "MESH"
    for item in [original.evaluated_get(depsgraph)]
    for vertex in item.data.vertices
]
minimum = [min(point[axis] for point in extent) for axis in range(3)]
maximum = [max(point[axis] for point in extent) for axis in range(3)]
for axis, dimension in enumerate((LENGTH, DEPTH, HEIGHT)):
    assert abs(maximum[axis]-minimum[axis]-dimension) < 1e-5, (minimum, maximum)
assert abs(minimum[2]) < 1e-5

args = sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else []
if args == ["--blend"]:
    bpy.ops.wm.save_as_mainfile(filepath=str(SOURCE / "terra-6c.blend"), compress=True)
bpy.ops.export_scene.gltf(filepath=str(SOURCE / "terra-6c.glb"), export_format="GLB", export_yup=True,
                          export_extras=True, export_animations=False, export_cameras=False, export_lights=False)
print("Terra 6C bounds in metres:", minimum, maximum)

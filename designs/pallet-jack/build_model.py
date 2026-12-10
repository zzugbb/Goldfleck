"""Build the independent AM 22 NH short-fork reference GLB in metres."""

import json
import math
import sys
from pathlib import Path

import bpy
from mathutils import Matrix, Vector

SOURCE = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(SOURCE.parent / "campus-section"))
from campus_surfaces import grain, project_uv

D = json.loads((SOURCE / "dimensions.json").read_text())
HEEL = D["overallLength"] - D["rearOverhang"] - D["forkLength"]
TIP = HEEL + D["forkLength"]
LOAD = D["wheelbase"]
TOP = D["forkHeight"]

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = "METRIC"
textured = set()


def finish(name, rgb, roughness, metal, seed=None):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    rgba = tuple(v/12.92 if v <= .04045 else ((v+.055)/1.055)**2.4
                 for v in (int(rgb[i:i+2], 16)/255 for i in (0, 2, 4))) + (1,)
    mat.diffuse_color = rgba
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = rgba
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Metallic"].default_value = metal
    if seed is not None:
        grain(mat, rgb, seed=seed, mottling=.018, granules=.032)
        textured.add(mat)
    return mat


yellow = finish("Golden yellow · powder-coated folded steel", "e29906", .42, .22, 438)
casting = finish("Phosphate charcoal · cast hydraulic housing", "363b3d", .54, .38, 709)
handle = finish("Fine textured black · tiller", "2c3132", .57, .17, 255)
steel = finish("Satin zinc-plated steel · axles and fasteners", "a2a6a5", .35, .79)
chrome = finish("Ground chrome · piston and bearing races", "b4bdbe", .23, .92)
rubber = finish("Soot grey · solid rubber tread", "292c2d", .78, .02, 831)
urethane = finish("Natural amber · load roller polyurethane", "9b682d", .48, .03, 175)
seal = finish("Black oxide and nitrile · seals", "222425", .62, .13)
label = finish("Charcoal · fork carriage identification", "343027", .63, .05)
hub_metal = finish("Satin die-cast steering hub", "a0a5a1", .39, .70)
spring_metal = finish("Zinc-plated return spring", "c5b68c", .32, .75)
lever = finish("Three-position release lever · black polymer", "454746", .54, .06)


def node(name, parent=None, pos=(0, 0, 0), **extras):
    item = bpy.data.objects.new(name, None)
    scene.collection.objects.link(item)
    item.parent, item.location = parent, pos
    for key, value in extras.items():
        item[key] = value
    return item


def mesh(name, parent, verts, faces, mat, bevel=0):
    data = bpy.data.meshes.new(name)
    data.from_pydata(verts, [], faces)
    data.update()
    data.materials.append(mat)
    if mat in textured:
        project_uv(data, {0: .28})
    item = bpy.data.objects.new(name, data)
    scene.collection.objects.link(item)
    item.parent = parent
    if bevel:
        modifier = item.modifiers.new("Rounded manufacture edges", "BEVEL")
        modifier.width, modifier.segments, modifier.harden_normals = bevel, 3, True
        item.modifiers.new("Weighted normals", "WEIGHTED_NORMAL").keep_sharp = True
    return item


def extrude(name, parent, outline, lower, upper, mat, bevel=0):
    count = len(outline)
    verts = [(x, y, z) for z in (lower, upper) for x, y in outline]
    faces = [tuple(reversed(range(count))), tuple(range(count, 2*count))]
    faces += [(i, (i+1) % count, (i+1) % count + count, i + count) for i in range(count)]
    return mesh(name, parent, verts, faces, mat, bevel)


def box(name, parent, center, size, mat, bevel=0):
    x, y, z = (v/2 for v in size)
    item = extrude(name, parent, [(-x, -y), (x, -y), (x, y), (-x, y)], -z, z, mat, bevel)
    item.location = center
    return item


def yc_profile(name, parent, profile, y, width, mat, bevel=0):
    item = extrude(name, parent, profile, -width/2, width/2, mat, bevel)
    item.rotation_euler.x = math.pi/2
    item.location.y = y
    return item


def axle(name, parent, a, b, profile, mat, sides=36):
    start, delta = Vector(a), Vector(b)-Vector(a)
    rot = delta.to_track_quat("Z", "Y")
    verts = []
    for step, radius in profile:
        verts.extend(start + rot @ Vector((radius*math.cos(i*math.tau/sides),
                                           radius*math.sin(i*math.tau/sides),
                                           step*delta.length)) for i in range(sides))
    faces = [tuple(reversed(range(sides)))]
    for ring in range(len(profile)-1):
        lo, hi = ring*sides, (ring+1)*sides
        faces.extend((lo+i, lo+(i+1) % sides, hi+(i+1) % sides, hi+i) for i in range(sides))
    faces.append(tuple((len(profile)-1)*sides+i for i in range(sides)))
    item = mesh(name, parent, verts, faces, mat)
    for poly in item.data.polygons[1:-1]:
        poly.use_smooth = sides > 8
    return item


def cylinder(name, parent, a, b, radius, mat, sides=36):
    return axle(name, parent, a, b, [(0, radius*.93), (.06, radius), (.94, radius), (1, radius*.93)], mat, sides)


def tube(name, parent, path, radius, mat, sides=16):
    points = [Vector(point) for point in path]
    verts, faces = [], []
    lateral = Vector((1, 0, 0))
    for i, point in enumerate(points):
        axis = (points[min(i+1, len(points)-1)] - points[max(i-1, 0)]).normalized()
        lateral = (lateral - axis*lateral.dot(axis)).normalized()
        up = axis.cross(lateral)
        verts.extend(point + radius*(math.cos(j*math.tau/sides)*lateral +
                                     math.sin(j*math.tau/sides)*up) for j in range(sides))
        if i:
            a, b = (i-1)*sides, i*sides
            faces.extend((a+j, a+(j+1) % sides, b+(j+1) % sides, b+j) for j in range(sides))
    end = (len(points)-1)*sides
    faces += [tuple(reversed(range(sides))), tuple(end+i for i in range(sides))]
    item = mesh(name, parent, verts, faces, mat)
    for poly in item.data.polygons[:-2]:
        poly.use_smooth = True
    return item


def rounded(points, trim):
    points = [Vector(point) for point in points]
    curve = [points[0]]
    for before, point, after in zip(points, points[1:], points[2:]):
        a = point.lerp(before, min(.45, trim/(point-before).length))
        b = point.lerp(after, min(.45, trim/(after-point).length))
        curve.extend((1-t)**2*a + 2*t*(1-t)*point + t*t*b for t in (0, .2, .4, .6, .8, 1))
    return [*curve, points[-1]]


def lift_hood(parent):
    # The pressing bends over the top of the two uprights to cover the ram saddle.
    # These stations describe the arch from the steering side to the fork side.
    stations = [(-.022,.350,.156),(-.007,.360,.166),(.011,.372,.180),(.033,.382,.193),
                (.058,.385,.199),(.081,.382,.197),(.107,.370,.188),(.128,.354,.174)]
    verts, faces = [], []
    for i,(x,z,width) in enumerate(stations):
        verts.extend([(x,-width,z-.012),(x,width,z-.012),(x,width,z),(x,-width,z)])
        if i:
            a,b = 4*(i-1),4*i
            faces.extend((a+j,a+(j+1)%4,b+(j+1)%4,b+j) for j in range(4))
    end = 4*(len(stations)-1)
    faces += [(3,2,1,0),(end,end+1,end+2,end+3)]
    item = mesh("Radiused pressed-steel hood above ram saddle",parent,verts,faces,yellow,.002)
    for poly in item.data.polygons[:-2]:
        poly.use_smooth = poly.index%4 in (0,2)
    return item


def lift_link(parent, side):
    # Bring the inner ends together above the tyres and flare apart only
    # after clearing the steering envelope.
    stations = [(.020,.022,.188),(.055,.035,.188),(.090,.054,.174),
                (.116,.078,.148),(.139,.107,.108),(.148,.133,.077)]
    verts, faces = [], []
    for i,(x,y,z) in enumerate(stations):
        verts.extend([(x,side*(y-.006),z-.010),(x,side*(y+.006),z-.010),
                      (x,side*(y+.006),z+.010),(x,side*(y-.006),z+.010)])
        if i:
            a,b = 4*(i-1),4*i
            faces.extend((a+j,a+(j+1)%4,b+(j+1)%4,b+j) for j in range(4))
    end = 4*(len(stations)-1)
    faces += [(3,2,1,0),(end,end+1,end+2,end+3)]
    if side < 0:
        faces = [tuple(reversed(face)) for face in faces]
    return mesh("Lift rocker between carriage and steering collar",parent,verts,faces,casting,.0025)


def fork_return(parent, side):
    # The channel follows the taper of the upper pressing all the way to
    # the entry-roller pocket. Each station is x, outside edge, lower lip.
    stations = [(HEEL-.015, .075, .030), (TIP-.284, .075, .030), (TIP-.184, .075, .034)]
    for i in range(13):
        progress = i/12
        angle = math.pi/2-progress*1.15
        stations.append((TIP-.095+.095*math.cos(angle), .075*math.sin(angle), .047+.018*progress))
    verts, faces = [], []
    for i, (x, outside, z) in enumerate(stations):
        inside = outside-.008
        verts.extend([(x, side*inside, z), (x, side*outside, z),
                      (x, side*outside, TOP-.004), (x, side*inside, TOP-.004)])
        if i:
            a, b = 4*(i-1), 4*i
            faces.extend((a+j, a+(j+1)%4, b+(j+1)%4, b+j) for j in range(4))
    end = 4*(len(stations)-1)
    faces += [(3,2,1,0), (end,end+1,end+2,end+3)]
    if side < 0:
        faces = [tuple(reversed(face)) for face in faces]
    return mesh("Tapered downfolded channel wall", parent, verts, faces, yellow, .0024)


def cut(item, cutter):
    bevels = list(item.modifiers)
    mod = item.modifiers.new("Through-cut service opening", "BOOLEAN")
    mod.object, mod.operation = cutter, "DIFFERENCE"
    bpy.context.view_layer.objects.active = item
    item.select_set(True)
    item.modifiers.move(len(bevels), 0)
    bpy.ops.object.modifier_apply(modifier=mod.name)
    item.select_set(False)
    bpy.data.objects.remove(cutter, do_unlink=True)


def steering_hub(wheel, side, width, radius):
    # Eight shallow radial flutes in the pressed disc, as in the product close-up.
    # The flange and central recessed cap remain concentric with the tyre.
    sections, faces, verts = 96, [], []
    for rim, depth, flute in [(radius*.77, .0005, 0), (radius*.72, .0040, 0),
                              (radius*.62, .0032, .0022), (radius*.33, .0017, .0013),
                              (radius*.27, .0025, 0)]:
        for i in range(sections):
            angle = i*math.tau/sections
            recess = flute*(.5+.5*math.cos(8*angle))**6
            verts.append((rim*math.cos(angle),side*(width/2+depth-recess),rim*math.sin(angle)))
    for ring in range(4):
        a,b = ring*sections,(ring+1)*sections
        faces.extend((a+i,a+(i+1)%sections,b+(i+1)%sections,b+i) for i in range(sections))
    if side > 0:
        faces = [tuple(reversed(face)) for face in faces]
    item = mesh("Pressed eight-flute steering hub",wheel,verts,faces,hub_metal)
    for face in item.data.polygons:
        face.use_smooth = True
    surface = side*width/2
    cylinder("Central grease dust cap",wheel,(0,surface,0),
             (0,surface+side*.006,0),radius*.26,steel)
    cylinder("Dust cap retaining flange",wheel,(0,surface+side*.002,0),
             (0,surface+side*.0035,0),radius*.30,casting)


def roller(name, parent, x, y, z, width, radius, tread, outer_side=0):
    wheel = node(name, parent, (x, y, z))
    a, b = -width/2, width/2
    axle("Crowned load-bearing tread", wheel, (0, a, 0), (0, b, 0),
         [(0, radius*.89), (.07, radius*.96), (.18, radius), (.82, radius),
          (.93, radius*.96), (1, radius*.89)], tread, 48)
    for sign in (-1, 1):
        if sign == outer_side:
            steering_hub(wheel, sign, width, radius)
            continue
        side = sign*b
        cylinder("Recessed wheel core", wheel, (0, side-sign*.002, 0), (0, side+sign*.0006, 0), radius*.72, casting)
        cylinder("Pressed bearing race", wheel, (0, side, 0), (0, side+sign*.0026, 0), radius*.35, chrome)
        cylinder("Flush axle end", wheel, (0, side, 0), (0, side+sign*.0045, 0), radius*.18, seal, 12)
    return wheel


def rivet(name, parent, a, b, r=.004):
    return cylinder(name, parent, a, b, r, steel, 8)


def marking(parent):
    bpy.ops.object.text_add()
    item = bpy.context.object
    item.name = "AM 22 · carriage identification"
    item.parent = parent
    item.data.body = "AM 22"
    item.data.size = .038
    item.data.space_character = 1.15
    item.data.materials.append(label)
    # The viewer reads it along the right cheek, near the factory identifier.
    item.location = (.093, -.2255, .256)
    baseline = Vector((.49, 0, -.87))
    normal = Vector((0, -1, 0))
    up = normal.cross(baseline)
    item.rotation_euler = Matrix((baseline, up, normal)).transposed().to_euler()
    bpy.ops.object.convert(target="MESH")
    item.select_set(False)


root = node("AM22_SHORT_NH", metres=True, wheelbase_mm=755, fork_length_mm=795)
body = node("CARRIAGE", root)
forks = node("FORKS", body)
node("FORK_LOAD_AXLE", root, (LOAD, 0, D["loadDiameter"]/2))
node("FORK_HEEL", root, (HEEL, 0, TOP))
half = D["forkWidth"]/2
fork_centers = (D["forkSpread"]-D["forkWidth"])/2

for suffix, offset in (("L", -fork_centers), ("R", fork_centers)):
    fork = node("FORK_"+suffix, forks, (0, offset, 0))
    # A real opening through the thin deck exposes the tandem rollers.
    profile = [(HEEL-.016, -half)]
    for i in range(29):
        angle = math.pi*(i/28-.5)
        profile.append((TIP-.095+.095*math.cos(angle), half*math.sin(angle)))
    profile.append((HEEL-.016, half))
    plate = extrude("Pressed fork deck with radiused entry nose", fork, profile, TOP-.006, TOP, yellow, .0025)
    opening = [(LOAD-.092,-.030), (LOAD-.082,-.039), (LOAD+.077,-.039), (LOAD+.092,-.028),
               (LOAD+.092,.028), (LOAD+.077,.039), (LOAD-.082,.039), (LOAD-.092,.030)]
    tool = extrude("Temporary opening die", fork, opening, .050, .100, steel)
    cut(plate, tool)
    # The two small rectangular apertures trail the main window on the short-fork pressing.
    for lateral in (-.023, .023):
        slot = box("Temporary die for fork opening",fork,(LOAD-.120,lateral,.084),
                   (.024,.019,.028),steel)
        cut(plate, slot)
    for side in (-1, 1):
        fork_return(fork, side)
        box("Roller window edge return", fork, (LOAD, side*.042, .071), (.176,.006,.012), yellow, .0015)
        yc_profile("Reinforced heel gusset", fork,
                   [(HEEL-.012,.034),(HEEL+.100,.034),(HEEL+.061,.069),(HEEL-.012,.076)],
                   side*.048, .0075, casting, .0018)
    box("Forward underside channel brace",fork,(LOAD+.113,0,.059),(.018,.135,.029),yellow,.002)
    # The rear brace bridges between the small openings, leaving a sightline through both.
    box("Rear slot bridge",fork,(LOAD-.120,0,.059),(.024,.019,.026),yellow,.002)
    for side in (-1, 1):
        yc_profile("Tandem rocker side plate", fork,
                   [(LOAD-.086,.042),(LOAD-.076,.026),(LOAD-.051,.023),(LOAD-.026,.036),
                    (LOAD+.026,.036),(LOAD+.051,.023),(LOAD+.076,.026),(LOAD+.086,.042),
                    (LOAD+.057,.054),(LOAD+.018,.058),(LOAD+.013,.069),
                    (LOAD-.022,.069),(LOAD-.057,.054)],
                   side*.038, .010, casting, .0025)
        rivet("Rocker pivot retaining head", fork, (LOAD, side*.041,.055), (LOAD, side*.053,.055), .0085)
        rivet("Channel cross pin", fork, (LOAD-.112,side*.069,.054),(LOAD-.112,side*.075,.054),.006)
    cylinder("Tandem hinge pin", fork, (LOAD,-.053,.055),(LOAD,.053,.055),.007,steel)
    for index, x in enumerate((LOAD-.048, LOAD+.048), start=1):
        lz = D["loadDiameter"]/2
        roller("LOAD_ROLLER_"+str(index), fork, x, 0, lz, .064, lz, urethane)
        cylinder("Tandem cross axle", fork, (x,-.046,lz),(x,.046,lz),.0062,steel)
    # Small nose entry rollers guide the tapered tips over a pallet cross board.
    tip_x = TIP-.067
    for side in (-1, 1):
        box("Entry roller cheek", fork, (tip_x, side*.032, .061), (.032,.006,.028), casting, .002)
    roller("ENTRY_ROLLER", fork, tip_x, 0, .054, .047, .014, seal)
    cylinder("Entry roller cross pin", fork, (tip_x,-.038,.054),(tip_x,.038,.054),.004,steel)
    cylinder("Load roller actuation rod", fork, (.151,0,.052),(LOAD-.107,0,.051),.0075,steel,20)
    for side in (-1,1):
        yc_profile("Actuation rod clevis cheek",fork,
                   [(LOAD-.113,.041),(LOAD-.077,.035),(LOAD-.065,.047),(LOAD-.078,.059),(LOAD-.113,.061)],
                   side*.012,.005,casting,.002)
    cylinder("Actuation clevis pin",fork,(LOAD-.074,-.017,.047),(LOAD-.074,.017,.047),.0045,steel,16)

# The yellow lift frame wraps around the hydraulic unit and joins both fork heels.
cheek_outline = [(.105,.032),(.242,.032),(.242,.081),(.180,.229),(.151,.304),
                 (.123,.349),(.080,.374),(.042,.374),(.018,.355),(.029,.316),(.072,.216)]
for side in (-1, 1):
    sleeve = [(.168,.030),(.266,.030),(.266,.076),(.202,.076),(.168,.060)]
    yc_profile("Welded transition from upright into lower fork flange", body,
               sleeve, side*.224, .068, yellow, .004)
    yc_profile("Formed lift frame cheek", body, cheek_outline, side*.185, .080, yellow, .009)
    yc_profile("Boxed return on lift cheek", body,
               [(.089,.078),(.204,.078),(.157,.212),(.123,.276),(.097,.294),(.071,.241)],
               side*.143, .008, yellow, .004)
    cylinder("Lower link pivot", body, (.139,side*.130,.075),(.139,side*.224,.075),.0095,steel)
lift_hood(body)
box("Solid crossmember joining the fork channels", body, (.187,0,.061), (.103,.446,.058), yellow, .006)
cylinder("Saddle for the lift ram", body, (0,0,.331),(0,0,.357),.032,casting)
for side in (-1,1):
    lift_link(body, side)
    rivet("Lift rocker collar pin",body,(.021,side*.015,.188),(.021,side*.031,.188),.006)
    rivet("Lift rocker heel pin",body,(.145,side*.124,.077),(.145,side*.139,.077),.0055)

marking(body)

steer = node("STEERING_AXIS", root)
pump = node("HYDRAULICS", steer)
sz = D["steerDiameter"]/2
steer_half = D["steerTrack"]/2
cylinder("Steering axle across both wheels", steer, (0,-.087,sz),(0,.087,sz),.0142,steel)
for direction in (-1, 1):
    side = direction*steer_half
    roller("STEERING_WHEEL_"+("L" if direction<0 else "R"),steer,0,side,sz,
           D["steerWidth"],sz,rubber,outer_side=direction)

box("Cast steering axle carrier", pump, (0,0,.111), (.084,.081,.102), casting, .014)
cylinder("Thrust bearing seat", pump, (0,0,.155),(0,0,.193),.038, casting)
cylinder("Rotation thrust bearing and retainer", pump, (0,0,.168),(0,0,.177),.039, chrome)
base_outline = [(-.153,-.046),(-.130,-.063),(.038,-.058),(.067,-.038),(.067,.038),
                (.043,.059),(-.128,.059),(-.153,.042)]
extrude("Cast hydraulic valve block",pump,base_outline,.190,.229,casting,.009)
main_ram_x = 0
cylinder("Hydraulic lift barrel",pump,(main_ram_x,0,.205),(main_ram_x,0,.297),.032, casting)
cylinder("Threaded rod gland",pump,(main_ram_x,0,.286),(main_ram_x,0,.307),.030,steel)
cylinder("Nitrile wiper ring",pump,(main_ram_x,0,.307),(main_ram_x,0,.309),.023,seal)
cylinder("Polished lift piston",pump,(main_ram_x,0,.272),(main_ram_x,0,.339),.017,chrome)
cylinder("Hand pump cartridge",pump,(-.094,0,.206),(-.094,0,.278),.020,casting)
cylinder("Plunger guide ring",pump,(-.094,0,.265),(-.094,0,.283),.018,steel)
cylinder("Polished hand pump plunger",pump,(-.094,0,.276),(-.094,0,.327),.009,chrome)
cylinder("Spring lower seat",pump,(-.094,0,.269),(-.094,0,.273),.017,steel)
cylinder("Spring top seat",pump,(-.094,0,.311),(-.094,0,.316),.016,steel)
spring = []
for i in range(121):
    progress = i/120
    theta = 7*math.tau*progress
    spring.append((-.094+.014*math.cos(theta),.014*math.sin(theta),.273+.039*progress))
tube("Visible plunger return spring",pump,spring,.002,spring_metal,10)
for side in (-1,1):
    rivet("Valve service hex plug",pump,(-.073,side*.056,.208),(-.073,side*.068,.208),.0095)
    rivet("Pump body bore plug",pump,(.026,side*.037,.247),(.026,side*.044,.247),.0065)
    rivet("Pump pivot cap",pump,(-.100,side*.022,.319),(-.100,side*.047,.319),.012)
    yc_profile("Curved pump fulcrum cheek",pump,
               [(-.072,.224),(-.032,.226),(-.029,.248),(-.051,.255),(-.066,.274),
                (-.074,.313),(-.083,.330),(-.100,.337),(-.117,.327),(-.124,.311),
                (-.115,.304),(-.094,.306),(-.085,.287)],
               side*.025,.013,casting,.004)
cylinder("Release linkage spindle",pump,(-.103,-.056,.244),(-.103,.050,.244),.006,chrome)
tube("Formed release link below tiller pivot",pump,rounded([(-.106,.042,.248),(-.123,.043,.268),
     (-.120,.046,.303),(-.092,.041,.329)],.008),.0036,steel)
# OEM carriage swings left/right with the steerer. The crowned saddle above it stays on the lift frame.
tiller = node("TILLER_PIVOT", steer, (-.1015,0,.319))
box("Tiller clevis",tiller,(0,0,.043),(.047,.060,.122),casting,.008)
shaft = [(-.019,0,.078),(-.024,0,.125),(-.021,0,.410),(-.030,0,.598),(-.034,0,.651)]
tube("Black powder-coated tiller shaft",tiller,rounded(shaft,.05),.016,handle,24)
height = D["tillerHeight"] - .319 - .015
hand_path = [(-.034,-.010,.622),(-.033,-.036,.656),(-.037,-.112,.737),
             (-.035,-.151,.808),(-.029,-.149,.858),(-.022,-.118,.891),
             (-.017,-.070,height),(-.017,.070,height),(-.022,.118,.891),
             (-.029,.149,.858),(-.035,.151,.808),(-.037,.112,.737),
             (-.033,.036,.656),(-.034,.010,.622)]
tube("Rounded ergonomic hand loop",tiller,rounded(hand_path,.042),.015,handle,24)
box("Shaft to grip reinforcement", tiller, (-.034,0,.645), (.032,.051,.096), handle,.008)
tube("Rib supporting the release lever",tiller,rounded([(-.034,0,.642),(-.022,0,.704),
     (-.008,0,.779),(-.006,0,.797)],.013),.0125,handle,20)
box("Reinforced trigger saddle", tiller, (-.006,0,.787), (.028,.054,.027), handle,.004)
tube("Three-position lowering trigger",tiller,rounded([(-.008,-.026,.783),(.007,-.033,.804),
     (.015,-.022,.814),(.018,.011,.813),(.010,.049,.804),(-.008,.073,.796)],.012),.0085,lever,20)
rivet("Grip lever pivot",tiller,(-.008,-.031,.785),(-.008,.031,.785),.0055)
for i in range(4):
    box("Moulded grip collar groove",tiller,(-.050,0,.622+i*.009),(.0014,.026,.0036),seal,.0006)

bpy.context.scene.world = None
bpy.ops.export_scene.gltf(filepath=str(SOURCE/"am22-short.glb"), export_format="GLB",
                          export_yup=True, export_apply=True, export_extras=True,
                          export_cameras=False, export_lights=False)

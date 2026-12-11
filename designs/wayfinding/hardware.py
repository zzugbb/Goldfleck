"""Fabricate interchangeable sign cassettes and their installation hardware."""

from math import cos, pi, sin, tau

from geometry import box, group, mesh, punch, revolved, sweep
from parts import plate


def front_graphic(name, root, width, height, at, mat):
    x, y, z = at
    hw, hh = width / 2, height / 2
    return mesh(name, root, [(x - hw, y, z - hh), (x + hw, y, z - hh),
                             (x + hw, y, z + hh), (x - hw, y, z + hh)],
                [(0, 1, 2, 3)], mat, uv_faces=[[(0, 0), (1, 0), (1, 1), (0, 1)]])


def lathe_y(name, root, x, z, profile, mat, sides=28):
    """Build a bore or a circular fastener along the wall normal."""
    rings = [[(x + radius * cos(i * tau / sides), y, z - radius * sin(i * tau / sides))
              for i in range(sides)] for y, radius in profile]
    return sweep(name, root, rings, mat, smooth=sides > 12)


def screw(root, x, y, z, radius, mats, *, rear=False):
    turning = 1 if rear else -1
    head = group('Recessed pin security screw', root, (x, y, z))
    head.rotation_euler.x = pi / 2 if turning < 0 else -pi / 2
    body = revolved('Countersunk head', head, (0, 0), [(0, radius * .72), (.003, radius), (.0048, radius * .73)], mats['steel'])
    tool = revolved('Temporary driver recess', head, (0, 0), [(.0031, radius*.42), (.008, radius*.42)],
                     mats['steel'], sides=6, smooth=False)
    punch(body, tool)
    revolved('Security pin', head, (0, 0), [(.0032, radius * .145), (.00415, radius*.145)], mats['steel'], sides=14)


def mount(root, width, height, mats):
    """Backplate at the wall. Four drilled positions match the spacer sleeves."""
    frame = group('Detachable wall mounting', root)
    cx, cz = width * .335, height * .305
    back = box('Drilled aluminium wall backplate', frame, (0, -.007, 0), (width*.91, .0075, height*.88), mats['rail'], .002)
    for x, z in [(-cx, -cz), (-cx, cz), (cx, -cz), (cx, cz)]:
        bore = lathe_y('Temporary backplate drill', frame, x, z, [(-.017, .0055), (.008, .0055)], mats['steel'])
        punch(back, bore)
        spacer = lathe_y('Machined spacer sleeve', frame, x, z,
                         [(-.029, .012), (-.027, .014), (-.001, .014), (0, .012)], mats['steel'])
        bore = lathe_y('Temporary spacer drill', frame, x, z, [(-.035, .0056), (.006, .0056)], mats['steel'])
        punch(spacer, bore)
        lathe_y('Wall fastener shank', frame, x, z,
                [(-.029, .0045), (-.004, .0045), (-.002, .0038)], mats['steel'], sides=20)
        screw(frame, x, -.0284, z, .0081, mats)
    for z in (-height*.30, height*.30):
        box('Wall cleat rail', frame, (0, -.0166, z), (width*.62, .014, .020), mats['rail'], .0013)
        box('Cleat return flange', frame, (0, -.0250, z + .006), (width*.62, .006, .016), mats['steel'], .001)


def cassette(root, name, width, height, x, y, z, mats, art):
    panel = group(name, root, (x, y, z))
    box('Folded aluminium tray', panel, (0, 0, 0), (width, .028, height), mats['coat'], .007)
    box('Inlaid aluminium graphic sheet', panel, (0, -.015, 0), (width - .019, .004, height - .019), mats['rail'], .003)
    front_graphic('Replaceable face - assign artwork here', panel, width - .022, height - .022, (0, -.0172, 0), art)
    for h in (-height / 2 + .0035, height / 2 - .0035):
        box('Extruded capture rail', panel, (0, -.0117, h), (width - .014, .015, .006), mats['rail'], .002)
    for edge in (-1, 1):
        offset = edge * (width / 2 - .006)
        box('Serviceable end cap', panel, (offset, -.0004, 0), (.012, .032, height - .010), mats['coat_edge'], .003)
    return panel


def wall_sign(spec, mats, art):
    root = group(spec['node'])
    width, height = spec['width'], spec['height']
    mount(root, width, height, mats)
    panel = cassette(root, 'Removable face cassette', width, height, 0, -.045, 0, mats, art)
    for z in (-height*.30, height*.30):
        box('Cassette mating cleat', panel, (0, .0154, z + .009), (width*.57, .006, .017), mats['rail'], .001)
    return root


def post_sign(spec, mats, arts):
    root = group(spec['node'])
    height = spec['postHeight']
    plate(root, 'Four-hole flanged mounting plate', .275, .018, .095, .011, mats['coat'], mats['steel'])
    for x in (-.095, .095):
        for y in (-.095, .095):
            shank = group('Anchor rod through the base', root, (x, y, 0))
            revolved('Continuous anchor shank', shank, (0, 0), [(.0005, .0089), (.0295, .0089)],
                     mats['steel'], sides=16)
    pole = box('Square hollow extrusion', root, (0, 0, height/2 + .005), (.093, .093, height - .026), mats['coat'], .005)
    tool = box('Temporary extrusion core', root, (0, 0, height/2), (.075, .075, height + .1), mats['steel'], .003)
    punch(pole, tool)
    box('Formed extrusion root collar', root, (0, 0, .025), (.104, .104, .014), mats['coat_edge'], .005)
    box('Weather cap on post', root, (0, 0, height - .006), (.100, .100, .012), mats['coat_edge'], .004)
    for row, (copy, art) in enumerate(zip(spec['faces'], arts)):
        z = copy['slot']
        bracket = group('Mechanical saddle for panel ' + str(row + 1), root, (0, 0, z))
        box('Back cross rail', bracket, (.115, -.061, 0), (.78, .027, .066), mats['rail'], .003)
        box('Front EPDM isolator', bracket, (0, -.0473, 0), (.090, .0043, .059), mats['rubber'], .001)
        for side in (-1, 1):
            box('Saddle side flange', bracket, (side*.063, -.004, 0), (.014, .129, .101), mats['coat'], .002)
            box('Side EPDM isolator', bracket, (side*.051, .002, 0), (.012, .094, .086), mats['rubber'], .001)
        box('Rear EPDM isolator', bracket, (0, .047, 0), (.094, .004, .078), mats['rubber'], .001)
        box('Removable rear strap', bracket, (0, .058, 0), (.14, .022, .091), mats['rail'], .003)
        for x in (-.048, .048):
            for dz in (-.027, .027):
                screw(bracket, x, .067, dz, .0072, mats, rear=True)
        panel = cassette(root, 'Direction cassette ' + str(row + 1), spec['width'], spec['height'], .115, -.090, z, mats, art)
        for x in (-spec['width']*.282, spec['width']*.282):
            box('Cassette hanger shoe', panel, (x, .0206, 0), (.068, .0143, .043), mats['rail'], .002)
            for dz in (-.013, .013):
                screw(bracket, x + .115, -.0489, dz, .0054, mats, rear=True)
    return root

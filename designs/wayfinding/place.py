"""Context geometry for the fork between pedestrian and equipment access."""

from math import pi

from approach import slab
from geometry import box, group
from parts import straight_curb, tile_field


FRONT = -.153
WEST = .377
GRADE = .12


def pinch_point(root, x, y, mats):
    box('Granite mounting cap', root, (x, y, .091), (.35, .35, .108), mats['stone'], .008, .7)


def site(mats):
    root = group('Wayfinding-courtyard')
    box('Continuous display cut base', root, (0, -.25, -.23), (9.40, 7.45, .36), mats['stone'], .023, 1.9)
    box('Bitumen service road', root, (-2.38, -.24, -.031), (4.60, 7.38, .062), mats['asphalt'], .010, 1.57)
    box('Forecourt foundation', root, (2.565, -1.50, .029), (4.27, 4.92, .168), mats['stone'], .007, 1.6)
    for a, b in ((-3.96, -3.28), (-1.90, -.15)):
        box('Paved shoulder foundation', root, (-.025, (a + b) / 2, .029), (.91, b - a, .168), mats['stone'], .005, 1.1)
    box('Foundations below the shell', root, (2.51, 1.55, .032), (4.27, 3.62, .157), mats['stone'], .005, 1.2)
    tile_field(root, 'Warm-gray pedestrian paving', .43, -3.96, 4.70, -.15, GRADE, mats['pavers'], 91)
    for a, b in ((-3.96, -3.26), (-1.92, -.15)):
        tile_field(root, 'Pavement adjoining dropped kerb', -.48, a, .43, b, GRADE, mats['pavers'], 92)
    slab(root, 'Poured crossing approach', [(-.48, -3.08, .012), (.43, -3.08, GRADE),
                                            (.43, -2.10, GRADE), (-.48, -2.10, .012)],
         mats['concrete'])
    for y, outward in ((-3.08, -.18), (-2.10, .18)):
        # Match the side of the slope with a wedge in the adjoining paving.
        edge = [(-.48, y + outward, GRADE), (-.48, y, .012), (.43, y, GRADE)]
        if outward < 0:
            edge.reverse()
        slab(root, 'Sloped curb flare', edge, mats['concrete'])
        shoulder = [(-.48, y + outward, GRADE), (.43, y, GRADE), (.43, y + outward, GRADE)]
        if outward < 0:
            shoulder.reverse()
        slab(root, 'Paving beside curb flare', shoulder, mats['pavers'][1])

    box('Maintenance door apron', root, (-.424, 1.69, .028), (1.61, 2.97, .056), mats['concrete'], .007, 1.12)
    box('Apron continuation at the back', root, (-.435, 3.10, .026), (1.595, .338, .052), mats['concrete'], .005, 1.12)
    box('Strip foundation under the direction board', root, (-1.72, -1.59, .027), (.88, .88, .052), mats['concrete'], .008, 1.1)
    pinch_point(root, -1.72, -1.59, mats)
    # Roadside geometry is reused for the tactile edge and the planted buffer.
    curbs = [(-3.95, .686, (.12, .12)), (-3.26, .176, (.12, .012)),
             (-3.08, .974, (.012, .012)), (-2.10, .176, (.012, .12)),
             (-1.92, .57, (.12, .12)), (-1.34, .57, (.12, .12)), (-.76, .599, (.12, .12))]
    for y, length, elevations in curbs:
        item, _ = straight_curb(mats['concrete'], 'Local forecourt curb', length, elevations)
        item.parent = root
        item.location = (-.48, y, 0)
        item.rotation_euler.z = pi / 2
    for i in range(11):
        x = -4.40 + i * .363
        box('Parking-side crossing stripe', root, (x, -2.59, .001), (.188, .87, .002), mats['paint'], .001, .43)
    for y in (-.42, .25, .92, 1.59, 2.26, 2.93):
        box('Equipment lane edge dash', root, (-2.74, y, .001), (.077, .34, .002), mats['paint'], .001, .43)
    for y in (-3.62, 2.84):
        box('Road edge', root, (-3.12, y, .001), (1.22, .056, .002), mats['paint'], .001, .43)
    for i in range(7):
        box('Cast apron scoring', root, (-.424, .63 + i*.33, .0566), (1.60, .006, .001), mats['seam'], .0003)

    facade(root, mats)
    return root


def facade(root, mats):
    frame = mats['dark']
    body = group('Data centre entry corner', root)
    box('Perimeter upstand', body, (2.49, 1.59, .14), (4.23, 3.49, .17), mats['concrete'], .008, 1.25)
    # Curtain wall at the staff entry and a return with a real opening on the west side.
    for x, width in ((.99, 1.225), (3.97, 1.10)):
        box('Front precast wall', body, (x, FRONT + .079, 1.86), (width, .158, 3.37), mats['panel'], .006, 1.1)
        box('Front wall plinth', body, (x, FRONT - .002, .253), (width, .036, .247), mats['stone'], .004, .85)
    for y, span in ((.282, .864), (2.855, 1.12)):
        box('West precast return', body, (WEST + .08, y, 1.865), (.16, span, 3.36), mats['panel'], .006, 1.1)
    box('Staff entrance window head', body, (2.50, -.071, 3.11), (2.07, .164, .83), mats['panel'], .007, .9)
    box('Equipment door wall head', body, (.455, 1.49, 3.14), (.157, 1.76, .764), mats['panel'], .005, .9)
    box('East outer envelope', body, (4.56, 1.59, 1.86), (.15, 3.49, 3.37), mats['panel'], .006, 1.11)
    box('Back outer envelope', body, (2.478, 3.266, 1.86), (4.203, .15, 3.37), mats['panel'], .006, 1.11)
    box('Back plinth footing', body, (2.491, 3.351, .236), (4.246, .031, .208), mats['stone'], .004, .83)
    for x in (1.105, 1.92, 2.755, 3.585):
        box('Rear cladding panel joint', body, (x, 3.342, 1.865), (.012, .006, 3.13), mats['seam'], .002)
    for y in (.66, 1.46, 2.28):
        box('East cladding joint', body, (4.635, y, 1.865), (.004, .010, 3.13), mats['seam'], .001)
    box('Standing-seam top deck', body, (2.475, 1.588, 3.49), (4.25, 3.52, .084), mats['cap'], .014)
    for y in (-.165, 3.347):
        box('Parapet coping', body, (2.476, y, 3.555), (4.29, .095, .088), frame, .009)
    for x in (.351, 4.601):
        box('Coping return', body, (x, 1.588, 3.555), (.085, 3.49, .088), frame, .009)
    box('Roof membrane', body, (2.476, 1.592, 3.535), (4.14, 3.38, .017), mats['roof'], .006, 1.1)
    for x in (1.12, 1.77, 2.42, 3.07, 3.72):
        box('Roof membrane lap', body, (x, 1.588, 3.545), (.024, 3.29, .004), mats['seam'], .001)
    box('Rectangular rain downpipe', body, (4.623, 3.238, 1.82), (.063, .076, 3.36), frame, .008)
    for z in (.69, 1.61, 2.56):
        box('Downpipe folded clamp', body, (4.630, 3.238, z), (.09, .087, .025), mats['cap'], .006)

    # Roof and glass are shallow on this architectural context piece. All exterior faces close.
    box('Staff door recess lining', body, (2.51, .154, 1.43), (2.09, .17, 2.63), frame, .015)
    box('Staff entry stone threshold', body, (2.51, -.152, .161), (2.09, .37, .082), mats['stone'], .006, .72)
    for x in (1.51, 2.51, 3.51):
        box('Entry aluminium upright', body, (x, FRONT - .015, 1.46), (.066, .123, 2.59), frame, .006)
    for x in (2.015, 3.005):
        box('Staff door glass', body, (x, FRONT + .018, 1.515), (.934, .02, 2.37), mats['glazing'], .004)
        box('Door kick plate', body, (x, FRONT - .010, .255), (.934, .033, .152), frame, .004)
    for z in (.188, 2.618, 2.738):
        box('Entry aluminium transom', body, (2.51, FRONT - .012, z), (2.075, .122, .059), frame, .004)
    for x in (2.387, 2.633):
        box('Stainless door pull', body, (x, FRONT - .087, 1.215), (.031, .025, .57), mats['steel'], .009)
        for z in (.974, 1.456):
            box('Door handle stand-off', body, (x, FRONT - .064, z), (.025, .047, .026), mats['steel'], .005)
    box('Entrance glass canopy backing', body, (2.52, -.411, 2.822), (2.61, .65, .059), frame, .012)
    box('Canopy folded coping', body, (2.52, -.414, 2.864), (2.66, .665, .024), mats['cap'], .005)
    box('Canopy front drip lip', body, (2.52, -.738, 2.833), (2.61, .021, .048), frame, .004)
    for x in (1.51, 3.51):
        box('Soffit support bracket', body, (x, -.394, 2.778), (.065, .60, .075), frame, .005)
    for x in (1.88, 3.16):
        box('Under-canopy downlight', body, (x, -.582, 2.784), (.18, .060, .012), mats['lens'], .004)

    # The service shutter and jambs use a west-facing local frame.
    service = group('Recessed equipment opening', body, (WEST, 1.505, GRADE))
    service.rotation_euler.z = -pi / 2
    box('Solid rear lining of the roller door reveal', service, (0, .16, 1.33), (1.79, .073, 2.67), frame, .004)
    box('Shutter curtain backing', service, (0, .063, 1.245), (1.63, .077, 2.478), mats['door'], .004)
    for i in range(30):
        box('Rolled shutter slat', service, (0, .015, .049 + .081*i), (1.645, .046, .074), mats['door'], .005)
    for x in (-.852, .852):
        box('Roller door side channel', service, (x, -.004, 1.275), (.071, .08, 2.55), frame, .006)
    box('Roller mechanism cowl', service, (0, -.006, 2.549), (1.83, .148, .198), frame, .016)
    box('Threshold steel angle', service, (0, -.027, .012), (1.78, .10, .023), mats['steel'], .004)
    return body

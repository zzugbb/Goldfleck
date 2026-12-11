"""Context geometry for the fork between pedestrian and equipment access."""

from math import pi

from approach import slab
from geometry import bevel, box, group, punch
from parts import path_polygon, straight_curb, tile_field


FRONT = -.153
WEST = .377
GRADE = .12
APRON = .056


def sign_island(root, x, y, mats):
    # The build-out joins the pedestrian kerb and leaves the crossing flare open.
    points = [(-1.53, -1.88), (-.49, -1.88), (-.49, -.91),
              (-1.53, -.91), (-1.65, -1.03), (-1.65, -1.76)]
    path_polygon('Raised kerb build-out for the sign', root, points, -.028, .096, mats['stone'], 1.03)
    inset = [(-1.50, -1.82), (-.55, -1.82), (-.55, -.97),
             (-1.50, -.97), (-1.58, -1.06), (-1.58, -1.73)]
    path_polygon('Broom-finish island inset', root, inset, .085, .097, mats['concrete'], .68)
    box('Granite mounting cap', root, (x, y, .115), (.35, .35, .060), mats['stone'], .007, .71)


def site(mats, post_position):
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

    # Blend the equipment apron into the road, including the two exposed edges.
    start, landing, front, back = -1.915, -1.226, .205, 3.175
    slab(root, 'Equipment apron ramp', [(start, front, 0), (landing, front, APRON),
                                        (landing, back, APRON), (start, back, 0)], mats['concrete'])
    slab(root, 'Equipment apron south flare', [(start, front, 0), (landing, .005, 0),
                                              (landing, front, APRON)], mats['concrete'])
    slab(root, 'Equipment apron north flare', [(start, back, 0), (landing, back, APRON),
                                              (landing, 3.375, 0)], mats['concrete'])
    box('Maintenance door apron', root, (-.424, 1.69, APRON / 2), (1.61, 2.97, APRON), mats['concrete'], .003, 1.12)
    box('Apron continuation at the back', root, (-.435, 3.228, .026), (1.595, .106, .052), mats['concrete'], .003, 1.12)
    sign_island(root, *post_position[:2], mats)
    # A dropped section and two graded kerb pieces follow the crossing surface.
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
    for start, end in ((-3.93, -3.13), (-2.07, 3.40)):
        box('Longitudinal road edge marking', root, (-4.57, (start + end) / 2, .001),
            (.055, end - start, .002), mats['paint'], .001, .43)
    for i in range(7):
        box('Cast apron scoring', root, (-.424, .63 + i*.33, .0566), (1.60, .006, .001), mats['seam'], .0003)

    facade(root, mats)
    return root


def facade(root, mats):
    frame = mats['dark']
    body = group('Data centre entry corner', root)
    # The plinth terminates at each jamb and leaves the two threshold openings clear.
    for x, width in ((.956, 1.158), (4.004, 1.038)):
        box('Front perimeter upstand', body, (x, -.071, .144), (width, .16, .168), mats['concrete'], .006, 1.25)
    for y, length in ((.260, .822), (2.849, .994)):
        box('West perimeter upstand', body, (.451, y, .119), (.155, length, .137), mats['concrete'], .006, 1.0)
    box('Rear perimeter upstand', body, (2.49, 3.243, .14), (4.23, .183, .17), mats['concrete'], .007, 1.25)
    box('East perimeter upstand', body, (4.553, 1.59, .14), (.150, 3.49, .17), mats['concrete'], .007, 1.25)
    # Curtain wall at the staff entry and a return with a real opening on the west side.
    for x, width in ((.956, 1.158), (4.004, 1.038)):
        box('Front precast wall', body, (x, FRONT + .079, 1.86), (width, .158, 3.37), mats['panel'], .006, 1.1)
        box('Front wall plinth', body, (x, FRONT - .002, .253), (width, .036, .247), mats['stone'], .004, .85)
    for y, span in ((.260, .822), (2.884, 1.064)):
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
    box('West coping return', body, (.351, 1.588, 3.555), (.085, 3.49, .088), frame, .009)
    for start, end in ((-.157, 3.149), (3.263, 3.333)):
        box('East coping return', body, (4.601, (start + end) / 2, 3.555), (.085, end - start, .088), frame, .009)
    box('Roof membrane', body, (2.476, 1.592, 3.535), (4.14, 3.38, .017), mats['roof'], .006, 1.1)
    for x in (1.12, 1.77, 2.42, 3.07, 3.72):
        box('Roof membrane lap', body, (x, 1.588, 3.545), (.024, 3.29, .004), mats['seam'], .001)
    collector = box('Roof scupper through the parapet', body, (4.615, 3.206, 3.547), (.152, .117, .081), mats['cap'])
    mouth = box('Temporary scupper mouth', body, (4.600, 3.206, 3.559), (.160, .083, .047), frame)
    punch(collector, mouth)
    neck = box('Scupper downpipe inlet neck', body, (4.653, 3.206, 3.459), (.072, .086, .106), frame)
    bore = box('Temporary outlet bore', body, (4.653, 3.206, 3.459), (.041, .056, .135), frame)
    punch(neck, bore)
    bore = box('Temporary collector bore', body, (4.653, 3.206, 3.523), (.041, .056, .057), frame)
    punch(collector, bore)
    bevel(collector, .002)
    bevel(neck, .002)
    downpipe = box('Rectangular rain downpipe', body, (4.653, 3.206, 1.791), (.057, .072, 3.237), frame)
    bore = box('Temporary downpipe bore', body, (4.653, 3.206, 1.791), (.041, .056, 3.27), frame)
    punch(downpipe, bore)
    bevel(downpipe, .002)
    sleeve = box('Downpipe sleeve into plinth', body, (4.653, 3.206, .133), (.066, .077, .102), frame)
    bore = box('Temporary sleeve bore', body, (4.653, 3.206, .133), (.058, .073, .124), frame)
    punch(sleeve, bore)
    bevel(sleeve, .001)
    for z in (.69, 1.61, 2.56):
        clamp = box('Downpipe folded clamp', body, (4.641, 3.206, z), (.09, .089, .025), mats['cap'])
        opening = box('Temporary clamp opening', body, (4.653, 3.206, z), (.057, .072, .055), frame)
        punch(clamp, opening)
        bevel(clamp, .001)

    # Model the recessed foyer as a closed enclosure behind the two glazed door leaves.
    foyer = group('Staff entrance vestibule', body)
    box('Recessed vestibule back wall', foyer, (2.51, .685, 1.452),
        (2.09, .121, 2.634), mats['interior'], .009)
    for x in (1.495, 3.525):
        box('Vestibule side lining', foyer, (x, .280, 1.452), (.077, .69, 2.634), mats['interior'], .008)
        box('Anodized interior skirting', foyer, (x, .282, .196), (.081, .668, .101), frame, .003)
    box('Vestibule tile floor', foyer, (2.51, .289, .119), (2.09, .679, .041), mats['interior_floor'], .004, .68)
    for x in (1.82, 2.51, 3.20):
        box('Vestibule tile joint', foyer, (x, .282, .140), (.005, .663, .001), mats['seam'], 0)
    box('Vestibule ceiling panel', foyer, (2.51, .282, 2.69), (2.00, .693, .056), mats['interior'], .004)
    box('Recessed vestibule ceiling diffuser', foyer, (2.51, .364, 2.656),
        (.614, .09, .015), mats['lens'], .006)
    box('Staff entry stone threshold', body, (2.51, -.173, .108), (2.09, .185, .053), mats['stone'], .007, .72)
    for x in (1.51, 2.51, 3.51):
        box('Entry aluminium upright', body, (x, FRONT - .015, 1.46), (.066, .123, 2.59), frame, .006)
    for x in (2.015, 3.005):
        box('Staff door glass', body, (x, FRONT + .020, 1.424), (.925, .015, 2.338), mats['glazing'], .004)
        box('Door kick plate', body, (x, FRONT - .009, .238), (.934, .040, .172), frame, .004)
        for jamb in (x - .467, x + .467):
            box('Glazing compression seal', body, (jamb, FRONT + .017, 1.461), (.015, .022, 2.29), mats['rubber'], .002)
    for z in (.188, 2.618, 2.738):
        box('Entry aluminium transom', body, (2.51, FRONT - .012, z), (2.075, .122, .059), frame, .004)
    for x in (2.387, 2.633):
        box('Stainless door pull', body, (x, FRONT - .087, 1.215), (.031, .025, .57), mats['steel'], .009)
        for z in (.974, 1.456):
            box('Door handle stand-off', body, (x, -.184, z), (.025, .091, .026), mats['steel'], .005)
            box('Door pull glass-side pad', body, (x, -.141, z), (.038, .008, .038), mats['rubber'], .006)
    box('Entrance canopy backing', body, (2.52, -.411, 2.822), (2.61, .65, .059), frame, .012)
    box('Canopy folded coping', body, (2.52, -.414, 2.864), (2.66, .665, .024), mats['cap'], .005)
    box('Canopy front drip lip', body, (2.52, -.738, 2.833), (2.61, .021, .048), frame, .004)
    for x in (1.51, 3.51):
        box('Soffit support bracket', body, (x, -.394, 2.778), (.065, .60, .075), frame, .005)
    for x in (1.88, 3.16):
        box('Under-canopy downlight', body, (x, -.582, 2.784), (.18, .060, .012), mats['lens'], .004)

    # The service shutter and jambs use a west-facing local frame.
    service = group('Recessed equipment opening', body, (WEST, 1.505, APRON))
    service.rotation_euler.z = -pi / 2
    box('Solid rear lining of the roller door reveal', service, (0, .16, 1.33), (1.79, .073, 2.67), frame, .004)
    box('Shutter curtain backing', service, (0, .063, 1.245), (1.63, .077, 2.478), mats['door'], .004)
    for i in range(30):
        box('Rolled shutter slat', service, (0, .015, .049 + .081*i), (1.645, .046, .074), mats['door'], .005)
    for x in (-.852, .852):
        box('Roller door side channel', service, (x, -.004, 1.275), (.071, .08, 2.55), frame, .006)
    box('Roller mechanism cowl', service, (0, -.006, 2.549), (1.83, .148, .198), frame, .016)
    box('Dark head closure above the shutter cowl', service, (0, .030, 2.671),
        (1.795, .102, .068), frame, .004)
    box('Equipment shutter bottom rail', service, (0, -.013, .031), (1.653, .047, .045), frame, .003)
    box('Equipment shutter floor seal', service, (0, -.021, .007), (1.630, .033, .012), mats['rubber'], .002)
    box('Threshold steel angle', service, (0, -.030, .008), (1.78, .107, .017), mats['steel'], .004)
    return body

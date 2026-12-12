"""Wall courses with actual apertures, trims and entrance hardware."""
from math import ceil, pi

from geometry import bevel, box, group, mesh, revolved
from hardware import front_graphic, lathe_y


def opening(at, width, foot, head):
    return (at - width / 2, at + width / 2, foot, head)


def panel_band(root, extent, lower, upper, openings, mats, primary, seed):
    levels = sorted({lower, upper, *(z for aperture in openings for z in aperture[2:] if lower < z < upper)})
    for z0, z1 in zip(levels, levels[1:]):
        center = (z0 + z1) / 2
        breaks = [(-extent / 2, -extent / 2), *(h[:2] for h in openings if h[2] < center < h[3]),
                  (extent / 2, extent / 2)]
        breaks.sort()
        for before, after in zip(breaks, breaks[1:]):
            left, right = before[1], after[0]
            if right - left > .001:
                # The exposed joint has a recessed weather seal; the inside face
                # of the same insulated assembly retains its room-side lining.
                core = folded_run('Insulated wall core',root,left,right,
                                  [(.016,z0),(.2985,z0),(.2985,z1),(.016,z1)],mats['lining'],
                                  left == -extent/2,right == extent/2,.003)
                core.data.materials.append(mats['seal'])
                for face in core.data.polygons:
                    if face.normal.y < -.99:
                        face.material_index = 1

    # Start every full-height sheet on the same grid. Cut the jamb, sill and
    # head only into sheets that actually touch the opening.
    courses = [([], []) for _ in primary]
    count = ceil(extent / 1.04)
    pitch = extent / count
    for index in range(count):
        x0 = -extent / 2 + index * pitch + .007
        x1 = x0 + pitch - .014
        z0, z1 = lower + .006, upper - .006
        cuts = [h for h in openings if h[0] < x1 and x0 < h[1] and h[2] < z1 and z0 < h[3]]
        xs = sorted({x0, x1, *(x for h in cuts for x in h[:2] if x0 < x < x1)})
        zs = sorted({z0, z1, *(z for h in cuts for z in h[2:] if z0 < z < z1)})
        cells = {(i,j) for i,(left,right) in enumerate(zip(xs,xs[1:]))
                 for j,(bottom,top) in enumerate(zip(zs,zs[1:]))
                 if not any(a < (left+right)/2 < b and c < (bottom+top)/2 < d for a,b,c,d in cuts)}
        vertices, faces = courses[(index + seed) % len(primary)]
        indices = {}

        def vertex(i, j, depth):
            key = (i,j,depth)
            if key not in indices:
                indices[key] = len(vertices)
                vertices.append((xs[i],depth,zs[j]))
            return indices[key]

        for i,j in sorted(cells):
            corners = [(i,j),(i+1,j),(i+1,j+1),(i,j+1)]
            front = [vertex(k,l,0) for k,l in corners]
            back = [vertex(k,l,.082) for k,l in corners]
            faces.extend((front,back[::-1]))
            for edge,neighbor in enumerate(((i,j-1),(i+1,j),(i,j+1),(i-1,j))):
                if neighbor not in cells:
                    end = (edge+1) % 4
                    faces.append((front[end],front[edge],back[edge],back[end]))
    for paint,(vertices,faces) in zip(primary,courses):
        if vertices:
            bevel(mesh('Folded external panels',root,vertices,faces,paint,uv_scale=.080),.004)


def folded_run(name, root, left, right, section, mat, mitre_left, mitre_right, radius, uv=None):
    """Extrude a counter-clockwise depth/height section, with optional 45° ends."""
    n = len(section)
    vertices = [(left + (depth if mitre_left else 0), depth, z) for depth,z in section]
    vertices.extend((right - (depth if mitre_right else 0), depth, z) for depth,z in section)
    faces = [tuple(reversed(range(n))), tuple(range(n,2*n))]
    faces.extend((i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n))
    return bevel(mesh(name,root,vertices,faces,mat,uv_scale=uv),radius)


def drip(root,name,left,right,top,reach,mat,mitre_left,mitre_right):
    # From the downturned nose to the upturned edge behind the wall sheet.
    section = [(-reach,top-.043),(-reach+.006,top-.043),(-reach+.006,top-.020),
               (.013,top-.005),(.013,top+.012),(.007,top+.012),
               (.007,top),(-reach,top-.015)]
    folded_run(name,root,left,right,section,mat,mitre_left,mitre_right,.0018)


def corner_cover(root, end, bottom, top, mat):
    # One sheet turns around the corner, with both returns tucked over the panels.
    profile = [(-.122,-.006),(.006,-.006),(.006,.122),(-.001,.122),
               (-.001,.001),(-.122,.001)]
    vertices = [(end+x,y,z) for z in (bottom,top) for x,y in profile]
    n = len(profile)
    faces = [tuple(reversed(range(n))),tuple(range(n,2*n))]
    faces.extend((i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n))
    bevel(mesh('Folded corner cover',root,vertices,faces,mat),.002)


def base_trim(root, span, apertures, mats):
    ends = [(-span / 2, -span / 2), *(h[:2] for h in apertures if h[2] < .4), (span / 2, span / 2)]
    ends = sorted(ends)
    for a, b in zip(ends, ends[1:]):
        left, right = a[1], b[0]
        count = ceil((right - left) / 3.9)
        width = (right - left) / count
        at_left = left == -span/2
        at_right = right == span/2
        # The backing seals the vertical joints between the precast pieces.
        folded_run('Plinth joint backing',root,left,right,
                   [(-.058,.184),(.018,.184),(.018,.566),(-.058,.566)],
                   mats['seal'],at_left,at_right,.002)
        for index in range(count):
            folded_run('Precast wall plinth',root,left+index*width+.006,left+(index+1)*width-.006,
                       [(-.066,.18),(.038,.18),(.038,.57),(-.066,.57)], mats['concrete'],
                       at_left and index==0, at_right and index==count-1,.006,1.3)
        drip(root,'Folded plinth drip',left,right,.590,.086,mats['metal'],at_left,at_right)


def framed_screen(root, x, lower, width, height, mats):
    z = lower + height / 2
    for at in (x - width / 2 + .039, x + width / 2 - .039):
        box('Louver jamb', root, (at, .022, z), (.083, .152, height), mats['trim'], .01)
    for at in (lower + .035, lower + height - .035):
        box('Flashed louver frame', root, (x, -.011, at), (width, .202, .078), mats['trim'], .008)
    # Open sleeve with rear support bars. The room side can be seen when the
    # upper storey is removed; each bank of blades is supported across its span.
    for at in (x-width/2+.034, x+width/2-.034):
        box('Louver sleeve return',root,(at,.18,z),(.057,.236,height-.086),mats['metal'],.004)
    for at in (lower+.038, lower+height-.038):
        box('Louver sleeve sill and head',root,(x,.18,at),(width-.068,.236,.066),mats['metal'],.005)
    divisions = ceil(width/1.2)
    for index in range(1,divisions):
        box('Louver blade support',root,(x-width/2+width*index/divisions,.138,z),
            (.033,.050,height-.096),mats['trim'],.004)
    # The blade cross sections leave a real gap at the facade.
    count = max(1, int((height - .14) / .088))
    pitch = (height - .14) / count
    left, right = x - width / 2 + .079, x + width / 2 - .079
    vertices, faces = [], []
    for i in range(count):
        center = lower + .07 + (i + .5) * pitch
        section = [(-.016, center - .030), (.129, center + .026),
                   (.129, center + .044), (-.016, center - .012)]
        start = len(vertices)
        vertices.extend((axis, y, h) for axis in (left, right) for y, h in section)
        faces.extend(tuple(start + idx for idx in side) for side in
                     [(3, 2, 1, 0), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)])
    mesh('Folded louver blades', root, vertices, faces, mats['vent'])


def high_window(root, x, z, width, height, mats):
    for y in (z - height/2 + .037, z + height/2 - .037):
        box('Window sill and head', root, (x, .030, y), (width, .167, .076), mats['trim'], .007)
    for i in range(4):
        at = x + (i / 3 - .5) * (width - .076)
        box('Upper window mullion', root, (at, .023, z), (.078, .171, height), mats['trim'], .006)
    for at in (x - (width - .076) / 3, x, x + (width - .076) / 3):
        pane = box('Recessed upper glazing', root, (at, .084, z),
                   ((width - .076)/3 - .074, .018, height - .142), mats['window'], .004)
        pane['noShadow'] = True


def sign(root, name, x, z, width, height, mats, artwork):
    box(name + ' folded carrier', root, (x, -.042, z), (width + .027, .083, height + .027), mats['trim'], .014)
    front_graphic(name + ' replaceable graphic', root, width, height, (x, -.0845, z), artwork)


def jambs(root, width, height, mat):
    front, depth = .057, .242
    for side in (-1, 1):
        box('Recessed doorway jamb', root, (side*(width/2 + .049), front + depth/2, height/2),
            (.098, depth, height + .034), mat, .008)
    box('Folded doorway head', root, (0, front + depth/2, height + .044),
        (width + .196, depth, .091), mat, .008)


def pedestrian(root, width, height, mats, art):
    jambs(root, width, height, mats['trim'])
    box('Flush stone threshold', root, (0, .035, -.028), (width + .172, .302, .057), mats['concrete'], .009, .73)
    for side in (-1, 1):
        x = side * (width/4 + .0025)
        leaf = group('Glazed door leaf', root, (x, .092, 0))
        for at in (-width/4 + .033, width/4 - .033):
            box('Door stile', leaf, (at, 0, height/2), (.058, .069, height - .023), mats['trim'], .006)
        for at, deep in ((.132,.253), (height - .043,.070)):
            box('Door kick plate and head rail', leaf, (0, 0, at), (width/2 - .012, .069, deep), mats['trim'], .006)
        box('Door bottom sweep',leaf,(0,.001,.005),(width/2+.004,.020,.011),mats['seal'],.001)
        if side == 1:
            box('Meeting stile overlap seal',leaf,(-x,.008,height/2),(.023,.015,height-.005),mats['seal'],.0015)
        glass = box('Laminated entry door glass', leaf, (0, .007, (height + .20)/2),
                    (width/2 - .105, .018, height - .284), mats['glass'], .004)
        glass['noShadow'] = True
        pull_x = -side * (width/4 - .14)
        # Each pull has a mate inside and a gasket against its own face of glass.
        for face in (-1,1):
            glass_face = .007 + face*.009
            grip_y = glass_face + face*.10
            box('Brushed steel door pull', leaf, (pull_x,grip_y,1.19), (.037,.030,.62), mats['stainless'], .01)
            for at in (.937,1.443):
                box('Glazing-side isolation pad',leaf,(pull_x,glass_face+face*.006,at),
                    (.043,.012,.044),mats['seal'],.004)
                box('Door pull stand-off',leaf,(pull_x,glass_face+face*.053,at),
                    (.029,.086,.024),mats['stainless'],.004)
        hinge_x = side * (width/4 - .001)
        for h in (.29,1.22,height-.27):
            # The two wings bridge the reveal and meet at the vertical pivot.
            box('Hinge leaf wing',leaf,(hinge_x-side*.022,-.035,h),(.050,.008,.075),mats['metal'],.002)
            box('Hinge frame wing',leaf,(hinge_x+side*.016,-.035,h),(.037,.010,.085),mats['metal'],.002)
            pin = [(h+dz,r) for dz,r in ((-.045,.010),(-.022,.010),(-.021,.008),
                   (-.019,.010),(.019,.010),(.021,.008),(.022,.010),(.045,.010))]
            revolved('Hinge pivot',leaf,(hinge_x,-.043),pin,
                     mats['stainless'],sides=12)
    box('Door head compression seal',root,(0,.102,height-.004),(width,.018,.018),mats['seal'],.002)
    for side in (-1,1):
        box('Door jamb compression seal',root,(side*(width/2-.003),.100,height/2),
            (.014,.016,height-.004),mats['seal'],.002)

    box('Cantilevered canopy deck', root, (-.07, -.721, 2.831), (3.76, 1.56, .134), mats['metal'], .022)
    box('Canopy leading drip edge', root, (-.07, -1.507, 2.798), (3.77, .061, .133), mats['trim'], .01)
    for x in (-1.56, 1.42):
        box('Cantilever canopy beam', root, (x, -.568, 2.728), (.126, 1.25, .127), mats['trim'], .011)
    for x in (-1.12, .97):
        box('Recessed canopy light', root, (x, -.721, 2.751), (.28, .104, .025), mats['light'], .01)
    sign(root, 'Pedestrian identification', width/2 + .66, 1.50, .65, .244, mats, art['walk'])


def service(root, width, height, mats, art):
    bottom = 2.75
    box('Steel threshold angle', root, (0, .024, -.017), (width + .159, .286, .035), mats['stainless'], .007)
    # Guides occupy the reveal on each side of the dimensioned clear opening.
    # Their open mouths receive the ends of the curtain and bottom bar.
    for side in (-1,1):
        def guide(name, left, right, front, back, coat):
            box(name,root,(side*(width/2+(left+right)/2),(front+back)/2,height/2),
                (right-left,back-front,height),coat,.004)
        guide('Roller guide outer flange',0,.095,-.026,-.008,mats['stainless'])
        guide('Roller guide inner flange',0,.095,.091,.109,mats['trim'])
        guide('Roller guide back',.080,.097,-.023,.301,mats['trim'])
        guide('Door reveal lining',.068,.096,.106,.301,mats['metal'])
    box('Galvanized curtain coil housing',root,(0,-.066,height+.220),
        (width+.27,.49,.454),mats['trim'],.036)
    box('Shutter hood drip fold',root,(0,-.304,height+.039),(width+.21,.036,.034),mats['metal'],.005)
    box('Coil recess interior head cover',root,(0,.245,height+.226),
        (width+.195,.108,.448),mats['metal'],.005)
    for side in (-1,1):
        box('Shutter hood end plate',root,(side*(width/2+.139),-.065,height+.216),
            (.018,.484,.446),mats['metal'],.019)
    bar_height, seal_height = .056,.022
    curtain_base = bottom+seal_height+bar_height
    count = round((height-curtain_base)/.095)
    pitch = (height-curtain_base)/count
    # Each interlocking slat has a folded crown and return, visible from both sides.
    # The bottom tongue of the next slat sits inside this slat's top return.
    # The folded edges overlap in depth and retain room for articulation.
    section = [(.022,.013),(.017,.021),(.018,.027),(.037,pitch-.021),
               (.038,pitch-.012),(.033,pitch-.012),(.033,pitch-.008),
               (.049,pitch-.008),(.049,pitch+.003),(.034,pitch+.003),
               (.034,pitch+.006),(.053,pitch+.006),(.053,pitch-.012),
               (.042,pitch-.015),(.041,pitch-.022),(.022,.026),(.021,.022),
               (.025,.016),(.035,.001),(.045,.001),(.045,-.003),(.033,-.003)]
    vertices = [(x,y,rise) for x in (-width/2-.046,width/2+.046) for y,rise in section]
    n = len(section)
    # Section runs clockwise as seen from +X, so its normals point to -X.
    faces = [tuple(range(n)),tuple(reversed(range(n,2*n)))]
    faces.extend(((j+1)%n,j,n+j,n+(j+1)%n) for j in range(n))
    slat = bevel(mesh('Interlocking shutter slat',root,vertices,faces,mats['shutter']),.0008)
    slat.location.z = curtain_base
    for i in range(1,count):
        copy = slat.copy()
        slat.users_collection[0].objects.link(copy)
        copy.location.z = curtain_base+i*pitch
    box('Shutter aluminum bottom bar',root,(0,.041,bottom+seal_height+bar_height/2),
        (width+.088,.091,bar_height),mats['metal'],.006)
    box('Shutter lower seal',root,(0,.041,bottom+seal_height/2),
        (width+.044,.054,seal_height),mats['seal'],.005)
    station_x = -width/2 - .265
    box('Control station',root,(station_x,-.039,1.21),(.118,.081,.21),mats['trim'],.012)
    for index,z in enumerate((1.15,1.21,1.27)):
        lathe_y('Shutter control push button',root,station_x,z,
                [(-.089,.017),(-.085,.019),(-.079,.021)],mats['light'],sides=18)
        if index == 1:
            box('Stop marker',root,(station_x,-.0895,z),(.013,.001,.013),mats['trim'])
        else:
            direction = index - 1
            shape = [(-.009,-.005),(.009,-.005),(0,.009)]
            vertices = [(station_x+x,-.0896,z+direction*dz) for x,dz in shape]
            mesh('Shutter direction marker',root,vertices,[(0,1,2) if direction > 0 else (2,1,0)],mats['trim'])
    box('Service canopy top', root, (0, -.945, height + .676), (5.05, 2.01, .156), mats['metal'], .016)
    box('Service canopy drip return', root, (0, -1.976, height + .633), (5.05, .079, .139), mats['trim'], .009)
    for x in (-2.26, 2.26):
        box('Service canopy beam', root, (x, -.845, height + .531), (.142, 1.82, .196), mats['trim'], .007)
    sign(root, 'Equipment identification', -width/2 - .69, 1.85, .73, .274, mats, art['service'])


def envelope(ground, upper, config, mats, art):
    width, height, depth = config['size']
    foot, upper_level = config['levels']
    walk, equipment = (config['entries'][name] for name in ('walk','service'))
    faces = [
        ('SOUTH', (0,-depth/2,0), 0, width, -14.07, [(-11.2, 3.45, 6.26, 7.86), (-7.26, 3.45, 6.26, 7.86)], [], walk),
        ('EAST', (width/2,0,0), pi/2, depth, None, [], [(2.61, 3.26, 6.53, 7.99)], equipment),
        ('NORTH', (0,depth/2,0), pi, width, None, [], [(-7.25, 3.52, 5.88, 7.50), (2.55, 3.52, 5.88, 7.50), (.30, 2.78, 1.43, 2.62)], None),
        ('WEST', (-width/2,0,0), -pi/2, depth, None, [], [(-3.45, 2.7, 6.48, 7.65)], None),
    ]
    for index, (side, origin, rotation, span, fascia, glazing, vents, entry) in enumerate(faces):
        lower_wall = group(side + '_LEVEL_01', ground, origin)
        upper_wall = group(side + '_LEVEL_02', upper, origin)
        lower_wall.rotation_euler.z = upper_wall.rotation_euler.z = rotation
        size = [opening(*spec) for spec in [*glazing,*vents]]
        if entry:
            x = entry['position'][0] if side == 'SOUTH' else -entry['position'][2]
            door_width, door_height = entry['opening']
            head = .450 if side == 'EAST' else .089
            size.append(opening(x, door_width + .193, foot, foot + door_height + head))
            anchor = group(entry['node'], lower_wall, (x,0,foot))
            anchor['entry'] = 'walk' if side == 'SOUTH' else 'service'
            (pedestrian if side == 'SOUTH' else service)(anchor, door_width, door_height, mats, art)
        if side == 'NORTH':
            size.extend(opening(at,.38,10.15,height) for at in (-9.4,9.4))
        panel_band(lower_wall,span,foot,upper_level-.22,size,mats,mats['plating'],index)
        panel_band(upper_wall,span,upper_level-.22,height-.24,size,mats,mats['plating'],index+2)
        base_trim(lower_wall,span,size,mats)
        joint = upper_level-.22
        drip(upper_wall,'Inter-storey drip flashing',-span/2,span/2,joint+.016,.055,mats['metal'],True,True)
        for x, span_w, lower, higher in vents:
            framed_screen(upper_wall if lower > upper_level else lower_wall, x, lower, span_w, higher-lower, mats)
        for x, span_w, lower, higher in glazing:
            high_window(upper_wall, x, (lower+higher)/2, span_w,higher-lower,mats)
        corner_cover(lower_wall,span/2,.567,joint,mats['metal'])
        corner_cover(upper_wall,span/2,joint,height-.242,mats['metal'])
        if fascia is not None:
            box('Visitor bay accent panel', upper_wall, (fascia,-.046,7.59), (2.17,.108,5.15), mats['accent'], .022)
            face=group('Replaceable building identification',upper_wall,(0,-.099,0))
            sign(face,'Building ID',fascia,7.38,1.40,1.40,mats,art['building'])

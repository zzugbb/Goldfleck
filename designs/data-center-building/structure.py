"""Structural floor groups and the removable roof assembly."""
from math import atan2, hypot

from geometry import bevel, box, group, mesh, punch, tube
from parts import tile_field


def floors(ground, upper, config, mats):
    width, _, depth = config['size']
    grade, second = config['levels']
    box('Ground slab', ground, (0,0,grade/2), (width,depth,grade), mats['concrete'], .014, 1.2)
    slab = box('Second-storey structural slab', upper, (0,0,second-.113), (width-.11,depth-.10,.226),
               mats['concrete'], 0, 1.2)
    # Roof and upper floor can be hidden independently in the GLB.
    stair_well = box('Temporary stairwell opening', upper, (-12.38,4.41,second), (2.60,4.13,.58), mats['trim'])
    punch(slab,stair_well)
    bevel(slab,.012)
    for level, z, top in ((ground,grade,second-.22),(upper,second,10.18)):
        for x in (-6.1,.0,6.1,12.2):
            for y in (-.40,5.98):
                box('Frame column', level, (x,y,(z+top)/2), (.36,.36,top-z), mats['lining'], .018)
                box('Column foot', level, (x,y,z+.052), (.43,.43,.104), mats['concrete'], .013, 1.1)
    foyer = group('PEDESTRIAN_VESTIBULE', ground)
    tile_field(foyer, 'Vestibule porcelain flags', -11.25, -9.30, -5.67, -5.96, grade+.009, mats['tile'], 202)
    for x in (-11.26,-5.65):
        box('Vestibule return partition', foyer, (x,-7.62,1.67), (.122,3.47,2.98), mats['lining'], .012)
        box('Vestibule skirting', foyer, (x,-7.62,.238), (.153,3.42,.106), mats['metal'], .008)
    for x in (-10.43,-6.48):
        box('Inner vestibule wall', foyer, (x,-5.91,1.67), (1.71,.123,2.98), mats['lining'], .012)
    box('Open passage lintel', foyer, (-8.45,-5.91,2.83), (2.30,.15,.49), mats['lining'], .01)
    for at in (-9.37,-7.53):
        box('Interior passage jamb', foyer, (at,-5.91,1.31), (.091,.16,2.26), mats['trim'], .01)

    receiving = group('EQUIPMENT_RECEIVING_ZONE', ground)
    box('Receiving floor finish', receiving, (10.17,-4.65,grade+.006), (10.46,4.44,.014), mats['dock'], .002, 1.3)
    for y in (-6.79,-2.51):
        box('Receiving lane edge paint', receiving, (10.16,y,grade+.015),
            (10.48,.068,.005), mats['edge'], .001)
    box('Receiving floor joint', receiving, (6.53,-4.65,grade+.0155), (.025,4.35,.004), mats['trim'], .001)
    box('Interior delivery partition', receiving, (10.26,-2.40,1.52), (6.8,.155,2.68), mats['lining'], .013)
    # Tight return with a genuine opening on each level, at one set of coordinates.
    stair = group('GROUND_STAIR',ground)
    for i in range(25):
        first = i < 12
        step = i if first else i-12
        x = -12.96 if first else -11.78
        y = 2.58+.245*(step+.5) if first else 5.52-.228*(step+.5)
        top = grade+(i+1)*(second-grade)/25
        box('Stair tread', stair, (x,y,top-.101), (1.10,.252,.202), mats['concrete'], .007, .72)
        if i % 4 == 0:
            box('Stair rail stanchion', stair, (x+(-.50 if first else .50),y,top+.40),
                (.042,.042,.83), mats['metal'], .004)
    landing = grade+12*(second-grade)/25
    box('Intermediate stair landing', stair, (-12.37,5.80,landing-.093), (2.32,.58,.186), mats['concrete'], .01, .8)
    for center,start,end in ((-12.96,(2.58,.109),(5.52,landing-.14)),
                             (-11.78,(5.52,landing-.118),(2.67,second-.12))):
        dy,dz=end[0]-start[0],end[1]-start[1]
        for x in (center-.40,center+.40):
            stringer=box('Folded steel stair stringer',stair,(0,0,0),(.092,hypot(dy,dz),.183),mats['metal'],.008)
            stringer.location=(x,(start[0]+end[0])/2,(start[1]+end[1])/2)
            stringer.rotation_euler.x=atan2(dz,dy)
    for x in (-13.38,-11.35):
        box('Stair landing support',stair,(x,5.91,(landing+.18)/2),(.099,.099,landing-.18),mats['metal'],.009)
    tube('Lower stair handrail', stair, [(-13.46,2.70,grade+1.00),(-13.46,5.45,landing+.80),
         (-13.46,5.91,landing+.80)], [.024]*3, mats['trim'], sides=12)
    tube('Upper stair handrail', stair, [(-11.28,5.39,landing+.98),(-11.28,2.68,second+.80),
         (-11.28,2.33,second+.80)], [.024]*3, mats['trim'], sides=12)
    box('Upper landing threshold',upper,(-11.78,2.47,second-.10),(1.12,.29,.20),mats['concrete'],.008,.73)
    corners = [((-13.72,2.31),(-12.27,2.31)),((-13.72,2.31),(-13.72,6.51)),
               ((-13.72,6.51),(-11.04,6.51)),((-11.04,6.51),(-11.04,2.31))]
    for (x0,y0),(x1,y1) in corners:
        for h in (.49,1.04):
            tube('Stairwell guard rail',upper,[(x0,y0,second+h),(x1,y1,second+h)],[.025]*2,mats['trim'],sides=12)
        for fraction in (0,.5,.995):
            x,y=x0+(x1-x0)*fraction,y0+(y1-y0)*fraction
            box('Stairwell guard stanchion',upper,(x,y,second+.513),(.054,.054,1.026),mats['metal'],.005)


def roof(root, config, mats):
    width, height, depth = config['size']
    outer = depth/2
    rail = width/2
    slope = -.008
    deck = lambda y: height-.328+slope*y
    x0,x1,y0,y1 = -rail+.188,rail-.188,-outer+.188,outer-.188
    surface = [(x,y,deck(y)) for x,y in [(x0,y0),(x1,y0),(x1,y1),(x0,y1)]]
    vertices = [(x,y,height-.50) for x,y,_ in surface]+[(x,y,z-.003) for x,y,z in surface]
    mesh('Continuous roof deck',root,vertices,[(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)],
         mats['lining'])
    mesh('Sloped roof membrane',root,surface,[(0,1,2,3)],mats['membrane'],uv_scale=1.4)
    for i in range(15):
        x = -14.5 + i*2.05
        coords = [(x-.018,y0),(x+.018,y0),(x+.018,y1),(x-.018,y1)]
        mesh('Welded membrane lap',root,[(u,v,deck(v)+.004) for u,v in coords],
             [(0,1,2,3)],mats['lap'])
    for x in (-rail+.102,rail-.102):
        box('Side parapet backing',root,(x,0,height-.177),(.204,depth,.294),mats['metal'],.012)
        box('Side parapet coping',root,(x,0,height-.043),(.238,depth-.04,.086),mats['trim'],.009)
    box('Front parapet and membrane upstand',root,(0,-outer+.099,height-.183),(width-.19,.211,.285),mats['metal'],.014)
    box('Front coping with drip fold',root,(0,-outer+.102,height-.043),(width-.25,.238,.086),mats['trim'],.010)
    for lo, hi in ((-rail+.11,-9.59),(-9.21,9.21),(9.59,rail-.11)):
        x = (lo+hi)/2
        box('North parapet return',root,(x,outer-.102,height-.191),(hi-lo,.218,.321),mats['metal'],.009)
        box('North coping',root,(x,outer-.103,height-.043),(hi-lo,.244,.086),mats['trim'],.008)
    for x in (-9.4,9.4):
        throat = box('Roof scupper with open throat', root, (x,outer-.067,height-.362), (.38,.40,.204), mats['metal'])
        opening = box('Temporary scupper slot',root,(x,outer-.097,height-.353),(.290,.353,.123),mats['void'])
        punch(throat,opening)
        bore = box('Temporary scupper outlet',root,(x,outer+.081,height-.431),(.139,.104,.218),mats['void'])
        punch(throat,bore)
        bevel(throat,.009)
        box('Removable drain leaf guard top',root,(x,outer-.222,height-.260),(.28,.146,.016),mats['trim'],.002)
    for x in (-4.70,3.70):
        y = .49
        z = deck(y)
        box('Flashed roof curb',root,(x,y,z+.07),(4.18,1.33,.178),mats['metal'],.013)
        box('Roof extract cowl body',root,(x,y,z+.27),(3.91,1.07,.34),mats['vent'],.022)
        box('Roof extract cowl folded top',root,(x,y,z+.471),(4.01,1.19,.09),mats['trim'],.018)
        for index in range(18):
            u=x-1.82+index*.214
            for side in (-1,1):
                box('Ventilation grille slot in shadow',root,(u,y+side*.541,z+.298),(.140,.012,.135),mats['void'],.006)
    box('Raised roof access hatch frame',root,(-12.38,4.44,deck(4.44)+.10),(1.22,1.08,.22),mats['metal'],.017)
    box('Roof access hatch lid',root,(-12.38,4.44,deck(4.44)+.233),(1.28,1.14,.075),mats['trim'],.024)


def rainwater(ground,upper,config,mats):
    _,height,depth = config['size']
    second = config['levels'][1]
    rear = depth/2
    for x in (-9.4,9.4):
        box('Rainwater discharge shoe',ground,(x,rear+.112,.243),(.236,.316,.126),mats['metal'],.019)
        for level, lo, hi in ((ground,.247,second),(upper,second,height-.501)):
            pipe = box('Rectangular rainwater downpipe',level,(x,rear+.096,(lo+hi)/2),
                       (.18,.164,hi-lo),mats['vent'])
            bore = box('Temporary rainwater bore',level,(x,rear+.096,(lo+hi)/2),(.139,.126,hi-lo+.06),mats['metal'])
            punch(pipe,bore)
            bevel(pipe,.008)
            z=lo+.70
            while z<hi-.25:
                band=box('Downpipe wall clip',level,(x,rear+.096,z),(.228,.226,.061),mats['trim'])
                cutter=box('Temporary clip opening',level,(x,rear+.096,z),(.179,.165,.15),mats['metal'])
                punch(band,cutter)
                bevel(band,.005)
                z+=1.62
        receiver = box('Scupper receiver flange',upper,(x,rear+.066,height-.491),(.318,.278,.148),mats['metal'])
        bore = box('Temporary receiver bore',upper,(x,rear+.087,height-.485),(.139,.104,.196),mats['metal'])
        punch(receiver,bore)
        bevel(receiver,.012)

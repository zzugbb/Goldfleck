"""Build the metric, Y-up campus.glb with Blender's bundled Python.

blender --background --factory-startup --python-exit-code 1 --python build_model.py
The south entrance in the working XY plan becomes +Z in glTF. Geometry below
each storey node is in local metres so detached floors retain a usable origin.
"""
import math
import random
from pathlib import Path

import bpy
from mathutils import Vector

OUTPUT = Path(__file__).resolve().with_name("campus.glb")
rng = random.Random(318)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = 'METRIC'
scene.unit_settings.scale_length = 1


def material(name, rgb, roughness=.68, metallic=0, alpha=1):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    srgb = [int(rgb[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    linear = [v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4 for v in srgb]
    rgba = (*linear, alpha)
    m.diffuse_color = rgba
    bsdf = m.node_tree.nodes.get('Principled BSDF')
    for key, value in [('Base Color', rgba), ('Metallic', metallic), ('Roughness', roughness), ('Alpha', alpha)]:
        bsdf.inputs[key].default_value = value
    if alpha < 1:
        m.surface_render_method = 'BLENDED'
    return m


stone = material('Ivory limestone', 'dacbbb')
edge = material('Cut stone trim', 'eee2d0')
concrete = material('Cast concrete', 'b8afa1')
deck = material('Interior terrazzo', 'd7cdb9')
glass = material('Clear smoke glazing', 'a3b9ba', .22, .06, .32)
spandrel = material('Blue grey backpan', '566962', .35, .25)
dark = material('Graphite frames', '484c48', .42, .38)
copper = material('Oxidised bronze', 'ab724d', .42, .45)
bronze = material('Bronze edge', 'c99668', .38, .46)
wood = material('Natural oak', 'b18e69')
white = material('Porcelain', 'e5ddc9')
fabric = material('Upholstery', '74847b')
carpet = material('Woven floor tiles', 'b6b8a8')
soil = material('Planting bed', '695f4b')
leaves = [material('Leaf ' + str(i + 1), color) for i, color in enumerate(['718153', '899561', 'a1a76c', '64764e'])]
bark = material('Bark', '736955')
road = material('Asphalt', '777b78', .94)
grass = material('Meadow', 'a1a488')
gravel = material('Roof shingle', 'c5baaa')
paver = material('Paving joints', 'afa799')


def root(name, elevation=0, **properties):
    obj = bpy.data.objects.new(name, None)
    scene.collection.objects.link(obj)
    obj.location.z = elevation
    for k, v in properties.items():
        obj[k] = v
    return obj


class Parts:
    """One indexed mesh per functional part, one primitive per used material."""
    def __init__(self, parent, name):
        self.parent = parent
        self.name = name
        self.vertices = []
        self.faces = []
        self.materials = []
        self.indices = []

    def mesh(self, mat, vertices, faces):
        offset = len(self.vertices)
        if mat not in self.materials:
            self.materials.append(mat)
        self.vertices.extend(vertices)
        self.faces.extend(tuple(i + offset for i in face) for face in faces)
        self.indices.extend([self.materials.index(mat)] * len(faces))

    def prism(self, mat, polygon, bottom, top):
        n = len(polygon)
        v = [(x, y, z) for z in (bottom, top) for x, y in polygon]
        faces = [tuple(reversed(range(n))), tuple(range(n, n * 2))]
        faces.extend((i, (i + 1) % n, n + (i + 1) % n, n + i) for i in range(n))
        self.mesh(mat, v, faces)

    def box(self, mat, x, y, bottom, width, depth, height):
        u, v = width / 2, depth / 2
        self.prism(mat, [(x-u, y-v), (x+u, y-v), (x+u, y+v), (x-u, y+v)], bottom, bottom + height)

    def rail(self, mat, a, b, bottom, thickness, height, offset=0):
        dx, dy = b[0] - a[0], b[1] - a[1]
        length = math.hypot(dx, dy)
        nx, ny = dy / length, -dx / length
        polygon = [(p[0]+nx*t, p[1]+ny*t) for p, t in
                   [(a, offset + thickness/2), (b, offset + thickness/2),
                    (b, offset - thickness/2), (a, offset - thickness/2)]]
        self.prism(mat, polygon, bottom, bottom + height)

    def stem(self, mat, start, end, r0, r1, sides=7):
        a, b = Vector(start), Vector(end)
        axis = (b-a).normalized()
        u = axis.orthogonal().normalized()
        v = axis.cross(u)
        vectors = [u*math.cos(i*math.tau/sides) + v*math.sin(i*math.tau/sides) for i in range(sides)]
        vertices = [tuple(p + r*d) for p, r in [(a,r0),(b,r1)] for d in vectors]
        faces = [tuple(reversed(range(sides))), tuple(range(sides, 2*sides))]
        faces += [(i,(i+1)%sides,(i+1)%sides+sides,i+sides) for i in range(sides)]
        self.mesh(mat, vertices, faces)

    def finish(self):
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.vertices, [], self.faces)
        for m in self.materials:
            mesh.materials.append(m)
        mesh.polygons.foreach_set('material_index', self.indices)
        mesh.update()
        obj = bpy.data.objects.new(self.name, mesh)
        scene.collection.objects.link(obj)
        obj.parent = self.parent


def edges(poly):
    return list(zip(poly, poly[1:] + poly[:1]))


def rounded(w, d, r):
    corners = [(w/2-r,d/2-r,0), (-w/2+r,d/2-r,90), (-w/2+r,-d/2+r,180), (w/2-r,-d/2+r,270)]
    return [(x + r*math.cos(math.radians(angle + j*15)), y + r*math.sin(math.radians(angle + j*15)))
            for x,y,angle in corners for j in range(7)]


def foliage(part, x, y, z, rx, ry, rz):
    n = 7
    phase = rng.uniform(0, math.tau)
    layers = []
    for j, (height, radius) in enumerate([(-.72,.64), (-.14,1), (.44,.91), (.78,.6)]):
        ring = []
        for i in range(n):
            a = phase + (i + (j % 2) * .38)*math.tau/n
            r = radius*rng.uniform(.84,1.12)
            ring.append((x+rx*r*math.cos(a), y+ry*r*math.sin(a), z+rz*(height+rng.uniform(-.12,.12))))
        layers.append(ring)
    # Irregular latitudes keep each crown readable even without texture maps.
    vertices = [(x,y,z-rz)] + [p for ring in layers for p in ring] + [(x,y,z+rz)]
    faces = [(0,1+(i+1)%n,1+i) for i in range(n)]
    for j in range(len(layers)-1):
        for i in range(n):
            a = 1 + j*n + i
            b = 1 + j*n + (i+1)%n
            faces.extend([(a,b,b+n),(a,b+n,a+n)])
    faces += [(1+(len(layers)-1)*n+i,1+(len(layers)-1)*n+(i+1)%n,len(vertices)-1) for i in range(n)]
    part.mesh(rng.choice(leaves), vertices, faces)


def tree(part, x, y, ground, size):
    trunk = size*.46
    part.stem(bark, (x,y,ground), (x+.06,y,ground+trunk+.35), size*.027, size*.013)
    for i in range(7):
        a = i*math.tau/7 + rng.uniform(-.22,.22)
        r = size*rng.uniform(.18,.25)
        px, py = x+r*math.cos(a), y+r*math.sin(a)
        zz = ground+size*rng.uniform(.62,.78)
        part.stem(bark, (x,y,ground+trunk*.75), (px,py,zz), size*.013, size*.006, 5)
        foliage(part, px,py,zz, size*.17,size*.17,size*.19)
    foliage(part,x,y,ground+size*.83,size*.22,size*.2,size*.2)


def seat(part, x, y, z, length=2):
    for i in [-.19,0,.19]:
        part.box(wood,x,y+i,z+.40,length,.155,.11)
    for dx in [-length*.34,length*.34]:
        part.box(dark,x+dx,y,z,.12,.48,.41)


def site():
    node = root('SITE', kind='site', units='m')
    ground = Parts(node,'Terrain and circulation')
    ground.prism(concrete, rounded(58,41,.62), -.70, -.21)
    ground.prism(grass, rounded(57.88,40.88,.58), -.21, -.075)
    ground.prism(edge, rounded(54.7,37,4), -.08,-.035)
    ground.prism(road, rounded(54.4,36.7,3.9), -.035,-.005)
    ground.prism(edge, rounded(47,29.3,2.2), -.006,.075)
    ground.prism(deck, rounded(46.65,28.95,2.08), .075,.10)
    # Court is open toward the entrance, with a pedestrian crossing over the loop.
    for i in range(7):
        ground.box(edge, .4,-15.0-i*.47,.002,3.1,.25,.016)
    ground.box(deck,.4,-19.39,-.075,3.4,2.11,.095)
    for i in range(20):
        ground.box(paver,-15.2+i*1.6,-11.7,.101,.024,5.28,.008)
    for y in [-13.5,-12.1,-10.7,-9.3]:
        ground.box(paver,.08,y,.101,32,.023,.008)
    for x in [-25.18,25.18]:
        for y in range(-12,13,4):
            ground.box(deck,x,y,.001,.095,1.45,.010)
    for y in [-16.42,16.42]:
        for x in range(-22,23,4):
            if y > 0 or abs(x) > 3:
                ground.box(deck,x,y,.001,1.54,.085,.010)
    for x in [-5.3,-2.9,3.2,5.65]:
        ground.stem(dark,(x,-13.8,.11),(x,-13.8,.82),.077,.077,8)
        ground.stem(edge,(x,-13.8,.77),(x,-13.8,.81),.079,.079,8)
    for x, y in [(-9.9,-12.4),(9.4,-12.4),(-19,4),(19.2,6)]:
        seat(ground,x,y,.11,2.5)
    for y in [-6,-4.9,-3.8,-2.7]:
        for x in [18.6,19.4]:
            ground.stem(dark,(x,y,.11),(x,y,.91),.038,.038)
        ground.stem(dark,(18.6,y,.91),(19.4,y,.91),.038,.038)
    ground.finish()

    planting = Parts(node,'Tree islands and planting')
    beds = [(-18.9,-8.5,3,6),(-19.1,2.9,3,7),(19.0,-8.0,3.5,5),
            (19.3,5.4,3.5,6.5),(-9.6,11.6,7.8,2.8),(7.2,11.7,8.4,2.6),
            (-10.8,-11.1,5.8,1.52),(10.0,-11.2,6.7,1.52)]
    for i,(x,y,w,d) in enumerate(beds):
        planting.box(concrete,x,y,.1,w,d,.27)
        planting.box(soil,x,y,.37,w-.16,d-.16,.045)
        for _ in range(5 if i < 6 else 9):
            px, py = x+rng.uniform(-.36,.36)*w, y+rng.uniform(-.34,.34)*d
            foliage(planting,px,py,.62,.44,.38,rng.uniform(.24,.42))
        if i < 6:
            tree(planting,x,y,.41,[5,5.6,4.7,5.5,4.6,4.8][i])
        else:
            tree(planting,x-w*.22,y,.41,3.2)
    planting.finish()


def plate_outline(level):
    xmin = -12.3 if level == 5 else -16.0
    east_step = -3.6 if level == 5 else -5.0 if level == 4 else -7.45
    step_x = 4.6 if level == 5 else 10.6
    return [(xmin,-8.8),(-3.45,-8.8),(-3.45,-7.92),(1.4,-7.92),(1.4,-8.8),
            (step_x,-8.8),(step_x,east_step),(16,east_step),(16,9.0),(2.1,9.0),
            (2.1,8.0),(xmin,8.0)]


def glazing(part, poly, level, height):
    bottom = .19 if level == 1 else .46
    top = height - .27
    for a, b in edges(poly):
        length = math.dist(a,b)
        n = max(1, round(length / 2.22))
        dx, dy = b[0]-a[0], b[1]-a[1]
        def at(t):
            return a[0]+dx*t, a[1]+dy*t
        # A double-sided sheet per run avoids tinting all windows twice.
        gx, gy = -.11*dy/length, .11*dx/length
        part.mesh(glass,[(p[0]+gx,p[1]+gy,z) for p,z in
                         [(a,bottom),(b,bottom),(b,top),(a,top)]], [(0,1,2,3)])
        part.rail(dark,a,b,top-.065,.14,.065,-.11)
        part.rail(dark,a,b,bottom,.15,.075,-.11)
        part.rail(dark,a,b,height-.89,.105,.044,-.11)
        if level > 1:
            part.rail(spandrel,a,b,.19,.105,bottom-.19,-.13)
        for i in range(n):
            v = at(i/n)
            part.box(dark,v[0]+gx,v[1]+gy,bottom,.082,.082,top-bottom)
            if i and (i % 3 == 0):
                part.box(stone,*v,.18,.23,.23,top-.18)
    for i in range(10):
        x = -8.0 + i*.475
        part.box(copper,x,-9.06,.005,.14,.52,height-.014)
        part.box(bronze,x-.035,-9.33,.005,.042,.045,height-.014)


def chair(part,x,y,z,facing=1):
    part.box(dark,x,y,z+.06,.20,.24,.37)
    part.box(fabric,x,y,z+.43,.48,.45,.10)
    part.box(fabric,x,y+facing*.19,z+.52,.48,.09,.37)


def desks(part, x, y, z):
    part.box(wood,x,y,z+.72,3.34,1.47,.09)
    for dx in [-1.37,1.37]:
        part.box(dark,x+dx,y,z,.095,1.22,.72)
    part.box(fabric,x,y,z+.81,3.14,.085,.25)
    for dx in [-.80,.8]:
        for side in [-1,1]:
            chair(part,x+dx,y+side*1.11,z,side)
            part.box(dark,x+dx,y+side*.29,z+.81,.58,.09,.35)


def table(part, x,y,z):
    part.box(wood,x,y,z+.73,3.5,1.45,.10)
    for dx in [-1.22,1.22]:
        part.box(dark,x+dx,y,z,.16,1.14,.73)
    for dx in [-1.1,0,1.1]:
        for sign in [-1,1]:
            chair(part,x+dx,y+sign*1.03,z,sign)

def contains(poly, x, y):
    return sum((a[1] > y) != (b[1] > y) and x < a[0] + (b[0]-a[0])*(y-a[1])/(b[1]-a[1])
               for a,b in edges(poly)) % 2 == 1


def terrace_guards(part, lower, upper):
    # Guard only exposed slab edges. Split the lower perimeter at each change
    # in the upper outline so the rail follows the stepped corner continuously.
    for a,b in edges(lower):
        dx,dy = b[0]-a[0],b[1]-a[1]
        axis = 0 if dx else 1
        cuts = {0.,1.}
        for p in upper:
            t = (p[axis]-a[axis])/(b[axis]-a[axis])
            if 0 < t < 1:
                cuts.add(t)
        splits = sorted(cuts)
        for t0,t1 in zip(splits,splits[1:]):
            at = lambda t: (a[0]+dx*t,a[1]+dy*t)
            start,end = at(t0),at(t1)
            x,y = at((t0+t1)/2)
            length = math.hypot(dx,dy)
            if contains(upper,x-.04*dy/length,y+.04*dx/length):
                continue
            part.rail(glass,start,end,.21,.057,.95,-.10)
            part.rail(bronze,start,end,1.16,.07,.058,-.10)
            n = max(1, math.ceil(math.dist(start,end)/2.3))
            for j in range(n):
                p = at(t0+(t1-t0)*j/n)
                part.box(dark,p[0]-.1*dy/length,p[1]+.1*dx/length,.21,.055,.055,.98)


def floor(level, elevation, height):
    node = root('LEVEL_%02d'%level, elevation, storey=level, elevation_m=elevation, height_m=height)
    poly = plate_outline(level)
    slab = Parts(node,'Structure %02d'%level)
    # An upper-level setback leaves a roof deck on the floorplate below.
    lower = plate_outline(max(1, level-1))
    slab.prism(stone,lower,0,.20)
    slab.prism(deck,poly,.201,.224)
    for a,b in edges(poly):
        slab.rail(stone,a,b,height-.25,.30,.25)
        slab.rail(edge,a,b,height-.27,.34,.044)
    for x in [-13.9,-7.6,-1.4,4.8,13.7]:
        for y in [-6.7,6.55]:
            if contains(poly,x,y):
                slab.box(stone,x,y,.22,.36,.36,height-.22)
    if level == 1:
        slab.box(copper,.0,-9.54,3.40,9.9,3.7,.21)
        slab.box(bronze,.0,-11.40,3.40,9.96,.089,.22)
        for x in [-4.63,4.63]:
            slab.box(dark,x,-10.8,.12,.15,.15,3.28)
        for x in [-1.05,0,1.05]:
            slab.box(bronze,x,-7.99,.22,.068,.12,2.65)
        slab.box(bronze,0,-7.99,2.80,2.16,.12,.075)
    slab.finish()

    facade = Parts(node, 'Facade %02d'%level)
    glazing(facade,poly,level,height)
    facade.finish()

    inside = Parts(node, 'Fitout %02d'%level)
    z = .225
    # Continuous elevator core with separate shafts and an adjacent stair run.
    inside.box(concrete,-1.4,3.65,z,4.25,3.45,height-.5)
    for x in [-2.4,-.4]:
        inside.box(dark,x,1.9,z,1.18,.085,2.35)
        for dx in [-.235,.235]:
            inside.box(spandrel,x+dx,1.835,z,.445,.075,2.20)
    for i in range(10):
        inside.box(concrete,1.69,2.26+i*.28,z,1.12,.28,(i+1)*.163)
    inside.box(concrete,1.69,5.19,z+1.48,1.12,.88,.16)
    inside.box(stone,2.47,3.66,z,.13,3.68,1.8)
    # Shallow partitions leave the perimeter legible when a storey is isolated.
    for x,y,w,d in [(7.8,4.4,.12,5.9),(11.4,1.49,4.9,.12),(-8.3,4.2,.13,5.3)]:
        inside.box(white,x,y,z,w,d,1.1)
        inside.box(glass,x,y,z+1.1,w,d,1.45)
        inside.box(dark,x,y,z+2.55,w+.035,d+.035,.052)
    inside.box(carpet,11.65,4.79,z,7.05,5.88,.014)
    table(inside,11.46,4.7,z+.014)
    west = -10.28 if level == 5 else -12.32
    inside.box(carpet,west,4.2,z,3.44 if level == 5 else 6.25,5.34,.014)
    if level in (2,4):
        desks(inside,west,4.0,z+.014)
    else:
        for xx in [west-1.02,west+1.02]:
            inside.box(fabric,xx,4.22,z+.21,.79,2.30,.41)
            inside.box(fabric,xx+(-.33 if xx < west else .33),4.22,z+.6,.16,2.37,.41)
        inside.box(wood,west,4.22,z+.36,.71,1.36,.12)
    if level == 1:
        inside.box(wood,-1.32,-3.15,z,4.3,.81,1.08)
        inside.box(white,-1.32,-3.15,z+1.08,4.38,.88,.11)
        for x in [-12,-8.8]:
            inside.box(fabric,x,-4.0,z+.18,1.14,2.52,.39)
            inside.box(fabric,x+(-.46 if x < -10 else .46),-4,z+.56,.22,2.58,.56)
        inside.box(wood,-10.4,-4.1,z+.38,1.05,1.68,.09)
        desks(inside,8.0,-2.85,z)
    else:
        for x,y in [(-9.5,-4.6),(-4.6,-4.6),(2.4,-4.0),(8.4,-.95),(-5.85,4.75)]:
            desks(inside,x,y,z)
    inside.finish()

    if level in (4,5):
        terrace = Parts(node,'Corner terraces %02d'%level)
        x0 = 10.6 if level == 4 else 4.6
        x1 = 15.91 if level == 4 else 10.55
        y0 = -7.39 if level == 4 else -8.72
        y1 = -5.06 if level == 4 else -3.66
        terrace.box(wood,(x0+x1)/2,(y0+y1)/2,.202,x1-x0,y1-y0,.045)
        terrace_guards(terrace,lower,poly)
        terrace.box(concrete,x1-.64,y1-.63,.25,.96,.98,.44)
        foliage(terrace,x1-.64,y1-.63,.99,.61,.65,.61)
        if level == 5:
            seat(terrace,-14.1,-3,.21,2.65)
            terrace.box(stone,7.6,-7.87,.25,3.62,.87,.43)
            for px in [6.33,7.0,8.4,8.9]:
                foliage(terrace,px,-7.87,.86,.41,.38,.34)
            tree(terrace,7.74,-7.87,.68,1.61)
        terrace.finish()


def roof():
    node = root('ROOF',18.5,kind='roof',elevation_m=18.5)
    part = Parts(node,'Parapets, plant and roof garden')
    poly = plate_outline(5)
    part.prism(gravel,poly,0,.21)
    for a,b in edges(poly):
        part.rail(stone,a,b,.18,.22,.51)
        part.rail(edge,a,b,.68,.29,.064)
    # Gravel, plant deck and an occupiable terrace have distinct finishes.
    for _ in range(190):
        x,y = rng.uniform(-11.7,15.5),rng.uniform(-3.0,7.4)
        r = rng.uniform(.033,.095)
        part.mesh(concrete,[(x-r,y,.215),(x+r,y,.215),(x,y+r,.225)],[(0,1,2)])
    part.box(concrete,-4.2,2.65,.22,6.4,4.1,2.25)
    part.box(edge,-4.2,2.65,2.47,6.61,4.3,.16)
    for y in [.49,4.81]:
        for k in range(9):
            part.box(copper,-4.2,y,.45+k*.215,6.76,.11,.09)
    for x in [-7.59,-.81]:
        for k in range(9):
            part.box(copper,x,2.65,.45+k*.215,.105,4.45,.09)
    for x in [-7.57,-5.32,-3.08,-.82]:
        for y in [.48,4.83]:
            part.box(dark,x,y,.22,.086,.086,2.39)
    for x,y in [(2.2,3.4),(4.6,3.4),(7,3.4)]:
        part.box(dark,x,y,.22,1.80,2.28,.19)
        part.box(white,x,y,.41,1.73,2.15,1.14)
        for dy in [-.49,.49]:
            part.stem(dark,(x,y+dy,1.55),(x,y+dy,1.60),.38,.38,14)
            part.stem(spandrel,(x,y+dy,1.60),(x,y+dy,1.635),.10,.10,9)
            for i in [-2,-1,0,1,2]:
                part.box(concrete,x,y+dy+i*.095,1.638,.56,.025,.015)
        for j in range(6):
            part.box(spandrel,x+.867,y,.56+j*.13,.015,1.53,.041)
    for i in range(13):
        part.box(concrete,-1.35+i*.72,5.50,.21,.66,.86,.055)
    for dy in [0,.22]:
        part.stem(spandrel,(-.95,4.82+dy,.46),(7.17,4.82+dy,.46),.073,.073,8)
    for x in [-.15,2.24,4.65,7.01]:
        part.box(concrete,x,4.94,.21,.28,.83,.22)
    part.box(wood,10.53,.34,.215,8.5,5.08,.05)
    for i in range(25):
        part.box(gravel,6.51+i*.338,.34,.265,.018,5.08,.008)
    for x,y in [(7.52,1.95),(13.67,1.95),(13.68,-1.13)]:
        part.box(stone,x,y,.27,1.36,1.22,.47)
        foliage(part,x,y,.99,.65,.63,.42)
    seat(part,10.6,1.77,.28,2.6)
    seat(part,10.6,-.95,.28,2.6)
    part.finish()


site()
for number, height in enumerate([4.1,3.6,3.6,3.6,3.6], 1):
    floor(number, 0 if number == 1 else 4.1 + (number-2)*3.6, height)
roof()
bpy.ops.export_scene.gltf(filepath=str(OUTPUT), export_format='GLB', export_yup=True,
                          export_extras=True, export_texcoords=False, export_tangents=False,
                          export_animations=False, export_cameras=False, export_lights=False)
print('Exported', OUTPUT, OUTPUT.stat().st_size, 'bytes')

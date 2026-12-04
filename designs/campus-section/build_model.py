"""Build the metric, Y-up campus.glb with Blender's bundled Python.

blender --background --factory-startup --python-exit-code 1 --python build_model.py
The south entrance in the working XY plan becomes +Z in glTF. Geometry below
each storey node is in local metres so detached floors retain a usable origin.
"""
import math
import random
import sys
from pathlib import Path

import bpy
from mathutils import Vector

SOURCE = Path(__file__).resolve().parent
sys.dont_write_bytecode = True
sys.path.insert(0, str(SOURCE))
from campus_plants import shrub as plant_shrub, tree as plant_tree
from campus_surfaces import grain, project_uv

OUTPUT = SOURCE / "campus.glb"
rng = random.Random(318)
plant_rng = random.Random(841)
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
vision = [material(name, color, rough, .12, opacity) for name,color,rough,opacity in [
    ('Neutral low-e glazing','9baeb0',.16,.39),
    ('Blue low-e glazing','8ea9b1',.13,.45),
    ('Warm low-e glazing','aaa99b',.20,.40),
]]
transom = material('Vent glazing', '81969a', .18, .14, .52)
linen = material('Sun screen linen', 'b9b3a5', .91)
spandrel = material('Blue grey backpan', '566962', .35, .25)
dark = material('Graphite frames', '484c48', .42, .38)
copper = material('Oxidised bronze', 'ab724d', .42, .45)
bronze = material('Bronze edge', 'c99668', .38, .46)
wood = material('Natural oak', 'b18e69')
white = material('Porcelain', 'e5ddc9')
fabric = material('Upholstery', '74847b')
carpet = material('Woven floor tiles', 'b6b8a8')
soil = material('Planting bed', '695f4b')
leaves = [material('Leaf ' + str(i + 1), color) for i, color in enumerate(['647c3b', '788d44', 'a1a75a', '4c6237'])]
bark = material('Bark', '685b45', .86)
road = material('Asphalt', '777b78', .94)
grass = material('Meadow', 'a1a488')
gravel = material('Roof shingle', 'c5baaa')
paver = material('Paving joints', 'afa799')
paving = [material('Granite ' + name, color, .89) for name,color in [
    ('silver','c7c4b9'),('warm grey','c5c0b4'),('sand','d0c8b8'),('pale','d7d0c2'),
]]
zinc = material('Weathered zinc', '8f928b', .49, .43)
soffit = material('Canopy bronze', '805e46', .40, .49)


grain(stone, "dacbbb", 17, .024, .044)
grain(road, "777b78", 41, .021, .090)
grain(gravel, "c5baaa", 88, .012, .140)
grain_scale = {stone.name: 1.45, road.name: 1.65, gravel.name: .85}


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
        smooth_slots = {i for i, mat in enumerate(self.materials) if mat == bark or mat in leaves}
        if smooth_slots:
            mesh.polygons.foreach_set("use_smooth", [slot in smooth_slots for slot in self.indices])
        mesh.update()
        textured = {i: grain_scale[mat.name] for i, mat in enumerate(self.materials) if mat.name in grain_scale}
        if textured:
            project_uv(mesh, textured)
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
    plant_shrub(part, x, y, z, rx, ry, rz, bark=bark, palette=leaves, rng=plant_rng)


def tree(part, x, y, ground, size):
    plant_tree(part, x, y, ground, size, bark=bark, palette=leaves, rng=plant_rng)


def seat(part, x, y, z, length=2):
    for i in [-.19,0,.19]:
        part.box(wood,x,y+i,z+.40,length,.155,.11)
    for dx in [-length*.34,length*.34]:
        part.box(dark,x+dx,y,z,.12,.48,.41)


def court_paving(part):
    curb = edges(rounded(46.55,28.85,2.04))
    colours = random.Random(614)
    step_x, step_y = 1.44,.72
    for row in range(41):
        y0 = -14.42 + row*step_y
        for column in range(34):
            x0 = -24.3 + column*step_x + (row % 2)*step_x/2
            x1,y1 = x0+step_x-.024,y0+step_y-.024
            if -15.8 < x0 and x1 < 15.8 and -7.30 < y0 and y1 < 7.80:
                continue
            polygon = [(x0,y0),(x1,y0),(x1,y1),(x0,y1)]
            # Cut only the outer stones to the curve of the kerb.
            if max(abs(x0),abs(x1)) > 20.9 or max(abs(y0),abs(y1)) > 12.2:
                for a,b in curb:
                    if not polygon:
                        break
                    def distance(p):
                        return (b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0])
                    clipped = []
                    for p,q in edges(polygon):
                        dp,dq = distance(p),distance(q)
                        if dp >= 0:
                            clipped.append(p)
                        if (dp < 0) != (dq < 0):
                            t = dp/(dp-dq)
                            clipped.append((p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t))
                    polygon = clipped
            if len(polygon) >= 3:
                tile = colours.choice(paving[1:] if -2.2 < x0 < 2.3 and y0 < -7.4 else paving[:3])
                part.mesh(tile, [(x,y,.114) for x,y in polygon], [tuple(range(len(polygon)))])
    for x,y in [(-14.6,-14.88),(15.9,-14.88),(23.87,7.3),(-23.87,-4.4)]:
        part.box(spandrel,x,y,.006,.77,.34,.016)
        for i in range(7):
            part.box(zinc,x-.31+i*.10,y,.022,.028,.29,.015)


def site():
    node = root('SITE', kind='site', units='m')
    ground = Parts(node,'Terrain and circulation')
    ground.prism(concrete, rounded(58,41,.62), -.70, -.21)
    ground.prism(grass, rounded(57.88,40.88,.58), -.21, -.075)
    ground.prism(edge, rounded(54.7,37,4), -.08,-.035)
    ground.prism(road, rounded(54.4,36.7,3.9), -.035,-.005)
    ground.prism(edge, rounded(47,29.3,2.2), -.006,.075)
    ground.prism(paver, rounded(46.65,28.95,2.08), .075,.10)
    court_paving(ground)
    # Court is open toward the entrance, with a pedestrian crossing over the loop.
    for i in range(7):
        ground.box(edge, .4,-15.0-i*.47,.002,3.1,.25,.016)
    ground.box(deck,.4,-19.39,-.075,3.4,2.11,.095)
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


def entrance_doors(part, a, b, height):
    left,right = a[0],b[0]
    y = a[1]+.12
    center = -.53
    jambs = [left,center-1.13,center,center+1.13,right]
    for i,(x0,x1) in enumerate(zip(jambs,jambs[1:])):
        door = i in (1,2)
        z0,head = (.26,2.77) if door else (.28,2.80)
        part.mesh(glass, [(x0+.035,y,z0),(x1-.035,y,z0),(x1-.035,y,head),(x0+.035,y,head)],[(0,1,2,3)])
        part.box(dark,(x0+x1)/2,y,head,x1-x0,.14,.072)
        part.box(zinc,(x0+x1)/2,y,z0,x1-x0,.085,.085)
        if door:
            pull = center + (-.12 if i == 1 else .12)
            part.stem(bronze,(pull,y-.105,1.00),(pull,y-.105,1.74),.026,.026,8)
            for z in [1.07,1.67]:
                part.stem(bronze,(pull,y-.015,z),(pull,y-.105,z),.019,.019,8)
    for x in jambs:
        part.box(dark,x,y,.225,.071,.15,2.63)
    part.mesh(vision[0], [(left,y,2.87),(right,y,2.87),(right,y,height-.27),(left,y,height-.27)],[(0,1,2,3)])
    part.box(dark,(left+right)/2,y,2.86,right-left,.21,.15)
    part.box(zinc,center,y-.13,.224,2.34,.36,.027)
    part.box(spandrel,center,y+.86,.225,2.56,1.19,.027)
    for i in range(10):
        part.box(zinc,center,y+.32+i*.115,.252,2.45,.022,.006)


def glazing(part, poly, level, height):
    bottom = .28 if level == 1 else .57
    top = height-.29
    for wall,(a,b) in enumerate(edges(poly)):
        length = math.dist(a,b)
        n = max(1,round(length/(1.74 if level == 1 else 1.58)))
        dx,dy = (b[0]-a[0])/length,(b[1]-a[1])/length
        def at(s, inset):
            return a[0]+s*dx-inset*dy,a[1]+s*dy+inset*dx
        def sheet(mat, start, end, sill, head, top_inset, bottom_inset=None):
            if bottom_inset is None:
                bottom_inset = top_inset
            part.mesh(mat,[(*at(start,bottom_inset),sill),(*at(end,bottom_inset),sill),
                           (*at(end,top_inset),head),(*at(start,top_inset),head)],[(0,1,2,3)])
        entrance = level == 1 and abs(a[1]+7.92)<.01 and abs(b[1]+7.92)<.01
        if entrance:
            entrance_doors(part,a,b,height)
            continue
        # Vision lights sit behind projecting aluminium caps. Their upper
        # transoms can tip open without a second pane remaining in the opening.
        bar = height-.94
        part.rail(dark,a,b,top-.052,.18,.065,-.12)
        part.rail(dark,a,b,bottom-.058,.18,.064,-.12)
        part.rail(dark,a,b,bar-.025,.17,.056,-.11)
        part.rail(zinc,a,b,bottom-.073,.29,.032,-.065)
        if level > 1:
            part.rail(spandrel,a,b,.198,.085,bottom-.25,-.17)
        for i in range(n):
            start,end = i*length/n,(i+1)*length/n
            margin = min(.045,(end-start)*.13)
            x0,x1 = start+margin,end-margin
            tone = (i//2 + wall%3 + (1 if level==5 else 0)) % len(vision)
            sheet(vision[tone],x0,x1,bottom,bar-.031,.16)
            open_sash = level > 1 and length > 4 and (i+2*wall+level)%5 == 1
            out = -.09 if open_sash else .16
            sheet(transom,x0,x1,bar+.034,top,.16,out)
            if open_sash:
                p,q = at(x0,out),at(x1,out)
                part.rail(zinc,p,q,bar+.030,.052,.054)
                for u in [x0,x1]:
                    part.stem(dark,(*at(u,out),bar+.055),(*at(u,.16),top),.018,.018,5)
            if level > 1 and length > 6 and (i+wall*3+level*2)%7 in (1,2):
                drop = .48 if (i+level)%3 == 0 else .92
                sheet(linen,x0+.03,x1-.03,bar-drop,bar-.035,.31)
                part.rail(zinc,at(x0+.03,.31),at(x1-.03,.31),bar-drop-.015,.03,.037)
            if i % 4 == 0 and length > 3.8:
                # Primary pilasters provide a limestone reveal every fourth bay.
                part.rail(stone,at(start,0),at(start+.21,0),.20,.29,top-.20,-.025)
            else:
                p,q = at(start-.036,0),at(start+.036,0)
                part.rail(dark,p,q,bottom-.015,.215,top-bottom+.03,-.083)
                part.rail(zinc,p,q,bottom,.026,top-bottom,.030)
            if i:
                sheet(paver,start-.015,start+.015,height-.245,height-.018,-.153)
    for z in [.4,height-.57]:
        part.box(dark,-5.87,-8.9,z,4.52,.18,.105)
    for i in range(10):
        x = -8.0+i*.475
        blade = [(x-.086,-8.78),(x+.013,-9.32),(x+.103,-9.31),(x+.006,-8.78)]
        part.prism(copper,blade,.015,height-.021)
        part.box(bronze,x+.058,-9.321,.015,.085,.032,height-.036)


def canopy(part):
    # Folded edges enclose a drained metal roof. Recessed strips and the
    # short outriggers remain visible underneath when orbiting at street level.
    part.box(soffit,0,-9.54,3.42,9.92,3.70,.19)
    part.box(zinc,0,-9.54,3.61,9.70,3.51,.029)
    part.box(bronze,0,-11.40,3.405,9.99,.095,.255)
    for x in [-4.93,4.93]:
        part.box(bronze,x,-9.54,3.405,.093,3.72,.25)
    for x in [-4.38,-2.93,-1.47,0,1.47,2.93,4.38]:
        part.box(zinc,x,-9.54,3.639,.036,3.49,.041)
        part.box(dark,x,-9.54,3.37,.075,3.49,.051)
    for x in [-4.62,4.62]:
        part.box(dark,x,-10.73,.23,.14,.17,3.19)
        part.box(soffit,x,-10.73,.223,.31,.34,.095)
        part.box(soffit,x,-10.73,3.27,.38,.46,.16)
    for y in [-10.67,-8.54]:
        part.box(white,0,y,3.395,8.61,.064,.025)


def chair(part,x,y,z,facing=1):
    center = (x,y,z+.076)
    part.stem(dark, center, (x,y,z+.43), .028, .024, 8)
    for i in range(5):
        angle = math.tau*i/5
        px,py = x+math.cos(angle)*.265, y+math.sin(angle)*.265
        part.stem(dark,center,(px,py,z+.056),.023,.017,5)
        part.stem(dark,(px,py,z),(px,py,z+.056),.022,.022,4)
    back = y+facing*.19
    part.stem(dark,(x,back,z+.45),(x,back+facing*.024,z+.68),.022,.017,6)
    for cy, half_width, half_depth, cut, low, high in [
        (y,.24,.225,.048,.42,.49), (back,.22,.04,.025,.58,.88),
    ]:
        u,v = half_width,half_depth
        outline = [(-u+cut,-v),(u-cut,-v),(u,-v+cut),(u,v-cut),
                   (u-cut,v),(-u+cut,v),(-u,v-cut),(-u,-v+cut)]
        part.prism(fabric,[(x+a,cy+b) for a,b in outline],z+low,z+high)
    for dx in [-.202,.202]:
        part.box(dark,x+dx,y+facing*.015,z+.48,.024,.026,.133)
        part.box(dark,x+dx,y,z+.608,.055,.23,.029)


def desks(part, x, y, z):
    part.box(wood,x,y,z+.72,3.34,1.47,.09)
    for dx in [-1.37,1.37]:
        for dy in [-.60,.60]:
            part.box(dark,x+dx,y+dy,z,.047,.047,.72)
        part.box(dark,x+dx,y,z+.682,.047,1.24,.041)
    part.box(fabric,x,y,z+.81,3.14,.085,.25)
    for dx in [-.80,.8]:
        for side in [-1,1]:
            chair(part,x+dx,y+side*1.11,z,side)
            monitor = y+side*.29
            part.box(dark,x+dx,monitor,z+.81,.178,.151,.02)
            part.box(dark,x+dx,monitor,z+.825,.033,.041,.143)
            part.box(dark,x+dx,monitor,z+.912,.55,.039,.308)
            part.box(spandrel,x+dx,monitor+side*.021,z+.926,.524,.009,.279)
            part.box(dark,x+dx,y+side*.571,z+.81,.286,.096,.012)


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
        canopy(slab)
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


def roof_margin(part, outline):
    # Both tracks follow the parapet, including its re-entrant corners.
    # Each paver spans two mitred tracks, so the border has no overlaps.
    def inset(distance):
        inner = []
        for i,(x,y) in enumerate(outline):
            prev, nxt = outline[i-1],outline[(i+1) % len(outline)]
            a,b = math.dist(prev,(x,y)),math.dist((x,y),nxt)
            nx = (prev[1]-y)/a + (y-nxt[1])/b
            ny = (x-prev[0])/a + (nxt[0]-x)/b
            inner.append((x+nx*distance,y+ny*distance))
        return inner
    outer,inner = inset(.12),inset(.62)
    for (a,b),(c,d) in zip(edges(outer),edges(inner)):
        length = math.dist(a,b)
        count = max(1,round(length/.92))
        gap = min(.012/length,.04)
        def point(p,q,t):
            return p[0]+(q[0]-p[0])*t,p[1]+(q[1]-p[1])*t,.237
        for j in range(count):
            t0,t1 = j/count+gap,(j+1)/count-gap
            part.mesh(concrete,[point(a,b,t0),point(a,b,t1),point(c,d,t1),point(c,d,t0)],[(0,1,2,3)])
        part.rail(zinc,a,b,.232,.048,.14)
    for x,y in [(-11.71,-7.91),(3.90,-7.93),(15.09,8.24)]:
        part.box(zinc,x,y,.218,.55,.41,.025)
        part.box(spandrel,x,y,.243,.43,.31,.012)
        for i in range(6):
            part.box(zinc,x-.175+i*.07,y,.255,.026,.30,.010)


def roof():
    node = root('ROOF',18.5,kind='roof',elevation_m=18.5)
    part = Parts(node,'Parapets, plant and roof garden')
    poly = plate_outline(5)
    part.prism(gravel,poly,0,.21)
    for a,b in edges(poly):
        part.rail(stone,a,b,.18,.22,.51)
        part.rail(edge,a,b,.68,.29,.064)
    roof_margin(part,poly)
    # Gravel, plant deck and an occupiable terrace have distinct finishes.
    for _ in range(190):
        x,y = rng.uniform(-11.7,15.5),rng.uniform(-3.0,7.4)
        r = rng.uniform(.033,.095)
        part.mesh(concrete,[(x-r,y,.215),(x+r,y,.215),(x,y+r,.225)],[(0,1,2)])
    part.box(concrete,-4.2,2.65,.22,6.4,4.1,2.25)
    part.box(edge,-4.2,2.65,2.47,6.61,4.3,.16)
    for k in range(9):
        z = .45+k*.215
        part.box(copper,-4.2,4.81,z,6.76,.11,.09)
        for x,w in [(-5.335,4.49),(-1.295,.95)]:
            part.box(copper,x,.49,z,w,.11,.09)
    part.box(dark,-2.43,.54,.24,1.34,.09,2.11)
    part.box(zinc,-2.43,.485,.26,1.15,.046,1.96)
    part.box(dark,-1.99,.452,1.19,.13,.046,.035)
    for i in range(6):
        part.box(spandrel,-2.43,.452,.45+i*.065,.56,.026,.028)
    for i in range(7):
        part.box(zinc,-7.00+i*.91,2.65,2.63,.032,4.19,.035)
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
                          export_extras=True, export_texcoords=True, export_tangents=False,
                          export_animations=False, export_cameras=False, export_lights=False)
print('Exported', OUTPUT, OUTPUT.stat().st_size, 'bytes')

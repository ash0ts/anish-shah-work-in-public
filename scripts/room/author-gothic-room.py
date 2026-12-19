"""Original, deterministic PS2-era diorama; Blender 5.2.3 LTS only.

Run from the repository root with Blender --background --factory-startup
--python scripts/room/author-gothic-room.py. Geometry, UVs, coarse material
patches and light pools are authored here; no downloaded art or provider data.
Coordinates below use the runtime's Y-up convention. The exported GLB and
editable .blend are build inputs, never runtime authoring dependencies.
"""
import bpy
import hashlib
import json
import math
import random
from pathlib import Path
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

if bpy.app.version != (5, 2, 3):
    raise RuntimeError("Use pinned Blender 5.2.3 LTS for room authoring")

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "assets/room/gothic-hardware"
OUT.mkdir(parents=True, exist_ok=True)
LAYOUT = json.loads((ROOT / "scripts/room/gothic-layout.json").read_text())
random.seed(2081)
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)

# One 512-square, opaque, original material atlas. A 4x4 grid of deliberately
# coarse painted patches: plaster, timber, metal, paper, fabric, screen, etc.
# Algorithmic material authoring is deterministic, not imported image editing.
COLORS = [
    (85, 93, 139), (87, 57, 62), (68, 79, 104), (241, 211, 171),
    (85, 51, 107), (15, 29, 53), (59, 118, 226), (211, 151, 86),
    (32, 37, 54), (197, 81, 110), (86, 154, 142), (209, 196, 181),
    (252, 157, 78), (110, 244, 230), (100, 87, 159), (255, 228, 190),
]

def globe_print(u, v):
    """Illustrative land masses in a 120x60 atlas inset. No location data."""
    lon = (u-4)/120*math.tau - math.pi + .12
    lat = ((v-66)/60-.5)*math.pi
    wave = .17*math.sin(9*lon+lat)+.22*math.cos(11*lat-5*lon)+.105*math.cos(29*lat+17*lon)
    ink = min(((lat-a)/dy)**2 + (((lon-x+math.pi)%math.tau-math.pi)/dx)**2
              for a,x,dy,dx in [(.90,.94,.34,.92),(.56,1.49,.42,.46),
                  (.19,.23,.43,.29),(-.19,.39,.37,.176),(.34,.04,.204,.26),
                  (.51,.788,.22,.273),(.21,1.069,.25,.105),(-.45,1.93,.235,.389),
                  (.783,-1.563,.423,.68),(.304,-1.339,.286,.154),
                  (-.236,-.935,.57,.246),(.89,-2.85,.22,.63),(-.206,.73,.096,.048)])
    edge = ink - 1 - wave
    if edge < 0:
        return (196,178,128) if edge < -.34 else (161,149,99)
    if edge < .37:
        return (90,151,151)
    if (u-4)%10 == 0 or (v-66)%10 == 0:
        return (65,123,142)
    return (40,96,122)

atlas = bpy.data.images.new("Original worn-material atlas", width=512, height=512, alpha=False)
pixels = []
for y in range(512):
    for x in range(512):
        tile = (y // 128) * 4 + x // 128
        u, v = x % 128, y % 128
        # Quantized grain retains a low-resolution, illustrated material feel.
        noise = ((u // 2 * 137 + v // 2 * 79 + tile * 71) % 31 - 15) / 900
        shade = 1 + noise
        if tile == 1:  # worn wood, not a uniform brown rectangle
            shade += .07 * math.sin(u * .7 + math.sin(v * .06) * 2)
            if (u + int(math.sin(v * .045) * 6)) % 31 < 2:
                shade -= .13
        elif tile == 3:  # paper edges
            shade -= .1 if v % 7 == 0 else 0
        elif tile == 4:  # threadbare cloth
            shade += (.04 if (u // 3 + v // 3) % 2 else -.04)
        elif tile == 5 and v >= 64:
            # Upper half of the dark panel patch belongs to the curved tubes.
            # A soft blue reflection of the lancet, interrupted by its mullion.
            s, t = (u-64)/60, (v-96)/28
            edge = min(1, (.58*s*s + .64*t*t))
            window = s + .22*t + .11*t*t
            gleam = .6 if -.82 < window < -.51 and abs(t-.22) < .55 else 0
            if -.47 < window < -.26 and abs(t-.22) < .55:
                gleam = .38
            if abs(t-.18) < .046:
                gleam *= .15
            glass = .5 + .5*t
            rgb = (19+17*glass, 44+43*glass, 66+49*glass)
            shade *= (1 - .48*edge) * (.84 if v % 2 else 1)
            pixels.extend([(c+gleam*g*glass)*shade/255 for c,g in zip(rgb,(113,134,137))]+[1])
            continue
        elif tile == 14 and v >= 64:
            pixels.extend([c/255 for c in globe_print(u,v)]+[1])
            continue
        elif tile in (2, 6, 7, 11):
            shade += .04 * math.sin(v * .8)
            if ((u * 7 + v * 13) % 401) < 2:
                shade += .17
        # Wear is restrained to patch edges; no per-frame noise.
        if min(u, v, 127-u, 127-v) < 3 and tile not in (5, 8, 13):
            shade *= .84
        pixels.extend([min(1, c / 255 * shade) for c in COLORS[tile]] + [1])
atlas.pixels.foreach_set(pixels)
atlas.filepath_raw = str(OUT / "material-atlas.png")
atlas.file_format = "PNG"
atlas.save()
atlas.pack()
# Clear fixed-length buffers first. Blender can retain the previous path
# after the terminating byte when assigning a shorter relative path.
atlas.filepath_raw = "/" * 1023
atlas.filepath = "//material-atlas.png"
# Blender keeps a second path with the packed image and remembers the
# author's home directory in the default Shading workspace.
for entry in atlas.packed_files:
    entry.filepath = "/" * 1023
    entry.filepath = atlas.filepath
for screen in bpy.data.screens:
    for area in screen.areas:
        for space in area.spaces:
            if space.type == "FILE_BROWSER" and space.params:
                space.params.directory = b"/" * 767
                space.params.directory = b"//"

material = bpy.data.materials.new("Baked ink / paper / hardware")
material.use_nodes = True
nodes = material.node_tree.nodes
nodes.clear()
tex = nodes.new("ShaderNodeTexImage")
tex.image = atlas
tex.interpolation = "Closest"
emit = nodes.new("ShaderNodeEmission")
output = nodes.new("ShaderNodeOutputMaterial")
material.node_tree.links.new(tex.outputs["Color"], emit.inputs["Color"])
material.node_tree.links.new(emit.outputs[0], output.inputs["Surface"])

def xyz(p):
    return (p[0], -p[2], p[1])

class Mesh:
    def __init__(self):
        self.vertices, self.faces, self.tiles, self.tints = [], [], [], []
        self.uvs = {}

    def face(self, points, tile=2, tint=(1, 1, 1), uvs=None):
        if uvs is not None:
            self.uvs[len(self.faces)] = uvs
        start = len(self.vertices)
        self.vertices.extend(points)
        self.faces.append(tuple(range(start, start + len(points))))
        self.tiles.append(tile)
        self.tints.append(tint)

    def receiver(self, quad, tile, tint, columns, rows):
        # Subdivide only the light-receiving side. UVs continue across the
        # grid so the wood grain stays at its original scale.
        a, b, _, d = map(Vector, quad)
        for i in range(columns):
            for j in range(rows):
                uv = [(x/columns,y/rows) for x,y in
                      [(i,j),(i+1,j),(i+1,j+1),(i,j+1)]]
                self.face([tuple(a+(b-a)*x+(d-a)*y) for x,y in uv], tile, tint, uv)

    def box(self, size, p, tile=2, rot=(0, 0, 0), tint=(1, 1, 1), bevel=0,
            top_grid=(1,1), front_grid=(1,1)):
        # Short chamfer rings keep triangulation predictable.
        sx, sy, sz = (s / 2 for s in size)
        b = min(bevel, sx * .6, sy * .6, sz * .6)
        rings = []
        from mathutils import Euler
        matrix = Euler(rot, "XYZ").to_matrix()
        for y, inset in [(-sy, b), (-sy+b, 0), (sy-b, 0), (sy, b)] if b else [(-sy, 0), (sy, 0)]:
            ring = [(-sx+inset, y, -sz+inset), (sx-inset, y, -sz+inset),
                    (sx-inset, y, sz-inset), (-sx+inset, y, sz-inset)]
            rings.append([tuple(matrix @ Vector(v) + Vector(p)) for v in ring])
        self.face(list(reversed(rings[0])), tile, tint)
        if top_grid == (1,1):
            self.face(rings[-1], tile, tint)
        else:
            self.receiver(rings[-1], tile, tint, *top_grid)
        for a, z in zip(rings, rings[1:]):
            for i in range(4):
                quad = [a[i], a[(i+1)%4], z[(i+1)%4], z[i]]
                if i == 2 and front_grid != (1,1):
                    self.receiver(quad, tile, tint, *front_grid)
                else:
                    self.face(quad, tile, tint)

    def rod(self, a, b, radius=.025, tile=2, sides=6, end_radius=None, tint=(1, 1, 1)):
        a, b = Vector(a), Vector(b)
        direction = (b-a).normalized()
        tangent = direction.cross(Vector((0, 1, 0)))
        if tangent.length < .01:
            tangent = direction.cross(Vector((1, 0, 0)))
        tangent.normalize()
        bitangent = direction.cross(tangent).normalized()
        top = radius if end_radius is None else end_radius
        rings = [[tuple(c + (tangent*math.cos(i*2*math.pi/sides) + bitangent*math.sin(i*2*math.pi/sides))*r)
                  for i in range(sides)] for c, r in [(a, radius), (b, top)]]
        self.face(rings[0], tile, tint)
        self.face(list(reversed(rings[1])), tile, tint)
        for i in range(sides):
            self.face([rings[0][i], rings[1][i], rings[1][(i+1)%sides], rings[0][(i+1)%sides]], tile, tint)

    def wire(self, points, tile=8, radius=.018):
        for a, b in zip(points, points[1:]):
            self.rod(a, b, radius, tile, 5)

    def ring(self, center, radius, width, tile=7, plane="xz", segments=24):
        # Flat, double-sided metal band: much cheaper than many tiny cylinders.
        def point(angle, r):
            a, c = math.cos(angle)*r, math.sin(angle)*r
            offset = (a,0,c) if plane=="xz" else ((a,c,0) if plane=="xy" else (0,a,c))
            return tuple(Vector(center)+Vector(offset))
        for i in range(segments):
            a,c = i*math.tau/segments,(i+1)*math.tau/segments
            points=[point(a,radius-width/2),point(a,radius+width/2),
                    point(c,radius+width/2),point(c,radius-width/2)]
            self.face(points,tile)
            self.face(list(reversed(points)),tile)

    def finish(self, name, parent=None):
        data = bpy.data.meshes.new(name)
        # The authored contours run clockwise. Keep their explicit winding:
        # recalculating normals on disconnected UV islands can flip individual
        # floor tiles and cast black rectangles across the baked shadows.
        data.from_pydata([xyz(v) for v in self.vertices], [], [tuple(reversed(f)) for f in self.faces])
        data.update()
        uv = data.uv_layers.new(name="Atlas")
        colors = data.color_attributes.new(name="BakedLight", type="FLOAT_COLOR", domain="CORNER")
        data.color_attributes.active_color = colors
        for polygon, tile, tint in zip(data.polygons, self.tiles, self.tints):
            custom_uv = self.uvs.get(polygon.index)
            # Tiny bevels and wires cannot use a whole 128px patch. Doing so
            # samples mip levels where adjacent materials bleed into the trim.
            small = not custom_uv and any(
                (data.vertices[a].co-data.vertices[b].co).length < .10
                for a,b in polygon.edge_keys)
            for j, li in enumerate(polygon.loop_indices):
                # Insets keep nearest filtering out of adjacent material patches.
                corners = [(0, 0), (1, 0), (1, 1), (0, 1)]
                if custom_uv:
                    u, v = custom_uv[-1-j]
                elif len(polygon.vertices) == 4:
                    u, v = corners[j]
                else:
                    u, v = (.5 + .47*math.cos(j*2*math.pi/len(polygon.vertices)),
                            .5 + .47*math.sin(j*2*math.pi/len(polygon.vertices)))
                if small or (tile == 8 and name == "room-shell"):
                    u, v = .5+(u-.5)/16, .5+(v-.5)/16
                if tile == 14:
                    v = ((62 if custom_uv else 0) + v*(60 if custom_uv else 56)) / 120
                if tile == 5:
                    v = ((64 if custom_uv else 0) + v*56) / 120
                uv.data[li].uv = ((tile % 4 * 128 + 4 + u*120)/512, (tile // 4 * 128 + 4 + v*120)/512)
                colors.data[li].color = (*tint, 1)
        obj = bpy.data.objects.new(name, data)
        bpy.context.collection.objects.link(obj)
        obj.data.materials.append(material)
        obj.parent = parent
        return obj

def bake_lighting():
    """Bake in the assembled room, after placement and normal correction.

    Local occlusion uses a fixed hemisphere, with a longer shadow from the
    high key. Only vertex colours ship. No lights or shadow maps at runtime.
    """
    bpy.context.view_layer.update()
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    points, faces = [], []
    for obj in meshes:
        start = len(points)
        points.extend(obj.matrix_world @ v.co for v in obj.data.vertices)
        faces.extend([start+i for i in face.vertices] for face in obj.data.polygons)
    scene = BVHTree.FromPolygons(points, faces)
    # Fibonacci sphere, shared by nearby vertices to avoid speckle.
    rays = []
    for i in range(32):
        z = (i+.5)/16-1
        r, a = math.sqrt(1-z*z), i*2.39996323
        rays.append(Vector((r*math.cos(a),r*math.sin(a),z)))
    keys = [Vector(xyz((x,1,.38))).normalized() for x in (-.65,-.48,-.31)]
    lamp = Vector(xyz((-1.78,1.33,-1.73)))
    monitor = Vector(xyz((1.92,2.05,-1.12)))
    window = Vector(xyz((.15,3.5,-3.19)))
    # The lancet is at the back of the cutaway. Project its light forward
    # across the boards, with a break in the middle for the mullion.
    moon_dir = Vector(xyz((.51,1,-1))).normalized()
    for obj in meshes:
        mesh = obj.data
        colors = mesh.color_attributes["BakedLight"].data
        for face in mesh.polygons:
            normal = (obj.matrix_world.to_3x3() @ face.normal).normalized()
            center = obj.matrix_world @ face.center
            probes = [ray for ray in rays if normal.dot(ray) > .08]
            facing = max(0, normal.dot(keys[1]))
            for li in face.loop_indices:
                c = colors[li]
                # Keep rays just off the surface and inside the edge.
                p = obj.matrix_world @ mesh.vertices[mesh.loops[li].vertex_index].co
                p = p.lerp(center, .035) + normal*.008
                blocked = 0
                for ray in probes:
                    distance = scene.ray_cast(p, ray, .63)[3]
                    if distance is not None:
                        blocked += (1-distance/.63)**2
                ao = max(.17, 1-1.36*blocked/max(1,len(probes)))
                direct = sum(scene.ray_cast(p, key, 4)[3] is None for key in keys)/3 if facing else 0
                # The runtime rig isn't in Blender's BVH. Ground the two
                # stands, pedalboard, amp and bench independently.
                if p.z < .05 and p.y < -1.9:
                    for x,depth,w,d in [(-.44,2.88,.33,.34),(.15,2.72,.33,.34),
                                        (.38,3.28,.72,.41),(1.60,2.9,.51,.37),(.9,2.68,.61,.27)]:
                        ao *= 1-.94*math.exp(-((p.x-x)/w)**2-((p.y+depth)/d)**2)

                key = (.29+.12*max(0,normal.z)+facing*(.07+.44*direct))*ao
                # Local light pools. Fade the lamp above its shade, letting
                # furniture interrupt the amber light on the wall and table.
                to_lamp = lamp-p
                warm = math.exp(-.48*to_lamp.length_squared) * ao
                if warm > .01:
                    blocked_lamp = scene.ray_cast(p,to_lamp.normalized(),max(.01,to_lamp.length-.25))[0]
                    warm *= (.39 if blocked_lamp else 1) * (1-.62*min(1,max(0,p.z-1.45)))
                cool = math.exp(-.87*(p-monitor).length_squared)*(.24+.76*ao)
                rim = math.exp(-.22*(p-window).length_squared)*ao
                moon = 0
                if p.z < 2.85 and p.y > -3.65:
                    # Local Blender y points toward the window, opposite the
                    # depth axis of the exported mesh.
                    w = abs(p.x - .51*p.y - .6)
                    beam = math.exp(-((w-.64)/.52)**2)
                    if beam > .012 and normal.dot(moon_dir) > 0:
                        clear = scene.ray_cast(p,moon_dir,min(4.3,(3.05-p.y)/moon_dir.y))[0] is None
                        moon = beam * ao * normal.dot(moon_dir) * (1 if clear else .14)
                light = (key*.94 + warm*1.76 + rim*.12 + moon*.23,
                         key*.98 + warm*.74 + cool*.41 + rim*.28 + moon*.46,
                         key*1.16 + warm*.15 + cool*.94 + rim*.78 + moon*.96)
                # Retain the phosphor, lamps and copper edge catches.
                uv = mesh.uv_layers.active.data[li].uv
                tile = int(uv.x*4) + 4*int(uv.y*4)
                if tile in (12,13) or (tile == 5 and uv.y*4 > 1.5):
                    light = (.95,1,1)
                elif tile == 7:
                    light = tuple(value+.065 for value in light)
                c.color = tuple(round(63*min(1, light[k]*c.color[k]))/63 for k in range(3)) + (1,)

def shell():
    b = Mesh()
    # Heavy cutaway slab; low front edges keep the room open to inspection.
    b.box((9.7, .38, 7.5), (0, -.23, 0), 8, bevel=.06)
    for i in range(19):
        x = -4.5+i*.5
        for j in range(3):
            b.box((.485, .035, 2.39), (x, -.02, -2.45+j*2.45), 1,
                  tint=(.83+(i%4)*.035, .89+(j%3)*.025, 1), top_grid=(2,8) if j==2 else (1,7))
    b.box((9.5, 5.35, .23), (0, 2.62, -3.55), 0, tint=(.63, .69, .79), front_grid=(18,10))
    # Asymmetric stepped left wall, no tall right wall masking the desk.
    b.box((.23, 4.2, 3.6), (-4.65, 2.04, -1.82), 0, tint=(.63, .65, .73))
    b.box((.23, 1.05, 3.6), (-4.65, .47, 1.78), 0, tint=(.7, .7, .74))
    b.box((.23, .53, 7.1), (4.65, .22, 0), 2)
    for y in [.18, .45, 4.95]:
        b.box((9.4, .065, .1), (0, y, -3.38), 2)
    for x in [-4.35, -3.75, 3.5, 4.35]:
        b.box((.08, 4.6, .12), (x, 2.65, -3.37), 2)
    # Tall original lancet window, irregular tracery and static city silhouette.
    arch = [(-1.06, 1.48), (-1.06, 3.25), (-.92, 3.76), (-.59, 4.3), (.22, 5.02),
            (.94, 4.15), (1.26, 3.57), (1.37, 3.11), (1.37, 1.48)]
    b.face([(x, y, -3.405) for x, y in arch], 6, (.49, .58, .85))
    # A large eclipse above the city gives the room a focal point. Geometry,
    # not a skybox, shader, licensed illustration, or animated background.
    b.rod((.19,3.83,-3.39),(.19,3.83,-3.375),.62,12,40)
    b.rod((.36,3.96,-3.37),(.36,3.96,-3.355),.51,5,40)
    for a, c in zip(arch, arch[1:]+arch[:1]):
        b.rod((a[0],a[1],-3.27),(c[0],c[1],-3.27), .075, 7, 5)
    b.box((2.7,.13,.46),(.16,1.44,-3.2),11)
    for x, h, width in [(-.88,.64,.3),(-.53,1.03,.27),(-.18,.8,.35),(.2,1.54,.3),(.58,1.14,.25),(.91,.71,.37)]:
        b.box((width,h,.035),(x,1.57+h/2,-3.37),8)
        for yy in range(int(h/.18)-1):
            b.box((.025,.04,.01),(x+.05,1.7+yy*.18,-3.34),13,tint=(.62,.78,.8))
    b.rod((.2,1.5,-3.22),(.2,4.88,-3.22),.025,2)
    for points in [[(-1,2.8,-3.22),(-.5,3.05,-3.22),(.2,4.1,-3.22)],
                   [(1.3,2.8,-3.22),(.8,3.2,-3.22),(.2,4.1,-3.22)]]:
        b.wire(points,7,.027)
    # Overhead cable trunks and hand-set clips: static, not animated noise.
    for offset in [0,.065,.13]:
        points=[(-4.55,4.65-offset,-3.13),(-2.2,4.55-offset,-3.13),(-1.25,4.67-offset,-3.13),
                (-.9,5.12-offset,-3.13),(1.45,5.12-offset,-3.13),(2.05,4.68-offset,-3.13),(4.1,4.68-offset,-3.13),(4.1,1.0,-3.13)]
        b.wire(points,8,.022)
    for x in [-3.7,-2.2,2.6,3.7]:
        b.box((.09,.33,.055),(x,4.62,-3.08),7)
    # Uneven cathedral ribs with inset cyan conductors; silhouette, not UI.
    for x,top in [(-4.25,4.65),(-1.35,4.5),(1.65,4.7),(4.22,4.8)]:
        b.box((.14,top-.5,.22),(x,(top+.5)/2,-3.17),2)
        b.box((.035,top-1.0,.025),(x,(top+.8)/2,-3.04),13,tint=(.28,.43,.54))
        b.wire([(x,.56,-3.14),(x,.56,-2.94),(x*.95,1.01,-2.94)],7,.04)
        b.rod((x,top,-3.17),(x-.13,top+.29,-3.17),.07,7,4,end_radius=0)
    # Threadbare, stepped rug rather than a glowing circular platform.
    b.box((3.6,.025,2.9),(-.35,.02,.9),4,top_grid=(16,13))
    for x in [-2.07,1.37]:
        b.box((.07,.008,2.8),(x,.039,.9),9)
    for z in [-.46,2.26]:
        b.box((3.5,.008,.08),(-.35,.041,z),7)
    # Circuit-sigil rug: equal geometry, purely fictional ornament. The ring
    # is broken into clear facets, avoiding a luminous video-game portal.
    b.ring((-.35,.052,.9),1.18,.018,7,segments=16)
    for x,z in [(-1.3,.9),(-.35,0),(-.35,1.8),(.6,.9)]:
        b.box((.08,.008,.08),(x,.055,z),13,rot=(0,math.pi/4,0))
    for side in [-1,1]:
        b.wire([(-.35+side*1.05,.055,.9),(-.35,.055,.05),
                (-.35-side*1.05,.055,.9),(-.35,.055,1.75)],7,.009)
    # Low reading seat and loose folded cloth.
    b.box((1.65,.27,1.52),(-2.75,.18,.3),1,bevel=.035)
    b.box((1.55,.23,1.4),(-2.75,.44,.3),4,bevel=.09,tint=(.84,.83,.92))
    b.box((1.6,.65,.22),(-2.75,.64,-.32),4,rot=(-.13,0,0),bevel=.06)
    b.box((.75,.11,1.1),(-2.5,.6,.5),9,rot=(0,.1,0),bevel=.03)
    # Original cut-paper eclipse diagram, not franchise art or personal data.
    b.box((.98,1.45,.06),(3.5,3.55,-3.35),1)
    b.box((.85,1.3,.02),(3.5,3.55,-3.3),3)
    b.rod((3.5,3.74,-3.28),(3.5,3.74,-3.26),.26,8,12)
    b.rod((3.61,3.81,-3.24),(3.61,3.81,-3.22),.22,3,12)
    for i in range(3):
        b.box((.58-i*.09,.015,.01),(3.5,3.14+i*.09,-3.27),2)
    # Slanted, cable-bound crescent instrument above the left wall. Angular
    # fantasy hardware, original shape and not a franchise weapon or logo.
    b.wire([(-4.48,.28,-1.45),(-4.45,1.2,-1.75),(-4.42,2.15,-2.04),
            (-4.39,2.7,-2.22)],7,.045)
    for i in range(5):
        b.rod((-4.45,1.15+i*.08,-1.73-i*.025),(-4.45,1.17+i*.08,-1.73-i*.025),.065,8,6)
    for side in [-1,1]:
        points=[(-4.4,2.63,-2.2),(-4.37,3.25,-2.3),
                (-4.15,3.63,-2.22),(-4.01,3.52,-2.16),(-4.21,3.13,-2.17)]
        if side==-1:
            points=[(x,y, -4.4-z) for x,y,z in points]
        b.face(points,11)
        b.face(list(reversed(points)),11)
    # Suspended cables visibly support the small mechanical familiar.
    fx,fy,fz=LAYOUT["familiar"]["position"]
    for x in [fx-.3,fx+.3]:
        b.wire([(x,4.95,-3.08),(x,4.68,fz),(fx,fy+.19,fz)],8,.01)
    return b.finish("room-shell")

def familiar():
    """Original suspended mechanical bat; decorative, not an eighth destination."""
    b=Mesh()
    b.box((.3,.37,.3),(0,0,0),11,bevel=.05)
    b.box((.26,.14,.035),(0,.06,.17),8,bevel=.015)
    for side in [-1,1]:
        b.rod((side*.11,.16,0),(side*.19,.43,-.02),.07,7,4,end_radius=.003)
        b.box((.065,.035,.02),(side*.07,.07,.194),13,rot=(0,0,side*.16))
        wing=[(side*.14,.07,0),(side*.47,.42,-.015),(side*1.05,.38,-.08),
              (side*.77,.06,.08),(side*.62,-.12,.1),(side*.49,.02,.1),
              (side*.31,-.13,.08),(side*.18,-.08,.02)]
        b.face(wing,14)
        b.face(list(reversed(wing)),14)
        b.wire([wing[0],wing[1],wing[2]],7,.015)
        b.wire([wing[1],wing[4]],7,.01)
        b.wire([wing[1],wing[6]],7,.01)
        b.rod((side*.08,-.17,0),(side*.13,-.29,.04),.025,2,5)
    # Empty parent preserves the head/body pivot through mesh quantization.
    parent=bpy.data.objects.new("room-familiar",None)
    bpy.context.collection.objects.link(parent)
    parent.location=xyz(LAYOUT["familiar"]["position"])
    b.finish("familiar-body",parent)

def plate(b, center, width, height, tile, tint=(1,1,1)):
    # Flat ink, foil and inset slots use just the visible face of a rectangle.
    x,y,z=center
    w,h=width/2,height/2
    b.face([(x-w,y-h,z),(x-w,y+h,z),(x+w,y+h,z),(x+w,y-h,z)],tile,tint)

def book(b, x, y, z, width, height, tile, lean):
    # x is the left edge of the footprint, including the lean. Pivot the
    # entire binding on a lower corner so the gilt also follows the spine.
    first=len(b.vertices)
    cloth=(.58,.34,.35) if tile==9 else (.66,.69,.67)
    b.box((width,height,.41),(0,height/2,0),tile,tint=cloth)
    w=width/2-.013
    b.face([(-w,height+.003,-.19),(w,height+.003,-.19),
            (w,height+.003,.18),(-w,height+.003,.18)],3,(.82,.78,.65))
    if tile in (1,8,9,14):
        for level in [.057,height-.065]:
            plate(b,(0,level,.21),width*.83,.016,7,(.84,.7,.5))
    if width > .13:
        plate(b,(0,height*.68,.21),width*.78,.091,3 if tile!=3 else 1)
        plate(b,(0,height*.69,.215),width*.46,.015,1 if tile!=3 else 3)
    else:
        plate(b,(0,height*.69,.21),width*.53,.026,11)
    s,c=math.sin(lean),math.cos(lean)
    dx=x+width*c/2+max(0,height*s)
    dy=y+width*abs(s)/2
    for i in range(first,len(b.vertices)):
        u,v,d=b.vertices[i]
        b.vertices[i]=(dx+u*c-v*s,dy+u*s+v*c,z+d)
    return x + width*c + height*abs(s)

def book_stack(b,x,y,width,tiles):
    for i,tile in enumerate(tiles):
        w=width-.036*i
        h=.125 if i%2 else .097
        cx=x+.012*(i%3)
        b.box((w,h,.4),(cx,y+h/2,.04),tile,tint=(.65,.59,.57))
        plate(b,(cx,y+h/2,.244),w-.036,h-.036,3,(.79,.71,.6))
        y+=h

def shelf(b, m):
    # Uneven stepped silhouette; two interlocked shelves instead of one box.
    for x, h in [(-1.13,3.8),(.39,3.8),(1.05,3.42)]:
        b.box((.12,h,.69),(x,h/2,0),1)
        b.box((.035,h,.03),(x-.035,h/2,.365),7,tint=(.75,.7,.63))
    b.box((2.2,3.4,.07),(-.03,1.74,-.34),1,tint=(.59,.64,.69))
    for y in [.16,.94,1.75,2.57,3.42]:
        b.box((2.33,.12,.73),(-.04,y,0),1)
        b.box((2.33,.026,.028),(-.04,y+.048,.38),7)
    # Three upward metal tips; angular fantasy details, no recognizable relic.
    for x, h in [(-1.13,4.05),(.39,4.05),(1.05,3.55)]:
        b.rod((x,h-.3,0),(x,h,0),.08,2,4,end_radius=0)
    # Leave real gaps at the uprights. Each cluster has its own rhythm of
    # spine widths, cloth colours and heights. The rust folio pulls out.
    for y,x,stop,volumes in [
        (.22,-1.04,.33,[(.17,.58,1,0),(.12,.56,1,0),(.16,.6,10,0),(.14,.48,3,0),(.13,.51,8,.18)]),
        (.22,.47,.99,[(.13,.54,8,0),(.17,.59,14,0),(.16,.55,14,0)]),
        (1,-.5,.33,[(.13,.54,10,-.21),(.16,.62,10,0),(.16,.62,8,0),(.14,.59,9,0)]),
        (1,.47,.99,[(.15,.47,3,0),(.14,.51,9,0),(.12,.55,1,.09)]),
        (1.81,-1.04,.33,[(.13,.51,8,-.19),(.13,.56,3,0),(.14,.62,1,0),(.11,.6,1,0),
                        (.12,.49,14,0),(.19,.66,9,0),(.13,.51,10,0),(.14,.54,10,0)]),
        (2.63,-1.04,.33,[(.17,.64,10,0),(.17,.64,10,0),(.17,.64,8,0),(.12,.54,3,0),
                        (.12,.49,14,.29),(.17,.62,1,-.19),(.13,.55,9,0)]),
        (2.63,.47,.99,[(.19,.48,8,-.28),(.15,.59,3,0)]),
    ]:
        for i,(w,h,tile,lean) in enumerate(volumes):
            pull=y==1.81 and i==5
            z=.108 if pull else [.047,.035,.022,.056][i%4]
            x=book(m if pull else b,x,y,z,w,h,tile,lean)+.009
        assert x-.009 <= stop
    book_stack(b,.075,.22,.47,[8,11,9])
    book_stack(b,-.785,1,.495,[1,10,8,9])
    book_stack(b,.716,1.81,.48,[8,9,8,10])
    book_stack(b,.768,3.48,.605,[14,9,1])
    # Original two-horn bookend: a small angular relic, not a franchise mask.
    b.box((.33,.28,.22),(-.64,3.66,0),11,rot=(0,-.12,0),bevel=.06)
    for side in [-1,1]:
        b.rod((-.64+side*.12,3.76,0),(-.64+side*.24,4.05,-.02),.06,7,4,end_radius=.012)
        b.box((.055,.018,.012),(-.64+side*.08,3.69,.12),8,rot=(0,0,side*.15))
    # Reading table and an open book: narrative anchor beside the shelf.
    b.box((1.16,.09,.9),(.48,.69,1.07),1,top_grid=(5,4))
    for x in [.03,.93]:
        b.box((.09,.65,.7),(x,.34,1.07),2)
    for side in [-1,1]:
        b.box((.43,.045,.57),(.48+side*.2,.79,1.07),3,rot=(0,0,side*.12))
        for j in range(5):
            b.box((.26,.008,.012),(.48+side*.21,.825, .88+j*.085),11)
    b.box((.025,.012,.66),(.5,.835,1.1),9)
    # Articulated warm desk lamp, faceted shade and ceramic switch.
    b.rod((1.04,.75,.75),(1.04,.8,.75),.16,2,10)
    b.wire([(1.04,.8,.75),(1.08,1.23,.75),(.8,1.52,.75),(.65,1.47,.75)],7,.025)
    b.rod((.65,1.5,.75),(.65,1.29,.75),.08,12,8,end_radius=.24)
    b.rod((.65,1.285,.75),(.65,1.275,.75),.21,15,8)

def picture_tube(b, center, width, height, depth):
    """Moulded lip, recessed gasket and convex glass with one continuous UV."""
    x, y, z = center
    rim = []
    for corner in range(4):
        a = corner*math.pi/2
        sx = 1 if corner in (0,3) else -1
        sy = 1 if corner < 2 else -1
        for step in range(5):
            angle = a + step*math.pi/8
            rim.append((.86*sx+.14*math.cos(angle),.8*sy+.2*math.sin(angle)))
        rim.append([(0,1),(-1,0),(0,-1),(1,0)][corner])

    def point(u,v,scale,d):
        return (x+width*u*scale/2, y+height*v*scale/2, z+depth*d)

    # Scale and height of successive contours. The crown stays just behind
    # the existing switch-on strokes throughout the screen response.
    outer = [point(u,v,1.12,0) for u,v in rim]
    for scale, relief, tile, tint in [
        (1.10,.7,2,(.78,.81,.93)), (1.045,.7,8,(1,1,1)),
        (1,.31,2,(.64,.78,.88)), (.84,.52,5,(1,1,1)),
        (.6,.77,5,(1,1,1)), (.3,.95,5,(1,1,1)), (0,1,5,(1,1,1))
    ]:
        inner = [point(u,v,scale,relief) for u,v in rim]
        for i in range(len(rim)):
            j = (i+1)%len(rim)
            quad = [outer[i],inner[i],inner[j],outer[j]]
            if not scale:
                quad.pop(2)
            uv = [(.5+(px-x)/width,.5+(py-y)/height) for px,py,_ in quad]
            b.face(quad,tile,tint,uv if tile == 5 else None)
        outer = inner

def computer(b,m):
    b.box((2.92,.16,1.45),(0,1.14,0),1,bevel=.035,top_grid=(10,5))
    b.box((2.9,.03,.07),(0,1.21,.7),11)
    for x in [-1.3,1.3]:
        b.box((.13,1.12,1.26),(x,.55,0),2)
    b.rod((-1.3,.18,-.57),(1.3,.94,-.57),.035,2)
    b.rod((-1.3,.94,-.57),(1.3,.18,-.57),.035,2)
    # Heavy CRT: stepped depth and an angled neck; no black flat rectangle TV.
    ivory=(.98,.86,.69)
    b.box((1.38,1.08,.83),(-.3,1.98,-.22),11,tint=ivory,bevel=.11)
    b.box((1.52,1.16,.16),(-.3,1.98,.23),11,tint=ivory,bevel=.045)
    picture_tube(b,(-.3,2.035,.309),1.1,.74,.046)
    # Air slots run down the exposed right cheek and across the vented lid.
    for i in range(8):
        b.box((.012,.26,.029),(.391,2.11,-.46+i*.059),2)
        b.box((.62,.01,.026),(-.29,2.521,-.49+i*.063),2)
    b.box((.81,.075,.63),(-.3,1.258,-.13),11,tint=ivory,bevel=.02)
    b.rod((-.3,1.294,-.13),(-.3,1.34,-.13),.28,2,12,end_radius=.24)
    b.box((.5,.17,.39),(-.3,1.415,-.13),11,tint=ivory,bevel=.035)
    b.box((.65,.075,.015),(-.45,1.51,.313),2)
    for i in range(4):
        b.box((.111,.04,.027),(-.68+i*.155,1.51,.328),11,bevel=.007)
    b.rod((.29,1.51,.309),(.29,1.51,.336),.054,2,12)
    b.rod((.29,1.51,.334),(.29,1.51,.35),.038,11,12)
    b.box((.034,.027,.012),(.17,1.515,.314),13)
    # Quiet pixel cursor is an interaction, never fake live analytics.
    m.box((.09,.025,.01),(-.72,2.27,.363),13)
    for i,w in enumerate([.59,.35,.67,.45]):
        m.box((w,.014,.01),(-.73+w/2,2.17-i*.075,.365),13,tint=(.75,.9,.85))
    # Folded steel case behind a yellowed ABS fascia. The dark recesses
    # separate the optical tray, empty bay and narrower floppy drive.
    b.box((.55,.054,.87),(1.02,1.247,-.105),8)
    b.box((.64,1.32,1.01),(1.02,1.93,-.12),11,bevel=.026,tint=(.72,.72,.78))
    b.box((.65,1.31,.115),(1.02,1.93,.43),11,bevel=.032,tint=ivory)
    for j in range(6):
        y=1.47+j*.047
        for z in [-.29,-.04]:
            b.face([(1.344,y,z-.104),(1.344,y,z+.104),
                    (1.344,y+.018,z+.104),(1.344,y+.018,z-.104)],2)
    for y in [1.35,2.5]:
        for z in [-.545,.315]:
            b.rod((1.34,y,z),(1.35,y,z),.017,2,6)
    plate(b,(1.02,2.336,.492),.541,.335,2)
    for y in [2.26,2.415]:
        b.box((.508,.14,.019),(1.02,y,.502),11,tint=ivory)
    plate(b,(1.02,2.428,.515),.442,.058,2)
    plate(b,(1.02,2.428,.518),.417,.036,11)
    b.box((.065,.023,.016),(1.2,2.371,.517),2)
    plate(b,(.837,2.371,.515),.033,.013,10)
    b.box((.404,.11,.023),(1.02,2.083,.496),11,tint=(.69,.63,.61))
    plate(b,(1.02,2.093,.512),.34,.026,8)
    b.box((.048,.024,.026),(1.169,2.055,.515),11)
    # Recessed ink-blue switch surround, a single power lamp and a bank of vents.
    b.box((.576,.174,.025),(1.02,1.882,.491),2,bevel=.015)
    b.rod((1.188,1.884,.503),(1.188,1.884,.517),.068,8,12)
    b.rod((1.188,1.884,.517),(1.188,1.884,.535),.051,11,12)
    plate(b,(.827,1.88,.509),.058,.024,13)
    for j in range(6):
        plate(b,(1.02,1.422+j*.05,.493),.414,.017,2)
    # Two-tone keyboard, a separate navigation cluster and one long space bar.
    b.box((1.43,.12,.43),(-.37,1.28,.46),11,tint=ivory,bevel=.025)
    b.box((1.32,.01,.33),(-.37,1.34,.46),2)
    for row in range(4):
        for i in range(13):
            if row==3 and 2<=i<=7:
                continue
            x=-.976+i*.099+(.035 if i>=10 else 0)
            b.box((.086,.027,.063),(x,1.358,.342+row*.079),11 if i in (0,9) or row==3 else 3)
    b.box((.58,.027,.063),(-.53,1.358,.579),3)
    b.box((.16,.09,.25),(.55,1.266,.5),11,tint=ivory,bevel=.035)
    b.box((.012,.008,.089),(.55,1.31,.45),2)
    # Both peripheral cords come out of the devices and disappear around
    # the right side of the monitor. Power hangs behind the desk to the brick.
    b.wire([(.55,1.263,.383),(.573,1.235,.28),(.635,1.236,.136),
            (.638,1.236,-.36),(.68,1.25,-.66),(.94,1.484,-.631)],11,.012)
    b.wire([(.101,1.29,.25),(.117,1.239,.19),(.31,1.238,.13),
            (.515,1.236,-.185),(.496,1.239,-.61),(.72,1.284,-.717),(.88,1.53,-.62)],8,.013)
    b.wire([(1.12,2.33,-.61),(1.12,2.24,-.756),(1.08,1.2,-.8),
            (.92,.4,-.75),(.7,.18,-.35),(.7,.12,-.14)],8,.02)
    # Squat stool, power brick and a three-spine manual stack.
    b.rod((-.35,.59,1.0),(-.35,.67,1.0),.42,4,12,tint=(.6,.61,.56))
    b.rod((-.35,.08,1.0),(-.35,.59,1.0),.065,2)
    for i in range(3):
        a=i*math.pi*2/3
        b.rod((-.35,.16,1),(-.35+math.cos(a)*.4,.034,1+math.sin(a)*.4),.035,2)
    for i in range(3):
        b.box((.335,.07,.53),(-1.237,1.255+i*.07,-.2),[3,9,14][i],rot=(0,i*.055,0))
    b.box((.33,.16,.45),(.7,.08,-.1),8)

def television(b,m):
    # A squat broadcast shrine: ribbed charcoal cabinet, amber speaker and
    # forked antenna. Recognizable hardware, not a borrowed anime prop.
    for x in [-.47,.47]:
        b.box((.12,.49,.68),(x,.25,0),2,rot=(0,0,-x*.14))
    b.box((1.28,.1,.88),(0,.51,0),1,bevel=.025)
    b.box((1.13,.99,.75),(0,1.05,-.02),2,bevel=.075)
    b.box((1.23,.99,.14),(0,1.05,.39),14,bevel=.04)
    picture_tube(b,(-.105,1.14,.459),.81,.625,.053)
    for x in [-.6,.6]:
        b.box((.035,.82,.03),(x,1.09,.48),7)
        b.rod((x,1.48,.35),(x*.88,1.71,.3),.045,7,4,end_radius=.005)
    for y in [.85,1.12,1.35]:
        b.rod((.48,y,.455),(.48,y,.48),.089,8,12)
        b.rod((.48,y,.48),(.48,y,.524),.07,7,12)
        b.rod((.48,y,.524),(.48,y,.538),.066,11,12,end_radius=.056)
        b.box((.014,.072,.012),(.48,y,.54),8,rot=(0,0,.3))
    for i in range(9):
        b.box((.048,.11,.015),(-.44+i*.085,.69,.48),7)
    b.rod((0,1.61,-.2),(0,1.66,-.2),.13,2,8)
    for side in [-1,1]:
        b.rod((0,1.66,-.2),(side*.43,1.98,-.28),.014,11,5)
    b.wire([(.4,.64,-.4),(.55,.2,-.48),(.3,.06,-.55),(-.6,.05,-.52)],8)
    # A brief phosphor wake-up, no provider image or fabricated live program.
    m.box((.66,.019,.012),(-.105,1.14,.52),13)
    for i,w in enumerate([.32,.48,.22]):
        m.box((w,.012,.012),(-.105,1.27-i*.055,.52),10)
    m.box((.027,.027,.013),(.48,.69,.54),13)

def music_player(b,m):
    # Portable translucent-blue deck on a narrow steel stand. Headphones form
    # its silhouette; buttons physically depress on selection.
    b.box((.68,.09,.6),(0,.08,0),2,bevel=.03)
    b.box((.13,.72,.18),(0,.43,-.1),2)
    b.box((.76,.07,.66),(0,.81,0),1,bevel=.02)
    b.box((.65,.42,.48),(0,1.055,0),6,bevel=.04)
    b.box((.56,.29,.02),(0,1.07,.25),5,bevel=.015)
    # Tape window, two visible reels, and the thin bridge between them.
    for x in [-.15,.15]:
        b.rod((x,1.08,.27),(x,1.08,.28),.086,11,10)
        b.rod((x,1.08,.284),(x,1.08,.29),.035,8,6)
    b.box((.3,.022,.01),(0,1.14,.285),7)
    for i in range(4):
        m.box((.09,.045,.14),(-.19+i*.126,1.29,.08),12 if i==0 else 11,bevel=.01)
    b.box((.41,.012,.018),(0,.91,.27),13)
    # Padded, polygonal headband wrapped around the player, not a UI halo.
    band=[(-.37,1.14,-.13),(-.41,1.42,-.13),(-.28,1.62,-.13),(0,1.7,-.13),
          (.28,1.62,-.13),(.41,1.42,-.13),(.37,1.14,-.13)]
    b.wire(band,2,.039)
    for side in [-1,1]:
        b.box((.13,.3,.23),(side*.39,1.16,-.1),8,rot=(0,0,side*.13),bevel=.035)
        b.box((.025,.23,.17),(side*.465,1.16,-.1),7)
    b.wire([(.39,1.02,-.1),(.46,.71,.22),(.25,.64,.29),(.1,.85,.28),(.29,.94,.25)],8,.012)

def record_crate(b,m):
    # Low flight-case console with a working platter and a real open crate.
    b.box((1.43,.18,1.06),(0,.18,0),2,bevel=.025)
    for x in [-.63,.63]:
        for z in [-.43,.43]:
            b.box((.09,.21,.09),(x,.1,z),8)
            b.box((.075,.2,.075),(x,.2,z),7)
    b.box((.91,.4,.86),(-.24,.48,.03),1)
    b.box((.94,.07,.89),(-.24,.715,.03),11,bevel=.02)
    b.rod((-.28,.76,.05),(-.28,.79,.05),.365,2,24)
    m.rod((-.28,.795,.05),(-.28,.81,.05),.35,8,24)
    for radius in [.19,.24,.29,.325]:
        m.ring((-.28,.814,.05),radius,.003,2,segments=24)
    m.rod((-.28,.816,.05),(-.28,.822,.05),.105,9,16)
    # Off-centre label stripe makes the short platter turn visible.
    m.box((.014,.007,.063),(-.24,.828,.02),3)
    b.rod((-.28,.823,.05),(-.28,.86,.05),.012,11,6)
    b.rod((.09,.75,-.27),(.09,.86,-.27),.045,2,8)
    b.wire([(.09,.86,-.27),(.09,.88,.05),(-.04,.87,.2)],7,.013)
    b.box((.045,.04,.09),(-.04,.85,.2),8)
    b.box((.045,.024,.07),(-.62,.765,.38),12)
    # Upright sleeves, staggered so they read as a collection, not five cubes.
    for x in [.26,.7]:
        for y in [.32,.54,.75]:
            b.box((.045,.11,.88),(x,y,0),1)
    for z in [-.43,.43]:
        for y in [.32,.54,.75]:
            b.box((.49,.11,.045),(.48,y,z),1)
    for i in range(7):
        b.box((.37,.64,.045),(.48,.7,-.32+i*.1),[14,9,3,10,6,11,4][i],rot=(.05+i*.018,0,0))
    # Original eclipse sleeve artwork in coarse geometry, no album art.
    b.rod((.48,.85,.343),(.48,.85,.352),.115,7,10)
    b.rod((.52,.88,.356),(.52,.88,.36),.09,4,10)

def treadmill(b,m):
    # Rubber belt wrapping around the rear roller. The seams are pressed into
    # the belt rather than raised bars across the running surface.
    b.box((1.32,.18,1.81),(0,.16,-.07),2,bevel=.04)
    b.rod((-.49,.173,.873),(.49,.173,.873),.094,8,12)
    b.box((.935,.033,1.499),(0,.258,.133),8)
    for i in range(11):
        z=-.488+i*.125
        b.face([(-.449,.277,z),(.449,.277,z),(.449,.277,z+.013),(-.449,.277,z+.013)],
               2,(.49,.49,.49))
    b.box((1.025,.198,.41),(0,.336,-.76),2,bevel=.052)
    for i in range(7):
        plate(b,(-.162+i*.054,.35,-.55),.025,.064,8)
    for side in [-1,1]:
        for z in [-.76,.77]:
            b.box((.16,.085,.24),(side*.52,.0425,z),8,bevel=.018)
        x=side*.567
        b.box((.178,.08,1.91),(x,.282,0),11,tint=(.47,.49,.56),bevel=.017)
        b.box((.105,.014,1.218),(x,.322,.12),2)
        b.box((.196,.172,.21),(x,.243,.868),8,bevel=.02)
        b.rod((side*.66,.202,.873),(side*.674,.202,.873),.036,11,8)
        b.box((.101,.01,.042),(x,.33,.839),7)
        # Braced uprights, a coaxial fastener at each shoulder, then the
        # handrail and foam grip on one continuous axis.
        b.box((.193,.181,.274),(x,.381,-.701),2,bevel=.023)
        b.rod((x,.419,-.71),(side*.5,1.441,-.55),.068,11,8,.054,(.46,.52,.56))
        b.box((.144,.151,.17),(side*.513,1.221,-.583),2,bevel=.021)
        b.rod((side*.58,1.222,-.58),(side*.598,1.222,-.58),.042,11,8)
        shoulder=Vector((side*.513,1.221,-.547))
        end=Vector((x,1.105,.332))
        b.rod(shoulder,end,.039,2,8)
        b.rod(shoulder.lerp(end,.446),end,.054,8,8)
        b.rod(shoulder.lerp(end,.41),shoulder.lerp(end,.447),.055,11,8)
        b.rod(end,shoulder.lerp(end,1.032),.055,2,8,.043)
    # The angled screen, bezel, keys and switch-on strokes all share the
    # same local coordinates. This keeps the phosphor above the glass.
    rot=(-.41,0,0)
    def console(x,y,z):
        s,c=math.sin(rot[0]),math.cos(rot[0])
        return (x,1.447+c*y-s*z,-.586+s*y+c*z)
    b.box((1.134,.316,.386),console(0,0,0),2,rot=rot,bevel=.047)
    b.box((.613,.211,.023),console(-.133,.009,.201),8,rot=rot,bevel=.007)
    b.box((.543,.162,.012),console(-.133,.009,.216),5,rot=rot)
    for x in [.27,.392]:
        b.box((.081,.045,.029),console(x,.056,.2),11,rot=rot)
    b.box((.17,.079,.041),console(.328,-.052,.208),9,rot=rot,tint=(1,.42,.42),bevel=.012)
    for i in range(4):
        h=.03+i*.023
        m.box((.063,h,.008),console(-.288+i*.104,h/2-.043,.228),13,rot=rot)
    b.wire([console(.328,-.081,.226),(.317,1.376,-.291),(.275,1.117,-.244),(.22,1.085,-.22)],9,.01)
    b.box((.052,.077,.03),(.22,1.072,-.22),9)

def globe(b,m):
    # A faceted library globe held in a brass armillary stand. Land patches are
    # original decorative cartography, never Travel pins or live geographic data.
    # Turned walnut foot, inset fillet, tapered stem and bearings.
    bronze=(.62,.52,.37)
    b.rod((0,.044,0),(0,.128,0),.34,1,12,end_radius=.34)
    b.rod((0,.128,0),(0,.156,0),.338,7,12,end_radius=.325,tint=bronze)
    b.rod((0,.156,0),(0,.246,0),.325,1,12,end_radius=.156)
    b.rod((0,.246,0),(0,.703,0),.105,7,10,end_radius=.053,tint=bronze)
    b.rod((0,.7,0),(0,.79,0),.056,7,10,end_radius=.13)
    h=1.32
    b.rod((0,.79,0),(0,.92,0),.035,7,8)
    b.rod((0,1.72,0),(0,1.89,0),.028,7,8)
    b.rod((0,1.877,0),(0,1.916,0),.04,7,8,end_radius=.021)
    # A cast meridian and an equator with narrow polished edges. Turn the
    # meridian slightly towards the viewer to keep its curve in silhouette.
    def band(r,width,depth,vertical):
        def cross_section(angle):
            result=[]
            for dr,d in [(-width,-depth),(-width,depth),(width,depth),(width,-depth)]:
                u,v=(r+dr)*math.cos(angle),(r+dr)*math.sin(angle)
                if vertical:
                    result.append((u*.96+d*.28,h+v,d*.96-u*.28))
                else:
                    result.append((u,h+d,-v))
            return result
        for i in range(28):
            start=cross_section(i*math.tau/28)
            end=cross_section((i+1)*math.tau/28)
            for j,tint in enumerate([bronze,(1,.93,.77),(.78,.65,.48),bronze]):
                b.face([start[j-1],end[j-1],end[j],start[j]],7,tint)
    band(.529,.021,.011,True)
    band(.49,.029,.011,False)
    radius=.421
    def point(lat,lon,r=radius):
        return (math.cos(lat)*math.sin(lon)*r,h+math.sin(lat)*r,math.cos(lat)*math.cos(lon)*r)
    rows, columns = 16, 32
    for row in range(rows):
        lo=-math.pi/2+row*math.pi/rows
        hi=lo+math.pi/rows
        for col in range(columns):
            left=col*math.tau/columns-math.pi
            right=left+math.tau/columns
            a,b1,c,d=point(lo,left),point(hi,left),point(hi,right),point(lo,right)
            # Share the printed gores across face boundaries. Keep the seam
            # at the back of the globe and never interpolate across it.
            u0,u1=col/columns,(col+1)/columns
            v0,v1=row/rows,(row+1)/rows
            if row!=rows-1:
                m.face([a,b1,c],14,uvs=[(u0,v0),(u0,v1),(u1,v1)])
            if row!=0:
                m.face([c,d,a],14,uvs=[(u1,v1),(u1,v0),(u0,v0)])

BUILDERS={"watch":television,"read":shelf,"listen":music_player,"collect":record_crate,
          "play":computer,"move":treadmill,"travel":globe}

shell()
familiar()
for ident, layout in LAYOUT["props"].items():
    parent = bpy.data.objects.new("OBJ__"+ident,None)
    bpy.context.collection.objects.link(parent)
    parent.location=xyz(layout["position"])
    parent.rotation_euler.z=layout["rotation"]
    parent.scale=(layout["scale"],)*3
    b,m=Mesh(),Mesh()
    BUILDERS[ident](b,m)
    b.finish("body__"+ident,parent)
    # Motion is authored about the physical part, not the room floor. Moving
    # the globe or platter must not orbit the whole prop around an arbitrary origin.
    pivot=Vector(layout.get("motionPivot",[0,0,0]))
    m.vertices=[tuple(Vector(v)-pivot) for v in m.vertices]
    # Keep an empty pivot parent: Meshopt may recenter/scale the child mesh
    # during quantization, which must not move the animation's rotation origin.
    motion=bpy.data.objects.new("motion__"+ident,None)
    bpy.context.collection.objects.link(motion)
    motion.parent=parent
    motion.location=xyz(pivot)
    m.finish("surface__"+ident,motion)

bake_lighting()
bpy.context.scene.world.color=(.03,.035,.05)
bpy.context.preferences.filepaths.save_version = 0
bpy.ops.wm.save_as_mainfile(filepath=str(OUT/"room.blend"),compress=True)
bpy.ops.export_scene.gltf(filepath=str(OUT/"room-source.glb"),export_format="GLB",
    export_yup=True,export_animations=False,export_cameras=False,export_lights=False,
    export_vertex_color="ACTIVE",export_all_vertex_colors=True,
    export_image_format="AUTO",export_materials="EXPORT",export_extras=False)
sha=lambda p:hashlib.sha256(p.read_bytes()).hexdigest()
provenance={"authoringTool":"Blender","version":"5.2.3 LTS","originalArtwork":True,
    "generatorSha256":sha(Path(__file__)),"layoutSha256":sha(ROOT/"scripts/room/gothic-layout.json"),
    "sourceSha256":sha(OUT/"room-source.glb"),"editableSha256":sha(OUT/"room.blend"),
    "atlasSha256":sha(OUT/"material-atlas.png")}
(OUT/"provenance.json").write_text(json.dumps(provenance,indent=2)+"\n")
print("ROOM_AUTHORING_COMPLETE",json.dumps(provenance))

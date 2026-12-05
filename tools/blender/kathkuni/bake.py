"""Bakes the textures for the medium and distant houses from the detailed (LOD0) house itself.

Each panel is a straight-on picture of part of LOD0, lit evenly from every side, so it holds
colour plus soft shading in crevices, with no sun direction baked in. The parts are recorded
while LOD0 is being built, so textures show the very same stones, slates and carvings.
All pictures are packed into one atlas: one material, so one draw call per distant house.

V03: a second atlas, the same layout, holds material weights (red timber, green carved wood, blue stone,
alpha slate). The app uses it to repaint the distant houses with the same shared textures, presets and snow
as the detailed house, so the look does not jump when the version switches.
"""
import math
import os
from dataclasses import dataclass

import bpy
import numpy as np
from mathutils import Matrix, Vector

from .export import MATERIALS, _linear
from .geometry import PALETTE, Builder
from .house import House

# the same order as House.build(), so the random stones come out identical
SECTIONS = ('plinth', 'kath_kuni_walls', 'lower_openings', 'upper_storey', 'gallery', 'roof', 'stair', 'details')
NAMES = ('front', 'right', 'back', 'left')
GUTTER = 4
SWATCH = 16
SAMPLES = 64


class TaggedBuilder(Builder):
    """Builds the usual merged mesh and also remembers which part each polygon belongs to."""

    def __init__(self):
        super().__init__()
        self.section = None
        self.sections = {}

    def poly(self, material, points, faces):
        verts, out = self.sections.setdefault(self.section, {}).setdefault(material, ([], []))
        base = len(verts)
        verts.extend(tuple(round(c, 5) for c in p) for p in points)
        out.extend(tuple(base + i for i in f) for f in faces)
        super().poly(material, points, faces)


def tagged_house(params):
    """LOD0 built section by section. Fails if it differs in any way from the normal LOD0 build."""
    from .registry import building  # every house type (V03b)
    house = building(params, 0)
    builder = TaggedBuilder()
    house.g = builder
    for section in (SECTIONS if isinstance(house, House) else house.SECTIONS):
        builder.section = section
        getattr(house, section)()
    reference, _ = building(params, 0).build()
    if builder.parts != reference.parts:
        raise RuntimeError('tagged build differs from LOD0: SECTIONS no longer matches House.build()')
    return house, builder


@dataclass
class Panel:
    name: str
    sections: tuple
    origin: tuple
    across: tuple
    up: tuple
    out: tuple
    u0: float
    u1: float
    v0: float
    v1: float
    front: float          # how far in front of the plane geometry is included
    behind: float         # and how far behind it
    cutout: bool = False  # keep see-through areas (railings, arches)
    skip: tuple = ()      # materials left out of this picture

    def project(self, point):
        rel = Vector(point) - Vector(self.origin)
        return rel.dot(Vector(self.across)), rel.dot(Vector(self.up))


def house_panels(house):
    p = house.p
    hw, hd = house.hw, house.hd
    panels = []

    def wall_set(prefix, sections, half_w, half_d, v0, v1, front, behind, names=NAMES, cutout=False):
        faces = dict(zip(NAMES, house.faces(half_w, half_d)))
        for name in names:
            (sx, sy), (ax, ay), (nx, ny), length = faces[name]
            panels.append(Panel(f'{prefix}_{name}', sections, (sx, sy, 0), (ax, ay, 0), (0, 0, 1), (nx, ny, 0),
                                0, length, v0, v1, front, behind, cutout))

    wall_set('lower', ('kath_kuni_walls', 'lower_openings'), hw, hd, p.plinth, house.floor, 0.3, 0.25)
    wall_set('plinth', ('plinth',), hw + p.plinth_projection, hd + p.plinth_projection, 0, p.plinth, 0.1, 0.3)
    wall_set('upper', ('upper_storey',), hw - 0.04, hd - 0.04, house.floor, house.eave, 0.3, 0.12)
    wall_set('gallery', ('gallery',), hw + p.gallery_reach, hd + p.gallery_reach, house.floor - 0.45, house.eave + 0.08,
             0.3, 0.3, names=p.gallery_sides, cutout=True)
    panels.append(Panel('gable', ('roof',), (-(hw - 0.04), 0, 0), (0, -1, 0), (0, 0, 1), (-1, 0, 0),
                        -hd, hd, house.eave - 0.02, house.z_ridge - 0.1, 0.05, 0.1))
    c, s = math.cos(math.radians(p.pitch)), math.sin(math.radians(p.pitch))
    half_x = hw + p.gallery_reach + p.roof_gable_overhang + 0.02
    eave_y = hd + p.gallery_reach + p.roof_eave_overhang
    roof = Panel('roof', ('roof',), (0, -house.break_y, house.z_break), (1, 0, 0), (0, c, s), (0, -s, c),
                 -half_x, half_x, 0, 0, 1.2, 0.25, skip=('snow',))
    roof.v0 = roof.project((0, -(eave_y + 0.3), house.eave + 0.005))[1]
    roof.v1 = roof.project((0, 0, house.z_ridge))[1] + 0.02
    panels.append(roof)
    return panels


# weight passes: which material each pixel shows, as pure emission colours (no shading)
WEIGHT_A = {'timber': (1, 0, 0, 1), 'carved': (0, 1, 0, 1), 'stone': (0, 0, 1, 1)}
WEIGHT_B = {'slate': (1, 0, 0, 1)}
WEIGHT_KEYS = ('timber', 'carved', 'stone', 'slate')


def _render(builder, panel, ppm, width, height, glow_pass, path, weights=None):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.engine = 'CYCLES'
    scene.cycles.device = 'CPU'
    scene.cycles.seed = 0
    scene.cycles.samples = 8 if glow_pass or weights is not None else SAMPLES
    scene.cycles.use_denoising = False
    scene.cycles.use_adaptive_sampling = False
    scene.render.film_transparent = True
    scene.render.dither_intensity = 0
    scene.render.resolution_x, scene.render.resolution_y = width, height
    scene.render.image_settings.file_format = 'PNG'
    scene.render.image_settings.color_mode = 'RGBA'
    scene.view_settings.view_transform = 'Standard'  # keep the true material colours

    world = bpy.data.worlds.new('even light')
    scene.world = world
    world.use_nodes = True
    background = world.node_tree.nodes['Background']
    background.inputs['Color'].default_value = (1, 1, 1, 1)
    background.inputs['Strength'].default_value = 0.0 if glow_pass or weights is not None else 1.0

    materials = {}
    for section in panel.sections:
        for key, (verts, faces) in sorted(builder.sections[section].items()):
            if key in panel.skip:
                continue
            if key not in materials:
                material = bpy.data.materials.new(key)
                material.use_nodes = True
                nodes = material.node_tree.nodes
                nodes.clear()
                colour = _linear(MATERIALS[key][1])
                if weights is not None:
                    shader = nodes.new('ShaderNodeEmission')
                    shader.inputs['Color'].default_value = weights.get(key, (0, 0, 0, 1))
                elif glow_pass:
                    shader = nodes.new('ShaderNodeEmission')
                    shader.inputs['Color'].default_value = colour if key == 'glow' else (0, 0, 0, 1)
                else:
                    shader = nodes.new('ShaderNodeBsdfDiffuse')  # under even white light this returns its own colour
                    shader.inputs['Color'].default_value = colour
                output = nodes.new('ShaderNodeOutputMaterial')
                material.node_tree.links.new(shader.outputs[0], output.inputs['Surface'])
                materials[key] = material
            mesh = bpy.data.meshes.new(f'{section}_{key}')
            mesh.from_pydata(verts, [], faces)
            mesh.materials.append(materials[key])
            scene.collection.objects.link(bpy.data.objects.new(mesh.name, mesh))

    camera = bpy.data.objects.new('camera', bpy.data.cameras.new('camera'))
    scene.collection.objects.link(camera)
    scene.camera = camera
    camera.data.type = 'ORTHO'
    camera.data.sensor_fit = 'HORIZONTAL'
    camera.data.ortho_scale = width / ppm
    across, up, out = Vector(panel.across), Vector(panel.up), Vector(panel.out)
    centre = Vector(panel.origin) + across * ((panel.u0 + panel.u1) / 2) + up * ((panel.v0 + panel.v1) / 2)
    distance = 10.0
    rotation = Matrix((across, up, out)).transposed().to_4x4()
    camera.matrix_world = Matrix.Translation(centre + out * distance) @ rotation
    camera.data.clip_start = distance - panel.front
    camera.data.clip_end = distance + panel.behind
    scene.render.filepath = path
    bpy.ops.render.render(write_still=True)

    image = bpy.data.images.load(path)
    pixels = np.empty(width * height * 4, dtype=np.float32)
    image.pixels.foreach_get(pixels)
    return pixels.reshape(height, width, 4)


def _dilate(image, steps=6):
    """Spread colour into see-through pixels so smaller mip levels do not get dark fringes."""
    rgb = image[..., :3].copy()
    known = image[..., 3] > 0.02
    for _ in range(steps):
        for axis, shift in ((0, 1), (0, -1), (1, 1), (1, -1)):
            near_known = np.roll(known, shift, axis)
            near_rgb = np.roll(rgb, shift, axis)
            edge = [slice(None), slice(None)]
            edge[axis] = 0 if shift == 1 else -1
            near_known[tuple(edge)] = False  # no wrapping round the picture
            fill = ~known & near_known
            rgb[fill] = near_rgb[fill]
            known = known | fill
    out = image.copy()
    out[..., :3] = rgb
    return out


def _pack(sizes, width, height, reserved):
    x, y, shelf, places = GUTTER, reserved, 0, {}
    for name, (w, h) in sorted(sizes.items(), key=lambda item: (-item[1][1], -item[1][0], item[0])):
        if w + 2 * GUTTER > width:
            return None
        if x + w + GUTTER > width:
            y, x, shelf = y + shelf, GUTTER, 0
        if y + h + 2 * GUTTER > height:
            return None
        places[name] = (x, y + GUTTER, w, h)
        x += w + 2 * GUTTER
        shelf = max(shelf, h + 2 * GUTTER)
    return places


class Atlas:
    def __init__(self, panels, size, used=()):
        self.size = size
        reserved = SWATCH + 3 * GUTTER
        for ppm in range(128, 16, -1):
            sizes = {p.name: (math.ceil((p.u1 - p.u0) * ppm), math.ceil((p.v1 - p.v0) * ppm)) for p in panels}
            places = _pack(sizes, size, size, reserved)
            if places:
                break
        else:
            raise RuntimeError('panels do not fit in the atlas')
        self.ppm, self.places = ppm, places
        self.panels = {p.name: p for p in panels}
        # hay (V03b) gets a swatch only where a building uses it, so the other atlases stay as they were
        keys = [k for k in MATERIALS if k not in ('hay', 'produce') or k in used]
        if 'produce' in used:  # one swatch per palette colour for the farm produce
            keys += [f'produce:{name}' for name in PALETTE]
        self.swatches = {key: (GUTTER + i * (SWATCH + 2 * GUTTER), GUTTER) for i, key in enumerate(keys)}

    def uv(self, name, point):
        panel = self.panels[name]
        x, y, w, h = self.places[name]
        u, v = panel.project(point)
        px = x + w / 2 + (u - (panel.u0 + panel.u1) / 2) * self.ppm
        py = y + h / 2 + (v - (panel.v0 + panel.v1) / 2) * self.ppm
        return (px / self.size, py / self.size)

    def swatch_uv(self, key):
        x, y = self.swatches[key]
        return ((x + SWATCH / 2) / self.size, (y + SWATCH / 2) / self.size)


def _save(pixels, path):
    height, width = pixels.shape[:2]
    image = bpy.data.images.new(os.path.basename(path), width, height, alpha=True)
    image.pixels.foreach_set(np.ascontiguousarray(pixels, dtype=np.float32).ravel())
    image.filepath_raw = path
    image.file_format = 'PNG'
    image.save()
    bpy.data.images.remove(image)


def bake_atlas(house, builder, folder, size=1024):
    """Writes atlas_colour.png, atlas_glow.png and atlas_weights.png. Returns (atlas, colour path, glow path)."""
    os.makedirs(folder, exist_ok=True)
    if isinstance(house, House):
        panels = house_panels(house)
    else:
        from .lod_types import panels as type_panels  # V03b types
        panels = type_panels(house)
    atlas = Atlas(panels, size, used=set(builder.parts))
    colour = np.zeros((size, size, 4), dtype=np.float32)
    glow = np.zeros((size, size, 4), dtype=np.float32)
    glow[..., 3] = 1
    weights = np.zeros((size, size, 4), dtype=np.float32)
    scratch = os.path.join(folder, '_panel.png')
    for name, panel in atlas.panels.items():
        x, y, w, h = atlas.places[name]
        picture = _dilate(_render(builder, panel, atlas.ppm, w, h, False, scratch))
        if not panel.cutout:
            picture[..., 3] = 1
        a = _render(builder, panel, atlas.ppm, w, h, True, scratch, WEIGHT_A)
        b = _render(builder, panel, atlas.ppm, w, h, True, scratch, WEIGHT_B)
        mix = np.concatenate([a[..., :3], b[..., :1]], axis=2)
        # spread into see-through pixels like the colour picture, so mipmaps keep the right material
        cover = a[..., 3:4]
        spread = _dilate(np.concatenate([mix[..., :3], cover], axis=2))
        slate = _dilate(np.concatenate([np.repeat(mix[..., 3:4], 3, axis=2), cover], axis=2))
        mix = np.concatenate([spread[..., :3], slate[..., :1]], axis=2)
        light = _render(builder, panel, atlas.ppm, w, h, True, scratch)
        light[..., 3] = 1
        pad = ((GUTTER, GUTTER), (GUTTER, GUTTER), (0, 0))
        box = (slice(y - GUTTER, y + h + GUTTER), slice(x - GUTTER, x + w + GUTTER))
        colour[box] = np.pad(picture, pad, mode='edge')
        glow[box] = np.pad(light, pad, mode='edge')
        weights[box] = np.pad(mix, pad, mode='edge')
        print('baked', name, f'{w}x{h}')
    for key, (x, y) in atlas.swatches.items():
        hex_colour = PALETTE[key.split(':')[1]] if ':' in key else MATERIALS[key][1]
        rgb = [int(hex_colour[i:i + 2], 16) / 255 for i in (1, 3, 5)]
        box = (slice(y - GUTTER, y + SWATCH + GUTTER), slice(x - GUTTER, x + SWATCH + GUTTER))
        colour[box] = rgb + [1.0]
        glow[box] = (rgb if key == 'glow' else [0, 0, 0]) + [1.0]
        weights[box] = [1.0 if key == k else 0.0 for k in WEIGHT_KEYS]
    os.remove(scratch)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    colour_path = os.path.join(folder, 'atlas_colour.png')
    glow_path = os.path.join(folder, 'atlas_glow.png')
    _save(colour, colour_path)
    _save(glow, glow_path)  # full size: halving it blurred the window bars (it is mostly black, so the file stays small)
    _save(weights, os.path.join(folder, 'atlas_weights.png'))
    return atlas, colour_path, glow_path

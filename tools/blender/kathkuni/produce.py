"""Layout of the `produce` texture atlas (V03b kitchen garden, own work). Pure Python: no bpy, no numpy.

One 1024 px atlas holds the crop picture cards (alpha cut-outs), a cabbage head and a cabbage leaf, tilled bed soil
with seedlings, and a plain white cell. Every `produce` face samples it and multiplies by its vertex colour, so maize,
chillies, pumpkins and apples (vertex colour on the white cell) and the garden (pictures) share one material and one
draw call. kathkuni/produce_paint.py paints it inside Blender.

Pixel rectangles use Blender's image convention: origin at the bottom left, v upwards (the same as the UVs).
"""
SIZE = 1024
CELLS = {
    'mustard_a': (0, 768, 256, 256), 'mustard_b': (256, 768, 256, 256), 'mustard_flower': (512, 768, 256, 256),
    'radish_a': (768, 768, 256, 256), 'radish_b': (0, 512, 256, 256), 'garlic_a': (256, 512, 256, 256),
    'garlic_b': (512, 512, 256, 256), 'mustard_c': (768, 512, 256, 256),
    'soil': (0, 0, 512, 512), 'cabbage_head': (512, 256, 256, 256), 'cabbage_leaf': (768, 256, 256, 256),
    'white': (512, 0, 256, 256), 'spare': (768, 0, 256, 256),
}
CARDS = {'mustard': ('mustard_a', 'mustard_b', 'mustard_c'), 'radish': ('radish_a', 'radish_b'), 'garlic': ('garlic_a', 'garlic_b')}
SOIL_ROWS = 6  # ridges painted in the soil cell; the garden plants the same number of rows so they line up


def cell_uv(name, s, t, inset=3):
    """UV of the point (s, t) in 0..1 inside a cell, kept `inset` pixels away from its edges (no bleeding)."""
    x, y, w, h = CELLS[name]
    return (round((x + inset + (w - 2 * inset) * s) / SIZE, 6), round((y + inset + (h - 2 * inset) * t) / SIZE, 6))


WHITE_UV = cell_uv('white', 0.5, 0.5)

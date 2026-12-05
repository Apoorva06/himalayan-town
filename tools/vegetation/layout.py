"""Layout of the shared vegetation atlas (one 2048 px RGBA picture, 4 x 4 cells of 512 px), used by the painter
(atlas.py), the generator (archetypes.py) and, through catalogue.json, the app. Every picture is drawn with its
attachment point at the middle of the cell's top edge, growing downwards (cards map v = 0 to where they attach)."""
SIZE = 2048
GRID = 4
CELLS = [
    'deodar', 'fir', 'pine', 'cherry',
    'twig', 'willow', 'viburnum', 'cotoneaster',
    'rosehip', 'harsingar', 'sarcococca', 'fern',
    'grass', 'moss', 'leaves', 'petals',
]
INSET = 3 / SIZE  # keeps mipmaps from bleeding the neighbouring cell in


def cell_rect(name, flip=False):
    """(u0, v0, u1, v1) of a cell; 'name:L' / 'name:R' = its left or right half (two pictures sharing a cell)."""
    name, _, half = name.partition(':')
    i = CELLS.index(name)
    u0, v0 = (i % GRID) / GRID + INSET, (i // GRID) / GRID + INSET
    u1, v1 = u0 + 1 / GRID - 2 * INSET, v0 + 1 / GRID - 2 * INSET
    if half == 'L':
        u1 = (u0 + u1) / 2 - INSET
    elif half == 'R':
        u0 = (u0 + u1) / 2 + INSET
    return (u1, v0, u0, v1) if flip else (u0, v0, u1, v1)

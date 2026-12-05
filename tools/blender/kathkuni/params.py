"""All adjustable dimensions, in metres and degrees.

`type` picks the building module (V03b): house (the approved two-storey gallery house), cottage, farmhouse, granary,
tower. Each type starts from its own defaults (TYPE_DEFAULTS, taken from docs/references/houses/types.md); a variant in
buildings.json may override any value.
"""
from dataclasses import fields, dataclass

TYPES = ('house', 'cottage', 'farmhouse', 'granary', 'tower')
ROOF_COVERINGS = ('slate', 'shingle')
SIDES = ('front', 'right', 'back', 'left')


@dataclass(frozen=True)
class HouseParams:
    seed: int = 1
    type: str = 'house'
    width: float = 8.0
    depth: float = 5.0
    plinth: float = 0.7              # raised dry-stone base (0.5-0.9)
    plinth_projection: float = 0.18
    lower_height: float = 2.6
    upper_height: float = 2.4
    storeys: int = 2                 # tower: storeys in all, the top one timber with the gallery (3-4)
    stone_course: float = 0.34       # 0.30-0.50
    timber_course: float = 0.17      # 0.12-0.20
    corner_protrusion: float = 0.11  # beam ends past the corner (0.05-0.12)
    gallery_reach: float = 0.85
    gallery_sides: tuple = ('front', 'left', 'right')
    bay_width: float = 1.4
    roof_eave_overhang: float = 0.55
    roof_gable_overhang: float = 0.65
    roof_covering: str = 'slate'     # slate or shingle (wooden shingles)
    pitch: float = 40.0
    flare_pitch: float = 18.0
    stair_angle: float = 49.0
    stair_width: float = 1.15
    landing_depth: float = 0.75
    door_position: float = 0.34      # 0..1 along the front
    vary: bool = False               # seed-based small differences in size, pitch and placement (new types)
    farm: str = ''                   # farmhouse dressing: '' (plain), 'garden' (terrace beds) or 'harvest' (maize, chillies, pumpkins)
    animal_spot: bool = False        # farmhouse: keep a clear space beside the byre for a cow and goats (W11), anchor ANIMALS_01
    garden_slope: float = 0.0        # kitchen garden: 0 = raised beds as approved; > 0 = terraces stepping down a hill (0.2 = 20 %)
    slope_ready: str = ''            # note only (no effect on the model): which side should face downhill on a slope


TYPE_DEFAULTS = {
    'house': {},
    'cottage': dict(width=7.0, depth=4.6, plinth=0.5, lower_height=2.35, pitch=32.0, flare_pitch=16.0, gallery_sides=(),
                    roof_eave_overhang=0.6, roof_gable_overhang=0.5, door_position=0.4, stone_course=0.36),
    'farmhouse': dict(width=9.6, depth=5.6, plinth=0.35, lower_height=2.45, upper_height=2.4, gallery_sides=('front',),
                      gallery_reach=1.0, pitch=38.0, flare_pitch=17.0, roof_eave_overhang=0.5, roof_gable_overhang=0.55,
                      door_position=0.3, bay_width=1.45),
    'granary': dict(width=2.6, depth=2.2, plinth=0.85, plinth_projection=0.12, lower_height=2.1, gallery_sides=(),
                    pitch=32.0, flare_pitch=15.0, roof_eave_overhang=0.45, roof_gable_overhang=0.4, timber_course=0.19,
                    stone_course=0.2, corner_protrusion=0.12),
    'tower': dict(width=5.0, depth=5.0, plinth=1.1, plinth_projection=0.22, lower_height=2.4, upper_height=2.5, storeys=4,
                  gallery_sides=('front', 'right', 'back', 'left'), gallery_reach=0.9, pitch=45.0, flare_pitch=20.0,
                  roof_eave_overhang=0.5, roof_gable_overhang=0.55, bay_width=1.35, stone_course=0.42),
}


def from_dict(data):
    known = {f.name for f in fields(HouseParams)}
    unknown = set(data) - known
    if unknown:
        raise ValueError(f'unknown house parameters: {sorted(unknown)}')
    kind = data.get('type', 'house')
    if kind not in TYPES:
        raise ValueError(f'unknown house type {kind!r}: one of {TYPES}')
    data = dict(TYPE_DEFAULTS[kind], **data)
    if data.get('farm', '') not in ('', 'garden', 'harvest'):
        raise ValueError("farm must be '', 'garden' or 'harvest'")
    if data.get('roof_covering', 'slate') not in ROOF_COVERINGS:
        raise ValueError(f'roof_covering must be one of {ROOF_COVERINGS}')
    if 'gallery_sides' in data:
        sides = tuple(data['gallery_sides'])
        if any(s not in SIDES for s in sides) or len(set(sides)) != len(sides):
            raise ValueError(f'gallery_sides must be distinct names from {SIDES}')
        data = dict(data, gallery_sides=sides)
    return HouseParams(**data)

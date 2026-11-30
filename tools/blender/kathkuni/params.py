"""All adjustable dimensions, in metres and degrees."""
from dataclasses import dataclass, fields


@dataclass(frozen=True)
class HouseParams:
    seed: int = 1
    width: float = 8.0
    depth: float = 5.0
    plinth: float = 0.7              # raised dry-stone base (0.5-0.9)
    plinth_projection: float = 0.18
    lower_height: float = 2.6
    upper_height: float = 2.4
    stone_course: float = 0.34       # 0.30-0.50
    timber_course: float = 0.17      # 0.12-0.20
    corner_protrusion: float = 0.11  # beam ends past the corner (0.05-0.12)
    gallery_reach: float = 0.85
    gallery_sides: tuple = ('front', 'left', 'right')
    bay_width: float = 1.4
    roof_eave_overhang: float = 0.55
    roof_gable_overhang: float = 0.65
    pitch: float = 40.0
    flare_pitch: float = 18.0
    stair_angle: float = 49.0
    stair_width: float = 1.15
    landing_depth: float = 0.75
    door_position: float = 0.34      # 0..1 along the front


def from_dict(data):
    known = {f.name for f in fields(HouseParams)}
    unknown = set(data) - known
    if unknown:
        raise ValueError(f'unknown house parameters: {sorted(unknown)}')
    if 'gallery_sides' in data:
        data = dict(data, gallery_sides=tuple(data['gallery_sides']))
    return HouseParams(**data)

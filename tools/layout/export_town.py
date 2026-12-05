"""Export the approved master layout (docs/layout/final_layout.json) into the town's building list (V04).

    python tools/layout/export_town.py            # writes src/world/config/townBuildings.json
    python tools/layout/export_town.py --check    # exit 1 if the file is out of date

The town list is the single source the app reads (positions, rotation, house type or venue, look, snow override).
After the first export the user moves buildings with the placement tool (?town=new&edit=1), which saves back into the
same JSON. Running this script again would reset those edits, so it refuses to overwrite a file that has
"edited": true unless --force is given.
"""
import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / 'docs' / 'layout' / 'final_layout.json'
TARGET = ROOT / 'src' / 'world' / 'config' / 'townBuildings.json'
GROUND = ROOT / 'src' / 'world' / 'config' / 'townGround.json'

# Starting looks (the layout leaves them TBD; the user picks by walking the town). Neighbours alternate, the welcome
# cottage is the warm one, the high and exposed places get the winter cottage look and more snow.
LOOKS = {
    'welcome_host_cottage': ('warm-welcoming-house', None),
    'gallery_house_1': ('heritage-house', None),
    'gallery_house_2': ('warm-welcoming-house', None),
    'trail_cottage': ('winter-cottage', 'moderate'),
    'farmhouse': ('heritage-house', None),
    'granary_farm_1': ('heritage-house', None),
    'granary_farm_2': ('warm-welcoming-house', None),
    'granary_farm_3': ('winter-cottage', None),
    'granary_bonfire_1': ('winter-cottage', 'moderate'),
    'granary_bonfire_2': ('heritage-house', 'moderate'),
    'koti_banal_tower': ('heritage-house', 'moderate'),
}

# Layout types that are drawn by a venue adapter (the rest of the "venue" rows are greybox venues until built).
VENUES = {'chitthi_ghar', 'mountain_table', 'international_cafe', 'kashmiri_hall', 'temple', 'fortune_cabin'}

# Venues whose own approved design fixed their site after the master layout (5 Dec 2026): the House of Fortune
# (src/world/config/houseOfFortune.json: footprint 7.0 x 7.5 m, centre (-11.77, 24.95), front towards the naula).
VENUE_SITES = {'fortune_cabin': {'name': 'House of Fortune', 'x': -11.77, 'z': 24.95, 'rotationY': 87.9, 'footprint': {'w': 7.0, 'd': 7.5}}}

# Buildings approved after the master layout (not in final_layout.json). The temple (approved 4 Dec 2026, 4c87621):
# provisionally beside the stargazing terrace (29, -56), not on it, among the deodars at the top of the explorers' route,
# door turned towards the terrace (west). Its local footprint is x -10..11.75, z -9..12.44 (about 22 x 22 m, 13.9 m tall).
EXTRA = [
    {'id': 'temple', 'name': 'Pagoda temple', 'kind': 'venue', 'model': None, 'venue': 'temple', 'x': 46.5, 'z': -57.0,
     'rotationY': -90.0, 'footprint': {'w': 22.0, 'd': 22.0}, 'elevation': 8.0, 'look': None, 'snow': None},
]


def kind_of(b):
    if b['variant']:
        return 'house'
    if b['type'] == 'shop':
        return 'shop'
    if b['id'] == 'main_stage':
        return 'stage'
    return 'venue'


def export(layout):
    rows = []
    for b in layout['buildings']:
        kind = kind_of(b)
        look, snow = LOOKS.get(b['id'], (None, None))
        rows.append({
            'id': b['id'],
            'name': b['name'],
            'kind': kind,
            'model': b['variant'] if kind == 'house' else None,
            'venue': b['id'] if b['id'] in VENUES else None,
            'x': round(b['x'], 2),
            'z': round(b['z'], 2),
            'rotationY': round(b['rotation_y_deg'], 1),
            'footprint': {'w': b['footprint']['width'], 'd': b['footprint']['depth']},
            'elevation': b['elevation'],
            'look': look,
            'snow': snow,
        })
    for r in rows:
        r.update(VENUE_SITES.get(r['id'], {}))
    rows += [dict(e) for e in EXTRA]
    return {
        'comment': 'Town buildings (V04). Generated from docs/layout/final_layout.json by tools/layout/export_town.py, then '
                   'edited with the placement tool (?town=new&edit=1). x east, z south (m); rotationY in degrees (three.js, 0 = '
                   'front faces +z); look = a house look id (materials/houses.json) or null; snow = none/light/moderate/heavy or '
                   'null for the town-wide setting; elevation is kept for W01 (terrain heights) and not used yet.',
        'source': 'docs/layout/final_layout.json',
        'edited': False,
        'buildings': rows,
    }


def export_ground(layout):
    """Roads, the square, open areas and other non-building data the town draws (not edited by the placement tool)."""
    return {
        'comment': 'Generated from docs/layout/final_layout.json by tools/layout/export_town.py (do not edit by hand). '
                   'Points are [x, z] in metres.',
        'square': layout['square'],
        'forecourt': layout['forecourt'],
        'arrival': layout['arrival'],
        'areas': layout['areas'],
        'paths': layout['paths'],
        'carts': layout['carts'],
    }


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--check', action='store_true')
    ap.add_argument('--force', action='store_true')
    args = ap.parse_args()
    data = export(json.loads(SOURCE.read_text(encoding='utf-8')))
    text = json.dumps(data, indent=1, ensure_ascii=False) + '\n'
    if args.check:
        ok = TARGET.exists() and json.loads(TARGET.read_text(encoding='utf-8'))['buildings'] == data['buildings']
        print('up to date' if ok else 'out of date')
        return 0 if ok else 1
    if TARGET.exists() and json.loads(TARGET.read_text(encoding='utf-8')).get('edited') and not args.force:
        print('townBuildings.json has placement-tool edits; use --force to overwrite them', file=sys.stderr)
        return 1
    TARGET.write_text(text, encoding='utf-8', newline='\n')
    ground = export_ground(json.loads(SOURCE.read_text(encoding='utf-8')))
    GROUND.write_text(json.dumps(ground, ensure_ascii=False) + '\n', encoding='utf-8', newline='\n')
    print(f'wrote {TARGET.relative_to(ROOT)} ({len(data["buildings"])} buildings)')
    return 0


if __name__ == '__main__':
    sys.exit(main())

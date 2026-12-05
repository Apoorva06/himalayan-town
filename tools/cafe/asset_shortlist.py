"""Builds the International café asset shortlist gallery (docs/cafe/v5/shortlist/index.html) from the table below.

    python tools/cafe/asset_shortlist.py --thumbs <folder with ph_*.png, sf_*.jpg, acg_*.png>

Data was gathered on 2 Dec 2026 from the Poly Haven API (api.polyhaven.com), the Sketchfab search API (downloadable,
CC0/CC-BY only) and the ambientCG API. Nothing is downloaded into the app by this script: it only lays out the review page.
Triangle counts are the sources' own figures; "web" is the planned budget after simplifying and texture compression.
"""
import argparse
import html
import json
import os
import shutil

OUT = os.path.join(os.path.dirname(__file__), '..', '..', 'docs', 'cafe', 'v5', 'shortlist')

PH = 'Poly Haven'
SF = 'Sketchfab'
ACG = 'ambientCG'
OWN = 'Own work'
CC0 = 'CC0'
BY = 'CC-BY 4.0'

# (category, verdict, source, id, name, author, licence, triangles, source size, textures, web plan, notes)
A = [
    # 1 chairs and tables
    ('1 Chairs and tables', 'pick', SF, '8fadb3165a874c36993a39d4704c897d', 'No. 14 bentwood café chair', 'Alba Gonzalez', BY, 1680, '21.5 MB', '3 × 4K',
     '1.7k tris, 1K textures, one instanced draw for all 16', 'The archetypal European café chair, in dark wood. Light and airy, so the room does not fill with heavy brown blocks. Seat ~0.46 m.'),
    ('1 Chairs and tables', 'alt', SF, 'e76cb526238a493c90255ad4a900f83d', 'Bentwood chair', 'ValeGoG', BY, 7024, '0.4 MB', '1 × 512',
     '7k tris (simplify to ~3k)', 'Same type, lighter wood, smaller textures; a little less refined.'),
    ('1 Chairs and tables', 'pick', SF, 'e1c2457c404942c7ae3d0b15db5b10d3', 'Ladder-back café chair (balcony)', 'nandana.sethu.10', BY, 2360, '18.6 MB', '6 × 2K',
     '2.4k tris, 1K textures, instanced ×10', 'Sturdier farmhouse chair for the balcony, where the blankets drape over it.'),
    ('1 Chairs and tables', 'alt', SF, '7743206180e04383a44b2eda5cd754e7', 'Worn Windsor armchair', 'GAMICO', BY, 4004, '9.8 MB', '3 × 2K',
     '4k tris', 'Lots of character (worn paint), but heavier and busier.'),
    ('1 Chairs and tables', 'pick', SF, '6cd4d2509f2b4e4ea97d8f6a93c94c43', 'Round table, dark top, wooden legs', 'Nikoleta.Zhecheva', BY, 574, '77 MB', '9 × 4K',
     '574 tris, 1K textures, scaled to the 0.65 / 0.7 / 1.0 m tables', 'Simple, believable café table; very light geometry. Huge source textures are cut to 1K.'),
    ('1 Chairs and tables', 'pick', SF, '54102629bec34474aca394044e18a231', 'Weathered plank round table (balcony)', 'James.Moore', BY, 5472, '14.3 MB', '6 × 2K',
     '5.5k tris (simplify to ~2k), instanced ×5', 'Grey weathered planks: right for an outdoor deck in snow.'),
    ('1 Chairs and tables', 'alt', PH, 'round_wooden_table_02', 'Round wooden table 02', 'Ulan Cabanilla', CC0, 4254, '1.9 MB (1K)', '1K–4K',
     '4.3k tris', '0.80 × 0.75 m, CC0, but its cabinet base looks like a side table.'),
    ('1 Chairs and tables', 'no', PH, 'dining_chair_02', 'Dining chair 02', 'James Ray Cock', CC0, 22013, '0.9 MB (1K)', '1K–8K', '—', 'Tufted leather hotel chair: wrong mood, heavy.'),
    ('1 Chairs and tables', 'no', PH, 'painted_wooden_chair_01', 'Painted wooden chair 01', 'Kuutti Siitonen', CC0, 724, '0.5 MB (1K)', '1K–8K', '—', 'White Scandinavian kitchen chair: clashes with walnut.'),
    ('1 Chairs and tables', 'no', PH, 'gallinera_chair', 'Gallinera chair', 'Ulan Cabanilla', CC0, 11560, '2.4 MB (1K)', '1K–4K', '—', 'Heavy carved throne with storage.'),
    # 2 upholstered
    ('2 Armchairs and sofas', 'pick', PH, 'GreenChair_01', 'Green armchair', 'Kirill Sannikov', CC0, 4213, '0.6 MB (1K)', '1K–4K',
     '4.2k tris, 1K', 'Muted green upholstery: the green accent. 0.67 × 0.66 m, fits its 0.76 m fireside slot.'),
    ('2 Armchairs and sofas', 'pick', PH, 'ArmChair_01', 'Grey armchair', 'Kirill Sannikov', CC0, 5626, '0.8 MB (1K)', '1K–4K',
     '5.6k tris, 1K, scaled 0.9', 'Warm grey fabric, dark carved frame; pairs with the green one by the bukhari.'),
    ('2 Armchairs and sofas', 'optional', PH, 'Sofa_01', 'Grey sofa', 'Kirill Sannikov', CC0, 4101, '0.5 MB (1K)', '1K–4K',
     '4.1k tris', 'Lovely, but the approved layout has no sofa slot. Only if you want to swap the two armchairs for a sofa (that changes the seating plan).'),
    ('2 Armchairs and sofas', 'pick', PH, 'throw_pillows_01', 'Throw pillows (mesh)', 'Serhii Khromov', CC0, 6362, '1.2 MB (1K)', '1K–4K',
     '~1.5k tris after simplify, retextured', 'Good soft shapes. The orange chevron fabric is too loud: re-covered in our own Kullu-pattern wool (cream, sage, charcoal).'),
    ('2 Armchairs and sofas', 'no', PH, 'sofa_02', 'Sofa 02', 'Kirill Sannikov', CC0, 2728, '0.4 MB (1K)', '1K–4K', '—', 'Black tufted leather: too dark and too formal.'),
    # 3 piano
    ('3 Upright piano', 'pick', SF, 'ae0529d9da834820b8a9c30ec0b6228f', 'Cherry-wood upright piano', 'Glowbox 3D', BY, 3604, '1.7 MB', '2 × 1K',
     '3.6k tris, 1K, wood toned toward walnut', 'Elegant, warm wood, light. Fits the 1.55 × 0.65 m slot. The piano stays never-closable.'),
    ('3 Upright piano', 'alt', SF, '535d2c6465d243c4a17dd87650fa2c88', 'Vintage upright piano (with bench)', 'Zack_Hawley', BY, 10834, '17.3 MB', '15 × 2K',
     '10.8k tris, many textures to merge', 'More detailed, comes with a bench; heavier to optimise.'),
    ('3 Upright piano', 'no', SF, 'eb76131fcae44993a532ad1b99050deb', 'Upright piano (WIP)', 'catdevpete', BY, 13460, '0.9 MB', 'none', '—', 'Untextured work in progress.'),
    # 4 stove
    ('4 Wood stove (bukhari)', 'pick', SF, '060914f6c2f84a2094ddd20fb12efc96', 'Iron wood stove', 'Snomss', BY, 3020, '2.6 MB', '3 × 1K',
     '3k tris + our fire window, flame cards and ember glow', 'Plain black iron box on legs with a flue: closest to a Himachali bukhari. We add the visible fire.'),
    ('4 Wood stove (bukhari)', 'alt', SF, 'c98a16111c7d4ff68aecf1eb4ed4ea57', 'Vintage cast-iron stove', 'mata', BY, 15942, '5.2 MB', '3 × 2K',
     '16k tris (simplify to ~5k)', 'Ornate, has a fire window already; more European parlour than Himalayan.'),
    ('4 Wood stove (bukhari)', 'no', PH, 'barrel_stove', 'Barrel stove', 'MP', CC0, 11404, '2.2 MB (1K)', '1K–8K', '—', 'A rusty oil drum: reads as junk, not cosy.'),
    # 5 cups, teapots, kettles
    ('5 Cups, teapots, kettles', 'pick', SF, 'bc87e1579d544bbd9f7d132095e40e3d', 'Indian chai glass', 'bhagathgoud', BY, 56016, '3 MB', '1 × 1K',
     'simplify to ~600 tris, instanced', 'The cutting-chai glass of every Himalayan chai stall. The scan is dense; a glass simplifies well.'),
    ('5 Cups, teapots, kettles', 'pick', SF, '9b087673052446299e6decda222a42da', 'White enamel kettle with flowers', 'Amagitsune', BY, 1971, '7.3 MB', '3 × 2K',
     '2k tris, 1K', 'Exactly the floral enamel chai kettle of hill dhabas. For the counter and the bukhari top.'),
    ('5 Cups, teapots, kettles', 'pick', PH, 'tea_set_01', 'Porcelain tea set', 'James Ray Cock, Rico Cilliers, Jurita Burger', CC0, 40296, '2.3 MB (1K)', '1K–8K',
     'teapot + cups only, simplify to ~4k', 'The European half of the café: porcelain cups on the tables by the glass.'),
    ('5 Cups, teapots, kettles', 'pick', PH, 'brass_pot_01', 'Brass pot', 'Rico Cilliers', CC0, 3760, '1.5 MB (1K)', '1K–8K',
     '3.8k tris, 512 texture', 'Brass on the chai counter: warm metal accent.'),
    ('5 Cups, teapots, kettles', 'alt', SF, 'd9a67048ec164c569fb274bae2a6cda0', 'Floral cup and plate', 'dendromery', BY, 4370, '1.2 MB', '6 × 1K', '4.4k tris', 'Pretty, but similar to the CC0 tea set.'),
    ('5 Cups, teapots, kettles', 'alt', PH, 'pot_enamel_01', 'Enamel pot', 'Kuutti Siitonen', CC0, 11416, '1.7 MB (1K)', '1K–8K', '11k tris', 'Its flame pattern is a little loud.'),
    # 6 shelves and books
    ('6 Bookshelves and books', 'pick', OWN, 'own_shelves', 'Walnut wall shelving (made for the slot)', 'us (Blender)', 'own', 0, '—', 'shared walnut',
     '~1.5k tris', 'No download fits the 2.4 × 0.35 m slot (the Poly Haven bookcase is 0.58 m deep). Modelled to measure, with real books on it.'),
    ('6 Bookshelves and books', 'pick', SF, '9ecd80af3b7e4cd59efb4c141511a55b', 'Variety of books', 'Spookyghostboo', BY, 780, '2.6 MB', '3 × 2K',
     '780 tris, 1K', 'Varied real spines; arranged with gaps, leaning books and small stacks so it is not a wall of identical boxes.'),
    ('6 Bookshelves and books', 'alt', PH, 'book_encyclopedia_set_01', 'Encyclopedia set', 'John Malcolm', CC0, 67306, '3.3 MB (1K)', '1K–8K', 'simplify to ~5k', 'Too uniform on its own; good mixed in.'),
    ('6 Bookshelves and books', 'no', PH, 'wooden_bookshelf_worn', 'Worn wooden bookshelf', 'Ulan Cabanilla', CC0, 10106, '2.8 MB (1K)', '1K–4K', '—', '0.58 m deep: does not fit the 0.35 m slot.'),
    # 7 rugs and textiles
    ('7 Rugs, cushions, textiles', 'pick', OWN, 'own_rugs', 'Kullu / Tibetan-style rugs and cushion covers', 'us (drawn in Python)', 'own', 0, '—', '1K each',
     'flat rug mesh with fringe', 'Our own designs in cream, sage and charcoal with Kullu shawl bands: local, calm and ours. Wool feel from the textures below.'),
    ('7 Rugs, cushions, textiles', 'pick', ACG, 'Carpet016', 'Beige wool carpet', 'ambientCG', CC0, 0, '—', '1K', 'normal + roughness under our patterns', 'Hand-woven wool surface.'),
    ('7 Rugs, cushions, textiles', 'pick', ACG, 'Fabric031', 'Grey wool weave', 'ambientCG', CC0, 0, '—', '1K', 'blankets, upholstery', 'Warm neutral grey.'),
    ('7 Rugs, cushions, textiles', 'pick', ACG, 'Fabric019', 'White wool weave', 'ambientCG', CC0, 0, '—', '1K', 'shawls, cushions', 'Cream shawls on chairs.'),
    ('7 Rugs, cushions, textiles', 'no', SF, '0ce2fc1e54724cb79cbb08ab2182760a', 'Persian pictorial carpet', 'mfb64', BY, 2020, '3.4 MB', '1 × 2K', '—', 'Busy pictorial design from another culture.'),
    # 8 vegetation
    ('8 Snow vegetation', 'pick', PH, 'fir_sapling', 'Fir sapling (source for our tree cards)', 'Rob Tuytel, Rico Cilliers', CC0, 433021, '25 MB (1K)', '1K–8K',
     'rendered in Blender into cards: ~200 tris per tree', 'Far too heavy to use directly; we render it from several sides into one texture (an "impostor"), frost it with our snow shader, and replace the hand-drawn fir cards.'),
    ('8 Snow vegetation', 'pick', PH, 'tree_stump_01', 'Tree stump', 'Rob Tuytel', CC0, 41046, '3.9 MB (1K)', '1K–8K', 'simplify to ~3k', 'One or two by the stream path, snow on top.'),
    ('8 Snow vegetation', 'no', SF, 'ee334c4de129449fb34706d7b7665e0c', 'Fir tree set with snow', 'martin.s.stoller', BY, 3182, '0.2 MB', 'none', '—', 'Cartoon cones.'),
    ('8 Snow vegetation', 'no', SF, '54689d6890c24972b241386ee9c6d880', 'Snow pine trees pack', 'nerduke', BY, 23517, '0.9 MB', '1 × 256', '—', 'Stylised, dark, low detail.'),
    # 9 lights
    ('9 Pendants and lanterns', 'pick', SF, '4d5b4f8785bc43ad88cb7dbea94c0622', 'Brass dome pendant', 'Mostly Quads', BY, 4826, '5.7 MB', '4 × 2K',
     '4.8k tris (simplify ~2k), instanced ×7', 'Brass and opal glass: warm downlight over each table, not a blown-out white drum.'),
    ('9 Pendants and lanterns', 'alt', SF, 'ccd8c4fce32d4d548f43eb893eddc2c7', 'Amber stained-glass pendant', 'suzuart', BY, 2752, '9.3 MB', '4 × 2K', '2.8k tris', 'Very warm and distinctive; could be one or two over the bay.'),
    ('9 Pendants and lanterns', 'pick', PH, 'lantern_chandelier_01', 'Iron lantern chandelier', 'Kirill Sannikov', CC0, 5971, '1.5 MB (1K)', '1K–8K', '6k tris, one only', 'One over the middle table: the European touch.'),
    ('9 Pendants and lanterns', 'pick', PH, 'brass_diya_lantern', 'Brass diya lantern', 'Bhargav Kubal', CC0, 12742, '2 MB (1K)', '1K–8K',
     'simplify to ~3k, instanced', 'Indian brass lantern: on the tables and the balcony rail, with a small flame glow.'),
    ('9 Pendants and lanterns', 'pick', PH, 'wooden_lantern_01', 'Wooden lantern', 'James Ray Cock', CC0, 8321, '3.8 MB (1K)', '1K–8K', 'simplify ~3k, 512 textures', 'Door and bridge lanterns outside.'),
    ('9 Pendants and lanterns', 'alt', PH, 'vintage_oil_lamp', 'Vintage oil lamp', 'Monsta3D', CC0, 7208, '2.1 MB (1K)', '1K–4K', '7k tris', 'A counter-top accent.'),
    # 10 rocks and stream
    ('10 Rocks and stream side', 'pick', PH, 'rock_moss_set_01', 'Mossy rock set 01', 'Kless Gyzen', CC0, 63127, '1.9 MB (1K)', '1K–8K',
     'simplify to ~6k for the set, 1K', 'Natural rocks for the banks and the bridge ends; moss toned down, snow from our shader.'),
    ('10 Rocks and stream side', 'pick', PH, 'rock_moss_set_02', 'Mossy rock set 02', 'Kless Gyzen', CC0, 57647, '1.9 MB (1K)', '1K–8K', 'simplify to ~6k', 'Flatter stones for the stream bed edge.'),
    ('10 Rocks and stream side', 'alt', SF, '8a33be909d874a7aafbc0e22829348dd', 'River rocks (scan)', 'Pers Scans', BY, 13773, '43.7 MB', '6 × 4K', 'simplify, 1K', 'Wet grey river stones; big download to process.'),
    # surfaces
    ('11 Wall, floor and fabric surfaces', 'pick', ACG, 'Plaster003', 'Lime plaster', 'ambientCG', CC0, 0, '—', '1K', 'walls', 'Cream lime plaster instead of the reddish clay plaster.'),
    ('11 Wall, floor and fabric surfaces', 'pick', ACG, 'Planks037A', 'Worn floorboards', 'ambientCG', CC0, 0, '—', '1K', 'floor, toned to walnut', 'Real boards with wear, darker and cooler than the furniture.'),
    ('11 Wall, floor and fabric surfaces', 'alt', ACG, 'PaintedPlaster017', 'Whitewashed plaster', 'ambientCG', CC0, 0, '—', '1K', 'ceiling boards', 'For lighter ceiling boards between dark beams.'),
    ('11 Wall, floor and fabric surfaces', 'no', ACG, 'WoodFloor051', 'Parquet', 'ambientCG', CC0, 0, '—', '1K', '—', 'Orange modern parquet.'),
]

PALETTE = {
    'now': [('Walls (clay plaster under orange light)', '#a8774f'), ('Floor', '#7c4f2e'), ('Furniture', '#8a5a36'), ('Ceiling timber', '#5a3620'), ('Fabric', '#c9a26b')],
    'proposed': [('Lime plaster', '#ece3d2'), ('Walnut floor', '#5b4331'), ('Natural walnut furniture', '#6e4f38'), ('Ceiling boards / beams', '#d9cdb8'),
                 ('Oatmeal wool', '#d8ccb6'), ('Warm grey wool', '#8f8a82'), ('Muted sage', '#7d8a6a'), ('Deep pine green', '#3f5446'), ('Brass', '#b08a4a'),
                 ('Charcoal iron', '#2d2b2a')],
}


def link(src, ident):
    return {PH: f'https://polyhaven.com/a/{ident}', SF: f'https://sketchfab.com/3d-models/{ident}', ACG: f'https://ambientcg.com/view?id={ident}'}.get(src, '')


def thumb(src, ident):
    return {PH: f'ph_{ident}.png', SF: f'sf_{ident}.jpg', ACG: f'acg_{ident}.png'}.get(src)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--thumbs', required=True)
    a = ap.parse_args()
    os.makedirs(os.path.join(OUT, 'thumbs'), exist_ok=True)
    cards, cats = [], []
    for cat, verdict, src, ident, name, author, lic, tris, size, tex, web, note in A:
        t = thumb(src, ident)
        if t and os.path.exists(os.path.join(a.thumbs, t)):
            shutil.copy(os.path.join(a.thumbs, t), os.path.join(OUT, 'thumbs', t))
        else:
            t = None
        if cat not in cats:
            cats.append(cat)
            cards.append(f'<h2 id="c{len(cats)}">{html.escape(cat)}</h2><div class="grid">')
        img = f'<img src="thumbs/{t}" alt="">' if t else '<div class="own">made by us</div>'
        url = link(src, ident)
        title = f'<a href="{url}" target="_blank" rel="noopener">{html.escape(name)}</a>' if url else html.escape(name)
        cards.append(
            f'<div class="card {verdict}"><div class="img">{img}<span class="badge">{ {"pick": "Recommended", "alt": "Alternative", "no": "Not suitable", "optional": "Optional"}[verdict]}</span></div>'
            f'<div class="body"><div class="name">{title}</div><div class="meta">{src} · {html.escape(author)} · <b>{lic}</b></div>'
            f'<table><tr><td>Source</td><td>{f"{tris:,} tris" if tris else "—"} · {size} · {tex}</td></tr><tr><td>Web plan</td><td>{html.escape(web)}</td></tr></table>'
            f'<p>{html.escape(note)}</p></div></div>')
        nxt = A.index((cat, verdict, src, ident, name, author, lic, tris, size, tex, web, note)) + 1
        if nxt == len(A) or A[nxt][0] != cat:
            cards.append('</div>')
    sw = lambda items: ''.join(f'<div class="sw"><span style="background:{c}"></span>{html.escape(n)}<br><code>{c}</code></div>' for n, c in items)
    picks = [x for x in A if x[1] == 'pick']
    page = f'''<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>International café: asset shortlist for approval</title>
<style>
body{{margin:0;font:15px/1.5 system-ui,sans-serif;color:#2b2622;background:#f6f2ea}} main{{max-width:1200px;margin:auto;padding:24px}}
h1{{font-size:26px;margin:0 0 4px}} h2{{margin:36px 0 12px;font-size:19px;border-bottom:1px solid #d8cdbb;padding-bottom:6px}}
.grid{{display:grid;grid-template-columns:repeat(auto-fill,minmax(270px,1fr));gap:14px}}
.card{{background:#fff;border-radius:10px;overflow:hidden;box-shadow:0 1px 3px #0002;display:flex;flex-direction:column}}
.card.no{{opacity:.62}} .img{{position:relative;height:190px;background:#ece7df;display:flex;align-items:center;justify-content:center}}
.img img{{max-width:100%;max-height:190px;object-fit:contain}} .own{{color:#8a7d6b;font-style:italic}}
.badge{{position:absolute;top:8px;left:8px;font-size:12px;font-weight:600;padding:2px 8px;border-radius:20px;background:#fff;border:1px solid #ccc}}
.pick .badge{{background:#3f5446;color:#fff;border-color:#3f5446}} .alt .badge{{background:#efe6d3;border-color:#c9b48d}} .optional .badge{{background:#e4e9de;border-color:#9aa88a}}
.no .badge{{background:#eee;color:#777}} .body{{padding:10px 12px 12px}} .name{{font-weight:600}} .name a{{color:inherit}}
.meta{{font-size:12.5px;color:#6d6357;margin-bottom:6px}} table{{font-size:12.5px;border-collapse:collapse}} td{{padding:1px 6px 1px 0;vertical-align:top}}
td:first-child{{color:#8a7d6b;white-space:nowrap}} p{{margin:6px 0 0;font-size:13.5px}}
.pal{{display:flex;flex-wrap:wrap;gap:10px}} .sw{{width:120px;font-size:12.5px}} .sw span{{display:block;height:44px;border-radius:6px;border:1px solid #0002;margin-bottom:4px}}
.before{{display:grid;grid-template-columns:1fr 1fr;gap:10px}} .before img{{width:100%;border-radius:8px}} nav a{{margin-right:10px;font-size:13px}}
.note{{background:#fff;border-left:4px solid #b08a4a;padding:10px 14px;border-radius:6px}}
</style></head><body><main>
<h1>International café: asset shortlist for approval</h1>
<div class="meta">2 December 2026 · {len(picks)} recommended of {len(A)} reviewed · sources checked for licence, triangles, texture sizes and fit. Nothing is downloaded or built yet.</div>
<nav>{''.join(f'<a href="#c{i + 1}">{html.escape(c)}</a>' for i, c in enumerate(cats))}<a href="#palette">Palette</a></nav>
<h2>Now: the café inside</h2><div class="before"><img src="../../v4/camera/ic-to-door-0.png" alt="inside, facing the door"><img src="../../v4/camera/ic-to-door-1.png" alt="inside, turned"></div>
<p class="note">Licences: Poly Haven and ambientCG are CC0 (no conditions). The Sketchfab models are CC-BY 4.0: free to use, with the author credited in ATTRIBUTION.md and the credits screen. Downloading them needs a free Sketchfab account.</p>
{''.join(cards)}
<h2 id="palette">Interior palette</h2><p>Now: one red-brown everywhere (walls, floor, furniture, ceiling under orange light).</p><div class="pal">{sw(PALETTE["now"])}</div>
<p>Proposed: cream lime plaster, darker walnut floor, natural walnut furniture, light ceiling boards between dark beams, warm neutral wool, muted green and brass accents.</p><div class="pal">{sw(PALETTE["proposed"])}</div>
</main></body></html>'''
    open(os.path.join(OUT, 'index.html'), 'w', encoding='utf-8').write(page)
    json.dump([dict(zip(['category', 'verdict', 'source', 'id', 'name', 'author', 'licence', 'triangles', 'sourceSize', 'textures', 'webPlan', 'notes'], x)) for x in A],
              open(os.path.join(OUT, 'shortlist.json'), 'w', encoding='utf-8'), indent=1, ensure_ascii=False)
    print('wrote', os.path.abspath(os.path.join(OUT, 'index.html')), len(A), 'assets', len(picks), 'recommended')


if __name__ == '__main__':
    main()

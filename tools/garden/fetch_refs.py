"""Reference photos for the Whispering Garden (study only, never shipped). Standard library only.

    python tools/garden/fetch_refs.py

Reuses the vegetation library's fetcher (Wikimedia Commons, freely licensed files only: CC0, CC-BY, CC-BY-SA, public
domain). Photos go to docs/visual-references/whispering-garden/<topic>/ (JPEGs git-ignored), each with REFERENCES.md
(licence, author, source URL). Pinterest boards are only linked, in docs/visual-references/whispering-garden/MOOD.md.
"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / 'vegetation'))
import fetch_refs as veg  # noqa: E402

TOPICS = [
    {'folder': 'whispering-garden/sitting-spots', 'title': 'Himalayan village sitting spots and chaupal-style gathering places',
     'commons': [['chaupal village', 3], ['Naggar village Kullu', 3], ['Old Manali village', 2], ['Himachal village elders sitting', 2],
                 ['stone bench village Himachal', 2]]},
    {'folder': 'whispering-garden/deodar-benches', 'title': 'Deodar groves with benches in snow',
     'commons': [['deodar forest snow', 3], ['wooden bench snow forest', 3], ['Manali snow deodar', 2], ['bench snow conifer', 2]]},
    {'folder': 'whispering-garden/lantern-nooks', 'title': 'Cosy lantern-lit winter garden nooks',
     'commons': [['lantern snow evening', 3], ['winter garden lantern bench', 2], ['snow lantern night garden', 2],
                 ['thermos tea snow', 1], ['wool blanket bench', 1]]},
]

if __name__ == '__main__':
    import json
    cfg = json.loads(veg.CONFIG.read_text(encoding='utf-8'))
    for t in TOPICS:
        print(t['folder'], veg.fetch_topic(t, cfg), 'photos')

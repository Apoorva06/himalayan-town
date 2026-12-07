"""Fixture tests: the audit must fail on each bad case and pass when clean."""
import json
import struct
import tempfile
import unittest
from pathlib import Path

import check_assets as ca

BUDGETS = json.loads(Path(__file__).with_name('budgets.json').read_text(encoding='utf-8'))


def png(w, h, pad=0):
    return b'\x89PNG\r\n\x1a\n' + struct.pack('>I4sII', 13, b'IHDR', w, h) + b'\0' * (9 + pad)


def jpeg(w, h):
    app0 = b'\xff\xe0' + struct.pack('>H', 16) + b'\0' * 14
    sof = b'\xff\xc0' + struct.pack('>HBHH', 17, 8, h, w) + b'\0' * 12
    return b'\xff\xd8' + app0 + sof + b'\xff\xd9'


def glb(triangles, extra=None, uses=1):
    doc = {'asset': {'version': '2.0'}, 'accessors': [{'count': triangles * 3}],
           'meshes': [{'primitives': [{'indices': 0, 'attributes': {}}]}], 'nodes': [{'mesh': 0}] * uses}
    doc.update(extra or {})
    body = json.dumps(doc).encode()
    body += b' ' * (-len(body) % 4)
    return struct.pack('<4sII', b'glTF', 2, 20 + len(body)) + struct.pack('<I4s', len(body), b'JSON') + body


def entry(**changes):
    base = dict(id='stone', file='textures/stone.png', kind='texture', source='https://example.org/stone',
                author='Someone', license='CC0-1.0', addedOn='2026-11-30')
    base.update(changes)
    return {k: v for k, v in base.items() if v is not None}


class AuditTest(unittest.TestCase):
    def run_audit(self, entries, files, write=True):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / ca.MANIFEST).write_text(json.dumps({'version': 1, 'assets': entries}), encoding='utf-8')
            for name, data in files.items():
                (root / name).parent.mkdir(parents=True, exist_ok=True)
                (root / name).write_bytes(data)
            return ca.audit(root, BUDGETS, write_attribution=write)

    def assertProblem(self, errors, text):
        self.assertTrue(any(text in e for e in errors), f'expected "{text}" in {errors}')

    def good(self, **changes):
        return self.run_audit([entry(**changes)], {'textures/stone.png': png(1024, 1024)})

    def test_empty_manifest_passes(self):
        self.assertEqual(self.run_audit([], {}), [])

    def test_clean_asset_passes(self):
        self.assertEqual(self.good(), [])

    def test_unlisted_file(self):
        self.assertProblem(self.run_audit([], {'textures/x.png': png(4, 4)}), 'unlisted file')

    def test_missing_file(self):
        self.assertProblem(self.run_audit([entry()], {}), 'file is missing')

    def test_wrong_letter_case(self):
        errors = self.run_audit([entry()], {'textures/Stone.png': png(4, 4)})
        self.assertProblem(errors, 'file is missing')
        self.assertProblem(errors, 'unlisted file')

    def test_blocked_licences(self):
        for licence in ('CC-BY-NC-4.0', 'CC-BY-ND-4.0', 'CC-BY-SA-4.0', 'editorial', 'unknown', 'personal-use'):
            self.assertProblem(self.good(license=licence), 'is not allowed')

    def test_cc_by_needs_credit(self):
        self.assertProblem(self.good(license='CC-BY-4.0'), 'attributionText')
        self.assertEqual(self.good(license='CC-BY-4.0', attributionText='Stone by Someone'), [])

    def test_cc_by_2_is_allowed_with_attribution(self):
        # approved by the user on 6 Dec 2026: same rule as CC-BY-4.0
        self.assertProblem(self.good(license='CC-BY-2.0'), 'attributionText')
        self.assertEqual(self.good(license='CC-BY-2.0', attributionText='Rose by Someone (Flickr), CC BY 2.0'), [])

    def test_licence_scope(self):
        self.assertProblem(self.good(license='mixamo-adobe-terms'), 'Mixamo')
        self.assertProblem(self.good(license='OFL-1.1'), 'only for fonts')
        self.assertProblem(self.good(license='own-work'), 'source "own-work"')

    def test_schema(self):
        self.assertProblem(self.good(author=None), 'missing "author"')
        self.assertProblem(self.good(addedOn='30/11/2026'), 'YYYY-MM-DD')
        self.assertProblem(self.good(source='found online'), 'https://')
        self.assertProblem(self.good(licence_note='x'), 'unknown field')
        self.assertProblem(self.good(file='../secret.png'), 'relative path')

    def test_duplicates(self):
        errors = self.run_audit([entry(), entry()], {'textures/stone.png': png(4, 4)})
        self.assertProblem(errors, 'duplicate id')
        self.assertProblem(errors, 'listed twice')

    def test_texture_budgets(self):
        def run(data):
            return self.run_audit([entry()], {'textures/stone.png': data})
        self.assertProblem(run(png(4096, 4096)), 'over 2048 px')
        self.assertProblem(run(png(1000, 512)), 'power-of-two')
        self.assertProblem(run(b'garbage'), 'cannot read image size')
        self.assertProblem(run(png(512, 512, BUDGETS['assets']['texture']['maxBytes'])), 'over the texture budget')
        self.assertEqual(run(jpeg(512, 256)), [])

    def model(self, data, budget='building'):
        e = entry(id='house', file='models/house.glb', kind='model', budget=budget)
        return self.run_audit([e], {'models/house.glb': data})

    def test_model_budgets(self):
        self.assertEqual(self.model(glb(12000)), [])
        self.assertProblem(self.model(glb(12001)), 'triangles is over')
        self.assertProblem(self.model(glb(7000, uses=2)), '14000 triangles')
        self.assertProblem(self.model(glb(1, {'materials': [{}, {}, {}]}), 'avatar'), 'materials')
        self.assertProblem(self.model(glb(1, {'images': [{'uri': 'wood.png'}]})), 'external file')
        self.assertProblem(self.model(glb(1, {'images': [{'mimeType': 'image/png', 'bufferView': 0}]})), 'uncompressed')
        self.assertProblem(self.model(b'not a model'), 'unreadable GLB')
        self.assertProblem(self.model(glb(1), budget=None), '"budget" must be one of')

    def test_no_transmission_in_town_assets(self):
        ext = {'KHR_materials_transmission': {'transmissionFactor': 1}}
        self.assertProblem(self.model(glb(1, {'extensionsUsed': ['KHR_materials_transmission'], 'materials': [{'extensions': ext}]})),
                           'KHR_materials_transmission')
        self.assertProblem(self.model(glb(1, {'materials': [{'name': 'glass', 'extensions': ext}]})), 'not allowed in town assets')
        self.assertEqual(self.model(glb(1, {'materials': [{'name': 'glass', 'alphaMode': 'BLEND'}]})), [])

    def test_detailed_house_budget_does_not_loosen_other_buildings(self):
        self.assertEqual(self.model(glb(25000), 'house-detailed'), [])
        self.assertProblem(self.model(glb(25001), 'house-detailed'), 'triangles is over')
        self.assertProblem(self.model(glb(25000), 'building'), 'triangles is over')
        self.assertEqual(self.model(glb(40000), 'landmark-detailed'), [])
        self.assertProblem(self.model(glb(40001), 'landmark-detailed'), 'triangles is over')

    def test_venue_budget(self):  # whole walk-in venues (provisional, 4 Dec 2026): never loosens landmark-detailed
        self.assertEqual(self.model(glb(150000), 'venue'), [])
        self.assertProblem(self.model(glb(150001), 'venue'), 'triangles is over')
        self.assertProblem(self.model(glb(40001), 'landmark-detailed'), 'triangles is over')

    def test_venue_data_and_webp(self):
        e = entry(id='venue-json', file='venues/v/venue.json', kind='data', budget='data')
        self.assertEqual(self.run_audit([e], {'venues/v/venue.json': b'{}'}), [])
        self.assertProblem(self.run_audit([e], {'venues/v/venue.json': b'0' * 600000}), 'over the data budget')
        def webp(w, h):  # lossy VP8 header
            frame = b'\0\0\0' + b'\x9d\x01\x2a' + struct.pack('<HH', w, h)
            return b'RIFF' + struct.pack('<I', 4 + 8 + len(frame)) + b'WEBP' + b'VP8 ' + struct.pack('<I', len(frame)) + frame
        t = entry(id='lightmap', file='venues/v/lightmap.webp')
        self.assertEqual(self.run_audit([t], {'venues/v/lightmap.webp': webp(2048, 2048)}), [])
        self.assertProblem(self.run_audit([t], {'venues/v/lightmap.webp': webp(4096, 4096)}), 'over 2048 px')
        self.assertEqual(ca.image_size(webp(1024, 512)), (1024, 512))

    def test_audio_needs_budget_class(self):
        e = entry(id='fire', file='audio/fire.webm', kind='audio', budget='audio-oneshot')
        self.assertProblem(self.run_audit([e], {'audio/fire.webm': b'0' * 70000}), 'over the audio-oneshot budget')

    def test_total_budget(self):
        small = dict(BUDGETS, totalBytes=10)
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / ca.MANIFEST).write_text('{"version": 1, "assets": []}', encoding='utf-8')
            (root / 'big.bin').write_bytes(b'0' * 11)
            self.assertProblem(ca.audit(root, small), 'total budget')

    def test_stale_attribution(self):
        errors = self.run_audit([entry()], {'textures/stone.png': png(4, 4)}, write=False)
        self.assertProblem(errors, 'out of date')

    def test_attribution_content(self):
        text = ca.render_attribution([entry(license='CC-BY-4.0', attributionText='Stone by Someone')])
        for part in ('stone', 'Someone', 'CC-BY-4.0', 'Stone by Someone', 'https://example.org/stone'):
            self.assertIn(part, text)

    def test_bad_manifest(self):
        with tempfile.TemporaryDirectory() as tmp:
            self.assertProblem(ca.audit(Path(tmp), BUDGETS), ca.MANIFEST)


if __name__ == '__main__':
    unittest.main()

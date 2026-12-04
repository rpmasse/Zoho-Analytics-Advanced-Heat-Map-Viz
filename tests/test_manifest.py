"""Regression checks for the upload rejection reported by Zoho's validator."""
from copy import deepcopy
import json
from pathlib import Path
import unittest
from zipfile import ZipFile
from validate_manifest import validate_manifest, validate_zip

ROOT = Path(__file__).resolve().parents[1]


class ManifestTests(unittest.TestCase):
    def setUp(self):
        self.manifest = json.loads((ROOT/'ZAViz_Manifest.json').read_text())

    def test_shipped_zip_uses_valid_grouped_settings(self):
        manifest = validate_zip(ROOT/'dist/seasonality-heatmap-zoho.zip')
        self.assertEqual(list(manifest['settings']), ['Format', 'Axes', 'Advanced', 'Palette'])
        with ZipFile(ROOT/'dist/seasonality-heatmap-zoho.zip') as archive:
            self.assertEqual(archive.read('ZAViz_Manifest.json'), (ROOT/'ZAViz_Manifest.json').read_bytes())

    def test_reproduces_all_four_oversized_labels(self):
        bad = deepcopy(self.manifest)
        old = {
            'rowTitle': 'Row dimension title (blank = automatic)',
            'columnTitle': 'Column dimension title (blank = automatic)',
            'decimals': 'Decimal places (custom number formats)',
            'positiveColor': 'Positive color (custom / fallback)',
        }
        for group in bad['settings'].values():
            for item in group:
                if item['uniqueName'] in old:
                    item['label'] = old[item['uniqueName']]
        # Preserve coverage of the removed legacy control that appeared in the original rejection.
        bad['settings']['Palette'].append(dict(uniqueName='positiveColor', label=old['positiveColor'], type='colorComponent', defaultValue='#129b89'))
        with self.assertRaises(ValueError) as caught:
            validate_manifest(bad)
        self.assertEqual(str(caught.exception).count('.label must be 1–25 characters'), 4)

    def test_25_character_label_boundary(self):
        item = self.manifest['settings']['Axes'][0]
        item['label'] = 'x' * 25
        validate_manifest(self.manifest)
        item['label'] += 'x'
        with self.assertRaisesRegex(ValueError, 'label must be 1–25'):
            validate_manifest(self.manifest)

    def test_rejects_non_array_groups(self):
        self.manifest['settings']['Axes'] = {'label': 'Axes'}
        with self.assertRaisesRegex(ValueError, 'Settings.Axes must be an array'):
            validate_manifest(self.manifest)

    def test_flat_settings_also_supported(self):
        self.manifest['settings'] = [item for group in self.manifest['settings'].values() for item in group]
        validate_manifest(self.manifest)

    def test_rejects_invalid_control_contracts(self):
        cases = [dict(defaultValue='true'), dict(uniqueName='bad-name'), dict(extra=True)]
        for replacement in cases:
            bad = deepcopy(self.manifest)
            item = next(i for i in bad['settings']['Axes'] if i['uniqueName'] == 'transpose')
            item.update(replacement)
            with self.subTest(replacement=replacement), self.assertRaises(ValueError):
                validate_manifest(bad)


if __name__ == '__main__':
    unittest.main()

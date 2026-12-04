"""Build the Zoho ZIP and a self-contained interactive demo. Standard library only."""
import json
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
from validate_manifest import validate_manifest, validate_zip

ROOT = Path(__file__).resolve().parent

def setting(name, label, default, options=None):
    return dict(uniqueName=name, label=label, defaultValue=default,
                type='dropdown' if options else 'checkBox' if isinstance(default, bool) else 'inputText',
                **({'options': options} if options else {}))

def font_settings(prefix='', scope='Chart'):
    def key(name):
        return prefix + name[0].upper() + name[1:] if prefix else name
    return [
        setting(key('fontFamily'), 'Font family', 'Arial', ['Default', 'SansSerif', 'Serif', 'Arial', 'Courier New', 'Georgia', 'Tahoma', 'Times New Roman', 'Trebuchet', 'Verdana', 'Comic Sans MS', 'Lato', 'Puvi']),
        setting(key('fontSize'), 'Font size', '12', ['8','9','10','11','12','13','14','16','18','20','24','28','32','36']),
        setting(key('fontStyle'), 'Font style', 'Bold' if prefix else 'Regular', ['Regular','Bold','Italic','Bold Italic']),
        dict(uniqueName=key('fontColor'), type='colorComponent', label='Font color', defaultValue='#24333b'),
    ]

groups = {
    'Format': [setting('rowTitle', 'Row title', ''), setting('columnTitle', 'Column title', '')] + font_settings(),
    'Axes': [
        setting('columnAxis', 'Column labels', 'Top', ['Top', 'Bottom']),
        setting('rowAxis', 'Row labels', 'Left', ['Left', 'Right']),
        setting('transpose', 'Swap rows and columns', False),
        setting('columnOrder', 'Column order', 'Ascending', ['Ascending', 'Descending']),
        setting('rowOrder', 'Row order', 'Descending', ['Ascending', 'Descending']),
        setting('showDataLabels', 'Show data labels', True),
        setting('labelAlignment', 'Data label alignment', 'Right', ['Left', 'Center', 'Right']),
        setting('valueFormat', 'Data Label', 'Zoho column format', ['Zoho column format', 'Percent points', 'Percent fraction', 'Number']),
        setting('decimals', 'Decimal places', '2'),
        setting('compact', 'Compact rows', False),
    ],
    'Advanced': [
        setting('totalPosition', 'Total position', 'Last', ['Hidden', 'First', 'Last']),
        setting('totalTitle', 'Total title', 'Total'),
        setting('requireComplete', 'Only total complete rows', False),
        setting('enableDrillDown', 'Drill down', False),
    ],
    'Palette': [
        setting('palette', 'Gradient', 'Zoho palette', ['Zoho palette','Viridis','Blues','Teal','Sunset','Spectral','Custom gradient']),
        setting('colorCount', 'Color count', 'Automatic', ['Automatic'] + [str(n) for n in range(2,13)] + ['16','24','32']),
        setting('gradientColors', 'Custom gradient colors', '#440154, #21918c, #fde725'),
        setting('showLegend', 'Show color scale', True),
    ],
}
for key, title, enabled in [('PositiveNegative','Up / Down',True), ('Average','Average',True), ('Median','Median',True), ('Sum','Sum',False)]:
    title_key = key[0].lower() + key[1:] + 'Title'
    toggle_label = 'Comparison' if key == 'PositiveNegative' else 'Show '+title
    title_label = 'Comparison title' if key == 'PositiveNegative' else title+' title'
    groups['Advanced'].extend([setting('show'+key, toggle_label, enabled), setting(title_key, title_label, title)])
groups['Advanced'].extend(font_settings('advanced', 'Advanced'))

manifest = dict(name='Seasonality Heat Map', icon='icons/heatmap.png', dependencies=[], structure=[
    ['Rows','single','DIMENSIONAL',''], ['Columns','single','DIMENSIONAL',''], ['Value','single','MEASURE','']
], settings=groups)
validate_manifest(manifest)
(ROOT / 'ZAViz_Manifest.json').write_text(json.dumps(manifest, indent=2)+'\n')

# Small PNG icon, generated without a runtime graphics dependency.
import struct, zlib
pixels = b''.join(b'\x00'+b''.join(bytes.fromhex(('d4eee9','f8dce2','80cbbd')[(x//16+y//16)%3])+b'\xff' for x in range(48)) for y in range(48))
def chunk(kind, data):
    return struct.pack('!I',len(data))+kind+data+struct.pack('!I',zlib.crc32(kind+data))
(ROOT/'icons/heatmap.png').write_bytes(b'\x89PNG\r\n\x1a\n'+chunk(b'IHDR',struct.pack('!2I5B',48,48,8,6,0,0,0))+chunk(b'IDAT',zlib.compress(pixels))+chunk(b'IEND',b''))
(ROOT/'dist').mkdir(exist_ok=True)
with ZipFile(ROOT/'dist/seasonality-heatmap-zoho.zip','w',ZIP_DEFLATED) as archive:
    for name in ['ZAViz_Manifest.json','main.js','icons/heatmap.png']:
        archive.write(ROOT/name,name)
validate_zip(ROOT/'dist/seasonality-heatmap-zoho.zip')
demo = (ROOT/'demo-template.html').read_text().replace('/*__MAIN__*/',(ROOT/'main.js').read_text()).replace('/*__MANIFEST__*/',json.dumps(manifest))
(ROOT/'dist/seasonality-demo.html').write_text(demo)
with ZipFile(ROOT/'dist/seasonality-source.zip','w',ZIP_DEFLATED) as archive:
    for name in ['README.md','ZAViz_Manifest.json','main.js','build.py','validate_manifest.py','demo-template.html','icons/heatmap.png','tests/model.test.js','tests/browser.cjs','tests/test_manifest.py']:
        archive.write(ROOT/name,name)
print('Built plugin ZIP, offline demo, and source ZIP in dist/')

"""Build the Zoho ZIP and a self-contained interactive demo. Standard library only."""
import json
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED

ROOT = Path(__file__).resolve().parent

def setting(name, label, default, options=None):
    return dict(uniqueName=name, label=label, defaultValue=default,
                type='dropdown' if options else 'checkBox' if isinstance(default, bool) else 'inputText',
                **({'options': options} if options else {}))

groups = {
    'Axes': [
        setting('columnAxis', 'Column labels', 'Top', ['Top', 'Bottom']),
        setting('rowAxis', 'Row labels', 'Left', ['Left', 'Right']),
        setting('transpose', 'Swap rows and columns', False),
        setting('columnOrder', 'Column order', 'Calendar / ascending', ['Calendar / ascending', 'Descending', 'Source order']),
        setting('rowOrder', 'Row order', 'Descending', ['Ascending', 'Descending', 'Source order']),
    ],
    'Total column': [
        setting('totalPosition', 'Position', 'Last', ['Hidden', 'First', 'Last']),
        setting('totalTitle', 'Title', 'Total'),
        setting('totalMethod', 'Calculation', 'Sum', ['Sum', 'Compound return']),
        setting('requireComplete', 'Only total complete rows', False),
    ],
    'Summary rows': [],
    'Appearance and data': [
        setting('valueFormat', 'Value format', 'Percent points', ['Percent points', 'Percent fraction', 'Number', 'Zoho column format']),
        setting('decimals', 'Decimal places (0–6)', '2'),
        setting('duplicateMethod', 'Duplicate cells', 'Error', ['Error', 'Sum', 'Average']),
        dict(uniqueName='positiveColor', type='colorComponent', label='Positive color', defaultValue='#129b89'),
        dict(uniqueName='negativeColor', type='colorComponent', label='Negative color', defaultValue='#e46177'),
        setting('showLegend', 'Show color scale', True),
        setting('compact', 'Compact rows', False),
    ],
}
for key, title, enabled in [('PositiveNegative','Up / Down',True), ('Average','Average',True), ('Median','Median',True), ('Sum','Sum',False)]:
    title_key = key[0].lower() + key[1:] + 'Title'
    groups['Summary rows'].extend([setting('show'+key, 'Show '+title, enabled), setting(title_key, title+' title', title)])

manifest = dict(name='Seasonality Heat Map', icon='icons/heatmap.png', dependencies=[], structure=[
    ['Rows','single','DIMENSIONAL',''], ['Columns','single','DIMENSIONAL',''], ['Value','single','MEASURE','']
], settings=groups)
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
demo = (ROOT/'demo-template.html').read_text().replace('/*__MAIN__*/',(ROOT/'main.js').read_text()).replace('/*__MANIFEST__*/',json.dumps(manifest))
(ROOT/'dist/seasonality-demo.html').write_text(demo)
print('Built dist/seasonality-heatmap-zoho.zip and dist/seasonality-demo.html')

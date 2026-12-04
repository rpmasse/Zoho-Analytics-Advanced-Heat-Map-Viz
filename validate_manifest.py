"""Validate Zoho's manifest constraints before creating an upload artifact.

Reference: zoho/analytics-mcp-server, skills/custom-visual-zoho-analytics/
references/manifest-syntax.md. Both flat and grouped settings are supported.
The grouped branch must satisfy every item constraint, including label length;
otherwise Zoho also reports the alternative flat-array branch's type error.
"""
import json
from pathlib import Path, PurePosixPath
import re
from zipfile import ZipFile


def validate_manifest(manifest):
    errors = []

    def require(ok, message):
        if not ok:
            errors.append(message)

    def text(value, maximum):
        return isinstance(value, str) and 1 <= len(value) <= maximum

    if not isinstance(manifest, dict):
        raise ValueError('Manifest must be an object')
    require(not set(manifest) - {'name', 'icon', 'structure', 'dependencies', 'settings'}, 'Unknown top-level keys')
    require(text(manifest.get('name'), 50), 'name must be 1–50 characters')
    require(text(manifest.get('icon'), 2000), 'icon must be 1–2000 characters')
    dependencies = manifest.get('dependencies', [])
    require(isinstance(dependencies, list) and len(dependencies) <= 20 and all(text(d, 500) for d in dependencies), 'dependencies must contain at most 20 URL/path strings')

    shelves = manifest.get('structure')
    require(isinstance(shelves, list) and 1 <= len(shelves) <= 8, 'structure must contain 1–8 shelves')
    shelf_names = set()
    for shelf in shelves if isinstance(shelves, list) else []:
        if not isinstance(shelf, list) or len(shelf) != 4 or not all(isinstance(s, str) for s in shelf):
            errors.append('Each shelf must contain exactly four strings')
            continue
        name, cardinality, datatype, _ = shelf
        require(text(name, 100), 'Shelf names must be 1–100 characters')
        require(name not in shelf_names, 'Duplicate shelf name: ' + name)
        shelf_names.add(name)
        require(cardinality in ('single', 'multi'), 'Invalid shelf cardinality: ' + cardinality)
        require(datatype in ('DIMENSIONAL', 'MEASURE'), 'Invalid shelf datatype: ' + datatype)

    raw = manifest.get('settings', [])
    entries = []
    if isinstance(raw, list):
        entries = list(enumerate(raw))
    elif isinstance(raw, dict):
        for name, items in raw.items():
            require(text(name, 25), 'Settings group names must be 1–25 characters')
            if not isinstance(items, list):
                errors.append('Settings.' + name + ' must be an array')
            else:
                entries.extend((name + '[' + str(i) + ']', item) for i, item in enumerate(items))
    else:
        errors.append('settings must be a flat array or a grouped object of arrays')

    seen = set()
    types = {'checkBox', 'toggle', 'inputText', 'colorComponent', 'multipleToggle', 'dropdown'}
    for position, item in entries:
        path = 'Settings.' + str(position)
        if not isinstance(item, dict):
            errors.append(path + ' must be an object')
            continue
        require(not set(item) - {'uniqueName', 'type', 'label', 'defaultValue', 'options'}, path + ': unknown item fields')
        require({'uniqueName', 'type', 'label', 'defaultValue'} <= set(item), path + ': missing required fields')
        name, kind = item.get('uniqueName'), item.get('type')
        valid_name = text(name, 25) and re.fullmatch(r'[A-Za-z0-9_]+', name)
        require(valid_name, path + '.uniqueName must be 1–25 letters, digits or underscores')
        if valid_name:
            require(name not in seen, path + ': duplicate setting ' + name)
            seen.add(name)
        require(text(item.get('label'), 25), path + '.label must be 1–25 characters')
        require(isinstance(kind, str) and kind in types, path + ': unsupported setting type')
        default = item.get('defaultValue')
        if kind in ('checkBox', 'toggle'):
            require(isinstance(default, bool), path + ': expected a boolean default')
        elif kind == 'inputText':
            require(isinstance(default, str) and len(default) <= 100, path + ': expected a string default of at most 100 characters')
        elif kind == 'colorComponent':
            require(isinstance(default, str) and re.fullmatch(r'#(?:[0-9A-Fa-f]{3}|[0-9A-Fa-f]{6})', default), path + ': invalid hex color default')
        elif kind in ('multipleToggle', 'dropdown'):
            options = item.get('options')
            valid_options = isinstance(options, list) and len(options) > 0 and all(isinstance(o, str) for o in options)
            require(valid_options, path + ': options must be a nonempty array of strings')
            require(valid_options and isinstance(default, str) and default in options, path + ': default must match an option')
        if kind not in ('multipleToggle', 'dropdown'):
            require('options' not in item, path + ': options not allowed for this type')

    if errors:
        raise ValueError('Manifest validation failed:\n' + '\n'.join(errors))
    return manifest


def validate_zip(path):
    path = Path(path)
    if path.stat().st_size > 3 * 1024 * 1024:
        raise ValueError('Upload ZIP exceeds 3 MB')
    with ZipFile(path) as archive:
        names = archive.namelist()
        if archive.testzip() is not None:
            raise ValueError('Corrupted ZIP member')
        if len(names) != len(set(names)):
            raise ValueError('Duplicate ZIP members')
        if not {'ZAViz_Manifest.json', 'main.js'} <= set(names):
            raise ValueError('Manifest and main.js must be at the ZIP root')
        for name in names:
            entry = PurePosixPath(name)
            if entry.is_absolute() or '..' in entry.parts or entry.suffix.lower() not in {'.js', '.json', '.png', '.jpg', '.jpeg'}:
                raise ValueError('Unsupported ZIP member: ' + name)
        manifest = validate_manifest(json.loads(archive.read('ZAViz_Manifest.json')))
        if not manifest['icon'].startswith('https://') and manifest['icon'] not in names:
            raise ValueError('Missing icon: ' + manifest['icon'])
    return manifest


if __name__ == '__main__':
    import argparse
    parser = argparse.ArgumentParser()
    parser.add_argument('path', nargs='?', default='dist/seasonality-heatmap-zoho.zip')
    target = Path(parser.parse_args().path)
    if target.suffix == '.zip':
        validate_zip(target)
    else:
        validate_manifest(json.loads(target.read_text()))
    print('Validated:', target)

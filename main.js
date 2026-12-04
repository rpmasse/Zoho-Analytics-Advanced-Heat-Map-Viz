/* Seasonality Heat Map — Zoho Analytics custom visualization. No dependencies. */
function generateCustomVisual(container, data, metaData) {
  return SeasonalityHeatMap.render(container, data, metaData || {});
}

var SeasonalityHeatMap = (function () {
  'use strict';
  const defaults = {
    columnAxis: 'Top', rowAxis: 'Left', transpose: false,
    columnOrder: 'Ascending', rowOrder: 'Descending', rowTitle: '', columnTitle: '',
    totalPosition: 'Last', totalTitle: 'Total', requireComplete: false, enableDrillDown: false,
    showAverage: true, averageTitle: 'Average', showMedian: true, medianTitle: 'Median',
    showSum: false, sumTitle: 'Sum', showPositiveNegative: true, positiveNegativeTitle: 'Up / Down',
    valueFormat: 'Zoho column format', showDataLabels: true, labelAlignment: 'Right', decimals: '2',
    palette: 'Zoho palette', colorCount: 'Automatic', gradientColors: '#440154, #21918c, #fde725', showLegend: true, compact: false,
    fontFamily: 'Arial', fontSize: '12', fontStyle: 'Regular', fontColor: '#24333b',
    advancedFontFamily: 'Arial', advancedFontSize: '12', advancedFontStyle: 'Bold', advancedFontColor: '#24333b'
  };
  const renderSettings = new WeakMap();
  const fontFamilies = ['Default', 'SansSerif', 'Serif', 'Arial', 'Courier New', 'Georgia', 'Tahoma', 'Times New Roman', 'Trebuchet', 'Verdana', 'Comic Sans MS', 'Lato', 'Puvi'];
  function fontFamilyCSS(name) {
    const aliases = {
      Default: 'inherit', SansSerif: 'sans-serif', Serif: 'serif',
      Trebuchet: '"Trebuchet MS", sans-serif',
      Lato: 'Lato, LatoReg, sans-serif',
      Puvi: 'Puvi, "Zoho Puvi", Zoho_Puvi_Regular, sans-serif'
    };
    return Object.hasOwn(aliases,name) ? aliases[name] : fontFamilies.includes(name) ? name : 'Arial';
  }
  const months = ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
  const palettes = {
    Viridis: ['#440154','#3b528b','#21918c','#5ec962','#fde725'],
    Blues: ['#f7fbff','#c6dbef','#6baed6','#2171b5','#08306b'],
    Teal: ['#effaf7','#b2e2d5','#59b9a4','#16816f','#064c45'],
    Sunset: ['#30123b','#7953a5','#c06c84','#f2a65a','#fff0b3'],
    Spectral: ['#9e0142','#f46d43','#fee08b','#ffffbf','#abdda4','#66c2a5','#5e4fa2']
  };
  function parseColor(value) {
    if (typeof value !== 'string') return null;
    const hex = /^#([\da-f]{3}|[\da-f]{6}|[\da-f]{8})$/i.exec(value.trim());
    if (hex) {
      const h = hex[1].length === 3 ? [...hex[1]].map(x=>x+x).join('') : hex[1];
      return [parseInt(h.slice(0,2),16),parseInt(h.slice(2,4),16),parseInt(h.slice(4,6),16),h.length===8?parseInt(h.slice(6,8),16)/255:1];
    }
    const rgb = /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/i.exec(value.trim());
    if (!rgb) return null;
    const color = [Number(rgb[1]),Number(rgb[2]),Number(rgb[3]),rgb[4]===undefined?1:Number(rgb[4])];
    return color.every(Number.isFinite) && color.slice(0,3).every(v=>v>=0&&v<=255) && color[3]>=0&&color[3]<=1 ? color : null;
  }
  function rgba(color) { return 'rgba('+color.map(v=>Math.round(v*1000)/1000).join(',')+')'; }
  function suitableStyle(key) {
    try { return typeof ZAViz_Utils !== 'undefined' && typeof ZAViz_Utils.getSuitableStyle === 'function' ? ZAViz_Utils.getSuitableStyle(key) : null; }
    catch (_) { return null; }
  }
  function gradientStops(s) {
    if (s.palette === 'Custom gradient') {
      const colors = String(s.gradientColors).split(/[,;\n]+/).map(v=>v.trim());
      if (colors.length < 2 || colors.length > 12 || colors.some(c=>!/^#(?:[\da-f]{3}|[\da-f]{6})$/i.test(c))) throw new Error('Enter 2–12 hex colors for the custom gradient, separated by commas.');
      return colors.map(parseColor);
    }
    if (s.palette === 'Zoho palette') {
      const native = suitableStyle('legendColor');
      const valid = (Array.isArray(native) ? native : [native]).map(parseColor).filter(Boolean);
      if (valid.length > 1) return valid;
      if (valid.length === 1) return [[255,255,255,1],valid[0]];
    }
    return (palettes[s.palette] || palettes.Viridis).map(parseColor);
  }
  function gradientScale(values, s, stops) {
    const present = values.flat().filter(v=>v!==null);
    const min = present.length ? present.reduce((a,b)=>Math.min(a,b)) : 0;
    const max = present.length ? present.reduce((a,b)=>Math.max(a,b)) : 0;
    const count = s.colorCount === 'Automatic' ? null : Number(s.colorCount);
    function position(t) {
      const clipped = Math.max(0,Math.min(1,t));
      return count ? Math.min(count-1,Math.floor(clipped*count))/(count-1) : clipped;
    }
    function colorAt(t) {
      const at = position(t)*(stops.length-1), index = Math.min(stops.length-2,Math.floor(at)), weight=at-index;
      const c = stops[index].map((v,i)=>v+(stops[index+1][i]-v)*weight);
      // Keep numeric labels legible while preserving the whole gradient and native alpha.
      return rgba(c.slice(0,3).map(v=>Math.round(255+(v-255)*c[3]*.52)).concat(1));
    }
    const legend = count ? Array.from({length:count},(_,i)=>{
      const color=colorAt(i/(count-1));return color+' '+(i/count*100)+'%, '+color+' '+((i+1)/count*100)+'%';
    }).join(',') : stops.map((_,i)=>colorAt(i/(stops.length-1))+' '+(i/(stops.length-1)*100)+'%').join(',');
    return {min,max,count,colorAt,color:value=>colorAt(min===max ? .5 : (value-min)/(max-min)),legend:'linear-gradient(to right,'+legend+')'};
  }
  function bool(value) { return value === true || value === 'true' || value === 1 || value === '1'; }
  function settingInput(input) {
    const supplied = Object.fromEntries(Object.entries(input || {}).filter(([,v]) => v !== null && v !== undefined));
    // Zoho's sample visuals use the legacy custom setting name "Drill".
    if (!Object.hasOwn(supplied, 'enableDrillDown') && Object.hasOwn(supplied, 'Drill')) supplied.enableDrillDown = supplied.Drill;
    return supplied;
  }
  function settings(input) {
    const supplied = settingInput(input);
    const out = Object.assign({}, defaults, supplied);
    if (out.columnOrder !== 'Descending') out.columnOrder = 'Ascending';
    if (out.rowOrder !== 'Ascending') out.rowOrder = 'Descending';
    if (!['Left','Center','Right'].includes(out.labelAlignment)) out.labelAlignment = 'Right';
    for (const key of Object.keys(defaults)) if (typeof defaults[key] === 'boolean') out[key] = bool(out[key]);
    out.decimals = Math.max(0, Math.min(6, Number.isFinite(Number(out.decimals)) ? Math.trunc(Number(out.decimals)) : 2));
    out.colorCount = out.colorCount === 'Automatic' ? 'Automatic' : Math.max(2, Math.min(32, Math.round(Number(out.colorCount)) || 2));
    if (!Object.hasOwn(palettes, out.palette) && !['Zoho palette','Custom gradient'].includes(out.palette)) out.palette = 'Zoho palette';
    for (const key of ['totalTitle','averageTitle','medianTitle','sumTitle','positiveNegativeTitle','rowTitle','columnTitle']) out[key] = String(out[key]);
    for (const prefix of ['', 'advanced']) {
      const key = name => prefix ? prefix + name[0].toUpperCase() + name.slice(1) : name;
      if (out[key('fontFamily')] === 'Trebuchet MS') out[key('fontFamily')] = 'Trebuchet';
      if (!fontFamilies.includes(out[key('fontFamily')])) out[key('fontFamily')] = 'Arial';
      out[key('fontSize')] = Math.max(8, Math.min(36, Number(out[key('fontSize')]) || 12));
      if (!parseColor(out[key('fontColor')])) out[key('fontColor')] = defaults[key('fontColor')];
      if (!['Regular','Bold','Italic','Bold Italic'].includes(out[key('fontStyle')])) out[key('fontStyle')] = defaults[key('fontStyle')];
    }
    return out;
  }
  function number(value) {
    if (value == null || (typeof value === 'string' && value.trim() === '')) return null;
    if (typeof value !== 'number' && typeof value !== 'string') throw new Error('Values must be raw numbers. Remove currency symbols, commas, or percent signs from the source values.');
    const n = Number(value);
    if (!Number.isFinite(n)) throw new Error('Values must be finite numbers. Check the mapped Value column.');
    return n;
  }
  function sum(values) { return values.reduce((a, b) => a + b, 0); }
  function stats(values) {
    const a = values.filter(v => v !== null).sort((x, y) => x - y);
    const n = a.length, middle = Math.floor(n / 2);
    return {n, sum: n ? sum(a) : null, average: n ? sum(a) / n : null,
      median: n ? (n % 2 ? a[middle] : (a[middle - 1] + a[middle]) / 2) : null,
      positive: a.filter(v => v > 0).length, negative: a.filter(v => v < 0).length,
      zero: a.filter(v => v === 0).length};
  }
  function sortLabels(labels, order, calendar) {
    function month(v) {
      const str = String(v).trim().toLowerCase();
      if (/^(0?[1-9]|1[0-2])$/.test(str)) return Number(str) - 1;
      const full = ['january','february','march','april','may','june','july','august','september','october','november','december'];
      return full.includes(str) ? full.indexOf(str) : months.indexOf(str);
    }
    const isMonths = calendar && labels.every(x => month(x) >= 0);
    return labels.sort((a, b) => (order === 'Descending' ? -1 : 1) *
      (isMonths ? month(a) - month(b) : String(a).localeCompare(String(b), undefined, {numeric: true, sensitivity: 'base'})));
  }
  function columns(meta) {
    const cols = meta.columns || [];
    const result = {};
    for (const [name, fallback] of [['Rows',0],['Columns',1],['Value',2]]) {
      const match = columnDescriptor(meta,name);
      if (cols.length && !match) throw new Error('Map one column into each drop area: Rows, Columns, and Value.');
      const index = match ? Number(match.dataindex ?? match.colIndex ?? match.columnIndex ?? cols.findIndex(c=>c.dropBoxName===name)) : fallback;
      if (!Number.isInteger(index) || index < 0) throw new Error('The mapped column metadata has an invalid dataindex.');
      result[name] = index;
    }
    if (new Set(Object.values(result)).size !== 3) throw new Error('Rows, Columns, and Value must map to distinct data columns.');
    return result;
  }
  function columnDescriptor(meta, role) {
    const descriptor = (meta.columns || []).find(c=>c.dropBoxName===role);
    if (typeof ZAViz_Utils !== 'undefined' && typeof ZAViz_Utils.getColumnData === 'function') {
      try {
        const found = ZAViz_Utils.getColumnData(meta,role);
        if (Array.isArray(found) && found[0]) return Object.assign({},descriptor,found[0]);
      } catch (_) { /* Metadata supplied directly remains usable without the helper. */ }
    }
    return descriptor;
  }
  function columnTitle(column, fallback) {
    if (!column) return fallback;
    const format = column[column.datatype] || {};
    return String(column.columnName ?? column.columnname ?? format.columnName ?? format.columnname ?? fallback);
  }
  function utilityColumns(meta) {
    return columns(meta);
  }
  function zohoFormatted(index, value) {
    if (typeof ZAViz_Utils !== 'undefined' && typeof ZAViz_Utils.getFormattedValue === 'function') {
      try {
        const formatted = ZAViz_Utils.getFormattedValue(index + 1, value);
        if ((typeof formatted === 'string' && formatted !== '') || (typeof formatted === 'number' && Number.isFinite(formatted))) return String(formatted);
      } catch (_) { /* Use the raw value or date fallback when the host formatter is unavailable. */ }
    }
    return null;
  }
  function dimensionLabel(value, column, index) {
    const formatted = zohoFormatted(index, value);
    const operation = String(column && column.operation || '').toUpperCase();
    if (formatted !== null && formatted !== String(value)) return formatted;
    // Zoho supplies date buckets as epoch milliseconds. Never coerce ordinary IDs to dates.
    if (operation === 'YEAR' || operation === 'MONTH' || operation === 'QUARTER') {
      if (operation === 'YEAR' && /^\d{1,4}$/.test(String(value))) return String(value);
      const n = Number(value);
      const isTimestamp = Number.isFinite(n) && Math.abs(n) >= 1e11;
      const date = value instanceof Date ? value : isTimestamp ? new Date(n) : typeof value === 'string' && /^\d{4}-\d\d-\d\d/.test(value) ? new Date(value) : null;
      if (date && Number.isFinite(date.getTime())) {
        if (operation === 'YEAR') return String(date.getUTCFullYear());
        if (operation === 'QUARTER') return 'Q' + (Math.floor(date.getUTCMonth() / 3) + 1);
        return date.toLocaleString('en-US', {month:'long',timeZone:'UTC'});
      }
    }
    return formatted !== null ? formatted : String(value);
  }
  function themeColor(key, fallback) {
    const color = parseColor(suitableStyle(key));
    return color ? rgba(color) : fallback;
  }
  function model(data, meta, input) {
    const s = settings(input), ix = columns(meta || {});
    if (!Array.isArray(data)) throw new Error('Expected Zoho row-based data.');
    const rowLabels = new Set(), colLabels = new Set(), groups = new Map(), rowRaw = new Map(), colRaw = new Map();
    for (const record of data) {
      if (!Array.isArray(record) || record.length <= Math.max(ix.Rows, ix.Columns, ix.Value)) throw new Error('Each data row needs Rows, Columns, and Value fields.');
      let r = record[ix.Rows], c = record[ix.Columns];
      if (r == null || c == null || String(r).trim() === '' || String(c).trim() === '') throw new Error('Row and column labels cannot be empty. Filter empty categories in Zoho.');
      if (s.transpose) [r,c] = [c,r];
      rowRaw.set(String(r), r); colRaw.set(String(c), c);
      r = String(r); c = String(c);
      rowLabels.add(r); colLabels.add(c);
      if (!groups.has(r)) groups.set(r, new Map());
      const group = groups.get(r);
      if (!group.has(c)) group.set(c, []);
      group.get(c).push(number(record[ix.Value]));
    }
    const rows = sortLabels([...rowLabels], s.rowOrder, true);
    const cols = sortLabels([...colLabels], s.columnOrder, true);
    const values = rows.map(r => cols.map(c => {
      const entries = groups.get(r).get(c) || [];
      if (entries.length > 1) throw new Error('More than one value for ' + r + ' / ' + c + '. Aggregate the Value measure by both dimensions in Zoho.');
      const present = entries.filter(v => v !== null);
      if (!present.length) return null;
      return present[0];
    }));
    const totals = values.map(row => {
      const present = row.filter(v => v !== null);
      if (!present.length || (s.requireComplete && present.length !== cols.length)) return null;
      return sum(present);
    });
    const summaries = cols.map((c,i) => stats(values.map(row => row[i])));
    return {s, ix, ui:utilityColumns(meta || {}), rows, cols, values, totals, summaries, totalStats: stats(totals), rowRaw, colRaw};
  }
  function format(value, s, index) {
    if (value === null) return '—';
    if (s.valueFormat === 'Zoho column format' && typeof ZAViz_Utils !== 'undefined' && ZAViz_Utils.getFormattedValue) {
      const formatted = zohoFormatted(index, value);
      if (formatted !== null) return formatted;
    }
    const percent = ['Percent points','Percent fraction'].includes(s.valueFormat);
    const v = value * (s.valueFormat === 'Percent fraction' ? 100 : 1);
    const rounded = Number(v.toFixed(s.decimals)) || 0;
    return (rounded > 0 ? '+' : '') + rounded.toLocaleString('en-US', {minimumFractionDigits: s.decimals, maximumFractionDigits: s.decimals}) + (percent ? '%' : '');
  }
  const css = `
    .shm-root{box-sizing:border-box;font:12px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;width:100%;height:100%;min-height:150px;display:flex;flex-direction:column;color:#24333b;background:#fff}
    .shm-root *{box-sizing:border-box}.shm-scroll{overflow:auto;flex:1;min-height:0;border:1px solid #dce3e7;border-radius:7px}
    .shm-root table{border-collapse:separate;border-spacing:0;width:100%;font-variant-numeric:tabular-nums;white-space:nowrap}
    .shm-root th,.shm-root td{height:36px;padding:7px 9px;border-bottom:1px solid #e2e7eb;text-align:right;min-width:70px}
    .shm-root th{font-weight:var(--shm-weight,500)}.shm-root td{color:var(--shm-cell-fg,#24333b);text-align:var(--shm-label-align,right);vertical-align:middle}.shm-root tr:last-child>*{border-bottom:0}
    .shm-root .shm-axis{background:var(--shm-bg);color:var(--shm-fg);text-align:center;font-weight:var(--shm-weight,600);letter-spacing:.02em}
    .shm-root .shm-label{min-width:112px;max-width:240px;white-space:normal;overflow-wrap:anywhere;text-align:left;background:var(--shm-bg);color:var(--shm-fg)}
    .shm-root .shm-left{position:sticky;left:0;z-index:2}.shm-root .shm-right{position:sticky;right:0;z-index:2}
    .shm-root .shm-summary>*{background:var(--shm-bg)}.shm-root .shm-summary .shm-label{font-weight:var(--shm-weight,600)}
    .shm-root .shm-summary-end>*{border-bottom:2px solid #bfcbd1}.shm-root .shm-total{border-left:2px solid #ccd6da;font-weight:var(--shm-weight,600)}
    .shm-root .shm-counts{display:flex;justify-content:var(--shm-label-justify,flex-end);gap:8px}
    .shm-root.shm-font-advanced .shm-advanced,.shm-root.shm-font-advanced .shm-advanced>*{font-family:var(--shm-advanced-family);font-size:var(--shm-advanced-size);font-weight:var(--shm-advanced-weight);font-style:var(--shm-advanced-style);color:var(--shm-advanced-color)}
    .shm-root td[data-cell]:hover{outline:2px solid #415b68;outline-offset:-2px}.shm-root td[role=button]{cursor:pointer}
    .shm-root td[role=button]:focus-visible{outline:3px solid #1b75d0;outline-offset:-3px}
    .shm-root .shm-missing{background:#f4f6f7;color:#8b969d}.shm-root .shm-footer{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;padding:13px 1px 0;font-size:10px;color:var(--shm-fg)}
    .shm-root .shm-legend{display:flex;align-items:center;gap:8px}.shm-root .shm-ramp{width:110px;height:7px;border-radius:5px}
    .shm-root .shm-message{padding:24px;background:var(--shm-bg);color:var(--shm-fg)}.shm-root.shm-compact th,.shm-root.shm-compact td{height:29px;padding:5px 9px}
  `;
  function render(container, data, meta) {
    meta = meta || {};
    const doc = container.ownerDocument;
    const root = doc.createElement('div'); root.className = 'shm-root';
    const bg = themeColor('background', '#ffffff'), fg = themeColor('fontColor', '#24333b');
    root.style.setProperty('--shm-bg', bg); root.style.setProperty('--shm-fg', fg);
    root.style.backgroundColor = bg;
    const style = doc.createElement('style'); style.textContent = css; root.appendChild(style);
    container.replaceChildren(root);
    const el = (tag, text, cls) => { const n = doc.createElement(tag); if (text != null) n.textContent = text; if (cls) n.className = cls; return n; };
    let m, stops;
    const signature = JSON.stringify((meta.columns || []).map(c => [c.dropBoxName,c.dataindex]));
    const previous = renderSettings.get(container);
    const supplied = settingInput(meta.customSettings);
    const saved = previous && previous.signature === signature ? previous.input : {};
    const input = Object.assign({}, saved, supplied);
    renderSettings.set(container, {signature,input});
    try { m = model(data, meta, input); stops = gradientStops(m.s); }
    catch (error) { const message = el('div', error.message, 'shm-message'); message.setAttribute('role','alert'); root.appendChild(message); return {error: error.message}; }
    const {s,rows,cols,values,totals} = m;
    root.style.setProperty('--shm-label-align',s.labelAlignment.toLowerCase());
    root.style.setProperty('--shm-label-justify',{Left:'flex-start',Center:'center',Right:'flex-end'}[s.labelAlignment]);
    function font(prefix) {
      const advanced = prefix === 'advanced';
      const key = name => advanced ? prefix + name[0].toUpperCase() + name.slice(1) : name;
      const weight = s[key('fontStyle')].includes('Bold') ? '700' : '400';
      const italic = s[key('fontStyle')].includes('Italic') ? 'italic' : 'normal';
      if (advanced) {
        root.classList.add('shm-font-advanced');
        for (const [name,value] of Object.entries({family:fontFamilyCSS(s.advancedFontFamily),size:s.advancedFontSize+'px',weight,style:italic,color:s.advancedFontColor})) root.style.setProperty('--shm-advanced-'+name,value);
      } else {
        root.classList.add('shm-font-custom');
        Object.assign(root.style,{fontFamily:fontFamilyCSS(s.fontFamily),fontSize:s.fontSize+'px',fontWeight:weight,fontStyle:italic});
        root.style.setProperty('--shm-weight',weight); root.style.setProperty('--shm-fg',s.fontColor); root.style.setProperty('--shm-cell-fg',s.fontColor);
      }
    }
    font(''); font('advanced');
    if (!rows.length) { root.appendChild(el('div','No data to display. Map Rows, Columns, and Value, or adjust your filters.','shm-message')); return m; }
    root.classList.toggle('shm-compact',s.compact);
    const hasTotal = s.totalPosition !== 'Hidden';
    const displayCols = cols.map((label,i) => ({label,i,total:false}));
    if (hasTotal) displayCols[s.totalPosition === 'First' ? 'unshift' : 'push']({label:s.totalTitle,total:true});
    const scale = gradientScale(values,s,stops), totalScale = gradientScale([totals],s,stops);
    const scroll = el('div',null,'shm-scroll'); scroll.tabIndex = 0; scroll.setAttribute('role','region'); scroll.setAttribute('aria-label','Seasonality heat map, scroll to explore');
    const table = el('table'); table.setAttribute('aria-label','Seasonality heat map');
    const labelClass = 'shm-label ' + (s.rowAxis === 'Right' ? 'shm-right' : 'shm-left');
    const rowRole = s.transpose ? 'Columns' : 'Rows', colRole = s.transpose ? 'Rows' : 'Columns';
    const descriptor = role => columnDescriptor(meta,role);
    const rowText = new Map(rows.map(key => [key,dimensionLabel(m.rowRaw.get(key), descriptor(rowRole), m.ui[rowRole])]));
    const colText = new Map(cols.map(key => [key,dimensionLabel(m.colRaw.get(key), descriptor(colRole), m.ui[colRole])]));
    const rowLabel = key => rowText.get(key), colLabel = key => colText.get(key);
    function row(label, cells, cls, axis) {
      const tr = el('tr',null,cls), th = el('th',label,axis ? 'shm-axis '+labelClass : labelClass); th.scope = axis ? 'col' : 'row';
      if (s.rowAxis !== 'Right') tr.appendChild(th);
      cells.forEach(cell => tr.appendChild(cell));
      if (s.rowAxis === 'Right') tr.appendChild(th);
      return tr;
    }
    const sourceRowTitle = s.rowTitle || columnTitle(descriptor('Rows'),'Rows');
    const sourceColTitle = s.columnTitle || columnTitle(descriptor('Columns'),'Columns');
    const axisTitle = (s.transpose ? sourceColTitle : sourceRowTitle) + ' / ' + (s.transpose ? sourceRowTitle : sourceColTitle);
    const header = row(axisTitle,displayCols.map(c => {const th=el('th',c.total?c.label:colLabel(c.label),'shm-axis'+(c.total?' shm-total shm-advanced':''));th.scope='col';return th;}),'',true);
    if (s.columnAxis !== 'Bottom') { const head=el('thead');head.appendChild(header);table.appendChild(head); }
    const body = el('tbody');
    const summaryDefs = [['PositiveNegative','positiveNegativeTitle',null],['Average','averageTitle','average'],['Median','medianTitle','median'],['Sum','sumTitle','sum']].filter(([key]) => s['show'+key]);
    summaryDefs.forEach(([key,title,field],n) => {
      const cells = displayCols.map(c => {
        const a = c.total ? m.totalStats : m.summaries[c.i];
        const td=el('td',null,c.total?'shm-total shm-advanced':'');
        if (key === 'PositiveNegative' && a.n) {
          const span=el('span',null,'shm-counts');
          span.append(el('span','▲ '+a.positive,'shm-pos'),el('span','▼ '+a.negative,'shm-neg'));td.appendChild(span);
          td.setAttribute('aria-label',a.positive+' positive, '+a.negative+' negative, '+a.zero+' zero');
        } else { td.textContent = format(a[field] == null ? null : a[field],s,m.ui.Value);td.classList.add(a[field]>0?'shm-pos':a[field]<0?'shm-neg':'shm-neutral'); }
        td.title = a.n+' non-missing values; '+a.zero+' zero values. '+(c.total?'Summary of row totals.':'Summary of displayed column cells.');
        return td;
      });
      body.appendChild(row(s[title],cells,'shm-summary shm-advanced'+(n===summaryDefs.length-1?' shm-summary-end':'')));
    });
    rows.forEach((label,r) => {
      const cells=displayCols.map(c => {
        const value=c.total?totals[r]:values[r][c.i];
        const formatted = format(value,s,m.ui.Value);
        const td=el('td',s.showDataLabels?formatted:'',(c.total?'shm-total shm-advanced ':'')+(value===null?'shm-missing':''));
        td.setAttribute('aria-label', rowLabel(label)+' · '+(c.total?c.label:colLabel(c.label))+': '+formatted);
        td.dataset.cell='true';
        if (value!==null) td.style.backgroundColor=(c.total?totalScale:scale).color(value);
        td.title=td.getAttribute('aria-label')+(c.total?' (Sum of available cells'+(s.requireComplete?'; complete rows only':'')+')':'');
        if (s.enableDrillDown && !c.total && value!==null && typeof ZAViz_ActionsAPI !== 'undefined' && typeof ZAViz_ActionsAPI.showInteractionMenu === 'function') {
          const clicked={};clicked[m.ui.Rows+1]=s.transpose?m.colRaw.get(c.label):m.rowRaw.get(label);clicked[m.ui.Columns+1]=s.transpose?m.rowRaw.get(label):m.colRaw.get(c.label);clicked[m.ui.Value+1]=value;
          td.setAttribute('role','button');td.tabIndex=0;
          const open=event=>{
            // Also guard detached cells whose handlers were created before a refresh disabled drilling.
            const current = renderSettings.get(container);
            if (!current || !settings(current.input).enableDrillDown || !root.contains(td) || root.parentElement !== container) return;
            const rect=td.getBoundingClientRect();
            try { ZAViz_ActionsAPI.showInteractionMenu(clicked,{x:event.clientX||rect.left,y:event.clientY||rect.top}); }
            catch (_) { /* The host action API can be unavailable in embedded views. */ }
          };
          td.addEventListener('click',open);td.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();open(event);}});
        }
        return td;
      });
      body.appendChild(row(rowLabel(label),cells));
    });
    table.appendChild(body);
    if(s.columnAxis==='Bottom'){const foot=el('tfoot');foot.appendChild(header);table.appendChild(foot);}
    scroll.appendChild(table);root.appendChild(scroll);
    const footer=el('div',null,'shm-footer');
    footer.appendChild(el('span',rows.length+' rows · '+cols.length+' columns · Missing values excluded'+(hasTotal?' · Totals: sum':'')));
    if(s.showLegend){const legend=el('div',null,'shm-legend');legend.append(el('span',format(scale.min,s,m.ui.Value)));const ramp=el('span',null,'shm-ramp');ramp.style.background=scale.legend;ramp.dataset.colorCount=scale.count||'Automatic';legend.append(ramp,el('span',format(scale.max,s,m.ui.Value)));legend.title=(scale.count?scale.count+' color bands.':'Continuous gradient.')+' Lowest to highest displayed cell value. Total column uses its own range.';footer.appendChild(legend);}
    root.appendChild(footer);return m;
  }
  return {defaults, settings, model, stats, format, dimensionLabel, gradientStops, gradientScale, parseColor, columnTitle, fontFamilyCSS, render};
})();
if (typeof module !== 'undefined' && module.exports) module.exports = SeasonalityHeatMap;

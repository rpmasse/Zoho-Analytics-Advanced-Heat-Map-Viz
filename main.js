/* Seasonality Heat Map — Zoho Analytics custom visualization. No dependencies. */
function generateCustomVisual(container, data, metaData) {
  return SeasonalityHeatMap.render(container, data, metaData || {});
}

var SeasonalityHeatMap = (function () {
  'use strict';
  const defaults = {
    columnAxis: 'Top', rowAxis: 'Left', transpose: false,
    columnOrder: 'Calendar / ascending', rowOrder: 'Descending',
    totalPosition: 'Last', totalTitle: 'Total', totalMethod: 'Sum', requireComplete: false,
    showAverage: true, averageTitle: 'Average', showMedian: true, medianTitle: 'Median',
    showSum: false, sumTitle: 'Sum', showPositiveNegative: true, positiveNegativeTitle: 'Up / Down',
    valueFormat: 'Percent points', decimals: '2', duplicateMethod: 'Error',
    positiveColor: '#129b89', negativeColor: '#e46177', showLegend: true, compact: false
  };
  const months = ['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];
  function bool(value) { return value === true || value === 'true'; }
  function settings(input) {
    const out = Object.assign({}, defaults, input || {});
    for (const key of Object.keys(defaults)) if (typeof defaults[key] === 'boolean') out[key] = bool(out[key]);
    out.decimals = Math.max(0, Math.min(6, Number.isFinite(Number(out.decimals)) ? Math.trunc(Number(out.decimals)) : 2));
    for (const key of ['positiveColor','negativeColor']) if (!/^#[\da-f]{6}$/i.test(out[key])) out[key] = defaults[key];
    for (const key of ['totalTitle','averageTitle','medianTitle','sumTitle','positiveNegativeTitle']) out[key] = String(out[key] || defaults[key]);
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
    if (order === 'Source order') return labels;
    function month(v) {
      const str = String(v).trim().toLowerCase();
      if (/^(0?[1-9]|1[0-2])$/.test(str)) return Number(str) - 1;
      return months.indexOf(str.slice(0, 3));
    }
    const isMonths = calendar && labels.every(x => month(x) >= 0);
    return labels.sort((a, b) => (order === 'Descending' ? -1 : 1) *
      (isMonths ? month(a) - month(b) : String(a).localeCompare(String(b), undefined, {numeric: true, sensitivity: 'base'})));
  }
  function columns(meta) {
    const cols = meta.columns || [];
    const result = {};
    for (const [name, fallback] of [['Rows',0],['Columns',1],['Value',2]]) {
      const match = cols.find(c => c.dropBoxName === name);
      if (cols.length && !match) throw new Error('Map one column into each drop area: Rows, Columns, and Value.');
      const index = match ? Number(match.dataindex) : fallback;
      if (!Number.isInteger(index) || index < 0) throw new Error('The mapped column metadata has an invalid dataindex.');
      result[name] = index;
    }
    return result;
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
      if (entries.length > 1 && s.duplicateMethod === 'Error') throw new Error('More than one value for ' + r + ' / ' + c + '. Aggregate in Zoho or select a duplicate-cell rule.');
      const present = entries.filter(v => v !== null);
      if (!present.length) return null;
      return s.duplicateMethod === 'Average' ? sum(present) / present.length : sum(present);
    }));
    const totals = values.map(row => {
      const present = row.filter(v => v !== null);
      if (!present.length || (s.requireComplete && present.length !== cols.length)) return null;
      if (s.totalMethod === 'Compound return') {
        if (!['Percent points','Percent fraction'].includes(s.valueFormat)) throw new Error('Compound return requires Percent points or Percent fraction formatting.');
        const divisor = s.valueFormat === 'Percent fraction' ? 1 : 100;
        if (present.some(v => v < -divisor)) throw new Error('Compounded returns cannot contain a loss below -100%.');
        const total = (present.reduce((a,v) => a * (1 + v / divisor), 1) - 1) * divisor;
        if (!Number.isFinite(total)) throw new Error('The compounded total exceeds the supported numeric range.');
        return total;
      }
      return sum(present);
    });
    const summaries = cols.map((c,i) => stats(values.map(row => row[i])));
    return {s, ix, rows, cols, values, totals, summaries, totalStats: stats(totals), rowRaw, colRaw};
  }
  function format(value, s, index) {
    if (value === null) return '—';
    if (s.valueFormat === 'Zoho column format' && typeof ZAViz_Utils !== 'undefined' && ZAViz_Utils.getFormattedValue) {
      try { return String(ZAViz_Utils.getFormattedValue(index + 1, value)); } catch (_) { /* fallback below */ }
    }
    const percent = ['Percent points','Percent fraction'].includes(s.valueFormat);
    const v = value * (s.valueFormat === 'Percent fraction' ? 100 : 1);
    const rounded = Number(v.toFixed(s.decimals)) || 0;
    return (rounded > 0 ? '+' : '') + rounded.toLocaleString('en-US', {minimumFractionDigits: s.decimals, maximumFractionDigits: s.decimals}) + (percent ? '%' : '');
  }
  function blend(color, strength) {
    return 'rgb(' + [1,3,5].map(i => Math.round(255 + (parseInt(color.slice(i,i+2),16) - 255) * strength)).join(',') + ')';
  }
  const css = `
    .shm-root{box-sizing:border-box;font:12px/1.4 -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;width:100%;height:100%;min-height:150px;display:flex;flex-direction:column;color:#24333b;background:#fff}
    .shm-root *{box-sizing:border-box}.shm-scroll{overflow:auto;flex:1;min-height:0;border:1px solid #dce3e7;border-radius:7px}
    .shm-root table{border-collapse:separate;border-spacing:0;width:100%;font-variant-numeric:tabular-nums;white-space:nowrap}
    .shm-root th,.shm-root td{height:36px;padding:7px 12px;border-bottom:1px solid #e2e7eb;text-align:right;min-width:76px}
    .shm-root th{font-weight:500}.shm-root td{color:#24333b}.shm-root tr:last-child>*{border-bottom:0}
    .shm-root .shm-axis{background:var(--shm-bg);color:var(--shm-fg);text-align:center;font-size:11px;font-weight:600;letter-spacing:.02em}
    .shm-root .shm-label{min-width:112px;max-width:240px;white-space:normal;overflow-wrap:anywhere;text-align:left;background:var(--shm-bg);color:var(--shm-fg)}
    .shm-root .shm-left{position:sticky;left:0;z-index:2}.shm-root .shm-right{position:sticky;right:0;z-index:2}
    .shm-root .shm-summary>*{background:var(--shm-bg)}.shm-root .shm-summary .shm-label{font-weight:600}
    .shm-root .shm-summary-end>*{border-bottom:2px solid #bfcbd1}.shm-root .shm-total{border-left:2px solid #ccd6da;font-weight:600}
    .shm-root .shm-pos{color:#007866}.shm-root .shm-neg{color:#c4314f}.shm-root .shm-neutral{color:#62717b}
    .shm-root .shm-counts{display:flex;justify-content:flex-end;gap:8px;font-size:11px}
    .shm-root td[data-cell]:hover{outline:2px solid #415b68;outline-offset:-2px}.shm-root td[role=button]{cursor:pointer}
    .shm-root td[role=button]:focus-visible{outline:3px solid #1b75d0;outline-offset:-3px}
    .shm-root .shm-missing{background:#f4f6f7;color:#8b969d}.shm-root .shm-footer{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;padding:13px 1px 0;font-size:10px;color:var(--shm-fg)}
    .shm-root .shm-legend{display:flex;align-items:center;gap:8px}.shm-root .shm-ramp{width:110px;height:7px;border-radius:5px}
    .shm-root .shm-message{padding:24px;background:var(--shm-bg);color:var(--shm-fg)}.shm-root.shm-compact th,.shm-root.shm-compact td{height:29px;padding:5px 9px}
  `;
  function render(container, data, meta) {
    const doc = container.ownerDocument;
    const root = doc.createElement('div'); root.className = 'shm-root';
    let bg = '#fff', fg = '#24333b';
    if (typeof ZAViz_Utils !== 'undefined' && ZAViz_Utils.getSuitableStyle) {
      try { bg = ZAViz_Utils.getSuitableStyle('backgroundColor') || bg; fg = ZAViz_Utils.getSuitableStyle('fontColor') || fg; } catch (_) { /* standalone */ }
    }
    root.style.setProperty('--shm-bg', bg); root.style.setProperty('--shm-fg', fg);
    root.style.backgroundColor = bg;
    const style = doc.createElement('style'); style.textContent = css; root.appendChild(style);
    container.replaceChildren(root);
    const el = (tag, text, cls) => { const n = doc.createElement(tag); if (text != null) n.textContent = text; if (cls) n.className = cls; return n; };
    let m;
    try { m = model(data, meta, meta.customSettings); }
    catch (error) { const message = el('div', error.message, 'shm-message'); message.setAttribute('role','alert'); root.appendChild(message); return {error: error.message}; }
    const {s,rows,cols,values,totals} = m;
    if (!rows.length) { root.appendChild(el('div','No data to display. Map Rows, Columns, and Value, or adjust your filters.','shm-message')); return m; }
    root.classList.toggle('shm-compact',s.compact);
    const hasTotal = s.totalPosition !== 'Hidden';
    const displayCols = cols.map((label,i) => ({label,i,total:false}));
    if (hasTotal) displayCols[s.totalPosition === 'First' ? 'unshift' : 'push']({label:s.totalTitle,total:true});
    const maximum = Math.max(0,...values.flat().filter(v => v !== null).map(Math.abs));
    const totalMax = Math.max(0,...totals.filter(v => v !== null).map(Math.abs));
    const scroll = el('div',null,'shm-scroll'); scroll.tabIndex = 0; scroll.setAttribute('role','region'); scroll.setAttribute('aria-label','Seasonality heat map, scroll to explore');
    const table = el('table'); table.setAttribute('aria-label','Seasonality heat map');
    const labelClass = 'shm-label ' + (s.rowAxis === 'Right' ? 'shm-right' : 'shm-left');
    function row(label, cells, cls, axis) {
      const tr = el('tr',null,cls), th = el('th',label,axis ? 'shm-axis '+labelClass : labelClass); th.scope = axis ? 'col' : 'row';
      if (s.rowAxis !== 'Right') tr.appendChild(th);
      cells.forEach(cell => tr.appendChild(cell));
      if (s.rowAxis === 'Right') tr.appendChild(th);
      return tr;
    }
    const rowName = (meta.columns || []).find(c => c.dropBoxName === (s.transpose ? 'Columns' : 'Rows'));
    const colName = (meta.columns || []).find(c => c.dropBoxName === (s.transpose ? 'Rows' : 'Columns'));
    const axisTitle = (rowName && rowName.columnname || 'Rows') + ' / ' + (colName && colName.columnname || 'Columns');
    const header = row(axisTitle,displayCols.map(c => {const th=el('th',c.label,'shm-axis'+(c.total?' shm-total':''));th.scope='col';return th;}),'',true);
    if (s.columnAxis !== 'Bottom') { const head=el('thead');head.appendChild(header);table.appendChild(head); }
    const body = el('tbody');
    const summaryDefs = [['PositiveNegative','positiveNegativeTitle',null],['Average','averageTitle','average'],['Median','medianTitle','median'],['Sum','sumTitle','sum']].filter(([key]) => s['show'+key]);
    summaryDefs.forEach(([key,title,field],n) => {
      const cells = displayCols.map(c => {
        const a = c.total ? m.totalStats : m.summaries[c.i];
        const td=el('td',null,c.total?'shm-total':'');
        if (key === 'PositiveNegative' && a.n) {
          const span=el('span',null,'shm-counts');
          span.append(el('span','▲ '+a.positive,'shm-pos'),el('span','▼ '+a.negative,'shm-neg'));td.appendChild(span);
          td.setAttribute('aria-label',a.positive+' positive, '+a.negative+' negative, '+a.zero+' zero');
        } else { td.textContent = format(a[field] == null ? null : a[field],s,m.ix.Value);td.classList.add(a[field]>0?'shm-pos':a[field]<0?'shm-neg':'shm-neutral'); }
        td.title = a.n+' non-missing values; '+a.zero+' zero values. '+(c.total?'Summary of row totals.':'Summary of displayed column cells.');
        return td;
      });
      body.appendChild(row(s[title],cells,'shm-summary'+(n===summaryDefs.length-1?' shm-summary-end':'')));
    });
    rows.forEach((label,r) => {
      const cells=displayCols.map(c => {
        const value=c.total?totals[r]:values[r][c.i];
        const td=el('td',format(value,s,m.ix.Value),(c.total?'shm-total ':'')+(value===null?'shm-missing':''));
        td.dataset.cell='true';
        if (value!==null) {const max=c.total?totalMax:maximum;td.style.backgroundColor=blend(value<0?s.negativeColor:s.positiveColor,value===0?0:0.09+0.43*(max?Math.min(1,Math.abs(value)/max):0));}
        td.title=label+' · '+c.label+': '+td.textContent+(c.total?' ('+s.totalMethod+' of available cells'+(s.requireComplete?'; complete rows only':'')+')':'');
        if (!c.total && value!==null && typeof ZAViz_ActionsAPI !== 'undefined' && typeof ZAViz_ActionsAPI.showInteractionMenu === 'function') {
          const clicked={};clicked[m.ix.Rows+1]=s.transpose?m.colRaw.get(c.label):m.rowRaw.get(label);clicked[m.ix.Columns+1]=s.transpose?m.rowRaw.get(label):m.colRaw.get(c.label);clicked[m.ix.Value+1]=value;
          // Merged duplicate cells do not represent one Zoho point.
          if (s.duplicateMethod === 'Error') {
            td.setAttribute('role','button');td.tabIndex=0;
            const open=event=>{const rect=td.getBoundingClientRect();ZAViz_ActionsAPI.showInteractionMenu(clicked,{x:event.clientX||rect.left,y:event.clientY||rect.top});};
            td.addEventListener('click',open);td.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();open(event);}});
          }
        }
        return td;
      });
      body.appendChild(row(label,cells));
    });
    table.appendChild(body);
    if(s.columnAxis==='Bottom'){const foot=el('tfoot');foot.appendChild(header);table.appendChild(foot);}
    scroll.appendChild(table);root.appendChild(scroll);
    const footer=el('div',null,'shm-footer');
    footer.appendChild(el('span',rows.length+' rows · '+cols.length+' columns · Missing values excluded'+(hasTotal?' · Totals: '+s.totalMethod.toLowerCase():'')));
    if(s.showLegend){const legend=el('div',null,'shm-legend');legend.append(el('span',format(-maximum,s,m.ix.Value)));const ramp=el('span',null,'shm-ramp');ramp.style.background='linear-gradient(to right,'+blend(s.negativeColor,.52)+',#fff,'+blend(s.positiveColor,.52)+')';legend.append(ramp,el('span',format(maximum,s,m.ix.Value)));legend.title='Cell colors centered on zero. Total column uses its own scale.';footer.appendChild(legend);}
    root.appendChild(footer);return m;
  }
  return {defaults, settings, model, stats, format, render};
})();
if (typeof module !== 'undefined' && module.exports) module.exports = SeasonalityHeatMap;

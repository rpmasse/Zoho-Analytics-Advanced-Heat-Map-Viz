const test = require('node:test');
const assert = require('node:assert/strict');
const heatmap = require('../main.js');
const model = (data, settings = {}, meta = {}) => heatmap.model(data, meta, {valueFormat:'Percent points',...settings});

test('summary statistics exclude missing cells and keep zeros', () => {
  assert.deepEqual(heatmap.stats([null, -2, 0, 4, 8]), {n:4,sum:10,average:2.5,median:2,positive:2,negative:1,zero:1});
  assert.equal(heatmap.stats([3,1,2]).median, 2);
  assert.equal(heatmap.stats([null]).sum, null);
});
test('calendar order, row order, missing cells and independent totals', () => {
  const m = model([[2024,'Dec',4],[2025,'Jan',0],[2024,'Jan',-2],[2025,'Feb',null]]);
  assert.deepEqual(m.rows,['2025','2024']);
  assert.deepEqual(m.cols,['Jan','Feb','Dec']);
  assert.deepEqual(m.values,[[0,null,null],[-2,null,4]]);
  assert.deepEqual(m.totals,[0,2]);
  assert.equal(m.summaries[0].average,-1);
  assert.equal(m.summaries[1].n,0);
  assert.equal(m.totalStats.sum,2);
});
test('totals always sum cells, ignoring removed calculation choices in older reports', () => {
  const rows=[[2025,'Jan',10],[2025,'Feb',-10]];
  assert.equal(model(rows).totals[0],0);
  assert.equal(model(rows,{totalMethod:'Compound return'}).totals[0],0);
  assert.equal(model([[2025,'Jan',.1],[2025,'Feb',.2]],{totalMethod:'Compound return',valueFormat:'Percent fraction'}).totals[0],.1+.2);
  assert.equal(model([[2025,'Jan',-100],[2025,'Feb',10]],{totalMethod:'Compound return'}).totals[0],-90);
  assert.equal(model(rows,{totalMethod:'Compound return',valueFormat:'Number'}).totals[0],0);
});
test('incomplete totals can be included or excluded without treating zero as missing', () => {
  const rows=[[2025,'Jan',0],[2025,'Feb',null],[2024,'Jan',2],[2024,'Feb',3]];
  assert.deepEqual(model(rows).totals,[0,5]);
  assert.deepEqual(model(rows,{requireComplete:true}).totals,[null,5]);
  assert.equal(model([[1,'Jan',null]]).totals[0],null);
});
test('mapping honors dataindex rather than assuming column order', () => {
  const meta={columns:[{dropBoxName:'Rows',dataindex:2},{dropBoxName:'Columns',dataindex:0},{dropBoxName:'Value',dataindex:1}]};
  assert.deepEqual(model([['Jan',3,2025]],{},meta).values,[[3]]);
  assert.throws(()=>model([],{}, {columns:[{dropBoxName:'Other',dataindex:0}]}),/Map one column/);
});
test('duplicate cells require aggregation in Zoho, including on older reports', () => {
  const rows=[[1,'Jan',2],[1,'Jan',4],[1,'Jan',null]];
  assert.throws(()=>model(rows),/More than one value/);
  assert.throws(()=>model(rows,{duplicateMethod:'Sum'}),/Aggregate the Value measure/);
  assert.throws(()=>model(rows,{duplicateMethod:'Average'}),/Aggregate the Value measure/);
});
test('transposing recomputes summaries and totals over displayed cells', () => {
  const m=model([[2025,'Jan',1],[2025,'Feb',2],[2024,'Jan',3],[2024,'Feb',4]], {transpose:true,rowOrder:'Ascending'});
  assert.deepEqual(m.rows,['Jan','Feb']);
  assert.deepEqual(m.cols,['2024','2025']);
  assert.deepEqual(m.totals,[4,6]);
  assert.deepEqual(m.summaries.map(s=>s.sum),[7,3]);
});
test('invalid numeric input and missing categories are visible errors', () => {
  for(const value of ['5%',NaN,Infinity,{},true]) assert.throws(()=>model([[1,'Jan',value]]),/numbers/);
  assert.throws(()=>model([[null,'Jan',1]]),/labels cannot/);
  assert.throws(()=>model([[1,'Jan']]),/Each data row/);
  assert.equal(model([[1,'Jan','  ']]).values[0][0],null);
  assert.equal(model([[1,'Jan','0']]).values[0][0],0);
});
test('formatting normalizes rounded negative zero and percent scale', () => {
  const s=heatmap.settings({valueFormat:'Percent points'});
  assert.equal(heatmap.format(-.00001,s,2),'0.00%');
  assert.equal(heatmap.format(.05,heatmap.settings({valueFormat:'Percent fraction'}),2),'+5.00%');
  assert.equal(heatmap.format(null,s,2),'—');
  assert.equal(heatmap.settings({showAverage:'false'}).showAverage,false);
});
test('sorts ascending/descending and migrates removed source order', () => {
  const rows=[[2,'12',1],[1,'2',2],[3,'1',3]];
  assert.deepEqual(model(rows).cols,['1','2','12']);
  const m=model(rows,{rowOrder:'Source order',columnOrder:'Source order'});
  assert.deepEqual(m.rows,['3','2','1']);
  assert.deepEqual(m.cols,['1','2','12']);
  assert.deepEqual(model(rows,{columnOrder:'Descending'}).cols,['12','2','1']);
});

test('timestamp year and month buckets display dates instead of epoch milliseconds', () => {
  assert.equal(heatmap.dimensionLabel(1767225600000,{operation:'YEAR'},0),'2026');
  assert.equal(heatmap.dimensionLabel(1735689600000,{operation:'YEAR'},0),'2025');
  assert.equal(heatmap.dimensionLabel(1767225600000,{operation:'MONTH'},1),'January');
  assert.equal(heatmap.dimensionLabel(2026,{operation:'YEAR'},0),'2026');
  assert.equal(heatmap.dimensionLabel(1767225600000,{operation:'GROUPBY'},0),'1767225600000');
});
test('both dimensions use native short/long formatting with one-based utility indices', () => {
  const calls=[];
  global.ZAViz_Utils={getFormattedValue:(index,value)=>{calls.push([index,value]);return index===1?'2026':index===2?'September':'USD 12.00';}};
  try {
    assert.equal(heatmap.dimensionLabel(1767225600000,{operation:'YEAR'},0),'2026');
    assert.equal(heatmap.dimensionLabel(1788220800000,{operation:'MONTH'},1),'September');
    assert.equal(heatmap.format(12,heatmap.settings({}),2),'USD 12.00');
    assert.deepEqual(calls,[[1,1767225600000],[2,1788220800000],[3,12]]);
    global.ZAViz_Utils.getFormattedValue=(_,value)=>String(value);
    assert.equal(heatmap.dimensionLabel(1767225600000,{operation:'YEAR'},0),'2026');
    global.ZAViz_Utils.getFormattedValue=()=>{throw new Error('unavailable');};
    assert.equal(heatmap.dimensionLabel('Actual dimension value',{},1),'Actual dimension value');
  } finally {delete global.ZAViz_Utils;}
});
test('blank titles remain blank and title IDs migrate without resetting', () => {
  const s=heatmap.settings({totalTitle:'',averageTitle:'Mean',columnOrder:'Calendar / ascending'});
  assert.equal(s.totalTitle,'');assert.equal(s.averageTitle,'Mean');
  assert.equal(s.palette,'Zoho palette');assert.equal(s.columnOrder,'Ascending');
  assert.equal(heatmap.settings({averageTitle:undefined}).averageTitle,'Average');
});
test('manifest exposes only requested menus and sorting choices', () => {
  const manifest=require('../ZAViz_Manifest.json');
  assert.deepEqual(Object.keys(manifest.settings),['Format','Axes','Advanced','Palette']);
  const all=Object.values(manifest.settings).flat();
  assert.equal(new Set(all.map(s=>s.uniqueName)).size,all.length);
  assert.ok(!all.some(s=>['totalMethod','duplicateMethod','fontMode','advancedFontMode','positiveColor','negativeColor','colorSource'].includes(s.uniqueName)));
  assert.equal(manifest.settings.Advanced.find(s=>s.uniqueName==='showPositiveNegative').label,'Comparison');
  for(const key of ['rowOrder','columnOrder']) assert.deepEqual(all.find(s=>s.uniqueName===key).options,['Ascending','Descending']);
  assert.equal(manifest.settings.Axes.find(s=>s.uniqueName==='valueFormat').label,'Data Label');
  for(const key of ['totalTitle','averageTitle','medianTitle','sumTitle','positiveNegativeTitle','advancedFontFamily']) assert.ok(manifest.settings.Advanced.some(s=>s.uniqueName===key));
  assert.ok(manifest.settings.Format.some(s=>s.uniqueName==='rowTitle'));
  assert.ok(manifest.settings.Format.some(s=>s.uniqueName==='columnTitle'));
  const families=['Default','SansSerif','Serif','Arial','Courier New','Georgia','Tahoma','Times New Roman','Trebuchet','Verdana','Comic Sans MS','Lato','Puvi'];
  for (const key of ['fontFamily','advancedFontFamily']) assert.deepEqual(all.find(s=>s.uniqueName===key).options,families);
  for(const family of families){
    assert.equal(heatmap.settings({fontFamily:family}).fontFamily,family);
    assert.equal(heatmap.settings({advancedFontFamily:family}).advancedFontFamily,family);
  }
  assert.equal(heatmap.settings({fontFamily:'Trebuchet MS'}).fontFamily,'Trebuchet');
  assert.equal(heatmap.fontFamilyCSS('Default'),'inherit');
  assert.equal(heatmap.fontFamilyCSS('SansSerif'),'sans-serif');
  assert.equal(heatmap.fontFamilyCSS('Serif'),'serif');
  assert.ok(heatmap.fontFamilyCSS('Puvi').includes('Zoho_Puvi_Regular'));
});

test('native RGBA palette arrays preserve all valid colors, including alpha and sparse entries', () => {
  global.ZAViz_Utils={getSuitableStyle:key=>key==='legendColor'?['rgba(10,20,30,1)',null,'rgba(40,50,60,0.5)',undefined,'#789']:null};
  try {
    assert.deepEqual(heatmap.gradientStops(heatmap.settings({})),[[10,20,30,1],[40,50,60,.5],[119,136,153,1]]);
    global.ZAViz_Utils.getSuitableStyle=()=>['invalid',null];
    assert.equal(heatmap.gradientStops(heatmap.settings({})).length,5);
    global.ZAViz_Utils.getSuitableStyle=()=>['rgba(1,2,3,1)'];
    assert.equal(heatmap.gradientStops(heatmap.settings({})).length,2);
    assert.equal(heatmap.parseColor('rgba(900,0,0,1)'),null);
  } finally {delete global.ZAViz_Utils;}
});
test('gradient maps the full value range for positive-only, negative-only and constant data', () => {
  const s=heatmap.settings({palette:'Viridis'}), stops=heatmap.gradientStops(s);
  for(const values of [[1,5,9],[-9,-5,-1]]){
    const scale=heatmap.gradientScale([values],s,stops);
    assert.equal(scale.min,values[0]);assert.equal(scale.max,values[2]);
    assert.equal(new Set(values.map(v=>scale.color(v))).size,3);
    assert.equal(scale.color(values[0]),scale.colorAt(0));
    assert.equal(scale.color(values[2]),scale.colorAt(1));
  }
  const flat=heatmap.gradientScale([[0,0,null]],s,stops);
  assert.equal(flat.color(0),flat.colorAt(.5));
  const empty=heatmap.gradientScale([[null]],s,stops);assert.equal(empty.min,0);assert.equal(empty.max,0);
});
test('explicit counts yield exactly N bands; automatic yields a continuous gradient', () => {
  const values=Array.from({length:101},(_,i)=>i);
  for(const count of [2,3,5,12,32]){
    const s=heatmap.settings({palette:'Viridis',colorCount:String(count)});
    const scale=heatmap.gradientScale([values],s,heatmap.gradientStops(s));
    assert.equal(new Set(values.map(v=>scale.color(v))).size,count);
  }
  const s=heatmap.settings({palette:'Viridis'});
  const scale=heatmap.gradientScale([values],s,heatmap.gradientStops(s));
  assert.ok(new Set(values.map(v=>scale.color(v))).size>32);
});
test('custom gradients accept multiple stops and reject malformed color lists', () => {
  const s=heatmap.settings({palette:'Custom gradient',gradientColors:'#123, #456789, #abcdef, #fff'});
  assert.equal(heatmap.gradientStops(s).length,4);
  for(const colors of ['#123','red, blue','#123, broken']) assert.throws(()=>heatmap.gradientStops({...s,gradientColors:colors}),/2–12 hex colors/);
});
test('native title metadata supports camelCase, legacy and nested column names', () => {
  assert.equal(heatmap.columnTitle({columnName:'Fiscal year',columnname:'Year'},'Rows'),'Fiscal year');
  assert.equal(heatmap.columnTitle({datatype:'ordinal',ordinal:{columnName:'Region'}},'Rows'),'Region');
  assert.equal(heatmap.columnTitle({columnname:'Period'},'Rows'),'Period');
});

test('drilling defaults off and honors saved boolean/string/numeric values and the legacy Drill key', () => {
  assert.equal(heatmap.settings({}).enableDrillDown,false);
  for(const off of [false,'false',0,'0']){
    assert.equal(heatmap.settings({enableDrillDown:off}).enableDrillDown,false);
    assert.equal(heatmap.settings({Drill:off}).enableDrillDown,false);
  }
  for(const on of [true,'true',1,'1']) assert.equal(heatmap.settings({enableDrillDown:on}).enableDrillDown,true);
  assert.equal(heatmap.settings({enableDrillDown:false,Drill:true}).enableDrillDown,false);
  const manifest=require('../ZAViz_Manifest.json');
  assert.equal(manifest.settings.Advanced.find(s=>s.uniqueName==='enableDrillDown').defaultValue,false);
});

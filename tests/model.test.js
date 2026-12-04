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
test('sum and compounded return differ, in both percentage input units', () => {
  const rows=[[2025,'Jan',10],[2025,'Feb',-10]];
  assert.equal(model(rows).totals[0],0);
  assert.ok(Math.abs(model(rows,{totalMethod:'Compound return'}).totals[0]+1)<1e-12);
  assert.ok(Math.abs(model([[2025,'Jan',.1],[2025,'Feb',-.1]],{totalMethod:'Compound return',valueFormat:'Percent fraction'}).totals[0]+.01)<1e-12);
  assert.equal(model([[2025,'Jan',-100],[2025,'Feb',10]],{totalMethod:'Compound return'}).totals[0],-100);
  assert.throws(()=>model([[1,'Jan',-101]],{totalMethod:'Compound return'}),/below -100%/);
  assert.throws(()=>model(rows,{totalMethod:'Compound return',valueFormat:'Number'}),/requires Percent/);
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
test('blank titles remain blank and title IDs/colors migrate without resetting', () => {
  const s=heatmap.settings({totalTitle:'',averageTitle:'Mean',positiveColor:'#112233',columnOrder:'Calendar / ascending'});
  assert.equal(s.totalTitle,'');assert.equal(s.averageTitle,'Mean');
  assert.equal(s.colorSource,'Custom colors');assert.equal(s.columnOrder,'Ascending');
  assert.equal(heatmap.settings({averageTitle:undefined}).averageTitle,'Average');
});
test('manifest exposes only requested menus and sorting choices', () => {
  const manifest=require('../ZAViz_Manifest.json');
  assert.deepEqual(Object.keys(manifest.settings),['Format','Axes','Advanced','Palette']);
  const all=Object.values(manifest.settings).flat();
  assert.equal(new Set(all.map(s=>s.uniqueName)).size,all.length);
  assert.ok(!all.some(s=>s.uniqueName==='duplicateMethod'));
  for(const key of ['rowOrder','columnOrder']) assert.deepEqual(all.find(s=>s.uniqueName===key).options,['Ascending','Descending']);
  assert.equal(manifest.settings.Axes.find(s=>s.uniqueName==='valueFormat').label,'Data Label');
  for(const key of ['totalTitle','averageTitle','medianTitle','sumTitle','positiveNegativeTitle','advancedFontMode']) assert.ok(manifest.settings.Advanced.some(s=>s.uniqueName===key));
});

const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');

(async()=>{
  const executablePath=process.env.CHROMIUM_PATH || (fs.existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined);
  const browser=await chromium.launch({headless:true,executablePath,args:['--no-sandbox']});
  try {
    const page=await browser.newPage({viewport:{width:1560,height:1120},deviceScaleFactor:1});
    const errors=[],dialogs=[];page.on('pageerror',e=>errors.push(e.message));
    page.on('dialog',async dialog=>{dialogs.push(dialog.message());await dialog.dismiss();});
    await page.setContent(fs.readFileSync(path.resolve(__dirname,'../dist/seasonality-demo.html'),'utf8'));
    await page.locator('#settings details').evaluateAll(items=>items.forEach(e=>{e.open=true;}));
    assert.equal(await page.locator('#chart tbody tr').count(),21);
    assert.equal(await page.locator('#chart .shm-summary').count(),3);
    assert.equal(await page.locator('#chart tbody tr').nth(3).locator('th').textContent(),'2026');
    assert.equal(await page.locator('#chart thead th').nth(1).textContent(),'Jan');
    await page.locator('#dimensionLength').selectOption('Long');
    assert.equal(await page.locator('#chart thead th').nth(1).textContent(),'January');
    assert.equal(await page.locator('#chart tbody tr').nth(3).locator('th').textContent(),'2026');
    await page.locator('#transpose').check();
    assert.equal(await page.locator('#chart thead th').nth(1).textContent(),'2009');
    assert.equal(await page.locator('#chart tbody tr').nth(3).locator('th').textContent(),'December');
    await page.locator('#reset').click();
    await page.locator('#showSum').check();
    await page.locator('#sumTitle').fill('Cumulative sum');
    assert.equal(await page.locator('#chart .shm-summary').count(),4);
    assert.equal(await page.locator('#chart .shm-summary').last().locator('th').textContent(),'Cumulative sum');
    // Match the requested field widths in the demo; Zoho owns the native settings layout.
    const widths=await page.locator('details[data-group="Advanced"] input:not([type="checkbox"]),details[data-group="Advanced"] select').evaluateAll(items=>items.map(e=>e.getBoundingClientRect().width));
    assert.ok(widths.every(width=>Math.abs(width-widths[0])<1));
    for(const columnAxis of ['Top','Bottom']) for(const rowAxis of ['Left','Right']) for(const totalPosition of ['First','Last','Hidden']) for(const transpose of [false,true]){
      await page.locator('#columnAxis').selectOption(columnAxis);
      await page.locator('#rowAxis').selectOption(rowAxis);
      await page.locator('#totalPosition').selectOption(totalPosition);
      await page.locator('#transpose').setChecked(transpose);
      const result=await page.evaluate(()=>{
        const table=document.querySelector('#chart table');
        const head=table.querySelector('thead,tfoot');
        const header=[...head.rows[0].cells];
        const cells=header.filter(c=>!c.classList.contains('shm-label'));
        const r=table.tBodies[0].rows[4];
        return {side:head.tagName, left:r.cells[0].tagName,right:r.cells[r.cells.length-1].tagName,
          first:cells[0].textContent,last:cells[cells.length-1].textContent,totals:header.filter(c=>c.classList.contains('shm-total')).length,
          summaries:table.querySelectorAll('.shm-summary').length,rows:table.tBodies[0].rows.length-4};
      });
      assert.equal(result.side,columnAxis==='Top'?'THEAD':'TFOOT');
      assert.equal(result[rowAxis==='Left'?'left':'right'],'TH');
      assert.equal(result.totals,totalPosition==='Hidden'?0:1);
      if(totalPosition!=='Hidden')assert.equal(result[totalPosition==='First'?'first':'last'],'Total');
      assert.equal(result.summaries,4);
      assert.equal(result.rows,transpose?12:18);
    }
    await page.locator('#reset').click();
    // Formatting is applied, rather than merely exposing controls that have no effect.
    await page.locator('#rowTitle').fill('Financial year');
    await page.locator('#columnTitle').fill('Reporting month');
    assert.equal(await page.locator('#chart thead th').first().textContent(),'Financial year / Reporting month');
    await page.locator('#showDataLabels').uncheck();
    assert.equal(await page.locator('#chart td[data-cell]').first().textContent(),'');
    assert.ok((await page.locator('#chart td[data-cell]').first().getAttribute('aria-label')).includes('2026'));
    assert.ok((await page.locator('#chart td[data-cell]').first().getAttribute('title')).includes('%'));
    assert.notEqual(await page.locator('#chart .shm-summary td').first().textContent(),'');
    await page.locator('#showDataLabels').check();
    for(const alignment of ['Left','Center','Right']){
      await page.locator('#labelAlignment').selectOption(alignment);
      const actual=await page.locator('#chart td').evaluateAll(items=>[...new Set(items.map(e=>getComputedStyle(e).textAlign))]);
      assert.deepEqual(actual,[alignment.toLowerCase()]);
      assert.equal(await page.locator('#chart .shm-counts').first().evaluate(e=>getComputedStyle(e).justifyContent),{Left:'flex-start',Center:'center',Right:'flex-end'}[alignment]);
      assert.equal(await page.locator('#chart tbody th').first().evaluate(e=>getComputedStyle(e).textAlign),'left');
    }
    await page.locator('#valueFormat').selectOption('Number');
    await page.locator('#decimals').fill('3');
    assert.match(await page.locator('#chart td[data-cell]').first().textContent(),/^-?\d+\.\d{3}$/);
    assert.equal(await page.locator('#fontMode,#advancedFontMode').count(),0);
    assert.equal(await page.locator('#fontFamily').isEnabled(),true);
    const families=['Default','SansSerif','Serif','Arial','Courier New','Georgia','Tahoma','Times New Roman','Trebuchet','Verdana','Comic Sans MS','Lato','Puvi'];
    for(const selector of ['#fontFamily','#advancedFontFamily']) assert.deepEqual(await page.locator(selector+' option').allTextContents(),families);
    for(const family of families){
      await page.locator('#fontFamily').selectOption(family);
      await page.locator('#advancedFontFamily').selectOption(family);
      const css=await page.evaluate(()=>{
        const selected=document.getElementById('fontFamily').value;
        const probe=document.createElement('div');probe.style.fontFamily=SeasonalityHeatMap.fontFamilyCSS(selected);
        return {expected:probe.style.fontFamily,actual:document.querySelector('#chart .shm-root').style.fontFamily,advanced:document.querySelector('#chart .shm-root').style.getPropertyValue('--shm-advanced-family')};
      });
      assert.equal(css.actual,css.expected);assert.ok(css.advanced.length>0);
    }
    await page.locator('#fontFamily').selectOption('Georgia');
    await page.locator('#fontSize').selectOption('16');
    await page.locator('#fontStyle').selectOption('Bold Italic');
    await page.locator('#fontColor').fill('#123456');
    const font=await page.locator('#chart td[data-cell]').first().evaluate(e=>{const s=getComputedStyle(e);return [s.fontFamily,s.fontSize,s.fontWeight,s.fontStyle,s.color];});
    assert.deepEqual(font,['Georgia','16px','700','italic','rgb(18, 52, 86)']);
    await page.locator('#advancedFontFamily').selectOption('Verdana');
    await page.locator('#advancedFontSize').selectOption('14');
    await page.locator('#advancedFontStyle').selectOption('Regular');
    await page.locator('#advancedFontColor').fill('#654321');
    for(const selector of ['#chart .shm-summary th','#chart .shm-summary td','#chart td.shm-total','#chart th.shm-total']){
      const advanced=await page.locator(selector).first().evaluate(e=>{const s=getComputedStyle(e);return [s.fontFamily,s.fontSize,s.fontWeight,s.fontStyle,s.color];});
      assert.deepEqual(advanced,['Verdana','14px','400','normal','rgb(101, 67, 33)']);
    }
    await page.locator('#fontFamily').selectOption('Georgia');
    await page.locator('#advancedFontFamily').selectOption('Default');
    assert.equal(await page.locator('#chart .shm-summary th').first().evaluate(e=>getComputedStyle(e).fontFamily),'Georgia');
    await page.locator('#reset').click();
    await page.locator('#nativeRowTitle').fill('Fiscal year');
    await page.locator('#nativeColumnTitle').fill('Reporting period');
    assert.equal(await page.locator('#chart thead th').first().textContent(),'Fiscal year / Reporting period');
    await page.locator('#reset').click();
    const positive=page.locator('#chart td[data-cell]').filter({hasText:'+1.92%'}).first();
    const before=await positive.evaluate(e=>e.style.backgroundColor);
    await page.locator('#nativePalette').selectOption('Sunset');
    const themed=await positive.evaluate(e=>e.style.backgroundColor);
    assert.notEqual(themed,before);
    assert.equal(await page.locator('#positiveColor,#negativeColor,#colorSource').count(),0);
    await page.locator('#palette').selectOption('Custom gradient');
    await page.locator('#gradientColors').fill('#001122, #009999, #ee8800, #ffddaa');
    const custom=await positive.evaluate(e=>e.style.backgroundColor);
    assert.notEqual(custom,themed);
    await page.locator('#nativePalette').selectOption('Blues');
    assert.equal(await positive.evaluate(e=>e.style.backgroundColor),custom);
    await page.locator('#colorCount').selectOption('5');
    const colors=await page.locator('#chart td[data-cell]:not(.shm-total):not(.shm-missing)').evaluateAll(items=>new Set(items.map(e=>e.style.backgroundColor)).size);
    assert.equal(colors,5);
    assert.equal(await page.locator('#chart .shm-ramp').getAttribute('data-color-count'),'5');
    await page.locator('#colorCount').selectOption('Automatic');
    assert.ok(await page.locator('#chart td[data-cell]:not(.shm-total):not(.shm-missing)').evaluateAll(items=>new Set(items.map(e=>e.style.backgroundColor)).size>32));
    await page.locator('#reset').click();
    await page.locator('#averageTitle').fill('<img src=x onerror=alert(1)>');
    assert.equal(await page.locator('#chart img').count(),0);
    assert.ok((await page.locator('#chart').textContent()).includes('<img src=x onerror=alert(1)>'));
    await page.locator('#reset').click();
    // Contract checks: multiple instances, mapped data indices, one-based interaction API, re-render and missing data.
    const contract=await page.evaluate(()=>{
      const a=document.createElement('div'),b=document.createElement('div');document.body.append(a,b);
      let action;window.ZAViz_ActionsAPI={showInteractionMenu:(...args)=>{action=args;}};
      const meta={columns:[{dropBoxName:'Rows',dataindex:2},{dropBoxName:'Columns',dataindex:0},{dropBoxName:'Value',dataindex:1}],customSettings:{enableDrillDown:true}};
      generateCustomVisual(a,[['Jan',5,2025]],meta);
      generateCustomVisual(b,[['Jan',null,2024]],meta);
      a.querySelector('td[role=button]').dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));
      const firstAction=action[0];
      generateCustomVisual(a,[['Feb',-2,2023]],meta);
      const isolated=b.textContent.includes('2024')&&!b.textContent.includes('2023');
      const count=a.querySelectorAll('.shm-root').length;
      generateCustomVisual(a,[[2025,'Jan','oops']],{});
      const error=!!a.querySelector('[role=alert]');
      generateCustomVisual(a,[],{});
      const empty=a.textContent.includes('No data to display');
      a.remove();b.remove();delete window.ZAViz_ActionsAPI;
      return {firstAction,isolated,count,error,empty};
    });
    assert.deepEqual(contract,{firstAction:{1:'Jan',2:5,3:2025},isolated:true,count:1,error:true,empty:true});
    const drilling=await page.evaluate(()=>{
      const holder=document.createElement('div');document.body.appendChild(holder);
      const data=[[2026,'Jan',2]], columns=[{dropBoxName:'Rows',dataindex:0},{dropBoxName:'Columns',dataindex:1},{dropBoxName:'Value',dataindex:2}];
      let calls=0;window.ZAViz_ActionsAPI={showInteractionMenu:()=>{calls++;}};
      const render=customSettings=>generateCustomVisual(holder,data,{columns,...(customSettings===undefined?{}:{customSettings})});
      const activate=cell=>{cell.dispatchEvent(new MouseEvent('click',{bubbles:true}));cell.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}));cell.dispatchEvent(new KeyboardEvent('keydown',{key:' ',bubbles:true}));};
      render();const offByDefault=holder.querySelectorAll('td[role=button]').length===0;
      render({enableDrillDown:true});
      const oldCell=holder.querySelector('td[role=button]');activate(oldCell);
      const onCalls=calls;
      render({enableDrillDown:false});activate(oldCell);activate(holder.querySelector('td[data-cell]'));
      const noButtons=holder.querySelectorAll('td[role=button],td[tabindex]').length===0;
      render({compact:true});render({});render();
      const stayedOff=holder.querySelectorAll('td[role=button]').length===0&&calls===onCalls;
      render({enableDrillDown:true});
      render({Drill:'false'}); // A newly supplied legacy Off must override a cached On.
      const legacyOff=holder.querySelectorAll('td[role=button]').length===0;
      let reloadOff=true;
      for(const value of [false,'false',0,'0']){
        const fresh=document.createElement('div');document.body.appendChild(fresh);
        generateCustomVisual(fresh,data,{columns,customSettings:JSON.parse(JSON.stringify({enableDrillDown:value}))});
        reloadOff=reloadOff&&fresh.querySelectorAll('td[role=button],td[tabindex]').length===0;
        activate(fresh.querySelector('td[data-cell]'));fresh.remove();
      }
      const noOffCalls=calls===onCalls;
      render({enableDrillDown:true});activate(holder.querySelector('td[role=button]'));
      const reenabled=calls===onCalls+3;
      window.ZAViz_ActionsAPI.showInteractionMenu=()=>{throw new Error('API unavailable');};
      activate(holder.querySelector('td[role=button]'));
      holder.remove();delete window.ZAViz_ActionsAPI;
      return {offByDefault,onCalls,noButtons,stayedOff,legacyOff,reloadOff,noOffCalls,reenabled};
    });
    assert.deepEqual(drilling,{offByDefault:true,onCalls:3,noButtons:true,stayedOff:true,legacyOff:true,reloadOff:true,noOffCalls:true,reenabled:true});
    const persistence=await page.evaluate(()=>{
      const a=document.createElement('div'),b=document.createElement('div');document.body.append(a,b);
      const data=[[2026,'Jan',2]], columns=[{dropBoxName:'Rows',dataindex:0,columnname:'Year'},{dropBoxName:'Columns',dataindex:1,columnname:'Month'},{dropBoxName:'Value',dataindex:2}];
      const saved={averageTitle:'Mean return',totalTitle:'Annual total',rowTitle:'Fiscal year',showSum:true};
      generateCustomVisual(a,data,{columns,customSettings:saved});
      generateCustomVisual(a,data,{columns,customSettings:{compact:true}});
      generateCustomVisual(a,data,{columns});
      const afterRefresh=a.querySelector('.shm-summary:nth-child(2) th').textContent;
      const total=a.querySelector('th.shm-total').textContent;
      generateCustomVisual(b,data,{columns,customSettings:JSON.parse(JSON.stringify(saved))});
      const afterSave=b.querySelector('.shm-summary:nth-child(2) th').textContent;
      const other=b.querySelector('thead th').textContent;
      generateCustomVisual(a,data,{columns,customSettings:{averageTitle:''}});
      const blank=a.querySelector('.shm-summary:nth-child(2) th').textContent;
      generateCustomVisual(a,data,{columns,customSettings:{}});
      const emptyRefresh=a.querySelector('.shm-summary:nth-child(2) th').textContent;
      generateCustomVisual(a,data,{columns,customSettings:{...SeasonalityHeatMap.defaults}});
      const reset=a.querySelector('.shm-summary:nth-child(2) th').textContent;
      // Native titles use columnName in current Zoho metadata. Recreate the container to model a reload.
      const fresh=document.createElement('div');document.body.appendChild(fresh);
      const renamed=columns.map(c=>({...c,columnName:c.dropBoxName==='Rows'?'Financial year':c.dropBoxName==='Columns'?'Period':'Return'}));
      generateCustomVisual(fresh,data,{columns:renamed,customSettings:{}});
      const nativeTitle=fresh.querySelector('thead th').textContent;
      const replacement=document.createElement('div');document.body.appendChild(replacement);
      generateCustomVisual(replacement,data,{columns:JSON.parse(JSON.stringify(renamed)),customSettings:{}});
      const nativeReload=replacement.querySelector('thead th').textContent;
      // Match Zoho's callable stubs: typeof reports a function for unsupported
      // utility methods, but calling one displays an alert that try/catch cannot hide.
      const prior=window.ZAViz_Utils;let unsupportedCalls=0;
      window.ZAViz_Utils=new Proxy(prior,{get(target,key){
        if(['getFormattedValue','getSuitableStyle'].includes(key))return target[key];
        return ()=>{unsupportedCalls++;window.alert(String(key)+' is not a valid method. Kindly check the documentation for available methods.');};
      }});
      const latest=columns.map(c=>({...c,columnName:c.dropBoxName==='Rows'?'Live year':c.dropBoxName==='Columns'?'Live period':'Return'}));
      generateCustomVisual(replacement,data,{columns:latest,customSettings:{}});
      const metadataRefreshTitle=replacement.querySelector('thead th').textContent;
      window.ZAViz_Utils=prior;
      a.remove();b.remove();fresh.remove();replacement.remove();return {afterRefresh,total,afterSave,other,blank,emptyRefresh,reset,nativeTitle,nativeReload,metadataRefreshTitle,unsupportedCalls};
    });
    assert.deepEqual(persistence,{afterRefresh:'Mean return',total:'Annual total',afterSave:'Mean return',other:'Fiscal year / Month',blank:'',emptyRefresh:'',reset:'Average',nativeTitle:'Financial year / Period',nativeReload:'Financial year / Period',metadataRefreshTitle:'Live year / Live period',unsupportedCalls:0});
    fs.mkdirSync(path.resolve(__dirname,'../dist'),{recursive:true});
    await page.locator('#settings details').evaluateAll(items=>items.forEach(e=>{e.open=['Axes','Palette'].includes(e.dataset.group);}));
    await page.locator('.panel').screenshot({path:path.resolve(__dirname,'../dist/seasonality-chart.png')});
    await page.screenshot({path:path.resolve(__dirname,'../dist/seasonality-preview.png'),fullPage:true});
    await page.setViewportSize({width:390,height:844});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    assert.ok(await page.locator('#chart .shm-scroll').evaluate(e=>e.scrollWidth>e.clientWidth));
    await page.screenshot({path:path.resolve(__dirname,'../dist/seasonality-mobile.png'),fullPage:true});
    assert.deepEqual(errors,[]);
    assert.deepEqual(dialogs,[]);
    console.log('Passed: 24 layouts; gradients; date/title metadata; fonts; drill Off persistence, mouse/keyboard guards, stale handlers, reloads and re-enabling; field widths and mobile overflow.');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

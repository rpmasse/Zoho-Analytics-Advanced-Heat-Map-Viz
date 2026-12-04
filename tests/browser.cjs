const {chromium} = require('playwright');
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');

(async()=>{
  const executablePath=process.env.CHROMIUM_PATH || (fs.existsSync('/usr/bin/chromium')?'/usr/bin/chromium':undefined);
  const browser=await chromium.launch({headless:true,executablePath,args:['--no-sandbox']});
  try {
    const page=await browser.newPage({viewport:{width:1560,height:1120},deviceScaleFactor:1});
    const errors=[];page.on('pageerror',e=>errors.push(e.message));
    await page.setContent(fs.readFileSync(path.resolve(__dirname,'../dist/seasonality-demo.html'),'utf8'));
    assert.equal(await page.locator('#chart tbody tr').count(),21);
    assert.equal(await page.locator('#chart .shm-summary').count(),3);
    await page.locator('#showSum').check();
    await page.locator('#sumTitle').fill('Cumulative sum');
    assert.equal(await page.locator('#chart .shm-summary').count(),4);
    assert.equal(await page.locator('#chart .shm-summary').last().locator('th').textContent(),'Cumulative sum');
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
    await page.locator('#averageTitle').fill('<img src=x onerror=alert(1)>');
    assert.equal(await page.locator('#chart img').count(),0);
    assert.ok((await page.locator('#chart').textContent()).includes('<img src=x onerror=alert(1)>'));
    await page.locator('#reset').click();
    // Contract checks: multiple instances, mapped data indices, one-based interaction API, re-render and missing data.
    const contract=await page.evaluate(()=>{
      const a=document.createElement('div'),b=document.createElement('div');document.body.append(a,b);
      let action;window.ZAViz_ActionsAPI={showInteractionMenu:(...args)=>{action=args;}};
      const meta={columns:[{dropBoxName:'Rows',dataindex:2},{dropBoxName:'Columns',dataindex:0},{dropBoxName:'Value',dataindex:1}]};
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
    fs.mkdirSync(path.resolve(__dirname,'../dist'),{recursive:true});
    await page.screenshot({path:path.resolve(__dirname,'../dist/seasonality-preview.png'),fullPage:true});
    await page.setViewportSize({width:390,height:844});
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    assert.ok(await page.locator('#chart .shm-scroll').evaluate(e=>e.scrollWidth>e.clientWidth));
    await page.screenshot({path:path.resolve(__dirname,'../dist/seasonality-mobile.png'),fullPage:true});
    assert.deepEqual(errors,[]);
    console.log('Passed: 24 layout combinations, four summaries, editable titles, text safety, reset, Zoho mapping/interactions, multiple instances, errors, empty data, and mobile overflow.');
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

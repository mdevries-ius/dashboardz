const {chromium}=require('/Users/maximodevries/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
 const page=await browser.newPage({viewport:{width:2000,height:1200}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 try{
  await page.goto(process.env.DASHBOARD_TEST_URL||'http://127.0.0.1:8765/quadchart.html');
  await page.locator('.sidebar-preview').waitFor();
  assert.equal(await page.locator('.kpi-placeholder').count(),0);
  const type=await page.locator('main.page .metric-label').evaluateAll(nodes=>nodes.map(n=>({size:getComputedStyle(n).fontSize,line:getComputedStyle(n).lineHeight})));assert.ok(type.every(v=>v.size==='11px'&&v.line==='16px'));
  const rhythm=await page.locator('main.page .hero-metric:not(.trim-mix-card)').evaluateAll(cards=>cards.map(card=>{const rect=s=>card.querySelector(s).getBoundingClientRect(),label=rect('.metric-label'),source=rect('.metric-source'),body=rect('.metric-body'),details=rect('.kpi-breakdown');return {labelGap:source.top-label.bottom,valueGap:body.top-source.bottom,breakdownGap:details.top-body.bottom,height:card.getBoundingClientRect().height};}));
  assert.ok(rhythm.every(v=>Math.abs(v.labelGap)<1&&v.valueGap===4&&v.breakdownGap===2));
  assert.ok(rhythm[0].height<200&&rhythm[4].height<160,'Compact ratio and regular KPI cards');
  const mark=page.locator('#demandNationalPlot .demand-mark').first();await mark.focus();
  assert.ok(await page.locator('#demandHover').isVisible());
  assert.deepEqual(await page.locator('#demandHover thead th').allTextContents(),['Metric','Volume','Y/Y','M/M','CYTD']);
  assert.equal(await page.locator('#demandHover tbody tr').count(),3);
  assert.ok(!(await mark.evaluate(node=>getComputedStyle(node).cursor)).includes('help'));
  assert.equal(await mark.locator('title').count(),0);
  assert.ok(!(await page.locator('#demandHover tbody tr').first().locator('td').first().textContent()).includes('n/a'));
  await page.locator('#demandHover').screenshot({path:'/private/tmp/hyundai-metric-tooltip.png'});
  const trim=page.locator('main.page .trim-mix-card');await trim.locator('.trim-all-toggle').click();
  assert.equal(await trim.locator('.trim-band-detail:not([hidden])').count(),4);
  const band=trim.locator('.trim-mix-row[data-band="1"]');assert.ok(await band.locator('.trim-band-detail tbody tr').count()>0);
  assert.deepEqual(await band.locator('.trim-band-detail thead th').allTextContents(),['Trim','Avg. price','Inventory','% of band']);
  await trim.locator('.kpi-sort').nth(1).click();assert.ok(await band.locator('.trim-band-detail').isVisible());
  await band.locator('.trim-band-toggle').click();assert.equal(await band.locator('.trim-band-detail').isVisible(),false);
  await trim.locator('.trim-all-toggle').click();await trim.locator('.trim-all-toggle').click();assert.equal(await trim.locator('.trim-band-detail:not([hidden])').count(),0);
  assert.equal(await page.locator('#demandGeoPlot .demand-mark[fill="none"]').count(),0);
  assert.equal(await page.locator('#demandGeoPlot .demand-mark').count(),7);
  const shown=await page.locator('#demandNationalPlot .demand-mark').count();assert.ok(shown>0&&shown<20);
  assert.ok(await page.locator('#demandNationalPlot .demand-mark').evaluateAll(nodes=>nodes.every(node=>{const text=node.getAttribute('aria-label');return +text.match(/SOM ([\d.]+)%/)[1]>=2&&+text.match(/SOS ([\d.]+)%/)[1]>=2;})));
  await page.locator('#demandPeerPicker summary').click();
  const excluded=page.locator('#demandModels input:not(:checked)').first();const name=await excluded.getAttribute('aria-label');await page.getByRole('checkbox',{name,exact:true}).check();
  assert.equal(await page.locator('#demandNationalPlot .demand-mark').count(),shown+1);
  await page.getByRole('checkbox',{name,exact:true}).uncheck();assert.equal(await page.locator('#demandNationalPlot .demand-mark').count(),shown);
  await page.locator('#demandPeerPicker summary').click();
  const handle=page.locator('main.page .insight-resizer');const initial=await handle.getAttribute('aria-valuenow');await handle.press('Shift+ArrowLeft');assert.equal(+await handle.getAttribute('aria-valuenow'),+initial+50);
  const bounds=await handle.boundingBox(),dragY=Math.max(150,Math.min(1000,bounds.y+20));await page.mouse.move(bounds.x+4,dragY);await page.mouse.down();await page.mouse.move(bounds.x-56,dragY,{steps:5});await page.mouse.up();
  assert.equal(+await handle.getAttribute('aria-valuenow'),+initial+110);
  await handle.press('Home');assert.equal(+await handle.getAttribute('aria-valuenow'),340);
  assert.ok((await page.locator('#demandNationalPlot .demand-mark').evaluateAll(ns=>ns.map(n=>+n.getAttribute('r')))).every(r=>r<=24));
  for(const value of ['0','1','2','3','4','5','6','7','brand']){
   await page.locator('#modelSelect').selectOption(value);
   const root=value==='brand'?'#brandDashboard':'main.page';
   assert.equal(await page.locator(root+' .dashboard-insight-column .insight-strip').count(),1);
   assert.ok(await page.locator(root+' .preview-news').isVisible());
   if(value==='brand')break;
  }
  await page.locator('#brandFocus').selectOption('7');
  await page.screenshot({path:'/private/tmp/hyundai-sidebar-preview.png',fullPage:true});
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+2),false);
  assert.deepEqual(errors,[]);console.log(JSON.stringify({models:8,brand:true,regionalInventory:7,defaultCompetitors:shown,peerPicker:true,resize:true,errors}));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

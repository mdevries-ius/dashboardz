const {chromium}=require('/Users/maximodevries/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const assert=require('node:assert/strict');
(async()=>{const browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'}),page=await browser.newPage({viewport:{width:2000,height:1200}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
try{
 await page.goto(process.env.DASHBOARD_TEST_URL||'http://127.0.0.1:8765/quadchart.html');
 await page.locator('#brandDashboard .source-details').waitFor();
 await page.locator('#brandMonth').selectOption({label:'Nov 2026'});
 const disclosure=page.locator('.source-details');
 assert.equal(await disclosure.count(),1);
 assert.ok(await disclosure.locator('.refresh-exposed time').isVisible());
 assert.ok(!await disclosure.locator('ol').isVisible());
 await disclosure.locator('summary').click();
 assert.equal(await disclosure.locator('.source-flow li').count(),5);
 assert.equal(await disclosure.locator('.source-provenance tbody tr').count(),10);
 assert.ok(await disclosure.locator('.source-provenance').isVisible());
 for(const width of [1600,700,390]){
  await page.setViewportSize({width,height:1050});
  const layout=await disclosure.evaluate(node=>{
   const grid=node.closest('.controls').querySelector('.selector-grid').getBoundingClientRect(),rect=node.getBoundingClientRect();
   return {aligned:Math.abs(grid.left-rect.left)<2&&rect.top>=grid.bottom,fit:node.scrollWidth<=node.clientWidth+1};
  });
  assert.deepEqual(layout,{aligned:true,fit:true},'Sources at width '+width);
  if(width===1600)await page.locator('#brandDashboard .controls').screenshot({path:'/private/tmp/hma-source-flow.png'});
 }
 await page.setViewportSize({width:2000,height:1200});
 await disclosure.locator('summary').click();
 const verifyMark=async(plot,name,matched)=>{
  const svg=page.locator('#'+plot+'Plot'),mark=svg.locator('.demand-mark[aria-label^="'+name+' ·"]').first();
  const supply=plot.startsWith('supply'),label=await mark.getAttribute('aria-label');
  await svg.scrollIntoViewIfNeeded();await mark.focus();
  const guides=svg.locator('.demand-guide-value');
  const values=label.match(/SOM ([\d.]+%) · SOS ([\d.]+%) · Inventory share ([\d.]+%|unavailable)/);
  assert.deepEqual(await guides.allTextContents(),[supply?'SOI '+values[3]:'SOS '+values[2],'SOM '+values[1]]);
  assert.ok(await page.locator('#demandHover .demand-position-badge').isVisible());
  assert.equal(await svg.locator('.demand-parity-line').count(),matched?1:0);
  const check=await svg.evaluate(node=>{
   const boxes=[...node.querySelectorAll('.demand-guide-value')].map(el=>el.getBoundingClientRect());
   const tip=document.querySelector('#demandHover').getBoundingClientRect(),chart=node.getBoundingClientRect();
   const overlaps=(a,b)=>a.left<b.right&&b.left<a.right&&a.top<b.bottom&&b.top<a.bottom;
   return {separate:!overlaps(...boxes),uncovered:!boxes.some(box=>overlaps(box,tip)),
    inside:boxes.every(b=>b.left>=chart.left&&b.right<=chart.right&&b.top>=chart.top&&b.bottom<=chart.bottom)};
  });
  assert.deepEqual(check,{separate:true,uncovered:true,inside:true},plot+' '+name);
  await mark.press('Tab');
 };
 const national=page.locator('#demandNationalPlot');
 for(const analysis of ['demand','supply']){
  assert.equal(await page.locator('label:has(#'+analysis+'MatchAxes)').innerText(),'Match axis');
 }
 for(const name of ['Tesla','Ram','Mercedes-Benz']){
  const mark=national.locator('.demand-mark[aria-label^="'+name+' ·"]');
  assert.equal((await mark.getAttribute('aria-label')).includes('unavailable'),name==='Tesla');
  await national.getByText(name,{exact:true}).hover();
  assert.equal(await page.locator('#demandHover .demand-tip-title').innerText(),'ⓘ '+name);
  assert.equal(await national.locator('.seeker-leader.is-active[data-label="'+name+'"]').count(),1);
 }
 await page.mouse.move(0,0);
 await national.screenshot({path:'/private/tmp/hma-seeker-parity.png'});
 const mountain=page.locator('#demandGeoPlot .demand-mark[aria-label^="Mountain ·"]');
 await mountain.focus();
 assert.equal(await page.locator('#demandHover .demand-position-badge').innerText(),'Industry: Marginal Demand Deficit');
 await verifyMark('demandNational','Ford',true);
 await verifyMark('demandGeo','Southern',false);
 await verifyMark('supplyNational','Hyundai',true);
 await verifyMark('supplyGeo','Southern',false);
 const before=await page.locator('#demandNationalPlot .demand-mark').count();
 await page.locator('#demandMatchAxes').check();
 const ticks=await page.locator('#demandGeoPlot').evaluate(svg=>({x:[...svg.querySelectorAll('.demand-tick[text-anchor="middle"]')].map(n=>n.textContent),y:[...svg.querySelectorAll('.demand-tick[text-anchor="end"]')].map(n=>n.textContent)}));assert.deepEqual(ticks.x,ticks.y);
 assert.equal(await page.locator('#demandGeoPlot .demand-parity-line').evaluate(n=>getComputedStyle(n).stroke),'rgb(189, 195, 203)');
 assert.match(await page.locator('#demandGeoPlot .demand-benchmark-label').textContent(),/Hyundai national avg/);
 await mountain.focus();
 assert.equal(await page.locator('#demandHover .demand-position-badge').innerText(),'Industry: Marginal Demand Deficit');
 await verifyMark('demandGeo','Southern',true);
 await page.locator('#demandOverlay').selectOption('Toyota');assert.equal(await page.locator('#demandGeoPlot .demand-mark').count(),14);assert.equal(await page.locator('#demandGeoPlot .demand-mark[fill="#efaaaa"]').count(),7);assert.equal(await page.locator('#demandNationalPlot .demand-mark').count(),before);
 await page.locator('#demandGeoPlot .demand-mark[fill="#efaaaa"]').first().focus();assert.match(await page.locator('#demandHover .demand-tip-title').textContent(),/Toyota/);
 await page.locator('#supplyMatchAxes').check();await page.locator('#supplyOverlay').selectOption('Toyota');assert.equal(await page.locator('#supplyGeoPlot .demand-mark[fill="#efaaaa"]').count(),7);
 await verifyMark('supplyGeo','Toyota · Southern',true);
 const inlineMetadata=await page.locator('.kpi-inline-preview').count()===1;
 if(inlineMetadata){
  const sourcePlacement=await page.locator('#brandDashboard .metric-heading-inline').evaluateAll(nodes=>nodes.map(header=>{const label=header.querySelector('.metric-label').getBoundingClientRect(),source=header.querySelector('.metric-source').getBoundingClientRect();return source.left>label.left&&Math.abs(source.top-label.top)<2;}));assert.ok(sourcePlacement.length===14&&sourcePlacement.every(Boolean));
 }
 await page.locator('.analysis-link[data-analysis="exec-summary"]').click();await page.waitForFunction(()=>scrollY<5);
 await disclosure.locator('summary').click();
 await page.locator('#brandFocus').selectOption('7');assert.equal(await page.locator('#demandOverlay').isEnabled(),false);
 if(inlineMetadata)assert.ok(await page.locator('main.page .metric-heading-inline').count()>0);
 assert.ok(await page.locator('main.page .source-details[open] .source-flow').isVisible());
 await disclosure.locator('summary').click();
 const cards=page.locator('main.page .hero-metrics:not(.ratio-band) .kpi-breakdown');
 const retail=cards.first(),visibleNames=list=>list.locator('tbody tr:not([hidden]) th').allTextContents();
 await retail.locator('summary').click();
 assert.ok((await visibleNames(retail)).includes('Santa_cruz'),'Hyundai exception despite small shares');
 await page.locator('#modelSelect').selectOption('1');
 const values=await page.locator('main.page .hero-value').allTextContents();
 await retail.locator('summary').click();
 const shown=await visibleNames(retail);
 assert.equal(shown.length,9);
 assert.ok(shown.includes('Cherokee')&&!shown.includes('Blazer')&&!shown.includes('Envision'));
 for(let i=1;i<4;i++)assert.deepEqual(await visibleNames(cards.nth(i)),shown);
 await retail.locator('.kpi-sort').nth(1).click();
 await cards.nth(2).locator('.kpi-list-toggle').click();
 for(let i=0;i<4;i++)assert.equal((await visibleNames(cards.nth(i))).length,20);
 assert.ok((await visibleNames(retail)).includes('Blazer'));
 await retail.locator('summary').click();await retail.locator('summary').click();
 assert.equal((await visibleNames(retail)).length,9);
 assert.deepEqual(await page.locator('main.page .hero-value').allTextContents(),values);
 await retail.locator('summary').click();
 await page.locator('#modelSelect').selectOption('7');
 await verifyMark('demandGeo','Mountain',true);
 await page.locator('#comparisonSelect').selectOption('cytd');
 await verifyMark('supplyGeo','Southern',true);
 assert.deepEqual(errors,[]);console.log(JSON.stringify({sources:true,matchAxes:true,guideShares:true,overlayRegions:7,kpiCutoff:true,inlineMetadata,errors}));
}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});

const {chromium}=require('/Users/maximodevries/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright');
const assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:'/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'});
 const page=await browser.newPage({viewport:{width:1600,height:1024}}),errors=[];
 page.on('pageerror',e=>errors.push(e.message));page.setDefaultTimeout(4500);
 try{
  await page.goto(process.env.DASHBOARD_TEST_URL||'http://127.0.0.1:8765/quadchart.html');
  const loc=s=>page.locator(s),txt=s=>loc(s).innerText();
  await loc('#brandDashboard .source-details').waitFor();
  console.log(await txt('#brandSegmentMode'),await txt('#brandHeroUnits'),await txt('#brandInsight'));
  await page.screenshot({path:'/private/tmp/hma-mtd-'+(process.env.DASHBOARD_TEST_URL||'').includes('public_hosting')+'.png'});
  assert.match(await txt('#brandSegmentMode'),/MTD thru Dec 18/);
  assert.equal(await txt('#brandHeroUnits'),'29,900');
  assert.equal(await txt('#brandHeroStock'),'200,064');
  assert.equal(await txt('#brandHeroRetail'),'5.5%');
  assert.ok(await loc('#brandComparison').isDisabled());
  assert.equal(await loc('#marketviewReports tbody tr').count(),14);
  await loc('#marketviewReports summary').click();
  assert.match(await txt('#marketviewReports tbody tr:last-child'),/Dec 1/);
  assert.match(await txt('#marketviewReports tbody tr:first-child'),/29,900/);
  await loc('#marketviewReports summary').click();
  await loc('.source-details summary').click();
  assert.match(await txt('.source-lanes'),/14 national reports/);
  assert.match(await txt('.source-flow'),/units_mtd/);
  await loc('.source-details summary').click();
  async function check(pageId){
   const cards=loc(pageId+' .hero-metric.metric-unavailable');
   assert.equal(await cards.count(),2);
   assert.equal(await cards.locator('.metric-sparkline,.kpi-breakdown').count(),0);
   assert.deepEqual(await cards.locator('.hero-value').allTextContents(),['n/a','n/a']);
   for(const text of await loc(pageId+' .metric-source').allTextContents()) assert.match(text,/MTD.*(Dec 18|Dec 21|No Dec 2026)/);
   assert.match(await txt(pageId+' .trim-mix-title'),/MTD.*Dec 21/);
   for(const id of ['demand','supply']){
    assert.equal(await loc('#'+id+'GeoPlot .demand-mark').count(),0);
    assert.ok(await loc('#'+id+'Geo').isDisabled());
    assert.ok(await loc('#'+id+'MatchAxes').isDisabled());
    assert.equal(await loc('#'+id+'NationalPlot .demand-prior-mark').count(),0);
   }
  }
  await check('#brandDashboard');
  await loc('#demandNationalPlot .demand-mark').first().focus();
  assert.match(await txt('#demandHover'),/Dec 18.*Dec 21/);
  assert.equal(await loc('#demandHover thead th').count(),2);
  await loc('#brandHeroUnits button').click();
  assert.equal(await loc('#brandDashboard .kpi-breakdown[open]').count(),4);
  assert.equal(await loc('#brandDashboard .kpi-breakdown[open] thead th').count(),8);
  await loc('#brandFocus').selectOption('0');
  for(let index=0;index<8;index++){
   await loc('#modelSelect').selectOption(String(index));
   await check('main.page');
   assert.equal(await txt('#heroUnits'),await loc('#marketviewReports tbody tr:first-child td:last-child').textContent());
  }
  assert.equal(await txt('#heroUnits'),'7,911');
  await loc('label:has(#specialToggle) .track').click();
  assert.equal(await loc('#specialToggle').isChecked(),true);
  assert.equal(await txt('#heroUnits'),'7,911');
  assert.ok(await loc('#demandNationalPlot .demand-mark').count()>0);
  await loc('#monthSelect').selectOption({label:'Nov 2026'});
  assert.equal(await txt('#heroUnits'),'13,922');
  assert.ok(await loc('#comparisonSelect').isEnabled());
  assert.ok(!await loc('#marketviewReports').isVisible());
  assert.equal(await loc('#demandGeoPlot .demand-mark').count(),7);
  await loc('#monthSelect').selectOption({label:'Dec 2026 · MTD thru Dec 18'});
  assert.equal(await txt('#heroUnits'),'7,911');
  assert.deepEqual(errors,[]);
  console.log('MTD: Brand + all eight models, cutoffs, missing data, disclosures, chart and month switching passed.');
 }finally{if(errors.length)console.error(errors);await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});

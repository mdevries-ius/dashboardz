import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const root=new URL('../',import.meta.url),read=path=>readFileSync(new URL(path,root),'utf8');
const html=read('output/quadchart.html'),source=read('assets/demand_seeker.js'),css=read('assets/demand_seeker_layout.css');
const match=html.match(/const DEMAND_REFERENCE=(.*?);\nconst DEMAND_SEEKER=/s);assert.ok(match);
const reference=JSON.parse(match[1]);
test('national badges use unrounded shares vs parity; regions retain benchmark quadrants',()=>{
 const ctx=vm.createContext({});vm.runInContext('function seekerPosition'+source.split('function seekerPosition')[1].split('function seekerOemColor')[0],ctx);
 const position=ctx.seekerPosition,benchmark={retail_share:.1,search_share:.1,inventory_share:.1};
 for(const [x,y,relation,regional] of [[.05,.15,'surplus','Demand Surplus'],[.15,.16,'surplus','Balanced High Performer'],[.15,.12,'deficit','Balanced High Performer'],[.15,.05,'deficit','Demand deficit'],[.05,.04999,'deficit','Balanced Low Performer'],[.02,.03,'surplus','Balanced Low Performer'],[.1,.1,'parity','Balanced High Performer']]){
  const point={b:{retail_share:x,search_share:y,inventory_share:y}};
  for(const [key,category] of [['search_share','Demand'],['inventory_share','Supply']]){
   const badge=position(point,'national',key);
   assert.equal(badge.label,relation==='parity'?'At parity':category+' '+relation);
   assert.equal(badge.quadrant,undefined);
   assert.doesNotMatch(badge.basis,/median|quadrant/i);
  }
  assert.equal(position(point,'geo','search_share',benchmark).label,regional);
 }
 const point={b:{retail_share:.05,search_share:.15,inventory_share:.15}};
 assert.match(position(point,'national','search_share').detail,/marquee product/);
 assert.match(position(point,'national','inventory_share').detail,/trims/);
 assert.equal(position(point,'geo','search_share',benchmark).parity,'');
 assert.match(position(point,'geo','search_share',benchmark,true).parity,/Above parity/);
 point.inventoryUnavailable=true;
 assert.equal(position(point,'national','inventory_share'),null);
 assert.equal(position({b:{retail_share:null,search_share:0}},'national','search_share'),null);
});
test('native deck formatting is embedded with provenance, frames, domains and OEM palette',()=>{
 assert.equal(reference.source,'demandseeker_vehicle_comparison.pptx');assert.equal(reference.sha256.length,64);
 assert.equal(reference.national.width,870);assert.ok(reference.national.plot.w>.75);
 assert.equal(reference.colors.civic,'#00AAD2');assert.equal(reference.colors.corolla,'#84929F');assert.equal(reference.colors.k4,'#C73E46');
 assert.equal(Object.keys(reference.domains).length,7);
});
test('only Demand Seeker chart sections remain and left navigation is analysis-based',()=>{
 assert.match(html,/aria-label="Analysis navigation"/);
 assert.ok(!html.includes('aria-label="Hyundai model navigation"'));
 for(const id of ['chart','positionsChart','efficiencyChart','conversionChart','regionalChart','combinedTrendChart','demandX','demandY','demandModel','demandMonth','demandComparison'])assert.ok(!html.includes('id="'+id+'"'),id);
 assert.ok(html.includes('id="modelSelect"'));assert.ok(html.includes('id="brandFocus"'));
 assert.ok(!html.includes('Small gray dots show the comparison period'));
 assert.doesNotMatch(source,/\br\.a\b/);assert.ok(!source.includes('demand-pulse'));
});
test('deck domains expand to retain new observations and national axes preserve parity',()=>{
 const ctx=vm.createContext({DEMAND_REFERENCE:reference,norm:v=>v.toLowerCase().replaceAll(' ','_')});
 vm.runInContext(source.split("$('demandGeo').onchange")[0],ctx);
 const domain=vm.runInContext("demandSeekerDomains([{retail_share:.48,search_share:.7}],null,'national','Elantra')",ctx);
 assert.ok(domain.x.max>=.7);assert.equal(domain.x.max,domain.y.max);assert.equal(domain.x.min,domain.y.min);
});
test('ratio cards are single-width and the empty reserved area is removed',()=>{
 assert.match(css,/\.hero-metric\.ratio-metric \{ grid-column:auto/);
 assert.match(css,/\.kpi-placeholder \{ grid-column:span 2/);
 assert.doesNotMatch(read('assets/supplemental_metrics.js'),/reserved\.className='hero-metric kpi-placeholder'/);
});
test('generated scripts parse after removal of the legacy chart DOM',()=>{
 let count=0;for(const match of html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)){new vm.Script(match[1]);count++;}assert.ok(count>0);
});
test('hover volume comparisons use same-month YoY and complete CYTD windows',()=>{
 const ctx=vm.createContext({kpiShiftMonth:(m,n)=>{const d=new Date(m+'T00:00:00Z');d.setUTCMonth(d.getUTCMonth()+n);return d.toISOString().slice(0,10);}});
 vm.runInContext(source.split('function demandVolumeComparisons')[1].split('function renderDemandHover')[0].replace(/^\(history/, 'function demandVolumeComparisons(history'),ctx);
 ctx.rows=[{month:'2025-01-01',retail_units:50,inventory_units:100},{month:'2025-02-01',retail_units:100,inventory_units:200},{month:'2026-01-01',retail_units:100,inventory_units:200},{month:'2026-02-01',retail_units:200,inventory_units:400}];
 const value=vm.runInContext("demandVolumeComparisons(rows,'retail_units','2026-02-01')",ctx);assert.equal(value.value,200);assert.equal(value.mom,100);assert.equal(value.yoy,100);assert.equal(value.cytd,100);
 ctx.rows.pop();assert.equal(vm.runInContext("demandVolumeComparisons(rows,'retail_units','2026-02-01').cytd",ctx),null);
});

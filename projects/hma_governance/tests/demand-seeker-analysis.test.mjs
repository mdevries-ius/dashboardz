import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
const root=new URL('../',import.meta.url),read=path=>readFileSync(new URL(path,root),'utf8');
const html=read('output/quadchart.html'),source=read('assets/demand_seeker.js'),css=read('assets/demand_seeker_layout.css');
const match=html.match(/const DEMAND_REFERENCE=(.*?);\nconst DEMAND_SEEKER=/s);assert.ok(match);
const reference=JSON.parse(match[1]);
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

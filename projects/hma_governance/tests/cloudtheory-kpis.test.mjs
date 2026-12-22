import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const root=new URL('../',import.meta.url),json=path=>JSON.parse(readFileSync(new URL(path,root),'utf8'));
const historyPrices=json('data/processed/cloudtheory_prices_2026-11.json').rows;
const prices=historyPrices.filter(row=>row.date_month==='2026-11-01');
const payload={novemberPrice:historyPrices,operational:[],incentives:[],trims:historyPrices};
const models=['Elantra','Santa Fe','Kona','Ioniq 5','Ioniq 9','Sonata','Palisade','Tucson'];
const node=()=>({className:'',dataset:{},innerHTML:'',classList:{add(){}},setAttribute(){}});
const ctx=vm.createContext({models,state:{model:0,current:0},months:['2026-11-01'],norm:v=>v.toLowerCase().replaceAll(' ','_'),fmtMonth:v=>v.slice(0,7),document:{createElement:node}});
vm.runInContext(readFileSync(new URL('assets/compact_metrics.js',root),'utf8').split('const nativeRenderVehicleHero')[0],ctx);
vm.runInContext(readFileSync(new URL('assets/supplemental_metrics.js',root),'utf8').replace('__HYUNDAI_SUPPLEMENTAL_METRICS__',JSON.stringify(payload)),ctx);
ctx.DATA={};
vm.runInContext(readFileSync(new URL('assets/marketview.js',root),'utf8'),ctx);
ctx.addKpiBreakdown=()=>{};
test('breakdown cutoff uses unrounded observed shares only, excluding Hyundai and Genesis',()=>{
 const row={retail_share:.02,search_share:.02,inventory_share:null,search_volume:0};
 const low={...row,search_share:.01999};
 assert.equal(ctx.belowKpiCutoff(row,['ford_example']),false);
 assert.equal(ctx.belowKpiCutoff(low,['ford_example']),true);
 assert.equal(ctx.belowKpiCutoff({...row,inventory_share:0},['ford_example']),true);
 assert.equal(ctx.belowKpiCutoff(low,['hyundai_santa_cruz']),false);
 assert.equal(ctx.belowKpiCutoff(low,['genesis_gv60']),false);
 assert.equal(ctx.belowKpiCutoff(low,['kia_ev6']),true);
});
test('CYTD breakdown shares use summed denominators and report percentage-point change',()=>{
 ctx.cytdRows=[{month:'2025-01-01',retail_units:1,segment_retail_units:10},{month:'2025-02-01',retail_units:2,segment_retail_units:10},{month:'2026-01-01',retail_units:3,segment_retail_units:10},{month:'2026-02-01',retail_units:3,segment_retail_units:10}];
 assert.equal(vm.runInContext("kpiCytdComparison(cytdRows,'retail_share','share','2026-02-01').text",ctx),'+15.0 pp');
 assert.equal(vm.runInContext("kpiCytdComparison(cytdRows,'retail_units','volume','2026-02-01').text",ctx),'+100.0%');
 assert.equal(vm.runInContext("kpiCytdComparison(cytdRows,'retail_units','volume','2026-03-01').text",ctx),'n/a');
});
test('monthly diagnostic ratios use observed raw volumes, not share ratios',()=>{
 const row={retail_units:100,search_volume:25,inventory_units:350};ctx.ratioRow=row;
 assert.equal(vm.runInContext("compactMetricValue(ratioRow,'salesSearch')",ctx),4);
 assert.equal(vm.runInContext("compactMetricValue(ratioRow,'inventorySales')",ctx),3.5);
 ctx.ratioRow={retail_units:0,search_volume:0,inventory_units:null};
 assert.equal(vm.runInContext("compactMetricValue(ratioRow,'salesSearch')",ctx),null);
 assert.equal(vm.runInContext("compactMetricValue(ratioRow,'inventorySales')",ctx),null);
});
test('Brand CloudTheory price index uses all Hyundai priced inventory and matched native-segment benchmarks',()=>{
 const row=vm.runInContext("novemberPrice('brand')",ctx);
 const inventory=prices.reduce((sum,r)=>sum+r.average_inventory,0);
 const value=prices.reduce((sum,r)=>sum+r.average_inventory*r.weighted_advertised_price,0)/inventory;
 const benchmark=prices.reduce((sum,r)=>sum+r.average_inventory*r.segment_weighted_price,0)/inventory;
 assert.ok(prices.some(r=>!models.map(v=>v.toLowerCase().replaceAll(' ','_')).includes(r.model)),'Brand retains source models outside the displayed eight');
 assert.ok(Math.abs(row.weighted_avg_price-value)<1e-8);
 assert.ok(Math.abs(row.price_inventory_weighted_index-100*value/benchmark)<1e-8);
 assert.ok(row.price_inventory_weighted_index>0);
});
test('all eight model indices and CloudTheory trim/price-band allocations have observations',()=>{
 for(let index=0;index<models.length;index++){
  ctx.state.model=index;
  const value=vm.runInContext(`novemberPrice('${models[index].toLowerCase().replaceAll(' ','_')}')`,ctx);
  assert.ok(Number.isFinite(value.price_inventory_weighted_index),models[index]);
  const allocation=vm.runInContext("trimAllocation('hero','2026-11-01')",ctx);
  assert.ok(allocation.every(Number.isFinite),models[index]);
  assert.ok(Math.abs(allocation.reduce((a,b)=>a+b,0)-1)<1e-10);
 }
 assert.equal(vm.runInContext("novemberPrice('missing_model')",ctx),null);
});
test('expanded trim rows reconcile to each price band and use inventory-weighted advertised prices',()=>{
 for(let index=0;index<models.length;index++){
  ctx.state.model=index;
  for(let band=0;band<4;band++){
   const rows=vm.runInContext(`trimBandRows('hero','2026-11-01',${band})`,ctx);
   if(rows.length)assert.ok(Math.abs(rows.reduce((s,r)=>s+r.share,0)-1)<1e-10);
   for(const row of rows){assert.ok(row.inventory>0);assert.equal(row.price,row.value/row.inventory);}
  }
 }
});
test('rendered Brand cards show the CloudTheory index and trim mix as available',()=>{
 const host={children:Array.from({length:8},node),insertBefore(child,anchor){this.children.splice(this.children.indexOf(anchor),0,child);},append(child){this.children.push(child);}};
 ctx.host=host;vm.runInContext("renderSupplementalMetrics(host,'brandHero')",ctx);
 const index=host.children.find(card=>card.innerHTML.includes('>Price index<'));
 assert.ok(index);assert.equal(index.dataset.hasData,'true');assert.ok(!index.className.includes('metric-unavailable'));
 const mix=host.children.find(card=>card.className.includes('trim-mix-card'));
 assert.ok(mix);assert.ok(!mix.className.includes('metric-unavailable'));
 assert.match(mix.innerHTML,/CloudTheory · Month · 2026-11/);
 assert.match(mix.innerHTML,/>[\d.]+%<\/b>/);
});
test('current, prior month and prior year use identical CloudTheory price and trim definitions',()=>{
 const history=vm.runInContext("supplementalHistory('brandHero')",ctx);
 for(const month of ['2026-11-01','2026-10-01','2025-11-01']){
  const computed=vm.runInContext(`cloudTheoryPrice('brand','${month}')`,ctx);
  assert.ok(computed,month);
  assert.equal(history.find(row=>row.month===month).price_inventory_weighted_index,computed.price_inventory_weighted_index);
  const mix=vm.runInContext(`trimAllocation('brandHero','${month}')`,ctx);
  assert.ok(mix.every(Number.isFinite),month);
  assert.ok(Math.abs(mix.reduce((a,b)=>a+b,0)-1)<1e-10);
 }
});

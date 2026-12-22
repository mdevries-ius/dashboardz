// Read the existing governed monthly rows; never rebuild market denominators.
function compactMetricDefinitions(prefix){return [
 ['Retail sales','SRS','retail_units','volume',prefix+'Units'],
 ['Retail share (SOM)','SRS','retail_share','share',prefix+'Retail'],
 ['Average inventory','CloudTheory','inventory_units','volume',prefix+'Stock'],
 ['Inventory share','CloudTheory','inventory_share','share',prefix+'Inventory'],
 ['Search volume (indexed)','Google AdOps','search_volume','volume',prefix+'Demand'],
 ['Share of search (SOS)','Google AdOps','search_share','share',prefix+'Search'],
 ['Search : Retail','Google AdOps / SRS','searchRatio','ratio',prefix+'Ratio'],
 ['Inventory : Retail','CloudTheory / SRS','stockRatio','ratio',prefix+'StockRatio'],
 ['Monthly conversion · Sales / Search','SRS / Google AdOps','salesSearch','ratio',prefix+'SalesSearch'],
 ['Turn rate · Inventory / Sales','CloudTheory / SRS','inventorySales','ratio',prefix+'InventorySales']
];}
function compactMetricValue(row,key){
 if(!row)return null;
 if(key==='salesSearch')return row.search_volume>0&&Number.isFinite(row.retail_units)?row.retail_units/row.search_volume:null;
 if(key==='inventorySales')return row.retail_units>0&&Number.isFinite(row.inventory_units)?row.inventory_units/row.retail_units:null;
 const value=key==='searchRatio'?(row.retail_share>0&&Number.isFinite(row.search_share)?row.search_share/row.retail_share:null):key==='stockRatio'?(row.retail_share>0&&Number.isFinite(row.inventory_share)?row.inventory_share/row.retail_share:null):row[key];
 return Number.isFinite(value)?value:null;
}
function compactMetricChange(current,prior,type){
 if(current==null||prior==null||(type==='volume'&&prior===0))return {text:'n/a',direction:''};
 const delta=type==='share'?(current-prior)*100:type==='ratio'?current-prior:(current/prior-1)*100;
 return {text:(delta>0?'+':'')+delta.toFixed(type==='ratio'?2:1)+(type==='share'?' pp':type==='ratio'?'×':'%'),direction:delta>0?'positive':delta<0?'negative':''};
}
function compactMetricThrough(rows,key,month){
 return rows.filter(row=>row.month<=month&&compactMetricValue(row,key)!=null).map(row=>row.month).sort().at(-1)||null;
}
function compactMetricSource(source,through){
 return source.split(' · ')[0]+' · Month · '+(through?fmtMonth(through):'No data');
}
function compactMetricSparkline(rows,key,through){
 const end=new Date(through+'T00:00:00Z'),start=new Date(end);start.setUTCMonth(start.getUTCMonth()-11);
 const byMonth=new Map(rows.map(row=>[row.month,row]));
 const values=Array.from({length:12},(_,index)=>{const date=new Date(start);date.setUTCMonth(start.getUTCMonth()+index);return compactMetricValue(byMonth.get(date.toISOString().slice(0,10)),key);});
 const labels=values.map((_,index)=>{const date=new Date(start);date.setUTCMonth(start.getUTCMonth()+index);const month=new Intl.DateTimeFormat('en-US',{month:'short',timeZone:'UTC'}).format(date);return `<text class="spark-month" x="${6+index*12}" y="70" text-anchor="middle"><title>${month} ${date.getUTCFullYear()}</title>${month[0]}</text>`;}).join('');
 const valid=values.filter(value=>value!=null);
 if(valid.length<2)return `<svg class="metric-sparkline metric-sparkline-empty" viewBox="0 0 144 76" role="img" aria-label="Insufficient trend history">${labels}</svg>`;
 const low=Math.min(...valid),high=Math.max(...valid),span=high-low||Math.max(Math.abs(high)*.1,1),y=value=>48-(value-low)/span*38;
 let pen=false;const path=values.map((value,index)=>{if(value==null){pen=false;return '';}const part=(pen?'L':'M')+(6+index*12).toFixed(1)+' '+y(value).toFixed(1);pen=true;return part;}).join(' ');
 const last=values.findLastIndex(value=>value!=null);
 return `<svg class="metric-sparkline" viewBox="0 0 144 76" role="img" aria-label="Monthly trend over the last 12 months"><title>Monthly trend through ${fmtMonth(through)}. Gaps indicate missing data.</title><path d="${path}" fill="none" stroke="var(--spark-line,#5f7487)" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><circle cx="${6+last*12}" cy="${y(values[last]).toFixed(1)}" r="3" fill="var(--spark-dot,#002c5f)"/>${labels}</svg>`;
}
// Presentation only: apply the same selected-month share cutoff to each KPI,
// never to unit counts, prices, ratios, comparison deltas or trim allocations.
function belowKpiCutoff(row,modelKeys){
 if(modelKeys.some(key=>/^(hyundai|genesis)_/i.test(key)))return false;
 return ['retail_share','search_share','inventory_share'].some(key=>Number.isFinite(row?.[key])&&row[key]<.02);
}
function kpiPeerFilter(prefix,breakdown){
 const hiddenFamilies=new Set(),hiddenModels=new Set();
 if(prefix!=='brandHero'){
  for(const [,row] of breakdown){
   if(!row)continue;
   const keys=metricRankPeers.breakdownKeys[row.family_key]||[];
   if(!belowKpiCutoff(row,keys))continue;
   hiddenFamilies.add(row.family_key);
   keys.forEach(key=>hiddenModels.add(key));
  }
 }
 return {hiddenFamilies,hiddenModels};
}
function kpiCardRow(card){
 const host=card.closest('.hero-metrics'),top=card.getBoundingClientRect().top;
 return [...host.children].filter(peer=>Math.abs(peer.getBoundingClientRect().top-top)<=1);
}
function setKpiList(details,showAll){
 const control=details.querySelector('.kpi-list-toggle');
 if(!control)return;
 const rows=details.querySelectorAll('tbody tr[data-below-cutoff]');
 for(const row of rows)row.hidden=!showAll;
 control.setAttribute('aria-pressed',String(showAll));
 control.textContent=showAll?'Apply 2% cutoff':'Show all ('+details.querySelector('tbody').rows.length+')';
 const empty=details.querySelector('.kpi-filter-empty');
 if(empty)empty.hidden=showAll;
}
function addKpiBreakdown(card,label,entries){
 const metric=card.querySelector('.hero-value');
 const details=document.createElement('details'),summary=document.createElement('summary'),table=document.createElement('table');
 details.className='kpi-breakdown';summary.setAttribute('aria-label',label+' breakdown');
 const button=document.createElement('button');
 button.type='button';button.className='kpi-value-toggle';button.textContent=metric.textContent;
 button.setAttribute('aria-label',metric.textContent+' · show '+label+' breakdown');
 button.setAttribute('aria-expanded','false');metric.replaceChildren(button);
 summary.textContent='Breakdown';
 button.onclick=()=>setKpiRowOpen(card,!details.open);
 summary.onclick=event=>{event.preventDefault();setKpiRowOpen(card,!details.open);};
 details.ontoggle=()=>button.setAttribute('aria-expanded',String(details.open));
 const heading=table.createTHead().insertRow(),body=table.createTBody();
 table.setAttribute('aria-label',label+' by vehicle');
 for(const [index,title] of (isMtd()?['Vehicle','Value']:['Vehicle','Value','M/M','Y/Y','CYTD']).entries()){
  const cell=document.createElement('th');cell.scope='col';cell.setAttribute('aria-sort','none');
  const sort=document.createElement('button');sort.type='button';sort.className='kpi-sort';sort.dataset.column=index;sort.dataset.label=title;sort.textContent=title;cell.append(sort);heading.append(cell);
 }
 if(!entries.length){const cell=body.insertRow().insertCell();cell.colSpan=5;cell.textContent='No comparable vehicle data';}
 for(const [name,value,mom,yoy,cytd,belowCutoff] of entries){
  const item=body.insertRow(),term=document.createElement('th');
  if(belowCutoff)item.dataset.belowCutoff='true';
  term.scope='row';term.textContent=name;item.append(term);
  item.insertCell().textContent=value;
  if(isMtd())continue;
  for(const change of [mom,yoy,cytd||{text:'n/a',direction:''}]){
   const cell=item.insertCell();cell.textContent=change.text;cell.className=change.direction;
  }
 }
 details.append(summary,table);card.append(details);
 if(body.querySelector('[data-below-cutoff]')){
  const control=document.createElement('button');
  control.type='button';control.className='kpi-list-toggle';
  control.title='Hide competitors below 2% in any reported retail, search or inventory share. Hyundai and Genesis are always included.';
  control.onclick=()=>{
   const showAll=control.getAttribute('aria-pressed')!=='true';
   for(const peer of kpiCardRow(card)){
    const list=peer.querySelector('.kpi-breakdown');
    if(list?.open)setKpiList(list,showAll);
   }
  };
  summary.after(control);
  if(!body.querySelector('tr:not([data-below-cutoff])')){
   const empty=document.createElement('p');empty.className='kpi-filter-empty';
   empty.textContent='No vehicles meet the 2% cutoff.';details.append(empty);
  }
  setKpiList(details,false);
 }
}
function setKpiRowOpen(card,open){
 for(const peer of kpiCardRow(card)){
  const details=peer.querySelector('.kpi-breakdown');if(details){
   if(open)setKpiList(details,false);
   details.open=open;peer.querySelector('.kpi-value-toggle')?.setAttribute('aria-expanded',String(open));
  }
  for(const button of peer.querySelectorAll('.trim-band-toggle')){button.setAttribute('aria-expanded',String(open));$(button.getAttribute('aria-controls')).hidden=!open;}
  peer.querySelector('.trim-all-toggle')?.setAttribute('aria-expanded',String(open));
 }
}
function kpiShiftMonth(month,offset){
 const date=new Date(month+'T00:00:00Z');
 date.setUTCMonth(date.getUTCMonth()+offset);return date.toISOString().slice(0,10);
}
function kpiBreakdownRows(prefix,month){
 const mode=state.special?'special':'standard';
 const dates=[month,kpiShiftMonth(month,-1),kpiShiftMonth(month,-12)];
 if(prefix==='brandHero')return models.map(name=>{
  const target=norm(name);
  const history=families.filter(row=>row.target_model===name&&row.segment_mode===mode&&row.family_key.split('__')[0]===target);return [name,...dates.map(date=>history.find(row=>row.month===date)),history];
 });
 const index=rowMap();
 return contextRows(month).filter(row=>row.family_key.split('__')[0]!==norm(models[state.model]))
  .map(row=>[label(row.family),...dates.map(date=>index.get(date+'|'+row.family_key)),[...index.values()].filter(v=>v.family_key===row.family_key)]);
}
function kpiCytdComparison(history,key,type,month){
 const count=+month.slice(5,7),year=+month.slice(0,4),empty={text:'n/a',direction:''};
 const value=y=>{const rows=Array.from({length:count},(_,i)=>history.find(r=>(r.month||r.date_month)===y+'-'+String(i+1).padStart(2,'0')+'-01'));if(rows.some(r=>!r))return null;
  const sum=k=>rows.every(r=>Number.isFinite(r[k]))?rows.reduce((n,r)=>n+r[k],0):null,ratio=(a,b)=>{const n=sum(a),d=sum(b);return n!=null&&d>0?n/d:null;};
  const shares={retail_share:['retail_units','segment_retail_units'],search_share:['search_volume','segment_search_volume'],inventory_share:['inventory_units','segment_inventory_units']};
  if(shares[key])return ratio(...shares[key]);
  if(key==='salesSearch')return ratio('retail_units','search_volume');
  if(key==='inventorySales')return ratio('inventory_units','retail_units');
  if(['searchRatio','stockRatio'].includes(key)){const a=ratio(...shares[key==='searchRatio'?'search_share':'inventory_share']),b=ratio(...shares.retail_share);return a!=null&&b>0?a/b:null;}
  if(type==='currency'||type==='points'){const weight=key.startsWith('incentive')?'retail_units':'average_inventory';if(rows.some(r=>!Number.isFinite(r[key])||!(r[weight]>0)))return null;return rows.reduce((n,r)=>n+r[key]*r[weight],0)/sum(weight);}
  const n=sum(key);return n==null?null:key==='inventory_units'?n/count:n;
 };const current=value(year),prior=value(year-1);if(current==null||prior==null)return empty;
 if(type==='points'){const d=current-prior;return {text:(d>0?'+':'')+d.toFixed(1)+' pts',direction:d>0?'positive':d<0?'negative':''};}
 return compactMetricChange(current,prior,type);
}

function renderCompactMetrics(prefix,rows){
 const host=$(prefix+'Retail').closest('.hero-metrics'),month=months[state.current];
 $(prefix+'Ratios')?.replaceChildren();
 const shifted=offset=>kpiShiftMonth(month,offset);
 const current=rows.find(row=>row.month===month),pm=rows.find(row=>row.month===shifted(-1)),py=rows.find(row=>row.month===shifted(-12));
 host.innerHTML=compactMetricDefinitions(prefix).map(([label,source,key,type,id])=>{
  const value=compactMetricValue(current,key),p=compactMetricChange(value,compactMetricValue(pm,key),type),y=compactMetricChange(value,compactMetricValue(py,key),type);
  const formatted=value==null?'n/a':type==='share'?(value*100).toFixed(1)+'%':type==='ratio'?value.toFixed(2)+'×':value.toLocaleString('en-US',{maximumFractionDigits:0});
  return `<article class="hero-metric${value==null?' metric-unavailable':''}" data-has-data="${value!=null}"><span class="metric-label">${isMtd()&&key==='salesSearch'?'MTD conversion · Sales / Search':label}</span><span class="metric-source">${isMtd()?mtdSource(source,value!=null):compactMetricSource(source,compactMetricThrough(rows,key,month))}</span><div class="metric-body"><div><strong class="hero-value" id="${id}">${formatted}</strong>${isMtd()?'':`<div class="metric-comparison"><span>M/M <span class="${p.direction}">${p.text}</span></span><span>Y/Y <span class="${y.direction}">${y.text}</span></span></div>`}</div>${isMtd()?'':compactMetricSparkline(rows,key,month)}</div></article>`;
 }).join('');
 const breakdown=kpiBreakdownRows(prefix,month),filter=kpiPeerFilter(prefix,breakdown);
 compactMetricDefinitions(prefix).forEach(([label,source,key,type,id])=>{
  const entries=breakdown.map(([name,row,prior,year,history])=>{
   const value=compactMetricValue(row,key);
   return [name,value==null?'n/a':type==='share'?pct(value):type==='ratio'?value.toFixed(2)+'×':Math.round(value).toLocaleString('en-US'),compactMetricChange(value,compactMetricValue(prior,key),type),compactMetricChange(value,compactMetricValue(year,key),type),kpiCytdComparison(history,key,type,month),filter.hiddenFamilies.has(row?.family_key)];
  });
  if(isMtd()&&($(id).closest('.metric-unavailable')||!entries.some(e=>e[1]!=='n/a')))return;
  addKpiBreakdown($(id).closest('.hero-metric'),label,entries);
 });
 if(typeof renderSupplementalMetrics==='function')renderSupplementalMetrics(host,prefix,filter.hiddenModels);
 let band=$(prefix+'Ratios');if(!band){band=document.createElement('section');band.id=prefix+'Ratios';band.className='hero-metrics ratio-band';band.setAttribute('aria-label','Monthly demand and conversion ratios');}
 host.parentElement.querySelector('.insight-strip').insertAdjacentElement('afterend',band);
 band.replaceChildren(...host.querySelectorAll('.ratio-metric'));
 for(const [suffix,text] of [
  ['Ratio','Above 1: search share exceeds retail sales share.'],
  ['StockRatio','Above 1: inventory share exceeds retail sales share.'],
  ['SalesSearch','Higher: more sales per indexed search unit—not a conversion %.'],
  ['InventorySales',isMtd()?'Inventory per sale to date, not a full month.':'Higher: more inventory per monthly sale; slower sell-through.']
 ]){const note=document.createElement('p');note.className='ratio-note';note.textContent=text;$(prefix+suffix).closest('.hero-metric').append(note);}
 const conversion=$(prefix+'SalesSearch').closest('.hero-metric');conversion.title=isMtd()?'MTD retail units per indexed search unit over the same dates.':'Monthly SRS retail units divided by indexed Google search volume. Not a literal search-to-sale conversion percentage.';
}
const nativeRenderVehicleHero=renderVehicleHero;
renderVehicleHero=function(model,segment,v){
 nativeRenderVehicleHero(model,segment,v);
 const key=contextRows().find(row=>row.family_key.split('__')[0]===norm(model))?.family_key;
 renderCompactMetrics('hero',[...rowMap().values()].filter(row=>row.family_key===key));
};

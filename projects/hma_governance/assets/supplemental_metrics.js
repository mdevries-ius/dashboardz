// Reuse approved Hyundai extracts already used by the Genesis-style dashboard.
const supplementalMetrics=__HYUNDAI_SUPPLEMENTAL_METRICS__;
const hyundaiPriceBands=[['Under $30k',-Infinity,30000],['$30k–$40k',30000,40000],['$40k–$50k',40000,50000],['$50k+',50000,Infinity]];
function supplementalScope(prefix){return prefix==='brandHero'?'brand':norm(models[state.model]);}
function supplementalHistory(prefix,key=supplementalScope(prefix)){
 const ops=supplementalMetrics.operational.filter(r=>r.model_series===key),cox=supplementalMetrics.incentives.filter(r=>r.model_series===(key==='brand'?'hyundai':'hyundai_'+key));
 const coxMap=new Map(cox.map(r=>[r.date_month,r]));
 const history=ops.map(r=>({...r,...coxMap.get(r.date_month),month:r.date_month}));
 for(const month of new Set(supplementalMetrics.novemberPrice.map(row=>row.date_month))){
  const price=cloudTheoryPrice(key,month);
  if(!price)continue;
  const index=history.findIndex(r=>r.month===month);
  if(index<0)history.push(price);else history[index]={...history[index],...price};
 }
 return history.sort((a,b)=>a.month.localeCompare(b.month));
}
function novemberPrice(key){return cloudTheoryPrice(key,'2026-11-01');}
function cloudTheoryPrice(key,month){
 const rows=supplementalMetrics.novemberPrice.filter(r=>r.date_month===month&&(key==='brand'||r.model===key)&&Number.isFinite(r.average_inventory)&&r.average_inventory>0&&Number.isFinite(r.weighted_advertised_price)&&Number.isFinite(r.segment_weighted_price)&&r.segment_weighted_price>0);
 const total=rows.reduce((sum,r)=>sum+r.average_inventory,0);
 if(!total)return null;
 const price=rows.reduce((sum,r)=>sum+r.average_inventory*r.weighted_advertised_price,0)/total;
 const benchmark=rows.reduce((sum,r)=>sum+r.average_inventory*r.segment_weighted_price,0)/total;
 return {month,average_inventory:total,weighted_avg_price:price,market_weighted_avg_price:benchmark,price_inventory_weighted_index:benchmark>0?price/benchmark*100:null};
}
function trimAllocation(prefix,month){
 const key=supplementalScope(prefix),rows=supplementalMetrics.trims.filter(r=>r.date_month===month&&(key==='brand'||r.model===key)&&Number.isFinite(r.weighted_advertised_price)&&Number.isFinite(r.average_inventory)&&r.average_inventory>0);
 const total=rows.reduce((sum,r)=>sum+r.average_inventory,0);
 return hyundaiPriceBands.map(([,lo,hi])=>total>0?rows.filter(r=>r.weighted_advertised_price>=lo&&r.weighted_advertised_price<hi).reduce((sum,r)=>sum+r.average_inventory,0)/total:null);
}
function supplementalCard(metricLabel,source,key,type,history,month,prefix='hero',hiddenModels=new Set()){
 const current=history.find(r=>r.month===month),date=new Date(month+'T00:00:00Z'),shift=n=>{const d=new Date(date);d.setUTCMonth(d.getUTCMonth()+n);return d.toISOString().slice(0,10);},value=compactMetricValue(current,key);
 const fmt=v=>v==null?'n/a':type==='currency'?new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',maximumFractionDigits:0}).format(v):v.toFixed(1);
 const change=(prior,currentValue=value)=>{const v=compactMetricValue(prior,key);if(v==null||currentValue==null||(type==='currency'&&v===0))return {text:'n/a',direction:''};const d=type==='currency'?(currentValue/v-1)*100:currentValue-v;return {text:(d>0?'+':'')+d.toFixed(1)+(type==='currency'?'%':' pts'),direction:d>0?'positive':d<0?'negative':''};};
 const p=change(history.find(r=>r.month===shift(-1))),y=change(history.find(r=>r.month===shift(-12)));
 const latestObserved=history.filter(row=>compactMetricValue(row,key)!=null).map(row=>row.month).sort().at(-1);
 const coverage=value==null?` · No ${fmtMonth(month)} observation${latestObserved?' · latest '+fmtMonth(latestObserved):''}`:'';
 const article=document.createElement('article');article.className='hero-metric supplemental-metric'+(value==null?' metric-unavailable':'');article.dataset.hasData=String(value!=null);article.innerHTML=`<span class="metric-label">${metricLabel}</span><span class="metric-source" title="${isMtd()?'':coverage}">${isMtd()?mtdSource(source,value!=null):compactMetricSource(source,compactMetricThrough(history,key,month))}</span><div class="metric-body"><div><strong class="hero-value">${fmt(value)}</strong>${isMtd()?'':`<div class="metric-comparison"><span>M/M <span class="${p.direction}">${p.text}</span></span><span>Y/Y <span class="${y.direction}">${y.text}</span></span></div>`}</div>${isMtd()?'':compactMetricSparkline(history,key,month)}</div>`;
 if(isMtd()&&(value==null||prefix!=='brandHero'))return article;
 const breakdownDates=[month,shift(-1),shift(-12)];
 let peerRows;
 if(prefix==='brandHero'){
  peerRows=models.map(name=>{
   const vehicleHistory=supplementalHistory(prefix,norm(name));
   return [name,...breakdownDates.map(date=>vehicleHistory.find(row=>row.month===date)),vehicleHistory];
  });
 }else{
  const isPrice=key==='weighted_avg_price'||key==='price_inventory_weighted_index';
  const source=isPrice?metricRankPeers.prices:metricRankPeers.incentives;
  const targetKey='hyundai_'+supplementalScope(prefix);
  const relevant=source.filter(row=>breakdownDates.includes(row.month));
  const segment=breakdownDates.map(date=>source.find(row=>row.month===date&&row.rankKey===targetKey)?.segment).find(Boolean);
  const peers=source.filter(row=>segment&&row.segment===segment&&row.rankKey!==targetKey);
  const index=new Map(peers.map(row=>[row.rankKey+'|'+row.month,row]));
  peerRows=[...new Set(peers.map(row=>row.rankKey))].sort().map(id=>[label(id),...breakdownDates.map(date=>index.get(id+'|'+date)),peers.filter(row=>row.rankKey===id),id]);
 }
 addKpiBreakdown(article,metricLabel,peerRows.map(([name,row,prior,year,history,modelKey])=>{
  const currentValue=compactMetricValue(row,key);
  const belowCutoff=modelKey&&(hiddenModels.has(modelKey)||belowKpiCutoff(row,[modelKey]));
  return [name,fmt(currentValue),change(prior,currentValue),change(year,currentValue),kpiCytdComparison(history,key,type,month),belowCutoff];
 }));
 return article;
}
function trimBandRows(prefix,month,band){
 const key=supplementalScope(prefix),[,lo,hi]=hyundaiPriceBands[band],groups=new Map();
 for(const row of supplementalMetrics.trims){
  if(row.date_month!==month||(key!=='brand'&&row.model!==key)||!(row.average_inventory>0)||!Number.isFinite(row.weighted_advertised_price)||row.weighted_advertised_price<lo||row.weighted_advertised_price>=hi)continue;
  const id=row.model+'|'+row.trim,group=groups.get(id)||{model:row.model,trim:row.trim,inventory:0,value:0};group.inventory+=row.average_inventory;group.value+=row.average_inventory*row.weighted_advertised_price;groups.set(id,group);
 }
 const total=[...groups.values()].reduce((sum,r)=>sum+r.inventory,0);
 return [...groups.values()].map(r=>({...r,price:r.value/r.inventory,share:r.inventory/total})).sort((a,b)=>a.price-b.price||a.trim.localeCompare(b.trim));
}
function trimBandDetail(prefix,month,band){
 const rows=trimBandRows(prefix,month,band),escape=value=>String(value).replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
 if(!rows.length)return '<div class="trim-empty">No priced inventory observations in this band.</div>';
 return '<table aria-label="Trims within '+escape(hyundaiPriceBands[band][0])+'"><thead><tr><th>Trim</th><th>Avg. price</th><th>Inventory</th><th>% of band</th></tr></thead><tbody>'+rows.map(r=>'<tr><th scope="row">'+escape((prefix==='brandHero'?r.model.replaceAll('_',' ')+' · ':'')+r.trim)+'</th><td>$'+Math.round(r.price).toLocaleString('en-US')+'</td><td>'+Math.round(r.inventory).toLocaleString('en-US')+'</td><td>'+(r.share*100).toFixed(1)+'%</td></tr>').join('')+'</tbody></table>';
}
function renderSupplementalMetrics(host,prefix,hiddenModels){
 const month=months[state.current],history=supplementalHistory(prefix),anchor=host.children[4];
 const priceSource=month==='2026-11-01'?'CloudTheory · priced in-stock inventory':'CloudTheory';
 for(const [label,source,key,type] of [['Weighted price',priceSource,'weighted_avg_price','currency'],['Price index','CloudTheory · native segment / TCG','price_inventory_weighted_index','points'],['Incentive PNVs','Cox Automotive','incentive_pnv','currency'],['Incentive index','Cox Automotive · native segment / TCG','incentive_index','points']])host.insertBefore(supplementalCard(label,source,key,type,history,month,prefix,hiddenModels),anchor);
 const current=trimAllocation(prefix,month),shift=n=>{const d=new Date(month+'T00:00:00Z');d.setUTCMonth(d.getUTCMonth()+n);return d.toISOString().slice(0,10);},prior=trimAllocation(prefix,shift(-1)),year=trimAllocation(prefix,shift(-12));
 const delta=(a,b)=>{if(isMtd()||a==null||b==null)return '<b class="trim-delta neutral">n/a</b>';const value=Number(((a-b)*100).toFixed(2)),direction=value>0?'positive':value<0?'negative':'neutral';return '<b class="trim-delta '+direction+'">'+(value>0?'+':'')+value.toFixed(2)+'</b>';};
 const mix=document.createElement('article');mix.className='hero-metric trim-mix-card'+(current.every(value=>value==null)?' metric-unavailable':'');
 mix.innerHTML='<div class="trim-mix-title"><button type="button" class="trim-all-toggle" aria-expanded="false">TRIM MIX BY PRICE BAND</button><span>'+ (isMtd()?mtdSource('CloudTheory',current.some(value=>value!=null)):compactMetricSource('CloudTheory',current.some(value=>value!=null)?month:null))+'</span></div><div class="trim-mix-row trim-mix-labels">'+['Price band','Alloc.','M/M · pp','Y/Y · pp'].map((label,i)=>`<span><button type="button" class="kpi-sort" data-column="${i}" data-label="${label}">${label}</button></span>`).join('')+'</div>'+hyundaiPriceBands.map(([label],i)=>`<div class="trim-mix-row" data-band="${i}"><span><button type="button" class="trim-band-toggle" aria-expanded="false" aria-controls="${prefix}TrimBand${i}">${label}</button></span><span class="trim-mix-bar">${current[i]==null?'n/a':`<i style="width:${current[i]*100}%"></i><b>${(current[i]*100).toFixed(1)}%</b>`}</span><span>${delta(current[i],prior[i])}</span><span>${delta(current[i],year[i])}</span><div id="${prefix}TrimBand${i}" class="trim-band-detail" hidden>${trimBandDetail(prefix,month,i)}</div></div>`).join('');
 const ratioAnchor=host.children[10];host.insertBefore(mix,ratioAnchor);
 for(const card of Array.from(host.children).slice(-4))card.classList.add('ratio-metric');
}

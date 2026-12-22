// Brand views consume additive volumes from the governed market export.
function brandScope(){return state.brandScope||'all'}
function brandMarketRows(brand,region='NTL',scope=brandScope()){return BRAND_MARKET.rows.filter(r=>r.scope===scope&&r.brand===brand&&r.region_cd===region).map(r=>({...r,family_key:norm(brand),family:brand}))}
function brandTargetRow(brand,index=state.current){return brandMarketRows(brand).find(r=>r.month===months[index])||null}
function brandPoint(brand,index=state.current,region='NTL',scope=brandScope()){
 const key=norm(brand),map=new Map(brandMarketRows(brand,region,scope).map(r=>[r.month+'|'+key,r])),{a,b,current}=comparisonPair(map,key,index);
 if(!a||!b||!current||a.search_share==null||b.search_share==null||a.retail_share==null||b.retail_share==null)return null;
 const change=(later,earlier,k)=>later?.[k]!=null&&earlier?.[k]!=null?(later[k]-earlier[k])*100:null,pm=map.get(months[index-1]+'|'+key),py=map.get(months[index-12]+'|'+key),p3=prior3ma(map,key,index);
 return {...current,family:brand,key,periodIndex:index,search_share:b.search_share,retail_share:b.retail_share,inventory_share:b.inventory_share,
 prior_search_share:a.search_share,prior_retail_share:a.retail_share,prior_inventory_share:a.inventory_share,
 x:change(b,a,'search_share'),y:change(b,a,'retail_share'),inventoryChange:change(b,a,'inventory_share'),
 searchRetailRatio:b.retail_share?b.search_share/b.retail_share:null,inventoryRetailRatio:b.retail_share&&b.inventory_share!=null?b.inventory_share/b.retail_share:null,
 searchMom:change(current,pm,'search_share'),retailMom:change(current,pm,'retail_share'),searchYoy:change(current,py,'search_share'),retailYoy:change(current,py,'retail_share'),search3ma:change(current,p3,'search_share'),retail3ma:change(current,p3,'retail_share'),
 isTarget:brand==='Hyundai'};
}
function brandPoints(index=state.current){const rows=BRAND_MARKET.competitors.map(brand=>brandPoint(brand,index)).filter(Boolean),average=rows.reduce((s,r)=>s+r.retail_units,0)/Math.max(1,rows.length);return rows.map(r=>({...r,volumeIndex:average?r.retail_units/average:1}))}
function brandSnapshot(index){return brandTargetRow('Hyundai',index)}
function renderBrandInsight(){
 if(isMtd())return renderMtdReadout('Hyundai',brandSnapshot(state.current),'brandInsight');
 const key=['Hyundai',months[state.current],state.comparison,'all'].join('|'),selected=INSIGHT_CACHE.insights?.[key],box=$('brandInsight');
 if(selected){renderInsight('Hyundai',null,'brandInsight',key);$('brandInsightStatus').replaceChildren(...Array.from($('insightStatus').children,n=>n.cloneNode(true)));const source=document.createElement('span');source.textContent=selected.headline_generation_method==='databricks_supervisor'?(selected.headline_editor_status==='ok'?'DBX supervisor · Editorial review':'DBX supervisor'):'Calculated fallback';$('brandInsightStatus').append(source);return}
 const h=brandPoint('Hyundai',state.current,'NTL','all');box.replaceChildren();$('brandInsightStatus').textContent='Calculated fallback · Data '+fmtMonth(months[state.current]);
 if(!h){box.textContent='No complete brand comparison is available for this period.';return}
 const headline=document.createElement('strong'),detail=document.createElement('span');
 headline.textContent=`Hyundai search share ${h.x>=0?'rose':'fell'} ${delta(h.x)} and retail share ${h.y>=0?'rose':'fell'} versus ${state.comparison==='prior3ma'?'the prior three-month average':state.comparison.toUpperCase()}.`;
 detail.className='insight-detail';detail.textContent=` Hyundai holds ${pct(h.search_share)} of search and ${pct(h.retail_share)} of retail in Total Industry.`;
 box.append(headline,detail);
}
function rankedBrands(){
 const selectedMonth=months[state.current];
 return BRAND_MARKET.rows.filter(r=>r.scope===brandScope()&&r.region_cd==='NTL'&&r.month===selectedMonth&&r.retail_units!=null)
  .sort((a,b)=>b.retail_units-a.retail_units||a.brand.localeCompare(b.brand)).map(r=>r.brand);
}
function renderBrandContext(){renderNewsContext('Hyundai',{list:'brandContextList',fresh:'brandNewsFreshness',heading:'brandNewsHeading'})}
function renderBrandDashboard(){
 const rows=brandPoints(),h=rows.find(r=>r.isTarget)||brandSnapshot(state.current),scope=brandScope()==='all'?'Entire U.S. market':'Hyundai SRS segment union (TCG)';
 $('brandComparison').value=state.comparison;$('brandMonth').innerHTML=monthSelect.innerHTML;$('brandMonth').value=String(state.current);$('brandMarketScope').value=brandScope();
 const focus=$('brandFocus');focus.replaceChildren();const brandOption=document.createElement('option');brandOption.value='brand';brandOption.textContent='Brand · Hyundai';focus.append(brandOption);models.forEach((model,index)=>{const option=document.createElement('option');option.value=String(index);option.textContent=model;focus.append(option);});focus.value='brand';
 document.querySelector('.rail-heading').setAttribute('aria-current','page');document.title='Hyundai Sales Intelligence';
 $('brandSegmentMode').textContent=scope+' · '+fmtMonth(months[state.current]);$('brandPeriodTitle').textContent=periodLabel();
 renderCompactMetrics('brandHero',brandMarketRows('Hyundai'));
 renderBrandInsight();renderDemandSeeker();renderBrandContext();
}

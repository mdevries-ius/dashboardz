// Open-period UI reads only the validated snapshot, not historical comparison rows.
function isMtd(month=months[state.current]){return Boolean(DATA.mtd && DATA.mtd.month===month);}
function throughDay(day){
 return day?new Date(day+'T00:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'}):'n/a';
}
function mtdPeriod(){
 const m=DATA.mtd;
 return 'MTD · Retail & search thru '+throughDay(m.through)+' · Inventory thru '+throughDay(m.inventoryThrough);
}
function mtdSource(source,available){
 const m=DATA.mtd,retail=source.includes('SRS'),stock=source.includes('CloudTheory');
 const name=source.split(' · ')[0].replace('SRS','SRS MarketView');
 if(!available)return name+' · MTD · No '+fmtMonth(m.month)+' data';
 if(stock&&retail&&m.through!==m.inventoryThrough)return 'MTD · CloudTheory thru '+throughDay(m.inventoryThrough)+' / SRS thru '+throughDay(m.through);
 return name+' · MTD · thru '+throughDay(stock?m.inventoryThrough:m.through);
}
function renderMtdReadout(name,row,id){
 const box=$(id),brand=name==='Hyundai',m=DATA.mtd;
 const headline=document.createElement('strong'),detail=document.createElement('span'),note=document.createElement('span');
 const market=brand?(brandScope()==='all'?'U.S. market':'competitive market'):row?.source_segment+' segment';
 headline.textContent=name+' recorded '+num(row?.retail_units)+' U.S. retail sales through '+throughDay(m.through)+', or '+pct(row?.retail_share)+' of the '+market+'.';
 detail.className='insight-detail';
 detail.textContent=' Search share was '+pct(row?.search_share)+' over the same period. Inventory share was '+pct(row?.inventory_share)+' through '+throughDay(m.inventoryThrough)+'.';
 note.className='insight-implication';
 const gap=(row?.search_share-row?.retail_share)*100;
 note.textContent=Number.isFinite(row?.search_share)&&Number.isFinite(row?.retail_share)?
  (Math.abs(gap)<.05?'Search and retail shares are near parity.':'Search share is '+Math.abs(gap).toFixed(1)+' pp '+(gap>0?'above':'below')+' retail share.')+
  ' '+(gap>.05?'Check whether availability or pricing is limiting conversion.':gap<-.05?'Watch whether search interest keeps pace with sales.':'Monitor the gap as the month progresses.'):'No matched share comparison is available.';
 box.replaceChildren(headline,detail,note);
 $(brand?'brandInsightStatus':'insightStatus').textContent='MarketView · Google AdOps · CloudTheory';
}
function syncMarketView(controls){
 const m=DATA.mtd;if(!m)return;
 const active=isMtd(),label=fmtMonth(m.month)+' · MTD thru '+throughDay(m.through);
 document.body.classList.toggle('is-mtd',active);
 for(const select of [monthSelect,$('brandMonth')]){
  const option=select.options[months.indexOf(m.month)];if(option)option.textContent=label;
 }
 for(const select of [comparisonSelect,$('brandComparison')]){
  if(!select.querySelector('[value="mtd"]'))select.add(new Option('Reported MTD','mtd'));
  select.querySelector('[value="mtd"]').hidden=!active;
  select.disabled=active;select.value=active?'mtd':state.comparison;
  select.title=active?'Full-month comparisons are unavailable for this partial period.':'';
 }
 const lanes=$('sourceLanes');
 if(!lanes.children.length){
  lanes.hidden=false;
  for(const [name,detail] of [
   ['MarketView · '+throughDay(m.through),m.snapshots+' national reports · '+num(m.hyundai)+' Hyundai / '+num(m.industry)+' U.S. retail. '+num(m.unmappedRetail)+' units without a native segment.'],
   ['AdOps · '+throughDay(m.searchAvailable),'National for brands; all reporting regions for models. Sum indexed opportunities only through '+throughDay(m.through)+' to match sales.'],
   ['CloudTheory · '+throughDay(m.inventoryThrough),'Average inventory across all regions. '+num(m.priced)+' priced in-stock units for trim mix and inventory-weighted price.'],
   ['Cox · '+fmtMonth(m.coxLatest),'Missing current incentives remain gray. No prior values, partial-to-full comparisons or invented regional retail.']
  ]){
   const node=document.createElement('div'),title=document.createElement('strong');
   title.textContent=name;node.append(title,document.createTextNode(detail));lanes.append(node);
  }
 }
 let reports=$('marketviewReports');
 if(reports)reports.hidden=!active;
 if(!active)return;
 const hero=$(state.brand?'brandSegmentMode':'heroSegment');
 hero.textContent=hero.textContent.split(' · ')[0]+' · '+label;
 if(!reports){
  reports=document.createElement('details');reports.id='marketviewReports';
  reports.innerHTML='<summary>MarketView · daily MTD reports</summary><table><thead><tr><th>Through</th><th>Retail sales · MTD</th></tr></thead><tbody></tbody></table>';
 }
 if(reports.parentElement!==controls)controls.append(reports);
 const body=reports.querySelector('tbody');body.replaceChildren();
 const key=state.brand?brandScope():models[state.model];
 for(const [day,value] of [...m.reports[key]].reverse()){
  const row=body.insertRow();row.insertCell().textContent=throughDay(day);row.insertCell().textContent=num(value);
 }
}

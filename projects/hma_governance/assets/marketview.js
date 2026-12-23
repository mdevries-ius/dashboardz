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
 const brand=name==='Hyundai',box=$(id),status=$(brand?'brandInsightStatus':'insightStatus');
 const scope=brand?brandScope():(state.special?'special':'standard');
 const key=[name,DATA.mtd.month,'mtd',scope].join('|'),entry=INSIGHT_CACHE.insights?.[key];
 box.replaceChildren();status.replaceChildren();
 if(!entry){
  box.textContent='No reviewed readout is available for this reporting window.';
  return;
 }
 const headline=document.createElement('strong'),detail=document.createElement('span'),note=document.createElement('span');
 headline.textContent=entry.headline;
 detail.className='insight-detail';detail.textContent=' '+entry.detail;
 note.className='insight-implication';note.textContent=entry.potential_implications;
 if(entry.metric_warnings?.length){
  const flag=document.createElement('div');
  flag.className='metric-discrepancy';
  flag.textContent='Figures differ (Supervisor vs dashboard): '+entry.metric_warnings.join(' · ');
  box.append(flag);
 }
 box.append(headline,detail,note);
 status.textContent='MarketView · Google AdOps · CloudTheory';
}
function syncMarketView(){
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
 if(!active)return;
 const hero=$(state.brand?'brandSegmentMode':'heroSegment');
 hero.textContent=hero.textContent.split(' · ')[0]+' · '+label;
}

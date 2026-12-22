// Fixed deck axes: retail SOM x search SOS; inventory is bubble area.
function renderDemandSeeker(){renderSeeker('demand');renderSeeker('supply');}
function renderSeeker(analysis){
 const supply=analysis==='supply',$s=id=>$(id.replace(/^demand/,analysis)),yKey=supply?'inventory_share':'search_share';
 if($('demandHover'))$('demandHover').hidden=true;
 const panel=$s('demandSeeker'),model=models[state.model],month=months[state.current],brandView=Boolean(state.brand);
 state.demandBrand=brandView;$(brandView?'brandDemandMount':'modelDemandMount').append(panel);
 const filter=$s('demandGeo'),previous=filter.value,mode=state.special?'special':'standard';
 const regions=regional.filter(r=>r.model===model&&r.segment_mode===mode&&r.region_cd!=='NTL'&&r.region_cd!=='NH'&&r.month===month),snapshot=DEMAND_SEEKER[model];
 const deckWindow=!brandView&&month==='2026-11-01'&&state.comparison==='cytd'&&state.special&&snapshot;
 filter.replaceChildren(new Option('All regions','all'),...regions.map(r=>new Option(r.region,r.region_cd)));
 if(deckWindow)filter.add(new Option('Demand Seeker DMAs','dma'));
 filter.value=[...filter.options].some(o=>o.value===previous)?previous:deckWindow?'dma':'all';
 $s('demandPeerPicker').hidden=false;$('compPicker').closest('.control').hidden=true;
 const oems=brandView?rankedBrands():deckWindow?snapshot.national.map(row=>row.name):[];
 const map=rowMap(),target=contextRows().find(r=>r.family_key.split('__')[0]===norm(model)),current=target?comparisonPair(map,target.family_key).b:null;
 const modelNational=contextRows().flatMap(r=>{const b=comparisonPair(map,r.family_key).b;return b?[{name:label(r.family),id:r.family_key,b,history:[...map.values()].filter(v=>v.family_key===r.family_key),focus:r.family_key===target?.family_key}]:[];});
 const fromDeck=r=>({retail_share:r.som,search_share:r.sos,inventory_share:r.inventory_share});
 const modelGeo=filter.value==='dma'?snapshot.dma.map(r=>({name:r.name,b:fromDeck(r)})):regions.filter(r=>filter.value==='all'||r.region_cd===filter.value).map(r=>{
  const index=new Map(regional.filter(v=>v.model===model&&v.segment_mode===mode&&v.region_cd===r.region_cd).map(v=>[v.month+'|'+r.region_cd,v]));return {name:r.region,b:comparisonPair(index,r.region_cd).b,history:[...index.values()]};
 });
 const brandPointAt=(name,region)=>comparisonPair(new Map(brandMarketRows(name,region).map(r=>[r.month+'|'+norm(name),r])),norm(name)).b;
 let candidates=brandView?oems.map(name=>({name,color:seekerOemColor(name),b:brandPointAt(name,'NTL'),history:brandMarketRows(name,'NTL'),focus:name==='Hyundai'})):modelNational;
 if(deckWindow)candidates=snapshot.national.map(r=>({name:r.name,b:fromDeck(r),savedSnapshot:true,history:modelNational.find(v=>norm(v.name)===norm(r.name))?.history||[],focus:r.name===model}));
 if(brandView)candidates=candidates.map(point=>({...point,inventoryUnavailable:norm(point.name)==='tesla'&&point.b?.inventory_units<=1}));
 candidates=candidates.map(r=>({...r,id:r.id||r.name}));
 state.demandSelections??={};const selectionKey=[analysis,brandView?'brand:'+brandScope():model,month,state.comparison,mode,deckWindow?'deck':'source'].join('|');
 const visible=state.demandSelections[selectionKey]??=new Set(candidates.filter(r=>r.b?.retail_share>=.02&&r.b?.[yKey]>=.02&&!(supply&&r.inventoryUnavailable)).map(r=>r.id));
 $s('demandPeerPicker').querySelector('summary').textContent='Include / Exclude · '+visible.size+' / '+candidates.length;
 $s('demandModels').replaceChildren(...candidates.map(({name,id,b})=>{
  const item=document.createElement('label'),input=document.createElement('input');item.className='comp-option';input.type='checkbox';input.checked=visible.has(id);
  input.setAttribute('aria-label',name);input.onchange=()=>{input.checked?visible.add(id):visible.delete(id);renderSeeker(analysis);};
  item.append(input,document.createTextNode(name+' · SOM '+pct(b?.retail_share)+' / '+(supply?'SOI ':'SOS ')+pct(b?.[yKey])));return item;
 }));
 const national=candidates.filter(r=>visible.has(r.id));
 const geo=brandView?regions.filter(r=>filter.value==='all'||filter.value===r.region_cd).map(r=>({name:r.region,b:brandPointAt('Hyundai',r.region_cd),history:brandMarketRows('Hyundai',r.region_cd)})):modelGeo;
 const benchmark=brandView?brandPointAt('Hyundai','NTL'):filter.value==='dma'?fromDeck(snapshot.national[0]):current;
 $s('demandNationalTitle').textContent=brandView?'OEMs by Nation':'National '+(target?.segment||snapshot?.retail_segment||model);
 $s('demandGeoTitle').textContent=(brandView?'Hyundai':model)+(filter.value==='dma'?' by DMA':' by region');$s('demandPeriod').textContent=periodLabel();
 $s('demandBenchmark').textContent=benchmark?'National average | SOM '+pct(benchmark.retail_share)+' · '+(supply?'SOI '+pct(benchmark.inventory_share):'SOS '+pct(benchmark.search_share)+' · Inventory share '+pct(benchmark.inventory_share)):'';
 drawDemandSeeker(analysis+'NationalPlot',national,null,'national',brandView?'Hyundai':model);drawDemandSeeker(analysis+'GeoPlot',geo,benchmark,'geo',brandView?'Hyundai':model);
 const trailCount=panel.querySelectorAll('.demand-prior-mark').length;
 const baseline={mom:'prior month',yoy:'same month last year',cytd:'prior-year CYTD',prior3ma:'prior 3-month average'}[state.comparison];
 $s('demandTrails').checked=state[analysis+'Trails']!==false;$s('demandTrails').title=trailCount?'Hollow marks: '+baseline+'. Dashed lines lead to the selected period.':'No matching historical positions for this selection.';
}
function seekerOemColor(name){const palette={hyundai:'#002060',toyota:'#c78c37',ford:'#4388d6',chevrolet:'#d4b448',honda:'#00aad2',kia:'#c73e46',nissan:'#ad6dcd',tesla:'#dd6666',mercedes_benz:'#8396b5',bmw:'#6484df',ram:'#c67b54',gmc:'#a86262',jeep:'#9b9b50',lexus:'#aa7fb0',subaru:'#60a381'};let hash=0;for(const ch of norm(name))hash=(hash*31+ch.charCodeAt(0))>>>0;return palette[norm(name)]||'hsl('+(hash%360)+' 55% 58%)';}
function demandPriorPoint(point,yKey='search_share'){
 if(!point.history?.length)return null;
 const map=new Map(point.history.map(row=>[row.month+'|trail',row])),pair=comparisonPair(map,'trail');
 const valid=row=>Number.isFinite(row?.retail_share)&&Number.isFinite(row?.[yKey]);
 if(!valid(pair.a)||!valid(pair.b))return null;
 // Never attach another extract's history to an unreconciled saved-deck point.
 if(point.savedSnapshot&&['retail_share',yKey].some(key=>Math.abs(pair.b[key]-point.b[key])>1e-6))return null;
 return pair.a;
}
function demandSeekerDomains(values,benchmark,kind,model,yKey='search_share'){
 const saved=yKey==='search_share'?(DEMAND_REFERENCE.domains[model]||Object.entries(DEMAND_REFERENCE.domains).find(([name])=>norm(name)===norm(model))?.[1])?.[kind]:null,all=[...values,benchmark].filter(Boolean),result={};
 for(const [axis,key] of [['x','retail_share'],['y',yKey]]){
  const v=all.map(row=>row[key]).filter(Number.isFinite),spec=saved?.[axis],step=spec?.step||.05;
  if(kind==='geo'&&v.length){const lo=Math.min(...v),hi=Math.max(...v),span=Math.max(.01,hi-lo),target=span/5,power=10**Math.floor(Math.log10(target)),nice=[1,2,5,10].find(n=>n*power>=target)*power;result[axis]={min:Math.max(0,Math.floor((lo-nice*.5)/nice)*nice),max:Math.ceil((hi+nice*.5)/nice)*nice,step:nice};continue;}
  const min=Math.max(0,Math.min(spec?.min??0,...v.map(x=>Math.floor(x/step)*step))),max=Math.max(spec?.max??.05,...v.map(x=>Math.ceil(x/step)*step));result[axis]={min,max:max>min?max:min+step,step};
 }
 if(kind==='national'){const min=Math.min(result.x.min,result.y.min),max=Math.max(result.x.max,result.y.max);result.x={...result.x,min,max};result.y={...result.y,min,max};}return result;
}
function drawDemandSeeker(id,rows,benchmark,kind,model){
 const supply=id.startsWith('supply'),analysis=supply?'supply':'demand',yKey=supply?'inventory_share':'search_share';
 const svg=$(id),spec=DEMAND_REFERENCE[kind],width=Math.max(280,svg.getBoundingClientRect().width),height=Math.max(260,width*spec.height/spec.width);
 svg._demandArgs=[id,rows,benchmark,kind,model];svg._demandWidth=width;
 svg.setAttribute('viewBox','0 0 '+width+' '+height);svg.replaceChildren();
 const L=Math.max(64,spec.plot.x*width),T=20,W=width-L-24,H=height-T-48,valid=r=>Number.isFinite(r?.retail_share)&&Number.isFinite(r?.[yKey]);
 rows=rows.filter(row=>valid(row.b)&&!(supply&&row.inventoryUnavailable)).map(row=>({...row,prior:state[analysis+'Trails']===false?null:demandPriorPoint(row,yKey)}));svg.append(el('rect',{x:1,y:1,width:width-2,height:height-2,fill:'none',stroke:'var(--line)',class:'demand-frame'}));
 if(!rows.length){svg.append(el('text',{x:width/2,y:height/2,'text-anchor':'middle',class:'demand-axis'},'No observations for the selected period'));return;}
 const domain=demandSeekerDomains(rows.flatMap(r=>[r.b,r.prior].filter(Boolean)),benchmark,kind,model,yKey),x=v=>L+(v-domain.x.min)/(domain.x.max-domain.x.min)*W,y=v=>T+H-(v-domain.y.min)/(domain.y.max-domain.y.min)*H;
 for(const [axis,d] of Object.entries(domain)){
  const step=Math.max(d.step,(d.max-d.min)/10),count=Math.floor((d.max-d.min)/step+.00001);
  for(let i=0;i<=count;i++){const value=d.min+i*step;
   if(axis==='x')svg.append(el('line',{x1:x(value),x2:x(value),y1:T,y2:T+H,class:'demand-gridline'}),el('text',{x:x(value),y:T+H+18,'text-anchor':'middle',class:'demand-tick'},pct(value)));
   else svg.append(el('line',{x1:L,x2:L+W,y1:y(value),y2:y(value),class:'demand-gridline'}),el('text',{x:L-8,y:y(value)+4,'text-anchor':'end',class:'demand-tick'},pct(value)));
  }
 }
 if(kind==='national'){const lo=Math.max(domain.x.min,domain.y.min),hi=Math.min(domain.x.max,domain.y.max);svg.append(el('line',{x1:x(lo),y1:y(lo),x2:x(hi),y2:y(hi),class:'demand-reference-line'}));}
 else if(valid(benchmark))svg.append(el('line',{x1:x(benchmark.retail_share),x2:x(benchmark.retail_share),y1:T,y2:T+H,class:'demand-reference-line'}),el('line',{x1:L,x2:L+W,y1:y(benchmark[yKey]),y2:y(benchmark[yKey]),class:'demand-reference-line'}));
 svg.append(el('text',{x:L+W/2,y:height-9,'text-anchor':'middle',class:'demand-axis'},'Share of Market'),el('text',{transform:'translate('+Math.max(15,L-50)+' '+(T+H/2)+') rotate(-90)','text-anchor':'middle',class:'demand-axis'},supply?'Share of Inventory':'Share of Search'));
 const maxStock=Math.max(.001,...rows.map(r=>Number.isFinite(r.b.inventory_share)?r.b.inventory_share:0)),maxRadius=kind==='geo'?Math.min(14,Math.min(W,H)*.05):Math.min(24,Math.min(W,H)*.25*spec.bubbleScale/100*.48),labels=[];
 const trailLayer=el('g',{'pointer-events':'none',class:'demand-trail-layer','aria-hidden':'true'}),hoverLayer=el('g',{'pointer-events':'none',class:'demand-hover-layer','aria-hidden':'true'});svg.append(trailLayer);
 let activeDot=null;
 for(const point of rows){const {b,name,focus}=point;
  const hasStock=!point.inventoryUnavailable&&Number.isFinite(b.inventory_share)&&b.inventory_share>=0,r=hasStock?Math.max(3,maxRadius*Math.sqrt(b.inventory_share/maxStock)):8,cx=x(b.retail_share),cy=y(b[yKey]),color=kind==='geo'?'var(--demand-geo,#002060)':point.color||(focus?'#002060':DEMAND_REFERENCE.colors[norm(name)]||'#84929F');
  const description=name+' · SOM '+pct(b.retail_share)+' · SOS '+pct(b.search_share)+' · Inventory share '+(hasStock?pct(b.inventory_share):'unavailable');
  const dot=el('circle',{cx,cy,r,fill:hasStock?color:'#84929F','fill-opacity':.4,stroke:hasStock?color:'#84929F','stroke-width':focus?2:1.5,class:'demand-mark',tabindex:'0','aria-label':description});
  let trail=null;if(point.prior){const px=x(point.prior.retail_share),py=y(point.prior[yKey]);trail=el('g',{class:'demand-trail'});trail.append(el('line',{x1:px,y1:py,x2:cx,y2:cy,class:'demand-trail-line'}),el('circle',{cx:px,cy:py,r:3.5,class:'demand-prior-mark'}));trailLayer.append(trail);}
  const hit=el('circle',{cx,cy,r:Math.max(10,r),fill:'transparent',class:'demand-hit','aria-hidden':'true'});
  const move=event=>{const tip=demandHover(),box=tip.getBoundingClientRect();tip.style.left=Math.max(8,Math.min(innerWidth-box.width-8,event.clientX+14))+'px';tip.style.top=Math.max(8,Math.min(innerHeight-box.height-8,event.clientY+14))+'px';};
  const enter=event=>{activeDot=dot;svg.querySelectorAll('.demand-trail.is-hovered').forEach(node=>node.classList.remove('is-hovered'));trail?.classList.add('is-hovered');hoverLayer.replaceChildren();
   const endpoints=kind==='national'?[[x(b[yKey]),cy],[cx,y(b.retail_share)]]:valid(benchmark)?[[x(benchmark.retail_share),cy],[cx,y(benchmark[yKey])]]:[];
   for(const [ex,ey] of endpoints)hoverLayer.append(el('line',{x1:cx,y1:cy,x2:ex,y2:ey,pathLength:1,class:'demand-hover-guide'}),el('circle',{cx:ex,cy:ey,r:3,class:'demand-hover-anchor'}));
   hoverLayer.append(el('circle',{cx,cy,r:r+4,class:'demand-hover-ring'}));
   const tip=demandHover();renderDemandHover(tip,point);tip.hidden=false;if(event.type==='focus'){const box=dot.getBoundingClientRect();move({clientX:box.right,clientY:box.top});}else move(event);};
  const leave=()=>{if(activeDot!==dot)return;activeDot=null;hoverLayer.replaceChildren();trail?.classList.remove('is-hovered');demandHover().hidden=true;};
  for(const node of [dot,hit]){node.addEventListener('pointerenter',enter);node.addEventListener('pointermove',move);node.addEventListener('pointerleave',leave);}
  dot.addEventListener('focus',enter);dot.addEventListener('blur',leave);
  const center=el('circle',{cx,cy,r:2.5,class:'demand-center','pointer-events':'none'});
  const text=el('text',{x:cx,y:cy-r-8,'text-anchor':'start',class:'demand-point-label','pointer-events':'none'},name);svg.append(dot,center,hit,text);labels.push({node:text,cx,cy,r,isTarget:focus});
  if(!hasStock){const cross=el('path',{d:'M'+(cx-4)+' '+(cy-4)+'L'+(cx+4)+' '+(cy+4)+'M'+(cx-4)+' '+(cy+4)+'L'+(cx+4)+' '+(cy-4),class:'demand-missing-inventory','pointer-events':'none',fill:'none',stroke:'var(--red)','stroke-width':2});svg.append(cross);}
 }
 svg.append(hoverLayer);
 placeLabels(labels,{left:L,top:T,right:L+W,bottom:T+H});
}
$('demandGeo').onchange=renderDemandSeeker;
$('demandTrails').onchange=event=>{state.demandTrails=event.target.checked;renderDemandSeeker();};
$('supplyGeo').onchange=()=>renderSeeker('supply');
$('supplyTrails').onchange=event=>{state.supplyTrails=event.target.checked;renderSeeker('supply');};
function demandHover(){let tip=$('demandHover');if(!tip){tip=document.createElement('div');tip.id='demandHover';tip.className='demand-tooltip';tip.role='tooltip';tip.hidden=true;document.body.append(tip);}return tip;}
function demandVolumeComparisons(history,key,month){
 const byMonth=new Map(history.map(r=>[r.month,r])),get=date=>{const value=byMonth.get(date)?.[key];return Number.isFinite(value)?value:null;},change=(a,b)=>a==null||b==null||b===0?null:(a/b-1)*100;
 const value=get(month),mom=change(value,get(kpiShiftMonth(month,-1))),yoy=change(value,get(kpiShiftMonth(month,-12)));
 const year=+month.slice(0,4),count=+month.slice(5,7),total=y=>{const values=Array.from({length:count},(_,i)=>get(y+'-'+String(i+1).padStart(2,'0')+'-01'));return values.every(v=>v!=null)?values.reduce((a,b)=>a+b,0)/(key==='inventory_units'?count:1):null;};
 return {value,mom,yoy,cytd:change(total(year),total(year-1))};
}
function demandShareComparisons(history,key,month){
 const byMonth=new Map(history.map(row=>[row.month,row])),get=date=>{const value=byMonth.get(date)?.[key];return Number.isFinite(value)?value:null;},change=(a,b)=>a==null||b==null?null:(a-b)*100;
 const value=get(month),cytd=kpiCytdComparison(history,key,'share',month);
 return {value,mom:change(value,get(kpiShiftMonth(month,-1))),yoy:change(value,get(kpiShiftMonth(month,-12))),cytd:cytd.text==='n/a'?null:parseFloat(cytd.text)};
}
function renderDemandHover(tip,point){
 const month=months[state.current],heading=document.createElement('strong'),sub=document.createElement('div'),table=document.createElement('table');
 const monthly=point.history?.some(row=>row.month===month);
 heading.className='demand-tip-title';heading.textContent='ⓘ '+point.name;sub.className='demand-tip-sub';sub.textContent=monthly?fmtMonth(month)+' · Monthly shares':periodLabel()+' · Snapshot shares';
 table.setAttribute('aria-label',point.name+' shares and percentage-point comparisons');const head=table.createTHead().insertRow(),body=table.createTBody();
 for(const title of ['Metric','Share','Y/Y','M/M','CYTD']){const cell=document.createElement('th');cell.scope='col';cell.textContent=title;head.append(cell);}
 for(const [name,key] of [['Retail share','retail_share'],['Search share','search_share'],['Inventory share','inventory_share']]){
  const unavailable=key==='inventory_share'&&point.inventoryUnavailable,values=unavailable?{value:null,yoy:null,mom:null,cytd:null}:demandShareComparisons(point.history||[],key,month),row=body.insertRow(),label=document.createElement('th');label.scope='row';label.textContent=name;row.append(label);
  row.insertCell().textContent=pct(!monthly&&!unavailable?point.b[key]:values.value);
  for(const value of [values.yoy,values.mom,values.cytd]){const cell=row.insertCell();cell.textContent=value==null?'n/a':(value>0?'+':'')+value.toFixed(1)+' pp';cell.className=value>0?'positive':value<0?'negative':'';}
 }
 const shares=document.createElement('div');shares.className='demand-tip-sub';shares.textContent='Plotted shares · SOM '+pct(point.b.retail_share)+' · SOS '+pct(point.b.search_share)+' · Inventory '+(point.inventoryUnavailable?'n/a':pct(point.b.inventory_share));
 const note=document.createElement('div');note.className='demand-tip-note';note.textContent='Changes in percentage points · CYTD vs prior-year CYTD.';
 tip.replaceChildren(heading,sub,table);if(state.comparison==='cytd'&&monthly)tip.append(shares);tip.append(note);
 if(point.inventoryUnavailable){const coverage=document.createElement('div');coverage.className='demand-tip-note';coverage.textContent='Tesla inventory share is unavailable: the source snapshot has only one unit, not usable brand-level inventory coverage.';tip.append(coverage);}
}
const demandResize=new ResizeObserver(entries=>{for(const {target} of entries){if(target._demandArgs&&target.getBoundingClientRect().width>0&&Math.abs(target.getBoundingClientRect().width-target._demandWidth)>1)drawDemandSeeker(...target._demandArgs);}});
for(const id of ['demandNationalPlot','demandGeoPlot','supplyNationalPlot','supplyGeoPlot'])demandResize.observe($(id));

// Fixed deck axes: retail SOM x search SOS; inventory is bubble area.
function renderDemandSeeker(){renderSeeker('demand');renderSeeker('supply');}
function renderSeeker(analysis){
 const supply=analysis==='supply',$s=id=>$(id.replace(/^demand/,analysis)),yKey=supply?'inventory_share':'search_share';
 if($('demandHover'))$('demandHover').hidden=true;
 const panel=$s('demandSeeker'),model=models[state.model],month=months[state.current],brandView=Boolean(state.brand);
 state.demandBrand=brandView;
 const mount=$(brandView?'brandDemandMount':'modelDemandMount');
 if(panel.parentElement!==mount)mount.append(panel);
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
 const overlay=$s('demandOverlay'),previousOverlay=overlay.value,overlayNames=brandView?rankedBrands().filter(name=>name!=='Hyundai'&&brandMarketRows(name).some(r=>r.month===month)&&!(supply&&norm(name)==='tesla'&&brandPointAt(name,'NTL')?.inventory_units<=1)):[];
 overlay.replaceChildren(new Option('None',''),...overlayNames.map(name=>new Option(name.replaceAll('_',' '),name)));overlay.value=overlayNames.includes(previousOverlay)?previousOverlay:'';
 overlay.disabled=!brandView;overlay.title=brandView?'Compare an OEM across the same regions.':'Competitor-by-region model observations are not available in this extract; OEM overlays are available in Brand view.';
 if(overlay.value){const name=overlay.value;for(const region of regions.filter(r=>filter.value==='all'||filter.value===r.region_cd))geo.push({name:name.replaceAll('_',' ')+' · '+region.region,b:brandPointAt(name,region.region_cd),history:brandMarketRows(name,region.region_cd),color:'#efaaaa',overlay:true,inventoryUnavailable:norm(name)==='tesla'&&brandPointAt(name,'NTL')?.inventory_units<=1});}
 const benchmark=brandView?brandPointAt('Hyundai','NTL'):filter.value==='dma'?fromDeck(snapshot.national[0]):current;
 const nationalPositions=national.map(point=>({...point,position:seekerPosition(point,'national',yKey)}));
 const geoPositions=geo.map(point=>({...point,regional:true,position:seekerPosition(point,'geo',yKey)}));
 $s('demandNationalTitle').textContent=brandView?'OEMs by Nation':'National '+(target?.segment||snapshot?.retail_segment||model);
 $s('demandGeoTitle').textContent=(brandView?'Hyundai':model)+(filter.value==='dma'?' by DMA':' by region');$s('demandPeriod').textContent=periodLabel();
 $s('demandBenchmark').textContent=benchmark?'National average | SOM '+pct(benchmark.retail_share)+' · '+(supply?'SOI '+pct(benchmark.inventory_share):'SOS '+pct(benchmark.search_share)+' · Inventory share '+pct(benchmark.inventory_share)):'';
 drawDemandSeeker(analysis+'NationalPlot',nationalPositions,null,'national',brandView?'Hyundai':model);drawDemandSeeker(analysis+'GeoPlot',geoPositions,benchmark,'geo',brandView?'Hyundai':model);
 const trailCount=panel.querySelectorAll('.demand-prior-mark').length;
 const baseline={mom:'prior month',yoy:'same month last year',cytd:'prior-year CYTD',prior3ma:'prior 3-month average'}[state.comparison];
 $s('demandTrails').checked=state[analysis+'Trails']!==false;$s('demandTrails').title=trailCount?'Hollow marks: '+baseline+'. Dashed lines lead to the selected period.':'No matching historical positions for this selection.';
 $s('demandMatchAxes').checked=Boolean(state[analysis+'MatchAxes']);
 const partial=isMtd();
 for(const control of [filter,$s('demandTrails'),$s('demandMatchAxes')])control.disabled=partial;
 if(partial){
  overlay.disabled=true;$s('demandTrails').checked=false;$s('demandMatchAxes').checked=false;
  $s('demandBenchmark').textContent='Regional retail is not available in MarketView.';
 }
}
function seekerPosition(point,kind,yKey){
 const supply=yKey==='inventory_share',x=point.b?.retail_share,y=point.b?.[yKey];
 if(!Number.isFinite(x)||!Number.isFinite(y)||x<0||y<0||(supply&&point.inventoryUnavailable))return null;
 const measure=supply?'Inventory':'Search',category=supply?'Supply':'Demand';
 const gap=x>0?Math.abs(y/x-1):y===0?0:Infinity;
 // Compare unrounded shares, allowing for floating-point noise at inclusive cutoffs.
 const within=limit=>gap<=limit+1e-12;
 const balanced=within(.15),deficit=y<x;
 const severity=within(.25)?'Marginal':within(.40)?'Moderate':'Severe';
 const label=balanced?'Balanced':deficit?severity+' '+category+' Deficit':category+' Surplus';
 const detail=balanced?measure+' share is within 15% of retail share.':supply?
  (deficit?'Supply or production constraints may be limiting stock, or sales may be outpacing deliveries.':'A mismatch in available trims, pricing or delivery timing could be slowing sales.'):
  (deficit?'Potential traffic bottleneck or underspend. Strong conversion could also explain the gap.':'Interest may not be turning into sales, or a marquee product may be drawing outsized attention.');
 const basis=x===0?measure+' share vs. zero retail share.':measure+' share is '+
  (y===x?'at parity with':(gap*100).toFixed(1)+'% '+(deficit?'below':'above'))+' retail share.';
 return {label,detail,basis};
}
function seekerLabel(name){
 return ({Mercedes_benz:'Mercedes-Benz',Bmw:'BMW',Gmc:'GMC'})[name]||name.replaceAll('_',' ');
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
// The horizontal projection preserves the plotted Y share; the vertical one preserves X.
// Use the plotted period (including CYTD), not the tooltip's monthly comparison row.
function addSeekerValues(layer,{cx,cy,r,point,endpoints,yKey},bounds){
 const gap=7,height=22;
 const occupied=[{x:cx-r-gap,y:cy-r-gap,width:2*(r+gap),height:2*(r+gap)}];
 const values=[[yKey,yKey==='search_share'?'SOS':'SOI'],['retail_share','SOM']];
 values.forEach(([key,label],i)=>{
  const [ax,ay]=endpoints[i]||[cx,cy],vertical=i===1;
  const group=el('g',{class:'demand-guide-value','data-share':key});
  const text=el('text',{'text-anchor':'middle',y:15},label+' '+pct(point.b[key]));
  group.append(text);layer.append(group);
  const width=Math.ceil(text.getComputedTextLength())+14;
  const dx=ax<cx?-1:1,dy=ay<cy?-1:1;
  const along=vertical?[0,dy]:[dx,0],across=vertical?[-dx,0]:[0,-dy];
  // On or near parity the endpoints can coincide. Try both sides of each line.
  const placements=[along,across,across.map(n=>-n),along.map(n=>-n)].map(([sx,sy])=>[
   ax-width/2+sx*(width/2+gap),ay-height/2+sy*(height/2+gap)
  ]);
  // For short guides, also test just outside the ring or the other label.
  for(const box of occupied)placements.push(
   [ax-width/2,box.y-height-4],[ax-width/2,box.y+box.height+4],
   [box.x-width-4,ay-height/2],[box.x+box.width+4,ay-height/2]
  );
  let best;
  for(const [x,y] of placements){
   const left=Math.max(bounds.left+2,Math.min(x,bounds.right-width-2));
   const top=Math.max(bounds.top+2,Math.min(y,bounds.bottom-height-2));
   const hits=occupied.some(b=>left<b.x+b.width+2&&left+width+2>b.x&&top<b.y+b.height+2&&top+height+2>b.y);
   const score=(hits?10000:0)+Math.abs(x-left)+Math.abs(y-top)+Math.hypot(ax-left-width/2,ay-top-height/2)*.01;
   if(!best||score<best.score)best={x:left,y:top,width,height,score};
   if(!hits&&x===left&&y===top)break;
  }
  occupied.push(best);
  group.setAttribute('transform','translate('+best.x+' '+best.y+')');
  text.setAttribute('x',width/2);
  group.prepend(el('rect',{width,height,rx:3}));
 });
}
function placeSeekerTooltip(tip,event,layer){
 const {width,height}=tip.getBoundingClientRect(),guides=layer.getBoundingClientRect(),gap=14;
 const clamp=(v,max)=>Math.max(8,Math.min(v,max-8));
 const left=clamp(event.clientX+gap,innerWidth-width),top=clamp(event.clientY+gap,innerHeight-height);
 const options=[[left,top],[guides.right+gap,top],[guides.left-gap-width,top],[left,guides.bottom+gap],[left,guides.top-gap-height]];
 let best;
 for(const [x,y] of options){
  const l=clamp(x,innerWidth-width),t=clamp(y,innerHeight-height);
  const overlap=Math.max(0,Math.min(l+width,guides.right)-Math.max(l,guides.left))*Math.max(0,Math.min(t+height,guides.bottom)-Math.max(t,guides.top));
  if(!best||overlap<best.overlap)best={l,t,overlap};
  if(!overlap)break;
 }
 tip.style.left=best.l+'px';tip.style.top=best.t+'px';
}
function drawDemandSeeker(id,rows,benchmark,kind,model){
 const supply=id.startsWith('supply'),analysis=supply?'supply':'demand',yKey=supply?'inventory_share':'search_share';
 const svg=$(id),spec=DEMAND_REFERENCE[kind],width=Math.max(280,svg.getBoundingClientRect().width),height=Math.max(260,width*spec.height/spec.width);
 svg._demandArgs=[id,rows,benchmark,kind,model];svg._demandWidth=width;
 svg.setAttribute('viewBox','0 0 '+width+' '+height);svg.replaceChildren();
 const L=Math.max(64,spec.plot.x*width),T=20,W=width-L-24,H=height-T-48,valid=r=>Number.isFinite(r?.retail_share)&&Number.isFinite(r?.[yKey]);
 rows=rows.filter(row=>valid(row.b)&&!(supply&&row.inventoryUnavailable)).map(row=>({...row,prior:state[analysis+'Trails']===false?null:demandPriorPoint(row,yKey)}));svg.append(el('rect',{x:1,y:1,width:width-2,height:height-2,fill:'none',stroke:'var(--line)',class:'demand-frame'}));
 if(!rows.length){svg.append(el('text',{x:width/2,y:height/2,'text-anchor':'middle',class:'demand-axis'},kind==='geo'&&isMtd()?'Select a completed month for regions':'No observations for the selected period'));return;}
 const domain=demandSeekerDomains(rows.flatMap(r=>[r.b,r.prior].filter(Boolean)),benchmark,kind,model,yKey),x=v=>L+(v-domain.x.min)/(domain.x.max-domain.x.min)*W,y=v=>T+H-(v-domain.y.min)/(domain.y.max-domain.y.min)*H;
 if(kind==='geo'&&state[analysis+'MatchAxes']){const min=Math.min(domain.x.min,domain.y.min),max=Math.max(domain.x.max,domain.y.max),step=Math.max(domain.x.step,domain.y.step);domain.x={min,max,step};domain.y={min,max,step};}
 for(const [axis,d] of Object.entries(domain)){
  const step=Math.max(d.step,(d.max-d.min)/10),count=Math.floor((d.max-d.min)/step+.00001);
  for(let i=0;i<=count;i++){const value=d.min+i*step;
   if(axis==='x')svg.append(el('line',{x1:x(value),x2:x(value),y1:T,y2:T+H,class:'demand-gridline'}),el('text',{x:x(value),y:T+H+18,'text-anchor':'middle',class:'demand-tick'},pct(value)));
   else svg.append(el('line',{x1:L,x2:L+W,y1:y(value),y2:y(value),class:'demand-gridline'}),el('text',{x:L-8,y:y(value)+4,'text-anchor':'end',class:'demand-tick'},pct(value)));
  }
 }
 const parity=kind==='national'||state[analysis+'MatchAxes'];
 if(parity){const lo=Math.max(domain.x.min,domain.y.min),hi=Math.min(domain.x.max,domain.y.max);svg.append(el('line',{x1:x(lo),y1:y(lo),x2:x(hi),y2:y(hi),class:'demand-reference-line demand-parity-line'}));}
 if(kind==='geo'&&valid(benchmark)){svg.append(el('line',{x1:x(benchmark.retail_share),x2:x(benchmark.retail_share),y1:T,y2:T+H,class:'demand-reference-line'}),el('line',{x1:L,x2:L+W,y1:y(benchmark[yKey]),y2:y(benchmark[yKey]),class:'demand-reference-line'}));}
 svg.append(el('text',{x:L+W/2,y:height-9,'text-anchor':'middle',class:'demand-axis'},'Share of Market'),el('text',{transform:'translate('+Math.max(15,L-50)+' '+(T+H/2)+') rotate(-90)','text-anchor':'middle',class:'demand-axis'},supply?'Share of Inventory':'Share of Search'));
 const maxStock=Math.max(.001,...rows.map(r=>Number.isFinite(r.b.inventory_share)?r.b.inventory_share:0)),maxRadius=kind==='geo'?Math.min(14,Math.min(W,H)*.05):Math.min(24,Math.min(W,H)*.25*spec.bubbleScale/100*.48),labels=[];
 const trailLayer=el('g',{'pointer-events':'none',class:'demand-trail-layer','aria-hidden':'true'}),hoverLayer=el('g',{'pointer-events':'none',class:'demand-hover-layer','aria-hidden':'true'});svg.append(trailLayer);
 let activeDot=null;
 for(const point of rows){const {b,name,focus}=point;
  const hasStock=!point.inventoryUnavailable&&Number.isFinite(b.inventory_share)&&b.inventory_share>=0,r=hasStock?Math.max(3,maxRadius*Math.sqrt(b.inventory_share/maxStock)):8,cx=x(b.retail_share),cy=y(b[yKey]),color=point.color||(kind==='geo'?'var(--demand-geo,#002060)':focus?'#002060':DEMAND_REFERENCE.colors[norm(name)]||'#84929F');
  const description=seekerLabel(name)+' · SOM '+pct(b.retail_share)+' · SOS '+pct(b.search_share)+' · Inventory share '+(hasStock?pct(b.inventory_share):'unavailable');
  const dot=el('circle',{cx,cy,r,fill:hasStock?color:'#84929F','fill-opacity':.4,stroke:hasStock?color:'#84929F','stroke-width':focus?2:1.5,class:'demand-mark',tabindex:'0','aria-label':description});
  let trail=null;if(point.prior){const px=x(point.prior.retail_share),py=y(point.prior[yKey]);trail=el('g',{class:'demand-trail'});if(point.overlay)trail.style.setProperty('--trail-color',color);trail.append(el('line',{x1:px,y1:py,x2:cx,y2:cy,class:'demand-trail-line'}),el('circle',{cx:px,cy:py,r:3.5,class:'demand-prior-mark'}));trailLayer.append(trail);}
  const hit=el('circle',{cx,cy,r:Math.max(10,r),fill:'transparent',class:'demand-hit','aria-hidden':'true'});
  const move=event=>placeSeekerTooltip(demandHover(),event,hoverLayer);
  const enter=event=>{activeDot=dot;item.leader?.classList.add('is-active');text.classList.add('is-active');svg.querySelectorAll('.demand-trail.is-hovered').forEach(node=>node.classList.remove('is-hovered'));trail?.classList.add('is-hovered');hoverLayer.replaceChildren();
   const endpoints=parity?[[x(b[yKey]),cy],[cx,y(b.retail_share)]]:valid(benchmark)?[[x(benchmark.retail_share),cy],[cx,y(benchmark[yKey])]]:[];
   for(const [ex,ey] of endpoints)hoverLayer.append(el('line',{x1:cx,y1:cy,x2:ex,y2:ey,pathLength:1,class:'demand-hover-guide'}),el('circle',{cx:ex,cy:ey,r:3,class:'demand-hover-anchor'}));
   hoverLayer.append(el('circle',{cx,cy,r:r+4,class:'demand-hover-ring'}));
   addSeekerValues(hoverLayer,{cx,cy,r,point,endpoints,yKey}, {left:L,top:T,right:L+W,bottom:T+H});
   const tip=demandHover();renderDemandHover(tip,point);tip.hidden=false;if(event.type==='focus'){const box=dot.getBoundingClientRect();move({clientX:box.right,clientY:box.top});}else move(event);};
  const leave=()=>{item.leader?.classList.remove('is-active');text.classList.remove('is-active');if(activeDot!==dot)return;activeDot=null;hoverLayer.replaceChildren();trail?.classList.remove('is-hovered');demandHover().hidden=true;};
  for(const node of [dot,hit]){node.addEventListener('pointerenter',enter);node.addEventListener('pointermove',move);node.addEventListener('pointerleave',leave);}
  dot.addEventListener('focus',enter);dot.addEventListener('blur',leave);
  const center=el('circle',{cx,cy,r:2.5,class:'demand-center','pointer-events':'none'});
  const text=el('text',{x:cx,y:cy-r-8,'text-anchor':'start',class:'demand-point-label'},seekerLabel(name));
  svg.append(dot,center,hit,text);
  const item={node:text,cx,cy,r,isTarget:focus};
  labels.push(item);
  // Labels remain usable even when the bubbles overlap.
  text.addEventListener('pointerenter',enter);text.addEventListener('pointermove',move);text.addEventListener('pointerleave',leave);
  if(point.overlay)text.style.setProperty('fill',color,'important');
  if(!hasStock){const cross=el('path',{d:'M'+(cx-4)+' '+(cy-4)+'L'+(cx+4)+' '+(cy+4)+'M'+(cx-4)+' '+(cy+4)+'L'+(cx+4)+' '+(cy-4),class:'demand-missing-inventory','pointer-events':'none',fill:'none',stroke:'var(--red)','stroke-width':2});svg.append(cross);}
 }
 if(kind==='geo'&&valid(benchmark)){
  const node=el('text',{class:'demand-point-label demand-benchmark-label','pointer-events':'none'},model+' national avg.');
  svg.append(node);
  labels.push({node,cx:x(benchmark.retail_share),cy:y(benchmark[yKey]),r:4,isTarget:true});
 }
 svg.append(hoverLayer);
 placeLabels(labels,{left:L,top:T,right:L+W,bottom:T+H});
 // For crowded clusters, try the nearest clear side before drawing a long leader.
 const boxes=labels.map(({node})=>node.getBBox());
 const gap=(a,b)=>Math.hypot(Math.max(a.x-b.x-b.width,b.x-a.x-a.width,0),Math.max(a.y-b.y-b.height,b.y-a.y-a.height,0));
 for(const [i,item] of labels.entries()){
  const {cx,cy,r,node}=item,box=boxes[i],center={x:cx,y:cy,width:0,height:0};
  const obstruction=rect=>{
   const px=Math.max(rect.x,Math.min(cx,rect.x+rect.width)),py=Math.max(rect.y,Math.min(cy,rect.y+rect.height));
   const dx=px-cx,dy=py-cy;
   return boxes.some((b,j)=>j!==i&&[.2,.4,.6,.8].some(t=>gap(b,{x:cx+dx*t,y:cy+dy*t,width:0,height:0})<2));
  };
  let best=gap(box,center)+(obstruction(box)?100:0);
  if(best<r+10)continue;
  for(const offset of [0,-1,1,-2,2,-3,3,-4,4]){
   for(const side of [-1,1]){
    const rect={width:box.width,height:box.height,x:side<0?cx-r-6-box.width:cx+r+6,y:cy-box.height/2+offset*(box.height+3)};
    rect.x=Math.max(L+3,Math.min(L+W-rect.width-3,rect.x));
    if(offset!==0&&rect.x<cx&&rect.x+rect.width>cx)rect.x=Math.max(L+3,cx-rect.width+12);
    if(rect.y<T+2||rect.y+rect.height>T+H-2)continue;
    const distance=gap(rect,center);
    if(obstruction(rect))continue;
    if(distance>=best||boxes.some((other,j)=>j!==i&&gap(rect,other)<4))continue;
    if(labels.some(p=>gap(rect,{x:p.cx,y:p.cy,width:0,height:0})<p.r+3))continue;
    boxes[i]=rect;best=distance;
   }
  }
  if(boxes[i]!==box)node.setAttribute('transform','translate('+(boxes[i].x-box.x)+' '+(boxes[i].y-box.y)+')');
 }
 // Measure after collision placement so resizing never detaches a leader.
 const leaders=el('g',{'pointer-events':'none','aria-hidden':'true'});
 svg.insertBefore(leaders,labels[0].node);
 for(const [i,item] of labels.entries()){
  const {node,cx,cy,r}=item,box=boxes[i];
  const dx=Math.max(box.x,Math.min(cx,box.x+box.width))-cx;
  const dy=Math.max(box.y,Math.min(cy,box.y+box.height))-cy;
  const distance=Math.hypot(dx,dy);
  if(distance<=r+2)continue;
  const start=Math.min(r,4)/distance,end=1-2/distance;
  item.leader=el('line',{class:'seeker-leader',x1:cx+dx*start,y1:cy+dy*start,
   x2:cx+dx*end,y2:cy+dy*end,'data-label':node.textContent});
  leaders.append(item.leader);
 }
}
$('demandGeo').onchange=renderDemandSeeker;
$('demandTrails').onchange=event=>{state.demandTrails=event.target.checked;renderDemandSeeker();};
$('supplyGeo').onchange=()=>renderSeeker('supply');
$('supplyTrails').onchange=event=>{state.supplyTrails=event.target.checked;renderSeeker('supply');};
for(const analysis of ['demand','supply']){$(analysis+'MatchAxes').onchange=event=>{state[analysis+'MatchAxes']=event.target.checked;renderSeeker(analysis);};$(analysis+'Overlay').onchange=()=>renderSeeker(analysis);}
function demandHover(){let tip=$('demandHover');if(!tip){tip=document.createElement('div');tip.id='demandHover';tip.className='demand-tooltip';tip.role='tooltip';tip.hidden=true;document.body.append(tip);}return tip;}
function demandVolumeComparisons(history,key,month){
 const byMonth=new Map(history.map(r=>[r.month,r])),get=date=>{const value=byMonth.get(date)?.[key];return Number.isFinite(value)?value:null;},change=(a,b)=>a==null||b==null||b===0?null:(a/b-1)*100;
 const value=get(month),mom=change(value,get(kpiShiftMonth(month,-1))),yoy=change(value,get(kpiShiftMonth(month,-12)));
 const year=+month.slice(0,4),count=+month.slice(5,7),total=y=>{const values=Array.from({length:count},(_,i)=>get(y+'-'+String(i+1).padStart(2,'0')+'-01'));return values.every(v=>v!=null)?values.reduce((a,b)=>a+b,0)/(key==='inventory_units'?count:1):null;};
 return {value,mom,yoy,cytd:change(total(year),total(year-1))};
}
function demandShareComparisons(history,key,month){
 const byMonth=new Map(history.map(row=>[row.month,row])),get=date=>{const value=byMonth.get(date)?.[key];return Number.isFinite(value)?value:null;},change=(a,b)=>a==null||b==null?null:(a-b)*100;
 if(typeof isMtd==='function'&&isMtd(month))return {value:get(month),mom:null,yoy:null,cytd:null};
 const value=get(month),cytd=kpiCytdComparison(history,key,'share',month);
 return {value,mom:change(value,get(kpiShiftMonth(month,-1))),yoy:change(value,get(kpiShiftMonth(month,-12))),cytd:cytd.text==='n/a'?null:parseFloat(cytd.text)};
}
function renderDemandHover(tip,point){
 const month=months[state.current],heading=document.createElement('strong'),sub=document.createElement('div'),table=document.createElement('table');
 const monthly=point.history?.some(row=>row.month===month);
 heading.className='demand-tip-title';heading.textContent='ⓘ '+seekerLabel(point.name);sub.className='demand-tip-sub';sub.textContent=isMtd()?mtdPeriod():monthly?fmtMonth(month)+' · Monthly shares':periodLabel()+' · Snapshot shares';
 table.setAttribute('aria-label',point.name+' shares and percentage-point comparisons');const head=table.createTHead().insertRow(),body=table.createTBody();
 for(const title of isMtd()?['Metric','Share']:['Metric','Share','Y/Y','M/M','CYTD']){const cell=document.createElement('th');cell.scope='col';cell.textContent=title;head.append(cell);}
 for(const [name,key] of [['Retail share','retail_share'],['Search share','search_share'],['Inventory share','inventory_share']]){
  const unavailable=key==='inventory_share'&&point.inventoryUnavailable,values=unavailable?{value:null,yoy:null,mom:null,cytd:null}:demandShareComparisons(point.history||[],key,month),row=body.insertRow(),label=document.createElement('th');label.scope='row';label.textContent=name;row.append(label);
  row.insertCell().textContent=pct(!monthly&&!unavailable?point.b[key]:values.value);
  if(!isMtd())for(const value of [values.yoy,values.mom,values.cytd]){const cell=row.insertCell();cell.textContent=value==null?'n/a':(value>0?'+':'')+value.toFixed(1)+' pp';cell.className=value>0?'positive':value<0?'negative':'';}
 }
 const shares=document.createElement('div');shares.className='demand-tip-sub';shares.textContent='Plotted shares · SOM '+pct(point.b.retail_share)+' · SOS '+pct(point.b.search_share)+' · Inventory '+(point.inventoryUnavailable?'n/a':pct(point.b.inventory_share));
 const note=document.createElement('div');note.className='demand-tip-note';note.textContent=isMtd()?'Reported MTD · no full-month comparisons.':'Changes in percentage points · CYTD vs prior-year CYTD.';
 const header=document.createElement('div');header.className='demand-tip-header';header.append(heading);
 const position=point.position;if(position){const badge=document.createElement('span');badge.className='demand-position-badge';badge.textContent=(point.regional?'Industry: ':'')+position.label;badge.title=position.basis;header.append(badge);}
 tip.replaceChildren(header);
 if(position?.detail){const detail=document.createElement('div');detail.className='demand-position-detail';detail.textContent=position.detail;tip.append(detail);}

 tip.append(sub,table);if(state.comparison==='cytd'&&monthly)tip.append(shares);tip.append(note);
 if(position){const basis=document.createElement('div');basis.className='demand-tip-note';basis.textContent=position.basis;tip.append(basis);}
 if(point.inventoryUnavailable){const coverage=document.createElement('div');coverage.className='demand-tip-note';coverage.textContent='Tesla inventory share is unavailable: the source snapshot has only one unit, not usable brand-level inventory coverage.';tip.append(coverage);}
}
const demandResize=new ResizeObserver(entries=>{for(const {target} of entries){if(target._demandArgs&&target.getBoundingClientRect().width>0&&Math.abs(target.getBoundingClientRect().width-target._demandWidth)>1)drawDemandSeeker(...target._demandArgs);}});
for(const id of ['demandNationalPlot','demandGeoPlot','supplyNationalPlot','supplyGeoPlot'])demandResize.observe($(id));

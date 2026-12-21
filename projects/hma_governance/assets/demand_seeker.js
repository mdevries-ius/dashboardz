// Fixed deck axes: retail SOM x search SOS; inventory is bubble area.
function renderDemandSeeker(){
 const panel=$('demandSeeker'),model=models[state.model],month=months[state.current],brandView=Boolean(state.brand);
 state.demandBrand=brandView;$(brandView?'brandDemandMount':'modelDemandMount').append(panel);
 const filter=$('demandGeo'),previous=filter.value,mode=state.special?'special':'standard';
 const regions=regional.filter(r=>r.model===model&&r.segment_mode===mode&&r.region_cd!=='NTL'&&r.region_cd!=='NH'&&r.month===month),snapshot=DEMAND_SEEKER[model];
 const deckWindow=!brandView&&month==='2026-11-01'&&state.comparison==='cytd'&&state.special&&snapshot;
 filter.replaceChildren(new Option('All regions','all'),...regions.map(r=>new Option(r.region,r.region_cd)));
 if(deckWindow)filter.add(new Option('Demand Seeker DMAs','dma'));
 filter.value=[...filter.options].some(o=>o.value===previous)?previous:deckWindow?'dma':'all';
 $('demandPeerPicker').hidden=false;$('compPicker').closest('.control').hidden=true;
 const oems=brandView?rankedBrands():deckWindow?snapshot.national.map(row=>row.name):[];
 const map=rowMap(),target=contextRows().find(r=>r.family_key.split('__')[0]===norm(model)),current=target?comparisonPair(map,target.family_key).b:null;
 const modelNational=contextRows().flatMap(r=>{const b=comparisonPair(map,r.family_key).b;return b?[{name:label(r.family),id:r.family_key,b,focus:r.family_key===target?.family_key}]:[];});
 const fromDeck=r=>({retail_share:r.som,search_share:r.sos,inventory_share:r.inventory_share});
 const modelGeo=filter.value==='dma'?snapshot.dma.map(r=>({name:r.name,b:fromDeck(r)})):regions.filter(r=>filter.value==='all'||r.region_cd===filter.value).map(r=>{
  const index=new Map(regional.filter(v=>v.model===model&&v.segment_mode===mode&&v.region_cd===r.region_cd).map(v=>[v.month+'|'+r.region_cd,v]));return {name:r.region,b:comparisonPair(index,r.region_cd).b};
 });
 const brandPointAt=(name,region)=>comparisonPair(new Map(brandMarketRows(name,region).map(r=>[r.month+'|'+norm(name),r])),norm(name)).b;
 let candidates=brandView?oems.map(name=>({name,b:brandPointAt(name,'NTL'),focus:name==='Hyundai'})):modelNational;
 if(deckWindow)candidates=snapshot.national.map(r=>({name:r.name,b:fromDeck(r),focus:r.name===model}));
 candidates=candidates.map(r=>({...r,id:r.id||r.name}));
 state.demandSelections??={};const selectionKey=[brandView?'brand:'+brandScope():model,month,state.comparison,mode,deckWindow?'deck':'source'].join('|');
 const visible=state.demandSelections[selectionKey]??=new Set(candidates.filter(r=>r.b?.retail_share>=.02&&r.b?.search_share>=.02).map(r=>r.id));
 $('demandPeerPicker').querySelector('summary').textContent='Include / Exclude · '+visible.size+' / '+candidates.length;
 $('demandModels').replaceChildren(...candidates.map(({name,id,b})=>{
  const item=document.createElement('label'),input=document.createElement('input');item.className='comp-option';input.type='checkbox';input.checked=visible.has(id);
  input.setAttribute('aria-label',name);input.onchange=()=>{input.checked?visible.add(id):visible.delete(id);renderDemandSeeker();};
  item.append(input,document.createTextNode(name+' · SOM '+pct(b?.retail_share)+' / SOS '+pct(b?.search_share)));return item;
 }));
 const national=candidates.filter(r=>visible.has(r.id));
 const geo=brandView?regions.filter(r=>filter.value==='all'||filter.value===r.region_cd).map(r=>({name:r.region,b:brandPointAt('Hyundai',r.region_cd)})):modelGeo;
 const benchmark=brandView?brandPointAt('Hyundai','NTL'):filter.value==='dma'?fromDeck(snapshot.national[0]):current;
 $('demandNationalTitle').textContent=brandView?'National OEM comparison':'National '+(target?.segment||snapshot?.retail_segment||model);
 $('demandGeoTitle').textContent=(brandView?'Hyundai':model)+(filter.value==='dma'?' by DMA':' by region');$('demandPeriod').textContent=periodLabel();
 $('demandBenchmark').textContent=benchmark?'National average | SOM '+pct(benchmark.retail_share)+' · SOS '+pct(benchmark.search_share)+' · Inventory share '+pct(benchmark.inventory_share):'';
 drawDemandSeeker('demandNationalPlot',national,null,'national',model);drawDemandSeeker('demandGeoPlot',geo,benchmark,'geo',model);
}
function demandSeekerDomains(values,benchmark,kind,model){
 const saved=(DEMAND_REFERENCE.domains[model]||Object.entries(DEMAND_REFERENCE.domains).find(([name])=>norm(name)===norm(model))?.[1])?.[kind],all=[...values,benchmark].filter(Boolean),result={};
 for(const [axis,key] of [['x','retail_share'],['y','search_share']]){
  const v=all.map(row=>row[key]).filter(Number.isFinite),spec=saved?.[axis],step=spec?.step||.05;
  const min=Math.max(0,Math.min(spec?.min??0,...v.map(x=>Math.floor(x/step)*step))),max=Math.max(spec?.max??.05,...v.map(x=>Math.ceil(x/step)*step));result[axis]={min,max:max>min?max:min+step,step};
 }
 if(kind==='national'){const min=Math.min(result.x.min,result.y.min),max=Math.max(result.x.max,result.y.max);result.x={...result.x,min,max};result.y={...result.y,min,max};}return result;
}
function drawDemandSeeker(id,rows,benchmark,kind,model){
 const svg=$(id),spec=DEMAND_REFERENCE[kind],width=Math.max(280,svg.getBoundingClientRect().width),height=Math.max(260,width*spec.height/spec.width);
 svg._demandArgs=[id,rows,benchmark,kind,model];svg._demandWidth=width;
 svg.setAttribute('viewBox','0 0 '+width+' '+height);svg.replaceChildren();
 const L=Math.max(64,spec.plot.x*width),T=20,W=width-L-24,H=height-T-48,valid=r=>Number.isFinite(r?.retail_share)&&Number.isFinite(r?.search_share);
 rows=rows.filter(row=>valid(row.b));svg.append(el('rect',{x:1,y:1,width:width-2,height:height-2,fill:'none',stroke:'var(--line)',class:'demand-frame'}));
 if(!rows.length){svg.append(el('text',{x:width/2,y:height/2,'text-anchor':'middle',class:'demand-axis'},'No observations for the selected period'));return;}
 const domain=demandSeekerDomains(rows.map(r=>r.b),benchmark,kind,model),x=v=>L+(v-domain.x.min)/(domain.x.max-domain.x.min)*W,y=v=>T+H-(v-domain.y.min)/(domain.y.max-domain.y.min)*H;
 for(const [axis,d] of Object.entries(domain)){
  const step=Math.max(d.step,(d.max-d.min)/10),count=Math.floor((d.max-d.min)/step+.00001);
  for(let i=0;i<=count;i++){const value=d.min+i*step;
   if(axis==='x')svg.append(el('line',{x1:x(value),x2:x(value),y1:T,y2:T+H,class:'demand-gridline'}),el('text',{x:x(value),y:T+H+18,'text-anchor':'middle',class:'demand-tick'},pct(value)));
   else svg.append(el('line',{x1:L,x2:L+W,y1:y(value),y2:y(value),class:'demand-gridline'}),el('text',{x:L-8,y:y(value)+4,'text-anchor':'end',class:'demand-tick'},pct(value)));
  }
 }
 if(kind==='national'){const lo=Math.max(domain.x.min,domain.y.min),hi=Math.min(domain.x.max,domain.y.max);svg.append(el('line',{x1:x(lo),y1:y(lo),x2:x(hi),y2:y(hi),class:'demand-reference-line'}));}
 else if(valid(benchmark))svg.append(el('line',{x1:x(benchmark.retail_share),x2:x(benchmark.retail_share),y1:T,y2:T+H,class:'demand-reference-line'}),el('line',{x1:L,x2:L+W,y1:y(benchmark.search_share),y2:y(benchmark.search_share),class:'demand-reference-line'}));
 svg.append(el('text',{x:L+W/2,y:height-9,'text-anchor':'middle',class:'demand-axis'},'Share of Market'),el('text',{transform:'translate(15 '+(T+H/2)+') rotate(-90)','text-anchor':'middle',class:'demand-axis'},'Share of Search'));
 const maxStock=Math.max(.001,...rows.map(r=>Number.isFinite(r.b.inventory_share)?r.b.inventory_share:0)),maxRadius=kind==='geo'?Math.min(14,Math.min(W,H)*.05):Math.min(24,Math.min(W,H)*.25*spec.bubbleScale/100*.48),labels=[];
 for(const {b,name,focus} of rows){
  const hasStock=Number.isFinite(b.inventory_share)&&b.inventory_share>=0,r=hasStock?Math.max(3,maxRadius*Math.sqrt(b.inventory_share/maxStock)):5,cx=x(b.retail_share),cy=y(b.search_share),color=kind==='geo'?'var(--demand-geo,#002060)':focus?'#002060':DEMAND_REFERENCE.colors[norm(name)]||'#84929F';
  const description=name+' · SOM '+pct(b.retail_share)+' · SOS '+pct(b.search_share)+' · Inventory share '+pct(b.inventory_share);
  const dot=el('circle',{cx,cy,r,fill:hasStock?color:'none','fill-opacity':.4,stroke:color,'stroke-width':focus?2:1.5,class:'demand-mark',tabindex:'0','aria-label':description});
  dot.append(el('title',{},description));
  const hit=el('circle',{cx,cy,r:Math.max(10,r),fill:'transparent',class:'demand-hit','aria-hidden':'true'});
  const move=event=>{const tip=demandHover(),box=tip.getBoundingClientRect();tip.style.left=Math.max(8,Math.min(innerWidth-box.width-8,event.clientX+14))+'px';tip.style.top=Math.max(8,Math.min(innerHeight-box.height-8,event.clientY+14))+'px';};
  const enter=event=>{const tip=demandHover();tip.textContent=description;tip.hidden=false;if(event.type==='focus'){const box=dot.getBoundingClientRect();move({clientX:box.right,clientY:box.top});}else move(event);};
  const leave=()=>demandHover().hidden=true;
  for(const node of [dot,hit]){node.addEventListener('pointerenter',enter);node.addEventListener('pointermove',move);node.addEventListener('pointerleave',leave);}
  dot.addEventListener('focus',enter);dot.addEventListener('blur',leave);
  const center=el('circle',{cx,cy,r:2.5,class:'demand-center','pointer-events':'none'});
  const text=el('text',{x:cx,y:cy-r-8,'text-anchor':'start',class:'demand-point-label','pointer-events':'none'},name);svg.append(dot,center,hit,text);labels.push({node:text,cx,cy,r,isTarget:focus});
 }
 placeLabels(labels,{left:L,top:T,right:L+W,bottom:T+H});
}
$('demandGeo').onchange=renderDemandSeeker;
function demandHover(){let tip=$('demandHover');if(!tip){tip=document.createElement('div');tip.id='demandHover';tip.className='demand-tooltip';tip.role='tooltip';tip.hidden=true;document.body.append(tip);}return tip;}
const demandResize=new ResizeObserver(entries=>{for(const {target} of entries){if(target._demandArgs&&target.getBoundingClientRect().width>0&&Math.abs(target.getBoundingClientRect().width-target._demandWidth)>1)drawDemandSeeker(...target._demandArgs);}});
for(const id of ['demandNationalPlot','demandGeoPlot'])demandResize.observe($(id));

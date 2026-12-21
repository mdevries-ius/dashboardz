// Owner-approved resizable analysis column. Reuse cached narratives and research.
function syncSidebarPreview(){
 document.body.classList.add('sidebar-preview');
 for(const [scope,prefix] of [['main.page','hero'],['#brandDashboard','brandHero']]){
  const page=document.querySelector(scope),readout=page.querySelector('.insight-strip');
  let column=page.querySelector('.dashboard-insight-column');
  if(!column){
   column=document.createElement('aside');column.className='dashboard-insight-column';column.setAttribute('aria-label','Executive analysis and news');
   column.innerHTML='<section class="preview-implications"><h2>IMPLICATIONS</h2><div></div></section><section class="preview-news"><h2 id="'+prefix+'PreviewNewsHeading">PRODUCT &amp; RELEASE CONTEXT</h2><p class="news-freshness" id="'+prefix+'PreviewNewsDate"></p><ul class="news-list" id="'+prefix+'PreviewNewsList"></ul></section>';
   page.append(column);column.prepend(readout);
   const handle=document.createElement('div');handle.className='insight-resizer';handle.tabIndex=0;handle.role='separator';handle.title='Drag to resize the executive readout column';handle.setAttribute('aria-label','Executive readout column width');handle.setAttribute('aria-orientation','vertical');column.prepend(handle);
   handle.onpointerdown=event=>{event.preventDefault();handle.setPointerCapture(event.pointerId);document.body.classList.add('resizing-insights');const startX=event.clientX,startWidth=column.getBoundingClientRect().width;
    handle.onpointermove=e=>setInsightWidth(startWidth+startX-e.clientX,page);
    const end=()=>{handle.onpointermove=null;document.body.classList.remove('resizing-insights');};handle.onpointerup=end;handle.onpointercancel=end;
   };
   handle.onkeydown=event=>{const current=column.getBoundingClientRect().width,step=event.shiftKey?50:10;
    if(['ArrowLeft','ArrowRight','Home'].includes(event.key)){event.preventDefault();setInsightWidth(event.key==='Home'?340:current+(event.key==='ArrowLeft'?step:-step),page);}
   };
  }
  const implications=column.querySelector('.preview-implications > div'),note=readout.querySelector('.insight-implication');
  const key=[state.model,state.brand,state.current,state.comparison,state.special].join('|');
  if(note){note.querySelector('strong')?.remove();implications.replaceChildren(note);}else if(implications.dataset.selection!==key)implications.textContent='No separate implications available for this selection.';
  implications.dataset.selection=key;
  const band=$(prefix+'Ratios'),metrics=page.querySelector('.hero-metrics:not(.ratio-band)');if(band)page.insertBefore(band,metrics);
 }
 const prefix=state.brand?'brandHero':'hero';
 const active=document.querySelector(state.brand?'#brandDashboard':'main.page');setInsightWidth(insightWidth,active,false);
 renderNewsContext(state.brand?'Hyundai':models[state.model],{list:prefix+'PreviewNewsList',fresh:prefix+'PreviewNewsDate',heading:prefix+'PreviewNewsHeading'});
}
let insightWidth=340;try{const saved=Number(localStorage.getItem('hyundai-insight-width'));if(saved>=280)insightWidth=saved;}catch{}
function setInsightWidth(value,page,persist=true){
 if(innerWidth<=900)return;
 insightWidth=Math.round(Math.max(280,Math.min(650,page.getBoundingClientRect().width*.45,value)));
 document.body.style.setProperty('--insight-width',insightWidth+'px');
 document.querySelectorAll('.insight-resizer').forEach(handle=>{handle.setAttribute('aria-valuemin','280');handle.setAttribute('aria-valuemax',String(Math.min(650,Math.floor(page.getBoundingClientRect().width*.45))));handle.setAttribute('aria-valuenow',String(insightWidth));});
 if(persist)try{localStorage.setItem('hyundai-insight-width',String(insightWidth));}catch{}
}
window.addEventListener('resize',()=>setInsightWidth(insightWidth,document.querySelector(state.brand?'#brandDashboard':'main.page'),false));
const previewRender=render,previewBrandRender=renderBrandDashboard;
render=function(){previewRender();syncSidebarPreview();};
renderBrandDashboard=function(){previewBrandRender();syncSidebarPreview();};
syncSidebarPreview();

// Two analysis anchors share the current Brand/model selection and one file.
function markAnalysis(key){
 document.querySelectorAll('[data-analysis]').forEach(link=>link.setAttribute('aria-current',link.dataset.analysis===key?'location':'false'));
}
function selectAnalysis(key){
 state.analysis=key;history.replaceState(null,'','#'+key);markAnalysis(key);
 if(key==='demand-seeker')$('demandSeeker').scrollIntoView({behavior:'smooth',block:'start'});
 else window.scrollTo({top:0,behavior:'smooth'});
}
function syncDashboardSection(){
 document.body.dataset.section='performance';
 $('hyundai-regressions-root').hidden=true;$('hyundai-analytics-studio').hidden=true;
 document.querySelector('main.page').hidden=Boolean(state.brand);$('brandDashboard').hidden=!state.brand;
 // Both pages share the same disclosure, timestamp and open/closed state.
 const controls=document.querySelector(state.brand?'#brandDashboard > .controls':'main.page > .controls');
 const sources=document.querySelector('.control-source');
 if(sources.parentElement!==controls)controls.append(sources);
 syncMarketView(controls);
 markAnalysis(state.analysis||'exec-summary');
}
const analysisBrandDashboard=showBrandDashboard,analysisModelDashboard=showModelDashboard;
showBrandDashboard=function(){state.analysis='exec-summary';analysisBrandDashboard();syncDashboardSection();};
showModelDashboard=function(index=state.model){state.analysis='exec-summary';analysisModelDashboard(index);syncDashboardSection();};
document.querySelectorAll('[data-brand-home]').forEach(button=>button.onclick=showBrandDashboard);
window.addEventListener('hashchange',()=>{if(['#demand-seeker','#exec-summary'].includes(location.hash))selectAnalysis(location.hash.slice(1));});
window.addEventListener('scroll',()=>{const panel=$('demandSeeker');if(panel)markAnalysis(panel.getBoundingClientRect().top<=150?'demand-seeker':'exec-summary');},{passive:true});
syncDashboardSection();
showBrandDashboard();
document.addEventListener('click',event=>{
 const button=event.target.closest('.trim-band-toggle,.trim-all-toggle');if(!button)return;
 const card=button.closest('.trim-mix-card'),isAll=button.classList.contains('trim-all-toggle'),open=button.getAttribute('aria-expanded')!=='true';
 const buttons=isAll?[...card.querySelectorAll('.trim-band-toggle')]:[button];
 for(const control of buttons){control.setAttribute('aria-expanded',String(open));$(control.getAttribute('aria-controls')).hidden=!open;}
 card.querySelector('.trim-all-toggle').setAttribute('aria-expanded',String([...card.querySelectorAll('.trim-band-toggle')].every(control=>control.getAttribute('aria-expanded')==='true')));
});
// Sort only displayed peer rows; metric calculations and denominators are unchanged.
document.addEventListener('click',event=>{
 const button=event.target.closest('.kpi-sort');if(!button)return;
 const table=button.closest('table'),mix=button.closest('.trim-mix-card'),host=table?.tBodies[0]||mix;if(!host)return;
 const column=+button.dataset.column,descending=button.dataset.order!=='descending',rows=table?[...host.rows].filter(row=>row.cells.length===table.tHead.rows[0].cells.length):[...host.querySelectorAll('.trim-mix-row:not(.trim-mix-labels)')];
 const value=row=>{if(mix&&column===0)return +row.dataset.band;const text=(table?row.cells[column]:row.children[column]).textContent.trim();if(column===0)return text;return /^(n\/a|—|–|-|)$/i.test(text)?null:Number(text.replace(/[^\d.+-]/g,''));};
 rows.sort((a,b)=>{const x=value(a),y=value(b);if(x==null||!Number.isFinite(x)&&typeof x==='number')return y==null?0:1;if(y==null||!Number.isFinite(y)&&typeof y==='number')return -1;const result=typeof x==='string'?x.localeCompare(y,undefined,{numeric:true}):x-y;return descending?-result:result;});
 for(const sort of host.closest('.hero-metric').querySelectorAll('.kpi-sort')){sort.textContent=sort.dataset.label;delete sort.dataset.order;sort.closest('th')?.setAttribute('aria-sort','none');}
 button.dataset.order=descending?'descending':'ascending';button.textContent=button.dataset.label+(descending?' ▾':' ▴');button.closest('th')?.setAttribute('aria-sort',button.dataset.order);
 host.append(...rows);
});

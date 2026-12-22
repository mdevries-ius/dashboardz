// Local-only experiment: source metadata shares the metric heading row.
function previewInlineKpis(){
 document.body.classList.add('kpi-inline-preview');
 for(const card of document.querySelectorAll('.hero-metric:not(.trim-mix-card)')){
  const name=card.querySelector(':scope > .metric-label'),source=card.querySelector(':scope > .metric-source');if(!name||!source)continue;
  const header=document.createElement('div');header.className='metric-heading-inline';card.prepend(header);header.append(name,source);
 }
}
const inlineRender=render,inlineBrandRender=renderBrandDashboard;
render=function(){inlineRender();previewInlineKpis();};
renderBrandDashboard=function(){inlineBrandRender();previewInlineKpis();};
previewInlineKpis();

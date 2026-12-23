"""Apply the Demand Seeker-only dashboard shell to the canonical template."""
import re

def apply_layout(html):
    html=html.replace("state.visible=new Set((governed.length?governed:rows).map(d=>d.family_key))","state.visible=new Set(rows.map(d=>d.family_key))")
    html=re.sub(r'<aside class="model-rail".*?</aside>',
        '<aside class="model-rail" aria-label="Analysis navigation"><div class="rail-eyebrow">Analysis</div><nav id="modelRail" class="analysis-links"></nav></aside>',html,count=1,flags=re.S)
    html=re.sub(r'<aside class="side context-card overview-context[^\"]*">.*?</aside>','',html,flags=re.S)
    html=re.sub(r'  <section class="model-quadrants".*?(?=</main>)',
        '<input id="movementToggle" type="checkbox" hidden>\n',html,count=1,flags=re.S)
    begin=html.index('<section id="demandSeeker"')
    end=html.index('</section></div>',begin)+len('</section>')
    panel='''<section id="demandSeeker" class="chart-card" aria-label="Demand Seeker analysis">
<div class="demand-panel-head"><div><h2>Demand Seeker</h2><div id="demandPeriod" class="hint"></div></div>
<div class="demand-local-controls"><label class="demand-trails-control"><input id="demandTrails" type="checkbox" checked>Trails</label><label class="demand-trails-control"><input id="demandMatchAxes" type="checkbox">Match axis</label><label>Geography<select id="demandGeo" class="select"></select></label><label>Overlay OEM<select id="demandOverlay" class="select"><option value="">None</option></select></label>
<details class="comp-picker" id="demandPeerPicker" hidden><summary>Compare OEMs</summary><div class="comp-menu" id="demandModels"></div></details></div></div>
<div class="demand-grid"><div><h3 id="demandNationalTitle"></h3><div class="demand-caption">Retail vs search share · bubble area = inventory share</div><svg id="demandNationalPlot" class="chart" role="img" aria-label="National retail and search shares, inventory bubble area"></svg></div>
<div><h3 id="demandGeoTitle"></h3><div id="demandBenchmark" class="demand-caption"></div><svg id="demandGeoPlot" class="chart" role="img" aria-label="Geography retail and search shares, inventory bubble area"></svg></div></div></section>'''
    supply=panel.replace('id="demand','id="supply').replace('Demand Seeker','Supply Seeker').replace('retail and search shares','retail and inventory shares').replace('Retail vs search share','Retail vs inventory share')
    html=html[:begin]+panel+supply+html[end:]
    renderer="""function render(){
 if(state.brand){renderBrandDashboard();syncDashboardSection();return;}
 const model=models[state.model],rows=chartRows(),base=contextRows(),v=rows.find(r=>r.isTarget)||base.find(r=>r.family_key.split('__')[0]===norm(model)),segment=v?.segment||'';
 document.title=model+' — Hyundai Sales Intelligence';$('segmentName').textContent=segment;$('modelCount').textContent=(state.model+1)+' / '+models.length;$('periodTitle').textContent=periodLabel();
 renderVehicleHero(model,segment,v);renderCompPicker();renderInsight(model,v);renderDemandSeeker();hideTip();syncDashboardSection();
} """
    html=re.sub(r'^function render\(\)\{[^\n]*\}',lambda _:renderer,html,count=1,flags=re.M)
    rail="""function renderModelRail(){modelRail.replaceChildren();for(const [key,title] of [['exec-summary','Exec Summary'],['demand-seeker','Demand Seeker']]){const link=document.createElement('a');link.className='analysis-link';link.href='#'+key;link.textContent=title;link.dataset.analysis=key;link.onclick=event=>{event.preventDefault();selectAnalysis(key);};modelRail.append(link);}}"""
    html=re.sub(r'^function renderModelRail\(\)\{[^\n]*\}',lambda _:rail,html,count=1,flags=re.M)
    html=re.sub(r"document.querySelector\('\.rail-heading'\)\.setAttribute\([^;]+;",'',html)
    html=html.replace('renderBrandInsight();renderDemandSeeker();renderBrandContext();','renderBrandInsight();renderDemandSeeker();syncDashboardSection();')
    html=re.sub(r"\$\('contextPrev'\)\.onclick=\$\('contextNext'\)\.onclick=[^\n]+",'',html)
    html=re.sub(r"\$\('brandContextPrev'\)\.onclick=\$\('brandContextNext'\)\.onclick=[^\n]+",'',html)
    html=html.replace('state.model=+e.target.value;resetVisible();render()','showModelDashboard(+e.target.value)')
    # This dashboard now exposes only the requested two analysis destinations.
    html=re.sub(r'<a class="(?:nav-link|rail-utility)"[^>]*href="#(?:advanced|regressions|analytics-studio)"[^>]*>.*?</a>','',html)
    html=html.replace('<span class="nav-link">Market context</span>','')
    html=re.sub(r'<div class="site-links">.*?</div>','',html,count=1,flags=re.S)
    html=html.replace('<span>Model</span>','<span>Analysis model</span>').replace('<span>Current month</span>','<span>Reporting month</span>')
    html=html.replace('<span>Comp display window</span>','<span>Compare vehicles</span>').replace('<span>Comparison type</span>','<span>Comparison</span>')
    return html

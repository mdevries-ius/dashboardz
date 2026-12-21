"""Read native Demand Seeker formatting without changing the owner deck."""
from pathlib import Path
from zipfile import ZipFile
from xml.etree import ElementTree as E
import hashlib
import posixpath
import re
import io

N={'a':'http://schemas.openxmlformats.org/drawingml/2006/main',
   'p':'http://schemas.openxmlformats.org/presentationml/2006/main',
   'c':'http://schemas.openxmlformats.org/drawingml/2006/chart',
   'r':'http://schemas.openxmlformats.org/officeDocument/2006/relationships'}

def read_reference():
    deck=Path(__file__).resolve().parents[3]/'hma_adhoc/demandseeker/output/test/powerpoint/demandseeker_vehicle_comparison.pptx'
    content=deck.read_bytes()
    result={'source':deck.name,'sha256':hashlib.sha256(content).hexdigest(),'colors':{},'domains':{}}
    with ZipFile(io.BytesIO(content)) as z:
        slides=sorted((x for x in z.namelist() if re.fullmatch(r'ppt/slides/slide\d+.xml',x)),key=lambda x:int(re.search(r'(\d+)\.xml',x)[1]))
        for slide in slides:
            root=E.fromstring(z.read(slide))
            texts=[e.text or '' for e in root.findall('.//a:t',N)]
            model=next((t.split(' by DMA')[0] for t in texts if t.endswith(' by DMA')),None)
            rels=E.fromstring(z.read(slide.replace('slides/','slides/_rels/')+'.rels'))
            targets={r.get('Id'):posixpath.normpath(posixpath.join('ppt/slides',r.get('Target'))) for r in rels}
            frames=sorted(root.findall('.//p:graphicFrame',N),key=lambda f:int(f.find('p:xfrm/a:off',N).get('x')))
            for index,frame in enumerate(frames):
                ref=frame.find('.//c:chart',N)
                if ref is None:continue
                chart_path=targets[ref.get('{'+N['r']+'}id')]
                chart=E.fromstring(z.read(chart_path))
                kind='national' if index==0 else 'geo'
                domains={}
                for axis in chart.findall('.//c:valAx',N):
                    key='x' if axis.find('c:axPos',N).get('val')=='b' else 'y'
                    scale=axis.find('c:scaling',N)
                    domains[key]={tag:float(scale.find('c:'+tag,N).get('val')) for tag in ('min','max')}
                    step=axis.find('c:majorUnit',N)
                    domains[key]['step']=float(step.get('val')) if step is not None else .05
                if model:result['domains'].setdefault(model,{})[kind]=domains
                if slide==slides[0]:
                    extent=frame.find('p:xfrm/a:ext',N)
                    layout=chart.find('.//c:plotArea/c:layout/c:manualLayout',N)
                    result[kind]={'width':round(int(extent.get('cx'))/9525,3),'height':round(int(extent.get('cy'))/9525,3),
                        'plot':{key:float(layout.find('c:'+key,N).get('val')) for key in ('x','y','w','h')},
                        'bubbleScale':float(chart.find('.//c:bubbleScale',N).get('val'))}
                names={}
                for cache in chart.iter():
                    if cache.tag.endswith('dlblRangeCache'):
                        names.update({p.get('idx'):p.find('c:v',N).text for p in cache.findall('c:pt',N)})
                if not names:
                    rel_path=posixpath.join(posixpath.dirname(chart_path),'_rels',posixpath.basename(chart_path)+'.rels')
                    external=chart.find('.//c:externalData',N)
                    if external is not None and rel_path in z.namelist():
                        chart_rels=E.fromstring(z.read(rel_path));rid=external.get('{'+N['r']+'}id')
                        target=next((r.get('Target') for r in chart_rels if r.get('Id')==rid),None)
                        if target:
                            book_path=posixpath.normpath(posixpath.join(posixpath.dirname(chart_path),target))
                            with ZipFile(io.BytesIO(z.read(book_path))) as book:
                                ns={'s':'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
                                shared=[]
                                if 'xl/sharedStrings.xml' in book.namelist():
                                    shared=[''.join(e.itertext()) for e in E.fromstring(book.read('xl/sharedStrings.xml')).findall('s:si',ns)]
                                sheet=E.fromstring(book.read('xl/worksheets/sheet1.xml'))
                                for cell in sheet.findall('.//s:c',ns):
                                    address=cell.get('r','')
                                    if not re.fullmatch(r'A[2-9]\d*|A1\d+',address):continue
                                    v=cell.find('s:v',ns)
                                    value=shared[int(v.text)] if cell.get('t')=='s' and v is not None else ''.join(cell.find('s:is',ns).itertext()) if cell.find('s:is',ns) is not None else v.text if v is not None else ''
                                    if value:names[str(int(address[1:])-2)]=value
                for point in chart.findall('.//c:dPt',N):
                    idx=point.find('c:idx',N).get('val');color=point.find('.//a:solidFill/a:srgbClr',N)
                    if idx in names and color is not None:result['colors'][re.sub(r'[^a-z0-9]+','_',names[idx].lower()).strip('_')]='#'+color.get('val')
    return result

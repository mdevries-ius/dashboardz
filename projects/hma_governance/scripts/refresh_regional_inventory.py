"""Add regional inventory observations without refreshing other dashboard inputs."""
import json
import sys
from datetime import datetime, timezone
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT.parent.parent/'gma_monthlyperformance/scripts'))
from extract_hyundai_search_index import query

def main():
    sql=(ROOT/'sql/regional_inventory.sql').read_text()
    metadata=[]
    rows=query(sql,metadata)
    if not rows or any(r['unresolved_rows'] for r in rows):
        raise ValueError('Regional inventory identity audit failed')
    keys=[(r['month'],r['region_cd'],r['model']) for r in rows]
    if len(keys)!=len(set(keys)):
        raise ValueError('Ambiguous regional model/segment attribution')
    if any(r['inventory_share'] is not None and not 0<=r['inventory_share']<=1 for r in rows):
        raise ValueError('Regional inventory share out of range')
    stamp=datetime.now(timezone.utc)
    archive=ROOT/'data/raw'/stamp.strftime('%Y%m%dT%H%M%SZ')/'regional_inventory'
    archive.mkdir(parents=True)
    (archive/'extract.sql').write_text(sql)
    (archive/'metadata.json').write_text(json.dumps(metadata,indent=2))
    payload=dict(refreshed_at_utc=stamp.isoformat(),source='ius_unity_prod.sandbox.agent_cloudtheory',rows=rows)
    (archive/'observations.json').write_text(json.dumps(payload))
    (ROOT/'data/processed/regional_inventory.json').write_text(json.dumps(payload,separators=(',',':')))
    print(json.dumps(dict(rows=len(rows),through=max(r['month'] for r in rows))))

if __name__=='__main__':main()

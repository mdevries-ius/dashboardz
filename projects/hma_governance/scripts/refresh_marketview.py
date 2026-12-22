"""Extract reported MarketView MTD snapshots; do not add together reporting days."""
import argparse
import json
import sys
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT.parent / 'shared/scripts'))
sys.path.insert(0, str(ROOT.parent.parent / 'gma_monthlyperformance/scripts'))
from source_contracts import atomic_json, load_governed


def extract(month):
    from extract_hyundai_search_index import query

    stamp = datetime.now(timezone.utc)
    folder = ROOT / 'data/raw' / stamp.strftime('%Y%m%dT%H%M%SZ') / 'marketview'
    folder.mkdir(parents=True)
    print(folder, flush=True)
    metadata = []

    def fetch(name, through=None):
        if name == 'prices':
            sql = (ROOT / 'sql/november_supplemental_price.sql').read_text()
            window = "BETWEEN DATE '2025-11-01' AND DATE '2026-11-01'"
            if sql.count(window) != 1:
                raise ValueError('Review the CloudTheory extraction window')
            sql = sql.replace(window, "= DATE '" + month + "'")
        else:
            sql = (ROOT / f'sql/marketview_{name}.sql').read_text().format(month=month, through=through)
        rows = query(sql, metadata)
        (folder / (name + '.sql')).write_text(sql)
        atomic_json(folder / (name + '.json'), rows)
        atomic_json(folder / 'metadata.json', metadata)
        print(name, len(rows), flush=True)
        return rows

    sales = fetch('mtd')
    through = max(date.fromisoformat(row['through_day']) for row in sales)
    for name in ('control', 'identity', 'search', 'inventory', 'prices', 'coverage'):
        fetch(name, through.isoformat())
    atomic_json(folder / 'snapshot.json', dict(month=month, through=through.isoformat(),
                refreshed=datetime.now(timezone.utc).isoformat()))
    return folder


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--month', required=True, type=date.fromisoformat)
    parser.add_argument('--from-snapshot', type=Path)
    parser.add_argument('--extract-only', action='store_true')
    args = parser.parse_args()
    base, digest = load_governed(ROOT.parent)
    closed = date.fromisoformat(base['current_month'])
    if args.month != (closed.replace(day=28) + timedelta(days=4)).replace(day=1):
        raise ValueError('Only the next open reporting month can be attached')
    folder = args.from_snapshot or extract(args.month.isoformat())
    if args.extract_only:
        return
    from marketview_metrics import build
    result = build(folder, args.month.isoformat(), base, digest)
    atomic_json(ROOT / 'data/processed/marketview_mtd.json', result)
    print(json.dumps(result['info']))


if __name__ == '__main__':
    main()

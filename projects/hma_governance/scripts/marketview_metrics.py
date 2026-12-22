"""Build an open-period overlay without changing the certified completed-month series."""
import json
from collections import defaultdict
from datetime import date
from math import isclose
from refresh_governed_data import SEGMENTS, series_key
from source_contracts import unique_rows

FIELDS = {'retail': 'retail_units', 'inventory': 'inventory_units', 'search': 'search_volume'}


def total(values):
    observed = [v for v in values if v is not None]
    return sum(observed) if observed else None


def observations(row, metric, value, denominator):
    key = FIELDS[metric]
    share = value / denominator if value is not None and denominator else None
    if share is not None and (share > 1.00000001 or (metric != 'retail' and share < 0)):
        raise ValueError(f'Invalid {metric} share for {row}')
    row.update({key: value, 'segment_' + key: denominator, metric + '_share': share})


def build(folder, month, base, digest):
    def read(name):
        return json.loads((folder / (name + '.json')).read_text())

    info = read('snapshot')
    sales, controls, search, inventory = map(read, ('mtd', 'control', 'search', 'inventory'))
    through = info['through']
    if info['month'] != month or through[:7] != month[:7] or through != max(r['through_day'] for r in sales):
        raise ValueError('Wrong MarketView reporting window')
    unique_rows(sales, ('through_day', 'model_key'))
    unique_rows(controls, ('through_day',))
    unique_rows(search, ('grain', 'model_key'))
    unique_rows(inventory, ('model_key',))
    daily = defaultdict(list)
    for row in sales:
        if row['start_day'] != month or not month <= row['through_day'] <= through:
            raise ValueError('Unexpected MarketView snapshot date')
        daily[row['through_day']].append(row)
    control = {r['through_day']: r for r in controls}
    for day, rows in daily.items():
        # Each report is already MTD. Never accumulate or difference across dates.
        if (total(r['units'] for r in rows) != control[day]['industry'] or
                total(r['units'] for r in rows if r['make'] == 'hyundai') != control[day]['hyundai']):
            raise ValueError('MarketView control mismatch on ' + day)
    if max(control) != through:
        raise ValueError('Unreconciled latest MarketView report')
    dims = defaultdict(list)
    for row in read('identity'):
        dims[row['model_key']].append(row)
    identity = {k: v[0] for k, v in dims.items() if len(v) == 1}
    targets = {d['segment'] for d in identity.values() if d['make'] == 'hyundai' and d['segment']
               and d['segment'].upper() not in ('MAKE ONLY', 'NON SEGMENTED', 'UNASSIGNED')}
    latest = daily[through]
    search_brand = [r for r in search if r['grain'] == 'brand']
    search_model = [r for r in search if r['grain'] == 'model']
    if not isclose(sum(r['volume'] for r in search_brand), sum(r['volume'] for r in search_model), rel_tol=1e-6):
        raise ValueError('National and all-region search totals differ')
    if any(max(r['days_seen'] for r in rows) != date.fromisoformat(through).day for rows in [search_brand, search_model]):
        raise ValueError('Search is not complete through MarketView cutoff')
    info.update(searchAvailable=min(max(r['available_through'] for r in rows) for rows in [search_brand, search_model]),
                snapshots=len(daily), industry=control[through]['industry'], hyundai=control[through]['hyundai'])
    dates = {r['through_day'] for r in inventory}
    if len(dates) > 1 or any(not day or day[:7] != month[:7] for day in dates):
        raise ValueError('Inconsistent CloudTheory watermark')
    info['inventoryThrough'] = next(iter(dates), None)
    prices, coverage = read('prices'), read('coverage')[0]
    unique_rows(prices, ('model', 'segment', 'trim'))
    if prices and (not inventory or any(r['date_month'] != month for r in prices)
                   or not isclose(sum(r['average_inventory'] for r in prices), coverage['priced'])
                   or not isclose(sum(r['inventory'] for r in inventory if r['make'] == 'hyundai'), coverage['inventory'])):
        raise ValueError('CloudTheory inventory and priced trim coverage mismatch')
    info.update(priced=coverage['priced'], coxLatest=coverage['cox_latest'])
    # Unresolved keys remain in source-make and industry totals, not segment denominators.
    source = {'retail': (latest, 'units'), 'search': (search_brand, 'volume'), 'inventory': (inventory, 'inventory')}
    brands = {}
    unresolved = {}
    for metric, (rows, field) in source.items():
        unresolved[metric] = {r['model_key']: r[field] for r in rows if r['model_key'] not in identity}
        for scope in ('all', 'tcg'):
            by_make = defaultdict(list)
            for r in rows:
                dim = identity.get(r['model_key'], {})
                eligible = dim.get('competitive_set') == 'HMA' if metric == 'inventory' else dim.get('segment') in targets
                if scope == 'tcg' and not eligible:
                    continue
                make = (dim.get('make') or r['make'] or 'Unassigned source').capitalize()
                by_make[make].append(r[field])
            denominator = total(total(v) for v in by_make.values())
            for make, values in by_make.items():
                row = brands.setdefault((scope, make), dict(month=month, scope=scope, region_cd='NTL', region='National', brand=make))
                observations(row, metric, total(values), denominator)
    if brands['all','Hyundai']['retail_units'] != info['hyundai']:
        raise ValueError('Hyundai brand reconciliation failed')
    info['unmappedRetail'] = sum(v or 0 for v in unresolved['retail'].values())
    from source_contracts import atomic_json
    atomic_json(folder / 'unresolved.json', unresolved)
    source['search'] = search_model, 'volume'
    values = {metric: {r['model_key']: r[field] for r in rows if r[field] is not None}
              for metric, (rows, field) in source.items()}
    universe = set.union(*(set(v) for v in values.values())) & identity.keys()
    native = defaultdict(set)
    for key in universe:
        if identity[key]['segment']:
            native[identity[key]['segment']].add(key)
    def amount(metric, keys):
        return total(values[metric].get(k) for k in sorted(keys))
    denominators = {(metric, segment): amount(metric, keys) for metric in values for segment, keys in native.items()}
    full = {name: {k.lower() for k in cfg['members']} for name, cfg in SEGMENTS['model_segments'].items()}
    members = set.union(*full.values())
    if len(members) != 149 or not members <= identity.keys() or not members <= values['search'].keys():
        raise ValueError('All 149 governed search keys must match exactly')
    # Exact competitors; collapse only explicitly governed Hyundai variants within one segment.
    def family(k):
        d = identity[k]
        return d['series'] if k in members and d['make'] == 'hyundai' and d['series'] else k
    families, monthly, keys_by_family = [], [], {}
    reports = {}
    for scope in ('all', 'tcg'):
        reports[scope] = [
            [day, total(r['units'] for r in rows if r['make'] == 'hyundai' and
                        (scope == 'all' or identity.get(r['model_key'], {}).get('segment') in targets))]
            for day, rows in sorted(daily.items())]
    for name in base['models']:
        target = series_key(name)
        standard = identity['hyundai_' + target]['segment']
        for mode, keys in [('standard', native[standard]), ('special', full[name])]:
            grouped = defaultdict(set)
            for k in sorted(keys):
                grouped[family(k), identity[k]['segment']].add(k)
            search_total = amount('search', keys)
            points = []
            for (label, segment), ids in grouped.items():
                dim = identity[sorted(ids)[0]]
                display = label.removeprefix(dim['make'] + '_')
                family_key = label + '__' + series_key(segment)
                keys_by_family[family_key] = sorted(ids)
                row = dict(month=month, target_model=name, segment_mode=mode, family=display,
                           family_key=family_key, segment=SEGMENTS['model_segments'][name]['segment'] if mode == 'special' else standard,
                           source_segment=segment, retail_segment_mismatch=segment != standard)
                for metric in values:
                    denominator = search_total if metric == 'search' else denominators[metric, segment]
                    observations(row, metric, amount(metric, ids), denominator)
                points.append(row)
                if label == target and mode == 'standard':
                    monthly.append(dict(row, model=name))
                    reports[name] = [[day, total(r['units'] for r in rows if r['model_key'] in ids)]
                                     for day, rows in sorted(daily.items())]
            if not isclose(sum(p['search_share'] or 0 for p in points), 1.0, abs_tol=1e-8):
                raise ValueError('Incorrect search denominator: ' + name)
            if name == 'Tucson' and mode == 'special' and (len(keys) != 27 or len(points) != 25 or 'mazda_cx_5' in keys):
                raise ValueError('Tucson Full Set changed')
            families.extend(points)
    if len(monthly) != len(base['models']):
        raise ValueError('Missing Hyundai models')
    unique_rows(families, ('target_model', 'segment_mode', 'family_key'))
    return dict(info=info, reports=reports, base_hash=digest, monthly=monthly, families=families,
                brands=list(brands.values()), prices=prices, breakdownKeys=keys_by_family)

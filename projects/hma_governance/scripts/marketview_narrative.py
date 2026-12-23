"""Open-period inputs for the dashboard's supervisor and final editor."""
import re

from refresh_insights import release_events, reviewed_readout


def selections(overlay):
    targets = {row['target_model']: row['family_key'] for row in overlay['monthly']}
    rows = [r for r in overlay['brands'] if r['brand'] == 'Hyundai']
    rows += [r for r in overlay['families'] if r['family_key'] == targets[r['target_model']]]
    for row in rows:
        name = row.get('target_model', 'Hyundai')
        scope = row.get('segment_mode', row.get('scope'))
        yield '|'.join((name, overlay['info']['month'], 'mtd', scope)), name, scope, row


def investigation_inputs(overlay, context, macro):
    info = overlay['info']
    month = info['month']
    latest = info['through']
    targets = {row['target_model']: row['family_key'] for row in overlay['monthly']}
    news = {name: [e for e in release_events(context, name, month, []) if e['event_date'] <= latest]
            for name in targets}
    brand_news = sorted([e for events in news.values() for e in events if e['matches_target_model']],
                        key=lambda e: e['event_date'], reverse=True)[:4]
    for key, name, scope, row in selections(overlay):
        if name == 'Hyundai':
            market = ('U.S. Total Industry, including make-only search. Use national brand AdOps'
                      if scope == 'all' else 'Hyundai TCG: union of Hyundai native segments for search and sales, '
                      'excluding make-only; governed HMA inventory competitive set')
        else:
            members = ', '.join(overlay['breakdownKeys'][row['family_key']])
            market = (f"national {row['source_segment']}; target keys only: {members}. "
                      "Retail and inventory use the full native segment. Search uses all regions and ")
            if scope == 'special':
                market += (f"the Full Set custom {row['segment']} search group. "
                           "Distinguish this scope from native shares; focus on inventory vs sales")
            else:
                market += "the native segment"
        yield dict(selection_key=key,
                   snapshot=dict(target_model=name, selected_month=month, comparison_type='mtd',
                                 through=latest, inventory_through=info['inventoryThrough'],
                                 market_scope=market, segment_mode=scope, chart_view='dashboard_state'),
                   release_events=news.get(name, brand_news)[:3],
                   macro_industry_events=[e for e in macro.get('context', {}).get('bullets', [])
                                          if month <= e.get('date', '') <= latest][:3])


def metric_warnings(copy, row):
    """Flag explicit current shares, not deltas, ratios or variant comparisons."""
    text = (copy["detail"].split(";")[0] + ". " + copy["headline"]).lower()
    warnings = []
    for metric, label in (("retail", "retail share"), ("search", "search(?: share| interest)?"),
                          ("inventory", "inventory(?: share)?")):
        value = row.get(metric + "_share")
        if value is None:
            continue
        number = r"(\d+(?:\.\d+)?)%"
        match = re.search(rf"\b{label} (?:(?:of|at|stood at|stands at|trails at|lagging at) )?{number}"
                          rf"|(?<![+\-\d.]){number} {label}\b", text)
        if match:
            stated = match[1] or match[2]
            decimals = len(stated.partition(".")[2])
            if abs(float(stated) - value * 100) > 0.5 * 10 ** -decimals + 1e-9:
                warnings.append(f"{metric.title()} {stated}% vs {value:.1%}")
    units = re.search(r"\b(\d[\d,]*) units sold|converts (\d[\d,]*) units", text)
    if units and row.get("retail_units") is not None:
        stated = units[1] or units[2]
        if int(stated.replace(",", "")) != row["retail_units"]:
            warnings.append(f"Sales {stated} vs {row['retail_units']:,}")
    return warnings


def published_readouts(overlay, supervisor):
    if supervisor.get("data_generated_at") != overlay["info"]["refreshed"]:
        return {}
    result = {}
    for key, _, _, row in selections(overlay):
        copy = reviewed_readout(key, supervisor)
        if copy:
            copy["metric_warnings"] = metric_warnings(copy, row)
            result[key] = copy
    return result

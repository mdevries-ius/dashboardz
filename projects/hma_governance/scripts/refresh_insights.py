"""Publish reviewed dashboard copy without recalculating report metrics."""
from __future__ import annotations

import argparse
import calendar
import hashlib
import json
import re
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Any


ROOT = Path(__file__).resolve().parents[1]
INSTRUCTIONS_ROOT = ROOT / "instructions"
DATA_PATH = ROOT.parent / "shared" / "data" / "governed" / "quadchart.json"
SUPERVISOR_CONTEXT_PATH = ROOT / "data" / "processed" / "supervisor_context.json"
OUTPUT_PATH = ROOT / "data" / "processed" / "insights.json"
PUBLIC_PATH = ROOT / "public" / "data" / "insights.json"
REPORT_STATE_PATH = INSTRUCTIONS_ROOT / "configuration" / "report_state.md"
FALLBACK_CONFIG_PATH = INSTRUCTIONS_ROOT / "configuration" / "deterministic_fallback.md"
AGENT_REGISTRY_PATH = INSTRUCTIONS_ROOT / "configuration" / "databricks_agent_registry.md"

from instruction_loader import load_markdown_json
from narrative_formatting import ensure_signed_changes

REPORT_STATE = load_markdown_json(REPORT_STATE_PATH)
FALLBACK_CONFIG = load_markdown_json(FALLBACK_CONFIG_PATH)
AGENT_REGISTRY = load_markdown_json(AGENT_REGISTRY_PATH)
COMPARISON = str(REPORT_STATE["comparison_type"])
MODE = str(REPORT_STATE["segment_mode"])
SUPERVISOR_AGENT_LABELS = AGENT_REGISTRY["agent_display_labels"]


def norm(value: str) -> str:
    return re.sub(r"^_|_$", "", re.sub(r"[^a-z0-9]+", "_", value.lower()))


def release_events(context: dict[str, Any], model: str, month: str, mover_labels: list[str]) -> list[dict[str, Any]]:
    year, month_number = int(month[:4]), int(month[5:7])
    period_end = date(year, month_number, calendar.monthrange(year, month_number)[1])
    period_start = period_end - timedelta(days=150)
    events = []
    for bullet in context.get("contexts", {}).get(model, {}).get("bullets", []):
        try:
            event_date = date.fromisoformat(str(bullet.get("date", "")))
        except ValueError:
            continue
        if not period_start <= event_date <= period_end:
            continue
        literal = {
            "event_id": "event_" + hashlib.sha256(f"{bullet.get('date')}|{bullet.get('headline')}".encode()).hexdigest()[:12],
            "event_date": event_date.isoformat(),
            "headline": str(bullet.get("headline", "")),
            "outlet": str(bullet.get("outlet", "")),
            "models": list(bullet.get("models", [])),
            "url": str(bullet.get("url", "")),
            "context_hypothesis": str(bullet.get("context", "")),
            "source_owner": "Product & Release Context",
            "approved_for_context": True,
        }
        event_models = [norm(value) for value in literal["models"]]
        literal["matches_target_model"] = any(
            norm(model) in event_model or event_model in norm(model) for event_model in event_models
        )
        literal["matched_competitive_models"] = [
            label for label in mover_labels
            if any(norm(label) in event_model or event_model in norm(label) for event_model in event_models)
        ]
        if literal["headline"] and literal["url"].startswith(("https://", "http://")):
            events.append(literal)
    return sorted(events, key=lambda item: item["event_date"], reverse=True)[:int(FALLBACK_CONFIG["release_event_candidate_maximum"])]


def closed_input(data, context, model, month, comparison, mode, macro_context):
    snapshot = dict(target_model=model, selected_month=month, comparison_type=comparison,
                    month_label=date.fromisoformat(month).strftime("%B %Y"), segment_mode=mode)
    if model == "Hyundai":
        competitors = json.loads((DATA_PATH.parent / "brand_market.json").read_text())["competitors"]
        snapshot.update(competitive_brands=competitors, market_scope=(
            "Entire U.S. market" if mode == "all" else "Hyundai competitive market (TCG)"))
        news = [event for name in data["models"] for event in release_events(context, name, month, competitors)]
        news = list({e["event_id"]: e for e in news}.values())
    else:
        news = release_events(context, model, month, [])
    return dict(selection_key="|".join((model, month, comparison, mode)), snapshot=snapshot,
                release_events=news, macro_industry_events=macro_context.get("context", {}).get("bullets", []))


def reviewed_readout(key, supervisor):
    entry = supervisor.get("contexts", {}).get(key, {})
    if entry.get("status") not in {"ok", "stale"} or not entry.get("headline"):
        return None
    sources = list(entry.get("sources") or [])
    for agent in entry.get("agents_used") or []:
        label = SUPERVISOR_AGENT_LABELS.get(agent)
        if label and label not in sources:
            sources.append(label)
    copy = {field: ensure_signed_changes((entry.get(field) or "").strip())
            for field in ("headline", "detail", "potential_implications")}
    return dict(copy, selection_key=key, sources=sources, source="supervisor_context_cache",
                confidence=entry.get("confidence", "unrated"),
                headline_generation_method="databricks_supervisor",
                headline_generated_at=entry.get("headline_generated_at") or supervisor.get("generated_at"),
                headline_editor_status=entry.get("editor_status", "not_run"))


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--force", action="store_true", help="Regenerate even when the input hash is unchanged.")
    parser.add_argument("--brand-only", action="store_true", help="Refresh Hyundai brand copy and retain other cached headlines.")
    parser.add_argument("--model-comparisons", action="store_true", help="Refresh every model comparison for the latest reporting month.")
    args = parser.parse_args()

    data = json.loads(DATA_PATH.read_text(encoding="utf-8"))
    supervisor_context = json.loads(SUPERVISOR_CONTEXT_PATH.read_text(encoding="utf-8")) if SUPERVISOR_CONTEXT_PATH.exists() else {"contexts": {}}
    month = data["current_month"]
    comparisons = ("mom", "yoy", "prior3ma", "cytd") if args.model_comparisons else (COMPARISON,)
    mode = "standard" if args.model_comparisons else MODE
    keys = ["|".join((name, month, comparison, mode))
            for name in ([] if args.brand_only else data["models"]) for comparison in comparisons]
    if not args.model_comparisons:
        keys.append("|".join(("Hyundai", month, COMPARISON, "all")))
    selected = {key: reviewed_readout(key, supervisor_context) for key in keys}
    data_hash = hashlib.sha256(
        json.dumps(data, ensure_ascii=False, sort_keys=True, separators=(",", ":")).encode("utf-8")
    ).hexdigest()
    signature = hashlib.sha256(json.dumps([data_hash, selected], sort_keys=True).encode()).hexdigest()
    existing = json.loads(OUTPUT_PATH.read_text(encoding="utf-8")) if OUTPUT_PATH.exists() else {}
    if not args.force and existing.get("input_hash") == signature and existing.get("insights"):
        public_existing = {
            key: existing[key]
            for key in (
                "schema_version", "generated_at", "headline_generated_at", "data_generated_at",
                "data_hash", "coverage", "insights",
            )
            if key in existing
        }
        rendered = json.dumps(public_existing, ensure_ascii=False, indent=2) + "\n"
        PUBLIC_PATH.parent.mkdir(parents=True, exist_ok=True)
        PUBLIC_PATH.write_text(rendered, encoding="utf-8")
        print(json.dumps({"status": "cached", "insights": len(existing["insights"]), "output": str(OUTPUT_PATH)}, indent=2))
        return

    generated_at = datetime.now(timezone.utc).isoformat()
    insights: dict[str, dict[str, Any]] = dict(existing.get("insights", {})) if args.brand_only or args.model_comparisons else {}
    for key, readout in selected.items():
        if readout:
            insights[key] = readout
        elif existing.get("data_hash") == data_hash and key in existing.get("insights", {}):
            insights[key] = existing["insights"][key]

    output = {
        "schema_version": "hma_dashboard_state_headline_cache_v3",
        "generated_at": generated_at,
        "headline_generated_at": generated_at,
        "data_generated_at": data.get("generated_at"),
        "data_hash": data_hash,
        "input_hash": signature,
        "coverage": {
            "month": month,
            "comparison": COMPARISON,
            "segment_mode": MODE,
            "scope": "one_state_per_model",
        },
        "insights": insights,
    }
    rendered = json.dumps(output, ensure_ascii=False, indent=2) + "\n"
    public_output = {
        key: output[key]
        for key in (
            "schema_version", "generated_at", "headline_generated_at", "data_generated_at",
            "data_hash", "coverage", "insights",
        )
    }
    public_rendered = json.dumps(public_output, ensure_ascii=False, indent=2) + "\n"
    OUTPUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    PUBLIC_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT_PATH.write_text(rendered, encoding="utf-8")
    PUBLIC_PATH.write_text(public_rendered, encoding="utf-8")
    print(json.dumps({
        "status": "generated",
        "supervisor_generated": sum(item["headline_generation_method"] == "databricks_supervisor" for item in insights.values()),
        "output": str(OUTPUT_PATH),
    }, indent=2))


if __name__ == "__main__":
    main()

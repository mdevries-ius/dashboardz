#!/usr/bin/env python3
"""Ask the configured Databricks supervisor for governed explanatory context."""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import shutil
import socket
import subprocess
import sys
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from pathlib import Path
from typing import Any


ROOT = Path(__file__).resolve().parents[1]
INSTRUCTIONS_ROOT = ROOT / "instructions"
DATA_PATH = ROOT.parent / "shared" / "data" / "governed" / "quadchart.json"
COMP_CONTEXT_PATH = ROOT / "data" / "processed" / "comp_context.json"
MACRO_CONTEXT_PATH = ROOT / "data" / "processed" / "macro_context.json"
OUTPUT_PATH = ROOT / "data" / "processed" / "supervisor_context.json"
AUDIT_PATH = ROOT / "data" / "processed" / "supervisor_audit.json"
PROMPT_PATH = INSTRUCTIONS_ROOT / "agents" / "databricks_supervisor.md"
EDITOR_PROMPT_PATH = INSTRUCTIONS_ROOT / "agents" / "executive_headline_editor.md"
CONFIG_PATH = INSTRUCTIONS_ROOT / "configuration" / "databricks_agent_registry.md"
RUNTIME_PATH = INSTRUCTIONS_ROOT / "configuration" / "databricks_supervisor.md"
EDITOR_RUNTIME_PATH = INSTRUCTIONS_ROOT / "configuration" / "executive_headline_editor.md"
REPORT_STATE_PATH = INSTRUCTIONS_ROOT / "configuration" / "report_state.md"
EVALUATOR_PATH = INSTRUCTIONS_ROOT / "evaluators" / "databricks_supervisor.md"
EDITOR_EVALUATOR_PATH = INSTRUCTIONS_ROOT / "evaluators" / "executive_headline_editor.md"
SHARED_CONTEXT_PATH = INSTRUCTIONS_ROOT / "context" / "narrative_metric_semantics.md"
DATA_GOVERNANCE_PATH = INSTRUCTIONS_ROOT / "context" / "data_governance.md"

sys.path.insert(0, str(ROOT / "scripts"))
from instruction_loader import load_markdown, load_markdown_json  # noqa: E402
from narrative_formatting import ensure_signed_changes  # noqa: E402
from refresh_insights import closed_input  # noqa: E402

RUNTIME_CONFIG = load_markdown_json(RUNTIME_PATH)
EDITOR_RUNTIME_CONFIG = load_markdown_json(EDITOR_RUNTIME_PATH)
REPORT_STATE = load_markdown_json(REPORT_STATE_PATH)
EVALUATOR = load_markdown_json(EVALUATOR_PATH)
EDITOR_EVALUATOR = load_markdown_json(EDITOR_EVALUATOR_PATH)
COMPARISON = str(REPORT_STATE["comparison_type"])
MODE = str(REPORT_STATE["segment_mode"])
INCOMPLETE_SYNTHESIS = re.compile(
    r"\b(?:will show|will reveal|will compare|will surface|will query|analysis initiated|"
    r"investigation in progress|performance review|initiated across|requires? additional data retrieval|"
    r"performance investigated|analysis covered|analysis spans|performance variance will indicate)\b",
    re.IGNORECASE,
)


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def canonical_hash(value: Any) -> str:
    rendered = json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    return hashlib.sha256(rendered.encode("utf-8")).hexdigest()


def databricks_cli() -> str:
    value = "/Users/maximodevries/Desktop/codex_source/tools/databricks"
    if Path(value).is_file():
        return value
    raise RuntimeError("Authenticated Databricks CLI proxy was not found.")


def build_investigation_brief(observation: dict[str, Any]) -> dict[str, Any]:
    """Make a direct analytical request without supplying calculated metrics."""
    snapshot = observation["snapshot"]
    if snapshot["comparison_type"] == "mtd":
        return {
            "request": (
                f"Investigate {snapshot['target_model']} in {snapshot['market_scope']}. "
                f"Use the national MarketView units_mtd snapshot through {snapshot['through']} "
                "(never sum reports), Google AdOps from the start of the month through that same day, "
                f"and CloudTheory average inventory through {snapshot['inventory_through']}. "
                "This is an open month: compare current shares, never against completed months. "
                "Lead with the most interesting commercial tension or opportunity, not a recital of KPIs. "
                "Use your findings. For the target, put each share label directly before its value "
                "(retail share, search share, inventory share; one decimal percent). "
                "Explain what might connect the signals without overstating causality. "
                "Connect relevant product or competitor context to a plausible hypothesis where useful. "
                "Distinguish interpretation from fact. Avoid boilerplate, prescriptions, inferred conversion rates, "
                "regional claims, incentives, forecasts or unsupported causes. Write a natural headline of "
                "at most 15 words, one supporting sentence and one short implication. Stay under 65 words. "
                "Return the three requested fields only."
            ),
            "model": snapshot["target_model"], "period": snapshot["selected_month"], "comparison": "mtd",
            "product_release_context": observation["release_events"],
            "macro_industry_context": observation["macro_industry_events"],
        }
    portfolio_scope = (
        " Analyze Hyundai as an individual brand versus these governed competing brands: " +
        ", ".join(snapshot["competitive_brands"]) + ". Market scope: " + snapshot["market_scope"] +
        ". Compute brand shares from summed brand volumes over the complete selected market denominator, never by averaging model shares. " +
        ("For retail and search, derive TCG from the full union of governed SRS segments containing Hyundai vehicles in dimension_ius_makemodelsegments. Include every vehicle in those segments and exclude make-only search. Inventory uses its independent HMA competitive-market scope. " if snapshot["segment_mode"] == "tcg" else "Total Industry includes all brands, including brands outside the displayed competitive set, and includes make-only search. ") +
        "Use Google AdOps for search, SRS for retail, and Cloud Theory for inventory. Regional scope is Hyundai regions relative to its national benchmark."
        if snapshot.get("competitive_brands") else ""
    )
    return {
        "request": (
            f"Please investigate {snapshot['target_model']} SEARCH & SALES performance for "
            f"{snapshot['month_label']} versus {snapshot['comparison_type']}. Query the connected "
            "DBX agents you judge relevant. Pay particular attention to the displayed trend and the "
            "relationship between search and retail performance. Incorporate supplied product-release "
            "and macro context where applicable. Explain what happened, which metrics contributed, why "
            "it may have happened, and the most important potential implication. Return a completed "
            "executive synthesis, not a description of the analysis you would perform." + portfolio_scope
        ),
        "model": snapshot["target_model"],
        "period": snapshot["selected_month"],
        "comparison": snapshot["comparison_type"],
        "product_release_context": observation.get("release_events", []),
        "macro_industry_context": observation.get("macro_industry_events", []),
    }


def make_prompt(instructions: str, brief: dict[str, Any]) -> str:
    return instructions.rstrip() + "\n\nINVESTIGATION BRIEF\n" + json.dumps(
        brief, ensure_ascii=False, separators=(",", ":")
    )


def oauth_token(profile: str) -> str:
    try:
        result = subprocess.run(
            [databricks_cli(), "auth", "token", profile, "--output", "json"],
            check=True,
            capture_output=True,
            text=True,
            timeout=120,
        )
    except subprocess.CalledProcessError as error:
        detail = (error.stderr or error.stdout or "Databricks authentication failed").strip()
        raise RuntimeError(detail) from error
    payload = json.loads(result.stdout)
    token = payload.get("access_token") or payload.get("token_value")
    if not token:
        raise RuntimeError("Databricks authentication returned no access token.")
    return str(token)


def invoke(
    workspace_host: str,
    endpoint: str,
    token: str,
    prompt: str,
    runtime_config: dict[str, Any] | None = None,
) -> dict[str, Any]:
    runtime = runtime_config or RUNTIME_CONFIG
    payload = {
        "input": [{"role": "user", "content": prompt}],
        "stream": True,
    }
    headers = {
        "Authorization": f"Bearer {token}",
        "Accept": "text/event-stream",
        "Content-Type": "application/json",
    }
    request = urllib.request.Request(
        f"{workspace_host.rstrip('/')}/serving-endpoints/{endpoint}/invocations",
        data=json.dumps(payload, ensure_ascii=False).encode("utf-8"),
        headers=headers,
        method="POST",
    )
    deadline = time.monotonic() + int(os.getenv("HMA_SUPERVISOR_TIMEOUT_SECONDS", str(runtime["request_timeout_seconds"])))
    deltas: list[str] = []
    completed_text = ""
    response_id = None
    try:
        with urllib.request.urlopen(request, timeout=int(runtime["stream_read_timeout_seconds"])) as response:
            for raw_line in response:
                if time.monotonic() >= deadline:
                    raise RuntimeError("Supervisor request exceeded the configured refresh timeout.")
                line = raw_line.decode("utf-8", errors="replace").strip()
                if not line.startswith("data:"):
                    continue
                event_text = line[5:].strip()
                if event_text == "[DONE]":
                    break
                event = json.loads(event_text)
                response_id = event.get("id") or response_id
                if event.get("type") == "response.output_text.delta":
                    deltas.append(str(event.get("delta") or ""))
                elif event.get("type") == "response.output_item.done":
                    parts = event.get("item", {}).get("content", [])
                    completed_text = "".join(
                        str(part.get("text") or "") for part in parts
                        if isinstance(part, dict) and part.get("type") == "output_text"
                    ) or completed_text
    except urllib.error.HTTPError as error:
        detail = error.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"Supervisor endpoint returned HTTP {error.code}: {detail}") from error
    except urllib.error.URLError as error:
        raise RuntimeError(f"Supervisor endpoint connection failed: {error.reason}") from error
    except (TimeoutError, socket.timeout) as error:
        raise RuntimeError("Supervisor response stream timed out while waiting for the next event.") from error
    text = "".join(deltas).strip() or completed_text.strip()
    if not text:
        raise RuntimeError("Supervisor stream completed without response text.")
    return {
        "output_text": text,
        "final_output_text": completed_text.strip(),
        "metadata": {"response_id": response_id},
    }


def json_repair_prompt(narrative: str) -> str:
    """Ask the same DBX supervisor to wrap its answer without re-investigating it."""
    return f"""Reformat the completed executive synthesis below as JSON only. Do not research, recalculate, add evidence, or change any number. Preserve the main conclusion as `headline`, place additive context in `detail`, and keep any future benefit, obstacle, risk, or watchout in `potential_implications`.

Return exactly this shape and no additional fields:
{{
  "headline": "one executive headline",
  "detail": "one additive supporting sentence",
  "potential_implications": "one concise future benefit, obstacle, risk, or watchout"
}}

COMPLETED SYNTHESIS
{narrative}"""


def editor_prompt(
    instructions: str,
    supervisor_result: dict[str, Any],
) -> str:
    payload = {
        "headline": supervisor_result.get("headline", ""),
        "detail": supervisor_result.get("detail", ""),
        "potential_implications": supervisor_result.get("potential_implications", ""),
    }
    contract = {
        "headline": "edited executive headline",
        "detail": "edited additive supporting sentence",
        "potential_implications": "one concise future benefit, obstacle, risk, or watchout",
    }
    return (
        instructions.rstrip()
        + "\n\nRETURN SHAPE\n"
        + json.dumps(contract, ensure_ascii=False, indent=2)
        + "\n\nEDITOR INPUT\n"
        + json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    )


def response_text(payload: dict[str, Any]) -> str:
    if isinstance(payload.get("output_text"), str):
        return payload["output_text"].strip()
    text = []
    for item in payload.get("output", []):
        for content in item.get("content", []):
            if isinstance(content, dict) and isinstance(content.get("text"), str):
                text.append(content["text"])
    if text:
        return "\n".join(text).strip()
    choices = payload.get("choices") or []
    if choices:
        content = choices[0].get("message", {}).get("content")
        if isinstance(content, str):
            return content.strip()
    predictions = payload.get("predictions") or []
    if predictions and isinstance(predictions[0], dict):
        candidate = predictions[0].get("content") or predictions[0].get("text")
        if isinstance(candidate, str):
            return candidate.strip()
    raise RuntimeError("Supervisor returned no readable response text.")


def parse_json_text(text: str) -> dict[str, Any]:
    text = re.sub(r"^\s*```(?:json)?\s*", "", text, flags=re.IGNORECASE)
    text = re.sub(r"\s*```\s*$", "", text)
    start, end = text.find("{"), text.rfind("}")
    if start < 0 or end < start:
        raise ValueError("Supervisor response did not contain a JSON object.")
    parsed = json.loads(text[start:end + 1])
    if not isinstance(parsed, dict):
        raise ValueError("Supervisor response must be a JSON object.")
    return parsed


def normalize_response(
    candidate: dict[str, Any], observation: dict[str, Any], allowed_agents: list[str]
) -> tuple[dict[str, Any], list[str]]:
    """Accept the Supervisor's three-field executive synthesis."""
    selection_key = observation["selection_key"]
    headline = ensure_signed_changes(" ".join(str(candidate.get("headline") or "").split()))
    if not headline:
        raise ValueError("Supervisor response did not contain a headline.")
    detail = ensure_signed_changes(" ".join(str(candidate.get("detail") or "").split()))
    potential_implications = ensure_signed_changes(
        " ".join(str(candidate.get("potential_implications") or "").split())
    )
    combined = " ".join((headline, detail, potential_implications)).lower()
    measured = re.search(r"[+\-−]?\d[\d,]*(?:\.\d+)?\s*(?:%|pp\b|percentage points?\b|units?\b|points?\b|×)|[$€£]\s*\d", combined)
    if not measured or INCOMPLETE_SYNTHESIS.search(combined):
        raise ValueError("Supervisor returned an incomplete investigation rather than concrete findings.")
    return {
        "selection_key": selection_key,
        "status": "ok",
        "headline": headline,
        "detail": detail,
        "potential_implications": potential_implications,
        "confidence": "supervisor_authority",
        "agents_used": [],
        "sources": [],
        "warnings": [],
    }, []


def normalize_editor_response(
    candidate: dict[str, Any],
    observation: dict[str, Any],
    supervisor_result: dict[str, Any],
) -> dict[str, Any]:
    selection_key = observation["selection_key"]
    fields = ("headline", "detail", "potential_implications")
    normalized = {field: " ".join(str(candidate.get(field) or "").split()) for field in fields}
    plain_language_replacements = {
        "indexed search opportunity": "search interest",
        "indexed opportunity": "search interest",
        "full-universe median": "average",
        "segment median": "average",
    }
    for field in fields:
        for source_text, replacement in plain_language_replacements.items():
            normalized[field] = re.sub(
                re.escape(source_text), replacement, normalized[field], flags=re.IGNORECASE
            )
        normalized[field] = ensure_signed_changes(normalized[field])
    for field in fields:
        requirement = f"require_nonempty_{field}"
        if EDITOR_EVALUATOR.get(requirement) and not normalized[field]:
            raise ValueError(f"Editor response did not contain {field}.")
    # The editor may polish the analysis, but cannot introduce new numbers.
    def numbers(text):
        return {float(n.replace(',', '')) for n in re.findall(r"\d[\d,]*(?:\.\d+)?", text)}
    original_numbers = numbers(" ".join(str(supervisor_result.get(f, "")) for f in fields))
    edited_numbers = numbers(" ".join(normalized.values()))
    if edited_numbers - original_numbers:
        raise ValueError("Editor introduced numerical claims absent from the supervisor response.")
    return {
        **supervisor_result,
        **normalized,
        "selection_key": selection_key,
        "editor_status": "ok",
    }


def public_safe_context(entry: dict[str, Any]) -> dict[str, Any]:
    """Retain the normalized executive synthesis; raw endpoint output stays audit-only."""
    return {
        "selection_key": entry["selection_key"],
        "status": entry["status"],
        "headline": entry.get("headline", ""),
        "detail": entry.get("detail", ""),
        "potential_implications": entry.get("potential_implications", ""),
        "editor_status": entry.get("editor_status", "not_run"),
        "confidence": entry.get("confidence", "unrated"),
        "agents_used": entry.get("agents_used", []),
        "sources": entry.get("sources", []),
        "warnings": entry.get("warnings", []),
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--marketview", action="store_true", help="Investigate the current MTD snapshot separately from closed months.")
    parser.add_argument("--force", action="store_true", help="Ignore an unchanged input hash and query again.")
    parser.add_argument("--offline", action="store_true", help="Write observation/audit metadata without calling Databricks.")
    parser.add_argument("--strict", action="store_true", help="Fail instead of preserving prior context when the endpoint is unavailable.")
    parser.add_argument("--model", action="append", help="Refresh only the named Hyundai model; repeat for additional models.")
    parser.add_argument("--exclude-model", help="Refresh every Hyundai model except this one.")
    parser.add_argument("--workers", type=int, default=int(RUNTIME_CONFIG["default_workers"]), help="Number of concurrent supervisor requests.")
    parser.add_argument("--revalidate-audit", action="store_true", help="Revalidate the latest audited responses without calling Databricks again.")
    parser.add_argument("--model-comparisons", action="store_true", help="Refresh every model comparison for the latest reporting month.")
    args = parser.parse_args()
    output_path, audit_path = OUTPUT_PATH, AUDIT_PATH
    if args.marketview:
        output_path = OUTPUT_PATH.with_name('marketview_supervisor.json')
        audit_path = AUDIT_PATH.with_name('marketview_supervisor_audit.json')

    config = load_markdown_json(CONFIG_PATH)
    supervisor = config.get("supervisor") or {}
    endpoint = os.getenv("HMA_SUPERVISOR_ENDPOINT", supervisor.get("serving_endpoint", ""))
    workspace_host = str(config.get("workspace_host") or "")
    profile = os.getenv("DATABRICKS_CONFIG_PROFILE", config.get("profile", "hma-report"))
    allowed_agents = list(supervisor.get("connected_agents") or [])
    if not workspace_host or not endpoint or not allowed_agents:
        raise RuntimeError("Databricks supervisor endpoint or connected-agent allowlist is missing.")

    data = json.loads(DATA_PATH.read_text(encoding="utf-8"))
    comp_context = json.loads(COMP_CONTEXT_PATH.read_text(encoding="utf-8")) if COMP_CONTEXT_PATH.exists() else {"contexts": {}}
    macro_context = json.loads(MACRO_CONTEXT_PATH.read_text(encoding="utf-8")) if MACRO_CONTEXT_PATH.exists() else {"context": {}}
    instructions = "\n\n---\n\n".join(
        load_markdown(path)
        for path in (DATA_GOVERNANCE_PATH, SHARED_CONTEXT_PATH, REPORT_STATE_PATH, PROMPT_PATH, EVALUATOR_PATH)
    )
    editor_instructions = "\n\n---\n\n".join(
        load_markdown(path)
        for path in (SHARED_CONTEXT_PATH, EDITOR_PROMPT_PATH, EDITOR_EVALUATOR_PATH)
    )
    month = data["current_month"]
    if args.model and args.exclude_model:
        raise ValueError("Use either --model or --exclude-model, not both.")
    selected_models = list(dict.fromkeys(args.model)) if args.model else [
        model for model in [*data["models"], "Hyundai"] if model != args.exclude_model
    ]
    if args.model_comparisons:
        selected_models = [model for model in selected_models if model != "Hyundai"]
    comparisons = ("mom", "yoy", "prior3ma", "cytd") if args.model_comparisons else (COMPARISON,)
    unknown_models = [model for model in selected_models if model not in [*data["models"], "Hyundai"]]
    if unknown_models:
        raise ValueError(f"Unknown model: {', '.join(unknown_models)}")
    if args.marketview:
        from marketview_narrative import investigation_inputs
        overlay = json.loads((output_path.parent / 'marketview_mtd.json').read_text())
        data['generated_at'] = overlay['info']['refreshed']
        observations = [p for p in investigation_inputs(overlay, comp_context, macro_context)
                        if p['snapshot']['target_model'] in selected_models]
    else:
        observations = [
            closed_input(data, comp_context, model, month, comparison, scope, macro_context)
            for model in selected_models
            for comparison in comparisons
            for scope in (("all",) if model == "Hyundai" else (("standard",) if args.model_comparisons else (MODE,)))
        ]
    briefs = [build_investigation_brief(observation) for observation in observations]
    signature = canonical_hash({
        "data_generated_at": data.get("generated_at"),
        "briefs": briefs,
        "instructions": instructions,
        "editor_instructions": editor_instructions,
        "endpoint": endpoint,
        "runtime": RUNTIME_CONFIG,
        "report_state": REPORT_STATE,
        "evaluator": EVALUATOR,
        "agent_registry": config,
    })
    existing = json.loads(output_path.read_text(encoding="utf-8")) if output_path.exists() else {}
    previous_audit = json.loads(audit_path.read_text(encoding="utf-8")) if audit_path.exists() else {"requests": []}
    if args.marketview and existing.get('data_generated_at') != data['generated_at']:
        existing = {}
    audited_candidates = {
        item["selection_key"]: item["candidate"]
        for item in previous_audit.get("requests", [])
        if isinstance(item.get("candidate"), dict)
    }
    existing_contexts = existing.get("contexts") or {}
    has_validated_context = all(
        existing_contexts.get(observation["selection_key"], {}).get("status") in {"ok", "stale"}
        and existing_contexts.get(observation["selection_key"], {}).get("headline")
        for observation in observations
    )
    if not args.force and existing.get("input_hash") == signature and has_validated_context:
        print(json.dumps({"status": "cached", "contexts": len(existing["contexts"]), "output": str(output_path)}, indent=2))
        return 0


    audit: dict[str, Any] = {
        "schema_version": "hma_supervisor_audit_v1",
        "generated_at": utc_now(),
        "endpoint": endpoint,
        "configuration_id": supervisor.get("configuration_id"),
        "profile": profile,
        "input_hash": signature,
        "requests": [],
    }
    active_keys = {observation["selection_key"] for observation in observations}
    existing_values = existing.get("contexts") or {}
    contexts: dict[str, Any] = dict(existing_values) if args.model or args.exclude_model or args.model_comparisons else {
        key: value for key, value in existing_values.items() if key in active_keys
    }
    errors: list[str] = []
    shared_token = "" if args.offline or args.revalidate_audit else oauth_token(profile)

    def process_observation(
        observation: dict[str, Any], brief: dict[str, Any]
    ) -> tuple[str, dict[str, Any], dict[str, Any], str | None]:
        key = observation["selection_key"]
        supervisor_prompt = make_prompt(instructions, brief)
        request_record = {
            "selection_key": key,
            "brief_hash": canonical_hash(brief),
            "supervisor_prompt_bytes": len(supervisor_prompt.encode("utf-8")),
            "status": "pending",
        }
        if args.offline:
            request_record["status"] = "offline"
            entry = {"selection_key": key, "status": "offline", "headline": "", "detail": "", "warnings": ["Supervisor invocation skipped in offline mode."]}
            return key, entry, request_record, None
        try:
            if args.revalidate_audit:
                candidate = audited_candidates.get(key)
                if not candidate:
                    raise RuntimeError("No audited supervisor response is available for revalidation.")
                request_record["response_hash"] = canonical_hash(candidate)
                request_record["revalidated_from_audit"] = True
            else:
                supervisor_started = time.monotonic()
                raw = invoke(workspace_host, endpoint, shared_token, supervisor_prompt)
                request_record["supervisor_elapsed_seconds"] = round(time.monotonic() - supervisor_started, 3)
                request_record["response_hash"] = canonical_hash(raw)
                request_record["trace_id"] = (raw.get("metadata") or {}).get("trace_id")
                raw_text = response_text(raw)
                request_record["raw_supervisor_text"] = raw_text
                try:
                    candidate = parse_json_text(raw_text)
                except (ValueError, json.JSONDecodeError):
                    repaired = invoke(
                        workspace_host,
                        endpoint,
                        shared_token,
                        json_repair_prompt(raw_text),
                    )
                    request_record["json_repaired"] = True
                    request_record["repair_response_hash"] = canonical_hash(repaired)
                    candidate = parse_json_text(response_text(repaired))
            request_record["candidate"] = candidate
            try:
                normalized, validation_warnings = normalize_response(candidate, observation, allowed_agents)
            except ValueError as validation_error:
                if args.revalidate_audit:
                    raise
                request_record["rejected_candidate"] = candidate
                request_record["validation_retry_reason"] = str(validation_error)
                retried = invoke(workspace_host, endpoint, shared_token, supervisor_prompt +
                    "\n\nYour previous response was rejected: " + str(validation_error) +
                    ". Return completed findings with measured evidence, explanation, and implication. "
                    "Use your connected sources for metrics. Do not return a progress report.")
                candidate = parse_json_text(response_text(retried))
                request_record["candidate"] = candidate
                normalized, validation_warnings = normalize_response(candidate, observation, allowed_agents)
            request_record["supervisor_normalized"] = normalized
            try:
                final_editor_prompt = editor_prompt(editor_instructions, normalized)
                request_record["editor_prompt_bytes"] = len(final_editor_prompt.encode("utf-8"))
                editor_started = time.monotonic()
                edited_raw = invoke(
                    workspace_host,
                    endpoint,
                    shared_token,
                    final_editor_prompt,
                    EDITOR_RUNTIME_CONFIG,
                )
                request_record["editor_elapsed_seconds"] = round(time.monotonic() - editor_started, 3)
                request_record["editor_response_hash"] = canonical_hash(edited_raw)
                editor_candidate = parse_json_text(response_text(edited_raw))
                request_record["editor_candidate"] = editor_candidate
                normalized = normalize_editor_response(editor_candidate, observation, normalized)
                request_record["editor_status"] = "ok"
            except Exception as editor_error:
                normalized = {**normalized, "editor_status": "failed"}
                request_record["editor_status"] = "failed"
                request_record["editor_error"] = str(editor_error)
                normalized["warnings"] = [
                    *normalized.get("warnings", []),
                    "Final editorial pass failed; retained the original DBX supervisor response.",
                ]
            request_record["status"] = normalized["status"]
            request_record["headline_accepted"] = True
            request_record["validation_warnings"] = validation_warnings
            return key, public_safe_context(normalized), request_record, None
        except Exception as error:
            message = str(error)
            request_record["status"] = "error"
            request_record["error"] = message
            previous = (existing.get("contexts") or {}).get(key)
            previous_text = " ".join((
                str((previous or {}).get("headline") or ""),
                str((previous or {}).get("detail") or ""),
                str((previous or {}).get("potential_implications") or ""),
            )).lower()
            previous_is_substantive = bool(re.search(r"\d", previous_text)) and not bool(
                INCOMPLETE_SYNTHESIS.search(previous_text)
            )
            if previous and previous.get("headline") and previous_is_substantive:
                entry = {**previous, "status": "stale", "warnings": [*previous.get("warnings", []), "Latest supervisor refresh failed; retained prior validated context."]}
            else:
                entry = {"selection_key": key, "status": "unavailable", "headline": "", "detail": "", "warnings": ["Supervisor context unavailable; dashboard metrics and fallback insight remain active."]}
            return key, entry, request_record, f"{key}: {message}"

    workers = max(1, min(args.workers, len(observations)))
    with ThreadPoolExecutor(max_workers=workers) as pool:
        futures = [
            pool.submit(process_observation, observation, brief)
            for observation, brief in zip(observations, briefs)
        ]
        for future in as_completed(futures):
            key, entry, request_record, error = future.result()
            if args.marketview:
                print(key, entry['status'], entry.get('editor_status'), flush=True)
            contexts[key] = entry
            audit["requests"].append(request_record)
            if error:
                errors.append(error)
    audit["requests"].sort(key=lambda item: item["selection_key"])

    output = {
        "schema_version": "hma_supervisor_context_v1",
        "generated_at": utc_now(),
        "data_generated_at": data.get("generated_at"),
        "input_hash": signature,
        "endpoint_role": RUNTIME_CONFIG["endpoint_role"],
        "metric_authority": "direct_notebook_table_exports",
        "invocation_mode": "offline" if args.offline else "audit_revalidation" if args.revalidate_audit else "live",
        "contexts": contexts,
    }
    output_path.parent.mkdir(parents=True, exist_ok=True)
    output_path.write_text(json.dumps(output, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    audit_path.write_text(json.dumps(audit, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(json.dumps({
        "status": "generated" if not errors else "generated_with_fallbacks",
        "contexts": len(contexts),
        "validated_headlines": sum(bool(value.get("headline")) for value in contexts.values()),
        "errors": errors,
        "output": str(output_path),
        "audit": str(audit_path),
    }, indent=2))
    return 1 if args.strict and errors else 0


if __name__ == "__main__":
    raise SystemExit(main())

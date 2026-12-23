#!/usr/bin/env python3
"""Run the dashboard's supported refresh workflows from one entry point."""

from __future__ import annotations

import argparse
import os
import shutil
import subprocess
import sys
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
HMA_ROOT = ROOT.parent
SCRIPTS = ROOT / "scripts"
SHARED_SCRIPTS = HMA_ROOT / "shared" / "scripts"
GOVERNED_DATA = HMA_ROOT / "shared" / "data" / "governed" / "quadchart.json"


def run_step(label: str, script: Path, *arguments: str, env: dict[str, str] | None = None) -> None:
    print(f"\n=== {label} ===", flush=True)
    subprocess.run(
        [sys.executable, str(script), *arguments],
        cwd=ROOT,
        env=env,
        check=True,
    )


def databricks_environment() -> dict[str, str]:
    env = os.environ.copy()
    cli = "/Users/maximodevries/Desktop/codex_source/tools/databricks"
    if not Path(cli).is_file():
        raise RuntimeError("Authenticated Databricks CLI proxy was not found.")
    env["DATABRICKS_CLI_PATH"] = cli
    return env


def main() -> int:
    parser = argparse.ArgumentParser(description="Refresh the HMA demand-sales dashboard.")
    workflow = parser.add_mutually_exclusive_group(required=True)
    workflow.add_argument('--marketview', metavar='YYYY-MM-01',
                          help='Refresh reported SRS MTD snapshots and build the dashboard without changing completed months.')
    workflow.add_argument(
        "--news-only",
        action="store_true",
        help="Refresh daily product/release and macro/industry context, then rebuild the standalone HTML.",
    )
    workflow.add_argument(
        "--full",
        action="store_true",
        help="Pull Databricks data, refresh news context, and rebuild the standalone HTML.",
    )
    workflow.add_argument(
        "--from-governed",
        action="store_true",
        help="Use the existing shared governed export, then refresh dashboard-specific layers.",
    )
    parser.add_argument(
        "--force-news",
        action="store_true",
        help="Ignore today's context caches and request fresh product and macro context again.",
    )
    parser.add_argument(
        "--force-supervisor",
        action="store_true",
        help="Ignore the supervisor-context cache and run a fresh investigation.",
    )
    parser.add_argument(
        "--skip-supervisor",
        action="store_true",
        help="Skip the optional Databricks supervisor investigation layer.",
    )
    args = parser.parse_args()

    try:
        run_step("Validating editable instruction system", SCRIPTS / "validate_instructions.py")
        if args.marketview:
            run_step("Refreshing MarketView MTD", SCRIPTS / "refresh_marketview.py",
                     "--month", args.marketview, env=databricks_environment())
            if not args.skip_supervisor:
                force = ("--force",) if args.force_supervisor else ()
                run_step("Refreshing MTD executive readouts", SCRIPTS / "refresh_supervisor_context.py",
                         "--marketview", "--strict", *force, env=databricks_environment())
            run_step("Rebuilding the standalone dashboard", SCRIPTS / "build_standalone_html.py")
            run_step("Rebuilding the hostable dashboard package", SCRIPTS / "build_public_hosting.py")
            return 0
        if args.full:
            run_step(
                "Pulling Google AdOps, SRS, and Cloud Theory data from Databricks",
                SHARED_SCRIPTS / "refresh_governed_data.py",
                env=databricks_environment(),
            )

        if not GOVERNED_DATA.is_file():
            raise FileNotFoundError(f"Governed dashboard export not found: {GOVERNED_DATA}")
        if args.full or not (ROOT / "data/processed/brand_market.json").exists():
            run_step("Refreshing governed brand market data", SCRIPTS / "refresh_brand_data.py", env=databricks_environment())
        public_data = ROOT / "public" / "data" / "quadchart.json"
        public_data.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(GOVERNED_DATA, public_data)

        news_arguments = ("--force",) if args.force_news else ()
        run_step("Refreshing competitive news context", SCRIPTS / "refresh_comp_context.py", *news_arguments)
        run_step("Refreshing macro and industry context", SCRIPTS / "refresh_macro_context.py", *news_arguments)
        if not args.skip_supervisor:
            supervisor_arguments = ("--force",) if args.force_supervisor else ()
            run_step(
                "Requesting explanatory context from the Databricks supervisor",
                SCRIPTS / "refresh_supervisor_context.py",
                *supervisor_arguments,
            )
        run_step("Generating governed executive insights", SCRIPTS / "refresh_insights.py", "--force")
        run_step("Rebuilding the standalone dashboard", SCRIPTS / "build_standalone_html.py")
        run_step("Rebuilding the hostable dashboard package", SCRIPTS / "build_public_hosting.py")
        public_dashboard = ROOT / "public" / "quadchart.html"
        public_dashboard.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(ROOT / "output" / "public_hosting" / "index.html", public_dashboard)
    except (OSError, RuntimeError, subprocess.CalledProcessError) as error:
        print(f"\nREFRESH FAILED: {error}", file=sys.stderr, flush=True)
        return 1

    print(f"\nREFRESH COMPLETE\n{ROOT / 'output' / 'quadchart.html'}", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

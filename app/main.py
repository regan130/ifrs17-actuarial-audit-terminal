"""FastAPI Backend for IFRS 17 (PSAK 117) Actuarial Valuation & Financial Audit Terminal.

Provides REST API endpoints for:
- GET  /api/health   : Server health and dataset readiness check
- GET  /api/lines    : Available insurance lines of business & default SBN yield curve
- POST /api/evaluate : Full Chain-Ladder/Mack/BF reserving, IFRS 17 GMM valuation,
                       Roll-Forward disclosure matrix, OJK RBC solvency & audit findings
"""

from __future__ import annotations

import csv
import io
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse, Response
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates
from pydantic import BaseModel, Field

from app.actuarial_engine import IFRS17ActuarialEngine, load_sample_data
from app.ojk_compliance import OJKComplianceAuditor
from app.report_generator import generate_audit_memo_pdf


BASE_DIR = Path(__file__).resolve().parent.parent
STATIC_DIR = BASE_DIR / "static"
TEMPLATES_DIR = BASE_DIR / "templates"

app = FastAPI(
    title="IFRS 17 (PSAK 117) Actuarial Valuation & Financial Audit Terminal",
    description=(
        "Actuarial reserving (Chain-Ladder, Mack SE, Bornhuetter-Ferguson), "
        "IFRS 17 / PSAK 117 GMM valuation (BEL, RA, CSM, Roll-Forward), and "
        "OJK POJK 71/POJK.05/2016 RBC solvency & Big-4 audit compliance API."
    ),
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount static assets and configure Jinja2 templates directory
if STATIC_DIR.exists():
    app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")
templates = Jinja2Templates(directory=str(TEMPLATES_DIR))

# Load baseline actuarial dataset on startup
SAMPLE_DATA: Dict[str, Any] = load_sample_data()


class EvaluateRequest(BaseModel):
    """Input payload for POST /api/evaluate."""

    line_of_business: str = Field(
        default="general_motor_property",
        description=(
            "Line of business ID ('general_motor_property' or 'life_health_group') "
            "or full display name."
        ),
    )
    method_weight_bf: float = Field(
        default=0.30,
        ge=0.0,
        le=1.0,
        description="Credibility weight assigned to Bornhuetter-Ferguson (0.0 = 100% CL, 1.0 = 100% BF).",
    )
    claim_inflation_bps: float = Field(
        default=0.0,
        ge=-500.0,
        le=2500.0,
        description="Superimposed annual claim inflation shock in basis points (bps).",
    )
    discount_rate_shift_bps: float = Field(
        default=0.0,
        ge=-500.0,
        le=500.0,
        description="Parallel shift to the SBN spot discount curve in basis points (bps).",
    )
    lapse_shock_pct: float = Field(
        default=0.0,
        ge=-15.0,
        le=40.0,
        description="Policy lapse rate shock in percentage points.",
    )
    ra_confidence_level: float = Field(
        default=0.75,
        ge=0.50,
        le=0.995,
        description="Confidence level quantile for Risk Adjustment (e.g., 0.75 or 0.80).",
    )


def _resolve_line_of_business(identifier: str) -> Dict[str, Any]:
    """Resolve a line of business by ID or case-insensitive display name."""
    lines: Dict[str, Any] = SAMPLE_DATA["lines_of_business"]
    if identifier in lines:
        return lines[identifier]
    normalized = identifier.strip().lower()
    for line_id, line_cfg in lines.items():
        if (
            line_id.lower() == normalized
            or str(line_cfg.get("name", "")).strip().lower() == normalized
            or str(line_cfg.get("short_name", "")).strip().lower() == normalized
        ):
            return line_cfg
    available = [f"{k} ({v['name']})" for k, v in lines.items()]
    raise HTTPException(
        status_code=404,
        detail=(
            f"Line of business '{identifier}' not found. "
            f"Available options: {', '.join(available)}."
        ),
    )


@app.get("/", response_class=HTMLResponse, tags=["UI"])
async def serve_dashboard(request: Request) -> HTMLResponse:
    """Serve the Modern Bento-Box Executive IFRS 17 Actuarial Audit Dashboard."""
    return templates.TemplateResponse(
        request=request,
        name="index.html",
        context={
            "valuation_date": SAMPLE_DATA["metadata"]["valuation_date"],
            "currency": SAMPLE_DATA["metadata"]["currency"],
        },
    )


@app.get("/api/health", tags=["System"])
async def health_check() -> Dict[str, Any]:
    """Verify API server health and loaded actuarial dataset metadata."""
    return {
        "status": "ok",
        "service": "ifrs17-actuarial-audit-terminal",
        "version": app.version,
        "timestamp_utc": datetime.now(timezone.utc).isoformat(),
        "valuation_date": SAMPLE_DATA["metadata"]["valuation_date"],
        "currency": SAMPLE_DATA["metadata"]["currency"],
        "lines_loaded": len(SAMPLE_DATA["lines_of_business"]),
    }


@app.get("/api/lines", tags=["Reference Data"])
async def get_lines_and_yield_curve() -> Dict[str, Any]:
    """Return available insurance lines of business, SBN yield curve, and OJK baseline."""
    lines_summary: List[Dict[str, Any]] = []
    for line_id, cfg in SAMPLE_DATA["lines_of_business"].items():
        lines_summary.append(
            {
                "id": line_id,
                "name": cfg["name"],
                "short_name": cfg["short_name"],
                "measurement_model": cfg["measurement_model"],
                "accident_years": cfg["accident_years"],
                "development_periods": cfg["development_periods"],
                "triangle_dimension": f"{len(cfg['accident_years'])}x{len(cfg['development_periods'])}",
                "coverage_period_years": cfg["coverage_period_years"],
                "baseline_lapse_rate_pct": cfg["baseline_lapse_rate_pct"],
                "latest_earned_premium": cfg["earned_premium"][-1],
                "latest_apriori_elr": cfg["apriori_elr"][-1],
            }
        )

    return {
        "metadata": SAMPLE_DATA["metadata"],
        "lines_of_business": lines_summary,
        "sbn_yield_curve": SAMPLE_DATA["sbn_yield_curve"],
        "ojk_balance_sheet_baseline": SAMPLE_DATA["ojk_balance_sheet_baseline"],
    }


def _run_evaluation(payload: EvaluateRequest) -> Dict[str, Any]:
    """Execute baseline & scenario IFRS 17 valuations plus OJK compliance audit."""
    line_cfg = _resolve_line_of_business(payload.line_of_business)
    sbn_curve = SAMPLE_DATA["sbn_yield_curve"]
    ojk_bs = SAMPLE_DATA["ojk_balance_sheet_baseline"]

    engine = IFRS17ActuarialEngine(line_data=line_cfg, sbn_yield_curve=sbn_curve)

    # Evaluate clean baseline (unshocked assumptions, same BF weight & default 75% RA)
    baseline_valuation = engine.evaluate(
        method_weight_bf=payload.method_weight_bf,
        claim_inflation_bps=0.0,
        discount_rate_shift_bps=0.0,
        lapse_shock_pct=0.0,
        ra_confidence_level=0.75,
    )

    # Evaluate requested audit / stress scenario
    scenario_valuation = engine.evaluate(
        method_weight_bf=payload.method_weight_bf,
        claim_inflation_bps=payload.claim_inflation_bps,
        discount_rate_shift_bps=payload.discount_rate_shift_bps,
        lapse_shock_pct=payload.lapse_shock_pct,
        ra_confidence_level=payload.ra_confidence_level,
    )

    # Perform OJK RBC solvency & Big-4 materiality audit
    auditor = OJKComplianceAuditor(balance_sheet_baseline=ojk_bs)
    audit_report = auditor.audit(
        baseline_valuation=baseline_valuation,
        scenario_valuation=scenario_valuation,
    )

    return {
        "metadata": {
            **SAMPLE_DATA["metadata"],
            "evaluated_at_utc": datetime.now(timezone.utc).isoformat(),
        },
        "line_of_business": scenario_valuation["line_of_business"],
        "parameters": scenario_valuation["parameters"],
        "reserving": scenario_valuation["reserving"],
        "ifrs17_valuation": scenario_valuation["ifrs17_valuation"],
        "ifrs17_roll_forward": scenario_valuation["ifrs17_roll_forward"],
        "baseline_reference": {
            "bel": baseline_valuation["ifrs17_valuation"]["bel"],
            "risk_adjustment": baseline_valuation["ifrs17_valuation"]["risk_adjustment"],
            "fulfillment_cash_flows_fcf": baseline_valuation["ifrs17_valuation"][
                "fulfillment_cash_flows_fcf"
            ],
            "closing_csm_year1": baseline_valuation["ifrs17_valuation"]["csm"][
                "closing_csm_year1"
            ],
            "total_ifrs17_liability": baseline_valuation["ifrs17_valuation"][
                "total_ifrs17_liability"
            ],
        },
        "audit_and_compliance": audit_report,
    }


@app.post("/api/evaluate", tags=["Actuarial Valuation & Audit"])
async def evaluate_actuarial_scenario(payload: EvaluateRequest) -> Dict[str, Any]:
    """Run full IFRS 17 actuarial valuation and OJK compliance audit for a scenario."""
    try:
        return _run_evaluation(payload)
    except HTTPException:
        raise
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"Actuarial valuation engine error: {exc}",
        ) from exc


@app.post("/api/export/pdf", tags=["Reporting & Exports"])
async def export_audit_memo_pdf(payload: EvaluateRequest) -> Response:
    """Generate and stream a 3-page A4 Executive Actuarial Audit Memo PDF."""
    try:
        result = _run_evaluation(payload)
        pdf_bytes = generate_audit_memo_pdf(result)
        lob_id = result["line_of_business"]["id"]
        val_date = result["metadata"]["valuation_date"]
        filename = f"IFRS17_Audit_Memo_{lob_id}_{val_date}.pdf"
        return Response(
            content=pdf_bytes,
            media_type="application/pdf",
            headers={"Content-Disposition": f'attachment; filename="{filename}"'},
        )
    except HTTPException:
        raise
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"PDF report generation error: {exc}",
        ) from exc


@app.post("/api/export/csv", tags=["Reporting & Exports"])
async def export_valuation_csv(payload: EvaluateRequest) -> Response:
    """Export IFRS 17 Roll-Forward & Accident-Year Reserving Diagnostics as CSV."""
    try:
        result = _run_evaluation(payload)
        buf = io.StringIO()
        writer = csv.writer(buf)

        writer.writerow(["IFRS 17 (PSAK 117) Actuarial Valuation & Audit Export"])
        writer.writerow(["Line of Business", result["line_of_business"]["name"]])
        writer.writerow(["Valuation Date", result["metadata"]["valuation_date"]])
        writer.writerow(["Currency", result["metadata"]["currency"]])
        writer.writerow(["Audit Status", result["audit_and_compliance"]["audit_status"]])
        writer.writerow(
            ["OJK RBC (%)", result["audit_and_compliance"]["ojk_rbc_solvency"]["scenario_rbc_pct"]]
        )
        writer.writerow([])

        writer.writerow(["IFRS 17 Roll-Forward Disclosure Matrix"])
        writer.writerow(["Line Item", "BEL", "Risk Adjustment", "CSM", "Total Liability"])
        for row in result["ifrs17_roll_forward"]:
            writer.writerow(
                [
                    row["line_item"],
                    row["bel"],
                    row["risk_adjustment"],
                    row["csm"],
                    row["total_liability"],
                ]
            )
        writer.writerow([])

        writer.writerow(["Accident Year Reserving & Mack Diagnostics"])
        writer.writerow(
            [
                "Accident Year",
                "Earned Premium",
                "Paid to Date",
                "Case Reserves",
                "CDF",
                "CL IBNR",
                "BF IBNR",
                "Shocked IBNR",
                "Shocked Ultimate",
                "Mack SE",
            ]
        )
        for ay in result["reserving"]["accident_year_breakdown"]:
            writer.writerow(
                [
                    ay["accident_year"],
                    ay["earned_premium"],
                    ay["paid_to_date"],
                    ay["case_reserves"],
                    ay["cdf"],
                    ay["cl_ibnr"],
                    ay["bf_ibnr"],
                    ay["shocked_ibnr"],
                    ay["shocked_ultimate"],
                    ay["mack_se"],
                ]
            )

        lob_id = result["line_of_business"]["id"]
        val_date = result["metadata"]["valuation_date"]
        filename = f"IFRS17_Valuation_{lob_id}_{val_date}.csv"
        return Response(
            content=buf.getvalue().encode("utf-8-sig"),
            media_type="text/csv; charset=utf-8",
            headers={"Content-Disposition": f'attachment; filename="{filename}"'},
        )
    except HTTPException:
        raise
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=500,
            detail=f"CSV export error: {exc}",
        ) from exc

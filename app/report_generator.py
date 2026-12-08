"""Executive Actuarial Valuation & Audit Review Memo PDF Generator (fpdf2).

Generates a formal 3-page A4 Portrait Big-4 style audit memorandum from the
IFRS 17 (PSAK 117) actuarial valuation and OJK POJK 71/2016 compliance output:
  - Page 1: Executive Summary, Audit Opinion, Assumptions vs Baseline & KPI Summary
  - Page 2: IFRS 17 / PSAK 117 Roll-Forward Disclosure & Chain-Ladder / Mack Diagnostics
  - Page 3: Projected Loss Development Triangle (Full Square) & Audit Recommendations
"""

from __future__ import annotations

from datetime import datetime
from typing import Any, Dict, List, Tuple

from fpdf import FPDF
from fpdf.enums import XPos, YPos


def _safe(text: Any) -> str:
    """Convert text to Latin-1 safe string for core PDF fonts."""
    s = str(text)
    replacements = {
        "\u2014": "-",
        "\u2013": "-",
        "\u2018": "'",
        "\u2019": "'",
        "\u201c": '"',
        "\u201d": '"',
        "\u2192": "->",
        "\u2197": "->",
        "\u2265": ">=",
        "\u2264": "<=",
        "\u2022": "-",
        "\u00a0": " ",
    }
    for src, dst in replacements.items():
        s = s.replace(src, dst)
    return s.encode("latin-1", "replace").decode("latin-1")


def _fmt_num(val: float, decimals: int = 2, signed: bool = False) -> str:
    """Format a numeric value with thousands separators."""
    fmt = f"{'+' if signed else ''},.{decimals}f"
    return format(float(val), fmt)


def _fmt_int(val: float) -> str:
    """Format a number rounded to nearest integer with commas."""
    return f"{float(val):,.0f}"


class ActuarialAuditMemoPDF(FPDF):
    """Custom FPDF subclass with formal Big-4 executive header and footer."""

    # Palette (RGB)
    NAVY = (15, 23, 42)         # #0F172A
    SLATE = (71, 85, 105)       # #475569
    MUTED = (100, 116, 139)     # #64748B
    BORDER = (203, 213, 225)    # #CBD5E1
    BG_LIGHT = (248, 250, 252)  # #F8FAFC
    BG_STRIPE = (241, 245, 249) # #F1F5F9
    EMERALD = (22, 163, 74)     # #16A34A
    EMERALD_BG = (240, 253, 244)
    AMBER = (217, 119, 6)       # #D97706
    AMBER_BG = (255, 251, 235)
    CORAL = (220, 38, 38)       # #DC2626
    CORAL_BG = (254, 242, 242)
    PROJ_BG = (236, 253, 245)   # Subtle mint highlight for projected IBNR cells

    def __init__(self, doc_ref: str, valuation_date: str, lob_name: str) -> None:
        super().__init__(orientation="P", unit="mm", format="A4")
        self.doc_ref = _safe(doc_ref)
        self.valuation_date = _safe(valuation_date)
        self.lob_name = _safe(lob_name)
        self.set_margins(left=14, top=18, right=14)
        self.set_auto_page_break(auto=True, margin=16)
        self.alias_nb_pages()

    def header(self) -> None:
        self.set_y(7)
        self.set_font("Helvetica", "B", 8)
        self.set_text_color(*self.NAVY)
        self.cell(
            120,
            4.5,
            "IFRS 17 (PSAK 117) ACTUARIAL VALUATION & AUDIT REVIEW MEMO",
            border=0,
            new_x=XPos.RIGHT,
            new_y=YPos.TOP,
            align="L",
        )
        self.set_font("Helvetica", "", 7.5)
        self.set_text_color(*self.MUTED)
        self.cell(
            0,
            4.5,
            f"Ref: {self.doc_ref} | Val. Date: {self.valuation_date}",
            border=0,
            new_x=XPos.LMARGIN,
            new_y=YPos.NEXT,
            align="R",
        )
        self.set_draw_color(*self.BORDER)
        self.set_line_width(0.3)
        self.line(14, 13, 196, 13)
        self.set_y(16)

    def footer(self) -> None:
        self.set_y(-12)
        self.set_draw_color(*self.BORDER)
        self.set_line_width(0.25)
        self.line(14, self.get_y() - 1.5, 196, self.get_y() - 1.5)
        self.set_font("Helvetica", "I", 7)
        self.set_text_color(*self.MUTED)
        self.cell(
            135,
            4.5,
            "CONFIDENTIAL - Actuarial & Financial Services Risk Audit | PSAK 117 & OJK POJK 71/2016",
            border=0,
            new_x=XPos.RIGHT,
            new_y=YPos.TOP,
            align="L",
        )
        self.set_font("Helvetica", "B", 7.5)
        self.set_text_color(*self.SLATE)
        self.cell(
            0,
            4.5,
            f"Page {self.page_no()} of {{nb}}",
            border=0,
            new_x=XPos.LMARGIN,
            new_y=YPos.TOP,
            align="R",
        )

    def section_heading(self, number: str, title: str) -> None:
        """Render a crisp Big-4 styled numbered section header."""
        self.ln(2)
        self.set_font("Helvetica", "B", 10)
        self.set_text_color(*self.NAVY)
        self.cell(
            0,
            6,
            _safe(f"{number}  {title}"),
            border=0,
            new_x=XPos.LMARGIN,
            new_y=YPos.NEXT,
        )
        y = self.get_y()
        self.set_draw_color(*self.EMERALD)
        self.set_line_width(0.6)
        self.line(14, y, 36, y)
        self.set_draw_color(*self.BORDER)
        self.set_line_width(0.2)
        self.line(36, y, 196, y)
        self.ln(2.5)


def _status_style(audit_status: str) -> Tuple[str, Tuple[int, int, int], Tuple[int, int, int]]:
    """Map audit_status string to display label, accent RGB, and background RGB."""
    status_upper = audit_status.upper()
    if "BREACH" in status_upper:
        return "MATERIAL BREACH", ActuarialAuditMemoPDF.CORAL, ActuarialAuditMemoPDF.CORAL_BG
    if "REVIEW" in status_upper:
        return "REVIEW REQUIRED", ActuarialAuditMemoPDF.AMBER, ActuarialAuditMemoPDF.AMBER_BG
    return "PASS / COMPLIANT", ActuarialAuditMemoPDF.EMERALD, ActuarialAuditMemoPDF.EMERALD_BG


def generate_audit_memo_pdf(evaluation_result: Dict[str, Any]) -> bytes:
    """Build a 3-page A4 Portrait Executive Actuarial Valuation & Audit Review Memo PDF.

    Args:
        evaluation_result: Full JSON-serializable response dictionary produced by
            POST /api/evaluate.

    Returns:
        Raw PDF bytes ready for HTTP streaming or file saving.
    """
    meta = evaluation_result.get("metadata", {})
    lob = evaluation_result["line_of_business"]
    params = evaluation_result["parameters"]
    reserving = evaluation_result["reserving"]
    ifrs = evaluation_result["ifrs17_valuation"]
    roll_forward = evaluation_result["ifrs17_roll_forward"]
    baseline_ref = evaluation_result["baseline_reference"]
    audit = evaluation_result["audit_and_compliance"]
    mat = audit["materiality_assessment"]
    rbc = audit["ojk_rbc_solvency"]
    findings = audit["audit_findings"]

    val_date = str(meta.get("valuation_date", "2026-12-31"))
    currency = str(meta.get("currency", "IDR Millions"))
    lob_code = "".join(w[0].upper() for w in lob["id"].split("_"))[:4]
    doc_ref = f"ACT-{val_date.replace('-', '')}-{lob_code}"
    generated_ts = datetime.now().strftime("%Y-%m-%d %H:%M")

    pdf = ActuarialAuditMemoPDF(
        doc_ref=doc_ref,
        valuation_date=val_date,
        lob_name=lob["name"],
    )

    # =========================================================================
    # PAGE 1: EXECUTIVE SUMMARY & AUDIT OPINION
    # =========================================================================
    pdf.add_page()

    # Executive Letterhead Banner
    pdf.set_fill_color(*pdf.NAVY)
    pdf.rect(14, 17, 182, 24, style="F")
    pdf.set_xy(18, 20)
    pdf.set_font("Helvetica", "B", 13)
    pdf.set_text_color(255, 255, 255)
    pdf.cell(
        0,
        6,
        "EXECUTIVE ACTUARIAL VALUATION & AUDIT REVIEW MEMO",
        new_x=XPos.LMARGIN,
        new_y=YPos.NEXT,
    )
    pdf.set_x(18)
    pdf.set_font("Helvetica", "", 8.5)
    pdf.set_text_color(203, 213, 225)
    pdf.cell(
        0,
        5,
        _safe(
            f"IFRS 17 / PSAK 117 Liability Valuation & OJK POJK 71/POJK.05/2016 Solvency Review  |  Currency: {currency}"
        ),
        new_x=XPos.LMARGIN,
        new_y=YPos.NEXT,
    )
    pdf.set_x(18)
    pdf.set_font("Helvetica", "", 7.5)
    pdf.set_text_color(148, 163, 184)
    pdf.cell(
        0,
        4.5,
        _safe(
            f"Document Ref: {doc_ref}   |   Valuation Date: {val_date}   |   Generated: {generated_ts}   |   Line: {lob['name']}"
        ),
        new_x=XPos.LMARGIN,
        new_y=YPos.NEXT,
    )
    pdf.set_y(44)

    # Engagement Metadata Grid (2 columns)
    pdf.set_fill_color(*pdf.BG_LIGHT)
    pdf.set_draw_color(*pdf.BORDER)
    pdf.set_line_width(0.25)
    meta_rows = [
        ("Line of Business", lob["name"], "Accounting Standard", meta.get("accounting_standard", "IFRS 17 / PSAK 117")),
        ("Measurement Model", lob.get("measurement_model", "GMM"), "Regulatory Framework", meta.get("regulatory_framework", "OJK POJK 71/POJK.05/2016")),
        ("Valuation Date", val_date, "Reporting Currency", currency),
    ]
    for k1, v1, k2, v2 in meta_rows:
        pdf.set_font("Helvetica", "B", 7.5)
        pdf.set_text_color(*pdf.SLATE)
        pdf.cell(32, 5.5, _safe(k1), border="TB", fill=True)
        pdf.set_font("Helvetica", "", 7.5)
        pdf.set_text_color(*pdf.NAVY)
        pdf.cell(62, 5.5, _safe(v1), border="TB", fill=False)
        pdf.set_font("Helvetica", "B", 7.5)
        pdf.set_text_color(*pdf.SLATE)
        pdf.cell(34, 5.5, _safe(k2), border="TB", fill=True)
        pdf.set_font("Helvetica", "", 7.5)
        pdf.set_text_color(*pdf.NAVY)
        pdf.cell(54, 5.5, _safe(v2), border="TB", fill=False, new_x=XPos.LMARGIN, new_y=YPos.NEXT)

    pdf.ln(3.5)

    # Audit Opinion Status Box
    status_label, status_rgb, status_bg = _status_style(audit["audit_status"])
    box_y = pdf.get_y()
    pdf.set_fill_color(*status_bg)
    pdf.set_draw_color(*status_rgb)
    pdf.set_line_width(0.5)
    pdf.rect(14, box_y, 182, 23, style="DF")
    # Left accent bar
    pdf.set_fill_color(*status_rgb)
    pdf.rect(14, box_y, 3, 23, style="F")

    pdf.set_xy(20, box_y + 2.5)
    pdf.set_font("Helvetica", "B", 8)
    pdf.set_text_color(*pdf.SLATE)
    pdf.cell(48, 4.5, "OVERALL AUDIT OPINION STATUS:")
    pdf.set_font("Helvetica", "B", 10.5)
    pdf.set_text_color(*status_rgb)
    pdf.cell(0, 4.5, _safe(status_label), new_x=XPos.LMARGIN, new_y=YPos.NEXT)

    variances = mat["variances"]
    thresholds = mat["thresholds"]
    opinion_summary = (
        f"Evaluated Fulfillment Cash Flows (BEL + RA) stand at IDR {_fmt_num(ifrs['fulfillment_cash_flows_fcf'])}M, "
        f"representing a net variance of IDR {_fmt_num(variances['fcf_variance_idr'], signed=True)}M "
        f"({_fmt_num(variances['fcf_variance_pct_of_equity'])}% of Equity; "
        f"{_fmt_num(variances['fcf_variance_pct_of_tech_liab'])}% of Technical Liabilities) against the binding "
        f"materiality threshold of IDR {_fmt_num(thresholds['binding_overall_materiality_idr'])}M. "
        f"Projected OJK RBC solvency ratio is {_fmt_num(rbc['scenario_rbc_pct'])}% "
        f"(vs. {rbc['ojk_minimum_rbc_pct']:.0f}% statutory floor; {rbc['compliance_status'].replace('_', ' ')})."
    )
    pdf.set_x(20)
    pdf.set_font("Helvetica", "", 7.8)
    pdf.set_text_color(*pdf.NAVY)
    pdf.multi_cell(172, 4.1, _safe(opinion_summary))
    pdf.set_y(box_y + 26)

    # Section 1.1: Evaluated Actuarial Assumptions vs Baseline
    pdf.section_heading("1.1", "Evaluated Actuarial Assumptions vs. Baseline")
    assump_headers = ["Actuarial Parameter", "Baseline Reference", "Evaluated Scenario", "Shock / Delta", "Audit Note"]
    assump_widths = [50, 28, 30, 26, 48]

    pdf.set_fill_color(*pdf.NAVY)
    pdf.set_text_color(255, 255, 255)
    pdf.set_font("Helvetica", "B", 7.5)
    for h, w in zip(assump_headers, assump_widths):
        pdf.cell(w, 6, h, border=1, fill=True, align="C")
    pdf.ln()

    bf_w = float(params["method_weight_bf"])
    infl_bps = float(params["claim_inflation_bps"])
    disc_bps = float(params["discount_rate_shift_bps"])
    lapse_pct = float(params["lapse_shock_pct"])
    ra_conf = float(params["ra_confidence_level"]) * 100.0

    assump_rows = [
        ("BF Credibility Weight", f"{bf_w * 100:.0f}% BF / {(1 - bf_w) * 100:.0f}% CL", f"{bf_w * 100:.0f}% BF", "Selected", "Blended CL-BF reserving"),
        ("Superimposed Claim Inflation", "0 bps", f"{infl_bps:+.0f} bps", f"{infl_bps:+.0f} bps", "Elevated" if infl_bps >= 200 else "Within corridor"),
        ("SBN Discount Curve Shift", "0 bps (SBN + 35bps)", f"{disc_bps:+.0f} bps", f"{disc_bps:+.0f} bps", "Material shift" if abs(disc_bps) >= 100 else "Within corridor"),
        ("Policy Lapse Rate Shock", "0.0% pts", f"{lapse_pct:+.1f}% pts", f"{lapse_pct:+.1f}% pts", "High volatility" if abs(lapse_pct) >= 10 else "Within corridor"),
        ("RA Confidence Level (Quantile)", "75.0%", f"{ra_conf:.1f}%", f"{ra_conf - 75.0:+.1f}% pts", "Below peer 70%" if ra_conf < 70 else "Peer aligned"),
    ]
    pdf.set_draw_color(*pdf.BORDER)
    for idx, row in enumerate(assump_rows):
        pdf.set_fill_color(*(pdf.BG_STRIPE if idx % 2 == 1 else (255, 255, 255)))
        pdf.set_text_color(*pdf.NAVY)
        pdf.set_font("Helvetica", "", 7.5)
        for col_i, (val, w) in enumerate(zip(row, assump_widths)):
            align = "L" if col_i in (0, 4) else "R"
            pdf.cell(w, 5.5, _safe(val), border="LRB", fill=True, align=align)
        pdf.ln()

    pdf.ln(3)

    # Section 1.2: Executive Valuation & OJK Solvency Summary
    pdf.section_heading("1.2", f"Executive IFRS 17 Valuation & OJK RBC Solvency Summary ({currency})")
    kpi_headers = ["Valuation / Solvency Metric", "Baseline", "Evaluated Scenario", "Variance", "Key Benchmark / Ratio"]
    kpi_widths = [56, 30, 32, 28, 36]

    pdf.set_fill_color(*pdf.NAVY)
    pdf.set_text_color(255, 255, 255)
    pdf.set_font("Helvetica", "B", 7.5)
    for h, w in zip(kpi_headers, kpi_widths):
        pdf.cell(w, 6, h, border=1, fill=True, align="C")
    pdf.ln()

    csm_data = ifrs["csm"]
    base_csm = float(baseline_ref["closing_csm_year1"])
    scen_csm = float(csm_data["closing_csm_year1"])
    kpi_rows = [
        ("Best Estimate Liabilities (BEL)", _fmt_num(baseline_ref["bel"]), _fmt_num(ifrs["bel"]), _fmt_num(variances["bel_variance_idr"], signed=True), f"Dur: {ifrs['bel_duration_years']:.2f} yrs"),
        ("Non-Financial Risk Adjustment (RA)", _fmt_num(baseline_ref["risk_adjustment"]), _fmt_num(ifrs["risk_adjustment"]), _fmt_num(variances["ra_variance_idr"], signed=True), f"{ifrs['risk_adjustment_pct_of_bel']:.2f}% of BEL"),
        ("Fulfillment Cash Flows (BEL + RA)", _fmt_num(baseline_ref["fulfillment_cash_flows_fcf"]), _fmt_num(ifrs["fulfillment_cash_flows_fcf"]), _fmt_num(variances["fcf_variance_idr"], signed=True), f"{variances['fcf_variance_pct_of_equity']:.2f}% of Equity"),
        ("Contractual Service Margin (CSM Y1)", _fmt_num(base_csm), _fmt_num(scen_csm), _fmt_num(scen_csm - base_csm, signed=True), "ONEROUS" if csm_data["is_onerous_cohort"] else f"Accr: {csm_data['locked_in_accretion_rate_pct']:.2f}%"),
        ("Total IFRS 17 Liability (FCF + CSM)", _fmt_num(baseline_ref["total_ifrs17_liability"]), _fmt_num(ifrs["total_ifrs17_liability"]), _fmt_num(variances["total_ifrs17_liability_variance_idr"], signed=True), f"Mack CV: {reserving['mack_cv_pct']:.2f}%"),
        ("OJK RBC Solvency Ratio (%)", f"{rbc['baseline_rbc_pct']:.2f}%", f"{rbc['scenario_rbc_pct']:.2f}%", f"{rbc['rbc_change_pct_pts']:+.2f}% pts", f"Min OJK: {rbc['ojk_minimum_rbc_pct']:.0f}%"),
        ("OJK Solvency Margin (KYD - Liab)", _fmt_num(rbc["baseline_solvency_margin"]), _fmt_num(rbc["scenario_solvency_margin"]), _fmt_num(rbc["scenario_solvency_margin"] - rbc["baseline_solvency_margin"], signed=True), f"MMBR: {_fmt_num(rbc['scenario_mmbr']['total_mmbr'])}"),
    ]

    for idx, row in enumerate(kpi_rows):
        is_highlight = idx in (2, 4, 5)
        pdf.set_fill_color(*(pdf.BG_STRIPE if is_highlight else (255, 255, 255)))
        pdf.set_text_color(*pdf.NAVY)
        pdf.set_font("Helvetica", "B" if is_highlight else "", 7.5)
        for col_i, (val, w) in enumerate(zip(row, kpi_widths)):
            align = "L" if col_i in (0, 4) else "R"
            pdf.cell(w, 5.8, _safe(val), border="LRB", fill=True, align=align)
        pdf.ln()

    # Compact Onerous / Shortfall footnote if applicable
    pdf.ln(2.5)
    pdf.set_font("Helvetica", "I", 7.3)
    pdf.set_text_color(*pdf.SLATE)
    note_line = (
        f"Note: Undiscounted Future Claim Cash Flows = IDR {_fmt_num(ifrs['undiscounted_future_cash_flows'])}M; "
        f"Discounting Benefit = IDR {_fmt_num(ifrs['discounting_impact'])}M; "
        f"OJK Excess Solvency above 120% Floor = IDR {_fmt_num(rbc['excess_solvency_above_120_pct'])}M"
    )
    if rbc["capital_shortfall_to_120_pct"] > 0:
        note_line += f" (SHORTFALL: IDR {_fmt_num(rbc['capital_shortfall_to_120_pct'])}M)"
    if csm_data["is_onerous_cohort"]:
        note_line += f"; Onerous Loss Component = IDR {_fmt_num(csm_data['loss_component'])}M."
    pdf.multi_cell(0, 4, _safe(note_line))

    # =========================================================================
    # PAGE 2: IFRS 17 ROLL-FORWARD DISCLOSURE & CHAIN-LADDER DIAGNOSTICS
    # =========================================================================
    pdf.add_page()

    pdf.section_heading("2.1", f"IFRS 17 / PSAK 117 Liability Roll-Forward Disclosure Matrix ({currency})")
    rf_headers = ["Movement Component", "BEL", "Risk Adj. (RA)", "CSM", "Total Liability"]
    rf_widths = [82, 25, 25, 25, 25]

    pdf.set_fill_color(*pdf.NAVY)
    pdf.set_text_color(255, 255, 255)
    pdf.set_font("Helvetica", "B", 7.5)
    for idx_h, (h, w) in enumerate(zip(rf_headers, rf_widths)):
        pdf.cell(w, 6.2, h, border=1, fill=True, align="L" if idx_h == 0 else "R")
    pdf.ln()

    for idx, row in enumerate(roll_forward):
        cat = row["category"]
        is_bal = cat in ("opening", "closing")
        if is_bal:
            pdf.set_fill_color(*pdf.BG_STRIPE)
            pdf.set_font("Helvetica", "B", 7.5)
            border_style = "TB"
        else:
            pdf.set_fill_color(255, 255, 255)
            pdf.set_font("Helvetica", "", 7.3)
            border_style = "B"
        pdf.set_text_color(*pdf.NAVY)
        pdf.set_draw_color(*(pdf.NAVY if cat == "closing" else pdf.BORDER))

        vals = [
            row["line_item"],
            _fmt_num(row["bel"]),
            _fmt_num(row["risk_adjustment"]),
            _fmt_num(row["csm"]),
            _fmt_num(row["total_liability"]),
        ]
        for col_i, (v, w) in enumerate(zip(vals, rf_widths)):
            pdf.cell(w, 5.8, _safe(v), border=border_style, fill=True, align="L" if col_i == 0 else "R")
        pdf.ln()

    # Double accounting underline under Closing Balance
    y_close = pdf.get_y()
    pdf.set_draw_color(*pdf.NAVY)
    pdf.set_line_width(0.35)
    pdf.line(14, y_close + 0.6, 196, y_close + 0.6)
    pdf.ln(5)

    # Section 2.2: Chain-Ladder Link Ratios & Mack Diagnostics
    pdf.section_heading("2.2", "Chain-Ladder Link Ratios, CDFs & Mack Standard Error Diagnostics")

    # Compact Age-to-Age Link Ratios bar
    link_ratios: List[float] = reserving["link_ratios"]
    cdfs: List[float] = reserving["cdfs"]
    n_links = len(link_ratios)
    lbl_w = 28
    col_w = (182 - lbl_w) / max(1, n_links)

    pdf.set_fill_color(*pdf.NAVY)
    pdf.set_text_color(255, 255, 255)
    pdf.set_font("Helvetica", "B", 7)
    pdf.cell(lbl_w, 5.5, "Dev. Period", border=1, fill=True, align="L")
    for j in range(n_links):
        pdf.cell(col_w, 5.5, f"{j + 1}->{j + 2}", border=1, fill=True, align="C")
    pdf.ln()

    pdf.set_draw_color(*pdf.BORDER)
    pdf.set_fill_color(*pdf.BG_LIGHT)
    pdf.set_text_color(*pdf.NAVY)
    pdf.set_font("Helvetica", "B", 7)
    pdf.cell(lbl_w, 5.3, "Link Ratio (f_j)", border=1, fill=True, align="L")
    pdf.set_font("Courier", "", 7)
    for lr in link_ratios:
        pdf.cell(col_w, 5.3, f"{lr:.4f}", border=1, fill=False, align="R")
    pdf.ln()

    pdf.set_fill_color(*pdf.BG_LIGHT)
    pdf.set_font("Helvetica", "B", 7)
    pdf.cell(lbl_w, 5.3, "CDF to Ultimate", border=1, fill=True, align="L")
    pdf.set_font("Courier", "", 7)
    for c_val in cdfs[:n_links]:
        pdf.cell(col_w, 5.3, f"{c_val:.4f}", border=1, fill=False, align="R")
    pdf.ln(4)

    # Per-Accident-Year Diagnostics Table
    ay_headers = ["Acc. Yr", "Paid to Date", "Case Res.", "CDF", "CL IBNR", "BF IBNR", "Shocked IBNR", "Ultimate", "Mack SE"]
    ay_widths = [14, 22, 19, 15, 22, 22, 23, 24, 21]

    pdf.set_fill_color(*pdf.NAVY)
    pdf.set_text_color(255, 255, 255)
    pdf.set_font("Helvetica", "B", 7)
    for idx_h, (h, w) in enumerate(zip(ay_headers, ay_widths)):
        pdf.cell(w, 6, h, border=1, fill=True, align="C" if idx_h == 0 else "R")
    pdf.ln()

    ay_rows = reserving["accident_year_breakdown"]
    tot_paid = tot_case = tot_cl = tot_bf = tot_shk = tot_ult = 0.0
    pdf.set_draw_color(*pdf.BORDER)
    for idx, ay in enumerate(ay_rows):
        pdf.set_fill_color(*(pdf.BG_STRIPE if idx % 2 == 1 else (255, 255, 255)))
        pdf.set_text_color(*pdf.NAVY)
        pdf.set_font("Courier", "", 7)

        tot_paid += float(ay["paid_to_date"])
        tot_case += float(ay["case_reserves"])
        tot_cl += float(ay["cl_ibnr"])
        tot_bf += float(ay["bf_ibnr"])
        tot_shk += float(ay["shocked_ibnr"])
        tot_ult += float(ay["shocked_ultimate"])

        cells = [
            str(ay["accident_year"]),
            _fmt_int(ay["paid_to_date"]),
            _fmt_int(ay["case_reserves"]),
            f"{ay['cdf']:.4f}",
            _fmt_int(ay["cl_ibnr"]),
            _fmt_int(ay["bf_ibnr"]),
            _fmt_int(ay["shocked_ibnr"]),
            _fmt_int(ay["shocked_ultimate"]),
            _fmt_int(ay["mack_se"]),
        ]
        for ci, (val, w) in enumerate(zip(cells, ay_widths)):
            pdf.cell(w, 5.2, val, border="LRB", fill=True, align="C" if ci == 0 else "R")
        pdf.ln()

    # Totals row
    pdf.set_fill_color(*pdf.BG_LIGHT)
    pdf.set_draw_color(*pdf.NAVY)
    pdf.set_font("Courier", "B", 7.2)
    tot_cells = [
        "TOTAL",
        _fmt_int(tot_paid),
        _fmt_int(tot_case),
        "-",
        _fmt_int(tot_cl),
        _fmt_int(tot_bf),
        _fmt_int(tot_shk),
        _fmt_int(tot_ult),
        _fmt_int(reserving["mack_total_se"]),
    ]
    for ci, (val, w) in enumerate(zip(tot_cells, ay_widths)):
        pdf.cell(w, 5.8, val, border="TB", fill=True, align="C" if ci == 0 else "R")
    pdf.ln(4)

    pdf.set_font("Helvetica", "I", 7.2)
    pdf.set_text_color(*pdf.SLATE)
    pdf.cell(
        0,
        4.5,
        _safe(
            f"Overall Mack (1993) Total Standard Error (incl. parameter covariance): IDR {_fmt_num(reserving['mack_total_se'])}M  "
            f"|  Mack Coefficient of Variation (CV): {reserving['mack_cv_pct']:.2f}%."
        ),
        new_x=XPos.LMARGIN,
        new_y=YPos.NEXT,
    )

    # =========================================================================
    # PAGE 3: PROJECTED LOSS DEVELOPMENT TRIANGLE & AUDIT RECOMMENDATIONS
    # =========================================================================
    pdf.add_page()

    pdf.section_heading("3.1", f"Projected Loss Development Triangle - Full Square ({currency})")
    pdf.set_font("Helvetica", "", 7.2)
    pdf.set_text_color(*pdf.SLATE)
    pdf.cell(
        0,
        4.5,
        "White cells = Historical Cumulative Paid Claims | Shaded mint cells = Projected Cumulative Claims (incl. BF blending & shock assumptions).",
        new_x=XPos.LMARGIN,
        new_y=YPos.NEXT,
    )
    pdf.ln(1.5)

    square: List[List[float]] = reserving["projected_triangle_square"]
    acc_years: List[int] = lob["accident_years"]
    dev_periods: List[int] = lob["development_periods"]
    n_dim = len(acc_years)

    yr_col_w = 14.0
    dev_col_w = (182.0 - yr_col_w) / max(1, n_dim)

    pdf.set_fill_color(*pdf.NAVY)
    pdf.set_text_color(255, 255, 255)
    pdf.set_font("Helvetica", "B", 6.8)
    pdf.cell(yr_col_w, 5.5, "AY \\ Dev", border=1, fill=True, align="C")
    for d in dev_periods:
        pdf.cell(dev_col_w, 5.5, f"Dev {d}", border=1, fill=True, align="R")
    pdf.ln()

    pdf.set_draw_color(*pdf.BORDER)
    for i, yr in enumerate(acc_years):
        pdf.set_fill_color(*pdf.BG_LIGHT)
        pdf.set_text_color(*pdf.NAVY)
        pdf.set_font("Helvetica", "B", 6.8)
        pdf.cell(yr_col_w, 5.0, str(yr), border=1, fill=True, align="C")

        for j in range(n_dim):
            is_projected = j >= (n_dim - i)
            if is_projected:
                pdf.set_fill_color(*pdf.PROJ_BG)
                pdf.set_text_color(21, 128, 61)
                pdf.set_font("Courier", "I", 6.5)
            else:
                pdf.set_fill_color(255, 255, 255)
                pdf.set_text_color(*pdf.NAVY)
                pdf.set_font("Courier", "", 6.5)
            pdf.cell(dev_col_w, 5.0, _fmt_int(square[i][j]), border=1, fill=True, align="R")
        pdf.ln()

    pdf.ln(4)

    # Section 3.2: Audit Findings & Management Recommendations
    pdf.section_heading("3.2", "Audit Findings, SBN Yield Sensitivity & Management Recommendations")

    # Brief SBN Sensitivity & Assumption Reasonableness Summary
    sbn_note = (
        f"SBN Discount Rate & Assumption Reasonableness Note: The portfolio exhibits a weighted BEL duration of "
        f"{ifrs['bel_duration_years']:.2f} years under the evaluated SBN spot curve shift of {disc_bps:+.0f} bps "
        f"(illiquidity premium +35 bps). Every -100 bps parallel drop in SBN yields is estimated to increase BEL by "
        f"approximately {ifrs['bel_duration_years']:.2f}% (approx. IDR {_fmt_num(ifrs['bel'] * ifrs['bel_duration_years'] / 100.0)}M), "
        f"flowing through IFIE unless the IFRS 17 OCI disaggregation option (PSAK 117 Para. 88-90) is elected."
    )
    pdf.set_fill_color(*pdf.BG_LIGHT)
    pdf.set_draw_color(*pdf.BORDER)
    pdf.set_font("Helvetica", "", 7.4)
    pdf.set_text_color(*pdf.NAVY)
    pdf.multi_cell(182, 4.2, _safe(sbn_note), border=1, fill=True)
    pdf.ln(3)

    # Individual Findings Cards
    for f in findings:
        sev = str(f.get("severity", "INFO")).upper()
        if sev == "HIGH":
            sev_rgb, sev_bg = pdf.CORAL, pdf.CORAL_BG
        elif sev == "MEDIUM":
            sev_rgb, sev_bg = pdf.AMBER, pdf.AMBER_BG
        else:
            sev_rgb, sev_bg = pdf.EMERALD, pdf.EMERALD_BG

        # Ensure enough room on current page for finding block
        if pdf.get_y() > 248:
            pdf.add_page()

        # Header strip for finding
        pdf.set_fill_color(*sev_bg)
        pdf.set_draw_color(*sev_rgb)
        pdf.set_font("Helvetica", "B", 7.8)
        pdf.set_text_color(*sev_rgb)
        pdf.cell(
            26,
            5.5,
            _safe(f"[{f['finding_id']}] {sev}"),
            border="LTB",
            fill=True,
            align="L",
        )
        pdf.set_text_color(*pdf.NAVY)
        pdf.cell(
            156,
            5.5,
            _safe(f"  {f['title']}  ({f['category']})"),
            border="RTB",
            fill=True,
            align="L",
            new_x=XPos.LMARGIN,
            new_y=YPos.NEXT,
        )

        # Body of finding
        pdf.set_draw_color(*pdf.BORDER)
        body_text = (
            f"Observation: {f['observation']}\n"
            f"Regulatory Ref: {f['regulatory_reference']}\n"
            f"Recommendation: {f['recommendation']}"
        )
        pdf.set_font("Helvetica", "", 7.3)
        pdf.set_text_color(*pdf.SLATE)
        pdf.multi_cell(182, 4.0, _safe(body_text), border="LRB", fill=False)
        pdf.ln(2.2)

    return bytes(pdf.output())

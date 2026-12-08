"""OJK Solvency (RBC) & IFRS 17 / PSAK 117 Actuarial Audit Compliance Module.

Evaluates actuarial valuation outputs from an EY Actuarial & Financial Services
Risk Consulting perspective:
- Materiality & Assumption Reasonableness Assessment (PASS / REVIEW REQUIRED / MATERIAL BREACH)
- OJK Risk-Based Capital (RBC) & MMBR Solvency Calculator per POJK 71/POJK.05/2016
- Automated Big-4 Style Audit Findings & Technical Recommendations Generator
"""

from __future__ import annotations

from typing import Any, Dict, List


class OJKComplianceAuditor:
    """Auditor engine for IFRS 17 materiality checks and OJK POJK 71/2016 RBC compliance."""

    EQUITY_MATERIALITY_PCT: float = 5.0
    TECH_LIAB_MATERIALITY_PCT: float = 3.0

    def __init__(self, balance_sheet_baseline: Dict[str, Any]) -> None:
        """Initialize auditor with baseline OJK balance sheet and MMBR parameters.

        Args:
            balance_sheet_baseline: Dictionary containing admitted_assets_kyd,
                non_technical_liabilities, other_technical_liabilities,
                paid_in_capital_equity, ojk_min_rbc_pct, ojk_internal_target_rbc_pct,
                and mmbr_components.
        """
        self.bs = balance_sheet_baseline
        self.admitted_assets: float = float(balance_sheet_baseline["admitted_assets_kyd"])
        self.non_tech_liab: float = float(balance_sheet_baseline["non_technical_liabilities"])
        self.other_tech_liab: float = float(balance_sheet_baseline["other_technical_liabilities"])
        self.equity_baseline: float = float(balance_sheet_baseline["paid_in_capital_equity"])
        self.ojk_min_rbc: float = float(balance_sheet_baseline.get("ojk_min_rbc_pct", 120.0))
        self.internal_target_rbc: float = float(
            balance_sheet_baseline.get("ojk_internal_target_rbc_pct", 150.0)
        )
        self.mmbr_cfg: Dict[str, float] = {
            k: float(v) for k, v in balance_sheet_baseline["mmbr_components"].items()
        }

    # ------------------------------------------------------------------
    # 1. OJK Solvency / Risk-Based Capital (RBC) Calculator
    # ------------------------------------------------------------------
    def _compute_mmbr(self, technical_reserve_fcf: float) -> Dict[str, float]:
        """Compute Minimum Modal Berbasis Risiko (MMBR) breakdown per POJK 71/POJK.05/2016."""
        credit_risk = self.mmbr_cfg["credit_risk"]
        liquidity_risk = self.mmbr_cfg["liquidity_risk"]
        market_risk = self.mmbr_cfg["market_risk"]
        operational_risk = self.mmbr_cfg["operational_risk"]
        insurance_risk = (
            self.mmbr_cfg["insurance_risk_base"]
            + self.mmbr_cfg["insurance_risk_reserve_factor"] * technical_reserve_fcf
        )
        total_mmbr = (
            credit_risk + liquidity_risk + market_risk + insurance_risk + operational_risk
        )
        return {
            "credit_risk": round(credit_risk, 2),
            "liquidity_risk": round(liquidity_risk, 2),
            "market_risk": round(market_risk, 2),
            "insurance_risk": round(insurance_risk, 2),
            "operational_risk": round(operational_risk, 2),
            "total_mmbr": round(total_mmbr, 2),
        }

    def calculate_ojk_rbc(
        self,
        baseline_fcf: float,
        scenario_fcf: float,
    ) -> Dict[str, Any]:
        """Compute baseline and stressed OJK RBC ratios after technical reserve changes.

        Formula (POJK 71/POJK.05/2016):
            Tingkat Solvabilitas = Admitted Assets (KYD) - Total Liabilities
            RBC (%) = (Tingkat Solvabilitas / MMBR) * 100%
        """
        base_total_liab = self.non_tech_liab + self.other_tech_liab + baseline_fcf
        scen_total_liab = self.non_tech_liab + self.other_tech_liab + scenario_fcf

        base_solvency = self.admitted_assets - base_total_liab
        scen_solvency = self.admitted_assets - scen_total_liab

        base_mmbr_detail = self._compute_mmbr(baseline_fcf)
        scen_mmbr_detail = self._compute_mmbr(scenario_fcf)

        base_mmbr = base_mmbr_detail["total_mmbr"]
        scen_mmbr = scen_mmbr_detail["total_mmbr"]

        base_rbc_pct = (base_solvency / base_mmbr * 100.0) if base_mmbr > 0.0 else 0.0
        scen_rbc_pct = (scen_solvency / scen_mmbr * 100.0) if scen_mmbr > 0.0 else 0.0
        rbc_delta_bps = (scen_rbc_pct - base_rbc_pct) * 100.0

        # Required capital injection to restore OJK 120% minimum if breached
        min_required_solvency = (self.ojk_min_rbc / 100.0) * scen_mmbr
        capital_shortfall = max(0.0, min_required_solvency - scen_solvency)
        excess_capital = max(0.0, scen_solvency - min_required_solvency)

        if scen_rbc_pct < self.ojk_min_rbc:
            compliance_status = "BREACH_BELOW_120_PCT"
        elif scen_rbc_pct < self.internal_target_rbc:
            compliance_status = "EARLY_WARNING_BELOW_150_PCT"
        else:
            compliance_status = "COMPLIANT"

        return {
            "regulatory_framework": "POJK 71/POJK.05/2016",
            "ojk_minimum_rbc_pct": self.ojk_min_rbc,
            "internal_target_rbc_pct": self.internal_target_rbc,
            "admitted_assets_kyd": round(self.admitted_assets, 2),
            "baseline_total_liabilities": round(base_total_liab, 2),
            "scenario_total_liabilities": round(scen_total_liab, 2),
            "technical_reserve_fcf_delta": round(scenario_fcf - baseline_fcf, 2),
            "baseline_solvency_margin": round(base_solvency, 2),
            "scenario_solvency_margin": round(scen_solvency, 2),
            "baseline_mmbr": base_mmbr_detail,
            "scenario_mmbr": scen_mmbr_detail,
            "baseline_rbc_pct": round(base_rbc_pct, 2),
            "scenario_rbc_pct": round(scen_rbc_pct, 2),
            "rbc_change_pct_pts": round(scen_rbc_pct - base_rbc_pct, 2),
            "rbc_change_bps": round(rbc_delta_bps, 1),
            "is_ojk_compliant": scen_rbc_pct >= self.ojk_min_rbc,
            "compliance_status": compliance_status,
            "capital_shortfall_to_120_pct": round(capital_shortfall, 2),
            "excess_solvency_above_120_pct": round(excess_capital, 2),
        }

    # ------------------------------------------------------------------
    # 2. Materiality & Assumption Reasonableness Assessment
    # ------------------------------------------------------------------
    def assess_materiality(
        self,
        baseline_valuation: Dict[str, Any],
        scenario_valuation: Dict[str, Any],
        rbc_result: Dict[str, Any],
    ) -> Dict[str, Any]:
        """Evaluate reserve variance against Big-4 audit materiality benchmarks.

        Materiality thresholds:
        - 5.0% of Equity (or Baseline Solvency Margin)
        - 3.0% of Total Technical Liabilities (Baseline FCF + Other Technical Liabilities)
        """
        base_ifrs = baseline_valuation["ifrs17_valuation"]
        scen_ifrs = scenario_valuation["ifrs17_valuation"]
        params = scenario_valuation["parameters"]

        base_bel = float(base_ifrs["bel"])
        scen_bel = float(scen_ifrs["bel"])
        base_ra = float(base_ifrs["risk_adjustment"])
        scen_ra = float(scen_ifrs["risk_adjustment"])
        base_fcf = float(base_ifrs["fulfillment_cash_flows_fcf"])
        scen_fcf = float(scen_ifrs["fulfillment_cash_flows_fcf"])
        base_total_ifrs = float(base_ifrs["total_ifrs17_liability"])
        scen_total_ifrs = float(scen_ifrs["total_ifrs17_liability"])

        fcf_variance = scen_fcf - base_fcf
        abs_fcf_variance = abs(fcf_variance)
        bel_variance = scen_bel - base_bel
        ra_variance = scen_ra - base_ra
        total_liab_variance = scen_total_ifrs - base_total_ifrs

        equity_denom = max(1.0, self.equity_baseline)
        total_tech_liab_denom = max(1.0, self.other_tech_liab + base_fcf)

        variance_pct_of_equity = (abs_fcf_variance / equity_denom) * 100.0
        variance_pct_of_tech_liab = (abs_fcf_variance / total_tech_liab_denom) * 100.0
        variance_pct_of_line_fcf = (
            (abs_fcf_variance / base_fcf) * 100.0 if base_fcf > 0.0 else 0.0
        )

        equity_threshold_idr = equity_denom * (self.EQUITY_MATERIALITY_PCT / 100.0)
        tech_liab_threshold_idr = total_tech_liab_denom * (self.TECH_LIAB_MATERIALITY_PCT / 100.0)
        binding_materiality_idr = min(equity_threshold_idr, tech_liab_threshold_idr)
        performance_materiality_idr = binding_materiality_idr * 0.50

        is_onerous = bool(scen_ifrs["csm"]["is_onerous_cohort"])
        rbc_breach = not bool(rbc_result["is_ojk_compliant"])
        rbc_warning = rbc_result["compliance_status"] == "EARLY_WARNING_BELOW_150_PCT"

        # Check extreme/aggressive actuarial assumptions
        assumption_flags: List[str] = []
        if float(params["ra_confidence_level"]) < 0.70:
            assumption_flags.append(
                "Risk Adjustment confidence level below 70% market benchmark."
            )
        if float(params["discount_rate_shift_bps"]) > 150.0:
            assumption_flags.append(
                "Upward discount rate shift exceeds +150 bps (potential liability understatement)."
            )
        if float(params["claim_inflation_bps"]) >= 300.0:
            assumption_flags.append(
                "Superimposed claim inflation shock >= +300 bps signals severe claims severity stress."
            )
        if abs(float(params["lapse_shock_pct"])) >= 10.0:
            assumption_flags.append(
                "Lapse rate shock >= 10 percentage points indicates high persistency volatility."
            )

        # Determine Audit Classification
        if (
            variance_pct_of_equity >= self.EQUITY_MATERIALITY_PCT
            or variance_pct_of_tech_liab >= self.TECH_LIAB_MATERIALITY_PCT
            or rbc_breach
            or is_onerous
        ):
            audit_status = "MATERIAL BREACH"
        elif (
            abs_fcf_variance >= performance_materiality_idr
            or rbc_warning
            or len(assumption_flags) > 0
        ):
            audit_status = "REVIEW REQUIRED"
        else:
            audit_status = "PASS"

        return {
            "audit_status": audit_status,
            "thresholds": {
                "equity_materiality_pct": self.EQUITY_MATERIALITY_PCT,
                "equity_materiality_idr": round(equity_threshold_idr, 2),
                "tech_liab_materiality_pct": self.TECH_LIAB_MATERIALITY_PCT,
                "tech_liab_materiality_idr": round(tech_liab_threshold_idr, 2),
                "binding_overall_materiality_idr": round(binding_materiality_idr, 2),
                "performance_materiality_idr": round(performance_materiality_idr, 2),
            },
            "variances": {
                "bel_variance_idr": round(bel_variance, 2),
                "ra_variance_idr": round(ra_variance, 2),
                "fcf_variance_idr": round(fcf_variance, 2),
                "total_ifrs17_liability_variance_idr": round(total_liab_variance, 2),
                "fcf_variance_pct_of_equity": round(variance_pct_of_equity, 2),
                "fcf_variance_pct_of_tech_liab": round(variance_pct_of_tech_liab, 2),
                "fcf_variance_pct_of_line_fcf": round(variance_pct_of_line_fcf, 2),
            },
            "assumption_flags": assumption_flags,
        }

    # ------------------------------------------------------------------
    # 3. Automated Audit Findings & Recommendations Generator (Big-4 Style)
    # ------------------------------------------------------------------
    def generate_audit_findings(
        self,
        baseline_valuation: Dict[str, Any],
        scenario_valuation: Dict[str, Any],
        materiality: Dict[str, Any],
        rbc_result: Dict[str, Any],
    ) -> List[Dict[str, Any]]:
        """Generate structured Big-4 style audit findings and technical recommendations."""
        findings: List[Dict[str, Any]] = []
        finding_counter = 1

        def add_finding(
            category: str,
            severity: str,
            title: str,
            observation: str,
            regulatory_reference: str,
            recommendation: str,
        ) -> None:
            nonlocal finding_counter
            findings.append(
                {
                    "finding_id": f"AUD-{finding_counter:03d}",
                    "category": category,
                    "severity": severity,
                    "title": title,
                    "observation": observation,
                    "regulatory_reference": regulatory_reference,
                    "recommendation": recommendation,
                }
            )
            finding_counter += 1

        params = scenario_valuation["parameters"]
        scen_ifrs = scenario_valuation["ifrs17_valuation"]
        reserving = scenario_valuation["reserving"]
        variances = materiality["variances"]
        thresholds = materiality["thresholds"]

        # Finding 1: OJK RBC Solvency Compliance
        scen_rbc = float(rbc_result["scenario_rbc_pct"])
        if not rbc_result["is_ojk_compliant"]:
            add_finding(
                category="OJK Solvency & Capital Adequacy",
                severity="HIGH",
                title="Regulatory Solvency Breach: RBC Below 120% OJK Minimum",
                observation=(
                    f"Under the evaluated actuarial stress scenario, the projected Risk-Based Capital "
                    f"(RBC) ratio deteriorates to {scen_rbc:.2f}% (a change of {rbc_result['rbc_change_pct_pts']:+.2f} "
                    f"percentage points from the {rbc_result['baseline_rbc_pct']:.2f}% baseline), breaching "
                    f"OJK's statutory floor of {self.ojk_min_rbc:.0f}%. The implied solvency capital shortfall "
                    f"is IDR {rbc_result['capital_shortfall_to_120_pct']:,.2f} million."
                ),
                regulatory_reference="POJK 71/POJK.05/2016 Article 3 & SEOJK 24/SEOJK.05/2017",
                recommendation=(
                    "Immediately initiate a Capital Restoration Plan (Rencana Penyehatan Keuangan) for "
                    "OJK submission, evaluate quota-share or excess-of-loss reinsurance cession to reduce "
                    "Insurance Risk MMBR, and assess Tier-1 shareholder capital injection."
                ),
            )
        elif rbc_result["compliance_status"] == "EARLY_WARNING_BELOW_150_PCT":
            add_finding(
                category="OJK Solvency & Capital Adequacy",
                severity="MEDIUM",
                title="Solvency Buffer Compression Below 150% Internal Risk Appetite",
                observation=(
                    f"The stressed RBC ratio stands at {scen_rbc:.2f}%, remaining compliant with OJK's "
                    f"120% statutory minimum but falling below the Board's {self.internal_target_rbc:.0f}% "
                    f"internal early-warning threshold."
                ),
                regulatory_reference="POJK 71/POJK.05/2016 & Internal ORSA Policy",
                recommendation=(
                    "Increase capital monitoring frequency to monthly, review dividend payout restrictions, "
                    "and conduct asset-liability duration matching (ALM) optimization on the SBN bond portfolio."
                ),
            )

        # Finding 2: Materiality Breach on Fulfillment Cash Flows
        abs_fcf_var = abs(float(variances["fcf_variance_idr"]))
        if abs_fcf_var >= float(thresholds["binding_overall_materiality_idr"]):
            direction = "increase" if float(variances["fcf_variance_idr"]) > 0 else "decrease"
            add_finding(
                category="IFRS 17 Reserve Materiality",
                severity="HIGH",
                title="Material Variance in Fulfillment Cash Flows (FCF)",
                observation=(
                    f"Fulfillment Cash Flows (BEL + RA) exhibit a net {direction} of IDR "
                    f"{abs_fcf_var:,.2f} million ({variances['fcf_variance_pct_of_equity']:.2f}% of Equity; "
                    f"{variances['fcf_variance_pct_of_tech_liab']:.2f}% of Total Technical Liabilities), "
                    f"exceeding the audit materiality threshold of IDR "
                    f"{thresholds['binding_overall_materiality_idr']:,.2f} million."
                ),
                regulatory_reference="PSAK 117 / IFRS 17 Para. 32-38 & ISA 540 (Auditing Accounting Estimates)",
                recommendation=(
                    "Perform substantive back-testing of historical claim development factors, document "
                    "management's actuarial judgment in the Actuarial Function Report (AFR), and disclose "
                    "full sensitivity tables in the financial statement footnotes."
                ),
            )
        elif abs_fcf_var >= float(thresholds["performance_materiality_idr"]):
            add_finding(
                category="IFRS 17 Reserve Materiality",
                severity="MEDIUM",
                title="Reserve Movement Exceeds Performance Materiality",
                observation=(
                    f"Fulfillment Cash Flows shifted by IDR {variances['fcf_variance_idr']:+,.2f} million, "
                    f"exceeding performance materiality of IDR {thresholds['performance_materiality_idr']:,.2f} million."
                ),
                regulatory_reference="ISA 320 / ISA 540 & PSAK 117 Para. 97",
                recommendation=(
                    "Escalate to the Appointed Actuary and Audit Committee for assumption sign-off and "
                    "reconcile actual-versus-expected (AvE) claim emergence for recent accident years."
                ),
            )

        # Finding 3: Onerous Contract / Loss Component Detection
        csm_data = scen_ifrs["csm"]
        if csm_data["is_onerous_cohort"]:
            add_finding(
                category="IFRS 17 Profitability & CSM",
                severity="HIGH",
                title="Onerous Cohort Triggered: Immediate Loss Component Recognition Required",
                observation=(
                    f"Under stressed assumptions, the latest underwriting cohort produces negative net "
                    f"present value inflows, depleting the Contractual Service Margin (CSM) to zero and "
                    f"triggering an onerous Loss Component of IDR {csm_data['loss_component']:,.2f} million."
                ),
                regulatory_reference="PSAK 117 / IFRS 17 Para. 47-52 (Onerous Contracts)",
                recommendation=(
                    "Recognize the Loss Component immediately in Insurance Service Expenses in P&L, "
                    "segregate the onerous group from profitable portfolios in the sub-ledger, and "
                    "initiate underwriting repricing or product benefit redesign."
                ),
            )

        # Finding 4: Risk Adjustment Confidence Level & Mack Uncertainty
        ra_conf = float(params["ra_confidence_level"]) * 100.0
        mack_cv = float(reserving["mack_cv_pct"])
        if ra_conf < 70.0:
            add_finding(
                category="Non-Financial Risk Adjustment",
                severity="MEDIUM",
                title="Risk Adjustment Confidence Level Below Market Practice",
                observation=(
                    f"The selected Risk Adjustment confidence level of {ra_conf:.1f}% sits below the "
                    f"75th–80th percentile peer benchmark observed across Indonesian insurers, yielding an "
                    f"RA-to-BEL ratio of {scen_ifrs['risk_adjustment_pct_of_bel']:.2f}% (Mack CV: {mack_cv:.2f}%)."
                ),
                regulatory_reference="PSAK 117 / IFRS 17 Para. 37 & B86-B92",
                recommendation=(
                    "Provide formal Board-approved justification for the lower risk aversion quantile and "
                    "ensure transparent disclosure of the confidence level equivalent under PSAK 117 Para. 119."
                ),
            )

        # Finding 5: Discount Rate Shift / Interest Rate Sensitivity
        rate_shift = float(params["discount_rate_shift_bps"])
        if abs(rate_shift) >= 100.0:
            direction_str = "upward" if rate_shift > 0 else "downward"
            add_finding(
                category="Yield Curve & IFIE Sensitivity",
                severity="MEDIUM" if rate_shift < 0 else "LOW",
                title=f"Significant Discount Curve Sensitivity ({rate_shift:+.0f} bps Parallel Shift)",
                observation=(
                    f"A {direction_str} parallel shift of {rate_shift:+.0f} bps to the SBN spot curve "
                    f"materially impacts the present value of BEL (duration: {scen_ifrs['bel_duration_years']:.2f} "
                    f"years) and flows directly into Insurance Finance Income/Expenses (IFIE)."
                ),
                regulatory_reference="PSAK 117 / IFRS 17 Para. 36, B72-B85 & OCI Option (Para. 88-90)",
                recommendation=(
                    "Evaluate electing the IFRS 17 OCI disaggregation option for IFIE to mitigate P&L "
                    "volatility, and verify illiquidity premium calibration against IBPA/PHEI market curves."
                ),
            )

        # Finding 6: Claim Inflation / Severity Trend
        infl_bps = float(params["claim_inflation_bps"])
        if infl_bps >= 200.0:
            add_finding(
                category="Claims Inflation & Reserving Methodology",
                severity="MEDIUM",
                title="Elevated Superimposed Claim Inflation Stress",
                observation=(
                    f"Superimposed claim inflation of +{infl_bps:.0f} bps increases undiscounted unpaid "
                    f"claims to IDR {reserving['total_undiscounted_ibnr_shocked']:,.2f} million versus "
                    f"unshocked blended IBNR of IDR {reserving['total_blended_ibnr_unshocked']:,.2f} million."
                ),
                regulatory_reference="PSAK 117 / IFRS 17 Para. 33 & PAI Actuarial Practice Standards",
                recommendation=(
                    "Validate whether historical Chain-Ladder link ratios already embed baseline CPI/medical "
                    "inflation to prevent double-counting, and increase Bornhuetter-Ferguson credibility weight "
                    "for immature accident years (2025–2026)."
                ),
            )

        # Default clean audit opinion if no issues were flagged
        if not findings:
            add_finding(
                category="Overall Actuarial Audit Opinion",
                severity="INFO",
                title="Valuation Assumptions & OJK Solvency Within Acceptable Audit Corridor",
                observation=(
                    f"All evaluated IFRS 17 liability components (BEL: IDR {scen_ifrs['bel']:,.2f}M, "
                    f"RA: IDR {scen_ifrs['risk_adjustment']:,.2f}M, CSM: IDR "
                    f"{csm_data['closing_csm_year1']:,.2f}M) fall within audit materiality thresholds, "
                    f"and the projected OJK RBC ratio of {scen_rbc:.2f}% comfortably exceeds the "
                    f"{self.ojk_min_rbc:.0f}% statutory minimum."
                ),
                regulatory_reference="PSAK 117 / IFRS 17 & POJK 71/POJK.05/2016",
                recommendation=(
                    "Maintain routine quarterly Actual-vs-Expected (AvE) reserve monitoring and refresh "
                    "SBN spot yield curve inputs at each reporting close."
                ),
            )

        return findings

    def audit(
        self,
        baseline_valuation: Dict[str, Any],
        scenario_valuation: Dict[str, Any],
    ) -> Dict[str, Any]:
        """Run full OJK RBC, materiality check, and audit recommendation suite."""
        baseline_fcf = float(
            baseline_valuation["ifrs17_valuation"]["fulfillment_cash_flows_fcf"]
        )
        scenario_fcf = float(
            scenario_valuation["ifrs17_valuation"]["fulfillment_cash_flows_fcf"]
        )

        rbc_result = self.calculate_ojk_rbc(baseline_fcf, scenario_fcf)
        materiality = self.assess_materiality(
            baseline_valuation, scenario_valuation, rbc_result
        )
        findings = self.generate_audit_findings(
            baseline_valuation, scenario_valuation, materiality, rbc_result
        )

        return {
            "audit_status": materiality["audit_status"],
            "materiality_assessment": materiality,
            "ojk_rbc_solvency": rbc_result,
            "audit_findings": findings,
        }

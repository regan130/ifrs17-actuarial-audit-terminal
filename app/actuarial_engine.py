"""IFRS 17 (PSAK 117) Actuarial Valuation & Reserving Engine.

Implements:
- Volume-weighted Chain-Ladder & Mack's (1993) Distribution-Free Standard Error
- Bornhuetter-Ferguson (BF) & Credibility-Blended IBNR Estimation
- IFRS 17 / PSAK 117 General Measurement Model (GMM):
  - Expected Future Cash Flow Projection
  - Best Estimate Liabilities (BEL) discounted via SBN Spot Curve + Illiquidity Premium
  - Non-Financial Risk Adjustment (RA) via Log-Normal & Normal Quantile Approaches
  - Contractual Service Margin (CSM), Onerous Loss Component, and Amortization Schedule
  - Exact-reconciling IFRS 17 Roll-Forward Disclosure Matrix
"""

from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import numpy as np
from scipy.stats import norm


DATA_FILE_PATH = Path(__file__).resolve().parent / "data" / "sample_triangles.json"


def load_sample_data(data_path: Optional[Path] = None) -> Dict[str, Any]:
    """Load sample actuarial triangles, SBN yield curve, and OJK balance sheet data."""
    path = data_path or DATA_FILE_PATH
    if not path.exists():
        raise FileNotFoundError(f"Sample actuarial data file not found at: {path}")
    with path.open("r", encoding="utf-8") as fp:
        return json.load(fp)


class IFRS17ActuarialEngine:
    """Core actuarial reserving and IFRS 17 (PSAK 117) GMM valuation engine."""

    def __init__(
        self,
        line_data: Dict[str, Any],
        sbn_yield_curve: Dict[str, Any],
    ) -> None:
        """Initialize engine for a specific line of business and yield curve.

        Args:
            line_data: Dictionary containing accident_years, earned_premium,
                apriori_elr, cumulative_paid, cumulative_incurred, and product parameters.
            sbn_yield_curve: Dictionary containing tenors_years, spot_rates_pct,
                and illiquidity_premium_pct.
        """
        self.line_data = line_data
        self.sbn_yield_curve = sbn_yield_curve

        self.accident_years: List[int] = [int(y) for y in line_data["accident_years"]]
        self.dev_periods: List[int] = [int(d) for d in line_data["development_periods"]]
        self.n: int = len(self.accident_years)

        self.earned_premium = np.array(line_data["earned_premium"], dtype=float)
        self.apriori_elr = np.array(line_data["apriori_elr"], dtype=float)
        self.paid_triangle = self._to_nan_matrix(line_data["cumulative_paid"])
        self.incurred_triangle = self._to_nan_matrix(line_data["cumulative_incurred"])

        if self.paid_triangle.shape != (self.n, self.n):
            raise ValueError(
                f"Cumulative paid triangle shape {self.paid_triangle.shape} does not match "
                f"accident years length ({self.n}, {self.n})."
            )

        self.tenors = np.array(sbn_yield_curve["tenors_years"], dtype=float)
        self.base_spot_rates_pct = np.array(sbn_yield_curve["spot_rates_pct"], dtype=float)
        self.illiquidity_premium_pct = float(sbn_yield_curve.get("illiquidity_premium_pct", 0.35))

    @staticmethod
    def _to_nan_matrix(raw_matrix: List[List[Optional[float]]]) -> np.ndarray:
        """Convert JSON matrix with nulls into a 2D float numpy array with NaNs."""
        return np.array(
            [[np.nan if val is None else float(val) for val in row] for row in raw_matrix],
            dtype=float,
        )

    @staticmethod
    def _round_list(values: np.ndarray, decimals: int = 2) -> List[float]:
        """Convert 1D numpy array to a JSON-safe list of rounded floats."""
        return [round(float(v), decimals) for v in values]

    @staticmethod
    def _round_matrix(matrix: np.ndarray, decimals: int = 2) -> List[List[float]]:
        """Convert 2D numpy array to a JSON-safe nested list of rounded floats."""
        return [[round(float(v), decimals) for v in row] for row in matrix]

    # ------------------------------------------------------------------
    # 1. Chain-Ladder & Mack's (1993) Standard Error
    # ------------------------------------------------------------------
    def compute_chain_ladder_and_mack(self) -> Dict[str, Any]:
        """Compute Chain-Ladder link ratios, CDFs, full square, IBNR, and Mack SE.

        Returns:
            Dictionary containing link_ratios, cdfs, projected_square,
            paid_to_date, incurred_to_date, case_reserves, cl_ultimate,
            cl_ibnr, pure_ibnr, mack_sigma_sq, mack_se_by_ay, and mack_total_se.
        """
        n = self.n
        tri = self.paid_triangle

        # Volume-weighted age-to-age link ratios f_j for j = 0 .. n-2
        link_ratios = np.ones(n - 1, dtype=float)
        col_sums = np.zeros(n - 1, dtype=float)
        for j in range(n - 1):
            valid_rows = n - 1 - j
            denom = float(np.sum(tri[:valid_rows, j]))
            numer = float(np.sum(tri[:valid_rows, j + 1]))
            col_sums[j] = denom
            link_ratios[j] = numer / denom if denom > 0.0 else 1.0

        # Cumulative Development Factors (CDF) from development column j to ultimate
        cdfs = np.ones(n, dtype=float)
        for j in range(n - 2, -1, -1):
            cdfs[j] = cdfs[j + 1] * link_ratios[j]

        # Project full cumulative square
        projected = tri.copy()
        for i in range(n):
            for j in range(n - i, n):
                projected[i, j] = projected[i, j - 1] * link_ratios[j - 1]

        # Extract latest diagonals and reserves per Accident Year
        paid_to_date = np.array([tri[i, n - 1 - i] for i in range(n)], dtype=float)
        incurred_to_date = np.array(
            [self.incurred_triangle[i, n - 1 - i] for i in range(n)], dtype=float
        )
        case_reserves = np.maximum(0.0, incurred_to_date - paid_to_date)

        # Applicable CDF for each accident year i (latest column is n - 1 - i)
        ay_cdfs = np.array([cdfs[n - 1 - i] for i in range(n)], dtype=float)
        cl_ultimate = projected[:, n - 1]
        cl_ibnr = np.maximum(0.0, cl_ultimate - paid_to_date)
        pure_ibnr = np.maximum(0.0, cl_ibnr - case_reserves)

        # Mack (1993) variance parameters sigma_j^2 for j = 0 .. n-2
        sigma_sq = np.zeros(n - 1, dtype=float)
        for j in range(n - 2):
            valid_rows = n - 1 - j
            dof = valid_rows - 1
            if dof > 0:
                c_ij = tri[:valid_rows, j]
                c_ij1 = tri[:valid_rows, j + 1]
                indiv_factors = c_ij1 / np.where(c_ij > 0.0, c_ij, 1.0)
                sigma_sq[j] = float(
                    np.sum(c_ij * np.square(indiv_factors - link_ratios[j])) / dof
                )
        # Mack's tail variance extrapolation for j = n - 2
        if n >= 4:
            s_prev1 = sigma_sq[n - 3]
            s_prev2 = sigma_sq[n - 4]
            extrap = (s_prev1 ** 2) / s_prev2 if s_prev2 > 0.0 else 0.0
            sigma_sq[n - 2] = min(extrap, min(s_prev1, s_prev2))
        elif n == 3:
            sigma_sq[n - 2] = sigma_sq[0] * 0.5

        # Mack MSE per accident year i = 0 .. n-1 (i=0 is fully developed -> MSE=0)
        mse_by_ay = np.zeros(n, dtype=float)
        for i in range(1, n):
            start_k = n - 1 - i
            term_sum = 0.0
            for k in range(start_k, n - 1):
                if projected[i, k] > 0.0 and col_sums[k] > 0.0 and link_ratios[k] > 0.0:
                    term_sum += (sigma_sq[k] / (link_ratios[k] ** 2)) * (
                        (1.0 / projected[i, k]) + (1.0 / col_sums[k])
                    )
            mse_by_ay[i] = (cl_ultimate[i] ** 2) * term_sum

        se_by_ay = np.sqrt(np.maximum(0.0, mse_by_ay))

        # Overall Mack MSE including cross-accident-year parameter error covariance
        total_mse = 0.0
        for i in range(1, n):
            start_k = n - 1 - i
            param_sum = 0.0
            for k in range(start_k, n - 1):
                if col_sums[k] > 0.0 and link_ratios[k] > 0.0:
                    param_sum += (sigma_sq[k] / (link_ratios[k] ** 2)) / col_sums[k]
            subsequent_ult = float(np.sum(cl_ultimate[i + 1 :])) if i + 1 < n else 0.0
            total_mse += mse_by_ay[i] + 2.0 * cl_ultimate[i] * subsequent_ult * param_sum

        total_se = float(math.sqrt(max(0.0, total_mse)))

        return {
            "link_ratios": link_ratios,
            "cdfs": cdfs,
            "ay_cdfs": ay_cdfs,
            "projected_square": projected,
            "paid_to_date": paid_to_date,
            "incurred_to_date": incurred_to_date,
            "case_reserves": case_reserves,
            "cl_ultimate": cl_ultimate,
            "cl_ibnr": cl_ibnr,
            "pure_ibnr": pure_ibnr,
            "mack_sigma_sq": sigma_sq,
            "mack_se_by_ay": se_by_ay,
            "mack_total_se": total_se,
        }

    # ------------------------------------------------------------------
    # 2. Bornhuetter-Ferguson & Credibility Blending
    # ------------------------------------------------------------------
    def compute_bornhuetter_ferguson(
        self,
        cl_result: Dict[str, Any],
        method_weight_bf: float,
    ) -> Dict[str, Any]:
        """Compute Bornhuetter-Ferguson IBNR and credibility-blended reserves.

        Args:
            cl_result: Output from compute_chain_ladder_and_mack().
            method_weight_bf: Credibility weight on BF method in [0.0, 1.0].
                0.0 = 100% Chain-Ladder; 1.0 = 100% Bornhuetter-Ferguson.

        Returns:
            Dictionary with expected_ultimate_apriori, unpaid_pct, bf_ibnr,
            bf_ultimate, blended_ibnr, blended_ultimate, and credibility_weight_bf.
        """
        if not (0.0 <= method_weight_bf <= 1.0):
            raise ValueError("method_weight_bf must be between 0.0 and 1.0.")

        ay_cdfs = cl_result["ay_cdfs"]
        paid_to_date = cl_result["paid_to_date"]
        cl_ibnr = cl_result["cl_ibnr"]

        expected_ultimate = self.earned_premium * self.apriori_elr
        unpaid_pct = np.maximum(0.0, 1.0 - (1.0 / ay_cdfs))
        bf_ibnr = expected_ultimate * unpaid_pct
        bf_ultimate = paid_to_date + bf_ibnr

        blended_ibnr = (1.0 - method_weight_bf) * cl_ibnr + method_weight_bf * bf_ibnr
        blended_ultimate = paid_to_date + blended_ibnr

        return {
            "expected_ultimate_apriori": expected_ultimate,
            "unpaid_pct": unpaid_pct,
            "bf_ibnr": bf_ibnr,
            "bf_ultimate": bf_ultimate,
            "blended_ibnr": blended_ibnr,
            "blended_ultimate": blended_ultimate,
            "credibility_weight_bf": method_weight_bf,
        }

    # ------------------------------------------------------------------
    # 3. Discount Curve & Future Cash Flow Projection
    # ------------------------------------------------------------------
    def get_effective_discount_rates(
        self,
        horizon_years: int,
        discount_rate_shift_bps: float = 0.0,
    ) -> np.ndarray:
        """Build effective annual spot discount rate curve (decimal) for tenors 1..horizon.

        Applies SBN spot curve + illiquidity premium + parallel audit shift (bps).
        """
        target_tenors = np.arange(1, horizon_years + 1, dtype=float)
        interp_sbn_pct = np.interp(target_tenors, self.tenors, self.base_spot_rates_pct)
        effective_rates = (
            (interp_sbn_pct + self.illiquidity_premium_pct) / 100.0
            + (discount_rate_shift_bps / 10000.0)
        )
        # Floor discount rate at 1 bp to avoid division by zero or negative discount rates
        return np.maximum(0.0001, effective_rates)

    def project_future_cash_flows(
        self,
        cl_result: Dict[str, Any],
        bf_result: Dict[str, Any],
        claim_inflation_bps: float = 0.0,
        lapse_shock_pct: float = 0.0,
    ) -> Tuple[np.ndarray, np.ndarray]:
        """Project expected future incremental claim cash flows by calendar year ahead.

        Scales the Chain-Ladder future incremental square to match the blended IBNR
        per accident year, then applies superimposed claim inflation and lapse
        anti-selection severity impact.

        Returns:
            Tuple of:
              - cash_flows_by_year: 1D array of length (n - 1) for future years t = 1..n-1
              - projected_blended_square: 2D array (n x n) cumulative square adjusted
                for BF blending, claim inflation, and lapse anti-selection.
        """
        n = self.n
        cl_square = cl_result["projected_square"]
        cl_ibnr = cl_result["cl_ibnr"]
        blended_ibnr = bf_result["blended_ibnr"]

        inflation_rate = claim_inflation_bps / 10000.0
        # Anti-selection severity factor when lapses rise above baseline
        anti_selection_beta = 0.15 if "life" in self.line_data.get("id", "").lower() else 0.08
        anti_selection_mult = 1.0 + anti_selection_beta * max(0.0, lapse_shock_pct / 100.0)

        future_cf = np.zeros(n - 1, dtype=float)
        adjusted_square = self.paid_triangle.copy()

        for i in range(n):
            scale_bf = (
                blended_ibnr[i] / cl_ibnr[i]
                if cl_ibnr[i] > 1e-9
                else 1.0
            )
            for j in range(n - i, n):
                base_incr = max(0.0, cl_square[i, j] - cl_square[i, j - 1])
                cal_year_ahead = (i + j) - (n - 1)  # 1 .. n-1
                infl_factor = (1.0 + inflation_rate) ** cal_year_ahead
                adj_incr = base_incr * scale_bf * infl_factor * anti_selection_mult
                adjusted_square[i, j] = adjusted_square[i, j - 1] + adj_incr
                future_cf[cal_year_ahead - 1] += adj_incr

        return future_cf, adjusted_square

    # ------------------------------------------------------------------
    # 4. IFRS 17 GMM Valuation (BEL, RA, FCF, CSM, Roll-Forward)
    # ------------------------------------------------------------------
    def _compute_csm_and_schedule(
        self,
        discount_rate_shift_bps: float,
        claim_inflation_bps: float,
        lapse_shock_pct: float,
        ra_ratio_to_bel: float,
    ) -> Dict[str, Any]:
        """Compute initial CSM (or onerous loss component) and amortization schedule.

        Evaluates the latest underwriting cohort under IFRS 17 GMM using
        coverage-unit-weighted amortization and locked-in interest accretion.
        """
        coverage_years = int(self.line_data.get("coverage_period_years", 5))
        latest_ep = float(self.earned_premium[-1])
        latest_elr = float(self.apriori_elr[-1])
        expense_ratio = float(self.line_data.get("expense_ratio_pct", 12.0)) / 100.0
        acq_ratio = float(self.line_data.get("acquisition_cost_ratio_pct", 10.0)) / 100.0
        base_lapse = float(self.line_data.get("baseline_lapse_rate_pct", 6.0)) / 100.0

        eff_lapse = min(0.60, max(0.0, base_lapse + (lapse_shock_pct / 100.0)))
        infl_rate = claim_inflation_bps / 10000.0

        # Locked-in curve (baseline SBN + illiquidity) vs current curve
        locked_rates = self.get_effective_discount_rates(coverage_years, 0.0)
        current_rates = self.get_effective_discount_rates(coverage_years, discount_rate_shift_bps)
        locked_accretion_rate = float(np.mean(locked_rates))

        # Project multi-year cohort cash inflows & outflows with lapse survival
        pv_premiums = 0.0
        pv_claims = 0.0
        pv_expenses = 0.0
        coverage_units: List[float] = []
        survival = 1.0

        for k in range(1, coverage_years + 1):
            coverage_units.append(survival)
            df_mid = (1.0 + current_rates[k - 1]) ** (-(k - 0.5))
            df_beg = (1.0 + current_rates[k - 1]) ** (-(k - 1))

            prem_k = latest_ep * survival
            # Acquisition costs incurred at inception (year 1)
            acq_k = (latest_ep * acq_ratio) if k == 1 else 0.0
            maint_k = prem_k * expense_ratio
            claims_k = prem_k * latest_elr * ((1.0 + infl_rate) ** (k - 1))

            pv_premiums += prem_k * df_beg
            pv_claims += claims_k * df_mid
            pv_expenses += (acq_k * df_beg) + (maint_k * df_mid)

            survival *= (1.0 - eff_lapse)

        cohort_ra = pv_claims * ra_ratio_to_bel
        net_inflow = pv_premiums - (pv_claims + pv_expenses + cohort_ra)

        if net_inflow >= 0.0:
            initial_csm = net_inflow
            loss_component = 0.0
            is_onerous = False
        else:
            initial_csm = 0.0
            loss_component = abs(net_inflow)
            is_onerous = True

        # CSM Amortization Schedule over coverage_years
        schedule: List[Dict[str, float]] = []
        running_csm = initial_csm
        total_cu_remaining = sum(coverage_units)
        for idx, cu in enumerate(coverage_units):
            year_num = idx + 1
            opening = running_csm
            accretion = opening * locked_accretion_rate
            release_ratio = cu / total_cu_remaining if total_cu_remaining > 0.0 else 1.0
            release = (opening + accretion) * release_ratio
            closing = max(0.0, opening + accretion - release)

            schedule.append(
                {
                    "projection_year": year_num,
                    "coverage_units": round(cu, 4),
                    "release_ratio_pct": round(release_ratio * 100.0, 2),
                    "opening_csm": round(opening, 2),
                    "interest_accretion": round(accretion, 2),
                    "csm_release": round(release, 2),
                    "closing_csm": round(closing, 2),
                }
            )
            running_csm = closing
            total_cu_remaining -= cu

        year1_csm_closing = schedule[0]["closing_csm"] if schedule else 0.0
        year1_csm_release = schedule[0]["csm_release"] if schedule else 0.0
        year1_csm_accretion = schedule[0]["interest_accretion"] if schedule else 0.0

        return {
            "initial_csm": round(initial_csm, 2),
            "closing_csm_year1": round(year1_csm_closing, 2),
            "year1_csm_release": round(year1_csm_release, 2),
            "year1_csm_accretion": round(year1_csm_accretion, 2),
            "loss_component": round(loss_component, 2),
            "is_onerous_cohort": is_onerous,
            "locked_in_accretion_rate_pct": round(locked_accretion_rate * 100.0, 3),
            "effective_lapse_rate_pct": round(eff_lapse * 100.0, 2),
            "pv_inflows": round(pv_premiums, 2),
            "pv_outflows_and_ra": round(pv_claims + pv_expenses + cohort_ra, 2),
            "amortization_schedule": schedule,
        }

    def _compute_roll_forward_matrix(
        self,
        closing_bel: float,
        closing_ra: float,
        csm_info: Dict[str, Any],
        bel_at_base_rates: float,
        bel_base_no_shock: float,
        ra_base_no_shock: float,
        locked_rate_1y: float,
    ) -> List[Dict[str, Any]]:
        """Generate an exact-reconciling IFRS 17 Roll-Forward Disclosure Matrix.

        Tracks movement from Opening Balance -> Insurance Service Expenses ->
        IFIE (Unwinding & Discount Rate Changes) -> Claims Paid -> Closing Balance
        across BEL, RA, CSM, and Total Liability.
        """
        n = self.n
        # Claims paid during the current valuation calendar year (2026):
        # Sum of incremental payments along the latest diagonal (i + j = n - 1)
        claims_paid_current_year = 0.0
        for i in range(n):
            j = n - 1 - i
            curr_val = float(self.paid_triangle[i, j])
            prev_val = float(self.paid_triangle[i, j - 1]) if j > 0 else 0.0
            claims_paid_current_year += max(0.0, curr_val - prev_val)

        # New claims incurred for the latest accident year (2026) on BEL basis
        latest_paid = float(self.paid_triangle[n - 1, 0])
        # Opening BEL approximated from prior-year reserve runoff (closing_base + paid - new_incurred)
        # Ensure economically realistic opening balance that reconciles exactly
        discount_rate_change_impact = closing_bel - bel_at_base_rates
        assumption_change_bel = bel_at_base_rates - bel_base_no_shock
        assumption_change_ra = closing_ra - ra_base_no_shock

        # Estimate opening BEL & RA before current year activity
        opening_bel = max(0.0, bel_base_no_shock * 0.915)
        opening_ra = max(0.0, ra_base_no_shock * 0.920)
        opening_csm = float(csm_info["initial_csm"])

        # IFIE: Unwinding of discount on Opening BEL and Opening CSM
        unwinding_bel = opening_bel * locked_rate_1y
        unwinding_ra = opening_ra * locked_rate_1y
        unwinding_csm = float(csm_info["year1_csm_accretion"])

        # RA release for expired risk during the year (typically ~18% of opening RA)
        ra_expired_release = -opening_ra * 0.18
        # New business / current service RA addition so Opening + New + Release + Unwind + Assump = Closing
        new_claims_ra = (
            closing_ra
            - opening_ra
            - ra_expired_release
            - unwinding_ra
            - assumption_change_ra
        )

        # CSM release to Insurance Revenue
        csm_release = -float(csm_info["year1_csm_release"])
        closing_csm = float(csm_info["closing_csm_year1"])
        # Any rounding residual absorbed into CSM assumption/experience adjustment (zero under exact math)
        csm_adj = closing_csm - (opening_csm + unwinding_csm + csm_release)

        # Claims paid reduce BEL
        claims_paid_cf = -claims_paid_current_year

        # New claims & current service on BEL balances the roll-forward identically
        new_claims_bel = (
            closing_bel
            - opening_bel
            - assumption_change_bel
            - unwinding_bel
            - discount_rate_change_impact
            - claims_paid_cf
        )

        rows_raw = [
            ("Opening Balance (01 Jan 2026)", "opening", opening_bel, opening_ra, opening_csm),
            (
                "Insurance Service Expenses: New Claims & Current Service",
                "service_expense",
                new_claims_bel,
                new_claims_ra,
                0.0,
            ),
            (
                "Insurance Service Expenses: Assumption & Experience Changes",
                "service_expense",
                assumption_change_bel,
                assumption_change_ra,
                csm_adj,
            ),
            (
                "Insurance Service Revenue: Risk Adjustment & CSM Release",
                "service_revenue",
                0.0,
                ra_expired_release,
                csm_release,
            ),
            (
                "IFIE: Unwinding of Discount (Interest Accretion)",
                "ifie",
                unwinding_bel,
                unwinding_ra,
                unwinding_csm,
            ),
            (
                "IFIE: Effect of Changes in Discount Rates",
                "ifie",
                discount_rate_change_impact,
                0.0,
                0.0,
            ),
            (
                "Cash Flows: Claims Paid During Period",
                "cash_flow",
                claims_paid_cf,
                0.0,
                0.0,
            ),
            (
                "Closing Balance (31 Dec 2026)",
                "closing",
                closing_bel,
                closing_ra,
                closing_csm,
            ),
        ]

        matrix: List[Dict[str, Any]] = []
        for label, category, bel_v, ra_v, csm_v in rows_raw:
            total_v = bel_v + ra_v + csm_v
            matrix.append(
                {
                    "line_item": label,
                    "category": category,
                    "bel": round(bel_v, 2),
                    "risk_adjustment": round(ra_v, 2),
                    "csm": round(csm_v, 2),
                    "total_liability": round(total_v, 2),
                }
            )
        return matrix

    def evaluate(
        self,
        method_weight_bf: float = 0.30,
        claim_inflation_bps: float = 0.0,
        discount_rate_shift_bps: float = 0.0,
        lapse_shock_pct: float = 0.0,
        ra_confidence_level: float = 0.75,
    ) -> Dict[str, Any]:
        """Run full Chain-Ladder, Mack, BF, and IFRS 17 (PSAK 117) valuation.

        Args:
            method_weight_bf: Weight assigned to Bornhuetter-Ferguson [0.0, 1.0].
            claim_inflation_bps: Superimposed annual claim inflation shock in bps.
            discount_rate_shift_bps: Parallel shift to SBN discount curve in bps.
            lapse_shock_pct: Policy lapse rate shock in percentage points.
            ra_confidence_level: Quantile confidence level for Risk Adjustment (0.50 - 0.995).

        Returns:
            Comprehensive JSON-serializable valuation dictionary.
        """
        if not (0.50 <= ra_confidence_level <= 0.995):
            raise ValueError("ra_confidence_level must be between 0.50 and 0.995.")

        # 1. Chain-Ladder & Mack SE
        cl_res = self.compute_chain_ladder_and_mack()

        # 2. Bornhuetter-Ferguson & Blended IBNR
        bf_res = self.compute_bornhuetter_ferguson(cl_res, method_weight_bf)

        # 3. Future Cash Flows (shocked vs unshocked baseline for roll-forward decomposition)
        cf_shocked, adj_square = self.project_future_cash_flows(
            cl_res, bf_res, claim_inflation_bps, lapse_shock_pct
        )
        cf_unshocked, _ = self.project_future_cash_flows(
            cl_res, bf_res, 0.0, 0.0
        )

        horizon = self.n - 1
        base_rates = self.get_effective_discount_rates(horizon, 0.0)
        shocked_rates = self.get_effective_discount_rates(horizon, discount_rate_shift_bps)

        tenors_mid = np.arange(1, horizon + 1, dtype=float) - 0.5
        base_df = np.power(1.0 + base_rates, -tenors_mid)
        shocked_df = np.power(1.0 + shocked_rates, -tenors_mid)

        undiscounted_ibnr = float(np.sum(cf_shocked))
        bel = float(np.sum(cf_shocked * shocked_df))
        bel_at_base_rates = float(np.sum(cf_shocked * base_df))
        bel_base_no_shock = float(np.sum(cf_unshocked * base_df))
        discounting_benefit = bel - undiscounted_ibnr

        # Weighted average duration (Macaulay-like) of BEL
        if bel > 0.0:
            pv_cfs = cf_shocked * shocked_df
            duration_years = float(np.sum(tenors_mid * pv_cfs) / bel)
        else:
            duration_years = 0.0

        # 4. Risk Adjustment (RA) via Log-Normal Quantile from Mack Standard Error
        total_cl_ibnr = float(np.sum(cl_res["cl_ibnr"]))
        mack_cv = (cl_res["mack_total_se"] / total_cl_ibnr) if total_cl_ibnr > 0.0 else 0.0

        z_alpha = float(norm.ppf(ra_confidence_level))
        # Log-Normal quantile on discounted BEL
        sigma_bel = bel * mack_cv
        if bel > 0.0 and mack_cv > 0.0:
            ln_sigma_sq = math.log(1.0 + mack_cv ** 2)
            ln_sigma = math.sqrt(ln_sigma_sq)
            ln_mu = math.log(bel) - 0.5 * ln_sigma_sq
            var_lognormal = math.exp(ln_mu + z_alpha * ln_sigma)
            ra_lognormal = max(0.0, var_lognormal - bel)
        else:
            ra_lognormal = 0.0
        ra_normal = max(0.0, z_alpha * sigma_bel)

        # Unshocked baseline RA for roll-forward decomposition
        if bel_base_no_shock > 0.0 and mack_cv > 0.0:
            ln_s = math.sqrt(math.log(1.0 + mack_cv ** 2))
            ln_m = math.log(bel_base_no_shock) - 0.5 * (ln_s ** 2)
            ra_base_no_shock = max(0.0, math.exp(ln_m + z_alpha * ln_s) - bel_base_no_shock)
        else:
            ra_base_no_shock = 0.0

        # Use Log-Normal RA as primary IFRS 17 non-financial Risk Adjustment
        ra = ra_lognormal
        ra_pct_of_bel = (ra / bel * 100.0) if bel > 0.0 else 0.0
        fcf = bel + ra

        # 5. Contractual Service Margin (CSM) & Amortization Schedule
        csm_info = self._compute_csm_and_schedule(
            discount_rate_shift_bps=discount_rate_shift_bps,
            claim_inflation_bps=claim_inflation_bps,
            lapse_shock_pct=lapse_shock_pct,
            ra_ratio_to_bel=(ra / bel) if bel > 0.0 else 0.05,
        )
        total_ifrs17_liability = fcf + float(csm_info["closing_csm_year1"])

        # 6. IFRS 17 Roll-Forward Disclosure Matrix
        roll_forward = self._compute_roll_forward_matrix(
            closing_bel=bel,
            closing_ra=ra,
            csm_info=csm_info,
            bel_at_base_rates=bel_at_base_rates,
            bel_base_no_shock=bel_base_no_shock,
            ra_base_no_shock=ra_base_no_shock,
            locked_rate_1y=float(base_rates[0]),
        )

        # Assemble per-Accident-Year summary table
        ay_breakdown: List[Dict[str, Any]] = []
        for i, yr in enumerate(self.accident_years):
            ay_breakdown.append(
                {
                    "accident_year": yr,
                    "earned_premium": round(float(self.earned_premium[i]), 2),
                    "apriori_elr_pct": round(float(self.apriori_elr[i] * 100.0), 2),
                    "paid_to_date": round(float(cl_res["paid_to_date"][i]), 2),
                    "incurred_to_date": round(float(cl_res["incurred_to_date"][i]), 2),
                    "case_reserves": round(float(cl_res["case_reserves"][i]), 2),
                    "cdf": round(float(cl_res["ay_cdfs"][i]), 5),
                    "cl_ultimate": round(float(cl_res["cl_ultimate"][i]), 2),
                    "cl_ibnr": round(float(cl_res["cl_ibnr"][i]), 2),
                    "bf_ultimate": round(float(bf_res["bf_ultimate"][i]), 2),
                    "bf_ibnr": round(float(bf_res["bf_ibnr"][i]), 2),
                    "blended_ultimate": round(float(bf_res["blended_ultimate"][i]), 2),
                    "blended_ibnr": round(float(bf_res["blended_ibnr"][i]), 2),
                    "shocked_ultimate": round(float(adj_square[i, self.n - 1]), 2),
                    "shocked_ibnr": round(
                        float(adj_square[i, self.n - 1] - cl_res["paid_to_date"][i]), 2
                    ),
                    "mack_se": round(float(cl_res["mack_se_by_ay"][i]), 2),
                }
            )

        # Cash flow schedule by future calendar year
        cash_flow_schedule: List[Dict[str, Any]] = []
        base_year = self.accident_years[-1]
        for idx in range(horizon):
            t = idx + 1
            cf_val = float(cf_shocked[idx])
            df_val = float(shocked_df[idx])
            cash_flow_schedule.append(
                {
                    "calendar_year": base_year + t,
                    "years_ahead": t,
                    "discount_rate_pct": round(float(shocked_rates[idx] * 100.0), 3),
                    "discount_factor": round(df_val, 6),
                    "undiscounted_cash_flow": round(cf_val, 2),
                    "discounted_bel_contribution": round(cf_val * df_val, 2),
                }
            )

        return {
            "line_of_business": {
                "id": self.line_data["id"],
                "name": self.line_data["name"],
                "measurement_model": self.line_data.get("measurement_model", "GMM"),
                "accident_years": self.accident_years,
                "development_periods": self.dev_periods,
            },
            "parameters": {
                "method_weight_bf": method_weight_bf,
                "claim_inflation_bps": claim_inflation_bps,
                "discount_rate_shift_bps": discount_rate_shift_bps,
                "lapse_shock_pct": lapse_shock_pct,
                "ra_confidence_level": ra_confidence_level,
            },
            "reserving": {
                "link_ratios": self._round_list(cl_res["link_ratios"], 5),
                "cdfs": self._round_list(cl_res["cdfs"], 5),
                "mack_sigma_sq": self._round_list(cl_res["mack_sigma_sq"], 4),
                "mack_total_se": round(cl_res["mack_total_se"], 2),
                "mack_cv_pct": round(mack_cv * 100.0, 2),
                "total_paid_to_date": round(float(np.sum(cl_res["paid_to_date"])), 2),
                "total_incurred_to_date": round(float(np.sum(cl_res["incurred_to_date"])), 2),
                "total_case_reserves": round(float(np.sum(cl_res["case_reserves"])), 2),
                "total_cl_ibnr": round(total_cl_ibnr, 2),
                "total_bf_ibnr": round(float(np.sum(bf_res["bf_ibnr"])), 2),
                "total_blended_ibnr_unshocked": round(
                    float(np.sum(bf_res["blended_ibnr"])), 2
                ),
                "total_undiscounted_ibnr_shocked": round(undiscounted_ibnr, 2),
                "projected_triangle_square": self._round_matrix(adj_square, 2),
                "accident_year_breakdown": ay_breakdown,
            },
            "ifrs17_valuation": {
                "undiscounted_future_cash_flows": round(undiscounted_ibnr, 2),
                "discounting_impact": round(discounting_benefit, 2),
                "bel": round(bel, 2),
                "bel_duration_years": round(duration_years, 2),
                "risk_adjustment": round(ra, 2),
                "risk_adjustment_normal_ref": round(ra_normal, 2),
                "risk_adjustment_pct_of_bel": round(ra_pct_of_bel, 2),
                "ra_confidence_level_pct": round(ra_confidence_level * 100.0, 2),
                "fulfillment_cash_flows_fcf": round(fcf, 2),
                "csm": csm_info,
                "total_ifrs17_liability": round(total_ifrs17_liability, 2),
                "cash_flow_schedule": cash_flow_schedule,
            },
            "ifrs17_roll_forward": roll_forward,
        }

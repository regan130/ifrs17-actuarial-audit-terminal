/* ==========================================================================
   IFRS 17 (PSAK 117) Actuarial Valuation & OJK POJK 71/2016 Compliance Engine
   100% Client-Side Pure JavaScript Port (window.ActuarialEngine)
   ========================================================================== */

(function (global) {
  "use strict";

  // --------------------------------------------------------------------------
  // 1. Embedded Actuarial Dataset (from app/data/sample_triangles.json)
  // --------------------------------------------------------------------------
  const SAMPLE_DATA = {
    metadata: {
      currency: "IDR Millions",
      valuation_date: "2026-12-31",
      accounting_standard: "IFRS 17 / PSAK 117",
      regulatory_framework: "OJK POJK 71/POJK.05/2016",
      description:
        "Realistic Indonesian insurance loss development triangles, SBN spot yield curve, and OJK RBC balance sheet baseline.",
    },
    sbn_yield_curve: {
      description:
        "Indonesia Government Bond (SBN) Spot Yield Curve (% p.a.) across tenors 1Y to 10Y",
      tenors_years: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
      spot_rates_pct: [6.15, 6.28, 6.4, 6.52, 6.65, 6.76, 6.85, 6.93, 7.0, 7.05],
      illiquidity_premium_pct: 0.35,
    },
    ojk_balance_sheet_baseline: {
      currency: "IDR Millions",
      admitted_assets_kyd: 450000.0,
      non_technical_liabilities: 55000.0,
      other_technical_liabilities: 115000.0,
      paid_in_capital_equity: 165000.0,
      ojk_min_rbc_pct: 120.0,
      ojk_internal_target_rbc_pct: 150.0,
      mmbr_components: {
        credit_risk: 14500.0,
        liquidity_risk: 6200.0,
        market_risk: 18800.0,
        insurance_risk_base: 15000.0,
        insurance_risk_reserve_factor: 0.12,
        operational_risk: 6500.0,
      },
    },
    lines_of_business: {
      general_motor_property: {
        id: "general_motor_property",
        name: "General Insurance - Motor & Property",
        short_name: "Motor & Property (GI)",
        measurement_model: "GMM / PAA-Eligible LIC Valuation",
        coverage_period_years: 5,
        expense_ratio_pct: 14.5,
        acquisition_cost_ratio_pct: 12.0,
        baseline_lapse_rate_pct: 6.0,
        accident_years: [2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026],
        development_periods: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
        earned_premium: [
          85000.0, 92500.0, 101000.0, 98000.0, 106500.0, 116000.0, 125500.0,
          136000.0, 146500.0, 158000.0,
        ],
        apriori_elr: [0.59, 0.6, 0.61, 0.56, 0.62, 0.63, 0.61, 0.62, 0.63, 0.64],
        cumulative_paid: [
          [21150.0, 36280.0, 43420.0, 46850.0, 48620.0, 49510.0, 49940.0, 50180.0, 50310.0, 50365.0],
          [23310.0, 39920.0, 47690.0, 51480.0, 53410.0, 54390.0, 54880.0, 55140.0, 55275.0, null],
          [26040.0, 44410.0, 53180.0, 57420.0, 59580.0, 60690.0, 61240.0, 61530.0, null, null],
          [23190.0, 39480.0, 47390.0, 51120.0, 53050.0, 54020.0, 54510.0, null, null, null],
          [27820.0, 47560.0, 56980.0, 61640.0, 63980.0, 65190.0, null, null, null, null],
          [30980.0, 52940.0, 63410.0, 68490.0, 71120.0, null, null, null, null, null],
          [32460.0, 55520.0, 66590.0, 71980.0, null, null, null, null, null, null],
          [35840.0, 61380.0, 73620.0, null, null, null, null, null, null, null],
          [39120.0, 66950.0, null, null, null, null, null, null, null, null],
          [42950.0, null, null, null, null, null, null, null, null, null],
        ],
        cumulative_incurred: [
          [34250.0, 44310.0, 47840.0, 49320.0, 49960.0, 50210.0, 50310.0, 50345.0, 50360.0, 50365.0],
          [37720.0, 48750.0, 52610.0, 54220.0, 54910.0, 55180.0, 55290.0, 55330.0, 55350.0, null],
          [42150.0, 54390.0, 58720.0, 60480.0, 61240.0, 61550.0, 61680.0, 61730.0, null, null],
          [37480.0, 48320.0, 52190.0, 53790.0, 54480.0, 54760.0, 54880.0, null, null, null],
          [45120.0, 58210.0, 62890.0, 64810.0, 65640.0, 65980.0, null, null, null, null],
          [50240.0, 64780.0, 69950.0, 72090.0, 73020.0, null, null, null, null, null],
          [52680.0, 67940.0, 73420.0, 75680.0, null, null, null, null, null, null],
          [58190.0, 75120.0, 81180.0, null, null, null, null, null, null, null],
          [63450.0, 81920.0, null, null, null, null, null, null, null, null],
          [69840.0, null, null, null, null, null, null, null, null, null],
        ],
      },
      life_health_group: {
        id: "life_health_group",
        name: "Life & Health - Group Protection",
        short_name: "Group Protection (L&H)",
        measurement_model: "GMM (General Measurement Model)",
        coverage_period_years: 6,
        expense_ratio_pct: 11.0,
        acquisition_cost_ratio_pct: 9.5,
        baseline_lapse_rate_pct: 8.5,
        accident_years: [2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026],
        development_periods: [1, 2, 3, 4, 5, 6, 7, 8],
        earned_premium: [
          62000.0, 66500.0, 74000.0, 81500.0, 89000.0, 97500.0, 106000.0, 115500.0,
        ],
        apriori_elr: [0.65, 0.68, 0.73, 0.69, 0.67, 0.68, 0.69, 0.7],
        cumulative_paid: [
          [23420.0, 33890.0, 37910.0, 39440.0, 39970.0, 40210.0, 40310.0, 40350.0],
          [26180.0, 38020.0, 42510.0, 44240.0, 44830.0, 45100.0, 45210.0, null],
          [31450.0, 45690.0, 51120.0, 53180.0, 53910.0, 54240.0, null, null],
          [32640.0, 47350.0, 52980.0, 55140.0, 55890.0, null, null, null],
          [34580.0, 50120.0, 56080.0, 58390.0, null, null, null, null],
          [38460.0, 55790.0, 62450.0, null, null, null, null, null],
          [42510.0, 61680.0, null, null, null, null, null, null],
          [46980.0, null, null, null, null, null, null, null],
        ],
        cumulative_incurred: [
          [31480.0, 37940.0, 39550.0, 40080.0, 40260.0, 40325.0, 40345.0, 40350.0],
          [35210.0, 42540.0, 44360.0, 44960.0, 45160.0, 45230.0, 45255.0, null],
          [42340.0, 51150.0, 53340.0, 54060.0, 54290.0, 54380.0, null, null],
          [43910.0, 53020.0, 55290.0, 56040.0, 56280.0, null, null, null],
          [46520.0, 56180.0, 58590.0, 59380.0, null, null, null, null],
          [51740.0, 62490.0, 65180.0, null, null, null, null, null],
          [57190.0, 69120.0, null, null, null, null, null, null],
          [63250.0, null, null, null, null, null, null, null],
        ],
      },
    },
  };

  // --------------------------------------------------------------------------
  // 2. Mathematical & Formatting Helpers
  // --------------------------------------------------------------------------
  function roundVal(val, decimals) {
    const d = decimals === undefined ? 2 : decimals;
    const factor = Math.pow(10, d);
    const rounded = Math.round((val + Number.EPSILON * (val >= 0 ? 1 : -1)) * factor) / factor;
    return rounded === 0 ? 0 : rounded;
  }

  function roundList(arr, decimals) {
    return arr.map((v) => roundVal(v, decimals));
  }

  function roundMatrix(mat, decimals) {
    return mat.map((row) => row.map((v) => roundVal(v, decimals)));
  }

  function sumArray(arr) {
    let s = 0.0;
    for (let i = 0; i < arr.length; i++) s += arr[i];
    return s;
  }

  function fmtComma(val, decimals) {
    const d = decimals === undefined ? 2 : decimals;
    return Number(val).toLocaleString("en-US", {
      minimumFractionDigits: d,
      maximumFractionDigits: d,
    });
  }

  function fmtSignedComma(val, decimals) {
    const d = decimals === undefined ? 2 : decimals;
    const n = Number(val);
    const sign = n >= 0 ? "+" : "";
    return sign + fmtComma(n, d);
  }

  /**
   * Inverse Standard Normal CDF (scipy.stats.norm.ppf equivalent).
   * Peter J. Acklam's rational approximation (relative error < 1.15e-9).
   */
  function normPpf(p) {
    if (p <= 0 || p >= 1) {
      throw new RangeError("Probability p must be strictly between 0 and 1.");
    }
    if (p === 0.5) return 0.0;

    const a = [
      -3.969683028665376e1,
      2.209460984245205e2,
      -2.759285104469687e2,
      1.38357751867269e2,
      -3.066479806614716e1,
      2.506628277459239,
    ];
    const b = [
      -5.447609879822406e1,
      1.615858368580409e2,
      -1.556989798598866e2,
      6.680131188771972e1,
      -1.328068155288572e1,
    ];
    const c = [
      -7.784894002430293e-3,
      -3.223964580411365e-1,
      -2.400758277161838,
      -2.549732539343734,
      4.374664141464968,
      2.938163982698783,
    ];
    const d = [
      7.784695709041462e-3,
      3.224671290700398e-1,
      2.445134137142996,
      3.754408661907416,
    ];

    const pLow = 0.02425;
    const pHigh = 1.0 - pLow;
    let q, r;

    if (p < pLow) {
      q = Math.sqrt(-2.0 * Math.log(p));
      return (
        (((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
        ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1.0)
      );
    } else if (p <= pHigh) {
      q = p - 0.5;
      r = q * q;
      return (
        ((((((a[0] * r + a[1]) * r + a[2]) * r + a[3]) * r + a[4]) * r + a[5]) * q) /
        (((((b[0] * r + b[1]) * r + b[2]) * r + b[3]) * r + b[4]) * r + 1.0)
      );
    } else {
      q = Math.sqrt(-2.0 * Math.log(1.0 - p));
      return (
        -(((((c[0] * q + c[1]) * q + c[2]) * q + c[3]) * q + c[4]) * q + c[5]) /
        ((((d[0] * q + d[1]) * q + d[2]) * q + d[3]) * q + 1.0)
      );
    }
  }

  /**
   * 1D Linear interpolation with endpoint clamping (numpy.interp equivalent).
   */
  function linearInterp(xArr, xp, fp) {
    const m = xp.length;
    return xArr.map((x) => {
      if (x <= xp[0]) return fp[0];
      if (x >= xp[m - 1]) return fp[m - 1];
      for (let i = 0; i < m - 1; i++) {
        if (x >= xp[i] && x <= xp[i + 1]) {
          const t = (x - xp[i]) / (xp[i + 1] - xp[i]);
          return fp[i] + t * (fp[i + 1] - fp[i]);
        }
      }
      return fp[m - 1];
    });
  }

  function cloneMatrix(rawMatrix) {
    return rawMatrix.map((row) =>
      row.map((val) => (val === null || val === undefined ? NaN : Number(val)))
    );
  }

  // --------------------------------------------------------------------------
  // 3. IFRS 17 Actuarial Engine (Port of app/actuarial_engine.py)
  // --------------------------------------------------------------------------
  class IFRS17ActuarialEngine {
    constructor(lineData, sbnYieldCurve) {
      this.lineData = lineData;
      this.sbnYieldCurve = sbnYieldCurve;

      this.accidentYears = lineData.accident_years.map((y) => parseInt(y, 10));
      this.devPeriods = lineData.development_periods.map((d) => parseInt(d, 10));
      this.n = this.accidentYears.length;

      this.earnedPremium = lineData.earned_premium.map(Number);
      this.aprioriElr = lineData.apriori_elr.map(Number);
      this.paidTriangle = cloneMatrix(lineData.cumulative_paid);
      this.incurredTriangle = cloneMatrix(lineData.cumulative_incurred);

      this.tenors = sbnYieldCurve.tenors_years.map(Number);
      this.baseSpotRatesPct = sbnYieldCurve.spot_rates_pct.map(Number);
      this.illiquidityPremiumPct = Number(
        sbnYieldCurve.illiquidity_premium_pct !== undefined
          ? sbnYieldCurve.illiquidity_premium_pct
          : 0.35
      );
    }

    // 1. Chain-Ladder & Mack's (1993) Standard Error
    computeChainLadderAndMack() {
      const n = this.n;
      const tri = this.paidTriangle;

      // Volume-weighted age-to-age link ratios f_j for j = 0 .. n-2
      const linkRatios = new Array(n - 1).fill(1.0);
      const colSums = new Array(n - 1).fill(0.0);
      for (let j = 0; j < n - 1; j++) {
        const validRows = n - 1 - j;
        let denom = 0.0;
        let numer = 0.0;
        for (let i = 0; i < validRows; i++) {
          denom += tri[i][j];
          numer += tri[i][j + 1];
        }
        colSums[j] = denom;
        linkRatios[j] = denom > 0.0 ? numer / denom : 1.0;
      }

      // Cumulative Development Factors (CDF) from column j to ultimate
      const cdfs = new Array(n).fill(1.0);
      for (let j = n - 2; j >= 0; j--) {
        cdfs[j] = cdfs[j + 1] * linkRatios[j];
      }

      // Project full cumulative square
      const projected = tri.map((row) => row.slice());
      for (let i = 0; i < n; i++) {
        for (let j = n - i; j < n; j++) {
          projected[i][j] = projected[i][j - 1] * linkRatios[j - 1];
        }
      }

      // Latest diagonals & reserves per Accident Year
      const paidToDate = new Array(n);
      const incurredToDate = new Array(n);
      const caseReserves = new Array(n);
      const ayCdfs = new Array(n);
      const clUltimate = new Array(n);
      const clIbnr = new Array(n);
      const pureIbnr = new Array(n);

      for (let i = 0; i < n; i++) {
        const diagCol = n - 1 - i;
        paidToDate[i] = tri[i][diagCol];
        incurredToDate[i] = this.incurredTriangle[i][diagCol];
        caseReserves[i] = Math.max(0.0, incurredToDate[i] - paidToDate[i]);
        ayCdfs[i] = cdfs[diagCol];
        clUltimate[i] = projected[i][n - 1];
        clIbnr[i] = Math.max(0.0, clUltimate[i] - paidToDate[i]);
        pureIbnr[i] = Math.max(0.0, clIbnr[i] - caseReserves[i]);
      }

      // Mack (1993) variance parameters sigma_j^2 for j = 0 .. n-2
      const sigmaSq = new Array(n - 1).fill(0.0);
      for (let j = 0; j < n - 2; j++) {
        const validRows = n - 1 - j;
        const dof = validRows - 1;
        if (dof > 0) {
          let sumSq = 0.0;
          for (let i = 0; i < validRows; i++) {
            const c_ij = tri[i][j];
            const c_ij1 = tri[i][j + 1];
            const indiv = c_ij1 / (c_ij > 0.0 ? c_ij : 1.0);
            const diff = indiv - linkRatios[j];
            sumSq += c_ij * diff * diff;
          }
          sigmaSq[j] = sumSq / dof;
        }
      }

      // Mack's tail variance extrapolation for j = n - 2
      if (n >= 4) {
        const sPrev1 = sigmaSq[n - 3];
        const sPrev2 = sigmaSq[n - 4];
        const extrap = sPrev2 > 0.0 ? (sPrev1 * sPrev1) / sPrev2 : 0.0;
        sigmaSq[n - 2] = Math.min(extrap, Math.min(sPrev1, sPrev2));
      } else if (n === 3) {
        sigmaSq[n - 2] = sigmaSq[0] * 0.5;
      }

      // Mack MSE per accident year i = 0 .. n-1
      const mseByAy = new Array(n).fill(0.0);
      for (let i = 1; i < n; i++) {
        const startK = n - 1 - i;
        let termSum = 0.0;
        for (let k = startK; k < n - 1; k++) {
          if (projected[i][k] > 0.0 && colSums[k] > 0.0 && linkRatios[k] > 0.0) {
            termSum +=
              (sigmaSq[k] / (linkRatios[k] * linkRatios[k])) *
              (1.0 / projected[i][k] + 1.0 / colSums[k]);
          }
        }
        mseByAy[i] = clUltimate[i] * clUltimate[i] * termSum;
      }

      const seByAy = mseByAy.map((m) => Math.sqrt(Math.max(0.0, m)));

      // Overall Mack MSE including cross-accident-year parameter error covariance
      let totalMse = 0.0;
      for (let i = 1; i < n; i++) {
        const startK = n - 1 - i;
        let paramSum = 0.0;
        for (let k = startK; k < n - 1; k++) {
          if (colSums[k] > 0.0 && linkRatios[k] > 0.0) {
            paramSum += sigmaSq[k] / (linkRatios[k] * linkRatios[k]) / colSums[k];
          }
        }
        let subsequentUlt = 0.0;
        for (let m = i + 1; m < n; m++) subsequentUlt += clUltimate[m];
        totalMse += mseByAy[i] + 2.0 * clUltimate[i] * subsequentUlt * paramSum;
      }

      const totalSe = Math.sqrt(Math.max(0.0, totalMse));

      return {
        link_ratios: linkRatios,
        cdfs: cdfs,
        ay_cdfs: ayCdfs,
        projected_square: projected,
        paid_to_date: paidToDate,
        incurred_to_date: incurredToDate,
        case_reserves: caseReserves,
        cl_ultimate: clUltimate,
        cl_ibnr: clIbnr,
        pure_ibnr: pureIbnr,
        mack_sigma_sq: sigmaSq,
        mack_se_by_ay: seByAy,
        mack_total_se: totalSe,
      };
    }

    // 2. Bornhuetter-Ferguson & Credibility Blending
    computeBornhuetterFerguson(clResult, methodWeightBf) {
      if (methodWeightBf < 0.0 || methodWeightBf > 1.0) {
        throw new Error("method_weight_bf must be between 0.0 and 1.0.");
      }
      const n = this.n;
      const expectedUltimate = new Array(n);
      const unpaidPct = new Array(n);
      const bfIbnr = new Array(n);
      const bfUltimate = new Array(n);
      const blendedIbnr = new Array(n);
      const blendedUltimate = new Array(n);

      for (let i = 0; i < n; i++) {
        expectedUltimate[i] = this.earnedPremium[i] * this.aprioriElr[i];
        unpaidPct[i] = Math.max(0.0, 1.0 - 1.0 / clResult.ay_cdfs[i]);
        bfIbnr[i] = expectedUltimate[i] * unpaidPct[i];
        bfUltimate[i] = clResult.paid_to_date[i] + bfIbnr[i];
        blendedIbnr[i] =
          (1.0 - methodWeightBf) * clResult.cl_ibnr[i] + methodWeightBf * bfIbnr[i];
        blendedUltimate[i] = clResult.paid_to_date[i] + blendedIbnr[i];
      }

      return {
        expected_ultimate_apriori: expectedUltimate,
        unpaid_pct: unpaidPct,
        bf_ibnr: bfIbnr,
        bf_ultimate: bfUltimate,
        blended_ibnr: blendedIbnr,
        blended_ultimate: blendedUltimate,
        credibility_weight_bf: methodWeightBf,
      };
    }

    // 3. Discount Curve & Future Cash Flow Projection
    getEffectiveDiscountRates(horizonYears, discountRateShiftBps) {
      const shift = discountRateShiftBps || 0.0;
      const targetTenors = [];
      for (let t = 1; t <= horizonYears; t++) targetTenors.push(t);
      const interpSbnPct = linearInterp(targetTenors, this.tenors, this.baseSpotRatesPct);
      return interpSbnPct.map((ratePct) => {
        const eff = (ratePct + this.illiquidityPremiumPct) / 100.0 + shift / 10000.0;
        return Math.max(0.0001, eff);
      });
    }

    projectFutureCashFlows(clResult, bfResult, claimInflationBps, lapseShockPct) {
      const n = this.n;
      const clSquare = clResult.projected_square;
      const clIbnr = clResult.cl_ibnr;
      const blendedIbnr = bfResult.blended_ibnr;

      const inflationRate = (claimInflationBps || 0.0) / 10000.0;
      const lineId = String(this.lineData.id || "").toLowerCase();
      const antiSelectionBeta = lineId.includes("life") ? 0.15 : 0.08;
      const antiSelectionMult =
        1.0 + antiSelectionBeta * Math.max(0.0, (lapseShockPct || 0.0) / 100.0);

      const futureCf = new Array(n - 1).fill(0.0);
      const adjustedSquare = this.paidTriangle.map((row) => row.slice());

      for (let i = 0; i < n; i++) {
        const scaleBf = clIbnr[i] > 1e-9 ? blendedIbnr[i] / clIbnr[i] : 1.0;
        for (let j = n - i; j < n; j++) {
          const baseIncr = Math.max(0.0, clSquare[i][j] - clSquare[i][j - 1]);
          const calYearAhead = i + j - (n - 1); // 1 .. n-1
          const inflFactor = Math.pow(1.0 + inflationRate, calYearAhead);
          const adjIncr = baseIncr * scaleBf * inflFactor * antiSelectionMult;
          adjustedSquare[i][j] = adjustedSquare[i][j - 1] + adjIncr;
          futureCf[calYearAhead - 1] += adjIncr;
        }
      }

      return { futureCf, adjustedSquare };
    }

    // 4. CSM & Amortization Schedule
    computeCsmAndSchedule(
      discountRateShiftBps,
      claimInflationBps,
      lapseShockPct,
      raRatioToBel
    ) {
      const coverageYears = parseInt(this.lineData.coverage_period_years || 5, 10);
      const latestEp = this.earnedPremium[this.n - 1];
      const latestElr = this.aprioriElr[this.n - 1];
      const expenseRatio = Number(this.lineData.expense_ratio_pct || 12.0) / 100.0;
      const acqRatio = Number(this.lineData.acquisition_cost_ratio_pct || 10.0) / 100.0;
      const baseLapse = Number(this.lineData.baseline_lapse_rate_pct || 6.0) / 100.0;

      const effLapse = Math.min(0.6, Math.max(0.0, baseLapse + lapseShockPct / 100.0));
      const inflRate = claimInflationBps / 10000.0;

      const lockedRates = this.getEffectiveDiscountRates(coverageYears, 0.0);
      const currentRates = this.getEffectiveDiscountRates(
        coverageYears,
        discountRateShiftBps
      );
      const lockedAccretionRate = sumArray(lockedRates) / lockedRates.length;

      let pvPremiums = 0.0;
      let pvClaims = 0.0;
      let pvExpenses = 0.0;
      const coverageUnits = [];
      let survival = 1.0;

      for (let k = 1; k <= coverageYears; k++) {
        coverageUnits.push(survival);
        const dfMid = Math.pow(1.0 + currentRates[k - 1], -(k - 0.5));
        const dfBeg = Math.pow(1.0 + currentRates[k - 1], -(k - 1));

        const premK = latestEp * survival;
        const acqK = k === 1 ? latestEp * acqRatio : 0.0;
        const maintK = premK * expenseRatio;
        const claimsK = premK * latestElr * Math.pow(1.0 + inflRate, k - 1);

        pvPremiums += premK * dfBeg;
        pvClaims += claimsK * dfMid;
        pvExpenses += acqK * dfBeg + maintK * dfMid;

        survival *= 1.0 - effLapse;
      }

      const cohortRa = pvClaims * raRatioToBel;
      const netInflow = pvPremiums - (pvClaims + pvExpenses + cohortRa);

      let initialCsm = 0.0;
      let lossComponent = 0.0;
      let isOnerous = false;
      if (netInflow >= 0.0) {
        initialCsm = netInflow;
      } else {
        lossComponent = Math.abs(netInflow);
        isOnerous = true;
      }

      const schedule = [];
      let runningCsm = initialCsm;
      let totalCuRemaining = sumArray(coverageUnits);

      for (let idx = 0; idx < coverageUnits.length; idx++) {
        const cu = coverageUnits[idx];
        const yearNum = idx + 1;
        const opening = runningCsm;
        const accretion = opening * lockedAccretionRate;
        const releaseRatio = totalCuRemaining > 0.0 ? cu / totalCuRemaining : 1.0;
        const release = (opening + accretion) * releaseRatio;
        const closing = Math.max(0.0, opening + accretion - release);

        schedule.push({
          projection_year: yearNum,
          coverage_units: roundVal(cu, 4),
          release_ratio_pct: roundVal(releaseRatio * 100.0, 2),
          opening_csm: roundVal(opening, 2),
          interest_accretion: roundVal(accretion, 2),
          csm_release: roundVal(release, 2),
          closing_csm: roundVal(closing, 2),
        });
        runningCsm = closing;
        totalCuRemaining -= cu;
      }

      const year1CsmClosing = schedule.length > 0 ? schedule[0].closing_csm : 0.0;
      const year1CsmRelease = schedule.length > 0 ? schedule[0].csm_release : 0.0;
      const year1CsmAccretion =
        schedule.length > 0 ? schedule[0].interest_accretion : 0.0;

      return {
        initial_csm: roundVal(initialCsm, 2),
        closing_csm_year1: roundVal(year1CsmClosing, 2),
        year1_csm_release: roundVal(year1CsmRelease, 2),
        year1_csm_accretion: roundVal(year1CsmAccretion, 2),
        loss_component: roundVal(lossComponent, 2),
        is_onerous_cohort: isOnerous,
        locked_in_accretion_rate_pct: roundVal(lockedAccretionRate * 100.0, 3),
        effective_lapse_rate_pct: roundVal(effLapse * 100.0, 2),
        pv_inflows: roundVal(pvPremiums, 2),
        pv_outflows_and_ra: roundVal(pvClaims + pvExpenses + cohortRa, 2),
        amortization_schedule: schedule,
      };
    }

    // 5. IFRS 17 Roll-Forward Matrix
    computeRollForwardMatrix(
      closingBel,
      closingRa,
      csmInfo,
      belAtBaseRates,
      belBaseNoShock,
      raBaseNoShock,
      lockedRate1y
    ) {
      const n = this.n;
      let claimsPaidCurrentYear = 0.0;
      for (let i = 0; i < n; i++) {
        const j = n - 1 - i;
        const currVal = this.paidTriangle[i][j];
        const prevVal = j > 0 ? this.paidTriangle[i][j - 1] : 0.0;
        claimsPaidCurrentYear += Math.max(0.0, currVal - prevVal);
      }

      const discountRateChangeImpact = closingBel - belAtBaseRates;
      const assumptionChangeBel = belAtBaseRates - belBaseNoShock;
      const assumptionChangeRa = closingRa - raBaseNoShock;

      const openingBel = Math.max(0.0, belBaseNoShock * 0.915);
      const openingRa = Math.max(0.0, raBaseNoShock * 0.92);
      const openingCsm = Number(csmInfo.initial_csm);

      const unwindingBel = openingBel * lockedRate1y;
      const unwindingRa = openingRa * lockedRate1y;
      const unwindingCsm = Number(csmInfo.year1_csm_accretion);

      const raExpiredRelease = -openingRa * 0.18;
      const newClaimsRa =
        closingRa - openingRa - raExpiredRelease - unwindingRa - assumptionChangeRa;

      const csmRelease = -Number(csmInfo.year1_csm_release);
      const closingCsm = Number(csmInfo.closing_csm_year1);
      const csmAdj = closingCsm - (openingCsm + unwindingCsm + csmRelease);

      const claimsPaidCf = -claimsPaidCurrentYear;
      const newClaimsBel =
        closingBel -
        openingBel -
        assumptionChangeBel -
        unwindingBel -
        discountRateChangeImpact -
        claimsPaidCf;

      const rowsRaw = [
        ["Opening Balance (01 Jan 2026)", "opening", openingBel, openingRa, openingCsm],
        [
          "Insurance Service Expenses: New Claims & Current Service",
          "service_expense",
          newClaimsBel,
          newClaimsRa,
          0.0,
        ],
        [
          "Insurance Service Expenses: Assumption & Experience Changes",
          "service_expense",
          assumptionChangeBel,
          assumptionChangeRa,
          csmAdj,
        ],
        [
          "Insurance Service Revenue: Risk Adjustment & CSM Release",
          "service_revenue",
          0.0,
          raExpiredRelease,
          csmRelease,
        ],
        [
          "IFIE: Unwinding of Discount (Interest Accretion)",
          "ifie",
          unwindingBel,
          unwindingRa,
          unwindingCsm,
        ],
        [
          "IFIE: Effect of Changes in Discount Rates",
          "ifie",
          discountRateChangeImpact,
          0.0,
          0.0,
        ],
        ["Cash Flows: Claims Paid During Period", "cash_flow", claimsPaidCf, 0.0, 0.0],
        ["Closing Balance (31 Dec 2026)", "closing", closingBel, closingRa, closingCsm],
      ];

      return rowsRaw.map(([label, category, belV, raV, csmV]) => {
        const totalV = belV + raV + csmV;
        return {
          line_item: label,
          category: category,
          bel: roundVal(belV, 2),
          risk_adjustment: roundVal(raV, 2),
          csm: roundVal(csmV, 2),
          total_liability: roundVal(totalV, 2),
        };
      });
    }

    // 6. Full Evaluation
    evaluate(
      methodWeightBf,
      claimInflationBps,
      discountRateShiftBps,
      lapseShockPct,
      raConfidenceLevel
    ) {
      const bfW = methodWeightBf === undefined ? 0.3 : Number(methodWeightBf);
      const inflBps = claimInflationBps === undefined ? 0.0 : Number(claimInflationBps);
      const discBps =
        discountRateShiftBps === undefined ? 0.0 : Number(discountRateShiftBps);
      const lapsePct = lapseShockPct === undefined ? 0.0 : Number(lapseShockPct);
      const raConf =
        raConfidenceLevel === undefined ? 0.75 : Number(raConfidenceLevel);

      if (raConf < 0.5 || raConf > 0.995) {
        throw new Error("ra_confidence_level must be between 0.50 and 0.995.");
      }

      const clRes = this.computeChainLadderAndMack();
      const bfRes = this.computeBornhuetterFerguson(clRes, bfW);

      const { futureCf: cfShocked, adjustedSquare: adjSquare } =
        this.projectFutureCashFlows(clRes, bfRes, inflBps, lapsePct);
      const { futureCf: cfUnshocked } = this.projectFutureCashFlows(
        clRes,
        bfRes,
        0.0,
        0.0
      );

      const horizon = this.n - 1;
      const baseRates = this.getEffectiveDiscountRates(horizon, 0.0);
      const shockedRates = this.getEffectiveDiscountRates(horizon, discBps);

      const tenorsMid = [];
      const baseDf = [];
      const shockedDf = [];
      for (let idx = 0; idx < horizon; idx++) {
        const tm = idx + 1 - 0.5;
        tenorsMid.push(tm);
        baseDf.push(Math.pow(1.0 + baseRates[idx], -tm));
        shockedDf.push(Math.pow(1.0 + shockedRates[idx], -tm));
      }

      const undiscountedIbnr = sumArray(cfShocked);
      let bel = 0.0;
      let belAtBaseRates = 0.0;
      let belBaseNoShock = 0.0;
      let weightedDurNumer = 0.0;

      for (let idx = 0; idx < horizon; idx++) {
        const pvShocked = cfShocked[idx] * shockedDf[idx];
        bel += pvShocked;
        belAtBaseRates += cfShocked[idx] * baseDf[idx];
        belBaseNoShock += cfUnshocked[idx] * baseDf[idx];
        weightedDurNumer += tenorsMid[idx] * pvShocked;
      }

      const discountingBenefit = bel - undiscountedIbnr;
      const durationYears = bel > 0.0 ? weightedDurNumer / bel : 0.0;

      // Risk Adjustment (Log-Normal primary, Normal reference) from Mack CV
      const totalClIbnr = sumArray(clRes.cl_ibnr);
      const mackCv = totalClIbnr > 0.0 ? clRes.mack_total_se / totalClIbnr : 0.0;
      const zAlpha = normPpf(raConf);
      const sigmaBel = bel * mackCv;

      let raLognormal = 0.0;
      if (bel > 0.0 && mackCv > 0.0) {
        const lnSigmaSq = Math.log(1.0 + mackCv * mackCv);
        const lnSigma = Math.sqrt(lnSigmaSq);
        const lnMu = Math.log(bel) - 0.5 * lnSigmaSq;
        const varLognormal = Math.exp(lnMu + zAlpha * lnSigma);
        raLognormal = Math.max(0.0, varLognormal - bel);
      }
      const raNormal = Math.max(0.0, zAlpha * sigmaBel);

      let raBaseNoShock = 0.0;
      if (belBaseNoShock > 0.0 && mackCv > 0.0) {
        const lnS = Math.sqrt(Math.log(1.0 + mackCv * mackCv));
        const lnM = Math.log(belBaseNoShock) - 0.5 * (lnS * lnS);
        raBaseNoShock = Math.max(0.0, Math.exp(lnM + zAlpha * lnS) - belBaseNoShock);
      }

      const ra = raLognormal;
      const raPctOfBel = bel > 0.0 ? (ra / bel) * 100.0 : 0.0;
      const fcf = bel + ra;

      const csmInfo = this.computeCsmAndSchedule(
        discBps,
        inflBps,
        lapsePct,
        bel > 0.0 ? ra / bel : 0.05
      );
      const totalIfrs17Liability = fcf + Number(csmInfo.closing_csm_year1);

      const rollForward = this.computeRollForwardMatrix(
        bel,
        ra,
        csmInfo,
        belAtBaseRates,
        belBaseNoShock,
        raBaseNoShock,
        baseRates[0]
      );

      const ayBreakdown = this.accidentYears.map((yr, i) => ({
        accident_year: yr,
        earned_premium: roundVal(this.earnedPremium[i], 2),
        apriori_elr_pct: roundVal(this.aprioriElr[i] * 100.0, 2),
        paid_to_date: roundVal(clRes.paid_to_date[i], 2),
        incurred_to_date: roundVal(clRes.incurred_to_date[i], 2),
        case_reserves: roundVal(clRes.case_reserves[i], 2),
        cdf: roundVal(clRes.ay_cdfs[i], 5),
        cl_ultimate: roundVal(clRes.cl_ultimate[i], 2),
        cl_ibnr: roundVal(clRes.cl_ibnr[i], 2),
        bf_ultimate: roundVal(bfRes.bf_ultimate[i], 2),
        bf_ibnr: roundVal(bfRes.bf_ibnr[i], 2),
        blended_ultimate: roundVal(bfRes.blended_ultimate[i], 2),
        blended_ibnr: roundVal(bfRes.blended_ibnr[i], 2),
        shocked_ultimate: roundVal(adjSquare[i][this.n - 1], 2),
        shocked_ibnr: roundVal(adjSquare[i][this.n - 1] - clRes.paid_to_date[i], 2),
        mack_se: roundVal(clRes.mack_se_by_ay[i], 2),
      }));

      const cashFlowSchedule = [];
      const baseYear = this.accidentYears[this.n - 1];
      for (let idx = 0; idx < horizon; idx++) {
        const t = idx + 1;
        const cfVal = cfShocked[idx];
        const dfVal = shockedDf[idx];
        cashFlowSchedule.push({
          calendar_year: baseYear + t,
          years_ahead: t,
          discount_rate_pct: roundVal(shockedRates[idx] * 100.0, 3),
          discount_factor: roundVal(dfVal, 6),
          undiscounted_cash_flow: roundVal(cfVal, 2),
          discounted_bel_contribution: roundVal(cfVal * dfVal, 2),
        });
      }

      return {
        line_of_business: {
          id: this.lineData.id,
          name: this.lineData.name,
          measurement_model: this.lineData.measurement_model || "GMM",
          accident_years: this.accidentYears.slice(),
          development_periods: this.devPeriods.slice(),
        },
        parameters: {
          method_weight_bf: bfW,
          claim_inflation_bps: inflBps,
          discount_rate_shift_bps: discBps,
          lapse_shock_pct: lapsePct,
          ra_confidence_level: raConf,
        },
        reserving: {
          link_ratios: roundList(clRes.link_ratios, 5),
          cdfs: roundList(clRes.cdfs, 5),
          mack_sigma_sq: roundList(clRes.mack_sigma_sq, 4),
          mack_total_se: roundVal(clRes.mack_total_se, 2),
          mack_cv_pct: roundVal(mackCv * 100.0, 2),
          total_paid_to_date: roundVal(sumArray(clRes.paid_to_date), 2),
          total_incurred_to_date: roundVal(sumArray(clRes.incurred_to_date), 2),
          total_case_reserves: roundVal(sumArray(clRes.case_reserves), 2),
          total_cl_ibnr: roundVal(totalClIbnr, 2),
          total_bf_ibnr: roundVal(sumArray(bfRes.bf_ibnr), 2),
          total_blended_ibnr_unshocked: roundVal(sumArray(bfRes.blended_ibnr), 2),
          total_undiscounted_ibnr_shocked: roundVal(undiscountedIbnr, 2),
          projected_triangle_square: roundMatrix(adjSquare, 2),
          accident_year_breakdown: ayBreakdown,
        },
        ifrs17_valuation: {
          undiscounted_future_cash_flows: roundVal(undiscountedIbnr, 2),
          discounting_impact: roundVal(discountingBenefit, 2),
          bel: roundVal(bel, 2),
          bel_duration_years: roundVal(durationYears, 2),
          risk_adjustment: roundVal(ra, 2),
          risk_adjustment_normal_ref: roundVal(raNormal, 2),
          risk_adjustment_pct_of_bel: roundVal(raPctOfBel, 2),
          ra_confidence_level_pct: roundVal(raConf * 100.0, 2),
          fulfillment_cash_flows_fcf: roundVal(fcf, 2),
          csm: csmInfo,
          total_ifrs17_liability: roundVal(totalIfrs17Liability, 2),
          cash_flow_schedule: cashFlowSchedule,
        },
        ifrs17_roll_forward: rollForward,
      };
    }
  }

  // --------------------------------------------------------------------------
  // 4. OJK Compliance Auditor (Port of app/ojk_compliance.py)
  // --------------------------------------------------------------------------
  class OJKComplianceAuditor {
    constructor(balanceSheetBaseline) {
      this.EQUITY_MATERIALITY_PCT = 5.0;
      this.TECH_LIAB_MATERIALITY_PCT = 3.0;

      this.bs = balanceSheetBaseline;
      this.admittedAssets = Number(balanceSheetBaseline.admitted_assets_kyd);
      this.nonTechLiab = Number(balanceSheetBaseline.non_technical_liabilities);
      this.otherTechLiab = Number(balanceSheetBaseline.other_technical_liabilities);
      this.equityBaseline = Number(balanceSheetBaseline.paid_in_capital_equity);
      this.ojkMinRbc = Number(
        balanceSheetBaseline.ojk_min_rbc_pct !== undefined
          ? balanceSheetBaseline.ojk_min_rbc_pct
          : 120.0
      );
      this.internalTargetRbc = Number(
        balanceSheetBaseline.ojk_internal_target_rbc_pct !== undefined
          ? balanceSheetBaseline.ojk_internal_target_rbc_pct
          : 150.0
      );
      this.mmbrCfg = Object.assign({}, balanceSheetBaseline.mmbr_components);
    }

    computeMmbr(technicalReserveFcf) {
      const creditRisk = Number(this.mmbrCfg.credit_risk);
      const liquidityRisk = Number(this.mmbrCfg.liquidity_risk);
      const marketRisk = Number(this.mmbrCfg.market_risk);
      const operationalRisk = Number(this.mmbrCfg.operational_risk);
      const insuranceRisk =
        Number(this.mmbrCfg.insurance_risk_base) +
        Number(this.mmbrCfg.insurance_risk_reserve_factor) * technicalReserveFcf;
      const totalMmbr =
        creditRisk + liquidityRisk + marketRisk + insuranceRisk + operationalRisk;

      return {
        credit_risk: roundVal(creditRisk, 2),
        liquidity_risk: roundVal(liquidityRisk, 2),
        market_risk: roundVal(marketRisk, 2),
        insurance_risk: roundVal(insuranceRisk, 2),
        operational_risk: roundVal(operationalRisk, 2),
        total_mmbr: roundVal(totalMmbr, 2),
      };
    }

    calculateOjkRbc(baselineFcf, scenarioFcf) {
      const baseTotalLiab = this.nonTechLiab + this.otherTechLiab + baselineFcf;
      const scenTotalLiab = this.nonTechLiab + this.otherTechLiab + scenarioFcf;

      const baseSolvency = this.admittedAssets - baseTotalLiab;
      const scenSolvency = this.admittedAssets - scenTotalLiab;

      const baseMmbrDetail = this.computeMmbr(baselineFcf);
      const scenMmbrDetail = this.computeMmbr(scenarioFcf);

      const baseMmbr = baseMmbrDetail.total_mmbr;
      const scenMmbr = scenMmbrDetail.total_mmbr;

      const baseRbcPct = baseMmbr > 0.0 ? (baseSolvency / baseMmbr) * 100.0 : 0.0;
      const scenRbcPct = scenMmbr > 0.0 ? (scenSolvency / scenMmbr) * 100.0 : 0.0;
      const rbcDeltaBps = (scenRbcPct - baseRbcPct) * 100.0;

      const minRequiredSolvency = (this.ojkMinRbc / 100.0) * scenMmbr;
      const capitalShortfall = Math.max(0.0, minRequiredSolvency - scenSolvency);
      const excessCapital = Math.max(0.0, scenSolvency - minRequiredSolvency);

      let complianceStatus = "COMPLIANT";
      if (scenRbcPct < this.ojkMinRbc) {
        complianceStatus = "BREACH_BELOW_120_PCT";
      } else if (scenRbcPct < this.internalTargetRbc) {
        complianceStatus = "EARLY_WARNING_BELOW_150_PCT";
      }

      return {
        regulatory_framework: "POJK 71/POJK.05/2016",
        ojk_minimum_rbc_pct: this.ojkMinRbc,
        internal_target_rbc_pct: this.internalTargetRbc,
        admitted_assets_kyd: roundVal(this.admittedAssets, 2),
        baseline_total_liabilities: roundVal(baseTotalLiab, 2),
        scenario_total_liabilities: roundVal(scenTotalLiab, 2),
        technical_reserve_fcf_delta: roundVal(scenarioFcf - baselineFcf, 2),
        baseline_solvency_margin: roundVal(baseSolvency, 2),
        scenario_solvency_margin: roundVal(scenSolvency, 2),
        baseline_mmbr: baseMmbrDetail,
        scenario_mmbr: scenMmbrDetail,
        baseline_rbc_pct: roundVal(baseRbcPct, 2),
        scenario_rbc_pct: roundVal(scenRbcPct, 2),
        rbc_change_pct_pts: roundVal(scenRbcPct - baseRbcPct, 2),
        rbc_change_bps: roundVal(rbcDeltaBps, 1),
        is_ojk_compliant: scenRbcPct >= this.ojkMinRbc,
        compliance_status: complianceStatus,
        capital_shortfall_to_120_pct: roundVal(capitalShortfall, 2),
        excess_solvency_above_120_pct: roundVal(excessCapital, 2),
      };
    }

    assessMateriality(baselineValuation, scenarioValuation, rbcResult) {
      const baseIfrs = baselineValuation.ifrs17_valuation;
      const scenIfrs = scenarioValuation.ifrs17_valuation;
      const params = scenarioValuation.parameters;

      const baseBel = Number(baseIfrs.bel);
      const scenBel = Number(scenIfrs.bel);
      const baseRa = Number(baseIfrs.risk_adjustment);
      const scenRa = Number(scenIfrs.risk_adjustment);
      const baseFcf = Number(baseIfrs.fulfillment_cash_flows_fcf);
      const scenFcf = Number(scenIfrs.fulfillment_cash_flows_fcf);
      const baseTotalIfrs = Number(baseIfrs.total_ifrs17_liability);
      const scenTotalIfrs = Number(scenIfrs.total_ifrs17_liability);

      const fcfVariance = scenFcf - baseFcf;
      const absFcfVariance = Math.abs(fcfVariance);
      const belVariance = scenBel - baseBel;
      const raVariance = scenRa - baseRa;
      const totalLiabVariance = scenTotalIfrs - baseTotalIfrs;

      const equityDenom = Math.max(1.0, this.equityBaseline);
      const totalTechLiabDenom = Math.max(1.0, this.otherTechLiab + baseFcf);

      const variancePctOfEquity = (absFcfVariance / equityDenom) * 100.0;
      const variancePctOfTechLiab = (absFcfVariance / totalTechLiabDenom) * 100.0;
      const variancePctOfLineFcf =
        baseFcf > 0.0 ? (absFcfVariance / baseFcf) * 100.0 : 0.0;

      const equityThresholdIdr = equityDenom * (this.EQUITY_MATERIALITY_PCT / 100.0);
      const techLiabThresholdIdr =
        totalTechLiabDenom * (this.TECH_LIAB_MATERIALITY_PCT / 100.0);
      const bindingMaterialityIdr = Math.min(equityThresholdIdr, techLiabThresholdIdr);
      const performanceMaterialityIdr = bindingMaterialityIdr * 0.5;

      const isOnerous = Boolean(scenIfrs.csm.is_onerous_cohort);
      const rbcBreach = !Boolean(rbcResult.is_ojk_compliant);
      const rbcWarning = rbcResult.compliance_status === "EARLY_WARNING_BELOW_150_PCT";

      const assumptionFlags = [];
      if (Number(params.ra_confidence_level) < 0.7) {
        assumptionFlags.push(
          "Risk Adjustment confidence level below 70% market benchmark."
        );
      }
      if (Number(params.discount_rate_shift_bps) > 150.0) {
        assumptionFlags.push(
          "Upward discount rate shift exceeds +150 bps (potential liability understatement)."
        );
      }
      if (Number(params.claim_inflation_bps) >= 300.0) {
        assumptionFlags.push(
          "Superimposed claim inflation shock >= +300 bps signals severe claims severity stress."
        );
      }
      if (Math.abs(Number(params.lapse_shock_pct)) >= 10.0) {
        assumptionFlags.push(
          "Lapse rate shock >= 10 percentage points indicates high persistency volatility."
        );
      }

      let auditStatus = "PASS";
      if (
        variancePctOfEquity >= this.EQUITY_MATERIALITY_PCT ||
        variancePctOfTechLiab >= this.TECH_LIAB_MATERIALITY_PCT ||
        rbcBreach ||
        isOnerous
      ) {
        auditStatus = "MATERIAL BREACH";
      } else if (
        absFcfVariance >= performanceMaterialityIdr ||
        rbcWarning ||
        assumptionFlags.length > 0
      ) {
        auditStatus = "REVIEW REQUIRED";
      }

      return {
        audit_status: auditStatus,
        thresholds: {
          equity_materiality_pct: this.EQUITY_MATERIALITY_PCT,
          equity_materiality_idr: roundVal(equityThresholdIdr, 2),
          tech_liab_materiality_pct: this.TECH_LIAB_MATERIALITY_PCT,
          tech_liab_materiality_idr: roundVal(techLiabThresholdIdr, 2),
          binding_overall_materiality_idr: roundVal(bindingMaterialityIdr, 2),
          performance_materiality_idr: roundVal(performanceMaterialityIdr, 2),
        },
        variances: {
          bel_variance_idr: roundVal(belVariance, 2),
          ra_variance_idr: roundVal(raVariance, 2),
          fcf_variance_idr: roundVal(fcfVariance, 2),
          total_ifrs17_liability_variance_idr: roundVal(totalLiabVariance, 2),
          fcf_variance_pct_of_equity: roundVal(variancePctOfEquity, 2),
          fcf_variance_pct_of_tech_liab: roundVal(variancePctOfTechLiab, 2),
          fcf_variance_pct_of_line_fcf: roundVal(variancePctOfLineFcf, 2),
        },
        assumption_flags: assumptionFlags,
      };
    }

    generateAuditFindings(baselineValuation, scenarioValuation, materiality, rbcResult) {
      const findings = [];
      let counter = 1;

      function addFinding(
        category,
        severity,
        title,
        observation,
        regulatoryReference,
        recommendation
      ) {
        const idStr = "AUD-" + String(counter).padStart(3, "0");
        findings.push({
          finding_id: idStr,
          category: category,
          severity: severity,
          title: title,
          observation: observation,
          regulatory_reference: regulatoryReference,
          recommendation: recommendation,
        });
        counter += 1;
      }

      const params = scenarioValuation.parameters;
      const scenIfrs = scenarioValuation.ifrs17_valuation;
      const reserving = scenarioValuation.reserving;
      const variances = materiality.variances;
      const thresholds = materiality.thresholds;

      // Finding 1: OJK RBC Solvency Compliance
      const scenRbc = Number(rbcResult.scenario_rbc_pct);
      if (!rbcResult.is_ojk_compliant) {
        addFinding(
          "OJK Solvency & Capital Adequacy",
          "HIGH",
          "Regulatory Solvency Breach: RBC Below 120% OJK Minimum",
          `Under the evaluated actuarial stress scenario, the projected Risk-Based Capital (RBC) ratio deteriorates to ${scenRbc.toFixed(
            2
          )}% (a change of ${fmtSignedComma(
            rbcResult.rbc_change_pct_pts,
            2
          )} percentage points from the ${Number(rbcResult.baseline_rbc_pct).toFixed(
            2
          )}% baseline), breaching OJK's statutory floor of ${this.ojkMinRbc.toFixed(
            0
          )}%. The implied solvency capital shortfall is IDR ${fmtComma(
            rbcResult.capital_shortfall_to_120_pct,
            2
          )} million.`,
          "POJK 71/POJK.05/2016 Article 3 & SEOJK 24/SEOJK.05/2017",
          "Immediately initiate a Capital Restoration Plan (Rencana Penyehatan Keuangan) for OJK submission, evaluate quota-share or excess-of-loss reinsurance cession to reduce Insurance Risk MMBR, and assess Tier-1 shareholder capital injection."
        );
      } else if (rbcResult.compliance_status === "EARLY_WARNING_BELOW_150_PCT") {
        addFinding(
          "OJK Solvency & Capital Adequacy",
          "MEDIUM",
          "Solvency Buffer Compression Below 150% Internal Risk Appetite",
          `The stressed RBC ratio stands at ${scenRbc.toFixed(
            2
          )}%, remaining compliant with OJK's 120% statutory minimum but falling below the Board's ${this.internalTargetRbc.toFixed(
            0
          )}% internal early-warning threshold.`,
          "POJK 71/POJK.05/2016 & Internal ORSA Policy",
          "Increase capital monitoring frequency to monthly, review dividend payout restrictions, and conduct asset-liability duration matching (ALM) optimization on the SBN bond portfolio."
        );
      }

      // Finding 2: Materiality Breach on Fulfillment Cash Flows
      const absFcfVar = Math.abs(Number(variances.fcf_variance_idr));
      if (absFcfVar >= Number(thresholds.binding_overall_materiality_idr)) {
        const direction = Number(variances.fcf_variance_idr) > 0 ? "increase" : "decrease";
        addFinding(
          "IFRS 17 Reserve Materiality",
          "HIGH",
          "Material Variance in Fulfillment Cash Flows (FCF)",
          `Fulfillment Cash Flows (BEL + RA) exhibit a net ${direction} of IDR ${fmtComma(
            absFcfVar,
            2
          )} million (${Number(variances.fcf_variance_pct_of_equity).toFixed(
            2
          )}% of Equity; ${Number(variances.fcf_variance_pct_of_tech_liab).toFixed(
            2
          )}% of Total Technical Liabilities), exceeding the audit materiality threshold of IDR ${fmtComma(
            thresholds.binding_overall_materiality_idr,
            2
          )} million.`,
          "PSAK 117 / IFRS 17 Para. 32-38 & ISA 540 (Auditing Accounting Estimates)",
          "Perform substantive back-testing of historical claim development factors, document management's actuarial judgment in the Actuarial Function Report (AFR), and disclose full sensitivity tables in the financial statement footnotes."
        );
      } else if (absFcfVar >= Number(thresholds.performance_materiality_idr)) {
        addFinding(
          "IFRS 17 Reserve Materiality",
          "MEDIUM",
          "Reserve Movement Exceeds Performance Materiality",
          `Fulfillment Cash Flows shifted by IDR ${fmtSignedComma(
            variances.fcf_variance_idr,
            2
          )} million, exceeding performance materiality of IDR ${fmtComma(
            thresholds.performance_materiality_idr,
            2
          )} million.`,
          "ISA 320 / ISA 540 & PSAK 117 Para. 97",
          "Escalate to the Appointed Actuary and Audit Committee for assumption sign-off and reconcile actual-versus-expected (AvE) claim emergence for recent accident years."
        );
      }

      // Finding 3: Onerous Contract / Loss Component Detection
      const csmData = scenIfrs.csm;
      if (csmData.is_onerous_cohort) {
        addFinding(
          "IFRS 17 Profitability & CSM",
          "HIGH",
          "Onerous Cohort Triggered: Immediate Loss Component Recognition Required",
          `Under stressed assumptions, the latest underwriting cohort produces negative net present value inflows, depleting the Contractual Service Margin (CSM) to zero and triggering an onerous Loss Component of IDR ${fmtComma(
            csmData.loss_component,
            2
          )} million.`,
          "PSAK 117 / IFRS 17 Para. 47-52 (Onerous Contracts)",
          "Recognize the Loss Component immediately in Insurance Service Expenses in P&L, segregate the onerous group from profitable portfolios in the sub-ledger, and initiate underwriting repricing or product benefit redesign."
        );
      }

      // Finding 4: Risk Adjustment Confidence Level & Mack Uncertainty
      const raConfPct = Number(params.ra_confidence_level) * 100.0;
      const mackCv = Number(reserving.mack_cv_pct);
      if (raConfPct < 70.0) {
        addFinding(
          "Non-Financial Risk Adjustment",
          "MEDIUM",
          "Risk Adjustment Confidence Level Below Market Practice",
          `The selected Risk Adjustment confidence level of ${raConfPct.toFixed(
            1
          )}% sits below the 75th–80th percentile peer benchmark observed across Indonesian insurers, yielding an RA-to-BEL ratio of ${Number(
            scenIfrs.risk_adjustment_pct_of_bel
          ).toFixed(2)}% (Mack CV: ${mackCv.toFixed(2)}%).`,
          "PSAK 117 / IFRS 17 Para. 37 & B86-B92",
          "Provide formal Board-approved justification for the lower risk aversion quantile and ensure transparent disclosure of the confidence level equivalent under PSAK 117 Para. 119."
        );
      }

      // Finding 5: Discount Rate Shift / Interest Rate Sensitivity
      const rateShift = Number(params.discount_rate_shift_bps);
      if (Math.abs(rateShift) >= 100.0) {
        const directionStr = rateShift > 0 ? "upward" : "downward";
        addFinding(
          "Yield Curve & IFIE Sensitivity",
          rateShift < 0 ? "MEDIUM" : "LOW",
          `Significant Discount Curve Sensitivity (${fmtSignedComma(
            rateShift,
            0
          )} bps Parallel Shift)`,
          `A ${directionStr} parallel shift of ${fmtSignedComma(
            rateShift,
            0
          )} bps to the SBN spot curve materially impacts the present value of BEL (duration: ${Number(
            scenIfrs.bel_duration_years
          ).toFixed(2)} years) and flows directly into Insurance Finance Income/Expenses (IFIE).`,
          "PSAK 117 / IFRS 17 Para. 36, B72-B85 & OCI Option (Para. 88-90)",
          "Evaluate electing the IFRS 17 OCI disaggregation option for IFIE to mitigate P&L volatility, and verify illiquidity premium calibration against IBPA/PHEI market curves."
        );
      }

      // Finding 6: Claim Inflation / Severity Trend
      const inflBps = Number(params.claim_inflation_bps);
      if (inflBps >= 200.0) {
        addFinding(
          "Claims Inflation & Reserving Methodology",
          "MEDIUM",
          "Elevated Superimposed Claim Inflation Stress",
          `Superimposed claim inflation of +${inflBps.toFixed(
            0
          )} bps increases undiscounted unpaid claims to IDR ${fmtComma(
            reserving.total_undiscounted_ibnr_shocked,
            2
          )} million versus unshocked blended IBNR of IDR ${fmtComma(
            reserving.total_blended_ibnr_unshocked,
            2
          )} million.`,
          "PSAK 117 / IFRS 17 Para. 33 & PAI Actuarial Practice Standards",
          "Validate whether historical Chain-Ladder link ratios already embed baseline CPI/medical inflation to prevent double-counting, and increase Bornhuetter-Ferguson credibility weight for immature accident years (2025–2026)."
        );
      }

      // Default clean audit opinion
      if (findings.length === 0) {
        addFinding(
          "Overall Actuarial Audit Opinion",
          "INFO",
          "Valuation Assumptions & OJK Solvency Within Acceptable Audit Corridor",
          `All evaluated IFRS 17 liability components (BEL: IDR ${fmtComma(
            scenIfrs.bel,
            2
          )}M, RA: IDR ${fmtComma(scenIfrs.risk_adjustment, 2)}M, CSM: IDR ${fmtComma(
            csmData.closing_csm_year1,
            2
          )}M) fall within audit materiality thresholds, and the projected OJK RBC ratio of ${scenRbc.toFixed(
            2
          )}% comfortably exceeds the ${this.ojkMinRbc.toFixed(0)}% statutory minimum.`,
          "PSAK 117 / IFRS 17 & POJK 71/POJK.05/2016",
          "Maintain routine quarterly Actual-vs-Expected (AvE) reserve monitoring and refresh SBN spot yield curve inputs at each reporting close."
        );
      }

      return findings;
    }

    audit(baselineValuation, scenarioValuation) {
      const baselineFcf = Number(
        baselineValuation.ifrs17_valuation.fulfillment_cash_flows_fcf
      );
      const scenarioFcf = Number(
        scenarioValuation.ifrs17_valuation.fulfillment_cash_flows_fcf
      );

      const rbcResult = this.calculateOjkRbc(baselineFcf, scenarioFcf);
      const materiality = this.assessMateriality(
        baselineValuation,
        scenarioValuation,
        rbcResult
      );
      const findings = this.generateAuditFindings(
        baselineValuation,
        scenarioValuation,
        materiality,
        rbcResult
      );

      return {
        audit_status: materiality.audit_status,
        materiality_assessment: materiality,
        ojk_rbc_solvency: rbcResult,
        audit_findings: findings,
      };
    }
  }

  // --------------------------------------------------------------------------
  // 5. Public API: window.ActuarialEngine
  // --------------------------------------------------------------------------
  function resolveLineOfBusiness(identifier) {
    const lines = SAMPLE_DATA.lines_of_business;
    if (identifier && lines[identifier]) return lines[identifier];
    const normalized = String(identifier || "").trim().toLowerCase();
    for (const lineId of Object.keys(lines)) {
      const cfg = lines[lineId];
      if (
        lineId.toLowerCase() === normalized ||
        String(cfg.name || "").trim().toLowerCase() === normalized ||
        String(cfg.short_name || "").trim().toLowerCase() === normalized
      ) {
        return cfg;
      }
    }
    return lines.general_motor_property;
  }

  function getLines() {
    const linesSummary = Object.keys(SAMPLE_DATA.lines_of_business).map((lineId) => {
      const cfg = SAMPLE_DATA.lines_of_business[lineId];
      return {
        id: lineId,
        name: cfg.name,
        short_name: cfg.short_name,
        measurement_model: cfg.measurement_model,
        accident_years: cfg.accident_years.slice(),
        development_periods: cfg.development_periods.slice(),
        triangle_dimension: `${cfg.accident_years.length}x${cfg.development_periods.length}`,
        coverage_period_years: cfg.coverage_period_years,
        baseline_lapse_rate_pct: cfg.baseline_lapse_rate_pct,
        latest_earned_premium: cfg.earned_premium[cfg.earned_premium.length - 1],
        latest_apriori_elr: cfg.apriori_elr[cfg.apriori_elr.length - 1],
      };
    });

    return {
      metadata: Object.assign({}, SAMPLE_DATA.metadata),
      lines_of_business: linesSummary,
      sbn_yield_curve: Object.assign({}, SAMPLE_DATA.sbn_yield_curve),
      ojk_balance_sheet_baseline: Object.assign(
        {},
        SAMPLE_DATA.ojk_balance_sheet_baseline
      ),
    };
  }

  function evaluate(params) {
    const p = params || {};
    const lineId = p.line_of_business || "general_motor_property";
    const methodWeightBf =
      p.method_weight_bf !== undefined ? Number(p.method_weight_bf) : 0.3;
    const claimInflationBps =
      p.claim_inflation_bps !== undefined ? Number(p.claim_inflation_bps) : 0.0;
    const discountRateShiftBps =
      p.discount_rate_shift_bps !== undefined ? Number(p.discount_rate_shift_bps) : 0.0;
    const lapseShockPct =
      p.lapse_shock_pct !== undefined ? Number(p.lapse_shock_pct) : 0.0;
    const raConfidenceLevel =
      p.ra_confidence_level !== undefined ? Number(p.ra_confidence_level) : 0.75;

    const lineCfg = resolveLineOfBusiness(lineId);
    const sbnCurve = SAMPLE_DATA.sbn_yield_curve;
    const ojkBs = SAMPLE_DATA.ojk_balance_sheet_baseline;

    const engine = new IFRS17ActuarialEngine(lineCfg, sbnCurve);

    // Clean baseline (same BF weight, zero shocks, default 75% RA)
    const baselineValuation = engine.evaluate(methodWeightBf, 0.0, 0.0, 0.0, 0.75);

    // Requested scenario
    const scenarioValuation = engine.evaluate(
      methodWeightBf,
      claimInflationBps,
      discountRateShiftBps,
      lapseShockPct,
      raConfidenceLevel
    );

    // OJK RBC & Big-4 Materiality Audit
    const auditor = new OJKComplianceAuditor(ojkBs);
    const auditReport = auditor.audit(baselineValuation, scenarioValuation);

    return {
      metadata: Object.assign({}, SAMPLE_DATA.metadata, {
        evaluated_at_utc: new Date().toISOString(),
      }),
      line_of_business: scenarioValuation.line_of_business,
      parameters: scenarioValuation.parameters,
      reserving: scenarioValuation.reserving,
      ifrs17_valuation: scenarioValuation.ifrs17_valuation,
      ifrs17_roll_forward: scenarioValuation.ifrs17_roll_forward,
      baseline_reference: {
        bel: baselineValuation.ifrs17_valuation.bel,
        risk_adjustment: baselineValuation.ifrs17_valuation.risk_adjustment,
        fulfillment_cash_flows_fcf:
          baselineValuation.ifrs17_valuation.fulfillment_cash_flows_fcf,
        closing_csm_year1: baselineValuation.ifrs17_valuation.csm.closing_csm_year1,
        total_ifrs17_liability:
          baselineValuation.ifrs17_valuation.total_ifrs17_liability,
      },
      audit_and_compliance: auditReport,
    };
  }

  global.ActuarialEngine = {
    getLines: getLines,
    evaluate: evaluate,
    SAMPLE_DATA: SAMPLE_DATA,
  };
})(window);

/* ==========================================================================
   IFRS 17 (PSAK 117) Actuarial Audit Terminal — 100% Client-Side Dashboard
   Powered by window.ActuarialEngine, Chart.js, jsPDF + jspdf-autotable
   ========================================================================== */

(function () {
  "use strict";

  // Global state
  const state = {
    sbnCurve: null,
    lastResult: null,
    activeTab: "overview",
    charts: {
      reservingBar: null,
      sbnCurve: null,
      sparkline: null,
    },
    debounceTimer: null,
  };

  // DOM References
  const dom = {
    themeToggleBtn: document.getElementById("themeToggleBtn"),
    exportCsvBtn: document.getElementById("exportCsvBtn"),
    generatePdfBtn: document.getElementById("generatePdfBtn"),
    pdfBtnLabel: document.getElementById("pdfBtnLabel"),
    viewDetailsBtn: document.getElementById("viewDetailsBtn"),
    toggleControlsBtn: document.getElementById("toggleControlsBtn"),
    controlStrip: document.getElementById("controlStrip"),
    resetBaselineBtn: document.getElementById("resetBaselineBtn"),
    lobSelect: document.getElementById("lobSelect"),
    globalAuditPill: document.getElementById("globalAuditPill"),
    globalAuditText: document.getElementById("globalAuditText"),
    valuationDatePill: document.getElementById("valuationDatePill"),
    toastBanner: document.getElementById("toastBanner"),

    // Sliders & Value Pills
    sliderBfWeight: document.getElementById("sliderBfWeight"),
    sliderInflation: document.getElementById("sliderInflation"),
    sliderDiscount: document.getElementById("sliderDiscount"),
    sliderLapse: document.getElementById("sliderLapse"),
    sliderRaConf: document.getElementById("sliderRaConf"),
    valBfWeight: document.getElementById("valBfWeight"),
    valInflation: document.getElementById("valInflation"),
    valDiscount: document.getElementById("valDiscount"),
    valLapse: document.getElementById("valLapse"),
    valRaConf: document.getElementById("valRaConf"),

    // Row 1 Hero & Executive Summary
    heroTotalPaid: document.getElementById("heroTotalPaid"),
    heroTotalIbnr: document.getElementById("heroTotalIbnr"),
    heroMackSe: document.getElementById("heroMackSe"),
    heroDuration: document.getElementById("heroDuration"),
    kpiFcfValue: document.getElementById("kpiFcfValue"),
    kpiFcfDelta: document.getElementById("kpiFcfDelta"),
    kpiBelSub: document.getElementById("kpiBelSub"),
    kpiRaConfSub: document.getElementById("kpiRaConfSub"),
    kpiRaSub: document.getElementById("kpiRaSub"),
    kpiCsmValue: document.getElementById("kpiCsmValue"),
    csmStatusTag: document.getElementById("csmStatusTag"),
    csmDotMatrix: document.getElementById("csmDotMatrix"),
    kpiCsmFoot: document.getElementById("kpiCsmFoot"),
    kpiRbcValue: document.getElementById("kpiRbcValue"),
    rbcStatusTag: document.getElementById("rbcStatusTag"),
    rbcDotMatrix: document.getElementById("rbcDotMatrix"),
    kpiRbcFoot: document.getElementById("kpiRbcFoot"),

    // Row 2 Middle & Right
    rfMiniOpening: document.getElementById("rfMiniOpening"),
    rfMiniServiceExp: document.getElementById("rfMiniServiceExp"),
    rfMiniIfie: document.getElementById("rfMiniIfie"),
    rfMiniClaimsPaid: document.getElementById("rfMiniClaimsPaid"),
    rfMiniClosing: document.getElementById("rfMiniClosing"),
    sbnShiftBadge: document.getElementById("sbnShiftBadge"),
    narrativeBadge: document.getElementById("narrativeBadge"),
    narrativeHeadline: document.getElementById("narrativeHeadline"),
    narrativeSubtext: document.getElementById("narrativeSubtext"),

    // Detail Tables & Panels
    rollForwardBody: document.getElementById("rollForwardBody"),
    csmAccretionPill: document.getElementById("csmAccretionPill"),
    csmScheduleBody: document.getElementById("csmScheduleBody"),
    discountBenefitPill: document.getElementById("discountBenefitPill"),
    cashFlowScheduleBody: document.getElementById("cashFlowScheduleBody"),
    triangleHead: document.getElementById("triangleHead"),
    triangleBody: document.getElementById("triangleBody"),
    mackCvBadge: document.getElementById("mackCvBadge"),
    ayDiagnosticsBody: document.getElementById("ayDiagnosticsBody"),
    ojkComplianceBadge: document.getElementById("ojkComplianceBadge"),
    ojkMetricsGrid: document.getElementById("ojkMetricsGrid"),
    materialityMetricsGrid: document.getElementById("materialityMetricsGrid"),
    findingsCountBadge: document.getElementById("findingsCountBadge"),
    auditFindingsList: document.getElementById("auditFindingsList"),
  };

  // ------------------------------------------------------------------------
  // Utilities & Formatters
  // ------------------------------------------------------------------------
  function fmtNum(val, decimals = 2) {
    const n = Number(val);
    if (Number.isNaN(n)) return "—";
    return n.toLocaleString("en-US", {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
  }

  function fmtSigned(val, decimals = 2) {
    const n = Number(val);
    if (Number.isNaN(n)) return "—";
    const sign = n > 0 ? "+" : "";
    return sign + fmtNum(n, decimals);
  }

  function isDarkMode() {
    const attr = document.documentElement.getAttribute("data-theme");
    if (attr === "dark") return true;
    if (attr === "light") return false;
    return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
  }

  function showToast(message) {
    if (!dom.toastBanner) return;
    dom.toastBanner.textContent = message;
    dom.toastBanner.classList.add("show");
    clearTimeout(showToast._t);
    showToast._t = setTimeout(() => {
      dom.toastBanner.classList.remove("show");
    }, 3200);
  }

  function getPayload() {
    return {
      line_of_business: dom.lobSelect.value,
      method_weight_bf: Number(dom.sliderBfWeight.value) / 100.0,
      claim_inflation_bps: Number(dom.sliderInflation.value),
      discount_rate_shift_bps: Number(dom.sliderDiscount.value),
      lapse_shock_pct: Number(dom.sliderLapse.value),
      ra_confidence_level: Number(dom.sliderRaConf.value) / 100.0,
    };
  }

  // ------------------------------------------------------------------------
  // Dual Theme Management (Auto System + Manual Toggle with localStorage)
  // ------------------------------------------------------------------------
  function toggleTheme() {
    const next = isDarkMode() ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    try {
      localStorage.setItem("ifrs17_theme", next);
    } catch (e) {}
    if (state.lastResult) {
      renderAllCharts(state.lastResult);
    }
  }

  function listenSystemTheme() {
    if (!window.matchMedia) return;
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    mq.addEventListener("change", () => {
      if (!document.documentElement.getAttribute("data-theme") && state.lastResult) {
        renderAllCharts(state.lastResult);
      }
    });
  }

  // ------------------------------------------------------------------------
  // Top Pill Tab Navigation
  // ------------------------------------------------------------------------
  function switchTab(tabName) {
    state.activeTab = tabName;
    document.querySelectorAll(".nav-pill").forEach((btn) => {
      const isActive = btn.dataset.tab === tabName;
      btn.classList.toggle("active", isActive);
      btn.setAttribute("aria-selected", String(isActive));
    });

    const sections = {
      overview: document.getElementById("section-overview"),
      valuation: document.getElementById("section-valuation"),
      triangle: document.getElementById("section-triangle"),
      solvency: document.getElementById("section-solvency"),
    };

    if (tabName === "overview") {
      Object.values(sections).forEach((el) => el && el.classList.remove("hidden-tab"));
    } else {
      Object.entries(sections).forEach(([key, el]) => {
        if (!el) return;
        el.classList.toggle("hidden-tab", key !== tabName);
      });
    }
  }

  // ------------------------------------------------------------------------
  // Slider Pill Labels
  // ------------------------------------------------------------------------
  function updateSliderLabels() {
    const bf = Number(dom.sliderBfWeight.value);
    const infl = Number(dom.sliderInflation.value);
    const disc = Number(dom.sliderDiscount.value);
    const lapse = Number(dom.sliderLapse.value);
    const ra = Number(dom.sliderRaConf.value);

    dom.valBfWeight.textContent = `${bf}%`;
    dom.valInflation.textContent = `${infl > 0 ? "+" : ""}${infl} bps`;
    dom.valDiscount.textContent = `${disc > 0 ? "+" : ""}${disc} bps`;
    dom.valLapse.textContent = `${lapse > 0 ? "+" : ""}${lapse.toFixed(1)}%`;
    dom.valRaConf.textContent = `${ra}%`;

    dom.valBfWeight.classList.toggle("shocked", bf !== 30);
    dom.valInflation.classList.toggle("shocked", infl !== 0);
    dom.valDiscount.classList.toggle("shocked", disc !== 0);
    dom.valLapse.classList.toggle("shocked", lapse !== 0);
    dom.valRaConf.classList.toggle("shocked", ra !== 75);
  }

  function resetBaseline() {
    dom.sliderBfWeight.value = 30;
    dom.sliderInflation.value = 0;
    dom.sliderDiscount.value = 0;
    dom.sliderLapse.value = 0;
    dom.sliderRaConf.value = 75;
    updateSliderLabels();
    evaluateScenario();
    showToast("Assumptions reset to baseline.");
  }

  // ------------------------------------------------------------------------
  // Dot-Matrix Renderer (20 dots = 2 rows x 10 cols)
  // ------------------------------------------------------------------------
  function renderDotMatrix(container, filledCount, colorClass) {
    if (!container) return;
    const totalDots = 20;
    const clamped = Math.max(0, Math.min(totalDots, Math.round(filledCount)));
    let html = "";
    for (let i = 0; i < totalDots; i++) {
      const cls = i < clamped ? `dot-cell ${colorClass}` : "dot-cell";
      html += `<span class="${cls}"></span>`;
    }
    container.innerHTML = html;
  }

  // ------------------------------------------------------------------------
  // Canvas Diagonal Hatch Pattern Generator for Paid-to-Date Bars
  // ------------------------------------------------------------------------
  function createDiagonalHatchPattern(dark) {
    const size = 10;
    const patternCanvas = document.createElement("canvas");
    patternCanvas.width = size;
    patternCanvas.height = size;
    const pctx = patternCanvas.getContext("2d");

    pctx.fillStyle = dark ? "rgba(148, 163, 184, 0.14)" : "rgba(15, 23, 42, 0.08)";
    pctx.fillRect(0, 0, size, size);

    pctx.strokeStyle = dark ? "rgba(248, 250, 252, 0.28)" : "rgba(15, 23, 42, 0.24)";
    pctx.lineWidth = 1.6;
    pctx.beginPath();
    pctx.moveTo(-2, size + 2);
    pctx.lineTo(size + 2, -2);
    pctx.moveTo(-2, 2);
    pctx.lineTo(2, -2);
    pctx.moveTo(size - 2, size + 2);
    pctx.lineTo(size + 2, size - 2);
    pctx.stroke();

    return pctx.createPattern(patternCanvas, "repeat");
  }

  // ------------------------------------------------------------------------
  // Chart 1: Main Stacked Bar Chart (Paid-to-Date Hatch + IBNR Gradient)
  // ------------------------------------------------------------------------
  function renderReservingBarChart(data) {
    const canvas = document.getElementById("reservingBarChart");
    if (!canvas || typeof Chart === "undefined") return;
    const ctx = canvas.getContext("2d");
    const dark = isDarkMode();

    const rows = data.reserving.accident_year_breakdown;
    const labels = rows.map((r) => String(r.accident_year));
    const paidVals = rows.map((r) => r.paid_to_date);
    const ibnrVals = rows.map((r) => r.shocked_ibnr);

    let peakIdx = 0;
    let maxRisk = -1;
    rows.forEach((r, idx) => {
      const score = r.shocked_ibnr + r.mack_se;
      if (score > maxRisk) {
        maxRisk = score;
        peakIdx = idx;
      }
    });

    const hatchPattern = createDiagonalHatchPattern(dark);

    const emeraldGrad = ctx.createLinearGradient(0, 0, 0, 260);
    emeraldGrad.addColorStop(0, "#4ADE80");
    emeraldGrad.addColorStop(1, "#22C55E");

    const coralGrad = ctx.createLinearGradient(0, 0, 0, 260);
    coralGrad.addColorStop(0, "#FB7185");
    coralGrad.addColorStop(1, "#F97316");

    const ibnrColors = rows.map((_, idx) => (idx === peakIdx ? coralGrad : emeraldGrad));

    if (state.charts.reservingBar) {
      state.charts.reservingBar.destroy();
    }

    const tickColor = dark ? "#94A3B8" : "#64748B";
    const gridColor = dark ? "rgba(255, 255, 255, 0.06)" : "rgba(15, 23, 42, 0.06)";

    state.charts.reservingBar = new Chart(ctx, {
      type: "bar",
      data: {
        labels,
        datasets: [
          {
            label: "Paid-to-Date",
            data: paidVals,
            backgroundColor: hatchPattern,
            borderColor: dark ? "rgba(255,255,255,0.22)" : "rgba(15,23,42,0.22)",
            borderWidth: 1,
            borderRadius: { bottomLeft: 8, bottomRight: 8 },
            borderSkipped: false,
            barPercentage: 0.62,
            categoryPercentage: 0.78,
          },
          {
            label: "IBNR Reserve",
            data: ibnrVals,
            backgroundColor: ibnrColors,
            borderRadius: { topLeft: 9, topRight: 9 },
            borderSkipped: false,
            barPercentage: 0.62,
            categoryPercentage: 0.78,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: "index", intersect: false },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: "#FFFFFF",
            titleColor: "#0F172A",
            bodyColor: "#334155",
            borderColor: "rgba(15, 23, 42, 0.12)",
            borderWidth: 1,
            padding: 12,
            cornerRadius: 12,
            displayColors: true,
            titleFont: { family: "Plus Jakarta Sans", weight: "700", size: 12 },
            bodyFont: { family: "JetBrains Mono", size: 11 },
            callbacks: {
              title: (items) => {
                const idx = items[0].dataIndex;
                const tag = idx === peakIdx ? "  ★ Peak Risk AY" : "";
                return `Accident Year ${items[0].label}${tag}`;
              },
              label: (item) => ` ${item.dataset.label}: IDR ${fmtNum(item.parsed.y, 1)}M`,
              afterBody: (items) => {
                const r = rows[items[0].dataIndex];
                return [
                  ` ───────────────────────`,
                  ` Projected Ult: IDR ${fmtNum(r.shocked_ultimate, 1)}M`,
                  ` Mack Std Err:  IDR ${fmtNum(r.mack_se, 1)}M`,
                ];
              },
            },
          },
        },
        scales: {
          x: {
            stacked: true,
            grid: { display: false },
            border: { display: false },
            ticks: {
              color: tickColor,
              font: { family: "JetBrains Mono", size: 11, weight: "600" },
            },
          },
          y: {
            stacked: true,
            border: { display: false },
            grid: { color: gridColor },
            ticks: {
              color: tickColor,
              font: { family: "JetBrains Mono", size: 10 },
              callback: (v) => (v >= 1000 ? `${(v / 1000).toFixed(0)}k` : v),
            },
          },
        },
      },
    });
  }

  // ------------------------------------------------------------------------
  // Chart 2: SBN Yield Curve (1Y–10Y)
  // ------------------------------------------------------------------------
  function renderSbnCurveChart(data) {
    const canvas = document.getElementById("sbnCurveChart");
    if (!canvas || typeof Chart === "undefined" || !state.sbnCurve) return;
    const ctx = canvas.getContext("2d");
    const dark = isDarkMode();

    const tenors = state.sbnCurve.tenors_years.map((t) => `${t}Y`);
    const illiq = Number(state.sbnCurve.illiquidity_premium_pct || 0.35);
    const shiftPct = Number(data.parameters.discount_rate_shift_bps) / 100.0;

    const baseCurve = state.sbnCurve.spot_rates_pct.map((r) => +(r + illiq).toFixed(3));
    const activeCurve = baseCurve.map((r) => Math.max(0.01, +(r + shiftPct).toFixed(3)));

    const isShifted = shiftPct !== 0;
    const lineColor = isShifted ? "#F97316" : "#22C55E";
    const areaGrad = ctx.createLinearGradient(0, 0, 0, 150);
    areaGrad.addColorStop(0, isShifted ? "rgba(249,115,22,0.28)" : "rgba(34,197,94,0.28)");
    areaGrad.addColorStop(1, "rgba(0,0,0,0)");

    if (state.charts.sbnCurve) {
      state.charts.sbnCurve.destroy();
    }

    const tickColor = dark ? "#94A3B8" : "#64748B";
    const gridColor = dark ? "rgba(255,255,255,0.06)" : "rgba(15,23,42,0.06)";

    state.charts.sbnCurve = new Chart(ctx, {
      type: "line",
      data: {
        labels: tenors,
        datasets: [
          {
            label: "Baseline SBN+Illiq",
            data: baseCurve,
            borderColor: dark ? "rgba(148,163,184,0.45)" : "rgba(100,116,139,0.45)",
            borderDash: [4, 4],
            borderWidth: 1.5,
            pointRadius: 0,
            tension: 0.35,
            fill: false,
          },
          {
            label: "Effective Curve",
            data: activeCurve,
            borderColor: lineColor,
            backgroundColor: areaGrad,
            borderWidth: 2.3,
            pointRadius: 2.5,
            pointHoverRadius: 5,
            pointBackgroundColor: lineColor,
            tension: 0.35,
            fill: true,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: "index", intersect: false },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: "#FFFFFF",
            titleColor: "#0F172A",
            bodyColor: "#334155",
            borderColor: "rgba(15,23,42,0.12)",
            borderWidth: 1,
            padding: 9,
            cornerRadius: 10,
            bodyFont: { family: "JetBrains Mono", size: 11 },
            callbacks: {
              label: (item) => ` ${item.dataset.label}: ${item.parsed.y.toFixed(2)}%`,
            },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            border: { display: false },
            ticks: {
              color: tickColor,
              font: { family: "JetBrains Mono", size: 9.5 },
              maxTicksLimit: 5,
            },
          },
          y: {
            border: { display: false },
            grid: { color: gridColor },
            ticks: {
              color: tickColor,
              font: { family: "JetBrains Mono", size: 9.5 },
              maxTicksLimit: 4,
              callback: (v) => `${v.toFixed(1)}%`,
            },
          },
        },
      },
    });
  }

  // ------------------------------------------------------------------------
  // Chart 3: Glowing Emerald / Coral Liability Sparkline
  // ------------------------------------------------------------------------
  function renderSparklineChart(data) {
    const canvas = document.getElementById("liabilitySparklineChart");
    if (!canvas || typeof Chart === "undefined") return;
    const ctx = canvas.getContext("2d");

    const rf = data.ifrs17_roll_forward;
    const labels = [];
    const trajectory = [];
    let running = 0;

    rf.forEach((row) => {
      if (row.category === "opening") {
        running = row.total_liability;
        labels.push("Open");
        trajectory.push(+running.toFixed(2));
      } else if (row.category === "closing") {
        labels.push("Close");
        trajectory.push(+row.total_liability.toFixed(2));
      } else {
        running += row.total_liability;
        const shortLabel =
          row.category === "service_expense"
            ? "Svc Exp"
            : row.category === "service_revenue"
            ? "Release"
            : row.category === "ifie"
            ? "IFIE"
            : "Paid";
        labels.push(shortLabel);
        trajectory.push(+running.toFixed(2));
      }
    });

    const status = data.audit_and_compliance.audit_status;
    const isBreach = status === "MATERIAL BREACH";
    const isReview = status === "REVIEW REQUIRED";
    const strokeColor = isBreach ? "#FB7185" : isReview ? "#F97316" : "#4ADE80";
    const glowColor = isBreach
      ? "rgba(251, 113, 133, 0.55)"
      : isReview
      ? "rgba(249, 115, 22, 0.55)"
      : "rgba(74, 222, 128, 0.55)";

    const fillGrad = ctx.createLinearGradient(0, 0, 0, 120);
    fillGrad.addColorStop(
      0,
      isBreach
        ? "rgba(251, 113, 133, 0.30)"
        : isReview
        ? "rgba(249, 115, 22, 0.28)"
        : "rgba(34, 197, 94, 0.28)"
    );
    fillGrad.addColorStop(1, "rgba(0, 0, 0, 0)");

    const glowPlugin = {
      id: "lineGlow",
      beforeDatasetsDraw(chart) {
        chart.ctx.save();
        chart.ctx.shadowColor = glowColor;
        chart.ctx.shadowBlur = 12;
        chart.ctx.shadowOffsetX = 0;
        chart.ctx.shadowOffsetY = 4;
      },
      afterDatasetsDraw(chart) {
        chart.ctx.restore();
      },
    };

    if (state.charts.sparkline) {
      state.charts.sparkline.destroy();
    }

    state.charts.sparkline = new Chart(ctx, {
      type: "line",
      data: {
        labels,
        datasets: [
          {
            label: "Total IFRS 17 Liability",
            data: trajectory,
            borderColor: strokeColor,
            backgroundColor: fillGrad,
            borderWidth: 2.8,
            pointRadius: 3,
            pointHoverRadius: 5,
            pointBackgroundColor: strokeColor,
            tension: 0.4,
            fill: true,
          },
        ],
      },
      plugins: [glowPlugin],
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: "index", intersect: false },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: "#FFFFFF",
            titleColor: "#0F172A",
            bodyColor: "#334155",
            borderColor: "rgba(15,23,42,0.12)",
            borderWidth: 1,
            padding: 9,
            cornerRadius: 10,
            bodyFont: { family: "JetBrains Mono", size: 11 },
            callbacks: {
              label: (item) => ` IDR ${fmtNum(item.parsed.y, 1)}M`,
            },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            border: { display: false },
            ticks: {
              color: isDarkMode() ? "#94A3B8" : "#64748B",
              font: { family: "JetBrains Mono", size: 9.5 },
            },
          },
          y: {
            display: false,
          },
        },
      },
    });
  }

  function renderAllCharts(data) {
    renderReservingBarChart(data);
    renderSbnCurveChart(data);
    renderSparklineChart(data);
  }

  // ------------------------------------------------------------------------
  // Render Bento Cards, KPIs, Narrative & Detail Tables
  // ------------------------------------------------------------------------
  function renderDashboard(data) {
    state.lastResult = data;

    const ifrs = data.ifrs17_valuation;
    const reserving = data.reserving;
    const baseRef = data.baseline_reference;
    const audit = data.audit_and_compliance;
    const mat = audit.materiality_assessment;
    const rbc = audit.ojk_rbc_solvency;
    const status = audit.audit_status;

    // 1. Global Audit Status Pill
    dom.valuationDatePill.textContent = `Val: ${data.metadata.valuation_date}`;
    dom.globalAuditPill.className = "status-badge-pill";
    if (status === "MATERIAL BREACH") {
      dom.globalAuditPill.classList.add("status-breach");
      dom.globalAuditText.textContent = "MATERIAL BREACH";
    } else if (status === "REVIEW REQUIRED") {
      dom.globalAuditPill.classList.add("status-review");
      dom.globalAuditText.textContent = "REVIEW REQUIRED";
    } else {
      dom.globalAuditPill.classList.add("status-pass");
      dom.globalAuditText.textContent = "PASS / COMPLIANT";
    }

    // 2. Row 1 Left Footer Metrics
    dom.heroTotalPaid.textContent = `IDR ${fmtNum(reserving.total_paid_to_date, 0)}M`;
    dom.heroTotalIbnr.textContent = `IDR ${fmtNum(reserving.total_undiscounted_ibnr_shocked, 0)}M`;
    dom.heroMackSe.textContent = `IDR ${fmtNum(reserving.mack_total_se, 0)}M (${fmtNum(reserving.mack_cv_pct, 1)}%)`;
    dom.heroDuration.textContent = `${fmtNum(ifrs.bel_duration_years, 2)} yrs`;

    // 3. Row 1 Right: Executive Liability Summary
    const fcf = ifrs.fulfillment_cash_flows_fcf;
    const baseFcf = baseRef.fulfillment_cash_flows_fcf;
    const fcfPctDelta = baseFcf > 0 ? ((fcf - baseFcf) / baseFcf) * 100.0 : 0.0;

    dom.kpiFcfValue.textContent = fmtNum(fcf, 2);
    dom.kpiBelSub.textContent = fmtNum(ifrs.bel, 2);
    dom.kpiRaConfSub.textContent = `${fmtNum(ifrs.ra_confidence_level_pct, 0)}%`;
    dom.kpiRaSub.textContent = fmtNum(ifrs.risk_adjustment, 2);

    dom.kpiFcfDelta.className = "delta-pill mono";
    if (Math.abs(fcfPctDelta) < 0.05) {
      dom.kpiFcfDelta.classList.add("delta-neutral");
      dom.kpiFcfDelta.textContent = "0.0% Baseline";
    } else if (fcfPctDelta > 0) {
      dom.kpiFcfDelta.classList.add("delta-warning");
      dom.kpiFcfDelta.textContent = `↗ +${fmtNum(fcfPctDelta, 2)}%`;
    } else {
      dom.kpiFcfDelta.classList.add("delta-positive");
      dom.kpiFcfDelta.textContent = `↘ ${fmtNum(fcfPctDelta, 2)}%`;
    }

    // Sub-Card 1: CSM + Dot Matrix
    const csm = ifrs.csm;
    if (csm.is_onerous_cohort) {
      dom.kpiCsmValue.textContent = `-${fmtNum(csm.loss_component, 1)}`;
      dom.csmStatusTag.textContent = "ONEROUS";
      dom.kpiCsmFoot.textContent = `Loss Component: IDR ${fmtNum(csm.loss_component, 1)}M`;
      renderDotMatrix(dom.csmDotMatrix, 18, "dot-rose");
    } else {
      dom.kpiCsmValue.textContent = fmtNum(csm.closing_csm_year1, 1);
      dom.csmStatusTag.textContent = "PROFITABLE";
      dom.kpiCsmFoot.textContent = `Release Y1: IDR ${fmtNum(csm.year1_csm_release, 1)}M`;
      const csmRatio = csm.initial_csm > 0 ? csm.closing_csm_year1 / csm.initial_csm : 0.7;
      renderDotMatrix(dom.csmDotMatrix, Math.round(csmRatio * 20), "dot-emerald");
    }

    // Sub-Card 2: OJK RBC Solvency + Dot Matrix
    const rbcPct = rbc.scenario_rbc_pct;
    dom.kpiRbcValue.textContent = `${fmtNum(rbcPct, 1)}%`;
    const rbcDots = Math.min(20, Math.max(2, Math.round((rbcPct / 240) * 20)));
    if (rbcPct < rbc.ojk_minimum_rbc_pct) {
      dom.rbcStatusTag.textContent = "BREACH";
      dom.kpiRbcFoot.textContent = `Below OJK 120% (${fmtSigned(rbcPct - 120, 1)}% pts)`;
      renderDotMatrix(dom.rbcDotMatrix, rbcDots, "dot-rose");
    } else if (rbcPct < rbc.internal_target_rbc_pct) {
      dom.rbcStatusTag.textContent = "WARNING";
      dom.kpiRbcFoot.textContent = `Above 120% · Below 150% Target`;
      renderDotMatrix(dom.rbcDotMatrix, rbcDots, "dot-coral");
    } else {
      dom.rbcStatusTag.textContent = "COMPLIANT";
      dom.kpiRbcFoot.textContent = `+${fmtNum(rbcPct - rbc.ojk_minimum_rbc_pct, 1)}% pts vs 120% Floor`;
      renderDotMatrix(dom.rbcDotMatrix, rbcDots, "dot-emerald");
    }

    // 4. Row 2 Middle: Compact Roll-Forward Summary & SBN Shift Badge
    const rf = data.ifrs17_roll_forward;
    const sumCat = (cat) =>
      rf.filter((r) => r.category === cat).reduce((acc, r) => acc + r.total_liability, 0);

    dom.rfMiniOpening.textContent = fmtNum(sumCat("opening"), 1);
    dom.rfMiniServiceExp.textContent = fmtSigned(sumCat("service_expense"), 1);
    dom.rfMiniIfie.textContent = fmtSigned(sumCat("ifie"), 1);
    dom.rfMiniClaimsPaid.textContent = fmtSigned(sumCat("cash_flow"), 1);
    dom.rfMiniClosing.textContent = fmtNum(sumCat("closing"), 1);

    const discShift = Number(data.parameters.discount_rate_shift_bps);
    dom.sbnShiftBadge.textContent = `${discShift > 0 ? "+" : ""}${discShift} bps`;

    // 5. Row 2 Right: Executive Health Narrative
    const belDeltaPct =
      baseRef.bel > 0 ? ((ifrs.bel - baseRef.bel) / baseRef.bel) * 100.0 : 0.0;

    dom.narrativeBadge.className = "narrative-tag mono";
    if (status === "MATERIAL BREACH") {
      dom.narrativeBadge.classList.add("tag-rose");
      dom.narrativeBadge.textContent = "MATERIAL BREACH";
      if (!rbc.is_ojk_compliant) {
        dom.narrativeHeadline.textContent = `Solvency breach triggered — OJK RBC fell to ${fmtNum(rbcPct, 1)}% below the 120% statutory floor.`;
      } else if (csm.is_onerous_cohort) {
        dom.narrativeHeadline.textContent = `Onerous cohort detected — Loss Component of IDR ${fmtNum(csm.loss_component, 1)}M requires P&L recognition.`;
      } else {
        dom.narrativeHeadline.textContent = `Reserve deviation breaches materiality — BEL shifted by ${fmtSigned(belDeltaPct, 1)}%.`;
      }
      dom.narrativeSubtext.textContent = `FCF variance of IDR ${fmtSigned(mat.variances.fcf_variance_idr, 1)}M (${fmtNum(mat.variances.fcf_variance_pct_of_equity, 2)}% of Equity) exceeds audit corridor.`;
    } else if (status === "REVIEW REQUIRED") {
      dom.narrativeBadge.classList.add("tag-coral");
      dom.narrativeBadge.textContent = "REVIEW REQUIRED";
      dom.narrativeHeadline.textContent = `Reserve deviation requires audit review — BEL moved by ${fmtSigned(belDeltaPct, 1)}% (RBC ${fmtNum(rbcPct, 1)}%).`;
      dom.narrativeSubtext.textContent = `Escalate assumption calibration and AvE back-testing to the Appointed Actuary prior to close.`;
    } else {
      dom.narrativeBadge.textContent = "SOLVENT & COMPLIANT";
      dom.narrativeHeadline.textContent = `Your insurance portfolio remains solvent this period — RBC at ${fmtNum(rbcPct, 1)}%.`;
      dom.narrativeSubtext.textContent = `All IFRS 17 liability components (BEL, RA, CSM) sit cleanly within Big-4 materiality and OJK thresholds.`;
    }

    // 6. Render All Charts
    renderAllCharts(data);

    // 7. Render Full Detail Tables
    renderRollForwardTable(rf);
    renderCsmScheduleTable(csm);
    renderCashFlowScheduleTable(ifrs);
    renderTriangleMatrix(data);
    renderAyDiagnosticsTable(reserving);
    renderOjkAndMateriality(rbc, mat);
    renderAuditFindings(audit.audit_findings);
  }

  function renderRollForwardTable(rf) {
    dom.rollForwardBody.innerHTML = rf
      .map((row) => {
        const isBal = row.category === "opening" || row.category === "closing";
        return `
          <tr class="${isBal ? "row-balance" : ""}">
            <td>${row.line_item}</td>
            <td class="num">${fmtNum(row.bel, 2)}</td>
            <td class="num">${fmtNum(row.risk_adjustment, 2)}</td>
            <td class="num">${fmtNum(row.csm, 2)}</td>
            <td class="num">${fmtNum(row.total_liability, 2)}</td>
          </tr>
        `;
      })
      .join("");
  }

  function renderCsmScheduleTable(csm) {
    dom.csmAccretionPill.textContent = `Locked-in: ${fmtNum(csm.locked_in_accretion_rate_pct, 2)}%`;
    dom.csmScheduleBody.innerHTML = csm.amortization_schedule
      .map(
        (s) => `
          <tr>
            <td class="mono">Year ${s.projection_year}</td>
            <td class="num">${fmtNum(s.opening_csm, 2)}</td>
            <td class="num">${fmtNum(s.interest_accretion, 2)}</td>
            <td class="num">-${fmtNum(s.csm_release, 2)}</td>
            <td class="num"><strong>${fmtNum(s.closing_csm, 2)}</strong></td>
          </tr>
        `
      )
      .join("");
  }

  function renderCashFlowScheduleTable(ifrs) {
    dom.discountBenefitPill.textContent = `Disc. Benefit: ${fmtNum(ifrs.discounting_impact, 1)}M`;
    dom.cashFlowScheduleBody.innerHTML = ifrs.cash_flow_schedule
      .map(
        (c) => `
          <tr>
            <td class="mono">${c.calendar_year}</td>
            <td class="num">${fmtNum(c.discount_rate_pct, 2)}%</td>
            <td class="num">${fmtNum(c.discount_factor, 4)}</td>
            <td class="num">${fmtNum(c.undiscounted_cash_flow, 2)}</td>
            <td class="num"><strong>${fmtNum(c.discounted_bel_contribution, 2)}</strong></td>
          </tr>
        `
      )
      .join("");
  }

  function renderTriangleMatrix(data) {
    const years = data.line_of_business.accident_years;
    const devs = data.line_of_business.development_periods;
    const sq = data.reserving.projected_triangle_square;
    const n = years.length;

    dom.triangleHead.innerHTML = `
      <tr>
        <th>AY \\ Dev</th>
        ${devs.map((d) => `<th class="num">Dev ${d}</th>`).join("")}
      </tr>
    `;

    dom.triangleBody.innerHTML = years
      .map((yr, i) => {
        const cells = sq[i]
          .map((val, j) => {
            const isProjected = j >= n - i;
            const cls = isProjected ? "num cell-proj" : "num cell-hist";
            return `<td class="${cls}">${fmtNum(val, 0)}</td>`;
          })
          .join("");
        return `<tr><td class="cell-ay mono">${yr}</td>${cells}</tr>`;
      })
      .join("");
  }

  function renderAyDiagnosticsTable(reserving) {
    dom.mackCvBadge.textContent = `Mack CV: ${fmtNum(reserving.mack_cv_pct, 2)}%`;
    dom.ayDiagnosticsBody.innerHTML = reserving.accident_year_breakdown
      .map(
        (ay) => `
          <tr>
            <td class="mono"><strong>${ay.accident_year}</strong></td>
            <td class="num">${fmtNum(ay.earned_premium, 0)}</td>
            <td class="num">${fmtNum(ay.paid_to_date, 0)}</td>
            <td class="num">${fmtNum(ay.case_reserves, 0)}</td>
            <td class="num">${fmtNum(ay.cdf, 4)}</td>
            <td class="num">${fmtNum(ay.cl_ibnr, 0)}</td>
            <td class="num">${fmtNum(ay.bf_ibnr, 0)}</td>
            <td class="num"><strong>${fmtNum(ay.shocked_ibnr, 0)}</strong></td>
            <td class="num">${fmtNum(ay.mack_se, 0)}</td>
          </tr>
        `
      )
      .join("");
  }

  function renderOjkAndMateriality(rbc, mat) {
    dom.ojkComplianceBadge.textContent = rbc.compliance_status.replace(/_/g, " ");
    const rbcColorClass = !rbc.is_ojk_compliant
      ? "val-rose"
      : rbc.scenario_rbc_pct < rbc.internal_target_rbc_pct
      ? "val-coral"
      : "val-emerald";

    dom.ojkMetricsGrid.innerHTML = `
      <div class="metric-tile">
        <span class="metric-tile-label">Scenario OJK RBC Ratio</span>
        <span class="metric-tile-val mono ${rbcColorClass}">${fmtNum(rbc.scenario_rbc_pct, 2)}%</span>
      </div>
      <div class="metric-tile">
        <span class="metric-tile-label">Baseline RBC vs Change</span>
        <span class="metric-tile-val mono">${fmtNum(rbc.baseline_rbc_pct, 2)}% (${fmtSigned(rbc.rbc_change_pct_pts, 2)} pts)</span>
      </div>
      <div class="metric-tile">
        <span class="metric-tile-label">Solvency Margin (KYD - Liab)</span>
        <span class="metric-tile-val mono">IDR ${fmtNum(rbc.scenario_solvency_margin, 1)}M</span>
      </div>
      <div class="metric-tile">
        <span class="metric-tile-label">Total MMBR Capital Charge</span>
        <span class="metric-tile-val mono">IDR ${fmtNum(rbc.scenario_mmbr.total_mmbr, 1)}M</span>
      </div>
      <div class="metric-tile">
        <span class="metric-tile-label">Insurance Risk MMBR</span>
        <span class="metric-tile-val mono">IDR ${fmtNum(rbc.scenario_mmbr.insurance_risk, 1)}M</span>
      </div>
      <div class="metric-tile">
        <span class="metric-tile-label">${rbc.capital_shortfall_to_120_pct > 0 ? "Capital Shortfall to 120%" : "Excess Buffer Above 120%"}</span>
        <span class="metric-tile-val mono ${rbc.capital_shortfall_to_120_pct > 0 ? "val-rose" : "val-emerald"}">
          IDR ${fmtNum(rbc.capital_shortfall_to_120_pct > 0 ? rbc.capital_shortfall_to_120_pct : rbc.excess_solvency_above_120_pct, 1)}M
        </span>
      </div>
    `;

    const v = mat.variances;
    const t = mat.thresholds;
    const varColor =
      Math.abs(v.fcf_variance_idr) >= t.binding_overall_materiality_idr
        ? "val-rose"
        : Math.abs(v.fcf_variance_idr) >= t.performance_materiality_idr
        ? "val-coral"
        : "val-emerald";

    dom.materialityMetricsGrid.innerHTML = `
      <div class="metric-tile">
        <span class="metric-tile-label">Net FCF Variance vs Baseline</span>
        <span class="metric-tile-val mono ${varColor}">IDR ${fmtSigned(v.fcf_variance_idr, 2)}M</span>
      </div>
      <div class="metric-tile">
        <span class="metric-tile-label">Binding Overall Materiality</span>
        <span class="metric-tile-val mono">IDR ${fmtNum(t.binding_overall_materiality_idr, 1)}M</span>
      </div>
      <div class="metric-tile">
        <span class="metric-tile-label">Variance % of Equity (5% Cap)</span>
        <span class="metric-tile-val mono">${fmtNum(v.fcf_variance_pct_of_equity, 2)}%</span>
      </div>
      <div class="metric-tile">
        <span class="metric-tile-label">Variance % of Tech. Liab (3% Cap)</span>
        <span class="metric-tile-val mono">${fmtNum(v.fcf_variance_pct_of_tech_liab, 2)}%</span>
      </div>
      <div class="metric-tile">
        <span class="metric-tile-label">BEL Variance</span>
        <span class="metric-tile-val mono">IDR ${fmtSigned(v.bel_variance_idr, 2)}M</span>
      </div>
      <div class="metric-tile">
        <span class="metric-tile-label">Risk Adjustment Variance</span>
        <span class="metric-tile-val mono">IDR ${fmtSigned(v.ra_variance_idr, 2)}M</span>
      </div>
    `;
  }

  function renderAuditFindings(findings) {
    dom.findingsCountBadge.textContent = `${findings.length} ${findings.length === 1 ? "Finding" : "Findings"}`;
    dom.auditFindingsList.innerHTML = findings
      .map((f) => {
        const sev = String(f.severity || "INFO").toLowerCase();
        return `
          <div class="finding-card sev-${sev}">
            <div class="finding-top">
              <span class="finding-id mono">${f.finding_id} · ${f.category}</span>
              <span class="finding-sev mono sev-badge-${sev}">${f.severity}</span>
            </div>
            <div class="finding-title">${f.title}</div>
            <p class="finding-text">${f.observation}</p>
            <div class="finding-rec"><strong>Recommendation:</strong> ${f.recommendation}</div>
            <div class="finding-ref mono">Ref: ${f.regulatory_reference}</div>
          </div>
        `;
      })
      .join("");
  }

  // ------------------------------------------------------------------------
  // Client-Side Actuarial Engine Integration (Zero Backend Calls)
  // ------------------------------------------------------------------------
  function loadReferenceData() {
    if (!window.ActuarialEngine) {
      showToast("ActuarialEngine script failed to load.");
      return;
    }
    const data = window.ActuarialEngine.getLines();
    state.sbnCurve = data.sbn_yield_curve;

    if (Array.isArray(data.lines_of_business) && data.lines_of_business.length > 0) {
      dom.lobSelect.innerHTML = data.lines_of_business
        .map((l) => `<option value="${l.id}">${l.name}</option>`)
        .join("");
    }
  }

  function evaluateScenario() {
    try {
      if (!window.ActuarialEngine) {
        throw new Error("ActuarialEngine not initialized");
      }
      const data = window.ActuarialEngine.evaluate(getPayload());
      renderDashboard(data);
    } catch (err) {
      console.error(err);
      showToast(`Valuation error: ${err.message}`);
    }
  }

  function scheduleEvaluate() {
    updateSliderLabels();
    clearTimeout(state.debounceTimer);
    state.debounceTimer = setTimeout(evaluateScenario, 45);
  }

  // ------------------------------------------------------------------------
  // Client-Side CSV Working Papers Export (Blob + text/csv)
  // ------------------------------------------------------------------------
  function csvCell(val) {
    const str = val === null || val === undefined ? "" : String(val);
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }

  function exportCsvWorkingPapers() {
    try {
      const result = state.lastResult || window.ActuarialEngine.evaluate(getPayload());
      const rows = [];
      const push = (arr) => rows.push(arr.map(csvCell).join(","));

      const ifrs = result.ifrs17_valuation;
      const audit = result.audit_and_compliance;
      const rbc = audit.ojk_rbc_solvency;
      const p = result.parameters;

      push(["IFRS 17 (PSAK 117) Actuarial Valuation & Audit Working Papers"]);
      push(["Line of Business", result.line_of_business.name]);
      push(["Measurement Model", result.line_of_business.measurement_model]);
      push(["Valuation Date", result.metadata.valuation_date]);
      push(["Currency", result.metadata.currency]);
      push(["Audit Opinion Status", audit.audit_status]);
      push(["OJK RBC Ratio (%)", rbc.scenario_rbc_pct]);
      push(["OJK Compliance Status", rbc.compliance_status]);
      push([]);

      push(["Stress-Test Assumptions"]);
      push(["Parameter", "Scenario Value", "Baseline Value"]);
      push(["BF Credibility Weight (%)", (p.method_weight_bf * 100).toFixed(1) + "%", "30.0%"]);
      push(["Claim Inflation Shock (bps)", p.claim_inflation_bps, 0]);
      push(["SBN Discount Curve Shift (bps)", p.discount_rate_shift_bps, 0]);
      push(["Lapse Rate Shock (% pts)", p.lapse_shock_pct, 0]);
      push(["RA Confidence Level (%)", (p.ra_confidence_level * 100).toFixed(1) + "%", "75.0%"]);
      push([]);

      push(["IFRS 17 Liability Roll-Forward Disclosure Matrix (IDR Millions)"]);
      push(["Line Item", "BEL", "Risk Adjustment", "CSM", "Total Liability"]);
      result.ifrs17_roll_forward.forEach((row) => {
        push([
          row.line_item,
          row.bel,
          row.risk_adjustment,
          row.csm,
          row.total_liability,
        ]);
      });
      push([]);

      push(["Accident-Year Reserving & Mack (1993) Diagnostics (IDR Millions)"]);
      push([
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
      ]);
      result.reserving.accident_year_breakdown.forEach((ay) => {
        push([
          ay.accident_year,
          ay.earned_premium,
          ay.paid_to_date,
          ay.case_reserves,
          ay.cdf,
          ay.cl_ibnr,
          ay.bf_ibnr,
          ay.shocked_ibnr,
          ay.shocked_ultimate,
          ay.mack_se,
        ]);
      });
      push([]);

      push(["Projected Loss Development Triangle - Full Square (IDR Millions)"]);
      push([
        "Accident Year",
        ...result.line_of_business.development_periods.map((d) => `Dev ${d}`),
      ]);
      result.line_of_business.accident_years.forEach((yr, i) => {
        push([yr, ...result.reserving.projected_triangle_square[i]]);
      });
      push([]);

      push(["Executive Valuation Summary (IDR Millions)"]);
      push(["Metric", "Scenario", "Baseline"]);
      push(["Best Estimate Liabilities (BEL)", ifrs.bel, result.baseline_reference.bel]);
      push([
        "Risk Adjustment (RA)",
        ifrs.risk_adjustment,
        result.baseline_reference.risk_adjustment,
      ]);
      push([
        "Fulfillment Cash Flows (FCF)",
        ifrs.fulfillment_cash_flows_fcf,
        result.baseline_reference.fulfillment_cash_flows_fcf,
      ]);
      push([
        "Closing CSM (Year 1)",
        ifrs.csm.closing_csm_year1,
        result.baseline_reference.closing_csm_year1,
      ]);
      push([
        "Total IFRS 17 Liability",
        ifrs.total_ifrs17_liability,
        result.baseline_reference.total_ifrs17_liability,
      ]);

      const csvContent = "\uFEFF" + rows.join("\r\n");
      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const lobId = result.line_of_business.id;
      const valDate = result.metadata.valuation_date;
      const filename = `IFRS17_Valuation_${lobId}_${valDate}.csv`;

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);

      showToast(`Downloaded ${filename}`);
    } catch (err) {
      console.error(err);
      showToast(`CSV export error: ${err.message}`);
    }
  }

  // ------------------------------------------------------------------------
  // Client-Side Multi-Page A4 PDF Audit Review Memo (jsPDF + autoTable)
  // ------------------------------------------------------------------------
  function generateAuditMemoPdf() {
    try {
      if (!window.jspdf || !window.jspdf.jsPDF) {
        throw new Error("jsPDF library not loaded. Please check your internet connection.");
      }

      dom.generatePdfBtn.disabled = true;
      dom.pdfBtnLabel.textContent = "Compiling A4 PDF…";

      const data = state.lastResult || window.ActuarialEngine.evaluate(getPayload());
      const ifrs = data.ifrs17_valuation;
      const csm = ifrs.csm;
      const reserving = data.reserving;
      const baseRef = data.baseline_reference;
      const audit = data.audit_and_compliance;
      const mat = audit.materiality_assessment;
      const rbc = audit.ojk_rbc_solvency;
      const params = data.parameters;

      const { jsPDF } = window.jspdf;
      const doc = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
      const pageW = doc.internal.pageSize.getWidth();
      const pageH = doc.internal.pageSize.getHeight();
      const margin = 14;
      const contentW = pageW - margin * 2;

      // Brand Colors
      const C_SLATE = [15, 23, 42];
      const C_DARK = [30, 41, 59];
      const C_MUTED = [100, 116, 139];
      const C_BORDER = [226, 232, 240];
      const C_LIGHT_BG = [248, 250, 252];
      const C_EMERALD = [22, 163, 74];
      const C_EMERALD_SOFT = [236, 253, 245];
      const C_AMBER = [217, 119, 6];
      const C_AMBER_SOFT = [255, 251, 235];
      const C_ROSE = [225, 29, 72];
      const C_ROSE_SOFT = [255, 241, 242];

      function sectionHeader(numStr, title, yPos) {
        doc.setFillColor(...C_SLATE);
        doc.rect(margin, yPos, 2.5, 5.5, "F");
        doc.setFont("helvetica", "bold");
        doc.setFontSize(10.5);
        doc.setTextColor(...C_SLATE);
        doc.text(`${numStr}  ${title}`, margin + 5, yPos + 4.3);
        doc.setDrawColor(...C_BORDER);
        doc.setLineWidth(0.3);
        doc.line(margin, yPos + 6.8, pageW - margin, yPos + 6.8);
        return yPos + 10;
      }

      // ====================================================================
      // PAGE 1: OFFICIAL HEADER, AUDIT OPINION, ASSUMPTIONS & VALUATION KPIs
      // ====================================================================
      // Top Official Letterhead Banner
      doc.setFillColor(...C_SLATE);
      doc.rect(0, 0, pageW, 34, "F");
      doc.setFillColor(...C_EMERALD);
      doc.rect(0, 34, pageW, 1.5, "F");

      doc.setFont("helvetica", "bold");
      doc.setFontSize(7.5);
      doc.setTextColor(74, 222, 128);
      doc.text("INDEPENDENT ACTUARIAL VALUATION & FINANCIAL AUDIT REVIEW MEMO", margin, 10);

      doc.setFontSize(15);
      doc.setTextColor(255, 255, 255);
      doc.text("IFRS 17 (PSAK 117) & OJK RBC Audit Report", margin, 18.5);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(8.5);
      doc.setTextColor(203, 213, 225);
      doc.text(
        `Portfolio: ${data.line_of_business.name}  |  Model: ${data.line_of_business.measurement_model}`,
        margin,
        25.5
      );
      doc.text(
        `Valuation Date: ${data.metadata.valuation_date}  |  Currency: ${data.metadata.currency}  |  Framework: ${data.metadata.regulatory_framework}`,
        margin,
        30.5
      );

      let y = 41;

      // Audit Opinion Status Callout Box
      const isBreach = audit.audit_status === "MATERIAL BREACH";
      const isReview = audit.audit_status === "REVIEW REQUIRED";
      const boxBg = isBreach ? C_ROSE_SOFT : isReview ? C_AMBER_SOFT : C_EMERALD_SOFT;
      const boxAccent = isBreach ? C_ROSE : isReview ? C_AMBER : C_EMERALD;

      doc.setFillColor(...boxBg);
      doc.setDrawColor(...boxAccent);
      doc.setLineWidth(0.45);
      doc.roundedRect(margin, y, contentW, 24, 2.5, 2.5, "FD");
      doc.setFillColor(...boxAccent);
      doc.rect(margin, y, 3, 24, "F");

      doc.setFont("helvetica", "bold");
      doc.setFontSize(8);
      doc.setTextColor(...boxAccent);
      doc.text("AUDIT OPINION & SOLVENCY CLASSIFICATION", margin + 6, y + 6);

      doc.setFontSize(12);
      doc.setTextColor(...C_SLATE);
      doc.text(
        `${audit.audit_status}  —  OJK RBC: ${fmtNum(rbc.scenario_rbc_pct, 2)}% (${rbc.compliance_status.replace(/_/g, " ")})`,
        margin + 6,
        y + 12.5
      );

      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(...C_DARK);
      const summaryLine = `Fulfillment Cash Flows (BEL + RA) stand at IDR ${fmtNum(
        ifrs.fulfillment_cash_flows_fcf,
        2
      )}M (${fmtSigned(mat.variances.fcf_variance_idr, 2)}M vs. baseline; ${fmtNum(
        mat.variances.fcf_variance_pct_of_equity,
        2
      )}% of Equity vs. 5.0% materiality cap). Closing CSM: IDR ${fmtNum(
        csm.closing_csm_year1,
        2
      )}M${csm.is_onerous_cohort ? ` (ONEROUS Loss Component: IDR ${fmtNum(csm.loss_component, 2)}M)` : ""}.`;
      const splitSummary = doc.splitTextToSize(summaryLine, contentW - 10);
      doc.text(splitSummary, margin + 6, y + 17.5);

      y += 30;

      // Section 1: Actuarial Assumptions vs Baseline
      y = sectionHeader("01", "Actuarial Stress-Test Assumptions vs. Baseline", y);
      doc.autoTable({
        startY: y,
        margin: { left: margin, right: margin },
        head: [["Actuarial Assumption Parameter", "Baseline Setting", "Evaluated Scenario", "Audit Deviation / Note"]],
        body: [
          [
            "Bornhuetter-Ferguson (BF) Credibility Weight",
            "30.0%",
            `${fmtNum(params.method_weight_bf * 100, 1)}%`,
            params.method_weight_bf === 0.3 ? "Aligned with baseline" : "Custom credibility blend",
          ],
          [
            "Superimposed Claim Inflation Shock",
            "0 bps",
            `${params.claim_inflation_bps > 0 ? "+" : ""}${params.claim_inflation_bps} bps`,
            params.claim_inflation_bps >= 300 ? "High severity stress" : params.claim_inflation_bps === 0 ? "No shock" : "Moderate adjustment",
          ],
          [
            "SBN Yield Curve Parallel Shift",
            "0 bps (SBN + 35 bps Illiq.)",
            `${params.discount_rate_shift_bps > 0 ? "+" : ""}${params.discount_rate_shift_bps} bps`,
            Math.abs(params.discount_rate_shift_bps) >= 100 ? "Material IFIE impact" : "Within normal corridor",
          ],
          [
            "Policy Lapse Rate Shock",
            "0.0% pts",
            `${params.lapse_shock_pct > 0 ? "+" : ""}${fmtNum(params.lapse_shock_pct, 1)}% pts (Eff: ${fmtNum(csm.effective_lapse_rate_pct, 1)}%)`,
            Math.abs(params.lapse_shock_pct) >= 10 ? "High persistency stress" : "Within normal corridor",
          ],
          [
            "Non-Financial Risk Adjustment Quantile",
            "75.0% (Log-Normal)",
            `${fmtNum(params.ra_confidence_level * 100, 1)}% (Log-Normal)`,
            params.ra_confidence_level < 0.7 ? "Below 70% market benchmark" : "Market-consistent quantile",
          ],
        ],
        theme: "grid",
        headStyles: { fillColor: C_SLATE, textColor: 255, fontSize: 8, fontStyle: "bold" },
        bodyStyles: { fontSize: 7.8, textColor: C_DARK, cellPadding: 2.3 },
        alternateRowStyles: { fillColor: C_LIGHT_BG },
      });

      y = doc.lastAutoTable.finalY + 8;

      // Section 2: Executive IFRS 17 Valuation & OJK Solvency Summary
      y = sectionHeader("02", "Executive IFRS 17 Valuation & OJK Solvency Summary (IDR Millions)", y);
      doc.autoTable({
        startY: y,
        margin: { left: margin, right: margin },
        head: [["Valuation / Solvency Metric", "Baseline", "Scenario", "Variance / Status"]],
        body: [
          ["Undiscounted Future Claim Cash Flows (IBNR)", fmtNum(reserving.total_blended_ibnr_unshocked, 2), fmtNum(ifrs.undiscounted_future_cash_flows, 2), fmtSigned(ifrs.undiscounted_future_cash_flows - reserving.total_blended_ibnr_unshocked, 2)],
          ["Discounting Impact (SBN + Illiquidity)", "—", fmtNum(ifrs.discounting_impact, 2), `Duration: ${fmtNum(ifrs.bel_duration_years, 2)} yrs`],
          ["Best Estimate Liabilities (BEL)", fmtNum(baseRef.bel, 2), fmtNum(ifrs.bel, 2), fmtSigned(mat.variances.bel_variance_idr, 2)],
          [`Non-Financial Risk Adjustment (RA @ ${fmtNum(ifrs.ra_confidence_level_pct, 0)}%)`, fmtNum(baseRef.risk_adjustment, 2), fmtNum(ifrs.risk_adjustment, 2), `${fmtNum(ifrs.risk_adjustment_pct_of_bel, 2)}% of BEL (Mack CV ${fmtNum(reserving.mack_cv_pct, 2)}%)`],
          ["Fulfillment Cash Flows (FCF = BEL + RA)", fmtNum(baseRef.fulfillment_cash_flows_fcf, 2), fmtNum(ifrs.fulfillment_cash_flows_fcf, 2), `${fmtSigned(mat.variances.fcf_variance_idr, 2)} (${fmtNum(mat.variances.fcf_variance_pct_of_equity, 2)}% Eq.)`],
          ["Contractual Service Margin (Year 1 Closing)", fmtNum(baseRef.closing_csm_year1, 2), fmtNum(csm.closing_csm_year1, 2), csm.is_onerous_cohort ? `ONEROUS Loss: ${fmtNum(csm.loss_component, 2)}` : `Y1 Release: ${fmtNum(csm.year1_csm_release, 2)}`],
          ["Total IFRS 17 Insurance Contract Liability", fmtNum(baseRef.total_ifrs17_liability, 2), fmtNum(ifrs.total_ifrs17_liability, 2), fmtSigned(mat.variances.total_ifrs17_liability_variance_idr, 2)],
          ["OJK RBC Solvency Ratio (Min 120% Floor)", `${fmtNum(rbc.baseline_rbc_pct, 2)}%`, `${fmtNum(rbc.scenario_rbc_pct, 2)}%`, `${fmtSigned(rbc.rbc_change_pct_pts, 2)}% pts (${rbc.is_ojk_compliant ? "COMPLIANT" : "BREACH"})`],
          ["Binding Overall Audit Materiality", "5% Eq / 3% Tech Liab", fmtNum(mat.thresholds.binding_overall_materiality_idr, 2), `Perf. Mat: ${fmtNum(mat.thresholds.performance_materiality_idr, 2)}`],
        ],
        theme: "grid",
        headStyles: { fillColor: C_SLATE, textColor: 255, fontSize: 8, fontStyle: "bold" },
        bodyStyles: { fontSize: 7.8, textColor: C_DARK, cellPadding: 2.3 },
        columnStyles: {
          1: { halign: "right", font: "courier" },
          2: { halign: "right", font: "courier", fontStyle: "bold" },
          3: { halign: "right", font: "courier" },
        },
        alternateRowStyles: { fillColor: C_LIGHT_BG },
        didParseCell(hook) {
          if (hook.section === "body" && (hook.row.index === 4 || hook.row.index === 6)) {
            hook.cell.styles.fontStyle = "bold";
            hook.cell.styles.fillColor = [241, 245, 249];
          }
        },
      });

      // ====================================================================
      // PAGE 2: IFRS 17 ROLL-FORWARD, PROJECTED TRIANGLE & AY DIAGNOSTICS
      // ====================================================================
      doc.addPage();
      y = 18;

      y = sectionHeader("03", "IFRS 17 Liability Roll-Forward Disclosure Matrix (IDR Millions)", y);
      doc.autoTable({
        startY: y,
        margin: { left: margin, right: margin },
        head: [["Liability Movement Component", "BEL", "Risk Adjustment", "CSM", "Total Liability"]],
        body: data.ifrs17_roll_forward.map((r) => [
          r.line_item,
          fmtNum(r.bel, 2),
          fmtNum(r.risk_adjustment, 2),
          fmtNum(r.csm, 2),
          fmtNum(r.total_liability, 2),
        ]),
        theme: "grid",
        headStyles: { fillColor: C_SLATE, textColor: 255, fontSize: 7.8, fontStyle: "bold" },
        bodyStyles: { fontSize: 7.5, textColor: C_DARK, cellPadding: 2.1 },
        columnStyles: {
          1: { halign: "right", font: "courier" },
          2: { halign: "right", font: "courier" },
          3: { halign: "right", font: "courier" },
          4: { halign: "right", font: "courier", fontStyle: "bold" },
        },
        didParseCell(hook) {
          if (hook.section === "body") {
            const cat = data.ifrs17_roll_forward[hook.row.index].category;
            if (cat === "opening" || cat === "closing") {
              hook.cell.styles.fontStyle = "bold";
              hook.cell.styles.fillColor = [241, 245, 249];
            }
          }
        },
      });

      y = doc.lastAutoTable.finalY + 8;

      // Section 4: Projected Loss Development Triangle (Full Square)
      y = sectionHeader("04", "Projected Loss Development Triangle — Full Square (IDR Millions)", y);
      const years = data.line_of_business.accident_years;
      const devs = data.line_of_business.development_periods;
      const sq = reserving.projected_triangle_square;
      const nTri = years.length;

      doc.autoTable({
        startY: y,
        margin: { left: margin, right: margin },
        head: [["AY \\ Dev", ...devs.map((d) => `D${d}`)]],
        body: years.map((yr, i) => [String(yr), ...sq[i].map((v) => fmtNum(v, 0))]),
        theme: "grid",
        headStyles: { fillColor: C_SLATE, textColor: 255, fontSize: 6.8, halign: "right" },
        bodyStyles: { fontSize: 6.5, font: "courier", halign: "right", cellPadding: 1.6, textColor: C_DARK },
        columnStyles: {
          0: { halign: "left", fontStyle: "bold", fillColor: C_LIGHT_BG },
        },
        didParseCell(hook) {
          if (hook.section === "body" && hook.column.index > 0) {
            const i = hook.row.index;
            const j = hook.column.index - 1;
            if (j >= nTri - i) {
              hook.cell.styles.fillColor = C_EMERALD_SOFT;
              hook.cell.styles.textColor = [21, 128, 61];
              hook.cell.styles.fontStyle = "bold";
            }
          }
        },
      });

      y = doc.lastAutoTable.finalY + 8;

      // Section 5: Accident-Year Reserving & Mack (1993) Diagnostics
      y = sectionHeader("05", "Accident-Year Reserving & Mack (1993) Standard Error Diagnostics", y);
      doc.autoTable({
        startY: y,
        margin: { left: margin, right: margin },
        head: [["Acc. Yr", "Earned Prem.", "Paid to Date", "Case Res.", "CDF", "CL IBNR", "BF IBNR", "Shocked IBNR", "Mack SE"]],
        body: reserving.accident_year_breakdown.map((ay) => [
          String(ay.accident_year),
          fmtNum(ay.earned_premium, 0),
          fmtNum(ay.paid_to_date, 0),
          fmtNum(ay.case_reserves, 0),
          fmtNum(ay.cdf, 4),
          fmtNum(ay.cl_ibnr, 0),
          fmtNum(ay.bf_ibnr, 0),
          fmtNum(ay.shocked_ibnr, 0),
          fmtNum(ay.mack_se, 0),
        ]),
        theme: "grid",
        headStyles: { fillColor: C_SLATE, textColor: 255, fontSize: 7, halign: "right" },
        bodyStyles: { fontSize: 6.8, font: "courier", halign: "right", cellPadding: 1.7, textColor: C_DARK },
        columnStyles: {
          0: { halign: "left", fontStyle: "bold" },
          7: { fontStyle: "bold" },
        },
        alternateRowStyles: { fillColor: C_LIGHT_BG },
      });

      // ====================================================================
      // PAGE 3: OJK SOLVENCY BREAKDOWN, CSM SCHEDULE & AUDIT RECOMMENDATIONS
      // ====================================================================
      doc.addPage();
      y = 18;

      y = sectionHeader("06", "OJK POJK 71/POJK.05/2016 Solvency (RBC) & MMBR Capital Breakdown", y);
      doc.autoTable({
        startY: y,
        margin: { left: margin, right: margin },
        head: [["OJK Statutory Solvency Component (IDR Millions)", "Baseline", "Scenario", "Impact / Note"]],
        body: [
          ["Admitted Assets (Kekayaan Yang Diperkenankan / KYD)", fmtNum(rbc.admitted_assets_kyd, 2), fmtNum(rbc.admitted_assets_kyd, 2), "Statutory baseline"],
          ["Total Liabilities (incl. Technical Reserve FCF)", fmtNum(rbc.baseline_total_liabilities, 2), fmtNum(rbc.scenario_total_liabilities, 2), fmtSigned(rbc.technical_reserve_fcf_delta, 2)],
          ["Solvency Margin (Tingkat Solvabilitas = KYD - Liab)", fmtNum(rbc.baseline_solvency_margin, 2), fmtNum(rbc.scenario_solvency_margin, 2), fmtSigned(rbc.scenario_solvency_margin - rbc.baseline_solvency_margin, 2)],
          ["MMBR — Credit, Liquidity, Market & Operational Risk", fmtNum(rbc.baseline_mmbr.credit_risk + rbc.baseline_mmbr.liquidity_risk + rbc.baseline_mmbr.market_risk + rbc.baseline_mmbr.operational_risk, 2), fmtNum(rbc.scenario_mmbr.credit_risk + rbc.scenario_mmbr.liquidity_risk + rbc.scenario_mmbr.market_risk + rbc.scenario_mmbr.operational_risk, 2), "Fixed non-insurance charge"],
          ["MMBR — Insurance Risk Charge (Base + 12% FCF)", fmtNum(rbc.baseline_mmbr.insurance_risk, 2), fmtNum(rbc.scenario_mmbr.insurance_risk, 2), fmtSigned(rbc.scenario_mmbr.insurance_risk - rbc.baseline_mmbr.insurance_risk, 2)],
          ["Total MMBR Capital Requirement", fmtNum(rbc.baseline_mmbr.total_mmbr, 2), fmtNum(rbc.scenario_mmbr.total_mmbr, 2), fmtSigned(rbc.scenario_mmbr.total_mmbr - rbc.baseline_mmbr.total_mmbr, 2)],
          ["Risk-Based Capital (RBC) Ratio (%)", `${fmtNum(rbc.baseline_rbc_pct, 2)}%`, `${fmtNum(rbc.scenario_rbc_pct, 2)}%`, `${fmtSigned(rbc.rbc_change_pct_pts, 2)}% pts (Min: 120%)`],
          [rbc.capital_shortfall_to_120_pct > 0 ? "Capital Shortfall to Restore 120% Floor" : "Excess Solvency Buffer Above 120% Floor", "—", fmtNum(rbc.capital_shortfall_to_120_pct > 0 ? rbc.capital_shortfall_to_120_pct : rbc.excess_solvency_above_120_pct, 2), rbc.is_ojk_compliant ? "Above OJK floor" : "Action required"],
        ],
        theme: "grid",
        headStyles: { fillColor: C_SLATE, textColor: 255, fontSize: 7.8, fontStyle: "bold" },
        bodyStyles: { fontSize: 7.5, textColor: C_DARK, cellPadding: 2.0 },
        columnStyles: {
          1: { halign: "right", font: "courier" },
          2: { halign: "right", font: "courier", fontStyle: "bold" },
          3: { halign: "right", font: "courier" },
        },
        alternateRowStyles: { fillColor: C_LIGHT_BG },
        didParseCell(hook) {
          if (hook.section === "body" && hook.row.index === 6) {
            hook.cell.styles.fontStyle = "bold";
            hook.cell.styles.fillColor = rbc.is_ojk_compliant ? C_EMERALD_SOFT : C_ROSE_SOFT;
          }
        },
      });

      y = doc.lastAutoTable.finalY + 8;

      // Section 7: CSM Amortization Schedule
      y = sectionHeader("07", `CSM Amortization Schedule (Locked-in Accretion: ${fmtNum(csm.locked_in_accretion_rate_pct, 2)}%)`, y);
      doc.autoTable({
        startY: y,
        margin: { left: margin, right: margin },
        head: [["Projection Yr", "Coverage Units", "Release %", "Opening CSM", "Accretion", "CSM Release", "Closing CSM"]],
        body: csm.amortization_schedule.map((s) => [
          `Year ${s.projection_year}`,
          fmtNum(s.coverage_units, 4),
          `${fmtNum(s.release_ratio_pct, 2)}%`,
          fmtNum(s.opening_csm, 2),
          fmtNum(s.interest_accretion, 2),
          `-${fmtNum(s.csm_release, 2)}`,
          fmtNum(s.closing_csm, 2),
        ]),
        theme: "grid",
        headStyles: { fillColor: C_SLATE, textColor: 255, fontSize: 7.5, halign: "right" },
        bodyStyles: { fontSize: 7.2, font: "courier", halign: "right", cellPadding: 1.8, textColor: C_DARK },
        columnStyles: {
          0: { halign: "left", fontStyle: "bold" },
          6: { fontStyle: "bold" },
        },
        alternateRowStyles: { fillColor: C_LIGHT_BG },
      });

      y = doc.lastAutoTable.finalY + 8;

      // Section 8: Written Audit Findings & Management Recommendations
      if (y > pageH - 55) {
        doc.addPage();
        y = 18;
      }
      y = sectionHeader("08", "Written Audit Findings & Management Recommendations", y);
      doc.autoTable({
        startY: y,
        margin: { left: margin, right: margin },
        head: [["ID / Severity", "Finding & Audit Observation", "Management Recommendation & Reference"]],
        body: audit.audit_findings.map((f) => [
          `${f.finding_id}\n[${f.severity}]\n${f.category}`,
          `${f.title}\n\n${f.observation}`,
          `${f.recommendation}\n\nRef: ${f.regulatory_reference}`,
        ]),
        theme: "grid",
        headStyles: { fillColor: C_SLATE, textColor: 255, fontSize: 7.8, fontStyle: "bold" },
        bodyStyles: { fontSize: 7.2, textColor: C_DARK, cellPadding: 2.5, valign: "top" },
        columnStyles: {
          0: { cellWidth: 28, fontStyle: "bold" },
          1: { cellWidth: 78 },
          2: { cellWidth: contentW - 106 },
        },
        didParseCell(hook) {
          if (hook.section === "body" && hook.column.index === 0) {
            const sev = audit.audit_findings[hook.row.index].severity;
            if (sev === "HIGH") {
              hook.cell.styles.fillColor = C_ROSE_SOFT;
              hook.cell.styles.textColor = C_ROSE;
            } else if (sev === "MEDIUM") {
              hook.cell.styles.fillColor = C_AMBER_SOFT;
              hook.cell.styles.textColor = C_AMBER;
            } else {
              hook.cell.styles.fillColor = C_EMERALD_SOFT;
              hook.cell.styles.textColor = C_EMERALD;
            }
          }
        },
      });

      // Stamp Consistent Running Headers (Pages 2+) & Footers (All Pages)
      const totalPages = doc.internal.getNumberOfPages();
      const generatedTs = new Date().toISOString().replace("T", " ").slice(0, 19) + " UTC";
      for (let p = 1; p <= totalPages; p++) {
        doc.setPage(p);
        if (p > 1) {
          doc.setFont("helvetica", "bold");
          doc.setFontSize(7.5);
          doc.setTextColor(...C_MUTED);
          doc.text("IFRS 17 (PSAK 117) ACTUARIAL AUDIT MEMO", margin, 10);
          doc.setFont("helvetica", "normal");
          doc.text(`${data.line_of_business.name}  |  Val: ${data.metadata.valuation_date}`, pageW - margin, 10, { align: "right" });
          doc.setDrawColor(...C_BORDER);
          doc.setLineWidth(0.25);
          doc.line(margin, 12, pageW - margin, 12);
        }
        doc.setDrawColor(...C_BORDER);
        doc.setLineWidth(0.25);
        doc.line(margin, pageH - 12, pageW - margin, pageH - 12);
        doc.setFont("helvetica", "normal");
        doc.setFontSize(7);
        doc.setTextColor(...C_MUTED);
        doc.text(
          `Confidential — Generated Client-Side (${generatedTs}) · PSAK 117 & POJK 71/2016`,
          margin,
          pageH - 7.5
        );
        doc.text(`Page ${p} of ${totalPages}`, pageW - margin, pageH - 7.5, { align: "right" });
      }

      const filename = `IFRS17_Audit_Memo_${data.line_of_business.id}_${data.metadata.valuation_date}.pdf`;
      doc.save(filename);
      showToast(`Generated ${filename}`);
    } catch (err) {
      console.error(err);
      showToast(`PDF error: ${err.message}`);
    } finally {
      dom.generatePdfBtn.disabled = false;
      dom.pdfBtnLabel.textContent = "Generate PDF Report";
    }
  }

  // ------------------------------------------------------------------------
  // Event Listeners & Bootstrap
  // ------------------------------------------------------------------------
  function bindEvents() {
    dom.themeToggleBtn.addEventListener("click", toggleTheme);

    document.querySelectorAll(".nav-pill").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.dataset.tab));
    });

    dom.toggleControlsBtn.addEventListener("click", () => {
      const collapsed = dom.controlStrip.classList.toggle("collapsed");
      dom.toggleControlsBtn.setAttribute("aria-expanded", String(!collapsed));
    });

    dom.resetBaselineBtn.addEventListener("click", resetBaseline);
    dom.lobSelect.addEventListener("change", evaluateScenario);

    [
      dom.sliderBfWeight,
      dom.sliderInflation,
      dom.sliderDiscount,
      dom.sliderLapse,
      dom.sliderRaConf,
    ].forEach((slider) => {
      slider.addEventListener("input", scheduleEvaluate);
    });

    dom.viewDetailsBtn.addEventListener("click", () => {
      switchTab("valuation");
      window.scrollTo({ top: 0, behavior: "smooth" });
    });

    dom.generatePdfBtn.addEventListener("click", generateAuditMemoPdf);
    dom.exportCsvBtn.addEventListener("click", exportCsvWorkingPapers);

    listenSystemTheme();
  }

  function init() {
    if (window.lucide && typeof window.lucide.createIcons === "function") {
      window.lucide.createIcons();
    }
    updateSliderLabels();
    bindEvents();
    loadReferenceData();
    evaluateScenario();
  }

  document.addEventListener("DOMContentLoaded", init);
})();

---
title: IFRS 17 Actuarial Audit Terminal
emoji: 📊
colorFrom: green
colorTo: gray
sdk: static
app_file: index.html
pinned: false
---

# IFRS 17 (PSAK 117) Actuarial Valuation & Financial Audit Terminal

A 100% client-side static actuarial valuation, reserving, and regulatory solvency audit terminal engineered for **IFRS 17 / PSAK 117** and **OJK POJK 71/POJK.05/2016** compliance—running entirely in the browser with zero backend dependencies.

## Actuarial & Regulatory Architecture

1. **Loss Reserving & Uncertainty Engine (`actuarial_engine.js`)**
   - **Volume-Weighted Chain-Ladder:** Computes Age-to-Age Link Ratios ($f_j$), Cumulative Development Factors (CDFs), and projected full development squares across accident years.
   - **Mack's (1993) Distribution-Free Standard Error:** Calculates variance parameters ($\hat{\sigma}_j^2$), tail variance extrapolation, per-accident-year MSE, and cross-accident-year parameter covariance for total reserve uncertainty ($\text{SE}$ and $\text{CV}$).
   - **Bornhuetter-Ferguson (BF) Credibility Blending:** Blends Chain-Ladder and a-priori Expected Loss Ratio (ELR) reserves dynamically via user-selected credibility weights.

2. **IFRS 17 / PSAK 117 General Measurement Model (GMM)**
   - **Best Estimate Liabilities (BEL):** Projects future incremental claim cash flows with superimposed claim inflation and lapse anti-selection shocks, discounted using the **Indonesia Government Bond (SBN) 1Y–10Y Spot Yield Curve** plus illiquidity premium and parallel rate shifts.
   - **Non-Financial Risk Adjustment (RA):** Derives Log-Normal (primary) and Normal (reference) quantile risk adjustments directly from Mack's Coefficient of Variation at configurable confidence levels (55%–95%).
   - **Contractual Service Margin (CSM) & Onerous Testing:** Evaluates cohort net present value inflows, coverage-unit-weighted amortization with locked-in interest accretion, and automatic onerous Loss Component recognition (PSAK 117 Para. 47–52).
   - **IFRS 17 Roll-Forward Disclosure Matrix:** Produces an exact-reconciling movement table tracking Opening Balance, Insurance Service Expenses, Service Revenue (RA & CSM Release), IFIE (Unwinding & Discount Rate Changes), Claims Paid, and Closing Balance.

3. **OJK Solvency (RBC) & Big-4 Audit Compliance**
   - **POJK 71/POJK.05/2016 RBC & MMBR Calculator:** Computes Admitted Assets (KYD), Solvency Margin, 5-component Minimum Modal Berbasis Risiko (Credit, Liquidity, Market, Insurance, Operational Risk), RBC ratio vs. OJK's **120% statutory floor** and **150% internal early-warning target**, plus implied capital shortfall/excess.
   - **ISA 540 Materiality & Automated Audit Findings:** Benchmarks FCF variance against 5% Equity and 3% Total Technical Liabilities materiality caps, assigns audit opinion (`PASS`, `REVIEW REQUIRED`, `MATERIAL BREACH`), and generates structured Big-4 style audit findings and management recommendations.

4. **Client-Side Audit Deliverables**
   - **Multi-Page A4 PDF Audit Review Memo:** Compiled directly in-browser via `jsPDF` + `jspdf-autotable` with executive summary, assumption comparison, IFRS 17 roll-forward, projected loss triangle, OJK RBC breakdown, and written management recommendations.
   - **CSV Working Papers:** Instant UTF-8 CSV download containing the IFRS 17 roll-forward matrix and accident-year reserving & Mack diagnostics.

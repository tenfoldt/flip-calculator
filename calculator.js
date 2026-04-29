/* ─── DEAL CALCULATOR ─────────────────────────────────────────────────────── */

const CalcDefaults = {
  address: '', sqft: 0, arv: 0, purchasePrice: 0, rehabEstimate: 0,
  estimatedSalesPrice: 0, assignmentFee: 0, annualTaxes: 0, annualInsurance: 0,
  monthlyUtilities: 0, monthlyHOA: 0,
  interestRate: 9, loanTermMonths: 12, ltc: 90,
  downPaymentPct: 10, lenderFeesPct: 3, closingCostsPct: 2, miscCosts: 0,
  rehabDays: 30, daysOnMarket: 45, closingDays: 30,
  actualRehabDays: 0, actualDaysOnMarket: 0, actualClosingDays: 0,
  agentCommissionPct: 3, buyerClosingCostsPct: 1, concessionsPct: 2,
  stagingCosts: 2500, marketingCosts: 500, capGainsTaxPct: 30,
  // DSCR
  dscrLtv: 75, dscrRate: 7.5, dscrTermYears: 30, dscrClosingCostsPct: 2,
  dscrMonthlyRent: 0, dscrMonthlyTax: 0, dscrMonthlyIns: 0,
  dscrMonthlyVacancy: 5, dscrMonthlyRepairs: 5, dscrMonthlyMgmt: 8,
  // Owner Finance
  ofSalePrice: 0, ofDownPayment: 0, ofBuyerRate: 8,
  ofBuyerTermYears: 30, ofBuyerTax: 0, ofBuyerIns: 0,
};

let calcState  = { ...CalcDefaults };
let calcTarget = 'standalone';
let _dscrExit  = 'rent';

/* ─── INIT ─────────────────────────────────────────────────────────────────── */
function initCalculator(target, seedData) {
  calcTarget = target || 'standalone';
  calcState  = { ...CalcDefaults };
  if (seedData) {
    // Seed from core flip fields first
    Object.assign(calcState, {
      address:             seedData.address || '',
      sqft:                parseFloat(seedData.sqft) || 0,
      arv:                 parseFloat(seedData.arv) || 0,
      purchasePrice:       parseFloat(seedData.purchasePrice) || 0,
      rehabEstimate:       parseFloat(seedData.estRehab) || 0,
      estimatedSalesPrice: parseFloat(seedData.arv) || 0,
      annualTaxes:         parseFloat(seedData.annualTaxes) || 0,
      annualInsurance:     parseFloat(seedData.annualInsurance) || 0,
      interestRate:        parseFloat(seedData.interestRate) || 9,
      loanTermMonths:      parseFloat(seedData.loanTermMonths) || 12,
      ltc:                 parseFloat(seedData.ltc) || 90,
      downPaymentPct:      parseFloat(seedData.downPaymentPct) || 10,
      lenderFeesPct:       parseFloat(seedData.lenderFeesPct) || 3,
      closingCostsPct:     parseFloat(seedData.closingCostsPct) || 2,
      agentCommissionPct:  parseFloat(seedData.agentCommission) || 3,
    });
    // Then overlay any previously-saved calculator state (this wins over defaults)
    if (seedData.calcData && typeof seedData.calcData === 'object') {
      Object.assign(calcState, seedData.calcData);
      // Always keep core deal numbers in sync with the flip record (source of truth)
      calcState.address       = seedData.address || calcState.address;
      calcState.arv           = parseFloat(seedData.arv) || calcState.arv;
      calcState.purchasePrice = parseFloat(seedData.purchasePrice) || calcState.purchasePrice;
      calcState.rehabEstimate = parseFloat(seedData.estRehab) || calcState.rehabEstimate;
    }
    // Auto-fill DSCR monthly tax/insurance from annual values if not already set
    if (!calcState.dscrMonthlyTax && calcState.annualTaxes) {
      calcState.dscrMonthlyTax = Math.round((calcState.annualTaxes / 12) * 100) / 100;
    }
    if (!calcState.dscrMonthlyIns && calcState.annualInsurance) {
      calcState.dscrMonthlyIns = Math.round((calcState.annualInsurance / 12) * 100) / 100;
    }
  }
  renderCalculator();
}

/* ─── AUTO-SAVE ─────────────────────────────────────────────────────────────── */
let _calcSaveTimer = null;

function scheduleCalcSave() {
  // Only save when we are inside a deal (not the standalone calculator page)
  if (calcTarget === 'standalone') return;
  const flipId = typeof currentFlipId !== 'undefined' ? currentFlipId : null;
  if (!flipId) return;
  clearTimeout(_calcSaveTimer);
  _calcSaveTimer = setTimeout(async () => {
    try {
      await fetch(`/api/flips/${flipId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ calcData: { ...calcState } }),
      });
      const ind = document.getElementById('calc-save-indicator');
      if (ind) {
        ind.textContent = '\u2713 Saved';
        ind.style.opacity = '1';
        setTimeout(() => { ind.style.opacity = '0'; }, 1800);
      }
    } catch(e) { console.warn('Calc save failed:', e); }
  }, 800); // debounce — wait 800ms after last keystroke
}

/* ─── COMPUTE ──────────────────────────────────────────────────────────────── */
function calcCompute(s) {
  const arv   = s.arv || 0;
  const pp    = s.purchasePrice || 0;
  const rehab = s.rehabEstimate || 0;
  const sqft  = s.sqft || 1;
  const sales = s.estimatedSalesPrice || arv;

  const arvPSF   = sqft ? arv / sqft : 0;
  const ppPSF    = sqft ? pp / sqft : 0;
  const rehabPSF = sqft ? rehab / sqft : 0;
  const salesPSF = sqft ? sales / sqft : 0;

  const initialLoan = (pp + (s.assignmentFee||0)) * (s.ltc / 100);
  const totalLoan   = initialLoan + rehab;
  const ltv         = arv ? totalLoan / arv * 100 : 0;
  const monthlyRate = s.interestRate / 100 / 12;
  const hmlMonthly  = totalLoan * monthlyRate;

  const monthlyIns   = (s.annualInsurance||0) / 12;
  const monthlyTax   = (s.annualTaxes||0) / 12;
  const holdMonths   = ((s.rehabDays||0) + (s.daysOnMarket||0) + (s.closingDays||0)) / 30;
  const totalHolding = (hmlMonthly + monthlyIns + monthlyTax + (s.monthlyUtilities||0) + (s.monthlyHOA||0)) * holdMonths;

  const downPayment     = totalLoan * (s.downPaymentPct / 100);
  const lenderFees      = totalLoan * (s.lenderFeesPct / 100);
  const closingCosts    = (pp + (s.assignmentFee||0)) * (s.closingCostsPct / 100);
  const cashToClose     = downPayment + lenderFees + closingCosts + (s.miscCosts||0);
  const cashAfterAssign = cashToClose - (s.assignmentFee||0);

  const totalDays   = (s.rehabDays||0) + (s.daysOnMarket||0) + (s.closingDays||0);
  const totalMonths = totalDays / 30;

  const agentComm   = sales * (s.agentCommissionPct / 100);
  const buyerClose  = sales * (s.buyerClosingCostsPct / 100);
  const concessions = sales * (s.concessionsPct / 100);
  const lenderTotal = lenderFees + closingCosts + (s.miscCosts||0);
  const grossProfit = sales - pp - totalHolding - rehab - lenderTotal - agentComm - buyerClose - concessions - (s.stagingCosts||0) - (s.marketingCosts||0);
  const capGainsTax = grossProfit > 0 ? grossProfit * (s.capGainsTaxPct / 100) : 0;
  const netProfit   = grossProfit - capGainsTax;

  const actualCashInDeal = cashToClose + totalHolding;          // real out-of-pocket (no assignment fee)
  const totalCashNeeded   = actualCashInDeal;                    // ROI based on real cash only
  const roi               = totalCashNeeded > 0 ? netProfit / totalCashNeeded * 100 : 0;
  const annualizedROI   = totalMonths > 0 ? roi / totalMonths * 12 : 0;
  const investorMargin  = sales > 0 ? netProfit / sales * 100 : 0;

  const stress = (aM, rM) => {
    const sA = arv * aM, sR = rehab * rM, sS = sA;
    const sG = sS - pp - totalHolding - sR - lenderTotal
      - sS*(s.agentCommissionPct/100) - sS*(s.buyerClosingCostsPct/100)
      - sS*(s.concessionsPct/100) - (s.stagingCosts||0) - (s.marketingCosts||0);
    const sCGT = sG > 0 ? sG * (s.capGainsTaxPct/100) : 0;
    return { salesPrice: sA, rehab: sR, grossProfit: sG, capGains: sCGT, netProfit: sG - sCGT };
  };

  // DSCR
  const dscrRefiLoan    = arv * (s.dscrLtv / 100);
  const dscrAllIn       = pp + rehab;
  const dscrCashOut     = dscrRefiLoan - dscrAllIn;
  const dscrMR          = s.dscrRate / 100 / 12;
  const dscrN           = s.dscrTermYears * 12;
  const dscrPI          = dscrMR > 0 ? dscrRefiLoan * dscrMR * Math.pow(1+dscrMR,dscrN) / (Math.pow(1+dscrMR,dscrN)-1) : dscrRefiLoan/dscrN;
  const dscrClosingCosts= dscrRefiLoan * (s.dscrClosingCostsPct / 100);
  const dscrPITI        = dscrPI + (s.dscrMonthlyTax||0) + (s.dscrMonthlyIns||0);
  const dscrGrossRent   = s.dscrMonthlyRent || 0;
  const dscrVacancyAmt  = dscrGrossRent * (s.dscrMonthlyVacancy / 100);
  const dscrRepairsAmt  = dscrGrossRent * (s.dscrMonthlyRepairs / 100);
  const dscrMgmtAmt     = dscrGrossRent * (s.dscrMonthlyMgmt / 100);
  const dscrNOI         = dscrGrossRent - dscrVacancyAmt - dscrRepairsAmt - dscrMgmtAmt - (s.dscrMonthlyTax||0) - (s.dscrMonthlyIns||0);
  const dscrRatio       = dscrPI > 0 ? dscrNOI / dscrPI : 0;
  const dscrCashflow    = dscrNOI - dscrPI;
  const dscrCocROI      = dscrCashOut > 0 ? (dscrCashflow * 12) / dscrCashOut * 100 : 0;

  // Owner Finance
  const ofLoanAmt   = (s.ofSalePrice||0) - (s.ofDownPayment||0);
  const ofMR        = s.ofBuyerRate / 100 / 12;
  const ofN         = s.ofBuyerTermYears * 12;
  const ofBuyerPI   = ofMR > 0 && ofLoanAmt > 0 ? ofLoanAmt * ofMR * Math.pow(1+ofMR,ofN) / (Math.pow(1+ofMR,ofN)-1) : 0;
  const ofBuyerPITI = ofBuyerPI + (s.ofBuyerTax||0) + (s.ofBuyerIns||0);
  const ofSpread    = ofBuyerPITI - dscrPITI;
  const ofEquity    = (s.ofSalePrice||0) - dscrRefiLoan;

  return {
    arvPSF, ppPSF, rehabPSF, salesPSF,
    initialLoan, totalLoan, ltv, hmlMonthly, monthlyIns, monthlyTax,
    holdMonths, totalHolding, downPayment, lenderFees, closingCosts,
    cashToClose, cashAfterAssign, totalDays, totalMonths, totalCashNeeded,
    agentComm, buyerClose, concessions, lenderTotal,
    grossProfit, capGainsTax, netProfit, roi, annualizedROI, investorMargin,
    stressArvLow: stress(0.95,1.00), stressRehabHigh: stress(1.00,1.10), stressBoth: stress(0.95,1.10),
    dscrRefiLoan, dscrAllIn, dscrCashOut, dscrPI, dscrClosingCosts, dscrPITI,
    dscrGrossRent, dscrVacancyAmt, dscrRepairsAmt, dscrMgmtAmt,
    dscrNOI, dscrRatio, dscrCashflow, dscrCocROI,
    ofLoanAmt, ofBuyerPI, ofBuyerPITI, ofSpread, ofEquity,
    ofAnnualCashflow: ofSpread * 12,
  };
}

/* ─── FORMATTERS ───────────────────────────────────────────────────────────── */
function fmtC(n) {
  if (isNaN(n) || n == null) return '$0.00';
  const neg = n < 0;
  const s = '$' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  return neg ? '<span style="color:var(--red)">-' + s + '</span>' : s;
}
function fmtP(n) { return isNaN(n) ? '0.00%' : n.toFixed(2) + '%'; }
function fmtN(n) { return isNaN(n) ? '0' : Math.round(n).toLocaleString(); }
function pColor(n) { return n >= 0 ? 'var(--green)' : 'var(--red)'; }

/* ─── RENDER HELPERS ───────────────────────────────────────────────────────── */
function cI(label, field, type, suffix, hint) {
  const v = calcState[field];
  const isCurr = type === 'currency';
  const isText = type === 'text';
  const display = isCurr && v ? v.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}) : (v || '');
  const inputStyle = isText ? 'width:420px;text-align:left;' : '';
  return '<div class="ci-row">'
    + '<div class="ci-label">' + label + '</div>'
    + '<div class="ci-input-wrap">'
    + (isCurr ? '<span class="ci-prefix">$</span>' : '')
    + '<input type="text" inputmode="' + (isText?'text':'decimal') + '" class="ci-input num-input' + (isCurr?' ci-dollar':'') + '"'
    + ' data-field="' + field + '" value="' + display + '" placeholder="' + (isText?'Enter address...':'0') + '"'
    + (inputStyle ? ' style="' + inputStyle + '"' : '')
    + ' oninput="onCalcInput(this)" onblur="onCalcBlur(this)" onfocus="this.select()"'
    + (hint ? ' title="' + hint + '"' : '') + '/>'
    + (suffix ? '<span class="ci-suffix">' + suffix + '</span>' : '')
    + '</div></div>';
}

function cR(label, value, bold, color, coId) {
  return '<div class="ci-row' + (bold?' ci-bold':'') + '">'
    + '<div class="ci-label">' + label + '</div>'
    + '<div class="ci-value"' + (coId?' data-co="'+coId+'"':'') + (color?' style="color:'+color+'"':'') + '>' + value + '</div>'
    + '</div>';
}

function cInline(field, suffix) {
  const v = calcState[field] || '';
  return '<div style="display:flex;align-items:center;gap:5px">'
    + '<input type="text" inputmode="decimal" class="ci-input-inline num-input"'
    + ' data-field="' + field + '" value="' + v + '" placeholder="0"'
    + ' oninput="onCalcInput(this)" onblur="onCalcBlur(this)" onfocus="this.select()"/>'
    + (suffix ? '<span style="font-size:11px;color:var(--text-3);font-weight:600">' + suffix + '</span>' : '')
    + '</div>';
}

/* ─── MAIN RENDER ──────────────────────────────────────────────────────────── */
function renderCalculator() {
  const rootId = calcTarget === 'standalone' ? 'calc-standalone-root' : 'tab-calculator';
  const root   = document.getElementById(rootId);
  if (!root) return;

  const cv = calcCompute(calcState);
  const s  = calcState;
  const allIn = (s.purchasePrice||0) + (s.rehabEstimate||0) + (s.assignmentFee||0);
  const actDays = (s.actualRehabDays||0)+(s.actualDaysOnMarket||0)+(s.actualClosingDays||0);

  root.innerHTML = (calcTarget !== 'standalone'
    ? '<div style="display:flex;justify-content:flex-end;padding:6px 4px 0;height:22px">'
      + '<span id="calc-save-indicator" style="font-size:11px;color:var(--green);font-weight:600;opacity:0;transition:opacity .4s">✓ Saved</span>'
      + '</div>'
    : '') + buildCalcHTML(cv, s, allIn, actDays);

  if (typeof initNumInputs === 'function') initNumInputs(root);
  highlightEmptyCalcInputs(root);
}

function buildCalcHTML(cv, s, allIn, actDays) {
  // ── Property + Loan ─────────────────────────────────────────────────────
  var propPanel = '<div class="calc-panel">'
    + '<div class="calc-panel-header blue">Property Information</div>'
    + cI('Full Address','address','text')
    + cI('Square Footage','sqft','number')
    + cI('After Repair Value (ARV)','arv','currency')
    + cR('ARV Per Sq Ft', fmtC(cv.arvPSF), false, '', 'arvPSF')
    + cI('Purchase Price','purchasePrice','currency')
    + cR('Purchase Price Per Sq Ft', fmtC(cv.ppPSF), false, '', 'ppPSF')
    + cI('Rehab Estimate','rehabEstimate','currency')
    + cR('Rehab Per Sq Ft', fmtC(cv.rehabPSF), false, '', 'rehabPSF')
    + cI('Estimated Sales Price','estimatedSalesPrice','currency')
    + cR('Sales Price Per Sq Ft', fmtC(cv.salesPSF), false, '', 'salesPSF')
    + cI('Assignment Fee to Ourselves','assignmentFee','currency')
    + cI('Annual Taxes','annualTaxes','currency')
    + cI('Annual Insurance','annualInsurance','currency')
    + cI('Monthly Utilities','monthlyUtilities','currency')
    + cI('Monthly HOA','monthlyHOA','currency')
    + cR('All-In Total Purchase Price', fmtC(allIn), true, '', 'allInTotal')
    + '</div>';

  var loanPanel = '<div class="calc-panel">'
    + '<div class="calc-panel-header blue">Loan Information</div>'
    + cI('Interest Rate','interestRate','number','%','Annual HML rate')
    + cI('Loan Term','loanTermMonths','number','Months')
    + cI('Loan to Cost (LTC)','ltc','number','%')
    + cR('Loan to Value (LTV)', fmtP(cv.ltv), false, '', 'ltv')
    + cR('Initial Loan Amount', fmtC(cv.initialLoan), false, '', 'initialLoan')
    + cR('TOTAL LOAN AMOUNT', fmtC(cv.totalLoan), true, '', 'totalLoan')
    + '<div class="ci-spacer"></div>'
    + cI('Down Payment %','downPaymentPct','number','%')
    + cR('Down Payment $', fmtC(cv.downPayment), false, '', 'downAmt')
    + cI('Lender Fees %','lenderFeesPct','number','%')
    + cR('Lender Fees $', fmtC(cv.lenderFees), false, '', 'lenderAmt')
    + cI('Closing Costs %','closingCostsPct','number','%')
    + cR('Closing Costs $', fmtC(cv.closingCosts), false, '', 'closeAmt')
    + cI('Misc Costs','miscCosts','currency')
    + cR('Cash Required at Closing', fmtC(cv.cashToClose), true, '', 'cashClose')
    + cR('Cash-to-Close After Assignment', fmtC(cv.cashAfterAssign), true, '', 'cashAfter')
    + '</div>';

  // ── HML + Cash Needed ───────────────────────────────────────────────────
  var holdPanel = '<div class="calc-panel">'
    + '<div class="calc-panel-header salmon">HML Holding Costs</div>'
    + cR('HML Monthly Payment', fmtC(cv.hmlMonthly), false, '', 'hmlMonthly')
    + cR('Monthly Insurance', fmtC(cv.monthlyIns), false, '', 'monthlyIns')
    + cR('Monthly Taxes', fmtC(cv.monthlyTax), false, '', 'monthlyTax')
    + cR('Monthly Utilities', fmtC(s.monthlyUtilities||0))
    + cR('Monthly HOA', fmtC(s.monthlyHOA||0))
    + cR('Monthly Total', fmtC(cv.hmlMonthly+cv.monthlyIns+cv.monthlyTax+(s.monthlyUtilities||0)+(s.monthlyHOA||0)), true, '', 'monthlyTotalHold')
    + cR('Total Holding Costs', fmtC(cv.totalHolding), true, '', 'totalHolding')
    + '</div>';

  var cashPanel = '<div class="calc-panel">'
    + '<div class="calc-panel-header salmon">Cash Needed</div>'
    + cR('Cash to Close', fmtC(cv.cashToClose), false, '', 'cnClose')
    + cR('Total Holding Costs', fmtC(cv.totalHolding), false, '', 'cnHolding')
    + cR('Actual Cash In Deal', fmtC(cv.totalCashNeeded), true, '', 'cnTotal')
    + (s.assignmentFee ? cR('Assignment Profit (to Ourselves)', fmtC(s.assignmentFee), false, 'var(--green)', 'cnAssign') : '')
    + '</div>';

  // ── Timeline ────────────────────────────────────────────────────────────
  var tlPanel = '<div class="calc-panel" style="margin-bottom:16px">'
    + '<div class="calc-panel-header blue">Estimated Completion Timeline</div>'
    + '<div class="calc-timeline-grid">'
    + '<div class="ctg-head"></div><div class="ctg-head">Rehab</div><div class="ctg-head">Days on Market</div><div class="ctg-head">Closing</div><div class="ctg-head hi">TOTAL DAYS</div><div class="ctg-head hi">TOTAL MONTHS</div>'
    + '<div class="ctg-label">Estimated</div>'
    + '<div class="ctg-input">' + cInline('rehabDays','days') + '</div>'
    + '<div class="ctg-input">' + cInline('daysOnMarket','days') + '</div>'
    + '<div class="ctg-input">' + cInline('closingDays','days') + '</div>'
    + '<div class="ctg-val hi" data-co="totalDays">' + fmtN(cv.totalDays) + '</div>'
    + '<div class="ctg-val hi" data-co="totalMonths">' + cv.totalMonths.toFixed(1) + '</div>'
    + '<div class="ctg-label">Actual</div>'
    + '<div class="ctg-input">' + cInline('actualRehabDays','days') + '</div>'
    + '<div class="ctg-input">' + cInline('actualDaysOnMarket','days') + '</div>'
    + '<div class="ctg-input">' + cInline('actualClosingDays','days') + '</div>'
    + '<div class="ctg-val hi" data-co="actTotalDays">' + (actDays || '—') + '</div>'
    + '<div class="ctg-val hi" data-co="actTotalMonths">' + (actDays ? (actDays/30).toFixed(1) : '—') + '</div>'
    + '</div></div>';

  // ── Projected Profit ────────────────────────────────────────────────────
  var profitPanel = '<div class="calc-panel">'
    + '<div class="calc-panel-header blue">Projected Profit</div>'
    + cR('Sales Price',           fmtC(s.estimatedSalesPrice||s.arv||0), true,  '', 'profit-salesPrice')
    + cR('Purchase Price',         fmtC(s.purchasePrice||0),              false, '', 'profit-purchasePrice')
    + cR('Holding Costs',          fmtC(cv.totalHolding),                 false, '', 'profit-holding')
    + cR('Renovation Costs',       fmtC(s.rehabEstimate||0),              false, '', 'profit-rehab')
    + cR('Lender + Closing + Misc',fmtC(cv.lenderTotal),                  false, '', 'profit-lender')
    + '<div class="ci-row"><div class="ci-label">Agent Commissions</div>'
    + '<div style="display:flex;gap:8px;align-items:center"><div class="ci-value" data-co="agentCommAmt">' + fmtC(cv.agentComm) + '</div>'
    + '<input type="text" inputmode="decimal" class="ci-input ci-pct num-input" data-field="agentCommissionPct" value="' + s.agentCommissionPct + '" oninput="onCalcInput(this)" onblur="onCalcBlur(this)" onfocus="this.select()"/><span class="ci-suffix-inline">%</span></div></div>'
    + '<div class="ci-row"><div class="ci-label">Buyer Closing Costs</div>'
    + '<div style="display:flex;gap:8px;align-items:center"><div class="ci-value" data-co="buyerCloseAmt">' + fmtC(cv.buyerClose) + '</div>'
    + '<input type="text" inputmode="decimal" class="ci-input ci-pct num-input" data-field="buyerClosingCostsPct" value="' + s.buyerClosingCostsPct + '" oninput="onCalcInput(this)" onblur="onCalcBlur(this)" onfocus="this.select()"/><span class="ci-suffix-inline">%</span></div></div>'
    + '<div class="ci-row"><div class="ci-label">Concessions</div>'
    + '<div style="display:flex;gap:8px;align-items:center"><div class="ci-value" data-co="concessionsAmt">' + fmtC(cv.concessions) + '</div>'
    + '<input type="text" inputmode="decimal" class="ci-input ci-pct num-input" data-field="concessionsPct" value="' + s.concessionsPct + '" oninput="onCalcInput(this)" onblur="onCalcBlur(this)" onfocus="this.select()"/><span class="ci-suffix-inline">%</span></div></div>'
    + cI('Staging Costs','stagingCosts','currency')
    + cI('Marketing Costs','marketingCosts','currency')
    + cR('Gross Profit', fmtC(cv.grossProfit), true, pColor(cv.grossProfit), 'grossProfit')
    + '<div class="ci-row"><div class="ci-label">Cap Gains Tax</div>'
    + '<div style="display:flex;gap:8px;align-items:center"><div class="ci-value" data-co="capGainsAmt" style="color:var(--red)">' + fmtC(cv.capGainsTax) + '</div>'
    + '<input type="text" inputmode="decimal" class="ci-input ci-pct num-input" data-field="capGainsTaxPct" value="' + s.capGainsTaxPct + '" oninput="onCalcInput(this)" onblur="onCalcBlur(this)" onfocus="this.select()"/><span class="ci-suffix-inline">%</span></div></div>'
    + cR('Net Profit', fmtC(cv.netProfit), true, pColor(cv.netProfit), 'netProfit')
    + '</div>';

  // ── ROI + Stress ────────────────────────────────────────────────────────
  var roiPanel = '<div class="calc-panel">'
    + '<div class="calc-panel-header blue">ROI Metrics</div>'
    + cR('Cash-on-Cash Return', fmtP(cv.roi), false, pColor(cv.roi), 'cocReturn')
    + cR('ROI %', fmtP(cv.roi), false, pColor(cv.roi), 'roi')
    + cR('Annualized ROI', fmtP(cv.annualizedROI), false, pColor(cv.annualizedROI), 'annROI')
    + cR('Investor Margin %', fmtP(cv.investorMargin), false, pColor(cv.investorMargin), 'invMargin')
    + '<div class="calc-panel-header blue" style="margin-top:12px">Stress Test</div>'
    + '<table class="stress-table">'
    + '<thead><tr><th></th><th>ARV -5%</th><th>Rehab +10%</th><th>Both</th></tr></thead>'
    + '<tbody>'
    + '<tr><td>Sales Price</td>'
    + '<td data-co="stressAL-sales">' + fmtC(cv.stressArvLow.salesPrice) + '</td>'
    + '<td data-co="stressRH-sales">' + fmtC(cv.stressRehabHigh.salesPrice) + '</td>'
    + '<td data-co="stressBo-sales">' + fmtC(cv.stressBoth.salesPrice) + '</td></tr>'
    + '<tr><td>Rehab</td>'
    + '<td data-co="stressAL-rehab">' + fmtC(cv.stressArvLow.rehab) + '</td>'
    + '<td data-co="stressRH-rehab">' + fmtC(cv.stressRehabHigh.rehab) + '</td>'
    + '<td data-co="stressBo-rehab">' + fmtC(cv.stressBoth.rehab) + '</td></tr>'
    + '<tr><td>Gross Profit</td>'
    + '<td data-co="stressAL-gross" style="color:' + pColor(cv.stressArvLow.grossProfit) + '">' + fmtC(cv.stressArvLow.grossProfit) + '</td>'
    + '<td data-co="stressRH-gross" style="color:' + pColor(cv.stressRehabHigh.grossProfit) + '">' + fmtC(cv.stressRehabHigh.grossProfit) + '</td>'
    + '<td data-co="stressBo-gross" style="color:' + pColor(cv.stressBoth.grossProfit) + '">' + fmtC(cv.stressBoth.grossProfit) + '</td></tr>'
    + '<tr><td>Cap Gains Tax</td>'
    + '<td data-co="stressAL-cgt">' + fmtC(cv.stressArvLow.capGains) + '</td>'
    + '<td data-co="stressRH-cgt">' + fmtC(cv.stressRehabHigh.capGains) + '</td>'
    + '<td data-co="stressBo-cgt">' + fmtC(cv.stressBoth.capGains) + '</td></tr>'
    + '<tr class="stress-total"><td>Net Profit</td>'
    + '<td data-co="stressAL-net" style="color:' + pColor(cv.stressArvLow.netProfit) + '">' + fmtC(cv.stressArvLow.netProfit) + '</td>'
    + '<td data-co="stressRH-net" style="color:' + pColor(cv.stressRehabHigh.netProfit) + '">' + fmtC(cv.stressRehabHigh.netProfit) + '</td>'
    + '<td data-co="stressBo-net" style="color:' + pColor(cv.stressBoth.netProfit) + '">' + fmtC(cv.stressBoth.netProfit) + '</td></tr>'
    + '</tbody></table></div>';

  // ── DSCR Panel ──────────────────────────────────────────────────────────
  var dscrPanel = buildDscrPanel(cv, s);

  // ── Verdict ─────────────────────────────────────────────────────────────
  var verdict = '<div id="calc-verdict-wrap" class="calc-verdict-wrap">' + calcVerdict(cv, s) + '</div>';

  return '<div class="calc-page">'
    + '<div class="calc-section-row">' + propPanel + loanPanel + '</div>'
    + '<div class="calc-section-row">' + holdPanel + cashPanel + '</div>'
    + tlPanel
    + '<div class="calc-section-row">' + profitPanel + roiPanel + '</div>'
    + dscrPanel
    + verdict
    + '</div>';
}

/* ─── DSCR PANEL ───────────────────────────────────────────────────────────── */
function buildDscrPanel(cv, s) {
  var refiLeft = '<div>'
    + '<div style="font-size:10.5px;font-weight:800;text-transform:uppercase;letter-spacing:.5px;color:var(--text-3);margin-bottom:10px">Refi Terms</div>'
    + cI('DSCR LTV %','dscrLtv','number','%')
    + cI('DSCR Interest Rate','dscrRate','number','%')
    + cI('Loan Term','dscrTermYears','number','years')
    + cI('Refi Closing Costs','dscrClosingCostsPct','number','%')
    + cR('Refi Loan Amount', fmtC(cv.dscrRefiLoan), false, '', 'dscrRefiLoan')
    + cR('All-In Cost (Buy + Rehab)', fmtC(cv.dscrAllIn), false, '', 'dscrAllIn')
    + cR('Cash Out at Refi', fmtC(cv.dscrCashOut), true, pColor(cv.dscrCashOut), 'dscrCashOut')
    + cR('Refi Closing Costs $', fmtC(cv.dscrClosingCosts), false, '', 'dscrClosingCosts')
    + cR('Monthly P&I', fmtC(cv.dscrPI), false, '', 'dscrPI')
    + '<div style="font-size:10.5px;font-weight:800;text-transform:uppercase;letter-spacing:.5px;color:var(--text-3);margin:12px 0 6px">Property Expenses</div>'
    + cI('Monthly Tax','dscrMonthlyTax','currency')
    + cI('Monthly Insurance','dscrMonthlyIns','currency')
    + cR('Monthly PITI', fmtC(cv.dscrPITI), true, '', 'dscrPITI')
    + '</div>';

  var refiRight = '<div id="dscr-right-panel">' + buildDscrRight(cv, s) + '</div>';

  return '<div class="calc-panel" style="margin-bottom:16px">'
    + '<div class="calc-panel-header blue" style="display:flex;align-items:center;gap:10px">'
    + '<span>DSCR REFI EXIT CALCULATOR</span>'
    + '<span style="font-size:10px;opacity:.65;font-weight:500;text-transform:none;letter-spacing:0">Refinance out your equity — hold as rental or sell on owner finance</span>'
    + '</div>'
    + '<div style="padding:12px 18px;border-bottom:1px solid var(--border);background:var(--surface-2);display:flex;align-items:center;gap:12px">'
    + '<span style="font-size:12px;font-weight:700;color:var(--text-2)">Exit Strategy:</span>'
    + '<div class="toggle-group" style="max-width:300px">'
    + '<button type="button" class="toggle-btn' + (_dscrExit==='rent'?' active':'') + '" id="dscr-exit-rent" onclick="setDscrExit(\'rent\')">🏘️ Hold &amp; Rent</button>'
    + '<button type="button" class="toggle-btn' + (_dscrExit==='owner-finance'?' active':'') + '" id="dscr-exit-of" onclick="setDscrExit(\'owner-finance\')">📄 Owner Finance</button>'
    + '</div></div>'
    + '<div class="calc-section-row" style="padding:16px 18px;gap:16px">'
    + refiLeft + refiRight
    + '</div></div>';
}

function buildDscrRight(cv, s) {
  if (_dscrExit === 'owner-finance') {
    var spread = cv.ofSpread;
    var verdict = spread >= 200
      ? '<div class="dscr-verdict good">✅ Strong spread — great owner finance candidate</div>'
      : spread >= 0
        ? '<div class="dscr-verdict ok">⚠️ Thin spread — verify buyer terms</div>'
        : '<div class="dscr-verdict bad">❌ Negative cashflow — renegotiate terms</div>';
    return '<div>'
      + '<div style="font-size:10.5px;font-weight:800;text-transform:uppercase;letter-spacing:.5px;color:var(--text-3);margin-bottom:10px">Owner Finance — Buyer Terms</div>'
      + cI('Buyer Sale Price','ofSalePrice','currency')
      + cI('Buyer Down Payment','ofDownPayment','currency')
      + cR('Buyer Loan Amount', fmtC(cv.ofLoanAmt), false, '', 'ofLoanAmt')
      + cI('Buyer Interest Rate','ofBuyerRate','number','%')
      + cI('Buyer Loan Term','ofBuyerTermYears','number','years')
      + cI('Buyer Monthly Tax','ofBuyerTax','currency')
      + cI('Buyer Monthly Insurance','ofBuyerIns','currency')
      + cR('Buyer Monthly P&I', fmtC(cv.ofBuyerPI), false, '', 'ofBuyerPI')
      + cR('Buyer PITI', fmtC(cv.ofBuyerPITI), true, 'var(--blue)', 'ofBuyerPITI')
      + '<div style="font-size:10.5px;font-weight:800;text-transform:uppercase;letter-spacing:.5px;color:var(--text-3);margin:12px 0 6px">Your Position</div>'
      + cR('Your PITI (DSCR loan)', fmtC(cv.dscrPITI), false, '', 'ofSellerPITI')
      + cR('Monthly Spread', fmtC(cv.ofSpread), true, pColor(cv.ofSpread), 'ofSpread')
      + cR('Annual Cashflow', fmtC(cv.ofAnnualCashflow), false, pColor(cv.ofAnnualCashflow), 'ofAnnCF')
      + cR('Equity Capture on Sale', fmtC(cv.ofEquity), false, pColor(cv.ofEquity), 'ofEquity')
      + verdict
      + '</div>';
  }

  // Rental
  var ratio      = cv.dscrRatio;
  var ratioColor = ratio >= 1.25 ? 'var(--green)' : ratio >= 1.0 ? 'var(--orange)' : 'var(--red)';
  var dscrVerdict = ratio >= 1.25
    ? '<div class="dscr-verdict good">✅ Lender-approved DSCR (≥1.25x)</div>'
    : ratio >= 1.0
      ? '<div class="dscr-verdict ok">⚠️ Marginal — some lenders require 1.25x</div>'
      : '<div class="dscr-verdict bad">❌ DSCR below 1.0 — loan likely denied</div>';
  var cashOutVerdict = cv.dscrCashOut > 0
    ? '<div class="dscr-verdict good" style="margin-top:4px">💰 Cash-out at refi: ' + fmtC(cv.dscrCashOut) + '</div>'
    : '<div class="dscr-verdict ok" style="margin-top:4px">⚠️ No cash-out — equity stays in property</div>';

  return '<div>'
    + '<div style="font-size:10.5px;font-weight:800;text-transform:uppercase;letter-spacing:.5px;color:var(--text-3);margin-bottom:10px">Rental Income & Expenses</div>'
    + cI('Monthly Gross Rent','dscrMonthlyRent','currency')
    + cI('Vacancy Rate','dscrMonthlyVacancy','number','%')
    + cR('Vacancy $', fmtC(cv.dscrVacancyAmt), false, '', 'dscrVacancyAmt')
    + cI('Repairs / CapEx','dscrMonthlyRepairs','number','%')
    + cR('Repairs $', fmtC(cv.dscrRepairsAmt), false, '', 'dscrRepairsAmt')
    + cI('Property Management','dscrMonthlyMgmt','number','%')
    + cR('Mgmt $', fmtC(cv.dscrMgmtAmt), false, '', 'dscrMgmtAmt')
    + cR('Monthly NOI', fmtC(cv.dscrNOI), true, pColor(cv.dscrNOI), 'dscrNOI')
    + cR('Monthly P&I', fmtC(cv.dscrPI))
    + cR('Monthly Cashflow', fmtC(cv.dscrCashflow), true, pColor(cv.dscrCashflow), 'dscrCashflow')
    + cR('Annual Cashflow', fmtC(cv.dscrCashflow * 12), false, pColor(cv.dscrCashflow), 'dscrAnnCF')
    + cR('Cash-Out CoC Return', fmtP(cv.dscrCocROI), false, pColor(cv.dscrCocROI), 'dscrCocROI')
    + '<div style="font-size:10.5px;font-weight:800;text-transform:uppercase;letter-spacing:.5px;color:var(--text-3);margin:12px 0 6px">DSCR Qualification</div>'
    + '<div class="ci-row ci-bold"><div class="ci-label">DSCR Ratio (NOI ÷ P&I)</div>'
    + '<div class="ci-value" data-co="dscrRatio" style="font-size:18px;color:' + ratioColor + '">' + ratio.toFixed(2) + 'x</div></div>'
    + dscrVerdict + cashOutVerdict
    + '</div>';
}

function setDscrExit(mode) {
  _dscrExit = mode;
  const cv = calcCompute(calcState);
  const panel = document.getElementById('dscr-right-panel');
  if (panel) {
    panel.innerHTML = buildDscrRight(cv, calcState);
    if (typeof initNumInputs === 'function') initNumInputs(panel);
    highlightEmptyCalcInputs(panel);
  }
  ['dscr-exit-rent','dscr-exit-of'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.classList.toggle('active', id === 'dscr-exit-' + (mode==='rent'?'rent':'of'));
  });
  scheduleCalcSave();
}

/* ─── DEAL VERDICT ─────────────────────────────────────────────────────────── */
function calcVerdict(cv, s) {
  const arv = s.arv || 0, pp = s.purchasePrice || 0;
  if (!arv || !pp) return '<div class="verdict-placeholder"><span style="font-size:22px">🔍</span><span>Fill in ARV and Purchase Price to get a deal analysis.</span></div>';

  const scores = [], positives = [], warnings = [];
  const maxAllowed = arv * 0.70 - (s.rehabEstimate||0);
  if (pp <= maxAllowed) positives.push('✅ Passes 70% rule (max offer: ' + fmtC(maxAllowed) + ')');
  else warnings.push('❌ Fails 70% rule — max offer: ' + fmtC(maxAllowed));

  if (cv.netProfit >= 30000) { positives.push('✅ Strong net profit: ' + fmtC(cv.netProfit)); scores.push(3); }
  else if (cv.netProfit >= 15000) { positives.push('⚠️ Thin margin: ' + fmtC(cv.netProfit)); scores.push(1); }
  else { warnings.push('❌ Insufficient profit: ' + fmtC(cv.netProfit) + ' — min $15k+'); scores.push(-2); }

  if (cv.roi >= 20) { positives.push('✅ Strong ROI: ' + cv.roi.toFixed(1) + '%'); scores.push(2); }
  else if (cv.roi >= 10) { positives.push('⚠️ Acceptable ROI: ' + cv.roi.toFixed(1) + '%'); scores.push(1); }
  else { warnings.push('❌ Low ROI: ' + cv.roi.toFixed(1) + '% — target 20%+'); scores.push(-1); }

  if (cv.ltv <= 70) { positives.push('✅ Conservative LTV: ' + cv.ltv.toFixed(1) + '%'); scores.push(1); }
  else if (cv.ltv <= 80) positives.push('⚠️ Moderate LTV: ' + cv.ltv.toFixed(1) + '%');
  else { warnings.push('❌ High LTV: ' + cv.ltv.toFixed(1) + '%'); scores.push(-1); }

  const spreadPct = arv ? (arv-pp)/arv*100 : 0;
  if (spreadPct >= 35) { positives.push('✅ Healthy spread: ' + spreadPct.toFixed(0) + '% below ARV'); scores.push(1); }
  else if (spreadPct >= 25) positives.push('⚠️ Tight spread: ' + spreadPct.toFixed(0) + '% below ARV');
  else warnings.push('❌ Spread too thin: ' + spreadPct.toFixed(0) + '% below ARV');

  if (cv.stressBoth.netProfit > 0) positives.push('✅ Profitable under stress (ARV-5%, rehab+10%): ' + fmtC(cv.stressBoth.netProfit));
  else warnings.push('⚠️ Loses money under stress: ' + fmtC(cv.stressBoth.netProfit));

  const score = scores.reduce((a,b) => a+b, 0);
  var verdict, color, icon;
  if (score >= 5)      { verdict = 'STRONG DEAL';  color = '#059669'; icon = '🟢'; }
  else if (score >= 2) { verdict = 'DECENT DEAL';  color = '#d97706'; icon = '🟡'; }
  else if (score >= 0) { verdict = 'BORDERLINE';   color = '#f59e0b'; icon = '🟠'; }
  else                 { verdict = 'PASS ON THIS'; color = '#dc2626'; icon = '🔴'; }

  return '<div class="verdict-header" style="border-color:' + color + '20;background:' + color + '08">'
    + '<div><div class="verdict-title" style="color:' + color + '">' + icon + ' ' + verdict + '</div>'
    + '<div class="verdict-sub">Deal analysis based on your numbers</div></div>'
    + '<div class="verdict-score" style="background:' + color + ';color:#fff">Score: ' + (score>0?'+':'') + score + '</div>'
    + '</div>'
    + '<div class="verdict-body">'
    + '<div class="verdict-col">' + positives.map(p => '<div class="verdict-line">'+p+'</div>').join('') + '</div>'
    + '<div class="verdict-col">' + warnings.map(w => '<div class="verdict-line">'+w+'</div>').join('') + '</div>'
    + '</div>';
}

/* ─── INPUT HANDLERS ───────────────────────────────────────────────────────── */
function onCalcInput(el) {
  const field = el.dataset.field;
  if (field === 'address') {
    calcState[field] = el.value;
  } else {
    // Strip commas only for state — never touch el.value while typing
    const raw = el.value.replace(/,/g,'').replace(/[^0-9.\-]/g,'');
    calcState[field] = parseFloat(raw) || 0;
  }
  // Auto-fill DSCR monthly tax/insurance from annualTaxes/annualInsurance
  if (field === 'annualTaxes') {
    const monthly = Math.round((calcState.annualTaxes / 12) * 100) / 100;
    calcState.dscrMonthlyTax = monthly;
    const taxEl = document.querySelector('[data-field="dscrMonthlyTax"]');
    if (taxEl) taxEl.value = monthly ? monthly.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}) : '';
  }
  if (field === 'annualInsurance') {
    const monthly = Math.round((calcState.annualInsurance / 12) * 100) / 100;
    calcState.dscrMonthlyIns = monthly;
    const insEl = document.querySelector('[data-field="dscrMonthlyIns"]');
    if (insEl) insEl.value = monthly ? monthly.toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2}) : '';
  }
  updateCalcOutputs();
  scheduleCalcSave();
}

function onCalcBlur(el) {
  const field = el.dataset.field;
  if (field !== 'address' && calcState[field]) {
    el.value = calcState[field].toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2});
  }
  // Update outputs in-place — do NOT call renderCalculator() (causes scroll-to-top)
  updateCalcOutputs();
  scheduleCalcSave();
}

function updateCalcOutputs() {
  const cv = calcCompute(calcState);
  const s  = calcState;
  const co = (id, val, color) => {
    const el = document.querySelector('[data-co="'+id+'"]');
    if (!el) return;
    el.innerHTML = val;
    if (color) el.style.color = color;
  };

  co('arvPSF', fmtC(cv.arvPSF)); co('ppPSF', fmtC(cv.ppPSF));
  co('rehabPSF', fmtC(cv.rehabPSF)); co('salesPSF', fmtC(cv.salesPSF));
  co('allInTotal', fmtC((s.purchasePrice||0)+(s.rehabEstimate||0)+(s.assignmentFee||0)));
  co('ltv', fmtP(cv.ltv)); co('initialLoan', fmtC(cv.initialLoan)); co('totalLoan', fmtC(cv.totalLoan));
  co('downAmt', fmtC(cv.downPayment)); co('lenderAmt', fmtC(cv.lenderFees)); co('closeAmt', fmtC(cv.closingCosts));
  co('cashClose', fmtC(cv.cashToClose)); co('cashAfter', fmtC(cv.cashAfterAssign));
  co('hmlMonthly', fmtC(cv.hmlMonthly)); co('monthlyIns', fmtC(cv.monthlyIns)); co('monthlyTax', fmtC(cv.monthlyTax));
  co('monthlyTotalHold', fmtC(cv.hmlMonthly+cv.monthlyIns+cv.monthlyTax+(s.monthlyUtilities||0)+(s.monthlyHOA||0)));
  co('totalHolding', fmtC(cv.totalHolding));
  co('cnClose', fmtC(cv.cashToClose)); co('cnHolding', fmtC(cv.totalHolding));
  co('cnAssign', fmtC(s.assignmentFee||0)); co('cnTotal', fmtC(cv.totalCashNeeded));
  const td = (s.rehabDays||0)+(s.daysOnMarket||0)+(s.closingDays||0);
  co('totalDays', fmtN(td)); co('totalMonths', (td/30).toFixed(1));
  const ad = (s.actualRehabDays||0)+(s.actualDaysOnMarket||0)+(s.actualClosingDays||0);
  co('actTotalDays', ad||'—'); co('actTotalMonths', ad?(ad/30).toFixed(1):'—');
  // Projected Profit panel — live update
  co('profit-salesPrice',    fmtC(s.estimatedSalesPrice||s.arv||0));
  co('profit-purchasePrice', fmtC(s.purchasePrice||0));
  co('profit-holding',       fmtC(cv.totalHolding));
  co('profit-rehab',         fmtC(s.rehabEstimate||0));
  co('profit-lender',        fmtC(cv.lenderTotal));
  co('agentCommAmt', fmtC(cv.agentComm)); co('buyerCloseAmt', fmtC(cv.buyerClose));
  co('concessionsAmt', fmtC(cv.concessions)); co('capGainsAmt', fmtC(cv.capGainsTax));
  co('grossProfit', fmtC(cv.grossProfit), pColor(cv.grossProfit));
  co('netProfit', fmtC(cv.netProfit), pColor(cv.netProfit));
  co('cocReturn', fmtP(cv.roi), pColor(cv.roi)); co('roi', fmtP(cv.roi), pColor(cv.roi));
  co('annROI', fmtP(cv.annualizedROI), pColor(cv.annualizedROI));
  co('invMargin', fmtP(cv.investorMargin), pColor(cv.investorMargin));
  // Stress
  [['stressArvLow','AL'],['stressRehabHigh','RH'],['stressBoth','Bo']].forEach(([key,k]) => {
    co('stress'+k+'-sales', fmtC(cv[key].salesPrice));
    co('stress'+k+'-rehab', fmtC(cv[key].rehab));
    co('stress'+k+'-gross', fmtC(cv[key].grossProfit), pColor(cv[key].grossProfit));
    co('stress'+k+'-cgt',   fmtC(cv[key].capGains));
    co('stress'+k+'-net',   fmtC(cv[key].netProfit), pColor(cv[key].netProfit));
  });
  // DSCR
  co('dscrRefiLoan', fmtC(cv.dscrRefiLoan)); co('dscrAllIn', fmtC(cv.dscrAllIn));
  co('dscrCashOut', fmtC(cv.dscrCashOut), pColor(cv.dscrCashOut));
  co('dscrClosingCosts', fmtC(cv.dscrClosingCosts)); co('dscrPI', fmtC(cv.dscrPI));
  co('dscrPITI', fmtC(cv.dscrPITI));
  // Update DSCR right panel
  const rp = document.getElementById('dscr-right-panel');
  if (rp) {
    rp.innerHTML = buildDscrRight(cv, s);
    if (typeof initNumInputs === 'function') initNumInputs(rp);
  }
  // Verdict
  const vEl = document.getElementById('calc-verdict-wrap');
  if (vEl) vEl.innerHTML = calcVerdict(cv, s);
  // Highlights
  const rootId = calcTarget === 'standalone' ? 'calc-standalone-root' : 'tab-calculator';
  const root = document.getElementById(rootId);
  if (root) highlightEmptyCalcInputs(root);
}

/* ─── FIELD HIGHLIGHTING ───────────────────────────────────────────────────── */
const CALC_REQUIRED  = ['arv','purchasePrice','rehabEstimate','estimatedSalesPrice','sqft'];
const CALC_IMPORTANT = ['annualTaxes','annualInsurance','rehabDays','daysOnMarket','closingDays',
  'agentCommissionPct','interestRate','loanTermMonths','ltc','downPaymentPct','lenderFeesPct','closingCostsPct'];

function highlightEmptyCalcInputs(root) {
  if (!root) return;
  root.querySelectorAll('.ci-input, .ci-input-inline').forEach(input => {
    const field = input.dataset.field;
    const empty = !input.value.replace(/,/g,'').trim();
    const isReq = CALC_REQUIRED.includes(field);
    const isImp = CALC_IMPORTANT.includes(field);
    input.classList.toggle('needs-input', empty && (isReq || isImp));
    input.classList.toggle('filled-required', isReq && !empty);
    const row = input.closest('.ci-row');
    if (row) row.classList.toggle('has-empty', isReq && empty);
  });
  const missing = CALC_REQUIRED.filter(f => {
    const v = (calcState[f]||'').toString().replace(/,/g,'').trim();
    return !v || v === '0';
  });
  let banner = root.querySelector('.calc-missing-banner');
  const labels = { arv:'ARV', purchasePrice:'Purchase Price', rehabEstimate:'Rehab Estimate', estimatedSalesPrice:'Sales Price', sqft:'Square Footage' };
  if (missing.length) {
    if (!banner) { banner = document.createElement('div'); banner.className = 'calc-missing-banner'; root.querySelector('.calc-page').insertAdjacentElement('afterbegin', banner); }
    banner.innerHTML = '<span style="font-size:15px">✏️</span><strong>Fill in highlighted fields:</strong><span style="opacity:.85">' + missing.map(f=>labels[f]).join(' · ') + '</span>';
    banner.style.display = 'flex';
  } else if (banner) { banner.style.display = 'none'; }
}

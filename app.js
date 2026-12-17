let direction = "BUY";
let snapDirection = "BUY";
let manualDirectionOverride = false;
let usdToCadRate = 1.38;
let audToCadRate = null;
let chartLoaded = false;

const buyBtn = document.getElementById("buyBtn");
const sellBtn = document.getElementById("sellBtn");
const snapBuyBtn = document.getElementById("snapBuyBtn");
const snapSellBtn = document.getElementById("snapSellBtn");
const calcBtn = document.getElementById("calcBtn");
const liveRateDisplay = document.getElementById("liveRateDisplay");
const balanceInput = document.getElementById("balance");
const riskInput = document.getElementById("riskPercent");
const entryInput = document.getElementById("entryPrice");
const slInput = document.getElementById("stopLoss");
const maxDailyInput = document.getElementById("maxDailyPct");
const maxWeeklyInput = document.getElementById("maxWeeklyPct");

// Load saved settings automatically
if (localStorage.getItem("audcad_balance")) balanceInput.value = localStorage.getItem("audcad_balance");
if (localStorage.getItem("audcad_risk")) riskInput.value = localStorage.getItem("audcad_risk");
if (localStorage.getItem("audcad_maxDaily")) maxDailyInput.value = localStorage.getItem("audcad_maxDaily");
if (localStorage.getItem("audcad_maxWeekly")) maxWeeklyInput.value = localStorage.getItem("audcad_maxWeekly");

function saveAndRefreshRisk() {
  localStorage.setItem("audcad_balance", balanceInput.value);
  localStorage.setItem("audcad_risk", riskInput.value);
  localStorage.setItem("audcad_maxDaily", maxDailyInput.value);
  localStorage.setItem("audcad_maxWeekly", maxWeeklyInput.value);
  updateDrawdownTracker();
}

[balanceInput, riskInput, maxDailyInput, maxWeeklyInput].forEach((el) => {
  el.addEventListener("input", saveAndRefreshRisk);
});

// Lazy-load TradingView AUD/CAD Chart only when tab is opened
function loadTradingViewChart() {
  if (chartLoaded || typeof TradingView === "undefined") return;
  chartLoaded = true;
  new TradingView.widget({
    autosize: true,
    symbol: "FX:AUDCAD",
    interval: "60",
    timezone: "Etc/UTC",
    theme: "dark",
    style: "1",
    locale: "en",
    enable_publishing: false,
    hide_top_toolbar: false,
    save_image: false,
    container_id: "tradingview_audcad"
  });
}

// Tab Switching
document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".tab-content").forEach((c) => (c.style.display = "none"));

    btn.classList.add("active");
    document.getElementById(btn.dataset.tab).style.display = "block";

    if (btn.dataset.tab === "chartTab") loadTradingViewChart();
    if (btn.dataset.tab === "riskTab") updateDrawdownTracker();
  });
});

// Fetch Live AUD/CAD and USD/CAD Rates
async function fetchLiveRates() {
  try {
    const res = await fetch("https://api.frankfurter.dev/v1/latest?base=USD&symbols=AUD,CAD");
    const data = await res.json();
    usdToCadRate = data.rates.CAD;
    audToCadRate = data.rates.CAD / data.rates.AUD;

    liveRateDisplay.textContent = `Live: ${audToCadRate.toFixed(5)} | USD/CAD: ${usdToCadRate.toFixed(4)}`;
    if (!entryInput.value) {
      entryInput.value = audToCadRate.toFixed(5);
    }
  } catch (err) {
    liveRateDisplay.textContent = "Offline rate (USD/CAD ~1.38)";
  }
}

function applyDirectionButtons(dir) {
  if (dir === "BUY") {
    snapBuyBtn.classList.add("active");
    snapSellBtn.classList.remove("active");
  } else {
    snapSellBtn.classList.add("active");
    snapBuyBtn.classList.remove("active");
  }
}

function setMainDirection(dir) {
  direction = dir;
  if (dir === "BUY") {
    buyBtn.classList.add("active");
    sellBtn.classList.remove("active");
  } else {
    sellBtn.classList.add("active");
    buyBtn.classList.remove("active");
  }
}

buyBtn.addEventListener("click", () => setMainDirection("BUY"));
sellBtn.addEventListener("click", () => setMainDirection("SELL"));

snapBuyBtn.addEventListener("click", () => {
  snapDirection = "BUY";
  manualDirectionOverride = true;
  applyDirectionButtons("BUY");
  recomputeSrAnd12Setup();
});

snapSellBtn.addEventListener("click", () => {
  snapDirection = "SELL";
  manualDirectionOverride = true;
  applyDirectionButtons("SELL");
  recomputeSrAnd12Setup();
});

// 1:2 Risk & Lot Size Calculator
function runMainCalculation() {
  const balance = parseFloat(balanceInput.value);
  const riskPercent = parseFloat(riskInput.value);
  const entry = parseFloat(entryInput.value);
  const sl = parseFloat(slInput.value);

  const resultsCard = document.getElementById("resultsCard");
  const errorMsg = document.getElementById("errorMsg");
  resultsCard.style.display = "block";
  errorMsg.textContent = "";

  if (!balance || !riskPercent || !entry || !sl || entry === sl) {
    errorMsg.textContent = "Please enter valid Balance, Risk %, Entry, and Stop Loss prices.";
    return;
  }

  if (direction === "BUY" && sl >= entry) {
    errorMsg.textContent = "For a BUY trade, Stop Loss must be below Entry Price.";
    return;
  }
  if (direction === "SELL" && sl <= entry) {
    errorMsg.textContent = "For a SELL trade, Stop Loss must be above Entry Price.";
    return;
  }

  const priceDiff = Math.abs(entry - sl);
  const slPips = priceDiff / 0.0001;
  const tpPips = slPips * 2;
  const tpPrice = direction === "BUY" ? entry + priceDiff * 2 : entry - priceDiff * 2;

  const riskMoney = balance * (riskPercent / 100);
  const rewardMoney = riskMoney * 2;

  const pipValueUsdPerStandardLot = 10 / usdToCadRate;
  const lotSize = riskMoney / (slPips * pipValueUsdPerStandardLot);

  document.getElementById("lotSizeOut").textContent = `${lotSize.toFixed(2)} lots`;
  document.getElementById("tpPriceOut").textContent = tpPrice.toFixed(5);
  document.getElementById("slPipsOut").textContent = `${slPips.toFixed(1)} pips`;
  document.getElementById("tpPipsOut").textContent = `${tpPips.toFixed(1)} pips`;
  document.getElementById("riskMoneyOut").textContent = `$${riskMoney.toFixed(2)}`;
  document.getElementById("rewardMoneyOut").textContent = `+$${rewardMoney.toFixed(2)}`;
}

calcBtn.addEventListener("click", runMainCalculation);

// Screenshot S/R + 1:2 Auto-Setup
const chooseSnapBtn = document.getElementById("chooseSnapBtn");
const screenshotInput = document.getElementById("screenshotInput");
const snapPreview = document.getElementById("snapPreview");
const ocrStatus = document.getElementById("ocrStatus");
const snapExtractedBox = document.getElementById("snapExtractedBox");
const snapCurrentPrice = document.getElementById("snapCurrentPrice");
const snapResistance = document.getElementById("snapResistance");
const snapSupport = document.getElementById("snapSupport");
const snapSlPrice = document.getElementById("snapSlPrice");
const snapTpPrice = document.getElementById("snapTpPrice");
const snapBufferPips = document.getElementById("snapBufferPips");
const srSuggestionBox = document.getElementById("srSuggestionBox");
const srSuggestionTitle = document.getElementById("srSuggestionTitle");
const srSuggestionReason = document.getElementById("srSuggestionReason");

if (chooseSnapBtn && screenshotInput) {
  chooseSnapBtn.addEventListener("click", () => screenshotInput.click());
}

function recomputeSrAnd12Setup() {
  const entry = parseFloat(snapCurrentPrice.value);
  let resLevel = parseFloat(snapResistance.value);
  let supLevel = parseFloat(snapSupport.value);
  const buffer = (parseFloat(snapBufferPips.value) || 5) * 0.0001;

  if (!entry) return;

  if (!resLevel || resLevel <= entry) resLevel = entry + 0.0030;
  if (!supLevel || supLevel >= entry) supLevel = entry - 0.0030;

  const distToResistance = resLevel - entry;
  const distToSupport = entry - supLevel;

  if (!manualDirectionOverride) {
    snapDirection = distToResistance >= distToSupport ? "BUY" : "SELL";
    applyDirectionButtons(snapDirection);
  }

  let sl, tp;
  if (snapDirection === "BUY") {
    sl = supLevel - buffer;
    const riskDist = Math.max(entry - sl, 0.0005);
    tp = entry + riskDist * 2;
    srSuggestionBox.className = "sr-suggestion-box buy-bias";
    srSuggestionTitle.textContent = "Suggested Move: BUY (Long)";
    srSuggestionReason.textContent = `Support at ${supLevel.toFixed(5)} & Resistance at ${resLevel.toFixed(5)}. SL set ${buffer / 0.0001} pips below Support with 1:2 TP at ${tp.toFixed(5)}.`;
  } else {
    sl = resLevel + buffer;
    const riskDist = Math.max(sl - entry, 0.0005);
    tp = entry - riskDist * 2;
    srSuggestionBox.className = "sr-suggestion-box sell-bias";
    srSuggestionTitle.textContent = "Suggested Move: SELL (Short)";
    srSuggestionReason.textContent = `Resistance at ${resLevel.toFixed(5)} & Support at ${supLevel.toFixed(5)}. SL set ${buffer / 0.0001} pips above Resistance with 1:2 TP at ${tp.toFixed(5)}.`;
  }

  snapSlPrice.value = sl.toFixed(5);
  snapTpPrice.value = tp.toFixed(5);
}

[snapCurrentPrice, snapResistance, snapSupport, snapBufferPips].forEach((el) => {
  el.addEventListener("input", recomputeSrAnd12Setup);
});

screenshotInput.addEventListener("change", async (e) => {
  const file = e.target.files[0];
  if (!file) return;

  manualDirectionOverride = false;

  const reader = new FileReader();
  reader.onload = () => {
    snapPreview.src = reader.result;
    snapPreview.style.display = "block";
  };
  reader.readAsDataURL(file);

  const fallbackPrice = audToCadRate ? audToCadRate : 0.9384;

  if (typeof Tesseract === "undefined") {
    ocrStatus.textContent = "OCR offline. Set your Current Price, Resistance, and Support below.";
    snapCurrentPrice.value = fallbackPrice.toFixed(5);
    snapResistance.value = (fallbackPrice + 0.0030).toFixed(5);
    snapSupport.value = (fallbackPrice - 0.0030).toFixed(5);
    recomputeSrAnd12Setup();
    snapExtractedBox.style.display = "block";
    return;
  }

  ocrStatus.textContent = "Scanning screenshot for price levels, Support & Resistance...";
  snapExtractedBox.style.display = "none";

  try {
    const { data } = await Tesseract.recognize(file, "eng");
    const matches = data.text.match(/\b\d\.\d{4,5}\b/g) || [];
    const nums = [...new Set(matches.map((n) => parseFloat(n)).filter((n) => !Number.isNaN(n)))].sort((a, b) => a - b);

    if (nums.length >= 2) {
      const low = nums[0];
      const high = nums[nums.length - 1];
      const mid = nums.length >= 3 ? nums[Math.floor(nums.length / 2)] : (audToCadRate || (low + high) / 2);

      snapSupport.value = low.toFixed(5);
      snapResistance.value = high.toFixed(5);
      snapCurrentPrice.value = Number(mid).toFixed(5);
      ocrStatus.textContent = `Detected ${nums.length} price levels. Mapped Support & Resistance automatically.`;
    } else if (nums.length === 1) {
      snapCurrentPrice.value = nums[0].toFixed(5);
      snapResistance.value = (nums[0] + 0.0030).toFixed(5);
      snapSupport.value = (nums[0] - 0.0030).toFixed(5);
      ocrStatus.textContent = "Detected 1 price level. Check or adjust Support & Resistance below.";
    } else {
      snapCurrentPrice.value = fallbackPrice.toFixed(5);
      snapResistance.value = (fallbackPrice + 0.0030).toFixed(5);
      snapSupport.value = (fallbackPrice - 0.0030).toFixed(5);
      ocrStatus.textContent = "Could not read clear decimals. Type or adjust prices below.";
    }

    recomputeSrAnd12Setup();
    snapExtractedBox.style.display = "block";
  } catch (err) {
    snapCurrentPrice.value = fallbackPrice.toFixed(5);
    snapResistance.value = (fallbackPrice + 0.0030).toFixed(5);
    snapSupport.value = (fallbackPrice - 0.0030).toFixed(5);
    recomputeSrAnd12Setup();
    ocrStatus.textContent = "Scan failed. Adjust prices manually below.";
    snapExtractedBox.style.display = "block";
  }
});

document.getElementById("applySnapBtn").addEventListener("click", () => {
  const price = parseFloat(snapCurrentPrice.value);
  const sl = parseFloat(snapSlPrice.value);
  if (!price || !sl) return;

  setMainDirection(snapDirection);
  entryInput.value = price.toFixed(5);
  slInput.value = sl.toFixed(5);

  document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
  document.querySelectorAll(".tab-content").forEach((c) => (c.style.display = "none"));
  document.querySelector('.tab-btn[data-tab="calcTab"]').classList.add("active");
  document.getElementById("calcTab").style.display = "block";

  runMainCalculation();
});

// Drawdown & Risk-of-Ruin Tracker
function updateDrawdownTracker() {
  const balance = parseFloat(balanceInput.value) || 0;
  const riskPct = parseFloat(riskInput.value) || 1;
  const dailyPct = parseFloat(maxDailyInput.value) || 3;
  const weeklyPct = parseFloat(maxWeeklyInput.value) || 6;

  document.getElementById("plannerSummary").textContent =
    `Rule preview only (no trades placed). Based on $${balance.toLocaleString()} balance and ${riskPct}% risk per trade.`;

  const dailyUsd = balance * (dailyPct / 100);
  const weeklyUsd = balance * (weeklyPct / 100);
  const dailyTrades = riskPct > 0 ? Math.floor(dailyPct / riskPct) : 0;
  const weeklyTrades = riskPct > 0 ? Math.floor(weeklyPct / riskPct) : 0;

  document.getElementById("dailyLossUsd").textContent = `$${dailyUsd.toFixed(2)} cap`;
  document.getElementById("dailyLossCount").textContent = `${dailyTrades} trade${dailyTrades === 1 ? "" : "s"}`;
  document.getElementById("weeklyLossUsd").textContent = `$${weeklyUsd.toFixed(2)} cap`;
  document.getElementById("weeklyLossCount").textContent = `${weeklyTrades} trade${weeklyTrades === 1 ? "" : "s"}`;

  const streaks = [1, 3, 5, 10];
  const streakContainer = document.getElementById("streakTable");
  streakContainer.innerHTML = streaks
    .map((n) => {
      const remaining = balance * Math.pow(1 - riskPct / 100, n);
      const drawdownPct = balance > 0 ? ((balance - remaining) / balance) * 100 : 0;
      const recoveryPct = remaining > 0 ? ((balance - remaining) / remaining) * 100 : 0;
      return `
        <div class="streak-item">
          <div class="streak-top">
            <span class="losses">If ${n} losing trade${n === 1 ? "" : "s"} in a row</span>
            <span class="rem">Balance left: $${remaining.toFixed(2)}</span>
          </div>
          <div class="streak-sub">
            <span>Drop: -${drawdownPct.toFixed(1)}%</span>
            <span class="rec">Need +${recoveryPct.toFixed(1)}% gain to recover</span>
          </div>
        </div>
      `;
    })
    .join("");
}

fetchLiveRates();
updateDrawdownTracker();
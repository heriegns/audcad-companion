let direction = "BUY";
let snapDirection = "BUY";
let manualDirectionOverride = false;
let usdToCadRate = 1.38;
let audToCadRate = null;

let lastRiskMoney = 0;
let lastRewardMoney = 0;
let lastLotSize = 0;

let wins = parseInt(localStorage.getItem("audcad_wins") || "0", 10);
let losses = parseInt(localStorage.getItem("audcad_losses") || "0", 10);

const buyBtn = document.getElementById("buyBtn");
const sellBtn = document.getElementById("sellBtn");
const snapBuyBtn = document.getElementById("snapBuyBtn");
const snapSellBtn = document.getElementById("snapSellBtn");
const calcBtn = document.getElementById("calcBtn");
const copyLotBtn = document.getElementById("copyLotBtn");
const markWinBtn = document.getElementById("markWinBtn");
const markLossBtn = document.getElementById("markLossBtn");

const liveRateDisplay = document.getElementById("liveRateDisplay");
const tradeStatsOut = document.getElementById("tradeStatsOut");
const balanceInput = document.getElementById("balance");
const riskInput = document.getElementById("riskPercent");
const entryInput = document.getElementById("entryPrice");
const tpInput = document.getElementById("takeProfitInput");

// Load saved balance & risk
if (localStorage.getItem("audcad_balance")) balanceInput.value = localStorage.getItem("audcad_balance");
if (localStorage.getItem("audcad_risk")) riskInput.value = localStorage.getItem("audcad_risk");

function updateStatsUI() {
  tradeStatsOut.textContent = `Record: ${wins}W - ${losses}L`;
}

function saveBalanceAndRisk() {
  localStorage.setItem("audcad_balance", balanceInput.value);
  localStorage.setItem("audcad_risk", riskInput.value);
}

balanceInput.addEventListener("input", saveBalanceAndRisk);
riskInput.addEventListener("input", saveBalanceAndRisk);

// Tab Switching
document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".tab-content").forEach((c) => (c.style.display = "none"));
    btn.classList.add("active");
    document.getElementById(btn.dataset.tab).style.display = "block";
  });
});

// Fetch Live AUD/CAD & USD/CAD Rates
async function fetchLiveRates() {
  try {
    const res = await fetch("https://api.frankfurter.dev/v1/latest?base=USD&symbols=AUD,CAD");
    const data = await res.json();
    usdToCadRate = data.rates.CAD;
    audToCadRate = data.rates.CAD / data.rates.AUD;
    liveRateDisplay.textContent = `Live: ${audToCadRate.toFixed(5)}\nUSD/CAD: ${usdToCadRate.toFixed(4)}`;
    if (!entryInput.value) entryInput.value = audToCadRate.toFixed(5);
  } catch {
    liveRateDisplay.textContent = "Offline (~1.38)";
  }
}

function setMainDirection(dir) {
  direction = dir;
  buyBtn.classList.toggle("active", dir === "BUY");
  sellBtn.classList.toggle("active", dir === "SELL");
}

buyBtn.addEventListener("click", () => setMainDirection("BUY"));
sellBtn.addEventListener("click", () => setMainDirection("SELL"));

// 1:2 Calculator (Entry + Take Profit -> Exact Stop Loss & Lot Size)
function runCalculation() {
  const balance = parseFloat(balanceInput.value);
  const riskPercent = parseFloat(riskInput.value);
  const entry = parseFloat(entryInput.value);
  const tp = parseFloat(tpInput.value);

  const resultsCard = document.getElementById("resultsCard");
  const errorMsg = document.getElementById("errorMsg");
  const realismBanner = document.getElementById("realismBanner");

  resultsCard.style.display = "block";
  errorMsg.textContent = "";

  if (!balance || balance <= 0 || !riskPercent || riskPercent <= 0 || !entry || !tp || entry === tp) {
    errorMsg.textContent = "Enter valid Balance, Risk %, Entry Price, and Take Profit Price.";
    return;
  }

  if (direction === "BUY" && tp <= entry) {
    errorMsg.textContent = "For a BUY trade, Take Profit must be above Entry Price.";
    return;
  }
  if (direction === "SELL" && tp >= entry) {
    errorMsg.textContent = "For a SELL trade, Take Profit must be below Entry Price.";
    return;
  }

  const tpDist = Math.abs(tp - entry);
  const tpPips = tpDist / 0.0001;
  const slPips = tpPips / 2; // Locked 1:2 ratio
  const slDist = slPips * 0.0001;
  const slPrice = direction === "BUY" ? entry - slDist : entry + slDist;

  lastRiskMoney = balance * (riskPercent / 100);
  lastRewardMoney = lastRiskMoney * 2;

  const pipValueUsdPerStandardLot = 10 / usdToCadRate;
  lastLotSize = lastRiskMoney / (slPips * pipValueUsdPerStandardLot);

  const stdLots = Math.floor(lastLotSize);
  const miniLots = Math.floor((lastLotSize - stdLots) * 10);
  const microLots = Math.round(((lastLotSize - stdLots) * 10 - miniLots) * 10);

  // Structure & Realism Guardrails
  realismBanner.className = "status-banner";
  if (slPips < 5) {
    realismBanner.classList.add("warn");
    realismBanner.textContent = `Very tight Stop Loss (${slPips.toFixed(1)} pips): Price noise can stop this out early.`;
  } else if (slPips > 100) {
    realismBanner.classList.add("warn");
    realismBanner.textContent = `Wide Stop Loss (${slPips.toFixed(1)} pips): Target is ${tpPips.toFixed(1)} pips away — expect a multi-day hold.`;
  } else {
    realismBanner.textContent = `Balanced 1:2 setup: ${slPips.toFixed(1)} pip Stop Loss protecting a ${tpPips.toFixed(1)} pip Take Profit.`;
  }

  document.getElementById("lotSizeOut").textContent = `${lastLotSize.toFixed(2)} lots`;
  document.getElementById("lotBreakdownOut").textContent = `${stdLots} std · ${miniLots} mini · ${microLots} micro`;
  document.getElementById("slPriceOut").textContent = slPrice.toFixed(5);
  document.getElementById("slPipsOut").textContent = `${slPips.toFixed(1)} pips`;
  document.getElementById("tpPipsOut").textContent = `${tpPips.toFixed(1)} pips`;
  document.getElementById("riskMoneyOut").textContent = `-$${lastRiskMoney.toFixed(2)}`;
  document.getElementById("rewardMoneyOut").textContent = `+$${lastRewardMoney.toFixed(2)}`;
}

calcBtn.addEventListener("click", runCalculation);

// Copy Lot Size
copyLotBtn.addEventListener("click", () => {
  if (!lastLotSize) return;
  navigator.clipboard?.writeText(lastLotSize.toFixed(2));
  copyLotBtn.textContent = "Copied!";
  setTimeout(() => (copyLotBtn.textContent = "Copy Lots"), 1500);
});

// Auto-update Account Balance on Win / Loss
markWinBtn.addEventListener("click", () => {
  const currentBalance = parseFloat(balanceInput.value) || 0;
  if (!lastRewardMoney) return;
  const nextBalance = currentBalance + lastRewardMoney;
  balanceInput.value = nextBalance.toFixed(2);
  wins += 1;
  localStorage.setItem("audcad_wins", wins);
  saveBalanceAndRisk();
  updateStatsUI();
  runCalculation();
});

markLossBtn.addEventListener("click", () => {
  const currentBalance = parseFloat(balanceInput.value) || 0;
  if (!lastRiskMoney) return;
  const nextBalance = Math.max(0, currentBalance - lastRiskMoney);
  balanceInput.value = nextBalance.toFixed(2);
  losses += 1;
  localStorage.setItem("audcad_losses", losses);
  saveBalanceAndRisk();
  updateStatsUI();
  runCalculation();
});

// Smart Snap Setup (Structure Intelligence: S/R Position -> BUY or SELL + 1:2)
const chooseSnapBtn = document.getElementById("chooseSnapBtn");
const screenshotInput = document.getElementById("screenshotInput");
const snapPreview = document.getElementById("snapPreview");
const ocrStatus = document.getElementById("ocrStatus");
const snapExtractedBox = document.getElementById("snapExtractedBox");
const snapCurrentPrice = document.getElementById("snapCurrentPrice");
const snapResistance = document.getElementById("snapResistance");
const snapSupport = document.getElementById("snapSupport");
const snapTpPrice = document.getElementById("snapTpPrice");
const snapSlPrice = document.getElementById("snapSlPrice");
const srSuggestionBox = document.getElementById("srSuggestionBox");
const srSuggestionTitle = document.getElementById("srSuggestionTitle");
const srSuggestionReason = document.getElementById("srSuggestionReason");

chooseSnapBtn.addEventListener("click", () => screenshotInput.click());

function applySnapDirectionButtons(dir) {
  snapBuyBtn.classList.toggle("active", dir === "BUY");
  snapSellBtn.classList.toggle("active", dir === "SELL");
}

snapBuyBtn.addEventListener("click", () => {
  snapDirection = "BUY";
  manualDirectionOverride = true;
  applySnapDirectionButtons("BUY");
  recomputeStructureSetup();
});

snapSellBtn.addEventListener("click", () => {
  snapDirection = "SELL";
  manualDirectionOverride = true;
  applySnapDirectionButtons("SELL");
  recomputeStructureSetup();
});

function recomputeStructureSetup() {
  const entry = parseFloat(snapCurrentPrice.value);
  let res = parseFloat(snapResistance.value);
  let sup = parseFloat(snapSupport.value);
  if (!entry) return;

  if (!res || res <= entry) res = entry + 0.0030;
  if (!sup || sup >= entry) sup = entry - 0.0030;

  const totalRange = res - sup;
  const distToRes = res - entry;
  const distToSup = entry - sup;
  const rangePosPct = totalRange > 0 ? (distToSup / totalRange) * 100 : 50;

  // Structure Intelligence: BUY in lower half (near Support), SELL in upper half (near Resistance)
  if (!manualDirectionOverride) {
    snapDirection = rangePosPct <= 50 ? "BUY" : "SELL";
    applySnapDirectionButtons(snapDirection);
  }

  let tp, sl;
  if (snapDirection === "BUY") {
    const tpDist = Math.max(distToRes * 0.85, 0.0012);
    const slDist = tpDist / 2;
    tp = entry + tpDist;
    sl = entry - slDist;
    srSuggestionBox.className = "sr-suggestion-box buy-bias";
    srSuggestionTitle.textContent = "Structure Call: BUY (Long)";
    srSuggestionReason.textContent = `Price sits at ${rangePosPct.toFixed(0)}% of the range (closer to Support ${sup.toFixed(5)}). TP set at ${tp.toFixed(5)} ahead of Resistance (${res.toFixed(5)}); 1:2 SL at ${sl.toFixed(5)}.`;
  } else {
    const tpDist = Math.max(distToSup * 0.85, 0.0012);
    const slDist = tpDist / 2;
    tp = entry - tpDist;
    sl = entry + slDist;
    srSuggestionBox.className = "sr-suggestion-box sell-bias";
    srSuggestionTitle.textContent = "Structure Call: SELL (Short)";
    srSuggestionReason.textContent = `Price sits at ${rangePosPct.toFixed(0)}% of the range (closer to Resistance ${res.toFixed(5)}). TP set at ${tp.toFixed(5)} ahead of Support (${sup.toFixed(5)}); 1:2 SL at ${sl.toFixed(5)}.`;
  }

  snapTpPrice.value = tp.toFixed(5);
  snapSlPrice.value = sl.toFixed(5);
}

[snapCurrentPrice, snapResistance, snapSupport].forEach((el) => {
  el.addEventListener("input", recomputeStructureSetup);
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

  const fallback = audToCadRate || 0.9384;
  ocrStatus.textContent = "Reading chart price structure...";
  snapExtractedBox.style.display = "none";

  try {
    const { data } = await Tesseract.recognize(file, "eng");
    const matches = data.text.match(/\b\d\.\d{4,5}\b/g) || [];
    const nums = [...new Set(matches.map(Number).filter((n) => !Number.isNaN(n) && n > 0.5 && n < 1.5))].sort((a, b) => a - b);

    if (nums.length >= 2) {
      snapSupport.value = nums[0].toFixed(5);
      snapResistance.value = nums[nums.length - 1].toFixed(5);
      snapCurrentPrice.value = (audToCadRate || nums[Math.floor(nums.length / 2)]).toFixed(5);
      ocrStatus.textContent = `Found ${nums.length} structure levels. Mapped Support & Resistance.`;
    } else {
      snapCurrentPrice.value = fallback.toFixed(5);
      snapResistance.value = (fallback + 0.0030).toFixed(5);
      snapSupport.value = (fallback - 0.0020).toFixed(5);
      ocrStatus.textContent = "Loaded default structure around live price. Adjust if needed.";
    }
  } catch {
    snapCurrentPrice.value = fallback.toFixed(5);
    snapResistance.value = (fallback + 0.0030).toFixed(5);
    snapSupport.value = (fallback - 0.0020).toFixed(5);
    ocrStatus.textContent = "Could not scan image automatically. Adjust levels below.";
  }

  recomputeStructureSetup();
  snapExtractedBox.style.display = "block";
});

document.getElementById("applySnapBtn").addEventListener("click", () => {
  const entry = parseFloat(snapCurrentPrice.value);
  const tp = parseFloat(snapTpPrice.value);
  if (!entry || !tp) return;

  setMainDirection(snapDirection);
  entryInput.value = entry.toFixed(5);
  tpInput.value = tp.toFixed(5);

  document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
  document.querySelectorAll(".tab-content").forEach((c) => (c.style.display = "none"));
  document.querySelector('.tab-btn[data-tab="calcTab"]').classList.add("active");
  document.getElementById("calcTab").style.display = "block";

  runCalculation();
});

updateStatsUI();
fetchLiveRates();
let direction = "BUY";
let usdToCadRate = 1.38;
let audToCadRate = null;

const buyBtn = document.getElementById("buyBtn");
const sellBtn = document.getElementById("sellBtn");
const calcBtn = document.getElementById("calcBtn");
const liveRateDisplay = document.getElementById("liveRateDisplay");
const entryInput = document.getElementById("entryPrice");

// Tab Switching
document.querySelectorAll(".tab-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
    document.querySelectorAll(".tab-content").forEach((c) => (c.style.display = "none"));

    btn.classList.add("active");
    document.getElementById(btn.dataset.tab).style.display = "block";
  });
});

// 1. Fetch Live AUD/CAD and USD/CAD Rates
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

// 2. 1:2 Risk & Lot Size Calculator
buyBtn.addEventListener("click", () => {
  direction = "BUY";
  buyBtn.classList.add("active");
  sellBtn.classList.remove("active");
});

sellBtn.addEventListener("click", () => {
  direction = "SELL";
  sellBtn.classList.add("active");
  buyBtn.classList.remove("active");
});

calcBtn.addEventListener("click", () => {
  const balance = parseFloat(document.getElementById("balance").value);
  const riskPercent = parseFloat(document.getElementById("riskPercent").value);
  const entry = parseFloat(document.getElementById("entryPrice").value);
  const sl = parseFloat(document.getElementById("stopLoss").value);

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
});

// 3. Live AUD & CAD News Search + Sentiment Analysis
function scoreHeadline(text) {
  const lower = text.toLowerCase();
  const bullishWords = ["hawkish", "hike", "surge", "rally", "beats", "strong", "growth", "rises", "jump", "inflation hot", "gains"];
  const bearishWords = ["dovish", "cut", "drop", "falls", "weak", "slump", "recession", "misses", "plunge", "slowdown", "loses"];

  let score = 0;
  bullishWords.forEach((w) => { if (lower.includes(w)) score += 1; });
  bearishWords.forEach((w) => { if (lower.includes(w)) score -= 1; });
  return score;
}

async function fetchMarketNews() {
  const newsList = document.getElementById("newsFeedList");
  const biasTitle = document.getElementById("biasTitle");
  const biasSummary = document.getElementById("biasSummary");
  const biasBanner = document.getElementById("biasBanner");

  biasTitle.textContent = "Scanning AUD & CAD News...";
  newsList.innerHTML = `<p class="muted-text">Searching live headlines...</p>`;

  const audRss = "https://news.google.com/rss/search?q=AUD+OR+RBA+OR+%22Australian+dollar%22+when:3d&hl=en-US&gl=US&ceid=US:en";
  const cadRss = "https://news.google.com/rss/search?q=CAD+OR+%22Bank+of+Canada%22+OR+%22Canadian+dollar%22+when:3d&hl=en-US&gl=US&ceid=US:en";

  try {
    const [audRes, cadRes] = await Promise.all([
      fetch(`https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(audRss)}`),
      fetch(`https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(cadRss)}`)
    ]);

    const audData = await audRes.json();
    const cadData = await cadRes.json();

    const audItems = (audData.items || []).slice(0, 6).map((item) => ({ ...item, currency: "AUD" }));
    const cadItems = (cadData.items || []).slice(0, 6).map((item) => ({ ...item, currency: "CAD" }));

    let audScore = 0;
    let cadScore = 0;

    audItems.forEach((item) => { audScore += scoreHeadline(item.title); });
    cadItems.forEach((item) => { cadScore += scoreHeadline(item.title); });

    document.getElementById("audScoreOut").textContent = audScore >= 0 ? `+${audScore}` : `${audScore}`;
    document.getElementById("cadScoreOut").textContent = cadScore >= 0 ? `+${cadScore}` : `${cadScore}`;

    const netBias = audScore - cadScore;
    biasBanner.className = "bias-banner";

    if (netBias > 0) {
      biasBanner.classList.add("bullish");
      biasTitle.textContent = "Bias: BULLISH AUD/CAD (Look for 1:2 Buys)";
      biasSummary.textContent = "Recent RBA/Australian headlines lean stronger relative to Canadian dollar drivers.";
    } else if (netBias < 0) {
      biasBanner.classList.add("bearish");
      biasTitle.textContent = "Bias: BEARISH AUD/CAD (Look for 1:2 Sells)";
      biasSummary.textContent = "Recent CAD/BoC headlines lean stronger relative to Australian dollar drivers.";
    } else {
      biasTitle.textContent = "Bias: NEUTRAL / RANGING";
      biasSummary.textContent = "AUD and CAD news sentiment are balanced. Wait for technical structure confirmation.";
    }

    const combined = [...audItems, ...cadItems].sort((a, b) => new Date(b.pubDate) - new Date(a.pubDate));

    if (combined.length === 0) {
      newsList.innerHTML = `<p class="muted-text">No recent headlines returned. Try refreshing in a moment.</p>`;
      return;
    }

    newsList.innerHTML = combined
      .map(
        (item) => `
        <a href="${item.link}" target="_blank" rel="noopener noreferrer" class="news-item">
          <span class="news-tag ${item.currency.toLowerCase()}">${item.currency} NEWS</span>
          <div class="news-headline">${item.title}</div>
          <div class="news-meta">${new Date(item.pubDate).toLocaleString()}</div>
        </a>
      `
      )
      .join("");
  } catch (err) {
    biasTitle.textContent = "News Feed Temporarily Unavailable";
    biasSummary.textContent = "Check your internet connection and tap Refresh.";
    newsList.innerHTML = `<p class="muted-text">Could not reach live news feed.</p>`;
  }
}

document.getElementById("refreshNewsBtn").addEventListener("click", fetchMarketNews);

fetchLiveRates();
fetchMarketNews();
const form = document.querySelector("#quoteForm");
const list = document.querySelector("#campaignList");
const template = document.querySelector("#campaignTemplate");
const message = document.querySelector("#message");
const refreshBtn = document.querySelector("#refreshBtn");
const quotePreview = document.querySelector("#quotePreview");
const reportMonth = document.querySelector("#reportMonth");
const reportTable = document.querySelector("#reportTable");
const reportEmpty = document.querySelector("#reportEmpty");
const reportTotalCount = document.querySelector("#reportTotalCount");
const reportTotalAmount = document.querySelector("#reportTotalAmount");
const exportCsvBtn = document.querySelector("#exportCsvBtn");
const tabBtns = document.querySelectorAll(".tab-btn");
const tabContents = document.querySelectorAll(".tab-content");
const money = new Intl.NumberFormat("zh-CN", { style: "currency", currency: "CNY" });
const number = new Intl.NumberFormat("zh-CN");

const statusLabels = {
  quoted: "已报价",
  executing: "执行中",
  settlement_pending: "待确认结算",
  settled: "已结算"
};

function readQuoteForm() {
  const data = new FormData(form);
  return {
    clientName: data.get("clientName").trim(),
    campaignName: data.get("campaignName").trim(),
    channel: data.get("channel"),
    startDate: data.get("startDate"),
    endDate: data.get("endDate"),
    unitPrice: Number(data.get("unitPrice")),
    quotedQuantity: Number(data.get("quotedQuantity"))
  };
}

function updatePreview() {
  const payload = readQuoteForm();
  const total = payload.unitPrice * payload.quotedQuantity;
  quotePreview.textContent = Number.isFinite(total) ? money.format(total) : money.format(0);
}

async function request(path, options = {}) {
  const response = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    ...options
  });
  const data = await response.json();
  if (!response.ok) {
    throw new Error(data.error || "请求失败");
  }
  return data;
}

function showMessage(text, isError = false) {
  message.textContent = text;
  message.classList.toggle("error", isError);
}

async function loadCampaigns() {
  const data = await request("/api/campaigns");
  renderCampaigns(data.campaigns || []);
}

function renderCampaigns(campaigns) {
  list.textContent = "";
  const counts = { quoted: 0, executing: 0, settlement_pending: 0, settled: 0 };
  campaigns.forEach((item) => {
    counts[item.status] = (counts[item.status] || 0) + 1;
    list.appendChild(renderCampaign(item));
  });
  document.querySelector("#quotedCount").textContent = counts.quoted;
  document.querySelector("#executingCount").textContent = counts.executing;
  document.querySelector("#pendingCount").textContent = counts.settlement_pending;
  document.querySelector("#settledCount").textContent = counts.settled;
}

function renderCampaign(item) {
  const node = template.content.firstElementChild.cloneNode(true);
  node.querySelector("h3").textContent = item.campaignName;
  node.querySelector(".meta").textContent = `${item.clientName} · ${item.channel} · ${item.startDate} 至 ${item.endDate}`;

  const pill = node.querySelector(".status-pill");
  pill.textContent = statusLabels[item.status] || item.status;
  if (item.status === "settlement_pending") pill.classList.add("pending");
  if (item.status === "settled") pill.classList.add("settled");

  node.querySelector(".settlement-amount").textContent = money.format(item.settlementAmount || 0);
  node.querySelector(".quote-amount").textContent = money.format(item.quoteAmount || 0);
  node.querySelector(".unit-price").textContent = money.format(item.unitPrice || 0);
  node.querySelector(".quoted-qty").textContent = number.format(item.quotedQuantity || 0);
  node.querySelector(".executed-qty").textContent = number.format(item.executedQuantity || 0);
  node.querySelector(".note").textContent = item.executionNote || "尚未登记执行说明。";

  const executionForm = node.querySelector(".execution-form");
  const qty = executionForm.elements.executedQuantity;
  const note = executionForm.elements.executionNote;
  qty.value = item.executedQuantity || "";
  note.value = item.executionNote || "";

  const disabled = item.status === "settled";
  qty.disabled = disabled;
  note.disabled = disabled;
  executionForm.querySelector("button[type='submit']").disabled = disabled;
  node.querySelector(".settle-btn").disabled = disabled || !item.executedQuantity;
  node.querySelector(".confirm-btn").disabled = item.status !== "settlement_pending";

  executionForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    try {
      await request(`/api/campaigns/${item.id}/execution`, {
        method: "PUT",
        body: JSON.stringify({
          executedQuantity: Number(qty.value),
          executionNote: note.value.trim()
        })
      });
      showMessage("执行数据已保存。");
      await loadCampaigns();
    } catch (error) {
      showMessage(error.message, true);
    }
  });

  node.querySelector(".settle-btn").addEventListener("click", async () => {
    try {
      await request(`/api/campaigns/${item.id}/settlement`, { method: "POST", body: "{}" });
      showMessage("结算单已生成。");
      await loadCampaigns();
    } catch (error) {
      showMessage(error.message, true);
    }
  });

  node.querySelector(".confirm-btn").addEventListener("click", async () => {
    try {
      await request(`/api/campaigns/${item.id}/confirm`, { method: "POST", body: "{}" });
      showMessage("结算已确认。");
      await loadCampaigns();
    } catch (error) {
      showMessage(error.message, true);
    }
  });

  return node;
}

form.addEventListener("input", updatePreview);
form.addEventListener("submit", async (event) => {
  event.preventDefault();
  try {
    await request("/api/campaigns", {
      method: "POST",
      body: JSON.stringify(readQuoteForm())
    });
    showMessage("报价已创建。");
    await loadCampaigns();
  } catch (error) {
    showMessage(error.message, true);
  }
});

refreshBtn.addEventListener("click", async () => {
  try {
    await loadCampaigns();
    showMessage("数据已刷新。");
  } catch (error) {
    showMessage(error.message, true);
  }
});

updatePreview();
loadCampaigns().catch((error) => showMessage(error.message, true));

function initReportMonth() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  reportMonth.value = `${y}-${m}`;
}

function switchTab(tabName) {
  tabBtns.forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tab === tabName);
  });
  tabContents.forEach((content) => {
    content.classList.toggle("active", content.id === `tab-${tabName}`);
  });
  if (tabName === "reports") {
    loadMonthlyReport();
  }
}

tabBtns.forEach((btn) => {
  btn.addEventListener("click", () => switchTab(btn.dataset.tab));
});

reportMonth.addEventListener("change", () => {
  loadMonthlyReport();
});

async function loadMonthlyReport() {
  const month = reportMonth.value;
  if (!month) return;
  try {
    const data = await request(`/api/reports/monthly-settlement?month=${month}`);
    renderMonthlyReport(data);
  } catch (error) {
    showMessage(error.message, true);
  }
}

function renderMonthlyReport(report) {
  const tbody = reportTable.querySelector("tbody");
  const tfoot = reportTable.querySelector("tfoot");
  tbody.textContent = "";
  tfoot.textContent = "";

  reportTotalCount.textContent = number.format(report.totalCount || 0);
  reportTotalAmount.textContent = money.format(report.totalAmount || 0);

  const hasData = report.rows && report.rows.length > 0;
  reportEmpty.style.display = hasData ? "none" : "block";
  reportTable.style.display = hasData ? "table" : "none";

  if (!hasData) return;

  report.rows.forEach((row) => {
    const tr = document.createElement("tr");
    const tdChannel = document.createElement("td");
    tdChannel.textContent = row.channel;
    const tdCount = document.createElement("td");
    tdCount.className = "num";
    tdCount.textContent = number.format(row.campaignCount || 0);
    const tdAmount = document.createElement("td");
    tdAmount.className = "num";
    tdAmount.textContent = money.format(row.settlementAmount || 0);
    tr.appendChild(tdChannel);
    tr.appendChild(tdCount);
    tr.appendChild(tdAmount);
    tbody.appendChild(tr);
  });

  const trTotal = document.createElement("tr");
  const tdTotalLabel = document.createElement("td");
  tdTotalLabel.className = "total";
  tdTotalLabel.textContent = "合计";
  const tdTotalCount = document.createElement("td");
  tdTotalCount.className = "num total";
  tdTotalCount.textContent = number.format(report.totalCount || 0);
  const tdTotalAmount = document.createElement("td");
  tdTotalAmount.className = "num total";
  tdTotalAmount.textContent = money.format(report.totalAmount || 0);
  trTotal.appendChild(tdTotalLabel);
  trTotal.appendChild(tdTotalCount);
  trTotal.appendChild(tdTotalAmount);
  tfoot.appendChild(trTotal);
}

exportCsvBtn.addEventListener("click", async () => {
  const month = reportMonth.value;
  if (!month) {
    showMessage("请先选择月份", true);
    return;
  }
  try {
    const response = await fetch(`/api/reports/monthly-settlement/export?month=${month}`);
    if (!response.ok) {
      const err = await response.json().catch(() => ({ error: "导出失败" }));
      throw new Error(err.error || "导出失败");
    }
    const blob = await response.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `monthly_settlement_${month}.csv`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    showMessage("CSV 已导出下载");
  } catch (error) {
    showMessage(error.message, true);
  }
});

initReportMonth();

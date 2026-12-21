import { parseUploadedFiles } from "./instagram-parser.js";
import { analyzeRelationships } from "./analyzer.js";
import {
  AutoSyncScheduler,
  applySnapshot,
  clearAppState,
  createInitialDemoData,
  fetchFromEndpoint,
  loadAppState,
  loadSettings,
  saveAppState,
  saveSettings,
  simulateDemoPing,
} from "./sync-service.js";

const TAB_TITLES = {
  followers: "Beni Takip Edenler",
  following: "Takip Ettiklerim",
  unfollowers: "Takipten Çıkanlar",
  notFollowingBack: "Benim Takip Edip Beni Takip Etmeyenler",
  fans: "Beni Takip Edip Benim Takip Etmediklerim",
};

let settings = loadSettings();
let appState = loadAppState();
let activeTab = "followers";
let searchQuery = "";
let sortOrder = "az";

// DOM Öğeleri
const els = {
  statusDot: document.getElementById("statusDot"),
  syncStatusText: document.getElementById("syncStatusText"),
  countdownDisplay: document.getElementById("countdownDisplay"),
  toggleAutoSyncBtn: document.getElementById("toggleAutoSyncBtn"),
  syncNowBtn: document.getElementById("syncNowBtn"),
  openSettingsBtn: document.getElementById("openSettingsBtn"),
  dropZone: document.getElementById("dropZone"),
  activeUsernameBadge: document.getElementById("activeUsernameBadge"),
  usernameInput: document.getElementById("usernameInput"),
  connectUsernameBtn: document.getElementById("connectUsernameBtn"),
  fileInput: document.getElementById("fileInput"),
  loadDemoBtn: document.getElementById("loadDemoBtn"),
  clearDataBtn: document.getElementById("clearDataBtn"),
  countFollowers: document.getElementById("countFollowers"),
  countFollowing: document.getElementById("countFollowing"),
  countUnfollowers: document.getElementById("countUnfollowers"),
  countNotFollowingBack: document.getElementById("countNotFollowingBack"),
  countFans: document.getElementById("countFans"),
  listTitle: document.getElementById("listTitle"),
  listCountBadge: document.getElementById("listCountBadge"),
  userList: document.getElementById("userList"),
  searchInput: document.getElementById("searchInput"),
  sortSelect: document.getElementById("sortSelect"),
  exportCsvBtn: document.getElementById("exportCsvBtn"),
  historyList: document.getElementById("historyList"),
  snapshotCountBadge: document.getElementById("snapshotCountBadge"),
  settingsModal: document.getElementById("settingsModal"),
  settingsForm: document.getElementById("settingsForm"),
  closeSettingsBtn: document.getElementById("closeSettingsBtn"),
  cancelSettingsBtn: document.getElementById("cancelSettingsBtn"),
  syncModeSelect: document.getElementById("syncModeSelect"),
  endpointGroup: document.getElementById("endpointGroup"),
  endpointUrlInput: document.getElementById("endpointUrlInput"),
  intervalSelect: document.getElementById("intervalSelect"),
  toastContainer: document.getElementById("toastContainer"),
};

function showToast(message) {
  const toast = document.createElement("div");
  toast.className = "toast";
  toast.textContent = message;
  els.toastContainer.appendChild(toast);
  setTimeout(() => toast.remove(), 3500);
}

function formatSeconds(totalSec) {
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function formatDateTime(ts) {
  if (!ts) return "";
  return new Intl.DateTimeFormat("tr-TR", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    day: "2-digit",
    month: "2-digit",
  }).format(new Date(ts));
}

function getComputedLists() {
  return analyzeRelationships({
    followers: appState.followers,
    following: appState.following,
    knownUnfollowers: appState.knownUnfollowers,
  });
}

function getFilteredUsers(lists) {
  const raw = lists[activeTab] || [];
  const q = searchQuery.trim().toLowerCase();

  let filtered = q
    ? raw.filter((u) => u.username.toLowerCase().includes(q))
    : [...raw];

  if (sortOrder === "az") {
    filtered.sort((a, b) => a.username.localeCompare(b.username, "tr"));
  } else if (sortOrder === "za") {
    filtered.sort((a, b) => b.username.localeCompare(a.username, "tr"));
  } else if (sortOrder === "newest") {
    filtered.sort((a, b) => (b.unfollowedAt || b.timestamp || 0) - (a.unfollowedAt || a.timestamp || 0));
  }

  return filtered;
}

function render() {
  if (settings.username) {
    els.activeUsernameBadge.textContent = `@${settings.username}`;
    els.activeUsernameBadge.hidden = false;
    els.usernameInput.value = settings.username;
  } else {
    els.activeUsernameBadge.hidden = true;
  }

  const lists = getComputedLists();

  // Sayaçlar
  els.countFollowers.textContent = lists.followers.length;
  els.countFollowing.textContent = lists.following.length;
  els.countUnfollowers.textContent = lists.unfollowers.length;
  els.countNotFollowingBack.textContent = lists.notFollowingBack.length;
  els.countFans.textContent = lists.fans.length;

  // Aktif sekme & kart vurgusu
  document.querySelectorAll("[data-tab]").forEach((el) => {
    el.classList.toggle("active", el.dataset.tab === activeTab);
  });

  const visibleUsers = getFilteredUsers(lists);
  els.listTitle.textContent = TAB_TITLES[activeTab];
  els.listCountBadge.textContent = `${visibleUsers.length} kişi`;

  // Kullanıcı listesi
  els.userList.innerHTML = "";
  if (!visibleUsers.length) {
    const li = document.createElement("li");
    li.className = "empty-state";
    li.textContent =
      appState.followers.length || appState.following.length
        ? "Bu listede eşleşen kullanıcı bulunamadı."
        : "Henüz veri yüklenmedi. JSON/ZIP yükleyin veya Demo Veri Yükle butonuna tıklayın.";
    els.userList.appendChild(li);
  } else {
    const fragment = document.createDocumentFragment();
    for (const user of visibleUsers) {
      const li = document.createElement("li");
      li.className = "user-item";

      const initials = user.username.slice(0, 2).toUpperCase();
      const subText = user.unfollowedAt
        ? `Takipten çıkış tespiti: ${formatDateTime(user.unfollowedAt)}`
        : user.timestamp
        ? `Kayıt: ${formatDateTime(user.timestamp * 1000)}`
        : "Instagram kullanıcısı";

      li.innerHTML = `
        <div class="user-left">
          <div class="avatar">${initials}</div>
          <div>
            <a class="username" href="${user.href}" target="_blank" rel="noopener noreferrer">@${user.username}</a>
            <div class="user-sub">${subText}</div>
          </div>
        </div>
        <div class="user-actions">
          <a class="profile-link" href="${user.href}" target="_blank" rel="noopener noreferrer">Profili Aç ↗</a>
        </div>
      `;
      fragment.appendChild(li);
    }
    els.userList.appendChild(fragment);
  }

  // Geçmiş listesi
  const history = appState.history || [];
  els.snapshotCountBadge.textContent = `${history.length} kayıt`;
  els.historyList.innerHTML = "";

  if (!history.length) {
    const li = document.createElement("li");
    li.className = "empty-state small";
    li.textContent = "Henüz kontrol kaydı yok.";
    els.historyList.appendChild(li);
  } else {
    for (const item of history) {
      const li = document.createElement("li");
      li.className = "history-item";
      li.innerHTML = `
        <div class="history-time">${formatDateTime(item.timestamp)} · ${item.source}</div>
        <div class="history-diff">
          Takipçi: <strong>${item.followersCount}</strong> | Takip: <strong>${item.followingCount}</strong>
          ${item.newCount ? ` · <span class="diff-new">+${item.newCount} yeni</span>` : ""}
          ${item.lostCount ? ` · <span class="diff-unfollow">-${item.lostCount} çıkan</span>` : ""}
        </div>
      `;
      els.historyList.appendChild(li);
    }
  }
}

function updateSnapshotAndRender({ followers, following, sourceLabel }) {
  appState = applySnapshot(appState, { followers, following, sourceLabel });
  saveAppState(appState);
  render();

  const lost = appState.lastDiff?.lostFollowers?.length || 0;
  const gained = appState.lastDiff?.newFollowers?.length || 0;
  if (lost > 0 || gained > 0) {
    showToast(`Güncellendi: +${gained} yeni takipçi, -${lost} takipten çıkan`);
  } else {
    showToast(`Veriler güncellendi (${sourceLabel}).`);
  }
}

async function runSync(isManualTrigger = false) {
  els.syncStatusText.textContent = "Kontrol ediliyor...";
  els.statusDot.classList.remove("error", "paused");

  try {
    if (settings.syncMode === "endpoint") {
      const data = await fetchFromEndpoint(settings.endpointUrl, settings.username);
      updateSnapshotAndRender({
        ...data,
        sourceLabel: settings.username ? `API Ping (@${settings.username})` : "API Ping",
      });
    } else if (settings.syncMode === "demo") {
      const data = simulateDemoPing(appState);
      updateSnapshotAndRender({
        ...data,
        sourceLabel: isManualTrigger ? "Manuel Demo Ping" : "Otomatik 10dk Ping",
      });
    } else {
      showToast("Manuel mod aktif: Yeni Instagram JSON/ZIP dosyanızı yükleyebilirsiniz.");
    }
    els.syncStatusText.textContent = `Son: ${formatDateTime(Date.now()).split(" ")[1] || "Güncel"}`;
  } catch (err) {
    els.statusDot.classList.add("error");
    els.syncStatusText.textContent = "Ping Hatası";
    showToast(`Güncelleme hatası: ${err.message}`);
  } finally {
    scheduler.reset();
  }
}

const scheduler = new AutoSyncScheduler({
  intervalSeconds: settings.intervalSeconds,
  onTick: (remaining, isPaused) => {
    els.countdownDisplay.textContent = formatSeconds(remaining);
    els.statusDot.classList.toggle("paused", isPaused);
    els.toggleAutoSyncBtn.textContent = isPaused ? "▶️ Başlat" : "⏸️ Duraklat";
    if (isPaused) {
      els.syncStatusText.textContent = "Duraklatıldı";
    } else if (els.syncStatusText.textContent === "Duraklatıldı" || els.syncStatusText.textContent === "Bekleniyor") {
      els.syncStatusText.textContent = "Aktif";
    }
  },
  onTrigger: () => runSync(false),
});

// Olay Dinleyicileri
document.querySelectorAll("[data-tab]").forEach((btn) => {
  btn.addEventListener("click", () => {
    activeTab = btn.dataset.tab;
    render();
  });
});

els.searchInput.addEventListener("input", (e) => {
  searchQuery = e.target.value;
  render();
});

els.sortSelect.addEventListener("change", (e) => {
  sortOrder = e.target.value;
  render();
});

els.toggleAutoSyncBtn.addEventListener("click", () => {
  scheduler.togglePause();
});

els.syncNowBtn.addEventListener("click", () => {
  runSync(true);
});

els.loadDemoBtn.addEventListener("click", () => {
  const demo = createInitialDemoData();
  updateSnapshotAndRender({ ...demo, sourceLabel: "Demo Başlangıç" });
  scheduler.reset();
});

els.connectUsernameBtn.addEventListener("click", () => {
  const raw = els.usernameInput.value.trim().replace(/^@/, "");
  if (!raw) {
    showToast("Lütfen geçerli bir Instagram kullanıcı adı yazın.");
    return;
  }
  settings = { ...settings, username: raw };
  saveSettings(settings);
  render();

  if (settings.syncMode === "endpoint" && settings.endpointUrl) {
    runSync(true);
  } else {
    showToast(
      `@${raw} kaydedildi. Not: Instagram tarayıcıdan doğrudan kullanıcı adıyla liste çekmeye izin vermez; ZIP/JSON yükleyebilir veya Ayarlar'dan kendi yerel API'nizi bağlayabilirsiniz.`
    );
  }
});

els.clearDataBtn.addEventListener("click", () => {
  clearAppState();
  appState = loadAppState();
  render();
  showToast("Tüm yerel kayıtlar temizlendi.");
});

// Dosya Yükleme & Sürükle-Bırak
async function handleFiles(fileList) {
  if (!fileList?.length) return;
  try {
    const parsed = await parseUploadedFiles(fileList);
    const followers = parsed.followers.length ? parsed.followers : appState.followers;
    const following = parsed.following.length ? parsed.following : appState.following;
    updateSnapshotAndRender({ followers, following, sourceLabel: "Dosya Yükleme" });
    scheduler.reset();
  } catch (err) {
    showToast(`Dosya okunamadı: ${err.message}`);
  }
}

els.fileInput.addEventListener("change", (e) => {
  handleFiles(e.target.files);
  e.target.value = "";
});

els.dropZone.addEventListener("dragover", (e) => {
  e.preventDefault();
  els.dropZone.classList.add("drag-over");
});

els.dropZone.addEventListener("dragleave", () => {
  els.dropZone.classList.remove("drag-over");
});

els.dropZone.addEventListener("drop", (e) => {
  e.preventDefault();
  els.dropZone.classList.remove("drag-over");
  handleFiles(e.dataTransfer.files);
});

// CSV Dışa Aktarma
els.exportCsvBtn.addEventListener("click", () => {
  const users = getFilteredUsers(getComputedLists());
  if (!users.length) {
    showToast("Dışa aktarılacak kullanıcı yok.");
    return;
  }
  const lines = ["username,profile_url", ...users.map((u) => `${u.username},${u.href}`)];
  const blob = new Blob(["\uFEFF" + lines.join("\n")], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `instatakip-${activeTab}.csv`;
  a.click();
  URL.revokeObjectURL(url);
});

// Ayarlar Modalı
function syncModalVisibility() {
  els.endpointGroup.style.display = els.syncModeSelect.value === "endpoint" ? "flex" : "none";
}

els.openSettingsBtn.addEventListener("click", () => {
  els.syncModeSelect.value = settings.syncMode;
  els.endpointUrlInput.value = settings.endpointUrl || "";
  els.intervalSelect.value = String(settings.intervalSeconds);
  syncModalVisibility();
  els.settingsModal.showModal();
});

els.syncModeSelect.addEventListener("change", syncModalVisibility);

els.closeSettingsBtn.addEventListener("click", () => els.settingsModal.close());
els.cancelSettingsBtn.addEventListener("click", () => els.settingsModal.close());

els.settingsForm.addEventListener("submit", (e) => {
  e.preventDefault();
  settings = {
    syncMode: els.syncModeSelect.value,
    endpointUrl: els.endpointUrlInput.value.trim(),
    intervalSeconds: Number(els.intervalSelect.value) || 600,
  };
  saveSettings(settings);
  scheduler.setIntervalSeconds(settings.intervalSeconds);
  els.settingsModal.close();
  showToast("Ayarlar kaydedildi.");
});

// Başlangıç
render();
scheduler.start();

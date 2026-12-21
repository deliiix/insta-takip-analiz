import { extractUserArray } from "./instagram-parser.js";
import { diffSnapshots } from "./analyzer.js";

const STATE_KEY = "instatakip_state_v1";
const SETTINGS_KEY = "instatakip_settings_v1";

export const DEFAULT_SETTINGS = {
  username: "",
  syncMode: "manual", // 'manual' | 'endpoint' | 'demo'
  endpointUrl: "",
  intervalSeconds: 600, // 10 dakika
};

export function loadSettings() {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(settings) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
}

export function loadAppState() {
  try {
    const raw = localStorage.getItem(STATE_KEY);
    if (!raw) {
      return {
        followers: [],
        following: [],
        knownUnfollowers: [],
        history: [],
        lastSyncAt: null,
      };
    }
    return JSON.parse(raw);
  } catch {
    return {
      followers: [],
      following: [],
      knownUnfollowers: [],
      history: [],
      lastSyncAt: null,
    };
  }
}

export function saveAppState(state) {
  localStorage.setItem(STATE_KEY, JSON.stringify(state));
}

export function clearAppState() {
  localStorage.removeItem(STATE_KEY);
}

/**
 * Yeni gelen takipçi/takip edilen verisini mevcut duruma işler,
 * takipten çıkanları ve yeni takipçileri tespit eder.
 */
export function applySnapshot(currentState, { followers, following, sourceLabel }) {
  const prevFollowers = currentState.followers || [];
  const hasPrevious = prevFollowers.length > 0;

  let newFollowers = [];
  let lostFollowers = [];
  let updatedUnfollowers = [...(currentState.knownUnfollowers || [])];

  if (hasPrevious) {
    const diff = diffSnapshots(prevFollowers, followers);
    newFollowers = diff.newFollowers;
    lostFollowers = diff.lostFollowers;

    // Yeni çıkanları birleştir (tekrarsız)
    const unfollowMap = new Map(updatedUnfollowers.map((u) => [u.username.toLowerCase(), u]));
    for (const lost of lostFollowers) {
      unfollowMap.set(lost.username.toLowerCase(), lost);
    }
    // Geri takip etmeye başlayanları takipten çıkanlardan sil
    const currentKeys = new Set(followers.map((u) => u.username.toLowerCase()));
    for (const key of Array.from(unfollowMap.keys())) {
      if (currentKeys.has(key)) {
        unfollowMap.delete(key);
      }
    }
    updatedUnfollowers = Array.from(unfollowMap.values());
  }

  const historyEntry = {
    id: crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),
    timestamp: Date.now(),
    source: sourceLabel,
    followersCount: followers.length,
    followingCount: following.length,
    newCount: newFollowers.length,
    lostCount: lostFollowers.length,
  };

  return {
    followers,
    following,
    knownUnfollowers: updatedUnfollowers,
    history: [historyEntry, ...(currentState.history || [])].slice(0, 50),
    lastSyncAt: Date.now(),
    lastDiff: { newFollowers, lostFollowers },
  };
}

export function createInitialDemoData() {
  const makeUser = (u, daysAgo = 10) => ({
    username: u,
    href: `https://www.instagram.com/${u}`,
    timestamp: Math.floor(Date.now() / 1000) - daysAgo * 86400,
  });

  const followers = [
    makeUser("ahmet.yilmaz", 30),
    makeUser("zeynep_kaya", 25),
    makeUser("mert.demir", 21),
    makeUser("elif_celik", 18),
    makeUser("caner.ozturk", 15),
    makeUser("selin.aksoy", 12),
    makeUser("burak_koc", 8),
    makeUser("irem.sahin", 5),
    makeUser("onur_arslan", 3),
    makeUser("melis.ayd", 1),
  ];

  const following = [
    makeUser("ahmet.yilmaz", 30),
    makeUser("zeynep_kaya", 25),
    makeUser("mert.demir", 21),
    makeUser("elif_celik", 18),
    makeUser("caner.ozturk", 15),
    makeUser("selin.aksoy", 12),
    makeUser("unlu_marka_tr", 40),
    makeUser("teknoloji.haber", 35),
    makeUser("gezgin.gunlugu", 14),
  ];

  return { followers, following };
}

export function simulateDemoPing(currentState) {
  if (!currentState.followers?.length) {
    return createInitialDemoData();
  }

  const followers = [...currentState.followers];
  const following = [...currentState.following];

  // Rastgele 1 kişiyi takipten çıkar (simülasyon için)
  if (followers.length > 3) {
    const idx = Math.floor(Math.random() * followers.length);
    followers.splice(idx, 1);
  }

  // %50 ihtimalle 1 yeni takipçi ekle
  if (Math.random() > 0.45) {
    const randomId = Math.floor(100 + Math.random() * 900);
    const uname = `yeni_takipci_${randomId}`;
    followers.unshift({
      username: uname,
      href: `https://www.instagram.com/${uname}`,
      timestamp: Math.floor(Date.now() / 1000),
    });
  }

  return { followers, following };
}

export async function fetchFromEndpoint(endpointUrl, username = "") {
  if (!endpointUrl) {
    throw new Error("Özel API Endpoint URL adresi tanımlı değil.");
  }

  const url = new URL(endpointUrl);
  if (username) {
    url.searchParams.set("username", username);
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 10000);

  try {
    const res = await fetch(url.toString(), { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`Sunucu hatası: HTTP ${res.status}`);
    }
    const json = await res.json();
    const followers = extractUserArray(json, "followers");
    const following = extractUserArray(json, "following");

    if (!followers.length && !following.length) {
      throw new Error("API yanıtında followers veya following verisi bulunamadı.");
    }
    return { followers, following };
  } finally {
    clearTimeout(timeoutId);
  }
}

export class AutoSyncScheduler {
  constructor({ intervalSeconds, onTick, onTrigger }) {
    this.intervalSeconds = intervalSeconds;
    this.remainingSeconds = intervalSeconds;
    this.isPaused = false;
    this.onTick = onTick;
    this.onTrigger = onTrigger;
    this.timerId = null;
  }

  start() {
    this.stop();
    this.onTick?.(this.remainingSeconds, this.isPaused);
    this.timerId = setInterval(() => {
      if (this.isPaused) return;
      this.remainingSeconds -= 1;
      if (this.remainingSeconds <= 0) {
        this.remainingSeconds = this.intervalSeconds;
        this.onTick?.(this.remainingSeconds, this.isPaused);
        this.onTrigger?.();
      } else {
        this.onTick?.(this.remainingSeconds, this.isPaused);
      }
    }, 1000);
  }

  stop() {
    if (this.timerId) {
      clearInterval(this.timerId);
      this.timerId = null;
    }
  }

  reset() {
    this.remainingSeconds = this.intervalSeconds;
    this.onTick?.(this.remainingSeconds, this.isPaused);
  }

  setIntervalSeconds(seconds) {
    this.intervalSeconds = seconds;
    this.remainingSeconds = seconds;
    this.onTick?.(this.remainingSeconds, this.isPaused);
  }

  togglePause() {
    this.isPaused = !this.isPaused;
    this.onTick?.(this.remainingSeconds, this.isPaused);
    return this.isPaused;
  }
}

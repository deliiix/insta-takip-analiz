/**
 * Instagram resmi veri indirme (JSON / ZIP) ve özel JSON formatlarını ayrıştırır.
 * Hem eski hem de yeni Meta dışa aktarım şemalarını destekler.
 */

function normalizeUser(entry) {
  if (!entry) return null;

  if (typeof entry === "string") {
    const clean = entry.trim().replace(/^@/, "");
    if (!clean) return null;
    return {
      username: clean,
      href: `https://www.instagram.com/${clean}`,
      timestamp: null,
    };
  }

  const stringData = Array.isArray(entry.string_list_data) ? entry.string_list_data[0] : null;
  const rawUsername =
    stringData?.value ||
    entry.title ||
    entry.username ||
    extractUsernameFromHref(stringData?.href || entry.href);

  if (!rawUsername || typeof rawUsername !== "string") return null;

  const username = rawUsername.trim().replace(/^@/, "");
  if (!username) return null;

  return {
    username,
    href: stringData?.href || entry.href || `https://www.instagram.com/${username}`,
    timestamp: stringData?.timestamp || entry.timestamp || null,
  };
}

function extractUsernameFromHref(href) {
  if (!href || typeof href !== "string") return null;
  try {
    const url = new URL(href);
    const parts = url.pathname.split("/").filter(Boolean);
    // Örn: /_u/kullaniciadi veya /kullaniciadi
    if (parts[0] === "_u" && parts[1]) return parts[1];
    return parts[0] || null;
  } catch {
    return null;
  }
}

export function deduplicateUsers(users) {
  const map = new Map();
  for (const user of users) {
    if (!user?.username) continue;
    const key = user.username.toLowerCase();
    if (!map.has(key)) {
      map.set(key, user);
    }
  }
  return Array.from(map.values());
}

export function extractUserArray(parsedJson, kind) {
  if (!parsedJson) return [];

  let rawList = [];
  if (Array.isArray(parsedJson)) {
    rawList = parsedJson;
  } else if (kind === "followers" && Array.isArray(parsedJson.relationships_followers)) {
    rawList = parsedJson.relationships_followers;
  } else if (kind === "following" && Array.isArray(parsedJson.relationships_following)) {
    rawList = parsedJson.relationships_following;
  } else if (Array.isArray(parsedJson[kind])) {
    rawList = parsedJson[kind];
  }

  return deduplicateUsers(rawList.map(normalizeUser).filter(Boolean));
}

/**
 * Yüklenen .json veya .zip dosyalarından takipçi ve takip edilen listelerini çıkarır.
 */
export async function parseUploadedFiles(fileList) {
  const files = Array.from(fileList || []);
  let followers = [];
  let following = [];

  for (const file of files) {
    const lowerName = file.name.toLowerCase();

    if (lowerName.endsWith(".zip")) {
      if (!window.JSZip) {
        throw new Error(
          "ZIP açıcı kütüphane yüklenemedi (çevrimdışı olabilirsiniz). Lütfen ZIP içindeki followers_1.json ve following.json dosyalarını seçin."
        );
      }
      const zip = await window.JSZip.loadAsync(file);
      const entries = Object.values(zip.files).filter((f) => !f.dir && f.name.toLowerCase().endsWith(".json"));

      for (const entry of entries) {
        const entryName = entry.name.toLowerCase();
        const isFollowerFile = /followers(_\d+)?\.json$/.test(entryName);
        const isFollowingFile = /following(_\d+)?\.json$/.test(entryName);
        if (!isFollowerFile && !isFollowingFile) continue;

        const text = await entry.async("string");
        const json = JSON.parse(text);
        if (isFollowerFile) {
          followers.push(...extractUserArray(json, "followers"));
        } else if (isFollowingFile) {
          following.push(...extractUserArray(json, "following"));
        }
      }
    } else if (lowerName.endsWith(".json")) {
      const text = await file.text();
      const json = JSON.parse(text);

      // Tek bir birleşik JSON dosyasıysa: { followers: [...], following: [...] }
      if (!Array.isArray(json) && (json.followers || json.following || json.relationships_followers || json.relationships_following)) {
        if (json.followers || json.relationships_followers) {
          followers.push(...extractUserArray(json, "followers"));
        }
        if (json.following || json.relationships_following) {
          following.push(...extractUserArray(json, "following"));
        }
      } else if (lowerName.includes("following")) {
        following.push(...extractUserArray(json, "following"));
      } else if (lowerName.includes("follower")) {
        followers.push(...extractUserArray(json, "followers"));
      } else {
        throw new Error(`"${file.name}" dosyasının takipçi mi takip edilen mi olduğu anlaşılamadı. Dosya adında follower veya following geçmelidir.`);
      }
    }
  }

  return {
    followers: deduplicateUsers(followers),
    following: deduplicateUsers(following),
  };
}

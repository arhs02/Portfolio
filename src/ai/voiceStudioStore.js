/**
 * $0 Browser-local voice clip store (IndexedDB) + static public/audio/manifest.json resolver.
 * Falls back cleanly in private windows or jsdom when indexedDB is unavailable.
 */

const DB_NAME = "ae_voice_studio_v1";
const STORE_NAME = "clips";
const DB_VERSION = 1;

let manifestCache = null;
let manifestPromise = null;

function openVoiceDb() {
  if (typeof window === "undefined" || typeof window.indexedDB === "undefined") {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveLocalVoiceClip(clipId, blob) {
  if (!clipId || !blob) return false;
  const db = await openVoiceDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).put(blob, String(clipId));
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

export async function getLocalVoiceClipBlob(clipId) {
  if (!clipId) return null;
  const db = await openVoiceDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).get(String(clipId));
      req.onsuccess = () => {
        db.close();
        resolve(req.result || null);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

export async function getLocalVoiceClipUrl(clipId) {
  const blob = await getLocalVoiceClipBlob(clipId);
  if (!blob || typeof URL === "undefined" || typeof URL.createObjectURL !== "function") {
    return null;
  }
  try {
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}

export async function deleteLocalVoiceClip(clipId) {
  if (!clipId) return false;
  const db = await openVoiceDb();
  if (!db) return false;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readwrite");
      tx.objectStore(STORE_NAME).delete(String(clipId));
      tx.oncomplete = () => {
        db.close();
        resolve(true);
      };
      tx.onerror = () => {
        db.close();
        resolve(false);
      };
    } catch {
      db.close();
      resolve(false);
    }
  });
}

export async function listLocalVoiceClipIds() {
  const db = await openVoiceDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).getAllKeys();
      req.onsuccess = () => {
        db.close();
        resolve(Array.isArray(req.result) ? req.result.map(String) : []);
      };
      req.onerror = () => {
        db.close();
        resolve([]);
      };
    } catch {
      db.close();
      resolve([]);
    }
  });
}

export function resetStaticVoiceManifestCache() {
  manifestCache = null;
  manifestPromise = null;
}

export async function loadStaticVoiceManifest() {
  if (manifestCache) return manifestCache;
  if (typeof window === "undefined" || typeof fetch !== "function") {
    return {};
  }
  const host = window.location?.hostname || "";
  if (!import.meta.env?.BASE_URL && !host) return {};
  if (!manifestPromise) {
    const base = import.meta.env?.BASE_URL || "/";
    const normalizedBase = base.endsWith("/") ? base : `${base}/`;
    manifestPromise = fetch(`${normalizedBase}audio/manifest.json`, { cache: "no-store" })
      .then((res) => (res.ok ? res.json() : null))
      .then((json) => {
        manifestCache = json && typeof json.clips === "object" ? json.clips : {};
        return manifestCache;
      })
      .catch(() => {
        manifestCache = {};
        return manifestCache;
      });
  }
  return manifestPromise;
}

export async function resolveVoiceClipUrl(clipId) {
  if (!clipId) return null;

  const localUrl = await getLocalVoiceClipUrl(clipId);
  if (localUrl) {
    return { url: localUrl, isObjectUrl: true, source: "local" };
  }

  const clips = await loadStaticVoiceManifest();
  const filename = clips?.[String(clipId)];
  if (typeof filename === "string" && filename.trim() && !/^[a-z]+:/i.test(filename)) {
    const base = import.meta.env?.BASE_URL || "/";
    const normalizedBase = base.endsWith("/") ? base : `${base}/`;
    const cleanFile = filename.replace(/^\/+/, "");
    return {
      url: `${normalizedBase}audio/${cleanFile}`,
      isObjectUrl: false,
      source: "static",
    };
  }

  return null;
}

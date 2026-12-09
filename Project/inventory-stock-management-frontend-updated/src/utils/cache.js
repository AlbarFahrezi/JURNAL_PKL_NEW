const memoryCache = {};
const CACHE_PREFIX = 'inv_page_cache_';

export function getPageCache(key) {
  if (memoryCache[key] !== undefined) {
    return memoryCache[key];
  }
  try {
    const raw = sessionStorage.getItem(`${CACHE_PREFIX}${key}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    memoryCache[key] = parsed;
    return parsed;
  } catch {
    return null;
  }
}

export function setPageCache(key, value) {
  memoryCache[key] = value;
  try {
    sessionStorage.setItem(`${CACHE_PREFIX}${key}`, JSON.stringify(value));
  } catch {
    // abaikan jika kuota sessionStorage penuh
  }
}

export function clearPageCache() {
  Object.keys(memoryCache).forEach((key) => {
    delete memoryCache[key];
  });
  try {
    Object.keys(sessionStorage).forEach((key) => {
      if (key.startsWith(CACHE_PREFIX)) {
        sessionStorage.removeItem(key);
      }
    });
  } catch {
    // abaikan error storage
  }
}
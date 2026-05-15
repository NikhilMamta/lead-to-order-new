const SCRIPT_URL = import.meta.env.VITE_GOOGLE_APPS_SCRIPT;

// ─── Per-sheet cache TTLs (ms) ────────────────────────────────────────────────
// FMS changes on every insert but rarely otherwise → 60s TTL gives near-instant
// repeated loads while still staying fresh. Dropdown/Login almost never change.
const SHEET_TTL_MS = {
  [(import.meta.env.VITE_DROPDOWN_SHEET || 'Dropdown')]: 10 * 60 * 1000, // 10 min
  [(import.meta.env.VITE_LOGIN_SHEET    || 'Login')]:    10 * 60 * 1000, // 10 min
  [(import.meta.env.VITE_FMS_SHEET      || 'FMS')]:          60 * 1000, // 60 sec
  [(import.meta.env.VITE_FLW_UP_SHEET   || 'Flw-Up')]:       60 * 1000, // 60 sec
  [(import.meta.env.VITE_ENQUIERY_SHEET || 'Enquiery')]:      60 * 1000, // 60 sec
};

// ─── In-memory session cache ──────────────────────────────────────────────────
// Key: sheetName → Value: { data, fetchedAt }
const _sessionCache = new Map();

function getTTL(sheetName) {
  return SHEET_TTL_MS[sheetName] ?? (2 * 60 * 1000); // default 2 min
}

function isCacheable(sheetName) {
  return sheetName in SHEET_TTL_MS;
}

function getCached(sheetName) {
  const entry = _sessionCache.get(sheetName);
  if (!entry) return null;
  if (Date.now() - entry.fetchedAt > getTTL(sheetName)) {
    _sessionCache.delete(sheetName);
    return null;
  }
  return entry.data;
}

function setCached(sheetName, data) {
  _sessionCache.set(sheetName, { data, fetchedAt: Date.now() });
}

/**
 * Peek at the cache without triggering a network request.
 * Returns cached data if fresh, or null if missing/stale.
 * Use this to implement stale-while-revalidate in pages.
 */
export const peekCache = (sheetName) => getCached(sheetName);

/**
 * Fetch data from a specific sheet (cache-aware).
 * Returns cached data instantly if available, otherwise fetches from Apps Script.
 */
export const fetchSheetData = async (sheetName) => {
  if (isCacheable(sheetName)) {
    const cached = getCached(sheetName);
    if (cached) return cached;
  }

  try {
    const response = await fetch(`${SCRIPT_URL}?sheet=${encodeURIComponent(sheetName)}`);
    const result = await response.json();
    if (result.success) {
      if (isCacheable(sheetName)) setCached(sheetName, result.data);
      return result.data;
    } else {
      throw new Error(result.error || 'Failed to fetch sheet data');
    }
  } catch (error) {
    console.error('API Error:', error);
    throw error;
  }
};

/**
 * Fetch multiple sheets in ONE HTTP request (2 round-trips → 1).
 * Cache-aware: only fetches sheets that are missing or stale.
 *
 * @param {string[]} sheetNames
 * @returns {Promise<Record<string, any[]>>}
 */
export const fetchMultiSheetData = async (sheetNames) => {
  const result = {};
  const missing = [];

  for (const name of sheetNames) {
    const cached = getCached(name);
    if (cached) {
      result[name] = cached;
    } else {
      missing.push(name);
    }
  }

  if (missing.length === 0) return result;

  // Single sheet → regular fetch (avoids multi overhead)
  if (missing.length === 1) {
    result[missing[0]] = await fetchSheetData(missing[0]);
    return result;
  }

  // Batch all missing sheets in one HTTP call
  try {
    const url = `${SCRIPT_URL}?action=multi&sheets=${encodeURIComponent(missing.join(','))}`;
    const response = await fetch(url);
    const json = await response.json();

    if (!json.success) throw new Error(json.error || 'Multi-fetch failed');

    for (const name of missing) {
      const data = json.data[name] ?? [];
      if (isCacheable(name)) setCached(name, data);
      result[name] = data;
    }
  } catch (error) {
    console.error('Multi-fetch Error:', error);
    // Graceful fallback: individual fetches
    await Promise.all(missing.map(async (name) => {
      result[name] = await fetchSheetData(name);
    }));
  }

  return result;
};

/**
 * Stale-while-revalidate helper.
 * Returns cached data immediately (stale), then fetches fresh data in the
 * background and calls onUpdate(freshData) when done.
 *
 * @param {string[]} sheetNames   Sheets to fetch
 * @param {function} onUpdate     Called with fresh {sheetName: data} map when ready
 * @returns {{ stale: Record<string,any[]>, isStale: boolean }}
 */
export const fetchSWR = (sheetNames, onUpdate) => {
  const fmsSheet      = import.meta.env.VITE_FMS_SHEET      || 'FMS';
  const dropdownSheet = import.meta.env.VITE_DROPDOWN_SHEET || 'Dropdown';

  // Peek: collect any cached data synchronously
  const stale = {};
  let hasStale = false;

  for (const name of sheetNames) {
    const cached = getCached(name);
    if (cached) {
      stale[name] = cached;
      hasStale = true;
    }
  }

  // Always kick off a background fetch to get fresh data
  fetchMultiSheetData(sheetNames).then(onUpdate).catch(console.error);

  return { stale, isStale: hasStale };
};

/**
 * POST an action to the Apps Script backend.
 */
export const postToSheet = async (sheetName, action, params = {}) => {
  try {
    const queryParams = new URLSearchParams({ sheetName, action, ...params });
    const response = await fetch(`${SCRIPT_URL}?${queryParams.toString()}`, {
      method: 'POST'
    });
    return await response.json();
  } catch (error) {
    console.error('API Post Error:', error);
    throw error;
  }
};

/**
 * Invalidate the in-memory cache for a specific sheet (call after writes).
 */
export const invalidateCache = (sheetName) => {
  _sessionCache.delete(sheetName);
};

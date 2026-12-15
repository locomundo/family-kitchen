// The browser copy of the app's data, for use with no internet.
// Pure functions: app.js does the saving and loading.
const KEYS = ["recipes", "plan", "grocery", "ratings", "foodRules"];

// Turns the app's data into the text that is saved in the browser.
export function cacheText(data) {
  const copy = {};
  for (const k of KEYS) copy[k] = data[k] || [];
  return JSON.stringify(copy);
}

// Reads that text back. A missing list (an old copy) becomes an empty list.
// A missing or damaged copy gives null, never an error.
export function readCache(text) {
  try {
    const c = JSON.parse(text || "null");
    if (!c || typeof c !== "object" || Array.isArray(c)) return null;
    const out = {};
    for (const k of KEYS) out[k] = Array.isArray(c[k]) ? c[k] : [];
    return out;
  } catch { return null; }
}

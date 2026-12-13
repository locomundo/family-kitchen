// Tells which phases a food is avoided or limited in, for one ingredient line.
// A rule is { food, words, unless, phases }. words are what to look for, unless are
// phrases that cancel a match ("black pepper" for pepper), and phases maps 1 (Strict),
// 2 (Month 3) and 3 (Reintroduce) to "avoid", "ok" or { limit: "<text>" }.

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// The phrase as a pattern: whole words only. With plural, the last word also matches
// its plural (tomato, tomatoes; berry, berries).
function phrase(text, plural) {
  const words = text.toLowerCase().trim().split(/\s+/).map(escape);
  let last = words.pop();
  if (plural) {
    const ies = last.endsWith("y") ? `|${last.slice(0, -1)}ies` : "";
    last = `(?:${last}(?:s|es)?${ies})`;
  }
  return new RegExp(`(?<![a-z])${[...words, last].join("\\s+")}(?![a-z])`, "g");
}

export function matchFoods(line, rules) {
  const text = String(line || "").toLowerCase();
  const found = [];
  for (const rule of rules || []) {
    let rest = text;
    for (const u of rule.unless || []) rest = rest.replace(phrase(u, true), " ");
    if (!(rule.words || []).some((w) => phrase(w, true).test(rest))) continue;
    const phases = {};
    for (const n of [1, 2, 3]) {
      const s = (rule.phases || {})[n];
      phases[n] = s === "avoid" || (s && typeof s === "object" && s.limit) ? s : null;
    }
    found.push({ food: rule.food, phases });
  }
  return found;
}

const PHASE_NAMES = { 1: "Strict", 2: "Month 3", 3: "Reintroduce" };

export function phaseLabel(n) {
  return PHASE_NAMES[n] || "";
}

export function phaseTags(phases) {
  const p = [...(phases || [])].map(Number).filter((n) => PHASE_NAMES[n]).sort((a, b) => a - b);
  if (p.length === 3) return "All phases";
  return p.map(phaseLabel).join(", ");
}

// Which boxes the form should show. state is { checked: {1,2,3 -> bool}, touched: {1,2,3 -> bool} }.
// A box the human touched stays as it is. Any other box is unticked when a line has
// an "avoid" food for that phase, and ticked otherwise. Limit foods never untick a box.
export function suggestPhases(lines, rules, state) {
  const avoided = { 1: false, 2: false, 3: false };
  for (const line of lines || []) {
    for (const m of matchFoods(line, rules)) {
      for (const n of [1, 2, 3]) if (m.phases[n] === "avoid") avoided[n] = true;
    }
  }
  const out = {};
  for (const n of [1, 2, 3]) {
    out[n] = (state?.touched || {})[n] ? !!(state?.checked || {})[n] : !avoided[n];
  }
  return out;
}

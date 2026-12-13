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

// Tags for a recipe: one per phase and food that is avoided or limited, from the
// recipe's ingredient lines. Each tag is { phase, kind: "avoid" | "limit", food, text }.
// A limit tag is only a note; it never takes a phase away from a recipe.
export function foodTags(lines, rules) {
  const tags = [];
  const seen = new Set();
  for (const line of lines || []) {
    for (const m of matchFoods(line, rules)) {
      for (const n of [1, 2, 3]) {
        const s = m.phases[n];
        if (!s || seen.has(`${n}|${m.food}`)) continue;
        seen.add(`${n}|${m.food}`);
        const text = s === "avoid" ? `${phaseLabel(n)}: avoid ${m.food}` : `${phaseLabel(n)}: limit ${m.food}, ${s.limit}`;
        tags.push({ phase: n, kind: s === "avoid" ? "avoid" : "limit", food: m.food, text });
      }
    }
  }
  return tags.sort((a, b) => a.phase - b.phase);
}

// Short tags for a recipe: one per food and kind (avoid or limit), with the food's
// phases grouped in it, such as "Avoid tomato: Strict, Month 3" or "Limit beans: all phases".
// Each tag is { kind, food, phases, text, detail }. detail is the limit text of a limit tag
// ("" for avoid) and is never part of text. Avoid tags come before limit tags.
export function groupedFoodTags(lines, rules) {
  const groups = new Map();
  for (const t of foodTags(lines, rules)) {
    const key = `${t.kind}|${t.food}`;
    if (!groups.has(key)) groups.set(key, { kind: t.kind, food: t.food, phases: [], details: [] });
    const g = groups.get(key);
    g.phases.push(t.phase);
    const d = t.kind === "limit" ? t.text.slice(t.text.indexOf(`limit ${t.food}, `) + `limit ${t.food}, `.length) : "";
    if (d && !g.details.includes(d)) g.details.push(d);
  }
  const label = (p) => (p.length === 3 ? "all phases" : p.map(phaseLabel).join(", "));
  const tags = [...groups.values()].map((g) => ({
    kind: g.kind, food: g.food, phases: g.phases,
    text: `${g.kind === "avoid" ? "Avoid" : "Limit"} ${g.food}: ${label(g.phases)}`,
    detail: g.details.join("; "),
  }));
  return [...tags.filter((t) => t.kind === "avoid"), ...tags.filter((t) => t.kind === "limit")];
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

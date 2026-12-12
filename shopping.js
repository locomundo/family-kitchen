// Turns recipe ingredient lines ("2 tins chickpeas", "½ tsp turmeric", "Salt") into a
// shopping list: parses quantity, unit and name, adds up the same item across recipes,
// and sorts each item into a store section.

const FRAC = { "½": 1 / 2, "⅓": 1 / 3, "⅔": 2 / 3, "¼": 1 / 4, "¾": 3 / 4, "⅛": 1 / 8 };
const UNITS = {
  g: "g", gr: "g", gram: "g", grams: "g", kg: "kg", ml: "ml", l: "l", litre: "l", litres: "l", liter: "l", liters: "l",
  tbsp: "tbsp", tsp: "tsp", cup: "cup", cups: "cup", oz: "oz",
  tin: "tin", tins: "tin", can: "tin", cans: "tin", jar: "jar", jars: "jar", tub: "tub", tubs: "tub",
  block: "block", blocks: "block", pack: "pack", packs: "pack", bag: "bag", bags: "bag",
  handful: "handful", handfuls: "handful", bunch: "bunch", bunches: "bunch", pinch: "pinch",
  thumb: "thumb", clove: "clove", cloves: "clove", stick: "stick", sticks: "stick", fillet: "fillet", fillets: "fillet",
};
const NUM = String.raw`\d+(?:[.,]\d+)?`;

function readQty(s) {
  let m = s.match(new RegExp(`^(${NUM})\\s*/\\s*(\\d+)\\s*`));
  if (m) return [num(m[1]) / Number(m[2]), s.slice(m[0].length)];
  m = s.match(new RegExp(`^(${NUM})?\\s*([½⅓⅔¼¾⅛])?\\s*`));
  if (!m || (!m[1] && !m[2])) return [null, s];
  let q = (m[1] ? num(m[1]) : 0) + (m[2] ? FRAC[m[2]] : 0);
  let rest = s.slice(m[0].length);
  const r = rest.match(new RegExp(`^[–-]\\s*(${NUM})\\s*`)); // "3–4": take the larger amount
  if (r) { q = num(r[1]); rest = rest.slice(r[0].length); }
  return [q, rest];
}
const num = (x) => Number(String(x).replace(",", "."));

const KEEP = /(?:us|ss|is|ves|os)$/;
function singular(w) {
  if (KEEP.test(w)) return w;
  if (/illies$/.test(w)) return w.slice(0, -2); // chillies -> chilli
  if (/ies$/.test(w)) return w.slice(0, -3) + "y";
  if (/oes$/.test(w)) return w.slice(0, -2);
  if (/(?:ch|sh)es$/.test(w)) return w.slice(0, -2);
  if (/s$/.test(w) && w.length > 3) return w.slice(0, -1);
  return w;
}

export function parseLine(raw) {
  let s = String(raw).trim();
  let optional = false;
  const opt = s.match(/^optional\s*:?\s*/i);
  if (opt) { optional = true; s = s.slice(opt[0].length); }
  if (/\(optional\)/i.test(s)) { optional = true; s = s.replace(/\s*\(optional\)/i, ""); }
  let [qty, rest] = readQty(s);
  let unit = "";
  const w = rest.match(/^([a-zA-Z]+)\.?\s+/);
  if (qty !== null && w && UNITS[w[1].toLowerCase()]) { unit = UNITS[w[1].toLowerCase()]; rest = rest.slice(w[0].length).replace(/^of\s+/i, ""); }
  // Name: up to the first comma or bracket ("1 jar passata (no added sugar)" -> "passata")
  let name = rest.split(/\s*[,(]/)[0].trim() || rest.trim();
  // "3 garlic cloves" -> unit clove, name garlic
  const cl = name.match(/^(.*?)\s+cloves?$/i);
  if (cl && !unit) { unit = "clove"; name = cl[1]; }
  const words = name.toLowerCase().split(/\s+/);
  words[words.length - 1] = singular(words[words.length - 1]);
  const key = words.join(" ");
  return { raw: String(raw).trim(), qty, unit, name, key, optional, section: sectionFor(key, unit) };
}

export const SECTIONS = [
  ["veg", "Vegetables & fruit"],
  ["herbs", "Fresh herbs"],
  ["fridge", "Eggs, dairy & chilled"],
  ["protein", "Fish & meat"],
  ["grains", "Grains, noodles & flours"],
  ["tins", "Beans, tins & jars"],
  ["nuts", "Nuts & seeds"],
  ["other", "Other"],
  ["pantry", "Pantry: check you have it"],
];
const RULES = [
  ["pantry", /^(salt|pepper|black pepper|water|warm water|ice)$|\boil\b|vinegar|cumin|turmeric|paprika|cinnamon|oregano|curry|nutmeg|bay leaf|baking (soda|powder)|stevia|vanilla|coconut aminos|tahini|dried|ground |chilli flakes|tea\b/],
  ["protein", /salmon|fish|cod|tuna|prawn|shrimp|chicken|beef|turkey|lamb|pork|mince|meat/],
  ["fridge", /\begg|yoghurt|yogurt|feta|parmesan|cheese|butter$|kefir|tofu|tempeh|hummus|milk/],
  ["grains", /quinoa|rice|buckwheat|soba|noodle|pasta|\boat|flour|millet|amaranth|teff/],
  ["tins", /chickpea|lentil|bean|passata|stock|coconut milk|olive$|caper/],
  ["nuts", /seed|almond|chia|flax|hemp|walnut|cashew|pecan|hazelnut|coconut flake|desiccated|nut butter/],
  ["herbs", /parsley|coriander|cilantro|dill|mint|basil|chive|thyme|rosemary|sage/],
  ["veg", /onion|shallot|garlic|ginger|zucchini|courgette|squash|pepper|carrot|celery|spinach|broccoli|cauliflower|pak choi|bok choy|cabbage|kale|cucumber|tomato|avocado|lemon|lime|mushroom|shiitake|rutabaga|swede|sweet potato|potato|radish|leaves|lettuce|rocket|berr|chilli|leek|fennel|beet|asparagus|green bean|aubergine|eggplant|apple|pear/],
];
export function sectionFor(key, unit) {
  if (RULES[0][1].test(key)) return "pantry";
  if (/^(tin|jar)$/.test(unit)) return "tins";
  for (const [sec, re] of RULES) if (re.test(key)) return sec;
  return "other";
}

const NICE = [[0.25, "¼"], [1 / 3, "⅓"], [0.5, "½"], [2 / 3, "⅔"], [0.75, "¾"]];
export function fmtQty(q, unit) {
  if (q === null || q === undefined) return "";
  if (unit === "g" || unit === "ml") return String(q >= 50 ? Math.round(q / 5) * 5 : Math.round(q));
  if (q >= 10) return String(Math.round(q));
  const whole = Math.floor(q + 1e-9), frac = q - whole;
  if (frac < 0.08) return String(whole);
  if (frac > 0.92) return String(whole + 1);
  const [, sym] = NICE.reduce((best, cur) => Math.abs(cur[0] - frac) < Math.abs(best[0] - frac) ? cur : best);
  return whole ? `${whole} ${sym}` : sym;
}

const PLURAL = new Set(["tin", "jar", "tub", "cup", "handful", "block", "pack", "bag", "stick", "fillet", "thumb"]);
const plural = (u, q) => q > 1 && PLURAL.has(u) ? u + "s" : q > 1 && /^(bunch|pinch)$/.test(u) ? u + "es" : u;

// Items counted in whole pieces (onions, eggs, tins) are rounded up: you can't buy half a tin.
const WHOLE = new Set(["", "tin", "jar", "tub", "block", "pack", "bag", "fillet", "stick", "clove"]);

// entries: [{ recipe, mult }] -> sorted list of { key, label, section, from[], optional }
export function buildList(entries) {
  const items = new Map();
  for (const { recipe, mult } of entries) {
    if (!recipe || !(mult > 0)) continue;
    for (const line of recipe.ingredients || []) {
      if (!String(line).trim()) continue;
      const p = parseLine(line);
      if (/^(water|warm water)$/.test(p.key)) continue;
      const pantry = p.section === "pantry";
      const id = pantry ? p.key : p.key + "|" + p.unit; // pantry: one line per item, no amounts
      let it = items.get(id);
      if (!it) items.set(id, it = { key: id, name: p.name.toLowerCase(), unit: pantry ? "" : p.unit, qty: null, section: p.section, from: [], optional: true });
      if (!pantry && p.qty !== null) it.qty = (it.qty || 0) + p.qty * mult;
      if (!p.optional) it.optional = false;
      if (!it.from.includes(recipe.title)) it.from.push(recipe.title);
    }
  }
  const order = Object.fromEntries(SECTIONS.map(([k], i) => [k, i]));
  return [...items.values()].map((it) => {
    let q = it.qty;
    if (q !== null && WHOLE.has(it.unit)) q = Math.ceil(q - 1e-9);
    const amount = fmtQty(q, it.unit);
    let label;
    if (it.unit === "clove") label = `${amount} ${it.name} clove${q > 1 ? "s" : ""}`;
    else label = [amount, amount ? plural(it.unit, q) : "", it.name].filter(Boolean).join(" ");
    return { key: it.key, label, name: it.name, section: it.section, from: it.from, optional: it.optional };
  }).sort((a, b) => order[a.section] - order[b.section] || a.name.localeCompare(b.name));
}

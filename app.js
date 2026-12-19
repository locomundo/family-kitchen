import { buildList, parseLine, SECTIONS } from "./shopping.js";
import { cacheText, readCache } from "./cache.js";
import { keptMember, startView, syncState } from "./session.js";
import { phaseLabel, phaseTags, groupedFoodTags, suggestPhases } from "./foods.js";

/* ---------- Setup ---------- */
const CFG = window.KITCHEN_CONFIG || {};
const DEMO = !CFG.supabaseUrl || !CFG.supabaseKey;
const SLOTS = [["breakfast", "Breakfast"], ["lunch", "Lunch"], ["dinner", "Dinner"], ["snack", "Snack"]];
const MEALS = [["breakfast", "Breakfast"], ["lunch", "Lunch"], ["dinner", "Dinner"], ["snack", "Snacks"], ["drink", "Drinks"]];
const DIET = {
  veg: ["veg", "🌱 Vegetarian"],
  swap: ["swap", "🌱 Veg swap"],
  not: ["not", "No veg version yet"],
};
const DINNER_PORTIONS = 6; // 4 people, two of them big eaters
const TABLES = ["recipes", "plan", "grocery", "ratings"];
const CACHE_KEY = "kitchen-cache-v1", OUTBOX_KEY = "kitchen-outbox-v1", UI_KEY = "kitchen-ui-v1";

const S = {
  tab: "plan", week: weekStart(todayISO()),
  recipes: [], plan: [], grocery: [], ratings: [], members: [], foodRules: [],
  q: "", meal: "all", phase: 0, sort: "az", hideDone: false,
  user: null, renewed: null, ready: false,
};
let sb = null;

/* ---------- Small helpers ---------- */
const $ = (sel, el = document) => el.querySelector(sel);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
const slug = (s) => String(s).toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40);
function todayISO() { const d = new Date(); return iso(d); }
function iso(d) { return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; }
function parseISO(s) { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); }
function addDays(s, n) { const d = parseISO(s); d.setDate(d.getDate() + n); return iso(d); }
function weekStart(s) { const d = parseISO(s); const wd = (d.getDay() + 6) % 7; d.setDate(d.getDate() - wd); return iso(d); }
const weekDays = (w) => Array.from({ length: 7 }, (_, i) => addDays(w, i));
const fmtDay = (s, opts = { weekday: "long", day: "numeric", month: "short" }) => parseISO(s).toLocaleDateString("en-GB", opts);
function weekLabel(w) {
  const t = weekStart(todayISO());
  if (w === t) return "This week";
  if (w === addDays(t, 7)) return "Next week";
  if (w === addDays(t, -7)) return "Last week";
  return `${fmtDay(w, { day: "numeric", month: "short" })} – ${fmtDay(addDays(w, 6), { day: "numeric", month: "short" })}`;
}
const recipeById = (id) => S.recipes.find((r) => r.id === id);
const multLabel = (m) => m === 0 ? "leftovers" : `×${String(m).replace(".5", "½").replace(/^0½/, "½")}`;
let toastTimer;
function toast(msg) { const t = $("#toast"); t.textContent = msg; t.classList.add("on"); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove("on"), 2200); }

/* ---------- Data: local cache + outbox, synced to Supabase ---------- */
function saveCache() { try { localStorage.setItem(CACHE_KEY, cacheText(S)); } catch {} }
function loadCache() { try { const c = readCache(localStorage.getItem(CACHE_KEY)); if (c) for (const t of [...TABLES, "foodRules"]) S[t] = c[t]; return !!c; } catch { return false; } }
const outbox = () => { try { return JSON.parse(localStorage.getItem(OUTBOX_KEY) || "[]"); } catch { return []; } };
const setOutbox = (o) => { try { localStorage.setItem(OUTBOX_KEY, JSON.stringify(o)); } catch {} };

function applyLocal(table, op, row) {
  const list = S[table];
  const i = list.findIndex((x) => x.id === row.id);
  if (op === "delete") { if (i >= 0) list.splice(i, 1); }
  else if (i >= 0) list[i] = { ...list[i], ...row }; else list.push(row);
}

function put(table, row) {
  row = { ...row, updated_at: new Date().toISOString() };
  applyLocal(table, "upsert", row); saveCache();
  if (DEMO) return;
  setOutbox([...outbox().filter((o) => !(o.table === table && o.id === row.id)), { op: "upsert", table, id: row.id, row }]);
  flush();
}
function del(table, id) {
  applyLocal(table, "delete", { id }); saveCache();
  if (DEMO) return;
  setOutbox([...outbox().filter((o) => !(o.table === table && o.id === id)), { op: "delete", table, id }]);
  flush();
}

let flushing = false;
async function flush() {
  if (DEMO || flushing || !sb || !S.user || syncState({ renewed: S.renewed, member: S.user }) === "wait") return;
  flushing = true;
  try {
    let box = outbox();
    while (box.length) {
      const o = box[0];
      const res = o.op === "delete" ? await sb.from(o.table).delete().eq("id", o.id) : await sb.from(o.table).upsert(o.row);
      if (res.error) {
        if (isNetwork(res.error)) break; // try again when back online
        console.warn("Dropped change", o, res.error);
        toast("Couldn't save a change: " + res.error.message);
      }
      box = outbox();
      if (JSON.stringify(box[0]) === JSON.stringify(o)) box.shift(); // a newer edit of the same row may have replaced it
      setOutbox(box);
    }
  } catch (e) { console.warn(e); }
  flushing = false;
  showStatus();
}
const isNetwork = (e) => !navigator.onLine || /fetch|network|Failed to fetch|Load failed/i.test(e?.message || "");

async function pull() {
  if (DEMO || syncState({ renewed: S.renewed, member: S.user }) === "wait") return;
  const out = {};
  S.loadError = "";
  const me = await sb.from("members").select("*");
  if (me.error) {
    if (!isNetwork(me.error)) {
      // Which database role did the request use? "authenticated" is expected once signed in.
      const tok = (await sb.auth.getSession()).data.session?.access_token || "";
      let role = "none"; try { role = JSON.parse(atob(tok.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).role; } catch {}
      S.loadError = `Couldn't check the family list: ${me.error.message} (role: ${role})`; render();
    }
    return;
  }
  S.notMember = !me.data.length; S.members = me.data;
  if (S.notMember) { render(); return; }
  for (const t of TABLES) {
    let q = sb.from(t).select("*");
    if (t === "plan") q = q.gte("day", addDays(weekStart(todayISO()), -56));
    if (t === "grocery") q = q.gte("week", addDays(weekStart(todayISO()), -56));
    const { data, error } = await q.limit(5000);
    if (error) { if (!isNetwork(error)) { S.loadError = "Couldn't load " + t + ": " + error.message; render(); } return; }
    out[t] = data;
  }
  // The book's food rules are read only. A failure leaves the old rules in place.
  const fr = await sb.from("food_rules").select("*").limit(5000);
  if (!fr.error) S.foodRules = fr.data;
  // Keep local changes that haven't reached the server yet
  const pending = outbox();
  for (const t of TABLES) {
    S[t] = out[t];
    for (const o of pending.filter((x) => x.table === t)) applyLocal(t, o.op === "delete" ? "delete" : "upsert", o.row || { id: o.id });
  }
  saveCache();
  render();
}

function subscribe() {
  if (DEMO) return;
  sb.channel("kitchen")
    .on("postgres_changes", { event: "*", schema: "public" }, (p) => {
      if (!TABLES.includes(p.table)) return;
      if (outbox().some((o) => o.table === p.table && o.id === (p.new?.id || p.old?.id))) return;
      if (p.eventType === "DELETE") applyLocal(p.table, "delete", { id: p.old.id });
      else applyLocal(p.table, "upsert", p.new);
      saveCache(); softRender();
    })
    .subscribe();
}

function showStatus() {
  const el = $("#status");
  const n = DEMO ? 0 : outbox().length;
  let text = "";
  if (S.loadError) text = S.loadError;
  else if (DEMO) text = "Demo: saved in this browser only";
  else if (!navigator.onLine) text = n ? `Offline · ${n} change${n > 1 ? "s" : ""} to sync` : "Offline";
  else if (n) text = "Saving…";
  el.hidden = !text; el.textContent = text;
}

/* ---------- Auth ---------- */
// The member from the sign-in the library keeps in the browser, when the saved copy can be shown with it.
function offlineMember() {
  try {
    const member = keptMember(localStorage.getItem(`sb-${new URL(CFG.supabaseUrl).hostname.split(".")[0]}-auth-token`));
    const saved = !!localStorage.getItem(CACHE_KEY);
    return startView({ saved, member, signedOut: false, refused: false }) === "app" ? member : null;
  } catch { return null; }
}
async function startAuth() {
  const { createClient } = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm");
  sb = createClient(CFG.supabaseUrl, CFG.supabaseKey, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });
  sb.auth.onAuthStateChange((_ev, session) => {
    const was = S.renewed?.id;
    S.renewed = session?.user || null;
    S.user = S.renewed || (_ev === "SIGNED_OUT" ? null : offlineMember());
    if (S.renewed && S.renewed.id !== was) { S.ready = true; render(); setTimeout(() => { pull().then(flush); subscribe(); }, 0); }
    if (!S.user) { S.ready = true; render(); }
  });
  const { data } = await sb.auth.getSession();
  if (!data.session) { S.user = offlineMember(); S.ready = true; render(); }
}

function viewLogin() {
  if (!CFG.emailLogin || S.usePw) return `<div class="card stack" style="margin-top:12px">
    <h2>Sign in</h2>
    <form class="stack" data-form="password">
      <label class="field">Email<input type="email" name="email" autocomplete="username" required></label>
      <label class="field">Password<input type="password" name="password" autocomplete="current-password" required></label>
      <div><button class="btn primary">Sign in</button></div>
    </form>
    <p class="muted small">${CFG.emailLogin ? `<button class="linkbtn" data-act="usepw">Sign in with an email code instead</button>` : "Forgot your password? Ask whoever set up the app to give you a new one."}</p>
  </div>`;
  const sent = S.loginEmail;
  return `<div class="card stack" style="margin-top:12px">
    <h2>Sign in</h2>
    ${sent ? `
      <p>We sent an email to <b>${esc(sent)}</b>. Tap the link in it, or type the 6-digit code here.</p>
      <p class="muted small">Can't find it? It can take a minute, and it may be in your <b>spam</b> folder. If it is, mark it "Not spam" so the next one arrives normally.</p>
      <form class="stack" data-form="code">
        <label class="field">Code<input type="text" name="code" inputmode="numeric" autocomplete="one-time-code" maxlength="10" required></label>
        <div class="row"><button class="btn primary">Sign in</button><button type="button" class="btn ghost" data-act="login-reset">Use another email</button></div>
      </form>
      <p class="muted small">On a phone with the app on the home screen, use the code: the link opens in the browser instead.</p>` : `
      <p class="muted">Enter your email. If you're in the family list you'll get a sign-in email, no password needed.</p>
      <form class="stack" data-form="login">
        <label class="field">Email<input type="email" name="email" autocomplete="email" required></label>
        <div><button class="btn primary">Send sign-in email</button></div>
      </form>
      <p class="muted small"><button class="linkbtn" data-act="usepw">I have a password</button></p>`}
  </div>`;
}

/* ---------- Render ---------- */
function render() {
  const app = $("#app");
  showStatus();
  const authed = DEMO || S.user;
  $("#tabs").hidden = !authed;
  if (!S.ready) return;
  if (!authed) { app.innerHTML = viewLogin(); $("#foot").innerHTML = ""; return; }
  if (!DEMO && S.notMember) {
    $("#tabs").hidden = true;
    app.innerHTML = `<div class="card stack"><h2>Not on the family list yet</h2><p>You're signed in as <b>${esc(S.user.email)}</b>, but this email isn't in the members list. Ask to be added, then reload.</p></div>`;
    $("#foot").innerHTML = `<button data-act="logout">Sign out</button>`; return;
  }
  for (const b of document.querySelectorAll("#tabs button")) b.setAttribute("aria-current", b.dataset.tab === S.tab ? "page" : "false");
  app.innerHTML = S.tab === "plan" ? viewPlan() : S.tab === "shop" ? viewShop() : viewRecipes();
  if (S.tab === "recipes") renderRecipeList();
  ensurePhotoUrls();
  $("#foot").innerHTML = DEMO
    ? `Demo mode: nothing is shared yet. Add the Supabase settings to <code>config.js</code> to sync.`
    : S.changePw ? `<form class="row" data-form="newpass" style="justify-content:center"><input type="password" name="password" autocomplete="new-password" placeholder="New password" aria-label="New password" style="max-width:14rem" required><button class="btn">Save</button><button type="button" class="btn ghost" data-act="pw">Cancel</button></form>`
    : `Signed in as ${esc(S.user.email)} · <button data-act="pw">Change password</button> · <button data-act="logout">Sign out</button>`;
}
// Re-render without losing the user's place (used for live updates from others)
function softRender() {
  const a = document.activeElement;
  if (a && (a.tagName === "INPUT" || a.tagName === "TEXTAREA") && $("#app").contains(a)) { if (S.tab === "recipes") renderRecipeList(); return; }
  const y = scrollY; render(); scrollTo(0, y);
}

/* ---------- Week plan ---------- */
function weekNav() {
  return `<div class="weeknav">
    <button class="iconbtn" data-act="week" data-d="-7" aria-label="Previous week">◀</button>
    <div style="text-align:center"><strong>${esc(weekLabel(S.week))}</strong><div class="muted small">${fmtDay(S.week, { day: "numeric", month: "long" })} – ${fmtDay(addDays(S.week, 6), { day: "numeric", month: "long" })}</div></div>
    <button class="iconbtn" data-act="week" data-d="7" aria-label="Next week">▶</button>
  </div>`;
}
const weekEntries = (w = S.week) => { const days = new Set(weekDays(w)); return S.plan.filter((p) => days.has(p.day)); };

function viewPlan() {
  const entries = weekEntries();
  const today = todayISO();
  const days = weekDays(S.week).map((day) => {
    const mine = entries.filter((e) => e.day === day).sort((a, b) => slotIdx(a.slot) - slotIdx(b.slot));
    const rows = mine.map(entryRow).join("");
    const missing = SLOTS.filter(([k]) => !mine.some((e) => e.slot === k));
    return `<section class="card day ${day === today ? "today" : ""}">
      <h3>${esc(fmtDay(day))}</h3>
      ${rows}
      <div class="addslots">${(rows ? missing : SLOTS).map(([k, l]) => `<button data-act="pick" data-day="${day}" data-slot="${k}">+ ${l}</button>`).join("")}${rows && !missing.length ? `<button data-act="pick" data-day="${day}" data-slot="snack">+ More</button>` : ""}</div>
    </section>`;
  }).join("");
  const lastWeek = weekEntries(addDays(S.week, -7));
  const prep = [...new Map(entries.map((e) => recipeById(e.recipe_id)).filter((r) => r?.prep).map((r) => [r.id, r])).values()];
  return `${weekNav()}
    ${!entries.length ? `<div class="card stack" style="margin-bottom:12px"><p>Nothing planned for this week yet. Tap <b>+ Dinner</b> on a day to start${lastWeek.length ? ", or start from last week's plan" : ""}.</p>
      ${lastWeek.length ? `<div><button class="btn" data-act="copyweek">Copy last week (${lastWeek.length} meals)</button></div>` : ""}</div>` : ""}
    <div class="stack">${days}</div>
    ${prep.length ? `<section class="card stack" style="margin-top:12px"><h2>Prep ahead</h2><ul style="margin:0;padding-left:1.2rem">${prep.map((r) => `<li><b>${esc(r.title)}:</b> ${esc(r.prep)}</li>`).join("")}</ul></section>` : ""}
    ${entries.length ? `<div class="row" style="margin-top:12px"><button class="btn primary" data-act="tab" data-tab="shop">Shopping list for this week →</button></div>` : ""}`;
}
const slotIdx = (s) => SLOTS.findIndex(([k]) => k === s);

function entryRow(e) {
  const r = recipeById(e.recipe_id);
  const title = r ? r.title : e.label || "(deleted recipe)";
  let sub = "";
  if (r?.diet === "swap" && r.veg_swap) sub = `<div class="sub swap">🌱 ${esc(r.veg_swap)}</div>`;
  else if (r?.diet === "not") sub = `<div class="sub swap">No vegetarian version yet</div>`;
  return `<div class="entry">
    <span class="slot">${esc(SLOTS.find(([k]) => k === e.slot)?.[1] || e.slot)}</span>
    ${r ? `<button class="title" data-act="open" data-id="${esc(r.id)}">${esc(title)}</button>` : `<span>${esc(title)}</span>`}
    <span class="row" style="gap:2px">
      ${r ? `<span class="mult"><button data-act="mult" data-id="${esc(e.id)}" data-d="-0.5" aria-label="Less">−</button><output title="How many times you make the recipe (serves ${esc(r.serves)})">${multLabel(Number(e.mult))}</output><button data-act="mult" data-id="${esc(e.id)}" data-d="0.5" aria-label="More">+</button></span>` : ""}
      <button class="iconbtn" data-act="unplan" data-id="${esc(e.id)}" aria-label="Remove">✕</button>
    </span>
    ${r ? `<div class="sub">${multLabel(Number(e.mult)) === "leftovers" ? "Leftovers: nothing to buy" : `Makes about ${Math.round(Number(r.serves) * Number(e.mult))} portions`}</div>` : ""}
    ${sub}
  </div>`;
}

function defaultMult(r, slot) {
  if (slot !== "dinner") return 1;
  return Math.max(1, Math.ceil((DINNER_PORTIONS / (Number(r.serves) || 4)) * 2) / 2);
}

function addToPlan(recipeId, day, slot, label = "") {
  const r = recipeById(recipeId);
  put("plan", { id: uid(), day, slot, recipe_id: recipeId || null, label, mult: r ? defaultMult(r, slot) : 0 });
}

/* ---------- Shopping ---------- */
function viewShop() {
  const entries = weekEntries().map((e) => ({ recipe: recipeById(e.recipe_id), mult: Number(e.mult) })).filter((e) => e.recipe);
  const items = buildList(entries);
  const rows = S.grocery.filter((g) => g.week === S.week);
  const ticks = new Map(rows.filter((g) => !g.manual).map((g) => [g.key, g]));
  const manual = rows.filter((g) => g.manual);
  const all = [
    ...items.map((it) => ({ ...it, id: S.week + "|" + it.key, checked: !!ticks.get(it.key)?.checked, manual: false })),
    ...manual.map((g) => ({ id: g.id, key: g.key, label: g.label, section: g.section || "other", from: [], checked: g.checked, manual: true })),
  ];
  const left = all.filter((i) => !i.checked).length;
  const meals = new Set(entries.map((e) => e.recipe.title)).size;
  const bySection = SECTIONS.map(([k, l]) => [l, all.filter((i) => i.section === k && !(S.hideDone && i.checked))]).filter(([, l]) => l.length);
  return `${weekNav()}
    <div class="card stack shop">
      <div class="row spread"><p class="muted small">${meals ? `${meals} recipe${meals > 1 ? "s" : ""} planned · ${left} of ${all.length} left to get` : "Nothing planned this week: add meals in the Week tab, or add items here."}</p>
        <div class="row" style="gap:4px">
          <button class="btn small ghost" data-act="hidedone">${S.hideDone ? "Show ticked" : "Hide ticked"}</button>
          ${all.length ? `<button class="btn small ghost" data-act="sharelist">Copy list</button>` : ""}
        </div></div>
      <form class="row" data-form="additem" style="flex-wrap:nowrap">
        <input type="text" name="item" placeholder="Add something (e.g. toilet paper, 2 avocados)" aria-label="Add an item">
        <button class="btn">Add</button>
      </form>
      ${bySection.map(([label, list]) => `<div><h3>${esc(label)}</h3>${list.map(itemRow).join("")}</div>`).join("")}
      ${all.some((i) => i.checked) ? `<div><button class="btn small ghost" data-act="untickall">Untick everything</button></div>` : ""}
    </div>`;
}
function itemRow(i) {
  return `<label class="item ${i.checked ? "done" : ""}">
    <input type="checkbox" data-act="tick" data-id="${esc(i.id)}" data-key="${esc(i.key)}" data-manual="${i.manual ? 1 : 0}" ${i.checked ? "checked" : ""}>
    <span><span class="what">${esc(cap(i.label))}${i.optional ? ' <span class="muted small">(optional)</span>' : ""}</span>${i.from.length ? `<span class="from">${esc(i.from.join(", "))}</span>` : ""}</span>
    ${i.manual ? `<button type="button" class="iconbtn x" data-act="rmitem" data-id="${esc(i.id)}" aria-label="Remove">✕</button>` : ""}
  </label>`;
}
const cap = (s) => s ? s[0].toUpperCase() + s.slice(1) : s;

/* ---------- Recipes ---------- */
function viewRecipes() {
  return `<div class="stack">
    <div class="row" style="flex-wrap:nowrap"><input type="search" id="q" placeholder="Search recipes or ingredients" value="${esc(S.q)}" aria-label="Search"><button class="btn primary" data-act="newrecipe" style="white-space:nowrap">+ New</button></div>
    <div class="chips">${[["all", "All"], ...MEALS].map(([k, l]) => `<button class="chip" data-act="meal" data-meal="${k}" aria-pressed="${S.meal === k}">${l}</button>`).join("")}</div>
    <div class="chips">${[[0, "Any phase"], ...[1, 2, 3].map((n) => [n, phaseLabel(n)])].map(([k, l]) => `<button class="chip" data-act="phase" data-phase="${k}" aria-pressed="${S.phase === k}">${l}</button>`).join("")}</div>
    <div class="chips"><span class="muted small" style="align-self:center">Sort:</span>${[["az", "A–Z"], ["top", "Best rated"], ["new", "Not tried yet"]].map(([k, l]) => `<button class="chip" data-act="sort" data-sort="${k}" aria-pressed="${S.sort === k}">${l}</button>`).join("")}</div>
    <div id="rlist" class="stack"></div>
  </div>`;
}
function renderRecipeList() {
  const el = $("#rlist"); if (!el) return;
  const q = S.q.trim().toLowerCase();
  const list = S.recipes
    .filter((r) => S.meal === "all" || r.meal === S.meal)
    .filter((r) => !S.phase || (r.phases || []).includes(S.phase))
    .filter((r) => !q || [r.title, ...(r.ingredients || []), r.note].join(" ").toLowerCase().includes(q))
    .filter((r) => S.sort !== "new" || !ratingsFor(r.id).length)
    .sort((a, b) => (S.sort === "top" ? (avgRating(b.id) || 0) - (avgRating(a.id) || 0) : 0) || a.title.localeCompare(b.title));
  el.innerHTML = list.length ? list.map((r) => `<button class="card rcard" data-act="open" data-id="${esc(r.id)}">
      <div class="rtext"><div class="row spread" style="flex-wrap:nowrap;align-items:start"><h3>${esc(r.title)}</h3>${ratingBadge(r.id)}</div>
      <div class="tags">${dietTag(r)}<span class="tag">${esc(MEALS.find(([k]) => k === r.meal)?.[1] || r.meal)}</span>${r.time ? `<span class="tag">${esc(r.time)}</span>` : ""}${phaseTag(r)}${foodTagHtml(r)}</div></div>
      ${photoUrl(r) ? `<img class="thumb" src="${esc(photoUrl(r))}" alt="" loading="lazy">` : ""}
    </button>`).join("")
    : `<div class="empty">${S.recipes.length ? "No recipes match." : "No recipes yet. Tap <b>+ New</b> to add one."}</div>`;
}
const dietTag = (r) => { const [cls, label] = DIET[r.diet] || DIET.veg; return `<span class="tag ${cls}">${label}</span>`; };
/* Ratings: one per person per recipe, 1–5 stars */
const me = () => DEMO ? "you" : (S.user?.email || "").toLowerCase();
const ratingsFor = (id) => S.ratings.filter((x) => x.recipe_id === id && x.stars > 0);
function avgRating(id) { const l = ratingsFor(id); return l.length ? l.reduce((a, x) => a + x.stars, 0) / l.length : null; }
function ratingBadge(id) { const a = avgRating(id); return a === null ? "" : `<span class="stars small" title="${ratingsFor(id).length} rating(s)">★ ${(Math.round(a * 10) / 10).toString().replace(".0", "")}</span>`; }
function personName(email) { if (email === me()) return "You"; const m = S.members.find((x) => x.email?.toLowerCase() === email); return m?.name || email.split("@")[0]; }
function ratingBlock(id) {
  const mine = S.ratings.find((x) => x.recipe_id === id && x.email === me())?.stars || 0;
  const others = ratingsFor(id).filter((x) => x.email !== me());
  return `<div class="rating"><span class="muted small">Your rating</span>
    <span class="starpick">${[1, 2, 3, 4, 5].map((n) => `<button data-act="rate" data-id="${esc(id)}" data-n="${n}" aria-label="${n} star${n > 1 ? "s" : ""}" aria-pressed="${n <= mine}">★</button>`).join("")}</span>
    ${others.length ? `<span class="muted small">${others.map((x) => `${esc(personName(x.email))} ${"★".repeat(x.stars)}`).join(" · ")}</span>` : ""}</div>`;
}
function rate(id, n) {
  const row = S.ratings.find((x) => x.recipe_id === id && x.email === me());
  const stars = row?.stars === n ? 0 : n; // tap your current rating again to clear it
  if (!stars) { if (row) del("ratings", row.id); }
  else put("ratings", { id: id + "|" + me(), recipe_id: id, email: me(), stars });
}
const foodTagHtml = (r, withDetail) => groupedFoodTags(r.ingredients, S.foodRules).map((t) => `<span class="tag food-${t.kind}">${esc(t.text)}${withDetail && t.detail ? ` (${esc(t.detail)})` : ""}</span>`).join("");
const phaseTag = (r) => { const t = phaseTags(r.phases); return t ? `<span class="tag">${esc(t)}</span>` : ""; };

/* ---------- Photos ----------
   A recipe's photo is a path in the private "recipe-photos" bucket (or, in demo mode, a data: URL).
   Private files need signed links; we fetch them in one go and keep them for a week. */
const PHOTO_BUCKET = "recipe-photos", PHOTO_TTL = 7 * 24 * 3600;
const photoUrls = {}; let photoFetching = false;
function photoUrl(r) { const p = r?.photo; const u = !p ? "" : p.startsWith("data:") ? p : photoUrls[p] || ""; return u.startsWith("about:") ? "" : u; }
async function ensurePhotoUrls() {
  if (DEMO || !sb || !S.user || photoFetching || !navigator.onLine) return;
  const missing = [...new Set(S.recipes.map((r) => r.photo).filter((p) => p && !p.startsWith("data:") && !photoUrls[p]))];
  if (!missing.length) return;
  photoFetching = true;
  const { data, error } = await sb.storage.from(PHOTO_BUCKET).createSignedUrls(missing, PHOTO_TTL);
  photoFetching = false;
  if (error) { console.warn(error); return; }
  let got = 0;
  for (const x of data || []) if (x.signedUrl) { photoUrls[x.path] = x.signedUrl; got++; } else if (x.path) photoUrls[x.path] = "about:blank#missing";
  if (got) { softRender(); if (S.modal && S.modalPhoto) S.modal(); }
}
// Shrink a phone photo (often 4–8 MB) to about 1600 px and 200–400 KB before it's stored.
async function shrinkImage(file, max = 1600) {
  const img = await createImageBitmap(file).catch(() => null);
  if (!img) throw new Error("That file isn't an image this browser can read.");
  const k = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement("canvas");
  c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  return new Promise((res) => c.toBlob(res, "image/jpeg", 0.82));
}
const blobToDataUrl = (b) => new Promise((res) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(b); });
async function savePhoto(recipeId, blob, oldPath) {
  if (DEMO) return blobToDataUrl(blob);
  const path = `${recipeId}/${uid()}.jpg`;
  const { error } = await sb.storage.from(PHOTO_BUCKET).upload(path, blob, { contentType: "image/jpeg" });
  if (error) throw error;
  photoUrls[path] = URL.createObjectURL(blob); // show it right away; a signed link replaces it next time
  if (oldPath && !oldPath.startsWith("data:")) sb.storage.from(PHOTO_BUCKET).remove([oldPath]);
  return path;
}
function removePhotoFile(path) { if (!DEMO && sb && path && !path.startsWith("data:")) sb.storage.from(PHOTO_BUCKET).remove([path]); }

/* ---------- Modals ---------- */
function openModal(renderFn) {
  S.modal = renderFn; S.modalPhoto = false;
  const d = $("#modal");
  d.onclick = null; d.onsubmit = null;
  renderFn();
  if (!d.open) d.showModal();
}
function closeModal() { S.modal = null; const d = $("#modal"); if (d.open) d.close(); }
const modalHead = (title, sub = "") => `<div class="dhead"><div><h2>${esc(title)}</h2>${sub}</div><button class="iconbtn" data-act="close" aria-label="Close">✕</button></div>`;

function showRecipe(id) {
  openModal(() => {
    const r = recipeById(id);
    S.modalPhoto = !!r?.photo;
    if (!r) return closeModal();
    const src = /^https:\/\//.test(r.source) ? `<a href="${esc(r.source)}" target="_blank" rel="noopener">${esc(r.source.replace(/^https:\/\/(www\.)?/, "").replace(/\/$/, ""))}</a>` : esc(r.source);
    $("#modal").innerHTML = modalHead(r.title, `<div class="tags" style="margin-top:6px">${dietTag(r)}${r.time ? `<span class="tag">${esc(r.time)}</span>` : ""}<span class="tag">Serves ${esc(r.serves)}</span>${phaseTag(r)}${foodTagHtml(r, true)}</div>`) + `
      <div class="dbody stack detail">
        ${photoUrl(r) ? `<img class="hero" src="${esc(photoUrl(r))}" alt="Photo of ${esc(r.title)}">` : r.photo ? `<div class="hero empty muted small">Photo loads when you're online</div>` : ""}
        ${ratingBlock(r.id)}
        ${r.diet === "swap" ? `<div class="callout swap"><b>Vegetarian version:</b> ${esc(r.veg_swap)}</div>` : ""}
        ${r.diet === "not" ? `<div class="callout not">No vegetarian version yet. ${r.veg_swap ? esc(r.veg_swap) : "Edit the recipe to add one."}</div>` : ""}
        ${r.family ? `<p class="muted"><b>Family:</b> ${esc(r.family)}</p>` : ""}
        <div><h3>Ingredients</h3><ul>${(r.ingredients || []).map((i) => `<li>${esc(i)}</li>`).join("")}</ul></div>
        <div><h3>Method</h3><ol>${(r.steps || []).map((s) => `<li>${esc(s)}</li>`).join("")}</ol></div>
        ${r.note ? `<div class="callout">${esc(r.note)}</div>` : ""}
        ${r.prep ? `<p><b>Prep ahead:</b> ${esc(r.prep)}</p>` : ""}
        ${r.source ? `<p class="muted small">Source: ${src}</p>` : ""}
        <div class="row" style="margin-top:4px">
          <button class="btn primary" data-act="planrecipe" data-id="${esc(r.id)}">Add to the week</button>
          <button class="btn" data-act="editrecipe" data-id="${esc(r.id)}">Edit</button>
          <button class="btn ghost danger" data-act="delrecipe" data-id="${esc(r.id)}">Delete</button>
        </div>
      </div>`;
  });
}

function planRecipe(id) {
  const r = recipeById(id);
  let week = S.week;
  let slot = r.meal === "drink" ? "snack" : r.meal;
  openModal(function draw() {
    S.modal = draw;
    $("#modal").innerHTML = modalHead("Add to the week", `<p class="muted small">${esc(r.title)}</p>`) + `
      <div class="dbody stack">
        <div class="chips">${SLOTS.map(([k, l]) => `<button class="chip" data-act="pslot" data-slot="${k}" aria-pressed="${slot === k}">${l}</button>`).join("")}</div>
        <div class="weeknav" style="margin:0"><button class="iconbtn" data-act="pweek" data-d="-7" aria-label="Previous week">◀</button><strong>${esc(weekLabel(week))}</strong><button class="iconbtn" data-act="pweek" data-d="7" aria-label="Next week">▶</button></div>
        <div class="picklist">${weekDays(week).map((d) => `<button data-act="pday" data-day="${d}"><span>${esc(fmtDay(d))}</span><span class="muted small">${esc(S.plan.filter((p) => p.day === d && p.slot === slot).map((p) => recipeById(p.recipe_id)?.title || p.label).join(", "))}</span></button>`).join("")}</div>
      </div>`;
    const m = $("#modal");
    m.onclick = (ev) => {
      const b = ev.target.closest("[data-act]"); if (!b) return;
      if (b.dataset.act === "pslot") { slot = b.dataset.slot; draw(); }
      else if (b.dataset.act === "pweek") { week = addDays(week, Number(b.dataset.d)); draw(); }
      else if (b.dataset.act === "pday") { addToPlan(r.id, b.dataset.day, slot); closeModal(); S.week = week; S.tab = "plan"; render(); toast(`Added to ${fmtDay(b.dataset.day, { weekday: "long" })}`); }
      else if (b.dataset.act === "close") closeModal();
    };
  });
}

function pickRecipe(day, slot) {
  let q = "", only = slot === "snack" ? "snack" : slot;
  openModal(function draw() {
    S.modal = draw;
    const qq = q.toLowerCase();
    const list = S.recipes
      .filter((r) => only === "all" || r.meal === only || (only === "snack" && r.meal === "drink"))
      .filter((r) => !qq || [r.title, ...(r.ingredients || [])].join(" ").toLowerCase().includes(qq))
      .sort((a, b) => a.title.localeCompare(b.title));
    const slotName = SLOTS.find(([k]) => k === slot)[1];
    $("#modal").innerHTML = modalHead(`${slotName}, ${fmtDay(day, { weekday: "long", day: "numeric", month: "short" })}`) + `
      <div class="dbody stack">
        <input type="search" id="pq" placeholder="Search" value="${esc(q)}" aria-label="Search recipes">
        <div class="chips"><button class="chip" data-act="ponly" data-v="${slot === "snack" ? "snack" : slot}" aria-pressed="${only !== "all"}">${slotName} recipes</button><button class="chip" data-act="ponly" data-v="all" aria-pressed="${only === "all"}">All recipes</button></div>
        <div class="picklist">${list.map((r) => `<button data-act="pickone" data-id="${esc(r.id)}"><span>${esc(r.title)}</span><span>${r.diet === "veg" ? "" : dietTag(r)}</span></button>`).join("") || `<p class="muted">No recipes match.</p>`}</div>
        <form class="row" data-form="freetext" style="flex-wrap:nowrap"><input type="text" name="label" placeholder="Or write something: leftovers, eating out…" aria-label="Free text"><button class="btn">Add</button></form>
      </div>`;
    const m = $("#modal"), input = $("#pq");
    input.oninput = () => { q = input.value; const pos = input.selectionStart; draw(); const n = $("#pq"); n.focus(); n.setSelectionRange(pos, pos); };
    m.onclick = (ev) => {
      const b = ev.target.closest("[data-act]"); if (!b) return;
      if (b.dataset.act === "ponly") { only = b.dataset.v; draw(); }
      else if (b.dataset.act === "pickone") { addToPlan(b.dataset.id, day, slot); closeModal(); render(); }
      else if (b.dataset.act === "close") closeModal();
    };
    m.onsubmit = (ev) => { ev.preventDefault(); const v = new FormData(ev.target).get("label").trim(); if (v) { addToPlan(null, day, slot, v); closeModal(); render(); } };
  });
}

function editRecipe(id) {
  const r = id ? recipeById(id) : { title: "", meal: "dinner", phases: [1, 2, 3], serves: 4, time: "", diet: "veg", veg_swap: "", family: "", ingredients: [], steps: [], note: "", prep: "", source: "" };
  openModal(() => {
    $("#modal").innerHTML = modalHead(id ? "Edit recipe" : "New recipe") + `
      <form class="dbody stack" data-form="recipe">
        <label class="field">Name<input type="text" name="title" value="${esc(r.title)}" required></label>
        <div class="row" style="flex-wrap:nowrap">
          <label class="field" style="flex:1">Meal<select name="meal">${MEALS.map(([k, l]) => `<option value="${k}" ${r.meal === k ? "selected" : ""}>${l}</option>`).join("")}</select></label>
          <label class="field" style="width:6rem">Serves<input type="number" name="serves" min="1" step="1" value="${esc(r.serves)}"></label>
          <label class="field" style="width:7.5rem">Time<input type="text" name="time" value="${esc(r.time)}" placeholder="30 min"></label>
        </div>
        <fieldset class="field" style="border:0;padding:0;margin:0"><legend style="font-weight:600;font-size:.9rem;margin-bottom:4px">Fits phase</legend>
          <div class="row">${[1, 2, 3].map((p) => `<label class="row" style="gap:4px"><input type="checkbox" name="phase" value="${p}" ${(r.phases || []).includes(p) ? "checked" : ""}> ${phaseLabel(p)}</label>`).join("")}</div></fieldset>
        <fieldset class="field" style="border:0;padding:0;margin:0"><legend style="font-weight:600;font-size:.9rem;margin-bottom:4px">Vegetarian version</legend>
          <div class="stack" style="gap:4px">
            <label class="row" style="gap:6px"><input type="radio" name="diet" value="veg" ${r.diet === "veg" ? "checked" : ""}> Vegetarian as it is</label>
            <label class="row" style="gap:6px"><input type="radio" name="diet" value="swap" ${r.diet === "swap" ? "checked" : ""}> Has meat or fish, with a vegetarian swap</label>
            <label class="row" style="gap:6px"><input type="radio" name="diet" value="not" ${r.diet === "not" ? "checked" : ""}> Has meat or fish, no swap yet</label>
          </div></fieldset>
        <label class="field">Vegetarian swap<span class="hint">What she eats instead, e.g. "Chickpeas instead of chicken, added in the last 10 minutes in a separate pan."</span><textarea name="veg_swap" style="min-height:64px">${esc(r.veg_swap)}</textarea></label>
        <label class="field">Ingredients<span class="hint">One per line, amount first: "2 tins chickpeas", "½ tsp turmeric", "Salt". The shopping list adds these up.</span><textarea name="ingredients" style="min-height:180px">${esc((r.ingredients || []).join("\n"))}</textarea></label>
        <label class="field">Method<span class="hint">One step per line.</span><textarea name="steps">${esc((r.steps || []).join("\n"))}</textarea></label>
        <label class="field">For the family<span class="hint">Portions, protein on the side, what each person has.</span><input type="text" name="family" value="${esc(r.family)}"></label>
        <label class="field">Notes<textarea name="note" style="min-height:64px">${esc(r.note)}</textarea></label>
        <label class="field">Prep ahead<input type="text" name="prep" value="${esc(r.prep)}" placeholder="Cook the quinoa the day before"></label>
        <label class="field">Source<span class="hint">A link, or the book and page ("The Candida Cure, p. 142").</span><input type="text" name="source" value="${esc(r.source)}"></label>
        <div class="field">Photo<span class="hint">On a phone you can take one with the camera. It's shrunk before saving.</span>
          <div class="row photoedit"><img class="thumb" id="ph-prev" alt="" ${photoUrl(r) ? `src="${esc(photoUrl(r))}"` : "hidden"}>
            <label class="btn">${r.photo ? "Change photo" : "Add photo"}<input type="file" name="photo" accept="image/*" hidden></label>
            <button type="button" class="btn ghost" data-act="nophoto" ${r.photo ? "" : "hidden"}>Remove</button></div></div>
        <div class="row"><button class="btn primary">Save</button><button type="button" class="btn ghost" data-act="close">Cancel</button></div>
      </form>`;
    const m = $("#modal");
    let newPhoto = null, dropPhoto = false; // newPhoto: shrunk Blob waiting to be saved
    const prev = $("#ph-prev"), rm = m.querySelector("[data-act=nophoto]");
    // Phase boxes follow the ingredients until the human changes a box by hand.
    const touched = {};
    const boxes = [...m.querySelectorAll("input[name=phase]")];
    boxes.forEach((b) => b.addEventListener("change", () => { touched[b.value] = true; }));
    m.querySelector("textarea[name=ingredients]").addEventListener("input", (ev) => {
      // Without food rules every box would be ticked, so change nothing.
      if (!Array.isArray(S.foodRules) || !S.foodRules.length) return;
      const checked = {}; boxes.forEach((b) => { checked[b.value] = b.checked; });
      const next = suggestPhases(ev.target.value.split("\n"), S.foodRules, { checked, touched });
      boxes.forEach((b) => { b.checked = next[b.value]; });
    });
    m.querySelector("input[name=photo]").onchange = async (ev) => {
      const file = ev.target.files[0]; if (!file) return;
      try { newPhoto = await shrinkImage(file); dropPhoto = false; prev.src = URL.createObjectURL(newPhoto); prev.hidden = false; rm.hidden = false; }
      catch (e) { toast(e.message); }
    };
    m.onclick = (ev) => {
      if (ev.target.closest("[data-act=close]")) closeModal();
      if (ev.target.closest("[data-act=nophoto]")) { newPhoto = null; dropPhoto = true; prev.hidden = true; rm.hidden = true; }
    };
    m.onsubmit = async (ev) => {
      ev.preventDefault();
      const btn = ev.target.querySelector("button.primary");
      const f = new FormData(ev.target);
      const lines = (k) => String(f.get(k) || "").split("\n").map((s) => s.trim()).filter(Boolean);
      const title = String(f.get("title")).trim();
      let newId = id;
      if (!newId) { newId = slug(title) || uid(); if (recipeById(newId)) newId += "-" + uid().slice(0, 4); }
      const row = {
        id: newId, title, meal: f.get("meal"), serves: Number(f.get("serves")) || 4, time: String(f.get("time")).trim(),
        phases: f.getAll("phase").map(Number), diet: f.get("diet") || "veg", veg_swap: String(f.get("veg_swap")).trim(),
        ingredients: lines("ingredients"), steps: lines("steps"), family: String(f.get("family")).trim(),
        note: String(f.get("note")).trim(), prep: String(f.get("prep")).trim(), source: String(f.get("source")).trim(),
        photo: r.photo || "",
      };
      if (newPhoto) {
        btn.disabled = true; btn.textContent = "Saving photo…";
        try { row.photo = await savePhoto(newId, newPhoto, r.photo); }
        catch (e) { btn.disabled = false; btn.textContent = "Save"; toast(isNetwork(e) ? "You're offline: the photo needs a connection. Save without it, or try again later." : "Couldn't save the photo: " + e.message); return; }
      } else if (dropPhoto) { removePhotoFile(r.photo); row.photo = ""; }
      put("recipes", row);
      toast("Recipe saved");
      render();
      showRecipe(newId);
    };
  });
}

/* ---------- Events ---------- */
document.addEventListener("click", async (ev) => {
  const b = ev.target.closest("[data-act]");
  if (!b) return;
  const modal = $("#modal");
  if (ev.composedPath().includes(modal)) {
    // Modals with their own handler (pickers, editor) deal with their buttons themselves
    if (!modal.onclick) { if (b.dataset.act === "close") closeModal(); else handleModalCommon(b); }
    return;
  }
  const d = b.dataset;
  switch (d.act) {
    case "tab": S.tab = d.tab; saveUI(); render(); scrollTo(0, 0); break;
    case "week": S.week = addDays(S.week, Number(d.d)); render(); break;
    case "pick": pickRecipe(d.day, d.slot); break;
    case "open": showRecipe(d.id); break;
    case "mult": {
      const e = S.plan.find((p) => p.id === d.id); if (!e) break;
      put("plan", { ...e, mult: Math.max(0, Math.min(10, Number(e.mult) + Number(d.d))) }); render(); break;
    }
    case "unplan": del("plan", d.id); render(); break;
    case "copyweek": {
      for (const e of weekEntries(addDays(S.week, -7))) put("plan", { ...e, id: uid(), day: addDays(e.day, 7) });
      render(); toast("Copied last week"); break;
    }
    case "meal": S.meal = d.meal; render(); break;
    case "phase": S.phase = Number(d.phase); render(); break;
    case "sort": S.sort = d.sort; render(); break;
    case "newrecipe": editRecipe(null); break;
    case "hidedone": S.hideDone = !S.hideDone; render(); break;
    case "untickall": for (const g of S.grocery.filter((g) => g.week === S.week && g.checked)) put("grocery", { ...g, checked: false }); render(); break;
    case "rmitem": ev.preventDefault(); del("grocery", d.id); render(); break;
    case "sharelist": shareList(); break;
    case "usepw": S.usePw = !S.usePw; render(); break;
    case "pw": S.changePw = !S.changePw; render(); break;
    case "logout": await sb.auth.signOut(); S.renewed = null; localStorage.removeItem(CACHE_KEY); localStorage.removeItem(OUTBOX_KEY); S.recipes = []; S.plan = []; S.grocery = []; S.ratings = []; S.foodRules = []; S.notMember = false; S.loginEmail = null; render(); break;
    case "login-reset": S.loginEmail = null; render(); break;
    case "close": closeModal(); break;
  }
});
// Buttons inside the recipe detail modal (it has no own click handler)
function handleModalCommon(b) {
  const d = b.dataset;
  if (d.act === "rate") { rate(d.id, Number(d.n)); showRecipe(d.id); if (S.tab === "recipes") renderRecipeList(); }
  else if (d.act === "planrecipe") planRecipe(d.id);
  else if (d.act === "editrecipe") editRecipe(d.id);
  else if (d.act === "delrecipe") {
    const r = recipeById(d.id);
    const used = S.plan.filter((p) => p.recipe_id === d.id).length;
    if (confirm(`Delete "${r.title}"?${used ? ` It is planned ${used} time${used > 1 ? "s" : ""}; those meals are removed too.` : ""}`)) {
      for (const p of S.plan.filter((p) => p.recipe_id === d.id)) applyLocal("plan", "delete", p);
      for (const x of S.ratings.filter((x) => x.recipe_id === d.id)) applyLocal("ratings", "delete", x);
      removePhotoFile(recipeById(d.id)?.photo);
      del("recipes", d.id); closeModal(); render(); toast("Recipe deleted");
    }
  }
}
$("#modal").addEventListener("close", () => { const m = $("#modal"); m.onclick = null; m.onsubmit = null; S.modal = null; });
$("#modal").addEventListener("click", (ev) => { if (ev.target === $("#modal")) closeModal(); }); // tap outside

document.addEventListener("change", (ev) => {
  const t = ev.target;
  if (t.dataset.act !== "tick") return;
  if (t.dataset.manual === "1") { const g = S.grocery.find((g) => g.id === t.dataset.id); if (g) put("grocery", { ...g, checked: t.checked }); }
  else put("grocery", { id: t.dataset.id, week: S.week, key: t.dataset.key, checked: t.checked, manual: false });
  render();
});
document.addEventListener("input", (ev) => {
  if (ev.target.id === "q") { S.q = ev.target.value; renderRecipeList(); }
});
document.addEventListener("submit", async (ev) => {
  const form = ev.target.dataset.form;
  if (!form || $("#modal").contains(ev.target)) return;
  ev.preventDefault();
  const f = new FormData(ev.target);
  if (form === "additem") {
    const v = String(f.get("item")).trim(); if (!v) return;
    const p = parseLine(v);
    put("grocery", { id: uid(), week: S.week, key: "manual:" + p.key, label: v, section: p.section, checked: false, manual: true });
    render(); $("input[name=item]")?.focus();
  } else if (form === "login") {
    const email = String(f.get("email")).trim().toLowerCase();
    const btn = ev.target.querySelector("button"); btn.disabled = true;
    const { error } = await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: true, emailRedirectTo: location.origin + location.pathname } });
    btn.disabled = false;
    if (error) toast(error.message);
    else { S.loginEmail = email; render(); }
  } else if (form === "password") {
    const btn = ev.target.querySelector("button"); btn.disabled = true;
    const { error } = await sb.auth.signInWithPassword({ email: String(f.get("email")).trim().toLowerCase(), password: String(f.get("password")) });
    btn.disabled = false;
    if (error) toast(/invalid/i.test(error.message) ? "Wrong email or password." : error.message);
  } else if (form === "newpass") {
    const pw = String(f.get("password"));
    if (pw.length < 8) return toast("Use at least 8 characters.");
    const { error } = await sb.auth.updateUser({ password: pw });
    if (error) toast(error.message); else { S.changePw = false; toast("Password changed"); render(); }
  } else if (form === "code") {
    const { error } = await sb.auth.verifyOtp({ email: S.loginEmail, token: String(f.get("code")).trim(), type: "email" });
    if (error) toast("That code didn't work. Try again or request a new email.");
  }
});
async function shareList() {
  const text = [...document.querySelectorAll(".shop > div")].map((sec) => {
    const h = sec.querySelector("h3")?.textContent; if (!h) return "";
    const items = [...sec.querySelectorAll(".item:not(.done) .what")].map((x) => "- " + x.textContent.trim());
    return items.length ? `${h}\n${items.join("\n")}` : "";
  }).filter(Boolean).join("\n\n");
  try {
    if (navigator.share && matchMedia("(pointer: coarse)").matches) await navigator.share({ title: "Shopping list", text });
    else { await navigator.clipboard.writeText(text); toast("List copied"); }
  } catch {}
}
function saveUI() { try { localStorage.setItem(UI_KEY, JSON.stringify({ tab: S.tab })); } catch {} }
function loadUI() { try { const u = JSON.parse(localStorage.getItem(UI_KEY) || "{}"); if (u.tab) S.tab = u.tab; } catch {} }
window.addEventListener("online", () => { showStatus(); flush(); pull(); });
window.addEventListener("offline", showStatus);
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible" && S.user) pull(); });
document.getElementById("tabs").addEventListener("click", (ev) => { const b = ev.target.closest("[data-tab]"); if (b) { S.tab = b.dataset.tab; saveUI(); render(); scrollTo(0, 0); } });

/* ---------- Start ---------- */
(async function start() {
  loadUI();
  const hadCache = loadCache();
  if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});
  if (DEMO) {
    if (!hadCache) {
      try { const res = await fetch("private/starter-recipes.json"); if (res.ok) { S.recipes = await res.json(); saveCache(); } } catch {}
    }
    S.ready = true; render(); return;
  }
  if (hadCache) { S.user = offlineMember(); S.ready = true; render(); }
  try { await startAuth(); } catch (e) { console.warn(e); S.ready = true; render(); toast("Offline: showing your saved copy"); }
})();

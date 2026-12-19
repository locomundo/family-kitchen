// spec: kitchen-lok.16
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");

// A made-up member, kept by the sign-in library the way it keeps a sign-in in the browser.
// Its time ran out an hour ago.
const member = { id: "00000000-0000-4000-8000-000000000001", email: "cook@example.com" };
const keptText = () => JSON.stringify({
  access_token: "made-up-token",
  token_type: "bearer",
  expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) - 3600,
  refresh_token: "made-up-refresh",
  user: { id: member.id, email: member.email, role: "authenticated" },
});

// Loaded inside each case, so a missing file or function fails each case on its own.
async function load(name) {
  assert.ok(existsSync(new URL("../session.js", import.meta.url)), "there is no session.js");
  const m = await import("../session.js");
  assert.equal(typeof m[name], "function", `session.js has no ${name} function`);
  return m[name];
}

test("C1: a kept sign-in whose time has run out gives its member; missing, damaged or memberless text gives no member and no error", async () => {
  const keptMember = await load("keptMember");
  // runs: keptMember(keptText())
  assert.deepEqual(keptMember(keptText()), member, "the kept sign-in does not give its member's id and email");
  const noUser = JSON.stringify({ access_token: "made-up-token", expires_at: 1 });
  // null is what the browser returns when nothing is kept.
  for (const bad of [null, "", "null", '{"user": {', "5", "[]", noUser, JSON.stringify({ user: { id: member.id } })]) {
    // runs: keptMember(bad)
    assert.equal(keptMember(bad), null, `keptMember(${JSON.stringify(bad)}) does not give no member`);
  }
});

test("C2: the app shows with a saved copy and a kept member; the sign-in page shows otherwise", async () => {
  const startView = await load("startView");
  const base = { saved: true, member, signedOut: false, refused: false };
  // runs: startView(base)
  assert.equal(startView(base), "app", "a saved copy and a kept member whose time has run out do not show the app");
  const login = [
    [{ ...base, saved: false }, "with no saved copy"],
    [{ ...base, member: null }, "with no kept member"],
    [{ ...base, signedOut: true }, "after a sign-out"],
    [{ ...base, refused: true }, "when Supabase refuses the sign-in"],
  ];
  for (const [state, when] of login) {
    // runs: startView(state)
    assert.equal(startView(state), "login", `the sign-in page does not show ${when}`);
  }
});

test("C3: changes and loading wait for a renewed sign-in, and sw.js serves session.js under a new name", async () => {
  const syncState = await load("syncState");
  // runs: syncState({ renewed: member, member })
  assert.equal(syncState({ renewed: member, member }), "sync", "a renewed sign-in does not say sync");
  // runs: syncState({ renewed: null, member })
  assert.equal(syncState({ renewed: null, member }), "wait", "a kept member alone does not say wait");
  assert.equal(syncState({ renewed: null, member: null }), "wait", "no sign-in at all does not say wait");

  // runs: read("app.js")
  const app = read("app.js");
  assert.match(app, /import \{[^}]*\bsyncState\b[^}]*\} from "\.\/session\.js"/, "app.js does not import syncState from session.js");
  const flush = app.slice(app.indexOf("async function flush("), app.indexOf("const isNetwork ="));
  assert.ok(flush.length > 0, "flush is not found before isNetwork in app.js");
  assert.match(flush, /syncState\(/, "flush in app.js does not use syncState");
  const pull = app.slice(app.indexOf("async function pull("), app.indexOf("function subscribe("));
  assert.ok(pull.length > 0, "pull is not found before subscribe in app.js");
  assert.match(pull, /syncState\(/, "pull in app.js does not use syncState");

  // runs: read("sw.js")
  const sw = read("sw.js");
  assert.match((sw.match(/const SHELL = \[([^\]]*)\]/) || [])[1] || "", /"session\.js"/, "sw.js does not list session.js");
  const name = (sw.match(/const CACHE = "([^"]+)"/) || [])[1];
  assert.ok(name, "sw.js has no CACHE name");
  assert.notEqual(name, "kitchen-v8", "the cache name is still kitchen-v8");
});

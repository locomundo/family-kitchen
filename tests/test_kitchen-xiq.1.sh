#!/usr/bin/env bash
# spec: kitchen-xiq.1
set -euo pipefail
source "$(dirname "$0")/lib.sh"

root="$(cd "$(dirname "$0")/.." && pwd)"
work="$(mktemp -d "${TMPDIR:-/tmp}/kitchen-xiq1.XXXXXX")"
trap 'rm -rf "$work"' EXIT

# A short made-up food list (the real one stays private). Phases: 1 Strict, 2 Month 3, 3 Reintroduce.
cat >"$work/rules.json" <<'EOF'
[
  { "food": "tomato", "words": ["tomato"], "unless": [], "phases": { "1": "avoid", "2": "avoid", "3": "ok" } },
  { "food": "pepper", "words": ["pepper"], "unless": ["black pepper"], "phases": { "1": "avoid", "2": "avoid", "3": "ok" } },
  { "food": "pea", "words": ["pea"], "unless": [], "phases": { "1": "avoid", "2": "avoid", "3": "ok" } },
  { "food": "sweet potato", "words": ["sweet potato"], "unless": [],
    "phases": { "1": { "limit": "3 times a week" }, "2": { "limit": "3 times a week" }, "3": "ok" } }
]
EOF

# Prints one line per finding, "food|Strict|Month 3|Reintroduce", each phase as avoid, limit:<text> or -.
cat >"$work/match.mjs" <<'EOF'
import { readFileSync } from "node:fs";
const [foodsPath, rulesPath, line] = process.argv.slice(2);
const { matchFoods } = await import(foodsPath);
const rules = JSON.parse(readFileSync(rulesPath, "utf8"));
const show = (s) => s === "avoid" ? "avoid" : s && typeof s === "object" && s.limit ? `limit:${s.limit}` : "-";
for (const f of matchFoods(line, rules)) {
  const p = f.phases || {};
  console.log([f.food, show(p[1]), show(p[2]), show(p[3])].join("|"));
}
EOF

matchFoods() {
  node "$work/match.mjs" "$root/foods.js" "$work/rules.json" "$1" 2>"$work/err"
}

# C1: matchFoods('2 ripe tomatoes', rules) returns avoid for Strict and Month 3 and nothing for Reintroduce, when the made-up rules mark tomato as avoid until Reintroduce
c1() {
  local out
  # runs: matchFoods '2 ripe tomatoes'
  out="$(matchFoods '2 ripe tomatoes')" || fail "C1: matchFoods did not run: $(head -c 300 "$work/err")"
  [ "$out" = "tomato|avoid|avoid|-" ] || fail "C1: expected 'tomato|avoid|avoid|-', got '$out'"
}
check 1 'C1: matchFoods 2 ripe tomatoes rules returns avoid for Strict' c1

# C2: matchFoods('1 tsp black pepper', rules) returns no finding and matchFoods('1 tin chickpeas', rules) does not match pea, when the made-up rules have pepper (unless black pepper) and pea
c2() {
  local out
  # runs: matchFoods '1 tsp black pepper'
  out="$(matchFoods '1 tsp black pepper')" || fail "C2: matchFoods did not run: $(head -c 300 "$work/err")"
  [ -z "$out" ] || fail "C2: black pepper should give no finding, got '$out'"
  # runs: matchFoods '1 tin chickpeas'
  out="$(matchFoods '1 tin chickpeas')" || fail "C2: matchFoods did not run: $(head -c 300 "$work/err")"
  case "$out" in *"pea|"*) fail "C2: chickpeas should not match pea, got '$out'" ;; esac
}
check 2 'C2: matchFoods 1 tsp black pepper rules returns no finding and' c2

# C3: matchFoods('2 sweet potatoes', rules) returns limit with the text 3 times a week for Strict and Month 3, when the made-up rules mark sweet potato as a limit food
c3() {
  local out
  # runs: matchFoods '2 sweet potatoes'
  out="$(matchFoods '2 sweet potatoes')" || fail "C3: matchFoods did not run: $(head -c 300 "$work/err")"
  [ "$out" = "sweet potato|limit:3 times a week|limit:3 times a week|-" ] \
    || fail "C3: expected 'sweet potato|limit:3 times a week|limit:3 times a week|-', got '$out'"
}
check 3 'C3: matchFoods 2 sweet potatoes rules returns limit with the' c3

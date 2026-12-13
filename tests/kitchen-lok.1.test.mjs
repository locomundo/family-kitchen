// spec: kitchen-lok.1
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const sw = read("sw.js");
// The check a person runs by hand: node --check <file>, from the project folder.
const nodeCheck = (f) => spawnSync(process.execPath, ["--check", f], { cwd: root, encoding: "utf8" });

// The .js files the service worker serves, read from its SHELL list.
function servedScripts() {
  const m = sw.match(/const SHELL = \[([^\]]*)\]/);
  assert.ok(m, "sw.js has no SHELL list");
  const files = [...m[1].matchAll(/"([^"]+\.js)"/g)].map((x) => x[1]);
  assert.ok(files.length > 0, "the SHELL list names no .js file");
  return files;
}

test("C1: every .js file in the SHELL list parses without a syntax error", () => {
  const broken = [];
  for (const f of servedScripts()) {
    // runs: nodeCheck(f)
    const r = nodeCheck(f);
    if (r.status !== 0) {
      const where = (r.stderr.match(/^(\S+:\d+)$/m) || [, f])[1];
      const why = (r.stderr.match(/^SyntaxError: .*$/m) || ["syntax error"])[0];
      broken.push(`${where.replace(root, "")} ${why}`);
    }
  }
  assert.deepEqual(broken, [], `scripts with a syntax error: ${broken.join("; ")}`);
});

test("C2: the cache name in sw.js is no longer kitchen-v5", () => {
  // runs: read("sw.js")
  const text = read("sw.js");
  const name = (text.match(/const CACHE = "([^"]+)"/) || [])[1];
  assert.ok(name, "sw.js has no CACHE name");
  assert.notEqual(name, "kitchen-v5", "the cache name is still kitchen-v5");
});

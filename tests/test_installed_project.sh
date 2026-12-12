#!/usr/bin/env bash
# spec: gier-wkh.192
# The one test gier ships to installed projects:
# it proves, on the bash and git of the project's own machine (bash 3.2 on
# macOS), the two things only a real project's layout shows. It reads only what
# install ships (./test, hooks/, bin/, tests/lib.sh), never a README, docs/ or go/.
#   1. the project's pre-commit hook refuses a commit of a test with no spec
#      line and accepts the same commit with its spec line;
#   2. a scratch ./test running a sleeping test, sent SIGINT as a process group,
#      exits 130 and leaves no process, lock or temporary folder.
set -euo pipefail

script_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
source "$script_dir/lib.sh"
root="$(cd "$script_dir/.." && pwd)"

work="$(mktemp -d "${TMPDIR:-/tmp}/installed-project.XXXXXX")"
sleep_pid=""
runner_pid=""
cleanup() {
  if [ -n "$runner_pid" ]; then kill -KILL -- "-$runner_pid" 2>/dev/null || true; fi
  if [ -n "$sleep_pid" ]; then kill -KILL "$sleep_pid" 2>/dev/null || true; fi
  rm -rf "${work:?}"
}
trap cleanup EXIT

# alive <pid>: the process exists and is not a zombie. A killed orphan is reparented to PID 1, and
# where PID 1 never reaps (a container's shell or sleep) it stays a zombie for good, so kill -0
# would call it alive.
alive() {
  local st
  st="$(ps -o stat= -p "$1" 2>/dev/null | tr -d ' ')" || true
  [ -n "$st" ] && [ "${st#Z}" = "$st" ]
}

[ -x "$root/hooks/pre-commit" ] || fail "the project has no executable hooks/pre-commit"
[ -x "$root/test" ] || fail "the project has no executable ./test"

# --- 1. the hook refuses a test with no spec line and accepts it with one ---
c1="a commit of a test with no spec line is refused by the project's pre-commit hook, and the same commit with its spec line is accepted"
repo="$work/hooked"
git init -q -b main "$repo"
git -C "$repo" config --local user.name "Test User"
git -C "$repo" config --local user.email "test@example.invalid"
git -C "$repo" config --local core.hooksPath "$root/hooks"
mkdir -p "$repo/tests"
printf '#!/usr/bin/env bash\nexit 0\n' >"$repo/tests/test_probe.sh"
chmod +x "$repo/tests/test_probe.sh"
git -C "$repo" add tests/test_probe.sh
rc=0
git -C "$repo" commit -q -m "a test with no spec line" >"$work/refused.out" 2>&1 || rc=$?
[ "$rc" -ne 0 ] || fail "$c1: the commit with no spec line was accepted"
grep -q "no 'spec: <id>' reference" "$work/refused.out" \
  || fail "$c1: the refusal does not name the missing spec line: $(cat "$work/refused.out")"
[ "$(git -C "$repo" rev-list --all --count)" = "0" ] \
  || fail "$c1: a commit exists after the refusal"
printf '#!/usr/bin/env bash\n# spec: gier-xyz.1\nexit 0\n' >"$repo/tests/test_probe.sh"
git -C "$repo" add tests/test_probe.sh
rc=0
git -C "$repo" commit -q -m "the same test with its spec line" >"$work/accepted.out" 2>&1 || rc=$?
[ "$rc" -eq 0 ] || fail "$c1: the commit with its spec line was refused: $(cat "$work/accepted.out")"
[ "$(git -C "$repo" rev-list --all --count)" = "1" ] \
  || fail "$c1: no commit exists after the accepted commit"

# --- 2. ./test sent SIGINT as a process group exits 130 and leaves nothing ---
c2="a scratch ./test running a sleeping test, sent SIGINT as a process group, exits 130 and leaves no process, lock or temporary folder"
scratch="$work/scratch"
git init -q -b main "$scratch"
git -C "$scratch" config --local user.name "Test User"
git -C "$scratch" config --local user.email "test@example.invalid"
# The runner's temporary folder lies outside the scratch project: inside its tree the runner's snapshot
# of the project would copy itself.
runner_tmp="$work/scratch-tmp"
mkdir -p "$scratch/tests" "$runner_tmp"
cp "$root/test" "$scratch/test"
cp "$root/tests/lib.sh" "$scratch/tests/lib.sh"
chmod +x "$scratch/test"
cat >"$scratch/tests/test_sleep.sh" <<EOF
#!/usr/bin/env bash
# spec: gier-wkh.192
echo "\$TMPDIR" >"$work/test-tmp"
sleep 300 &
echo \$! >"$work/sleep-pid"
wait
EOF
chmod +x "$scratch/tests/test_sleep.sh"
git -C "$scratch" add -A
git -C "$scratch" commit -q -m "scratch project"

# The runner leads a process group of its own and starts with SIGINT at its
# default: a shell that backgrounds a job, or a CI runner, hands down SIGINT
# ignored, and bash cannot trap a signal ignored on entry.
(
  cd "$scratch"
  TMPDIR="$runner_tmp" exec python3 -c 'import os, signal, sys; os.setpgid(0, 0); signal.signal(signal.SIGINT, signal.SIG_DFL); os.execvp(sys.argv[1], sys.argv[1:])' /bin/bash ./test
) >"$work/runner.out" 2>&1 &
runner_pid=$!

i=0
while [ ! -s "$work/sleep-pid" ] && [ "$i" -lt 600 ]; do
  sleep 0.1
  i=$((i + 1))
done
[ -s "$work/sleep-pid" ] || fail "$c2: the sleeping test never started (runner output: $(cat "$work/runner.out"))"
sleep_pid="$(cat "$work/sleep-pid")"
test_tmp="$(cat "$work/test-tmp")"
[ -d "$test_tmp" ] || fail "$c2: the sleeping test's temporary folder $test_tmp does not exist while it runs"
[ -e "$scratch/.gier/last-test.lock" ] || fail "$c2: the runner holds no lock while the test runs"

kill -INT -- "-$runner_pid"
rc=0
wait "$runner_pid" || rc=$?
runner_pid=""
[ "$rc" -eq 130 ] || fail "$c2: ./test exited $rc after SIGINT, not 130 (output: $(cat "$work/runner.out"))"
[ ! -e "$test_tmp" ] || fail "$c2: the test's temporary folder survived: $test_tmp"
[ ! -e "$scratch/.gier/last-test.lock" ] || fail "$c2: the lock survived: $scratch/.gier/last-test.lock"
i=0
while alive "$sleep_pid" && [ "$i" -lt 100 ]; do
  sleep 0.1
  i=$((i + 1))
done
if alive "$sleep_pid"; then
  fail "$c2: the sleeping test's child (pid $sleep_pid) survived"
fi
sleep_pid=""
leftover="$(ls -A "$runner_tmp")"
[ -z "$leftover" ] || fail "$c2: the runner left '$leftover' in its temporary folder"
echo "ok: tests/test_installed_project.sh"

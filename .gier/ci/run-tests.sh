#!/usr/bin/env bash
# Runs ./test and fails unless its summary line reads "<n> passed, 0 failed".
# Shipped by gier: install copies it to .gier/ci/run-tests.sh, and the pipeline
# job (GitLab: .gier/ci/gitlab-ci.yml, GitHub: .github/workflows/gier-suite.yml)
# runs it, with ./test --pipeline: a declared repo absent from the job's
# checkout, and each test reading one, is left out with a SKIP line. The project root is two levels up from .gier/ci/.
set -uo pipefail

self="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/$(basename "${BASH_SOURCE[0]}")"
cd "$(dirname "$self")/../.." || exit 1

# Some tests depend on permission bits, which root ignores: a container job
# runs as root, so the suite is handed to an ordinary user there.
if [ "$(id -u)" = 0 ] && command -v adduser >/dev/null 2>&1 && command -v su >/dev/null 2>&1; then
  adduser -D -h /home/ci ci >/dev/null 2>&1 || true
  chown -R ci "$PWD" /home/ci 2>/dev/null || true
  exec su -s /bin/bash ci -c "export HOME=/home/ci; cd '$PWD' && git config --global init.defaultBranch main; exec bash '$self'"
fi

# A pipeline shard (parallel: N) runs its slice of the tests.
if [ -n "${CI_NODE_TOTAL:-}" ] && [ "${CI_NODE_TOTAL:-1}" -gt 1 ] 2>/dev/null; then
  export GIER_SHARD="${CI_NODE_INDEX:-1}/${CI_NODE_TOTAL}"
fi

echo "run-tests.sh: bash ${BASH_VERSION}, GIER_JOBS=${GIER_JOBS:-default}, $(find tests -maxdepth 1 -name '*.sh' -perm -u+x | wc -l | tr -d ' ') tests, shard ${GIER_SHARD:-none}"

start_wall=$SECONDS
rc=0
GIER_PROGRESS=1 ./test --pipeline || rc=$?

# What this shard used: CPU seconds (user plus system of ./test and every test
# it ran, from the shell's own accounting of finished children) and wall
# seconds, so the runner's CPU request can be set from a real number.
# times runs in this shell: in a $(...) or a pipeline it would be a forked
# subshell whose children counters start at 0. A locale with a decimal comma
# makes times print 0m0,431s: the tr reads the comma as the point.
times_file="$(mktemp "${TMPDIR:-/tmp}/run-tests-times.XXXXXX")"
times >"$times_file"
cpu_secs="$(sed -n 2p "$times_file" | tr ',' '.' | awk '{ t = 0; for (i = 1; i <= NF; i++) { split($i, a, /[ms]/); t += a[1] * 60 + a[2] } printf "%.1f", t }')"
rm -f "$times_file"
echo "run-tests.sh: shard used ${cpu_secs:-unknown} cpu seconds in $((SECONDS - start_wall)) wall seconds (shard ${GIER_SHARD:-none})"

summary=""
if [ -f .gier/last-test ]; then
  summary="$(grep -E '^[0-9]+ passed, [0-9]+ failed' .gier/last-test | tail -n 1 || true)"
fi

if [ -f .gier/last-test ] && grep -q '^FAIL ' .gier/last-test; then
  echo "run-tests.sh: failures, with their messages:" >&2
  awk '/^(PASS|FAIL|CACHED|NOTE|RUNNER|SKIP) /{on=0} /^FAIL /{on=1; n=0} on && n++<20' .gier/last-test >&2
  grep '^failing ' .gier/last-test >&2 || true
fi

case "$summary" in
  *" passed, 0 failed")
    exit 0
    ;;
  "")
    echo "run-tests.sh: no summary line from ./test (exit $rc)" >&2
    ;;
  *)
    echo "run-tests.sh: ./test reported: $summary" >&2
    ;;
esac
exit 1

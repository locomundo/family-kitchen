# shellcheck shell=bash
# Shared helpers for tests. Source this file; do not execute it directly.

# No automatic maintenance in any git a test runs: a fixture's commit would start a
# detached `git maintenance run --auto` that packs the source's loose objects while
# a local clone hard-links them. Appended to any config already in the environment.
_n="${GIT_CONFIG_COUNT:-0}"
export "GIT_CONFIG_KEY_$_n=maintenance.auto" "GIT_CONFIG_VALUE_$_n=false"
export "GIT_CONFIG_KEY_$((_n + 1))=gc.auto" "GIT_CONFIG_VALUE_$((_n + 1))=0"
export GIT_CONFIG_COUNT=$((_n + 2))
unset _n

# fail <message>: a failed assertion. Outside a check it prints "FAIL: <message>" and exits 1, so a
# test written without check runs as it always has; inside a check (gier-dfa.16) it records the
# message as the check's assertion and exits the check's subshell.
fail() {
  if [ -n "${_check_file:-}" ]; then
    printf 'assertion %s' "$(printf '%s' "$1" | tr '\n' ' ')" >"$_check_file"
    exit 1
  fi
  echo "FAIL: $1" >&2
  exit 1
}

# check <n> "<words>" <function> (gier-dfa.16): runs the function as one check, in its own subshell
# under set -euo pipefail with an ERR trap, so a broken check cannot hide the ones after it. It prints
# one line on stdout: "ok <n>", "not ok <n> - <words> # assertion: <message>" when the function called
# fail, or "not ok <n> - <words> # error: exit <rc> at line <L>" when it died on its own (the rc is the
# pipeline's rightmost non-zero status under pipefail). A failed check does not stop the test; the test
# exits 1 at its end, through an EXIT trap set by the first check that fails (it runs the test's own EXIT
# trap first), so a test sets its EXIT trap before its first check. A test with no failed check has no
# EXIT trap of ours: on bash 3.2 a trap reads $? as 0 after a set -u death (lesson exit-trap-reads-zero),
# so a test dying at top level after passing checks exits as it would without check. After a failed
# check the trap forces a non-zero status whatever $? reads.
_check_failed=0
_check_line=0
_check_cmd=""
_check_s=0
_check_trapped=0
_check_prior_exit=""
_check_err() { printf 'error %s %s' "$1" "$2" >"$_check_file"; }
_check_exit() {
  local s=$?
  if [ -n "$_check_prior_exit" ]; then eval "$_check_prior_exit" || true; fi
  if [ "$_check_failed" -eq 1 ] && [ "$s" -eq 0 ]; then s=1; fi
  exit "$s"
}
# Called through eval with the words of `trap -p EXIT` (trap -- 'cmd' EXIT); the command is word 3.
_check_take_prior() { _check_prior_exit="${3:-}"; }
_check_install_exit() {
  [ "$_check_trapped" -eq 0 ] || return 0
  _check_trapped=1
  eval "_check_take_prior $(trap -p EXIT)"
  trap '_check_exit' EXIT
}
check() {
  local n="$1" words="$2" fn="$3" f rc had_e=0 detail
  f="$(mktemp "${TMPDIR:-/tmp}/gier-check.XXXXXX")"
  case $- in *e*) had_e=1 ;; esac
  set +e
  (
    _check_file="$f"
    set -Eeuo pipefail
    # bash 3.2 reads LINENO in an ERR trap as the start of the failing function, so a DEBUG trap
    # (under -T, which carries it into functions) records each command's own line before it runs,
    # whatever the status before it (a `[ -n "" ] && cmd` list leaves 1 behind). The DEBUG that fires
    # again for the ERR trap's own commands has the failing command's text still in BASH_COMMAND and a
    # non-zero status, so a line is recorded when the status is 0 or the command is a different one.
    set -T
    trap '_check_s=$?; if [ "$_check_s" -eq 0 ] || [ "$BASH_COMMAND" != "${_check_cmd:-}" ]; then _check_line=$LINENO; fi; _check_cmd=$BASH_COMMAND' DEBUG
    trap '_check_err "$?" "${_check_line:-0}"' ERR
    "$fn" >&2
  )
  rc=$?
  if [ "$had_e" -eq 1 ]; then set -e; fi
  detail="$(cat "$f")"
  rm -f "$f"
  if [ "$rc" -eq 0 ]; then
    echo "ok $n"
    return 0
  fi
  _check_failed=1
  _check_install_exit
  case "$detail" in
    "assertion "*) echo "not ok $n - $words # assertion: ${detail#assertion }" ;;
    "error "*)
      detail="${detail#error }"
      echo "not ok $n - $words # error: exit ${detail%% *} at line ${detail#* }"
      ;;
    *) echo "not ok $n - $words # error: exit $rc at line unknown" ;;
  esac
  return 0
}

# claude-guard: begin
# One text held twice (gier-wkh.126): tests/lib.sh and ./test (which ships standalone
# and cannot source lib.sh) carry it byte-identical between these markers, and a Go
# test fails when the copies drift; tools/installed-suite.sh uses lib.sh's.
#
# gier_isolate <folder>: HOME and CLAUDE_CONFIG_DIR go inside <folder>, a stand-in claude
# that does nothing comes first on PATH, and GIER_ISOLATED names <folder> so a nested
# harness knows the run is isolated. Go keeps its caches: pinned from `go env` first.
gier_isolate() {
  local f="$1" n v
  if command -v go >/dev/null 2>&1; then
    local lines
    lines="$(go env GOENV GOCACHE GOMODCACHE GOPATH 2>/dev/null || true)"
    for n in GOENV GOCACHE GOMODCACHE GOPATH; do
      IFS= read -r v || break
      if [ -n "$v" ] && [ -z "${!n:-}" ]; then export "$n=$v"; fi
    done <<<"$lines"
  fi
  mkdir -p "$f/home" "$f/claude" "$f/claude-standin"
  printf '#!/bin/sh\nexit 0\n' >"$f/claude-standin/claude"
  chmod +x "$f/claude-standin/claude"
  # the one global git setting the pipeline's jobs give the tests (init.defaultBranch), in place of the operator's
  printf '[init]\n\tdefaultBranch = main\n' >"$f/home/.gitconfig"
  export HOME="$f/home" CLAUDE_CONFIG_DIR="$f/claude" GIER_ISOLATED="$f" PATH="$f/claude-standin:$PATH"
}
# claude_guard <harness> (gier-tk1): refuses with one line starting with the harness's name,
# naming the folder, and exit 2 when CLAUDE_CONFIG_DIR is set at start and names $HOME/.claude
# (the physical paths compared too); with it unset the run isolates HOME and the Claude config.
claude_guard() {
  [ -n "${CLAUDE_CONFIG_DIR:-}" ] || return 0
  local given="${CLAUDE_CONFIG_DIR%/}" real="${HOME%/}/.claude"
  if [ "$given" = "$real" ] || { [ -d "$given" ] && [ -d "$real" ] \
    && [ "$(cd -P "$given" && pwd -P)" = "$(cd -P "$real" && pwd -P)" ]; }; then
    echo "$1: refusing to start: CLAUDE_CONFIG_DIR=$CLAUDE_CONFIG_DIR is the real Claude config folder ($real); unset it, the run happens in a throwaway one" >&2
    exit 2
  fi
}
claude_sum() { # <path>: the file's sha256, or "absent"
  local out
  if [ -e "$1" ]; then out="$(shasum -a 256 "$1")"; echo "${out%% *}"; else echo absent; fi
}
claude_plugin_files=""
claude_sums_before=""
claude_sums() { # the sums of claude_plugin_files, each followed by a space
  local f
  for f in $claude_plugin_files; do printf '%s ' "$(claude_sum "$f")"; done
}
# claude_record: records the sha256 of the real plugin files now, while HOME is still the real one.
claude_record() {
  claude_plugin_files="${HOME%/}/.claude/plugins/installed_plugins.json ${HOME%/}/.claude/plugins/known_marketplaces.json"
  claude_sums_before="$(claude_sums)"
}
# claude_check <harness>: prints nothing and returns 0 when neither plugin file changed since
# claude_record; else one line per changed file, starting with the harness's name, and returns 1.
claude_check() {
  local h="$1" f now
  [ "$(claude_sums)" != "$claude_sums_before" ] || return 0
  set -- $claude_sums_before
  for f in $claude_plugin_files; do
    now="$(claude_sum "$f")"
    [ "$now" = "$1" ] || echo "$h: the run changed $f (sha256 $1 before, $now after)" >&2
    shift
  done
  return 1
}
# claude-guard: end

# A bash test run by hand reaches here with the operator's own HOME: the test script is run
# again as a child inside a throwaway folder (gier_isolate), and this process only waits for
# it, removes the folder and exits with the child's status. The status is the child's own, so
# a test dying under set -eu on bash 3.2 still reads non-zero and one ending on its last line
# still reads 0, and a test's own EXIT trap changes nothing. ./test, tools/installed-suite.sh
# and the Go scripts are isolated before they start a test (GIER_ISOLATED), and skip this.
_gier_supervise() {
  local f child rc
  f="$(mktemp -d "${TMPDIR:-/tmp}/gier-test.XXXXXX")" || return 1
  gier_isolate "$f"
  trap 'kill -TERM "$child" 2>/dev/null || true' INT TERM
  child=""
  "$BASH" "$(cd "$(dirname "$0")" && pwd -P)/$(basename "$0")" "$@" <&0 &
  child=$!
  while :; do
    rc=0
    wait "$child" || rc=$?
    kill -0 "$child" 2>/dev/null || break
  done
  rm -rf "$f"
  exit "$rc"
}
# Only a source at the top of the test script counts (a source inside a function, as a helper
# does mid-run, leaves the run as it is).
_gier_top_level() {
  local fn
  for fn in ${FUNCNAME[@]:+"${FUNCNAME[@]}"}; do
    case "$fn" in source | main | _gier_top_level) ;; *) return 1 ;; esac
  done
}
case "${HOME:-}" in
  "${GIER_ISOLATED:-/nonexistent}"/*) ;;
  *) if [ "${GIER_ISOLATE:-}" != manual ] && [ -f "$0" ] && _gier_top_level; then _gier_supervise "$@"; fi ;;
esac

tmp_repo() {
  local dir
  dir="$(mktemp -d)"
  git init -q -b main "$dir"
  git -C "$dir" config --local user.name "Test User"
  git -C "$dir" config --local user.email "test@example.invalid"
  echo "$dir"
}

# clone_failed <source> <stderr-file> <what>: call when a clone step failed.
# Writes <checkout>/.gier/evidence/<test>-<UTC time>-<pid>.txt (git's stderr, the
# source repository's state, the machine's state), then fails the test naming
# it. Every probe is guarded: a missing command reads "<name>: unavailable".
_gier_lib_dir="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
_ev_probe() { # <name> <command...>
  local name="$1"; shift
  { "$@" 2>&1 || echo "$name: unavailable"; } || echo "$name: unavailable"
}
clone_failed() {
  local src="${1:-}" errf="${2:-}" what="${3:-clone}"
  local dir ev t
  dir="$(cd "$_gier_lib_dir/.." && pwd)/.gier/evidence"
  t="$(basename "${0:-test}" .sh)"
  mkdir -p "$dir" 2>/dev/null || true
  ev="$dir/$t-$(date -u +%Y%m%dT%H%M%SZ)-$$.txt"
  {
    echo "== what failed"; echo "$what"
    echo "== git stderr"
    if [ -f "$errf" ]; then cat "$errf" || true; else echo "stderr file: unavailable"; fi
    echo "== source repository: $src"
    echo "-- refs (git for-each-ref)"
    _ev_probe "for-each-ref" git -C "$src" for-each-ref || true
    local g="$src"; [ -d "$src/.git" ] && g="$src/.git"
    echo "-- pack listing (objects/pack)"
    _ev_probe "objects/pack" ls -l "$g/objects/pack" || true
    echo "loose objects: $(find "$g/objects" -type f 2>/dev/null | grep -vc '/pack/\|/info/' || true)"
    echo "== machine state"
    _ev_probe "uptime" uptime || true
    _ev_probe "vm.loadavg" sysctl vm.loadavg || true
    _ev_probe "memory_pressure" memory_pressure || true
    _ev_probe "vm_stat" vm_stat || true
    _ev_probe "vm.swapusage" sysctl vm.swapusage || true
    _ev_probe "meminfo" head -n 8 /proc/meminfo || true
    _ev_probe "pmset -g therm" pmset -g therm || true
    _ev_probe "df" df -k "${TMPDIR:-/tmp}" || true
    _ev_probe "git version" git --version || true
  } > "$ev" 2>&1 || true
  fail "$what failed; evidence in $ev"
}

# bare_complete <bare-repo> <what>: call after a fixture built a bare repository.
# Passes when git fsck --connectivity-only succeeds and objects/pack holds no
# tmp_pack_* without a finished pack-*.pack; otherwise calls clone_failed with
# git's fsck output. Never retries.
bare_complete() {
  local repo="$1" what="${2:-bare repository}" errf why=""
  errf="$(mktemp)"
  git -C "$repo" fsck --connectivity-only >"$errf" 2>&1 || why="fsck failed"
  if [ -z "$why" ] && ls "$repo"/objects/pack/tmp_pack_* >/dev/null 2>&1 \
     && ! ls "$repo"/objects/pack/pack-*.pack >/dev/null 2>&1; then
    why="only an unfinished tmp_pack"; echo "$why" >>"$errf"
  fi
  [ -z "$why" ] || { clone_failed "$repo" "$errf" "$what ($why)"; }
  rm -f "$errf"
}

# copy-program: begin
# copy_listed <src> <dest> <list> <strict>: one python3 start copies every file named in the
# NUL-separated <list> from <src> to <dest>, with mode and time (a symlink as a link, as cp -pP
# does), each parent directory made once; a name that no longer exists is skipped. A file that
# exists and cannot be copied is skipped too, unless <strict> is 1: then its name is printed and
# the program exits 1.
copy_listed() {
  python3 -I -c '
import os, shutil, sys
src, dest, lst, strict = sys.argv[1:5]
made = set()
with open(lst, "rb") as fh:
    names = fh.read().split(b"\0")
for raw in names:
    if not raw:
        continue
    f = os.fsdecode(raw)
    s = os.path.join(src, f)
    if not os.path.lexists(s):
        continue
    d = os.path.join(dest, f)
    try:
        p = os.path.dirname(d)
        if p not in made:
            os.makedirs(p, exist_ok=True)
            made.add(p)
        shutil.copy2(s, d, follow_symlinks=False)
    except Exception:
        if strict == "1":
            print(f)
            sys.exit(1)
' "$@"
}
# copy-program: end

# copy_checkout <src> <dest> [<exclude-case-pattern>...]: copies src's tracked and
# untracked-unignored files (git ls-files -co --exclude-standard) into dest,
# minus the files matching an exclude pattern (a shell case pattern, tried on
# the path as listed). A pattern starting with ! is an exception: a file it
# matches is kept even if another pattern excludes it. The list is taken once,
# filtered in bash, then copied by one python3 start (copy_listed), which skips
# a file that vanished after the listing, so nothing aborts the copy and nothing
# is written to stderr. Never writes into src; keeps modes.
_cc_match() { # <path> <glob>: true if the path matches the case pattern
  # shellcheck disable=SC2254
  case "$1" in $2) return 0 ;; esac
  return 1
}
copy_checkout() {
  local src="$1" dest="$2" listing filtered f p skip
  shift 2
  mkdir -p "$dest"
  listing="$(mktemp)"
  git -C "$src" ls-files -co --exclude-standard -z >"$listing" 2>/dev/null || true
  # go/bin/gier-go is built, git-ignored and so unlisted; the copy carries it when it exists.
  [ ! -e "$src/go/bin/gier-go" ] || printf 'go/bin/gier-go\0' >>"$listing"
  filtered="$(mktemp)"
  while IFS= read -r -d '' f; do
    skip=0
    for p in "$@"; do
      case "$p" in
        !*) ;;
        *) _cc_match "$f" "$p" && skip=1 ;;
      esac
    done
    if [ "$skip" -eq 1 ]; then
      for p in "$@"; do
        case "$p" in
          !*) ! _cc_match "$f" "${p#!}" || skip=0 ;;
        esac
      done
    fi
    [ "$skip" -eq 0 ] || continue
    printf '%s\0' "$f"
  done <"$listing" >"$filtered"
  copy_listed "$src" "$dest" "$filtered" 0 >/dev/null 2>&1 || true
  rm -f "$listing" "$filtered"
  return 0
}

# build_fixture: copy the machinery from this repo into a fresh git repo
# under $TMPDIR, with a minimal admitted story (epic e1, spec demo-1, test
# test_demo-1.sh). Prints the fixture root. A criterion about behaviour runs
# on this small project, not on a copy of the whole checkout (copy_checkout).
# A caller sets TMPDIR under its own scratch folder so its cleanup removes it.
_gier_lib_root="$(cd "$_gier_lib_dir/.." && pwd)"

# copy_built_gier_go <dir>: gives a hand-built project <dir> (its bin/gier copied from this checkout)
# the way to gier-go that build_fixture gives. In gier's checkout, holding an executable
# go/bin/gier-go, it copies that into <dir>/go/bin/ with its modification time, so the project's
# bin/gier answers a verb whose bash is gone through it (the project holds no go/ sources, so the
# binary is fresh). When the checkout holds none but holds .gier/manifest and the launcher
# bin/gier-go (a shipped test running in an installed project), it copies the launcher to
# <dir>/bin/gier-go (executable) and writes <dir>/.gier/manifest holding only the source manifest's
# header lines (those above the first checksum-two-spaces-path line, the pin among them), so the
# project's bin/gier reaches the same pinned binary this project does. With neither it does
# nothing. It writes nothing outside <dir>: no GIER_GO_CACHE is set or exported, and the source
# manifest is only read.
copy_built_gier_go() {
  local dir="$1" line
  if [ -x "$_gier_lib_root/go/bin/gier-go" ]; then
    mkdir -p "$dir/go/bin"
    cp -p "$_gier_lib_root/go/bin/gier-go" "$dir/go/bin/gier-go"
  elif [ -f "$_gier_lib_root/bin/gier-go" ] && [ -f "$_gier_lib_root/.gier/manifest" ]; then
    mkdir -p "$dir/bin" "$dir/.gier"
    cp "$_gier_lib_root/bin/gier-go" "$dir/bin/gier-go"
    chmod +x "$dir/bin/gier-go"
    : >"$dir/.gier/manifest"
    while IFS= read -r line || [ -n "$line" ]; do
      case "$line" in *"  "*) break ;; esac
      printf '%s\n' "$line" >>"$dir/.gier/manifest"
    done <"$_gier_lib_root/.gier/manifest"
  fi
}

build_fixture() {
  local dir
  dir="$(mktemp -d)"

  cp -R "$_gier_lib_root/bin" "$dir/bin"
  cp -R "$_gier_lib_root/hooks" "$dir/hooks"
  cp -R "$_gier_lib_root/templates" "$dir/templates"
  cp "$_gier_lib_root/test" "$dir/test"
  mkdir -p "$dir/tests"
  cp "$_gier_lib_root/tests/lib.sh" "$dir/tests/lib.sh"
  mkdir -p "$dir/.claude/commands"
  cp "$_gier_lib_root/source/commands/"*.md "$dir/.claude/commands/"
  cp "$_gier_lib_root/README.md" "$dir/README.md"
  mkdir -p "$dir/docs"
  cp "$_gier_lib_root/docs/INTERNALS.md" "$dir/docs/INTERNALS.md"
  cp "$_gier_lib_root/docs/reference.md" "$dir/docs/reference.md"
  if [ -d "$_gier_lib_root/docs/reference" ]; then cp -R "$_gier_lib_root/docs/reference" "$dir/docs/reference"; fi
  chmod +x "$dir/test" "$dir/bin/gier" "$dir/bin/check-spec" \
    "$dir/hooks/pre-commit" "$dir/hooks/install" "$dir/hooks/readonly-guard" "$dir/hooks/worktree-guard" 2>/dev/null || true
  # The fixture's bin/gier answers a command whose bash function is gone through the built gier-go,
  # copied with its modification time (the fixture holds no go/ sources, so it is fresh); with no
  # built binary the fixture holds none.
  copy_built_gier_go "$dir"

  mkdir -p "$dir/epics" "$dir/specs"
  cat > "$dir/epics/e1.yaml" <<'EOF'
id: e1
outcome: one line
intent: why
constraints: none
out_of_scope: nothing
demo: run it
EOF

  cat > "$dir/specs/demo-1.yaml" <<'EOF'
id: demo-1
epic: e1
story: demo story
acceptance_criteria: |
  - it works
test_ref: tests/test_demo-1.sh
EOF

  cat > "$dir/tests/test_demo-1.sh" <<'EOF'
#!/usr/bin/env bash
# spec: demo-1
exit 0
EOF
  chmod +x "$dir/tests/test_demo-1.sh"

  git init -q -b main "$dir"
  git -C "$dir" config --local user.name "Test User"
  git -C "$dir" config --local user.email "test@example.invalid"
  git -C "$dir" add -A
  git -C "$dir" commit -q -m init

  printf '%s' "$dir"
}

# pin_built_gier_go <target>: makes a project installed from this checkout answer a command whose
# bash function is gone through this checkout's built go/bin/gier-go. With an executable one it
# exports GIER_GO_CACHE, if unset, to a fresh directory under TMPDIR, copies the binary to
# <cache>/v0.0.0-test/gier-go-<os>-<arch>, and writes ref=v0.0.0-test and that platform's
# gier-go-<os>-<arch>=<sha256> into the target's .gier/manifest header (replacing any ref= or
# gier-go- line), so the launcher bin/gier-go runs it and fetches nothing. With none it does
# nothing. Call it in the test's own shell after the target's last install or update and before a
# gier verb runs in it.
pin_built_gier_go() {
  local target="$1" built="$_gier_lib_root/go/bin/gier-go" os arch plat sum manifest tmp_manifest line in_header=1
  [ -x "$built" ] || return 0
  case "$(uname -s)" in Darwin) os=darwin ;; *) os=linux ;; esac
  case "$(uname -m)" in arm64|aarch64) arch=arm64 ;; *) arch=amd64 ;; esac
  plat="gier-go-$os-$arch"
  if [ -z "${GIER_GO_CACHE:-}" ]; then
    GIER_GO_CACHE="$(mktemp -d "${TMPDIR:-/tmp}/gier-go-cache.XXXXXX")"
    export GIER_GO_CACHE
  fi
  mkdir -p "$GIER_GO_CACHE/v0.0.0-test"
  cp "$built" "$GIER_GO_CACHE/v0.0.0-test/$plat"
  chmod +x "$GIER_GO_CACHE/v0.0.0-test/$plat"
  if command -v shasum >/dev/null 2>&1; then sum="$(shasum -a 256 "$built")"; else sum="$(sha256sum "$built")"; fi
  sum="${sum%% *}"
  manifest="$target/.gier/manifest"
  tmp_manifest="$manifest.pin.$$"
  : >"$tmp_manifest"
  while IFS= read -r line || [ -n "$line" ]; do
    if [ "$in_header" -eq 1 ]; then
      case "$line" in
        *"  "*) in_header=0; printf '%s\n' "ref=v0.0.0-test" "$plat=$sum" >>"$tmp_manifest" ;;
        ref=*|gier-go-*=*) continue ;;
      esac
    fi
    printf '%s\n' "$line" >>"$tmp_manifest"
  done <"$manifest"
  if [ "$in_header" -eq 1 ]; then
    printf '%s\n' "ref=v0.0.0-test" "$plat=$sum" >>"$tmp_manifest"
  fi
  mv -f "$tmp_manifest" "$manifest"
}

# manifest_lines_differ <old> <new>: prints the lines that differ between two
# manifest files on one line, fit for a failure message.
manifest_lines_differ() {
  { diff "$1" "$2" || true; } | { grep '^[<>]' || true; } | tr '\n' ' ' | cut -c1-400
}

# The command's exit status is written to <scratch dir>/rc; a caller must read it,
# since a command that crashed early gives a low count.
# programs_started <scratch dir> <run dir> <command...>: prints how many programs
# the command starts. PATH wrappers (first on PATH) append a line to a counter
# file and exec the real tool; sleep is not wrapped, so a stand-in that sleeps
# before it execs does not add to the count. Speed is guarded by this count,
# never by a clock.
programs_started() {
  local scratch="$1" rundir="$2" tool real
  shift 2
  mkdir -p "$scratch/wrap"
  : >"$scratch/count"
  for tool in grep egrep fgrep sed awk python3 git find sort head tail cut tr wc cat mktemp ls basename dirname date \
    shasum sha1sum sha256sum md5 uniq xargs rm mkdir cp mv tee diff cmp comm expr readlink realpath stat env bash sh \
    printf test tar touch chmod ln uname id; do
    real="$(command -v "$tool" 2>/dev/null || true)"
    case "$real" in /*) ;; *) continue ;; esac
    [ -e "$scratch/wrap/$tool" ] || {
      printf '#!/bin/bash\necho %s >>"%s"\nexec "%s" "$@"\n' "$tool" "$scratch/count" "$real" >"$scratch/wrap/$tool"
      chmod +x "$scratch/wrap/$tool"
    }
  done
  local rc=0
  ( cd "$rundir" && PATH="$scratch/wrap:$PATH" "$@" ) >/dev/null 2>&1 || rc=$?
  echo "$rc" >"$scratch/rc"
  wc -l <"$scratch/count" | tr -d ' '
}

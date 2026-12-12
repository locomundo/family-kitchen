# shellcheck shell=bash
# Helpers for an infra story's acceptance test. Source this file next to
# tests/lib.sh; do not execute it directly. Each helper needs only the tool it
# calls and says so with one line, "needs <tool>", when it is missing.
# Nothing here reads live state or the network.

_infra_need() {
  command -v "$1" >/dev/null 2>&1 || { echo "needs $1" >&2; return 1; }
}

# declared_repo <path>: <path> is a repo= line's path as written in
# .gier/config: relative to the project, or absolute. Prints the repo's real
# path (pwd -P: no symlink in it, no "..") when it exists, so a fixture made
# with cp -R from it is a real copy and an edit lands in the copy, never in the
# repo through ./test's snapshot link. From a story's worktree a path climbing
# out of the project reads as the story's worktree of that repo
# (.gier/worktrees/<id>.repos/<basename>) when it exists, else the repo beside
# the main checkout. Under ./test --pipeline a declared repo missing from the
# job's checkout is named in a file ./test leaves beside the snapshot: then one
# line, "needs repo <path>: left out of the pipeline", and the test exits 77,
# which ./test reads as a skip. Any other path prints "repo <path>: not found"
# and returns 1, so the test fails by name. Call it as:
# d="$(declared_repo ../x)" || exit $?
declared_repo() {
  local p="$1" root base dir sp proj wt cand real
  root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
  base="$root"
  cand=""
  case "$p" in
    /*) cand="$p" ;;
    ..|../*)
      # A path climbing out of the project is the project's, not a story worktree's
      # (.gier/worktrees/<id>, its .git a file): join it to the main checkout, or take
      # the story's own worktree of that repo when it exists.
      case "$root" in
        */.gier/worktrees/*)
          if [ -f "$root/.git" ] && [ "$(basename "$(dirname "$root")")" = worktrees ]; then
            proj="$(dirname "$(dirname "$(dirname "$root")")")"
            wt="$proj/.gier/worktrees/$(basename "$root").repos/$(basename "$p")"
            if [ -f "$wt/.git" ]; then cand="$wt"; else base="$proj"; fi
          fi ;;
      esac ;;
  esac
  [ -n "$cand" ] || cand="$base/$p"
  if [ -e "$cand" ] && real="$(cd "$cand" 2>/dev/null && pwd -P)"; then
    printf '%s\n' "$real"
    return 0
  fi
  dir="$root"
  while [ "$dir" != "/" ] && [ -n "$dir" ]; do
    dir="$(dirname "$dir")"
    if [ -f "$dir/pipeline-left-out" ]; then
      while IFS= read -r sp; do
        if [ "$sp" = "$p" ]; then
          echo "needs repo $p: left out of the pipeline" >&2
          exit 77
        fi
      done <"$dir/pipeline-left-out"
      break
    fi
  done
  echo "repo $p: not found" >&2
  return 1
}

# infra_render <chart> [helm args]: one line per document of each environment,
# the environment, a tab, the document as JSON. Environments are the chart's
# values.<env>.yaml files; extra arguments go to every helm call.
infra_render() {
  local chart="$1" f env err first out
  shift
  _infra_need helm || return 1
  _infra_need python3 || return 1
  local envs=()
  for f in "$chart"/values.*.yaml; do
    [ -f "$f" ] || continue
    env="${f##*/values.}"; env="${env%.yaml}"
    envs+=("$env")
  done
  if [ "${#envs[@]}" -eq 0 ]; then
    echo "infra_render: $chart has no values.<env>.yaml" >&2
    return 1
  fi
  local base=()
  [ ! -f "$chart/values.yaml" ] || base=(-f "$chart/values.yaml")
  err="$(mktemp)"
  for env in "${envs[@]}"; do
    if ! out="$(helm template "${chart##*/}" "$chart" ${base[@]+"${base[@]}"} -f "$chart/values.$env.yaml" "$@" 2>"$err")"; then
      first="$(sed -n '1p' "$err")"
      rm -f "$err"
      echo "infra_render: $chart $env: $first" >&2
      return 1
    fi
    if ! python3 -c '
import json, sys, yaml
for d in yaml.safe_load_all(sys.stdin):
    if d:
        print(sys.argv[1] + "\t" + json.dumps(d, separators=(",", ":"), default=str))
' "$env" <<<"$out"; then
      rm -f "$err"
      echo "infra_render: $chart $env: the render is not YAML" >&2
      return 1
    fi
  done
  rm -f "$err"
}

# infra_kubeconform <schema-dir> [args]: validates the render lines on standard
# input against the schema folder only, never a network location.
infra_kubeconform() {
  local schemas="$1" line env doc rc=0 msg tmp
  shift
  _infra_need kubeconform || return 1
  _infra_need python3 || return 1
  tmp="$(mktemp -d)"
  while IFS= read -r line; do
    [ -n "$line" ] || continue
    env="${line%%$'\t'*}"; doc="${line#*$'\t'}"
    printf '%s\n' "$doc" >"$tmp/doc.json"
    if ! kubeconform -schema-location "$schemas" -strict "$@" "$tmp/doc.json" >"$tmp/out" 2>&1; then
      rc=1
      msg="$(python3 -c '
import json, sys
d = json.load(open(sys.argv[1]))
print("%s %s" % (d.get("kind", "?"), (d.get("metadata") or {}).get("name", "?")))
' "$tmp/doc.json")"
      echo "infra_kubeconform: $env $msg is invalid" >&2
      break
    fi
  done
  rm -rf "$tmp"
  return "$rc"
}

# _infra_each <tool> <label> <args-before-template>... -- <template>...:
# runs the tool once per template, then names every failing template.
_infra_each() {
  local tool="$1"; shift
  local pre=()
  while [ "$1" != "--" ]; do pre+=("$1"); shift; done
  shift
  local t bad=""
  for t in "$@"; do
    "$tool" ${pre[@]+"${pre[@]}"} "$t" >/dev/null 2>&1 || bad="$bad $t"
  done
  [ -z "$bad" ] || { echo "$tool failed:$bad" >&2; return 1; }
}

# infra_cfn_lint <template>...
infra_cfn_lint() {
  _infra_need cfn-lint || return 1
  _infra_each cfn-lint -- "$@"
}

# infra_cfn_guard <rules> <template>...
infra_cfn_guard() {
  local rules="$1"
  shift
  _infra_need cfn-guard || return 1
  _infra_each cfn-guard validate -r "$rules" -d -- "$@"
}

# infra_target_revisions <applicationset>: per clusters generator, in file
# order, values.env, a tab, values.targetRevision.
infra_target_revisions() {
  _infra_need python3 || return 1
  python3 -c '
import sys, yaml
path = sys.argv[1]
doc = yaml.safe_load(open(path))
n = 0
bad = 0
for g in ((doc or {}).get("spec") or {}).get("generators") or []:
    c = g.get("clusters") if isinstance(g, dict) else None
    if c is None:
        continue
    n += 1
    v = (c or {}).get("values") or {}
    if not v.get("env") or not v.get("targetRevision"):
        print("infra_target_revisions: %s: clusters generator %d has no values.env or values.targetRevision" % (path, n), file=sys.stderr)
        sys.exit(1)
    print("%s\t%s" % (v["env"], v["targetRevision"]))
' "$1"
}

# infra_change_sets <template> <target-env> <env> <stack> <params-file> [<env> <stack> <params-file>]...
# Creates a change set per environment's stack, waits for it, describes it and
# deletes it; never executes one. The target environment must show a change,
# every other an empty change set; a miss names the environment and the
# resource. Exit 77 when the aws session is missing or expired. Every change
# set created is deleted on exit, also on a failed assertion or an interrupt.
infra_change_sets() {
  local template="$1" target="$2"
  shift 2
  _infra_need aws || return 1
  _infra_need python3 || return 1
  if [ $(($# % 3)) -ne 0 ] || [ "$#" -eq 0 ]; then
    echo "infra_change_sets: expected <env> <stack> <params-file> triples" >&2
    return 1
  fi
  (
    set -u
    created=()
    cleanup() {
      local c
      trap - EXIT INT TERM
      for c in ${created[@]+"${created[@]}"}; do
        aws cloudformation delete-change-set --stack-name "${c%%|*}" --change-set-name "${c#*|}" >/dev/null 2>&1 || true
      done
    }
    trap cleanup EXIT
    trap 'cleanup; exit 130' INT TERM
    if ! aws sts get-caller-identity >/dev/null 2>&1; then
      echo "infra_change_sets: no valid aws session" >&2
      exit 77
    fi
    rc=0
    seen_target=0
    while [ "$#" -gt 0 ]; do
      env="$1" stack="$2" params="$3"
      shift 3
      [ "$env" != "$target" ] || seen_target=1
      name="gier-$$-$env"
      out="$(aws cloudformation create-change-set --stack-name "$stack" --change-set-name "$name" \
        --change-set-type UPDATE --template-body "file://$template" --parameters "file://$params" \
        --capabilities CAPABILITY_IAM CAPABILITY_NAMED_IAM CAPABILITY_AUTO_EXPAND 2>&1)" || {
        echo "infra_change_sets: $env: create-change-set failed for $stack: $out" >&2
        rc=1
        continue
      }
      id="$(printf '%s' "$out" | python3 -c 'import json,sys; print(json.load(sys.stdin)["Id"])')" || id="$name"
      created+=("$stack|$id")
      # The waiter fails on an empty change set too; describe tells them apart.
      aws cloudformation wait change-set-create-complete --stack-name "$stack" --change-set-name "$id" >/dev/null 2>&1 || true
      desc="$(aws cloudformation describe-change-set --stack-name "$stack" --change-set-name "$id" 2>&1)" || {
        echo "infra_change_sets: $env: describe-change-set failed for $stack: $desc" >&2
        rc=1
        continue
      }
      res="$(printf '%s' "$desc" | python3 -c '
import json, sys
d = json.load(sys.stdin)
ch = [c.get("ResourceChange") or {} for c in d.get("Changes") or []]
for c in ch:
    print("%s %s (%s)" % (c.get("Action", "?"), c.get("LogicalResourceId", "?"), c.get("ResourceType", "?")))
if not ch:
    r = d.get("StatusReason") or ""
    if d.get("Status") == "FAILED" and "contain changes" not in r and "No updates" not in r:
        print("!failed " + (r or "change set failed"))
')"
      case "$res" in
        '!failed '*)
          echo "infra_change_sets: $env: change set for $stack failed: ${res#!failed }" >&2
          rc=1 ;;
        '')
          if [ "$env" = "$target" ]; then
            echo "infra_change_sets: $env: expected a change on the target environment, got an empty change set" >&2
            rc=1
          fi ;;
        *)
          if [ "$env" != "$target" ]; then
            while IFS= read -r line; do
              echo "infra_change_sets: $env: unexpected change on non-target environment: $line" >&2
            done <<<"$res"
            rc=1
          fi ;;
      esac
    done
    if [ "$seen_target" -eq 0 ]; then
      echo "infra_change_sets: target environment $target is not among the environments" >&2
      rc=1
    fi
    exit "$rc"
  )
}

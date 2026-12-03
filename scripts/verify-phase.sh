#!/usr/bin/env bash
# Runs every objective Phase Gate check (Appendix C, rule P8) and writes
# evidence to reviews/phase-N/verify-<timestamp>.log.
# Usage: scripts/verify-phase.sh <phase-number>
set -uo pipefail

cd "$(dirname "$0")/.."

phase="${1:-unknown}"
outdir="reviews/phase-${phase}"
mkdir -p "$outdir"
log="${outdir}/verify-$(date -u +%Y%m%dT%H%M%SZ).log"

# Preserve the real exit status of each command; never pipe a check into tail.
run() {
  local name="$1"
  shift
  echo "===== ${name}: $* =====" | tee -a "$log"
  if "$@" >>"$log" 2>&1; then
    echo "PASS ${name}" | tee -a "$log"
    return 0
  fi
  echo "FAIL ${name}" | tee -a "$log"
  return 1
}

failures=0

run "format" npm run format:check || failures=$((failures + 1))
run "lint" npm run lint || failures=$((failures + 1))
run "typecheck" npm run typecheck || failures=$((failures + 1))
run "test" npm run test || failures=$((failures + 1))
run "build" npm run build || failures=$((failures + 1))
run "secret-scan" bash scripts/secret-scan.sh || failures=$((failures + 1))
run "scope-check" bash scripts/scope-check.sh || failures=$((failures + 1))

echo "----------------------------------------" | tee -a "$log"
if [ "$failures" -gt 0 ]; then
  echo "PHASE ${phase} GATE: FAILED (${failures} check(s))" | tee -a "$log"
  exit 1
fi

echo "PHASE ${phase} GATE: PASSED (migration checks run in CI against PostgreSQL)" | tee -a "$log"

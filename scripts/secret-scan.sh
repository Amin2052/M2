#!/usr/bin/env bash
# Dependency-free secret scan for tracked files.
# Fails on obvious credential material. Not a replacement for gitleaks or
# GitHub push protection; it is the baseline that must always pass.
set -euo pipefail

cd "$(dirname "$0")/.."

patterns=(
  '-----BEGIN (RSA |EC |OPENSSH |PGP )?PRIVATE KEY-----'
  'AKIA[0-9A-Z]{16}'
  'gh[pousr]_[A-Za-z0-9]{36,}'
  'sk_live_[A-Za-z0-9]{16,}'
  'xox[baprs]-[A-Za-z0-9-]{10,}'
)

files=$(git ls-files -- . ':(exclude).env.example' 2>/dev/null || git ls-files -- .)
status=0

for pattern in "${patterns[@]}"; do
  if matches=$(printf '%s\n' "$files" | xargs -r grep -nE -- "$pattern" 2>/dev/null); then
    echo "Potential secret matching /$pattern/:"
    echo "$matches"
    status=1
  fi
done

if [ "$status" -ne 0 ]; then
  echo "secret-scan: FAILED" >&2
  exit 1
fi

echo "secret-scan: PASSED"

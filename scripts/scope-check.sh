#!/usr/bin/env bash
# Scope boundary check (workplan section 2.2).
# Fails if source code or the database schema introduces excluded ERP concepts.
# Documentation is excluded because it legitimately names these concepts when
# stating what is out of scope.
set -euo pipefail

cd "$(dirname "$0")/.."

forbidden='\b(supplier|procurement|purchase_order|purchase_orders|goods_receipt|warehouse|warehouses|stock_transfer|stocktake|cycle_count|landed_cost|general_ledger|journal_entry|accounts_payable)\b'

targets="apps packages"
status=0

for target in $targets; do
  [ -d "$target" ] || continue
  if matches=$(grep -rInE --include='*.ts' --include='*.tsx' --include='*.prisma' --include='*.sql' \
      --exclude-dir=node_modules --exclude-dir=dist --exclude-dir=.next --exclude-dir=generated \
      -- "$forbidden" "$target" 2>/dev/null); then
    echo "Out-of-scope concept found:"
    echo "$matches"
    status=1
  fi
done

if [ "$status" -ne 0 ]; then
  echo "scope-check: FAILED" >&2
  exit 1
fi

echo "scope-check: PASSED"

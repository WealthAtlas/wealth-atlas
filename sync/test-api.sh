#!/bin/bash
# Smoke test of a deployed sync API. Usage: ./test-api.sh <API_ENDPOINT>
# Leaves one small test dataset behind: the API has no delete route.
set -e

API=${1:?usage: ./test-api.sh <API_ENDPOINT>}
failed=0

# check <label> <expected status> <method> <path> [body]
check() {
  local out code
  out=$(curl -s -w '\n%{http_code}' -X "$3" -H "Content-Type: application/json" ${5:+-d "$5"} "$API$4")
  code=$(echo "$out" | tail -1)
  BODY=$(echo "$out" | sed '$d')
  if [ "$code" = "$2" ]; then echo "✅ $1 ($code)"; else echo "❌ $1: expected $2, got $code: $BODY"; failed=1; fi
}

check "create" 201 POST /data '{"payload": "first", "meta": null}'
KEY_ID=$(echo "$BODY" | grep -o '"keyId":"[^"]*"' | cut -d'"' -f4)
check "read" 200 GET "/data/$KEY_ID"
check "version" 200 GET "/data/$KEY_ID/version"
check "write from the current version" 200 PUT "/data/$KEY_ID" '{"payload": "second", "expectedVersion": 1}'
check "write from a stale version is refused" 409 PUT "/data/$KEY_ID" '{"payload": "stale", "expectedVersion": 1}'
check "write without expectedVersion is refused" 400 PUT "/data/$KEY_ID" '{"payload": "blind"}'
check "the refused writes stored nothing" 200 GET "/data/$KEY_ID"
echo "$BODY" | grep -q '"payload":"second"' || { echo "❌ stored payload changed: $BODY"; failed=1; }
check "unknown key" 404 GET /data/no-such-key
check "missing payload" 400 POST /data '{}'

exit $failed

#!/bin/bash

# Deploy Wealth Atlas Sync Service
# Usage: aws-vault exec <your-personal-profile> -- ./deploy.sh [stage]
#    or: AWS_PROFILE=<your-personal-profile> ./deploy.sh [stage]

set -euo pipefail

STAGE=${1:-dev}

# Serverless would otherwise fall through the whole AWS credential chain and
# deploy into whichever account happened to be ambient. Both checks below exist
# so that landing in the wrong account is a hard failure rather than a quiet
# success that costs money in someone else's billing.

if [ -z "${AWS_PROFILE:-}" ] && [ -z "${AWS_ACCESS_KEY_ID:-}" ]; then
  echo "❌ No AWS credentials selected."
  echo "   Run: aws-vault exec <your-personal-profile> -- ./deploy.sh $STAGE"
  echo
  echo "   Configured profiles:"
  aws configure list-profiles 2>/dev/null | sed 's/^/     /'
  exit 1
fi

# The pin is optional. A credential helper makes you *name* a profile but never
# checks which account that profile lands in, and work profiles usually sit in
# the same vault as personal ones — so with a pin this is an assertion, and
# without one it's a confirmation. Either way the account gets looked at.
ACCOUNT_FILE="$(dirname "$0")/.deploy-account"
EXPECTED_ACCOUNT=""
if [ -f "$ACCOUNT_FILE" ]; then
  EXPECTED_ACCOUNT=$(grep -Eo '[0-9]{12}' "$ACCOUNT_FILE" | head -1)
fi

echo "🔎 Checking which account these credentials belong to..."
IDENTITY=$(aws sts get-caller-identity --output json 2>/dev/null) || {
  echo "❌ Could not resolve AWS credentials."
  echo "   For an SSO profile you may need: aws sso login --profile ${AWS_PROFILE:-<profile>}"
  exit 1
}

ACTUAL_ACCOUNT=$(echo "$IDENTITY" | grep -Eo '"Account": *"[0-9]+"' | grep -Eo '[0-9]{12}')
CALLER_ARN=$(echo "$IDENTITY" | grep -Eo '"Arn": *"[^"]+"' | sed 's/.*: *"//; s/"$//')

if [ -n "$EXPECTED_ACCOUNT" ]; then
  if [ "$ACTUAL_ACCOUNT" != "$EXPECTED_ACCOUNT" ]; then
    echo
    echo "❌ Wrong AWS account — refusing to deploy."
    echo "   expected: $EXPECTED_ACCOUNT"
    echo "   actual:   $ACTUAL_ACCOUNT"
    echo "   identity: $CALLER_ARN"
    echo "   profile:  ${AWS_PROFILE:-<from environment>}"
    exit 1
  fi
  echo "✅ Account $ACTUAL_ACCOUNT — $CALLER_ARN"
else
  if [ ! -t 0 ]; then
    echo "❌ No .deploy-account pin and no terminal to confirm on."
    echo "   Create .deploy-account (see .deploy-account.example) for unattended runs."
    exit 1
  fi
  echo
  echo "⚠️  No .deploy-account pin. About to deploy into:"
  echo "     account:  $ACTUAL_ACCOUNT"
  echo "     identity: $CALLER_ARN"
  echo "     profile:  ${AWS_PROFILE:-<from environment>}"
  echo
  # Retyping the number beats y/n: it can't be answered without reading it.
  read -r -p "   Type the account ID to continue: " CONFIRM
  if [ "$CONFIRM" != "$ACTUAL_ACCOUNT" ]; then
    echo "❌ Aborted."
    exit 1
  fi
fi
echo
echo "🚀 Deploying Wealth Atlas Sync to stage: $STAGE"
echo

# Build TypeScript
echo "📦 Building TypeScript..."
pnpm run build

# Invoke the binary directly rather than through `pnpm run deploy`: pnpm mangles
# forwarded flags (dropping them, or passing `--` through as a literal argument),
# and a lost --stage means silently deploying to whatever serverless.yml
# defaults to.
echo "☁️  Deploying to AWS..."
pnpm exec serverless deploy --stage "$STAGE"

# The spend ceiling: the API is public and unauthenticated. serverless.yml
# cannot set a stage throttle without a usage plan and API key, so it is set here.
echo "🚦 Limiting the API request rate..."
API_ID=$(aws apigateway get-rest-apis --region us-east-1 \
  --query "items[?name=='$STAGE-wealth-atlas-sync'].id" --output text)
aws apigateway update-stage --region us-east-1 --rest-api-id "$API_ID" --stage-name "$STAGE" \
  --patch-operations 'op=replace,path=/*/*/throttling/rateLimit,value=5' \
  'op=replace,path=/*/*/throttling/burstLimit,value=10' >/dev/null

echo
echo "✅ Deployment completed!"
echo

# Get the API endpoint
echo "📋 Getting deployment info..."
API_ENDPOINT=$(pnpm exec serverless info --stage "$STAGE" --verbose | grep -o 'https://[^/]*/[^/]*' | head -1)

if [ ! -z "$API_ENDPOINT" ]; then
  echo
  echo "🌐 API Endpoint: $API_ENDPOINT"
  echo
  echo "🧪 To test the API, run:"
  echo "   ./test-api.sh $API_ENDPOINT"
  echo
else
  echo "⚠️  Could not extract API endpoint. Check serverless info manually."
fi

echo "🎉 Ready to sync!"

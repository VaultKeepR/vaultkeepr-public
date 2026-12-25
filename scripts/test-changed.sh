#!/usr/bin/env bash
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
base=${1:?usage: test-changed.sh <base SHA>}
git rev-parse --verify -q "$base^{commit}" >/dev/null
export VK_TOOLCHAIN=$(node -v)
changed() { [ -n "$(git diff --name-only "$base" -- "$@"; git ls-files -o --exclude-standard -- "$@")" ]; }
filters=(--filter="...[$base]")
# links that package.json files do not declare
if changed apps/extension/popup-src packages/{i18n,premium,smart-account}; then filters+=(--filter=@vaultkeepr/extension); fi
if changed packages/{wallet-messages,agent-cli}; then filters+=(--filter=@vaultkeepr/web); fi
if changed packages/{agent-cli,agent-http}; then filters+=(--filter=@vaultkeepr/cli); fi
if changed packages/agent-cli; then filters+=(--filter=@vaultkeepr/mcp-agent); fi
pnpm exec turbo run test "${filters[@]}" --concurrency=2

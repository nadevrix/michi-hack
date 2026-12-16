#!/bin/sh
# Starts a throwaway local chain with Michi Hack deployed and 14 funded test wallets.
# The keys are for local testing only: they're derived from public seed phrases.
set -eu
ROOT=$(cd "$(dirname "$0")/.." && pwd)
export PATH="$HOME/.gno/bin:$PATH" GNOROOT="${GNOROOT:-$HOME/.gno/src}"
KEYS="$ROOT/.local/keys"; mkdir -p "$KEYS"
ACCOUNTS=""
i=0
while [ $i -lt 14 ]; do
  if ! gnokey list -home "$KEYS" 2>/dev/null | grep -q " cat$i "; then
    printf '%s\n\n\n' "source bonus chronic canvas draft south burst lottery vacant surface solve popular case indicate oppose farm nothing bullet exhibit title speed wink action roast" |
      gnokey add "cat$i" -recover -index $i -home "$KEYS" -insecure-password-stdin -force >/dev/null 2>&1
  fi
  ADDR=$(gnokey list -home "$KEYS" | grep " cat$i " | grep -o 'g1[a-z0-9]*' | head -1)
  ACCOUNTS="$ACCOUNTS -add-account $ADDR=1000000000ugnot"
  i=$((i+1))
done
cd "$ROOT/contract/michihack"
exec gnodev local $ACCOUNTS -no-watch -empty-blocks ../michikit ../michishop .

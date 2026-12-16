#!/bin/sh
# Publishes the contract. Paths on mainnet are permanent: try testnet first.
#   scripts/deploy.sh testnet|mainnet <key name>
set -eu
export PATH="$HOME/.gno/bin:$PATH"
case "${1:-}" in
  testnet) RPC=https://rpc.onyx.testnets.gno.land:443; CHAIN=onyx-1; WEB=https://onyx.testnets.gno.land ;;
  mainnet) RPC=https://rpc.gno.land:443; CHAIN=gnoland-1; WEB=https://gno.land ;;
  *) echo "usage: $0 testnet|mainnet <key name>"; exit 1 ;;
esac
KEY="${2:?missing key name}"
ADDR=$(gnokey list | grep " $KEY " | grep -o 'g1[a-z0-9]\{38\}' | head -1)
[ -n "$ADDR" ] || { echo "key $KEY not found; create it with: gnokey add $KEY"; exit 1; }
DIR=$(mktemp -d)
for P in p/michikit/v1 r/michihack; do # the library first: the contract imports it
  NAME=$(echo "$P" | cut -d/ -f2); PKG="gno.land/${P%%/*}/$ADDR/${P#*/}"; mkdir "$DIR/$NAME"
  for f in "$(dirname "$0")/../contract/$NAME"/*.gno; do
    case "$f" in *_test.gno) ;; *) sed "s#gno.land/p/michihack/michikit/v1#gno.land/p/$ADDR/michikit/v1#" "$f" > "$DIR/$NAME/$(basename "$f")" ;; esac
  done
  printf 'module = "%s"\ngno = "0.9"\n' "$PKG" > "$DIR/$NAME/gnomod.toml"
  echo "Publishing $PKG on $CHAIN"
  gnokey maketx addpkg -pkgpath "$PKG" -pkgdir "$DIR/$NAME" -gas-fee 150000ugnot -gas-wanted 140000000 \
    -max-deposit 25000000ugnot -broadcast -chainid "$CHAIN" -remote "$RPC" "$KEY"
done
echo "Sent. The network reviews packages before enabling them: $WEB/r/$ADDR/michihack"

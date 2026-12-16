#!/bin/sh
# Publishes the contract. Paths on mainnet are permanent: try testnet first.
#   scripts/deploy.sh testnet|mainnet <key name> [shop]
# The shop goes on its own, once the contract it works with is live.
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
[ "${3:-}" = shop ] && LIST=r/michishop || LIST='p/michikit/v1 r/michihack'
for P in $LIST; do # the library first: the contract imports it
  NAME=$(echo "$P" | cut -d/ -f2); PKG="gno.land/${P%%/*}/$ADDR/${P#*/}"; mkdir "$DIR/$NAME"
  for f in "$(dirname "$0")/../contract/$NAME"/*.gno; do
    case "$f" in *_test.gno) ;; *) sed -e "s#gno.land/p/michihack/michikit/v1#gno.land/p/$ADDR/michikit/v1#" -e "s#r/michihack/michihack#r/$ADDR/michihack#" "$f" > "$DIR/$NAME/$(basename "$f")" ;; esac
  done
  printf 'module = "%s"\ngno = "0.9"\n' "$PKG" > "$DIR/$NAME/gnomod.toml"
  echo "Publishing $PKG on $CHAIN"
  gnokey maketx addpkg -pkgpath "$PKG" -pkgdir "$DIR/$NAME" -gas-fee 150000ugnot -gas-wanted 140000000 \
    -max-deposit 25000000ugnot -broadcast -chainid "$CHAIN" -remote "$RPC" "$KEY"
done
echo "Sent. The network reviews packages before enabling them: $WEB/r/$ADDR/michihack"

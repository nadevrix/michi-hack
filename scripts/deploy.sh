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
PKG="gno.land/r/$ADDR/michihack"
DIR=$(mktemp -d)
for f in "$(dirname "$0")"/../contract/michihack/*.gno; do
  case "$f" in *_test.gno) ;; *) cp "$f" "$DIR" ;; esac
done
printf 'module = "%s"\ngno = "0.9"\n' "$PKG" > "$DIR/gnomod.toml"
echo "Publishing $PKG on $CHAIN"
gnokey maketx addpkg -pkgpath "$PKG" -pkgdir "$DIR" -gas-fee 200000ugnot -gas-wanted 200000000 \
  -max-deposit 20000000ugnot -broadcast -chainid "$CHAIN" -remote "$RPC" "$KEY"
echo "Live at $WEB/r/$ADDR/michihack"

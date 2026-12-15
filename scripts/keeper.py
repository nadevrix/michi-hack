#!/usr/bin/env python3
"""Moves every hackathon to its next stage on time. Leave it running.

    scripts/keeper.py local|testnet|mainnet <key name>

It only calls Advance, which anyone may do, so use a key with a little GNOT and
nothing else. If it stops, anybody can press the same button on the site.
"""
import base64, getpass, json, os, subprocess, sys, time, urllib.request

NETS = {
    "local": ("http://127.0.0.1:26657", "dev"),
    "testnet": ("https://rpc.onyx.testnets.gno.land:443", "onyx-1"),
    "mainnet": ("https://rpc.gno.land:443", "gnoland-1"),
}
if len(sys.argv) != 3 or sys.argv[1] not in NETS:
    sys.exit(__doc__)
NET, KEY = sys.argv[1:]
RPC, CHAIN = NETS[NET]
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HOME = ["-home", f"{ROOT}/.local/keys"] if NET == "local" else []
BIN = os.path.expanduser("~/.gno/bin/gnokey")
PASSWORD = "" if NET == "local" else getpass.getpass(f"Password of {KEY}: ")


def address():
    out = subprocess.run([BIN, "list", *HOME], capture_output=True, text=True).stdout
    for line in out.splitlines():
        if f" {KEY} (" in line:
            return line.split("addr: ")[1].split()[0]
    sys.exit(f"key {KEY} not found")


REALM = os.environ.get("REALM") or ("gno.land/r/michihack/michihack" if NET == "local" else f"gno.land/r/{address()}/michihack")


def view(expr):
    body = json.dumps({"jsonrpc": "2.0", "id": 1, "method": "abci_query", "params": {
        "path": "vm/qeval", "data": base64.b64encode(f"{REALM}.{expr}".encode()).decode(), "height": "0", "prove": False}})
    req = urllib.request.Request(RPC, body.encode(), {"content-type": "application/json"})
    base = json.load(urllib.request.urlopen(req, timeout=20))["result"]["response"]["ResponseBase"]
    if not base.get("Data"):
        raise RuntimeError(base.get("Log", "no answer")[:200])
    return base64.b64decode(base["Data"]).decode()


def hack(i):
    out = view(f"GetHack({i})")
    return json.loads(json.loads(out[1:out.rindex(" string)")]))


def advance(h):
    gas = 60_000_000 + 2_000_000 * h["projects"]
    r = subprocess.run([BIN, "maketx", "call", "-pkgpath", REALM, "-func", "Advance", "-args", str(h["id"]),
                        "-gas-fee", f"{gas // 1000}ugnot", "-gas-wanted", str(gas), "-broadcast", "-chainid", CHAIN,
                        "-remote", RPC, *HOME, "-insecure-password-stdin", KEY],
                       input=PASSWORD + "\n", capture_output=True, text=True)
    print(time.strftime("%H:%M:%S", time.gmtime()), "UTC", h["title"], "ok" if r.returncode == 0 else (r.stderr + r.stdout)[-400:], flush=True)


over = set()
while True:
    try:
        for i in range(int(view("HackCount()").split("(")[1].split()[0])):
            if i in over:
                continue
            h = hack(i)
            if h["status"] in ("finished", "refunding"):
                over.add(i)
            elif h["now"] >= (h["buildEnds"] if h["status"] == "building" else h["roundEnd"]):
                advance(h)
    except Exception as e:  # the network comes and goes; the loop must not
        print(time.strftime("%H:%M:%S", time.gmtime()), "UTC retrying:", e, flush=True)
    time.sleep(10)

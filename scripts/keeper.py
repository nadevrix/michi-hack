#!/usr/bin/env python3
"""Moves every hackathon to its next stage on time. Leave it running.

    scripts/keeper.py local|testnet|mainnet <key name> [once]

It only calls Advance, which anyone may do, so use a key with a little GNOT and
nothing else. If it stops, anybody can press the same button on the site.

With `once` it looks at every hackathon one time and leaves, for a scheduler
such as .github/workflows/keeper.yml. KEEPER_PASSWORD gives the key's password
without a prompt, and REALM another path than the key's own.
"""
import base64, getpass, json, os, shutil, subprocess, sys, time, urllib.request

NETS = {
    "local": ("http://127.0.0.1:26657", "dev"),
    "testnet": ("https://rpc.onyx.testnets.gno.land:443", "onyx-1"),
    "mainnet": ("https://rpc.gno.land:443", "gnoland-1"),
}
if len(sys.argv) not in (3, 4) or sys.argv[1] not in NETS or sys.argv[3:] not in ([], ["once"]):
    sys.exit(__doc__)
NET, KEY, ONCE = sys.argv[1], sys.argv[2], len(sys.argv) == 4
RPC, CHAIN = NETS[NET]
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HOME = ["-home", f"{ROOT}/.local/keys"] if NET == "local" else []
BIN = shutil.which("gnokey") or os.path.expanduser("~/.gno/bin/gnokey")
PASSWORD = os.environ.get("KEEPER_PASSWORD")
if PASSWORD is None:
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
    # counting a round costs under a million gas per project, and the fee is paid on what is asked for
    gas = 30_000_000 + 1_200_000 * (h["alive"] or h["projects"])
    r = subprocess.run([BIN, "maketx", "call", "-pkgpath", REALM, "-func", "Advance", "-args", str(h["id"]),
                        "-gas-fee", f"{gas // 1000}ugnot", "-gas-wanted", str(gas), "-broadcast", "-chainid", CHAIN,
                        "-remote", RPC, *HOME, "-insecure-password-stdin", KEY],
                       input=PASSWORD + "\n", capture_output=True, text=True, timeout=90)
    if r.returncode:
        raise RuntimeError((r.stderr + r.stdout)[-400:])
    log(h["title"], "moved on")


def log(*what):
    print(time.strftime("%H:%M:%S", time.gmtime()), "UTC", *what, flush=True)


over = set()
wait = {}  # hackathon -> (when to try again, failures in a row)
while True:
    try:
        total = int(view("HackCount()").split("(")[1].split()[0])
    except Exception as e:  # the network comes and goes; the loop must not
        if ONCE:
            sys.exit(f"the network did not answer: {e}")
        log("retrying:", e)
        total = 0
    pause = 10
    for i in range(max(0, total - 120), total):  # a month brings about 40 editions; older ones are long over
        again, failures = wait.get(i, (0, 0))
        if i in over or time.time() < again:
            continue
        try:  # trouble with one hackathon must not stop the others
            h = hack(i)
            if h["status"] in ("finished", "refunding"):
                over.add(i)
            elif h["cats"]:
                due = h["buildEnds"] if h["status"] == "building" else h["roundEnd"]
                if h["now"] >= due:
                    advance(h)
                elif h["now"] >= due - 20:
                    pause = 1  # be the first: see newRng in draw.gno
            wait.pop(i, None)
        except Exception as e:
            # a failed transaction still pays its fee: wait longer each time, up to an hour
            wait[i] = (time.time() + min(3600, 20 * 2 ** failures), failures + 1)
            log("hackathon", i, "failed", failures + 1, "times:", e)
    if ONCE:
        sys.exit(1 if wait else 0)
    time.sleep(pause)

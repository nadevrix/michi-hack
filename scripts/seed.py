#!/usr/bin/env python3
"""Fills the local chain: today's, this week's and this month's hackathons, plus one being judged and one finished.

Every project here is made up and every action is a real transaction signed by
a local test wallet. Run scripts/local-chain.sh first.
"""
import base64, json, os, subprocess, sys, time, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PKG = "gno.land/r/michihack/michihack"
RPC = "http://127.0.0.1:26657"
BIN = os.path.expanduser("~/.gno/bin/gnokey")
DAY = 86400

IDEAS = [
    ("Litterbox", "A sandbox that replays any failed transaction and shows the exact line that broke."),
    ("Purrmit", "Spending limits you can read: approve a realm for one purchase, not forever."),
    ("Nine Lives", "Social recovery for wallets. Three friends can bring back your account, never spend from it."),
    ("Scratchpost", "A public wall where maintainers pin small paid tasks and pay on merge."),
    ("Hairball", "Finds the storage your realm forgot to delete and tells you how much deposit you get back."),
    ("Catnap", "Scheduled payments for rent, salaries and allowances, with one button to pause them all."),
    ("Whisker Feed", "An on-chain newsletter where readers own their subscription and can resell it."),
    ("Red Dot", "A two player reflex game where the board lives in the contract and nobody can cheat."),
    ("Tuna Split", "Shared bills for group trips. Everyone sees who paid and settles in one transfer."),
    ("Meowrse", "Encrypted notes between two addresses, readable only with both wallets."),
    ("Pawprint", "Proof that a document existed on a date, without uploading the document."),
    ("Loaf", "Savings circles where the order is fixed and late members lose their turn, not their money."),
]
# Open films by the Blender Foundation stand in for the projects' videos.
VIDEOS = ["aqz-KE-bpKQ", "eRsGyueVLvQ", "R6MlUcmOul8", "WhWc3b3KhnY", "TLkA0RELQ1g", "mN0zPOpADL4",
          "u9lj-c29dxI", "UXqq0ZvbOnk", "pKmSdY56VtY", "Y-rmzh0PI3c", "_cMxraX_5RE", "Z4C82eyhwgU"]
MARKS = [63, 47, 43, 55, 35, 62, 15, 61, 39]
FEEDBACK = [
    "Clear problem and it works on the first try. Add a demo without a wallet.",
    "I would use this today. The README doesn't say how to run the tests.",
    "Good idea, but the fees eat small payments. Try batching them.",
    "Best interface of my group. Explain what happens if the other person disappears.",
    "Solid code, hard to find the value. Open with one concrete example.",
]


def call(key, func, *args, send="", quiet=False):
    cmd = [BIN, "maketx", "call", "-pkgpath", PKG, "-func", func, "-gas-fee", "1000000ugnot", "-gas-wanted", "300000000",
           "-broadcast", "-chainid", "dev", "-remote", RPC, "-home", f"{ROOT}/.local/keys", "-insecure-password-stdin"]
    if send:
        cmd += ["-send", f"{send}ugnot"]
    for a in args:
        cmd += ["-args", str(a)]
    r = subprocess.run(cmd + [key], input="\n", capture_output=True, text=True)
    if r.returncode:
        sys.exit(f"{func}{args} failed:\n{(r.stderr + r.stdout)[-900:]}")
    if not quiet:
        gas = [l for l in r.stdout.splitlines() if l.startswith(("GAS USED", "STORAGE"))]
        print(func, args[:1], *gas)


def view(expr):
    body = json.dumps({"jsonrpc": "2.0", "id": 1, "method": "abci_query", "params": {
        "path": "vm/qeval", "data": base64.b64encode(f"{PKG}.{expr}".encode()).decode(), "height": "0", "prove": False}})
    r = json.load(urllib.request.urlopen(urllib.request.Request(RPC, body.encode(), {"content-type": "application/json"})))
    out = base64.b64decode(r["result"]["response"]["ResponseBase"]["Data"]).decode()
    return json.loads(json.loads(out[1:out.rindex(" string)")]))


def fill(h, cats, projects, first=0):
    """Wallets buy a cat each, and the first ones submit a project."""
    ids = []
    for n in range(cats):
        s = view(f"GetHack({h})")
        call(f"cat{n}", "BuyCat", h, send=s["price"] + s["deposit"], quiet=n > 0)
        ids.append(view(f"GetCats({h},{n},1)")[0]["id"])
        if n < projects:
            t, a = IDEAS[(first + n) % len(IDEAS)]
            call(f"cat{n}", "Submit", ids[n], t, a, VIDEOS[(first + n) % 12], "gnolang/gno" if n % 2 else "", quiet=n > 0)
    return h, ids


def newest():
    out = subprocess.run([BIN, "query", "vm/qeval", "-data", f"{PKG}.HackCount()", "-remote", RPC], capture_output=True, text=True).stdout
    return int(out.split("(")[1].split()[0]) - 1


def special(title, about, build, slot, cats, projects):
    call("cat0", "CreateHack", title, about, 1_000_000, 100_000, 1_000_000, int(time.time()) + build, slot)
    return fill(newest(), cats, projects)


def edition(kind, cats, projects, first):
    call("cat0", "Open", kind)
    return fill(newest(), cats, projects, first)


def wait_build(h):
    """Waits on the chain's clock, which runs a little behind this computer's."""
    while (s := view(f"GetHack({h})"))["now"] <= s["buildEnds"] + 1:
        time.sleep(1)


def notebook(judge, size):
    """Marks for every project and advice for about half of them."""
    return (",".join(str(MARKS[(judge * 2 + i) % 9]) for i in range(size)),
            "\n".join(FEEDBACK[(judge + i) % 5] if (judge + i) % 2 else "" for i in range(size)))


def judge_all(h, ids):
    """Every cat votes for as many projects as the open ballot takes: three in a group round, one in the final."""
    seats = view(f"GetHack({h})")["seats"]
    for n, c in enumerate(ids):
        a = [p["id"] for p in view(f"GetAssignment({c})")]
        if a:  # a cat whose project is in a runoff sits it out
            picks = [a[(n + i) % len(a)] for i in range(min(3, seats, len(a) - 1))]
            call(f"cat{n}", "Judge", c, ",".join(map(str, picks)), *notebook(n, len(a)), quiet=n > 0)


if __name__ == "__main__":
    h, ids = special("Nocturnal Zoomies", "A 3 a.m. hackathon for tools that make building on Gno.land less painful.", 150, 160, 6, 6)
    wait_build(h)
    call("cat0", "Advance", h)
    judge_all(h, ids)
    while (s := view(f"GetHack({h})"))["status"] == "judging":  # a tie means a runoff
        if s["now"] >= s["roundEnd"]:
            call("cat0", "Advance", h)
        time.sleep(2)
    for n in range(1, 4):
        call(f"cat{n}", "Claim", ids[n], quiet=True)

    h, ids = special("Knock It Off The Table", "Break something on purpose, then build the thing that would have caught it.", 240, 2 * DAY, 13, 12)
    wait_build(h)
    call("cat0", "Advance", h)
    for n in range(5):
        a = [p["id"] for p in view(f"GetAssignment({ids[n]})")]
        call(f"cat{n}", "Judge", ids[n], f"{a[0]},{a[2]},{a[4]}", *notebook(n, len(a)), quiet=n > 0)

    edition(0, 4, 2, 5)
    edition(1, 9, 5, 0)
    h, _ = edition(2, 7, 3, 8)
    call("cat12", "Sponsor", h, "Tuna Labs (sample)", send=150_000_000)
    print("ready")

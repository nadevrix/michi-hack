# Michi Hack

**Hackathons that fund and judge themselves, on Gno.land. Your alien cat is your ticket.**

Buying a cat (an NFT) gets you into a hackathon. Ticket money becomes the prize, participants judge each other in random groups, and the contract pays the winners. Organizers can't touch the pot or pick the winner.

## Why

Open hackathons have two problems: somebody has to fund the prize, and a few judges have to read hundreds of entries, many of them spam. Here a small ticket filters spam and builds the prize, and judging is split so nobody reviews more than a handful of projects per round, whatever the size of the event.

## How a hackathon works

1. **Open.** Three formats repeat forever on a fixed calendar. Whoever enters first opens the edition.
2. **Buy a cat.** Each cat costs a little more than the one before. The price goes to the pot. A separate deposit comes back if you judge every round.
3. **Submit a video.** One per cat, editable until entries close: a YouTube video of up to three minutes and, if you like, a GitHub repository. The ticket isn't refunded if you don't submit. Sponsors can add to the pot.
4. **Judge in groups.** Each cat gets up to nine random projects, never its own, watches them on the alien TV, ticks six boxes in a notebook for each one and ranks the best three (3, 2 and 1 points). Authors see the boxes and any advice.
5. **Cut.** The best tenth (at least ten) moves on, and the draw is repeated.
6. **Final.** Ten projects at most, seen by everyone, ranked the same way. The champion takes 70% and the other finalists share the rest.

With fewer than three projects, or a round in which nobody votes, everyone gets their money back, sponsors included.

### Calendar, always in UTC

| | Runs | Entries close | Slot per round | Vote | Runoffs |
|---|---|---|---|---|---|
| Daily | every day, 00:00 to 24:00 | 18:00 | 2 h | 1 h | 30, 15 and 15 min |
| Weekly | Monday 00:00 to Sunday 24:00 | Sunday 12:00 | 4 h | 2 h | 1 h, 30 and 30 min |
| Monthly | day 1 to the last day | 3 days before the end | 24 h | 12 h | 6, 3 and 3 h |

Each format reserves three slots: two group rounds and the final. Up to 10 projects only need the final, up to 109 one group round, and more than that two. A stage never closes early, even if everyone has voted. When entries are about to close, the next edition opens for sign-ups, so there is always one of each to join.

### Ties

- Projects clearly above the line go through and those clearly below are out. Only the ones tied on the line play a runoff, for the seats left.
- The same happens for first place in the final.
- Tied projects don't vote in their own runoff. Missing a runoff never costs the deposit.
- Each runoff has less time. If the third one ends level, or nobody votes, the order is: more first places in that vote, better last group round, earlier submission. There is always exactly one champion and never more than ten finalists.

## Design decisions

| Decision | Reason |
|---|---|
| Judges rank three of nine instead of giving scores | Strict and generous judges count the same. In [a simulation](scripts/simulate.py) with 100 projects, the best one reached the final 98% of the time, against 80% when picking two of five |
| Assignments come from a formula, not a stored list | Every project is seen equally often, next to different rivals, at no storage cost |
| A project's score is its share of the ballots that included it | Judges who don't show up never hurt a project |
| A project is a YouTube video id and a GitHub `owner/name`, never a link | No entry can send a judge to a malicious site. The contract checks every character and the site builds the address |
| A video can enter each hackathon once | Nobody fills the draw with copies of the same project |
| No two cats share fur, eyes, iris, antennae, horns and tentacles | One bit per look, 1,152 bytes in all, checked when minting. There are 9,216 |
| Prizes are claimed one by one | A wallet that can't receive coins can't block the others |
| Dates come from a calendar in the contract, not from the organizer | Everyone knows the hours in advance and nobody can move them |
| If a stage is closed late, judges still get at least half of their time | A late click can't rob anyone of their vote |
| `Advance` is public | A hackathon never depends on its organizer being awake |
| `BuyCat` and `Advance` only accept direct wallet calls | Payments can't be faked, and nobody can peek at the draw and revert it |
| Cats lock while they carry a project or judge | Votes can't be bought halfway |
| Constants for the split and a 5% ceiling for the house fee (0% today) | Nobody can change the rules while money is at stake |

## What it doesn't solve

- **Randomness** comes from the block time. Participants can't choose it, but validators could influence it.
- **One person can buy several cats.** Rising prices and random groups make that expensive and imprecise, not impossible. In the final, groups of friends can still vote together, among projects that already passed the random rounds.
- **The daily vote lasts an hour,** at night in Asia. The weekly and monthly ones are longer.
- **A contract can't wake itself up.** `scripts/keeper.py` presses `Advance` on time. If it is down, anyone can do it from the site, and a long delay shifts that vote.
- **The house can hide text and links** that are abusive. It can't change votes, winners or money, and hidden text stays in the chain's history.
- **Videos live on YouTube.** An author can delete or hide theirs, and YouTube sees who plays it. Uploading to our own storage would need a server, moderation and somebody to pay for it.
- **The contract has not been audited.**
- Ticketed contests with prizes are regulated in some countries. Check your local rules before running one with real money.

## Layout

```
contract/michihack   the realm: calendar, entry, judging, payouts, NFT, gnoweb pages, tests
contract/michikit    a stateless library: cat drawings, the fair draw, text checks, JSON quoting
web                  the site (Vite and React). It reads the chain directly; there is no server
scripts              local chain, sample data and deployment
```

Cats are drawn twice from the same on-chain traits: as an SVG by the contract, and as a photo portrait on the site. Traits are looks only and give no advantage.

## Run it

You need Go's little sibling, [Gno 1.9](https://docs.gno.land/builders/install), with its source in `~/.gno/src`, plus Node and pnpm.

```sh
cd contract/michihack && GNOROOT=~/.gno/src gno test -v .   # 25 tests

scripts/local-chain.sh            # local chain with 14 test wallets
python3 scripts/seed.py           # five sample hackathons, takes about 10 minutes
cd web && pnpm install && pnpm dev
```

To publish the contract with the Adena browser wallet, run `python3 scripts/deploy_adena.py` and open http://127.0.0.1:5300. With a `gnokey` key, use `scripts/deploy.sh`.

The site points to the local chain in development. A published build without `VITE_REALM` only shows the planets and their dates. For another network set `VITE_RPC`, `VITE_CHAIN`, `VITE_REALM` and `VITE_GNOWEB` (see `web/.env.example`).

## Credits

The idea of NFTs that fund and govern a shared treasury comes from [Nouns](https://nouns.wtf), and builder rounds voted by holders from Prop House. The code here was written from scratch for Gno. Photos are by the authors listed in [credits.html](web/public/credits.html); portraits derived from CC BY-SA photos keep that license.

The code is under the [MIT license](LICENSE). Photos keep their own licenses.

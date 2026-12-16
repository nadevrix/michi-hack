# Michi Hack

[![ci](https://github.com/nadevrix/michi-hack/actions/workflows/ci.yml/badge.svg)](https://github.com/nadevrix/michi-hack/actions/workflows/ci.yml)

**Cats are going to judge you.** Hackathons that fund and judge themselves, on Gno.land, with an alien cat as your ticket.

![The cats that are going to judge you, standing on the moon](web/public/og.jpg)

Buying a cat (an NFT) gets you into a hackathon. Ticket money becomes the prize, participants judge each other in random groups, and the contract pays the winners. Nobody, not even the house, can touch the pot or remove a rival.

| | |
|---|---|
| Site | https://michi-hack.pages.dev, in practice mode until the contract is approved: the whole flow with pretend GNOT and invented rivals, no wallet needed |
| Testnet realm | `gno.land/r/g1plfqzv45fsjy0dklunm8efmvr87afwtelg822v/michihack` on onyx-1, waiting for the [network's review](https://gpas.onyx.testnets.gno.land/?path=gno.land/r/g1plfqzv45fsjy0dklunm8efmvr87afwtelg822v/michihack) |
| Mainnet realm | not yet |

![Judging on the alien TV, with sample data: the video on the left, the judge's notebook on the right](docs/judging.jpg)

## Why

Open hackathons need somebody to fund the prize and a few judges to read hundreds of entries, many of them spam. Here a small ticket filters spam and builds the prize, and nobody reviews more than ten projects per round, whatever the size of the event.

## How it works

1. **Pick a planet.** Three formats repeat forever on a fixed calendar. Whoever lands first opens the edition.
2. **Buy a cat.** One per wallet in each hackathon, so nobody votes for their own project with a second cat. Each one costs a little more than the last, and the starting price follows the demand: 10% more after an edition with 20 cats or more, 10% less after one with fewer than 6, always between half and double. The price goes to the pot. A separate deposit comes back if you judge every round.
3. **Submit a video.** YouTube, three minutes at most, plus a GitHub repository if you like. You can change it until entries close.
4. **Judge.** Each cat gets nine random projects, never its own. It ticks six boxes for each and ranks the best three: 3, 2 and 1 points.
5. **Survive.** The best tenth goes on, at least ten. Then a new draw, until ten or fewer are left.
6. **Final.** Every cat ranks the finalists. The champion takes 70% of the pot and its NFT evolves into a legendary king, drawn again by the contract in bronze, silver or gold for daily, weekly and monthly hackathons (gold for special ones too). The other finalists share the rest.

With fewer than three projects, or a round where nobody votes, everybody gets their money back, sponsors included.

### Calendar, always in UTC

| | Runs | Entries close | Vote in each round | Runoffs |
|---|---|---|---|---|
| Daily | 00:00 to 24:00 | 18:00 | 1 h | 30, 15 and 15 min |
| Weekly | Monday to Sunday | Sunday 12:00 | 2 h | 1 h, 30 and 30 min |
| Monthly | day 1 to the last | 3 days before the end | 12 h | 6, 3 and 3 h |

Rounds start every 2, 4 and 24 hours from the moment entries close, so there is room for two group rounds and the final: up to 10 projects need only the final, up to 109 one group round, more need two. No stage closes early, even if everyone has voted. New tickets go to the next edition from one hour before entries close.

### The shop

The entry belongs to the wallet that paid for it, and the cat is a present that comes along. Its owner can wear it as a skin at any time. It can't be sold while it competes, so a sale never carries a seat or a vote. When the hackathon ends it can go to the shop, and a cat is either worn or on sale, never both. The cat stays in the owner's wallet until somebody pays the exact price, and all of it goes to the seller. Skins are looks only: no cat votes more than another.

### Hackathons of champions

The house can open one that only kings enter. The king stays with its owner and opens the door once, the ticket is free, and sponsors put the prize.

### Ties

Projects clearly above the cut go on and those clearly below are out. Only the ones tied on the line play a runoff for the seats left, without voting themselves, with less time each round. The same decides first place. If the third runoff is still level, the order is: more first places, better last group round, earlier submission. There is always exactly one champion.

## Architecture

```
contract/michihack   the realm: calendar, tickets, judging, payouts, NFT, gnoweb pages, tests
contract/michishop   the shop: players sell their cats to each other, and wear one as a skin
contract/michikit    a stateless library: cat drawings, the fair draw, text checks
web                  the site (React). It reads the chain directly; there is no server
scripts              local chain, sample data, publishing, keeper, simulation
```

A contract can't wake itself up, so `scripts/keeper.py` calls `Advance` when a stage ends. Anyone can do the same from the site.

## Run it

You need [Gno 1.9](https://docs.gno.land/builders/install) with its source in `~/.gno/src`, Node 22 and pnpm.

```sh
export GNOROOT=~/.gno/src
(cd contract/michihack && gno test -v .)

scripts/local-chain.sh            # a local chain with 14 test wallets; leave it running
python3 scripts/seed.py           # five sample hackathons, takes about 10 minutes
(cd web && pnpm install && pnpm dev)
```

To publish with the Adena wallet, run `python3 scripts/deploy_adena.py`; with a `gnokey` key, `scripts/deploy.sh`. The site takes its network from `web/.env.example`. A published build without `VITE_REALM` only shows the planets and their dates.

## Design decisions

| Decision | Reason |
|---|---|
| Judges rank three of nine instead of giving scores | Strict and generous judges count the same. In [a simulation](scripts/simulate.py) with 100 projects, the best one reached the final 98% of the time, against 80% when picking two of five |
| Assignments come from a formula, not a stored list | Every project is seen equally often, next to different rivals, at no storage cost |
| A project's score is its points per vote that included it | Judges who don't show up never hurt a project |
| Projects are a YouTube id and a GitHub `owner/name`, never a link | No entry can send a judge to a malicious site |
| No two cats look alike until all 9,216 looks exist | One bit per look, checked when minting |
| The house can cover a text, not remove a project | Removing rivals would let it choose the winner |
| Prizes are claimed one by one | A wallet that can't receive coins can't block the others |
| If a stage starts very late, the vote moves but keeps its length | An outage can't leave the decision to whoever was watching |
| The prize split is constant and the house fee can't pass 5% (0% today) | Rules don't change while money is at stake |

## What it doesn't solve

- **Randomness** comes from the block time. A transaction with several messages can undo a draw it doesn't like, one try per block, until someone else calls `Advance`. The keeper does it within seconds. Validators could influence it too.
- **One person can use several wallets.** A wallet gets one cat per hackathon, but the chain can't tell who is behind it. Rising prices and random groups make cheating expensive and imprecise, not impossible.
- **Anybody can enter somebody else's video.** Judges have to notice; nobody can be disqualified.
- **The daily vote lasts an hour,** at night in East Asia.
- **Videos live on YouTube.** Authors can delete theirs, and YouTube sees who plays them.
- **The contract has not been audited.** Ticketed contests with prizes are regulated in some countries.

## Next

- **Rarer cats** in weekly and monthly hackathons.
- **Offers** for cats that are not on sale.

## Credits

NFTs that fund a shared treasury come from [Nouns](https://nouns.wtf), and builder rounds voted by holders from Prop House. The code was written from scratch for Gno with the help of Claude, an AI assistant. Sample videos are open films by the Blender Foundation (CC BY). Photos are by the authors in [credits.html](web/public/credits.html); portraits made from CC BY-SA photos keep that license. The code is under the [MIT license](LICENSE).

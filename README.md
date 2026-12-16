# Michi Hack

[![ci](https://github.com/nadevrix/michi-hack/actions/workflows/ci.yml/badge.svg)](https://github.com/nadevrix/michi-hack/actions/workflows/ci.yml)

**Cats are going to judge you.** Hackathons that fund and judge themselves, on Gno.land, with an alien cat as your ticket.

![The cats that are going to judge you, standing on the moon](web/public/og.jpg)

A ticket gets you into a hackathon and comes with a cat, an NFT. Ticket money becomes the prize, participants judge each other, and the contract pays the winners. Nobody, not even the house, can touch the pot, pick the winner or remove a rival.

| | |
|---|---|
| Site | https://michi-hack.pages.dev. Add `?practice` to play a whole hackathon with pretend GNOT and invented rivals, no wallet needed |
| Video | [Two minutes, start to finish](https://youtu.be/fI_ylBXs0xk) |
| Mainnet | [`gno.land/r/g1plfqzv45fsjy0dklunm8efmvr87afwtelg822v/michihack`](https://gno.land/r/g1plfqzv45fsjy0dklunm8efmvr87afwtelg822v/michihack) and its shop, [`michishop`](https://gno.land/r/g1plfqzv45fsjy0dklunm8efmvr87afwtelg822v/michishop) |
| Testnet (onyx-1) | [`gno.land/r/g1plfqzv45fsjy0dklunm8efmvr87afwtelg822v/michihack`](https://onyx.testnets.gno.land/r/g1plfqzv45fsjy0dklunm8efmvr87afwtelg822v/michihack) and [`michishop`](https://onyx.testnets.gno.land/r/g1plfqzv45fsjy0dklunm8efmvr87afwtelg822v/michishop) |

![Judging on the alien TV, with sample data: the video on the left, the judge's notebook on the right](docs/judging.jpg)

## Why

Open hackathons need somebody to fund the prize and a few judges to read hundreds of entries, many of them spam. Here a small ticket filters spam and builds the prize, and nobody reviews more than ten projects per round, whatever the size of the event.

## How it works

1. **Pick a planet.** Three formats repeat forever on a fixed calendar. Whoever lands first opens the edition.
2. **Get a ticket.** One per wallet in each hackathon. Its price goes to the pot, and each ticket costs a little more than the last. A separate deposit comes back if you judge every round. The ticket comes with a cat no other cat looks like.
3. **Submit a video.** YouTube, three minutes at most, plus a GitHub repository if you like. You can change it until entries close.
4. **Judge.** With more than ten projects, each cat gets nine at random, never its own, ticks six boxes for each and votes for the three that should go on. The best tenth goes on, at least ten.
5. **Final.** With ten projects or fewer, every cat sees all of them and has one vote: the champion.
6. **Get paid.** The champion takes 70% of the pot. The other finalists share the rest, less the house share: 0% today, and never more than 5%. The champion's cat becomes a legendary king: bronze, silver or gold for a daily, weekly or monthly hackathon.

With fewer than three projects, or a round where nobody votes at all, everybody gets the ticket and the deposit back, sponsors included.

### Calendar, always in UTC

| | Runs | Entries close | Vote in each round | Runoffs |
|---|---|---|---|---|
| Daily | 00:00 to 24:00 | 12:00 | 2 h | 1 h, 30 and 30 min |
| Weekly | Monday to Sunday | Friday 00:00 | 12 h | 6, 3 and 3 h |
| Monthly | day 1 to the last | 6 days before the end | 24 h | 12, 6 and 6 h |

Each format keeps three slots for judging, of 4, 24 and 48 hours: room for two group rounds and the final, which is what 500 projects need. Up to 10 projects need only the final, and up to 109 one group round. The first half of a slot is the vote and the rest is for runoffs. No stage closes early, even if everyone has voted. A vote of twelve hours or more reaches everybody while they are awake; the daily one is the fast format, and says so.

From one hour before entries close, tickets are for the next edition, so nobody pays for a hackathon with minutes left. That also means every edition can be entered for a full day, week or month.

### Ties

Projects clearly above the cut go on and those clearly below are out. Only the ones level on the line play a runoff for the seats left, with less time each round, and their own cats sit it out. The same decides first place. A judge always votes for as many projects as there are seats to fill, three at most. If the third runoff is still level, or nobody is left to vote, the better result in the last group round decides, and then whose final version came in first: changing a project gives up its turn. No draw ever picks a winner. There is always exactly one champion, and losing a runoff for first place doesn't lose a finalist's share.

Missing a round costs the deposit, which joins the prize. Runoffs come without notice, so missing one costs nothing.

### Prices

The first ticket of a daily, weekly or monthly edition costs 1, 2 or 5 GNOT, with a deposit of the same size, and each ticket costs 0.1 or 0.2 GNOT more than the one before. The starting price follows the demand: 10% more after an edition with 20 cats or more, 10% less after one with fewer than 6, always between half and double what the house set. The house can change these numbers for editions that haven't opened yet, never for an open one.

Gno.land also charges whoever stores data: about 1.1 GNOT for a ticket (1.5 for the one that opens an edition), 0.5 for a project and 0.3 for a vote, at today's 100 ugnot per byte. That goes to the network, not to the pot or the house, and the site shows it before anybody signs.

### The cats

The contract keeps each cat as a number and draws it as an SVG, so the picture needs nothing outside the chain. No two cats look alike until all 9,216 looks exist, and each one carries the sky of the planet where it was minted. The site stacks photo layers for the same traits, and [a script](scripts/portraits.py) does the same ahead of time for every cat that can exist: 36,864 portraits, kept in [their own repository](https://github.com/nadevrix/michi-art). The house points `TokenURI` there with `SetArt`, so wallets and gnoweb show the photo; `Drawing` always returns the one on chain.

The entry belongs to the wallet that paid for it, and the cat is a present that comes along. It can't move while its hackathon runs, so a sale never carries a seat or a vote, and its money has to be claimed first.

### The shop

A second realm where players sell cats to each other and wear one as a skin. The cat stays in its owner's wallet until somebody pays the exact price, and all of it goes to the seller: the shop never holds cats or coins. An offer dies if the cat changes in any way, moves, or 30 days pass. Skins are looks only.

### Hackathons of champions

The house can open one that only kings enter. The king stays with its owner and opens the door once, the ticket is free, and sponsors put the prize.

## Architecture

```
contract/michihack   the realm: calendar, tickets, judging, payouts, NFT, gnoweb pages, tests
contract/michishop   the shop: players sell their cats to each other, and wear one as a skin
contract/michikit    a stateless library: cat drawings, the fair draw, text checks
web                  the site (React). It reads the chain directly; there is no server
scripts              local chain, sample data, publishing, keeper, portraits, simulation
```

A contract can't wake itself up, so somebody has to call `Advance` when a stage ends. `scripts/keeper.py` does it, and anyone can do the same from the site.

## Run it

You need [Gno 1.9](https://docs.gno.land/builders/install) with its source in `~/.gno/src`, Node 22 and pnpm.

```sh
export GNOROOT=~/.gno/src
(cd contract/michihack && gno test -v .)
(cd contract/michishop && gno test -v .)

scripts/local-chain.sh            # a local chain with 14 test wallets; leave it running
python3 scripts/seed.py           # sample hackathons, takes about 10 minutes
(cd web && pnpm install && pnpm dev)
```

To publish with the Adena wallet, run `python3 scripts/deploy_adena.py`; with a `gnokey` key, `scripts/deploy.sh`. The site reads its network from `web/.env.production`, which is mainnet as published. For another network, set the variables of `web/.env.example` in the environment when you build. A build without `VITE_REALM` is the practice mode alone.

## Design decisions

| Decision | Reason |
|---|---|
| Judges vote for three of nine, without order or scores | Strict and generous judges count the same, and a vote is a click. In [a simulation](scripts/simulate.py) with 100 projects and noisy judges, the best one reaches the final 94% of the time. Ranking the three would add two points, and a rule to explain |
| Assignments come from a formula, not a stored list | Every project is seen equally often, next to different rivals, at no storage cost |
| A project's score is the share of the judges who saw it that voted for it | Judges who don't show up never hurt a project |
| The last tie-break is the final version that came in first, never a draw | Skill decides every prize, counting the votes again can't change the result, and an early placeholder is worth nothing because every change gives up its turn |
| Projects are a YouTube id and a GitHub `owner/name`, never a link | No entry can send a judge to a malicious site |
| The house can cover a text, not remove a project | Removing rivals would let it choose the winner |
| Prizes are claimed one by one | A wallet that can't receive coins can't block the others |
| If a stage starts very late, the vote moves but keeps its length | An outage can't leave the decision to whoever was watching |
| The prize split is constant and the house share can't pass 5% (it starts at 0%) | Rules don't change while money is at stake |
| Only a wallet calling directly can pay, vote or move a stage on | Another realm could show coins it kept, rent out votes, or undo a draw it doesn't like |

## How it was checked

- 44 tests for the realm and 7 for the shop run on every push. They force ties at every stage and count coins: in each one, the contract ends with exactly what it had before the hackathon.
- Three hackathons of 30, 120 and 250 projects were played on a local chain with one wallet per player. Counting a round costs under a million gas per project, so the 500 a hackathon accepts fit many times in a block.
- The same code was published on the test network with a throwaway wallet before the official one, to see it enabled and to buy, submit and be refused there. Then a ticket was bought on the official testnet realm from the site, signed with Adena.
- Two testers played the practice mode from start to finish, on a desktop and on a phone, and a third did the same with real transactions on a local chain: every amount the site showed matched the chain.
- Three independent reviews by AI agents looked for ways to take or trap coins and replayed several hundred hackathons, from 3 to 500 projects, against a second implementation of the rules. What they found is fixed. This is not a professional audit.

One thing worth knowing if you publish on Gno.land today: both networks hold a new package until an automatic approver enables it, and it sends some code to a manual queue without saying why. For us it was a helper that wrote through a pointer parameter (`*first = false`), in a read-only function. Building the same JSON with `strings.Join` got the realm enabled in 40 seconds. We found it by publishing copies with one function emptied at a time.

## What it doesn't solve

- **One person can use several wallets.** A wallet gets one cat per hackathon, but the chain can't tell who is behind it. In a small hackathon, as many wallets as honest players are enough to tie for first place, and then to win by having sent first. Rising prices, the deposit and random groups make it expensive, not impossible.
- **Randomness** is only used to deal projects to judges, and it comes from the block time. A transaction with several messages can undo a deal it doesn't like, one try per block, until someone else calls `Advance`. The keeper does it on a schedule. Validators could influence it too. No prize depends on a draw.
- **Anybody can enter somebody else's video.** Judges have to notice; nobody can be disqualified.
- **The daily vote lasts two hours,** from noon UTC.
- **Videos live on YouTube,** and portraits on a web host. Authors can delete a video, and YouTube sees who plays it. The drawing of each cat is the part that lives on the chain.
- **The contract has not been audited by professionals,** and it can't be changed. Ticketed contests with prizes are regulated in some countries.

## Next

- **Rarer cats** in weekly and monthly hackathons.
- **Offers** for cats that are not on sale.

## Credits

NFTs that fund a shared treasury come from [Nouns](https://nouns.wtf), and builder rounds voted by holders from Prop House. The code was written from scratch for Gno with the help of Claude, an AI assistant. Sample videos are open films by the Blender Foundation (CC BY). Photos are by the authors in [credits.html](web/public/credits.html); portraits made from CC BY-SA photos keep that license. The code is under the [MIT license](LICENSE).

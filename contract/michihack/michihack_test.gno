package michihack

import (
	"chain"
	"chain/banker"
	"strconv"
	"strings"
	"testing"
	"time"

	kit "gno.land/p/michihack/michikit/v1"
	"gno.land/p/nt/testutils/v0"
	"gno.land/p/nt/uassert/v0"
)

const gnotUnit = int64(1_000_000)

var house = testutils.TestAddress("house")

func user(n int) address { return testutils.TestAddress("u" + strconv.Itoa(n)) }

func balance(a address) int64 { return banker.NewReadonlyBanker().GetCoin(a, denom) }

func vault() address { return chain.PackageAddress(selfPath) }

// pay mimics what the chain does with -send: credit the realm, then call it.
func pay(amount int64) {
	coins := chain.Coins{chain.NewCoin(denom, amount)}
	testing.IssueCoins(vault(), coins)
	testing.SetOriginSend(coins)
}

func open(cur realm) int {
	admin = house
	testing.SetRealm(testing.NewUserRealm(house))
	return CreateHack(cross(cur), "Test hack", "A hackathon for the tests", gnotUnit, gnotUnit/10, gnotUnit, time.Now().Unix()+600, 600)
}

func buy(cur realm, h, n int) int {
	testing.SetRealm(testing.NewUserRealm(user(n)))
	pay(mustHack(h).priceNow() + gnotUnit)
	id := BuyCat(cross(cur), h)
	testing.SetOriginSend(chain.Coins{})
	return id
}

func enter(cur realm, c, n int) int {
	testing.SetRealm(testing.NewUserRealm(user(n)))
	return Submit(cross(cur), c, "Project "+strconv.Itoa(n), "Something useful for everyone", video(n), "someone/project"+strconv.Itoa(n))
}

// fill creates a hackathon with n cats that all submit.
func fill(cur realm, n int) (int, []int) {
	h := open(cur)
	ids := make([]int, n)
	for i := range ids {
		ids[i] = buy(cur, h, i)
		enter(cur, ids[i], i)
	}
	return h, ids
}

// wait lets the chain's clock, five seconds per block, reach a time.
func wait(until int64) {
	if left := until - time.Now().Unix(); left > 0 {
		testing.SkipHeights((left + 4) / 5)
	}
}

// next waits for the closing hour, moves the hackathon on and waits again for
// the vote to open.
func next(cur realm, h int) {
	x := mustHack(h)
	if x.status == building {
		wait(x.buildEnds)
	} else {
		wait(x.roundEnd)
	}
	testing.SetRealm(testing.NewUserRealm(user(0)))
	testing.SetOriginSend(chain.Coins{})
	Advance(cross(cur), h)
	if x.status == judging {
		wait(x.roundStart)
	}
}

// endRound closes the round and whatever runoffs it needs, without extra votes.
func endRound(cur realm, h int) {
	x := mustHack(h)
	for round := x.round; x.status == judging && x.round == round; {
		next(cur, h)
	}
}

// video is a made up YouTube id.
func video(n int) string { return ("video" + strconv.Itoa(n) + "______")[:11] }

// marksFor ticks three boxes for each project.
func marksFor(n int) string { return strings.TrimSuffix(strings.Repeat("7,", n), ",") }

func notesFor(n int) string {
	return strings.TrimSuffix(strings.Repeat("Solid idea, needs a demo\n", n), "\n")
}

// vote picks whichever assigned projects have the lowest ids.
func vote(cur realm, c, n int) {
	ct := mustCat(c)
	h := mustHack(ct.hackID)
	a := h.assignment(ct)
	testing.SetRealm(testing.NewUserRealm(user(n)))
	marks, notes := "", ""
	if h.tie == 0 {
		marks, notes = marksFor(len(a)), notesFor(len(a))
	}
	Judge(cross(cur), c, best(a), marks, notes)
}

// best writes the lowest ids of a list as a ballot, best first.
func best(a []int) string {
	left := append([]int{}, a...)
	out := []string{}
	for len(out) < picksPerBallot && len(left) > 0 {
		x := lowest(left, -1)
		out = append(out, strconv.Itoa(x))
		rest := []int{}
		for _, v := range left {
			if v != x {
				rest = append(rest, v)
			}
		}
		left = rest
	}
	return strings.Join(out, ",")
}

func lowest(a []int, except int) int {
	best := -1
	for _, v := range a {
		if v != except && (best < 0 || v < best) {
			best = v
		}
	}
	return best
}

func TestFullHackathon(cur realm, t *testing.T) {
	before := balance(vault())
	const n = 30
	h, ids := fill(cur, n)

	testing.SetRealm(testing.NewUserRealm(house))
	pay(50 * gnotUnit)
	Sponsor(cross(cur), h, "Cat Food Inc")
	testing.SetOriginSend(chain.Coins{})

	// 30 cats at 1, 1.1, 1.2... plus the sponsor
	uassert.Equal(t, int64(30*gnotUnit+435*gnotUnit/10+50*gnotUnit), mustHack(h).pot)

	next(cur, h)
	uassert.Equal(t, "judging", mustHack(h).status.String())
	uassert.False(t, mustHack(h).final)
	for i, c := range ids {
		if i != 7 { // one judge never shows up
			vote(cur, c, i)
		}
	}
	endRound(cur, h)
	uassert.True(t, mustHack(h).final)
	uassert.Equal(t, finalists, aliveCount(mustHack(h).finalists))

	for i, c := range ids {
		if i != 7 {
			vote(cur, c, i)
		}
	}
	endRound(cur, h)
	x := mustHack(h)
	uassert.Equal(t, "finished", x.status.String())

	var prizes, champion int64
	for _, c := range ids {
		prizes += mustCat(c).prize
		if mustCat(c).crown > 0 {
			champion = mustCat(c).prize
		}
	}
	total := x.pot + x.deposit // the absent judge's deposit joins the prize
	uassert.Equal(t, total, prizes)
	uassert.True(t, champion >= total*70/100, "champion gets at least 70%")

	for i, c := range ids {
		if mustCat(c).due(x) == 0 {
			uassert.Equal(t, 7, i, "only the absent judge may leave empty handed")
			continue
		}
		had := balance(user(i))
		got := Claim(cross(cur), c)
		uassert.Equal(t, had+got, balance(user(i)))
		uassert.AbortsWithMessage(t, cur, "nothing to claim", func() { Claim(cross(cur), c) })
	}
	uassert.Equal(t, before, balance(vault()), "every coin that came in went out")
}

func TestDrawIsFair(cur realm, t *testing.T) {
	for _, n := range []int{11, 12, 25, 60, 97, 100} {
		d := kit.NewDraw(n, newRng("test"+strconv.Itoa(n)).next)
		seen := make([]int, n)
		for seat := 0; seat < n; seat++ {
			mine := map[int]bool{}
			for _, p := range d.Positions(seat) {
				mine[p] = true
				seen[p]++
			}
			uassert.Equal(t, kit.Seats, len(mine), "a judge got a repeated project")
		}
		for _, s := range seen {
			uassert.Equal(t, kit.Seats, s, "every project must be seen equally")
		}
	}
}

func TestNobodyJudgesTheirOwnProject(cur realm, t *testing.T) {
	h, ids := fill(cur, 12)
	next(cur, h)
	for _, c := range ids {
		uassert.False(t, contains(mustHack(h).assignment(mustCat(c)), mustCat(c).project))
	}
	c := mustCat(ids[0])
	other := lowest(mustHack(h).assignment(c), -1)
	testing.SetRealm(testing.NewUserRealm(user(0)))
	uassert.AbortsWithMessage(t, cur, "you can only choose projects assigned to you", func() {
		Judge(cross(cur), c.id, strconv.Itoa(c.project)+","+strconv.Itoa(other)+",1", marksFor(9), "")
	})
	uassert.AbortsWithMessage(t, cur, "choose different projects", func() {
		Judge(cross(cur), c.id, strconv.Itoa(other)+","+strconv.Itoa(other)+","+strconv.Itoa(other), marksFor(9), "")
	})
	uassert.AbortsWithMessage(t, cur, "this cat belongs to someone else", func() {
		Judge(cross(cur), ids[1], "0,1,2", marksFor(9), "")
	})
	vote(cur, c.id, 0)
	uassert.AbortsWithMessage(t, cur, "this cat already voted in this round", func() {
		Judge(cross(cur), c.id, "0,1,2", marksFor(9), "")
	})
}

func TestAbsentJudgesDontHurtProjects(cur realm, t *testing.T) {
	// 6 points from the 3 judges who showed up beat 6 from 5
	uassert.True(t, rate(6, 3) > rate(6, 5))
	// but one lucky vote doesn't beat a project many judges liked
	uassert.True(t, rate(3, 1) < rate(15, 5))
	uassert.True(t, rate(0, 5) < rate(0, 0))
}

func TestRankingIsNeverInDoubt(cur realm, t *testing.T) {
	a := &project{id: 4, score: 6, first: 2, prior: 10}
	for _, b := range []*project{
		{id: 1, score: 5, first: 5, prior: 99}, // the score comes first
		{id: 1, score: 6, first: 1, prior: 99}, // then first places
		{id: 1, score: 6, first: 2, prior: 9},  // then the last group round
		{id: 5, score: 6, first: 2, prior: 10}, // then whoever submitted first
	} {
		uassert.True(t, ranking{a, b}.Less(0, 1))
		uassert.False(t, ranking{a, b}.Less(1, 0))
	}
}

// cast sends the exact ballot of one user.
func cast(cur realm, ids []int, n int, picks string) {
	testing.SetRealm(testing.NewUserRealm(user(n)))
	marks := ""
	if h := mustHack(mustCat(ids[n]).hackID); h.tie == 0 {
		marks = marksFor(len(h.assignment(mustCat(ids[n]))))
	}
	Judge(cross(cur), ids[n], picks, marks, "")
}

// Four projects plus two cats that only judge. The final ends level between
// projects 1 and 2, and the runoff is theirs alone.
func TestFinalRunoff(cur realm, t *testing.T) {
	h, ids := fill(cur, 4)
	ids = append(ids, buy(cur, h, 4), buy(cur, h, 5))
	next(cur, h)
	cast(cur, ids, 0, "1,2,3")
	cast(cur, ids, 3, "2,1,0")
	cast(cur, ids, 4, "1,2,3")
	cast(cur, ids, 5, "2,1,0")
	x := mustHack(h)
	next(cur, h)
	uassert.Equal(t, 1, x.tie)
	uassert.Equal(t, 2, aliveCount(x.alive))
	uassert.Equal(t, "judging", x.status.String())
	uassert.Equal(t, "[]", GetAssignment(ids[1]))
	uassert.AbortsWithMessage(t, cur, "tied projects don't vote in their own runoff", func() { cast(cur, ids, 1, "2") })
	uassert.AbortsWithMessage(t, cur, "choose exactly 2", func() { cast(cur, ids, 0, "2") })
	testing.SetRealm(testing.NewUserRealm(user(0)))
	uassert.AbortsWithMessage(t, cur, "runoffs don't take feedback", func() { Judge(cross(cur), ids[0], "2,1", "", "Some words\nMore words") })

	cast(cur, ids, 0, "2,1")
	cast(cur, ids, 3, "1,2")
	next(cur, h) // level again
	uassert.Equal(t, 2, x.tie)
	cast(cur, ids, 0, "2,1")
	next(cur, h)
	uassert.Equal(t, "finished", x.status.String())
	uassert.Equal(t, 2, x.champion)
	uassert.Equal(t, 4, aliveCount(x.finalists), "losing a runoff doesn't lose the finalist's share")
	uassert.Equal(t, 4, x.complete, "runoffs don't touch deposits")
	for _, c := range ids {
		if mustCat(c).due(x) > 0 {
			Claim(cross(cur), c)
		}
	}
}

func TestRunoffsEnd(cur realm, t *testing.T) {
	h, ids := fill(cur, 4)
	ids = append(ids, buy(cur, h, 4), buy(cur, h, 5))
	next(cur, h)
	x := mustHack(h)
	for tie := 0; tie <= maxRunoffs; tie++ {
		uassert.Equal(t, tie, x.tie)
		for i, picks := range []string{"2,1", "1,2"} {
			if tie == 0 {
				picks += ",3"
			}
			testing.SetRealm(testing.NewUserRealm(user(4 + i)))
			marks := ""
			if tie == 0 {
				marks = marksFor(4)
			}
			Judge(cross(cur), ids[4+i], picks, marks, "")
		}
		next(cur, h)
	}
	uassert.Equal(t, "finished", x.status.String())
	uassert.Equal(t, 1, x.champion, "still level: the one submitted first")

	// everybody is tied, so there is nobody left to vote in a runoff
	h, ids = fill(cur, 3)
	next(cur, h)
	for i, picks := range []string{"1,2", "2,0", "0,1"} {
		testing.SetRealm(testing.NewUserRealm(user(i)))
		Judge(cross(cur), ids[i], picks, marksFor(2), "")
	}
	next(cur, h)
	uassert.Equal(t, 0, mustHack(h).champion)
}

// Only one vote in the whole round: 12 projects, nine seen, three with points.
func TestCutRunoff(cur realm, t *testing.T) {
	h, ids := fill(cur, 12)
	ids = append(ids, buy(cur, h, 12))
	next(cur, h)
	x := mustHack(h)
	vote(cur, ids[12], 12)
	next(cur, h)
	uassert.Equal(t, 1, x.tie)
	uassert.Equal(t, 1, x.round)
	uassert.Equal(t, finalists, aliveCount(x.safe)+x.seats, "safe ones and open seats add up")
	uassert.True(t, aliveCount(x.alive) > x.seats)
	tied := aliveCount(x.alive)
	seats := x.seats
	vote(cur, ids[12], 12)
	endRound(cur, h)
	uassert.True(t, x.final)
	uassert.Equal(t, 2, x.round)
	uassert.Equal(t, finalists, aliveCount(x.finalists), "exactly ten finalists, always")
	out := 0
	for i := 0; i < 12; i++ {
		if x.project(i).out == 1 {
			out++
		}
	}
	uassert.Equal(t, 2, out)
	uassert.True(t, tied-seats <= 2)
}

func TestHoursAreFixed(cur realm, t *testing.T) {
	now := time.Now().Unix()
	x := &hack{buildEnds: now + 1000, slot: 800, cats: newTree()}
	ids := []int{0, 1, 2}
	hours := func(from, to int64) {
		uassert.Equal(t, from, x.roundStart-x.buildEnds)
		uassert.Equal(t, to, x.roundEnd-x.buildEnds)
	}
	x.startRound(ids)
	hours(0, 400) // half of the slot
	x.startRunoff(ids)
	hours(400, 600) // then a quarter
	x.startRunoff(ids)
	hours(600, 700) // an eighth
	x.startRunoff(ids)
	hours(700, 800) // and another one
	x.startRound(ids)
	hours(800, 1200)

	x = &hack{buildEnds: now - 90, slot: 800, cats: newTree()}
	x.startRound(ids)
	uassert.Equal(t, now, x.roundStart, "a small delay comes out of the vote")
	uassert.Equal(t, now+310, x.roundEnd)

	x = &hack{buildEnds: now - 5*day, slot: 800, cats: newTree()}
	x.startRound(ids)
	uassert.Equal(t, now+400, x.roundStart, "after an outage there is as much notice as voting")
	uassert.Equal(t, now+800, x.roundEnd, "and the vote is complete")
	x.startRunoff(ids)
	uassert.Equal(t, now+800, x.roundStart, "the rest follows as usual")
	uassert.Equal(t, now+1000, x.roundEnd)
	x.startRound(ids)
	uassert.Equal(t, now+1200, x.roundStart)
}

func TestCalendar(cur realm, t *testing.T) {
	at := func(y, m, d, h int) int64 { return time.Date(y, time.Month(m), d, h, 0, 0, 0, time.UTC).Unix() }
	for _, x := range []struct {
		kind                         int
		now, starts, buildEnds, ends int64
	}{
		{daily, at(2026, 12, 15, 0), at(2026, 12, 15, 0), at(2026, 12, 15, 18), at(2026, 12, 16, 0)},
		{daily, at(2026, 12, 15, 17), at(2026, 12, 15, 0), at(2026, 12, 15, 18), at(2026, 12, 16, 0)},
		{daily, at(2026, 12, 15, 17) + 1, at(2026, 12, 16, 0), at(2026, 12, 16, 18), at(2026, 12, 17, 0)},
		{weekly, at(2026, 12, 15, 22), at(2026, 12, 14, 0), at(2026, 12, 20, 12), at(2026, 12, 21, 0)},
		{weekly, at(2026, 12, 20, 23), at(2026, 12, 21, 0), at(2026, 12, 27, 12), at(2026, 12, 28, 0)},
		{weekly, at(2026, 12, 21, 0), at(2026, 12, 21, 0), at(2026, 12, 27, 12), at(2026, 12, 28, 0)},
		{monthly, at(2026, 12, 15, 22), at(2026, 12, 1, 0), at(2026, 12, 29, 0), at(2027, 1, 1, 0)},
		{monthly, at(2026, 12, 30, 0), at(2027, 1, 1, 0), at(2027, 1, 29, 0), at(2027, 2, 1, 0)},
		{monthly, at(2028, 2, 10, 5), at(2028, 2, 1, 0), at(2028, 2, 27, 0), at(2028, 3, 1, 0)},
	} {
		a, b, c := upcoming(x.kind, x.now)
		uassert.Equal(t, x.starts, a)
		uassert.Equal(t, x.buildEnds, b)
		uassert.Equal(t, x.ends, c)
	}
}

func TestEditions(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(user(1)))
	pay(5 * gnotUnit)
	starts, _, _ := upcoming(weekly, time.Now().Unix())
	uassert.AbortsContains(t, cur, "that edition is closed", func() { Enter(cross(cur), weekly, starts-7*day) })
	c := mustCat(Enter(cross(cur), weekly, starts)) // the first one opens it
	testing.SetOriginSend(chain.Coins{})
	x := mustHack(c.hackID)
	uassert.Equal(t, "Weekly #1", x.title)
	uassert.Equal(t, 2*gnotUnit, x.pot)
	uassert.AbortsWithMessage(t, cur, "this edition is already open", func() { Open(cross(cur), weekly) })
	testing.SetRealm(testing.NewUserRealm(user(2)))
	pay(5 * gnotUnit)
	uassert.Equal(t, x.id, mustCat(Enter(cross(cur), weekly, starts)).hackID)
	testing.SetOriginSend(chain.Coins{})
	uassert.AbortsWithMessage(t, cur, "the formats are 0 daily, 1 weekly and 2 monthly", func() { Open(cross(cur), 3) })
	uassert.AbortsWithMessage(t, cur, "only the house can do this", func() {
		CreateHack(cross(cur), "Their hack", "Opened by somebody else", 0, 0, gnotUnit, time.Now().Unix()+600, 600)
	})
	uassert.AbortsWithMessage(t, cur, "only the house can do this", func() { SetTerms(cross(cur), weekly, "Another theme", 0, 0, gnotUnit) })

	admin = house
	testing.SetRealm(testing.NewUserRealm(house))
	SetTerms(cross(cur), weekly, "Another theme", 0, 0, gnotUnit)
	uassert.Equal(t, 2*gnotUnit, x.price, "open editions keep their price")

	testing.SkipHeights(7 * 86400 / 5)
	testing.SetRealm(testing.NewUserRealm(user(2)))
	y := mustHack(Open(cross(cur), weekly))
	uassert.Equal(t, "Weekly #2", y.title)
	uassert.Equal(t, "Another theme", y.about)
	uassert.Equal(t, x.starts+7*day, y.starts)
	uassert.True(t, strings.Contains(GetCalendar(), `"kind":1,"hack":`+strconv.Itoa(y.id)+`,`))
}

func TestTooFewProjectsRefundsEveryone(cur realm, t *testing.T) {
	before := balance(vault())
	h := open(cur)
	a, b := buy(cur, h, 1), buy(cur, h, 2)
	enter(cur, a, 1)
	testing.SetRealm(testing.NewUserRealm(house))
	pay(5 * gnotUnit)
	s := Sponsor(cross(cur), h, "Cat Food Inc")
	testing.SetOriginSend(chain.Coins{})
	uassert.AbortsWithMessage(t, cur, "this hackathon wasn't cancelled", func() { RefundSponsor(cross(cur), h, s) })

	next(cur, h)
	uassert.Equal(t, "refunding", mustHack(h).status.String())
	uassert.Equal(t, 2*gnotUnit, Claim(cross(cur), a))
	uassert.Equal(t, 2*gnotUnit+gnotUnit/10, Claim(cross(cur), b))
	RefundSponsor(cross(cur), h, s)
	uassert.AbortsWithMessage(t, cur, "already refunded", func() { RefundSponsor(cross(cur), h, s) })
	uassert.Equal(t, before, balance(vault()))
}

func TestFinalWithoutVotesRefunds(cur realm, t *testing.T) {
	h, ids := fill(cur, 4)
	next(cur, h)
	uassert.True(t, mustHack(h).final, "small hackathons go straight to the final")
	next(cur, h)
	uassert.Equal(t, "refunding", mustHack(h).status.String())
	uassert.Equal(t, 2*gnotUnit, Claim(cross(cur), ids[0]))
}

func TestPayments(cur realm, t *testing.T) {
	h := open(cur)
	testing.SetRealm(testing.NewUserRealm(user(1)))
	testing.SetOriginSend(chain.Coins{chain.NewCoin(denom, gnotUnit)})
	uassert.AbortsWithMessage(t, cur, "send at least 2000000ugnot", func() { BuyCat(cross(cur), h) })
	testing.SetOriginSend(chain.Coins{chain.NewCoin("fake", 9*gnotUnit)})
	uassert.AbortsWithMessage(t, cur, "send only ugnot", func() { BuyCat(cross(cur), h) })
	testing.SetOriginSend(chain.Coins{})
	uassert.AbortsWithMessage(t, cur, "send only ugnot", func() { BuyCat(cross(cur), h) })

	// a realm in the middle could keep the coins and still show OriginSend
	testing.SetOriginSend(chain.Coins{chain.NewCoin(denom, 9*gnotUnit)})
	testing.SetRealm(testing.NewCodeRealm("gno.land/r/evil/middleman"))
	uassert.AbortsWithMessage(t, cur, "payments must come directly from a wallet", func() { BuyCat(cross(cur), h) })

	testing.SetRealm(testing.NewUserRealm(user(1)))
	had := balance(user(1))
	pay(5 * gnotUnit)
	BuyCat(cross(cur), h)
	testing.SetOriginSend(chain.Coins{})
	uassert.Equal(t, had+3*gnotUnit, balance(user(1)), "the extra comes back")
}

func TestRealmsCantPeekAtTheDraw(cur realm, t *testing.T) {
	h, _ := fill(cur, 4)
	testing.SkipHeights(200)
	testing.SetRealm(testing.NewCodeRealm("gno.land/r/evil/retry"))
	uassert.AbortsWithMessage(t, cur, "call this directly from a wallet", func() { Advance(cross(cur), h) })
}

func TestTransferLock(cur realm, t *testing.T) {
	h := open(cur)
	a, b := buy(cur, h, 1), buy(cur, h, 2)
	testing.SetRealm(testing.NewUserRealm(user(1)))
	TransferFrom(cross(cur), user(1), user(3), a) // a free ticket can be resold
	uassert.Equal(t, user(3).String(), OwnerOf(a).String())
	uassert.AbortsWithMessage(t, cur, "this cat belongs to someone else", func() {
		Submit(cross(cur), a, "Mine now", "Something useful for everyone", video(99), "a/x")
	})

	enter(cur, b, 2)
	uassert.AbortsWithMessage(t, cur, "this cat already entered a project", func() {
		TransferFrom(cross(cur), user(2), user(3), b)
	})
	next(cur, h) // refunding: two cats, one project
	testing.SetRealm(testing.NewUserRealm(user(2)))
	uassert.AbortsWithMessage(t, cur, "claim this cat's money first", func() {
		TransferFrom(cross(cur), user(2), user(3), b)
	})
	Claim(cross(cur), b)
	testing.SetRealm(testing.NewUserRealm(user(2)))
	TransferFrom(cross(cur), user(2), user(3), b)
}

func TestClosedStages(cur realm, t *testing.T) {
	h, ids := fill(cur, 3)
	testing.SetRealm(testing.NewUserRealm(user(0)))
	uassert.AbortsWithMessage(t, cur, "projects can still be submitted", func() { Advance(cross(cur), h) })
	uassert.AbortsWithMessage(t, cur, "there is no open round", func() { Judge(cross(cur), ids[0], "1,2", "", "") })
	next(cur, h)
	uassert.AbortsWithMessage(t, cur, "this hackathon is closed to new entries", func() { enter(cur, ids[0], 0) })
	uassert.AbortsWithMessage(t, cur, "this round is still open", func() { Advance(cross(cur), h) })
	for i, c := range ids {
		vote(cur, c, i)
	}
	testing.SetRealm(testing.NewUserRealm(user(0)))
	uassert.AbortsWithMessage(t, cur, "this round is still open", func() { Advance(cross(cur), h) }) // voting fast changes nothing
	endRound(cur, h)
	uassert.Equal(t, "finished", mustHack(h).status.String())
	uassert.AbortsWithMessage(t, cur, "this hackathon is over", func() { Advance(cross(cur), h) })
}

func TestHouse(cur realm, t *testing.T) {
	admin = house
	testing.SetRealm(testing.NewUserRealm(user(1)))
	uassert.AbortsWithMessage(t, cur, "only the house can do this", func() { SetFee(cross(cur), 100) })
	testing.SetRealm(testing.NewUserRealm(house))
	uassert.AbortsWithMessage(t, cur, "fee must be between 0 and 500", func() { SetFee(cross(cur), 501) })
	old := open(cur)
	SetFee(cross(cur), 500)
	uassert.Equal(t, int64(0), mustHack(old).feeBps, "running hackathons keep their fee")

	before := balance(vault())
	h, ids := fill(cur, 5)
	next(cur, h)
	for i, c := range ids {
		vote(cur, c, i)
	}
	next(cur, h)
	x := mustHack(h)
	uassert.Equal(t, x.pot*5/100, x.feeDue)
	for _, c := range ids {
		Claim(cross(cur), c)
	}
	testing.SetRealm(testing.NewUserRealm(house))
	WithdrawFee(cross(cur), h)
	uassert.Equal(t, before, balance(vault()))
	uassert.AbortsWithMessage(t, cur, "nothing to withdraw", func() { WithdrawFee(cross(cur), h) })

	HideProject(cross(cur), h, 0, true)
	uassert.False(t, strings.Contains(GetProject(h, 0), "Something useful"))
	uassert.True(t, strings.Contains(GetProject(h, 0), `"hidden":true`))
	uassert.Equal(t, x.champion, mustHack(h).champion, "hiding never changes the winner")
	SetFee(cross(cur), 0)
}

func TestTextIsSafe(cur realm, t *testing.T) {
	h := open(cur)
	c := buy(cur, h, 1)
	testing.SetRealm(testing.NewUserRealm(user(1)))
	for _, bad := range []string{"", "short", "https://youtu.be/aqz-KE-bpKQ", "aqz-KE-bpK\"", "aqz-KE-bpK/", "aqz KE-bpKQ"} {
		uassert.AbortsContains(t, cur, "YouTube", func() {
			Submit(cross(cur), c, "Title", "Something useful for everyone", bad, "")
		})
	}
	for _, bad := range []string{"owner", "/name", "owner/", "a/b/c", "a/..", "a/b?x", "evil.com/b", "javascript:a/b", "a/b)"} {
		uassert.AbortsContains(t, cur, "GitHub", func() {
			Submit(cross(cur), c, "Title", "Something useful for everyone", video(1), bad)
		})
	}
	uassert.AbortsContains(t, cur, "title must have", func() {
		Submit(cross(cur), c, "Two\nlines", "Something useful for everyone", video(99), "a/x")
	})
	Submit(cross(cur), c, `A "quoted" \ <b>name</b>`, "Something useful for everyone", video(99), "a/x")
	uassert.True(t, strings.Contains(GetProject(h, 0), `"title":"A \"quoted\" \\ <b>name</b>"`))
	uassert.False(t, strings.Contains(Render("h/"+strconv.Itoa(h)), "<b>"))
}

func TestQuoteIsPlainJSON(cur realm, t *testing.T) {
	for in, want := range map[string]string{
		"plain":           `"plain"`,
		`a "b" \`:         `"a \"b\" \\"`,
		"ñ":               `"\u00f1"`,
		"\U0001f639":      `"\ud83d\ude39"`,
		"\U000e0041":      `"\udb40\udc41"`,
		"zero\u200bwidth": `"zero\u200bwidth"`,
	} {
		uassert.Equal(t, want, kit.Quote(in))
	}
	admin = house
	testing.SetRealm(testing.NewUserRealm(house))
	uassert.AbortsContains(t, cur, "title must have", func() {
		CreateHack(cross(cur), "abc\u202edef", "Text that reads backwards", 0, 0, gnotUnit, time.Now().Unix()+600, 600)
	})
}

func TestRenderNeverPanics(cur realm, t *testing.T) {
	h, _ := fill(cur, 3)
	id := strconv.Itoa(h)
	uassert.True(t, strings.Contains(Render(""), "Michi Hack"))
	uassert.True(t, strings.Contains(Render("h/"+id), "Project 1"))
	uassert.True(t, strings.Contains(Render("h/"+id+"/p/1"), "Project 1"))
	uassert.True(t, strings.Contains(Render("cat/0"), "Owner"))
	for _, p := range []string{"h", "h/x", "h/-1", "h/999", "h/0/p/999", "cat/99999", "cat/-5", "a/b/c/d/e"} {
		uassert.True(t, strings.Contains(Render(p), "Nothing here"), p)
	}
}

func TestDrawings(cur realm, t *testing.T) {
	seen := map[string]bool{}
	for i := uint64(0); i < 40; i++ {
		s := drawCat(&cat{dna: kit.Mix(i + 1), crown: int(i % 4)})
		uassert.True(t, strings.HasPrefix(s, "<svg") && strings.HasSuffix(s, "</svg>"))
		seen[s] = true
	}
	uassert.Equal(t, 40, len(seen))
}

func TestFeedback(cur realm, t *testing.T) {
	admin = house
	h, ids := fill(cur, 12)
	next(cur, h)
	c := mustCat(ids[0])
	a := mustHack(h).assignment(c)
	lines, marks := make([]string, len(a)), make([]string, len(a))
	for i, id := range a {
		lines[i] = "Feedback for project " + strconv.Itoa(id)
		marks[i] = strconv.Itoa(63 - i)
	}
	lines[2] = "" // a comment is optional, the marks aren't
	testing.SetRealm(testing.NewUserRealm(user(0)))
	uassert.AbortsContains(t, cur, "write one line for each", func() {
		Judge(cross(cur), c.id, best(a), marksFor(len(a)), "Only one line here")
	})
	uassert.AbortsContains(t, cur, "feedback must have", func() {
		Judge(cross(cur), c.id, best(a), marksFor(len(a)), "short"+strings.Repeat("\n", len(a)-1))
	})
	uassert.AbortsContains(t, cur, "mark the notebook", func() { Judge(cross(cur), c.id, best(a), "1,2", "") })
	uassert.AbortsContains(t, cur, "each mark must be", func() {
		Judge(cross(cur), c.id, best(a), "64"+strings.Repeat(",1", len(a)-1), "")
	})
	Judge(cross(cur), c.id, best(a), strings.Join(marks, ","), strings.Join(lines, "\n"))
	for i, id := range a {
		want := `{"notes":[{"round":1,"seat":0,"marks":` + marks[i] + `,"text":"` + lines[i] + `"}],"next":""}`
		uassert.Equal(t, want, GetFeedback(h, id, ""), "each project gets its own line")
	}

	testing.SetRealm(testing.NewUserRealm(house))
	HideNote(cross(cur), h, a[1], 1, 0, true)
	uassert.True(t, strings.Contains(GetFeedback(h, a[1], ""), `"marks":62,"text":""`), "hiding removes the words, not the marks")
	uassert.True(t, strings.Contains(GetFeedback(h, a[0], ""), "Feedback for"), "the other lines stay visible")
	HideNote(cross(cur), h, a[1], 1, 0, false)
	uassert.True(t, strings.Contains(GetFeedback(h, a[1], ""), "Feedback for"))
}

func TestNoVideoTwice(cur realm, t *testing.T) {
	h := open(cur)
	a, b := buy(cur, h, 1), buy(cur, h, 2)
	enter(cur, a, 1)
	testing.SetRealm(testing.NewUserRealm(user(2)))
	uassert.AbortsWithMessage(t, cur, "this video is already in this hackathon", func() {
		Submit(cross(cur), b, "The same one", "Something useful for everyone", video(1), "")
	})
	enter(cur, a, 1) // editing keeps your own video
	testing.SetRealm(testing.NewUserRealm(user(1)))
	Submit(cross(cur), a, "Another take", "Something useful for everyone", video(7), "")
	testing.SetRealm(testing.NewUserRealm(user(2)))
	Submit(cross(cur), b, "The same one", "Something useful for everyone", video(1), "") // free again
}

// The house can cover a text at any time. It must not decide who can win.
func TestHouseCantPickTheWinner(cur realm, t *testing.T) {
	h, ids := fill(cur, 4)
	admin = house
	testing.SetRealm(testing.NewUserRealm(house))
	HideProject(cross(cur), h, 2, true)
	next(cur, h)
	a := GetAssignment(ids[0])
	uassert.True(t, strings.Contains(a, `"title":"Hidden by the house"`))
	uassert.True(t, strings.Contains(a, video(2)), "judges can still watch it")
	for i, c := range ids {
		testing.SetRealm(testing.NewUserRealm(user(i)))
		testing.SetOriginSend(chain.Coins{})
		picks := []string{"2,1,3", "2,0,3", "0,1,3", "2,1,0"}[i]
		Judge(cross(cur), c, picks, marksFor(3), "")
	}
	endRound(cur, h)
	uassert.Equal(t, 2, mustHack(h).champion)
}

func TestCoinsSentByMistakeAreRefused(cur realm, t *testing.T) {
	h, ids := fill(cur, 3)
	testing.SetRealm(testing.NewUserRealm(user(0)))
	pay(7 * gnotUnit)
	refused := func(fn func()) { uassert.AbortsWithMessage(t, cur, "this doesn't take coins", fn) }
	refused(func() { Submit(cross(cur), ids[0], "Title", "Something useful for everyone", video(50), "") })
	refused(func() { Judge(cross(cur), ids[0], "1,2", "", "") })
	refused(func() { Advance(cross(cur), h) })
	refused(func() { Claim(cross(cur), ids[0]) })
	refused(func() { Open(cross(cur), daily) })
	refused(func() { TransferFrom(cross(cur), user(0), user(9), ids[0]) })
	testing.SetOriginSend(chain.Coins{})
}

func TestRealmsCantRentVotes(cur realm, t *testing.T) {
	_, ids := fill(cur, 3)
	testing.SetRealm(testing.NewCodeRealm("gno.land/r/evil/wrapper"))
	uassert.AbortsWithMessage(t, cur, "call this directly from a wallet", func() { Judge(cross(cur), ids[0], "1,2", "", "") })
	uassert.AbortsWithMessage(t, cur, "call this directly from a wallet", func() {
		Submit(cross(cur), ids[0], "Title", "Something useful for everyone", video(50), "")
	})
}

func TestNoTwoCatsLookAlike(cur realm, t *testing.T) {
	taken, takenLook = make([]byte, kit.Looks/8), 0
	seen := map[kit.Traits]bool{}
	for i := 0; i < 300; i++ {
		// the worst case: everyone draws the same number
		x := kit.TraitsOf(uniqueLook(12345))
		x.Sky = 0
		uassert.False(t, seen[x])
		seen[x] = true
	}
	for i := uint64(0); i < kit.Looks; i++ {
		uniqueLook(i)
	}
	uassert.Equal(t, kit.Looks, takenLook)
	uniqueLook(5) // all taken: it must not hang
	taken, takenLook = make([]byte, kit.Looks/8), 0
}

func TestOneCatPerWallet(cur realm, t *testing.T) {
	h := open(cur)
	a := buy(cur, h, 1)
	buy(cur, h, 2)
	again := func() {
		testing.SetOriginSend(chain.Coins{chain.NewCoin(denom, 9*gnotUnit)})
		BuyCat(cross(cur), h)
	}
	const why = "one cat per wallet in each hackathon"
	testing.SetRealm(testing.NewUserRealm(user(1)))
	uassert.AbortsWithMessage(t, cur, why, again)
	testing.SetOriginSend(chain.Coins{})
	uassert.AbortsWithMessage(t, cur, why, func() { TransferFrom(cross(cur), user(1), user(2), a) })
	TransferFrom(cross(cur), user(1), user(3), a)
	testing.SetRealm(testing.NewUserRealm(user(3)))
	uassert.AbortsWithMessage(t, cur, why, again)
	buy(cur, h, 1)         // whoever gave the ticket away may take another
	buy(cur, open(cur), 3) // and every hackathon counts on its own
}

func TestChampionsBecomeKings(cur realm, t *testing.T) {
	for kind, want := range []string{"bronze", "silver", "gold", "gold"} {
		m := metals[crownOf(kind)]
		uassert.Equal(t, want, m.name)
		seen := ""
		for dna := uint64(0); dna < 8; dna++ { // whatever its fur was
			svg := drawCat(&cat{dna: dna, crown: crownOf(kind)})
			gem := svg[strings.LastIndex(svg, `r="11" fill="`)+13:][:7]
			uassert.Equal(t, "#", gem[:1])
			uassert.False(t, strings.Contains(seen, gem), "two kings look alike")
			seen += gem
			uassert.Equal(t, 1, strings.Count(svg, "</svg>"))
			uassert.Equal(t, 1, strings.Count(svg, "<svg"))
			uassert.True(t, strings.Contains(svg, `stop-color="`+m.base))
			uassert.False(t, strings.Contains(svg, `stop-color="#e9e6ef`))
		}
	}
}

func TestPriceFollowsDemand(cur realm, t *testing.T) {
	f := &format{price: 1_000_000, level: 100, last: open(cur)}
	h := mustHack(f.last)
	step := func(cats int) int64 {
		h.cats = newTree()
		for i := 0; i < cats; i++ {
			h.cats.Set(pad(i), i)
		}
		price, level := f.terms()
		f.level = level
		return price
	}
	uassert.Equal(t, int64(1_000_000), step(empty))
	uassert.Equal(t, int64(1_000_000), step(crowded-1))
	uassert.Equal(t, int64(1_100_000), step(crowded))
	uassert.Equal(t, int64(1_000_000), step(empty-1))
	uassert.Equal(t, int64(900_000), step(0))
	for i := 0; i < 30; i++ {
		step(crowded)
	}
	uassert.Equal(t, int64(2_000_000), step(crowded), "never above double")
	for i := 0; i < 30; i++ {
		step(0)
	}
	uassert.Equal(t, int64(500_000), step(0), "never below half")
	f.price, f.level, f.exact = 3_000_000, 100, true // SetTerms
	uassert.Equal(t, int64(3_000_000), step(0), "the house gets the price it asked for")
	f.exact = false // the edition opened
	uassert.Equal(t, int64(2_700_000), step(0))
}

func TestHackathonOfKings(cur realm, t *testing.T) {
	ids := make([]int, 5)
	first := open(cur)
	for i := range ids {
		ids[i] = buy(cur, first, i)
	}
	for i := 0; i < 4; i++ { // the last one never won anything
		mustCat(ids[i]).crown = 1 + i%3
	}
	admin = house
	testing.SetRealm(testing.NewUserRealm(user(1)))
	uassert.AbortsWithMessage(t, cur, "only the house can do this", func() {
		CreateKingsHack(cross(cur), "Not mine", "Only for the ones who won", gnotUnit, time.Now().Unix()+600, 600)
	})
	testing.SetRealm(testing.NewUserRealm(house))
	h := CreateKingsHack(cross(cur), "Clash of kings", "Only for the ones who won", gnotUnit, time.Now().Unix()+600, 600)
	x := mustHack(h)
	pay(90 * gnotUnit)
	Sponsor(cross(cur), h, "The house")

	seats := make([]int, 4)
	for i := range seats {
		testing.SetRealm(testing.NewUserRealm(user(i)))
		pay(gnotUnit)
		seats[i] = EnterWithKing(cross(cur), h, ids[i])
		testing.SetOriginSend(chain.Coins{})
	}
	uassert.Equal(t, 90*gnotUnit, x.pot, "kings enter for free")

	testing.SetRealm(testing.NewUserRealm(user(4)))
	testing.SetOriginSend(chain.Coins{chain.NewCoin(denom, gnotUnit)})
	uassert.AbortsWithMessage(t, cur, "only kings can enter this one", func() { BuyCat(cross(cur), h) })
	uassert.AbortsWithMessage(t, cur, "this cat never won a hackathon", func() { EnterWithKing(cross(cur), h, ids[4]) })
	uassert.AbortsWithMessage(t, cur, "this cat belongs to someone else", func() { EnterWithKing(cross(cur), h, ids[0]) })
	uassert.AbortsWithMessage(t, cur, "this one is open to everybody, buy a cat", func() { EnterWithKing(cross(cur), first, ids[4]) })
	testing.SetOriginSend(chain.Coins{})

	uassert.True(t, KingUsed(h, ids[0]))
	uassert.False(t, KingUsed(first, ids[0]))
	uassert.True(t, strings.Contains(GetCat(ids[0]), `"duels":1`), "shops can see it was used")
	testing.SetRealm(testing.NewUserRealm(house))
	testing.SetOriginSend(chain.Coins{chain.NewCoin(denom, 50*gnotUnit)})
	uassert.AbortsWithMessage(t, cur, "this doesn't take coins", func() {
		CreateKingsHack(cross(cur), "Lost prize", "The prize goes through Sponsor", gnotUnit, time.Now().Unix()+600, 600)
	})
	testing.SetOriginSend(chain.Coins{})

	// neither the seat nor a borrowed king lets a friend in
	testing.SetRealm(testing.NewUserRealm(user(0)))
	uassert.AbortsWithMessage(t, cur, "a seat among kings can't change hands", func() { TransferFrom(cross(cur), user(0), user(9), seats[0]) })
	mustHack(first).owners.Remove(user(9).String())
	TransferFrom(cross(cur), user(0), user(9), ids[0])
	testing.SetRealm(testing.NewUserRealm(user(9)))
	testing.SetOriginSend(chain.Coins{chain.NewCoin(denom, gnotUnit)})
	uassert.AbortsWithMessage(t, cur, "this king already entered", func() { EnterWithKing(cross(cur), h, ids[0]) })
	testing.SetOriginSend(chain.Coins{})

	for i, c := range seats {
		enter(cur, c, i)
	}
	next(cur, h)
	for i, c := range seats {
		vote(cur, c, i)
	}
	endRound(cur, h)
	for x.status == judging {
		next(cur, h)
	}
	uassert.Equal(t, "finished", x.status.String())
	paid := int64(0)
	for _, c := range seats {
		paid += Claim(cross(cur), c)
	}
	uassert.Equal(t, 94*gnotUnit, paid, "the prize and every deposit")
}

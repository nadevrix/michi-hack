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

// The tests count every coin, so they run without a house share unless they
// ask for one. feeAtStart remembers what a fresh contract charges.
var feeAtStart = func() int64 {
	f := feeBps
	feeBps = 0
	return f
}()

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
	Judge(cross(cur), c, best(h, a), marks, notes)
}

// best writes a ballot for the lowest ids of a list, as many as the open
// ballot takes.
func best(h *hack, a []int) string {
	left := append([]int{}, a...)
	out := []string{}
	for len(out) < h.picks(len(a)) && len(left) > 0 {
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
	// 3 votes from the 3 judges who showed up beat 3 from 5
	uassert.True(t, rate(3, 3, 3) > rate(3, 5, 3))
	// but one lucky vote doesn't beat a project many judges liked
	uassert.True(t, rate(1, 1, 3) < rate(8, 9, 3))
	uassert.True(t, rate(0, 5, 3) < rate(0, 0, 3))
	// a project nobody saw stands where an average one does
	uassert.Equal(t, 1_000_000/3, rate(0, 0, 3))
	uassert.Equal(t, rate(0, 0, 3), rate(3, 9, 3))
	uassert.Equal(t, 1_000_000, rate(9, 9, 9))
	uassert.Equal(t, 0, rate(0, 9, 0))
}

func TestRankingIsNeverInDoubt(cur realm, t *testing.T) {
	a := &project{id: 4, score: 6, prior: 10}
	for _, b := range []*project{
		{id: 1, score: 5, prior: 99}, // the score comes first
		{id: 1, score: 6, prior: 9},  // then the last group round
	} {
		for luck := uint64(0); luck < 50; luck++ {
			r := ranking{list: []*project{a, b}, luck: luck}
			uassert.True(t, r.Less(0, 1))
			uassert.False(t, r.Less(1, 0))
		}
	}
	// and then luck: one of the two is always ahead, and neither always is
	b, first := &project{id: 5, score: 6, prior: 10}, 0
	for luck := uint64(0); luck < 200; luck++ {
		r := ranking{list: []*project{a, b}, luck: kit.Mix(luck)}
		uassert.True(t, r.Less(0, 1) != r.Less(1, 0))
		if r.Less(0, 1) {
			first++
		}
	}
	uassert.True(t, first > 60 && first < 140, "the draw between two level projects is even")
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
	before := balance(vault())
	h, ids := fill(cur, 4)
	ids = append(ids, buy(cur, h, 4), buy(cur, h, 5))
	next(cur, h)
	x := mustHack(h)
	uassert.True(t, x.final)
	uassert.AbortsWithMessage(t, cur, "choose exactly 1", func() { cast(cur, ids, 0, "1,2,3") })
	uassert.AbortsWithMessage(t, cur, "you can only choose projects assigned to you", func() { cast(cur, ids, 0, "0") })
	cast(cur, ids, 0, "1")
	cast(cur, ids, 3, "2")
	cast(cur, ids, 4, "1")
	cast(cur, ids, 5, "2")
	next(cur, h)
	uassert.Equal(t, 1, x.tie)
	uassert.Equal(t, 2, aliveCount(x.alive))
	uassert.Equal(t, "judging", x.status.String())
	uassert.Equal(t, "[]", GetAssignment(ids[1]))
	uassert.AbortsWithMessage(t, cur, "tied projects don't vote in their own runoff", func() { cast(cur, ids, 1, "2") })
	uassert.AbortsWithMessage(t, cur, "choose exactly 1", func() { cast(cur, ids, 0, "2,1") })
	uassert.AbortsWithMessage(t, cur, "you can only choose projects assigned to you", func() { cast(cur, ids, 0, "3") })
	testing.SetRealm(testing.NewUserRealm(user(0)))
	uassert.AbortsWithMessage(t, cur, "runoffs don't take feedback", func() { Judge(cross(cur), ids[0], "2", "", "Some words\nMore words") })

	cast(cur, ids, 0, "2")
	cast(cur, ids, 3, "1")
	next(cur, h) // level again
	uassert.Equal(t, 2, x.tie)
	cast(cur, ids, 0, "2")
	next(cur, h)
	uassert.Equal(t, "finished", x.status.String())
	uassert.Equal(t, 2, x.champion)
	uassert.Equal(t, 4, aliveCount(x.finalists), "losing a runoff doesn't lose the finalist's share")
	uassert.Equal(t, 4, x.complete, "runoffs don't touch deposits")
	uassert.Equal(t, x.pot+2*x.deposit, settle(cur, t, h, ids), "the prize is the pot and the deposits of the two who never voted")
	uassert.Equal(t, before, balance(vault()), "every coin that came in went out")
}

func TestRunoffsEnd(cur realm, t *testing.T) {
	h, ids := fill(cur, 4)
	ids = append(ids, buy(cur, h, 4), buy(cur, h, 5))
	next(cur, h)
	x := mustHack(h)
	for tie := 0; tie <= maxRunoffs; tie++ {
		uassert.Equal(t, tie, x.tie)
		for i, picks := range []string{"2", "1"} {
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
	uassert.True(t, x.champion == 1 || x.champion == 2, "still level: luck decides between the two")

	// everybody is tied, so there is nobody left to vote in a runoff
	h, ids = fill(cur, 3)
	next(cur, h)
	for i, picks := range []string{"1", "2", "0"} {
		testing.SetRealm(testing.NewUserRealm(user(i)))
		Judge(cross(cur), ids[i], picks, marksFor(2), "")
	}
	next(cur, h)
	uassert.Equal(t, "finished", mustHack(h).status.String(), "no runoff without voters")
	uassert.True(t, mustHack(h).champion >= 0 && mustHack(h).champion < 3)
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
		{daily, at(2026, 12, 15, 0), at(2026, 12, 15, 0), at(2026, 12, 15, 12), at(2026, 12, 16, 0)},
		{daily, at(2026, 12, 15, 11), at(2026, 12, 15, 0), at(2026, 12, 15, 12), at(2026, 12, 16, 0)},
		{daily, at(2026, 12, 15, 11) + 1, at(2026, 12, 16, 0), at(2026, 12, 16, 12), at(2026, 12, 17, 0)},
		{daily, at(2026, 12, 31, 23), at(2027, 1, 1, 0), at(2027, 1, 1, 12), at(2027, 1, 2, 0)},
		{weekly, at(2026, 12, 15, 22), at(2026, 12, 14, 0), at(2026, 12, 18, 0), at(2026, 12, 21, 0)}, // a Tuesday
		{weekly, at(2026, 12, 17, 23), at(2026, 12, 14, 0), at(2026, 12, 18, 0), at(2026, 12, 21, 0)},
		{weekly, at(2026, 12, 17, 23) + 1, at(2026, 12, 21, 0), at(2026, 12, 25, 0), at(2026, 12, 28, 0)},
		{weekly, at(2026, 12, 20, 23), at(2026, 12, 21, 0), at(2026, 12, 25, 0), at(2026, 12, 28, 0)},
		{weekly, at(2026, 12, 21, 0), at(2026, 12, 21, 0), at(2026, 12, 25, 0), at(2026, 12, 28, 0)},
		{weekly, at(2026, 12, 28, 5), at(2026, 12, 28, 0), at(2027, 1, 1, 0), at(2027, 1, 4, 0)}, // over the new year
		{monthly, at(2026, 12, 15, 22), at(2026, 12, 1, 0), at(2026, 12, 26, 0), at(2027, 1, 1, 0)},
		{monthly, at(2026, 12, 30, 0), at(2027, 1, 1, 0), at(2027, 1, 26, 0), at(2027, 2, 1, 0)},
		{monthly, at(2028, 2, 10, 5), at(2028, 2, 1, 0), at(2028, 2, 24, 0), at(2028, 3, 1, 0)}, // a leap year
		{monthly, at(2027, 2, 21, 23), at(2027, 2, 1, 0), at(2027, 2, 23, 0), at(2027, 3, 1, 0)},
		{monthly, at(2027, 2, 22, 0), at(2027, 2, 1, 0), at(2027, 2, 23, 0), at(2027, 3, 1, 0)},
		{monthly, at(2027, 2, 22, 23) + 1, at(2027, 3, 1, 0), at(2027, 3, 26, 0), at(2027, 4, 1, 0)},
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
	const playing = "this cat is competing, it can move when its hackathon ends"
	h := open(cur)
	a, b := buy(cur, h, 1), buy(cur, h, 2)
	give := func() { TransferFrom(cross(cur), user(2), user(3), b) }
	testing.SetRealm(testing.NewUserRealm(user(2)))
	uassert.AbortsWithMessage(t, cur, playing, give) // not even before sending a project
	enter(cur, b, 2)
	uassert.AbortsWithMessage(t, cur, playing, give)
	next(cur, h) // refunding: two cats, one project
	testing.SetRealm(testing.NewUserRealm(user(2)))
	uassert.AbortsWithMessage(t, cur, "claim this cat's money first", give)
	Claim(cross(cur), b)
	testing.SetRealm(testing.NewUserRealm(user(1)))
	uassert.AbortsContains(t, cur, "not token owner", give)
	testing.SetRealm(testing.NewUserRealm(user(2)))
	give()
	uassert.Equal(t, user(3).String(), OwnerOf(b).String())
	uassert.Equal(t, user(1).String(), OwnerOf(a).String())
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
	uassert.Equal(t, int64(maxFeeBps), feeAtStart, "a fresh contract charges the house share")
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
		Judge(cross(cur), c.id, best(mustHack(h), a), marksFor(len(a)), "Only one line here")
	})
	uassert.AbortsContains(t, cur, "feedback must have", func() {
		Judge(cross(cur), c.id, best(mustHack(h), a), marksFor(len(a)), "short"+strings.Repeat("\n", len(a)-1))
	})
	uassert.AbortsContains(t, cur, "mark the notebook", func() { Judge(cross(cur), c.id, best(mustHack(h), a), "1,2", "") })
	uassert.AbortsContains(t, cur, "each mark must be", func() {
		Judge(cross(cur), c.id, best(mustHack(h), a), "64"+strings.Repeat(",1", len(a)-1), "")
	})
	Judge(cross(cur), c.id, best(mustHack(h), a), strings.Join(marks, ","), strings.Join(lines, "\n"))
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
		picks := []string{"2", "2", "0", "2"}[i]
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
	buy(cur, h, 1)
	buy(cur, h, 2)
	again := func() {
		testing.SetOriginSend(chain.Coins{chain.NewCoin(denom, 9*gnotUnit)})
		BuyCat(cross(cur), h)
	}
	const why = "one cat per wallet in each hackathon"
	testing.SetRealm(testing.NewUserRealm(user(1)))
	uassert.AbortsWithMessage(t, cur, why, again)
	testing.SetOriginSend(chain.Coins{})
	buy(cur, open(cur), 1) // every hackathon counts on its own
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
	uassert.AbortsWithMessage(t, cur, "this cat is competing, it can move when its hackathon ends", func() { TransferFrom(cross(cur), user(0), user(9), seats[0]) })
	mustHack(first).status = finished
	mustCat(ids[0]).claimed = true
	testing.SetRealm(testing.NewUserRealm(user(0)))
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

// settle pays everything a hackathon owes, checking that each payment reaches
// the wallet that bought the ticket, and returns the prizes it handed out.
func settle(cur realm, t *testing.T, h int, ids []int) int64 {
	x := mustHack(h)
	prizes := int64(0)
	for _, id := range ids {
		c := mustCat(id)
		prizes += c.prize
		due := c.due(x)
		if due == 0 {
			continue
		}
		owner := OwnerOf(id)
		had := balance(owner)
		testing.SetRealm(testing.NewUserRealm(user(999))) // anybody may press the button
		uassert.Equal(t, due, Claim(cross(cur), id))
		uassert.Equal(t, had+due, balance(owner), "the money goes to the cat's owner")
		uassert.AbortsWithMessage(t, cur, "nothing to claim", func() { Claim(cross(cur), id) })
	}
	if x.status == refunding {
		for i := 0; i < x.sponsors.Size(); i++ {
			RefundSponsor(cross(cur), h, i)
		}
	}
	if x.feeDue > 0 {
		admin = house
		testing.SetRealm(testing.NewUserRealm(house))
		WithdrawFee(cross(cur), h)
	}
	return prizes
}

// everyone votes for the lowest ids they were given, except those left out.
func voteAll(cur realm, ids []int, absent func(i int) bool) {
	for i, id := range ids {
		c := mustCat(id)
		if absent(i) || len(mustHack(c.hackID).assignment(c)) == 0 {
			continue
		}
		vote(cur, id, i)
	}
}

// Ties at the cut of a group round and then for first place, with nobody
// around to break them: the published order decides, and nothing stays behind.
func TestTiesAtEveryStage(cur realm, t *testing.T) {
	before := balance(vault())
	h, ids := fill(cur, 14)
	ids = append(ids, buy(cur, h, 14), buy(cur, h, 15), buy(cur, h, 16)) // three cats that only judge
	next(cur, h)
	x := mustHack(h)
	uassert.Equal(t, 10, x.seats)
	uassert.Equal(t, 3, x.picks(9), "a group round takes three votes")

	vote(cur, ids[14], 14) // the only vote of the round
	next(cur, h)
	uassert.Equal(t, 1, x.tie, "projects level at the cut go to a runoff")
	uassert.Equal(t, 1, x.round)
	open := x.seats
	uassert.True(t, aliveCount(x.alive) > open)
	uassert.Equal(t, 10, aliveCount(x.safe)+open)
	uassert.Equal(t, x.roundEnd-x.roundStart, x.slot/4, "the first runoff lasts half of the vote")

	next(cur, h) // nobody votes in the runoff
	uassert.True(t, x.final)
	uassert.Equal(t, 10, aliveCount(x.finalists), "ten finalists, never more or fewer")
	uassert.Equal(t, 1, x.picks(9), "the final takes one vote")
	out := 0
	for i := 0; i < 14; i++ {
		if x.project(i).out == 1 {
			out++
		}
	}
	uassert.Equal(t, 4, out)

	a, b := aliveAt(x.finalists, 3), aliveAt(x.finalists, 7)
	testing.SetRealm(testing.NewUserRealm(user(14)))
	Judge(cross(cur), ids[14], strconv.Itoa(a), marksFor(10), "")
	testing.SetRealm(testing.NewUserRealm(user(15)))
	Judge(cross(cur), ids[15], strconv.Itoa(b), marksFor(10), "")
	next(cur, h)
	uassert.Equal(t, 1, x.tie, "level for first place")
	uassert.Equal(t, 2, aliveCount(x.alive))
	uassert.Equal(t, "[]", GetAssignment(mustCat(x.project(a).catID).id), "tied projects don't vote")

	next(cur, h) // nobody votes: the better one in the last group round, then luck
	uassert.Equal(t, "finished", x.status.String())
	switch pa, pb := x.project(a), x.project(b); {
	case pa.prior > pb.prior:
		uassert.Equal(t, a, x.champion)
	case pb.prior > pa.prior:
		uassert.Equal(t, b, x.champion)
	default:
		uassert.True(t, x.champion == a || x.champion == b)
	}

	uassert.Equal(t, x.deposit, mustCat(ids[14]).due(x), "who judged every round gets the deposit back")
	uassert.Equal(t, int64(0), mustCat(ids[15]).due(x), "who missed one doesn't")
	uassert.Equal(t, x.pot+16*x.deposit, settle(cur, t, h, ids), "the lost deposits join the prize")
	uassert.Equal(t, before, balance(vault()), "every coin that came in went out")
}

// The runoff breaks the tie when people vote in it, at the cut and in the
// final, and losing one never costs a finalist's share.
func TestRunoffsDecide(cur realm, t *testing.T) {
	before := balance(vault())
	h, ids := fill(cur, 12)
	ids = append(ids, buy(cur, h, 12), buy(cur, h, 13))
	next(cur, h)
	x := mustHack(h)
	vote(cur, ids[12], 12)
	next(cur, h)
	uassert.Equal(t, 1, x.tie)
	tied := []int{}
	for i := 0; i < aliveCount(x.alive); i++ {
		tied = append(tied, aliveAt(x.alive, i))
	}
	seats := x.seats
	uassert.Equal(t, 6, len(tied))
	uassert.Equal(t, 4, seats)
	// Both judges vote for the first one and spread the rest: one is clearly
	// in, four are level for three seats and one is out.
	id := func(i int) string { return strconv.Itoa(tied[i]) }
	cast(cur, ids, 12, id(0)+","+id(1)+","+id(2))
	cast(cur, ids, 13, id(0)+","+id(3)+","+id(4))
	next(cur, h)
	uassert.Equal(t, 2, x.tie, "still level for the seats left")
	uassert.Equal(t, 3, x.seats)
	uassert.Equal(t, 4, aliveCount(x.alive))
	uassert.Equal(t, 1, x.project(tied[5]).out, "nobody voted for it")
	uassert.Equal(t, x.roundEnd-x.roundStart, x.slot/8, "the second runoff is shorter")
	uassert.Equal(t, 3, x.picks(4), "three seats, three votes")
	uassert.AbortsWithMessage(t, cur, "choose exactly 3", func() { cast(cur, ids, 12, id(1)) })
	uassert.AbortsWithMessage(t, cur, "you can only choose projects assigned to you", func() { cast(cur, ids, 12, id(0)+","+id(1)+","+id(2)) })
	cast(cur, ids, 12, id(2)+","+id(3)+","+id(4))
	next(cur, h)
	uassert.True(t, x.final)
	uassert.Equal(t, 10, aliveCount(x.finalists))
	uassert.Equal(t, 1, x.project(tied[1]).out, "the runoff vote decided")
	uassert.Equal(t, 0, x.project(tied[4]).out)

	voteAll(cur, ids, func(i int) bool { return i == 5 })
	endRound(cur, h)
	uassert.Equal(t, "finished", x.status.String())
	settle(cur, t, h, ids)
	uassert.Equal(t, before, balance(vault()), "every coin that came in went out")
}

// 120 projects need two group rounds and a final. With a house share and
// judges who vote alike, so that cuts are level again and again.
func TestBigHackathonPaysEveryCoin(cur realm, t *testing.T) {
	before := balance(vault())
	feeBps = maxFeeBps
	h, ids := fill(cur, 120)
	feeBps = 0
	testing.SetRealm(testing.NewUserRealm(house))
	pay(77 * gnotUnit)
	Sponsor(cross(cur), h, "Cat Food Inc")
	testing.SetOriginSend(chain.Coins{})
	x := mustHack(h)

	next(cur, h)
	uassert.Equal(t, 12, x.seats, "a tenth goes on")
	ballots := 0
	for x.status == judging {
		if x.tie == 0 {
			if x.round == 2 {
				uassert.Equal(t, 12, aliveCount(x.alive))
				uassert.Equal(t, 10, x.seats)
			}
			uassert.Equal(t, x.slot/2, x.roundEnd-x.roundStart, "every vote lasts as published")
		}
		voteAll(cur, ids, func(i int) bool { return i%9 == 4 || (x.round > 1 && i%2 == 0) })
		next(cur, h)
		ballots++
		uassert.True(t, ballots < 3*(1+maxRunoffs)+1, "it must end")
	}
	uassert.Equal(t, "finished", x.status.String())
	uassert.Equal(t, 3, x.round)
	uassert.Equal(t, 10, aliveCount(x.finalists))

	kings, total := 0, x.pot+int64(len(ids)-x.complete)*x.deposit
	for _, id := range ids {
		c := mustCat(id)
		if c.crown > 0 {
			kings++
			uassert.Equal(t, x.project(x.champion).catID, c.id)
			uassert.Equal(t, total*70/100+(total*25/100)%9, c.prize, "the champion takes 70% and the cents that can't be split")
		} else if c.prize > 0 {
			uassert.Equal(t, total*25/100/9, c.prize, "the others share 30% less the house's 5%")
		}
	}
	uassert.Equal(t, 1, kings, "there is exactly one champion")
	uassert.Equal(t, total*5/100, x.feeDue)
	uassert.Equal(t, total-x.feeDue, settle(cur, t, h, ids))
	uassert.Equal(t, before, balance(vault()), "every coin that came in went out")
}

// If a later round gets no votes at all, everybody is refunded, also those
// who were already out.
func TestRoundWithoutVotesRefunds(cur realm, t *testing.T) {
	before := balance(vault())
	h, ids := fill(cur, 12)
	testing.SetRealm(testing.NewUserRealm(house))
	pay(3 * gnotUnit)
	Sponsor(cross(cur), h, "Cat Food Inc")
	testing.SetOriginSend(chain.Coins{})
	next(cur, h)
	voteAll(cur, ids, func(int) bool { return false })
	endRound(cur, h)
	x := mustHack(h)
	uassert.True(t, x.final)
	next(cur, h)
	uassert.Equal(t, "refunding", x.status.String())
	for _, id := range ids {
		uassert.Equal(t, mustCat(id).paid+x.deposit, mustCat(id).due(x))
	}
	uassert.Equal(t, int64(0), settle(cur, t, h, ids))
	uassert.Equal(t, before, balance(vault()))
}

// Votes count only inside the published hours.
func TestVotesHaveHours(cur realm, t *testing.T) {
	h, ids := fill(cur, 12)
	x := mustHack(h)
	wait(x.buildEnds)
	testing.SetRealm(testing.NewUserRealm(user(0)))
	Advance(cross(cur), h)
	voteAll(cur, ids, func(int) bool { return false })
	for !x.final { // the round, and a runoff nobody votes in
		wait(x.roundEnd)
		testing.SetRealm(testing.NewUserRealm(user(0)))
		Advance(cross(cur), h)
	}
	uassert.True(t, time.Now().Unix() < x.roundStart, "not all the time kept for runoffs was needed, so the final waits for its hour")
	uassert.AbortsWithMessage(t, cur, "there is no open round", func() { vote(cur, ids[0], 0) })
	wait(x.roundStart)
	vote(cur, ids[0], 0)
	wait(x.roundEnd)
	uassert.AbortsWithMessage(t, cur, "there is no open round", func() { vote(cur, ids[1], 1) })
}

func TestCatsCarryTheirPlanet(cur realm, t *testing.T) {
	c := buy(cur, open(cur), 60)
	uassert.Equal(t, 3, kit.TraitsOf(mustCat(c).dna).Sky, "special events have their own sky")
	for kind := daily; kind <= monthly; kind++ {
		testing.SetRealm(testing.NewUserRealm(user(61)))
		pay(20 * gnotUnit)
		starts, _, _ := upcoming(kind, time.Now().Unix())
		x := mustCat(Enter(cross(cur), kind, starts))
		testing.SetOriginSend(chain.Coins{})
		uassert.Equal(t, kind, kit.TraitsOf(x.dna).Sky)
		uassert.True(t, x.dna%kit.Looks != mustCat(c).dna%kit.Looks, "and still no two look alike")
		uassert.True(t, strings.Contains(Render("cat/"+strconv.Itoa(x.id)), "| Planet | "+planets[kind]+" |"))
	}
}

func TestPortraits(cur realm, t *testing.T) {
	c := buy(cur, open(cur), 62)
	id := strconv.Itoa(c)
	uassert.True(t, strings.HasPrefix(TokenURI(c), "data:image/svg+xml;base64,"))
	uassert.Equal(t, Drawing(c), TokenURI(c), "without portraits the drawing stands in")

	testing.SetRealm(testing.NewUserRealm(user(62)))
	uassert.AbortsWithMessage(t, cur, "only the house can do this", func() { SetArt(cross(cur), "https://evil.example.com/art") })
	testing.SetRealm(testing.NewUserRealm(house))
	for _, bad := range []string{"http://cats.example.com/art", "https://cats.example.com/art/", "https://cats.example.com/a b",
		"https://cats.example.com/a)[x](javascript:alert(1)", "https://nodot/art", "https:///art", "javascript:alert(1)", "//cats.example.com",
		"https://cats.example.com/a?b=c", "https://cats.example.com/a\"b", "https://cats.example.com/" + strings.Repeat("a", 120)} {
		uassert.AbortsContains(t, cur, "art must be", func() { SetArt(cross(cur), bad) })
	}
	SetArt(cross(cur), "https://cats.example.com/art")
	look := strconv.FormatUint(mustCat(c).dna%kit.Looks, 10)
	uassert.Equal(t, "https://cats.example.com/art/0/"+look+".webp", TokenURI(c))
	mustCat(c).crown = 2
	uassert.Equal(t, "https://cats.example.com/art/2/"+look+".webp", TokenURI(c), "kings have their own portrait")
	uassert.True(t, strings.HasPrefix(Drawing(c), "data:image/svg+xml;base64,"), "the drawing is always there")
	page := Render("cat/" + id)
	uassert.True(t, strings.Contains(page, "](https://cats.example.com/art/2/"+look+".webp)"))
	uassert.True(t, strings.Contains(page, "](data:image/svg+xml;base64,"))
	mustCat(c).crown = 0
	SetArt(cross(cur), "")
	uassert.Equal(t, Drawing(c), TokenURI(c))
	uassert.Equal(t, "", Art())
}

func TestCatsOfAWallet(cur realm, t *testing.T) {
	h := open(cur)
	a := buy(cur, h, 700)
	h2 := open(cur)
	b, c := buy(cur, h2, 700), buy(cur, h2, 701)
	has := func(list string, id int) bool { return strings.Contains(list, `{"id":`+strconv.Itoa(id)+`,`) }
	mine := CatsOf(user(700), 0, 10)
	uassert.True(t, has(mine, a) && has(mine, b) && !has(mine, c))
	uassert.Equal(t, int64(2), BalanceOf(user(700)))
	second := CatsOf(user(700), 1, 10)
	uassert.True(t, !has(second, a) && has(second, b))
	uassert.Equal(t, "[]", CatsOf(user(700), 2, 10))
	uassert.True(t, has(CatsOf(user(700), 0, 1), a) && !has(CatsOf(user(700), 0, 1), b))
	uassert.Equal(t, "[]", CatsOf(user(702), 0, 10))

	next(cur, h2) // no projects: refunds
	settle(cur, t, h2, []int{b, c})
	testing.SetRealm(testing.NewUserRealm(user(700)))
	TransferFrom(cross(cur), user(700), user(701), b)
	mine = CatsOf(user(700), 0, 10)
	uassert.True(t, has(mine, a) && !has(mine, b))
	theirs := CatsOf(user(701), 0, 10)
	uassert.True(t, has(theirs, b) && has(theirs, c))
	uassert.Equal(t, int64(1), BalanceOf(user(700)))
}

func TestAddressesMustBeExact(cur realm, t *testing.T) {
	h := open(cur)
	c := buy(cur, h, 800)
	next(cur, h) // no projects: refunds
	settle(cur, t, h, []int{c})
	shout := address(strings.ToUpper(user(801).String()))
	uassert.True(t, shout.IsValid(), "the chain reads capitals as the same address")
	testing.SetRealm(testing.NewUserRealm(user(800)))
	uassert.AbortsWithMessage(t, cur, "invalid address", func() { TransferFrom(cross(cur), user(800), shout, c) })
	uassert.AbortsWithMessage(t, cur, "invalid address", func() { Approve(cross(cur), shout, c) })
	uassert.AbortsWithMessage(t, cur, "invalid address", func() { SetApprovalForAll(cross(cur), shout, true) })
	uassert.AbortsWithMessage(t, cur, "invalid address", func() { TransferFrom(cross(cur), user(800), address("g1nobody"), c) })
	admin = house
	testing.SetRealm(testing.NewUserRealm(house))
	uassert.AbortsWithMessage(t, cur, "invalid address", func() { SetAdmin(cross(cur), address(strings.ToUpper(house.String()))) })
	uassert.Equal(t, house.String(), House().String())
	SetAdmin(cross(cur), user(801))
	uassert.Equal(t, user(801).String(), House().String())
	admin = house

	// a permission can be taken back
	testing.SetRealm(testing.NewUserRealm(user(800)))
	Approve(cross(cur), user(802), c)
	uassert.Equal(t, user(802).String(), GetApproved(c).String())
	Approve(cross(cur), address(""), c)
	uassert.Equal(t, "", GetApproved(c).String())
	testing.SetRealm(testing.NewUserRealm(user(802)))
	uassert.AbortsContains(t, cur, "not token owner", func() { TransferFrom(cross(cur), user(800), user(803), c) })

	// an approved shop can move it, and the wallet index follows
	testing.SetRealm(testing.NewUserRealm(user(800)))
	Approve(cross(cur), user(802), c)
	testing.SetRealm(testing.NewUserRealm(user(802)))
	TransferFrom(cross(cur), user(800), user(803), c)
	uassert.Equal(t, "[]", CatsOf(user(800), 0, 10))
	uassert.True(t, strings.Contains(CatsOf(user(803), 0, 10), `{"id":`+strconv.Itoa(c)+`,`))
}

func TestNoInvisibleText(cur realm, t *testing.T) {
	c := buy(cur, open(cur), 810)
	testing.SetRealm(testing.NewUserRealm(user(810)))
	for _, bad := range []string{"Pay\u200bPal", "Mi\u200echi", "Soft\u00adhyphen", "Word\u2060joiner", "\ufeffHidden start", "Line\u2028break"} {
		uassert.AbortsContains(t, cur, "title must have", func() {
			Submit(cross(cur), c, bad, "Something useful for everyone", video(811), "")
		})
	}
	Submit(cross(cur), c, "Ñandú 日本 🐈", "Something useful for everyone", video(811), "")
}

// From one hour before entries close, tickets are for the next edition only.
func TestLastHourBelongsToTheNextEdition(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewUserRealm(user(820)))
	pay(20 * gnotUnit)
	starts, buildEnds, _ := upcoming(monthly, time.Now().Unix())
	mine := Enter(cross(cur), monthly, starts)
	x := mustHack(mustCat(mine).hackID)
	testing.SetOriginSend(chain.Coins{})
	uassert.Equal(t, buildEnds, x.buildEnds)
	sold := x.cats.Size()

	wait(x.buildEnds - lastCall + 5)
	uassert.True(t, time.Now().Unix() < x.buildEnds)
	testing.SetRealm(testing.NewUserRealm(user(821)))
	testing.SetOriginSend(chain.Coins{chain.NewCoin(denom, 20*gnotUnit)})
	uassert.AbortsContains(t, cur, "closed to new entries", func() { BuyCat(cross(cur), x.id) })
	uassert.AbortsContains(t, cur, "closed to new entries", func() { Enter(cross(cur), monthly, starts) })
	testing.SetOriginSend(chain.Coins{})
	pay(20 * gnotUnit)
	next, _, _ := upcoming(monthly, time.Now().Unix())
	uassert.True(t, next > starts)
	y := mustHack(mustCat(Enter(cross(cur), monthly, next)).hackID)
	testing.SetOriginSend(chain.Coins{})
	uassert.True(t, y.id != x.id, "the ticket went to the next edition")
	uassert.Equal(t, sold, x.cats.Size(), "so the count that moves the price was final")

	// the project of the closing edition can still be sent until the last second
	testing.SetRealm(testing.NewUserRealm(user(820)))
	Submit(cross(cur), mine, "Just in time", "Something useful for everyone", video(820), "")
}

// What is still level after the runoffs is settled by luck that the votes
// fixed. Counting them sooner or later, or in another block, changes nothing.
func TestLuckIsFixedWhenTheVoteCloses(cur realm, t *testing.T) {
	for _, late := range []int64{0, 7, 3000} {
		h, ids := fill(cur, 3)
		next(cur, h)
		x := mustHack(h)
		for i, picks := range []string{"1", "2", "0"} { // everybody level, and nobody left to vote in a runoff
			testing.SetRealm(testing.NewUserRealm(user(i)))
			Judge(cross(cur), ids[i], picks, marksFor(2), "")
		}
		best := 0
		for id := 1; id < 3; id++ {
			if luck := kit.Mix(x.luck + uint64(x.ballot)); kit.Mix(luck+uint64(id)) < kit.Mix(luck+uint64(best)) {
				best = id
			}
		}
		wait(x.roundEnd + late)
		testing.SetRealm(testing.NewUserRealm(user(0)))
		Advance(cross(cur), h)
		uassert.Equal(t, "finished", x.status.String())
		uassert.Equal(t, best, x.champion, "the champion was already decided when the vote closed")
	}
}

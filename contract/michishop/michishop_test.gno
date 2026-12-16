package michishop

import (
	"chain"
	"chain/banker"
	"strconv"
	"strings"
	"testing"
	"time"

	"gno.land/p/nt/testutils/v0"
	"gno.land/p/nt/uassert/v0"
	"gno.land/r/michihack/michihack"
)

const unit = int64(1_000_000)

var (
	ana  = testutils.TestAddress("ana")
	beto = testutils.TestAddress("beto")
	caro = testutils.TestAddress("caro")
	dana = testutils.TestAddress("dana")
	home = chain.PackageAddress("gno.land/r/michihack/michihack")
)

func balance(a address) int64 { return banker.NewReadonlyBanker().GetCoin(a, denom) }

func pay(to address, amount int64) {
	coins := chain.Coins{chain.NewCoin(denom, amount)}
	testing.IssueCoins(to, coins)
	testing.SetOriginSend(coins)
}

var plays int64 // the clock restarts in each test and the realm doesn't: every play gets its own months

func play(cur realm, who address, kind int) int {
	plays++
	testing.SkipHeights(plays * 80 * 24 * 3600 / 5)
	testing.SetRealm(testing.NewUserRealm(who))
	cal := michihack.GetCalendar()
	part := cal[strings.Index(cal, `{"kind":`+strconv.Itoa(kind)):]
	part = part[strings.Index(part, `"starts":`)+9:]
	starts, _ := strconv.ParseInt(part[:strings.Index(part, ",")], 10, 64)
	pay(home, 100*unit)
	id := michihack.Enter(cross(cur), kind, starts)
	testing.SetOriginSend(chain.Coins{})
	return id
}

// adopt plays a hackathon until the end: nobody else comes, so the money
// returns and the cat is free to go.
func adopt(cur realm, who address, kind int) int {
	id := play(cur, who, kind)
	testing.SkipHeights(32 * 24 * 3600 / 5)
	c := michihack.GetCat(id)
	c = c[strings.Index(c, `"hack":`)+7:]
	hack, _ := strconv.Atoi(c[:strings.Index(c, ",")])
	testing.SetRealm(testing.NewUserRealm(who))
	michihack.Advance(cross(cur), hack)
	michihack.Claim(cross(cur), id)
	return id
}

func put(cur realm, who address, cat int, price int64) {
	testing.SetRealm(testing.NewUserRealm(who))
	michihack.Approve(cross(cur), shop, cat)
	Sell(cross(cur), cat, price)
}

func TestSale(cur realm, t *testing.T) {
	cat := adopt(cur, ana, 0)
	testing.SetRealm(testing.NewUserRealm(ana))
	uassert.AbortsWithMessage(t, cur, "give the shop permission first", func() { Sell(cross(cur), cat, unit) })
	put(cur, ana, cat, 3*unit)
	uassert.Equal(t, ana.String(), michihack.OwnerOf(cat).String(), "it stays at home until it sells")
	uassert.True(t, strings.Contains(GetOffers(0, 10), `"price":3000000`))

	testing.SetRealm(testing.NewUserRealm(beto))
	uassert.AbortsWithMessage(t, cur, "this cat belongs to someone else", func() { Sell(cross(cur), cat, 1*unit) })
	uassert.AbortsWithMessage(t, cur, "this offer belongs to someone else", func() { Cancel(cross(cur), cat) })
	uassert.AbortsWithMessage(t, cur, "send exactly 3000000ugnot", func() { Buy(cross(cur), cat) })
	testing.SetOriginSend(chain.Coins{chain.NewCoin(denom, 2*unit)})
	uassert.AbortsWithMessage(t, cur, "send exactly 3000000ugnot", func() { Buy(cross(cur), cat) })

	had := balance(ana)
	pay(shop, 3*unit)
	Buy(cross(cur), cat)
	testing.SetOriginSend(chain.Coins{})
	uassert.Equal(t, had+3*unit, balance(ana), "all the money goes to the seller")
	uassert.Equal(t, int64(0), balance(shop), "the shop keeps nothing")
	uassert.Equal(t, beto.String(), michihack.OwnerOf(cat).String())
	uassert.Equal(t, `{"offers":[],"next":-1}`, GetOffers(0, 10))
	uassert.AbortsWithMessage(t, cur, "this cat is not on sale", func() { Buy(cross(cur), cat) })
}

func TestStaleOffers(cur realm, t *testing.T) {
	cat := adopt(cur, ana, 1)
	put(cur, ana, cat, unit)
	michihack.TransferFrom(cross(cur), ana, caro, cat) // sold somewhere else
	uassert.Equal(t, `{"offers":[],"next":-1}`, GetOffers(0, 10))
	testing.SetRealm(testing.NewUserRealm(beto))
	pay(shop, unit)
	uassert.AbortsWithMessage(t, cur, "this offer is no longer good", func() { Buy(cross(cur), cat) })
	testing.SetOriginSend(chain.Coins{})
	Cancel(cross(cur), cat) // anyone sweeps it

	put(cur, caro, cat, unit)
	uassert.True(t, strings.Contains(GetOffers(0, 10), `"cat":`))
	testing.SkipHeights(lifetime/5 + 1)
	uassert.True(t, time.Now().Unix() > 0)
	uassert.Equal(t, `{"offers":[],"next":-1}`, GetOffers(0, 10), "offers expire")
}

func TestWardrobe(cur realm, t *testing.T) {
	cat := adopt(cur, ana, 2)
	testing.SetRealm(testing.NewUserRealm(beto))
	uassert.AbortsWithMessage(t, cur, "this cat belongs to someone else", func() { Wear(cross(cur), cat) })
	testing.SetRealm(testing.NewUserRealm(ana))
	uassert.Equal(t, -1, SkinOf(ana))
	Wear(cross(cur), cat)
	uassert.Equal(t, cat, SkinOf(ana))
	michihack.TransferFrom(cross(cur), ana, beto, cat)
	uassert.Equal(t, -1, SkinOf(ana), "whoever sells the cat can't keep wearing it")
	Wear(cross(cur), -1)
	uassert.True(t, strings.Contains(Render(""), "# Michi Shop"))
}

func TestOnlyWallets(cur realm, t *testing.T) {
	testing.SetRealm(testing.NewCodeRealm("gno.land/r/evil/bot"))
	uassert.AbortsWithMessage(t, cur, "call this directly from a wallet", func() { Buy(cross(cur), 0) })
	uassert.AbortsWithMessage(t, cur, "call this directly from a wallet", func() { Sell(cross(cur), 0, unit) })
}

// A cat can't be sold while it competes, so a sale never carries an entry.
func TestCompetingCatsStayHome(cur realm, t *testing.T) {
	cat := play(cur, ana, 0)
	testing.SetRealm(testing.NewUserRealm(ana))
	michihack.Approve(cross(cur), shop, cat)
	uassert.AbortsWithMessage(t, cur, "this cat can't move yet", func() { Sell(cross(cur), cat, unit) })
	Wear(cross(cur), cat) // but it can be shown off
	uassert.Equal(t, cat, SkinOf(ana))
	Wear(cross(cur), -1)
}

func TestWornOrOnSale(cur realm, t *testing.T) {
	cat := adopt(cur, ana, 1)
	testing.SetRealm(testing.NewUserRealm(ana))
	Wear(cross(cur), cat)
	put(cur, ana, cat, unit)
	uassert.Equal(t, -1, SkinOf(ana), "selling takes it off")
	uassert.AbortsWithMessage(t, cur, "take this cat off the shop first", func() { Wear(cross(cur), cat) })
	testing.SetRealm(testing.NewUserRealm(ana))
	Cancel(cross(cur), cat)
	Wear(cross(cur), cat)
	uassert.Equal(t, cat, SkinOf(ana))
}

func TestOffersDontComeBack(cur realm, t *testing.T) {
	cat := adopt(cur, dana, 1)
	testing.SetRealm(testing.NewUserRealm(dana))
	michihack.SetApprovalForAll(cross(cur), shop, true)
	Sell(cross(cur), cat, unit)
	michihack.TransferFrom(cross(cur), dana, beto, cat)
	testing.SetRealm(testing.NewUserRealm(beto))
	michihack.TransferFrom(cross(cur), beto, dana, cat)
	uassert.False(t, mustOffer(cat).good(shop), "it left and came back")
	testing.SetRealm(testing.NewUserRealm(dana))
	Sell(cross(cur), cat, unit)
	uassert.True(t, mustOffer(cat).good(shop))
}

package michihack

import (
	"strconv"

	"gno.land/p/nt/grc721/v0"
)

// The ledger and its token stay private: handing out the token would let
// other realms build their own teller and skip the transfer lock below.

func tokenID(id int) grc721.TokenID { return grc721.TokenID(strconv.Itoa(id)) }

func ownerOf(id int) address {
	owner, err := ledger.ReadToken().OwnerOf(tokenID(id))
	must(err)
	return owner
}

func Name() string              { return ledger.ReadToken().GetName() }
func Symbol() string            { return ledger.ReadToken().GetSymbol() }
func TotalSupply() int64        { return ledger.ReadToken().TotalSupply() }
func OwnerOf(catID int) address { return ownerOf(catID) }
func TokenURI(catID int) string { return catImage(mustCat(catID)) }
func IsLocked(catID int) bool   { return mustCat(catID).lockReason() != "" }

func BalanceOf(owner address) int64 {
	n, err := ledger.ReadToken().BalanceOf(owner)
	must(err)
	return n
}

// lockReason explains why a cat can't move, or is empty when it can.
//
// A ticket may be resold until it carries a project. It stays put while votes
// are open, so a vote can't be bought halfway, and until its money is claimed,
// so nobody sells a cat that looks full and empties it first.
func (c *cat) lockReason() string {
	h := mustHack(c.hackID)
	switch {
	case h.status == building && h.kings != nil:
		return "a seat among kings can't change hands"
	case h.status == building && c.project >= 0:
		return "this cat already entered a project"
	case h.status == judging:
		return "this cat is judging"
	case c.due(h) > 0:
		return "claim this cat's money first"
	}
	return ""
}

func TransferFrom(cur realm, from, to address, catID int) {
	noCoins(cur)
	c := mustCat(catID)
	if why := c.lockReason(); why != "" {
		panic(why)
	}
	h := mustHack(c.hackID)
	onSale := h.status == building
	if onSale {
		h.mustBeFirst(to)
	}
	must(ledger.TransferFrom(cur.Previous().Address(), from, to, tokenID(catID)))
	c.moves++
	if onSale {
		h.owners.Remove(from.String())
		h.owners.Set(to.String(), true)
	}
}

// mustBeFirst keeps it to one cat per wallet in each hackathon, so nobody
// votes for their own project with a second cat.
func (h *hack) mustBeFirst(who address) {
	if h.owners.Has(who.String()) {
		panic("one cat per wallet in each hackathon")
	}
}

func Approve(cur realm, to address, catID int) {
	noCoins(cur)
	must(ledger.Approve(cur.Previous().Address(), to, tokenID(catID)))
}

func SetApprovalForAll(cur realm, operator address, approved bool) {
	noCoins(cur)
	must(ledger.SetApprovalForAll(cur.Previous().Address(), operator, approved))
}

// GetApproved returns the address allowed to move this one cat, or nothing.
func GetApproved(catID int) address {
	mustCat(catID)
	to, err := ledger.ReadToken().GetApproved(tokenID(catID))
	if err != nil {
		return ""
	}
	return to
}

func IsApprovedForAll(owner, operator address) bool {
	return ledger.ReadToken().IsApprovedForAll(owner, operator)
}

// CanMove tells whether an address could hand this cat over, lock aside. Shops
// use it to list only what they can deliver.
func CanMove(spender address, catID int) bool {
	owner := ownerOf(catID)
	return spender == owner || GetApproved(catID) == spender || IsApprovedForAll(owner, spender)
}

// Practice mode: the whole game inside the browser, for a site published without
// a contract. Pretend money, invented rivals, the same rules and the same data
// shapes as the contract (judge.gno, calendar.gno, payout.gno), so every page
// works on it without knowing. Nothing here ever touches a network.
import { crownOf, traitsOf, type Cat, type Edition, type Hack, type Note, type Offer, type Project } from './chain'

export const ME = 'g1practice00000000000000000000000000000'
const KEY = 'michi:practice:7', GNOT = 1e6
/** Looks without the sky, as kit.Looks: the sky is the planet, dna = look + LOOKS * sky. */
const LOOKS = 8 * 3 * 6 * 4 * 4 * 4
const SEATS = 9, PICKS = 3, FINALISTS = 10, RUNOFFS = 3, CHAMPION = 70

type Kitty = Omit<Cat, 'due' | 'lock' | 'traits' | 'kind' | 'status' | 'duels'>
type Room = Omit<Hack, 'cats' | 'projects' | 'alive' | 'now' | 'ballots'> & {
  cats: Kitty[]; projects: (Project & { taste: number; points: number; seen: number; prior: number; order: number })[]; sent: number
  alive: number[]; safe: number[]; finalists: number[]; delay: number; complete: number
  mine: Record<number, number[]>; notes: (Note & { project: number })[]; voted: number
}
type World = { skip: number; balance: number; rooms: Room[]; nextCat: number; offers: { cat: number; price: number; seller: string }[]; skin: number }

const ideas: [string, string, string][] = [
  ['Litterbox', 'A sandbox that replays any failed transaction and shows the exact line that broke.', 'YE7VzlLtp-4'],
  ['Purrmit', 'Spending limits you can read: approve one purchase, not forever.', 'eRsGyueVLvQ'],
  ['Nine Lives', 'Social recovery for wallets. Three friends can bring back your account.', 'R6MlUcmOul8'],
  ['Scratchpost', 'A public wall where maintainers pin small paid tasks and pay on merge.', 'WhWc3b3KhnY'],
  ['Hairball', 'Finds the storage your realm forgot to delete.', 'TLkA0RELQ1g'],
  ['Catnap', 'Scheduled payments for rent and salaries, with one button to pause them all.', 'mN0zPOpADL4'],
  ['Whisker Feed', 'A newsletter where readers own their subscription and can resell it.', 'u9lj-c29dxI'],
  ['Red Dot', 'A two player reflex game where nobody can cheat.', 'UXqq0ZvbOnk'],
  ['Tuna Split', 'Shared bills for group trips, settled in one transfer.', 'pKmSdY56VtY'],
  ['Meowrse', 'Encrypted notes between two addresses.', 'Y-rmzh0PI3c'],
  ['Pawprint', 'Proof that a document existed on a date, without uploading it.', '_cMxraX_5RE'],
  ['Loaf', 'Savings circles where late members lose their turn, not their money.', 'Z4C82eyhwgU'],
]
const advice = ['Clear problem. Add a demo without a wallet.', 'I would use this today.', 'Good idea, but explain who pays for it.', 'Open with one concrete example.', '']

let world: World | undefined
const dice = (n: number) => Math.floor(Math.random() * n)
const shuffled = <T,>(a: T[]) => a.map((x) => [Math.random(), x] as const).sort((x, y) => x[0] - y[0]).map((x) => x[1])
const fail = (why: string): never => { throw new Error(why) }

function load(): World {
  if (world) return world
  try { world = JSON.parse(localStorage.getItem(KEY)!) ?? undefined } catch { /* private window or old data */ }
  return (world ??= { skip: 0, balance: 100 * GNOT, rooms: [], nextCat: 0, offers: [], skin: -1 })
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(world)) } catch { /* it lasts until the page closes */ }
  dispatchEvent(new Event('michi:reload'))
}

export const now = () => Date.now() / 1000 + load().skip
export const balance = () => load().balance
export const fund = () => { load().balance += 100 * GNOT; save() }
export const reset = () => { world = undefined; try { localStorage.removeItem(KEY) } catch { /* nothing kept */ } save() }

/** A look nobody has, under the sky of the planet where it was born. */
function adopt(r: Room, owner: string): Kitty {
  const w = load(), taken = new Set(w.rooms.flatMap((x) => x.cats.map((c) => Number(c.dna) % LOOKS)))
  let look = dice(LOOKS)
  while (taken.size < LOOKS && taken.has(look)) look = (look + 1) % LOOKS
  const sky = r.kind >= 0 && r.kind <= 2 ? r.kind : 3
  const c: Kitty = { id: w.nextCat++, hack: r.id, seat: r.cats.length, owner, dna: String(look + LOOKS * sky), project: -1, judged: 0, voted: 0, moves: 0, prize: 0, claimed: false, crown: 0 }
  r.cats.push(c)
  r.pot += r.price
  r.price += r.step
  return c
}

function enter(r: Room, c: Kitty, title: string, about: string, video: string, code: string) {
  const old = r.projects[c.project]
  if (r.projects.some((p) => p.video === video && p !== old)) fail('this video is already in this hackathon')
  r.sent++ // a tie nobody could break goes to the final version that came in first, as in the contract
  if (old) return void Object.assign(old, { title, about, video, code, order: r.sent })
  c.project = r.projects.length
  r.projects.push({ id: c.project, cat: c.id, dna: c.dna, title, about, video, code, hidden: false, out: 0, score: 0, prize: 0, champion: false, taste: Math.random(), points: 0, seen: 0, prior: 0, order: r.sent })
}

/** Opens the room of an edition with some rivals already in it. */
function open(e: Edition): Room {
  const w = load(), crew = [13, 9, 6][e.kind], videos = [12, 7, 4][e.kind]
  const r: Room = {
    id: w.rooms.length, title: `${['Daily', 'Weekly', 'Monthly'][e.kind]} #${1 + w.rooms.filter((x) => x.kind === e.kind).length}`, about: '', organizer: ME,
    status: 'building', price: e.price, basePrice: e.price, step: e.step, deposit: e.deposit, feeBps: 0, pot: 0, sent: 0, kind: e.kind, kings: false, starts: e.starts, buildEnds: e.buildEnds, slot: e.slot,
    roundStart: 0, roundEnd: 0, tie: 0, seats: 0, ballot: 0, round: 0, final: false, champion: -1, sponsors: [], cats: [], projects: [], alive: [], safe: [], finalists: [], delay: 0, complete: 0, mine: {}, notes: [], voted: 0,
  }
  w.rooms.push(r)
  const picks = shuffled(ideas)
  for (let i = 0; i < crew; i++) {
    const c = adopt(r, `g1rival${i}`)
    if (i < videos) enter(r, c, ...picks[i], '')
  }
  return r
}

// ---------------------------------------------------------------- judge.gno

const slotStart = (r: Room) => r.buildEnds + r.delay + (r.round - 1) * r.slot

function startRound(r: Room, ids: number[]) {
  r.round++
  r.tie = 0
  r.complete = 0
  r.safe = []
  r.final = ids.length <= FINALISTS
  r.seats = r.final ? 1 : Math.max(Math.floor(ids.length / 10), FINALISTS)
  if (r.final) r.finalists = ids
  openBallot(r, ids, slotStart(r), slotStart(r) + r.slot / 2)
}

function startRunoff(r: Room, ids: number[]) {
  r.tie++
  const from = slotStart(r) + r.slot - Math.floor(r.slot / 2 ** r.tie)
  openBallot(r, ids, from, r.tie < RUNOFFS ? from + Math.floor(r.slot / 2 ** (r.tie + 1)) : slotStart(r) + r.slot)
}

/** A late start comes out of the vote; a very late one moves the rest of the calendar. */
function openBallot(r: Room, ids: number[], from: number, to: number) {
  const length = to - from, t = now()
  if (t > from + Math.floor(length / 4)) {
    r.delay += t + length - from
    from = t + length
    to = from + length
  } else if (t > from) from = t
  r.roundStart = from
  r.roundEnd = to
  r.ballot++
  r.voted = 0
  r.alive = ids
  r.mine = {}
  for (const c of r.cats) if (c.owner === ME) r.mine[c.id] = assignment(r, c)
}

/** All of them when ten or fewer remain, nine at random otherwise; never its own, and nothing while its project is in a runoff. */
function assignment(r: Room, c: Kitty) {
  if (r.tie > 0 && r.alive.includes(c.project)) return []
  return (r.alive.length <= FINALISTS ? r.alive : shuffled(r.alive).slice(0, SEATS)).filter((id) => id !== c.project)
}

/** Votes per judge: one per seat, three at most, always fewer than the projects given. */
const picksOf = (r: Room, assigned: number) => { const n = Math.min(PICKS, r.seats); return assigned <= n ? assigned - 1 : n }
const rate = (points: number, seen: number, picks: number) => Math.floor(((points * SEATS + 2 * picks) * 1_000_000) / ((seen + 2) * SEATS))

function vote(r: Room, c: Kitty, seen: number[], picks: number[], marks: number[], notes: string[]) {
  if (!r.tie) seen.forEach((id, i) => r.notes.push({ project: id, round: r.round, seat: c.seat, marks: marks[i], text: notes[i] ?? '' }))
  for (const id of seen) r.projects[id].seen++
  for (const id of picks) r.projects[id].points++
  c.voted = r.ballot
  r.voted++
  if (!r.tie && c.judged === r.round - 1) { c.judged++; r.complete++ }
}

function closeBallot(r: Room) {
  if (r.voted === 0 && r.tie === 0) { r.status = 'refunding'; return }
  const n = r.alive.length, rank = r.alive.map((id) => r.projects[id])
  for (const p of rank) {
    p.score = n > FINALISTS ? rate(p.points, p.seen, picksOf(r, SEATS)) : p.points
    if (!r.tie && !r.final) p.prior = p.score
  }
  rank.sort((a, b) => b.score - a.score || b.prior - a.prior || a.order - b.order)
  const line = rank[r.seats - 1].score
  let from = r.seats - 1, to = r.seats
  while (from > 0 && rank[from - 1].score === line) from--
  while (to < n && rank[to].score === line) to++
  let tied = to > r.seats
  if (!tied || r.tie === RUNOFFS || r.voted === 0 || r.cats.length - (to - from) === 0) { from = to = r.seats; tied = false }
  const through = rank.slice(0, from).map((p) => p.id), contenders = rank.slice(from, to).map((p) => p.id)
  rank.forEach((p, i) => { if (i >= to && !r.final) p.out = r.round; p.points = p.seen = 0 })
  if (tied) {
    r.safe.push(...through)
    r.seats -= from
    startRunoff(r, contenders)
  } else if (r.final) finish(r, through[0])
  else startRound(r, [...through, ...r.safe])
}

/** judge.gno finish: 70% of everything to the champion; the other finalists split the 30% left after the house share. */
function finish(r: Room, champion: number) {
  const total = r.pot + (r.cats.length - r.complete) * r.deposit, fee = Math.floor((total * r.feeBps) / 10000), n = r.finalists.length
  const each = Math.floor((total - fee - Math.floor((total * CHAMPION) / 100)) / (n - 1))
  for (const id of r.finalists) {
    const p = r.projects[id], c = r.cats.find((x) => x.id === p.cat)!
    p.champion = id === champion
    p.prize = c.prize = p.champion ? total - fee - each * (n - 1) : each
    c.crown = p.champion ? crownOf(r.kind) : 0
  }
  r.champion = champion
  r.status = 'finished'
}

function advance(r: Room) {
  if (r.status === 'building') {
    if (now() < r.buildEnds) fail('projects can still be submitted')
    if (r.projects.length < 3) { r.status = 'refunding'; return }
    r.status = 'judging'
    return startRound(r, r.projects.map((p) => p.id))
  }
  if (r.status !== 'judging') fail('this hackathon is over')
  if (now() < r.roundEnd) fail('this round is still open')
  for (const c of r.cats) { // the rivals vote by taste, with some noise
    if (c.owner === ME || c.voted === r.ballot || Math.random() < 0.06) continue
    const seen = assignment(r, c)
    if (!seen.length) continue
    const like = new Map(seen.map((id) => [id, r.projects[id].taste + Math.random()]))
    vote(r, c, seen, [...seen].sort((a, b) => like.get(b)! - like.get(a)!).slice(0, picksOf(r, seen.length)),
      seen.map((id) => [0, 1, 2, 3, 4, 5].reduce((m, b) => (Math.random() < 0.35 + r.projects[id].taste * 0.55 ? m | (1 << b) : m), 0)), seen.map(() => (dice(3) ? '' : advice[dice(advice.length)])))
  }
  closeBallot(r)
}

const ends = (r: Room) => (r.status === 'building' ? r.buildEnds : r.roundEnd)
const isMine = (r: Room) => r.cats.some((c) => c.owner === ME)

/** Rooms without the visitor run by themselves. */
function settle() {
  for (const r of load().rooms) while (!isMine(r) && (r.status === 'building' || r.status === 'judging') && now() >= ends(r)) {
    advance(r)
  }
}

/** The hackathon the visitor is playing, to move its clock forward. */
export const playing = () => load().rooms.filter((r) => isMine(r) && (r.status === 'building' || r.status === 'judging')).sort((a, b) => ends(a) - ends(b))[0]
export const pendingVote = (r: Room) => r.status === 'judging' && now() < r.roundEnd && r.cats.some((c) => c.owner === ME && c.voted !== r.ballot && r.mine[c.id]?.length)
/** Jumps to the next stage and answers the page where it goes on. */
export function skip() {
  const r = playing()
  if (!r) return '#/'
  const to = (t: number) => { load().skip += Math.max(0, t - now() + 1) }
  to(ends(r))
  advance(r)
  if (r.status === 'judging') to(r.roundStart)
  settle()
  sellMine()
  save()
  return r.status === 'judging' ? '#/judge' : `#/hack/${r.id}`
}

/** Plays the previous hackathons at once, so the shop opens with some cats. */
function stock(editions: Edition[]) {
  load().offers = editions.flatMap((e) => past(e))
}
function past(e: Edition) {
  const ago = e.ends - e.starts, r = open({ ...e, starts: e.starts - ago, buildEnds: e.buildEnds - ago })
  for (r.buildEnds = Math.min(r.buildEnds, now()); r.status === 'building' || r.status === 'judging'; r.roundEnd = 0) advance(r)
  for (const c of r.cats) c.claimed = true
  const pick = [...r.cats.filter((c) => c.crown), ...shuffled(r.cats.filter((c) => !c.crown)).slice(0, [8, 6, 4][e.kind])]
  return pick.map((c) => ({ cat: c.id, price: c.crown ? [25, 60, 150][e.kind] * GNOT : (2 + dice(22)) * 1e5, seller: c.owner }))
}
/** Somebody always likes a cheap cat. */
function sellMine() {
  const w = load()
  w.offers = w.offers.filter((o) => {
    const c = find(o.cat)
    if (o.seller !== ME || o.price > (c.crown ? 40 : 5) * GNOT) return true
    c.owner = 'g1rival0'
    c.moves++
    w.balance += o.price
    return false
  })
}
const find = (id: number) => load().rooms.flatMap((r) => r.cats).find((c) => c.id === id) ?? fail('cat not found')
export const getCat = (id: number) => catView(load().rooms.find((r) => r.cats.some((c) => c.id === id))!, find(id))
export const getOffers = (): Offer[] => load().offers.map((o) => ({ cat: getCat(o.cat), price: o.price, ends: now() + 30 * 864e2 }))
export const getSkin = (owner: string) => (owner === ME && load().skin >= 0 && find(load().skin).owner === ME ? getCat(load().skin) : undefined)

// ---------------------------------------------------------------- what the contract answers

const room = (id: number) => load().rooms[id] ?? fail('hackathon not found')
const catView = (r: Room, c: Kitty): Cat => {
  const due = c.claimed ? 0 : r.status === 'finished' ? c.prize + (c.judged === r.round ? r.deposit : 0) : r.status === 'refunding' ? r.basePrice + r.step * c.seat + r.deposit : 0
  const lock = r.status === 'building' || r.status === 'judging' ? 'this cat is competing, it can move when its hackathon ends' : due ? "claim this cat's money first" : ''
  return { ...c, kind: r.kind, status: r.status, duels: 0, due, traits: traitsOf(c.dna), lock }
}
export function getHack(id: number): Hack {
  const { cats, projects, alive, safe: _, finalists: __, delay: ___, complete: ____, mine: _____, notes: ______, voted, ...r } = room(id)
  return { ...r, cats: cats.length, projects: projects.length, alive: alive.length, ballots: voted, now: now() }
}
export const getHacks = () => load().rooms.map((r) => getHack(r.id)).reverse()
export function getCalendar(editions: Edition[]) {
  if (!load().rooms.length) stock(editions)
  const fresh = editions.map((e) => ({ ...e, hack: (load().rooms.find((r) => r.kind === e.kind && r.starts === e.starts) ?? open(e)).id }))
  settle()
  return fresh
}
export const getProjects = (id: number): Project[] => room(id).projects.map(({ taste: _, points: __, seen: ___, prior: ____, order: _____, ...p }) => p)
export const getProject = (id: number, p: number) => room(id).projects[p] ?? fail('project not found')
export const getFeedback = (id: number, p: number): Note[] => room(id).notes.filter((n) => n.project === p)
export const getCats = (id: number) => room(id).cats.map((c) => catView(room(id), c))
export const getMyCats = () => load().rooms.flatMap((r) => r.cats.filter((c) => c.owner === ME).map((c) => catView(r, c)))
export function getAssignment(cat: number): Project[] {
  const r = load().rooms.find((x) => x.cats.some((c) => c.id === cat)) ?? fail('cat not found')
  return (r.mine[cat] ?? []).map((id) => r.projects[id])
}

export function call(func: string, args: string[]) {
  const w = load(), n = args.map(Number)
  const owned = (id: number) => { for (const r of w.rooms) for (const c of r.cats) if (c.id === id && c.owner === ME) return { r, c }; return fail('this cat belongs to someone else') }
  const own = () => owned(n[0])
  const pay = (amount: number) => { if (w.balance < amount) fail('insufficient funds'); w.balance -= amount }
  if (func === 'Enter' || func === 'BuyCat') {
    const r = func === 'BuyCat' ? room(n[0]) : w.rooms.find((x) => x.kind === n[0] && x.starts === n[1]) ?? fail('hackathon not found')
    if (r.status !== 'building' || now() >= r.buildEnds) fail('closed to new entries')
    if (r.kind >= 0 && now() > r.buildEnds - 3600) fail('closed to new entries') // the last hour is for the next edition
    if (r.cats.some((c) => c.owner === ME)) fail('one cat per wallet in each hackathon')
    pay(r.price + r.deposit)
    adopt(r, ME)
  } else if (func === 'Submit') {
    const { r, c } = own()
    if (r.status !== 'building' || now() >= r.buildEnds) fail('closed to new entries')
    enter(r, c, args[1], args[2], args[3], args[4])
  } else if (func === 'Judge') {
    const { r, c } = own()
    if (r.status !== 'judging' || now() < r.roundStart || now() >= r.roundEnd) fail('there is no open round')
    if (c.voted === r.ballot) fail('this cat already voted in this round')
    const seen = r.mine[c.id] ?? [], want = picksOf(r, seen.length), picks = args[1].split(',').map(Number)
    if (!seen.length) fail("tied projects don't vote in their own runoff")
    if (picks.length !== want) fail(`choose exactly ${want}`)
    if (picks.some((id) => !seen.includes(id))) fail('you can only choose projects assigned to you')
    if (new Set(picks).size !== want) fail('choose different projects')
    if (r.tie && (args[2] || args[3])) fail("runoffs don't take feedback")
    const marks = r.tie ? [] : args[2].split(',').map(Number), notes = args[3] ? args[3].split('\n') : []
    if (!r.tie && (marks.length !== seen.length || marks.some((m) => !(m >= 0 && m < 64)))) fail(`mark the notebook for each of your ${seen.length} projects`)
    if (notes.length && notes.length !== seen.length) fail(`write one line for each of your ${seen.length} projects, even if it's empty`)
    if (notes.some((t) => t && ([...t].length < 10 || [...t].length > 280 || t.trim() !== t))) fail('feedback must have between 10 and 280 plain characters, without spaces at the ends')
    vote(r, c, seen, picks, marks, notes)
  } else if (func === 'Advance') advance(room(n[0]))
  else if (func === 'Claim') {
    const { r, c } = own()
    w.balance += catView(r, c).due || fail('nothing to claim')
    c.claimed = true
  } else if (func === 'Sponsor') {
    if (room(n[0]).status !== 'building' || now() >= room(n[0]).buildEnds) fail('closed to new entries')
    if (n[2] < GNOT) fail('the minimum contribution is 1 GNOT')
    pay(n[2])
    room(n[0]).pot += n[2]
    room(n[0]).sponsors.push({ name: args[1], amount: n[2], refunded: false })
  } else if (func === 'RefundSponsor') {
    const x = room(n[0]).sponsors[n[1]]
    w.balance += x.amount
    x.refunded = true
  } else if (func === 'Sell') {
    if (catView(own().r, own().c).lock) fail("this cat can't move yet")
    if (w.skin === n[0]) w.skin = -1
    w.offers = [...w.offers.filter((o) => o.cat !== n[0]), { cat: own().c.id, price: n[1], seller: ME }]
  } else if (func === 'Cancel') w.offers = w.offers.filter((o) => o.cat !== n[0])
  else if (func === 'Wear') {
    if (w.offers.some((o) => o.cat === n[0] && o.seller === ME)) fail('take this cat off the shop first')
    w.skin = n[0]
  }
  else if (func === 'Buy') {
    const o = w.offers.find((x) => x.cat === n[0]) ?? fail('this cat is not on sale')
    pay(o.price)
    find(o.cat).owner = ME
    find(o.cat).moves++
    w.offers = w.offers.filter((x) => x !== o)
  } else if (func === 'TransferFrom') {
    const { r, c } = owned(n[2])
    const why = catView(r, c).lock
    if (why) fail(why)
    c.owner = args[1]
    c.moves++
  }
  save()
}

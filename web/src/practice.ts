// Practice mode: the whole game inside the browser, for a site published without
// a contract. Pretend money, invented rivals, the same rules and the same data
// shapes as the contract, so every page works on it without knowing. Ties are
// settled at once, without runoffs. Nothing here ever touches a network.
import { crownOf, traitsOf, type Cat, type Edition, type Hack, type Note, type Offer, type Project } from './chain'

export const ME = 'g1practice00000000000000000000000000000'
const KEY = 'michi:practice:5', GNOT = 1e6
const LOOKS = 8 * 3 * 6 * 4 * 4 * 4 * 4

type Kitty = Omit<Cat, 'due' | 'lock' | 'traits' | 'kind'>
type Room = Omit<Hack, 'cats' | 'projects' | 'alive' | 'now' | 'ballots'> & {
  cats: Kitty[]; projects: (Project & { taste: number; points: number; seen: number })[]
  alive: number[]; mine: Record<number, number[]>; notes: (Note & { project: number })[]; voted: number
}
type World = { skip: number; balance: number; rooms: Room[]; nextCat: number; offers: { cat: number; price: number; seller: string }[]; skin: number }

const ideas: [string, string, string][] = [
  ['Litterbox', 'A sandbox that replays any failed transaction and shows the exact line that broke.', 'aqz-KE-bpKQ'],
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

function adopt(r: Room, owner: string): Kitty {
  const w = load(), taken = new Set(r.cats.map((c) => Number(BigInt(c.dna) % BigInt(LOOKS / 4))))
  let dna = dice(LOOKS)
  while (taken.has(dna % (LOOKS / 4))) dna = dice(LOOKS)
  const c: Kitty = { id: w.nextCat++, hack: r.id, seat: r.cats.length, owner, dna: String(dna), project: -1, judged: 0, voted: 0, prize: 0, claimed: false, crown: 0 }
  r.cats.push(c)
  r.pot += r.price
  r.price += r.step
  return c
}

function enter(r: Room, c: Kitty, title: string, about: string, video: string, code: string) {
  const old = r.projects[c.project]
  if (r.projects.some((p) => p.video === video && p !== old)) fail('this video is already in this hackathon')
  if (old) return void Object.assign(old, { title, about, video, code })
  c.project = r.projects.length
  r.projects.push({ id: c.project, cat: c.id, dna: c.dna, title, about, video, code, hidden: false, out: 0, score: 0, prize: 0, champion: false, taste: Math.random(), points: 0, seen: 0 })
}

/** Opens the room of an edition with some rivals already in it. */
function open(e: Edition): Room {
  const w = load(), crew = [13, 9, 6][e.kind], videos = [12, 7, 4][e.kind]
  const r: Room = {
    id: w.rooms.length, title: `${['Daily', 'Weekly', 'Monthly'][e.kind]} #${1 + w.rooms.filter((x) => x.kind === e.kind).length}`, about: '', organizer: ME,
    status: 'building', price: e.price, basePrice: e.price, step: e.step, deposit: e.deposit, feeBps: 0, pot: 0, kind: e.kind, kings: false, starts: e.starts, buildEnds: e.buildEnds, slot: e.slot,
    roundStart: 0, roundEnd: 0, tie: 0, seats: 0, ballot: 0, round: 0, final: false, champion: -1, sponsors: [], cats: [], projects: [], alive: [], mine: {}, notes: [], voted: 0,
  }
  w.rooms.push(r)
  const picks = shuffled(ideas)
  for (let i = 0; i < crew; i++) {
    const c = adopt(r, `g1rival${i}`)
    if (i < videos) enter(r, c, ...picks[i], '')
  }
  return r
}

function startRound(r: Room, alive: number[]) {
  r.round++
  r.ballot++
  r.alive = alive
  r.final = alive.length <= 10
  r.seats = r.final ? 1 : 10
  r.roundStart = Math.max(now(), r.buildEnds + (r.round - 1) * r.slot)
  r.roundEnd = r.roundStart + r.slot / 2
  r.voted = 0
  r.mine = {}
  for (const p of r.projects) p.points = p.seen = 0
  for (const c of r.cats) if (c.owner === ME) r.mine[c.id] = draw(r, c)
}
const draw = (r: Room, c: Kitty) => shuffled(r.alive.filter((id) => id !== c.project)).slice(0, 9)

function vote(r: Room, c: Kitty, seen: number[], picks: number[], marks: number[], notes: string[]) {
  seen.forEach((id, i) => {
    r.projects[id].seen++
    r.notes.push({ project: id, round: r.round, seat: c.seat, marks: marks[i], text: notes[i] ?? '' })
  })
  picks.forEach((id, i) => { r.projects[id].points += 3 - i })
  if (c.judged === r.round - 1) c.judged++
  c.voted = r.ballot
  r.voted++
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
    if (c.owner === ME || Math.random() < 0.06) continue
    const seen = draw(r, c), like = new Map(seen.map((id) => [id, r.projects[id].taste + Math.random()]))
    vote(r, c, seen, [...seen].sort((a, b) => like.get(b)! - like.get(a)!).slice(0, 3),
      seen.map((id) => [0, 1, 2, 3, 4, 5].reduce((m, b) => (Math.random() < 0.35 + r.projects[id].taste * 0.55 ? m | (1 << b) : m), 0)), seen.map(() => (dice(3) ? '' : advice[dice(advice.length)])))
  }
  const rank = r.alive.map((id) => r.projects[id]).sort((a, b) => (b.points * 3 + 4) / (b.seen * 9 + 18) - (a.points * 3 + 4) / (a.seen * 9 + 18) || a.id - b.id)
  if (!r.final) {
    for (const p of rank.slice(10)) p.out = r.round
    return startRound(r, rank.slice(0, 10).map((p) => p.id))
  }
  const total = r.pot + r.cats.filter((c) => c.judged < r.round).length * r.deposit
  const each = Math.floor((total - Math.floor(total * 0.7)) / (rank.length - 1))
  rank.forEach((p, i) => {
    p.prize = i ? each : total - each * (rank.length - 1)
    p.champion = !i
    const c = r.cats.find((x) => x.id === p.cat)!
    c.prize = p.prize
    c.crown = i ? 0 : crownOf(r.kind)
  })
  r.champion = rank[0].id
  r.status = 'finished'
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
export const pendingVote = (r: Room) => r.status === 'judging' && now() < r.roundEnd && r.cats.some((c) => c.owner === ME && c.voted !== r.ballot)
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
  const pick = [r.cats.find((c) => c.crown)!, ...shuffled(r.cats.filter((c) => !c.crown)).slice(0, [8, 6, 4][e.kind])]
  return pick.map((c, i) => ({ cat: c.id, price: i ? (2 + dice(22)) * 1e5 : [25, 60, 150][e.kind] * GNOT, seller: c.owner }))
}
/** Somebody always likes a cheap cat. */
function sellMine() {
  const w = load()
  w.offers = w.offers.filter((o) => {
    const c = find(o.cat)
    if (o.seller !== ME || o.price > (c.crown ? 40 : 5) * GNOT) return true
    c.owner = 'g1rival0'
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
  return { ...c, kind: r.kind, due, traits: traitsOf(c.dna), lock: r.status === 'building' || r.status === 'judging' || due ? 'busy' : '' }
}
export function getHack(id: number): Hack {
  const { cats, projects, alive, mine: _, notes: __, voted, ...r } = room(id)
  return { ...r, cats: cats.length, projects: projects.length, alive: alive.length, ballots: voted, now: now() }
}
export const getHacks = () => load().rooms.map((r) => getHack(r.id)).reverse()
export function getCalendar(editions: Edition[]) {
  if (!load().rooms.length) stock(editions)
  const fresh = editions.map((e) => ({ ...e, hack: (load().rooms.find((r) => r.kind === e.kind && r.starts === e.starts) ?? open(e)).id }))
  settle()
  return fresh
}
export const getProjects = (id: number): Project[] => room(id).projects
export const getProject = (id: number, p: number) => room(id).projects[p] ?? fail('project not found')
export const getFeedback = (id: number, p: number): Note[] => room(id).notes.filter((n) => n.project === p)
export const getCats = (id: number) => room(id).cats.map((c) => catView(room(id), c))
export const getMyCats = () => load().rooms.flatMap((r) => r.cats.filter((c) => c.owner === ME).map((c) => catView(r, c))).reverse()
export function getAssignment(cat: number): Project[] {
  const r = load().rooms.find((x) => x.cats.some((c) => c.id === cat)) ?? fail('cat not found')
  return (r.mine[cat] ?? []).map((id) => r.projects[id])
}

export function call(func: string, args: string[]) {
  const w = load(), n = args.map(Number)
  const own = () => { for (const r of w.rooms) for (const c of r.cats) if (c.id === n[0] && c.owner === ME) return { r, c }; return fail('cat not found') }
  const pay = (amount: number) => { if (w.balance < amount) fail('insufficient funds'); w.balance -= amount }
  if (func === 'Enter' || func === 'BuyCat') {
    const r = func === 'BuyCat' ? room(n[0]) : w.rooms.find((x) => x.kind === n[0] && x.starts === n[1]) ?? fail('hackathon not found')
    if (r.status !== 'building' || now() >= r.buildEnds) fail('closed to new entries')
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
    vote(r, c, r.mine[c.id], args[1].split(',').map(Number), args[2].split(',').map(Number), args[3] ? args[3].split('\n') : [])
  } else if (func === 'Advance') advance(room(n[0]))
  else if (func === 'Claim') {
    const { r, c } = own()
    w.balance += catView(r, c).due || fail('nothing to claim')
    c.claimed = true
  } else if (func === 'Sponsor') {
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
    w.offers = w.offers.filter((x) => x !== o)
  } else if (func === 'TransferFrom') {
    for (const r of w.rooms) for (const c of r.cats) if (c.id === n[2]) c.owner = args[1]
  }
  save()
}

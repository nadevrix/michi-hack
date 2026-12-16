// Everything the site knows comes straight from the contract. There is no server.
import * as practice from './practice'

const env = import.meta.env
/** Practice mode: everything runs in the browser and no network is touched. It is all a site without a contract has, and ?practice asks for it anywhere. */
export const LIVE = !env.PROD || !!env.VITE_REALM
export const PREVIEW = !LIVE || new URLSearchParams(location.search).has('practice')
// The local chain is only a default while developing. A visitor's own computer is never queried.
const local = (url: string) => (env.PROD ? '' : url)
export const RPC: string = env.VITE_RPC ?? local('http://127.0.0.1:26657')
export const CHAIN: string = env.VITE_CHAIN ?? local('dev')
export const REALM: string = env.VITE_REALM ?? local('gno.land/r/michihack/michihack')
/** The second-hand shop, published next to the contract. Empty while it isn't. */
export const SHOP: string = env.VITE_SHOP ?? local(REALM.replace(/michihack$/, 'michishop'))
export const hasShop = PREVIEW || !!SHOP
export const EXPLORER: string = env.VITE_GNOWEB ?? local('http://127.0.0.1:8888')

// The same dates as upcoming() in calendar.gno.
function previewCalendar(): Edition[] {
  const H = 3600, D = 24 * H, now = Math.floor(practice.now())
  const period = (kind: number, at: number): [number, number] => {
    const days = Math.floor(at / D), t = new Date(at * 1000), month = (m: number) => Date.UTC(t.getUTCFullYear(), m, 1) / 1000
    if (kind === 0) return [days * D, (days + 1) * D]
    if (kind === 1) { const monday = (days - ((days + 3) % 7)) * D; return [monday, monday + 7 * D] }
    return [month(t.getUTCMonth()), month(t.getUTCMonth() + 1)]
  }
  return [[2 * H, 1, 0.1], [4 * H, 2, 0.1], [D, 5, 0.2]].map(([slot, gnots, step], kind) => {
    let [starts, ends] = period(kind, now)
    if (now > ends - 3 * slot - H) [starts, ends] = period(kind, ends)
    return { kind, hack: -1, about: '', price: gnots * 1e6, step: step * 1e6, deposit: gnots * 1e6, starts, buildEnds: ends - 3 * slot, ends, slot }
  })
}

export type Sponsor = { name: string; amount: number; refunded: boolean }
export type Hack = {
  id: number; title: string; about: string; organizer: string
  status: 'building' | 'judging' | 'finished' | 'refunding'
  price: number; basePrice: number; step: number; deposit: number; feeBps: number; pot: number
  cats: number; projects: number; kind: number; kings: boolean; starts: number; buildEnds: number; slot: number
  roundStart: number; roundEnd: number; tie: number; seats: number; ballot: number
  round: number; final: boolean; ballots: number; alive: number; champion: number; now: number
  sponsors: Sponsor[]
}
/** The edition of a format that takes entries now; hack is -1 until someone opens it. */
export type Edition = {
  kind: number; hack: number; about: string; price: number; step: number; deposit: number
  starts: number; buildEnds: number; ends: number; slot: number
}
export type Project = {
  id: number; cat: number; dna: string; title: string; about: string
  video: string; code: string // a YouTube id and "owner/name" on GitHub, never links
  hidden: boolean // the house covered its text; the video can still be watched
  out: number; score: number; prize: number; champion: boolean
}
export type Traits = { fur: number; eyes: number; iris: number; antennae: number; horns: number; tentacles: number; sky: number }
export type Cat = {
  id: number; hack: number; kind: number; seat: number; owner: string; dna: string; project: number
  judged: number; voted: number; prize: number; due: number; claimed: boolean; crown: number; status?: Hack['status']
  lock: string; traits: Traits
}
export type Note = { round: number; seat: number; marks: number; text: string }

async function evaluate(expr: string, realm = REALM): Promise<string> {
  if (!RPC || !REALM) throw new Error('The contract is not published yet')
  const res = await fetch(RPC, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      jsonrpc: '2.0', id: 1, method: 'abci_query',
      params: { path: 'vm/qeval', data: btoa(`${realm}.${expr}`), height: '0', prove: false },
    }),
  })
  const base = (await res.json()).result?.response?.ResponseBase
  if (!base?.Data) throw new Error(base?.Log?.match(/panic: ([^\n]+)/)?.[1] ?? base?.Log?.split('\n')[0] ?? 'The network did not answer')
  return new TextDecoder().decode(Uint8Array.from(atob(base.Data), (c) => c.charCodeAt(0)))
}

// Results look like ("..." string): a Go string that holds JSON.
async function json<T>(expr: string, realm = REALM): Promise<T> {
  const out = await evaluate(expr, realm)
  return JSON.parse(JSON.parse(out.slice(1, out.lastIndexOf(' string)'))))
}
const count = async (expr: string) => Number((await evaluate(expr)).match(/\((\d+)/)?.[1] ?? 0)

// Small pages: long texts are expensive for the node to write out.
async function pages<T>(total: number, page: (offset: number, limit: number) => Promise<T[]>, limit = 25) {
  const offsets = Array.from({ length: Math.ceil(total / limit) }, (_, i) => i * limit)
  return (await Promise.all(offsets.map((o) => page(o, limit)))).flat()
}

/** The chain's clock, in seconds: the visitor's may be minutes off, and stages depend on it. */
let skew = 0
export const now = () => (PREVIEW ? practice.now() : Date.now() / 1000 + skew)

export const getHack = async (id: number) => {
  if (PREVIEW) return practice.getHack(id)
  const h = await json<Hack>(`GetHack(${id})`)
  const off = h.now - Date.now() / 1000
  skew = Math.abs(off) > 20 ? off : 0 // blocks are always a few seconds behind
  return h
}
const done = new Map<number, Hack>() // finished ones never change, so they are asked for once
export const getHacks = async () => {
  if (PREVIEW) { practice.getCalendar(previewCalendar()); return practice.getHacks() }
  // a month brings about 35 editions, and the monthly one must still be in the list
  const n = await count('HackCount()')
  const ids = Array.from({ length: Math.min(n, 80) }, (_, i) => n - 1 - i)
  // one that can't be read must not take the others down
  const all = await Promise.allSettled(ids.map(async (id) => {
    const h = done.get(id) ?? await getHack(id)
    if (h.status === 'finished') done.set(id, h)
    return h
  }))
  if (n > 0 && all.every((x) => x.status === 'rejected')) throw new Error('The network did not answer')
  return all.flatMap((x) => (x.status === 'fulfilled' ? [x.value] : []))
}
export const getCalendar = async () => (PREVIEW ? practice.getCalendar(previewCalendar()) : json<Edition[]>('GetCalendar()'))
export const getProjects = async (h: Hack) => PREVIEW ? practice.getProjects(h.id) : pages(h.projects, (o, n) => json<Project[]>(`GetProjects(${h.id},${o},${n})`))
export const getProject = async (h: number, p: number) => PREVIEW ? practice.getProject(h, p) : json<Project>(`GetProject(${h},${p})`)
export async function getFeedback(h: number, p: number) {
  if (PREVIEW) return practice.getFeedback(h, p)
  const all: Note[] = []
  let from = ''
  do {
    const page = await json<{ notes: Note[]; next: string }>(`GetFeedback(${h},${p},"${from}")`)
    all.push(...page.notes)
    from = page.next
  } while (from)
  return all
}
export const getAssignment = async (cat: number) => PREVIEW ? practice.getAssignment(cat) : json<Project[]>(`GetAssignment(${cat})`)
export const getCats = async (h: Hack) => PREVIEW ? practice.getCats(h.id) : pages(h.cats, (o, n) => json<Cat[]>(`GetCats(${h.id},${o},${n})`), 100)
export const getMyCats = async (owner: string) => {
  if (PREVIEW) return practice.getMyCats()
  if (!/^g1[a-z0-9]{38}$/.test(owner)) return []
  return pages(await count('CatCount()'), (o, n) => json<Cat[]>(`CatsOf(address("${owner}"),${o},${n})`), 100)
}

// The contract reads traits from dna in this order; see readTraits in art.gno.
export function traitsOf(dna: string): Traits {
  let n = BigInt(dna)
  const pick = (m: number) => { const v = Number(n % BigInt(m)); n /= BigInt(m); return v }
  return { fur: pick(8), eyes: 1 + pick(3), iris: pick(6), antennae: pick(4), horns: pick(4), tentacles: pick(4), sky: pick(4) }
}

// --- shop ---

export type Offer = { cat: Cat; price: number; ends: number }
export async function getOffers(): Promise<Offer[]> {
  if (PREVIEW) { practice.getCalendar(previewCalendar()); return practice.getOffers() }
  if (!SHOP) return []
  const all: Offer[] = []
  for (let from = 0, i = 0; from >= 0 && i < 20; i++) {
    const page = await json<{ offers: Offer[]; next: number }>(`GetOffers(${from},100)`, SHOP)
    all.push(...page.offers)
    from = page.next
  }
  return all
}
export const getCat = async (id: number) => (PREVIEW ? practice.getCat(id) : json<Cat>(`GetCat(${id})`))
/** Each king opens the door of a hackathon of champions once. */
export const kingUsed = async (hack: number, king: number) => !PREVIEW && /true/.test(await evaluate(`KingUsed(${hack},${king})`))
/** The cat a wallet chose to be seen as, if it still owns it. */
export async function getSkin(owner: string): Promise<Cat | undefined> {
  if (PREVIEW) return practice.getSkin(owner)
  if (!SHOP) return
  const id = Number((await evaluate(`SkinOf(${JSON.stringify(owner)})`, SHOP)).match(/\((-?\d+)/)?.[1] ?? -1)
  return id < 0 ? undefined : getCat(id)
}
let shopAddress: Promise<string> | undefined

// --- wallet ---

type Reply = { code: number; status: string; type: string; message: string; data: any }
type Adena = {
  AddEstablish(name: string): Promise<Reply>
  GetAccount(): Promise<Reply>
  AddNetwork(n: { chainId: string; chainName: string; rpcUrl: string }): Promise<Reply>
  SwitchNetwork(id: string): Promise<Reply>
  DoContract(tx: unknown): Promise<Reply>
  On?(event: 'changedAccount' | 'changedNetwork', run: () => void): boolean
}
const wallet = () => (window as unknown as { adena?: Adena }).adena
export const hasWallet = () => PREVIEW || !!wallet()

export class Rejected extends Error {}

export async function connect(): Promise<string> {
  if (PREVIEW) return practice.ME
  const w = wallet()
  if (!w) throw new Error('no-wallet')
  const ok = await w.AddEstablish('Michi Hack')
  if (ok.type === 'CONNECTION_REJECTED') throw new Rejected(ok.message)
  if (ok.status !== 'success' && ok.type !== 'ALREADY_CONNECTED') throw new Error(ok.message)
  let acc = await w.GetAccount()
  if (acc.data?.chainId !== CHAIN) {
    const sw = await w.SwitchNetwork(CHAIN)
    if (sw.type === 'UNADDED_NETWORK') {
      await w.AddNetwork({ chainId: CHAIN, chainName: CHAIN, rpcUrl: RPC })
      await w.SwitchNetwork(CHAIN)
    }
    acc = await w.GetAccount()
  }
  if (acc.status !== 'success') throw new Error(acc.message)
  if (acc.data.chainId !== CHAIN) throw new Error('wrong-network')
  return acc.data.address
}

/** Runs when the person picks another account or network in Adena. */
export const onWalletChange = (run: () => void) => {
  wallet()?.On?.('changedAccount', run)
  wallet()?.On?.('changedNetwork', run)
}

export async function call(caller: string, func: string, args: (string | number)[], send = 0): Promise<string> {
  if (PREVIEW) { practice.call(func, func === 'Sponsor' ? [...args.map(String), String(send)] : args.map(String)); return '' }
  const message = (pkg_path: string, name: string, list: (string | number)[], coins = 0) =>
    ({ type: '/vm.m_call', value: { caller, send: coins ? `${coins}ugnot` : '', pkg_path, func: name, args: list.map(String) } })
  const messages = [message(['Sell', 'Cancel', 'Buy', 'Wear'].includes(func) ? SHOP : REALM, func, args, send)]
  if (func === 'Sell') { // permission and offer travel together: both or none
    shopAddress ??= evaluate('Address()', SHOP).then((out) => out.match(/g1[a-z0-9]{38}/)![0])
    messages.unshift(message(REALM, 'Approve', [await shopAddress, args[0]]))
  }
  const r = await wallet()!.DoContract({
    messages,
    networkInfo: { chainId: CHAIN, rpcUrl: RPC },
  })
  if (r.status === 'success') return r.data?.hash ?? ''
  if (r.type === 'TRANSACTION_REJECTED') throw new Rejected(r.message)
  const log = JSON.stringify(r.data ?? '') + r.message
  throw new Error(log.match(/panic: ([^\\"\n]+)/)?.[1] ?? r.message)
}

export const gnot = (u: number) => `${(u / 1e6).toLocaleString('en-US', { maximumFractionDigits: 2 })} GNOT`
export const short = (a: string) => `${a.slice(0, 6)}…${a.slice(-4)}`

/** Pulls the id out of any YouTube address. The contract accepts nothing else. */
export const videoId = (s: string) => s.match(/(?:youtu\.be\/|[?&]v=|\/(?:shorts|embed|live)\/)([\w-]{11})(?![\w-])/)?.[1] ?? (/^[\w-]{11}$/.test(s) ? s : '')
export const repoOf = (s: string) => s.replace(/^https:\/\/(www\.)?github\.com\//, '').replace(/(\.git)?\/?$/, '')

/** The crown of a champion, as the contract gives it: 1 bronze, 2 silver, 3 gold. */
export const crownOf = (kind: number) => [1, 2][kind] ?? 3

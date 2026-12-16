import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { CHAIN, now, traitsOf, type Traits } from './chain'

export type Lang = 'en' | 'es'
export const LangContext = createContext<Lang>('en')
/** Both languages live next to each other: L('Buy a cat', 'Comprar un michi') */
export const useL = () => {
  const lang = useContext(LangContext)
  return (en: string, es: string) => (lang === 'es' ? es : en)
}

// Pages whose last refresh failed after an earlier success, so the site can say it is catching up.
const failing = new Set<object>(), watchers = new Set<() => void>()
const mark = (id: object, bad: boolean) => {
  if (failing.has(id) === bad) return
  if (bad) failing.add(id); else failing.delete(id)
  watchers.forEach((f) => f())
}
export function useReconnecting() {
  const [, redraw] = useState(0)
  useEffect(() => { const f = () => redraw((n) => n + 1); watchers.add(f); return () => { watchers.delete(f) } }, [])
  return failing.size > 0
}

/** Stage and clock: often. Long lists pass a longer wait; the visitor's own transactions reload everything at once. */
export const STAGE = 10_000, LISTS = 60_000

/** The contract covers texts the house hid with this sentence, always in English. */
export const useShown = () => {
  const L = useL()
  return (text: string) => (text === 'Hidden by the house' ? L('Hidden by the house', 'Oculto por la casa') : text)
}

/** Loads chain data and refreshes it while the page is open. Until the first answer, and after a failure, it retries sooner. */
export function useLive<T>(load: () => Promise<T>, deps: unknown[], every = STAGE) {
  const [state, set] = useState<{ data?: T; error?: string }>({})
  const reload = useRef(() => {})
  useEffect(() => {
    let on = true, got = false, last = 0, timer = 0
    const id = {}
    set({})
    const later = (wait: number) => { clearTimeout(timer); timer = setTimeout(() => (document.hidden ? later(wait) : run()), wait) }
    const run = () => {
      const mine = ++last // a slow answer must not replace a newer one
      load().then((data) => { if (on && mine === last) { got = true; mark(id, false); set({ data }); later(every) } },
        (e) => {
          if (!on || mine !== last) return
          const error = String(e.message ?? e)
          if (got) mark(id, true)
          set((s) => (s.data ? s : { error }))
          if (!/not found|misconfigured/.test(error)) later(Math.min(every, 8000)) // a page that doesn't exist won't appear by asking again
        })
    }
    reload.current = run
    run()
    addEventListener('michi:reload', run)
    return () => { on = false; clearTimeout(timer); mark(id, false); removeEventListener('michi:reload', run) }
  }, deps)
  return { ...state, reload: () => reload.current() }
}

export function useNow() {
  const [at, set] = useState(now)
  useEffect(() => { const t = setInterval(() => set(now()), 1000); return () => clearInterval(t) }, [])
  return at
}

/** Every date on the site is UTC, so the whole world reads the same hour. */
export function When({ at, to }: { at: number; to?: number }) {
  const lang = useContext(LangContext)
  const show = (t: number, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(lang === 'es' ? 'es' : 'en-GB', { timeZone: 'UTC', hourCycle: 'h23', ...o }).format(t * 1000)
  const day = (t: number) => show(t, { weekday: 'short', day: 'numeric', month: 'short' }), hour = (t: number) => show(t, { hour: '2-digit', minute: '2-digit' })
  const end = to && (day(to) === day(at) ? `–${hour(to)}` : ` – ${day(to)}, ${hour(to)}`)
  return <time dateTime={new Date(at * 1000).toISOString()}>{day(at)}, {hour(at)}{end} UTC</time>
}

export function Countdown({ to }: { to: number }) {
  const L = useL()
  const s = Math.max(0, Math.floor(to - useNow()))
  if (s === 0) return <>{L('Time is up', 'Se acabó el tiempo')}</>
  const d = Math.floor(s / 86400), h = Math.floor(s / 3600) % 24, m = Math.floor(s / 60) % 60
  const two = (n: number) => String(n).padStart(2, '0')
  return <>{d > 0 ? `${d}${L('d', 'd')} ${h}h ${two(m)}m` : `${two(h)}:${two(m)}:${two(s % 60)}`}</>
}

// The names of the traits in art.gno, in the same order.
const furs = {
  en: ['Martian green', 'Nebula pink', 'Void purple', 'Comet blue', 'Solar orange', 'Moon white', 'Black hole', 'Acid yellow'],
  es: ['verde marciano', 'rosa nebulosa', 'morado del vacío', 'azul cometa', 'naranja solar', 'blanco lunar', 'agujero negro', 'amarillo ácido'],
}
const irises = { en: ['gold', 'teal', 'coral', 'ice', 'lime', 'bubblegum'], es: ['dorado', 'turquesa', 'coral', 'hielo', 'lima', 'chicle'] }
const antennae = { en: ['', 'golden antennae', 'glowing antennae', 'rosy antennae'], es: ['', 'antenas doradas', 'antenas brillantes', 'antenas rosadas'] }
const horns = { en: ['', 'ram horns', 'obsidian horns', 'golden horns'], es: ['', 'cuernos de carnero', 'cuernos de obsidiana', 'cuernos dorados'] }
const tentacles = { en: ['', 'beard tentacles', 'side tentacles', 'crown tentacles'], es: ['', 'tentáculos en barba', 'tentáculos laterales', 'tentáculos en corona'] }

/** A cat's traits in one line of words, for when the portrait is small. */
export function useTraits() {
  const lang = useContext(LangContext)
  return (t: Traits) => {
    const eyes = lang === 'es' ? `${t.eyes} ${t.eyes > 1 ? 'ojos' : 'ojo'} ${irises.es[t.iris]}` : `${t.eyes} ${irises.en[t.iris]} ${t.eyes > 1 ? 'eyes' : 'eye'}`
    const fur = furs[lang][t.fur]
    return [fur[0].toUpperCase() + fur.slice(1), eyes, antennae[lang][t.antennae], horns[lang][t.horns], tentacles[lang][t.tentacles]].filter(Boolean).join(' · ')
  }
}

/** The photo portrait of a cat, stacked from the traits stored on chain. */
export function Michi({ dna, crown, sky, className = '' }: { dna: string; crown?: number; sky?: boolean; className?: string }) {
  const lang = useContext(LangContext)
  const t = traitsOf(dna)
  const layers = [
    t.antennae && `ant${t.antennae}`,
    t.tentacles > 1 && (crown ? `ktent${t.tentacles}-${crown}` : `tent${t.tentacles}-${t.fur}`),
    crown ? `king${crown}-${t.eyes}` : `fur${t.fur}-${t.eyes}`,
    `iris${t.eyes}-${t.iris}`,
    t.tentacles === 1 && (crown ? `ktent1-${crown}` : `tent1-${t.fur}`),
    t.horns && `horn${t.horns}`,
    crown && `crown${crown}`,
  ].filter(Boolean) as string[]
  const label = crown
    ? (lang === 'es' ? ['', 'Michi Rey de bronce', 'Michi Rey de plata', 'Michi Rey de oro'] : ['', 'Bronze king cat', 'Silver king cat', 'Gold king cat'])[crown]
    : lang === 'es'
    ? `Michi alienígena ${furs.es[t.fur]} con ${t.eyes} ${t.eyes > 1 ? 'ojos' : 'ojo'}`
    : `${furs.en[t.fur]} alien cat with ${t.eyes} ${t.eyes > 1 ? 'eyes' : 'eye'}`
  return (
    <span role="img" aria-label={label} className={`michi ${sky ? (crown ? `sky king king${crown}` : `sky sky${t.sky}`) : ''} ${className}`}>
      {layers.map((l) => <img key={l} src={`./michi/${l}.webp`} alt="" draggable={false} />)}
    </span>
  )
}

/** The title of a champion by its metal. */
export const useKings = () => {
  const L = useL()
  return ['', L('Legendary Bronze King', 'Michi Rey de bronce, legendario'), L('Legendary Silver King', 'Michi Rey de plata, legendario'), L('Legendary Gold King', 'Michi Rey de oro, legendario')]
}

/** A dna with the traits we want, for cats that are only scenery. */
export const pose = (fur: number, eyes: number, iris: number, antennae = 0, horns = 0, tentacles = 0) =>
  String(fur + 8 * (eyes - 1 + 3 * (iris + 6 * (antennae + 4 * (horns + 4 * tentacles)))))

export function Logo() {
  return (
    <svg viewBox="0 0 64 64" width="40" height="40" aria-hidden="true">
      <path d="M8 27 6.5 7.5Q6.8 4.4 9.7 5.800L23 14.500Q32 11.8 41 14.500L54.3 5.800Q57.2 4.4 57.5 7.500L56 27Q59 46 32 60 5 46 8 27Z" fill="#fff" stroke="#1b0f2b" strokeWidth="2.6" strokeLinejoin="round" />
      <path d="M13 22.500Q20 17.5 28 23.500M51 22.500Q44 17.5 36 23.5" fill="none" stroke="#1b0f2b" strokeWidth="2.8" strokeLinecap="round" />
      <path d="M14 30Q21 25 28 31.5 20.5 35 14 30ZM50 30Q43 25 36 31.5 43.5 35 50 30Z" fill="#1b0f2b" />
      <path d="M29.5 38H34.500L32 41Z" fill="#c2185b" />
      <path d="M32 43.500C28 41.5 23 47 13 41.5 18 49.5 27 49 32 45.5 37 49 46 49.5 51 41.5 41 47 36 41.5 32 43.500Z" fill="#1b0f2b" />
      <path d="M32 50V56" stroke="#1b0f2b" strokeWidth="3.2" strokeLinecap="round" />
      <circle cx="16" cy="37.5" r="2.8" fill="#f7a8c4" /><circle cx="48" cy="37.5" r="2.8" fill="#f7a8c4" />
    </svg>
  )
}

/** What went wrong, in the visitor's words instead of the contract's. */
export function useProblem() {
  const L = useL()
  const known: [RegExp, string][] = [
    [/not found/, L('This page doesn\'t exist. Maybe the link is cut.', 'Esta página no existe. Quizá el enlace está cortado.')],
    [/wrong-network/, L(`Switch Adena to the ${CHAIN} network and try again.`, `Cambia Adena a la red ${CHAIN} e inténtalo otra vez.`)],
    [/send at least/, L('Somebody bought first and the price went up. Try again with the new one.', 'Alguien compró antes y el precio subió. Inténtalo con el nuevo.')],
    [/closed to new entries/, L('Entries for that one just closed. Look at the planets again.', 'Las inscripciones de esa acaban de cerrar. Mira otra vez los planetas.')],
    [/no open round/, L('There is no vote open right now.', 'Ahora no hay ninguna votación abierta.')],
    [/competing|can't move yet/, L('This cat is competing. It can be sold when its hackathon ends.', 'Este michi está compitiendo. Se puede vender cuando termine su hackatón.')],
    [/off the shop first/, L('This cat is on sale. Take it off the shop to wear it.', 'Este michi está en venta. Quítalo de la tienda para usarlo.')],
    [/one cat per wallet/, L('You already have a cat in this hackathon. It is one per wallet.', 'Ya tienes un michi en esta hackatón. Es uno por billetera.')],
    [/already voted/, L('This cat already voted in this round.', 'Este michi ya votó en esta ronda.')],
    [/video is already/, L('That video is already in this hackathon.', 'Ese video ya está en esta hackatón.')],
    [/still open|still be submitted/, L('That stage hasn\'t ended yet.', 'Esa etapa todavía no termina.')],
    [/choose exactly (\d+)/, L('The number of votes changed with the round. Reload the page and vote again.', 'El número de votos cambió con la ronda. Recarga la página y vota otra vez.')],
    [/don't vote in their own runoff/, L('Your project is in this runoff, so your cat sits this one out.', 'Tu proyecto está en este desempate, así que tu michi no vota esta vez.')],
    [/feedback must have/, L('Each note needs between 10 and 280 characters, or nothing.', 'Cada nota necesita entre 10 y 280 caracteres, o nada.')],
    [/misconfigured/, L('This copy of the site is missing its network settings. Nothing is wrong with your connection.', 'A esta copia del sitio le falta la configuración de la red. Tu conexión está bien.')],
    [/timeout/, L('Adena did not answer in time. If you signed, the page will show it in a moment.', 'Adena no respondió a tiempo. Si firmaste, la página lo mostrará en un momento.')],
    [/insufficient|not enough/i, L('You need more GNOT for this. Get some for free in the bar below if you are practicing.', 'Te faltan GNOT para esto. Si estás practicando, pide gratis en la barra de abajo.')],
    [/locked/i, L('Unlock Adena and try again.', 'Desbloquea Adena e inténtalo otra vez.')],
  ]
  return (message: string) => known.find(([is]) => is.test(message))?.[1] ?? L(`It didn't work: ${message}`, `No se pudo: ${message}`)
}

export function State({ error, children }: { error?: string; children?: ReactNode }) {
  const L = useL(), problem = useProblem()
  return (
    <div className="state">
      <img src={`./scenes/cat-${error ? 'judge' : 'yawn'}.webp`} alt="" draggable={false} />
      <p>{children ?? (error && /not found|misconfigured/.test(error) ? problem(error) : error
        ? L('The network isn\'t answering. Check your connection; this page retries by itself.', 'La red no responde. Revisa tu conexión; esta página reintenta sola.')
        : L('Waking up the cats…', 'Despertando a los michis…'))}</p>
      {!children && error && /not found/.test(error) && <a className="btn" href="#/">{L('Back to the hackathons', 'Volver a las hackatones')}</a>}
    </div>
  )
}

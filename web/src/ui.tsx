import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { traitsOf } from './chain'

export type Lang = 'en' | 'es'
export const LangContext = createContext<Lang>('en')
/** Both languages live next to each other: L('Buy a cat', 'Comprar un michi') */
export const useL = () => {
  const lang = useContext(LangContext)
  return (en: string, es: string) => (lang === 'es' ? es : en)
}

/** Loads chain data and refreshes it while the page is open. */
export function useLive<T>(load: () => Promise<T>, deps: unknown[], every = 8000) {
  const [state, set] = useState<{ data?: T; error?: string }>({})
  const reload = useRef(() => {})
  useEffect(() => {
    let on = true
    set({})
    const run = () => load().then((data) => on && set({ data }), (e) => on && set((s) => (s.data ? s : { error: String(e.message ?? e) })))
    reload.current = run
    run()
    const t = setInterval(() => !document.hidden && run(), every)
    return () => { on = false; clearInterval(t) }
  }, deps)
  return { ...state, reload: () => reload.current() }
}

export function useNow() {
  const [now, set] = useState(() => Date.now() / 1000)
  useEffect(() => { const t = setInterval(() => set(Date.now() / 1000), 1000); return () => clearInterval(t) }, [])
  return now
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

const furs = { en: ['green', 'pink', 'purple', 'blue', 'orange', 'white', 'black', 'yellow'], es: ['verde', 'rosado', 'morado', 'azul', 'naranja', 'blanco', 'negro', 'amarillo'] }

/** The photo portrait of a cat, stacked from the traits stored on chain. */
export function Michi({ dna, crown, sky, className = '' }: { dna: string; crown?: boolean; sky?: boolean; className?: string }) {
  const lang = useContext(LangContext)
  const t = traitsOf(dna)
  const layers = [
    t.antennae && `ant${t.antennae}`,
    t.tentacles > 1 && `tent${t.tentacles}-${t.fur}`,
    `fur${t.fur}-${t.eyes}`,
    `iris${t.eyes}-${t.iris}`,
    t.tentacles === 1 && `tent1-${t.fur}`,
    t.horns && `horn${t.horns}`,
    crown && 'crown',
  ].filter(Boolean) as string[]
  const label = lang === 'es'
    ? `Michi alienígena ${furs.es[t.fur]} con ${t.eyes} ${t.eyes > 1 ? 'ojos' : 'ojo'}`
    : `${furs.en[t.fur]} alien cat with ${t.eyes} ${t.eyes > 1 ? 'eyes' : 'eye'}`
  return (
    <span role="img" aria-label={label} className={`michi ${sky ? `sky sky${t.sky}` : ''} ${className}`}>
      {layers.map((l) => <img key={l} src={`./michi/${l}.webp`} alt="" draggable={false} />)}
    </span>
  )
}

/** A dna with the traits we want, for cats that are only scenery. */
export const pose = (fur: number, eyes: number, iris: number, antennae = 0, horns = 0, tentacles = 0) =>
  String(fur + 8 * (eyes - 1 + 3 * (iris + 6 * (antennae + 4 * (horns + 4 * tentacles)))))

export const Deco = ({ cat, className }: { cat: string; className: string }) => (
  <img className={`deco ${className}`} src={`./cats/${cat}.webp`} alt="" draggable={false} loading="lazy" />
)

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

export function State({ error, children }: { error?: string; children?: ReactNode }) {
  const L = useL()
  return (
    <div className="state">
      <Michi dna={pose(5, error ? 1 : 2, 3)} />
      <p>{children ?? (error
        ? L('The network isn\'t answering. Check your connection; this page retries by itself.', 'La red no responde. Revisa tu conexión; esta página reintenta sola.')
        : L('Waking up the cats…', 'Despertando a los michis…'))}</p>
    </div>
  )
}

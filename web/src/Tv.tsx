import { useEffect, useRef, useState, type ReactNode } from 'react'
import { crownOf, type Project } from './chain'
import { Michi, useL, useShown } from './ui'

/** The boxes in the notebook. Their order is the contract's: box i is bit i. */
export const useBoxes = () => {
  const L = useL()
  return [
    L('Explains the problem it solves', 'Explica qué problema resuelve'),
    L('Shows it working', 'Se ve funcionando'),
    L('Explains how it\'s made', 'Explica con qué está hecho'),
    L('Brings something new', 'Trae algo nuevo'),
    L('I would use it', 'Yo lo usaría'),
    L('Easy to follow', 'Se entiende bien'),
  ]
}

/**
 * The alien television. It only ever loads YouTube, by video id, inside a
 * sandbox that can't open windows or move the page. Nothing plays, and no
 * cookie is set, until someone presses play.
 */
export function Tv({ p, kind = -1, step, sign, children }: { p: Project; kind?: number; step?: (by: number) => void; sign?: ReactNode; children?: ReactNode }) {
  const L = useL(), plain = useShown()
  const [on, setOn] = useState<number>()
  const [noise, setNoise] = useState(false)
  const [shown, show] = useState<number>()
  const from = useRef<number | null>(null)
  useEffect(() => {
    setNoise(true)
    const t = setTimeout(() => setNoise(false), 380)
    return () => clearTimeout(t)
  }, [p.id])
  return (
    <div className="tv">
      <picture className="set"><source media="(max-width: 46rem)" srcSet="./tv/tv.webp" /><img src="./tv/wide.webp" alt="" draggable={false} /></picture>
      <div className="glass">
      <div className="screen"
        onPointerDown={(e) => { from.current = e.clientX }}
        onPointerUp={(e) => {
          const moved = e.clientX - (from.current ?? e.clientX)
          from.current = null
          if (step && Math.abs(moved) > 40) step(moved < 0 ? 1 : -1)
        }}>
        {p.hidden && shown !== p.id ? (
          <p>{L('The house covered this project because its content may be offensive.', 'La casa cubrió este proyecto porque su contenido puede ser ofensivo.')}
            <button className="btn small" onClick={() => show(p.id)}>{L('Show it anyway', 'Verlo de todos modos')}</button></p>
        ) : on === p.id ? (
          <iframe key={p.video} title={p.title} src={`https://www.youtube-nocookie.com/embed/${p.video}?autoplay=1&rel=0&playsinline=1`}
            sandbox="allow-scripts allow-same-origin allow-presentation" allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
            referrerPolicy="strict-origin-when-cross-origin" allowFullScreen />
        ) : (
          <button id="tv-play" onClick={() => setOn(p.id)} aria-label={L(`Play ${p.title}`, `Reproducir ${p.title}`)}>
            <img src={`https://i.ytimg.com/vi/${p.video}/hqdefault.jpg`} alt="" draggable={false} />
            <svg viewBox="0 0 60 60" aria-hidden="true"><circle cx="30" cy="30" r="28" /><path d="M24 19v22l18-11z" /></svg>
          </button>
        )}
        {noise && <i className="noise" />}
      </div>
      <div className="side" key={p.id}>
        <Michi dna={p.dna} crown={p.champion ? crownOf(kind) : 0} sky />
        {sign && <b className="sign">{sign}</b>}
        <h2>{plain(p.title)}</h2>
        <p>{p.about}</p>
        <div className="links">{p.code && !p.hidden && <a href={`https://github.com/${p.code}`} target="_blank" rel="noreferrer noopener nofollow">{L('Code on GitHub', 'Código en GitHub')}</a>}{children}</div>
      </div>
      </div>
    </div>
  )
}

/** Moves between channels with the arrow keys, unless someone is typing. */
export function useChannels(total: number) {
  const [at, go] = useState(0)
  const step = (by: number) => go((i) => (total ? (i + by + total) % total : 0))
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest('input, textarea')) return
      if (e.key === 'ArrowRight') step(1)
      if (e.key === 'ArrowLeft') step(-1)
    }
    addEventListener('keydown', key)
    return () => removeEventListener('keydown', key)
  }, [total])
  return { at: Math.min(at, Math.max(0, total - 1)), go, step }
}

export const Arrow = ({ by, step }: { by: 1 | -1; step: (by: number) => void }) => {
  const L = useL()
  return <button className={`arrow ${by > 0 ? 'next' : 'prev'}`} onClick={() => step(by)} aria-label={by > 0 ? L('Next project', 'Proyecto siguiente') : L('Previous project', 'Proyecto anterior')}>
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d={by > 0 ? 'M8 4l9 8-9 8' : 'M16 4l-9 8 9 8'} /></svg></button>
}

/** The survivors, on television. */
export function Survivors({ projects, hack, kind }: { projects: Project[]; hack: number; kind: number }) {
  const L = useL(), { at, go, step } = useChannels(projects.length), p = projects[at]
  return (
    <div className="survivors">
      <div className="room"><Tv p={p} kind={kind} step={step} sign={L(`Channel ${at + 1} of ${projects.length}`, `Canal ${at + 1} de ${projects.length}`)}>
        <a href={`#/hack/${hack}/${p.id}`}>{L('What judges said', 'Lo que dijeron los jueces')}</a></Tv>
        {projects.length > 1 && <><Arrow by={-1} step={step} /><Arrow by={1} step={step} /></>}</div>
      {projects.length > 1 && <Channels projects={projects} at={at} go={go} />}
    </div>
  )
}

export function Channels({ projects, at, go, note }: { projects: Project[]; at: number; go: (i: number) => void; note?: (p: Project) => ReactNode }) {
  return (
    <ol className="channels">{projects.map((p, i) => (
      <li key={p.id}><button aria-current={i === at || undefined} onClick={() => go(i)} title={p.title} aria-label={`${i + 1}. ${p.title}`}>
        <Michi dna={p.dna} /><b>{i + 1}</b>{note?.(p)}</button></li>))}</ol>
  )
}

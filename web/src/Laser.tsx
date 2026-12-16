import { useEffect, useRef } from 'react'
import { useL } from './ui'
import { EXPLORER, PREVIEW, REALM } from './chain'

/** The bottom of the page: a cat that chases a laser dot and never gets it. */
export function Laser() {
  const L = useL()
  const box = useRef<HTMLElement>(null), dot = useRef<HTMLSpanElement>(null), cat = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const el = box.current!, still = matchMedia('(prefers-reduced-motion: reduce)').matches
    let pointer: { x: number; y: number; at: number } | undefined
    let frame = 0, d = { x: el.clientWidth * 0.35, y: 300 }, c = { x: el.clientWidth * 0.7, y: 330 }, side = 1
    const draw = (t: number) => {
      const w = el.clientWidth, h = el.clientHeight, size = cat.current!.offsetWidth
      const held = pointer && t - pointer.at < 2500
      const goal = held ? pointer! : { x: w * (0.5 + 0.4 * Math.sin(t / 2300)), y: h * (0.55 + 0.17 * Math.sin(t / 1500)) }
      d.x += (goal.x - d.x) * (held ? 0.35 : 0.05); d.y += (goal.y - d.y) * (held ? 0.35 : 0.05)
      // the paw stops just short of the dot; every few seconds it lunges
      const lunge = Math.max(0, Math.sin(t / 900)) ** 8
      const gap = size * (0.16 - 0.1 * lunge)
      if (Math.abs(c.x - d.x) > size * 0.12) side = c.x > d.x ? 1 : -1
      const want = { x: d.x + side * (gap + size / 2), y: d.y - size * 0.28 }
      c.x += (want.x - c.x) * (0.035 + 0.06 * lunge); c.y += (want.y - c.y) * 0.05
      const top = h * 0.12, bottom = h - size * 0.9 - 80
      const y = Math.min(Math.max(c.y, top), Math.max(top, bottom))
      dot.current!.style.transform = `translate(${d.x}px, ${Math.max(d.y, h * 0.1)}px)`
      cat.current!.style.transform = `translate(${c.x - size / 2}px, ${y}px) scaleX(${side}) rotate(${-5 * lunge}deg)`
      if (!still) frame = requestAnimationFrame(draw)
    }
    const move = (e: PointerEvent) => { const r = el.getBoundingClientRect(); pointer = { x: e.clientX - r.left, y: e.clientY - r.top, at: performance.now() } }
    el.addEventListener('pointermove', move)
    const seen = new IntersectionObserver(([x]) => { cancelAnimationFrame(frame); if (x.isIntersecting) frame = requestAnimationFrame(draw) })
    seen.observe(el)
    return () => { seen.disconnect(); cancelAnimationFrame(frame); el.removeEventListener('pointermove', move) }
  }, [])

  return (
    <footer className="deep" ref={box}>
      <img className="moon" src="./scenes/moon.webp" alt="" loading="lazy" draggable={false} />
      <span className="dot" ref={dot} aria-hidden="true" />
      <span className="chaser" ref={cat} aria-hidden="true"><img src="./cats/stretch.webp" alt="" /></span>
      <div className="wrap foot">
        <p>{L('He has never caught it. Keep building anyway.', 'Nunca lo ha atrapado. Igual, sigue creando.')}</p>
        <p>{!PREVIEW && <a href={`${EXPLORER}/${REALM.replace(/^gno\.land\//, '')}`}>{L('Contract', 'Contrato')}</a>}<a href="https://github.com/nadevrix/michi-hack">{L('Source code', 'Código abierto')}</a><a href="./credits.html">{L('Photo credits', 'Créditos de las fotos')}</a><a href="./terms.html">{L('Terms', 'Términos')}</a><a href="./privacy.html">{L('Privacy', 'Privacidad')}</a></p>
      </div>
    </footer>
  )
}

import { useEffect, useState } from 'react'
import { gnot, LIVE } from './chain'
import * as practice from './practice'
import { useL } from './ui'

/** The bar of the practice mode: pretend money for free and a clock to push. */
export function Practice({ start }: { start?: () => void }) {
  const L = useL(), [, redraw] = useState(0)
  useEffect(() => {
    const on = () => redraw((n) => n + 1)
    addEventListener('michi:reload', on)
    return () => removeEventListener('michi:reload', on)
  }, [])
  const room = practice.playing()
  // phones get the short words, so the bar stays one row and covers nothing
  const say = (long: string, short: string) => <><span className="long">{long}</span><span className="short">{short}</span></>
  return (
    <aside className="practice" aria-label={L('Practice mode', 'Modo práctica')}>
      <p><b>{say(L('Practice mode', 'Modo práctica'), L('Practice', 'Práctica'))}</b> <span className="long">{L('Pretend money and invented rivals.', 'Dinero de mentira y rivales inventados.')}</span></p>
      {start ? <button className="btn" onClick={start}>{L('Try it free, no wallet', 'Probar gratis, sin billetera')}</button> : <>
      <b>{gnot(practice.balance())}</b>
      <button className="btn" onClick={practice.fund} aria-label={L('Get 100 GNOT free', 'Fondeo gratis, 100 GNOT')}>{say(L('Get 100 GNOT free', 'Fondeo gratis, 100 GNOT'), '+100')}</button>
      {room && <button className="btn" onClick={() => { location.hash = practice.skip() }}>{room.status === 'building' ? say(L('Skip to the voting', 'Adelantar a la votación'), L('Vote now', 'Votar ya'))
        : practice.pendingVote(room) ? say(L('Count without my vote', 'Contar sin mi voto'), L('Count', 'Contar')) : say(L('Skip to the count', 'Adelantar al conteo'), L('Count', 'Contar'))}</button>}
      <button className="btn ghost" onClick={practice.reset}>{say(L('Start over', 'Empezar de cero'), L('Reset', 'Reiniciar'))}</button>
      </>}
      {LIVE && <a href="./#/">{say(L('Leave practice', 'Salir de la práctica'), L('Leave', 'Salir'))}</a>}
    </aside>
  )
}

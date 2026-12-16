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
  return (
    <aside className="practice" aria-label={L('Practice mode', 'Modo práctica')}>
      <p><b>{L('Practice mode', 'Modo práctica')}</b> {L('Pretend money and invented rivals.', 'Dinero de mentira y rivales inventados.')}</p>
      {start ? <button className="btn" onClick={start}>{L('Try it free, no wallet', 'Probar gratis, sin billetera')}</button> : <>
      <b>{gnot(practice.balance())}</b>
      <button className="btn" onClick={practice.fund}>{L('Get 100 GNOT free', 'Fondeo gratis, 100 GNOT')}</button>
      {room && <button className="btn" onClick={() => { location.hash = practice.skip() }}>{room.status === 'building' ? L('Skip to the voting', 'Adelantar a la votación') : practice.pendingVote(room) ? L('Count without my vote', 'Contar sin mi voto') : L('Skip to the count', 'Adelantar al conteo')}</button>}
      <button className="btn ghost" onClick={practice.reset}>{L('Start over', 'Empezar de cero')}</button>
      </>}
      {LIVE && <a href="./#/">{L('Leave practice', 'Salir de la práctica')}</a>}
    </aside>
  )
}

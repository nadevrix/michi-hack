import * as chain from './chain'
import { gnot } from './chain'
import type { Session } from './pages'
import { Michi, State, useKings, useL, useLive } from './ui'

/** Second-hand cats. They are looks only, so a rich cat votes like any other. */
export function ShopPage({ s }: { s: Session }) {
  const L = useL(), kings = useKings()
  const { data, error, reload } = useLive(async () => (await chain.getOffers()).sort((a, b) => b.cat.crown - a.cat.crown || a.price - b.price), [])
  return (
    <div className="wrap page">
      <h1>{L('The cat shop', 'La tienda de michis')}</h1>
      <p className="lead">{L('Second-hand cats, sold by other players. Buy one and wear it as your skin. It looks better, but it does not vote more.', 'Michis de segunda pata, vendidos por otros jugadores. Compra uno y úsalo como skin. Se ve mejor, pero no vota más.')}</p>
      {!data ? <State error={error} /> : data.length === 0 ? <State>{L('Nobody wants to part with their cat today. ', 'Hoy nadie quiere separarse de su michi. ')}<a href="#/cats">{L('Sell yours', 'Vende el tuyo')}</a></State> : (
        <ul className="shop">{data.map(({ cat, price }) => (
          <li key={cat.id} className={cat.crown ? 'royal' : ''}>
            <Michi dna={cat.dna} crown={cat.crown} sky />
            <div className="tag"><h2>{L(`Cat #${cat.id}`, `Michi #${cat.id}`)}</h2>
              {cat.crown > 0 && <small>{kings[cat.crown]}</small>}
              <strong>{gnot(price)}</strong>
              {cat.owner === s.me ? <a className="btn ghost" href="#/cats">{L('It is yours', 'Es tuyo')}</a> : (
                <button className="btn" disabled={s.busy} onClick={async () => {
                  if (!s.me) return s.connect()
                  if (await s.act(L('You have a new cat', 'Tienes un michi nuevo'), 'Buy', [cat.id], price)) reload()
                }}>{L('Buy', 'Comprar')}</button>)}
            </div>
          </li>))}</ul>
      )}
    </div>
  )
}

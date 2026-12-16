import { useEffect, useState } from 'react'
import * as chain from './chain'
import { gnot, type Offer } from './chain'
import { usePlanetOf, usePlanets, worlds, type Session } from './pages'
import { LISTS, Michi, State, useKings, useL, useLive, useTraits } from './ui'

const PAGE = 24
/** Kings first, gold before silver before bronze. Then by planet, the longest journey first. */
const rank = ({ cat }: Offer) => (cat.crown ? 10 + cat.crown : 1 + cat.kind)

/** A new order on every visit, so no cat is stuck at the back. It holds still while the page is open. */
const visit = Math.floor(Math.random() * 2 ** 31)
const luck = (id: number) => { let x = Math.imul(id + 1, 0x9e3779b1) ^ visit; x = Math.imul(x ^ (x >>> 15), 0x85ebca6b); return (x ^ (x >>> 13)) >>> 0 }

/** Second-hand cats. They are looks only, so a rich cat votes like any other. */
export function ShopPage({ s }: { s: Session }) {
  const L = useL(), kings = useKings(), planets = usePlanets(), planetOf = usePlanetOf(), traits = useTraits()
  const [shelf, setShelf] = useState('all'), [sort, setSort] = useState('best'), [shown, setShown] = useState(PAGE)
  // buying asks twice, and the second button wakes up a moment later, so a double click never buys
  const [asking, ask] = useState<number>(), [armed, arm] = useState(false)
  useEffect(() => { arm(false); if (asking === undefined) return; const t = setTimeout(() => arm(true), 600); return () => clearTimeout(t) }, [asking])
  const { data, error, reload } = useLive(chain.getOffers, [], LISTS)
  const on = (o: Offer, name: string) => name === 'all' || (name === 'kings' ? o.cat.crown > 0 : o.cat.kind === Number(name))
  const list = (data ?? []).filter((o) => on(o, shelf)).sort((a, b) =>
    sort === 'cheap' ? a.price - b.price : sort === 'new' ? b.cat.id - a.cat.id : rank(b) - rank(a) || luck(a.cat.id) - luck(b.cat.id))
  const shelves: [string, string, string?][] = [['all', L('All', 'Todos')], ['kings', L('Legendary kings', 'Reyes legendarios'), './michi/king3-2.webp'],
    ...planets.map((p, i): [string, string, string] => [String(i), p.name, `./planets/${worlds[i]}.webp`])]
  return (
    <div className="wrap page">
      <h1>{L('The cat shop', 'La tienda de michis')}</h1>
      <p className="lead">{L('Second-hand cats, sold by other players. Buy one and wear it as your skin. It looks better, but it does not vote more.', 'Michis de segunda pata, vendidos por otros jugadores. Compra uno y úsalo como skin. Se ve mejor, pero no vota más.')}</p>
      {!data ? <State error={error} /> : data.length === 0 ? <State>{L('Nobody wants to part with their cat today. ', 'Hoy nadie quiere separarse de su michi. ')}<a href="#/cats">{L('Sell yours', 'Vende el tuyo')}</a></State> : (<>
        <div className="shelves" role="group" aria-label={L('Where the cat comes from', 'De dónde viene el michi')}>
          {shelves.map(([name, text, image]) => <button key={name} aria-pressed={shelf === name} onClick={() => { setShelf(name); setShown(PAGE) }}>
            {image && <img src={image} alt="" draggable={false} />}{text}<small>{data.filter((o) => on(o, name)).length}</small></button>)}
          <label>{L('Order', 'Orden')}<select value={sort} onChange={(e) => setSort(e.target.value)}>
            <option value="best">{L('Legends first', 'Legendarios primero')}</option>
            <option value="cheap">{L('Cheapest first', 'Más baratos primero')}</option>
            <option value="new">{L('Newest first', 'Más nuevos primero')}</option>
          </select></label>
        </div>
        {list.length === 0 && <State>{L('This shelf is empty. Somebody probably knocked everything off.', 'Este estante está vacío. Seguro alguien lo tiró todo.')}</State>}
        <ul className="shop">{list.slice(0, shown).map(({ cat, price }) => (
          <li key={cat.id} className={cat.crown ? 'royal' : ''}>
            <Michi dna={cat.dna} crown={cat.crown} sky />
            <div className="tag"><h2>{L(`Cat #${cat.id}`, `Michi #${cat.id}`)}</h2>
              <small>{cat.crown > 0 ? `${kings[cat.crown]} · ${planetOf(cat.traits.sky)}` : planetOf(cat.traits.sky)}</small>
              <small className="traits">{traits(cat.traits)}</small>
              <strong>{gnot(price)}</strong>
              {cat.owner === s.me ? <a className="btn ghost" href="#/cats">{L('It is yours', 'Es tuyo')}</a>
                : asking === cat.id ? <div className="ask" role="group">
                  <p>{L(`Pay ${gnot(price)} for cat #${cat.id}?`, `¿Pagar ${gnot(price)} por el michi #${cat.id}?`)}</p>
                  <button className="btn ghost" onClick={() => ask(undefined)}>{L('Cancel', 'Cancelar')}</button>
                  <button className="btn" disabled={s.busy || !armed} onClick={async () => {
                    if (await s.act(L(`Cat #${cat.id} is yours`, `El michi #${cat.id} es tuyo`), 'Buy', [cat.id], price)) { ask(undefined); reload() }
                  }}>{L('Confirm', 'Confirmar')}</button></div>
                : <button className="btn" disabled={s.busy} onClick={() => (s.me ? ask(cat.id) : s.connect())}>{L('Buy', 'Comprar')}</button>}
              {chain.catOnChain(cat.id) && <a href={chain.catOnChain(cat.id)} target="_blank" rel="noreferrer">{L('See it on chain', 'Verlo en la cadena')}</a>}
            </div>
          </li>))}</ul>
        {list.length > shown && <p className="more"><button className="btn ghost" onClick={() => setShown(shown + PAGE)}>{L(`Show more, ${list.length - shown} left`, `Ver más, quedan ${list.length - shown}`)}</button></p>}
      </>)}
    </div>
  )
}

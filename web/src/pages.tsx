import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import * as chain from './chain'
import { gnot, short, STORAGE, type Cat, type Edition, type Hack, type Project } from './chain'
import { Arrow, Channels, Survivors, Tv, useBoxes, useChannels } from './Tv'
import { Countdown, LISTS, Michi, State, When, pose, useKings, useL, useLive, useShown, useTraits } from './ui'

export type Act = (what: string, func: string, args: (string | number)[], send?: number) => Promise<boolean>
export type Session = { me?: string; act: Act; connect: () => void; busy: boolean }

function useStage() {
  const L = useL()
  return (h: Hack) => {
    if (h.status === 'finished') return L('Finished', 'Terminada')
    if (h.status === 'refunding') return L('Cancelled, refunds open', 'Cancelada, con devoluciones')
    if (h.status === 'building') return chain.now() < h.starts ? L('Tickets on sale', 'Entradas a la venta') : L('Building', 'Construyendo')
    const round = h.final ? L('The final', 'La final') : L(`Round ${h.round}`, `Ronda ${h.round}`)
    return h.tie ? `${round}, ${L('runoff', 'desempate')} ${h.tie}` : round
  }
}
const waiting = (h: Hack) => h.status === 'judging' && chain.now() < h.roundStart
/** The stage ended and somebody has to start the next one. A contract can't do it by itself. */
const stuck = (h: Hack) => (h.status === 'building' && chain.now() >= h.buildEnds) || (h.status === 'judging' && chain.now() >= h.roundEnd)
/** Pressing Advance now cancels it: too few projects at the close, or nobody voted in a main round. */
const cancels = (h: Hack) => stuck(h) && (h.status === 'building' ? h.projects < 3 : h.tie === 0 && h.ballots === 0)
/** Others may buy while the wallet is open. The contract returns what's left over. */
const margin = (step: number) => 5 * step
const deadline = (h: Hack) => (h.status === 'building' ? h.buildEnds : waiting(h) ? h.roundStart : h.status === 'judging' ? h.roundEnd : 0)

/** Editions are named by the contract in English: Daily #3. */
function useTitle() {
  const L = useL(), shown = useShown()
  return (h: Hack) => (h.kind < 0 ? shown(h.title) : h.title.replace(/^(Daily|Weekly|Monthly)\b/, (w) => L(w, ['Diaria', 'Semanal', 'Mensual'][h.kind])))
}

// ---------------------------------------------------------------- planets

export const worlds = ['sand', 'yarn', 'kibble']

/** The ship crashed. Each format is the planet where the cats got stranded. */
export function usePlanets() {
  const L = useL()
  return [
    { name: L('Litterbox Prime', 'Arenero Mayor'), format: L('Daily', 'Diaria'), when: L('Every day at 00:00 UTC', 'Cada día a las 00:00 UTC'),
      theme: L('Bring any project, made with anything.', 'Trae cualquier proyecto, hecho con lo que quieras.'),
      story: L('The ship came down in the biggest litter box in the galaxy. It has cities, traffic and taxes, but nobody has ever scooped. We leave tonight. Please build fast.', 'La nave cayó en el arenero más grande de la galaxia. Tiene ciudades, tráfico e impuestos, pero nadie ha limpiado nunca. Nos vamos hoy en la noche. Por favor, crea rápido.') },
    { name: L('Yarnia', 'Estambria'), format: L('Weekly', 'Semanal'), when: L('Every Monday at 00:00 UTC', 'Cada lunes a las 00:00 UTC'),
      theme: L('Bring a project that runs on Gno.land.', 'Trae un proyecto que funcione en Gno.land.'),
      story: L('The pilot saw a ball of yarn the size of a moon and did what any cat would do. Now the ship is part of it. The ship lifts off on Sunday, so the knots have to be out by Thursday night.', 'El piloto vio un ovillo del tamaño de una luna e hizo lo que haría cualquier michi. Ahora la nave es parte del ovillo. La nave despega el domingo, así que los nudos tienen que salir antes del jueves a la noche.') },
    { name: L('Kibble Major', 'Croqueta Mayor'), format: L('Monthly', 'Mensual'), when: L('Day 1 of every month at 00:00 UTC', 'El día 1 de cada mes a las 00:00 UTC'),
      theme: L('Bring your big project, made with anything.', 'Trae tu proyecto grande, hecho con lo que quieras.'),
      story: L('We stopped for a snack on a planet made of kibble. That was a mistake: nobody fits through the door anymore. There is a month to invent a way home, or a bigger door.', 'Paramos a picar algo en un planeta de croquetas. Fue un error: ya nadie cabe por la puerta. Queda un mes para inventar cómo volver a casa, o una puerta más grande.') },
  ]
}

/** Where a cat was born, from its sky: the three planets, or the ship for special events. */
export function usePlanetOf() {
  const L = useL(), planets = usePlanets()
  return (sky: number) => planets[sky]?.name ?? L('Born on the ship', 'Nacido en la nave')
}

/** What the network keeps for storing a transaction, said where people decide. */
export function useStorage() {
  const L = useL()
  return (u: number) => chain.PREVIEW
    ? L(`On the real chain, about ${gnot(u)} would also stay with the network for storage.`, `En la red real, además, unos ${gnot(u)} se quedarían en la red por el almacenamiento.`)
    : L(`About ${gnot(u)} more stays with the network for storage and never comes back; Adena shows the exact amount before you sign.`, `Unos ${gnot(u)} más se quedan en la red por el almacenamiento y no vuelven; Adena muestra la cifra exacta antes de firmar.`)
}

// ---------------------------------------------------------------- home

export function Home() {
  const L = useL()
  const { data, error } = useLive(async () => {
    const [calendar, hacks] = await Promise.all([chain.getCalendar(), chain.getHacks()])
    return { calendar, hacks, past: hacks.filter((h) => !calendar.some((e) => e.hack === h.id)).slice(0, 12) }
  }, [])
  return (
    <>
      <section className="hero">
        <div className="hero-text wrap">
          <h1>{L('Cats are going to judge you', 'Los michis van a juzgarte')}</h1>
          <p>{L('Their ship crashed and only a good project can lift it. Get your ticket, keep the alien cat that comes with it, show what you built in three minutes and survive the vote. The best one keeps the pot.', 'Su nave se estrelló y solo un buen proyecto la levanta. Compra tu entrada, quédate con el michi alienígena que trae de regalo, muestra lo que creaste en tres minutos y sobrevive a la votación. El mejor se lleva el pozo.')}</p>
          <a className="btn light" href="#hackathons" onClick={(e) => { e.preventDefault(); document.getElementById('hackathons')?.scrollIntoView({ behavior: 'smooth' }) }}>
            {L('Choose a planet', 'Elegir planeta')}
          </a>
          {!chain.PREVIEW && <a className="btn ghost try" href="?practice#/">{L('Try it free, no wallet', 'Probar gratis, sin billetera')}</a>}
        </div>
        <div className="crowd" aria-hidden="true">
          <Michi className="c1" dna={pose(2, 1, 0, 0, 0, 1)} />
          <Michi className="c2" dna={pose(4, 2, 1, 2, 3)} />
          <Michi className="c3" dna={pose(6, 3, 1, 0, 0, 3)} />
          <Michi className="c4" dna={pose(7, 2, 3, 3)} />
          <Michi className="c5" dna={pose(3, 3, 2, 0, 0, 2)} />
          <Michi className="c6" dna={pose(1, 2, 4, 0, 1)} />
          <span className="michi c0">{['ant', 'fur', 'iris'].map((l) => <img key={l} src={`./michi/hero-${l}.webp`} alt="" draggable={false} />)}</span>
        </div>
        <img className="moon" src="./scenes/moon.webp" alt="" draggable={false} />
      </section>

      <section className="space" id="hackathons"><div className="wrap">
        <h2>{L('Three planets, three ways out', 'Tres planetas, tres formas de salir')}</h2>
        <p className="lead">{L('Each planet is a hackathon. One takes off every night, one every Sunday and one at the end of the month. On all of them, the best project keeps the pot.', 'Cada planeta es una hackatón. Uno despega cada noche, otro cada domingo y otro a fin de mes. En todos, el mejor proyecto se lleva el pozo.')}</p>
        {!data ? <State error={error} /> : (
          <div className="planets">{data.calendar.map((e) => <PlanetCard key={e.kind} e={e} h={data.hacks.find((h) => h.id === e.hack)} />)}</div>
        )}
      </div></section>
      <section className="journey">
        <div className="wrap"><h2>{L('How to get off this planet', 'Cómo salir de este planeta')}</h2></div>
        <ol>
          <li className="scene crash"><img src="./scenes/crash.webp" width={1700} height={1417} alt="" loading="lazy" draggable={false} />
            <div><h3>{L('Get your ticket', 'Compra tu entrada')}</h3><p>{L('What you pay goes to the pot, and each ticket costs a bit more than the last, so landing early is cheaper. It comes with an alien cat, yours to keep.', 'Lo que pagas va al pozo, y cada entrada cuesta un poco más que la anterior: aterrizar temprano sale más barato. Trae de regalo un michi alienígena que es tuyo para siempre.')}</p></div></li>
          <li className="scene onair"><img src="./scenes/onair.webp" width={1600} height={886} alt="" loading="lazy" draggable={false} />
            <div><h3>{L('Show what you built', 'Muestra lo que creaste')}</h3><p>{L('Three minutes on YouTube. Get to the point: a bored cat falls asleep. You can change it until entries close, but a tie nobody breaks goes to the final version that came in first, so each change gives up your turn.', 'Tres minutos en YouTube. Ve al grano: un michi aburrido se duerme. Puedes cambiarlo hasta que cierren las entregas, pero un empate que nadie rompe se lo lleva la versión final que llegó primero: cada cambio te hace perder el turno.')}</p></div><img className="strand" src="./scenes/yarn-b.webp" width={1500} height={540} alt="" loading="lazy" /></li>
          <li className="scene jury"><img src="./scenes/jury.webp" width={1700} height={1398} alt="" loading="lazy" draggable={false} />
            <div><h3>{L('Judge like a cat', 'Juzga como un michi')}</h3><p>{L('You get nine rivals, one for each life. Watch them on the alien TV, tick your notebook and vote for the three that should go on. Each vote is one point, in no order.', 'Te tocan nueve rivales, uno por cada vida. Míralos en la tele alienígena, marca tu libreta y vota por los tres que deben seguir. Cada voto vale un punto, sin orden.')}</p></div><img className="strand" src="./scenes/yarn-a.webp" width={1500} height={540} alt="" loading="lazy" /></li>
          <li className="scene landed"><img src="./scenes/landed.webp" width={1700} height={1600} alt="" loading="lazy" draggable={false} />
            <div><h3>{L('Land on your feet', 'Cae de pie')}</h3><p>{L('Only ten reach the final, and there every cat has one vote, for the champion. The champion keeps 70% of the pot and the other finalists share the rest. The house takes nothing today, and can never take more than 5%.', 'Solo diez llegan a la final, y ahí cada michi tiene un voto, para el campeón. El campeón se lleva el 70% del pozo y los demás finalistas se reparten el resto. La casa hoy no cobra nada, y nunca podrá cobrar más del 5%.')}</p></div></li>
        </ol>
      </section>

      {data && data.past.length > 0 && <section className="wrap flights">
        <h2>{L('Other flights', 'Otros vuelos')}</h2>
        {chain.PREVIEW && <p className="lead">{L('Invented for practice, so you can see how one ends. Nothing here is on the chain.', 'Inventados para practicar, así ves cómo termina uno. Nada de esto está en la cadena.')}</p>}
        <Board hacks={data.past} /></section>}
    </>
  )
}

const riders = ['yawn', 'kit', 'coon']

function PlanetCard({ e, h }: { e: Edition; h?: Hack }) {
  const L = useL(), planet = usePlanets()[e.kind], started = chain.now() >= e.starts
  const to = h ? `#/hack/${h.id}` : `#/planet/${e.kind}`
  return (
    <article className={`planet ${worlds[e.kind]}`}>
      <a className="globe" href={to} tabIndex={-1} aria-hidden="true">
        <img src={`./planets/${worlds[e.kind]}.webp`} alt="" draggable={false} /><img className={`rider ${riders[e.kind]}`} src={`./scenes/cat-${riders[e.kind]}.webp`} alt="" draggable={false} /></a>
      <h3>{planet.name}</h3>
      <p><b>{planet.format}.</b> {planet.when}</p>
      <dl>
        <div><dt>{L('Pot', 'Pozo')}</dt><dd>{gnot(h?.pot ?? 0)}</dd></div>
        <div><dt>{L('The crew', 'La tripulación')}</dt><dd>{h?.cats ?? 0}</dd></div>
        <div><dt>{started ? L('Open now, closes in', 'Abierta, cierra en') : L('Tickets on sale, lands in', 'Entradas a la venta, aterriza en')}</dt><dd><Countdown to={started ? e.buildEnds : e.starts} /></dd></div>
        <div><dt>{L('Entries close', 'Cierran entregas')}</dt><dd><When at={e.buildEnds} /></dd></div>
      </dl>
      <a className="btn" href={to}>{L('Land here', 'Aterrizar aquí')}</a>
    </article>
  )
}

/** Every other hackathon, on the departures board. */
function Board({ hacks }: { hacks: Hack[] }) {
  const L = useL(), stage = useStage(), title = useTitle()
  return (
    <div className="board"><table>
      <thead><tr><th>{L('Flight', 'Vuelo')}</th><th>{L('Destination', 'Destino')}</th><th>{L('Crew', 'Tripulación')}</th><th>{L('Pot', 'Pozo')}</th><th>{L('Status', 'Estado')}</th></tr></thead>
      <tbody>{hacks.map((h) => (
        <tr key={h.id}>
          <td>MH{String(h.id).padStart(3, '0')}</td>
          <td><a href={`#/hack/${h.id}`}>{title(h)}</a></td>
          <td>{h.cats}</td>
          <td>{gnot(h.pot)}</td>
          <td className={h.status}>{stuck(h) ? (cancels(h) ? L('Ready to close', 'Lista para cerrar') : h.status === 'building' ? L('Ready to vote', 'Lista para votar') : L('Ready to count', 'Lista para contar')) : stage(h)}{!stuck(h) && deadline(h) > 0 && <> <Countdown to={deadline(h)} /></>}</td>
        </tr>))}</tbody>
    </table></div>
  )
}

// ---------------------------------------------------------------- one planet

const toMine = () => document.getElementById('mine')?.scrollIntoView({ behavior: 'smooth' })
const toBoard = () => document.getElementById('board')?.scrollIntoView({ behavior: 'smooth', block: 'center' })

function Landing({ kind, name, about, children }: { kind: number; name: string; about?: string; children: ReactNode }) {
  const planet = usePlanets()[kind]
  return (
    <header className={`landing ${worlds[kind] ?? 'ship'}`}>
      <div className="wrap"><h1>{planet ? planet.name : name}</h1>
        {planet ? <><p>{planet.story}</p><p><b>{name}.</b> {planet.theme}</p></> : <p>{about}</p>}
        <div className="now">{children}</div></div>
      {planet && <img className="globe" src={`./planets/${worlds[kind]}.webp`} alt="" />}
      <i className="ground" /><img className={`castaway ${riders[kind] ?? 'coon'}`} src={`./scenes/cat-${riders[kind] ?? 'coon'}.webp`} alt="" draggable={false} />
    </header>
  )
}

/** A planet nobody has landed on yet: same story, hours and rules, and the first ticket. */
export function PlanetPage({ kind, s }: { kind: number; s: Session }) {
  const L = useL(), planet = usePlanets()[kind], boxes = useBoxes()
  const { data, error } = useLive(chain.getCalendar, [])
  const e = data?.find((x) => x.kind === kind)
  useEffect(() => { if (e && e.hack >= 0) location.replace(`#/hack/${e.hack}`) }, [e?.hack])
  if (!planet) return <div className="wrap page"><State error="planet not found" /></div>
  if (!e) return <div className="wrap page"><State error={error} /></div>
  const price = e.price + e.deposit, started = chain.now() >= e.starts
  return (<>
    <Landing kind={kind} name={planet.format}>
      <button className="btn light" onClick={toBoard}>{L('See how to enter', 'Ver cómo entrar')}</button></Landing>
    <div className="wrap page split">
      <div>
        <h2 className="first">{L('What to show the cats', 'Qué mostrarles a los michis')}</h2>
        <p className="lead">{L('A YouTube video, three minutes at most. They will watch it on the alien TV with a notebook in their paw, looking for this:', 'Un video de YouTube de tres minutos como máximo. Lo verán en la tele alienígena, con la libreta en la pata, buscando esto:')}</p>
        <div className="brief"><ul>{boxes.map((b) => <li key={b}>{b}</li>)}</ul></div>
        <h2>{L('What is at stake', 'Qué está en juego')}</h2>
        <p className="lead">{L('Everything paid for the cats, plus the deposits of judges who miss a round. The champion keeps 70% and the other finalists share the rest. The house takes nothing today, and can never take more than 5%.', 'Todo lo que se pagó por los michis, más las garantías de los jueces que faltan a una ronda. El campeón se lleva el 70% y los demás finalistas se reparten el resto. La casa hoy no cobra nada, y nunca podrá cobrar más del 5%.')} {[L('And its cat evolves into a legendary Bronze King, forever.', 'Y su michi evoluciona a Michi Rey de bronce, legendario para siempre.'), L('And its cat evolves into a legendary Silver King, forever.', 'Y su michi evoluciona a Michi Rey de plata, legendario para siempre.'), L('And its cat evolves into a legendary Gold King, forever.', 'Y su michi evoluciona a Michi Rey de oro, legendario para siempre.')][kind]}</p>
      </div>
      <aside className="pass" id="board">
        <header><b>{L('Boarding pass', 'Pase de abordar')}</b><span>{L('Seat', 'Asiento')} 1</span></header>
        <strong className="pot">{gnot(price)}</strong>
        <p>{L('for the first ticket, with a cat as a present', 'por la primera entrada, con un michi de regalo')}</p>
        <div className="clock"><span>{started ? L('Open now, closes in', 'Abierta, cierra en') : L('Tickets on sale, lands in', 'Entradas a la venta, aterriza en')}</span><b><Countdown to={started ? e.buildEnds : e.starts} /></b></div>
        {!started && <Landed starts={e.starts} closes={e.buildEnds} />}
        <button className="btn" disabled={s.busy} onClick={async () => {
            if (!s.me) return s.connect()
            if (!await s.act(L('You have your ticket, and a new cat', 'Ya tienes tu entrada, y un michi nuevo'), 'Enter', [kind, e.starts], price + margin(e.step))) return
            const opened = (await chain.getCalendar()).find((x) => x.kind === kind)
            if (opened && opened.hack >= 0) location.hash = `#/hack/${opened.hack}`
          }}>{s.me ? L('Get the first ticket', 'Comprar la primera entrada') : (chain.PREVIEW ? L('Try it for free', 'Probar gratis') : L('Connect to get a ticket', 'Conecta para comprar'))}</button>
        <Cost price={e.price} step={e.step} deposit={e.deposit} storage={STORAGE.firstTicket} />
        <Schedule h={{ ...e, projects: 0 }} />
      </aside>
    </div>
  </>)
}

// ---------------------------------------------------------------- one hackathon

export function HackPage({ id, s }: { id: number; s: Session }) {
  const L = useL(), stage = useStage(), title = useTitle(), kings = useKings(), shown = useShown(), storage = useStorage()
  const { data, error, reload } = useLive(async () => {
    const h = await chain.getHack(id)
    const [projects, cats] = await Promise.all([chain.getProjects(h), chain.getCats(h)])
    // the entry belongs to the wallet that bought it; a cat that changed hands is only a present
    const mine = cats.filter((c) => c.owner === s.me && !c.moves)
    const skin = s.me ? await chain.getSkin(s.me).catch(() => undefined) : undefined
    // in a runoff the cats whose project is level get nothing to judge
    const sitting = h.status === 'judging' && h.tie > 0 && mine.some((c) => c.project >= 0 && c.voted !== h.ballot)
      ? (await chain.getAssignment(mine[0].id)).length === 0 : false
    return { h, projects, cats, mine, skin, sitting }
  }, [id, s.me])
  if (!data) return <div className="wrap page"><State error={error} /></div>
  const { h, projects, cats, mine, skin, sitting } = data
  const late = h.kind >= 0 && h.status === 'building' && h.buildEnds - chain.now() < 3600
  const champion = projects.find((p) => p.champion)
  const due = deadline(h)
  const over = due > 0 && chain.now() >= due
  const sorted = [...projects].sort((a, b) => Number(b.champion) - Number(a.champion) || b.prize - a.prize || (a.out || 99) - (b.out || 99) || a.id - b.id)

  const alive = sorted.filter((p) => !p.out), out = sorted.filter((p) => p.out)
  // a finished one shows what it paid, which counts the deposits of those who missed a round
  const finished = h.status === 'finished', paid = finished ? paidOut(h, projects) : h.pot
  const potLabel = !finished ? L('in the pot', 'en el pozo') : h.feeBps > 0 ? L('paid in prizes and the house share', 'pagados en premios y la parte de la casa') : L('paid in prizes', 'pagados en premios')

  return (<>
    <Landing kind={h.kind} name={title(h)} about={h.about}>
      <b className="pot">{gnot(paid)}<small>{potLabel}</small></b>
      {mine.length > 0 ? <button className="btn light" onClick={toMine}>{h.status === 'building' && !over && mine[0].project < 0 ? L('Send my project', 'Enviar mi proyecto') : L('My entry', 'Mi participación')}</button>
        : h.status === 'building' && !over && late ? <a className="btn light" href={`#/planet/${h.kind}`}>{L('Go to the next edition', 'Ir a la próxima edición')}</a>
        : <button className="btn light" onClick={toBoard}>{h.status === 'building' && !over ? L('Get a ticket', 'Comprar entrada') : L('See the details', 'Ver los detalles')}</button>}
    </Landing>
    {mine.map((c) => <MyEntry key={c.id} c={c} h={h} p={projects.find((p) => p.id === c.project)} s={s} skin={skin} sitting={sitting} done={reload} />)}
    {alive.length > 0 && <section className={`show ${worlds[h.kind] ?? 'ship'}`}>
      <h2>{h.round === 0 ? (h.projects === 1 ? L('1 project on TV', '1 proyecto en la tele') : L(`${h.projects} projects on TV`, `${h.projects} proyectos en la tele`))
        : h.status === 'finished' ? L('They landed on their feet', 'Cayeron de pie') : L(`${alive.length} survivors on TV`, `${alive.length} sobrevivientes en la tele`)}</h2>
      <Survivors projects={alive} hack={h.id} kind={h.kind} /></section>}
    <div className="wrap page split">
      <div>
        {champion && (
          <div className="champion">
            <Michi dna={champion.dna} crown={chain.crownOf(h.kind)} sky />
            <div><h2>{shown(champion.title)}</h2>
              <b className="title">{kings[chain.crownOf(h.kind)]}</b>
              <p>{L(`Champion of this hackathon. It won ${gnot(champion.prize)}.`, `Campeón de esta hackatón. Ganó ${gnot(champion.prize)}.`)}</p>
              <a href={`#/hack/${h.id}/${champion.id}`}>{L('See the project', 'Ver el proyecto')}</a></div>
          </div>
        )}

        <h2 className="first">{h.status === 'finished' ? L('Finalists', 'Finalistas') : L('Still in the race', 'Siguen en carrera')}</h2>
        {projects.length === 0 ? <State>{L('Nothing on TV yet. The first video gets the whole screen.', 'Todavía no hay nada en la tele. El primer video tendrá toda la pantalla.')}</State>
          : <ul className="projects">{alive.map((p) => (
            <li key={p.id}><a href={`#/hack/${h.id}/${p.id}`}><Michi dna={p.dna} crown={p.champion ? chain.crownOf(h.kind) : 0} sky />
              <div><h3>{shown(p.title)}</h3><p>{p.about}</p>{p.prize > 0 && <small className="won">{L(`Won ${gnot(p.prize)}`, `Ganó ${gnot(p.prize)}`)}</small>}</div></a></li>))}</ul>}
        {out.length > 0 && <><h2>{L('Lost in space', 'Perdidos en el espacio')}</h2>
          <ul className="lost">{out.map((p) => <li key={p.id}><a href={`#/hack/${h.id}/${p.id}`}><Michi dna={p.dna} />{shown(p.title)}<small>{L(`Out in round ${p.out}`, `Salió en la ronda ${p.out}`)}</small></a></li>)}</ul></>}
      </div>

      <aside className="pass" id="board">
        <header><b>{L('Boarding pass', 'Pase de abordar')}</b>{h.status === 'building' && !over && mine.length === 0 && <span>{L('Seat', 'Asiento')} {h.cats + 1}</span>}</header>
        <strong className="pot">{gnot(paid)}</strong>
        <p>{potLabel}</p>
        {paid > h.pot && <small>{L(`Includes ${gnot(paid - h.pot)} in deposits from cats that missed a round.`, `Incluye ${gnot(paid - h.pot)} de garantías de michis que faltaron a una ronda.`)}</small>}
        <div className="clock"><span>{stage(h)}{waiting(h) ? L(', vote opens in', ', se vota en') : h.status === 'building' && L(', entries close in', ', cierran en')}</span>{due > 0 && <b><Countdown to={due} /></b>}</div>
        {h.status === 'building' && chain.now() < h.starts && <Landed starts={h.starts} closes={h.buildEnds} />}

        {h.status === 'building' && !over && mine.length === 0 && late && (
          <p className="warn">{L('The last hour before entries close is for the next edition, so nobody pays for a hackathon with minutes left. ', 'La última hora antes del cierre es para la próxima edición, así nadie paga por una hackatón a la que le quedan minutos. ')}
            <a href={`#/planet/${h.kind}`}>{L('Land on the next edition of this planet', 'Aterriza en la próxima edición de este planeta')}</a>.</p>)}
        {h.status === 'building' && !over && mine.length === 0 && !late && (
          <>
            <button className="btn" disabled={s.busy} onClick={async () => {
              if (!s.me) return s.connect()
              if (h.kings) { // the first king of yours that can open the door
                let king: Cat | undefined
                for (const c of await chain.getMyCats(s.me)) if (!king && c.crown > 0 && !(await chain.kingUsed(h.id, c.id))) king = c
                if (!king) { location.hash = '#/shop'; return }
                await s.act(L('The king is in', 'El rey ya entró'), 'EnterWithKing', [h.id, king.id], h.price + h.deposit)
              } else await s.act(L('You have your ticket, and a new cat', 'Ya tienes tu entrada, y un michi nuevo'), 'BuyCat', [h.id], h.price + h.deposit + margin(h.step))
              reload()
            }}>{s.me && h.kings ? L(`Enter with my king, ${gnot(h.deposit)} deposit`, `Entrar con mi rey, ${gnot(h.deposit)} de garantía`) : s.me ? L(`Get a ticket for ${gnot(h.price + h.deposit)}`, `Comprar entrada por ${gnot(h.price + h.deposit)}`) : (chain.PREVIEW ? L('Try it for free', 'Probar gratis') : L('Connect to get a ticket', 'Conecta para comprar'))}</button>
            {h.kings ? <p>{L('Only for champions. You need a legendary king, which stays yours, and the ticket is free.', 'Solo para campeones. Necesitas un Michi Rey, que sigue siendo tuyo, y la entrada es gratis.')} <small>{storage(STORAGE.ticket)}</small></p> : <Cost price={h.price} step={h.step} deposit={h.deposit} storage={STORAGE.ticket} />}
          </>
        )}
        {(h.status === 'building' || h.status === 'judging') && <Schedule h={h} />}
        {mine.length > 0 && h.status === 'building' && !over && <><p>{L('You already have your ticket. It is one per wallet, so every vote counts the same.', 'Ya tienes tu entrada. Es una por billetera, para que todos los votos valgan igual.')}</p>
          <button className="btn" onClick={toMine}>{L('Go to my entry', 'Ir a mi participación')}</button></>}
        {h.status === 'judging' && (waiting(h) || !over) && (!s.me ? <a className="btn" href="#/judge">{L('Judge with my cat', 'Juzgar con mi michi')}</a>
          : mine.length === 0 ? null
          : mine[0].voted === h.ballot ? <p>{L('Your cat already voted. The votes are counted on', 'Tu michi ya votó. Los votos se cuentan el')} <When at={h.roundEnd} />.</p>
          : sitting ? <p>{L('Your project is in this runoff, so your cat sits this one out.', 'Tu proyecto está en este desempate, así que tu michi no vota esta vez.')}</p>
          : <a className="btn" href="#/judge">{L('Judge with my cat', 'Juzgar con mi michi')}</a>)}
        {h.status === 'judging' && <p>{h.tie ? L(`${h.ballots} votes in this runoff so far.`, `Van ${h.ballots} votos en este desempate.`) : L(`${h.ballots} of ${h.cats} cats have voted.`, `Votaron ${h.ballots} de ${h.cats} michis.`)}</p>}
        <Advance h={h} s={s} done={reload} />
        {h.status === 'refunding' && <p>{L('This ship never took off: there were fewer than three projects, or nobody voted in a round. Every ticket, deposit and sponsorship comes back. Network fees and storage don\'t: they stayed with the network.', 'Esta nave no despegó: hubo menos de tres proyectos, o nadie votó en una ronda. Vuelven todas las entradas, garantías y patrocinios. Las comisiones y el almacenamiento de la red no: se quedaron en la red.')}</p>}

        <dl>
          <div><dt>{L('Cats', 'Michis')}</dt><dd>{h.cats}</dd></div>
          <div><dt>{L('Champion', 'Campeón')}</dt><dd>70%</dd></div>
          <div><dt>{L('Other finalists', 'Otros finalistas')}</dt><dd>{30 - h.feeBps / 100}%</dd></div>
          {h.feeBps > 0 && <div><dt>{L('House', 'La casa')}</dt><dd>{h.feeBps / 100}%</dd></div>}
          <div><dt>{L('Opened by', 'La abrió')}</dt><dd title={h.organizer}>{short(h.organizer)}</dd></div>
        </dl>
        {(h.status === 'building' || h.status === 'judging') && <small>{L('The deposits of judges who miss a round are added to the prize.', 'Las garantías de los jueces que faltan a una ronda se suman al premio.')}</small>}
        {h.feeBps > 0 && <small>{L(`The house's ${h.feeBps / 100}% keeps the lights on: it pays for the keeper that moves every stage on time.`, `El ${h.feeBps / 100}% de la casa mantiene las luces encendidas: paga al guardián que mueve cada etapa a tiempo.`)}</small>}
        {h.sponsors.length > 0 && <div className="sponsors"><h3>{L('Sponsors', 'Patrocinadores')}</h3>
          {h.sponsors.map((x, i) => <p key={i}>{shown(x.name)}<b>{gnot(x.amount)}</b>
            {h.status === 'refunding' && (x.refunded ? <small>{L('Returned', 'Devuelto')}</small> : <button className="btn small" disabled={s.busy} onClick={async () => {
              if (!s.me) return s.connect()
              if (await s.act(L('Money returned', 'Dinero devuelto'), 'RefundSponsor', [h.id, i])) reload()
            }}>{L('Return it', 'Devolver')}</button>)}</p>)}</div>}
        {h.status === 'building' && !over && <SponsorForm h={h} s={s} done={reload} />}
      </aside>

      <section className="crew">
        <div className="cupola" aria-hidden="true"><img src="./scenes/cupola.webp" alt="" loading="lazy" draggable={false} />
          {cats.slice(-7).reverse().map((c, i) => <span key={c.id} className={`w${i}`}><Michi dna={c.dna} crown={c.crown} sky /></span>)}</div>
        <div><h2>{L('The crew', 'La tripulación')}</h2>
          <p>{L('Every cat is an NFT with its own number. No two have the same mix of fur, eyes, antennae, horns and tentacles: the contract checks before each ticket.', 'Cada michi es un NFT con su propio número. No hay dos con la misma mezcla de pelaje, ojos, antenas, cuernos y tentáculos: el contrato lo revisa antes de cada entrada.')}</p></div>
        <div className="hull">{cats.slice(0, 60).map((c) => <figure key={c.id}><Michi dna={c.dna} crown={c.crown} sky /><figcaption>#{c.id}</figcaption></figure>)}</div>
      </section>
    </div>
  </>)
}

/** What a finished hackathon paid: every prize plus the house share, which finish() in judge.gno takes from the same total. */
function paidOut(h: Hack, projects: Project[]) {
  const prizes = projects.reduce((sum, p) => sum + p.prize, 0), net = (t: number) => t - Math.floor((t * h.feeBps) / 10000)
  let total = Math.floor((prizes * 10000) / (10000 - h.feeBps))
  while (total > prizes && net(total - 1) >= prizes) total--
  return total
}

/** An edition that sells tickets before its ship lands. */
function Landed({ starts, closes }: { starts: number; closes: number }) {
  const L = useL()
  return <p>{L('Open for tickets. The ship lands on', 'Ya se venden entradas. La nave aterriza el')} <When at={starts} />{L(', and entries close on', ', y las entregas cierran el')} <When at={closes} />.</p>
}

function Cost({ price, step, deposit, storage }: { price: number; step: number; deposit: number; storage: number }) {
  const L = useL(), fee = useStorage()
  return <small>{L(`${gnot(price)} go to the pot and don't come back, with or without a project. ${gnot(deposit)} are a deposit that comes back if you judge every round. Each cat costs ${gnot(step)} more than the last, so you send a little extra and the contract returns what's left over.`,
    `${gnot(price)} van al pozo y no vuelven, con o sin proyecto. ${gnot(deposit)} son una garantía que vuelve si juzgas en todas las rondas. Cada michi cuesta ${gnot(step)} más que el anterior, así que envías un poco de más y el contrato devuelve lo que sobre.`)} {fee(storage)} {L('If the hackathon is cancelled, the ticket and the deposit come back; network fees and storage don\'t.', 'Si la hackatón se cancela, vuelven la entrada y la garantía; las comisiones y el almacenamiento de la red no.')}</small>
}

/** Shown wherever people wait for a stage that already ended. */
function Advance({ h, s, done }: { h: Hack; s: Session; done: () => void }) {
  const L = useL()
  if (!stuck(h)) return null
  return (
    <div className="advance">
      <button className="btn" disabled={s.busy} onClick={async () => {
        if (!s.me) return s.connect()
        await s.act(cancels(h) ? L('Closed. Refunds are open', 'Cerrada. Ya se puede pedir la devolución') : L('Done. The page shows what comes next', 'Listo. La página muestra lo que sigue'), 'Advance', [h.id])
        done()
      }}>{cancels(h) ? L('Close it and refund everyone', 'Cerrarla y devolver a todos') : h.status === 'building' ? L('Start the voting', 'Empezar la votación') : L('Count the votes', 'Contar los votos')}</button>
      <small>{cancels(h)
        ? (h.status === 'building' ? L('Fewer than three projects arrived, so it can\'t be judged. Anyone can press it; whoever does pays a small network fee.', 'Llegaron menos de tres proyectos, así que no se puede juzgar. Cualquiera puede pulsarlo; quien lo haga paga una pequeña comisión de la red.')
          : L('Nobody voted in this round, so nobody deserves the pot. Anyone can press it; whoever does pays a small network fee.', 'Nadie votó en esta ronda, así que nadie merece el pozo. Cualquiera puede pulsarlo; quien lo haga paga una pequeña comisión de la red.'))
        : L('It\'s time, and anyone can press it. Whoever does pays a small network fee, which doesn\'t come back.', 'Ya es la hora y cualquiera puede pulsarlo. Quien lo haga paga una pequeña comisión de la red, que no vuelve.')}</small>
    </div>
  )
}

function SponsorForm({ h, s, done }: { h: Hack; s: Session; done: () => void }) {
  const L = useL(), storage = useStorage()
  return (
    <details>
      <summary>{L('Add money to the pot', 'Sumar dinero al pozo')}</summary>
      <Form s={s} button={L('Sponsor', 'Patrocinar')} onSend={async (f) => {
        if (await s.act(L('Sponsored', 'Patrocinada'), 'Sponsor', [h.id, f.name], Math.round(Number(f.amount) * 1e6))) done()
      }}>
        <Field name="name" label={L('Name to show', 'Nombre que se verá')} min={2} max={40} say={L('A name of 2 to 40 characters.', 'Un nombre de 2 a 40 caracteres.')} />
        <Field name="amount" label="GNOT" type="number" value="10" min={1} step="0.000001" say={L('At least 1 GNOT.', 'Al menos 1 GNOT.')} />
      </Form>
      <small>{L('It only comes back if the hackathon is cancelled.', 'Solo se devuelve si la hackatón se cancela.')} {storage(STORAGE.sponsor)}</small>
    </details>
  )
}

// ---------------------------------------------------------------- one project

/** How a project is doing, said in one sentence; nothing before the voting or when it was cancelled. */
function useResult() {
  const L = useL()
  return (h: Hack, p: Project, yours: boolean) => {
    const it = yours ? L('Your project', 'Tu proyecto') : L('This project', 'Este proyecto')
    if (h.status === 'building' || h.status === 'refunding') return ''
    if (p.champion) return L(`${it} is the champion and won ${gnot(p.prize)}.`, `${it} es el campeón y ganó ${gnot(p.prize)}.`)
    if (p.out) return L(`${it} went out in round ${p.out}.`, `${it} salió en la ronda ${p.out}.`)
    if (h.status === 'judging') return L(`${it} is still in the race.`, `${it} sigue en carrera.`)
    return p.prize > 0 ? L(`${it} reached the final and won ${gnot(p.prize)}.`, `${it} llegó a la final y ganó ${gnot(p.prize)}.`) : L(`${it} reached the final.`, `${it} llegó a la final.`)
  }
}

export function ProjectPage({ hack, id }: { hack: number; id: number }) {
  const L = useL(), title = useTitle(), boxes = useBoxes(), shown = useShown(), result = useResult()
  const { data, error } = useLive(async () => {
    const [h, p, notes] = await Promise.all([chain.getHack(hack), chain.getProject(hack, id), chain.getFeedback(hack, id)])
    const skin = await chain.getCat(p.cat).then((c) => chain.getSkin(c.owner)).catch(() => undefined)
    return { h, p, notes, skin }
  }, [hack, id], LISTS)
  if (!data) return <div className="wrap page"><State error={error} /></div>
  const { h, p, notes, skin } = data
  const said = notes.filter((n) => n.text)
  return (<>
    <section className={`show solo ${worlds[h.kind] ?? 'ship'}`}>
      <a className="back" href={`#/hack/${h.id}`}>{title(h)}</a>
      <div className="survivors"><div className="room"><Tv p={p} kind={h.kind} sign={L(`Cat #${p.cat}`, `Michi #${p.cat}`)} /></div></div></section>
    <div className="wrap page split">
      <div>
        <h1>{shown(p.title)}</h1>
        <p className="lead">{p.about}</p>
        {result(h, p, false) && <p className={`result ${p.prize > 0 ? 'won' : ''}`}>{result(h, p, false)}</p>}
        <h2>{L('What the cats said', 'Lo que dijeron los michis')}</h2>
        {notes.length === 0 ? <State>{L('The cats are still napping. Their notes arrive with the first round.', 'Los michis siguen en su siesta. Sus notas llegan con la primera ronda.')}</State> : <>
          <ul className="tally">{boxes.map((box, i) => { const yes = notes.filter((n) => n.marks & (1 << i)).length
            return <li key={box}><span>{box}</span><meter min={0} max={notes.length} value={yes} /><b>{L(`${yes} of ${notes.length}`, `${yes} de ${notes.length}`)}</b></li> })}</ul>
          {said.length > 0 && <ul className="notes">{said.map((n) => <li key={`${n.round}-${n.seat}`}><Michi dna={pose(n.seat % 8, 1 + (n.seat % 3), n.seat % 6)} /><p>{n.text}</p></li>)}</ul>}
        </>}
      </div>
      <aside className="portrait"><Michi dna={(skin ?? p).dna} crown={skin ? skin.crown : p.champion ? chain.crownOf(h.kind) : 0} sky />
        <p>{skin && skin.id !== p.cat ? L(`Entered with cat #${p.cat}, dressed as #${skin.id}`, `Participa con el michi #${p.cat}, vestido de #${skin.id}`) : L(`Entered by cat #${p.cat}`, `Lo presentó el michi #${p.cat}`)}</p></aside>
    </div>
  </>)
}

// ---------------------------------------------------------------- my cats

export function CatsPage({ s }: { s: Session }) {
  const L = useL()
  const { data, error, reload } = useLive(async () => {
    const all = s.me ? await chain.getMyCats(s.me) : []
    const hacks = new Map((await chain.settled([...new Set(all.map((c) => c.hack))].map(chain.getHack))).map((h) => [h.id, h]))
    const [offers, skin] = s.me ? await Promise.all([chain.getOffers(), chain.getSkin(s.me)]).catch(() => [[], undefined] as const) : [[], undefined] as const
    return { cats: all.filter((c) => hacks.has(c.hack)), hacks, offers, skin }
  }, [s.me], LISTS)
  return (
    <div className="wrap page">
      <h1>{L('My cats', 'Mis michis')}</h1>
      <p className="lead">{L('Every ticket comes with a cat. Choose which one others see you as, sell the rest or give them away.', 'Cada entrada trae un michi de regalo. Elige con cuál te ven los demás, y vende o regala los otros.')}</p>
      {!s.me ? <NeedWallet s={s} /> : !data ? <State error={error} /> : data.cats.length === 0 ? (
        <State>{L('No cats yet, only silence. ', 'Todavía no tienes michis, solo silencio. ')}<a href="#/">{L('Get a ticket and one comes with it', 'Compra una entrada y te llevas uno')}</a></State>
      ) : (
        <ul className="shop wardrobe">{[...data.cats].sort((a, b) => Number(b.id === data.skin?.id) - Number(a.id === data.skin?.id) || b.crown - a.crown || b.id - a.id).map((c) => <MyCat key={c.id} c={c} h={data.hacks.get(c.hack)!} s={s} reload={reload}
          price={data.offers.find((o) => o.cat.id === c.id)?.price} worn={data.skin?.id === c.id} />)}</ul>
      )}
    </div>
  )
}

/** Everything you do in a hackathon, in the hackathon: send, judge and claim. */
function MyEntry({ c, h, p, s, skin, sitting, done }: { c: Cat; h: Hack; p?: Project; s: Session; skin?: Cat; sitting: boolean; done: () => void }) {
  const L = useL(), result = useResult(), open = h.status === 'building' && chain.now() < h.buildEnds, seen = skin ?? c
  const voted = c.voted === h.ballot
  // the deposit comes back only to a cat that voted in every main round; runoffs don't count
  const kept = c.judged === h.round, deposit = gnot(h.deposit)
  const claim = (toast: string, label: string) =>
    <button className="btn" disabled={s.busy} onClick={async () => (await s.act(toast, 'Claim', [c.id])) && done()}>{label}</button>
  return (
    <section className="wrap" id="mine">
      <div className="entrant">
        <div className="me"><Michi dna={seen.dna} crown={seen.crown} sky />
          <a href="#/cats">{L('Change skin', 'Cambiar skin')}</a></div>
        <div>
          <h2>{L('My entry', 'Mi participación')}</h2>
          {open && c.project < 0 && <p>{L('You have your ticket. Now tell the judges what you built. You can change it until entries close.', 'Ya tienes tu entrada. Ahora cuéntales a los jueces qué creaste. Puedes cambiarlo hasta que cierren las entregas.')}</p>}
          {open && c.project >= 0 && <p>{L('Your project is in. Come back to judge when entries close, or you lose your deposit.', 'Tu proyecto está dentro. Vuelve a juzgar cuando cierren las entregas, o pierdes tu garantía.')}</p>}
          {open && <ProjectForm c={c} h={h} s={s} done={done} />}
          {p && result(h, p, true) && <p>{result(h, p, true)}{h.status === 'judging' && p.out > 0 && L(' Your cat keeps judging: vote in every round to get your deposit back.', ' Tu michi sigue juzgando: vota en todas las rondas para recuperar tu garantía.')}</p>}
          {h.status === 'judging' && !stuck(h) && (voted ? <p>{L('Your vote is in. The votes are counted on', 'Tu voto ya está. Los votos se cuentan el')} <When at={h.roundEnd} />.</p>
            : sitting ? <p>{L('Your project is in this runoff, so your cat sits this one out. The others decide.', 'Tu proyecto está en este desempate, así que tu michi no vota esta vez. Deciden los demás.')}</p>
            : waiting(h) ? <><p>{L('The vote opens on', 'La votación abre el')} <When at={h.roundStart} />. {L('You can already watch the projects. Vote in this round, or your deposit goes to the prize.', 'Ya puedes mirar los proyectos. Vota en esta ronda, o tu garantía se suma al premio.')}</p><a className="btn" href="#/judge">{L('Watch the projects', 'Ver los proyectos')}</a></>
            : <><p>{L('It is your turn to judge. Miss this round and your deposit goes to the prize.', 'Te toca juzgar. Si no votas en esta ronda, tu garantía se suma al premio.')}</p><a className="btn" href="#/judge">{L('Judge now', 'Juzgar ahora')}</a></>)}
          {h.status === 'refunding' && c.due > 0 && <><p>{L('It was cancelled. This is your refund: the ticket and the deposit.', 'Se canceló. Esta es tu devolución: la entrada y la garantía.')}</p>
            {claim(L('Refund received', 'Devolución recibida'), L(`Get my refund, ${gnot(c.due)}`, `Recibir mi devolución, ${gnot(c.due)}`))}</>}
          {h.status === 'finished' && c.due > 0 && (c.prize > 0 && kept ? <>
            <p>{L(`This is yours: your prize of ${gnot(c.prize)}, and your deposit of ${deposit} for judging every round.`, `Esto es tuyo: tu premio de ${gnot(c.prize)}, y tu garantía de ${deposit} por juzgar en todas las rondas.`)}</p>
            {claim(L('Prize and deposit claimed', 'Cobraste premio y garantía'), L(`Claim prize and deposit, ${gnot(c.due)}`, `Cobrar premio y garantía, ${gnot(c.due)}`))}</>
            : c.prize > 0 ? <>
            <p>{L(`This is yours: your prize of ${gnot(c.prize)}. You missed a round, so your deposit of ${deposit} went to the prize.`, `Esto es tuyo: tu premio de ${gnot(c.prize)}. Faltaste a una ronda, así que tu garantía de ${deposit} se sumó al premio.`)}</p>
            {claim(L('Prize claimed', 'Premio cobrado'), L(`Claim my prize, ${gnot(c.due)}`, `Cobrar mi premio, ${gnot(c.due)}`))}</>
            : <>
            <p>{L(`This is yours: your deposit of ${deposit}, for judging every round.`, `Esto es tuyo: tu garantía de ${deposit}, por juzgar en todas las rondas.`)}</p>
            {claim(L('Your deposit is back', 'Tu garantía volvió'), L(`Get my deposit back, ${gnot(c.due)}`, `Recuperar mi garantía, ${gnot(c.due)}`))}</>)}
          {c.claimed && <p>{L('You already claimed your money.', 'Ya cobraste tu dinero.')}</p>}
          {h.status === 'finished' && !c.claimed && c.due === 0 && !kept && <p>{L(`Nothing to claim. You missed a round, so your deposit of ${deposit} went to the prize, and this cat has no prize.`, `No hay nada que cobrar. Faltaste a una ronda, así que tu garantía de ${deposit} se sumó al premio, y este michi no tiene premio.`)}</p>}
        </div>
      </div>
    </section>
  )
}

/** A cat in the wardrobe. Nothing here is about competing. */
function MyCat({ c, h, s, reload, price, worn }: { c: Cat; h: Hack; s: Session; reload: () => void; price?: number; worn: boolean }) {
  const L = useL(), title = useTitle(), kings = useKings(), planetOf = usePlanetOf(), traits = useTraits(), storage = useStorage(), onChain = chain.catOnChain(c.id)
  return (
    <li className={worn ? 'worn' : ''}>
      <Michi dna={c.dna} crown={c.crown} sky />
      <div className="tag">
        <h2>{L(`Cat #${c.id}`, `Michi #${c.id}`)}</h2>
        {c.crown > 0 && <small>{kings[c.crown]}</small>}
        <p>{L('Home planet: ', 'Planeta natal: ')}{planetOf(c.traits.sky)}</p>
        <p className="traits">{traits(c.traits)}</p>
        <p>{L('Came with ', 'Regalo de ')}<a href={`#/hack/${h.id}`}>{title(h)}</a></p>
        {onChain && <a href={onChain} target="_blank" rel="noreferrer">{L('See it on chain', 'Verlo en la cadena')}</a>}
        {chain.hasShop && !price && <button className={`btn ${worn ? 'ghost' : ''}`} disabled={s.busy} onClick={async () => (await s.act(worn ? L('Back to being yourself', 'Vuelves a ser tú') : L('Looking good', 'Qué guapura'), 'Wear', [worn ? -1 : c.id])) && reload()}>
          {worn ? L('Wearing it, take it off', 'Puesto, quitar') : L('Use as my skin', 'Usar como skin')}</button>}
        {price ? <><p>{L(`On sale for ${gnot(price)}. Take it back to wear it.`, `En venta por ${gnot(price)}. Para usarlo, quítalo de la venta.`)}</p>
          <button className="btn ghost small" disabled={s.busy} onClick={async () => (await s.act(L('Off the shelf', 'Ya no está en venta'), 'Cancel', [c.id])) && reload()}>{L('Stop selling', 'Quitar de la venta')}</button></>
          : c.lock ? <p className="busy">{c.due > 0 ? L('Claim its money in the hackathon to be able to sell it.', 'Cobra su dinero en la hackatón para poder venderlo.') : L('It is competing. You can sell it when the hackathon ends.', 'Está compitiendo. Podrás venderlo cuando termine la hackatón.')}</p>
          : <>{chain.hasShop && <details><summary>{L('Sell', 'Vender')}</summary>
            <Form s={s} button={L('Put it on sale', 'Poner en venta')} onSend={async (f) => (await s.act(L('It is in the shop window', 'Ya está en la vitrina'), 'Sell', [c.id, Math.round(Number(f.price) * 1e6)])) && reload()}>
              {worn && <p>{L('You will stop wearing it.', 'Dejarás de usarlo como skin.')}</p>}
              <Field name="price" label={L('Price in GNOT', 'Precio en GNOT')} type="number" min={0.01} max={1e6} step="0.01" placeholder="2"
                say={L('Between 0.01 and 1,000,000 GNOT, with two decimals at most.', 'Entre 0,01 y 1.000.000 GNOT, con dos decimales como máximo.')} />
              <small>{storage(STORAGE.sell)}</small>
            </Form></details>}
          <details><summary>{L('Give away', 'Regalar')}</summary>
            <Form s={s} button={L('Send cat', 'Enviar michi')} onSend={async (f) => (await s.act(L('Cat sent', 'Michi enviado'), 'TransferFrom', [c.owner, f.to, c.id])) && reload()}>
              <Field name="to" label={L('Their address', 'Su dirección')} placeholder="g1…" check={(v) => /^g1[a-z0-9]{38}$/.test(v)}
                say={L('Addresses start with g1 and have 40 characters.', 'Las direcciones empiezan con g1 y tienen 40 caracteres.')} />
            </Form></details></>}
      </div>
    </li>
  )
}

function ProjectForm({ c, h, s, done }: { c: Cat; h: Hack; s: Session; done: () => void }) {
  const L = useL(), boxes = useBoxes(), storage = useStorage()
  const { data: p } = useLive<Project | null>(async () => (c.project >= 0 ? chain.getProject(h.id, c.project) : null), [c.project], 1e9)
  const [link, setLink] = useState('')
  if (p === undefined) return null
  const video = chain.videoId(link) || p?.video
  return (
    <details open={!p} className={`entry ${worlds[h.kind] ?? ''}`}>
      <summary>{p ? L(`Edit ${p.title}`, `Editar ${p.title}`) : L('Send my project', 'Enviar mi proyecto')}</summary>
      <Form s={s} button={p ? L('Save changes', 'Guardar cambios') : L('Send my project', 'Enviar mi proyecto')} onSend={async (f) =>
        (await s.act(L('Project saved', 'Proyecto guardado'), 'Submit', [c.id, f.title, f.about, chain.videoId(f.video), chain.repoOf(f.code)])) && done()}>
        <Field name="title" label={L('Name', 'Nombre')} value={p?.title} min={3} max={60} say={L('Give it a name of 3 to 60 characters.', 'Ponle un nombre de 3 a 60 caracteres.')} />
        <Field name="about" label={L('What it does and for whom', 'Qué hace y para quién')} value={p?.about} min={20} max={600} area
          say={L('Tell it in 20 to 600 characters.', 'Cuéntalo en 20 a 600 caracteres.')} />
        <div onInput={(e) => (e.target as HTMLInputElement).name === 'video' && setLink((e.target as HTMLInputElement).value.trim())}>
          <Field name="video" label={L('YouTube link to your video', 'Enlace de YouTube de tu video')} value={p ? `https://youtu.be/${p.video}` : undefined} placeholder="https://youtu.be/…"
            check={(v) => !!chain.videoId(v)} say={L('Paste a YouTube link, like https://youtu.be/…', 'Pega un enlace de YouTube, como https://youtu.be/…')} /></div>
        {video && <img className="thumb" src={`https://i.ytimg.com/vi/${video}/hqdefault.jpg`} alt={L('Preview of your video', 'Vista previa de tu video')} />}
        <div className="brief"><p>{L('Three minutes at most, and it can be unlisted. The cats will look for this:', 'Tres minutos como máximo, y puede ser «no listado». Los michis buscarán esto:')}</p>
          <ul>{boxes.map((b) => <li key={b}>{b}</li>)}</ul></div>
        <Field name="code" label={L('GitHub repository (optional)', 'Repositorio de GitHub (opcional)')} value={p?.code} optional placeholder="https://github.com/…/…"
          check={(v) => !!chain.repoOf(v)} say={L('Write it as owner/name, or paste the GitHub link. Only GitHub works.', 'Escríbelo como dueño/nombre, o pega el enlace de GitHub. Solo vale GitHub.')} />
        <small>{L('You can change it until entries close. A tie that three runoffs can\'t break goes to the final version that came in first, so each change gives up your turn.', 'Puedes cambiarlo hasta que cierren las entregas. Un empate que tres desempates no rompen se lo lleva la versión final que llegó primero: cada cambio te hace perder el turno.')} {storage(STORAGE.submit)}</small>
      </Form>
    </details>
  )
}

// ---------------------------------------------------------------- judging

export function JudgePage({ s }: { s: Session }) {
  const L = useL(), title = useTitle()
  const [chosen, choose] = useState<number>()
  const { data, error, reload } = useLive(async () => {
    // only entries still running can have a vote or a stage to move
    const cats = (s.me ? await chain.getMyCats(s.me) : []).filter((c) => !c.moves && (c.status === 'building' || c.status === 'judging'))
    const hacks = new Map((await chain.settled([...new Set(cats.map((c) => c.hack))].map(chain.getHack))).map((h) => [h.id, h]))
    const all = cats.flatMap((c) => { const h = hacks.get(c.hack); return h ? [{ c, h }] : [] })
    const open = all.filter(({ h }) => h.status === 'judging' && !stuck(h))
    return { ballots: open.filter(({ c, h }) => c.voted !== h.ballot), voted: open.filter(({ c, h }) => c.voted === h.ballot).map(({ h }) => h), late: [...hacks.values()].filter(stuck) }
  }, [s.me], LISTS)
  const now = data?.ballots.find(({ c }) => c.id === chosen) ?? data?.ballots[0]
  if (!now) return (
    <div className="wrap page bench"><div><h1>{L('Judge', 'Juzgar')}</h1>
      {!s.me ? <NeedWallet s={s} /> : !data ? <State error={error} />
        : data.late.length > 0 || data.voted.length > 0 ? <>
          {data.voted.map((h) => <div key={h.id} className="late"><h2><a href={`#/hack/${h.id}`}>{title(h)}</a></h2>
            <p>{L('Your vote is in. The votes are counted on', 'Tu voto ya está. Los votos se cuentan el')} <When at={h.roundEnd} />.</p></div>)}
          {data.late.map((h) => <div key={h.id} className="late"><h2><a href={`#/hack/${h.id}`}>{title(h)}</a></h2><Advance h={h} s={s} done={reload} /></div>)}</>
        : <State>{L('Nobody to judge right now. Your cats went back to their nap.', 'Ahora no hay a quién juzgar. Tus michis volvieron a su siesta.')}</State>}
      </div><img src="./scenes/cat-judge.webp" alt="" draggable={false} />
    </div>
  )
  return (<>
    {data!.ballots.length > 1 && <div className="wrap mine">{data!.ballots.map(({ c, h }) => (
      <button key={c.id} aria-pressed={c === now.c} onClick={() => choose(c.id)}><Michi dna={c.dna} />{title(h)}</button>))}</div>}
    <Ballot key={`${now.c.id}-${now.h.ballot}`} c={now.c} h={now.h} s={s} done={reload} />
  </>)
}

/** What a judge has written so far. Kept in the browser, so a reload loses nothing. */
type Page = { yes: number; no: number; text: string }
type Draft = { pages: Record<number, Page>; picks: number[] } // project ids, in no order
const takeFocus = (el: HTMLElement | null) => el?.focus({ preventScroll: true })
/** Votes per judge, as picks() in judge.gno: one per seat, three at most, always fewer than the projects given. */
const votes = (h: Hack, given: number) => { const n = Math.min(3, h.seats); return given <= n ? given - 1 : n }
/** The contract counts characters, not UTF-16 units. */
const runes = (text: string) => [...text].length
/** One line of plain text, as CleanText in the contract wants it: no control or direction marks, 280 characters at most. */
const clean = (text: string) => [...text.replace(/[\s\p{Cc}]+/gu, ' ').replace(/[\u202a-\u202e\u2066-\u2069\ufffd]/g, '')].slice(0, 280).join('')
const blank: Page = { yes: 0, no: 0, text: '' }
const FULL = 63

function Ballot({ c, h, s, done }: { c: Cat; h: Hack; s: Session; done: () => void }) {
  const L = useL(), title = useTitle(), boxes = useBoxes(), storage = useStorage(), shown = useShown(), key = `michi:${chain.SPACE}:${h.buildEnds}:${c.id}:${h.ballot}`
  const { data, error } = useLive(() => chain.getAssignment(c.id), [c.id, h.ballot], 1e9)
  const { at, go, step } = useChannels(data?.length ?? 0)
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<Draft>(() => { try { return JSON.parse(localStorage.getItem(key)!) ?? { pages: {}, picks: [] } } catch { return { pages: {}, picks: [] } } })
  useEffect(() => { try { localStorage.setItem(key, JSON.stringify(draft)) } catch { /* private window */ } }, [draft])
  if (!data) return <div className="wrap page"><State error={error} /></div>
  if (data.length === 0) return <div className="wrap page"><State>{L('Your project is in this runoff, so your cat sits this one out. The others decide.', 'Tu proyecto está en este desempate, así que tu michi no vota esta vez. Deciden los demás.')}</State></div>

  const p = data[at], page = draft.pages[p.id] ?? blank, soon = waiting(h), runoff = h.tie > 0
  const want = votes(h, data.length), picks = draft.picks.filter((x) => data.some((q) => q.id === x)).slice(0, want)
  const full = (x: Project) => { const g = draft.pages[x.id]; return !!g && (g.yes | g.no) === FULL }
  const short_ = (x: Project) => { const n = runes(draft.pages[x.id]?.text.trim() ?? ''); return n > 0 && n < 10 }
  const marked = data.filter(full).length, chosen = picks.length, mine = picks.includes(p.id)
  const ready = !soon && chosen === want && (runoff || (marked === data.length && !data.some(short_)))
  const ask = runoff ? (h.final || h.seats === 1 ? L(`Vote for ${want} of these: they are level for first place.`, `Vota por ${want} de estos: están empatados por el primer lugar.`)
      : L(`Vote for ${want} of these: they are level for the ${h.seats} seats left.`, `Vota por ${want} de estos: están empatados por los ${h.seats} lugares que quedan.`))
    : h.final ? L('This is the final. Vote for the champion: one vote.', 'Es la final. Vota por el campeón: un solo voto.')
    : want === 1 ? L(`Round ${h.round}. Vote for the one that should go on.`, `Ronda ${h.round}. Vota por el que debe seguir.`)
    : L(`Round ${h.round}. Vote for the ${want} that should go on.`, `Ronda ${h.round}. Vota por los ${want} que deben seguir.`)
  const left = data.length - marked, more = want - chosen
  const missing = [
    !runoff && left > 0 && (left === 1 ? L('Answer the six boxes of the notebook for the last project.', 'Responde las seis casillas de la libreta del último proyecto.')
      : L(`Answer the six boxes of the notebook for the ${left} projects left.`, `Responde las seis casillas de la libreta de los ${left} proyectos que faltan.`)),
    !runoff && data.some(short_) && L('A note is shorter than 10 characters: write more or leave it empty.', 'Una nota tiene menos de 10 caracteres: escribe más o déjala vacía.'),
    more > 0 && (more === 1 ? L('Choose 1 more project.', 'Elige 1 proyecto más.') : L(`Choose ${more} more projects.`, `Elige ${more} proyectos más.`)),
    runoff ? L(`Votes ${chosen} of ${want}.`, `Votos: ${chosen} de ${want}.`)
      : L(`Evaluated ${marked} of ${data.length}, votes ${chosen} of ${want}.`, `Evaluaste ${marked} de ${data.length}; votos: ${chosen} de ${want}.`),
  ].filter(Boolean).join(' ')
  const write = (change: (old: Page) => Partial<Page>) => setDraft((d) => {
    const old = d.pages[p.id] ?? blank
    return { ...d, pages: { ...d.pages, [p.id]: { ...old, ...change(old) } } }
  })
  const tick = (i: number, good: boolean) => write(({ yes, no }) => {
    const bit = 1 << i, same = (good ? yes : no) & bit
    return { yes: good && !same ? yes | bit : yes & ~bit, no: !good && !same ? no | bit : no & ~bit }
  })
  const pick = () => setDraft((d) => ({ ...d, picks: mine ? picks.filter((x) => x !== p.id) : [...picks, p.id] }))

  return (
    <section className={`stage ${worlds[h.kind] ?? 'ship'} ${open ? 'noting' : ''}`}>
      <div className="wrap head">
        <h1>{title(h)}</h1>
        <p>{ask} {soon ? L('You can watch now. Voting opens in', 'Ya puedes verlos. La votación abre en') : L('Time left to vote:', 'Queda para votar:')} <b><Countdown to={soon ? h.roundStart : h.roundEnd} /></b></p>
      </div>
      <i className="ground" />
      <div className="wrap set-up">
        <Tv p={p} step={step} sign={L(`Channel ${at + 1} of ${data.length}`, `Canal ${at + 1} de ${data.length}`)} />
        <div className="remote"><img src="./tv/remote.webp" alt="" draggable={false} />
          <button className="up" onClick={() => step(1)} aria-label={L('Next project', 'Proyecto siguiente')} />
          <button className="ok" onClick={() => document.getElementById('tv-play')?.click()} aria-label={L('Play the video', 'Reproducir el video')} />
          <button className="down" onClick={() => step(-1)} aria-label={L('Previous project', 'Proyecto anterior')} /></div>
        <Arrow by={-1} step={step} /><Arrow by={1} step={step} />
        <button className="pad" onClick={() => setOpen(true)} aria-expanded={open}><img src="./tv/notes.webp" alt="" draggable={false} />
          <span>{full(p) && !runoff ? L('Review', 'Revisar') : L('Evaluate', 'Evaluar')}</span></button>
        {open && (
          <div className="notebook" role="dialog" tabIndex={-1} ref={takeFocus} onKeyDown={(e) => { if (e.key === 'Escape') { setOpen(false); requestAnimationFrame(() => document.querySelector<HTMLElement>('.pad')?.focus()) } }} aria-label={L(`Notebook for ${p.title}`, `Libreta de ${p.title}`)}>
            <button className="shut" onClick={() => setOpen(false)} aria-label={L('Close the notebook', 'Cerrar la libreta')}>×</button>
            <h2>{shown(p.title)}</h2>
            {!runoff && <><small>{L('Answer all six, yes or no. With every box answered, the project counts as evaluated.', 'Responde las seis, sí o no. Con todas respondidas, el proyecto cuenta como evaluado.')}</small>
              <ul>{boxes.map((b, i) => (
              <li key={b}><span>{b}</span>
                <button className="yes" aria-pressed={!!(page.yes & (1 << i))} onClick={() => tick(i, true)} aria-label={L(`Yes: ${b}`, `Sí: ${b}`)}><svg viewBox="0 0 24 24"><path d="M4 13c2 2 4 4 5 7C11 13 15 7 21 3" /></svg></button>
                <button className="no" aria-pressed={!!(page.no & (1 << i))} onClick={() => tick(i, false)} aria-label={L(`No: ${b}`, `No: ${b}`)}><svg viewBox="0 0 24 24"><path d="M5 4c4 5 9 10 14 16M19 4C14 9 9 14 5 20" /></svg></button></li>))}</ul>
              <textarea rows={2} value={page.text} onChange={(e) => { const text = clean(e.target.value); write(() => ({ text })) }}
                aria-label={L('Advice for its author (optional)', 'Consejo para quien lo hizo (opcional)')} placeholder={L('Advice for its author (optional)', 'Consejo para quien lo hizo (opcional)')} />
              <small className={short_(p) ? 'warn' : ''}>{runes(page.text)} / 280 · {L('at least 10 characters, or leave it empty', 'al menos 10 caracteres, o déjalo vacío')}</small></>}
            <p>{L(`My votes: ${chosen} of ${want}`, `Mis votos: ${chosen} de ${want}`)}</p>
            <div className="places"><button aria-pressed={mine} disabled={!mine && chosen >= want} onClick={pick}><b>{mine ? '✓' : '+'}</b>
              {mine ? L('My vote goes here. Press to take it back', 'Mi voto va aquí. Pulsa para quitarlo') : chosen >= want ? L('No votes left. Take one back first', 'No te quedan votos. Quita uno primero') : L('Vote for this one', 'Votar por este')}</button></div>
            <button className="btn" onClick={() => (data.length > 1 ? step(1) : setOpen(false))}>{L('Next project', 'Siguiente proyecto')}</button>
          </div>
        )}
      </div>
      <div className="wrap foot-bar">
        <Channels projects={data} at={at} go={go} note={(x) => <>{full(x) && !runoff && <i className="done" aria-label={L('Evaluated', 'Evaluado')}>✓</i>}{picks.includes(x.id) && <em>{L('Vote', 'Voto')}</em>}</>} />
        <div className="send">
          <button className="btn" disabled={!ready || s.busy} onClick={async () => {
            const texts = data.map((x) => draft.pages[x.id]?.text.trim() ?? '')
            const ok = await s.act(L('The cat has spoken', 'El michi ha hablado'), 'Judge', [c.id, picks.join(','), runoff ? '' : data.map((x) => draft.pages[x.id].yes).join(','), !runoff && texts.some(Boolean) ? texts.join('\n') : ''])
            if (ok) { localStorage.removeItem(key); done() }
          }}>{L('Send my vote', 'Enviar mi voto')}</button>
          {!ready && <small>{soon ? L('Voting isn\'t open yet, but your notes are saved.', 'Aún no abre la votación, pero tus notas se guardan.') : missing}</small>}
          <small>{storage(STORAGE.vote)}</small>
        </div>
      </div>
    </section>
  )
}

// ---------------------------------------------------------------- schedule

/** The hours to be there, so people know them before they pay. */
function Schedule({ h }: { h: Pick<Hack, 'starts' | 'buildEnds' | 'slot' | 'projects'> }) {
  const L = useL()
  const rounds = h.projects <= 10 ? 1 : h.projects < 110 ? 2 : 3, hours = (s: number) => +(s / 3600).toFixed(2)
  return (
    <div className="schedule">
      <h3>{L('Calendar', 'Calendario')}</h3>
      <ol>
        <li><b>{L('Starts', 'Empieza')}</b><When at={h.starts} /></li>
        <li><b>{L('Entries close', 'Cierran las entregas')}</b><When at={h.buildEnds} /></li>
        {Array.from({ length: rounds }, (_, i) => <li key={i}><b>{i === rounds - 1 ? L('Vote in the final', 'Votación de la final') : L(`Vote in round ${i + 1}`, `Votación de la ronda ${i + 1}`)}</b>
          <When at={h.buildEnds + i * h.slot} to={h.buildEnds + (i + 0.5) * h.slot} /></li>)}
      </ol>
      <small>{L(`Each vote is open for ${hours(h.slot / 2)}h, and ties are voted again right after, up to three times. A tie still left goes to the better result in the last group round, then to the project whose final version came in first. If a stage starts very late, the vote opens later but lasts the same. Miss a round and your deposit is added to the prize; runoffs don't count. With more than 10 projects there is one more round, and with 110 or more, two.`,
        `Cada votación dura ${hours(h.slot / 2)} h y los empates se vuelven a votar enseguida, hasta tres veces. Si sigue el empate, pasa el de mejor resultado en la última ronda de grupos y luego el proyecto cuya versión final llegó primero. Si una etapa empieza muy tarde, la votación se corre pero dura lo mismo. Si faltas a una ronda, tu garantía se suma al premio; los desempates no cuentan. Con más de 10 proyectos hay una ronda más; desde 110, dos.`)}</small>
    </div>
  )
}

// ---------------------------------------------------------------- forms

function NeedWallet({ s }: { s: Session }) {
  const L = useL()
  return (
    <div className="state">
      <Michi dna={pose(0, 1, 0, 2)} />
      {chain.hasWallet() ? <button className="btn" onClick={s.connect}>{chain.PREVIEW ? L('Start practicing', 'Empezar a practicar') : L('Connect wallet', 'Conectar billetera')}</button> : (
        <ol>
          <li><a href="https://www.adena.app" target="_blank" rel="noreferrer">{L('Install Adena', 'Instala Adena')}</a>{L(', the Gno.land wallet for your browser.', ', la billetera de Gno.land para tu navegador.')}</li>
          <li>{L('Create a wallet and keep the seed phrase on paper.', 'Crea una billetera y guarda la frase semilla en papel.')}</li>
          <li>{L('Reload this page and connect.', 'Recarga esta página y conéctate.')}</li>
        </ol>
      )}
    </div>
  )
}

function Form({ children, button, onSend, s }: { children: ReactNode; button: string; s: Session; onSend: (f: Record<string, string>) => void }) {
  return (
    <form onSubmit={(e: FormEvent<HTMLFormElement>) => {
      e.preventDefault()
      if (!s.me) return s.connect()
      const f = Object.fromEntries([...new FormData(e.currentTarget)].map(([k, v]) => [k, String(v).replace(/[\s\p{Cc}]+/gu, ' ').trim()]))
      onSend(f)
    }}>{children}<button className="btn" disabled={s.busy}>{button}</button></form>
  )
}

type Box = HTMLInputElement | HTMLTextAreaElement

/**
 * A field that says what is wrong in the page's language, under itself and in
 * the browser's bubble. Lengths are counted in characters, as the contract does,
 * after the same cleaning the form applies before sending.
 */
function Field({ name, label, say, value, area, type = 'text', optional, min, max, step, check, placeholder }: {
  name: string; label: string; say: string; value?: string; area?: boolean; type?: string; optional?: boolean
  min?: number; max?: number; step?: string; check?: (v: string) => boolean; placeholder?: string
}) {
  const [wrong, setWrong] = useState(false)
  const bad = (el: Box) => {
    el.setCustomValidity('')
    const v = el.value.replace(/[\s\p{Cc}]+/gu, ' ').trim(), n = runes(v)
    if (!v) return !optional
    return !el.validity.valid || (type !== 'number' && ((min !== undefined && n < min) || (max !== undefined && n > max))) || (!!check && !check(v))
  }
  const test = (el: Box | null, show: boolean) => {
    if (!el) return
    const no = bad(el)
    el.setCustomValidity(no ? say : '')
    if (show || !no) setWrong(no && show)
  }
  const common = {
    name, defaultValue: value, required: !optional, placeholder, 'aria-invalid': wrong || undefined, ref: (el: Box | null) => test(el, false),
    onInput: (e: FormEvent<Box>) => test(e.currentTarget, wrong), onBlur: (e: FormEvent<Box>) => test(e.currentTarget, e.currentTarget.value !== ''),
    onInvalid: (e: FormEvent<Box>) => test(e.currentTarget, true),
  }
  return <label>{label}{area ? <textarea rows={4} {...common} />
    : <input type={type} {...common} {...(type === 'number' ? { min, max, step } : {})} />}{wrong && <small className="wrong">{say}</small>}</label>
}

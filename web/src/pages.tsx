import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import * as chain from './chain'
import { gnot, short, type Cat, type Edition, type Hack, type Project } from './chain'
import { Arrow, Channels, Survivors, Tv, useBoxes, useChannels } from './Tv'
import { Countdown, Michi, State, When, pose, useKings, useL, useLive } from './ui'

export type Act = (what: string, func: string, args: (string | number)[], send?: number) => Promise<boolean>
export type Session = { me?: string; act: Act; connect: () => void; busy: boolean }

function useStage() {
  const L = useL()
  return (h: Hack) => {
    if (h.status === 'finished') return L('Finished', 'Terminada')
    if (h.status === 'refunding') return L('Cancelled, refunds open', 'Cancelada, con devoluciones')
    if (h.status === 'building') return L('Building', 'Construyendo')
    const round = h.final ? L('The final', 'La final') : L(`Round ${h.round}`, `Ronda ${h.round}`)
    return h.tie ? `${round}, ${L('runoff', 'desempate')} ${h.tie}` : round
  }
}
const waiting = (h: Hack) => h.status === 'judging' && chain.now() < h.roundStart
/** The stage ended and somebody has to start the next one. A contract can't do it by itself. */
const stuck = (h: Hack) => (h.status === 'building' && chain.now() >= h.buildEnds) || (h.status === 'judging' && chain.now() >= h.roundEnd)
/** Others may buy while the wallet is open. The contract returns what's left over. */
const margin = (step: number) => 5 * step
const deadline = (h: Hack) => (h.status === 'building' ? h.buildEnds : waiting(h) ? h.roundStart : h.status === 'judging' ? h.roundEnd : 0)

/** Editions are named by the contract in English: Daily #3. */
function useTitle() {
  const L = useL()
  return (h: Hack) => (h.kind < 0 ? h.title : h.title.replace(/^(Daily|Weekly|Monthly)\b/, (w) => L(w, ['Diaria', 'Semanal', 'Mensual'][h.kind])))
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
      story: L('The pilot saw a ball of yarn the size of a moon and did what any cat would do. Now the ship is part of it. We have until Sunday to untangle ourselves.', 'El piloto vio un ovillo del tamaño de una luna e hizo lo que haría cualquier michi. Ahora la nave es parte del ovillo. Tenemos hasta el domingo para desenredarnos.') },
    { name: L('Kibble Major', 'Croqueta Mayor'), format: L('Monthly', 'Mensual'), when: L('Day 1 of every month at 00:00 UTC', 'El día 1 de cada mes a las 00:00 UTC'),
      theme: L('Bring your big project, made with anything.', 'Trae tu proyecto grande, hecho con lo que quieras.'),
      story: L('We stopped for a snack on a planet made of kibble. That was a mistake: nobody fits through the door anymore. There is a month to invent a way home, or a bigger door.', 'Paramos a picar algo en un planeta de croquetas. Fue un error: ya nadie cabe por la puerta. Queda un mes para inventar cómo volver a casa, o una puerta más grande.') },
  ]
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
            <div><h3>{L('Show what you built', 'Muestra lo que creaste')}</h3><p>{L('Three minutes on YouTube. Get to the point: a bored cat falls asleep. You can change the video until entries close.', 'Tres minutos en YouTube. Ve al grano: un michi aburrido se duerme. Puedes cambiar el video hasta que cierren las entregas.')}</p></div><img className="strand" src="./scenes/yarn-b.webp" alt="" loading="lazy" /></li>
          <li className="scene jury"><img src="./scenes/jury.webp" width={1700} height={1398} alt="" loading="lazy" draggable={false} />
            <div><h3>{L('Judge like a cat', 'Juzga como un michi')}</h3><p>{L('You get nine rivals, one for each life. Watch them on the alien TV, tick your notebook and choose your best three.', 'Te tocan nueve rivales, uno por cada vida. Míralos en la tele alienígena, marca tu libreta y elige a tus tres mejores.')}</p></div><img className="strand" src="./scenes/yarn-a.webp" alt="" loading="lazy" /></li>
          <li className="scene landed"><img src="./scenes/landed.webp" width={1700} height={1600} alt="" loading="lazy" draggable={false} />
            <div><h3>{L('Land on your feet', 'Cae de pie')}</h3><p>{L('Only ten reach the final, and there every cat votes. The champion keeps 70% of the pot and the other finalists share 30%.', 'Solo diez llegan a la final, y ahí votan todos los michis. El campeón se lleva el 70% del pozo y los demás finalistas se reparten el 30%.')}</p></div></li>
        </ol>
      </section>

      {data && data.past.length > 0 && <section className="wrap flights">
        <h2>{L('Other flights', 'Otros vuelos')}</h2>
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
        <div><dt>{started ? L('Open now, closes in', 'Abierta, cierra en') : L('Starts in', 'Empieza en')}</dt><dd><Countdown to={started ? e.buildEnds : e.starts} /></dd></div>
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
          <td className={h.status}>{stuck(h) ? L('Ready to start', 'Lista para empezar') : stage(h)}{!stuck(h) && deadline(h) > 0 && <> <Countdown to={deadline(h)} /></>}</td>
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
        <p className="lead">{L('Everything paid for the cats. The champion keeps 70% and the other finalists share the rest.', 'Todo lo que se pagó por los michis. El campeón se lleva el 70% y los demás finalistas se reparten el resto.')} {[L('And its cat evolves into a legendary Bronze King, forever.', 'Y su michi evoluciona a Michi Rey de bronce, legendario para siempre.'), L('And its cat evolves into a legendary Silver King, forever.', 'Y su michi evoluciona a Michi Rey de plata, legendario para siempre.'), L('And its cat evolves into a legendary Gold King, forever.', 'Y su michi evoluciona a Michi Rey de oro, legendario para siempre.')][kind]}</p>
      </div>
      <aside className="pass" id="board">
        <header><b>{L('Boarding pass', 'Pase de abordar')}</b><span>{L('Seat', 'Asiento')} 1</span></header>
        <strong className="pot">{gnot(price)}</strong>
        <p>{L('for the first ticket, with a cat as a present', 'por la primera entrada, con un michi de regalo')}</p>
        <div className="clock"><span>{started ? L('Open now, closes in', 'Abierta, cierra en') : L('Starts in', 'Empieza en')}</span><b><Countdown to={started ? e.buildEnds : e.starts} /></b></div>
        <button className="btn" disabled={s.busy} onClick={async () => {
            if (!s.me) return s.connect()
            if (!await s.act(L('You have your ticket, and a new cat', 'Ya tienes tu entrada, y un michi nuevo'), 'Enter', [kind, e.starts], price + margin(e.step))) return
            const opened = (await chain.getCalendar()).find((x) => x.kind === kind)
            if (opened && opened.hack >= 0) location.hash = `#/hack/${opened.hack}`
          }}>{s.me ? L('Get the first ticket', 'Comprar la primera entrada') : (chain.PREVIEW ? L('Try it for free', 'Probar gratis') : L('Connect to get a ticket', 'Conecta para comprar'))}</button>
        <Cost price={e.price} step={e.step} deposit={e.deposit} />
        <Schedule h={{ ...e, projects: 0 }} />
      </aside>
    </div>
  </>)
}

// ---------------------------------------------------------------- one hackathon

export function HackPage({ id, s }: { id: number; s: Session }) {
  const L = useL(), stage = useStage(), title = useTitle(), kings = useKings()
  const { data, error, reload } = useLive(async () => {
    const h = await chain.getHack(id)
    const [projects, cats] = await Promise.all([chain.getProjects(h), chain.getCats(h)])
    const skin = s.me ? await chain.getSkin(s.me).catch(() => undefined) : undefined
    return { h, projects, cats, skin }
  }, [id, s.me])
  if (!data) return <div className="wrap page"><State error={error} /></div>
  const { h, projects, cats, skin } = data
  const mine = cats.filter((c) => c.owner === s.me)
  const champion = projects.find((p) => p.champion)
  const due = deadline(h)
  const over = due > 0 && chain.now() >= due
  const sorted = [...projects].sort((a, b) => Number(b.champion) - Number(a.champion) || b.prize - a.prize || (a.out || 99) - (b.out || 99) || a.id - b.id)

  const alive = sorted.filter((p) => !p.out), out = sorted.filter((p) => p.out)

  return (<>
    <Landing kind={h.kind} name={title(h)} about={h.about}>
      <b className="pot">{gnot(h.pot)}</b>
      {mine.length > 0 ? <button className="btn light" onClick={toMine}>{h.status === 'building' && !over && mine[0].project < 0 ? L('Send my project', 'Enviar mi proyecto') : L('My entry', 'Mi participación')}</button>
        : <button className="btn light" onClick={toBoard}>{h.status === 'building' && !over ? L('Get a ticket', 'Comprar entrada') : L('See the details', 'Ver los detalles')}</button>}
    </Landing>
    {mine.map((c) => <MyEntry key={c.id} c={c} h={h} s={s} skin={skin} done={reload} />)}
    {alive.length > 0 && <section className={`show ${worlds[h.kind] ?? 'ship'}`}>
      <h2>{h.round === 0 ? (h.projects === 1 ? L('1 project on TV', '1 proyecto en la tele') : L(`${h.projects} projects on TV`, `${h.projects} proyectos en la tele`))
        : h.status === 'finished' ? L('They landed on their feet', 'Cayeron de pie') : L(`${alive.length} survivors on TV`, `${alive.length} sobrevivientes en la tele`)}</h2>
      <Survivors projects={alive} hack={h.id} kind={h.kind} /></section>}
    <div className="wrap page split">
      <div>
        {champion && (
          <div className="champion">
            <Michi dna={champion.dna} crown={chain.crownOf(h.kind)} sky />
            <div><h2>{champion.title}</h2>
              <b className="title">{kings[chain.crownOf(h.kind)]}</b>
              <p>{L(`Champion of this hackathon. It won ${gnot(champion.prize)}.`, `Campeón de esta hackatón. Ganó ${gnot(champion.prize)}.`)}</p>
              <a href={`#/hack/${h.id}/${champion.id}`}>{L('See the project', 'Ver el proyecto')}</a></div>
          </div>
        )}

        <h2 className="first">{h.status === 'finished' ? L('Finalists', 'Finalistas') : L('Still in the race', 'Siguen en carrera')}</h2>
        {projects.length === 0 ? <State>{L('Nothing on TV yet. The first video gets the whole screen.', 'Todavía no hay nada en la tele. El primer video tendrá toda la pantalla.')}</State>
          : <ul className="projects">{alive.map((p) => (
            <li key={p.id}><a href={`#/hack/${h.id}/${p.id}`}><Michi dna={p.dna} crown={p.champion ? chain.crownOf(h.kind) : 0} sky />
              <div><h3>{p.title}</h3><p>{p.about}</p>{p.prize > 0 && <small className="won">{L(`Won ${gnot(p.prize)}`, `Ganó ${gnot(p.prize)}`)}</small>}</div></a></li>))}</ul>}
        {out.length > 0 && <><h2>{L('Lost in space', 'Perdidos en el espacio')}</h2>
          <ul className="lost">{out.map((p) => <li key={p.id}><a href={`#/hack/${h.id}/${p.id}`}><Michi dna={p.dna} />{p.title}<small>{L(`Out in round ${p.out}`, `Salió en la ronda ${p.out}`)}</small></a></li>)}</ul></>}
      </div>

      <aside className="pass" id="board">
        <header><b>{L('Boarding pass', 'Pase de abordar')}</b>{h.status === 'building' && !over && <span>{L('Seat', 'Asiento')} {h.cats + 1}</span>}</header>
        <strong className="pot">{gnot(h.pot)}</strong>
        <p>{L('in the pot', 'en el pozo')}</p>
        <div className="clock"><span>{stage(h)}{waiting(h) && L(', vote opens in', ', se vota en')}</span>{due > 0 && <b><Countdown to={due} /></b>}</div>

        {h.status === 'building' && !over && mine.length === 0 && (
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
            {h.kings ? <p>{L('Only for champions. You need a legendary king, which stays yours, and the ticket is free.', 'Solo para campeones. Necesitas un Michi Rey, que sigue siendo tuyo, y la entrada es gratis.')}</p> : <Cost price={h.price} step={h.step} deposit={h.deposit} />}
          </>
        )}
        {(h.status === 'building' || h.status === 'judging') && <Schedule h={h} />}
        {mine.length > 0 && h.status === 'building' && !over && <><p>{L('You already have your ticket. It is one per wallet, so every vote counts the same.', 'Ya tienes tu entrada. Es una por billetera, para que todos los votos valgan igual.')}</p>
          <button className="btn" onClick={toMine}>{L('Go to my entry', 'Ir a mi participación')}</button></>}
        {h.status === 'judging' && (waiting(h) || !over) && <a className="btn" href="#/judge">{L('Judge with my cat', 'Juzgar con mi michi')}</a>}
        {h.status === 'judging' && <p>{L(`${h.ballots} of ${h.cats} cats have voted.`, `Votaron ${h.ballots} de ${h.cats} michis.`)}</p>}
        <Advance h={h} s={s} done={reload} />
        {h.status === 'refunding' && <p>{L('This ship never took off: there were fewer than three projects, or nobody voted in a round. Everyone gets back all they paid, sponsors too.', 'Esta nave no despegó: hubo menos de tres proyectos, o nadie votó en una ronda. Todos recuperan lo que pagaron, también los patrocinadores.')}</p>}

        <dl>
          <div><dt>{L('Cats', 'Michis')}</dt><dd>{h.cats}</dd></div>
          <div><dt>{L('Champion', 'Campeón')}</dt><dd>70%</dd></div>
          <div><dt>{L('Other finalists', 'Otros finalistas')}</dt><dd>{30 - h.feeBps / 100}%</dd></div>
          <div><dt>{L('House', 'La casa')}</dt><dd>{h.feeBps / 100}%</dd></div>
          <div><dt>{L('Opened by', 'La abrió')}</dt><dd title={h.organizer}>{short(h.organizer)}</dd></div>
        </dl>
        {h.sponsors.length > 0 && <div className="sponsors"><h3>{L('Sponsors', 'Patrocinadores')}</h3>
          {h.sponsors.map((x, i) => <p key={i}>{x.name}<b>{gnot(x.amount)}</b>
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

function Cost({ price, step, deposit }: { price: number; step: number; deposit: number }) {
  const L = useL()
  return <small>{L(`${gnot(price)} go to the pot and don't come back, with or without a project. ${gnot(deposit)} are a deposit that returns if you judge every round. Each cat costs ${gnot(step)} more than the last, so you send a little extra and the contract returns what's left over. If the hackathon is cancelled, you get everything back.`,
    `${gnot(price)} van al pozo y no vuelven, con o sin proyecto. ${gnot(deposit)} son una garantía que vuelve si juzgas en todas las rondas. Cada michi cuesta ${gnot(step)} más que el anterior, así que envías un poco de más y el contrato devuelve lo que sobre. Si la hackatón se cancela, recuperas todo.`)}</small>
}

/** Shown wherever people wait for a stage that already ended. */
function Advance({ h, s, done }: { h: Hack; s: Session; done: () => void }) {
  const L = useL()
  if (!stuck(h)) return null
  return (
    <div className="advance">
      <button className="btn" disabled={s.busy} onClick={async () => {
        if (!s.me) return s.connect()
        await s.act(L('Next stage started', 'Empezó la siguiente etapa'), 'Advance', [h.id])
        done()
      }}>{h.status === 'building' ? L('Start the voting', 'Empezar la votación') : L('Count the votes', 'Contar los votos')}</button>
      <small>{L('It\'s time, and anyone can press it. It only costs the network fee.', 'Ya es la hora y cualquiera puede pulsarlo. Solo cuesta la comisión de la red.')}</small>
    </div>
  )
}

function SponsorForm({ h, s, done }: { h: Hack; s: Session; done: () => void }) {
  const L = useL()
  return (
    <details>
      <summary>{L('Add money to the pot', 'Sumar dinero al pozo')}</summary>
      <Form s={s} button={L('Sponsor', 'Patrocinar')} onSend={async (f) => {
        if (await s.act(L('Sponsored', 'Patrocinada'), 'Sponsor', [h.id, f.name], Math.round(Number(f.amount) * 1e6))) done()
      }}>
        <Field name="name" label={L('Name to show', 'Nombre que se verá')} min={2} max={40} />
        <Field name="amount" label="GNOT" type="number" value="10" min={1} />
      </Form>
      <small>{L('It only comes back if the hackathon is cancelled.', 'Solo se devuelve si la hackatón se cancela.')}</small>
    </details>
  )
}

// ---------------------------------------------------------------- one project

export function ProjectPage({ hack, id }: { hack: number; id: number }) {
  const L = useL(), title = useTitle(), boxes = useBoxes()
  const { data, error } = useLive(async () => {
    const [h, p, notes] = await Promise.all([chain.getHack(hack), chain.getProject(hack, id), chain.getFeedback(hack, id)])
    const skin = await chain.getCat(p.cat).then((c) => chain.getSkin(c.owner)).catch(() => undefined)
    return { h, p, notes, skin }
  }, [hack, id])
  if (!data) return <div className="wrap page"><State error={error} /></div>
  const { h, p, notes, skin } = data
  const said = notes.filter((n) => n.text)
  return (<>
    <section className={`show solo ${worlds[h.kind] ?? 'ship'}`}>
      <a className="back" href={`#/hack/${h.id}`}>{title(h)}</a>
      <div className="survivors"><div className="room"><Tv p={p} kind={h.kind} sign={L(`Cat #${p.cat}`, `Michi #${p.cat}`)} /></div></div></section>
    <div className="wrap page split">
      <div>
        <h1>{p.title}</h1>
        <p className="lead">{p.about}</p>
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
    const cats = s.me ? await chain.getMyCats(s.me) : []
    const ids = [...new Set(cats.map((c) => c.hack))]
    const hacks = new Map((await Promise.all(ids.map(chain.getHack))).map((h) => [h.id, h]))
    const [offers, skin] = s.me ? await Promise.all([chain.getOffers(), chain.getSkin(s.me)]).catch(() => [[], undefined] as const) : [[], undefined] as const
    return { cats, hacks, offers, skin }
  }, [s.me])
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
function MyEntry({ c, h, s, skin, done }: { c: Cat; h: Hack; s: Session; skin?: Cat; done: () => void }) {
  const L = useL(), open = h.status === 'building' && chain.now() < h.buildEnds, seen = skin ?? c
  const voted = c.voted === h.ballot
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
          {h.status === 'judging' && !stuck(h) && (voted ? <p>{L('You already voted in this round.', 'Ya votaste en esta ronda.')}</p> : <><p>{L('It is your turn to judge.', 'Te toca juzgar.')}</p><a className="btn" href="#/judge">{L('Judge now', 'Juzgar ahora')}</a></>)}
          {c.due > 0 && <><p>{L('This is yours: prize and deposit.', 'Esto es tuyo: premio y garantía.')}</p>
            <button className="btn" disabled={s.busy} onClick={async () => (await s.act(L('Claimed', 'Cobrado'), 'Claim', [c.id])) && done()}>{L(`Claim ${gnot(c.due)}`, `Cobrar ${gnot(c.due)}`)}</button></>}
          {c.claimed && <p>{L('You already claimed your money.', 'Ya cobraste tu dinero.')}</p>}
          {h.status === 'finished' && !c.claimed && c.due === 0 && <p>{L('It ended. You missed a round, so your deposit went to the pot.', 'Ya terminó. Faltaste a una ronda, así que tu garantía fue al pozo.')}</p>}
        </div>
      </div>
    </section>
  )
}

/** A cat in the wardrobe. Nothing here is about competing. */
function MyCat({ c, h, s, reload, price, worn }: { c: Cat; h: Hack; s: Session; reload: () => void; price?: number; worn: boolean }) {
  const L = useL(), title = useTitle(), kings = useKings()
  return (
    <li className={worn ? 'worn' : ''}>
      <Michi dna={c.dna} crown={c.crown} sky />
      <div className="tag">
        <h2>{L(`Cat #${c.id}`, `Michi #${c.id}`)}</h2>
        {c.crown > 0 && <small>{kings[c.crown]}</small>}
        <p>{L('Came with ', 'Regalo de ')}<a href={`#/hack/${h.id}`}>{title(h)}</a></p>
        {chain.hasShop && <button className={`btn ${worn ? 'ghost' : ''}`} disabled={s.busy} onClick={async () => (await s.act(worn ? L('Back to being yourself', 'Vuelves a ser tú') : L('Looking good', 'Qué guapura'), 'Wear', [worn ? -1 : c.id])) && reload()}>
          {worn ? L('Wearing it, take it off', 'Puesto, quitar') : L('Use as my skin', 'Usar como skin')}</button>}
        {price ? <><p>{L(`On sale for ${gnot(price)}`, `En venta por ${gnot(price)}`)}</p>
          <button className="btn ghost small" disabled={s.busy} onClick={async () => (await s.act(L('Off the shelf', 'Ya no está en venta'), 'Cancel', [c.id])) && reload()}>{L('Stop selling', 'Quitar de la venta')}</button></>
          : c.lock ? <p className="busy">{c.due > 0 ? L('Claim its money in the hackathon to be able to sell it.', 'Cobra su dinero en la hackatón para poder venderlo.') : L('It is competing. You can sell it when the hackathon ends.', 'Está compitiendo. Podrás venderlo cuando termine la hackatón.')}</p>
          : <>{chain.hasShop && <details><summary>{L('Sell', 'Vender')}</summary>
            <Form s={s} button={L('Put it on sale', 'Poner en venta')} onSend={async (f) => (await s.act(L('It is in the shop window', 'Ya está en la vitrina'), 'Sell', [c.id, Math.round(Number(f.price) * 1e6)])) && reload()}>
              <Field name="price" label={L('Price in GNOT', 'Precio en GNOT')} type="number" min={0.01} max={1e6} step="0.01" placeholder="2" />
            </Form></details>}
          <details><summary>{L('Give away', 'Regalar')}</summary>
            <Form s={s} button={L('Send cat', 'Enviar michi')} onSend={async (f) => (await s.act(L('Cat sent', 'Michi enviado'), 'TransferFrom', [c.owner, f.to, c.id])) && reload()}>
              <Field name="to" label={L('Their address', 'Su dirección')} pattern="g1[a-z0-9]{38}" placeholder="g1…" />
            </Form></details></>}
      </div>
    </li>
  )
}

function ProjectForm({ c, h, s, done }: { c: Cat; h: Hack; s: Session; done: () => void }) {
  const L = useL(), boxes = useBoxes()
  const { data: p } = useLive<Project | null>(async () => (c.project >= 0 ? chain.getProject(h.id, c.project) : null), [c.project], 1e9)
  const [link, setLink] = useState('')
  if (p === undefined) return null
  const video = chain.videoId(link) || p?.video
  return (
    <details open={!p} className={`entry ${worlds[h.kind] ?? ''}`}>
      <summary>{p ? L(`Edit ${p.title}`, `Editar ${p.title}`) : L('Send my project', 'Enviar mi proyecto')}</summary>
      <Form s={s} button={p ? L('Save changes', 'Guardar cambios') : L('Send my project', 'Enviar mi proyecto')} onSend={async (f) =>
        (await s.act(L('Project saved', 'Proyecto guardado'), 'Submit', [c.id, f.title, f.about, chain.videoId(f.video), chain.repoOf(f.code)])) && done()}>
        <Field name="title" label={L('Name', 'Nombre')} value={p?.title} min={3} max={60} />
        <Field name="about" label={L('What it does and for whom', 'Qué hace y para quién')} value={p?.about} min={20} max={600} area />
        <div onInput={(e) => (e.target as HTMLInputElement).name === 'video' && setLink((e.target as HTMLInputElement).value.trim())}>
          <Field name="video" label={L('YouTube link to your video', 'Enlace de YouTube de tu video')} value={p ? `https://youtu.be/${p.video}` : undefined} placeholder="https://youtu.be/…"
            pattern=".*(youtu\.be\/|[?&]v=|\/(shorts|embed|live)\/)[\w\-]{11}([?&#\/].*)?" /></div>
        {video && <img className="thumb" src={`https://i.ytimg.com/vi/${video}/hqdefault.jpg`} alt={L('Preview of your video', 'Vista previa de tu video')} />}
        <div className="brief"><p>{L('Three minutes at most, and it can be unlisted. The cats will look for this:', 'Tres minutos como máximo, y puede ser «no listado». Los michis buscarán esto:')}</p>
          <ul>{boxes.map((b) => <li key={b}>{b}</li>)}</ul></div>
        <Field name="code" label={L('GitHub repository (optional)', 'Repositorio de GitHub (opcional)')} value={p?.code} optional placeholder="https://github.com/…/…"
          pattern="(https:\/\/(www\.)?github\.com\/)?[A-Za-z0-9\-]+\/[\w.\-]+\/?" />
      </Form>
      <small>{L('Once you send it, the cat of this ticket cannot be sold until the hackathon ends.', 'Cuando lo envíes, el michi de esta entrada no se podrá vender hasta que termine la hackatón.')}</small>
    </details>
  )
}

// ---------------------------------------------------------------- judging

export function JudgePage({ s }: { s: Session }) {
  const L = useL(), title = useTitle()
  const [chosen, choose] = useState<number>()
  const { data, error, reload } = useLive(async () => {
    const cats = s.me ? await chain.getMyCats(s.me) : []
    const hacks = new Map((await Promise.all([...new Set(cats.map((c) => c.hack))].map(chain.getHack))).map((h) => [h.id, h]))
    const all = cats.map((c) => ({ c, h: hacks.get(c.hack)! }))
    return { ballots: all.filter(({ c, h }) => h.status === 'judging' && c.voted !== h.ballot && !stuck(h)), late: [...hacks.values()].filter(stuck) }
  }, [s.me])
  const now = data?.ballots.find(({ c }) => c.id === chosen) ?? data?.ballots[0]
  if (!now) return (
    <div className="wrap page bench"><div><h1>{L('Judge', 'Juzgar')}</h1>
      {!s.me ? <NeedWallet s={s} /> : !data ? <State error={error} />
        : data.late.length > 0 ? data.late.map((h) => <div key={h.id} className="late"><h2><a href={`#/hack/${h.id}`}>{title(h)}</a></h2><Advance h={h} s={s} done={reload} /></div>)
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
type Draft = { pages: Record<number, Page>; picks: number[] } // a pick of -1 is an empty place
const takeFocus = (el: HTMLElement | null) => el?.focus({ preventScroll: true })
const blank: Page = { yes: 0, no: 0, text: '' }
const FULL = 63

function Ballot({ c, h, s, done }: { c: Cat; h: Hack; s: Session; done: () => void }) {
  const L = useL(), title = useTitle(), boxes = useBoxes(), key = `michi:${chain.REALM}:${h.buildEnds}:${c.id}:${h.ballot}`
  const { data, error } = useLive(() => chain.getAssignment(c.id), [c.id, h.ballot], 1e9)
  const { at, go, step } = useChannels(data?.length ?? 0)
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState<Draft>(() => { try { return JSON.parse(localStorage.getItem(key)!) ?? { pages: {}, picks: [-1, -1, -1] } } catch { return { pages: {}, picks: [-1, -1, -1] } } })
  useEffect(() => { try { localStorage.setItem(key, JSON.stringify(draft)) } catch { /* private window */ } }, [draft])
  if (!data) return <div className="wrap page"><State error={error} /></div>
  if (data.length === 0) return <div className="wrap page"><State>{L('Your project is in a runoff, so this one is up to the others.', 'Tu proyecto está en un desempate, así que esta vez votan los demás.')}</State></div>

  const p = data[at], page = draft.pages[p.id] ?? blank, soon = waiting(h), runoff = h.tie > 0
  const want = Math.min(3, data.length), picks = draft.picks.slice(0, want).map((x) => (data.some((q) => q.id === x) ? x : -1))
  const nth = [L('1st', '1.º'), L('2nd', '2.º'), L('3rd', '3.º')]
  const full = (x: Project) => { const g = draft.pages[x.id]; return !!g && (g.yes | g.no) === FULL }
  const short_ = (x: Project) => { const n = draft.pages[x.id]?.text.trim().length ?? 0; return n > 0 && n < 10 }
  const marked = data.filter(full).length, ranked = picks.filter((x) => x >= 0).length
  const ready = !soon && ranked === want && (runoff || (marked === data.length && !data.some(short_)))
  const write = (change: (old: Page) => Partial<Page>) => setDraft((d) => {
    const old = d.pages[p.id] ?? blank
    return { ...d, pages: { ...d.pages, [p.id]: { ...old, ...change(old) } } }
  })
  const tick = (i: number, good: boolean) => write(({ yes, no }) => {
    const bit = 1 << i, same = (good ? yes : no) & bit
    return { yes: good && !same ? yes | bit : yes & ~bit, no: !good && !same ? no | bit : no & ~bit }
  })
  const place = (i: number) => setDraft((d) => ({ ...d, picks: d.picks.map((x, k) => (k === i ? (x === p.id ? -1 : p.id) : x === p.id ? -1 : x)) }))

  return (
    <section className={`stage ${worlds[h.kind] ?? 'ship'} ${open ? 'noting' : ''}`}>
      <div className="wrap head">
        <h1>{title(h)}</h1>
        <p>{runoff ? L('These projects are tied. Rank them again.', 'Estos proyectos empataron. Ordénalos otra vez.')
          : h.final ? L('This is the final. Be a fair cat.', 'Es la final. Sé un michi justo.') : L(`Round ${h.round}.`, `Ronda ${h.round}.`)} {soon ? L('You can watch now. Voting opens in', 'Ya puedes verlos. La votación abre en') : L('Time left to vote:', 'Queda para votar:')} <b><Countdown to={soon ? h.roundStart : h.roundEnd} /></b></p>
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
            <h2>{p.title}</h2>
            {!runoff && <><ul>{boxes.map((b, i) => (
              <li key={b}><span>{b}</span>
                <button className="yes" aria-pressed={!!(page.yes & (1 << i))} onClick={() => tick(i, true)} aria-label={L(`Yes: ${b}`, `Sí: ${b}`)}><svg viewBox="0 0 24 24"><path d="M4 13c2 2 4 4 5 7C11 13 15 7 21 3" /></svg></button>
                <button className="no" aria-pressed={!!(page.no & (1 << i))} onClick={() => tick(i, false)} aria-label={L(`No: ${b}`, `No: ${b}`)}><svg viewBox="0 0 24 24"><path d="M5 4c4 5 9 10 14 16M19 4C14 9 9 14 5 20" /></svg></button></li>))}</ul>
              <textarea maxLength={280} rows={2} value={page.text} onChange={(e) => { const text = e.target.value.replace(/[\s\p{Cc}]+/gu, ' '); write(() => ({ text })) }}
                aria-label={L('Advice for its author (optional)', 'Consejo para quien lo hizo (opcional)')} placeholder={L('Advice for its author (optional)', 'Consejo para quien lo hizo (opcional)')} />
              {short_(p) && <small>{L('Write at least 10 characters, or leave it empty.', 'Escribe al menos 10 caracteres o déjalo vacío.')}</small>}</>}
            <p>{L('My favorites', 'Mis favoritos')}</p>
            <div className="places">{picks.map((x, i) => { const who = data.find((q) => q.id === x)
              return <button key={i} aria-pressed={x === p.id} onClick={() => place(i)}><b>{nth[i]}</b>{who ? who.title : L('Empty', 'Libre')}</button> })}</div>
            <button className="btn" onClick={() => (data.length > 1 ? step(1) : setOpen(false))}>{L('Next project', 'Siguiente proyecto')}</button>
          </div>
        )}
      </div>
      <div className="wrap foot-bar">
        <Channels projects={data} at={at} go={go} note={(x) => <>{full(x) && !runoff && <i className="done" aria-label={L('Evaluated', 'Evaluado')}>✓</i>}{picks.includes(x.id) && <em>{nth[picks.indexOf(x.id)]}</em>}</>} />
        <div className="send">
          <button className="btn" disabled={!ready || s.busy} onClick={async () => {
            const texts = data.map((x) => draft.pages[x.id]?.text.trim() ?? '')
            const ok = await s.act(L('The cat has spoken', 'El michi ha hablado'), 'Judge', [c.id, picks.join(','), runoff ? '' : data.map((x) => draft.pages[x.id].yes).join(','), !runoff && texts.some(Boolean) ? texts.join('\n') : ''])
            if (ok) { localStorage.removeItem(key); done() }
          }}>{L('Send my vote', 'Enviar mi voto')}</button>
          {!ready && <small>{soon ? L('Voting isn\'t open yet, but your notes are saved.', 'Aún no abre la votación, pero tus notas se guardan.')
            : runoff ? L(`Ranked ${ranked} of ${want}.`, `Ordenaste ${ranked} de ${want}.`)
              : L(`Evaluated ${marked} of ${data.length}, favorites ${ranked} of ${want}.`, `Evaluaste ${marked} de ${data.length} y elegiste ${ranked} de ${want} favoritos.`)}</small>}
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
      <small>{L(`Each vote is open for ${hours(h.slot / 2)}h, and ties are voted again right after. If a stage starts very late, the vote opens later but lasts the same. Miss a round and your deposit goes to the pot; runoffs don't count. With more than 10 projects there is one more round, and with 110 or more, two.`,
        `Cada votación dura ${hours(h.slot / 2)} h y los empates se vuelven a votar enseguida. Si una etapa empieza muy tarde, la votación se corre pero dura lo mismo. Si faltas a una ronda, tu garantía va al pozo; los desempates no cuentan. Con más de 10 proyectos hay una ronda más; desde 110, dos.`)}</small>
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

function Field({ name, label, value, area, type = 'text', optional, min, max, step, pattern, placeholder }: {
  name: string; label: string; value?: string; area?: boolean; type?: string; optional?: boolean
  min?: number; max?: number; step?: string; pattern?: string; placeholder?: string
}) {
  const common = { name, defaultValue: value, required: !optional, placeholder }
  const size = type === 'number' ? { min, max, step } : { minLength: min, maxLength: max ?? (type === 'url' ? 200 : undefined) }
  return <label>{label}{area ? <textarea rows={4} minLength={min} maxLength={max} {...common} />
    : <input type={type} {...common} {...size} pattern={pattern ?? (type === 'url' ? 'https://[^\\s<>"\'`\\\\()\\[\\]]+' : undefined)} />}</label>
}

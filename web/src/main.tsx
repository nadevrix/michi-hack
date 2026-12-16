import '@fontsource/bagel-fat-one/latin-400.css'
import '@fontsource/bagel-fat-one/latin-ext-400.css'
import '@fontsource-variable/hanken-grotesk'
import './styles.css'
import { StrictMode, useEffect, useState } from 'react'
import { createRoot } from 'react-dom/client'
import * as chain from './chain'
import { Laser } from './Laser'
import { Practice } from './Practice'
import { CatsPage, HackPage, Home, JudgePage, PlanetPage, ProjectPage, type Session } from './pages'
import { ShopPage } from './Shop'
import { LangContext, Logo, Michi, pose, useL, useProblem, type Lang } from './ui'

function useRoute() {
  const [hash, set] = useState(location.hash)
  useEffect(() => {
    const on = () => { set(location.hash); scrollTo(0, 0) }
    addEventListener('hashchange', on)
    return () => removeEventListener('hashchange', on)
  }, [])
  return hash.replace(/^#\/?/, '').split('/')
}

/** Storage can be blocked; the site works without it. */
const memory = {
  get: (k: string) => { try { return localStorage.getItem(k) } catch { return null } },
  set: (k: string, v: string) => { try { localStorage.setItem(k, v) } catch { /* private window */ } },
}

function App({ lang, setLang }: { lang: Lang; setLang: (l: Lang) => void }) {
  const L = useL(), problem = useProblem()
  const [page, a, b] = useRoute()
  const [me, setMe] = useState<string>()
  const [busy, setBusy] = useState(false)
  const [toast, setToast] = useState<{ text: string; bad?: boolean }>()
  useEffect(() => { if (toast) { const t = setTimeout(() => setToast(undefined), 6000); return () => clearTimeout(t) } }, [toast])

  const s: Session = {
    me, busy,
    connect: () => {
      if (!chain.hasWallet()) { location.hash = '#/cats'; return }
      chain.connect().then((who) => { setMe(who); memory.set('connected', '1') }, (e) => !(e instanceof chain.Rejected) && setToast({ text: problem(e.message), bad: true }))
    },
    act: async (what, func, args, send) => {
      setBusy(true)
      try { await chain.call(me!, func, args, send); setToast({ text: what }); return true }
      catch (e) {
        if (!(e instanceof chain.Rejected)) setToast({ text: problem((e as Error).message), bad: true })
        return false
      } finally { setBusy(false) }
    },
  }
  // Come back connected after a reload, and follow the account chosen in Adena,
  // which puts itself in the page a moment after it loads.
  useEffect(() => {
    const t = setTimeout(() => {
      const follow = () => { chain.connect().then(setMe, () => setMe(undefined)) }
      if (memory.get('connected') && chain.hasWallet()) follow()
      chain.onWalletChange(() => memory.get('connected') && follow())
    }, 600)
    return () => clearTimeout(t)
  }, [])
  const links: [string, string][] = [['', L('Hackathons', 'Hackatones')], ['judge', L('Judge', 'Juzgar')], ['cats', L('My cats', 'Mis michis')]]
  if (chain.hasShop) links.push(['shop', L('Shop', 'Tienda')])
  const [skin, setSkin] = useState<chain.Cat>()
  useEffect(() => { if (me) chain.getSkin(me).then(setSkin, () => setSkin(undefined)); else setSkin(undefined) }, [me, busy, page])
  const home = !page
  return (
    <div className={`body ${home ? 'home' : ''}`}>
      <header className="top"><div className="wrap">
        <a className="brand" href="#/"><Logo />Michi Hack</a>
        <nav>{links.map(([to, text]) => <a key={to} href={`#/${to}`} aria-current={page === to || (!to && (page === 'hack' || page === 'planet')) ? 'page' : undefined}>{text}</a>)}</nav>
        <button className="lang" onClick={() => setLang(lang === 'en' ? 'es' : 'en')} aria-label={L('Cambiar a español', 'Switch to English')}>{lang === 'en' ? 'ES' : 'EN'}</button>
        <button className={`btn small ${me ? 'ghost' : ''}`} onClick={s.connect} title={me}>{skin && <Michi dna={skin.dna} crown={skin.crown} />}{me ? (chain.PREVIEW ? L('Practicing', 'Practicando') : chain.short(me)) : chain.PREVIEW ? L('Practice', 'Practicar') : L('Connect', 'Conectar')}</button>
      </div></header>

      <main>
        {page === 'hack' && b ? <ProjectPage hack={Number(a)} id={Number(b)} /> : page === 'hack' ? <HackPage id={Number(a)} s={s} />
          : page === 'planet' ? <PlanetPage kind={Number(a)} s={s} /> : page === 'judge' ? <JudgePage s={s} /> : page === 'cats' ? <CatsPage s={s} /> : page === 'shop' && chain.hasShop ? <ShopPage s={s} /> : <Home />}
      </main>

      <Laser />
      {chain.PREVIEW && <Practice start={me ? undefined : s.connect} />}
      {toast && <div className={`toast ${toast.bad ? 'bad' : ''}`} role="status"><Michi dna={pose(toast.bad ? 6 : 0, toast.bad ? 1 : 2, 0)} />{toast.text}</div>}
    </div>
  )
}

function Root() {
  const [lang, set] = useState<Lang>(() => (memory.get('lang') as Lang) || 'en')
  const setLang = (l: Lang) => { memory.set('lang', l); document.documentElement.lang = l; set(l) }
  useEffect(() => { document.documentElement.lang = lang }, [])
  return <LangContext.Provider value={lang}><App lang={lang} setLang={setLang} /></LangContext.Provider>
}

createRoot(document.getElementById('root')!).render(<StrictMode><Root /></StrictMode>)

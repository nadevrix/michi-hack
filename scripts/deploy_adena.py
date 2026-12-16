#!/usr/bin/env python3
"""Publishes the contract with the Adena browser wallet, and tells it where the portraits are. No seed phrase, no terminal key.

    python3 scripts/deploy_adena.py

Open http://127.0.0.1:5300 in the browser where Adena lives. The page only asks
Adena to sign; it never sees a key. Paths on mainnet are permanent: testnet first.

Both networks park a new package until their approver enables it, usually within
a minute. The storage deposit is taken then, from the wallet that published, so
it must still hold the GNOT: about 3 for the library, 13 for the contract and 2
for the shop. While a package waits, publishing again replaces it.
"""
import http.server, json, os

SRC = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "contract")
# The library goes first: the contract imports it. @ADDR@ becomes the signer.
PACKAGES = [("michikit", "gno.land/p/@ADDR@/michikit/v1"), ("michihack", "gno.land/r/@ADDR@/michihack"),
            ("michishop", "gno.land/r/@ADDR@/michishop")]


def packages():
    out = []
    for name, path in PACKAGES:
        folder = os.path.join(SRC, name)
        files = [{"name": n, "body": open(os.path.join(folder, n), encoding="utf-8").read().replace("gno.land/p/michihack/michikit/v1", PACKAGES[0][1]).replace("r/michihack/michihack", "r/@ADDR@/michihack")}
                 for n in os.listdir(folder) if n.endswith(".gno") and not n.endswith("_test.gno")]
        files.append({"name": "gnomod.toml", "body": f'module = "{path}"\ngno = "0.9"\n'})
        out.append({"name": name, "path": path, "files": sorted(files, key=lambda f: f["name"])})
    return out


PAGE = """<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>Publish Michi Hack</title>
<style>body{font:18px/1.6 system-ui;max-width:40rem;margin:3rem auto;padding:0 1.2rem;color:#2a1533;background:#fdeef5}
button{font:inherit;font-weight:700;padding:.7rem 1.4rem;border:0;border-radius:99px;background:#c2185b;color:#fff;cursor:pointer}button:disabled{background:#b9a5b5}
label{display:block;margin:.3rem 0}code{word-break:break-all;background:#fff;padding:.1rem .4rem;border-radius:.4rem}#log{margin-top:1.2rem;padding:1rem;border-radius:1rem;background:#fff;white-space:pre-wrap;word-break:break-word}</style>
<h1>Publish the contract <small>/ Publicar el contrato</small></h1>
<label><input type="radio" name="net" value="onyx-1" checked> Testnet (free, to try it / gratis, para probar)</label>
<label><input type="radio" name="net" value="gnoland-1"> Mainnet (real GNOT, forever / GNOT de verdad, para siempre)</label>
<label><input type="checkbox" id="shop"> The shop, once the main contract is live / La tienda, cuando el contrato principal ya esté activo</label>
<p><button id="go">Publish with Adena / Publicar con Adena</button></p>
<h2>The portraits / Los retratos</h2>
<p>Once the contract is live, tell it where the photo portraits of the cats are kept, for wallets and gnoweb. / Con el contrato activo, dile dónde están los retratos de foto de los michis.</p>
<label><input id="art" size="38" value="https://nadevrix.github.io/michi-art"></label>
<p><button id="setart">Point the cats there / Apuntar los michis ahí</button></p><div id="log">Ready. / Listo para empezar.</div>
<script>
const PACKAGES = @PACKAGES@
const NETS = {
  'onyx-1': { chainName: 'Onyx', rpcUrl: 'https://rpc.onyx.testnets.gno.land', status: 'https://gpas.onyx.testnets.gno.land' },
  'gnoland-1': { chainName: 'Gno.land', rpcUrl: 'https://rpc.gno.land', status: 'https://gpas.gno.land' },
}
const log = (t) => { document.getElementById('log').textContent = t }
// A package that is already live can't be published again, and it would undo the rest.
const status = async (rpc, path) => {
  const r = await (await fetch(rpc, { method: 'POST', body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'abci_query', params: { path: 'vm/qpkgmeta_json', data: btoa(path), height: '0', prove: false } }) })).json()
  const { Data } = r.result.response.ResponseBase
  if (!Data) throw Error('The network did not answer, try again. / No pude leer la red, prueba otra vez.')
  return JSON.parse(atob(Data)).status
}
// Connects Adena on the chosen network and returns who signs.
const signer = async (w, chainId, net) => {
  log('Accept the connection in Adena. / Acepta la conexión en la ventana de Adena.')
  const hi = await w.AddEstablish('Michi Hack')
  if (hi.status !== 'success' && hi.type !== 'ALREADY_CONNECTED') throw Error(hi.message)
  let acc = await w.GetAccount()
  if (acc.data?.chainId !== chainId) {
    log('Accept the switch to ' + net.chainName + ' in Adena. / Acepta en Adena el cambio de red.')
    const sw = await w.SwitchNetwork(chainId)
    if (sw.type === 'UNADDED_NETWORK') { await w.AddNetwork({ chainId, chainName: net.chainName, rpcUrl: net.rpcUrl }); await w.SwitchNetwork(chainId) }
    acc = await w.GetAccount()
  }
  if (acc.status !== 'success') throw Error(acc.message)
  if (acc.data.chainId !== chainId) throw Error('Adena is still on another network / sigue en otra red: ' + acc.data.chainId)
  return acc.data.address
}
document.getElementById('setart').onclick = async (e) => {
  const chainId = document.querySelector('[name=net]:checked').value, net = NETS[chainId], w = window.adena, art = document.getElementById('art').value.trim()
  if (!w) return log('Adena is not in this browser. / No encuentro Adena en este navegador.')
  e.target.disabled = true
  try {
    const caller = await signer(w, chainId, net), pkg_path = 'gno.land/r/' + caller + '/michihack'
    if (await status(net.rpcUrl, pkg_path) !== 'live') throw Error('The contract is not live on ' + net.chainName + ' yet. / El contrato todavía no está activo ahí.')
    log('Check and approve in Adena. / Revisa y aprueba en Adena.\\n\\nSetArt("' + art + '") on ' + pkg_path)
    const r = await w.DoContract({ messages: [{ type: '/vm.m_call', value: { caller, send: '', pkg_path, func: 'SetArt', args: [art] } }], networkInfo: { chainId, rpcUrl: net.rpcUrl } })
    if (r.status !== 'success') throw Error(r.message + '\\n' + JSON.stringify(r.data ?? '').slice(0, 1200))
    log('Done. The cats show their portraits. / Listo. Los michis ya muestran sus retratos.')
  } catch (err) { log('Not changed. / No se cambió.\\n\\n' + err.message) } finally { e.target.disabled = false }
}
document.getElementById('go').onclick = async (e) => {
  const chainId = document.querySelector('[name=net]:checked').value, net = NETS[chainId], w = window.adena
  if (!w) return log('Adena is not in this browser. Open this page where you installed it. / No encuentro Adena: abre esta página en el navegador donde la instalaste.')
  if (chainId === 'gnoland-1' && !confirm('Mainnet costs real GNOT and can never be changed. Sure? / En mainnet cuesta GNOT de verdad y no se puede cambiar después. ¿Seguro?')) return
  e.target.disabled = true
  try {
    const creator = await signer(w, chainId, net), mine = (t) => t.replaceAll('@ADDR@', creator), path = mine(PACKAGES[document.getElementById('shop').checked ? 2 : 1].path)
    const todo = []
    const shop = document.getElementById('shop').checked
    for (const p of PACKAGES) if ((p.name === 'michishop') === shop && await status(net.rpcUrl, mine(p.path)) !== 'live') todo.push(p)
    if (!todo.length) return log('Already live on this network. / Ya está publicado y activo en esta red:\\n' + path)
    log('Check and approve in Adena. / Revisa y aprueba en Adena.\\n\\n' + todo.map((p) => mine(p.path)).join('\\n'))
    const r = await w.DoContract({
      messages: todo.map((p) => ({ type: '/vm.m_addpkg', value: { creator, send: '', max_deposit: p.name === 'michihack' ? '20000000ugnot' : '5000000ugnot',
        package: { name: p.name, path: mine(p.path), files: p.files.map((f) => ({ name: f.name, body: mine(f.body) })) } } })),
      networkInfo: { chainId, rpcUrl: net.rpcUrl },
    })
    if (r.status !== 'success') throw Error(r.message + '\\n' + JSON.stringify(r.data ?? '').slice(0, 1200))
    log('Sent. The network checks it before it goes live, usually within a minute. / Enviado. La red lo revisa antes de activarlo, casi siempre en un minuto.\\n\\n' + net.status + '/?path=' + path)
  } catch (err) { log('Not published. / No se publicó.\\n\\n' + err.message) } finally { e.target.disabled = false }
}
</script></html>"""


class Handler(http.server.BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def do_GET(self):
        data = json.dumps(packages()).replace("<", "\\u003c")
        body = PAGE.replace("@PACKAGES@", data, 1).encode()
        self.send_response(200 if self.path == "/" else 404)
        self.send_header("content-type", "text/html; charset=utf-8")
        self.end_headers()
        self.wfile.write(body if self.path == "/" else b"")


if __name__ == "__main__":
    print("Open http://127.0.0.1:5300 in the browser with Adena")
    http.server.ThreadingHTTPServer(("127.0.0.1", 5300), Handler).serve_forever()

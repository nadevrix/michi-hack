#!/usr/bin/env python3
"""Publishes the contract with the Adena browser wallet. No seed phrase, no terminal key.

    python3 scripts/deploy_adena.py

Open http://127.0.0.1:5300 in the browser where Adena lives. The page only asks
Adena to sign; it never sees a key. Paths on mainnet are permanent: testnet first.
"""
import http.server, json, os

SRC = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "contract", "michihack")


def files():
    names = sorted(f for f in os.listdir(SRC) if f.endswith(".gno") and not f.endswith("_test.gno"))
    out = [{"name": n, "body": open(os.path.join(SRC, n)).read()} for n in names]
    out.append({"name": "gnomod.toml", "body": 'module = "@PATH@"\ngno = "0.9"\n'})
    return sorted(out, key=lambda f: f["name"])


PAGE = """<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<title>Publicar Michi Hack</title>
<style>body{font:18px/1.6 system-ui;max-width:40rem;margin:3rem auto;padding:0 1.2rem;color:#2a1533;background:#fdeef5}
button{font:inherit;font-weight:700;padding:.7rem 1.4rem;border:0;border-radius:99px;background:#c2185b;color:#fff;cursor:pointer}button:disabled{background:#b9a5b5}
label{display:block;margin:.3rem 0}code{word-break:break-all;background:#fff;padding:.1rem .4rem;border-radius:.4rem}#log{margin-top:1.2rem;padding:1rem;border-radius:1rem;background:#fff;white-space:pre-wrap;word-break:break-word}</style>
<h1>Publicar el contrato</h1>
<label><input type="radio" name="net" value="onyx-1" checked> Testnet (gratis, para probar)</label>
<label><input type="radio" name="net" value="gnoland-1"> Mainnet (GNOT de verdad, para siempre)</label>
<p><button id="go">Publicar con Adena</button></p><div id="log">Listo para empezar.</div>
<script>
const FILES = @FILES@
const NETS = {
  'onyx-1': { chainName: 'Onyx', rpcUrl: 'https://rpc.onyx.testnets.gno.land', web: 'https://onyx.testnets.gno.land' },
  'gnoland-1': { chainName: 'Gno.land', rpcUrl: 'https://rpc.gno.land', web: 'https://gno.land' },
}
const log = (t) => { document.getElementById('log').textContent = t }
document.getElementById('go').onclick = async (e) => {
  const chainId = document.querySelector('[name=net]:checked').value, net = NETS[chainId], w = window.adena
  if (!w) return log('No encuentro Adena en este navegador. Abre esta página en el Chrome donde la instalaste.')
  if (chainId === 'gnoland-1' && !confirm('En mainnet cuesta GNOT de verdad y no se puede cambiar después. ¿Seguro?')) return
  e.target.disabled = true
  try {
    log('Mira la ventana de Adena y acepta la conexión.')
    const hi = await w.AddEstablish('Michi Hack')
    if (hi.status !== 'success' && hi.type !== 'ALREADY_CONNECTED') throw Error(hi.message)
    let acc = await w.GetAccount()
    if (acc.data?.chainId !== chainId) {
      log('Acepta en Adena el cambio de red a ' + net.chainName + '.')
      const sw = await w.SwitchNetwork(chainId)
      if (sw.type === 'UNADDED_NETWORK') { await w.AddNetwork({ chainId, chainName: net.chainName, rpcUrl: net.rpcUrl }); await w.SwitchNetwork(chainId) }
      acc = await w.GetAccount()
    }
    if (acc.status !== 'success') throw Error(acc.message)
    if (acc.data.chainId !== chainId) throw Error('Adena sigue en otra red: ' + acc.data.chainId)
    const creator = acc.data.address, path = 'gno.land/r/' + creator + '/michihack'
    log('Revisa y aprueba en Adena.\\n\\nSe publicará en:\\n' + path)
    const r = await w.DoContract({
      messages: [{ type: '/vm.m_addpkg', value: { creator, send: '', max_deposit: '25000000ugnot',
        package: { name: 'michihack', path, files: FILES.map((f) => ({ ...f, body: f.body.replace('@PATH@', path) })) } } }],
      networkInfo: { chainId, rpcUrl: net.rpcUrl },
    })
    if (r.status !== 'success') throw Error(r.message + '\\n' + JSON.stringify(r.data ?? '').slice(0, 1200))
    log('¡Publicado! 🎉\\n\\nCopia esto y pásamelo:\\n' + path + '\\n\\nVer: ' + net.web + path.replace('gno.land', ''))
  } catch (err) { log('No se publicó.\\n\\n' + err.message) } finally { e.target.disabled = false }
}
</script></html>"""


class Handler(http.server.BaseHTTPRequestHandler):
    def log_message(self, *_):
        pass

    def do_GET(self):
        data = json.dumps(files()).replace("<", "\\u003c")
        body = PAGE.replace("@FILES@", data, 1).encode()
        self.send_response(200 if self.path == "/" else 404)
        self.send_header("content-type", "text/html; charset=utf-8")
        self.end_headers()
        self.wfile.write(body if self.path == "/" else b"")


if __name__ == "__main__":
    print("Open http://127.0.0.1:5300 in the browser with Adena")
    http.server.ThreadingHTTPServer(("127.0.0.1", 5300), Handler).serve_forever()

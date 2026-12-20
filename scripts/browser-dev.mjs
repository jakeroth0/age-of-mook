// Loopback development server. Public players use the hosted Worker.
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import { handler, localStore } from '../offline/server.mjs'
import { browserRequest, browserRoute } from '../db/browser.ts'

const source = path => fileURLToPath(new URL('../' + path, import.meta.url))
const read = path => readFileSync(source(path), 'utf8')
const page = read('offline/index.html')
  .replace('four ages', 'three ages')
  .replace('<script type="module">', '<script>window.mookBrowser=true;window.mookHttpOnly=true</script><script type="module">')
const db = new DatabaseSync(':memory:')
const store = localStore(db)
db.exec(read('db/browser.sql'))
const files = handler(source('public'), store, browserRequest)
const server = createServer((req,res) => {
  const path = req.url.split('?')[0]
  if (path === '/' || path === '/style.css') {
    const html = path === '/'
    res.writeHead(200, {'Content-Type':(html?'text/html':'text/css')+'; charset=utf-8','Cache-Control':'no-store'})
    return res.end(html?page:read('app/globals.css'))
  }
  // Reuse the existing body limit, origin checks and static file allowlist.
  if (path === browserRoute) req.url = '/api/rooms'
  return files(req,res)
})
server.listen(8789,'127.0.0.1',()=>console.log('Local browser playtest at http://127.0.0.1:8789/'))

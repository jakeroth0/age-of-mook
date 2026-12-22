// Dependency-free host for a trusted local network. Launch from the bundle
// with Node.js 24 or newer. Only files in public/ can be served as assets.
import { DatabaseSync } from 'node:sqlite'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { networkInterfaces, homedir } from 'node:os'
import { join, resolve, dirname, extname, sep } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { mkdir, readFile, realpath } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { spawn } from 'node:child_process'
import { createInterface } from 'node:readline/promises'
import { privateAddress } from './address.mjs'

const root = dirname(fileURLToPath(import.meta.url))
const port = 8080
const migration = `CREATE TABLE \`actions\` (
	\`seq\` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	\`code\` text NOT NULL,
	\`seat\` integer NOT NULL,
	\`nonce\` text NOT NULL,
	\`tick\` integer NOT NULL,
	\`body\` text NOT NULL,
	FOREIGN KEY (\`code\`) REFERENCES \`rooms\`(\`code\`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX \`actions_once\` ON \`actions\` (\`code\`,\`seat\`,\`nonce\`);--> statement-breakpoint
CREATE INDEX \`actions_replay\` ON \`actions\` (\`code\`,\`seq\`);--> statement-breakpoint
CREATE TABLE \`rooms\` (
	\`code\` text PRIMARY KEY NOT NULL,
	\`revision\` integer DEFAULT 0 NOT NULL,
	\`expires\` integer NOT NULL,
	\`started\` integer,
	\`lobby\` text NOT NULL
);
--> statement-breakpoint
CREATE INDEX \`rooms_expiry\` ON \`rooms\` (\`expires\`);`

// Adapt synchronous built-in SQLite to the same prepared query API used by
// the hosted relay. A batch is atomic even if the second statement fails.
export function localStore(db) {
  db.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 2000')
  if (db.prepare('PRAGMA user_version').get().user_version === 0) {
    db.exec('BEGIN IMMEDIATE;\n' + migration + '\nPRAGMA user_version = 1; COMMIT;')
  }
  const cache = new Map()
  return {
    prepare(sql) {
      if (!cache.has(sql)) cache.set(sql, db.prepare(sql))
      const statement = cache.get(sql)
      return {
        bind(...values) {
          return {
            first: () => statement.get(...values) || null,
            run: () => ({ meta:statement.run(...values) }),
            all: () => ({ results:statement.all(...values) })
          }
        }
      }
    },
    batch(statements) {
      db.exec('BEGIN')
      try {
        const results = statements.map(q => q.all())
        db.exec('COMMIT')
        return results
      } catch (err) {
        db.exec('ROLLBACK')
        throw err
      }
    }
  }
}

const types = new Map(Object.entries({
  '.html':'text/html; charset=utf-8', '.js':'text/javascript; charset=utf-8',
  '.css':'text/css; charset=utf-8', '.svg':'image/svg+xml', '.webp':'image/webp',
  '.png':'image/png', '.jpg':'image/jpeg', '.woff2':'font/woff2', '.ttf':'font/ttf',
  '.txt':'text/plain; charset=utf-8', '.json':'application/json', '.pcm':'application/octet-stream', '.mp3':'audio/mpeg'
}))

export function handler(publicRoot, db, relay) {
  return async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Cache-Control', 'no-cache')
    const fail = (status, text) => {
      res.writeHead(status, {'Content-Type':'application/json'})
      res.end(JSON.stringify({error:text}))
    }
    try {
      const url = new URL(req.url, 'http://localhost')
      if (url.pathname === '/api/rooms') {
        if (req.method !== 'POST') return fail(405, 'Use POST.')
        if (req.headers.origin && new URL(req.headers.origin).host !== req.headers.host) {
          return fail(403,'Open the game directly on the host.')
        }
        const chunks = []
        let size = 0
        for await (const chunk of req) {
          size += chunk.length
          if (size > 16384) return fail(413,'Request too large.')
          chunks.push(chunk)
        }
        const response = await relay(db, new Request('http://localhost/api/rooms', {
          method:'POST', headers:{'Content-Type':req.headers['content-type'] || ''},
          body:Buffer.concat(chunks)
        }), "lan")
        res.writeHead(response.status, Object.fromEntries(response.headers))
        return res.end(await response.text())
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') return fail(405, 'Use GET.')
      const path = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname)
      const type = types.get(extname(path))
      if (!type || /[\\:\x00]/.test(path) || path.split('/').some(s => s.startsWith('.'))) {
        return fail(404, 'Not found.')
      }
      const file = await realpath(join(publicRoot, path))
      if (!file.startsWith(publicRoot + sep)) return fail(404,'Not found.')
      const bytes = await readFile(file)
      res.writeHead(200, { 'Content-Type':type, 'Content-Length':bytes.length })
      res.end(req.method === 'HEAD' ? undefined : bytes)
    } catch (err) {
      if (!res.headersSent) fail(err.code === 'ENOENT' ? 404 : 400, 'Cannot open this request.')
      else res.end()
    }
  }
}

function addresses() {
  return [...new Set(Object.values(networkInterfaces()).flat()
    .filter(ip => ip && ip.family === 'IPv4' && !ip.internal && privateAddress(ip.address))
    .map(ip => 'http://' + ip.address + ':' + port))]
}

// A Windows host can have Wi-Fi, Ethernet and a private VPN at once. Use
// the chosen interface for both the HTTP listener and every room invite.
export function privateNetworks(interfaces = networkInterfaces()) {
  const available = new Map()
  for (const [name, addresses] of Object.entries(interfaces)) {
    for (const ip of addresses ?? []) {
      if (!ip.internal && ip.family === 'IPv4' && privateAddress(ip.address)) {
        available.set(ip.address,{name:name.replace(/[\x00-\x1F\x7F]/g,''), address:ip.address})
      }
    }
  }
  return [...available.values()]
}

async function chooseNetwork() {
  const choices = privateNetworks()
  if (!choices.length) throw new Error('Connect to your home network or private VPN and try again.')
  if (choices.length === 1) return choices[0]
  console.log('\nChoose the trusted network you share with your friends.')
  choices.forEach(({name,address},i)=>console.log('  '+(i+1)+'. '+name+'   '+address))
  const input = createInterface({input:process.stdin,output:process.stdout})
  try {
    while (true) {
      const answer = (await input.question('Network number (or Q to quit): ')).trim()
      if (/^q$/i.test(answer)) return null
      if (/^[1-9]\d*$/.test(answer) && choices[Number(answer)-1]) return choices[Number(answer)-1]
    }
  } finally { input.close() }
}

// Called only from the host launchers after listening successfully. The
// destination is built from a local network interface, never terminal input.
function openGame(url) {
  const launch=(file,args,failed)=>{
    const child = spawn(file, args, {detached:true,stdio:'ignore'})
    child.once('error', failed)
    child.once('exit', code=>{ if (code) failed() })
    child.unref()
  }
  const manual=()=>console.log('Open the game manually at '+url)
  if (process.platform==='darwin') {
    const apps=['Google Chrome','Microsoft Edge','Brave Browser']
    const next=()=>apps.length ? launch('/usr/bin/open',['-na',apps.shift(),'--args','--app='+url],next)
                               : launch('/usr/bin/open',[url],manual)
    next()
  } else if (process.platform==='win32') {
    const browser = [process.env['ProgramFiles(x86)'],process.env.ProgramFiles,process.env.LOCALAPPDATA]
      .filter(Boolean).flatMap(dir=>[join(dir,'Microsoft/Edge/Application/msedge.exe'),join(dir,'Google/Chrome/Application/chrome.exe')])
      .find(file=>existsSync(file))
    const fallback=()=>launch('rundll32.exe',['url.dll,FileProtocolHandler',url],manual)
    if(browser) launch(browser,['--app='+url],fallback)
    else fallback()
  } else manual()
}
async function createHost() {
  const { relay } = await import('./relay.mjs')
  const publicRoot = await realpath(join(root, 'public'))
  const current = join(homedir(), '.age-of-mook')
  const legacy = join(homedir(), '.mook-wars')
  // Reuse an existing host's rooms without moving a live SQLite database.
  const folder = !existsSync(join(current, 'rooms.sqlite')) && existsSync(join(legacy, 'rooms.sqlite')) ? legacy : current
  await mkdir(folder, {recursive:true, mode:0o700})
  const db = new DatabaseSync(join(folder, 'rooms.sqlite'))
  try {
    const server = createServer({ requestTimeout:15000 }, handler(publicRoot, localStore(db), relay))
    return {server, db}
  } catch (err) {
    db.close()
    throw err
  }
}

const hostError = err => err.code === 'EADDRINUSE'
  ? 'Port 8080 is busy. Close any other Age of Mook host and retry.' : err.message
const appMessage = record => process.stdout.write(JSON.stringify(record) + '\n')

// The desktop launcher owns the stdin pipe for the lifetime of the host.
// The only command is a zero-based index into this process's own list.
// EOF means cancel or stop, including when the launcher closes unexpectedly.
async function appHost() {
  const networks = privateNetworks()
  const input = createInterface({input:process.stdin, crlfDelay:Infinity, terminal:false})
  let closed = false, host, failure
  input.once('close', () => { closed = true })
  const stop = () => input.close()
  process.once('SIGINT', stop)
  process.once('SIGTERM', stop)
  try {
    appMessage({type:'networks', networks})
    if (!networks.length) throw new Error('Connect to your home network or private VPN and try again.')
    for await (const line of input) {
      if (host) continue
      if (!/^(?:0|[1-9]\d*)$/.test(line) || Number(line) >= networks.length) {
        throw new Error('Choose a network from the list.')
      }
      if (closed) break
      const {address} = networks[Number(line)]
      host = await createHost()
      if (closed) break
      const {server} = host
      server.listen(port, address)
      await once(server, 'listening')
      if (closed) break
      server.once('error', err => { failure = err; stop() })
      appMessage({type:'ready', url:'http://' + address + ':' + port + '/?host'})
    }
    if (failure) throw failure
  } finally {
    input.close()
    process.stdin.destroy()
    process.off('SIGINT', stop)
    process.off('SIGTERM', stop)
    if (host?.server.listening) {
      host.server.close()
      host.server.closeAllConnections()
    }
    host?.db.close()
  }
}

async function main() {
  const restricted = process.argv.includes('--private')
  const selected = restricted ? await chooseNetwork() : null
  if (restricted && !selected) return
  const {server, db} = await createHost()
  server.on('error', err => {
    console.error(hostError(err))
    process.exitCode = 1
  })
  server.listen(port, selected?.address || '0.0.0.0', () => {
    console.log('\nAGE OF MOOK   |   Local game host\n')
    if (selected) {
      const url = 'http://' + selected.address + ':' + port + '/?host'
      console.log('Hosting on ' + selected.name + '   |   ' + url)
      console.log('\nChoose Create room, then Copy invite link. Send that link to your friends.')
      console.log('Keep this window open while playing. Press Ctrl+C to stop hosting.\n')
      if (process.argv.includes('--open')) openGame(url)
      return
    }
    const links = addresses()
    if (links.length) {
      console.log('For a group match, open the same address on every device, including this one.')
      console.log('Choose an address on your shared, trusted Wi-Fi or private network.\n')
      links.forEach(url => console.log('  ' + url))
      console.log('\nChoose Multiplayer, then Create room. Give your friends the room code.')
    } else {
      console.log('No private network detected. Join the same Wi-Fi as your friends and restart the host.')
    }
    console.log('\nFor this computer only, open http://localhost:' + port)
    console.log('Keep this window open during the match. Press Ctrl+C to stop.\n')
    if(process.argv.includes('--open')) openGame((links[0] || 'http://localhost:'+port) + '/?host')
  })
  const stop = () => server.close(() => db.close())
  process.once('SIGINT', stop)
  process.once('SIGTERM', stop)
}

if (import.meta.main ?? (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url)) {
  if (process.argv.includes('--app')) {
    appHost().catch(err => { appMessage({type:'error', message:hostError(err)}); process.exitCode = 1 })
  } else {
    main().catch(err => { console.error('Could not start Age of Mook.', err.message); process.exitCode = 1 })
  }
}

import {test} from 'node:test'
import assert from 'node:assert/strict'
import {spawn} from 'node:child_process'
import {once} from 'node:events'
import {createConnection} from 'node:net'
import {createInterface} from 'node:readline'
import {copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'

const networks = [
  {name:'Private Wi-Fi',address:'192.168.30.7'},
  {name:'Friends VPN',address:'100.72.4.5'}
]

// Run the actual entry point and its stdin/stdout protocol. Replace the test
// machine's interfaces, home and bind target in the child only. The listener
// remains on loopback and never touches the player's rooms or port 8080.
const fixture = `
  import os from 'node:os'
  import http from 'node:http'
  import {syncBuiltinESMExports} from 'node:module'
  import {writeFileSync} from 'node:fs'
  os.homedir = () => process.cwd()
  const nic = address => [{family:'IPv4',internal:false,address}]
  os.networkInterfaces = () => process.argv.includes('--none') ? {} : {
    'Public':nic('203.0.113.100'),
    'Private Wi-Fi':nic('192.168.30.7'),
    'Friends VPN':nic('100.72.4.5')
  }
  const listen = http.Server.prototype.listen
  http.Server.prototype.listen = function(port, address) {
    if (process.argv.includes('--busy')) {
      process.nextTick(() => this.emit('error',Object.assign(new Error('busy'),{code:'EADDRINUSE'})))
      return this
    }
    this.once('listening', () => writeFileSync('bind.json',JSON.stringify({port,address,local:this.address().port})))
    return listen.call(this,0,'127.0.0.1')
  }
  syncBuiltinESMExports()
`

function launch(t,...args) {
  const dir = mkdtempSync(join(tmpdir(),'mook-app-host-'))
  for (const file of ['server.mjs','address.mjs']) {
    copyFileSync(new URL('../offline/'+file, import.meta.url), join(dir,file))
  }
  mkdirSync(join(dir,'public'))
  writeFileSync(join(dir,'public','index.html'),'Game ready')
  writeFileSync(join(dir,'relay.mjs'),'export const relay = async () => Response.json({ok:true})')
  writeFileSync(join(dir,'fixture.mjs'),fixture)
  const child = spawn(process.execPath,['--import','./fixture.mjs','server.mjs','--app',...args],
    {cwd:dir, windowsHide:true, stdio:['pipe','pipe','pipe']})
  const lines = createInterface({input:child.stdout})[Symbol.asyncIterator]()
  let stderr = ''
  child.stderr.on('data',c=>{ stderr+=c })
  const exit = once(child,'close')
  const timer = setTimeout(()=>child.kill(),6500)
  child.once('close',()=>clearTimeout(timer))
  t.after(async()=>{
    if (child.exitCode===null) child.kill()
    await exit
    rmSync(dir,{recursive:true,force:true})
  })
  return {
    dir,
    input:child.stdin,
    async next(){
      const {done,value} = await lines.next()
      assert.equal(done,false,stderr||'Host exited before sending the expected message')
      return JSON.parse(value)
    },
    async done(code){
      assert.deepEqual(await exit,[code,null],stderr||'Unexpected exit status or shutdown timeout')
      assert.equal((await lines.next()).done,true,'Unexpected extra stdout')
    }
  }
}

test('app can cancel while choosing a network without creating the room database',async t=>{
  const host = launch(t)
  assert.deepEqual(await host.next(),{type:'networks',networks})
  host.input.end()
  await host.done(0)
  assert.equal(existsSync(join(host.dir,'.age-of-mook')),false)
})

test('app with no private network reports the problem and exits with stdin still open',async t=>{
  const host = launch(t,'--none')
  assert.deepEqual(await host.next(),{type:'networks',networks:[]})
  const problem = await host.next()
  assert.equal(problem.type,'error')
  assert.match(problem.message,/network/)
  await host.done(1)
})

test('app takes a plain zero-based index only and stops on bad input',async t=>{
  for (const value of ['','-1','01','1.0','2','10.0.0.9']) {
    const host = launch(t)
    assert.deepEqual(await host.next(),{type:'networks',networks})
    host.input.write(value+'\n')
    const problem = await host.next()
    assert.equal(problem.type,'error')
    assert.match(problem.message,/network/)
    await host.done(1)
    assert.equal(existsSync(join(host.dir,'.age-of-mook')),false)
  }
})

test('app exits after a bind error even when the launcher keeps its pipe open',async t=>{
  const host = launch(t,'--busy')
  assert.deepEqual(await host.next(),{type:'networks',networks})
  host.input.write('0\n')
  const problem = await host.next()
  assert.equal(problem.type,'error')
  assert.match(problem.message,/8080 is busy/)
  await host.done(1)
})

test('app binds the chosen interface and exits on EOF despite connected clients',async t=>{
  const host = launch(t)
  assert.deepEqual(await host.next(),{type:'networks',networks})
  host.input.write('1\r\n')
  assert.deepEqual(await host.next(),{type:'ready',url:'http://100.72.4.5:8080/?host'})
  const {address,port,local} = JSON.parse(readFileSync(join(host.dir,'bind.json')))
  assert.deepEqual({address,port},{address:networks[1].address,port:8080})
  const socket = createConnection(local,'127.0.0.1')
  t.after(()=>socket.destroy())
  await once(socket,'connect')
  const first = once(socket,'data')
  socket.write('GET /?host HTTP/1.1\r\nHost: localhost\r\nConnection: keep-alive\r\n\r\n')
  assert.match((await first)[0].toString(),/^HTTP\/1\.1 200/)
  socket.on('error',()=>{}) // Shutdown can reset an incomplete HTTP request.
  socket.write('POST /api/rooms HTTP/1.1\r\nHost: localhost\r\nContent-Length: 120\r\n\r\n{')
  host.input.end()
  await host.done(0)
})

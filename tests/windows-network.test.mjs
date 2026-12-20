import {test} from 'node:test'
import assert from 'node:assert/strict'
import {privateNetworks} from '../offline/server.mjs'
import {roomAddress} from '../offline/address.mjs'

test('private Windows hosting offers LAN and shared VPN invite addresses only', () => {
  const ipv4 = address => ({ address, family:'IPv4', internal:false })
  const result = privateNetworks({
    'Wi-Fi':[ipv4('192.168.1.2'),ipv4('192.168.1.2'),{family:'IPv6',address:'::1'}],
    'Tailscale':[ipv4('100.98.67.1')],
    'Ethernet':[ipv4('192.0.2.1'),ipv4('169.254.0.1')],
    'Internal':[{...ipv4('10.1.1.1'), internal:true},ipv4('127.0.0.1')],
    'Offline':undefined
  })
  assert.deepEqual(result,[{name:'Wi-Fi',address:'192.168.1.2'},{name:'Tailscale',address:'100.98.67.1'}])
  for(const item of result) assert.equal(roomAddress(item.address,'abcdef'),'http://'+item.address+':8080/?room=ABCDEF')
  assert.deepEqual(privateNetworks({}),[])
})

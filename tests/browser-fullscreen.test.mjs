import test from 'node:test'
import assert from 'node:assert/strict'
import {fullscreenKeys,guardShortcut,startFullscreen} from '../public/game/fullscreen-keys.js'

test('request fullscreen from the start gesture before waiting for the room',async()=>{
  const calls=[]
  const root={requestFullscreen(){calls.push(this)}}
  const doc={documentElement:root,fullscreenEnabled:true}
  const starting=startFullscreen(doc,{isActive:true})
  assert.deepEqual(calls,[root])
  assert.equal(await starting,true)
  doc.fullscreenElement=root
  assert.equal(await startFullscreen(doc,{isActive:false}),true)
  assert.equal(calls.length,1)
})

test('an inactive, hidden or restricted guest waits for a click without interrupting play',async()=>{
  let attempts=0
  const doc={documentElement:{requestFullscreen(){attempts++;return Promise.reject(Error('blocked'))}}}
  assert.equal(await startFullscreen(doc,{isActive:false}),false)
  assert.equal(await startFullscreen({...doc,hidden:true},{isActive:true}),false)
  assert.equal(await startFullscreen({...doc,fullscreenEnabled:false},{isActive:true}),false)
  assert.equal(attempts,0)
  assert.equal(await startFullscreen(doc,{isActive:true}),false)
  assert.equal(attempts,1)
})

test('WebKit fullscreen with a synchronous entry point is supported',async()=>{
  const doc={webkitFullscreenEnabled:true}
  doc.documentElement={webkitRequestFullscreen(){doc.webkitFullscreenElement=this}}
  assert.equal(await startFullscreen(doc,{}),true)
  assert.equal(doc.webkitFullscreenElement,doc.documentElement)
})

function battle({full=false,lock=async()=>{},supported=true}={}){
  const doc=new EventTarget(),board={dataset:{}},controls=new AbortController()
  const requests=[],messages=[]
  let releases=0
  const keyboard=supported?{
    lock(...args){requests.push(args);return lock()},
    unlock(){releases++}
  }:null
  doc.fullscreenElement=full?{}:null
  const capture=fullscreenKeys({doc,board,keyboard,signal:controls.signal,notice:msg=>messages.push(msg)})
  function change(props,event='fullscreenchange'){
    Object.assign(doc,props)
    doc.dispatchEvent(new Event(event))
  }
  return {capture,requests,messages,change,releases:()=>releases,state:()=>board.dataset.keyboard,abort:()=>controls.abort()}
}

test('only a fullscreen battle requests every available key, once per entry',async()=>{
  const b=battle()
  assert.deepEqual(b.requests,[])
  b.change({fullscreenElement:{}})
  b.change({},'webkitfullscreenchange')
  await Promise.resolve()
  assert.deepEqual(b.requests,[[]])
  assert.equal(b.capture.active(),true)
  assert.match(b.messages[0],/Ctrl \+ 1/)
  b.change({fullscreenElement:null})
  assert.equal(b.capture.active(),false)
  assert.equal(b.releases(),1)
  b.change({fullscreenElement:{}})
  await Promise.resolve()
  assert.equal(b.capture.active(),true)
  b.abort()
  assert.equal(b.releases(),2)
  b.change({fullscreenElement:{}})
  assert.equal(b.requests.length,2)
})

test('fullscreen lobby entry, hidden tab, and battle report manage capture',async()=>{
  const b=battle({full:true})
  await Promise.resolve()
  assert.equal(b.capture.active(),true)
  b.change({hidden:true},'visibilitychange')
  assert.equal(b.releases(),1)
  assert.equal(b.capture.active(),false)
  b.change({hidden:false},'visibilitychange')
  await Promise.resolve()
  assert.equal(b.capture.active(),true)
  b.capture.stop()
  b.change({fullscreenElement:{}})
  b.abort()
  assert.equal(b.releases(),2)
  assert.equal(b.requests.length,2)
})

test('a late lock result cannot override the next fullscreen session',async()=>{
  const pending=[]
  const b=battle({full:true,lock:()=>new Promise(resolve=>pending.push(resolve))})
  assert.equal(b.state(),'pending')
  b.change({fullscreenElement:null})
  b.change({fullscreenElement:{}})
  pending[1]()
  await Promise.resolve()
  pending[0]()
  await Promise.resolve()
  assert.equal(b.capture.active(),true)
  assert.equal(b.messages.length,1)
  assert.equal(b.releases(),1)
  b.abort()
})

test('denied and unavailable locks explain how to save a group',async()=>{
  for(const options of [{supported:false},{lock:async()=>{throw Error('denied')}}]){
    const b=battle({...options,full:true})
    await Promise.resolve()
    assert.equal(b.capture.active(),false)
    assert.equal(b.state(),'fallback')
    assert.match(b.messages[0],/Alt \+ Shift/)
    b.abort()
    assert.equal(b.releases(),0)
  }
})

test('the fullscreen guard catches unused browser accelerators and leaves plain typing alone',()=>{
  for(const [event,expected] of [
    [{code:'KeyR',ctrlKey:true},true],[{code:'Digit1',metaKey:true},true],
    [{code:'F5'},true],[{code:'F12'},true],[{code:'KeyR'},false],[{code:'Escape'},false]
  ]){
    let canceled=false
    guardShortcut({...event,preventDefault(){canceled=true}})
    assert.equal(canceled,expected)
  }
})

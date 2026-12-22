// Optional recordings from audio-pack.js. A full pack can weigh several
// megabytes, so it is only fetched once a match or a chat box needs sound.
let clips={},pack,arrived=false
export function recordings(){
  return pack??=import('./audio-pack.js').then(module=>{clips=module.clips},()=>{}).then(()=>{arrived=true})
}
// Run something with the recordings, but never keep a player waiting for them.
export function withRecordings(act,patience=1200){
  if(arrived){act();return}
  let done=false
  const go=()=>{if(!done){done=true;act()}}
  recordings().then(go)
  setTimeout(go,patience)
}

// Never resolve an optional recording as a file path or network request.
export function clipUrl(key) {
  const url=Object.hasOwn(clips,key)?clips[key]:null
  return typeof url==='string'&&/^data:audio\/(?:mpeg|mp3);base64,/.test(url)?url:null
}

// One name can have a single recording, up to eight numbered takes, or both.
export function takesOf(key) {
  return [key,...Array.from({length:8},(_,i)=>key+'-'+(i+1))].filter(clipUrl)
}

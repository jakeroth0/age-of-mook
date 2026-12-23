// What this phone already knows about its player. The start menu greets a
// newcomer with the tutorial, and a first match points out each control once.
// Kept apart from the game's settings, and simply forgotten without storage.
const get=key=>{try{return localStorage.getItem('aom.'+key)}catch{return null}}
const set=(key,value)=>{try{localStorage.setItem('aom.'+key,value)}catch{}}

// "touchIntro" has marked a first match on a phone since the first release.
export const newcomer=()=>!['tutorial','touchIntro','browser.reports.v1'].some(get)
export const markPlayed=()=>set('touchIntro','seen')

export const seenHints=()=>new Set((get('hints')||'').split(',').filter(Boolean))
export function markHint(...ids){
  set('hints',[...new Set([...seenHints(),...ids])].join(','))
}
// "done" or "skipped". Finishing also covers the hints it has shown by hand.
export function markLesson(result){
  if(get('tutorial')!=='done')set('tutorial',result)
  if(result==='done')markHint('look','select','build','wall','army','town')
}

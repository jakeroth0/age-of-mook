// Every now and then a phone offers one taunt to throw at the whole match with
// a single tap. It lives on this screen only. Its dice belong to the browser,
// never to the simulation, and the call leaves by the same road and under the
// same limits as a number typed into the chat.
import {TAUNTS} from './taunts.js'

// How often each call is drawn. 112 is the house favorite and short jabs land
// best. Field orders such as "Retreat!" stay out, since they would confuse
// allies. A few old classics from the first page keep it fresh.
const odds={
  112:16,
  105:4,106:3,107:3,108:2,109:2,110:2,111:4,113:2,114:3,115:2,116:2,117:3,118:4,119:4,120:4,121:2,122:3,
  123:3,124:1,125:3,126:2,127:2,128:2,129:4,130:2,131:2,132:2,133:4,134:4,
  135:2,136:2,137:2,138:2,139:2,140:2,141:2,142:2,143:2,144:2,145:2,146:2,147:2,148:2,
  11:1,19:1,22:1,27:1,33:1,36:1
}
// Better company for a good moment.
const fitting={
  won:[33,105,108,110,113,116,122,124,126,128,129,130,132],
  age:[105,110,116,128,134]
}
// The last fourteen calls come in pairs, two for each clan in this order.
const clans=['mooks','burd','mooch','salmon','husky','josh','davis']

export function pickTaunt({random=Math.random,recent=[],clan,mood}={}){
  let total=0
  const bag=[]
  for(const [key,weight] of Object.entries(odds)){
    const id=Number(key)
    if(recent.includes(id))continue
    const own=id>=135&&clans[Math.floor((id-135)/2)]===clan
    bag.push([id,total+=weight*(own?3:1)*(fitting[mood]?.includes(id)?3:1)])
  }
  const roll=random()*total
  return (bag.find(([,edge])=>roll<edge)||bag.at(-1))[0]
}

// A few words are enough to recognize it. Always cut between two of them.
export function glimpse(text,most=30){
  if(text.length<=most)return text
  const start=text.slice(0,most+1)
  return start.slice(0,start.lastIndexOf(' ')).replace(/[^\p{L}\p{N}’]+$/u,'')+'…'
}

// Anything else on the field that a thumb could want. This reads the layout,
// so only ask when the button appears and twice a second while it is up.
function crowded(button){
  const a=button.getBoundingClientRect()
  for(const other of button.closest('.fieldview').querySelectorAll('button,aside,section,.radio-row')){
    if(other===button||other.contains(button))continue
    const b=other.getBoundingClientRect()
    if(b.width&&b.height&&a.left<b.right&&b.left<a.right&&a.top<b.bottom&&b.top<a.bottom)return true
  }
  return false
}

// Milliseconds. It stays long enough to read, laugh and reach.
const stay=9000,fade=450
export function tauntPill({root,icon='',clan,send,allowed,blocked=crowded,random=Math.random,now=()=>performance.now()}){
  const button=document.createElement('button')
  button.type='button'
  button.className='taunt-pill'
  button.innerHTML=icon+'<b></b><span></span>'
  button.hidden=true
  root.append(button)
  const number=button.querySelector('b'),words=button.querySelector('span')
  const between=(a,b)=>1000*(a+(b-a)*random())
  const recent=[]
  // Only time spent playing counts, so nothing piles up behind a pause.
  let clock=0,last=now(),due=between(45,90),gone=0,shown=null,again=0
  let past=null,mood='',moodEnds=0
  function hide(){
    button.hidden=true
    button.classList.remove('leaving')
    shown=null
    gone=clock
    due=clock+between(40,110)
  }
  // Something more important took its place. Try once more if nobody can have
  // read it yet.
  function retract(){
    if(!shown)return
    const {id,at}=shown,unread=clock-at<2500
    hide()
    if(unread){again=id;due=clock+between(5,12)}
  }
  function offer(){
    const id=again||pickTaunt({random,recent,clan,mood:clock<moodEnds?mood:''})
    number.textContent=id
    words.textContent=glimpse(TAUNTS[id])
    button.setAttribute('aria-label','Taunt everyone with '+id+'. '+TAUNTS[id])
    button.hidden=false
    if(blocked(button)){
      button.hidden=true
      again=id
      due=clock+between(2,5)
      return
    }
    again=0
    if(!recent.includes(id))recent.push(id)
    if(recent.length>10)recent.shift()
    shown={id,at:clock,since:now(),look:500,leaving:false}
  }
  // A won fight, a razed building or a new age brings the next one forward,
  // though not every time and never on the heels of the last one.
  function watch(tally){
    if(past&&clock-past.at<1000)return
    const {kills,razed,age}=tally(),was=past||{razed,age,from:kills,since:clock}
    const grown=age>was.age,won=razed>was.razed||kills-was.from>=5
    const fresh=won||clock-was.since>15000
    past={at:clock,razed,age,from:fresh?kills:was.from,since:fresh?clock:was.since}
    if(!grown&&!won)return
    mood=grown?'age':'won'
    moodEnds=clock+25000
    if(!shown&&clock-gone>25000&&random()<.6)due=Math.min(due,clock+between(2,7))
  }
  // Called as the match moves on. "busy" means the screen or the player's mind
  // is elsewhere. "hold" is a finger on the map, which only delays an arrival.
  function update({busy=false,hold=false,tally}={}){
    const time=now()
    clock+=Math.min(1000,Math.max(0,time-last))
    last=time
    if(!allowed()){if(shown)hide();return}
    if(tally)watch(tally)
    if(shown){
      const age=clock-shown.at
      let cover=busy
      if(!cover&&age>=shown.look){shown.look=age+500;cover=blocked(button)}
      if(cover)retract()
      else if(age>=stay+fade)hide()
      else if(age>=stay&&!shown.leaving){shown.leaving=true;button.classList.add('leaving')}
      return
    }
    if(clock<due)return
    if(busy||hold){due=clock+between(1.5,4);return}
    offer()
  }
  button.onclick=()=>{
    // A tap already on its way to the map when the button came up is not for it.
    if(!shown||shown.leaving||now()-shown.since<350)return
    const {id}=shown
    hide()
    send(id)
  }
  return {update,retract}
}

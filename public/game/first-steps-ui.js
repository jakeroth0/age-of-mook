// The tutorial's own layer above the battlefield: one sentence, one ring on
// the thing to touch, and a way out. The lesson itself is in first-steps.js.
import {$,I,dialog,showModal,sfx} from './common.js'
import {spriteSize} from './sprites.js'
import {createLesson,createTutor} from './first-steps.js'
import {markLesson} from './first-visit.js'

const words=text=>text.replace('{x}','<span class="lesson-x" role="img" aria-label="the cross">'+I('X')+'</span>')

function styles(){
  const old=document.getElementById('lesson-sheet')
  if(old)return Promise.resolve()
  const css=document.createElement('link')
  css.id='lesson-sheet';css.rel='stylesheet';css.href='/game/first-steps.css'
  const ready=new Promise(done=>{css.onload=css.onerror=done;setTimeout(done,4000)})
  document.head.append(css)
  return ready
}

// Called by the start menu. Hands back a world for launch() and the layer
// that battle() mounts on top of it.
export async function openLesson({faction,color,play,menu}){
  await styles()
  const {g,stage}=createLesson({faction,color})
  return {g,lesson:field=>firstSteps({...field,g,stage,play,menu})}
}

function firstSteps({g,stage,board,map,world,pan,zoom,state,interrupt,resume,signal,play,menu}){
  const tutor=createTutor(g,stage),cam=world.camera
  const calm=matchMedia('(prefers-reduced-motion: reduce)')
  board.classList.add('in-lesson')
  const layer=document.createElement('section')
  layer.className='lesson'
  layer.setAttribute('aria-label','Tutorial')
  layer.innerHTML='<div class="lesson-line" hidden><i></i><i></i></div><div class="lesson-ring" hidden></div>'+
    '<div class="lesson-hand" hidden>'+I('Pointer')+'</div>'+
    '<button type="button" class="lesson-way" aria-label="Show me where" hidden>'+I('Play')+'</button>'+
    '<div class="lesson-card"><div class="lesson-head"><span class="lesson-title">First steps</span>'+
    '<span class="lesson-dots" role="img">'+'<i></i>'.repeat(tutor.state.total)+'</span>'+
    '<button type="button" class="lesson-skip">Skip</button></div>'+
    '<p class="lesson-say" role="status"><span class="lesson-tick" aria-hidden="true">'+I('Check')+'</span><span></span></p>'+
    '<p class="lesson-more" hidden></p><button type="button" class="lesson-pass" hidden>Skip this step</button></div>'
  board.append(layer)
  const part=name=>layer.querySelector('.lesson-'+name)
  const card=part('card'),dots=part('dots'),say=part('say').lastElementChild,more=part('more'),pass=part('pass')
  const ring=part('ring'),hand=part('hand'),line=part('line'),way=part('way')

  // The lesson keeps its own time, so a menu or a phone call does not count
  // as being stuck.
  let clock=0,last,checked=-Infinity,measured=-Infinity
  let moved=0,zoomed=0,view=null,over=false,passing=false
  let shown='',phase='',cue=null,index=-1,help=0
  let glide=null,box=null,spot=null

  function measure(){
    const outer=board.getBoundingClientRect(),inner=map.getBoundingClientRect(),panel=card.getBoundingClientRect()
    const top=Math.max(0,panel.bottom-inner.top)+12
    // Room for a target between the card, the buttons at both sides and the
    // row above the command panel.
    const side=Math.min(64,inner.width*.2)
    box={dx:outer.left,dy:outer.top,fw:outer.width,fh:outer.height,x:inner.left-outer.left,y:inner.top-outer.top,w:inner.width,h:inner.height,
      left:side,right:inner.width-side,top,bottom:Math.max(top+60,inner.height-66)}
  }
  const visible=b=>b.getClientRects().length>0&&!b.closest('[hidden]')
  // Whatever lets go of a selection. A button that is always there beats the
  // one at the end of the command row.
  function release(){
    const all=[...board.querySelectorAll('button')].filter(b=>
      /^(deselect|let go)/i.test(b.getAttribute('aria-label')||b.title||'')&&visible(b))
    return all.find(b=>!b.closest('#orders'))||all[0]
  }
  // The panels are redrawn now and then. Look again when a button is gone, and
  // a few times a second in case a better one has come up.
  let sought='',button=null,until=0
  function find(at){
    const key=at.button||'release'
    if(key!==sought||clock>=until||!button?.isConnected||!visible(button)){
      const b=at.release?release():$(at.button)
      button=b&&visible(b)?b:null
      sought=key;until=clock+300
    }
    return button
  }
  // Where a target is right now, in pixels of this layer.
  function locate(at){
    const z=cam.zoom
    if(at.button||at.release){
      const b=find(at)
      if(!b)return null
      const r=b.getBoundingClientRect()
      return {x:r.left-box.dx+r.width/2,y:r.top-box.dy+r.height/2,w:r.width+8,h:r.height+8,button:true}
    }
    if(at.id){
      const e=g.ids[at.id]
      if(!e)return null
      const q=world.screen(e.x,e.y),{width,height}=spriteSize(e)
      return {x:q.x+box.x,y:q.y+box.y-height*z*.42,w:Math.max(56,width*z*1.15),h:Math.max(56,height*z*1.15),foe:!!at.camp}
    }
    if(at.tile){
      const q=world.screen(at.tile.x,at.tile.y)
      return {x:q.x+box.x,y:q.y+box.y,w:Math.max(66,84*z),h:Math.max(44,48*z)}
    }
    if(at.line){
      const a=world.screen(at.line.from.x,at.line.from.y),b=world.screen(at.line.to.x,at.line.to.y)
      return {x:(a.x+b.x)/2+box.x,y:(a.y+b.y)/2+box.y,w:Math.abs(a.x-b.x)+44,h:Math.abs(a.y-b.y)+44,
        from:{x:a.x+box.x,y:a.y+box.y},to:{x:b.x+box.x,y:b.y+box.y}}
    }
    return {x:box.x+(box.left+box.right)/2,y:box.y+(box.top+box.bottom)/2,w:0,h:0,swipe:true}
  }
  const fits=t=>t.x-t.w/2>=box.x+box.left-26&&t.x+t.w/2<=box.x+box.right+26&&
    t.y-t.h/2>=box.y+box.top-4&&t.y+t.h/2<=box.y+box.bottom+4
  const offscreen=t=>t.x<box.x+6||t.x>box.x+box.w-6||t.y<box.y+box.top-14||t.y>box.y+box.h-6

  function write(step){
    const done=step.phase==='done',text=done?step.praise:step.cue?.say||''
    const extra=done?'':step.help?step.cue?.help:step.cue?.more||''
    const key=[step.phase,step.index,text,extra,step.help].join('|')
    if(key===shown)return false
    shown=key
    say.innerHTML=words(text)
    more.innerHTML=words(extra||'')
    more.hidden=!extra
    pass.hidden=done||step.help<2
    card.classList.toggle('done',done)
    card.classList.toggle('help',!done&&step.help>0)
    for(const [i,dot] of [...dots.children].entries())
      dot.className=i<step.index||done&&i===step.index?'past':i===step.index?'now':''
    dots.setAttribute('aria-label','Step '+Math.min(step.index+1,step.total)+' of '+step.total)
    return true
  }
  // Bring the next target into the open middle of the field.
  function aim(){
    const at=cue?.at
    glide=null
    if(!at||!box)return
    if(at.button||at.release){
      const t=cue.show&&locate(cue.show)
      if(t&&!fits(t))glide=cue.show
      // The command row and the building list scroll.
      const b=find(at),row=b?.closest('#orders')
      if(row){
        const r=b.getBoundingClientRect(),o=row.getBoundingClientRect()
        if(r.left<o.left-2||r.right>o.right+2||r.top<o.top-2||r.bottom>o.bottom+2)
          b.scrollIntoView({block:'nearest',inline:'center',behavior:calm.matches?'instant':'smooth'})
      }
      return
    }
    if(at.swipe)return
    const t=locate(at)
    if(t&&(!fits(t)||cam.zoom<.55||cam.zoom>1.35))glide=at
  }
  function travel(dt){
    const target=locate(glide)
    if(!target||target.button){glide=null;return}
    const k=calm.matches?1:1-Math.exp(-dt/110)
    const x=target.x-box.x-(box.left+box.right)/2,y=target.y-box.y-(box.top+box.bottom)/2
    const near=cam.zoom<.55?.7:cam.zoom>1.35?1.1:cam.zoom
    if(near!==cam.zoom)zoom((near/cam.zoom)**k)
    const x0=cam.x,y0=cam.y
    pan(x*k,y*k)
    // Close enough, or up against the edge of the map.
    if(Math.hypot(x,y)<4||Math.hypot(cam.x-x0,cam.y-y0)<.0005)glide=null
  }
  const put=(node,x,y)=>{node.style.transform='translate('+x.toFixed(1)+'px,'+y.toFixed(1)+'px)'}
  function draw(dt){
    if(glide&&box)travel(dt)
    const at=phase==='do'?cue?.at:null,target=at&&box?locate(at):null
    const lost=target&&!target.button&&!target.swipe&&!glide&&offscreen(target)
    way.hidden=!lost
    if(lost){
      const cx=box.x+(box.left+box.right)/2,cy=box.y+(box.top+box.bottom)/2
      const angle=Math.atan2(target.y-cy,target.x-cx)
      const rx=(box.right-box.left)/2-10,ry=(box.bottom-box.top)/2-10
      const f=Math.min(rx/Math.max(.001,Math.abs(Math.cos(angle))),ry/Math.max(.001,Math.abs(Math.sin(angle))))
      put(way,cx+f*Math.cos(angle),cy+f*Math.sin(angle))
      way.firstElementChild.style.transform='rotate('+angle+'rad)'
    }
    const gone=!target||lost
    ring.hidden=gone||!!target.swipe||!!target.from
    line.hidden=gone||!target.from
    hand.hidden=gone
    if(gone){spot=null;return}
    // Within a step the ring flies from one target to the next, which leads
    // the eye along.
    const k=!spot||calm.matches?1:1-Math.exp(-dt/65)
    if(!spot)spot={...target}
    for(const n of ['x','y','w','h'])spot[n]+=(target[n]-spot[n])*k
    const t=calm.matches?.5:clock/1000
    if(!ring.hidden){
      // A button at the very edge of the screen keeps its whole outline.
      const edge=target.button?5:-999,l=Math.max(edge,spot.x-spot.w/2),t0=Math.max(edge,spot.y-spot.h/2)
      const r=Math.min(box.fw-edge,spot.x+spot.w/2),u=Math.min(box.fh-edge,spot.y+spot.h/2)
      ring.style.width=(r-l).toFixed(1)+'px';ring.style.height=(u-t0).toFixed(1)+'px'
      put(ring,l,t0)
      ring.classList.toggle('box',!!target.button)
      ring.classList.toggle('foe',!!target.foe)
      ring.classList.toggle('big',help>0)
    }
    let x=spot.x+Math.min(spot.w*.2,26),y=spot.y+Math.min(spot.h*.24,30)
    // Beside the label of a button rather than on top of it.
    if(target.button)x=spot.x+spot.w/2-13
    hand.classList.toggle('slide',!!target.swipe||!!target.from)
    if(target.swipe){x=target.x+Math.cos(t*2.4)*Math.min(78,box.w*.2);y=target.y+Math.sin(t*2.4)*10}
    if(target.from){
      const {from,to}=target,p=Math.min(1,(t%1.9)/1.15),ease=p*p*(3-2*p)
      x=from.x+(to.x-from.x)*ease;y=from.y+(to.y-from.y)*ease
      line.style.width=Math.hypot(to.x-from.x,to.y-from.y).toFixed(1)+'px'
      line.style.transform='translate('+from.x.toFixed(1)+'px,'+(from.y-2).toFixed(1)+'px) rotate('+Math.atan2(to.y-from.y,to.x-from.x)+'rad)'
    }
    put(hand,Math.min(x,box.fw-32),Math.min(y,box.fh-42))
  }

  function frame(now){
    if(over)return
    const {mode,catalog,build,anchored,selected,touching,busy}=state()
    const dt=last===undefined?0:Math.min(250,Math.max(0,now-last))
    last=now
    layer.hidden=busy
    if(busy){view=null;return}
    clock+=dt
    if(view&&touching){
      moved+=Math.hypot(cam.x-view.x,cam.y-view.y)
      zoomed+=Math.abs(Math.log(cam.zoom/view.zoom))
      glide=null
    }
    if(clock-checked>=90){
      checked=clock
      const step=tutor.update({now:clock,selected,mode,catalog,build,anchored,moved,zoomed})
      if(step.phase==='over')return finish()
      if(step.phase==='done'&&phase==='do'&&!passing)sfx('ready')
      const changed=step.cue?.id!==cue?.id||step.phase!==phase||step.index!==index
      ;({phase,cue,index,help}=step)
      if(write(step)||clock-measured>=400){measured=clock;measure()}
      if(changed){passing=false;aim()}
    }
    draw(dt)
    view={x:cam.x,y:cam.y,zoom:cam.zoom}
  }
  const choice=(id,css,icon,label)=>'<button id="lesson-'+id+'" class="action '+css+'">'+I(icon)+label+'</button>'
  function ask(html,close,locked){
    interrupt()
    showModal('<section class="lesson-end">'+html+'</section>',close,locked)
    dialog.querySelector('#lesson-play').onclick=play
    dialog.querySelector('#lesson-menu').onclick=menu
  }
  function finish(){
    over=true
    markLesson('done')
    layer.remove()
    const row=(icon,title,text)=>'<li><span>'+I(icon)+'</span><span><b>'+title+'</b>'+text+'</span></li>'
    ask('<h2>You are ready</h2><p>A real match in three lines.</p><ul>'+
      row('Pickaxe','Gather','Food and gold pay for everything.')+
      row('Castle','Advance','Each age brings stronger troops and buildings.')+
      row('Trophy','Win','Destroy every rival Town Center and landmark.')+'</ul>'+
      '<div class="choices">'+choice('play','gold','Swords','Play an easy match')+choice('menu','outline','House','Main menu')+'</div>'+
      '<small>Find this again under Learn.</small>',()=>{},true)
    sfx('won')
  }
  part('skip').onclick=()=>{
    if(over)return
    ask('<h2>Leave the tutorial?</h2><p>It stays in the menu under Learn.</p><div class="choices">'+
      choice('back','gold','Play','Keep learning')+choice('play','outline','Swords','Play an easy match')+
      choice('menu','outline','House','Main menu')+'</div>',resume)
    dialog.querySelector('#lesson-back').onclick=resume
  }
  pass.onclick=()=>{passing=true;tutor.skip(clock)}
  way.onclick=()=>{glide=cue?.at||null}
  addEventListener('resize',()=>{measured=-Infinity},{signal})
  // Leaving through any other door counts as skipping it.
  signal.addEventListener('abort',()=>{if(!over)markLesson('skipped')},{once:true})
  return {frame}
}

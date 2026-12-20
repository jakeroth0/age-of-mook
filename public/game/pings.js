// Map markers are transient UI, never unit orders, visibility or replay data.
export const signals = {
  attention:['Look here','MapPin','#ffdc79'],
  attack:['Attack','Swords','#ff8b79'],
  defend:['Defend','Shield','#75ceff'],
  gather:['Gather here','Users','#84f7bb']
}
export function direction(dx,dy) {
  if(Math.hypot(dx,dy)<20)return 'attention'
  if(Math.abs(dx)>Math.abs(dy))return dx>0?'attack':'defend'
  return dy>0?'gather':'attention'
}
export const onMap=({x,y})=>x>=0&&x<80&&y>=0&&y<80&&Number.isFinite(x)&&Number.isFinite(y)
export const miniPercent=({x,y})=>({left:(80+x-y)*100/160+'%',top:(x+y)*100/160+'%'})

export function mapSignals({map,mini,world,center,root,on,send,icon,esc,alert,privateOnly,reset,close}) {
  let armed,drag,last
  const active=[], field=map.parentElement
  const dots=document.createElement('div')
  dots.className='radio-dots'
  mini.parentElement.append(dots)
  const panel=root.querySelector('.radio-signals')
  const tools=root.querySelector('.radio-tools')
  const armButton=root.querySelector('#ping')
  const wheel=document.createElement('div')
  wheel.className='radio-wheel';wheel.hidden=true
  const choices=Object.entries(signals).map(([id,[label,symbol,color]])=>
    '<button type="button" data-mark="'+id+'" style="--ink:'+color+'">'+icon(symbol)+label+'</button>').join('')
  wheel.innerHTML=choices
  document.body.append(wheel)
  const solo=privateOnly()
  panel.innerHTML='<div class="radio-types">'+choices+'</div>'+
    '<label><input id="private-mark" type="checkbox" '+(solo?'checked disabled':'')+'>Only me</label>'+
    '<button id="jump-mark" disabled>Last ping</button>'+
    '<p>Click the map or minimap. Hold Alt and drag for quick pings. Add Shift for a private mark.</p>'
  const personal=panel.querySelector('#private-mark')
  const jumpButton=panel.querySelector('#jump-mark')
  const hint=document.createElement('button')
  hint.id='ping-cancel';hint.hidden=true
  tools.append(hint)
  function cancel() {
    armed=null;drag=null;panel.hidden=wheel.hidden=hint.hidden=true
    field.classList.remove('ping-aim');mini.classList.remove('ping-aim')
    armButton.setAttribute('aria-expanded','false')
  }
  const scope=only=>solo||only?'self':'team'
  function arm(only=false,type='attention'){
    close();reset()
    armed={type,scope:scope(only)}
    hint.innerHTML=icon(signals[type][1])+signals[type][0]+' · '+(armed.scope==='self'?'Only me':'Team')+icon('X')
    hint.hidden=false;field.classList.add('ping-aim');mini.classList.add('ping-aim')
  }
  function jump(mark=last){
    if(!mark)return alert('Place a ping first.')
    close();reset();center(mark.x,mark.y)
  }
  jumpButton.onclick=()=>jump()
  hint.onclick=cancel
  armButton.onclick=()=>{
    const show=panel.hidden&&!armed
    close()
    if(show){panel.hidden=false;armButton.setAttribute('aria-expanded','true')}
  }
  for(const btn of panel.querySelectorAll('[data-mark]'))btn.onclick=()=>arm(personal.checked,btn.dataset.mark)
  function paint(mark,now=performance.now()) {
    if(!onMap(mark)||!Object.hasOwn(signals,mark.type))return
    last=mark;jumpButton.disabled=false
    const [label,symbol,color]=signals[mark.type]
    const pin=document.createElement('div'),dot=document.createElement('i')
    dot.className='radio-dot';pin.className='radio-pin'
    for(const node of [dot,pin])node.style.setProperty('--ink',color)
    pin.innerHTML='<span>'+icon(symbol)+esc(label)+'<b>'+esc(mark.scope==='self'?'Only me':mark.name)+'</b></span>'
    Object.assign(dot.style,miniPercent(mark))
    field.append(pin);dots.append(dot)
    active.push({pin,dot,mark,until:now+8500})
    if(active.length>12)remove(0)
    draw(now)
  }
  function remove(i){const [{pin,dot}]=active.splice(i,1);pin.remove();dot.remove()}
  function draw(now) {
    for(let i=active.length-1;i>=0;i--){
      const {pin,dot,mark,until}=active[i]
      if(now>=until){remove(i);continue}
      const pt=world.screen(mark.x,mark.y)
      pin.style.transform='translate3d('+Math.round(pt.x)+'px,'+Math.round(pt.y)+'px,0)'
      pin.classList.toggle('low',pt.y<65)
      pin.style.opacity=dot.style.opacity=Math.min(1,(until-now)/800)
    }
  }
  function wheelSelect(type) {
    for(const btn of wheel.children)btn.classList.toggle('chosen',btn.dataset.mark===type)
  }
  for(const node of [map,mini]){
    on(node,'pointerdown',e=>{
      if(e.button===2&&(armed||drag||!panel.hidden)){e.preventDefault();e.stopImmediatePropagation();cancel();return}
      if(e.button!==0||(!armed&&!e.altKey))return
      e.preventDefault();e.stopImmediatePropagation()
      const rect=node.getBoundingClientRect()
      const pt=(node===map?world.point:world.miniPoint)(e.clientX-rect.left,e.clientY-rect.top)
      const mode=armed||{scope:scope(e.shiftKey),type:'attention'}
      const quick=!armed
      close();reset()
      if(!onMap(pt)){alert('Choose a location inside the map.');return}
      drag={...mode,pt,quick,id:e.pointerId,x:e.clientX,y:e.clientY}
      node.setPointerCapture(e.pointerId)
      if(quick){
        wheel.style.left=Math.max(120,Math.min(innerWidth-120,e.clientX))+'px'
        wheel.style.top=Math.max(82,Math.min(innerHeight-82,e.clientY))+'px'
        wheelSelect(drag.type);wheel.hidden=false
      }
    },true)
    on(node,'pointermove',e=>{
      if(drag?.id!==e.pointerId)return
      e.stopImmediatePropagation()
      if(drag.quick){drag.type=direction(e.clientX-drag.x,e.clientY-drag.y);wheelSelect(drag.type)}
    },true)
    on(node,'pointerup',e=>{
      if(drag?.id!==e.pointerId)return
      e.preventDefault();e.stopImmediatePropagation()
      const {pt,type,scope}=drag
      cancel()
      send({kind:'ping',scope,type,x:pt.x,y:pt.y})
    },true)
    for(const event of ['pointercancel','lostpointercapture'])on(node,event,e=>{if(drag?.id===e.pointerId)cancel()})
  }
  on(window,'blur',cancel)
  return {draw,arm,jump,paint,cancel,busy:()=>!!armed||!!drag||!panel.hidden,
    dispose(){cancel();wheel.remove();dots.remove();while(active.length)remove(0)}}
}

// Quick army selection. The phone panel, the desktop strip and the hotkeys
// share these choices, their live counts and the same active state.
import {armyRoles,musterArmy} from './army-groups.js'

const choices=[{id:'all',name:'All',noun:'military units',action:'army'},...armyRoles]
const empty={
  all:'Build a barracks, archery range or stable to train troops.',
  ranged:'No ranged units yet. Train them at an archery range.',
  spears:'No spearmen yet. Train them at a barracks.',
  cavalry:'No cavalry yet. Train riders at a stable.',
  siege:'No siege units yet. Train them at a workshop.'
}
const same=(list,ids)=>list.length>0&&list.length===ids.size&&list.every(e=>ids.has(e.id))

export function armyPanel({g,pid,board,at,select,notice,binding,esc,miniature,I}){
  let roll,tick=-1,entities,count=-1
  // Recount once per simulation step, or when a unit joins or leaves.
  function muster(){
    if(tick!==g.tick||entities!==g.entities||count!==g.entities.length){
      tick=g.tick;entities=g.entities;count=g.entities.length
      roll=musterArmy(entities,pid)
    }
    return roll
  }
  function pick(id,add=false){
    if(!Object.hasOwn(empty,id))return
    const list=muster()[id]
    if(!list.length){notice(empty[id]);return}
    const selected=at()
    if(add){
      select([...new Set([...selected.filter(e=>e.p===pid),...list])])
      return
    }
    // The first press leaves the camera where the player is looking, so the
    // next tap can be the target. Repeat it to go and see those units.
    select(list,false,same(list,new Set(selected.map(e=>e.id))))
  }
  const chip=({id,type})=>type?miniature(type):I('Swords')
  // Large cards for a thumb. The command row draws its own unit portraits.
  const cards=()=>choices.map(c=>'<button type="button" class="cmd army-card" data-army="'+c.id+'">'+chip(c)+
    '<span>'+c.name+'</span><b></b></button>').join('')
  // Icons with a count beside the building categories on larger screens.
  const strip=()=>'<div class="army-switch" role="group" aria-label="Army">'+choices.map(c=>{
    const key=binding(c.action)
    const tip='Select all '+c.noun+(key==='Unbound'?'':' ('+key+')')+' · Click again to center · Shift-click to add'
    return '<button type="button" data-army="'+c.id+'" data-tip="'+esc(tip)+'">'+(c.type?chip(c):'<span>Army</span>')+'<b></b></button>'
  }).join('')+'</div>'
  // Called from the per-tick refresh. Touch the page only for a new number
  // or a different selection, and never measure it.
  function update(){
    const buttons=board.querySelectorAll('[data-army]')
    if(!buttons.length)return
    const list=muster(),ids=new Set(at().map(e=>e.id))
    const active=Object.fromEntries(choices.map(c=>[c.id,same(list[c.id],ids)]))
    for(const b of buttons){
      const id=b.dataset.army,n=String(list[id].length),pressed=String(active[id])
      if(b.dataset.count!==n){
        b.dataset.count=n
        b.classList.toggle('empty',n==='0')
        b.querySelector('b').textContent=n
        b.setAttribute('aria-label','Select all '+choices.find(c=>c.id===id).noun+' · '+n)
      }
      if(b.getAttribute('aria-pressed')!==pressed)b.setAttribute('aria-pressed',pressed)
    }
  }
  return {muster,pick,cards,strip,update}
}

import {test} from 'node:test'
import assert from 'node:assert/strict'
import {selectionInfo} from '../public/game/selection-info.js'
import {TYPES} from '../public/game/sim.js'

const unit=(id,type,extra={})=>({
  id,p:0,age:1,faction:'josh',type:TYPES[type].base||type,
  variant:TYPES[type].base?type:undefined,...extra
})
function panel(){
  let click,list=[]
  const info=selectionInfo({
    pid:0,label:e=>TYPES[e.variant||e.type].name,miniature:t=>'<canvas data-sprite="'+t+'"></canvas>',esc:String,
    listen:(_,event,fn)=>{if(event==='click')click=fn},at:()=>list,select:next=>{list=next}
  })
  return {
    render(...items){list=items;return info(list)},
    choose(kind,shiftKey=false){
      click({target:{closest:()=>({dataset:{kind}})},shiftKey})
      return list.map(e=>e.id)
    }
  }
}

test('selection portraits separate specialists, isolate one type and exclude with Shift',()=>{
  const card=panel(),list=[unit(8,'spear'),unit(4,'guard'),unit(3,'spear'),unit(2,'archer')]
  const html=card.render(...list)
  assert.match(html,/2 × Spearman/)
  assert.match(html,/data-member="4" data-kind="guard"/)
  assert.equal(html.match(/<button /g).length,3)
  assert.deepEqual(card.choose('spear'),[8,3])
  card.render(...list)
  assert.deepEqual(card.choose('spear',true),[4,2])
})

test('unit attributes include veteran research, clan stats, specialist armor and tuning',()=>{
  const card=panel(),bonuses={armor:1,plates:2,spear:2}
  const guard=card.render(unit(1,'guard',{bonuses,tuning:{'spear.speed':150}}))
  assert.match(guard,/15 damage/)
  assert.match(guard,/4 melee \/ 5 ranged/)
  assert.match(guard,/3.45 tiles per second/)
  assert.match(card.render(unit(2,'archer')),/6.6 tiles/)
  assert.doesNotMatch(card.render(unit(3,'worker',{bonuses})),/Armor ·/)
  assert.doesNotMatch(card.render(unit(4,'trader')),/attack ·/)
  const keep=card.render(unit(5,'keep',{garrison:[1,3]}))
  assert.match(keep,/22 damage/)
  assert.match(keep,/id="site-jobs"/)
})

test('other players and neutral resources omit private stats and production controls',()=>{
  const card=panel(),enemy=unit(8,'keep',{p:1,garrison:[1,2,3]})
  assert.equal(card.render(),'')
  for(const e of [enemy,unit(1,'guard',{p:1}),unit(2,'gold',{p:-1})]){
    assert.doesNotMatch(card.render(e),/selection-stats|site-jobs|data-kind/)
  }
  assert.deepEqual(card.choose('gold',true),[2])
})

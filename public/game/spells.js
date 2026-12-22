// Husky's hand belongs to a seat. Keep every part of it in the simulation
// snapshot, including an independent shuffle stream (never consume map RNG).
import {CARDS} from './cards.js'

export function newBook() {
  return {hand:[0,1,2],draw:[3,4,5],discard:[],seed:1,mana:5,regen:0,lock:0,cycle:0}
}

export function tickBook(p) {
  const b=p.book
  if(b.cycle)b.cycle--
  if(b.lock)b.lock--
  if(b.mana>=4+p.age)b.regen=0
  else if(++b.regen===100){ b.mana++; b.regen=0 }
}

// Shuffle only the previous discards, so cycling always produces a new card.
// Match the native Fisher-Yates sequence with unsigned 32-bit arithmetic.
function replace(b,slot) {
  if(!b.draw.length){
    b.draw=b.discard
    b.discard=[]
    for(let i=b.draw.length-1;i>0;i--){
      b.seed=(Math.imul(b.seed,1664525)+1013904223)>>>0
      const j=(b.seed>>>16)%(i+1)
      ;[b.draw[i],b.draw[j]]=[b.draw[j],b.draw[i]]
    }
  }
  b.discard.push(b.hand[slot])
  b.hand[slot]=b.draw.shift()
}

function validate(p,{slot,card}) {
  if(p.faction!=='husky'||!p.book)return 'Only Husky has a spellbook'
  if(!Number.isInteger(slot)||slot<0||slot>=3||p.book.hand[slot]!==card)return 'Card no longer in hand'
}
export function cycleCard(p,c) {
  const err=validate(p,c)
  if(err)return err
  if(p.book.cycle)return 'Cycle is recharging'
  replace(p.book,c.slot)
  p.book.cycle=200
}
export function spendMana(p,cost) {
  const b=p.book
  if(b.lock)return 'Spellbook is recharging'
  if(b.mana<cost)return 'Need '+cost+' mana'
  b.mana-=cost
  b.lock=40
}

function visible(g,p,x,y) {
  return Number.isFinite(x)&&Number.isFinite(y)&&x>=0&&x<80&&y>=0&&y<80&&
    g.masks[p.id][Math.floor(y)*80+Math.floor(x)]===2
}

// This is also the HUD preview. Check each entity's visibility separately:
// a visible center does not grant vision beyond the fog boundary.
export function spellTargets(g,p,card,x,y) {
  const spec=CARDS[card]
  if(!spec||!visible(g,p,x,y))return []
  const friendly=card===1||card===3||card===5
  const distance=e=>(e.x-x)**2+(e.y-y)**2
  return g.entities.filter(e=>{
    if(e.p<0||e.hp<=0||e.sheltered||e.plan||distance(e)>spec.radius**2||
       (g.players[e.p].team===p.team)!==friendly||!visible(g,p,e.x,e.y))return false
    if(card===4)return e.type==='siege'||e.type==='tower'||e.type==='castle'
    // Every player-owned structure has a construction progress field.
    return e.progress===undefined&&(card!==1||e.hp<e.maxHp)
  }).sort((a,b)=>distance(a)-distance(b)||a.id-b.id).slice(0,spec.limit)
}

export function castSpell(g,p,c,damage) {
  const err=validate(p,c)
  if(err)return err
  if(!visible(g,p,c.x,c.y))return 'Scout this area first'
  const targets=spellTargets(g,p,c.card,c.x,c.y)
  if(!targets.length)return 'No valid targets in range'
  const {cost,duration,value,radius}=CARDS[c.card]
  const unpaid=spendMana(p,cost)
  if(unpaid)return unpaid
  replace(p.book,c.slot)
  // AI makes decisions before movement within the current tick.
  const expires=g.tick+duration-(p.bot?1:0)
  for(const e of targets){
    switch(c.card){
      case 0: case 4: damage(g,p,e,value); break
      case 1: e.hp=Math.min(e.maxHp,e.hp+value); e.healedTick=g.tick; break
      case 2: e.stun=Math.max(e.stun,duration); break
      case 3: e.trailUntil=expires; break
      case 5: e.shield=value; e.shieldUntil=expires; break
    }
  }
  g.fx.push({type:'spell',p:p.id,x:c.x,y:c.y,tx:c.x,ty:c.y,card:c.card,tick:g.tick,duration:14,radius})
}

// Only cast in a real skirmish. Save Flash for massed enemies and aim
// support at the front line, never at an unscouted position.
export function botSpell(g,p,troops,known) {
  const b=p.book
  if(b.lock||b.mana<2)return
  for(const friend of troops){
    const foe=known.find(e=>(e.x-friend.x)**2+(e.y-friend.y)**2<=49)
    if(!foe)continue
    if(!p.cooldown&&b.mana>=5&&spellTargets(g,p,0,foe.x,foe.y).length>=4)
      return {kind:'power',x:foe.x,y:foe.y}
    for(const [slot,card] of b.hand.entries()){
      if(b.mana<CARDS[card].cost)continue
      const {x,y}=card===1||card===3||card===5?friend:foe
      const minimum=card===1||card===4?1:2
      if(spellTargets(g,p,card,x,y).length>=minimum)return {kind:'spell',slot,card,x,y}
    }
    break
  }
}

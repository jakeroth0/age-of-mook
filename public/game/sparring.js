import {clans,dialog,esc,factions,hideModal,I,showModal} from './common.js'
import {resolveColors} from './colors.js'
import {unitName} from './lineups.js'
import {drawSprite,spriteSize} from './sprites.js'
import {compareDuel} from './duel.js'

const units={scout:'Scout',spear:'Spearman',archer:'Archer',rider:'Rider',siege:'Siege'}
const rivals={scout:'scout',spear:'rider',archer:'spear',rider:'archer',siege:'rider'}
const sides=['left','right']
const sideName={left:'Left',right:'Right'}

function picker(side){
  const select=(field,choices)=>'<label><span>'+(field==='type'?'Unit':field)+'</span><select id="spar-'+side+'-'+field+'" aria-label="'+sideName[side]+' '+(field==='type'?'unit':field)+'">'+
    choices.map(([key,label])=>'<option value="'+key+'">'+esc(label)+'</option>').join('')+
    '</select>'+I('ChevronDown')+'</label>'
  return '<section class="spar-pick spar-'+side+'" aria-label="'+sideName[side]+' fighter">'+
    '<div class="spar-portrait"><canvas width="312" height="212" aria-hidden="true"></canvas><strong></strong></div>'+
    select('clan',factions.map(f=>[f,clans[f].name]))+select('type',Object.entries(units))+'</section>'
}

function pose(canvas,side,unit,age,color){
  const ctx=canvas.getContext('2d')
  const e={...unit,id:1,age,p:side==='left'?0:1,flip:side==='right',hit:-100,progress:1}
  const {width,height,radius}=spriteSize(e)
  const scale=Math.min(canvas.width/(width+12),canvas.height/(height+radius*.55+8))
  ctx.clearRect(0,0,canvas.width,canvas.height)
  ctx.save()
  ctx.translate(canvas.width/2,canvas.height/2+scale*(height-radius*.45)/2)
  ctx.scale(scale,scale)
  drawSprite(ctx,e,color,0,false,10)
  ctx.restore()
}

function report(title,r,names){
  const win=r.winner
  const result=win==='draw'?'Draw':esc(names[win])+' wins'
  const rows=sides.map(side=>{
    const max=r[side+'Max'],hp=Math.max(0,r[side+'Hp'])
    const percent=max>0?Math.min(100,100*hp/max):0
    return '<div class="spar-vitals spar-'+side+'"><span>'+esc(names[side])+'</span><strong>'+hp+' / '+max+' HP</strong>'+
      '<div aria-hidden="true"><i style="width:'+percent+'%"></i></div></div>'
  }).join('')
  return '<section class="spar-card spar-'+win+'"><div class="spar-caption"><small>'+title+'</small>'+
    '<span>'+I('Timer')+Number(r.seconds).toFixed(1)+'s</span></div>'+
    '<h3>'+(win==='draw'?I('Shield'):I('Crown'))+result+'</h3>'+rows+'</section>'
}

export function openSparring(values,onReturn=hideModal,initialType='spear',faction='husky'){
  const type=Object.hasOwn(units,initialType)?initialType:'spear'
  const clan=factions.includes(faction)?faction:'husky'
  let left={type,faction:clan}
  let right={type:rivals[type],faction:clan==='burd'?'husky':'burd'}
  // Start in the final age so clan evolutions are visible immediately.
  let age=4
  showModal('<section class="sparring" aria-labelledby="spar-title"><header><small>Dev Mode</small><h2 id="spar-title">Head-to-head</h2></header>'+
    '<div class="spar-ages" role="group" aria-label="Battle age">'+['I','II','III','IV'].map((label,i)=>
      '<button data-spar-age="'+(i+1)+'">Age '+label+'</button>').join('')+'</div>'+
    '<div class="spar-match">'+picker('left')+'<div class="spar-versus" aria-hidden="true">'+I('Swords')+'</div>'+picker('right')+'</div>'+
    '<div class="spar-rules"><p>1v1 from 8 tiles apart with full vision. No powers, age choices or research.</p>'+
    '<p>Both attack at once. The left side acts first on ties. The trial ends at 120 seconds.</p></div>'+
    '<div id="spar-results" role="status" aria-live="polite" aria-atomic="true"></div>'+
    '<footer><button class="action outline" id="spar-swap">'+I('RotateCcw')+'Swap sides</button>'+
    '<button class="action gold" id="spar-return">'+I('ChevronLeft')+'Back to editor</button></footer></section>',onReturn)
  const panel=dialog.querySelector('.sparring')
  panel.onkeydown=e=>e.stopPropagation()
  const ages=panel.querySelectorAll('[data-spar-age]')
  const el=id=>panel.querySelector('#spar-'+id)
  function update(){
    const siege=left.type==='siege'||right.type==='siege'
    if(siege&&age===1)age=2
    for(const button of ages){
      const n=Number(button.dataset.sparAge)
      button.setAttribute('aria-pressed',String(age===n))
      button.disabled=n===1&&siege
      button.title=button.disabled?'Siege units require Age II or later':''
    }
    const names={}
    const [a,b]=resolveColors([left,right])
    const colors={left:a,right:b}
    for(const side of sides)panel.style.setProperty('--'+side,colors[side])
    for(const side of sides){
      const unit=side==='left'?left:right
      const pick=panel.querySelector('.spar-pick.spar-'+side)
      el(side+'-clan').value=unit.faction
      el(side+'-type').value=unit.type
      names[side]=unitName(unit.faction,unit.type,age)
      pick.querySelector('strong').textContent=names[side]
      pose(pick.querySelector('canvas'),side,unit,age,colors[side])
    }
    if(names.left===names.right){
      for(const side of sides)names[side]=sideName[side]+' '+names[side]
    }
    const {stock,tuned}=compareDuel({left,right,age,values})
    el('results').innerHTML=report('Original',stock,names)+report('Your settings',tuned,names)
  }
  for(const side of sides){
    for(const field of ['type','clan']){
      el(side+'-'+field).onchange=()=>{
        const unit=side==='left'?left:right
        unit[field==='clan'?'faction':field]=el(side+'-'+field).value
        update()
      }
    }
  }
  for(const button of ages)button.onclick=()=>{age=Number(button.dataset.sparAge);update()}
  el('swap').onclick=()=>{[left,right]=[right,left];update()}
  el('return').onclick=onReturn
  update()
  panel.querySelector('[aria-pressed="true"]').focus({preventScroll:true})
}

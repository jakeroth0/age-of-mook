import {$,I,clans,levels,showModal,hideModal,sfx} from './common.js'
import {commonDifficulty} from './single-player.js'

const style=`
.solo-options{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;gap:8px 15px;margin-top:12px}
.solo-options #sandbox-launch:empty{display:none}
#edit-ai{min-height:38px;padding:7px 14px;font-size:.94rem;gap:8px;background:#0a1826d9}
#edit-ai:hover{background:#243542}
#edit-ai span{font:600 .86rem 'DM Sans',sans-serif;color:#cfdfec;border-left:1px solid #bc9b5f66;padding-left:10px}
#edit-ai svg{width:16px;height:16px}
.ai-sheet h2{margin-bottom:8px}
.ai-sheet p{text-align:center;margin:0 auto 20px;font-size:.95rem}
.ai-grid{display:grid;grid-template-columns:1.1fr 1.3fr 1fr;gap:12px;align-items:center}
.ai-grid small{color:#acbecc}
.ai-grid strong{font-size:1rem;line-height:1.2}
.ai-grid strong span{display:block;color:#ccd8e0;font-size:.86rem;font-weight:500;margin-top:2px}
.ai-grid strong.ally,.ai-grid strong.ally span{color:#91dfcb}
.ai-grid select{min-width:0;width:100%;padding:9px 7px;background:#132536;color:var(--ivory);font-weight:600;border-radius:3px;border:1px solid #b9975759}
.ai-grid select:hover{border-color:var(--gold)}
.ai-sheet .row{margin-top:22px}
@media(max-width:530px){
  .ai-grid{gap:7px;grid-template-columns:1fr 1.5fr 1fr}
  .ai-grid small{font-size:.66rem;letter-spacing:.04em}
  .ai-grid select{font-size:.84rem;padding:9px 1px}
  .ai-grid strong span{font-size:.75rem}
  #edit-ai{flex-wrap:wrap}
}`

export const soloOptions='<style>'+style+'</style><div class="solo-options">'+
  '<button id="edit-ai" type="button" class="action outline" aria-haspopup="dialog"></button>'+
  '<div id="sandbox-launch"></div></div>'

export function bindComputers(rows,team,apply){
  const button=$('#edit-ai'),preset=$('#difficulty')
  const common=commonDifficulty(rows)
  preset.innerHTML=(common==='mixed'?'<option value="mixed" disabled>Mixed</option>':'')+options(levels,common)
  preset.value=common
  const summary=Object.entries(levels).map(([value,label])=>{
    const count=rows.filter(row=>row.difficulty===value).length
    return count?count+' '+label:''
  }).filter(Boolean).join(' · ')
  button.innerHTML=I('SlidersHorizontal')+'Edit AI players <span>'+summary+'</span>'
  button.onclick=()=>editComputers(rows,team,apply)
}

function options(values,current){
  return Object.entries(values).map(([key,label])=>
    '<option value="'+key+'"'+(key===current?' selected':'')+'>'+label+'</option>').join('')
}

function editComputers(rows,team,apply){
  const close=()=>{hideModal();$('#edit-ai').focus({preventScroll:true})}
  const names={'':'Random clan',...Object.fromEntries(Object.entries(clans).map(([id,c])=>[id,c.name]))}
  const fields=rows.map(({faction,difficulty,team:side},index)=>{
    const id=index+1,ally=team===side&&!!side
    const role=side?(ally?'Ally':'Rival')+' · Team '+side:'Rival'
    return '<strong class="'+(ally?'ally':'')+'">AI '+id+'<span>'+role+'</span></strong>'+
      '<select id="ai-clan-'+id+'" aria-label="AI '+id+' clan">'+options(names,faction)+'</select>'+
      '<select id="ai-difficulty-'+id+'" aria-label="AI '+id+' difficulty">'+options(levels,difficulty)+'</select>'
  }).join('')
  showModal('<section class="ai-sheet"><h2>AI players</h2>'+
    '<p>Choose a clan and difficulty for each player. The main difficulty setting changes all AI players at once.</p>'+
    '<div class="ai-grid"><small>Player</small><small>Clan</small><small>Difficulty</small>'+fields+'</div>'+
    '<div class="row"><button class="action outline" id="ai-cancel">Cancel</button>'+
    '<button class="action gold" id="ai-apply">'+I('Check')+'Apply</button></div></section>',close)
  $('#ai-cancel').onclick=close
  $('#ai-apply').onclick=()=>{
    apply(rows.map((_,i)=>({faction:$('#ai-clan-'+(i+1)).value,difficulty:$('#ai-difficulty-'+(i+1)).value})))
    sfx('select');close()
  }
  $('#ai-clan-1').focus({preventScroll:true})
}

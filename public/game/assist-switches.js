// Two helpers a player can switch on for their own screen: the assistant's
// suggestions and Auto-help. They are remembered on this device. Neither is a
// room setting, and nobody else can tell that they are on.
import {$,I,read,save,notice} from './common.js'
import {touchLayout} from './touch-hud.js'

const helpers={
  coach:{key:'coach',icon:'Lightbulb',name:'Assistant',
    text:'Suggests one good next move at a time and carries it out when you choose it.',
    on:'Assistant on · It speaks up when there is a smart next move.',off:'Assistant off'},
  help:{key:'autoHelp',icon:'Bot',name:'Auto-help',
    text:'Keeps villagers training and working and builds houses in time. Your own orders always come first.',
    on:'Auto-help on · Villagers, houses and idle hands are taken care of.',off:'Auto-help off · You run the whole town.'}
}
export const helperText=kind=>helpers[kind].text
// On by default on a phone, where every tap counts. Off with a keyboard.
export const usual=()=>touchLayout()
export const helping=kind=>read(helpers[kind].key,usual()?'on':'off')==='on'

const watchers=new Set()
// A match follows changes from its own menu and from Settings alike.
export function onHelper(change){
  watchers.add(change)
  return ()=>watchers.delete(change)
}
// With room for it, the button also says whether it is on.
const roomy=b=>/-menu$/.test(b.id)||!!b.closest?.('.touch-helpers')
function paint(b,kind,on){
  const {name,text}=helpers[kind]
  b.setAttribute('aria-pressed',String(on))
  b.title=name+' '+(on?'on':'off')+' · '+text
  b.querySelector('span').textContent=roomy(b)?name+' · '+(on?'On':'Off'):name
}
export function setHelper(kind,on){
  save(helpers[kind].key,on?'on':'off')
  for(const b of document.querySelectorAll('[data-helper="'+kind+'"]'))paint(b,kind,on)
  for(const change of watchers)change(kind,on)
}
export function helperButton(kind,id){
  const {icon,name}=helpers[kind]
  return '<button type="button" id="'+id+'" class="coach-switch '+(id.endsWith('-menu')?'action outline':'icon-button')+
    '" data-helper="'+kind+'" aria-label="'+name+'">'+I(icon)+'<span>'+name+'</span></button>'
}
export function bindHelper(kind,id){
  const button=$('#'+id)
  paint(button,kind,helping(kind))
  button.onclick=()=>{
    const on=!helping(kind)
    setHelper(kind,on)
    // The menu already shows the new state on the button itself.
    if(!id.endsWith('-menu'))notice(helpers[kind][on?'on':'off'])
  }
}

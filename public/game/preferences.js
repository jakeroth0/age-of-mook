import {read,save,clamp} from './common.js'

// Local input preferences. No part of the game simulation reads these.
export const controlDefaults=Object.freeze({
  edge:true,exclusive:false,focusGroups:false,focusCycle:true,zoomPointer:true,
  panSpeed:100,rotateSpeed:100,zoomSpeed:100,timer:true
})
export const preferences={...controlDefaults}
export function setControl(key,value,persist=true){
  if(!Object.hasOwn(controlDefaults,key)||typeof value!==typeof controlDefaults[key])return
  if(typeof value==='number'){
    if(!Number.isFinite(value))return
    value=clamp(value,25,200)
  }
  preferences[key]=value
  if(persist)save('input.v1',JSON.stringify(preferences))
}
try{
  for(const [key,value] of Object.entries(JSON.parse(read('input.v1','{}'))))setControl(key,value,false)
}catch{/* Keep defaults if an old value cannot be decoded. */}

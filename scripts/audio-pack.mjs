// Put a folder of MP3 recordings into the game. Each file replaces the sound
// it is named after, see docs/AUDIO.md.
//   node scripts/audio-pack.mjs <folder> [output.js]
import {existsSync,readFileSync,readdirSync,writeFileSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {cues,loops} from '../public/game/sound-bank.js'

const units=['worker','scout','spear','archer','rider','siege','monk','trader']
export function knownName(key){
  const stem=key.replace(/-[1-8]$/,''),effect=/^effect-(.+)$/
  if(key==='music-peace'||key==='music-battle')return true
  if(/^ambience-/.test(key))return Object.hasOwn(loops,key.slice(9))
  if(effect.test(key))return Object.hasOwn(cues,effect.exec(key)[1])||Object.hasOwn(cues,effect.exec(stem)?.[1]??'')
  const unit=/^unit-([a-z]+)-([0-2])(-[1-8])?$/.exec(key)
  if(unit)return units.includes(unit[1])||unit[1]==='planeswalker'
  const taunt=/^taunt-(\d{1,3})$/.exec(key)
  return !!taunt&&+taunt[1]>=1&&+taunt[1]<=148
}
// An MP3 starts with an ID3 tag or with the eleven set bits of a frame.
export const isMP3=bytes=>bytes.length>400&&(bytes.toString('latin1',0,3)==='ID3'||bytes[0]===255&&(bytes[1]&224)===224)

export async function buildPack(folder,output){
  const old=existsSync(output)?(await import(pathToFileURL(output).href+'?'+Date.now())).clips:{}
  const clips={...old},added=[]
  for(const file of readdirSync(folder).sort()){
    if(!/\.mp3$/i.test(file))continue
    const key=file.slice(0,-4),bytes=readFileSync(join(folder,file))
    if(!knownName(key))throw Error('No sound is called '+key+'. Check the names in docs/AUDIO.md.')
    if(!isMP3(bytes))throw Error(file+' is not an MP3 file.')
    clips[key]='data:audio/mpeg;base64,'+bytes.toString('base64')
    added.push(key)
  }
  if(!added.length)throw Error('No MP3 files in '+folder)
  writeFileSync(output,'// Recordings built by scripts/audio-pack.mjs. See docs/AUDIO.md.\nexport const clips = {\n'+
    Object.keys(clips).sort().map(key=>"  '"+key+"':'"+clips[key]+"'").join(',\n')+'\n}\n')
  return {added,total:Object.keys(clips).length,size:Object.values(clips).reduce((n,url)=>n+url.length,0)}
}

if(process.argv[1]&&pathToFileURL(resolve(process.argv[1])).href===import.meta.url){
  const [folder,output=fileURLToPath(new URL('../public/game/audio-pack.js',import.meta.url))]=process.argv.slice(2)
  if(!folder)throw Error('Choose a folder: node scripts/audio-pack.mjs <folder>')
  const {added,total,size}=await buildPack(resolve(folder),resolve(output))
  console.log('Added '+added.join(', ')+'. The pack now holds '+total+' recordings, '+(size/1e6).toFixed(1)+' MB.')
}

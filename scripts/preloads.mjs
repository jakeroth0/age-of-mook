// List every module the menu imports in offline/index.html, so a phone can
// request them together instead of discovering one layer per round trip.
//   node scripts/preloads.mjs
import {readFileSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'

const file=path=>new URL('../'+path,import.meta.url)
export function menuModules(){
  const found=new Set(['common.js','main.js'])
  for(const name of found){
    const code=readFileSync(file('public/game/'+name),'utf8')
    for(const [,next] of code.matchAll(/^\s*(?:import|export)\b[^'"]*?from\s*['"]\.\/([\w-]+\.js)['"]/gm))found.add(next)
    for(const [,next] of code.matchAll(/^\s*import\s*['"]\.\/([\w-]+\.js)['"]/gm))found.add(next)
  }
  return [...found].sort()
}
export const preloads=()=>menuModules().map(name=>'  <link rel="modulepreload" href="/game/'+name+'">\n').join('')
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url){
  const path=file('offline/index.html'),html=readFileSync(path,'utf8')
  const rest=html.replace(/  <link rel="modulepreload"[^>]+>\n/g,'')
  writeFileSync(path,rest.replace('</head>',()=>preloads()+'</head>'))
  console.log(menuModules().length+' modules')
}

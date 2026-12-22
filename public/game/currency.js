// Clan flavors are a presentation layer. Resource orders, prices and saves
// continue to use food and gold. No player-supplied text is used in the SVG.
import {resourceFrames,resourceThumbs} from './resource-sheet.js'
const painted=new Map()
export function installResource(id,image){
  if(!Object.hasOwn(resourceFrames,id)||!image.width||!image.height)throw Error('Invalid resource image')
  painted.set(id,image)
}
// Only the player's own goods appear on the map. Fetch another clan's when
// its roster is opened. The vector drawings stand in until an image decodes.
const requested=new Map()
function loadResource(id){
  if(typeof Image==='undefined'||painted.has(id)||!Object.hasOwn(resourceFrames,id))return
  if(!requested.has(id))requested.set(id,new Promise(resolve=>{
    const image=new Image()
    image.onload=()=>{installResource(id,image);resolve()}
    image.onerror=()=>resolve()
    image.src=resourceFrames[id]
  }))
  return requested.get(id)
}
export const loadResources=clan=>Promise.all([loadResource(clan+'-food'),loadResource(clan+'-gold')])
const currencies = {
  mooks:  ['PL', 'Planet Labs', '#75f1dc'],
  burd:   ['AMD', 'AMD', '#98d7ff'],
  mooch:  ['AXSM', 'Axsome Therapeutics', '#ffc07b'],
  salmon: ['V-Bucks', 'V-Bucks', '#acdcff'],
  husky:  ['GME', 'GameStop', '#ff9f97'],
  josh:   ['Castar', 'Castar', '#ffda77'],
  davis:  ['Medals', 'Medals', '#ffe0a0'],
  default:['Gold', 'Gold', '#ffda77']
}
const foods = {
  mooks:  ['Bagels', '#ffbe74'],
  burd:   ['Tuna Steaks', '#ff998e'],
  mooch:  ['Buttered Spaghetti', '#ffdb86'],
  salmon: ['Tortilla Chips', '#ffcf65'],
  husky:  ['Pizza Slices', '#ffb966'],
  josh:   ['Man Cakes', '#ffc374'],
  davis:  ['MREs', '#e9ca83'],
  default:['Food', '#ff998e']
}
const key = clan => typeof clan === 'string' && Object.hasOwn(currencies, clan) ? clan : 'default'
const money = {}, meals = {}
for (const [clan, [ticker, name, color]] of Object.entries(currencies)) {
  money[clan] = Object.freeze({ticker, name, color})
  meals[clan] = Object.freeze({name:foods[clan][0], color:foods[clan][1]})
}
export const currency = clan => money[key(clan)]
export const food = clan => meals[key(clan)]

// A 32-unit drawing shared by the HTML HUD and the canvas map. Each layer
// is a filled shape or a round-ended stroke, with no font or network dependency.
const ink = '#321d17', light = '#fff4c4'
const ellipse = (x,y,w,h) => `M${x-w} ${y}a${w} ${h} 0 1 0 ${2*w} 0a${w} ${h} 0 1 0 ${-2*w} 0Z`
const disc = r => ellipse(16,15.5,r,r)
const stamps = {
  mooks: [ // orbiting planet
    ['#073b40', disc(9.8)],
    ['#65edd3', disc(5.6)],
    ['#147a81','M11 18Q17 18 21 12Q24 17 18 21Q14 23 11 18'],
    [light,'M11 14C0 24 14 19 18 17S30 8 21 11',1.7]
  ],
  burd: [ // etched silicon die
    ['#17304b', disc(9.8)],
    ['#9fddff','M10 10H22V21H10Z'],
    ['#9fddff','M13 8V23M19 8V23M8 13H24M8 18H24',1.9],
    ['#21486b','M13 13H19V18H13Z'],
    [light,'M13 11H20V15',1.5]
  ],
  mooch: [
    ['#803413', disc(9.8)],
    ['#fff4c9','M13.5 8H18.5V13H23.5V18H18.5V23H13.5V18H8.5V13H13.5Z'],
    ['#f8a73c','M14 17H18V20L14 22Z']
  ],
  salmon: [ // twin pennants
    ['#143d67', disc(9.8)],
    ['#86d6ff','M8.5 10L16 15L23.5 10V15L16 21L8.5 15Z'],
    ['#fffddb','M10 17L16 21L22 17V20L16 24L10 20Z'],
    [light,'M16 8L19 11L16 13L13 11Z']
  ],
  husky: [
    ['#7b2027', disc(9.8)],
    ['#fff5d9','M8 18Q8 10 13 11H19Q24 10 24 18Q24 23 19 18H13Q8 23 8 18Z'],
    ['#8b2020','M11 15H15M13 13V17',1.8],
    ['#c62c32',ellipse(20,14.5,1.6,1.6)]
  ],
  josh: [
    ['#452b18', disc(9.8)],
    ['#ffc741','M7 20L12 12L14 15L18 8L25 20Z'],
    ['#fff9d7','M14 15L18 8L22 15L18 13L17 15L16 13Z'],
    ['#ad6418','M18 13L22 15L25 20H21Z']
  ],
  davis: [ // Parade ribbon and a five-pointed brass service star
    ['#2a3823',disc(9.8)],
    ['#ffefcd','M10 8H22V13L16 16L10 13Z'],
    ['#c53239','M12 8H15V15L12 13.5ZM17 8H20V13.5L17 15Z'],
    ['#ffce50','M16 11L18 15L22.7 15.5L19.2 18.6L20.2 23L16 20.8L11.8 23L12.8 18.6L9.3 15.5L14 15Z'],
    [light,'M16 11V17L9.3 15.5L14 15ZM16 17L22.7 15.5L19.2 18.6Z']
  ],
  default:[[ink,'M16 7L23 15.5L16 24L9 15.5Z']]
}
// Tiny hammered gold reliefs. Layered paths keep the wet enamel and worn
// highlights identical on the map and inside any number of inline HUD icons.
const round=n=>Math.round(n*100)/100
const dots=(n,at)=>Array.from({length:n},(_,i)=>at(i)).join('')
function grain(cx,cy,rx,ry,n=48,paint='#72330860'){
  return [paint,dots(n,i=>{
    const a=i*2.39996,d=Math.sqrt((i+.2)/n)
    return ellipse(round(cx+rx*d*Math.cos(a)),round(cy+ry*d*Math.sin(a)),.12+i%4*.05,.12)
  })]
}
function minted(clan){
  const [base,...stamp]=stamps[clan]
  const studs=dots(36,i=>{
    const a=i*Math.PI/18
    return ellipse(round(16+12.5*Math.cos(a)),round(15+12.5*Math.sin(a)),.46,.46)
  })
  return [
    ['#78451f',ellipse(16,17.1,15.2,14.7)],
    ['#d18c35',ellipse(16,16.75,14.9,14.4)],
    ['#80471e',dots(21,i=>'M'+(i*1.4+2)+' '+round(17+Math.sqrt(204-(i*1.4-14)**2))+'l-.1 -3'),.42],
    ['#ffebb0',ellipse(16,15,15.2,14.95)],['#d99b43',ellipse(16.25,15.4,14.7,14.5)],
    ['#9f5c21',ellipse(16,15.3,13.85,13.78)],['#facb6d',ellipse(16,15,13.5,13.5)],
    ['#b76b24','M4 21Q24 22 29 11Q32 21 22 27Q11 31 4 21'],
    ['#fff4bc','M3 11Q7 0 18 2L9 10Z'],['#8a5426',studs],
    ['#fff0a1',studs,.16],['#f8dc90',ellipse(16,15.6,11.55,11.55)],
    ['#865224',disc(11.3)],['#fae09a',disc(10.67)],base,
    ['#16142664',disc(9.72)], [money[clan].color+'3d',ellipse(15.35,14.85,8.9,8.9)],
    ['#fff2b533','M7 16Q6 8 14 6Q20 5 24 10Q16 9 7 16'],
    ...stamp,grain(16,15.5,9.2,8.9,34,'#ffe7ae65'),
    ['#fffce5bd','M8 5Q11 2.5 16 2.2M23.4 23Q26 21 26.7 17.4',.6],
    ['#ffe4a7bd','M3.4 18Q4 22 7 25M16 27.7Q20 28 24 25',.54]
  ]
}

const coin = clan => clan==='mooks'||clan==='default' ? [
  [ink, ellipse(16,16.8,15.6,15)],
  ['#a45a16',ellipse(16,17,14.5,14)],
  ['#ffcb4a',disc(14.5)],
  ['#ffefa2','M2 15A14 14 0 0 1 29 10L17 9L7 20Z'],
  ['#d88a24','M5 24Q24 22 30 12Q31 24 20 29Q11 31 5 24'],
  ['#a25512',disc(11.7)],
  ['#ffe994',ellipse(16,16.2,11,11)],
  ...stamps[clan],
  ['#ffffec','M7 8Q10 4 16 3.1',1.8],
  ['#fff3ae','M25 25L28 21',1.6]
] : minted(clan)
const dishes = {
  mooks: [
    [ink,ellipse(16,17,15.5,13.3)],
    ['#b44c19',ellipse(16,17,14,11.7)],
    ['#e98a2d',ellipse(16,15,14,10.7)],
    ['#ffbc59','M2 15C4 2 23 1 28 10Q16 7 12 17L8 22Q3 21 2 15Z'],
    ['#ffdd90',ellipse(16,16,5.8,4.8)],
    ['#542411',ellipse(16,15,5,3.9)],
    ['#21171b',ellipse(16,16.5,3.7,2.4)],
    [light,'M6 13L8 11M12 8L14 7.5M20 8L22 9M24 14L26 15M9 19L10 20M18 22L20 21',1.8]
  ],
  burd: [
    [ink,'M1 15Q9 0 22 4Q33 7 31 18Q26 29 10 29Q0 27 1 15Z'],
    ['#45697c','M2.5 15L30 11V17Q26 27 10 27Q1 26 2.5 15'],
    ['#ffd3ab','M2 15Q10 2 22 6Q33 9 27 16Q21 23 8 22Q2 21 2 15Z'],
    ['#e44d50','M4 15Q13 4 22 8Q30 11 24 16Q18 21 8 20Q4 19 4 15Z'],
    ['#ff9988','M5 15Q13 4 21 8L16 12L18 18L14 19L12 14Z'],
    ['#ffe3c2','M7 12L12 14L14 19M13 8L17 11L20 17M20 7L22 11L25 14',1.5],
    ['#96c1cb','M6 24L10 25',1.4]
  ],
  mooch: pasta(),
  salmon: [
    ['#a75b1b','M1 9Q8 4 18 2L24 15L9 26Z'],
    ['#e6a044','M1 9Q9 4 18 2L19 13L9 24Z'],
    ['#ffdb85','M1 9Q10 4 18 2Q17 6 11 11L8 21Z'],
    ['#faf0be','M2 9Q9 5 16 3',.64],grain(9,10,5,3,19),
    ['#b7742d','M11 24Q15 14 26 5Q26 15 31 26L11 28Z'],
    ['#ffcc65','M15 24Q22 15 26 6L30 25Z'],
    ['#95541e','M4 23Q12 18 21 7Q23 6 23 8Q23 17 29 26L8 30Z'],
    ['#e69a35','M4 23Q12 18 21 7Q23 6 23 8Q22 16 28 25L8 29Z'],
    ['#ffcd62','M5 23Q12 19 22 7Q19 13 24 22Q18 25 10 28Z'],
    ['#ffedaa','M4 23Q12 18 21 7L15 17Q11 22 4 23'],
    ['#ffeea3','M8 27L19 25M22 9Q22 16 26 22',.7],
    grain(17.5,20,5.6,5.2,37),grain(13,24,5,2,18,'#fff6c1c9'),
    ['#b2762c',ellipse(20,15,.5,.9)+ellipse(17,23,.65,.41)+ellipse(12,22,.85,.55)]
  ],
  husky: [
    ['#93461c','M2 8Q17 -2 30 8L29 13L17 31H15L2 12Z'],
    ['#ad3c18','M3 10Q17 4 29 10L16 30Z'],
    ['#f9b137','M4 11Q16 6 28 11L17 28L15 30L15 26L10 19L9 20L8.5 17Z'],
    ['#ffe58d','M5 12L12 9L20 11L25 10L21 17L19 16L18 21L15 24L12 16L9 17Z'],
    ['#ae5019','M2 11Q0 6 6 4Q15 -1 26 3Q32 5 30 11L29 13Q17 7 3 13Z'],
    ['#dc8031','M2 10Q0 6 6 4Q15 -1 26 3Q31 5 30 10Q16 5 2 11Z'],
    ['#ffcc73','M3 8Q9 0 21 3L27 5Q19 4 16 7Q9 5 3 8'],
    ['#ffe8ac','M5 6Q8 4 13 3.5M17 4L22 4.5',.85],
    grain(16,5,10,2.1,47),grain(16,15,6,4.5),
    ...[[11.2,13.7,3.1],[21.1,12.9,2.91],[16.6,20.4,2.74]].flatMap(([x,y,r])=>[
      ['#832819',ellipse(x,y,r,r*.94)],['#c84a20',ellipse(x-.19,y-.39,r*.94,r*.76)],
      ['#f78341',ellipse(x-1.1,y-.91,.85,.7)+ellipse(x+.65,y+.15,.43,.45)],
      grain(x,y,2,1.6,10,'#762811bd')
    ]),
    ['#61632c','M14 12L17 10L16 13ZM19 19L22 17L21 19ZM13 18L11 16L14 16Z']
  ],
  josh: [
    ...[23,18,13].flatMap(y=>[
      ['#863e1b',ellipse(16,y+.8,14,6.6)],['#c37532',ellipse(16,y,14.25,6.4)],
      ['#f4b865',ellipse(15.8,y-.6,14.3,6.3)],['#fdd898',ellipse(15,y-1,13.55,6.1)],
      ['#b3692b',ellipse(15.8,y-1.6,13.8,5.7)],['#e59c4c',ellipse(15,y-2,12.5,5.2)],
      grain(16,y-1,12.2,4.8,49)
    ]),
    ['#7f310fb3','M6 12Q8 6 18 6Q29 7 26 13L24 15L24 20C24 24 20 24 20 20L20 16L14 17L14 24C14 28 10 28 10 25L10 16Q6 15 6 12'],
    ['#a7480e','M6 12Q8 6 18 6Q29 7 26 13L23 15V20Q22 24 21 20V15L13 16V24Q11 27 10 24V15Z'],
    ['#d87017',ellipse(16,11,9.8,4.6)],
    ['#ffd88f','M7.5 11C8 14 10 12 11 16V23M21.6 16V19M23 13L24 11',.71],
    ['#c68427','M10 6L19 3L23 6V11L15 14L10 10Z'],
    ['#ffc246','M10 6L15 8V13L10 10Z'],['#ffe582','M15 8L23 6V10L15 13Z'],
    ['#fff7bf','M10 6L18 3L23 6L15 9Z']
  ],
  davis: [
    ['#856339','M4 1L27 1L26 6L29 26L28 31H3L4 26L3 12L5 6Z'],
    ['#b5955e','M4 1H27L26 6L28 26H4L3 12L5 6Z'],
    ['#d6b87d','M5 6H24L26 23L7 26Z'],
    ['#f3db99','M5 7L22 6L10 8L7 14ZM5 23L8 24L9 25L5 25ZM25 7L26 16L23 9Z'],
    ['#7a5d38','M26 8L24 17L27 23L22 24L24 21L20 16ZM5 20L4 12L7 11Z'],
    ['#614b2d','M5 5H26M4 26H28M7 29H24',.6],
    ['#d8ba79',dots(16,i=>'M'+round(5+i*1.35)+' 2v2M'+round(5+i*1.35)+' 27v3'),.54],
    ['#434327','M5 10L25 9L26 20L6 21Z'],
    ['#303923','M7 11L24 10L25 19L7 20Z'],
    [light,'M8 18V12.8L10.1 16L12.5 12.5V18M15 18V12.5H18.5V15H15L19 18M24 12H21V17.7H24M21.5 15H24',1.39],
    ['#705330','M9 22H22M11 23H21M12 24H19',.48],
    grain(15.5,15,10,8,50,'#fde4a337')
  ]
}

function pasta(){
  const plate=[
    ['#746452',ellipse(16,20.5,15.7,8.5)],['#acb5b2',ellipse(16,19.8,15.8,8.3)],
    ['#fef8df',ellipse(16,18.8,15.45,7.6)],['#7f9c9c',ellipse(16,18.3,14.6,7)],
    ['#e8dac2',ellipse(16,18.2,14.05,6.6)],['#a95f21',ellipse(16,16,12,7.8)]
  ]
  // Shadows separate looping strands. Finish the nest with a pat of butter.
  for(const d of [
    'M5 17C8 4 24 5 27 17Q22 26 7 18','M6 20C1 10 28 8 26 18Q24 24 12 21',
    'M24 20C31 10 9 2 6 15C5 20 13 21 23 18','M7 15C9 5 21 7 25 15Q23 21 15 22',
    'M8 20C3 14 9 8 19 13C24 15 22 22 18 21','M5 17Q19 27 26 15',
    'M11 22Q5 11 17 10Q26 10 26 19','M15 22C19 8 7 11 9 18',
    'M19 21C23 14 17 10 13 13C9 16 13 21 8 20','M16 19Q19 11 24 16'
  ])plate.push(['#995117',d,2.46],['#e6a337',d,1.93],['#ffda71',d,1.23],['#fff2b3',d,.38])
  return [...plate,
    ['#8a4a19b3',ellipse(17,12,6,2.6)],
    ['#ffbe31','M10 7L20 4L24 7V11L15 14L10 11Z'],
    ['#ffde67','M15 10L24 7V11L15 14Z'],[light,'M10 7L20 4L24 7L15 10Z'],
    ['#71813d','M9 14L12 16L9 16ZM21 16L23 14L23 16ZM15 19L17 17L17 20Z']
  ]
}
dishes.default = dishes.mooks

// Build strings once. All attributes come from the fixed tables above.
function svg(label, layers, id) {
  // Use the small copy in the HUD and price grid. Content is entirely
  // embedded. The three approved icons keep their original drawings.
  if(typeof Image!=='undefined'&&resourceThumbs[id]){
    return '<svg class="icon resource-icon" xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 32 32" role="img" aria-label="'+label+'"><image width="32" height="32" href="'+resourceThumbs[id]+'"/></svg>'
  }
  const paths = layers.map(([paint,d,width]) => width
    ? `<path d="${d}" fill="none" stroke="${paint}" stroke-width="${width}"/>`
    : `<path d="${d}" fill="${paint}"/>`).join('')
  return `<svg class="icon resource-icon" xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 32 32" role="img" aria-label="${label}" stroke="none" stroke-linejoin="round" stroke-linecap="round">${paths}</svg>`
}
const art = {}
for (const clan of Object.keys(money)) {
  const gold = coin(clan), food = dishes[clan]
  const {ticker,name} = money[clan]
  art[clan] = {gold,food, coinSVG:svg(name===ticker ? name : name+' ('+ticker+')',gold,clan+'-gold'), foodSVG:svg(meals[clan].name,food,clan+'-food')}
}
export const currencyIcon = clan => art[key(clan)].coinSVG
export const foodIcon = clan => art[key(clan)].foodSVG

// Lazily compile native vector paths once per shape, only when a map is drawn.
const paths = new Map()
export function drawResource(ctx,clan,type,x,y,size) {
  if ((type!=='food' && type!=='gold') || !(size>0)) return
  ctx.save()
  try {
    ctx.translate(x-size/2,y-size/2)
    ctx.scale(size/32,size/32)
    const icon=painted.get(key(clan)+'-'+type)
    if(icon){
      ctx.imageSmoothingEnabled=true
      ctx.imageSmoothingQuality='high'
      ctx.drawImage(icon,0,0,32,32)
      return
    }
    loadResource(key(clan)+'-'+type)
    ctx.lineJoin = ctx.lineCap = 'round'
    for (const [paint,d,width] of art[key(clan)][type]) {
      if (!paths.has(d)) paths.set(d,new Path2D(d))
      const path = paths.get(d)
      if (width) {
        ctx.strokeStyle=paint
        ctx.lineWidth=width
        ctx.stroke(path)
      } else {
        ctx.fillStyle=paint
        ctx.fill(path)
      }
    }
  } finally {
    ctx.restore()
  }
}

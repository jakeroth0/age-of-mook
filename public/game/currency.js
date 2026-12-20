// Clan flavors are a presentation layer. Resource orders, prices and saves
// continue to use food and gold. No player-supplied text is used in the SVG.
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
const coin = clan => [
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
]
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
  mooch: [
    [ink,ellipse(16,20,15.8,9.7)],
    ['#abc4ca',ellipse(16,20,14.7,8.1)],
    ['#fffce6',ellipse(16,18.5,14.7,7.6)],
    ['#894021','M3 17Q4 6 15 7Q25 4 29 17C28 26 4 27 3 17Z'],
    ['#efa52c',ellipse(16,15,11.8,7.4)],
    ['#b45d18','M5 19Q17 23 26 15M6 15Q20 12 21 21M9 12Q14 17 13 21',2.9],
    ['#ffe67c','M5 17C7 9 22 12 20 21M9 11Q18 11 11 21M6 18Q18 25 26 14M20 11Q26 12 25 19',2],
    ['#f69526','M10 7L20 4L24 8V12L15 15L10 11Z'],
    [light,'M10 7L20 4L24 8L15 11Z']
  ],
  salmon: [
    [ink,'M1 9L19 2L23 7L28 9L31 28L8 30L5 22Z'],
    ['#df7b1a','M2.5 10L18 4L27 22L9 26Z'],
    ['#ffe088','M3 10L18 4L10 21Z'],
    ['#a9541a','M5 24L24 6L30 27L8 29Z'],
    ['#ffcd45','M6 23L24 7L29 26L10 28Z'],
    ['#ffed8a','M6 23L24 7L19 19Z'],
    ['#bc6d19','M7 11L8 11M11 9L12 9M14 22L15 22M23 21L24 21M21 16L21 17',2.1]
  ],
  husky: [
    [ink,'M4 6Q16 -2 28 6Q31 8 29 12L18 30Q16 32 14 30L3 12Q1 8 4 6Z'],
    ['#cf5421','M4 10Q16 3 28 10L16 30Z'],
    ['#ffcd43','M5 11Q16 5 27 11L16 29Z'],
    ['#ffed94','M6 11Q11 7 16 9L11 17Z'],
    ['#a54519','M4 7Q16 -1 28 7L28 12Q16 6 4 12Z'],
    ['#f49937','M4 7Q16 -1 28 7L28 10Q16 4 4 10Z'],
    [light,'M6 7Q10 4.5 15 4',1.7],
    ['#c63224',ellipse(12,13.5,2.9,2.7)+ellipse(21,13,2.6,2.6)+ellipse(16.5,20.5,2.8,2.7)],
    ['#f87742','M10.5 13L11.5 12M20 12L21 11.5M15 20L16.5 19',1.25]
  ],
  josh: [
    [ink,ellipse(16,22,15.4,8)],
    ['#eca34b',ellipse(16,21.5,14.1,7)],
    ['#98411c',ellipse(16,20,14,6)],
    ['#ffbd5b',ellipse(16,17,14.2,7)],
    ['#91411c',ellipse(16,16,14,6)],
    ['#ffcb6b',ellipse(16,12,14,7.2)],
    ['#b85015','M6 12C10 4 26 7 26 11Q26 13 23 14L23 20Q21 24 20 20V16L14 17V23Q12 28 10 24V16Q5 15 6 12Z'],
    ['#e77918',ellipse(15.5,11.4,9,3.8)],
    ['#ffbc31','M10 7L18 4L23 7V10L15 13L10 10Z'],
    [light,'M10 7L18 4L23 7L15 10Z']
  ],
  davis: [ // Sealed field ration with stencilled lettering
    [ink,'M3 1H29L28 6L30 25L29 31H3L2 25L4 6Z'],
    ['#b78347','M5 3H27L26 7L28 25L27 29H5L4 25L6 7Z'],
    ['#eac180','M6 7H26L27 24H5Z'],
    [light,'M6 7H26L19 9H9L5 22Z'],
    ['#374129','M5 10H27V21H5Z'],
    [light,'M7.5 18.5V12.5L10 16L12.5 12.5V18.5M15 18.5V12.5H18.5V15.5H15L19 18.5M24.5 12.5H21.5V18.5H24.5M21.5 15.5H24',1.65],
    ['#71502c','M6 5H26M6 26H26',1.6],
    ['#fed594','M8 28H21M9 3H23',1.2]
  ]
}
dishes.default = dishes.mooks

// Build strings once. All attributes come from the fixed tables above.
function svg(label, layers) {
  const paths = layers.map(([paint,d,width]) => width
    ? `<path d="${d}" fill="none" stroke="${paint}" stroke-width="${width}"/>`
    : `<path d="${d}" fill="${paint}"/>`).join('')
  return `<svg class="icon resource-icon" xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 32 32" role="img" aria-label="${label}" stroke="none" stroke-linejoin="round" stroke-linecap="round">${paths}</svg>`
}
const art = {}
for (const clan of Object.keys(money)) {
  const gold = coin(clan), food = dishes[clan]
  const {ticker,name} = money[clan]
  art[clan] = {gold,food, coinSVG:svg(name===ticker ? name : name+' ('+ticker+')',gold), foodSVG:svg(meals[clan].name,food)}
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

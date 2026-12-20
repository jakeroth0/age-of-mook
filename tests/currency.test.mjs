import { test } from 'node:test'
import assert from 'node:assert/strict'
import { currency, currencyIcon, food, foodIcon, drawResource } from '../public/game/currency.js'

const expected = {
  mooks:  ['PL', 'Planet Labs', 'Bagels'],
  burd:   ['AMD', 'AMD', 'Tuna Steaks'],
  mooch:  ['AXSM', 'Axsome Therapeutics', 'Buttered Spaghetti'],
  salmon: ['V-Bucks', 'V-Bucks', 'Tortilla Chips'],
  husky:  ['GME', 'GameStop', 'Pizza Slices'],
  josh:   ['Castar', 'Castar', 'Man Cakes'],
  davis:  ['Medals', 'Medals', 'MREs']
}
test('every clan has distinct accessible resource artwork and fixed labels', () => {
  const art = new Set()
  for(const [clan, [ticker, name, meal]] of Object.entries(expected)){
    assert.equal(currency(clan).ticker,ticker)
    assert.equal(currency(clan).name,name)
    assert.equal(food(clan).name,meal)
    for (const [svg,label] of [[currencyIcon(clan),name],[foodIcon(clan),meal]]) {
      assert.ok(svg.includes('role="img"'))
      assert.ok(svg.includes('aria-label="'+label))
      assert.doesNotMatch(svg,/href=|url\(|<script|<image/)
      art.add(svg.slice(svg.indexOf('<path')))
    }
  }
  assert.equal(art.size,Object.keys(expected).length*2)
  for (const unknown of [undefined,'toString','__proto__','<script>']) {
    assert.equal(currencyIcon(unknown), currencyIcon('default'))
    assert.equal(foodIcon(unknown), foodIcon('default'))
  }
})
test('map and HUD use the same paths, centered and with canvas state restored', t => {
  const original = globalThis.Path2D
  globalThis.Path2D = class { constructor(d){this.d=d} }
  t.after(() => { if(original)globalThis.Path2D=original; else delete globalThis.Path2D })
  for (const clan of Object.keys(expected)) {
    for(const type of ['food','gold']){
      const drawn=[], transforms=[]
      const ctx={
        save(){transforms.push('save')},
        restore(){transforms.push('restore')},
        translate(x,y){transforms.push([x,y])},
        scale(x,y){transforms.push([x,y])},
        fill(path){drawn.push(path.d)},
        stroke(path){drawn.push(path.d)}
      }
      drawResource(ctx,clan,type,50,60,16)
      const svg=type==='food'?foodIcon(clan):currencyIcon(clan)
      assert.deepEqual(drawn,Array.from(svg.matchAll(/<path d="([^"]+)"/g),m=>m[1]))
      assert.deepEqual(transforms,['save',[42,52],[.5,.5],'restore'])
    }
  }
})

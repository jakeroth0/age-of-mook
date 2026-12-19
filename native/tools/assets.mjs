// Run with Node 24 and @napi-rs/canvas 0.1.100 available to Node:
//   node native/tools/assets.mjs
// All painting and WebP decoding happens at build time. The Windows game
// embeds this file and needs neither a browser nor a JS runtime.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { drawSprite } from '../../public/game/sprites.js'
import { drawStandard } from '../../public/game/standards.js'
import { drawResource } from '../../public/game/currency.js'

const { createCanvas, loadImage, Path2D } = createRequire(import.meta.url)('@napi-rs/canvas')
globalThis.document = { createElement: () => createCanvas(1, 1) }
globalThis.Path2D = Path2D

// Keep these indexes in sync with the native game. All troop poses face right.
const factions = ['mooks', 'burd', 'mooch', 'salmon', 'husky', 'josh']
const colors = ['#429bfa', '#f05c50', '#ffbf3c', '#62c771', '#b084ff', '#ff80bf']
const kinds = [
  'worker', 'scout', 'spear', 'archer', 'rider', 'siege', 'monk', 'trader',
  'keep', 'house', 'barracks', 'range', 'stable', 'workshop', 'tower',
  'school', 'market', 'monastery', 'mill', 'lumber', 'mine',
  'food', 'wood', 'gold', 'post', 'relic'
]
const ids = new Set()
const chunks = []

// Concatenated records until EOF. Header fields are all little-endian:
// u16 id, u16 width, u16 height, i16 anchorX, i16 anchorY. Pixels below
// the header are tightly packed top-down RGBA with unassociated alpha.
// getImageData gives straight alpha. Canvas.data() would be premultiplied.
function emit(id, ctx, ax = 0, ay = 0, trim = false) {
  assert(!ids.has(id), 'Duplicate sprite ' + id)
  ids.add(id)
  const { width, height } = ctx.canvas
  let image = ctx.getImageData(0, 0, width, height)
  if (trim) {
    let left = width, top = height, right = -1, bottom = -1
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        if (!image.data[(y * width + x) * 4 + 3]) continue
        left = Math.min(left, x)
        right = Math.max(right, x)
        top = Math.min(top, y)
        bottom = Math.max(bottom, y)
      }
    }
    assert(left <= right && top <= bottom, 'Missing sprite ' + id)
    assert(left > 0 && top > 0 && right < width - 1 && bottom < height - 1,
      'Sprite hit the edge of the painting area ' + id)
    image = ctx.getImageData(left, top, right - left + 1, bottom - top + 1)
    ax -= left
    ay -= top
  }
  const header = Buffer.alloc(10)
  header.writeUInt16LE(id, 0)
  header.writeUInt16LE(image.width, 2)
  header.writeUInt16LE(image.height, 4)
  header.writeInt16LE(ax, 6)
  header.writeInt16LE(ay, 8)
  chunks.push(header, Buffer.from(image.data))
}

function sprite(id, clan, type, pose, age = 3) {
  const ctx = createCanvas(256, 240).getContext('2d')
  ctx.translate(128, 176)
  ctx.imageSmoothingQuality = 'high'
  const entity = {
    id: 0, p: clan, faction: factions[clan], type, age,
    progress: 1, hp: 100, maxHp: 100, hit: pose === 3 ? 0 : -100
  }
  // Walking in the original painter alternates at seven steps per second.
  // Select the middle of each stride for a reliable pose on either leg.
  const walking = pose === 1 || pose === 2
  const time = walking ? (pose - .5) / 7 : .42
  drawSprite(ctx, entity, colors[clan], time, walking, 0)
  drawStandard(ctx, entity, colors[clan], time)
  emit(id, ctx, 128, 176, true)
}

for (let clan = 0; clan < factions.length; clan++) {
  for (const [kind, type] of kinds.entries()) {
    if (kind >= 21 && clan !== 0) continue // Neutral resources have one shared drawing.
    const base = (clan * kinds.length + kind) * 4
    for (let pose = 0; pose < (kind < 8 ? 4 : 1); pose++) {
      sprite(base + pose, clan, type, pose)
    }
  }
}
sprite(900, 0, 'siege', 0, 2) // Heron's earlier catapult, before the Bagel Bombard.

const asset = name => loadImage(fileURLToPath(new URL('../../public/' + name + '.webp', import.meta.url)))
const [portraits, tony, valley] = await Promise.all(['clans', 'tony', 'valley'].map(asset))

function card(id, source, w, h, column = 0, columns = 1) {
  const ctx = createCanvas(w, h).getContext('2d')
  ctx.imageSmoothingQuality = 'high'
  const strip = source.width / columns
  // Inset the five-panel sheet so filtering cannot sample a neighbor.
  const scale = Math.min((strip - (columns > 1 ? 8 : 0)) / w, source.height / h)
  const sw = w * scale, sh = h * scale
  const x = strip * column + (strip - sw) / 2
  const y = (source.height - sh) * (source === valley ? .5 : .14)
  ctx.drawImage(source, x, y, sw, sh, 0, 0, w, h)
  emit(id, ctx)
}

for (let clan = 0; clan < factions.length; clan++) {
  if (factions[clan] === 'josh') card(1000 + clan, tony, 320, 432)
  else card(1000 + clan, portraits, 320, 432, clan, 5)
}
card(1010, valley, 1280, 720)
for (const [type, base] of [['food', 1020], ['gold', 1030]]) {
  for (const [clan, faction] of factions.entries()) {
    const ctx = createCanvas(40, 40).getContext('2d')
    drawResource(ctx, faction, type, 20, 20, 40)
    emit(base + clan, ctx)
  }
}
assert.equal(ids.size, 295)
const atlas = Buffer.concat(chunks)
mkdirSync(new URL('../assets/', import.meta.url), { recursive: true })
writeFileSync(new URL('../assets/atlas.bin', import.meta.url), atlas)
console.log('Wrote native/assets/atlas.bin with', ids.size, 'images in', atlas.length, 'bytes.')

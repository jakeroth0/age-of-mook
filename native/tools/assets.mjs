// Run with Node 24 and @napi-rs/canvas 0.1.100 available to Node:
//   node native/tools/assets.mjs
// All painting and WebP decoding happens at build time. The Windows game
// embeds the assembled atlas and needs neither a browser nor a JS runtime.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdirSync, writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { installMuster } from '../../public/game/muster.js'
import { installWildlife } from '../../public/game/wildlife-sheet.js'
import { installRealms } from '../../public/game/realms.js'
import { drawSprite } from '../../public/game/sprites.js'
import { drawStandard } from '../../public/game/standards.js'
import { drawResource, installResource } from '../../public/game/currency.js'
import { resourceFrames } from '../../public/game/resource-sheet.js'
import { ARMIES, PALETTE } from '../../public/game/colors.js'

const { createCanvas, loadImage, Path2D } = createRequire(import.meta.url)('@napi-rs/canvas')
globalThis.document = { createElement: () => createCanvas(1, 1) }
globalThis.Path2D = Path2D
installMuster(await loadImage(fileURLToPath(new URL('../../public/muster.webp', import.meta.url))))
installWildlife(await loadImage(fileURLToPath(new URL('../../public/wildlife.webp', import.meta.url))))
installRealms(await loadImage(fileURLToPath(new URL('../../public/realms.webp', import.meta.url))))
for(const [id,url] of Object.entries(resourceFrames)){
  installResource(id,await loadImage(fileURLToPath(new URL('../../public'+url, import.meta.url))))
}

// Keep these indexes in sync with the native game. All troop poses face right.
const factions = ['mooks', 'burd', 'mooch', 'salmon', 'husky', 'josh', 'davis']
assert.deepEqual(factions.map(name => ARMIES[name]), PALETTE)
const kinds = [
  'worker', 'scout', 'spear', 'archer', 'rider', 'siege', 'monk', 'trader',
  'keep', 'house', 'barracks', 'range', 'stable', 'workshop', 'tower',
  'school', 'market', 'monastery', 'mill', 'lumber', 'mine',
  'food', 'wood', 'gold', 'post', 'relic'
]
const ids = new Set()
const palette = Buffer.alloc(4 * PALETTE.length)
PALETTE.forEach((hex, i) => palette.writeUInt32LE(parseInt(hex.slice(1), 16), 4 * i))
// Store complete records by clan so regenerating one army leaves the others
// untouched in Git. build.rs assembles the same AOM4 stream before compilation.
const atlasDir = new URL('../assets/atlas/', import.meta.url)
mkdirSync(atlasDir, { recursive: true })
const chunks = [Buffer.from('AOM4'), palette]
let atlasBytes = 0
function savePart(name) {
  const part = Buffer.concat(chunks)
  chunks.length = 0
  writeFileSync(new URL(name + '.bin', atlasDir), part)
  atlasBytes += part.length
}
savePart('header')

// Only the pixels that actually change get alternatives. Repainting all seven
// swatches preserves shadows and antialiasing without tinting stone, skin or
// clan-specific ornament. Each patch has a u16 pixel index and seven RGB values.
function accents(id, variants) {
  if (!variants) return Buffer.alloc(0)
  const base = variants[0]
  assert(base.length / 4 <= 65535, 'Too many pixels for patch offsets on sprite ' + id + ' (' + base.length / 4 + ')')
  const size = 2 + 3 * PALETTE.length
  const patches = Buffer.allocUnsafe(size * base.length / 4)
  let count = 0
  for (let i = 0; i < base.length; i += 4) {
    if (!variants.some(v => v[i] !== base[i] || v[i+1] !== base[i+1] || v[i+2] !== base[i+2])) continue
    let offset = count++ * size
    patches.writeUInt16LE(i / 4, offset)
    offset += 2
    for (const v of variants) {
      assert.equal(v[i+3], base[i+3], 'Accent changed alpha in sprite ' + id)
      patches[offset++] = v[i]
      patches[offset++] = v[i+1]
      patches[offset++] = v[i+2]
    }
  }
  assert(count > 0, 'Missing team accent in sprite ' + id)
  return Buffer.from(patches.subarray(0, count * size))
}

// AOM4: seven u32 swatches then records until EOF. Little-endian headers:
// u16 id, width, height; i16 anchorX, anchorY; u8 clan (255 = neutral);
// u16 patch count. Tightly packed top-down RGBA, then the sparse patches.
// getImageData gives straight alpha. Canvas.data() would be premultiplied.
function emit(id, ctx, ax = 0, ay = 0, trim = false, clan = 255, paint = null) {
  assert(!ids.has(id), 'Duplicate sprite ' + id)
  ids.add(id)
  const { width, height } = ctx.canvas
  let image = ctx.getImageData(0, 0, width, height)
  let patches = Buffer.alloc(0)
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
    if (paint) {
      patches = accents(id, PALETTE.map((hex, i) => i === clan ? image.data
        : paint(hex).getImageData(left, top, image.width, image.height).data))
    }
    ax -= left
    ay -= top
  }
  const header = Buffer.alloc(13)
  header.writeUInt16LE(id, 0)
  header.writeUInt16LE(image.width, 2)
  header.writeUInt16LE(image.height, 4)
  header.writeInt16LE(ax, 6)
  header.writeInt16LE(ay, 8)
  header[10] = clan
  header.writeUInt16LE(patches.length / (2 + 3 * PALETTE.length), 11)
  chunks.push(header, Buffer.from(image.data), patches)
}

function sprite(id, clan, type, pose, age = 3, scenery = {}) {
  const entity = {
    artPose: pose, id: 0, p: clan, faction: factions[clan], type, age, ...scenery,
    progress: 1, hp: 100, maxHp: 100, hit: pose === 3 ? 0 : -100
  }
  // Walking in the original painter alternates at seven steps per second.
  // Select the middle of each stride for a reliable pose on either leg.
  const walking = pose === 1 || pose === 2
  const time = walking ? (pose - .5) / 7 : .42
  // Troops and scenery use two texels per pixel. Buildings use 1.25x
  // or 1x to fit the u16 patch range. See draw.rs.
  const large = ['castle','blacksmith','university','monument'].includes(type)
  const density = large ? 1 : kinds.indexOf(type)>=8 && kinds.indexOf(type)<21 ? 1.25 : 2
  const x = large ? 160 : 128, y = large ? 212 : 176
  const paint = color => {
    const ctx = createCanvas(x * 2 * density, (large ? 312 : 240) * density).getContext('2d')
    ctx.scale(density,density)
    ctx.translate(x, y)
    ctx.imageSmoothingQuality = 'high'
    drawSprite(ctx, entity, color, time, walking, 0)
    // Mill ornaments use their own 2x farm layer.
    if (type !== 'mill') drawStandard(ctx, entity, color, time)
    return ctx
  }
  const ctx = paint(PALETTE[clan])
  if (kinds.indexOf(type) < 21 && type !== 'deer' && type !== 'stone') emit(id, ctx, x*density, y*density, true, clan, paint)
  else emit(id, ctx, x*density, y*density, true)
}

if (!process.argv.includes("--land")) {
  for (let clan = 0; clan < factions.length; clan++) {
    for (const [kind, type] of kinds.entries()) {
      if (kind >= 21 && clan !== 0) continue // Neutral resources have one shared drawing.
      const base = (clan * kinds.length + kind) * 4
      if(kind<8)sprite(1200+clan*8+kind,clan,type,4)
      for (let pose = 0; pose < (kind < 8 ? 4 : 1); pose++) {
        sprite(base + pose, clan, type, pose)
      }
    }
    savePart(factions[clan])
  }
  sprite(900, 0, 'siege', 0, 2) // Heron's earlier catapult, before the Bagel Bombard.

  // Mixed native groves use the same oak, elm and pine painter as LAN.
  // The ID only affects the appearance, never the resource amount or footprint.
  const grove=['oak','','elm','oak','','autumn','elm','','oak','elm','','oak']
  grove.forEach((tree,i) => sprite(910+i, 0, 'wood', 0, 3, {id:i+1,tree}))

  savePart('scenery')
  const asset = name => loadImage(fileURLToPath(new URL('../../public/' + name + '.webp', import.meta.url)))
  const [portraits, tony, davis, valley] = await Promise.all(['clans', 'tony', 'davis', 'valley'].map(asset))
  const individual = { josh: tony, davis }

  function card(id, source, w, h, column = 0, columns = 1, zoom = 1) {
    const ctx = createCanvas(w, h).getContext('2d')
    ctx.imageSmoothingQuality = 'high'
    const strip = source.width / columns
    // Inset the five-panel sheet so filtering cannot sample a neighbor.
    const scale = Math.min((strip - (columns > 1 ? 8 : 0)) / w, source.height / h) / zoom
    const sw = w * scale, sh = h * scale
    const x = strip * column + (strip - sw) / 2
    const y = zoom > 1 ? 0 : (source.height - sh) * (source === valley ? .5 : .14)
    ctx.drawImage(source, x, y, sw, sh, 0, 0, w, h)
    emit(id, ctx)
  }

  for (let clan = 0; clan < factions.length; clan++) {
    const solo = individual[factions[clan]]
    const sheet = solo || portraits, column = solo ? 0 : clan, total = solo ? 1 : 5
    card(1000 + clan, sheet, 320, 432, column, total)
    // Small HUD and council badges show a tighter head-and-shoulders crop.
    card(1060 + clan, sheet, 99, 135, column, total, 1.65)
  }
  savePart('portraits')
  card(1010, valley, 1280, 720)
  savePart('valley')
  for (const [type, base] of [['food', 1020], ['gold', 1030]]) {
    for (const [clan, faction] of factions.entries()) {
      const ctx = createCanvas(40, 40).getContext('2d')
      drawResource(ctx, faction, type, 20, 20, 40)
      emit(base + clan, ctx)
    }
  }
  // Five resources, catapult, valley and trees. Per clan: 8 troops with 5
  // poses each, 13 buildings, 2 portraits and 2 resource icons.
  assert.equal(ids.size, 7 + grove.length + factions.length * (8 * 5 + 13 + 2 + 2))
  savePart('currency')
}

// The native landscape layout reserves eleven slots per clan. Only the farm
// and neutral resources are shared. Bake each clan's masonry, gates and civic
// buildings before applying the player's independently chosen cloth dye.
const land = ['farm','stone','deer','palisade','gate','wall','stonegate','castle','blacksmith','university','monument']
const civicStart = land.indexOf('castle')
function landscape(first, end) {
  for (let clan = 0; clan < factions.length; clan++) {
    for (let kind = first; kind < end; kind++) {
      if (kind < 3 && clan !== 0) continue
      sprite(1300 + clan * land.length + kind, clan, land[kind], 0, 3, {id:2})
    }
  }
}
landscape(0, civicStart)
// Keep both neutral variants past Davis's farm at 1366.
sprite(1377,0,'deer',0,3,{hunted:true})
sprite(1378,0,'deer',0,3,{id:0})
// Three specialists, five poses each, tinted per owner by the native renderer.
for (const [index, [type,variant]] of [['spear','guard'],['archer','crossbow'],['siege','ram']].entries()) {
  for (let pose=0;pose<5;pose++) sprite(1400+index*5+pose,0,type,pose,3,{variant})
}
savePart('land')
landscape(civicStart, land.length)
savePart('civic')
console.log('Wrote native/assets/atlas with', ids.size, 'images in', atlasBytes, 'bytes.')

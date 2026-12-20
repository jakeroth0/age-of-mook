// Bake Quakehorn's shared animation as AOM3 records at two pixels per map pixel.
// The runtime can recolor the cloth and enamel without affecting hot rock or brass.
import assert from 'node:assert/strict'
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { createCanvas, loadImage } from '@napi-rs/canvas'
import { ARMIES, PALETTE } from '../../public/game/colors.js'
import { installQuakehorn, quakeTile, QUAKE_FRAMES, QUAKE_WIDTH as width, QUAKE_HEIGHT as height, QUAKE_X as ax, QUAKE_Y as ay } from '../../public/game/quake-art.js'

const owner = PALETTE.indexOf(ARMIES.josh)
installQuakehorn(await loadImage(fileURLToPath(new URL('../../public/quake.webp',import.meta.url))),createCanvas)
const patchBytes = 2 + PALETTE.length * 3
const records = []

function paint(frame, dye) {
  return quakeTile(dye,frame).getContext('2d')
}

for (let frame = 0; frame < QUAKE_FRAMES; frame++) {
  const id = 950 + frame
  const base = paint(frame, PALETTE[owner])
  const pixels = base.getImageData(0, 0, width, height).data
  let left = width, right = -1, top = height, bottom = -1
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (!pixels[(y * width + x) * 4 + 3]) continue
      left = Math.min(x, left)
      right = Math.max(x, right)
      top = Math.min(y, top)
      bottom = Math.max(y, bottom)
    }
  }
  const w = right - left + 1, h = bottom - top + 1
  assert(w > 0 && h > 0 && w * h <= 65535, 'Invalid patch index range ' + id)
  assert(left > 0 && right < width - 1 && top > 0 && bottom < height - 1,
    'Sprite clipped ' + id + ' at ' + [left, right, top, bottom])
  const images = PALETTE.map((dye, i) => (i === owner ? base : paint(frame, dye))
    .getImageData(left, top, w, h).data)
  const body = images[owner]
  const patches = Buffer.allocUnsafe(w * h * patchBytes)
  let pos = 0
  for (let i = 0; i < body.length; i += 4) {
    if (!images.some(v => v[i] !== body[i] || v[i+1] !== body[i+1] || v[i+2] !== body[i+2])) continue
    pos = patches.writeUInt16LE(i / 4, pos)
    for (const v of images) {
      assert.equal(v[i+3], body[i+3], 'Dye changed opacity ' + id)
      patches[pos++] = v[i]
      patches[pos++] = v[i+1]
      patches[pos++] = v[i+2]
    }
  }
  assert(pos > 0, 'Missing team colors ' + id)
  const header = Buffer.alloc(13)
  for (const [i, n] of [id, w, h, ax - left, ay - top].entries()) header.writeInt16LE(n, i * 2)
  header[10] = owner
  header.writeUInt16LE(pos / patchBytes, 11)
  records.push(header, Buffer.from(body), Buffer.from(patches.subarray(0, pos)))
}
const atlas = Buffer.concat(records)
writeFileSync(new URL('../assets/atlas/quake.bin', import.meta.url), atlas)
console.log('Quakehorn', QUAKE_FRAMES, 'poses,', atlas.length, 'bytes')

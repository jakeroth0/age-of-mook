import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { clans } from '../public/game/lineups.js'
import { PATHS, RESEARCH } from '../public/game/paths.js'
import { POWERS, TYPES } from '../public/game/sim.js'
import { ARMIES, colorName } from '../public/game/colors.js'
import { currency, food } from '../public/game/currency.js'

const guide = readFileSync(new URL('../docs/CLANS.md', import.meta.url), 'utf8')
const profiles = new Map(guide.split(/^## /m).slice(1).map(section => {
  const [name, ...body] = section.split(/\r?\n/)
  return [name, body.join(' ')]
}))

test('clan guide lists the actual default colors, roles, resources and powers', () => {
  const rows = guide.split(/\r?\n/).filter(line => line.startsWith('| Mook '))
    .map(row => row.slice(1, -1).split('|').map(cell => cell.trim()))
  const expected = Object.entries(clans).map(([key, clan]) => [
    clan.name, clan.role, colorName(ARMIES[key]) + ' ' + ARMIES[key].toUpperCase(),
    food(key).name, currency(key).ticker, POWERS[key].name
  ])
  assert.deepEqual(rows, expected)
})

test('every clan has its own profile with the right interests, trait, power and unique units', () => {
  // Pick recognizable callbacks from the bios without freezing the full text.
  const interests = {
    mooks: ['Penny board', 'Eagles', 'Star Trek', 'microcontrollers'],
    burd: ['Florida', 'fishing routes', 'Oil & Gas'],
    mooch: ['Chicago Bears', 'buttered noodles', 'parade'],
    salmon: ['piano', 'donkey', 'glasses', 'game night'],
    husky: ['camera', 'climbing rope', 'deck of spells', 'CDs'],
    josh: ['Hokie', 'Cavalier', 'gaming laptop', 'terrier'],
    davis: ['Army', 'ROTC', 'golf', 'MREs']
  }
  for (const [key, clan] of Object.entries(clans)) {
    const profile = profiles.get(clan.name)
    assert.ok(profile, 'Missing profile for ' + clan.name)
    for (const detail of interests[key]) {
      assert.ok(clan.bio.includes(detail), clan.name + ' roster is missing ' + detail)
    }
    const names = Object.values(clan.units).map(([name]) => name)
    for (const detail of [...interests[key], clan.trait, POWERS[key].name, ...names]) {
      assert.ok(profile.includes(detail), clan.name + ' guide is missing ' + detail)
    }
  }
})

test('the same lobby line identifies each clan in the guide and both games', () => {
  const desktop = readFileSync(new URL('../public/game/main.js', import.meta.url), 'utf8')
  const native = readFileSync(new URL('../native/src/ui/heraldry.rs', import.meta.url), 'utf8')
  const traits = native.match(/const TRAIT:[^=]*=\s*\[([^\]]*)\]/)[1]
  assert.deepEqual(Array.from(traits.matchAll(/"([^"]+)"/g), m => m[1]), Object.values(clans).map(c => c.trait))
  const captions = native.match(/const FLAVOR:[^=]*=\s*\[([^\]]*)\]/)[1]
  const lines = Array.from(captions.matchAll(/"([^"]+)"/g), match => match[1])
  assert.equal(lines.length, Object.keys(clans).length)
  for (const [index, key] of Object.keys(clans).entries()) {
    const caption = lines[index]
    const profile = profiles.get(clans[key].name)
    assert.ok(profile.includes('“' + caption + '”'), key + ' guide caption')
    assert.equal(desktop.match(new RegExp(key + String.raw`\s*:\s*['"]([^'"]+)['"]`))[1], caption, key)
  }
})

test('all age paths unlock the documented projects at the listed buildings and fees', () => {
  const price = item => item.food + ' food + ' + item.gold + ' gold'
  const ages = { 2: TYPES.age, 3: TYPES.age3, 4: TYPES.age4 }
  for (const [key, routes] of Object.entries(PATHS)) {
    const shortName = clans[key].name.replace(/^Mook /, '')
    for (const [age, advance] of Object.entries(ages)) {
      const cells = routes[age].map(path => {
        const item = RESEARCH[path.unlock]
        const fees = '| ' + advance.name + ' | ' + price(advance) + ' | ' + price(item) + ' |'
        assert.ok(guide.includes(fees), fees)
        return path.name + ' → ' + item.name + ' (' + TYPES[item.building].name + ')'
      })
      const row = '| ' + [shortName, advance.name.slice(4), ...cells].join(' | ') + ' |'
      assert.ok(guide.includes(row), row)
    }
  }
  const pantry = PATHS.mooch[2].find(path => path.name === 'Pantry Wing')
  const presses = RESEARCH[pantry.unlock]
  assert.ok(guide.includes(pantry.name + ' brings in ' + pantry.value + ' food every 10 seconds'))
  assert.ok(guide.includes('to ' + (pantry.value + presses.value) + ' food every 10 seconds'))
  assert.ok(guide.includes('farm costs ' + TYPES.farm.wood + ' wood'))
})

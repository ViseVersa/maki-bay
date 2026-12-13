'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const vm = require('node:vm')

const ctx = vm.createContext({})
vm.runInContext(readFileSync(require.resolve('../www/js/weekly.js'), 'utf8'), ctx)
const state = (...args) => structuredClone(ctx.Weekly.state(...args))
const add = (...args) => [...ctx.Weekly.add(...args)]
const monday = '2026-12-14'
const weekDate = n => new Date(Date.UTC(2026, 11, 14 + n * 7)).toISOString().slice(0, 10)

test('the full week shares one UTC Monday, including across year boundaries and leap day', () => {
  const data = {}
  assert.deepEqual(state(data, monday), {
    key: monday, count: 0, index: 0, claimed: 0, end: '2026-12-21'
  })
  assert.equal(data.charm, -1)
  assert.equal(data.charms.length, 0)
  assert.deepEqual(state(data, '2026-12-20'), state(data, monday))
  assert.deepEqual(state(data, '2027-01-03'), state(data, '2026-12-28'))
  assert.equal(state(data, '2027-01-03').end, '2027-01-04')
  assert.equal(state(data, '2028-02-29').key, '2028-02-28')
  assert.equal(state(data, '2028-02-29').end, '2028-03-06')
  assert.throws(() => state(data, '2026-02-29'), /YYYY-MM-DD/)
})

test('milestones fire once at each threshold, including after a saved profile is loaded', () => {
  const data = { magnets: 2, plates: 3, coins: 75 }
  assert.deepEqual(add(data, monday, 4), [])
  assert.deepEqual(add(data, monday, 1), ['1 magnet'])
  assert.deepEqual(add(data, monday, 6), [])
  assert.equal(state(data, monday).claimed, 1)
  const saved = JSON.parse(JSON.stringify(data))
  assert.deepEqual(add(saved, '2026-12-15', 1), ['1 plate'])
  assert.equal(state(saved, monday).claimed, 2)
  assert.deepEqual(add(saved, '2026-12-20', 12), ['New charm'])
  assert.deepEqual(add(saved, '2026-12-20', 3), [])
  assert.equal(state(saved, monday).claimed, 3)
  assert.equal(state(saved, monday).count, 27)
  assert.equal(saved.magnets, 3)
  assert.equal(saved.plates, 4)
  assert.equal(saved.coins, 75)
  assert.deepEqual(saved.charms, [0])
  assert.equal(saved.charm, 0)
})

test('all nine charms rotate, duplicates pay coins and equipment choices persist', () => {
  const data = { charm: null, charms: [], coins: 150 }
  for (let i = -1; i < 8; i++) {
    assert.deepEqual(add(data, weekDate(i), 24), ['1 magnet', '1 plate', 'New charm'])
    assert.equal(data.charm, 8)
    assert.equal(data.charms.length, i + 2)
  }
  assert.deepEqual(data.charms, [8, 0, 1, 2, 3, 4, 5, 6, 7])
  data.charm = 3
  assert.deepEqual(add(data, weekDate(8), 25), ['1 magnet', '1 plate', '100 coins'])
  assert.deepEqual(add(data, weekDate(8), 25), [])
  assert.equal(data.coins, 250)
  assert.equal(data.charm, 3)
  assert.equal(data.charms.length, 9)
})

test('previewing a new week preserves the save, and clock rollback cannot replay grants', () => {
  const data = { charm: -1, charms: [6] }
  add(data, monday, 12)
  const before = structuredClone(data)
  assert.equal(state(data, weekDate(1)).count, 0)
  assert.equal(state(data, weekDate(1)).claimed, 0)
  assert.deepEqual(structuredClone(data), before)
  assert.deepEqual(add(data, weekDate(1), 24), ['1 magnet', '1 plate', 'New charm'])
  assert.equal(data.charm, -1)
  const after = structuredClone(data)
  assert.deepEqual(add(data, monday, 24), [])
  assert.deepEqual(structuredClone(data), after)
})

test('empty or malformed tip deltas do not change progress or grant rewards', () => {
  const data = {}
  add(data, monday, 4)
  const before = structuredClone(data)
  for (const tips of [0, -1, '5', 1.5, NaN, Infinity, undefined]) {
    assert.deepEqual(add(data, monday, tips), [])
  }
  assert.deepEqual(structuredClone(data), before)
})

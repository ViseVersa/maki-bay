'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { names, rules, generate, capacity, status, pick, undo, extend, magnet } =
  require('../www/js/engine.js')

// Check the actual player-facing moves. No rewinding, boosters or access
// to the generator's internal stream is needed to clear a fresh board.
function playWitness(level, day = '') {
  const id = day || 'level ' + level
  const { board: b, path } = generate(level, day)
  const spec = rules(level, day)
  assert.equal(b.goal, spec.count, id)
  assert.equal(b.lanes.length, spec.lanes, id)
  const inventory = Array(names.length).fill(0)
  for (const lane of b.lanes) {
    assert.ok(!lane[0]?.cover, id)
    for (let i = 0; i < lane.length; i++) {
      const piece = lane[i]
      assert.ok(Number.isInteger(piece.k) && names[piece.k], id)
      inventory[piece.k]++
      if (piece.pair) {
        assert.ok(spec.paired && lane[i+1] && !lane[i+1].pair && !lane[i+1].cover, id)
      }
      if (piece.cover) assert.ok(spec.covered, id)
    }
  }
  assert.equal(inventory.reduce((a, b) => a + b, 0), 3 * b.goal, id)
  assert.ok(inventory.every(n => n % 3 === 0), id)
  let loaded = 0
  for (const col of path) {
    assert.equal(status(b), 'playing', id)
    const first = b.lanes[col][0]
    assert.ok(first, id)
    const events = pick(b, col)
    assert.equal(events[0].k, first.k, id)
    loaded += first.pair ? 2 : 1
    assert.equal(loaded, b.belt.length + b.matches.length * 3, id)
    assert.ok(b.peak < capacity(b), id)
    assert.ok(b.belt.every(k => b.belt.filter(x => x === k).length < 3), id)
  }
  assert.equal(status(b), 'won', id)
  assert.equal(b.moves, path.length, id)
  assert.ok(!b.assisted && !b.extra, id)
  assert.ok(b.lanes.every(l => !l.length) && !b.belt.length, id)
  assert.ok(b.tips >= 0 && b.tips <= b.goal, id)
  for (const k of b.matches) inventory[k] -= 3
  assert.ok(inventory.every(n => n === 0), id)
}

test('first 1,000 campaign boards can be cleared with regular picks', () => {
  for (let level = 1; level <= 1000; level++) playWitness(level)
})

test('every daily board in a leap year is solvable, including February 29', () => {
  for (let d = 1; d <= 366; d++) {
    playWitness(1, new Date(Date.UTC(2028, 0, d)).toISOString().slice(0, 10))
  }
})

test('replays reproduce the same deal and daily layouts ignore campaign progress', () => {
  assert.deepEqual(generate(28), generate(28))
  const a = generate(1, '2028-02-29')
  const b = generate(37, '2028-02-29')
  assert.deepEqual(a.board.lanes, b.board.lanes)
  assert.deepEqual(a.path, b.path)
  assert.notDeepEqual(a.board.lanes, generate(1, '2028-03-01').board.lanes)
})

test('the opening salmon triple earns a tip and undo restores the exact prior state once', () => {
  const { board: b } = generate(1)
  pick(b, 0)
  pick(b, 2)
  const before = structuredClone({ ...b, previous: null })
  const events = pick(b, 4)
  assert.deepEqual(events.map(e => e.kind), ['load', 'serve'])
  assert.deepEqual(events[1].before, [0, 0, 0])
  assert.equal(events[1].bonus, true)
  assert.equal(b.tips, 1)
  assert.deepEqual(b.belt, [])
  assert.equal(undo(b), true)
  assert.deepEqual(b, before)
  assert.equal(undo(b), false)
  assert.deepEqual(pick(b, 4), events)
})

// Tiny endgames keep edge cases independent of level tuning.
function endgame(belt, rows) {
  const lanes = rows.map(row => row.map(v => typeof v === 'number' ? { k: v } : v))
  const goal = (belt.length + lanes.flat().length) / 3
  assert.ok(Number.isInteger(goal))
  return { ...generate(1).board, lanes, slots: 5, belt, peak: belt.length, goal }
}

test('a skewer can serve twice in one move even if the first piece takes the final slot', () => {
  const b = endgame([0, 1, 1, 0], [[{ k: 0, pair: true }, 1]])
  const events = pick(b, 0)
  assert.deepEqual(events.map(e => e.kind), ['load', 'serve', 'load', 'serve'])
  assert.deepEqual(events[2].before, [1, 1])
  assert.equal(b.moves, 1)
  assert.deepEqual(b.matches, [0, 1])
  assert.equal(status(b), 'won')
  assert.equal(undo(b), false)
  assert.equal(extend(b), false)
  assert.deepEqual(magnet(b), [])
  assert.deepEqual(pick(b, 0), [])
})

test('a jam interrupts a skewer, blocks input and can be undone without losing an extra slot', () => {
  const b = endgame([0, 0, 1, 1], [[{ k: 2, pair: true }, 1], [2, 0, 2]])
  const before = structuredClone(b)
  assert.equal(pick(b, 0).length, 1)
  assert.equal(status(b), 'jam')
  assert.deepEqual(b.lanes[0], [{ k: 1 }])
  const jammed = structuredClone(b)
  assert.deepEqual(pick(b, 1), [])
  assert.deepEqual(b, jammed)
  assert.equal(undo(b), true)
  assert.deepEqual(b, before)
  pick(b, 0)
  assert.equal(extend(b), true)
  assert.equal(status(b), 'playing')
  assert.equal(capacity(b), 6)
  assert.equal(extend(b), false)
  assert.equal(undo(b), true)
  assert.deepEqual(b, { ...before, extra: true, assisted: true })
  assert.equal(pick(b, 0).length, 3)
  assert.deepEqual(b.matches, [1])
})

test('magnet favors a belt pair, unties its buried partner and clears the jam', () => {
  const b = endgame([1, 1, 2, 2], [[0], [{ k: 0, pair: true }, 1], [2, 0]])
  pick(b, 0)
  assert.equal(status(b), 'jam')
  const events = magnet(b)
  assert.deepEqual(events[0], { kind: 'pull', k: 1, c: 1, row: 1 })
  assert.equal(events[1].kind, 'serve')
  assert.equal(b.lanes[1][0].pair, false)
  assert.equal(status(b), 'playing')
  assert.deepEqual(b.belt, [0, 2, 2])
  assert.equal(b.assisted, true)
  assert.equal(undo(b), false)
  for (const col of [1, 2, 2]) pick(b, col)
  assert.equal(status(b), 'won')
})

test('with only singles, magnet fetches the nearest matching pieces first', () => {
  const b = endgame([0, 1, 2], [[1, 1, 0], [2, { k: 0, pair: true }, 2]])
  const events = magnet(b)
  assert.deepEqual(events.slice(0, 2), [
    { kind: 'pull', k: 0, c: 1, row: 1 },
    { kind: 'pull', k: 0, c: 0, row: 2 }
  ])
  assert.deepEqual(b.belt, [1, 2])
  assert.deepEqual(b.lanes[1].map(d => d.k), [2, 2])
  assert.ok(b.lanes[1].every(d => !d.pair))
  assert.equal(b.tips, 1)
  assert.equal(b.moves, 1)
})

test('empty lanes, invalid columns and an empty-belt magnet are harmless', () => {
  const b = endgame([], [[], [0, 0, 0]])
  const before = structuredClone(b)
  for (const col of [-1, 0, 2]) assert.deepEqual(pick(b, col), [])
  assert.deepEqual(magnet(b), [])
  assert.deepEqual(b, before)
})

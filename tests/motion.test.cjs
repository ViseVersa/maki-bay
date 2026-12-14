'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { generate, pick, magnet, undo, status } = require('../www/js/engine.js')
const { Motion, slot } = require('../www/js/motion.js')

function checkSettled(motion, board, now) {
  motion.advance(now + 2500)
  assert.deepEqual(motion.groups, [])
  assert.deepEqual(motion.shifts, [])
  assert.deepEqual(motion.line.map(p => p.k), board.belt)
  motion.line.forEach((p, i) => {
    assert.equal(slot(p, now + 2500), i)
    assert.equal(p.source, undefined)
    assert.deepEqual(p.moves, [])
  })
}

test('rapid and uneven taps keep the conveyor aligned with the committed board', () => {
  for (let level = 1; level <= 32; level++) {
    const { board, path } = generate(level)
    const motion = new Motion()
    let now = 10000
    motion.clear(board.belt, now, true)
    for (const c of path) {
      now += level % 2 ? 32 : [16, 85, 52, 330, 510][board.moves % 5]
      const events = pick(board, c)
      const duration = motion.add(events, now)
      assert.ok(duration > 0 && duration < 2500, 'unbounded animation backlog')
      assert.deepEqual(motion.line.map(p => p.k), board.belt)
      for (const p of motion.line) assert.ok(Number.isFinite(slot(p, now)))
      const serves = events.filter(e => e.kind === 'serve')
      for (const [i, event] of serves.entries()) {
        const group = motion.groups.at(i - serves.length)
        assert.equal(group.bonus, event.bonus)
        assert.deepEqual(group.pieces.map(p => p.k), [event.k, event.k, event.k])
        assert.ok(group.pieces.every(p => p.land <= group.at))
      }
    }
    assert.equal(status(board), 'won')
    checkSettled(motion, board, now)
  }
})

test('one linked tap schedules two separate triples without reusing pieces', () => {
  // Build a six-piece endgame without depending on the campaign difficulty curve.
  const board = { ...generate(1).board, goal: 2, belt: [0, 3, 0, 3],
    lanes: [[{ k: 0, pair: true }, { k: 3 }]] }
  const motion = new Motion()
  motion.clear(board.belt, 1000)
  motion.add(pick(board, 0), 1016)
  assert.deepEqual(motion.line, [])
  assert.deepEqual(motion.groups.map(g => g.pieces.map(p => p.k)), [[0, 0, 0], [3, 3, 3]])
  const [first, second] = motion.groups
  assert.ok(first.at < second.at)
  assert.equal(new Set([...first.pieces, ...second.pieces]).size, 6)
  checkSettled(motion, board, 1016)
})

test('magnet pulls complete an existing flight exactly once', () => {
  const { board } = generate(1)
  const motion = new Motion()
  motion.add(pick(board, 0), 1000)
  const original = motion.line[0]
  motion.add(magnet(board), 1032)
  assert.equal(motion.groups.length, 1)
  const pieces = motion.groups[0].pieces
  assert.equal(pieces[0], original)
  assert.equal(pieces.filter(p => p.source.magnet).length, 2)
  assert.equal(new Set(pieces).size, 3)
  checkSettled(motion, board, 1032)
})

test('undo cancels a pending serve and reseats the original plates', () => {
  const { board } = generate(1)
  const motion = new Motion()
  let now = 1000
  for (const c of [0, 2, 4]) motion.add(pick(board, c), now += 32)
  assert.equal(motion.groups.length, 1)
  assert.ok(undo(board))
  motion.clear(board.belt, now)
  assert.equal(motion.groups.length, 0)
  assert.equal(motion.shifts.length, 0)
  assert.deepEqual(motion.line.map(p => p.k), [0, 0])
  checkSettled(motion, board, now)
})

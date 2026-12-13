'use strict'

const test = require('node:test')
const assert = require('node:assert/strict')
const { readFileSync } = require('node:fs')
const vm = require('node:vm')
const game = require('../www/js/engine.js')

function loadScript(name) {
  const filename = require.resolve('../www/js/' + name + '.js')
  return new vm.Script(readFileSync(filename, 'utf8'), { filename })
}

const integrations = loadScript('integrations')
const weekly = loadScript('weekly')
const profile = loadScript('profile')

// Each launch runs the actual browser entry points in a fresh JS realm. Only
// local storage, the clock, and the explicitly supplied SDK mocks survive.
function device(overrides = {}) {
  const disk = new Map()
  let now = Date.parse('2026-12-28T12:00:00Z')
  let counter = 0
  const localStorage = {
    getItem: key => disk.get(key) ?? null,
    setItem(key, value) {
      if (this.full) throw new Error('quota exceeded')
      disk.set(key, value)
    }
  }
  class Clock extends Date {
    constructor(...args) { super(...(args.length ? args : [now])) }
    static now() { return now }
  }
  return {
    localStorage,
    advance(days = 1) { now += days * 86400000 },
    launch() {
      const ctx = vm.createContext({
        Maki: game, Date: Clock, localStorage,
        crypto: { randomUUID: () => 'event-' + (++counter) },
        Capacitor: { getPlatform: () => 'android' }
      })
      ctx.window = ctx
      integrations.runInContext(ctx)
      weekly.runInContext(ctx)
      Object.assign(ctx.MakiServices, overrides)
      profile.runInContext(ctx)
      return ctx.Profile
    }
  }
}

function events(p, name) {
  return p.exportLog().split('\n').map(line => JSON.parse(line)).filter(e => e.name === name)
}

function clearBoard(p) {
  const b = p.board()
  const { path } = game.generate(b.level, b.day)
  for (const col of path.slice(b.moves)) game.pick(b, col)
  assert.equal(game.status(b), 'won')
  assert.equal(p.complete(), true)
  return b
}

test('install attribution, settings and a partial board survive a fresh launch', () => {
  const d = device({ attribution: () => ({ country: 'US', campaign: 'rescue' }) })
  const p = d.launch()
  assert.equal(p.complete(), false)
  game.pick(p.board(), 0)
  p.data.sound = false
  assert.equal(p.save(), true)
  const reloaded = d.launch()
  assert.deepEqual(structuredClone(reloaded.data), structuredClone(p.data))
  const installs = events(reloaded, 'install')
  assert.equal(installs.length, 1)
  assert.equal(installs[0].user, p.data.user)
  assert.equal(installs[0].country, 'US')
  assert.equal(installs[0].campaign, 'rescue')
  assert.equal(installs[0].platform, 'android')
  reloaded.restart()
  assert.deepEqual(structuredClone(d.launch().board()), game.generate(1).board)
  assert.equal(events(reloaded, 'retry').length, 1)
})

test('a restored win screen cannot grant twice, restart or abandon the summary for a daily', () => {
  const d = device()
  let p = d.launch()
  for (let level = 1; level <= 5; level++) {
    const { coins, stars } = p.data
    if (level === 5) assert.ok(game.extend(p.board()))
    const b = clearBoard(p)
    const income = (level === 5 ? 50 : 25) + b.tips * 5
    assert.equal(p.data.coins, coins + income)
    assert.equal(p.data.stars, stars + (b.assisted ? 1 : 2) + Number(b.tips >= 2))
    assert.equal(p.data.level, level + 1)
    const snapshot = structuredClone(p.data)
    p = d.launch()
    assert.equal(p.complete(), false)
    assert.equal(p.beginDaily(), false)
    p.restart()
    assert.deepEqual(structuredClone(p.data), snapshot)
    assert.equal(events(p, 'win').length, level)
    p.next()
    p.next()
    assert.equal(p.board().level, level + 1)
    assert.equal(p.data.result, null)
  }
})

test('earned dish counts unlock each milestone only once across reloads', () => {
  const d = device()
  const p = d.launch()
  const b = clearBoard(p)
  for (let k = 0; k < game.names.length; k++) {
    assert.equal(p.data.dishes[k], b.matches.filter(id => id === k).length)
  }
  const coins = p.data.coins
  p.data.dishes[0] = 3
  assert.equal(p.claim(0), 20)
  const saved = d.launch()
  assert.equal(saved.claim(0), false)
  assert.equal(saved.target(0), 12)
  saved.data.dishes[0] = 12
  assert.equal(saved.claim(0), 30)
  assert.equal(saved.claim(0), false)
  assert.equal(d.launch().data.coins, coins + 50)
  assert.equal(events(saved, 'dish_reward').length, 2)
})

test('daily wins preserve the campaign and pay the seven-clear bonus once across a year change', () => {
  const d = device()
  let p = d.launch()
  game.pick(p.board(), 0)
  const main = structuredClone(p.board())
  const { plates, magnets } = p.data
  let weeklyPlates=0,weeklyMagnets=0
  for (let i = 1; i <= 8; i++) {
    const { coins } = p.data
    assert.equal(p.beginDaily(), true)
    assert.equal(p.board().day, p.today())
    game.pick(p.board(), game.generate(1, p.today()).path[0])
    p.save()
    p = d.launch()
    assert.equal(p.board().moves, 1)
    const b = clearBoard(p)
    assert.equal(p.data.coins, coins + 100 + 5 * b.tips)
    assert.equal(p.data.lastWin, p.today())
    assert.equal(p.data.dailyCount, i)
    if(p.data.result.prizes.includes('1 plate'))weeklyPlates++
    if(p.data.result.prizes.includes('1 magnet'))weeklyMagnets++
    assert.equal(p.data.plates, plates + weeklyPlates + (i >= 7 ? 3 : 0))
    assert.equal(p.data.magnets, magnets + weeklyMagnets + (i >= 7 ? 3 : 0))
    p = d.launch()
    assert.equal(p.complete(), false)
    p.next()
    assert.equal(p.beginDaily(), false)
    assert.equal(p.data.level, 1)
    assert.deepEqual(structuredClone(p.board()), main)
    d.advance()
  }
  d.advance(-3)
  assert.equal(p.beginDaily(), false)
})

const pack = { sku: 'bay.coins500', transactionId: 'sale1', verified: true, usd: 1.99 }

test('the free retry plate needs a repeat jam and never spends stock or coins', () => {
  const d = device()
  const p = d.launch()
  p.data.level=3
  p.data.main=game.generate(3).board
  const {coins,plates}=p.data
  for (let attempt=0;attempt<2;attempt++) {
    for (let i=0;i<6;i++) game.pick(p.board(),0)
    assert.equal(game.status(p.board()),'jam')
    p.restart(true)
    assert.equal(p.board().extra,attempt===1)
    assert.equal(p.data.coins,coins)
    assert.equal(p.data.plates,plates)
  }
  const saved=d.launch()
  assert.equal(saved.board().assisted,true)
  assert.equal(saved.board().moves,0)
  assert.equal(game.capacity(saved.board()),7)
})

test('offline SDKs and invalid sale records cannot grant coins or entitlements', async () => {
  const p = device({
    attribution() { throw new Error('offline') },
    async track() { throw new Error('offline') }
  }).launch()
  assert.equal(events(p, 'install')[0].country, 'unknown')
  const before = structuredClone(p.data)
  assert.equal(await p.reward('extra_plate'), false)
  for (const changes of [{ verified: false }, { transactionId: '' }, {transactionId:'  '}, { sku: 'unknown' },
                         { usd: 0 }, { usd: -1 }, { usd: NaN }, { usd: '1.99' }]) {
    assert.equal(await p.credit({ ...pack, ...changes }), false)
  }
  assert.equal(await p.credit(null), false)
  assert.equal(await p.credit(pack, true), false)
  assert.deepEqual(structuredClone(p.data), before)
  assert.equal(events(p, 'purchase').length, 0)
})

test('a purchase survives an acknowledgment outage without duplicating coins or revenue', async () => {
  let attempts = 0
  const d = device({ async acknowledge(id) {
    assert.equal(id, pack.transactionId)
    if (++attempts === 1) throw new Error('offline')
  } })
  const p = d.launch()
  const coins = p.data.coins
  await assert.rejects(p.credit(pack), /offline/)
  const saved = d.launch()
  assert.equal(await saved.credit(pack), false)
  assert.equal(saved.data.coins, coins + 500)
  assert.equal(attempts, 2)
  assert.deepEqual(events(saved, 'purchase').map(e => e.usd), [pack.usd])
})

test('a storage failure rolls back the sale and leaves it available for redelivery', async () => {
  const acks = []
  const d = device({ acknowledge: id => acks.push(id) })
  const p = d.launch()
  const before = structuredClone(p.data)
  d.localStorage.full = true
  await assert.rejects(p.credit(pack), /save/i)
  assert.equal(p.durable(), false)
  assert.deepEqual(structuredClone(p.data), before)
  assert.equal(events(p, 'purchase').length, 0)
  assert.deepEqual(acks, [])
  d.localStorage.full = false
  assert.equal(await p.credit(pack), true)
  assert.equal(p.durable(), true)
  assert.equal(d.launch().data.coins, before.coins + 500)
  assert.deepEqual(acks, [pack.transactionId])
})

test('a restored cosmetic remains owned with no new purchase revenue', async () => {
  const d = device()
  const restore = { verified: true, sku: 'bay.festival', transactionId: 'owned' }
  assert.equal(await d.launch().credit(restore, true), true)
  const saved = d.launch()
  assert.equal(await saved.credit(restore, true), false)
  assert.deepEqual([...saved.data.owned], ['bay', 'festival'])
  assert.equal(events(saved, 'purchase').length, 0)
})

test('a skipped ad may earn impression revenue, but a late callback cannot affect a new board', async () => {
  const pending = Promise.withResolvers()
  let calls = 0
  const p = device({
    rewardedReady: () => true,
    rewarded(placement, onPaid) {
      if (calls++) return pending.promise
      assert.equal(placement, 'extra_plate')
      onPaid({ impressionId: 'a', usd: 0.005 })
      onPaid({ impressionId: 'a', usd: 0.005 })
      onPaid({ impressionId: 'bad', usd: -1 })
      return { completed: false, rewardId: 'skip' }
    }
  }).launch()
  assert.equal(await p.reward('win_bonus'), false)
  assert.equal(await p.reward('extra_plate'), false)
  assert.deepEqual(events(p, 'ad_impression').map(e => e.usd), [0.005])
  const late = p.reward('extra_plate')
  p.restart()
  pending.resolve({ completed: true, rewardId: 'stale' })
  assert.equal(await late, false)
  assert.equal(p.board().extra, false)
  assert.equal(events(p, 'ad_reward').length, 0)
})

test('malformed reward receipts never grant and paid callbacks deduplicate across launches', async () => {
  const receipts = [
    null, { completed: 'false', rewardId: 'bad' }, { completed: 1, rewardId: 'bad' },
    ...[undefined, '', '   ', 42, {}].map(rewardId => ({ completed: true, rewardId }))
  ]
  const d = device({
    rewardedReady: () => true,
    rewarded(placement, onPaid) {
      for (const impressionId of [null, '', ' ', {}, 1, 'paid', 'paid']) {
        onPaid({ impressionId, usd: 0.018 })
      }
      onPaid({ impressionId: 'zero', usd: 0 })
      return receipts.shift()
    }
  })
  while (receipts.length) {
    const p = d.launch()
    assert.equal(await p.reward('extra_plate'), false)
    assert.equal(p.board().extra, false)
    assert.equal(events(p, 'ad_reward').length, 0)
    assert.deepEqual(events(p, 'ad_impression').map(e => e.usd), [0.018, 0])
  }
})

test('reward persistence failures roll back both slot and victory grants for a safe retry', async () => {
  const d = device({
    rewardedReady: () => true,
    rewarded: async placement => ({ completed: true, rewardId: 'ad-' + placement })
  })
  const p = d.launch()
  for (const placement of ['extra_plate', 'win_bonus']) {
    if (placement === 'win_bonus') clearBoard(p)
    const before = structuredClone(p.data)
    const rewardCount = events(p, 'ad_reward').length
    d.localStorage.full = true
    await assert.rejects(p.reward(placement), /save/i)
    assert.equal(p.durable(), false)
    assert.deepEqual(structuredClone(p.data), before)
    assert.equal(events(p, 'ad_reward').length, rewardCount)
    d.localStorage.full = false
    assert.equal(await p.reward(placement), true)
    assert.equal(p.durable(), true)
    assert.equal(events(d.launch(), 'ad_reward').length, rewardCount + 1)
  }
})

test('an extra plate and a win bonus each require a fresh, completed reward', async () => {
  let id = 'plate'
  const d = device({
    rewardedReady: () => true,
    rewarded: async () => ({ completed: true, rewardId: id })
  })
  const p = d.launch()
  assert.equal(await p.reward('extra_plate'), true)
  assert.equal(await p.reward('extra_plate'), false)
  const saved = d.launch()
  assert.equal(saved.board().extra, true)
  saved.restart()
  assert.equal(await saved.reward('extra_plate'), false)
  assert.equal(saved.board().extra, false)
  clearBoard(saved)
  const { coins, result } = saved.data
  id = 'bonus'
  const outcomes = await Promise.all([saved.reward('win_bonus'), saved.reward('win_bonus')])
  assert.equal(outcomes.filter(Boolean).length, 1)
  const final = d.launch()
  assert.equal(await final.reward('win_bonus'), false)
  assert.equal(final.data.coins, coins + result.income)
  assert.deepEqual(events(final, 'ad_reward').map(e => e.placement), ['extra_plate', 'win_bonus'])
})

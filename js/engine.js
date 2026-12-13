// Pure game rules, shared by the on-device game and the simulation suite.
(function (scope) {
  'use strict'
  const names = ['Salmon', 'Onigiri', 'Tamago', 'Maki', 'Mochi', 'Shrimp', 'Ikura', 'Ube', 'Matcha']
  function rng(seed) {
    let x = seed >>> 0
    return function () {
      x = (Math.imul(1664525, x) + 1013904223) >>> 0
      return x / 4294967296
    }
  }
  function shuffle(a, random) {
    for (let i = a.length - 1; i > 0; --i) {
      const j = Math.floor(random() * (i + 1))
      ;[a[i], a[j]] = [a[j], a[i]]
    }
    return a
  }
  function rules(level, day) {
    const n = day ? 14 + (+day.replaceAll('-', '') % 10) : level
    const hard = n >= 5 && n % 5 === 0
    const rest = n > 5 && n % 5 === 1
    const count = n === 1 ? 8 : n === 2 ? 9 : Math.min(23, 9 + Math.floor(n / 2)) + (hard ? 2 : rest ? -2 : 0)
    return {
      count, slots: hard ? 5 : 6,
      lanes: n >= 4 && n % 6 === 4 ? 4 : 5,
      kinds: Math.min(9, 4 + Math.floor((n + 1) / 3)) - (rest ? 1 : 0),
      covered: n >= 6 && (!rest || n === 6) ? (n >= 17 ? .21 : .12) : 0,
      paired: n >= 10 && !rest ? (hard ? .22 : .13) : 0,
      hard, rest, n
    }
  }
  // Weave triples into a playable stream. Never fill the last plate unless
  // the next piece serves a set. Then deal the stream into FIFO lanes.
  function weave(r, random) {
    const order = [0, 3, 2, 4, 1, 5, 7, 8, 6].slice(0, r.kinds)
    const bag = []
    while (bag.length < r.count) bag.push(...shuffle(order.slice(), random))
    const stream = [], loose = [], counts = Array(9).fill(0)
    for (let t = 0; t < 3 * r.count; t++) {
      const room = r.slots - 1 - counts.reduce((x,y)=>x+y, 0)
      let next
      // Each open triple retains its remaining pieces in loose. Always
      // reserve space for one incomplete pair to grow to a complete set.
      const start = bag.length && t + loose.length < 3 * r.count &&
        room >= 2 && (loose.length === 0 || random() < (r.n < 4 ? .29 : r.n <= 5 ? .70 : .40))
      if (start) {
        next = bag.shift()
        loose.push(next, next)
      } else {
        const choices = loose.map((k,i) => ({k,i})).filter(o => room + counts[o.k] >= 2)
        const pairs = choices.filter(o => counts[o.k] === 2)
        const pool = (room <= 1 && pairs.length) ? pairs : choices
        if (!pool.length) throw new Error('No safe continuation')
        const pick = pool[Math.floor(random() * pool.length)]
        next = loose.splice(pick.i, 1)[0]
      }
      counts[next] = (counts[next] + 1) % 3
      stream.push(next)
    }
    return stream
  }
  function generate(level, day = '') {
    const r = rules(level, day)
    const seed = day ? (+day.replaceAll('-', '') ^ 0x3a12ca) : Math.imul(level, 7919) ^ 0x2333a
    const random = rng(seed)
    const lanes = Array.from({length:r.lanes},()=>[])
    const path = []
    if (!day && level === 1) {
      // A visible first triple and a sequence of reveals you can read ahead.
      const rows = [[0,3,0,4,0],[3,2,4,3,4],[2,0,2,0,3],[4,2,0,4,2],[3,4,3,2]]
      rows.forEach(a=>a.forEach((k,i)=>lanes[i].push({k})))
      path.push(0,2,4, 0,1,3, 2,3,4, 0,1,2, 1,2,3, 0,3,3, 1,4,4, 0,2,1)
    } else {
      const stream = weave(r, random)
      for (let i = 0; i < stream.length;) {
        const min = Math.min(...lanes.map(l=>l.length))
        const eligible = lanes.map((l,c)=>c).filter(c=>lanes[c].length <= min + (r.n < 3 ? 0 : 1))
        const c = eligible[Math.floor(random()*eligible.length)]
        const lane = lanes[c]
        const pair = i + 1 < stream.length && random() < r.paired
        const cover = lane.length > 0 && !lane.at(-1).pair && random() < r.covered
        lane.push({k:stream[i++], pair, cover})
        if (pair) lane.push({k:stream[i++]})
        path.push(c)
      }
    }
    const board = { level, day, lanes, slots:r.slots, goal:r.count, belt:[], matches:[],
      wish:level === 1 && !day ? 0 : lanes.find(l=>l.length)[0].k,
      tips:0, moves:0, peak:0, extra:false, assisted:false, previous:null }
    return {board, path}
  }
  function capacity(b) { return b.slots + Number(b.extra) }
  function status(b) {
    if (b.matches.length === b.goal) return 'won'
    return b.belt.length >= capacity(b) ? 'jam' : 'playing'
  }
  function setWish(b) {
    const foods = b.lanes.filter(l=>l.length).map(l=>l[0].k)
    const available = [...new Set([...foods,...b.belt])]
    if (!available.length) { b.wish = -1; return }
    b.wish = available[(b.moves * 7 + b.matches.length) % available.length]
  }
  function serve(b, k, out) {
    const bonus = b.wish === k
    if (bonus) b.tips++
    out.push({kind:'serve', k, before:b.belt.slice(), bonus})
    b.belt = b.belt.filter(d=>d!==k)
    b.matches.push(k)
    setWish(b)
  }
  function pick(b, column) {
    const lane = b.lanes[column]
    if (status(b) !== 'playing' || !lane?.length) return []
    const out = []
    b.previous = JSON.stringify({...b, previous:null})
    const take = lane[0].pair ? 2 : 1
    b.moves++
    for (let j = 0; j < take; j++) {
      const {k} = lane.shift()
      b.belt.unshift(k)
      out.push({kind:'load', k, column, before:b.belt.slice(1)})
      if (b.belt.filter(x=>x===k).length === 3) serve(b, k, out)
      b.peak = Math.max(b.peak, b.belt.length)
      if (b.belt.length >= capacity(b)) break
    }
    return out
  }
  function undo(b) {
    if (!b.previous || status(b) === 'won') return false
    Object.assign(b, JSON.parse(b.previous))
    return true
  }
  function extend(b) {
    if (b.extra || status(b) === 'won') return false
    b.extra = b.assisted = true
    // Never undo a purchased slot or carry its cost into another attempt.
    if (b.previous) b.previous = JSON.stringify({...JSON.parse(b.previous),extra:true,assisted:true})
    return true
  }
  function magnet(b) {
    if (!b.belt.length || status(b) === 'won') return []
    const out = []
    const k = b.belt.find((v,i)=>b.belt.indexOf(v)!==i) ?? b.belt[0]
    let needed = 3 - b.belt.filter(v=>v===k).length
    // Pull from shallowest reachable depth and untie any affected skewers.
    while (needed--) {
      const loc = b.lanes.map((l,c)=>({c,row:l.findIndex(d=>d.k===k)}))
        .filter(o=>o.row>=0).sort((x,y)=>x.row-y.row)[0]
      const lane = b.lanes[loc.c]
      if (loc.row > 0) lane[loc.row-1].pair = false
      lane.splice(loc.row,1)
      out.push({kind:'pull', k, ...loc})
    }
    b.previous = null
    b.assisted = true
    b.moves++
    serve(b, k, out)
    return out
  }
  const api = {names,rules,generate,capacity,status,pick,undo,extend,magnet}
  if (typeof module !== 'undefined') module.exports = api
  else scope.Maki = api
})(globalThis)


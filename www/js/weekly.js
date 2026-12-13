(function (scope) {
  'use strict'
  // Feature charm zero on Monday, 14 December 2026, then cycle every nine weeks.
  const origin = Date.UTC(2026, 11, 14)
  const week = 7 * 86400000
  const isoDay = ms => new Date(ms).toISOString().slice(0, 10)

  function state(data, dateString) {
    const utc = Date.parse(dateString + 'T00:00:00Z')
    if (!Number.isFinite(utc) || isoDay(utc) !== dateString) throw new RangeError('Expected YYYY-MM-DD')
    const n = Math.floor((utc - origin) / week)
    const start = origin + n * week
    const key = isoDay(start)
    // Older saves have no collection. Viewing another week never resets progress.
    if (!Array.isArray(data.charms)) data.charms = []
    if (data.charm === undefined) data.charm = -1
    const progress = data.weekly?.key === key ? data.weekly : null
    return {
      key, count: progress?.count ?? 0, index: ((n % 9) + 9) % 9,
      claimed: progress?.claimed ?? 0, end: isoDay(start + week)
    }
  }

  // Called once per eligible win, before the profile saves the completed board.
  function add(data, dateString, tips) {
    const s = state(data, dateString)
    if (!Number.isSafeInteger(tips) || tips <= 0 || data.weekly?.key > s.key) return []
    const count = s.count + tips
    const grants = []
    if (count >= 5 && s.claimed < 1) {
      data.magnets = (data.magnets ?? 0) + 1
      grants.push('1 magnet')
    }
    if (count >= 12 && s.claimed < 2) {
      data.plates = (data.plates ?? 0) + 1
      grants.push('1 plate')
    }
    if (count >= 24 && s.claimed < 3) {
      if (data.charms.includes(s.index)) {
        data.coins = (data.coins ?? 0) + 100
        grants.push('100 coins')
      } else {
        if (data.charms.length === 0) data.charm = s.index
        data.charms.push(s.index)
        grants.push('New charm')
      }
    }
    data.weekly = { key: s.key, count, claimed: s.claimed + grants.length }
    return grants
  }

  scope.Weekly = { state, add }
})(globalThis)

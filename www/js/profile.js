(function (scope) {
  'use strict'
  const M = scope.Maki, S = scope.MakiServices
  const ID = 'maki.v1', EVENTS = 'maki.events'
  const today = () => new Date().toISOString().slice(0,10)
  const uid = () => scope.crypto?.randomUUID?.() || Date.now() + '-' + Math.random().toString(36).slice(2)
  function load(key, fallback) {
    try { return JSON.parse(localStorage.getItem(key)) || fallback }
    catch { return fallback }
  }
  const fresh = () => ({
    version:1, user:uid(), coins:100, stars:0, level:1,
    sound:true, haptics:true, reduced:!!scope.matchMedia?.('(prefers-reduced-motion: reduce)').matches,
    dishes:Array(9).fill(0), claims:Array(9).fill(0), dailyCount:0, lastWin:'',
    owned:['bay'], theme:'bay', receipts:[], rewardedIds:[], daily:false, charms:[], charm:-1,
    main:M.generate(1).board, special:null, result:null,
    magnets:2, plates:2, started:false
  })
  let data = load(ID,null)
  if (!data || data.version!==1 || !data.main?.lanes?.length) data = fresh()
  const board = () => data.daily ? data.special : data.main
  let durable = true
  function save() {
    try { localStorage.setItem(ID, JSON.stringify(data)); durable = true }
    catch { durable = false }
    return durable
  }
  const buffer = load(EVENTS,[])
  function log(name, props={}) {
    const row = {...props, id:uid(), at:new Date().toISOString(), user:data.user, name,
      platform:scope.Capacitor?.getPlatform?.() || 'web', version:'1.0.0' }
    buffer.push(row)
    if (buffer.length > 1500) buffer.splice(1, 1)
    try { localStorage.setItem(EVENTS,JSON.stringify(buffer)) } catch {}
    try { Promise.resolve(S.track(row)).catch(()=>{}) } catch {}
  }
  if (!data.started) {
    data.started=true
    save()
    let attrs
    try { attrs = S.attribution() } catch {}
    log('install', {country:attrs?.country || 'unknown', campaign:attrs?.campaign || 'unknown'})
  }
  function context() {
    const b = board()
    return {level:b.level, daily:b.day, moves:b.moves, sets:b.matches.length, assisted:b.assisted, attempt:1+(b.retries||0)}
  }
  function beginDaily() {
    const date = today()
    if (data.lastWin >= date || data.result) return false
    if (data.special?.day !== date) data.special = M.generate(1,date).board
    data.daily = true
    save()
    return true
  }
  function restart(help=false) {
    const b = board()
    if (data.result) return
    const relief = help && M.status(b)==='jam' && b.retries>=1
    log('retry',{...context(),freePlate:!!relief})
    const next=M.generate(b.level,b.day).board
    if(b.retries || M.status(b)==='jam')next.retries=(b.retries||0)+1
    if(relief)M.extend(next)
    data[data.daily?'special':'main'] = next
    save()
  }
  // Commit the result, rewards and level advance in one save. If interrupted
  // while the summary is open, the summary reappears without a second grant.
  function complete() {
    const b=board()
    if (data.result || M.status(b)!=='won') return false
    const daily = !!b.day
    const eligible = !daily || b.day > data.lastWin
    const stars = 1 + Number(!b.assisted) + Number(b.tips>=2)
    const base = daily ? 100 : (b.slots === 5 ? 50 : 25)
    const income = eligible ? base + b.tips * 5 : 0
    if (eligible) {
      data.coins += income
      data.stars += stars
      b.matches.forEach(k=>data.dishes[k]++)
      if (daily) {
        data.lastWin=b.day
        data.dailyCount++
        if (data.dailyCount % 7 === 0) { data.plates+=3; data.magnets+=3 }
      } else data.level++
    }
    const prizes=eligible ? scope.Weekly.add(data,today(),b.tips) : []
    data.result={daily, stars, income, tips:b.tips, level:b.level, bonusTaken:false,prizes}
    log('win',{...context(), stars, income, peak:b.peak})
    save()
    return true
  }
  function next() {
    if (!data.result) return
    if (!data.daily) data.main = M.generate(data.level).board
    else {data.special=null; data.daily=false}
    data.result=null
    save()
  }
  const targets=[3, 12, 40, 100, 250, 500, 1000]
  const target=k=>targets[data.claims[k]] ?? Infinity
  function claim(k) {
    if (!(data.dishes[k]>=target(k))) return false
    const amount = 20 + 10*data.claims[k]++
    data.coins+=amount
    save()
    log('dish_reward',{k,amount})
    return amount
  }
  async function credit(receipt,restore=false) {
    const {sku,transactionId:id,verified,usd} = receipt || {}
    if (verified!==true || typeof id!=='string' || !id.trim() ||
        !['bay.coins500','bay.festival'].includes(sku) ||
        (restore && sku!=='bay.festival') ||
        (!restore && !(Number.isFinite(usd) && usd>0))) return false
    if (data.receipts.includes(id)) {await S.acknowledge(id); return false}
    const old = JSON.stringify(data)
    data.receipts.push(id)
    if (sku==='bay.coins500') data.coins+=500
    else if (!data.owned.includes('festival')) data.owned.push('festival')
    if (!save()) {Object.assign(data, JSON.parse(old)); throw Error('Could not save')}
    if(!restore) log('purchase',{sku,usd})
    await S.acknowledge(id)
    return true
  }
  data.paidIds ||= []
  function paid(p,info) {
    if (typeof info?.impressionId === 'string' && info.impressionId.trim() && !data.paidIds.includes(info.impressionId) && Number.isFinite(info.usd) && info.usd>=0) {
      data.paidIds.push(info.impressionId)
      if(data.paidIds.length>1000) data.paidIds.shift()
      save()
      log('ad_impression',{placement:p, usd:info.usd})
    }
  }
  async function reward(placement) {
    if(!['extra_plate','win_bonus'].includes(placement) || !S.rewardedReady(placement)) return false
    const b=board(), result=data.result
    if (placement==='extra_plate' ? (b.extra || result) : (!result || result.bonusTaken)) return false
    log('ad_opt_in',{placement})
    const receipt = await S.rewarded(placement,info=>paid(placement,info))
    if (receipt?.completed!==true || typeof receipt.rewardId!=='string' || !receipt.rewardId.trim() || data.rewardedIds.includes(receipt.rewardId)
        || b!==board() || result!==data.result) return false
    const old = JSON.stringify(data)
    if(placement==='extra_plate') {
      if(!M.extend(b)) return false
    } else {
      if(result.bonusTaken) return false
      result.bonusTaken = true
      data.coins+=result.income
    }
    data.rewardedIds.push(receipt.rewardId)
    if(!save()) { Object.assign(data,JSON.parse(old)); throw Error('Could not save') }
    log('ad_reward',{placement})
    return true
  }
  scope.Profile={data,save,board,context,log,today,beginDaily,restart,complete,next,
    claim,target,credit,reward,durable:()=>durable,
    exportLog:()=>buffer.map(e=>JSON.stringify(e)).join('\n')}
})(globalThis)


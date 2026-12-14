// Optional Playwright suite. Uses a fresh local browser profile and a controllable
// clock so touch events can overlap even on a slow build agent.
const {chromium}=require('playwright')
const {pathToFileURL}=require('node:url')
const {resolve}=require('node:path')
const assert=require('node:assert/strict')
const game=require('../www/js/engine.js')

async function main() {
  const browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_EXE||undefined})
  try {
    const p=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,reducedMotion:'no-preference'})
    const errors=[]
    p.on('pageerror',error=>errors.push(error.message))
    p.on('console',message=>{if(message.type()==='error')errors.push(message.text())})
    p.setDefaultTimeout(6000)
    const start=Date.UTC(2026,11,14,12)
    await p.clock.install({time:start})
    await p.clock.pauseAt(start+10000)
    const ready=()=>p.locator('#loading').waitFor({state:'hidden'})
    const saved=()=>p.evaluate(()=>JSON.parse(localStorage.getItem('maki.v1')))
    const capture=async()=>p.screenshot({clip:await p.locator('#canvas').boundingBox()})
    const advance=ms=>p.clock.runFor(ms)
    const now=()=>p.evaluate(()=>performance.now())
    async function tap(id) {
      // Resolve the live coordinates for every press, including after resize.
      const rect=await p.locator('[data-id="'+id+'"]').boundingBox()
      assert.ok(rect,'Missing touch target '+id)
      await p.touchscreen.tap(rect.x+rect.width/2,rect.y+rect.height/2)
    }
    const act=id=>p.locator('[data-do="'+id+'"]').first().tap()
    async function check(expected,daily=false) {
      const state=await saved()
      assert.equal(state.daily,daily)
      assert.deepEqual(daily?state.special:state.main,expected)
      assert.equal(await p.locator('#input').evaluate(nav=>nav.inert),false)
      assert.deepEqual(errors,[])
    }
    await p.goto(pathToFileURL(resolve(__dirname,'../www/index.html')).href)
    await ready()
    await advance(64)
    const first=game.generate(1).board
    const started=await now()
    for(const c of [0,2,4]) {
      await tap(c)
      game.pick(first,c)
      await advance(32)
    }
    const elapsed=(await now())-started
    assert.ok(elapsed<200,'Rapid taps exceeded test window')
    await check(first)
    assert.deepEqual(first.matches,[0])
    await tap('undo')
    assert.ok(game.undo(first))
    await advance(1200)
    await check(first)

    // A single sushi on the belt requires two independent magnet pulls.
    await tap(4)
    await advance(48)
    await tap('pause')
    await act('retry')
    await act('restart')
    const campaign=game.generate(1).board
    await check(campaign)
    await tap(0)
    game.pick(campaign,0)
    await advance(48)
    const stock=(await saved()).magnets
    await tap('magnet')
    assert.equal(game.magnet(campaign).filter(e=>e.kind==='pull').length,2)
    await advance(48)
    await tap('daily')
    await act('startDaily')
    const {special}=await saved()
    const daily=game.generate(1,special.day).board
    await check(daily,true)
    await tap(0)
    game.pick(daily,0)
    await advance(32)
    await tap('daily')
    await advance(1400)
    await check(campaign)
    assert.deepEqual((await saved()).special,daily)
    assert.equal((await saved()).magnets,stock-1)

    // The fifth move of level 13 serves both parts of a linked pair.
    const linked=game.generate(13)
    for(const c of linked.path.slice(0,4))game.pick(linked.board,c)
    await p.evaluate(board=>{
      Profile.data.level=board.level
      Profile.data.main=board
      Profile.save()
      View.reset()
    },linked.board)
    const col=linked.path[4]
    assert.equal(game.pick(linked.board,col).filter(e=>e.kind==='serve').length,2)
    await tap(col)
    await advance(96)
    await check(linked.board)
    await p.setViewportSize({width:320,height:568})
    await advance(1200)
    await check(linked.board)
    await tap('pause')
    await act('reduced')
    await act('resume')
    assert.equal((await saved()).reduced,true)
    await tap(linked.path[5])
    game.pick(linked.board,linked.path[5])
    await advance(96)
    await check(linked.board)
    // Compare two frames in this browser session, without a golden screenshot.
    const still=await capture()
    await advance(720)
    assert.ok(still.equals(await capture()),'Reduced motion kept animating after the tap')
    await p.reload()
    await ready()
    await advance(1200)
    await check(linked.board)
    assert.equal((await saved()).reduced,true)
    await tap('undo')
    assert.ok(game.undo(linked.board))
    await advance(160)
    await check(linked.board)
    console.log('Motion smoke test passed ('+elapsed+' ms for three taps, simulated browser time)')
  } finally {await browser.close()}
}

main().catch(error=>{console.error(error);process.exitCode=1})

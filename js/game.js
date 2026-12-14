(function(){
  'use strict'
  const P=Profile,D=P.data,M=Maki,V=View,S=MakiServices
  const $=id=>document.getElementById(id)
  const scrim=$('scrim'), panel=$('dialog'), nav=$('input')
  let screen='', locked=false, audio, lastTap=0, lastTick=0, pending=0, warningTimer, focusOnClose
  const views=[
    ['bay','Morning tide',0,0],
    ['sunset','Maple sunset',140,3],
    ['snow','Snow day',400,22],
    ['festival','Lantern festival',850,55]
  ]
  const pinNames=['Daruma','Sakura','Koi','Lucky cat','Sun fan','Fuji','Crane','Duckling','Lantern']
  const escape=s=>String(s).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
  function art(n,cls='',set='icons'){
    const [x,y,w,h]=V.bounds(set,n)
    const scale=100/Math.max(w,h)
    const mask=set==='charms' && V.pinMask(n)
    const clip=mask?'clip-path:polygon('+mask.map(([u,v])=>u+'% '+v+'%').join(',')+');':''
    const style=clip+'display:block;width:'+w*scale+'%;height:'+h*scale+'%;background-image:url(art/'+set+'.png);'+
      'background-size:'+125400/w+'% '+125400/h+'%;background-position:'+100*x/(1254-w)+'% '+100*y/(1254-h)+'%;'
    return '<i class="art '+cls+'"><i style="'+style+'"></i></i>'
  }
  const btn=(id,text,cls='',disabled=false)=>'<button '+(disabled?'disabled ':'')+'class="btn '+cls+'" data-do="'+id+'">'+text+'</button>'
  const coins=n=>art(5)+n
  const ready=p=>{try{return S.rewardedReady(p)===true}catch{return false}}
  function say(msg){
    clearTimeout(warningTimer)
    $('notice').textContent=msg
    warningTimer=setTimeout(()=>$('notice').textContent='',2100)
  }
  function sound(kind) {
    if(!D.sound || !window.AudioContext)return
    try {
      if(!audio) audio=new AudioContext()
      if(audio.state==='suspended')audio.resume().catch(()=>{})
      const notes={tap:[470],serve:[659,830,988],win:[523,659,784,1047],jam:[350,245],reward:[784,1047],undo:[640,480]}
      const sequence=notes[kind]||notes.tap
      sequence.forEach((f,i)=>{
        const o=audio.createOscillator(),g=audio.createGain(),t=audio.currentTime+i*.074
        o.type=kind==='tap'?'sine':'triangle'
        o.frequency.setValueAtTime(f,t)
        if(kind==='tap')o.frequency.exponentialRampToValueAtTime(f*1.65,t+.058)
        g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(.105,t+.008)
        g.gain.exponentialRampToValueAtTime(.0001,t+(kind==='tap'?.1:.27))
        o.connect(g);g.connect(audio.destination);o.start(t);o.stop(t+.28)
      })
    }catch{}
  }
  function buzz(ms){if(D.haptics && navigator.vibrate)navigator.vibrate(ms)}
  // Only count actual play. Time stops in menus, when hidden or after 25s idle.
  function tick(flush=false) {
    const now=performance.now()
    if(lastTick && lastTap && !document.hidden && !screen && !locked) {
      pending+=Math.max(0,Math.min(3000,Math.min(now,lastTap+25000)-lastTick))
    }
    lastTick=now
    if((flush || pending>=15000)&&pending>=1) {
      P.log('active',{seconds:Math.round(pending)/1000,...P.context()})
      pending=0
    }
    if(flush)lastTap=0
  }
  const engaged=()=>{tick();lastTap=performance.now()}
  function modal(id,title,body,close=true) {
    tick(true)
    if(screen!==id)$('notice').textContent=''
    if(!screen)focusOnClose=document.activeElement
    screen=id
    scrim.hidden=false;nav.inert=true
    panel.innerHTML=(close?'<button aria-label="Close" class="close" data-do="close">×</button>':'')+
      '<div><h1 id="title">'+title+'</h1>'+body+'</div>'
    panel.scrollTop=0;panel.focus({preventScroll:true})
  }
  function dismiss(){
    screen='';scrim.hidden=true;nav.inert=false
    V.refresh()
    if(focusOnClose?.isConnected)focusOnClose.focus({preventScroll:true})
    lastTick=performance.now()
    if(!P.durable())say('Storage full. Progress may not save.')
  }
  function help() {
    modal('help','How to play',
      '<div class="card bodycopy"><div class="center">'+art(0,'big','food').repeat(3)+'</div>'+
      '<p><b>Tap the bright top row.</b> Your sushi slides onto the belt. The next piece moves up.</p><br>'+
      '<p><b>Match three of a kind</b> anywhere on the belt to serve them. Clear every piece before the plates fill.</p><br>'+
      '<p><b>Chef Miso</b> shows a favorite. Serve it next to earn 5 extra coins.</p></div>'+
      '<div class="card bodycopy"><p>Mystery boxes open at the top. Tied pieces go together, one at a time. A full belt stops the pair.</p>'+
      '<p>Use Undo to take back your last tap, a Magnet to finish one set, or a Plate for extra room.</p></div>'+
      btn('close','Got it'))
  }
  function pause() {
    const toggle=(id,label)=>'<div class="row"><b>'+label+'</b><button aria-pressed="'+D[id]+'" class="toggle '+(D[id]?'on':'')+'" data-do="'+id+'">'+(D[id]?'On':'Off')+'</button></div>'
    modal('pause','Maki Bay',
      '<p class="muted">'+(D.daily?'Daily Catch':'Level '+D.level)+' • Paused</p>'+
      '<div class="card" style="display:grid;gap:2cqw">'+ toggle('sound','Sound')+toggle('haptics','Vibration')+toggle('reduced','Reduce motion')+'</div>'+
      btn('resume','Resume')+'<div class="row buttons">'+btn('help','How to play','blue small')+btn('retry','Restart','soft small')+'</div>'+
      (D.daily?btn('leave','Return to levels','soft'):'')+
      '<button data-do="about" class="plain">About &amp; privacy</button>')
  }
  function about(){
    modal('about','Maki Bay',
      '<p>Version 1.0.0</p><p class="card">This offline build keeps progress, settings, and a short play history on this device. It sends no data to a server. Clearing app storage erases this information and your progress.</p>'+
      '<p class="tiny muted">Lilita One and Fredoka are distributed under the SIL Open Font License.</p>'+
      '<div class="row buttons">'+btn('lilita','Lilita One','soft small')+btn('fredoka','Fredoka','soft small')+'</div>'+
      btn('pause','Settings','blue'))
  }
  function jam() {
    const b=P.board()
    const possible=ready('extra_plate')&&!b.extra
    if(possible)P.log('ad_offer',{placement:'extra_plate'})
    modal('jam','Belt full!',
      '<p>Make space to finish the remaining '+(b.goal-b.matches.length)+' sets.</p>'+
      '<div class="card center">'+b.belt.map(k=>art(k,'','food')).join('')+'</div>'+
      btn('undo',art(1)+'Undo last tap','',!b.previous)+
      btn('magnet',art(2)+'Magnet • '+(D.magnets?D.magnets+' left':coins(55)),'blue')+
      (b.extra?'':btn('plate',art(3)+'Extra plate • '+(D.plates?D.plates+' left':coins(75)),'blue'))+
      (possible?btn('adplate','Watch an ad for a plate','soft'):'')+
      (b.retries>=1?btn('easier','Free retry with an extra plate','blue'):'')+
      btn('restart','Try again free','soft')+
      (D.daily?'<button class="plain" data-do="leave">Return to levels</button>':''),false)
  }
  function result() {
    const r=D.result
    const next=views.find(v=>!D.owned.includes(v[0]))
    const ad=!r.bonusTaken&&ready('win_bonus')
    if(ad)P.log('ad_offer',{placement:'win_bonus'})
    modal('result',r.daily?'Catch complete!':'Level '+r.level+' served!',
      '<div class="center stars">'+[1,2,3].map(i=>art(6,'big '+(r.stars<i?'ghost':''))).join('')+'</div>'+
      '<p>'+[P.board().assisted?'Used a boost':'No boosts',r.tips+' chef bonus'+(r.tips===1?'':'es')].join(' • ')+'</p>'+
      '<div class="card"><div class="earn">'+art(5,'big')+'+'+r.income*(r.bonusTaken?2:1)+'</div>'+
      '<p class="tiny muted">One star for clearing, one for no boosts,<br>one for two or more chef bonuses.</p></div>'+
      (r.daily?'<p>'+D.dailyCount+' daily catch'+(D.dailyCount===1?'':'es')+(D.dailyCount%7===0?' • 3 magnets and 3 plates earned!':'')+'</p>':
      next?'<div class="row card"><img width="42%" style="border-radius:2cqw" src="art/'+next[0]+'.png" alt=""><div><b>'+next[1]+'</b><div class="tiny muted">'+
      (D.stars<next[3]?(next[3]-D.stars)+' more stars to unlock':'Available in the shop')+'</div></div></div>':'')+
      weeklyCard(r.prizes)+btn('next',r.daily?'Back to Level '+D.level:'Play Level '+D.level)+
      (ad?btn('adwin','Watch an ad to double coins','blue small'):'')+
      (D.dishes.some((n,i)=>n>=P.target(i))?'<button class="plain" data-do="album">Collect recipe rewards</button>':''),false)
  }
  function daily(){
    const done=D.lastWin>=P.today()
    const stamps=done&&D.dailyCount%7===0?7:D.dailyCount%7
    modal('daily','Daily Catch',
      '<div class="center">'+art(0,'big')+'</div><p>A new puzzle every day at midnight UTC. Your level stays saved.</p>'+
      '<div class="card"><div class="punch">'+Array.from({length:7},(_,i)=>'<span class="'+(i<stamps?'done':'')+'">'+(i<stamps?art(6):i+1)+'</span>').join('')+
      '</div><p style="margin-top:2cqw">Earn 3 magnets and 3 plates for every 7 wins. Missed days keep your stamps.</p></div>'+
      '<div class="earn">'+coins(100)+'</div><p>Plus chef bonuses on your first clear</p>'+
      (done?btn('close','Complete • Back to levels'):btn('startDaily',D.special?.day===P.today()?'Resume catch':'Play daily puzzle'))+
      weeklyCard())
  }
  function weeklyCard(prizes=[]) {
    const s=Weekly.state(D,P.today())
    const msg=prizes.length?'Earned '+prizes.join(' + '):s.count>=24?'Complete • View collection':s.count+' / 24 chef bonuses'
    return '<button class="row card" data-do="charms">'+art(s.index,'charm','charms')+
      '<span class="stack"><b>Weekly '+pinNames[s.index]+'</b><span class="tiny">'+msg+'</span>'+
      '<span class="meter"><i style="width:'+Math.min(100,s.count/24*100)+'%"></i></span></span><b>›</b></button>'
  }
  let charmOrigin=''
  function charms() {
    if(screen!=='charms')charmOrigin=screen
    const s=Weekly.state(D,P.today())
    const until=new Date(s.end+'T00:00:00Z').toLocaleDateString('en-US',{month:'short',day:'numeric',timeZone:'UTC'})
    modal('charms','Lucky charms',
      '<div class="card"><div class="row">'+art(s.index,'big','charms')+
      '<div class="stack"><b>'+pinNames[s.index]+' • '+s.count+' / 24</b><span class="tiny">Next charm on '+until+' at 00:00 UTC</span></div></div>'+
      '<p>Complete puzzles with chef bonuses to collect weekly rewards.</p>'+
      '<div class="row milestones">'+[5,12,24].map((n,i)=>'<span class="'+(s.count>=n?'got':'')+'">'+
        (i<2?art(i+2):art(s.index,'','charms'))+' '+n+'</span>').join('')+'</div></div>'+
      '<div class="grid3">'+pinNames.map((name,i)=>{
        const owned=D.charms.includes(i)
        return '<button class="recipe '+(i===D.charm?'ready':'')+'" data-do="pin'+i+'" '+(owned?'':'disabled')+'>'+
        art(i,'big '+(owned?'':'ghost'),'charms')+'<b>'+name+'</b></button>'
      }).join('')+'</div><p class="tiny">Tap a collected charm to hang it in the shop. Tap again to remove it. Repeat prizes give 100 coins.</p>'+btn('close','Done'))
  }
  function album() {
    modal('album','Recipe book',
      '<p>Every set you serve in a won puzzle counts toward a recipe reward.</p>'+
      '<div class="grid3">'+M.names.map((name,k)=>{
        const count=D.dishes[k],goal=P.target(k),can=count>=goal
        return '<button class="recipe '+(can?'ready':'')+'" data-do="recipe'+k+'" '+(can?'':'disabled')+'>'+
          art(k,'big '+(count?'':'ghost'),'food')+'<b>'+name+'</b><span class="tiny">'+(can?'Collect '+(20+10*D.claims[k]):count+' / '+(goal===Infinity?'Max':goal))+'</span></button>'
      }).join('')+'</div><div class="center">'+coins(D.coins)+' &nbsp; '+art(6)+D.stars+'</div>'+weeklyCard()+btn('close','Done'))
  }
  function shop(){
    const balance='<div class="center">'+coins(D.coins)+' &nbsp; '+art(6)+D.stars+'</div>'
    let products=[]
    try { products=S.products().filter(p=>['bay.coins500','bay.festival'].includes(p.sku)&&p.price) } catch {}
    const paid=products.filter(p=>p.sku!=='bay.festival'||!D.owned.includes('festival')).map(p=>btn('buy'+p.sku,
      (p.sku==='bay.coins500'?'500 paw coins':'Festival view')+' • '+escape(p.price),'blue small')).join('')
    modal('shop','Bay shop',balance+
      '<div class="row buttons">'+btn('getmagnet',art(2)+' '+coins(55),'small')+btn('getplate',art(3)+' '+coins(75),'small')+'</div>'+
      (paid?paid:'')+
      views.map(([id,title,price,stars])=>{
        const own=D.owned.includes(id),active=id===D.theme
        const text=active?'In use':own?'Use':D.stars<stars?art(6)+stars:coins(price)
        return '<div class="sceneRow"><img alt="" class="scene" src="art/'+id+'.png"><div class="row"><b>'+title+'</b>'+
          btn('theme'+id,text,'small '+(active?'soft':''),active||(!own&&D.stars<stars))+'</div></div>'
      }).join('')+(products.length?'<button class="plain" data-do="restore">Restore purchases</button>':'')+
      '<p class="tiny muted">Stars unlock views. Coins buy them permanently.</p>')
  }
  function back(){
    if(locked)return
    if(screen==='result'){handle('next');return}
    if(screen==='jam'){if(P.board().previous)handle('undo');return}
    if(screen==='about'){pause();return}
    if(screen==='license'){about();return}
    if(screen==='charms'&&charmOrigin==='album'){album();return}
    if(screen==='charms'&&charmOrigin==='daily'){daily();return}
    if(!screen){pause();return}
    if(D.result){result();return}
    if(M.status(P.board())==='jam'){jam();return}
    dismiss()
  }
  function start() {
    V.reset()
    if(D.result)return result()
    if(M.status(P.board())==='jam')return jam()
    dismiss()
  }
  function after(events){
    if(!events.length)return
    const b=P.board(),served=events.some(e=>e.kind==='serve')
    const status=M.status(b)
    sound('tap');buzz(served?23:8)
    const duration=V.effect(events)
    if(b.moves===1)P.log('level_start',P.context())
    if(served)P.log('serve',{...P.context(),tips:b.tips})
    if(status==='won')P.complete()
    else P.save()
    if(status!=='playing'){
      tick(true);locked=true
      if(status==='jam')P.log('jam',P.context())
      setTimeout(()=>{
        locked=false
        sound(status==='won'?'win':'jam')
        status==='won'?result():jam()
      },D.reduced?80:Math.max(390,duration-(served?200:110)))
    }
  }
  function boost(key,confirmed=false){
    const b=P.board(),mag=key==='magnet',cost=mag?55:75,field=mag?'magnets':'plates'
    if(mag&&!b.belt.length)return say('Load a plate first')
    if(!mag&&b.extra)return say('Extra plate already in use')
    if(!confirmed && !D[field]){
      return modal('offer',mag?'Use a magnet?':'Add a plate?',
        '<div class="center">'+art(mag?2:3,'big')+'</div><p>'+(mag?'Finish a set from the belt.':'Get one more slot for this attempt.')+'</p>'+
        '<div class="center">Balance '+coins(D.coins)+'</div>'+btn('use'+key,'Spend '+coins(cost),'',D.coins<cost)+
        (D.coins<cost?btn('shop','Visit shop','blue'):'')+btn('close','Cancel','soft'))
    }
    if(!D[field]&&D.coins<cost)return say('Not enough coins')
    const events=mag?M.magnet(b):[]
    if(mag?!events.length:!M.extend(b))return
    if(D[field])D[field]--
    else D.coins-=cost
    P.log('booster',{...P.context(),key})
    dismiss()
    if(mag)after(events)
    else {V.reset();P.save();sound('reward');say('Extra plate added')}
  }
  async function external(id) {
    const before=screen
    locked=true;panel.inert=true
    try {
      if(id==='adplate'||id==='adwin') {
        if(!await P.reward(id==='adplate'?'extra_plate':'win_bonus'))say('No reward received')
      } else if(id==='restore'){
        let count=0
        for(const r of await S.restore())if(await P.credit(r,true))count++
        say(count?'Purchase restored':'Nothing new to restore')
      } else {
        const sku=id.slice(3)
        const r=await S.purchase(sku)
        if(r?.sku===sku && await P.credit(r))say('Purchase added')
        else say('No new purchase')
      }
    }catch {say('Could not confirm. Please try again.')}
    finally {
      locked=false;panel.inert=false
      V.refresh()
      if(before==='shop')shop()
      else start()
    }
  }
  function handle(id) {
    if(locked)return
    const b=P.board()
    if(/^\d$/.test(id)) {
      if(screen)return
      engaged()
      after(M.pick(b,+id))
      return
    }
    if(id==='close')return back()
    if(id==='resume')return dismiss()
    if(id==='wish')return V.hint('Serve '+M.names[b.wish].toLowerCase()+' next for 5 extra coins')
    if(id==='pause')return pause()
    if(id==='help')return help()
    if(id==='about')return about()
    if(id==='lilita'||id==='fredoka'){
      const file=id==='lilita'?'Lilita':'Fredoka'
      modal('license',file,'<iframe title="Font license" style="width:100%;height:70cqw;border:0" src="art/'+file+'-OFL.txt"></iframe>'+btn('about','Back'))
      return
    }
    if(['sound','haptics','reduced'].includes(id)){
      D[id]=!D[id];P.save();V.refresh()
      if(id==='sound')sound('tap')
      if(id==='haptics')buzz(25)
      return pause()
    }
    if(id==='retry')return modal('retry','Restart puzzle?','<p>Start this board over. Boosts already used stay spent.</p>'+btn('restart','Restart')+btn('pause','Cancel','soft'))
    if(id==='restart'||id==='easier'){
      P.restart(id==='easier')
      start()
      if(id==='easier')V.hint('Extra plate on us this round!')
      return
    }
    if(id==='next'){P.next();return start()}
    if(id==='leave'||id==='daily'&&D.daily){D.daily=false;P.save();return start()}
    if(id==='daily')return daily()
    if(id==='startDaily'){P.beginDaily();return start()}
    if(id==='undo'){
      if(!M.undo(b))return say('No move to undo')
      P.log('undo',P.context());P.save();sound('undo');start();engaged();return
    }
    if(id==='plate'||id==='magnet')return boost(id)
    if(id==='useplate'||id==='usemagnet')return boost(id.slice(3),true)
    if(id==='album')return album()
    if(id==='charms')return charms()
    if(id.startsWith('pin')){
      const i=Number(id.slice(3))
      if(!D.charms.includes(i))return
      D.charm=D.charm===i?-1:i
      P.save();V.refresh();sound('reward');return charms()
    }
    if(id.startsWith('recipe')){
      const got=P.claim(+id.slice(6))
      if(got){sound('reward');say('+'+got+' coins');V.refresh();album()}
      return
    }
    if(id==='store'||id==='shop'){P.log('shop_open',P.context());return shop()}
    if(id.startsWith('theme')){
      const v=views.find(v=>v[0]===id.slice(5))
      if(!v)return
      if(!D.owned.includes(v[0])){
        if(D.stars<v[3])return
        if(D.coins<v[2])return say('Earn more coins by serving sets')
        D.owned.push(v[0]);D.coins-=v[2]
      }
      D.theme=v[0];P.log('theme',{theme:v[0]});P.save();V.refresh();sound('reward')
      return back()
    }
    if(id==='getplate'||id==='getmagnet'){
      const mag=id==='getmagnet', cost=mag?55:75
      if(D.coins<cost)return say('Earn more coins by serving sets')
      D.coins-=cost;D[mag?'magnets':'plates']++
      P.save();V.refresh();sound('reward');shop()
      return say(mag?'Magnet added':'Plate added')
    }
    if(id.startsWith('buy')||id==='restore'||id==='adplate'||id==='adwin')external(id)
  }
  panel.addEventListener('click',ev=>{
    const el=ev.target.closest('[data-do]')
    if(el&&!el.disabled) handle(el.dataset.do)
  })
  scrim.addEventListener('click',e=>{if(e.target===scrim&&panel.querySelector('.close'))back()})
  window.addEventListener('keydown',e=>{
    if(e.repeat || e.ctrlKey || e.metaKey || e.altKey)return
    if(e.key==='Escape'){e.preventDefault();back()}
    if(!screen && /^[1-5]$/.test(e.key))handle(String(Number(e.key)-1))
    if(!screen && e.key.toLowerCase()==='z')handle('undo')
  })
  function suspend(){
    tick(true);P.save()
    if(audio?.state==='running')audio.suspend().catch(()=>{})
    if(!screen&&!locked)pause()
  }
  document.addEventListener('visibilitychange',()=>{if(document.hidden)suspend()})
  window.addEventListener('pagehide',suspend)
  V.init(handle,()=>sound('serve')).then(()=>{
    start()
    setInterval(tick,1000)
    window.Capacitor?.Plugins?.App?.addListener('backButton',back)
  }).catch(err=>{
    $('loading').querySelector('span').textContent='Unable to load. Tap to retry.'
    $('loading').onclick=()=>location.reload()
    console.error(err)
  })
})()


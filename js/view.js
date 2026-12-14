(function (scope) {
  'use strict'
  const P=Profile, D=P.data, M=Maki
  const $=id=>document.getElementById(id)
  const game=$('game'), canvas=$('canvas'), input=$('input')
  const ctx=canvas.getContext('2d',{alpha:false})
  const art={}, buttons={}
  const ink='#422337', navy='#132f49', paper='#fff6df'
  let H=840, dpr=2, L, kitchen, tap, action, lastFrame=0, pressed=null, dirty=true, settled=false, chime
  const motion=new MakiMotion.Motion()
  const {slot,smooth}=MakiMotion
  const rects=[[15,72,405,315],[428,44,381,351],[830,66,415,326],
    [45,455,330,360],[422,446,369,376],[824,418,424,402],[34,853,361,384],[446,829,331,425],[826,868,403,357]]
  const ids=[[42,46,350,364],[448,65,344,349],[861,49,355,368],[16,474,398,341],[426,446,398,372],
    [848,447,381,386],[31,871,367,350],[426,877,392,339],[857,855,376,381]]
  const pins=[[24,27,382,383],[424,25,402,382],[828,68,421,304],[19,420,373,394],[396,451,448,324],
    [825,464,425,320],[16,871,401,345],[436,818,384,421],[870,811,332,438]]
  const clamp=t=>Math.max(0,Math.min(1,t))
  function grad(y,h,colors) {
    const g=ctx.createLinearGradient(0,y,0,y+h)
    colors.forEach((c,i)=>g.addColorStop(i/(colors.length-1),c))
    return g
  }
  function box(x,y,w,h,r,color,stroke,width=1.6) {
    ctx.beginPath()
    if(ctx.roundRect)ctx.roundRect(x,y,w,h,r)
    else {
      const k=Math.min(r,w/2,h/2)
      ctx.moveTo(x+k,y);ctx.arcTo(x+w,y,x+w,y+h,k);ctx.arcTo(x+w,y+h,x,y+h,k)
      ctx.arcTo(x,y+h,x,y,k);ctx.arcTo(x,y,x+w,y,k);ctx.closePath()
    }
    if(color) {ctx.fillStyle=color;ctx.fill()}
    if(stroke) {ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke()}
  }
  function oval(x,y,rx,ry,fill,stroke,weight=1) {
    ctx.beginPath();ctx.ellipse(x,y,rx,ry,0,0,Math.PI*2)
    if(fill) {ctx.fillStyle=fill;ctx.fill()}
    if(stroke){ctx.lineWidth=weight;ctx.strokeStyle=stroke;ctx.stroke()}
  }
  function txt(s,x,y,size,color=paper,stroke=null,weight=3,face='Lilita',max=400) {
    ctx.textBaseline='middle';ctx.textAlign='center'
    ctx.font=(face==='Fredoka'?'600 ':'')+size+'px '+face+',sans-serif'
    ctx.lineJoin='round'
    if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=weight;ctx.strokeText(s,x,y+size*.045,max)}
    ctx.fillStyle=color;ctx.fillText(s,x,y+size*.045,max)
  }
  function sprite(name,i,x,y,size,shadow=false) {
    const [sx,sy,w,h]=(name==='icons'?ids:name==='charms'?pins:rects)[i], f=size/Math.max(w,h)
    if(shadow) oval(x,y+h*f*.39,w*f*.46,h*f*.15,'#51263635')
    const mask=name==='charms'&&pinMask(i)
    if(mask) {
      ctx.save();ctx.beginPath()
      for(const [u,v] of mask)ctx.lineTo(x+w*f*(u/100-.5),y+h*f*(v/100-.5))
      ctx.closePath();ctx.clip()
    }
    ctx.drawImage(art[name],sx,sy,w,h,x-w*f/2,y-h*f/2,w*f,h*f)
    if(mask)ctx.restore()
  }
  function pinMask(i) {
    if(i===4)return [[0,0],[100,0],[100,67],[54,100],[0,100]]
    if(i===5)return [[5,0],[100,0],[100,100],[0,100],[0,68],[5,55]]
    if(i===7)return [[0,0],[100,0],[100,100],[0,100]]
    return null
  }
  const food=(k,x,y,s,sh)=>sprite('food',k,x,y,s,sh)
  const icon=(k,x,y,s,sh)=>sprite('icons',k,x,y,s,sh)
  function sparkle(x,y,s,color) {
    ctx.fillStyle=color;ctx.beginPath()
    for(let i=0;i<8;i++) {
      const r=i%2?s*.32:s, a=i*Math.PI/4
      ctx.lineTo(x+Math.cos(a)*r,y+Math.sin(a)*r*1.18)
    }
    ctx.closePath();ctx.fill()
  }
  function resize() {
    const css=getComputedStyle(document.body)
    const W=innerWidth-parseFloat(css.paddingLeft)-parseFloat(css.paddingRight)
    const V=innerHeight-parseFloat(css.paddingTop)-parseFloat(css.paddingBottom)
    const w=Math.min(W,V/(W>600?1.86:1.64),570)
    H=Math.min(920,Math.round(V/w*400))
    game.style.width=w+'px';game.style.height=(w*H/400)+'px'
    dpr=Math.max(1.5,Math.min(3,devicePixelRatio*w/400))
    canvas.width=Math.round(400*dpr);canvas.height=Math.round(H*dpr)
    ctx.setTransform(dpr,0,0,dpr,0,0)
    ctx.imageSmoothingQuality='high'
    layout(); refresh(); dirty=true
  }
  function layout() {
    const b=P.board(), count=b.lanes.length
    const scale=clamp((H-660)/150)
    const bar=47+9*scale, hero=110+24*scale+clamp((H-810)/110)*13
    const beltY=bar+hero, beltH=72+14*scale, ribbon=beltY+beltH
    const boardY=ribbon+34+9*scale, bottom=H-88-16*scale
    const laneW=366/count, boardH=bottom-boardY-6
    const rows=H>875?6:5
    const rowH=(boardH-24)/rows
    const slots=M.capacity(b), step=381/slots
    L={bar,hero,beltY,beltH,ribbon,boardY,boardH,bottom,rows,laneW,rowH,step,slots,
      front:boardY+11+rowH*.5, bx:i=>9.5+(i+.5)*step, by:beltY+beltH*.495,
      cx:i=>17+(i+.5)*laneW, cy:i=>boardY+11+rowH*(i+.5), buttonY:bottom+(H-bottom)*.43}
  }
  // Transparent native buttons match the drawing and provide focus, keyboard
  // navigation and descriptive names, including the dish at the head of each lane.
  function hit(id,label,x,y,w,h) {
    let el=buttons[id]
    if(!el) {
      el=document.createElement('button')
      el.dataset.id=id
      el.addEventListener('click',()=>action(id))
      el.onpointerdown=()=>{pressed=id;dirty=true}
      buttons[id]=el;input.appendChild(el)
    }
    el.hidden=false
    el.setAttribute('aria-label',label)
    el.style.cssText='left:'+x/4+'%;top:'+100*y/H+'%;width:'+w/4+'%;height:'+100*h/H+'%'
  }
  function refresh() {
    if (!L) return
    layout(); dirty=true
    const b=P.board(),l=L
    for(const el of Object.values(buttons))el.hidden=true
    hit('store','Shop, '+D.coins+' coins',3,0,104,l.bar)
    hit('album','Recipe book',290,0,53,l.bar)
    hit('pause','Pause and settings',346,0,54,l.bar)
    hit('help','How to play',0,l.ribbon,400,l.boardY-l.ribbon)
    hit('wish','Chef bonus',288,l.beltY-65,94,62)
    if(D.charm>=0 && D.charm!=null)hit('charms','Change lucky charm',38,l.bar+23,60,69)
    b.lanes.forEach((lane,c)=>{
      if(lane.length)hit(String(c),'Lane '+(c+1)+', '+M.names[lane[0].k]+(lane[0].pair?' and '+M.names[lane[1].k]:''),
        l.cx(c)-l.laneW*.5,l.boardY,l.laneW,l.rowH+14)
    })
    ;['daily','undo','magnet','plate','shop'].forEach((key,i)=>{
      hit(key,['Daily catch','Undo last move','Magnet','Extra plate','Shop'][i],i*78+5,l.bottom,78,H-l.bottom)
    })
    canvas.setAttribute('aria-label',(b.day?'Daily puzzle':'Level '+b.level)+'. '+b.matches.length+' of '+b.goal+
      ' sets served. On belt: '+(b.belt.map(k=>M.names[k]).join(', ')||'empty')+'.')
    game.classList.toggle('reduced',D.reduced)
    if(!art[D.theme])loadArt(D.theme).catch(()=>{})
    if(D.charm>=0&&!art.charms)loadArt('charms').catch(()=>{})
  }
  function waves(y,h) {
    ctx.fillStyle=grad(y,h,['#197384','#12516a','#133d59'])
    ctx.fillRect(0,y,400,h)
    ctx.save()
    ctx.beginPath();ctx.rect(0,y,400,h);ctx.clip()
    for(let j=0;j<h/17+2;j++)for(let i=-1;i<7;i++) {
      const x=i*70+(j%2)*35
      ctx.fillStyle=j%2?'#155a6c':'#145c70'
      ctx.beginPath();ctx.arc(x,y+17.5*j,35,-Math.PI,0);ctx.fill()
      for(let r=10;r<36;r+=6) {
        ctx.beginPath();ctx.arc(x,y+17.5*j,r,-Math.PI,0)
        ctx.strokeStyle='#bce5d619';ctx.lineWidth=1.4;ctx.stroke()
      }
    }
    ctx.restore()
  }
  function hud(b,t) {
    const y=L.bar*.47
    waves(0,L.bar)
    box(14,y-14,86,30,18,'#15344d','#87cec0',1.5)
    icon(5,25,y,35,true)
    txt(D.coins.toLocaleString('en-US'),61,y,18,'#fff7d7',null,0,'Lilita',39)
    box(82,y-11,24,23,8,grad(y-11,23,['#b8ef53','#4eb946']),'#183e39',1.6)
    txt('+',94,y-1,23,'white','#4d9c36',1.8)
    txt(b.day?'Daily Catch':'Level '+b.level,200,y-8,24,paper,navy,4,'Lilita',159)
    box(125,y+7,150,15,10,'#0d314a','#81c3bf',1.3)
    const pct=b.matches.length/b.goal
    if(pct>0)box(127,y+9,146*pct,11,7,grad(y+8,12,['#ffef8a','#f69a25']))
    txt(b.matches.length+' / '+b.goal,200,y+14,13,'white',navy,2.6,'Fredoka')
    icon(8,319,y,36,true)
    if (D.dishes.some((n,i)=>n>=P.target(i))) dot(335,y-12)
    const off=pressed==='pause'?2:0
    box(353,y-17+off,36,36,13,'#0e3347','#0c3041')
    box(353,y-19+off,36,35,13,grad(y-19,36,['#60c4cc','#328196']),'#abe1cd',1.6)
    for(const x of [363,374])box(x,y-10+off,6,17,2,'#fff4cd',navy,1.2)
    ctx.fillStyle='#0e3347';ctx.fillRect(0,L.bar-2,400,2)
    ctx.drawImage(art[D.theme]||art.bay,0,L.bar,400,L.hero)
    if(D.charm!=null && D.charm>=0 && art.charms) {
      ctx.save();ctx.translate(68,L.bar+13);ctx.rotate(D.reduced?0:.07*Math.sin(t*.0025))
      box(-1.5,0,3,38,1,'#ffbf48','#673942',1)
      sprite('charms',D.charm,0,47,47,true)
      ctx.restore()
    }
    if(!D.reduced)for(let i=0;i<5;i++) {
      const a=(t*.000065+i*.209)%1
      const x=(i%2?300:19)+a*80+Math.sin(a*6.28+i)*14
      ctx.save();ctx.translate(x,L.bar+L.hero*a);ctx.rotate(a*7+i)
      oval(0,0,3.5,1.6,D.theme==='snow'?'#fff':D.theme==='sunset'?'#ff9635':'#ffc6db')
      ctx.restore()
    }
    if(b.wish<0)return
    // A speech bubble offers an optional order. Any triple still clears.
    const x=333, yy=L.beltY-34+(D.reduced?0:Math.sin(t*.003)*1.6)
    box(x-36,yy-24,72,48,19,'#743e3c90')
    box(x-36,yy-26,72,48,19,'#fffee9','#693a38',2)
    ctx.beginPath();ctx.moveTo(x-35,yy+1);ctx.lineTo(x-45,yy+11);ctx.lineTo(x-31,yy+10)
    ctx.fillStyle='#fffee9';ctx.fill();ctx.strokeStyle='#693a38';ctx.lineWidth=2;ctx.stroke()
    food(b.wish,x-14,yy-2,35,true)
    icon(5,x+17,yy-10,17)
    txt('+5',x+16,yy+7,16,'#aa4a20')
  }
  function dot(x,y) { oval(x,y,6.5,6.5,'#ff5045','#fff8d9',1.7) }
  function plate(x,y,r,active,danger) {
    if(r<7)return
    oval(x,y+3,r,r*.82,'#161c2c')
    oval(x,y,r,r*.82,active?'#f3c895':'#465368','#1b2436',1.5)
    oval(x,y-2,r-1,r*.81-1,active?'#fff9e4':'#263348',danger?'#ff9a5d':active?'#fffdf1':'#667382',1.65)
    oval(x,y-2,r-5,r*.81-5,active?'#f4e7cb':'#344153',active?'#6794aa':'#273043',1.6)
    if(!active) {
      ctx.setLineDash([4,4])
      oval(x,y-2,r-5,r*.81-5,null,danger?'#ffb078':'#808c9a',1.6)
      ctx.setLineDash([])
    }
  }
  function belt(b,t) {
    const {beltY:y,beltH:h,bx,by,slots,step}=L
    ctx.fillStyle=grad(y,h,['#241e30','#536072','#2a2639']);ctx.fillRect(0,y,400,h)
    const phase=D.reduced?0:(t*.017)%23
    for(let x=-26+phase;x<410;x+=23) {
      box(x,y+10,21,h-20,4,'#434555','#25283b',1)
      box(x+2,y+12,17,2,1,'#616373')
      box(x+2,y+h-14,17,1.8,1,'#323446')
    }
    for(const edge of [y+1,y+h-9])box(-3,edge,406,8,0,grad(edge,8,['#ffda8e','#d97e43','#9b4729']),'#552735',1.7)
    const r=Math.min(step*.445,(h-24)*.535)
    const size=r*1.54
    const danger=b.belt.length===slots-1
    for(let i=slots-1;i>=0;i--)plate(bx(i),by,r,false,danger&&i===slots-1)
    if(D.reduced){
      b.belt.forEach((k,i)=>{plate(bx(i),by,r,true);food(k,bx(i),by-4,size,true)})
      return
    }
    const flights=[],rides=[]
    function slidePlate(x,y,visibility) {
      if(visibility<=0)return
      ctx.save()
      ctx.globalAlpha*=visibility
      plate(x,y,r*(.72+.28*visibility),true)
      ctx.restore()
    }
    function ride(token,group,index=0){
      const {land,source}=token
      const age=t-land
      const liftAt=group?group.at+index*33:Infinity
      const dest=source?.magnet ? 195+index*9 : bx(slot(token,Math.min(t,liftAt)))
      const rise=t-liftAt
      if(age<0) {
        flights.push({token,dest})
        if(!source.magnet && age>-124)slidePlate(dest,by,smooth((age+124)/124))
        return
      }
      // The plate rocks down at impact, then the rice makes one short bounce.
      const squash=age<156?Math.sin(age*Math.PI*2/156)*(1-age/156):0
      if(!source?.magnet&&rise<100){
        slidePlate(dest,by+3*squash,1-smooth(clamp(rise/100)))
      }
      if(rise<0)rides.push({token,x:dest,y:by-4+3*squash,age})
    }
    for(const token of motion.line)ride(token)
    for(const group of motion.groups)group.pieces.forEach((token,i)=>ride(token,group,i))
    for(const {token,x,y,age} of rides){
      const arc=age>0&&age<160?Math.sin(Math.PI*age/160):0
      oval(x,by+size*.23,size*.37,size*.095,'#64341c38')
      kitchen.piece(token.k,x,y-arc*5,size,arc*.38,arc*.078,true)
      if(age>=0&&age<160) {
        const p=age/160
        for(const dir of [-1,1]){
          sparkle(x+dir*(size*.37+9*p),y-10-10*p,4*(1-p),'#fff7ac')
        }
      }
    }
    motion.groups.forEach((group,i)=>serveTray(group,t,size,motion.groups[i+1]?.at))
    for(const {token,dest} of flights)flight(token,dest,t,size)
  }
  function flight(token,dest,t,size) {
    const {source:s,land,k}=token
    const {cx,cy,by,laneW,rowH,rows}=L
    const age=t-s.at, distance=land-s.at
    const p=clamp((age-64)/(distance-64))
    const u=smooth(p),arc=4*p*(1-p)
    const sx=cx(s.c),sy=cy(Math.min(rows-.65,s.row))-2
    const side=sx>200?-1:1
    const startSize=Math.min(laneW,rowH)*(s.row<.5?.85:.735)
    const x=sx+(dest-sx)*u
    const floor=sy+(by-4-sy)*u
    const hop=Math.min(78,(sy-by)*.42)*(s.magnet?1.25:1)
    const y=floor-hop*arc
    const span=startSize+(size-startSize)*u+arc*6
    const lid=s.lift+(1-s.lift)*smooth(clamp((age+4)/109))
    const opening=lid*(1-smooth(clamp((p-.27)/.70)))
    // The shadow stays on the counter as the topping and rice leave together.
    ctx.save()
    ctx.globalAlpha=clamp(1-arc*.82)
    oval(x,floor+span*.32,span*(.37-.16*arc),span*.107,'#532a3350')
    ctx.restore()
    const angle=side*(.26*Math.sin(p*Math.PI*1.55)*arc-.085*opening)
    kitchen.piece(k,x,y,span,opening,angle,p>.33)
    if(!s.magnet)kitchen.chopsticks(x,y,span,side,clamp(age/205))
    else for(const dir of [-1,1])sparkle(x+dir*span*.51,y+12,5*arc,'#ffed7f')
  }
  function serveTray(group,t,size,nextAt=Infinity){
    const elapsed=t-group.at
    if(elapsed<0)return
    if(!group.played){
      group.played=true
      if(elapsed<240&&chime)chime()
    }
    const {bx,by,beltY}=L
    const spacing=nextAt-group.at
    const enter=smooth(clamp(elapsed/175)),exit=smooth(clamp((elapsed-Math.min(372,spacing))/144))
    const shelf=beltY+12+(1-enter)*11-exit*16
    if(exit<1){
      ctx.save();ctx.globalAlpha*=enter*(1-exit)
      const w=123*enter
      box(200-w/2,shelf,w,11,5,'#853132','#4e2430',1.8)
      box(200-w/2,shelf-3,w,9,4,'#ed5944','#642130',1.7)
      box(201-w/2,shelf-1,Math.max(1,w-2),2,1,'#ffe387')
      ctx.restore()
      group.pieces.forEach((token,i)=>{
        const age=elapsed-i*33
        if(age<0)return
        const p=clamp(age/205),u=smooth(p)
        const from=token.source?.magnet?195+i*9:bx(slot(token,group.at+i*33))
        const dest=200+(i-1)*37
        const arc=4*p*(1-p)
        const bounce=age>205&&age<301?Math.sin((age-205)*Math.PI/96)*4:0
        const x=from+(dest-from)*u
        const y=by-4+(shelf-17-(by-4))*u-arc*37-bounce
        const s=size+(34-size)*u
        ctx.save()
        ctx.globalAlpha*=1-exit
        kitchen.piece(token.k,x,y,s,.56*arc,(i-1)*.33*arc,true)
        ctx.restore()
      })
    }
    // Each linked delivery gets a separate window for its score label.
    const duration=Math.min(566,spacing)
    if(elapsed<245||elapsed>=245+duration)return
    const p=(elapsed-245)/duration
    ctx.save()
    ctx.globalAlpha=clamp(4*(1-p))*clamp(8*p)
    for(let i=0;i<14;i++) {
      const a=i*2.39996,r=28+85*p
      const x=200+Math.cos(a)*r*1.2
      const y=beltY+3+Math.sin(a)*r*.5-43*p+53*p*p
      sparkle(x,y,(4+i%4)*(1-p),['#fff696','#ffbc25','#fff','#ff8874'][i%4])
    }
    // Keep the label below the serving board and away from the next tap.
    const y=by+24-p*23
    txt(group.bonus?'+5  Chef’s pick!':'Served!',200,y,22,group.bonus?'#ffed6b':'#fff','#61293a',4.6)
    ctx.restore()
  }
  function instruction(b) {
    if (tap && performance.now()<tap.until) return tap.message
    const rule=M.rules(b.level,b.day)
    if(b.belt.length>=M.capacity(b)-1) return 'Last plate! Finish a set or undo'
    if(b.moves===0 && b.level===6 && !b.day)return 'Mystery boxes open at the top'
    if(b.moves===0 && b.level===10 && !b.day)return 'Tied pairs travel together'
    if(b.moves<3 && b.level===1 && !b.day) {
      if(b.moves && b.belt.every(k=>k===0))return b.moves===1?'Tap two more salmon':'One more salmon makes a set!'
      return 'Tap 3 matching sushi in the top row'
    }
    if(!b.moves && rule.hard) return 'Rush hour • Only 5 plates!'
    if(b.moves<4 && b.level===2 && !b.day) return 'Serve Miso’s pick for 5 extra coins'
    if(b.moves<5 && rule.paired)return 'Tied pairs travel together'
    if(b.matches.length===b.goal) return 'All orders served!'
    if(b.belt.length===0) return 'Match 3 on the belt to serve'
    const pair=b.belt.find((k,i)=>b.belt.indexOf(k)!==i)
    return pair!=null?'One more '+M.names[pair].toLowerCase()+' makes a set!':'Clear the belt before it fills'
  }
  function banner(b) {
    const y=L.ribbon,h=L.boardY-y
    ctx.fillStyle=grad(y,h,['#f9b961','#ec9954']);ctx.fillRect(0,y,400,h+1)
    box(12,y+4,376,h-7,10,grad(y+4,h-7,['#fff3c8','#ffdda0']),'#a4512c',1.6)
    txt(instruction(b),191,y+h/2,17.6,'#703531',null,0,'Fredoka',317)
    oval(368,y+h/2,10.5,10.5,'#b76439','#fffcdb',1)
    txt('?',368,y+h/2,15.6)
  }
  function board(b,t) {
    const {boardY:y,boardH:h,laneW:w,rowH:rh,cx,cy,rows}=L
    ctx.fillStyle='#d88445';ctx.fillRect(0,y,400,h+10)
    box(6,y,388,h,20,grad(y,h,['#ffdd88','#eba45c','#ca693b']),'#813927',2.2)
    box(10,y+3,380,h-11,17,null,'#fff0a4',1.5)
    box(15,y+9,370,h-21,12,'#ae5936','#8f4128',2.4)
    for(let c=0;c<b.lanes.length;c++) {
      const x=cx(c), lane=b.lanes[c]
      box(x-w/2+2,y+10,w-4,h-23,10,grad(y,h,['#b05d38','#dc8e53','#c77c47']),'#994627',1.7)
      for(let j=1;j<rows;j++) {
        const a=cy(j)
        box(x-w/2+5,a-rh*.46,w-10,rh*.92,9,'#9648292e')
        oval(x,a,8,6,'#9c532f39')
        for(const d of [-1,1])oval(x+d*8,a-6,2.5,3.2,'#9c532f39')
        oval(x,a-9,2.7,3,'#9c532f39')
      }
      ctx.save()
      box(x-w/2,y-1,w,h-11,10,null)
      ctx.clip()
      const positions=[]
      for(let j=0;j<Math.min(lane.length,rows);j++) {
        const d=lane[j], top=j===0
        const a=cy(j)+(D.reduced?0:rh*motion.offset(c,j,t))
        const hint=top && b.level===1 && !b.day && b.matches.length===0 && d.k===0
        const glow=hint && !D.reduced ? .5+.5*Math.sin(t*.005) : 0
        positions.push({a,d,glow,top})
        const tileWidth=w-(top?4:10),th=rh-(top?3:9)
        const tx=x-tileWidth/2,ty=a-th*.5
        box(tx,ty+2,tileWidth,th-1,11,top?'#a95023':'#a95633')
        box(tx,ty,tileWidth,th-2,11,
          grad(ty,th,top?['#fffde5','#ffecac']:['#f9cf91','#efb678']),
          top?hint?'#ffb400':'#ffe695':'#d98e53',top?2.7:1.4)
        box(tx+2,ty+2,tileWidth-4,th-6,9,null,top?'#fffef1':'#ffe1a57a',1.5)
        if(hint) {
          box(tx+2,ty+2,tileWidth-4,th-6,10,null,'#ffab10',2+glow)
          sparkle(x+tileWidth*.33,ty+12,4+glow*2,'#ffb315')
        }
      }
      for(const [j,{a,d,glow,top}] of positions.entries()) {
        const hover=top&&pressed===String(c)
        const s=Math.min(w,rh)*(top?.85:.735)+glow*2
        if(!top && d.cover) {
          icon(7,x,a-1,s,true);txt('?',x,a,24,paper,'#9e2729',4)
        } else {
          const preferred=b.belt.length?b.belt.includes(d.k):b.wish===d.k
          const lift=D.reduced?0:Math.max(hover?.5:0,motion.lift(c,j,t,d.k,preferred))
          if(lift>.01){
            oval(x,a+s*.29,s*.37,s*.097,'#51263635')
            // A small dip of the rice leaves room for each lid inside the lane.
            kitchen.piece(d.k,x,a-2+lift*s*.098,s,lift*(top?.81:.72),0,lift>.86)
          } else food(d.k,x,a-2,s,true)
        }
      }
      for(let j=0;j<Math.min(lane.length,rows);j++)if(lane[j].pair) {
        const py=positions[j].a+rh/2
        box(x-9,py-15,18,30,8,'#e85252','#7c2538',2)
        box(x-5,py-11,10,22,5,'#992742','#ffac67',2)
        box(x-9,py-3,18,6,3,'#ffe2a4','#7c2538')
      }
      ctx.restore()
      if(lane.length>rows) {
        box(x-15,y+h-24,30,18,9,'#743825','#ffdc94',1.4)
        txt('+'+(lane.length-rows),x,y+h-15,13)
      }
    }
    if(!D.reduced&&!b.moves&&t<motion.intro+960){
      for(let c=0;c<b.lanes.length;c++){
        kitchen.openLane(cx(c),y,w,cx(c)>200?-1:1,t-motion.intro-42*c)
      }
    }
  }
  function dock(b) {
    const {bottom:y,buttonY:a}=L
    waves(y,H-y)
    box(0,y,400,4,0,'#753d2f')
    box(0,y+3,400,2,0,'#ffce77')
    for(let i=0;i<5;i++) {
      const x=44+78*i, outer=i===0||i===4
      const dy=pressed===['daily','undo','magnet','plate','shop'][i]?2:0
      const s=Math.min(55,(H-y)*.57), cy=a+dy
      if(!outer){
        box(x-s/2,cy-s/2+3,s,s,16,'#10314a','#0e3048',2)
        box(x-s/2,cy-s/2-1,s,s,16,grad(cy-s/2,s,['#fffadd','#ffcf87']),'#8a452e',2.3)
        box(x-s/2+2,cy-s/2+1,s-4,s-5,14,null,'#fffde7',1.8)
      }
      icon(i,x,cy-1,outer?s*1.05:s*.76,true)
      if(i===0 && D.lastWin<P.today() && !D.daily)dot(x+23,cy-19)
      if(i===2 || i===3) {
        const value=i===2?D.magnets:b.extra?'✓':D.plates
        oval(x+22,cy+18,11,11,'#103049')
        oval(x+22,cy+17,10,10,'#5fb448','#d8ffac',1.4)
        txt(value||'+',x+22,cy+17,15,'#fff','#326837',1.7,'Fredoka')
      }
      txt([D.daily?'Levels':'Daily','Undo','Magnet','Plate','Shop'][i],x,H-14,16,'#fff8db',navy,3)
    }
  }
  function effect(events) {
    const b=P.board(),t=performance.now()
    let duration=0
    if(D.reduced) {
      motion.clear(b.belt,t)
      if(events.some(e=>e.kind==='serve'))chime()
    } else duration=motion.add(events,t)
    tap=null
    refresh()
    return duration
  }
  function hint(message) {tap={message,until:performance.now()+2600}; dirty=true}
  function reset() {
    tap=null
    const b=P.board()
    motion.clear(b.belt,performance.now(),!b.moves&&!D.reduced)
    refresh()
  }
  function frame(t) {
    requestAnimationFrame(frame)
    const echo=(t-motion.quiet-2650)%4200
    const wave=!D.reduced && (t<motion.intro+1260 || (echo>=0&&echo<895))
    const idle=D.reduced||(!wave && t>=motion.until)
    if(!dirty&&(!$('scrim').hidden||t-lastFrame<(idle?(D.reduced?300:40):14)))return
    const b=P.board()
    if(dirty || (b.level===1 && !b.day && !b.matches.length))settled=false
    lastFrame=t; dirty=false
    motion.advance(t)
    hud(b,t)
    if(!settled || !idle)board(b,t)
    banner(b);belt(b,t)
    if(!settled || !idle)dock(b)
    settled=idle
  }
  const pending={}
  function loadArt(key) {
    if(!pending[key])pending[key]=(async()=>{
      const img=new Image();img.src='art/'+key+'.png'
      await img.decode();art[key]=img;dirty=true
    })()
    return pending[key]
  }
  async function init(handle,onServe) {
    action=handle
    chime=onServe
    const files=['food','icons','bay',D.theme]
    await Promise.all([...files.map(loadArt),document.fonts.load('16px Lilita'), document.fonts.load('600 16px Fredoka')])
    kitchen=MakiSushi.create(ctx,art.food,rects)
    resize()
    window.addEventListener('resize',resize)
    for(const name of ['pointerup','pointercancel','blur'])window.addEventListener(name,()=>{pressed=null;dirty=true})
    game.addEventListener('pointerdown',e=>{
      if(e.target!==input)return
      const y=(e.clientY-game.getBoundingClientRect().top)/game.clientHeight*H
      if(y>L.front && y<L.bottom)hint('Tap the bright top row first')
    })
    $('loading').hidden=true
    frame(performance.now())
  }
  const bounds=(name,n)=>(name==='icons'?ids:name==='charms'?pins:rects)[n]
  scope.View={init,effect,reset,hint,refresh,bounds,pinMask}
})(globalThis)


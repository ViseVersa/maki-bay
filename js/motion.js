// A visual ledger for pieces whose game moves have already been committed.
// Slot positions are measured in plates, so rotating or resizing is harmless.
(function(scope){
  'use strict'
  const clamp=x=>Math.min(1,Math.max(0,x))
  const smooth=x=>x*x*(3-2*x)
  function slot(piece,t) {
    let x=piece.origin
    for(const change of piece.moves) {
      if(t<=change.at)break
      x+=(change.to-x)*smooth(clamp((t-change.at)/change.ms))
    }
    return x
  }
  const seated=(k,i)=>({k,origin:i,moves:[],land:-Infinity})
  class Motion {
    constructor(){this.clear([],0)}
    clear(belt,time,intro=false){
      this.line=belt.map(seated)
      this.groups=[]
      this.shifts=[]
      this.next=0
      this.intro=intro?time+90:-Infinity
      this.quiet=time
      this.until=time
    }
    // A short wave lifts the lids in the selected lane. Every following row
    // has a little more travel time. Front-row hints repeat only while idle.
    lift(c,row,time,k,preferred){
      const wave=(elapsed,width)=>elapsed<=0||elapsed>=width?0:Math.sin(Math.PI*elapsed/width)**1.5
      let height=wave(time-this.intro-c*42-row*57,650)
      for(const step of this.shifts)if(step.c===c && row>=step.row) {
        height=Math.max(height,.73*wave(time-step.at-42-(row-step.row)*34,424))
      }
      if(!row && preferred && time>this.quiet+2650)
        height=Math.max(height,.86*wave((time-this.quiet-2650)%4200-c*47,670))
      return height
    }
    offset(c,row,time) {
      let shift=0
      for(const step of this.shifts)if(step.c===c && row>=step.row){
        const elapsed=time-step.at-72-13*(row-step.row)
        const p=clamp(elapsed/220)
        shift+=1-smooth(p)-.065*Math.sin(p*Math.PI)**2*Math.sin(Math.PI*p/2)
        if(elapsed>220&&elapsed<343)shift-=.038*Math.sin((elapsed-220)*Math.PI/123)
      }
      return shift
    }
    advance(t){
      this.shifts=this.shifts.filter(step=>t-step.at<630)
      this.groups=this.groups.filter(group=>t-group.at<815)
      if(t>this.until) {
        // Replace completed flights by stationary markers and forget past shifts.
        if(this.line.some(p=>p.source||p.moves.length))this.line=this.line.map((p,i)=>seated(p.k,i))
        this.next=0
      }
    }
    add(events,now){
      if(!events.length)return 0
      this.advance(now)
      const prior=events[0].before || events.find(e=>e.kind==='serve').before
      if(prior.length!==this.line.length||this.line.some((p,i)=>p.k!==prior[i]))this.clear(prior,now)
      // Accelerate only an existing backlog. Even rapid taps get distinct
      // landings, without making players wait for a chain before the next tap.
      if(this.next>now+530) {
        const dt=this.next-now-530
        for(const token of [...this.line,...this.groups.flatMap(g=>g.pieces)]){
          token.land-=dt
          if(token.source)token.source.at-=dt
          for(const move of token.moves)move.at-=dt
        }
        for(const group of this.groups)group.at-=dt
        for(const shift of this.shifts)shift.at-=dt
        this.next-=dt;this.until-=dt
      }
      let pulled=[],count=0,latest=0
      for(const event of events){
        if(event.kind==='serve'){
          const at=latest+65
          const kept=[],pieces=[]
          for(const [i,token] of this.line.entries()){
            if(token.k===event.k)pieces.push(token)
            else {
              if(i!==kept.length)token.moves.push({at:at+72,to:kept.length,ms:158})
              kept.push(token)
            }
          }
          pieces.push(...pulled)
          this.groups.push({at,pieces,bonus:event.bonus,played:false})
          this.line=kept
          this.next=at+194
          this.until=Math.max(this.until,at+820)
          pulled=[]
          continue
        }
        const magnet=event.kind==='pull',c=magnet?event.c:event.column,row=magnet?event.row:0
        const lift=this.lift(c,row,now,event.k,false)
        const at=now+count*94
        const source={c,row:row+this.offset(c,row,now),at,lift,magnet}
        this.shifts.push({c,row,at})
        latest=Math.max(at+(magnet?345:324),this.next)
        const chip={...seated(event.k,0),land:latest,source}
        if(magnet)pulled.push(chip)
        else {
          this.line.forEach((p,i)=>p.moves.push({at:Math.max(p.land,latest-157),to:i+1,ms:151}))
          this.line.unshift(chip)
        }
        this.next=latest+94
        this.until=Math.max(this.until,latest+258)
        count++
      }
      this.quiet=now
      return Math.ceil(this.until-now)
    }
  }
  const api={Motion,slot,smooth,clamp}
  if(typeof module!=='undefined')module.exports=api
  else scope.MakiMotion=api
})(globalThis)

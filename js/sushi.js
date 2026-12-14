// Articulate each dish in the local coordinates of its region of food.png.
// The lids and fillings swing independently over a complete, newly drawn base.
(function(scope){
  'use strict'
  const tau=Math.PI*2
  const outlines=[
    'M15 72H420V266L383 261C348 221 304 215 245 241Q161 283 74 358L15 372Z',
    null,
    'M830 66H1245V248L1214 242C1184 237 1149 245 1116 252Q1085 263 1044 272Q1025 282 990 297C955 311 947 333 910 304Q888 288 863 260L830 253Z',
    'M120 577C116 492 288 474 305 570Q294 582 293 590Q274 587 266 611Q239 601 211 622Q189 604 163 613Q157 592 139 596Z',
    'M477 576Q478 569 487 561L472 548V444H767V544L739 565C734 597 705 617 682 611C705 642 695 679 678 672Q679 688 657 684Q621 681 607 655C591 684 548 696 545 678Q521 685 516 655Q512 631 528 614Q488 612 477 576Z',
    'M824 418H1248V630L1145 634Q1134 657 1106 657L1094 664Q1075 692 1039 692Q1017 718 983 720Q972 737 953 744Q943 763 922 770Q895 789 878 762L824 768Z',
    'M34 853H395L383 980C374 1100 66 1112 45 979Z',
    'M446 829H777V1063L744 1065C683 1109 538 1108 476 1065L446 1060Z',
    'M826 868H1229V956L1171 956Q1170 984 1146 985C1123 982 1146 1045 1103 1045C1077 1045 1078 1003 1039 1003C1019 1003 1004 1038 970 1031C941 1026 954 985 927 986Q895 986 895 953L826 950Z'
  ].map(path=>path?new Path2D(path):null)
  // Centers of the edible base, in atlas pixels. These anchors also keep the
  // small face details out of the toppings as they lift.
  const cheeks=[
    [222,296,144],[618,179,141],[1034,296,157],[210,708,153],[607,714,174],
    [1002,717,153],[218,1139,168],[611,1142,124],[1033,1101,178]
  ]
  const ink='#512435'
  const clamp=x=>Math.max(0,Math.min(1,x))
  function create(ctx,atlas,rects){
    const holes=outlines.map((outline,k)=>{
      if(!outline)return
      const path=new Path2D()
      path.rect(...rects[k]);path.addPath(outline)
      return path
    })
    function oval(x,y,w,h,color,stroke,width=5,angle=0){
      ctx.beginPath()
      ctx.ellipse(x,y,w,h,angle,0,tau)
      ctx.fillStyle=color;ctx.fill()
      if(stroke){ctx.lineWidth=width;ctx.strokeStyle=stroke;ctx.stroke()}
    }
    function line(points,color,width){
      ctx.beginPath();ctx.moveTo(points[0],points[1])
      for(let i=2;i<points.length;i+=2)ctx.lineTo(points[i],points[i+1])
      ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke()
    }
    function face(x,y,r,smile,light=false) {
      ctx.save();ctx.translate(x,y)
      const f=r/145, color=light?'#fffcf1':ink
      ctx.scale(f,f);ctx.lineCap='round';ctx.lineJoin='round'
      for(const side of [-1,1]){
        oval(72*side,12,16,9,'#ff8395')
        if(smile)line([side*59,-2,side*43,-13,side*28,-2],color,10)
        else {
          oval(side*45,-5,10,15,color)
          if(!light)oval(side*45-2,-11,3.6,4,'#fff')
        }
      }
      ctx.beginPath();ctx.moveTo(-11,4);ctx.quadraticCurveTo(0,23,11,4)
      ctx.lineWidth=7;ctx.strokeStyle=color;ctx.stroke()
      ctx.restore()
    }
    function rice(x,y,r) {
      ctx.save();ctx.translate(x,y)
      ctx.rotate(-.18)
      const h=r*.53
      const g=ctx.createLinearGradient(0,-h,0,h)
      g.addColorStop(0,'#fffef8');g.addColorStop(.6,'#fff7ee');g.addColorStop(1,'#edcfc4')
      oval(0,0,r,h,g)
      ctx.save();ctx.clip()
      // Separate grains around the curved outline, with warm shadows at the foot.
      for(let i=0;i<18;i++){
        const a=i*tau/18,px=Math.cos(a)*(r-21),py=Math.sin(a)*(h-14)
        oval(px,py,21,14,py>8?'#f6e3d8':'#fffdf9',null,0,.5*Math.sin(3*a))
        oval(px-2,py-4,11,6,'#ffffff95',null,0,-.5)
      }
      oval(-5,-h*.34,r*.86,h*.47,'#fffefd')
      ctx.restore()
      ctx.beginPath();ctx.ellipse(0,0,r,h,0,0,tau)
      ctx.strokeStyle='#602d2b';ctx.lineWidth=9;ctx.stroke()
      oval(4,-h*.78,42,14,'#a67c544d')
      oval(0,-h*.87,31,22,'#94be39','#597a25',5)
      oval(-4,-h*.99,21,12,'#d7ef63')
      oval(-10,-h-4,8,5,'#fffbcf')
      ctx.restore()
    }
    function filling(k,x,y,r){
      if(k===0||k===2||k===5)rice(x,y,r)
      if(k===3){
        oval(212,566,96,60,'#fff8ee')
        oval(213,568,74,40,'#ead3b9')
        oval(213,568,65,33,'#c8ed68','#76a430',7)
        oval(198,571,15,7,'#eeffad')
        oval(225,582,10,5,'#eeffad')
      }
      if(k===4){
        const g=ctx.createRadialGradient(567,579,30,608,660,194)
        g.addColorStop(0,'#ffe4ec');g.addColorStop(.6,'#ffb2c9');g.addColorStop(1,'#d76186')
        ctx.beginPath();ctx.moveTo(434,682)
        ctx.bezierCurveTo(434,462,781,462,781,682)
        ctx.bezierCurveTo(781,786,692,805,607,805)
        ctx.bezierCurveTo(522,805,434,786,434,682)
        ctx.fillStyle=g;ctx.fill();ctx.strokeStyle='#5b1834';ctx.lineWidth=8;ctx.stroke()
        oval(479,625,11,18,'#fffafa',null,0,.39)
        oval(500,657,11,16,'#fff6f8',null,0,.31)
        oval(610,586,72,20,'#ed8bb46b')
      }
      if(k===6){
        oval(214,1009,165,76,'#24302a','#201c21',9)
        oval(214,1003,146,65,'#fffbf0')
        oval(207,1018,34,22,'#99c454','#576a2e',4)
      }
      if(k===7){
        oval(610,1074,133,45,'#f4bf73','#662839',9)
        oval(610,1072,115,33,'#a5542a','#ffe39d',7)
      }
      if(k===8){
        const g=ctx.createLinearGradient(909,960,1166,960)
        g.addColorStop(0,'#b8c346');g.addColorStop(.46,'#edfa8a');g.addColorStop(1,'#9eaf30')
        oval(1034,1020,145,106,g)
        oval(1034,961,139,54,'#dff379','#644123',8)
        oval(1005,944,65,21,'#f8ffb2')
      }
    }
    function piece(k,x,y,size,opening=0,angle=0,smile=false) {
      const [sx,sy,w,h]=rects[k],scale=size/Math.max(w,h),cx=sx+w/2,cy=sy+h/2
      const amount=Math.max(0,opening),cap=outlines[k]
      const [fx,fy,r]=cheeks[k]
      const paint=()=>ctx.drawImage(atlas,sx,sy,w,h,sx,sy,w,h)
      ctx.save()
      ctx.translate(x,y);ctx.rotate(angle);ctx.scale(scale,scale);ctx.translate(-cx,-cy)
      if(!cap || amount<.015){
        if(!cap)ctx.translate(0,-amount*71)
        paint()
      }
      else {
        // Two rigid layers with separate pivots. A narrow rim remains visible
        // on the underside as the topping tilts back.
        const replaceBase=k===0||k===2||k===4||k===5
        const reveal=clamp(amount*6)
        ctx.save();ctx.globalAlpha*=reveal
        filling(k,fx,fy,r)
        ctx.restore()
        ctx.save();ctx.clip(holes[k],'evenodd')
        if(replaceBase)ctx.globalAlpha*=1-reveal
        if(ctx.globalAlpha>0)paint()
        ctx.restore()
        ctx.save()
        const high=k===3||k===4||k===7||k===8?83:k===6?109:158
        ctx.translate(cx+amount*8,cy-high*amount)
        ctx.rotate(-amount*.105)
        ctx.translate(-cx,-cy)
        ctx.clip(cap)
        paint()
        ctx.restore()
      }
      if(amount>.1) {
        ctx.save();ctx.globalAlpha*=clamp((amount-.1)*3.4)
        face(fx,fy+5,r,smile,k===3||k===6)
        ctx.restore()
      }
      ctx.restore()
    }
    function sticks(spread) {
      for(const d of [-1,1]){
        ctx.save();ctx.translate(0,d*4.5);ctx.rotate(-d*spread)
        ctx.beginPath()
        ctx.moveTo(-78,-1.65);ctx.lineTo(15,-3.6);ctx.arc(15,0,3.6,-tau/4,tau/4)
        ctx.lineTo(-78,1.65);ctx.quadraticCurveTo(-81,0,-78,-1.65)
        ctx.closePath()
        ctx.fillStyle='#ffbd66';ctx.strokeStyle='#552031';ctx.lineWidth=1.8
        ctx.fill();ctx.stroke()
        ctx.save();ctx.clip()
        ctx.fillStyle='#be3243';ctx.fillRect(-21,-4,41,8)
        ctx.fillStyle='#622437';ctx.fillRect(10,-4,11,8)
        ctx.fillStyle='#ffd263'
        for(const a of [-21,-16,7])ctx.fillRect(a,-4,2.8,8)
        line([-74,-.6,12,-1.8],'#fff5caa0',1.1)
        ctx.restore();ctx.restore()
      }
    }
    function openLane(x,y,w,side,elapsed){
      if(elapsed>=628)return
      // Release the lane with a quarter turn, then slide out along its edge.
      const p=clamp((elapsed-56)/293),fade=clamp((elapsed-432)/196)
      const turn=p*p*(3-2*p)+.052*Math.sin(Math.PI*clamp((elapsed-349)/138))
      const scale=w*.009
      ctx.save()
      ctx.globalAlpha*=1-fade
      ctx.translate(x-side*w*(.42+.055*p),y+7-24*fade)
      ctx.scale(-side*scale,scale)
      ctx.rotate(-turn*tau/4)
      ctx.translate(-14,0)
      sticks(.008)
      ctx.restore()
    }
    function chopsticks(x,y,s,side,progress){
      if(progress<=0||progress>=1)return
      const enter=clamp(progress*4),exit=clamp((progress-.56)/.44)
      const spread=(1-enter)*.18+exit*.18
      ctx.save()
      ctx.globalAlpha*=Math.min(enter*1.8,1-exit)
      ctx.translate(x,y)
      ctx.scale(side*s/60,s/60)
      ctx.rotate(-.64-.68*(1-enter)+exit*.6)
      ctx.translate(76+exit*35,-37*(1-enter)-19*exit)
      sticks(.166+spread)
      ctx.restore()
    }
    return {piece,chopsticks,openLane}
  }
  scope.MakiSushi={create}
})(globalThis)

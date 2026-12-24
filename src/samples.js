function scene(name, paint) {
  return { name, seconds: 4, fps: 30, draw(c,w,h,t) {
    c.save()
    c.scale(w/640,h/360)
    function rect(color,...args){ c.fillStyle=color; c.fillRect(...args) }
    function circle(color,x,y,r){ c.fillStyle=color; c.beginPath(); c.arc(x,y,r,0,2*Math.PI); c.fill() }
    function poly(color,...p){
      c.fillStyle=color; c.beginPath()
      for(let i=0;i<p.length;i+=2)c.lineTo(p[i],p[i+1])
      c.closePath(); c.fill()
    }
    const i=Math.round(t*30)
    paint(rect,circle,poly,i>=30 && i<90 && i%6<3,i)
    c.restore()
  }}
}
const ink='#18253c', gold='#ffcc71', cream='#fff1ca'
export const samples=[
  scene('Storm at sea',(r,o,p,on,i)=>{
    r(on?'#cadffa':'#465677',0,0,640,360)
    o(cream,490,94,43)
    for(let x=0;x<750;x+=65)o('#303e5c',x,6,50+x%43)
    if(on)p('white',202,42,135,145,177,136,110,238,229,107,182,116,245,42)
    p(ink,373,270,395,128,431,128,455,270)
    r(cream,396,125,34,26); r('#dc7656',388,149,50,9)
    p(ink,381,125,413,102,446,125)
    p('#dc7656',388,177,439,177,443,205,383,205)
    for(let j=0;j<4;j++){
      const y=252+j*37
      r(j%2?ink:'#234761',0,y,640,50)
      for(let x=-90;x<700;x+=95){
        const a=x+27*(j%2)+5*Math.sin(i/20)
        p(j%2?'#38728a':'#8fbfc6',a,y,a+60,y-21,a+48,y-8,a+92,y,a+47,y-2,a+26,y+4)
      }
    }
  }),
  scene('Boss fight',(r,o,p,on,i)=>{
    r('#302348',0,0,640,360)
    for(let x=0;x<640;x+=80)r('#503565',x,0,42,300)
    r('#15192e',0,293,640,67)
    for(let x=0;x<640;x+=40)r('#86628b',x,294,36,9)
    const body=on?(i%12<6?'#ffffff':'#73ffef'):'#a94770'
    for(const x of [310,492]){
      r(gold,x,48,38,94); r(body,x-40,152,118,84)
    }
    r(body,310,102,220,158); r(ink,335,149,170,55)
    for(const x of [359,448]){r(gold,x,164,32,19); r(ink,x-18,260,51,33)}
    for(let x=0;x<5;x++)r('#ff926a',30+x*32,25,26,11)
    r('#77ccc6',109,208,58,85); r(cream,120,225,47,16); r('#ed7855',80,247,69,15)
    if(on)p(cream,252,114,272,174,331,149,284,204,311,246,253,220,208,260,226,199,185,162,242,175)
  }),
  scene('Alarm corridor',(r,o,p,on)=>{
    r(ink,0,0,640,360)
    for(let j=0;j<6;j++){
      const x=j*45,y=j*24
      r('#496075',x,y,640-2*x,360-2*y)
      r('#182430',x+7,y+7,626-2*x,346-2*y)
      r(cream,x+13,y+12,7,32)
      r(cream,620-x,y+12,7,32)
    }
    r('#0b1522',200,85,240,211)
    r(on?'#a00000':'#195365',216,101,208,177)
    for(let y=120;y<265;y+=40)r('#122032',216,y,208,4)
    r(gold,297,67,46,9)
    p(gold,200,360,272,296,285,296,230,360)
    p(gold,440,360,368,296,355,296,410,360)
  }),
  scene('Corner lamp',(r,o,p,on)=>{
    r('#243651',0,0,640,360)
    for(let i=0;i<65;i++)o(cream,i*79%640,i*i*11%240,1.3)
    o('#ffd897',216,137,64)
    for(let i=0;i<15;i++){
      const x=i*46,y=192+i*37%94
      r('#132437',x,y,47,200)
      for(let k=0;k<4;k++)r(k%2?gold:'#38546c',x+10,y+15+19*k,12,7)
    }
    p(ink,440,360,526,85,564,85,636,360)
    r('#597289',538,56,14,172)
    o(ink,545,56,24); o(on?cream:'#d16943',545,56,15)
  }),
  scene('Sunset drive',(r,o,p,on,i)=>{
    r('#ee9676',0,0,640,360); o('#ffe2a0',320,154,93)
    p('#ac5863',0,119,108,163,196,142,310,203,495,131,640,165,640,360,0,360)
    p('#683f59',0,156,227,203,410,203,640,125,640,360,0,360)
    p(ink,306,203,334,203,553,360,87,360)
    for(let j=0;j<5;j++){
      const f=(j+i/100)%5/5,y=204+156*f*f
      r(gold,320-4*f,y,8*f,20*f)
    }
    for(const x of [44,105,529,570])p(ink,x,92+x%60,x-31,255,x+31,255)
  })
]

import {grid} from './flash.js'
import {samples} from './samples.js'
import {source,surface,unreadable,unsupported} from './source.js'
import {render,rgb} from './render.js'

const $=id=>document.getElementById(id)
const state={status:'idle'}
let current,selection
function cancel(){
  current?.abort()
  selection=null
  $('playback').replaceChildren()
  $('spans').replaceChildren()
  $('still').width=1
  $('work').hidden=$('result').hidden=true
  for(const id of ['error','notice','verdict','summary','outcome','untouched'])$(id).textContent=''
  Object.assign(state,{status:'idle',source:null,result:null,copy:null,waiting:null,shownBeforePlan:null})
}
function stage(label,value=0){
  state.status=label
  if($('stage').textContent!==label)$('stage').textContent=label
  $('work').hidden=false
  $('progress').value=value
}
function fail(error,signal){
  if(signal.aborted)return
  const message=error instanceof RangeError?'This clip is too large to decode.':
    error.name==='Error'?error.message:error.name==='NotSupportedError'?unsupported:unreadable
  cancel()
  state.status='error'
  $('error').textContent='⚠︎ '+message
}
async function analyze(src,signal,repair=true,partial=src.truncated){
  const shape=grid(src.width,src.height)
  const {cols,rows}=shape,ctx=surface(cols,rows)
  const frames=[],times=Array.from(src.times)
  const label=repair?'Reading the clip':'Checking the calmer copy'
  let last=performance.now()
  for await(const {canvas} of src.frames()){
    signal.throwIfAborted()
    ctx.drawImage(canvas,0,0,cols,rows)
    frames.push(rgb(ctx.getImageData(0,0,cols,rows).data,new Uint8Array(cols*rows*3)))
    if(performance.now()-last>40){
      stage(label,.8*frames.length/times.length)
      await new Promise(resolve=>setTimeout(resolve,0))
      last=performance.now()
    }
  }
  signal.throwIfAborted()
  if(!times.length || frames.length!==times.length)throw Error(unreadable)
  const checking=repair?'Looking for flashes':label
  stage(checking,.8)
  return inspect({...shape,times,frames},repair,signal,checking,partial?0:src.seconds)
}
// Resolves with the verdict as soon as the first check is done. For a failing clip the worker then keeps going,
// and result.plan resolves with the repair, so nobody waits for a repair to learn that a clip is dangerous.
function inspect(clip,repair,signal,label,seconds){
  const worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'})
  const verdict=Promise.withResolvers(),planned=Promise.withResolvers()
  planned.promise.catch(()=>{}) // reported only if the reader asks for a copy
  let result
  function end(error){
    worker.terminate()
    signal.removeEventListener('abort',abort)
    if(error){verdict.reject(error);planned.reject(error)}
  }
  const abort=()=>end(signal.reason)
  signal.addEventListener('abort',abort)
  worker.onerror=()=>end(Error('The checker couldn’t start. Try a browser with module worker support.'))
  worker.onmessage=({data})=>{
    if(data.report){
      result={...data.report,plan:planned.promise,round:0,ready:null}
      verdict.resolve(result)
      if(!repair || result.safe)end()
    }else if(data.round){
      result.round=data.round
      if(state.waiting===result)stage(planning,data.round/16)
    }else{
      result.ready=data.plan
      planned.resolve(data.plan)
      end()
    }
  }
  worker.postMessage({clip,repair,seconds},clip.frames.map(f=>f.buffer))
  return verdict.promise
}
const planning='Working out how much to calm'
const seconds=t=>t.toFixed(1)
const OVER=6 // changes in a second: three flashes. One more fails.
const most=r=>Math.max(0,...r.changes)
const peak=r=>Math.floor(most(r)/2)
const count=r=>most(r)===OVER+1?'more than 3':peak(r) // seven changes are three and a half flashes
function chart(src,result){
  const canvas=$('chart'),w=canvas.width=Math.round(canvas.clientWidth*2),h=canvas.height=280
  const c=canvas.getContext('2d'),top=Math.max(5,peak(result)+1)
  const unit=h/top,n=Math.min(Math.ceil(src.seconds*12),Math.floor(w/10))
  const bars=new Uint8Array(n)
  result.changes.forEach((value,i)=>{
    const j=Math.min(n-1,Math.floor(src.times[i]/src.seconds*n))
    bars[j]=Math.max(bars[j],value)
  })
  // Stripes mean one thing only: this bar is over the limit.
  bars.forEach((v,i)=>{
    const x=i*w/n,width=w/n-2,height=v/2*unit,over=v>OVER
    c.fillStyle=over?'#f3cf94':'#164b86'
    c.fillRect(x,h-height,width,height)
    if(!over)return
    c.save()
    c.beginPath();c.rect(x,h-height,width,height);c.clip()
    c.strokeStyle='#905008';c.lineWidth=5
    c.beginPath()
    for(let a=Math.floor((x-h)/14)*14;a<x+width;a+=14){c.moveTo(a,h);c.lineTo(a+h,0)}
    c.stroke();c.restore()
  })
  const y=h-3*unit
  c.fillStyle='#202322';c.fillRect(0,y,w,3)
  c.fillStyle='#faf9f4';c.fillRect(0,y-38,100,38)
  c.font='26px system-ui';c.fillStyle='#202322';c.fillText('Limit 3',3,y-7)
  $('key').hidden=result.safe
  $('end').textContent=seconds(src.seconds)+' s'
  canvas.setAttribute('aria-label',`Peak of ${count(result)} flashes per second. Limit 3. ${result.safe?'No bar is':'Striped bars are'} over the limit.`)
}
function where([x,y,r,b]){
  if(r-x>.8 && b-y>.8)return 'across the picture'
  if(x+r<.75)return 'left side'
  if(x+r>1.25)return 'right side'
  if(y+b<.75)return 'upper part'
  if(y+b>1.25)return 'lower part'
  return 'centre'
}
async function select(span,button,signal){
  const token=selection={}
  const src=state.source
  const index=span?src.times.findIndex(t=>t>=span.from):0
  for await(const {canvas,t} of src.frames(index)){
    if(signal.aborted || token!==selection)return
    if(t<src.times[index])continue
    const still=$('still'),scale=Math.min(1,1200/Math.max(src.width,src.height))
    const w=still.width=Math.max(1,Math.round(src.width*scale))
    const h=still.height=Math.max(1,Math.round(src.height*scale))
    const ctx=still.getContext('2d')
    ctx.drawImage(canvas,0,0,w,h)
    let caption='Still frame at '+seconds(t)+' s'
    if(span){
      const [x,y,r,b]=span.box
      for(const [color,size] of [['#161616',9],['#ffca60',5]]){
        ctx.strokeStyle=color;ctx.lineWidth=size*w/800
        ctx.strokeRect(x*w,y*h,(r-x)*w,(b-y)*h)
      }
      caption+='. '+(span.red?'Red flashes':'Flashes')+': '+where(span.box)
      for(const el of $('spans').children)el.setAttribute('aria-pressed',el===button)
    }
    $('location').textContent=caption
    return
  }
}
async function open(input){
  cancel()
  current=new AbortController()
  const {signal}=current
  try{
    stage('Reading the clip')
    if(!window.Worker || !window.createImageBitmap)throw Error(unsupported)
    const src=await source(input,signal)
    signal.throwIfAborted()
    if(!src.times.length)throw Error('This clip is empty. Choose another clip.')
    src.seconds??=src.times.at(-1)+(src.times.at(-1)-src.times.at(-2)||1/30)
    state.source=src
    $('notice').textContent=src.name+(src.truncated?' · Only the first 30 seconds will be checked and copied.':'')
    const result=await analyze(src,signal)
    signal.throwIfAborted()
    state.result=result
    const {safe,spans}=result
    for(const span of spans){
      const b=document.createElement('button')
      b.textContent=seconds(span.from)+' s to '+seconds(span.to)+' s'
      b.onclick=()=>select(span,b,signal).catch(e=>fail(e,signal))
      $('spans').append(b)
    }
    await select(spans[0],$('spans').firstChild,signal)
    signal.throwIfAborted()
    $('work').hidden=true
    $('verdict').className=safe?'':'warn'
    $('verdict').textContent=safe?(src.truncated?'✓ The first 30 seconds pass.':'✓ This clip passes.'):"⚠︎ Don't play this clip."
    $('summary').textContent=(peak(result)?'It flashes '+(most(result)===OVER+1?'':'up to ')+count(result)+(peak(result)===1?' time':' times')+' in one second':'We found no flashing large enough to count')+(spans.some(s=>s.red)?', including red flashes':'')+
      (safe?'. The limit is 3.'+(src.truncated?' The rest of the clip was not checked.':'')+(result.long?' But it flashes slowly for a long time, which stricter tests do not allow. Be careful.':'')+' Passing is not a guarantee: patterns are not checked.':result.join?', where it loops back to the start. Played once, it stays within the limit. The limit is 3.':', first at '+seconds(spans[0].from)+' seconds. The limit is 3.')
    $('result').hidden=false
    $('make').hidden=safe
    chart(src,result)
    if(!safe)state.shownBeforePlan=!result.ready
    state.status='done'
    $('verdict').focus()
    return result
  }catch(e){fail(e,signal)}
}
$('make').onclick=async()=>{
  const {signal}=current,{source:src,result}=state
  $('make').hidden=true
  stage(planning,result.round/16)
  $('cancel').focus()
  let keep
  try{
    state.waiting=result
    keep=(await result.plan).keep
  }catch(e){return fail(e,signal)}
  finally{state.waiting=null}
  if(signal.aborted)return
  stage('Calming the flashes')
  let untouched=0
  keep.forEach((mask,i)=>{
    let count=0
    if(mask)for(const k of mask)if(k===1)count++
    untouched+=((src.times[i+1]??src.seconds)-src.times[i])*(mask?count/mask.length:1)
  })
  $('untouched').textContent=Math.floor(100*untouched/src.seconds)+'% of the clip needed no calming. The whole copy is recorded again, at a lower quality.'
  try{
    const file=await render(src,keep,signal,p=>stage('Calming the flashes',p))
    signal.throwIfAborted()
    stage('Checking the calmer copy')
    const verification=new AbortController()
    const stop=()=>verification.abort()
    signal.addEventListener('abort',stop)
    try{
      const copy=await source(file,verification.signal,true)
      const report=await analyze(copy,verification.signal,false,src.truncated)
      signal.throwIfAborted()
      state.copy=report
    }finally{stop();signal.removeEventListener('abort',stop)}
    $('work').hidden=true
    $('outcome').tabIndex=-1
    state.status='done'
    if(!state.copy.safe){
      $('outcome').className='warn'
      $('outcome').textContent="⚠︎ We couldn't make this one safe. Don't play it."
      $('outcome').focus()
      return
    }
    $('outcome').className=''
    $('outcome').textContent='✓ The calmer copy passes the same check.'+(state.copy.long?' It still flashes slowly for a long time, so be careful.':'')
    const video=document.createElement('video'),link=document.createElement('a')
    const url=URL.createObjectURL(file)
    signal.addEventListener('abort',()=>{
      video.pause();video.removeAttribute('src');video.load();URL.revokeObjectURL(url)
    })
    video.controls=true
    video.playsInline=true
    video.src=link.href=url
    link.download=file.name
    link.textContent='Download'
    $('playback').append(video,link)
    video.focus()
  }catch(e){fail(e,signal)}
}
$('cancel').onclick=()=>{cancel();$('choose').focus()}
$('choose').onclick=()=>$('file').click()
$('file').onchange=e=>{
  const file=e.target.files[0]
  if(file)open(file)
  e.target.value=''
}
window.ondragover=e=>{e.preventDefault();$('drop').classList.add('drag')}
window.ondragleave=()=>$('drop').classList.remove('drag')
window.ondrop=e=>{
  e.preventDefault()
  $('drop').classList.remove('drag')
  if(e.dataTransfer.files.length)open(e.dataTransfer.files[0])
}
for(const sample of samples){
  const b=document.createElement('button'),ctx=surface(144,104)
  sample.draw(ctx,144,104,0)
  b.append(ctx.canvas,sample.name)
  b.onclick=()=>open(sample)
  $('samples').append(b)
}
window.app={open,state}
window.checkSamples=async()=>{
  const results=[]
  for(const scene of samples){
    const r=await open(scene)
    if(!r)break
    results.push({name:scene.name,safe:r.safe,spans:r.spans,peak:peak(r)})
  }
  return results
}
window.addEventListener('resize',()=>{if(state.result&&!$('result').hidden)chart(state.source,state.result)})
window.addEventListener('pagehide',cancel)

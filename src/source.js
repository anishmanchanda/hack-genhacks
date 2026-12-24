export const unsupported = 'This browser lacks a feature needed for this clip. Try a recent version of Chrome or Edge.'
export const unreadable = 'We couldn’t read this file. Try another video or GIF.'
const large = 'This clip is too large to decode. Try a smaller file.'
function dimensions(w,h){
  if(!w || !h) throw Error(unreadable)
  if(w*h>16777216 || Math.max(w,h)>8192) throw Error(large)
}
export function surface(w,h){
  dimensions(w,h)
  const canvas=document.createElement('canvas')
  canvas.width=w
  canvas.height=h
  const ctx=canvas.getContext('2d',{alpha:false,willReadFrequently:true})
  if(!ctx) throw Error(large)
  ctx.imageSmoothingQuality='high'
  return ctx
}
function timed(name,width,height,duration,fps,draw,signal,verify=false){
  dimensions(width,height)
  if(!(duration>0 && isFinite(duration))) throw Error(unreadable)
  // A recorder can run slightly long. Never authorize playback of an unchecked tail.
  if(verify && duration>32)throw Error('Recording ran too long. Keep this tab open and try again.')
  const seconds=verify?duration:Math.min(duration,30)
  const times=Array.from({length:Math.ceil(seconds*fps)},(_,i)=>i/fps)
  return {name,width,height,seconds,times,fps,truncated:duration>30,audio:null,
    async *frames(start=0){
      const ctx=surface(width,height)
      for(let i=start;i<times.length;i++){
        signal.throwIfAborted()
        await draw(ctx,times[i])
        signal.throwIfAborted()
        yield {canvas:ctx.canvas,t:times[i]}
      }
    }}
}
function wait(video,event,signal,action){
  signal.throwIfAborted()
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(fail,8000)
    function cleanup(){
      clearTimeout(timer)
      video.removeEventListener(event,done)
      video.removeEventListener('error',fail)
      signal.removeEventListener('abort',fail)
    }
    function done(){cleanup();resolve()}
    function fail(){cleanup();reject(Error(unreadable))}
    video.addEventListener(event,done)
    video.addEventListener('error',fail)
    signal.addEventListener('abort',fail)
    try{ action() }catch{fail()}
  })
}
async function rate(v,signal){
  // Reading too few frames could hide a strobe, so use the shortest gap seen, and the highest rate when unsure.
  if(!v.requestVideoFrameCallback) return 60
  const stamps=[]
  await new Promise(resolve=>{
    let id
    const timer=setTimeout(stop,750)
    function stop(){
      clearTimeout(timer)
      v.cancelVideoFrameCallback(id)
      signal.removeEventListener('abort',stop)
      v.pause()
      resolve()
    }
    function sample(_,frame){
      stamps.push(frame.mediaTime)
      if(stamps.length>=10)stop()
      else id=v.requestVideoFrameCallback(sample)
    }
    signal.addEventListener('abort',stop)
    id=v.requestVideoFrameCallback(sample)
    v.play().catch(stop)
  })
  const gaps=stamps.slice(1).map((t,i)=>t-stamps[i]).filter(x=>x>.001)
  return gaps.length<3?60:Math.min(60,Math.max(10,Math.round(1/Math.min(...gaps))))
}
async function videoSource(file,signal,verify){
  const v=document.createElement('video')
  v.muted=true
  v.playsInline=true
  v.preload='auto'
  const url=URL.createObjectURL(file)
  signal.addEventListener('abort',()=>{
    v.pause()
    v.removeAttribute('src')
    v.load()
    URL.revokeObjectURL(url)
  },{once:true})
  await wait(v,'loadedmetadata',signal,()=>v.src=url)
  const seek=t=>wait(v,'seeked',signal,()=>v.currentTime=t)
  if(v.duration===Infinity){ await seek(1e9); await seek(0) }
  const fps=await rate(v,signal)
  signal.throwIfAborted()
  const source=timed(file.name,v.videoWidth,v.videoHeight,v.duration,fps,async(ctx,t)=>{
    await seek(Math.min(t+.5/fps,v.duration-.000001))
    ctx.drawImage(v,0,0)
  },signal,verify)
  if(verify)return source
  let ac
  const close=()=>ac?.close().catch(()=>{})
  try{
    ac=new AudioContext()
    signal.addEventListener('abort',close)
    const data=await file.arrayBuffer()
    signal.throwIfAborted()
    source.audio=await ac.decodeAudioData(data)
  }catch{}finally{signal.removeEventListener('abort',close); close()}
  signal.throwIfAborted()
  return source
}
async function gifSource(file,signal){
  if(!window.ImageDecoder) throw Error('GIF checking needs ImageDecoder. Try current Chrome or Edge.')
  const data=await file.arrayBuffer()
  signal.throwIfAborted()
  const decoder=new ImageDecoder({type:'image/gif',data})
  signal.addEventListener('abort',()=>decoder.close(),{once:true})
  await decoder.tracks.ready
  signal.throwIfAborted()
  const count=decoder.tracks.selectedTrack.frameCount
  if(!count) throw Error(unreadable)
  const times=[], delays=[]
  let seconds=0,width,height
  do{
    for(let i=0;i<count;i++){
      signal.throwIfAborted()
      if(!delays[i]){
        const {image}=await decoder.decode({frameIndex:i})
        width=image.displayWidth
        height=image.displayHeight
        const delay=image.duration/1e6
        image.close()
        dimensions(width,height)
        delays.push(delay>=.02?delay:.1)
      }
      times.push(seconds)
      seconds+=delays[i]
      if(seconds>=30-1e-8) break
    }
  }while(seconds<2-1e-8)
  return {name:file.name,width,height,times,seconds:Math.min(seconds,30),audio:null,
    truncated:seconds>30+1e-8 || times.length<count,
    async *frames(start=0){
      const ctx=surface(width,height)
      for(let i=start;i<times.length;i++){
        signal.throwIfAborted()
        const {image}=await decoder.decode({frameIndex:i%count})
        try{
          ctx.fillStyle='white'
          ctx.fillRect(0,0,width,height)
          ctx.drawImage(image,0,0)
        }finally{image.close()}
        yield {canvas:ctx.canvas,t:times[i]}
      }
    }}
}
export async function source(input,signal,verify=false){
  if(input.frames) return input
  if(input.draw) return timed(input.name,640,360,input.seconds,input.fps,
    (ctx,t)=>input.draw(ctx,640,360,t),signal)
  if(!input.size) throw Error('This file is empty. Choose another clip.')
  if(input.size>512*1024*1024) throw Error(large)
  if(input.type==='image/gif'||/\.gif$/i.test(input.name)) return gifSource(input,signal)
  if(!input.type.startsWith('video/') && !/\.(mov|mp4|webm|m4v|avi|mkv)$/i.test(input.name))
    throw Error('This isn’t a video or GIF. Choose a video or GIF file.')
  return videoSource(input,signal,verify)
}

import {calmer,grid} from './flash.js'
import {surface,unsupported} from './source.js'

export function rgb(data,out){
  for(let i=0,j=0;i<data.length;i+=4){
    out[j++]=data[i]
    out[j++]=data[i+1]
    out[j++]=data[i+2]
  }
  return out
}

// Align pixel centres and extend the boundary cells out to the image edge.
function scale(mask,cols,rows,out,w,h){
  for(let y=0,i=0;y<h;y++){
    const v=Math.max(0,Math.min(rows-1,(y+.5)*rows/h-.5))
    const top=Math.floor(v)*cols,bottom=Math.min(top+cols,(rows-1)*cols),dy=v%1
    for(let x=0;x<w;x++){
      const u=Math.max(0,Math.min(cols-1,(x+.5)*cols/w-.5))
      const a=Math.floor(u),b=Math.min(a+1,cols-1),dx=u%1
      out[i++]=(1-dy)*((1-dx)*mask[top+a]+dx*mask[top+b])
        +dy*((1-dx)*mask[bottom+a]+dx*mask[bottom+b])
    }
  }
}
// toBlob waits for idle time, about two seconds a frame in a tab that is not in front. This does not wait.
function jpeg(canvas){
  const data=atob(canvas.toDataURL('image/jpeg',.92).split(',')[1]||'')
  if(!data) throw Error('This clip is too large to process.')
  return new Blob([Uint8Array.from(data,c=>c.charCodeAt(0))],{type:'image/jpeg'})
}
export async function render(src,keep,signal,progress){
  if(!window.MediaRecorder || !HTMLCanvasElement.prototype.captureStream)throw Error(unsupported)
  const size=Math.min(1,854/Math.max(src.width,src.height))
  const even=n=>Math.max(2,2*Math.round(n*size/2))
  const w=even(src.width),h=even(src.height)
  const ctx=surface(w,h), {cols,rows}=grid(src.width,src.height)
  const pixels=new Uint8Array(w*h*3),weights=new Float32Array(w*h)
  const mix=calmer(w*h),frames=[]
  let i=0
  for await(const {canvas,t} of src.frames()){
    signal.throwIfAborted()
    ctx.drawImage(canvas,0,0,w,h)
    const image=ctx.getImageData(0,0,w,h),data=image.data
    const mask=keep[i]
    if(mask) scale(mask,cols,rows,weights,w,h)
    mix(rgb(data,pixels),t,mask?weights:null,pixels)
    for(let k=0,j=0;k<data.length;k+=4){
      data[k]=pixels[j++]
      data[k+1]=pixels[j++]
      data[k+2]=pixels[j++]
      data[k+3]=255
    }
    ctx.putImageData(image,0,0)
    frames.push(jpeg(ctx.canvas))
    progress(++i/src.times.length*.5)
  }
  signal.throwIfAborted()
  return record(ctx,frames,src,signal,progress)
}

async function record(ctx,frames,src,signal,progress){
  const mimeType=['video/webm;codecs=vp8,opus','video/webm','video/mp4']
    .find(type=>MediaRecorder.isTypeSupported(type))
  if(!mimeType)throw Error(unsupported)
  const first=await createImageBitmap(frames[0])
  ctx.drawImage(first,0,0)
  first.close()
  signal.throwIfAborted()
  const stream=ctx.canvas.captureStream(60)
  let ac,node,rec,timer,release
  function cleanup(){
    clearTimeout(timer)
    release?.()
    if(rec?.state==='recording')rec.stop()
    stream.getTracks().forEach(track=>track.stop())
    if(ac && ac.state!=='closed')ac.close().catch(()=>{})
  }
  signal.addEventListener('abort',cleanup)
  try{
    if(src.audio){
      ac=new AudioContext()
      const dest=ac.createMediaStreamDestination()
      node=ac.createBufferSource()
      node.buffer=src.audio
      node.connect(dest)
      stream.addTrack(dest.stream.getAudioTracks()[0])
      await ac.resume()
    }
    rec=new MediaRecorder(stream,{mimeType,videoBitsPerSecond:5000000,
      videoKeyFrameIntervalDuration:500})
    const chunks=[]
    rec.ondataavailable=e=>chunks.push(e.data)
    let failed=false
    const stopped=new Promise(resolve=>{
      rec.onstop=resolve
      rec.onerror=()=>{failed=true;resolve()}
    })
    let start
    async function wait(t){
      const delay=start+t*1000-performance.now()
      if(delay>0)await new Promise(resolve=>{release=resolve;timer=setTimeout(resolve,delay)})
      signal.throwIfAborted()
    }
    for(let i=0;i<frames.length;i++){
      signal.throwIfAborted()
      const bitmap=await createImageBitmap(frames[i])
      try{
        signal.throwIfAborted()
        if(i)await wait(src.times[i])
        else{
          rec.start()
          start=performance.now()
          node?.start()
        }
        ctx.drawImage(bitmap,0,0)
        progress(.5+.5*src.times[i]/src.seconds)
      }finally{bitmap.close()}
    }
    await wait(src.seconds)
    if(rec.state==='recording')rec.stop()
    await stopped
    signal.throwIfAborted()
    if(failed || !chunks.length)throw Error('Recording failed. Try a shorter clip.')
    return new File(chunks,'calmer.'+(mimeType.includes('mp4')?'mp4':'webm'),{type:mimeType.split(';')[0]})
  }finally{
    signal.removeEventListener('abort',cleanup)
    cleanup()
  }
}

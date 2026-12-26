// Only the companion can access disk. A file:// lesson keeps the original player.
const speechToken=document.querySelector('meta[name="reader-library"]')?.content
const voicePresets={
  dongbei:{speaker:'zh_female_vv_uranus_bigtts',dialect:'dongbei'},
  vivi:{speaker:'zh_female_vv_uranus_bigtts'},
  xiaohe:{speaker:'zh_female_xiaohe_uranus_bigtts'}
}
const speechVoices={...loadLocal('doubao.voices.v1',{})}
if(!Object.hasOwn(voicePresets,speechVoices.zh)&&speechVoices.zh!=='custom')speechVoices.zh='dongbei'
function speechVoice(lang){
 const option=lang==='en'?{speaker:speechVoices.en}:voicePresets[speechVoices.zh]||{speaker:speechVoices.custom}
 return typeof option.speaker==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(option.speaker)?{...option,lang}:null
}
async function speechRequest(command,signal){
 const headers={'X-Reader-Library':speechToken}
 const request={headers,cache:'no-store',signal}
 if(command){
   headers['Content-Type']='application/json'
   request.method='POST'
   request.body=JSON.stringify(command)
 }
 const response=await fetch('/api/speech',request)
 if(!response.ok){
   const problem=await response.json().catch(()=>null)
   throw Error(problem?.error||'Restart the companion and reload.')
 }
 return response
}
async function speechInfo(command,signal){
 return (await speechRequest(command,signal)).json()
}
function speechCue(){
 return extra?cues.length+extra.tab.firstExtra+extra.n:idx
}
function playbackSource(){return mode==='cached'?cachedPlayer.source:mode}

// Keep one immutable inventory per continuous run. Lookups never synthesize.
// The main timeline remains in lesson time, even for clips of different lengths.
const cachedPlayer=(()=>{
 let inventory,request,clip,url,source
 function release(){
   if(clip){
     clip.onended=clip.onerror=clip.onloadedmetadata=null
     clip.pause()
     clip=null
   }
   if(url)URL.revokeObjectURL(url)
   url=null
 }
 function reset(){
   request?.abort()
   request=inventory=source=null
   release()
 }
 function position(){
   if(!clip||!Number.isFinite(clip.duration)||!clip.duration)return
   if(extra)extra.offset=clip.currentTime
   else pos=times[idx]+(times[idx+1]-times[idx])*Math.min(.9999,clip.currentTime/clip.duration)
 }
 function fallback(){
   release()
   source=hasRecordings?'recorded':'device'
   playOriginal()
 }
 async function start(){
   const voice=speechVoice(language),n=speechCue()
   if(!voice)return fallback()
   source='loading'
   const task=request=new AbortController()
   const active=()=>request===task&&playing
   try{
     if(!inventory){
       const info=await speechInfo({action:'catalog',...voice},task.signal)
       if(!active())return
       inventory=new Set(info.ready)
     }
     if(!inventory.has(n))return fallback()
     const response=await speechRequest({action:'read',cue:n,...voice},task.signal)
     if(!active())return
     if(response.status===204){inventory.delete(n);return fallback()}
     const blob=await response.blob()
     if(!active())return
     url=URL.createObjectURL(blob)
     const track=clip=new Audio(url)
     source='cached'
     track.playbackRate=rate
     track.onloadedmetadata=()=>{
       if(!active()||track!==clip)return
       const offset=extra?extra.offset:(pos-times[idx])/(times[idx+1]-times[idx])*track.duration
       if(offset>0&&offset<track.duration)track.currentTime=offset
     }
     track.onended=()=>{
       if(!active()||track!==clip)return
       cancelAnimationFrame(loop)
       release()
       nextSpokenCue()
     }
     track.onerror=()=>{if(active()&&track===clip)fallback()}
     await track.play()
     if(!active()||track!==clip)return
     light(extra?extra.blocks[extra.n]:nodes[idx])
     function step(){
       if(!active()||track!==clip||extra)return
       position()
       paintTime(pos)
       loop=requestAnimationFrame(step)
     }
     step()
   }catch{
     if(active()&&(source==='loading'||source==='cached'))fallback()
   }
 }
 return {start,reset,position,get source(){return source},has:n=>inventory?.has(n),
   setRate:value=>{if(clip)clip.playbackRate=value},useDevice:()=>{source='device'}}
})()

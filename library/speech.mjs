import {createHash} from 'node:crypto'
import * as doubao from './doubao.mjs'

const frequency=24000
const samples={
  en:'On a clear afternoon, six families walk to the bus stop.',
  zh:'午后阳光正好，六户人家一起走到了公交车站。'
}

export function wave(pcm){
  const header=Buffer.alloc(44)
  header.write('RIFF')
  header.writeUInt32LE(pcm.length+36,4)
  header.write('WAVEfmt ',8)
  header.writeUInt32LE(16,16)
  header.writeUInt16LE(1,20) // PCM
  header.writeUInt16LE(1,22) // mono
  header.writeUInt32LE(frequency,24)
  header.writeUInt32LE(frequency*2,28)
  header.writeUInt16LE(2,32)
  header.writeUInt16LE(16,34)
  header.write('data',36)
  header.writeUInt32LE(pcm.length,40)
  return Buffer.concat([header,pcm])
}

function badRequest(message){
  throw Object.assign(Error(message),{status:400})
}
function voice(input,lang){
  const speaker=input?.speaker,dialect=input?.dialect
  if(!['zh','en'].includes(lang)||typeof speaker!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(speaker))
    badRequest('Choose a valid voice ID for this language.')
  if(dialect!==undefined && !(lang==='zh'&&dialect==='dongbei'&&speaker==='zh_female_vv_uranus_bigtts'))
    badRequest('Use Vivi for the Northeast dialect.')
  return {lang,speaker,dialect}
}

// Hash the exact request, including punctuation, dialect and synthesis options.
// Update revision if the provider changes voices without changing the resource ID.
function digest(value){
  return createHash('sha256').update(JSON.stringify(value)).digest('hex')
}
function audioKey(options){
  return digest({provider:'doubao',resource:doubao.resource,revision:1,
    lang:options.lang,request:doubao.parameters(options)})
}

// Only the installed script and two fixed samples are eligible. Clients identify a
// line by position. The text itself never comes from a POST body or the notebook.
function scriptFor(html){
  const course=html.match(/<meta name="magpie-course" content="([^"]+)"/)?.[1]
    ||digest(html.match(/<title>(.*?)<\/title>/)?.[1]||'magpie')
  const data=html.match(/<script id="data" type="application\/json">([^<]+)<\/script>/)?.[1]
  if(!data)return {course,lines:[]}
  const {cues,pages}=JSON.parse(data)
  const lines=cues.map(({say,zh})=>({en:say,zh}))
  for(const page of pages)for(const tab of page.tabs){
    tab.lines.forEach((en,i)=>lines[cues.length+tab.firstExtra+i]={en,zh:tab.linesZh[i]})
  }
  return {course,lines}
}

export function speechEndpoint(provider,html,cache){
  const {course,lines}=scriptFor(html)
  const info=()=>({configured:provider.isConfigured(),cache:cache?.status(course)??null,account:provider.account?.()})
  let busy=false
  function control(input,reply){
    if(!cache)return reply(503,{error:'Local audio storage is unavailable.'})
    if(busy)return reply(409,{error:'Stop the current speech request first.'})
    if(input.action==='clear'){
      if(!['course','all'].includes(input.scope)||input.confirmed!==true)badRequest('Confirm what to delete.')
      cache.clear(input.scope==='all'?undefined:course)
    }else{
      if(typeof input.value!=='boolean')badRequest('Expected a switch value.')
      if(input.action==='enable')cache.setEnabled(input.value)
      else cache.setPinned(course,input.value)
    }
    reply(200,info())
  }
  async function handle(input,res,reply){
    try{
      const action=input?.action
      if(action==='account'){
        const {operation,confirmed}=input
        if(!['edit','remove','unlock','test'].includes(operation)||
           Object.keys(input).some(k=>!['action','operation','confirmed'].includes(k))||
           (operation==='test'&&confirmed!==true))badRequest('Invalid or unconfirmed account command.')
        if(!provider.manage)return reply(503,{error:'Open the installed companion for account settings.'})
        if(busy)return reply(409,{error:'Another speech request is running.'})
        const cancel=new AbortController()
        res.once('close',()=>cancel.abort())
        busy=true
        try{
          const result=await provider.manage(operation,cancel.signal)
          if(!res.destroyed)reply(200,{...info(),result})
        }finally{busy=false}
        return
      }
      if(['enable','clear','pin'].includes(action))return control(input,reply)
      if(!['catalog','read','prepare','preview'].includes(action)||'text' in input)
        badRequest('Expected a sample or a lesson cue.')
      const options=voice(input,input.lang)
      const request=line=>({...options,text:line[options.lang]})
      if(action==='catalog'){
        const ready=[]
        if(cache?.status(course).enabled){
          lines.forEach((line,i)=>{if(cache.has(audioKey(request(line))))ready.push(i)})
        }
        return reply(200,{ready,preview:cache?.has(audioKey(request(samples)))||false})
      }
      const preview=action==='preview'
      if(!preview&&(!Number.isSafeInteger(input.cue)||!lines[input.cue]))badRequest('Unknown lesson cue.')
      if(action==='prepare'&&input.confirmed!==true)badRequest('Confirm generation before sending lesson text.')
      const params=request(preview?samples:lines[input.cue])
      const key=audioKey(params)
      const refresh=action==='prepare'&&input.refresh===true
      const saved=!refresh&&cache?.get(key,course)
      const send=(wav,result)=>{
        if(res.destroyed)return
        res.writeHead(200,{'Content-Type':'audio/wav','X-Magpie-Cache':result})
        res.end(wav)
      }
      if(saved)return action==='prepare'?reply(200,{cached:true,hit:true}):send(saved,'hit')
      // Playback has no path to a billable operation, even on cache loss.
      if(action==='read'){res.writeHead(204);return res.end()}
      if(!preview){
        const state=cache?.status(course)
        if(!state?.enabled)return reply(409,{error:'Enable audio storage before preparing narration.'})
        if(state.blocked)return reply(409,{error:'Unpin or clear some audio before preparing more.'})
      }
      if(!provider.isConfigured())return reply(503,{error:'Configure Doubao on the local server first.'})
      if(busy)return reply(409,{error:'Another speech request is running.'})
      const cancel=new AbortController()
      res.once('close',()=>cancel.abort())
      busy=true
      try{
        const {pcm}=await provider.synthesize({...params,signal:cancel.signal})
        if(res.destroyed||cancel.signal.aborted)return
        const wav=wave(pcm)
        let cached=false
        try{cached=cache?.put(key,course,wav)??false}
        catch{/* A completed preview can still play when a disk becomes full. */}
        if(preview)return send(wav,cached?'stored':'bypass')
        reply(200,{cached,hit:false})
      }finally{busy=false}
    }catch(error){
      if(res.destroyed)return
      const status=error.status||502
      const ref=error.logId?' · Log ID '+error.logId:''
      const code=error.providerStatus?' ('+error.providerStatus+')':''
      reply(status,{error:(error.status?error.message:'Unable to prepare narration.')+code+ref})
    }
  }
  handle.info=info
  return handle
}

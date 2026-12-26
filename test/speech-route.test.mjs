import assert from 'node:assert/strict'
import {once} from 'node:events'
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {test} from 'node:test'
import {companion} from '../library/server.mjs'

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8')
const lesson=JSON.parse(html.match(/<script id="data" type="application\/json">([^<]+)<\/script>/)[1])
const vivi={lang:'zh',speaker:'zh_female_vv_uranus_bigtts'}
const dongbei={...vivi,dialect:'dongbei'}
const read={...dongbei,action:'read',cue:0}
const prepare={...read,action:'prepare',confirmed:true}
const preview={...dongbei,action:'preview'}

// Only loopback traffic. Every synthesis returns distinct bytes to detect stale replacements.
async function fixture(t){
  const dir=mkdtempSync(join(tmpdir(),'magpie-speech-'))
  const calls=[]
  let server,origin,headers
  const speech={
    configured:true,fail:false,
    isConfigured(){return this.configured},
    async synthesize({text,lang,speaker,dialect}){
      calls.push({text,lang,speaker,dialect})
      if(this.fail)throw Error('private provider detail')
      return {pcm:Buffer.alloc(4800,calls.length)}
    }
  }
  async function close(){
    if(server?.listening)await new Promise(resolve=>server.close(resolve))
  }
  t.after(async()=>{await close();rmSync(dir,{recursive:true,force:true})})
  async function start(source=html){
    await close()
    const reader=join(dir,'lesson-'+calls.length+'.html')
    writeFileSync(reader,source)
    server=companion({reader,filename:':memory:',cacheDir:join(dir,'cache'),speech})
    server.listen(0,'127.0.0.1')
    await once(server,'listening')
    origin='http://127.0.0.1:'+server.address().port
    const page=await (await fetch(origin)).text()
    const token=page.match(/name="reader-library" content="([^"]+)"/)[1]
    headers={'X-Reader-Library':token,'Content-Type':'application/json',Origin:origin}
  }
  async function request(command,expected=200){
    const options=command?{method:'POST',body:JSON.stringify(command)}:{}
    const response=await fetch(origin+'/api/speech',{headers,...options})
    if(Array.isArray(expected))assert.ok(expected.includes(response.status),command.action)
    else assert.equal(response.status,expected,command?.action||'status')
    assert.equal(response.headers.get('cache-control'),'no-store')
    if(expected===204)return
    if(response.headers.get('content-type')==='audio/wav'){
      const data=Buffer.from(await response.arrayBuffer())
      assert.equal(data.toString('ascii',0,4),'RIFF')
      return data
    }
    return response.json()
  }
  await start()
  return {calls,speech,start,request,cache:async()=>(await request()).cache}
}

test('fixed preview and prepared cues survive restart and work without a key',async t=>{
  const {calls,speech,start,request,cache}=await fixture(t)
  const {enabled,limit,target}=await cache()
  assert.deepEqual([enabled,limit,target],[true,500_000_000,300_000_000])
  const sample=await request(preview)
  await request(read,204)
  assert.equal(calls.length,1)
  const result=await request(prepare)
  assert.equal(result.cached,true)
  assert.equal(result.hit,false)
  assert.deepEqual(calls[1],{...dongbei,text:lesson.cues[0].zh})
  assert.equal((await request(prepare)).hit,true)
  const wav=await request(read)
  assert.notDeepEqual(wav,sample)
  speech.configured=false
  await start()
  assert.deepEqual(await request(preview),sample)
  assert.deepEqual(await request(read),wav)
  await request({...read,dialect:undefined},204)
  await request({...read,dialect:undefined,speaker:'zh_female_xiaohe_uranus_bigtts'},204)
  await request({...read,cue:1},204)
  await request({...prepare,cue:1},503)
  assert.equal(calls.length,2)
})

test('only changed text misses, including after a lesson is renamed',async t=>{
  const {calls,start,request}=await fixture(t)
  const advanced=lesson.cues.length
  await request(prepare)
  await request({...prepare,cue:advanced})
  assert.equal(calls[1].text,lesson.pages[0].tabs[0].linesZh[0])
  const changed=html.replace(JSON.stringify(lesson.cues[0].zh),JSON.stringify('今天的天空很蓝。'))
  assert.ok(changed!==html)
  await start(changed)
  await request(read,204)
  await request({...read,cue:advanced})
  assert.equal(calls.length,2)
})

test('generation requires confirmation, rejects invalid cue IDs and preserves good audio on failure',async t=>{
  const {calls,request,speech,cache}=await fixture(t)
  await request({...prepare,confirmed:false},400)
  await request({...prepare,cue:-1},400)
  assert.equal(calls.length,0)
  // Unknown text may be rejected or ignored. Only the installed script may reach TTS.
  await request({...prepare,text:'Untrusted note'},[200,400])
  await request(prepare)
  assert.deepEqual(calls.map(c=>c.text),[lesson.cues[0].zh])
  const old=await request(read)
  speech.fail=true
  const error=await request({...prepare,refresh:true},502)
  assert.doesNotMatch(JSON.stringify(error),/private provider detail/)
  assert.deepEqual(await request(read),old)
  await request({...prepare,cue:1},502)
  await request({...read,cue:1},204)
  assert.equal((await cache()).count,1)
  speech.fail=false
  await request({...prepare,refresh:true})
  assert.notDeepEqual(await request(read),old)
})

test('disabling bypasses storage, pinning persists and deletion is explicit',async t=>{
  const {calls,start,request,cache}=await fixture(t)
  await request(prepare)
  await request({action:'pin',value:true})
  await request({action:'enable',value:false})
  await start()
  const {enabled,pinned,count}=await cache()
  assert.deepEqual([enabled,pinned,count],[false,true,1])
  await request(read,204)
  await request({action:'enable',value:true})
  await request(read)
  assert.equal(calls.length,1)
  await request({action:'clear',scope:'all'},400)
  await request(read)
  await request({action:'clear',scope:'course',confirmed:true})
  await request(read,204)
  await request(preview)
  await request({action:'clear',scope:'all',confirmed:true})
  assert.equal((await cache()).count,0)
})

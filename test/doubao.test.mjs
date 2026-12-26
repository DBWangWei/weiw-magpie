import assert from 'node:assert/strict'
import {test,beforeEach,afterEach} from 'node:test'
import {isConfigured,synthesize} from '../library/doubao.mjs'

const key='synthetic-test-key'
const cue={text:'下午好。',speaker:'zh_female_xiaohe_uranus_bigtts',lang:'zh'}
const headers={'X-Tt-Logid':'example-234'}
const packet='{"code":0,"data":"AAE="}'
const end='{"code":20000000}'
const valid=()=>new Response(packet+'\n'+end,{headers})
beforeEach(()=>{process.env.DOUBAO_SPEECH_API_KEY=key})
afterEach(()=>{delete process.env.DOUBAO_SPEECH_API_KEY})

test('only configured requests with supported options can reach Doubao',async()=>{
  let calls=0
  const request=()=>{calls++;return valid()}
  for(const invalid of [{text:'  '},{text:'讲'.repeat(1400)},{lang:'fr'},{speaker:'a/b'},
    {dialect:'dongbei'},{speaker:'zh_female_vv_uranus_bigtts',lang:'en',dialect:'dongbei'}]){
    await assert.rejects(synthesize({...cue,...invalid},request),{status:400})
  }
  delete process.env.DOUBAO_SPEECH_API_KEY
  assert.equal(isConfigured(),false)
  await assert.rejects(synthesize(cue,request),{status:503})
  assert.equal(calls,0)
})

test('V3 sends fresh request IDs and keeps dialect and language mutually exclusive',async()=>{
  assert.equal(isConfigured(),true)
  const ids=new Set()
  for(const [options,additions] of [
    [cue,{explicit_language:'zh-cn'}],
    [{lang:'en',text:'Good afternoon.',speaker:'en_female_demo'},{explicit_language:'en'}],
    [{...cue,speaker:'zh_female_vv_uranus_bigtts',dialect:'dongbei'},{explicit_dialect:'dongbei'}]
  ]){
    const result=await synthesize(options,(url,init)=>{
      assert.equal(url,'https://openspeech.bytedance.com/api/v3/tts/unidirectional')
      assert.equal(init.method,'POST')
      assert.equal(init.redirect,'error')
      assert.equal(init.headers['X-Api-Key'],key)
      assert.equal(init.headers['X-Api-Resource-Id'],'seed-tts-2.0')
      const id=init.headers['X-Api-Request-Id']
      assert.match(id,/^[a-f0-9-]{36}$/)
      ids.add(id)
      assert.deepEqual(JSON.parse(init.body),{req_params:{
        text:options.text,speaker:options.speaker,additions:JSON.stringify(additions),
        audio_params:{format:'pcm',sample_rate:24000}
      }})
      return valid()
    })
    assert.deepEqual(result,{pcm:Buffer.from([0,1]),logId:'example-234'})
  }
  assert.equal(ids.size,3)
})

test('a stream split across UTF-8, SSE and PCM boundaries is assembled in order',async()=>{
  const wire=': keep-alive\r\nevent: message\r\ndata: {"code":0,"message":"成功","data":"AQ=="}\r\n\r\n'+
    'data: '+packet+'\n\ndata: {"code":20000000,"data":"Ag=="}'
  const stream=new ReadableStream({
    start(controller){
      for(const b of Buffer.from(wire))controller.enqueue(Uint8Array.of(b))
      controller.close()
    }
  })
  const {pcm}=await synthesize(cue,()=>new Response(stream))
  assert.deepEqual([...pcm],[1,0,1,2])
})

test('malformed, truncated, empty or misaligned PCM is never accepted',async()=>{
  for(const body of [packet,end,packet+'\n{"code":0,"data":"AQ=="}\n'+end,
    packet+'\n{"code":0,"data":"$%"}\n'+end,packet+'\n[DONE]',packet+'\n{"code":1}']){
    await assert.rejects(synthesize(cue,()=>new Response(body)),{status:502})
  }
})

test('provider failures return only safe status and log ID metadata',async()=>{
  for(const [request,providerStatus,logId] of [
    [()=>new Response(key,{status:401,headers}),401,'example-234'],
    [()=>new Response(JSON.stringify({code:45000001,message:key}),{headers}),45000001,'example-234'],
    [()=>new Response(key,{headers:{'X-Tt-Logid':key}}),undefined,''],
    [()=>{throw Error(key)},undefined,'']
  ]){
    await assert.rejects(synthesize(cue,request),error=>{
      assert.equal(error.status,502)
      assert.equal(error.providerStatus,providerStatus)
      assert.equal(error.logId,logId)
      assert.ok(!(error.stack+JSON.stringify(error)).includes(key))
      return true
    })
  }
})

test('cancellation stops a request without returning partial audio or an abort reason',async()=>{
  const controller=new AbortController()
  const cancelled={...cue,signal:controller.signal}
  await assert.rejects(synthesize(cancelled,()=>{
    controller.abort(Error(key))
    return valid()
  }),{status:499,message:'Speech request cancelled.'})
  let called=false
  await assert.rejects(synthesize(cancelled,()=>{called=true}),{status:499})
  assert.equal(called,false)
})

test('a timed-out connection fails with a gateway timeout and no retry',async t=>{
  const controller=new AbortController()
  t.mock.method(AbortSignal,'timeout',()=>controller.signal)
  let calls=0
  await assert.rejects(synthesize(cue,(_,init)=>{
    calls++
    controller.abort()
    init.signal.throwIfAborted()
  }),{status:504})
  assert.equal(calls,1)
})

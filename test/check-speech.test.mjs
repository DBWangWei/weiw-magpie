import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {test,beforeEach,afterEach} from 'node:test'
import {checkSpeech} from '../library/check-speech.mjs'

const syntheticKey=randomUUID()
const signed='https://fixture.invalid/test.wav?signature='+randomUUID()
beforeEach(()=>{
  process.env.DOUBAO_SPEECH_API_KEY=syntheticKey
  process.env.DOUBAO_TEST_AUDIO_URL=signed
})
afterEach(()=>{
  delete process.env.DOUBAO_SPEECH_API_KEY
  delete process.env.DOUBAO_TEST_AUDIO_URL
})

test('offline diagnostics stop before requests or writes when configuration is missing',async()=>{
  let calls=0
  const deps={request:()=>calls++,save:()=>calls++}
  for(const url of ['', 'not a url','http://example.invalid/a?sig=1','https://example.invalid/b']){
    process.env.DOUBAO_TEST_AUDIO_URL=url
    assert.equal((await checkSpeech('verify',deps)).status,'expected-signed-https-url')
  }
  delete process.env.DOUBAO_TEST_AUDIO_URL
  assert.equal((await checkSpeech('verify',deps)).ok,false)
  delete process.env.DOUBAO_SPEECH_API_KEY
  for(const cmd of ['make','verify'])assert.equal((await checkSpeech(cmd,deps)).status,'missing-key')
  assert.equal(calls,0)
})

test('make synthesizes only the fixed diagnostic and writes a mono 24 kHz WAV',async()=>{
  let data,body
  const report=await checkSpeech('make',{
    request:(_,init)=>{
      body=JSON.parse(init.body)
      return new Response('{"code":0,"data":"AAE="}\n{"code":20000000}',{headers:{'X-Tt-Logid':'tts-001'}})
    },
    save:wav=>{data=wav}
  })
  assert.deepEqual(report,{ok:true,status:20000000,logId:'tts-001'})
  assert.equal(body.req_params.text,'今天的天空很蓝。')
  assert.equal(body.req_params.speaker,'zh_female_xiaohe_uranus_bigtts')
  assert.equal(data.toString('ascii',0,4),'RIFF')
  assert.equal(data.readUInt16LE(22),1)
  assert.equal(data.readUInt32LE(24),24000)
  assert.equal(data.readUInt16LE(34),16)
  assert.deepEqual([...data.subarray(44)],[0,1])
})

function recognized(text,code='20000000',logId='asr-001'){
  return new Response(JSON.stringify({result:{text}}),{headers:{
    'X-Api-Status-Code':code,'X-Tt-Logid':logId
  }})
}

test('verify checks the V3 Flash result, ignoring only punctuation and spaces',async()=>{
  const calls=[]
  for(const [text,ok] of [['今天，的天空 很蓝！',true],['今天的天空很白。',false]]){
    const result=await checkSpeech('verify',{request:(endpoint,init)=>{
      calls.push({endpoint,init})
      return recognized(text)
    }})
    assert.deepEqual(result,{ok,status:20000000,logId:'asr-001'})
  }
  const {endpoint,init}=calls[0]
  assert.equal(endpoint,'https://openspeech.bytedance.com/api/v3/auc/bigmodel/recognize/flash')
  assert.equal(init.method,'POST')
  assert.equal(init.redirect,'error')
  assert.equal(init.headers['X-Api-Resource-Id'],'volc.bigasr.auc_turbo')
  assert.equal(init.headers['X-Api-Sequence'],'-1')
  assert.equal(init.headers['X-Api-Key'],syntheticKey)
  assert.match(init.headers['X-Api-Request-Id'],/^[a-f0-9-]{36}$/)
  assert.notEqual(init.headers['X-Api-Request-Id'],calls[1].init.headers['X-Api-Request-Id'])
  assert.deepEqual(JSON.parse(init.body),{audio:{url:signed},request:{model_name:'bigmodel'}})
})

test('malformed or failed diagnostics never return raw text, keys or signed URLs',async()=>{
  for(const [stage,request,status] of [
    ['verify',()=>new Response(signed,{status:403}),403],
    ['verify',()=>new Response('{}'),'invalid-status'],
    ['verify',()=>new Response(signed,{headers:{'X-Api-Status-Code':'20000000'}}),'asr-failed'],
    ['verify',()=>recognized(1,'20000000',syntheticKey),'invalid-result'],
    ['verify',()=>recognized(signed,'45000001',signed),45000001],
    ['verify',()=>{throw Error(signed)},'asr-failed'],
    ['make',()=>{throw Error(syntheticKey)},502]
  ]){
    assert.deepEqual(await checkSpeech(stage,{request,save:()=>assert.fail()}),{ok:false,status,logId:''})
  }
})

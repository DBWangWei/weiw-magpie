// Explicit, server-only round trip. The operator provides a signed read URL
// for the test WAV between stages. Neither command uploads or publishes files.
import {randomUUID} from 'node:crypto'
import {stdout,stderr} from 'node:process'
import {resolve} from 'node:path'
import {fileURLToPath} from 'node:url'
import {synthesize} from './doubao.mjs'
import {wave} from './speech.mjs'

const line='今天的天空很蓝。'
const endpoint='https://openspeech.bytedance.com/api/v3/auc/bigmodel/recognize/flash'
const normalize=text=>text.normalize('NFKC').replace(/[\s\p{P}]/gu,'')

// The diagnostic only streams its WAV to an explicitly supplied destination.
function sendClip(data){
  return new Promise((resolve,reject)=>stdout.write(data,error=>error?reject(error):resolve()))
}

export async function checkSpeech(stage,{request=globalThis.fetch,save=sendClip}={}){
  const key=process.env.DOUBAO_SPEECH_API_KEY?.trim()
  const url=process.env.DOUBAO_TEST_AUDIO_URL?.trim()
  // Only report known statuses and opaque trace IDs, even for malformed responses.
  function report(status,ok=false,id=''){
    const logId=id&&/^[A-Za-z0-9_-]{1,128}$/.test(id)&&!id.includes(key)&&!url?.includes(id)?id:''
    return {ok,status,logId}
  }
  if(!['make','verify'].includes(stage))return report('expected-make-or-verify')
  if(!key)return report('missing-key')
  if(stage==='make'){
    try{
      const {pcm,logId}=await synthesize({text:line,speaker:'zh_female_xiaohe_uranus_bigtts',lang:'zh'},request)
      try{await save(wave(pcm))}
      catch{return report('write-failed',false,logId)}
      return report(20000000,true,logId)
    }catch(error){
      return report(error.providerStatus??error.status??'tts-failed',false,error.logId)
    }
  }

  const parsed=URL.parse(url)
  if(parsed?.protocol!=='https:'||parsed.username||parsed.password||parsed.hash||!parsed.search)
    return report('expected-signed-https-url')
  let logId=''
  try{
    const response=await request(endpoint,{
      method:'POST',redirect:'error',signal:AbortSignal.timeout(60000),
      headers:{
        'Content-Type':'application/json','X-Api-Key':key,
        'X-Api-Request-Id':randomUUID(),'X-Api-Sequence':'-1',
        'X-Api-Resource-Id':'volc.bigasr.auc_turbo'
      },
      body:JSON.stringify({audio:{url},request:{model_name:'bigmodel'}})
    })
    logId=response.headers.get('X-Tt-Logid')
    const code=response.headers.get('X-Api-Status-Code')
    if(!response.ok||code!=='20000000'){
      await response.body?.cancel()
      return report(!response.ok?response.status:/^\d{8}$/.test(code)?Number(code):'invalid-status',false,logId)
    }
    const text=(await response.json())?.result?.text
    if(typeof text!=='string')return report('invalid-result',false,logId)
    return report(20000000,normalize(text)===normalize(line),logId)
  }catch{return report('asr-failed',false,logId)}
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
  if(process.argv[2]==='make'&&stdout.isTTY){
    stderr.write('Pipe the test WAV to a trusted destination before running make.\n')
    process.exitCode=1
  }else{
    const {ok,status,logId}=await checkSpeech(process.argv[2])
    console.error(ok?'PASS':'FAIL','status='+status,'X-Tt-Logid='+(logId||'-'))
    process.exitCode=ok?0:1
  }
}

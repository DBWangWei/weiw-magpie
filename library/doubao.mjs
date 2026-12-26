// Server only. Neither the key nor upstream response bodies belong in the reader.
import {randomUUID} from 'node:crypto'

const endpoint='https://openspeech.bytedance.com/api/v3/tts/unidirectional'
export const resource='seed-tts-2.0'
const success=20000000
const maxResponseBytes=24*1024*1024

export function isConfigured(){
  return Boolean(process.env.DOUBAO_SPEECH_API_KEY?.trim())
}

class SpeechError extends Error {
  constructor(status,message,logId='',providerStatus){
    super(message)
    this.status=status
    this.logId=logId
    this.providerStatus=providerStatus
  }
}

export function parameters({text,speaker,lang,dialect}){
  if(typeof text!=='string'||!text.trim()||Buffer.byteLength(text)>4096)
    throw new SpeechError(400,'Enter one narration passage of up to 4096 UTF-8 bytes.')
  if(typeof speaker!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(speaker))
    throw new SpeechError(400,'Choose a valid Doubao voice ID.')
  if(lang!=='zh'&&lang!=='en')throw new SpeechError(400,'Choose English or Mandarin.')
  if(dialect!=null&&dialect!==''&&
    !(dialect==='dongbei'&&lang==='zh'&&speaker==='zh_female_vv_uranus_bigtts'))
    throw new SpeechError(400,'The Northeast dialect requires the Chinese VV voice.')
  const additions=dialect?{explicit_dialect:dialect}:{explicit_language:lang==='zh'?'zh-cn':'en'}
  return {text,speaker,audio_params:{format:'pcm',sample_rate:24000},additions:JSON.stringify(additions)}
}

// Network chunks can split a UTF-8 character, an audio packet or a line ending.
async function* lines(body){
  const decoder=new TextDecoder('utf-8',{fatal:true})
  let pending='',received=0
  for await(const bytes of body){
    received+=bytes.byteLength
    if(received>maxResponseBytes)throw Error('Speech response too large')
    const parts=decoder.decode(bytes,{stream:true}).split('\n')
    parts[0]=pending+parts[0]
    pending=parts.pop()
    yield* parts
  }
  yield pending+decoder.decode()
}

async function readAudio(body,logId,signal){
  const chunks=[]
  let size=0
  for await(const line of lines(body)){
    signal.throwIfAborted()
    const frame=line.trim()
    if(!frame||frame.startsWith(':')||/^(event|id|retry):/.test(frame))continue
    const {code,data}=JSON.parse(frame.replace(/^data:\s*/,''))
    if(code!==0&&code!==success){
      const status=Number.isSafeInteger(code)?code:undefined
      throw new SpeechError(502,'Doubao rejected the speech request.',logId,status)
    }
    if(data!=null&&data!==''){
      if(typeof data!=='string')throw Error('Invalid speech packet')
      const audio=Buffer.from(data,'base64')
      // Buffer.from otherwise accepts partial and malformed base64.
      if(audio.toString('base64')!==data)throw Error('Malformed speech packet')
      chunks.push(audio)
      size+=audio.length
    }
    if(code===success){
      if(!size||size%2)break
      return Buffer.concat(chunks,size)
    }
  }
  throw new SpeechError(502,'Doubao returned incomplete audio.',logId)
}

// Return only complete, mono 24 kHz signed PCM16. The caller handles packaging.
export async function synthesize(options,request=globalThis.fetch,key=process.env.DOUBAO_SPEECH_API_KEY?.trim()){
  const req_params=parameters(options??{})
  if(!key)throw new SpeechError(503,'Doubao speech is not configured on this server.')
  const timeout=AbortSignal.timeout(60000)
  const signal=options.signal?AbortSignal.any([timeout,options.signal]):timeout
  let logId=''
  try{
    signal.throwIfAborted()
    const response=await request(endpoint,{
      method:'POST',redirect:'error',signal,
      headers:{
        'Content-Type':'application/json',
        'X-Api-Key':key,
        'X-Api-Request-Id':randomUUID(),
        'X-Api-Resource-Id':resource
      },
      body:JSON.stringify({req_params})
    })
    const id=response.headers.get('X-Tt-Logid')
    if(id&&/^[A-Za-z0-9_-]{1,128}$/.test(id)&&!id.includes(key))logId=id
    if(!response.ok){
      await response.body?.cancel()
      throw new SpeechError(502,'Doubao could not process the speech request.',logId,response.status)
    }
    const pcm=await readAudio(response.body,logId,signal)
    return {pcm,logId}
  }catch(error){
    if(signal.aborted){
      if(timeout.aborted)throw new SpeechError(504,'Doubao speech timed out.',logId)
      throw new SpeechError(499,'Speech request cancelled.',logId)
    }
    if(error instanceof SpeechError)throw error
    // A fetch or JSON parser error can include arbitrary text from the provider.
    throw new SpeechError(502,'Could not read audio from Doubao.',logId)
  }
}

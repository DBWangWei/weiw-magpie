import * as doubao from './doubao.mjs'
import {macKeychain} from './mac-keychain.mjs'

const probe={lang:'zh',speaker:'zh_female_vv_uranus_bigtts',dialect:'dongbei',text:'今天的天空很蓝。'}

// The only public interface to a credential is to use it. Returning a fixed set
// of metadata also keeps native errors and subprocess output off the wire.
export async function createSpeechAccount({
  environmentKey=process.env.DOUBAO_SPEECH_API_KEY, native, request=globalThis.fetch
}={}){
  if(native===undefined)native=await macKeychain()
  let active=environmentKey?.trim()||''
  const hasEnvironment=Boolean(active)
  let source=active?'environment':'none'
  let saved=false,locked=false,issue=false

  async function change(command,signal){
    let reply
    try{reply=await native(command,signal)}
    catch{return 'error'}
    if(!reply||!['ok','denied','missing','cancelled','error'].includes(reply.status))return 'error'
    if(reply.status!=='ok'){
      if(reply.status==='denied')locked=true
      if(reply.status==='missing')locked=saved=false
      return reply.status
    }
    if(command==='remove'){
      active=''
      source='none'
      saved=locked=false
    }else{
      if(typeof reply.key!=='string'||!/^[!-~]{1,4096}$/.test(reply.key)||typeof reply.remembered!=='boolean')
        return 'error'
      active=reply.key
      source=reply.remembered?'keychain':'session'
      if(reply.remembered){saved=true;locked=false}
    }
    issue=false
    return 'ok'
  }
  if(native)issue=(await change('load'))==='error'

  const synthesize=options=>doubao.synthesize(options,request,active)
  return {
    synthesize,
    isConfigured:()=>Boolean(active),
    account:()=>({source,saved,locked,native:!!native,hasEnvironment,issue}),
    async manage(operation,signal){
      if(operation==='test'){
        // Deliberately bypass the audio cache to verify the current key.
        await synthesize({...probe,signal})
        return 'verified'
      }
      if(!native||!['edit','remove','unlock'].includes(operation))return 'unavailable'
      return change(operation,signal)
    }
  }
}

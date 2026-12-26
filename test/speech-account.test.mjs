import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {EventEmitter} from 'node:events'
import {test} from 'node:test'
import {createSpeechAccount} from '../library/speech-account.mjs'
import {speechEndpoint} from '../library/speech.mjs'

// The native adapter is the only component with access to the credential store.
function fixture(){
  const env=randomUUID(),session=randomUUID(),saved=randomUUID()
  const requests=[],commands=[]
  let entry
  const storage={
    edit:()=>({status:'ok',key:session,remembered:false}),
    load:()=>entry?{status:'ok',key:entry,remembered:true}:{status:'missing'},
    unlock:()=>storage.load(),
    remove(){entry=undefined;return {status:'ok'}}
  }
  async function start(environmentKey=env){
    const account=await createSpeechAccount({environmentKey,
      native:async command=>{commands.push(command);return storage[command]()},
      request:async(_,init)=>{
        const token=init.headers['X-Api-Key']
        requests.push([env,session,saved].indexOf(token))
        return new Response('{"code":0,"data":"AAE="}\n{"code":20000000}')
      }
    })
    const handle=speechEndpoint(account,'',null)
    async function command(operation,extras={},expected=200){
      let status,value
      await handle({action:'account',operation,...extras},new EventEmitter(),(code,body)=>{status=code;value=body})
      assert.equal(status,expected)
      const serialized=JSON.stringify({account,value,info:handle.info()})
      assert.ok(![env,session,saved].some(secret=>serialized.includes(secret)))
      return value
    }
    return {info:handle.info,command,probe:()=>command('test',{confirmed:true})}
  }
  return {start,storage,requests,commands,save:()=>{
    storage.edit=()=>{entry=saved;return {status:'ok',key:entry,remembered:true}}
  }}
}

test('only explicit Keychain saves survive a restart and override the environment',async()=>{
  const f=fixture()
  const a=await f.start()
  assert.equal(a.info().account.source,'environment')
  await a.probe()
  await a.command('edit')
  assert.equal(a.info().account.source,'session')
  await a.probe()
  assert.equal((await f.start('')).info().configured,false)
  f.save()
  await a.command('edit')
  const b=await f.start()
  assert.equal(b.info().account.source,'keychain')
  await b.probe()
  await b.command('remove')
  assert.equal(b.info().configured,false)
  await b.command('test',{confirmed:true},503)
  assert.equal((await f.start('')).info().configured,false)
  assert.equal((await f.start()).info().account.source,'environment')
  assert.deepEqual(f.requests,[0,1,2])
})

test('an inaccessible item requires a user operation, cancellation and errors preserve the active key',async()=>{
  const f=fixture()
  f.save()
  await (await f.start()).command('edit')
  f.storage.unlock=f.storage.load
  f.storage.load=()=>({status:'denied'})
  const a=await f.start('')
  assert.equal(a.info().account.locked,true)
  assert.equal(a.info().configured,false)
  await a.command('unlock')
  assert.equal(a.info().account.locked,false)
  f.storage.edit=()=>({status:'cancelled'})
  f.storage.remove=()=>{throw new Error('internal helper failure')}
  assert.equal((await a.command('edit')).result,'cancelled')
  assert.equal((await a.command('remove')).result,'error')
  await a.probe()
  assert.deepEqual(f.requests,[2])
})

test('HTTP rejects raw credentials, read commands, and tests without explicit consent',async()=>{
  const f=fixture(),a=await f.start()
  await a.command('edit',{key:randomUUID()},400)
  await a.command('load',{},400)
  await a.command('test',{},400)
  await a.command('test',{confirmed:'true'},400)
  assert.deepEqual(f.requests,[])
  assert.deepEqual(f.commands,['load'])
})

test('web clients can never receive a key even through malformed native replies and provider errors',async()=>{
  const secret=randomUUID()
  const a=await createSpeechAccount({environmentKey:'',native:async op=>{
    if(op==='load')return {status:'ok',key:secret,remembered:true}
    if(op==='edit')throw new Error(secret)
    return {status:secret,key:secret}
  },request:async()=>{throw new Error(secret)}})
  assert.equal(await a.manage('edit'),'error')
  assert.equal(await a.manage('remove'),'error')
  await assert.rejects(a.manage('test'),error=>error.status===502&&!error.message.includes(secret))
  assert.equal(JSON.stringify(a.account()).includes(secret),false)
})

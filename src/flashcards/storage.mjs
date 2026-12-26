import {packageOf,transition,validate} from './model.mjs'

// Each adapter exposes read() and commit(revision, command). Refuse a stale
// write, even for two tabs in the same browser. Never fork a disconnected
// SQLite session into a parallel browser history.
export async function connect(course){
  const token=document.querySelector('meta[name="reader-library"]')?.content
  if(token){
    const request=async payload=>{
      const response=await fetch('/api/library',{
        method:payload?'POST':'GET',cache:'no-store',
        headers:{'X-Reader-Library':token,'Content-Type':'application/json'},
        body:payload?JSON.stringify(payload):undefined
      }).catch(()=>{throw Error('Library offline. Start the companion and reload this page.')})
      const value=await response.json()
      if(!response.ok)throw Error(value.error)
      return validate(value)
    }
    return {label:'SQLite · this computer',read:()=>request(),commit:(version,command)=>request({version,command})}
  }
  const seed=validate(packageOf(course))
  function update(state,version,cmd){
    if(state.version!==version)throw Error('Library changed in another tab. Reopen Flashcards to refresh.')
    return transition(state,cmd)
  }
  let db
  try{
    db=await new Promise((resolve,reject)=>{
      const r=indexedDB.open('weiw-magpie.learning.v1',1)
      r.onupgradeneeded=()=>r.result.createObjectStore('library')
      r.onerror=()=>reject(r.error)
      r.onsuccess=()=>resolve(r.result)
    })
  }catch{
    let transient=seed
    return {label:'Session only · export before closing',read:async()=>transient,
      commit:async(v,c)=>(transient=update(transient,v,c))}
  }
  function transact(version,command){
    return new Promise((resolve,reject)=>{
      const tx=db.transaction('library',command?'readwrite':'readonly')
      const store=tx.objectStore('library'),request=store.get('current')
      let value,error
      request.onsuccess=()=>{
        try{
          value=request.result?validate(request.result):seed
          if(command){value=update(value,version,command);store.put(value,'current')}
        }catch(e){error=e;tx.abort()}
      }
      tx.oncomplete=()=>resolve(value)
      tx.onabort=()=>reject(error||tx.error||Error('Browser storage unavailable.'))
    })
  }
  return {label:'Browser · local copy',read:()=>transact(),commit:transact,close:()=>db.close()}
}

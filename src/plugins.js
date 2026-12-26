
// Reader extension protocol v1. Trusted, local code runs in the lesson's page.
;(()=>{
 const plugins=new Map(),actions=new Map(),settings=new Map(),bindings=new Map()
 const updates=new EventTarget()
 const hostKeys=new Set('ablcmnrtvfhyz'.toUpperCase())
 const checkId=id=>{
   if(typeof id!=='string'||!/^[a-z][a-zA-Z0-9-]*$/.test(id))throw Error('Invalid plugin identifier '+id)
 }
 function validate(field,value){
   if(field.type==='number'){
     if(typeof value==='string'&&value.trim())value=Number(value)
     const steps=(value-(field.min??0))/(field.step??1)
     if(typeof value==='number'&&Number.isFinite(value)&&value>=(field.min??-Infinity)&&value<=(field.max??Infinity)&&
        Math.abs(steps-Math.round(steps))<1e-7)return value
   }else if(field.type==='boolean'&&typeof value==='boolean')return value
   else if(field.type==='text'&&typeof value==='string'&&value.length<=(field.maxLength??Infinity))return value
   else if(field.type==='select'&&field.options?.some(s=>s.value===value))return value
   throw Error('Invalid value for '+field.id)
 }
 function setSetting(id,value){
   const field=settings.get(id)
   if(!field)throw Error('Unknown plugin setting '+id)
   const next=validate(field,value)
   if(next===field.value)return next
   field.value=next
   persist('plugin.'+id,next)
   plugins.get(id.split('.')[0]).changes.dispatchEvent(new CustomEvent('change',{detail:{key:id.split('.')[1],value:next}}))
   window.dispatchEvent(new CustomEvent('reader:plugin-setting',{detail:{id,value:next}}))
   return next
 }
 function persist(key,value){
   const saved=saveLocal(key,value)
   if(!saved)message('Browser storage unavailable. Plugin changes apply to this session only.')
   return saved
 }
 function run(id,...args){
   const action=actions.get(id)
   if(!action)throw Error('Unknown plugin action '+id)
   return action.invoke(...args)
 }
 function lesson(){
   return Object.freeze({pageId:current.id,slide:Number(current.id.slice(1)),title:current.name,
     step:current.step+1,cue:idx,language,playing})
 }
 let last=lesson(),pending=false
 function syncLesson(){
   // Several parts of navigation update in the same turn. Publish once they agree.
   if(pending)return
   pending=true
   queueMicrotask(()=>{
     pending=false
     const next=lesson()
     if(Object.keys(last).some(key=>last[key]!==next[key])){
       last=next
       updates.dispatchEvent(new CustomEvent('lesson',{detail:next}))
     }
   })
 }
 function register(manifest,activate){
   const {id,title,apiVersion,commands={},settings:fields={}}=structuredClone(manifest)
   checkId(id)
   if(apiVersion!==1||typeof title!=='string'||!title.trim()||typeof activate!=='function')throw Error('Expected a v1 plugin and an activation function')
   if(plugins.has(id))throw Error('Already registered '+id)
   const qualified=key=>id+'.'+key
   const prefix='plugin.'+id+'.'
   const controller=new AbortController(),{signal}=controller,changes=new EventTarget()
   const toolbar=document.createElement('div'),overlay=document.createElement('div')
   toolbar.dataset.plugin=overlay.dataset.plugin=id
   overlay.className='pluginOverlay'
   const dispose=()=>{
     if(signal.aborted)return
     controller.abort()
     toolbar.remove()
     overlay.remove()
     for(const [key,action] of actions)if(key.startsWith(id+'.')){
       bindings.delete(action.shortcut)
       actions.delete(key)
     }
     for(const key of settings.keys())if(key.startsWith(id+'.'))settings.delete(key)
     plugins.delete(id)
   }
   plugins.set(id,{changes,dispose})
   try{
     for(const [key,spec] of Object.entries(fields)){
       checkId(key)
       const field={description:'',...spec,id:qualified(key),group:title}
       if(!field.label)throw Error('Missing label for '+field.id)
       field.value=validate(field,field.default)
       try{field.value=validate(field,loadLocal(prefix+key,field.default))}catch{}
       settings.set(field.id,field)
     }
     const handlers=activate(Object.freeze({
       toolbar,overlay,signal,run,lesson,
       selection:selectionSource,goToSource,
       publish:(name,detail)=>updates.dispatchEvent(new CustomEvent(qualified(name),{detail:structuredClone(detail)})),
       onEvent:(name,fn)=>updates.addEventListener(name,e=>fn(structuredClone(e.detail)),{signal}),
       addSelectionAction:(label,title,fn)=>selectionAction(label,title,fn,signal),
       beginStudy:()=>{if(playing)pause();dismissInk()},
       setting:key=>settings.get(qualified(key))?.value,
       setSetting:(key,value)=>setSetting(qualified(key),value),
       onSetting:fn=>changes.addEventListener('change',e=>fn(e.detail.key,e.detail.value),{signal}),
       onLesson:fn=>updates.addEventListener('lesson',e=>fn(e.detail),{signal}),
       load:fallback=>loadLocal(prefix+'state.v1',fallback),
       // Background counters report storage availability inside their own UI.
       save:(data,{quiet=false}={})=>(quiet?saveLocal:persist)(prefix+'state.v1',data),
       openSettings:()=>openSettings('plugins'),notice:message,icon
     }))
     for(const [key,spec] of Object.entries(commands)){
       checkId(key)
       const full=qualified(key),shortcut=spec.shortcut||''
       if(!spec.label||!Object.hasOwn(handlers,key)||typeof handlers[key]!=='function')throw Error('Missing label or handler for '+full)
       if(shortcut){
         if(!/^(Shift\+)?[A-Z]$/.test(shortcut)||hostKeys.has(shortcut.at(-1))||bindings.has(shortcut))
           throw Error('Unavailable shortcut '+shortcut)
         bindings.set(shortcut,full)
       }
       actions.set(full,{id:full,group:title,label:spec.label,shortcut,menu:spec.menu!==false,invoke:handlers[key]})
     }
     $('pluginBar').append(toolbar)
     document.body.append(overlay)
     return dispose
   }catch(error){dispose();throw error}
 }
 window.addEventListener('keydown',event=>{
   if(event.altKey||event.ctrlKey||event.metaKey||event.defaultPrevented||event.repeat||event.isComposing||
     event.composedPath()[0].closest('input,textarea,select,[contenteditable]')||document.querySelector('dialog[open]'))return
   const id=bindings.get((event.shiftKey?'Shift+':'')+event.key.toUpperCase())
   if(!id)return
   event.preventDefault()
   try{Promise.resolve(run(id)).catch(error=>message(error.message))}catch(error){message(error.message)}
 })
 window.ReaderPlugins=Object.freeze({
   apiVersion:1,register,run,settings:()=>structuredClone([...settings.values()]),setSetting,
   commands:()=>[...actions.values()].filter(a=>a.menu).map(({id,label,group,shortcut})=>({id,label,group,shortcut})),
   unregister:id=>plugins.get(id)?.dispose(),syncLesson
 })
})()

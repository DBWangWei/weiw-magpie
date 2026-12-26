import assert from 'node:assert/strict'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {chromium,webkit} from 'playwright'

const lesson=pathToFileURL(process.argv[2]||join(import.meta.dirname,'..','index.html')).href
const engines={chromium,webkit}
for(const name of process.argv[3]?[process.argv[3]]:['chromium','webkit']){
 const browser=await engines[name].launch()
 try{
   const page=await browser.newPage({viewport:{width:1440,height:900}})
   page.setDefaultTimeout(6000)
   const errors=[]
   page.on('pageerror',e=>errors.push(e.message))
   await page.route(/^https?:/,route=>{errors.push(route.request().url());return route.abort()})
   await page.addInitScript(()=>{
     // Deadlines move in fixed increments even across hard reloads.
     let now=Number(sessionStorage.timerNow)||1_800_000_000_000
     Date.now=()=>now
     window.advance=ms=>{now+=ms;sessionStorage.timerNow=now}
   })
   await page.goto(lesson)
   const press=key=>page.keyboard.press(key)
   const act=key=>page.evaluate(k=>ReaderPlugins.run('pomodoro.'+k),key)
   const get=()=>act('status')
   const step=ms=>page.evaluate(n=>{advance(n);return ReaderPlugins.run('pomodoro.status')},ms)
   const configure=(key,value)=>page.evaluate(([k,v])=>ReaderPlugins.setSetting('pomodoro.'+k,v),[key,value])
   const time=()=>page.locator('#pomodoroTime').textContent()
   const panel=page.locator('#pomodoroPanel')
   assert.equal(await time(),'25:00')
   assert.ok(await page.locator('#pomodoro').evaluate(el=>el.offsetWidth<=135))
   assert.equal(await page.evaluate(()=>ReaderPlugins.commands().find(c=>c.id==='pomodoro.toggle').shortcut),'P')
   await configure('focus',1)
   await configure('short',2)
   await configure('long',3)
   await configure('rounds',2)
   assert.equal(await time(),'01:00')
   await assert.rejects(()=>configure('focus',0))
   await assert.rejects(()=>configure('focus',1.1))
   await assert.rejects(()=>configure('autoStart','false'))
   await press('p')
   assert.equal((await step(15500)).remainingMs,44500)
   assert.equal(await time(),'00:45')
   await page.locator('#pomodoroToggle').click()
   assert.equal((await step(35000)).remainingMs,44500)
   await page.reload()
   assert.equal((await get()).remainingMs,44500)
   assert.equal((await get()).running,false)
   await page.locator('#pomodoroToggle').click()
   await step(5000)
   await page.reload()
   assert.equal((await get()).remainingMs,39500)
   assert.equal((await get()).running,true)
   await configure('focus',3)
   assert.equal((await get()).spanMs,60000)
   await press('Shift+P')
   assert.equal(await panel.isVisible(),true)
   assert.match(await panel.innerText(),/New duration/)
   await press('p')
   assert.equal((await get()).running,false)
   await press('Shift+P')
   assert.equal(await panel.isVisible(),false)
   await act('start')
   assert.deepEqual(await step(39500),{phase:'short',remainingMs:120000,running:false,completed:1,spanMs:120000})
   await act('start')
   assert.equal((await step(120001)).phase,'focus')
   assert.equal((await get()).remainingMs,180000)
   await configure('autoStart',true)
   await act('start')
   assert.deepEqual(await step(180000),{phase:'long',remainingMs:180000,running:true,completed:2,spanMs:180000})
   await act('pause')
   await act('skip')
   assert.equal((await get()).phase,'focus')
   await act('start')
   await step(12000)
   await act('reset')
   assert.equal((await get()).remainingMs,180000)
   await act('start')
   const away=await step(86_400_000)
   assert.equal(away.running,false)
   assert.equal(away.completed,3)
   assert.equal(away.phase,'short')
   console.log(name,'timer deadlines, pause, storage, cycle, background catch-up passed')
   await page.setViewportSize({width:360,height:680})
   assert.ok(await page.locator('#pomodoro').evaluate(el=>el.offsetWidth<=105))
   await page.locator('#pomodoroDetails').click()
   assert.equal(await panel.isVisible(),true)
   assert.equal(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth),true)
   await panel.locator('[data-phase=focus]').click()
   assert.equal((await get()).phase,'focus')
   await panel.locator('[data-toggle]').click()
   assert.equal((await get()).running,true)
   await panel.locator('[data-skip]').click()
   assert.equal((await get()).completed,3)
   await press('Escape')
   await panel.waitFor({state:'hidden'})
   await page.setViewportSize({width:1440,height:900})
   await press('/')
   await page.locator('#query').focus()
   await press('p')
   assert.equal((await get()).running,false)
   await press('Escape')
   await page.locator('#searchDialog').waitFor({state:'hidden'})
   const fixture=await page.evaluate(()=>{
     window.observed=[]
     window.unloadProbe=ReaderPlugins.register({
       apiVersion:1,id:'probe',title:'Probe',
       settings:{color:{label:'Choose color',type:'select',options:[{value:'red',label:'Red'},{value:'blue',label:'Blue'}],default:'blue'},
         text:{label:'Text',type:'text',default:'Test'}},
       commands:{echo:{label:'Echo',shortcut:'Q'}}
     },ctx=>{
       const b=document.createElement('button')
       b.textContent='Probe'
       b.onclick=()=>ctx.run('probe.echo','click')
       ctx.toolbar.append(b)
       ctx.onSetting((key,value)=>observed.push([key,value]))
       ctx.onLesson(snapshot=>observed.push(['lesson',snapshot.pageId]))
       ctx.signal.addEventListener('abort',()=>observed.push('disposed'))
       return {echo:(value='shortcut')=>{observed.push(value);return ctx.setting('text')+' '+value}}
     })
     ReaderPlugins.setSetting('probe.color','red')
     let rejects=0
     for(const shortcut of ['Q','P','V']){
       try{ReaderPlugins.register({apiVersion:1,id:'conflict',title:'Conflict',commands:{action:{label:'Go',shortcut}}},()=>({action(){}}))}
       catch{rejects++}
     }
     return {echo:ReaderPlugins.run('probe.echo','programmatic'),rejects,commands:ReaderPlugins.commands().filter(c=>c.group==='Probe'),
       settings:ReaderPlugins.settings().filter(c=>c.group==='Probe').length}
   })
   assert.deepEqual(fixture,{echo:'Test programmatic',rejects:3,commands:[{id:'probe.echo',label:'Echo',shortcut:'Q',group:'Probe'}],settings:2})
   await page.locator('[data-plugin=probe] button').click()
   await press('q')
   await page.locator('#nextPage').click()
   await page.evaluate(()=>unloadProbe())
   await press('q')
   assert.deepEqual(await page.evaluate(()=>observed),[['color','red'],'programmatic','click','shortcut',['lesson','p02'],'disposed'])
   assert.equal(await page.locator('[data-plugin=probe]').count(),0)
   await assert.rejects(()=>page.evaluate(()=>ReaderPlugins.run('probe.echo')))
   assert.deepEqual(errors,[])
   console.log(name,'toolbar, details, shortcut isolation, second plugin, notifications and cleanup passed')
 }finally{await browser.close()}
}


// A bundled extension. All host interactions go through the v1 API.
;window.ReaderPlugins.register({
 apiVersion:1,id:'pomodoro',title:'Pomodoro',
 settings:{
   focus:{label:'Focus minutes',keywords:'timer',description:'Length of a study session.',type:'number',min:1,max:90,step:1,default:25},
   short:{label:'Short break minutes',keywords:'timer',description:'Rest between sessions.',type:'number',min:1,max:60,step:1,default:5},
   long:{label:'Long break minutes',keywords:'timer',description:'Rest after several focus sessions.',type:'number',min:1,max:60,step:1,default:15},
   rounds:{label:'Sessions before a long break',keywords:'timer',description:'Only completed focus sessions count.',type:'number',min:1,max:12,step:1,default:4},
   autoStart:{label:'Start the next interval automatically',keywords:'timer',description:'Continue when the reader is in view. Otherwise wait for you.',type:'boolean',default:false}
 },
 commands:{
   toggle:{label:'Start, pause or resume',shortcut:'P'},
   details:{label:'Timer details',shortcut:'Shift+P'},
   start:{label:'Start or resume',menu:false},
   pause:{label:'Pause',menu:false},
   reset:{label:'Reset current interval'},
   skip:{label:'Skip to next interval'},
   status:{label:'Read timer state',menu:false}
 }
},ctx=>{
 const labels={focus:'Focus',short:'Short break',long:'Long break'}
 const duration=phase=>ctx.setting(phase)*60000
 const initial=phase=>({phase,spanMs:duration(phase),remainingMs:duration(phase),deadline:null})
 const stored=ctx.load(null)
 const valid=stored&&Object.hasOwn(labels,stored.phase)&&Number.isSafeInteger(stored.completed)&&stored.completed>=0&&
   Number.isInteger(stored.spanMs)&&stored.spanMs>=60000&&stored.spanMs<=5400000&&
   Number.isInteger(stored.remainingMs)&&stored.remainingMs>0&&stored.remainingMs<=stored.spanMs&&
   (stored.deadline===null||Number.isSafeInteger(stored.deadline))
 let state=valid?stored:{...initial('focus'),completed:0}
 let tickId
 const bar=ctx.toolbar
 bar.id='pomodoro'
 bar.setAttribute('role','group')
 bar.setAttribute('aria-label','Pomodoro timer')
 bar.innerHTML='<span id="pomodoroTime" role="timer"></span>'+
   '<button id="pomodoroToggle" aria-keyshortcuts="P"></button>'+
   '<button id="pomodoroDetails" title="Pomodoro details (Shift+P)" aria-label="Pomodoro details" aria-haspopup="dialog" aria-keyshortcuts="Shift+P">'+ctx.icon('down',15)+'</button>'
 const dialog=document.createElement('dialog')
 dialog.id='pomodoroPanel'
 dialog.setAttribute('aria-labelledby','pomodoroTitle')
 dialog.innerHTML='<div class="dialog-head"><h2 id="pomodoroTitle">Pomodoro</h2><button aria-label="Close Pomodoro" title="Close (Esc)" data-close>'+ctx.icon('close')+'</button></div>'+
   '<div class="intervals" role="group" aria-label="Choose an interval">'+Object.entries(labels).map(([id,label])=>
     '<button data-phase="'+id+'">'+label+'<small></small></button>').join('')+'</div>'+
   '<div class="clockFace"><span role="timer"></span><progress max="1" aria-label="Interval progress"></progress></div>'+
   '<p class="phaseStatus" role="status"></p>'+
   '<div class="timerActions"><button data-reset title="Reset current interval">'+ctx.icon('replay',16)+'Reset</button>'+
   '<button data-toggle aria-keyshortcuts="P"></button><button data-skip title="Skip without counting this interval">Skip'+ctx.icon('next',16)+'</button></div>'+
   '<div class="timerSummary"><div><b></b><small></small></div><button data-settings>'+ctx.icon('tune',17)+'Settings</button></div>'
 ctx.overlay.append(dialog)
 const button=bar.querySelector('#pomodoroToggle'),time=bar.querySelector('#pomodoroTime')
 const get=selector=>dialog.querySelector(selector)
 function next(completed){
   return state.phase!=='focus'?'focus':completed&&completed%ctx.setting('rounds')===0?'long':'short'
 }
 const running=()=>state.deadline!==null
 const left=()=>running()?Math.max(0,Math.min(state.spanMs,state.deadline-Date.now())):state.remainingMs
 const format=ms=>{
   const sec=Math.ceil(ms/1000)
   return [Math.floor(sec/60),sec%60].map(n=>String(n).padStart(2,'0')).join(':')
 }
 function paintClock(){
   const ms=left(),value=format(ms)
   if(time.textContent!==value)time.textContent=value
   if(dialog.open){
     get('.clockFace span').textContent=value
     get('progress').value=1-ms/state.spanMs
   }
 }
 function render(){
   const active=running(),label=labels[state.phase]
   const action=active?'Pause':state.remainingMs<state.spanMs?'Resume':'Start'
   bar.dataset.phase=state.phase
   bar.dataset.running=String(active)
   time.title=label+' · '+(active?'Running':action==='Start'?'Ready':'Paused')
   time.setAttribute('aria-label',label+' remaining')
   button.setAttribute('aria-label',action+' Pomodoro')
   button.title=action+' Pomodoro (P)'
   button.innerHTML=ctx.icon(active?'pause':'play',14)
   get('[data-toggle]').innerHTML=button.innerHTML+action
   for(const b of dialog.querySelectorAll('[data-phase]')){
     const phase=b.dataset.phase
     b.setAttribute('aria-pressed',String(phase===state.phase))
     b.querySelector('small').textContent=ctx.setting(phase)+' min'
   }
   const waiting=state.spanMs!==duration(state.phase)
   get('.phaseStatus').textContent=waiting?'New duration takes effect on reset or next interval.':
      label+' · '+(active?'Running':action==='Start'?'Ready':'Paused')+' · Next up, '+labels[next(state.completed+1)].toLowerCase()
   const complete=state.completed
   get('.timerSummary b').textContent=complete+' focus session'+(complete===1?'':'s')+' completed'
   get('.timerSummary small').textContent='Long break every '+ctx.setting('rounds')+' session'+(ctx.setting('rounds')===1?'':'s')
   paintClock()
 }
 function persist(){
   ctx.save(state)
   render()
   clearInterval(tickId)
   if(running())tickId=setInterval(tick,250)
 }
 function end(completed,auto=false){
   const phase=state.phase,label=labels[phase]
   const count=state.completed+Number(completed&&state.phase==='focus')
   state={...initial(next(completed?count:0)),completed:count}
   if(auto)state.deadline=Date.now()+state.spanMs
   persist()
   if(completed)ctx.publish('completed',{phase,count,auto})
   if(completed)ctx.notice(label+' complete. '+labels[state.phase]+(auto?' started.':' ready.'))
 }
 function tick(){
   if(running()&&left()===0){
     // Overnight suspensions cannot accumulate imaginary sessions.
     end(true,ctx.setting('autoStart')&&!document.hidden&&Date.now()-state.deadline<5000)
     return true
   }
   paintClock()
   return false
 }
 function status(){
   tick()
   return {phase:state.phase,running:running(),remainingMs:left(),spanMs:state.spanMs,completed:state.completed}
 }
 function start(){
   tick()
   if(!running()){state.deadline=Date.now()+state.remainingMs;persist()}
 }
 function pause(){
   if(!running()||tick())return
   state.remainingMs=Math.max(1,left())
   state.deadline=null
   persist()
 }
 function toggle(){if(running())pause();else start()}
 function choose(phase){
   state={...initial(phase),completed:state.completed}
   persist()
 }
 function reset(){choose(state.phase)}
 function skip(){if(!tick())end(false)}
 function details(){
   if(dialog.open){dialog.close();return}
   tick()
   dialog.showModal()
   render()
   get('[data-toggle]').focus({preventScroll:true})
 }
 button.onclick=get('[data-toggle]').onclick=toggle
 bar.querySelector('#pomodoroDetails').onclick=details
 get('[data-reset]').onclick=reset
 get('[data-skip]').onclick=skip
 get('[data-close]').onclick=()=>dialog.close()
 get('[data-settings]').onclick=()=>{dialog.close();ctx.openSettings()}
 for(const b of dialog.querySelectorAll('[data-phase]'))b.onclick=()=>{if(b.dataset.phase!==state.phase)choose(b.dataset.phase)}
 dialog.onkeydown=e=>{
   if(e.key.toLowerCase()!=='p'||e.altKey||e.metaKey||e.ctrlKey||e.repeat||e.isComposing)return
   e.preventDefault()
   if(e.shiftKey)details()
   else toggle()
 }
 ctx.onSetting(key=>{
   if(key===state.phase&&!running()&&state.remainingMs===state.spanMs)reset()
   else render()
 })
 document.addEventListener('visibilitychange',tick,{signal:ctx.signal})
 window.addEventListener('pageshow',tick,{signal:ctx.signal})
 ctx.signal.addEventListener('abort',()=>{
   clearInterval(tickId)
   if(dialog.open)dialog.close()
 })
 if(!tick()){
   render()
   if(running())tickId=setInterval(tick,250)
 }
 return {toggle,details,start,pause,reset,skip,status}
})

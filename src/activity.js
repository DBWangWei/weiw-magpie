
// Keep only aggregate visit counts, local daily totals, and the most recent
// visit. No lesson text, individual navigation events or identities are logged.
function trackActivity(ctx,onUpdate){
 const minute=60000,day=86400000
 const valid=n=>Number.isSafeInteger(n)&&n>=0
 const stamp=n=>valid(n)&&n<8640000000000000
 const dateKey=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
 const ordinal=key=>Date.parse(key+'T00:00:00Z')/day
 const blank=()=>({sessions:0,totalMs:0,longestMs:0,previous:null,days:{},generation:''})
 const validVisit=v=>v&&stamp(v.start)&&stamp(v.end)&&valid(v.ms)
 function read(){
   const data=ctx.load(null)
   if(!data||!valid(data.sessions)||!valid(data.totalMs)||!valid(data.longestMs))return blank()
   const days={}
   for(const [key,ms] of Object.entries(data.days||{})){
     if(/^\d{4}-\d{2}-\d{2}$/.test(key)&&Number.isFinite(ordinal(key))&&valid(ms))days[key]=ms
   }
   return {sessions:data.sessions,totalMs:data.totalMs,longestMs:data.longestMs,days,
     generation:typeof data.generation==='string'?data.generation:'',
     previous:validVisit(data.previous)?data.previous:null,
     active:validVisit(data.active)?data.active:null,through:stamp(data.through)?data.through:0}
 }
 // Split at *local* midnight even across daylight-saving changes.
 function credit(from,to){
   ledger.totalMs+=to-from
   visit.ms+=to-from
   ledger.longestMs=Math.max(ledger.longestMs,visit.ms)
   while(from<to){
     const d=new Date(from),key=dateKey(d)
     const stop=Math.min(to,d.setHours(24,0,0,0))
     ledger.days[key]=(ledger.days[key]||0)+(stop-from)
     from=stop
   }
 }
 function streaks(now){
   let last=-Infinity,run=0,bestStreak=0
   const today=ordinal(dateKey(new Date(now)))
   for(const key of Object.keys(ledger.days).sort()){
     if(ledger.days[key]<minute)continue
     const n=ordinal(key)
     run=n===last+1?run+1:1
     bestStreak=Math.max(run,bestStreak)
     last=n
   }
   return {streak:last===today||last===today-1?run:0,bestStreak}
 }
 let ledger=read(),saved=true,visit=null,prior=null,enabled=ctx.setting?.('tracking')!==false
 let visible=!document.hidden,away=false,stopped=false,last=null,timer
 const unique=()=>Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)
 function sync(){
   if(!saved)return
   const data=read()
   // A reset in another window must also retire this window's old visit.
   if(data.generation!==ledger.generation){visit=null;prior=null;last=null}
   ledger=data
 }
 function persist(){
   // Keep an in-memory history and report a write failure in Study progress.
   if(saved)saved=ctx.save(ledger,{quiet:true})!==false
 }
 function report(now){
   const {sessions,totalMs,longestMs,days}=ledger
   const prev=visit?prior:ledger.previous
   return {sessions,totalMs,longestMs,days:{...days},saved,...streaks(now),
     currentMs:visit?.ms||0,startedAt:visit?.start??null,
     averageMs:sessions?totalMs/sessions:0,
     previous:prev?{start:prev.start,end:prev.end,ms:prev.ms}:null}
 }
 function update(now,closing=false){
   sync()
   if(last===null||!visit){
     if(!enabled||!visible||away||closing||stopped)return
     if(!visit){
       // Retain the last heartbeat if a browser died before pagehide ran.
       const old=ledger.active
       if(old&&now-old.end>15000){ledger.previous=old;ledger.active=null}
       prior=ledger.previous
       visit={id:unique(),start:now,end:now,ms:0}
       ledger.sessions++
     }
     last=now
   }
   // Multiple visible windows share one time budget. Keep an active owner
   // while it is updating, and clip any overlap when ownership passes.
   const other=ledger.active
   const owner=!other||other.id===visit.id||now-other.end>2500||now<other.end
   if(owner){
     // A sleeping laptop or throttled tab can skip hours between ticks.
     // Credit only a single heartbeat on a gap longer than 15 seconds.
     let from=now-last>15000?now-1000:last
     if(ledger.through<=now)from=Math.max(from,ledger.through)
     if(from<now)credit(from,now)
     ledger.through=now
     visit.end=now
     ledger.active=closing?null:{...visit}
   }
   last=closing?null:now
   persist()
 }
 function snapshot(){
   const now=Date.now()
   if(!stopped)update(now)
   return report(now)
 }
 function tick(){onUpdate(snapshot())}
 function schedule(){
   clearInterval(timer)
   if(enabled&&visible&&!away&&!stopped)timer=setInterval(tick,1000)
 }
 function transition({show=visible,leave=away,track=enabled,finish=false}){
   if(stopped)return
   const now=Date.now()
   const stop=leave||!show||!track||finish
   if(last!==null)update(now,stop)
   else sync()
   visible=show;away=leave;enabled=track;stopped=finish
   if(!stop&&last===null)update(now)
   if((leave||finish)&&visit){
     if(!ledger.previous||visit.end>=ledger.previous.end)ledger.previous={...visit}
     persist()
   }
   schedule()
   if(!finish)onUpdate(report(now))
 }
 function reset(){
   if(stopped)return report(Date.now())
   ledger=blank()
   ledger.generation=unique()
   visit=null;prior=null;last=null
   persist()
   const next=snapshot()
   onUpdate(next)
   return next
 }
 const {signal}=ctx
 document.addEventListener('visibilitychange',()=>transition({show:!document.hidden}),{signal})
 window.addEventListener('pagehide',()=>transition({leave:true}),{signal})
 window.addEventListener('pageshow',()=>transition({leave:false,show:!document.hidden}),{signal})
 signal.addEventListener('abort',()=>transition({finish:true}),{once:true})
 ctx.onSetting?.((key,value)=>{if(key==='tracking')transition({track:value!==false})})
 update(Date.now())
 schedule()
 return {snapshot,reset}
}

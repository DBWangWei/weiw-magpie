// Run with npm test. The clock advances without wall-clock waits.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'

const source=readFileSync(new URL('../src/activity.js',import.meta.url),'utf8')
const date=(y,m,d,hr=0,min=0,s=0)=>new Date(y,m-1,d,hr,min,s).getTime()
function fixture(seed=null,start=date(2026,1,1)){
 let now=start,store=structuredClone(seed),writes=0
 const callbacks=new Set()
 function open({hidden=false,blocked=false,enabled=true}={}){
   const window=new EventTarget(),document=new EventTarget()
   document.hidden=hidden
   const controller=new AbortController()
   const setInterval=(fn,ms)=>{assert.equal(ms,1000);callbacks.add(fn);return fn}
   const clearInterval=fn=>callbacks.delete(fn)
   const tracker=runInNewContext(source+';trackActivity',{window,document,Date:class extends Date{static now(){return now}},setInterval,clearInterval})
   const events=[]
   let set
   const ctx={load:fallback=>structuredClone(store??fallback),
     save:data=>{writes++;if(!blocked)store=structuredClone(data);return !blocked},
     setting:key=>key==='tracking'?enabled:undefined,
     onSetting:fn=>{set=fn},signal:controller.signal}
   const obj=tracker(ctx,s=>events.push(structuredClone(s)))
   assert.equal(events.length,0)
   const fire=type=>window.dispatchEvent(new Event(type))
   const visibility=v=>{document.hidden=!v;document.dispatchEvent(new Event('visibilitychange'))}
   return {get:()=>structuredClone(obj.snapshot()),events,hide:()=>visibility(false),show:()=>visibility(true),
     close:()=>fire('pagehide'),restore:()=>fire('pageshow'),reset:()=>structuredClone(obj.reset()),
     pause:v=>set('tracking',!v),abort:()=>controller.abort()}
 }
 function advance(ms){
   while(ms>0){
     const chunk=Math.min(ms,1000)
     ms-=chunk;now+=chunk
     for(const tick of callbacks)tick()
   }
 }
 return {open,advance,jump:ms=>now+=ms,now:()=>now,stored:()=>structuredClone(store),writes:()=>writes,tasks:()=>callbacks.size}
}
{
 const f=fixture(),first=f.open()
 assert.equal(first.get().previous,null)
 assert.equal(first.get().sessions,1)
 f.advance(3000)
 assert.equal(first.events.length,3)
 f.jump(411);first.hide()
 assert.equal(f.tasks(),0)
 f.jump(3600000)
 first.show();f.advance(1000)
 assert.equal(first.get().totalMs,4411)
 first.close()
 f.jump(3*3600000)
 first.restore()
 assert.equal(first.get().sessions,1,'page cache resumes the same visit')
 f.advance(1500)
 const then=f.now()
 first.hide();first.close()
 const second=f.open()
 f.advance(2000)
 const s=second.get()
 assert.deepEqual(s.previous,{start:date(2026,1,1),end:then,ms:5911})
 assert.equal(s.sessions,2)
 assert.equal(s.totalMs,7911)
 assert.equal(s.currentMs,2000)
 assert.equal(s.averageMs,3955.5)
 assert.equal(s.longestMs,5911)
 f.advance(7000)
 assert.equal(second.get().longestMs,9000)
 second.abort()
 assert.equal(f.tasks(),0)
 console.log('Visible time, hidden, pagehide, cached restoration, second visit, previous/mean/longest passed')
}
{
 const days={'2026-03-03':60000,'2026-03-04':60000,'2026-03-05':60000,'2026-03-06':60000,'2026-03-07':60000}
 const f=fixture({sessions:5,totalMs:300000,longestMs:60000,days},date(2026,3,8,23,59))
 const a=f.open()
 assert.equal(a.get().streak,5)
 f.advance(59500)
 assert.equal(a.get().streak,5)
 f.advance(3000)
 assert.equal(a.get().streak,6)
 assert.equal(a.get().days['2026-03-08'],60000)
 assert.equal(a.get().days['2026-03-09'],2500)
 f.advance(57500)
 assert.equal(a.get().streak,7)
 assert.equal(a.get().bestStreak,7)
 a.hide();f.jump(2*86400000);a.show()
 assert.equal(a.get().streak,0)
 assert.equal(a.get().bestStreak,7)
 f.advance(60000)
 const stats=a.get()
 assert.equal(stats.streak,1)
 assert.equal(stats.bestStreak,7)
 assert.equal(stats.totalMs,Object.values(stats.days).reduce((a,b)=>a+b,0))
 console.log('Local midnight split, consecutive calendar days, one-minute threshold and best streak passed')
}
{
 const f=fixture(),a=f.open({hidden:true})
 assert.equal(a.get().sessions,0)
 f.jump(10000)
 a.show();f.advance(2000)
 a.pause(true);f.jump(900000)
 assert.equal(a.get().currentMs,2000)
 a.pause(false);f.advance(1000)
 assert.equal(a.get().currentMs,3000)
 assert.equal(a.get().sessions,1)
 f.jump(100*3600000)
 assert.equal(a.get().currentMs,4000)
 f.jump(-2000);assert.equal(a.get().currentMs,4000);f.advance(1000)
 assert.equal(a.get().currentMs,5000)
 a.abort()
 const b=f.open({enabled:false})
 assert.equal(b.get().sessions,1)
 assert.equal(b.get().startedAt,null)
 assert.equal(b.reset().sessions,0)
 assert.equal(b.get().totalMs,0)
 b.pause(false);f.advance(1000)
 assert.equal(b.get().totalMs,1000)
 const s=b.reset()
 assert.equal(s.sessions,1)
 assert.equal(s.totalMs,0)
 assert.equal(s.previous,null)
 assert.deepEqual(s.days,{})
 console.log('Hidden launch, tracking opt-out, clock jumps, clear with tracking off and on passed')
}
{
 const f=fixture(),a=f.open(),b=f.open()
 f.advance(6000)
 assert.equal(a.get().sessions,2)
 assert.equal(a.get().totalMs,6000)
 assert.equal(b.get().totalMs,6000)
 a.hide();f.advance(10000)
 assert.equal(b.get().currentMs,10000)
 assert.equal(b.get().totalMs,16000)
 assert.equal(b.reset().totalMs,0)
 a.show();f.advance(2000)
 assert.equal(a.get().totalMs,2000)
 assert.equal(b.get().totalMs,2000)
 console.log('Shared time budget, owner hand-off, reset propagation passed')
}
{
 const f=fixture(),a=f.open({blocked:true})
 assert.equal(a.get().saved,false)
 f.advance(60000)
 assert.equal(a.get().streak,1)
 assert.equal(a.get().totalMs,60000)
 assert.equal(f.writes(),1)
 assert.equal(f.stored(),null)
 const bad=fixture({sessions:-3,totalMs:'bad',days:{weird:4000}}).open()
 assert.equal(bad.get().totalMs,0)
 assert.equal(bad.get().sessions,1)
 console.log('Blocked storage, malformed data and in-memory fallback passed')
}

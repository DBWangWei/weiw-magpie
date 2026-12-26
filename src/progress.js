
// Study progress is a second consumer of exactly the same extension API.
;window.ReaderPlugins.register({
 apiVersion:1,id:'progress',title:'Study progress',
 settings:{
   summary:{type:'boolean',label:'Show study summary',description:'Show today’s study time and daily streak beside the chart button.',default:true,keywords:'top bar statistics badges'},
   animate:{type:'boolean',label:'Animate 3D medals',description:'Gently rotate the selected award. Reduced motion on your device takes priority.',default:true,keywords:'badges awards animation'},
   tracking:{type:'boolean',label:'Record study time',description:'Count visits and visible reading time on this device. Pausing keeps your history.',default:true,keywords:'statistics history tracking'}
 },
 commands:{
   details:{label:'Study statistics',shortcut:'G'},
   awards:{label:'View badges'},
   status:{label:'Read study history',menu:false}
 }
},ctx=>{
 const palette=[
   ['start','First page','sessions',1,'visit','#217665',false,'book'],
   ['hour','An hour in','time',1,'hour','#345697',false,'clock'],
   ['days','In rhythm','days',3,'days','#cb582a',false,'sun'],
   ['visits','Regular reader','sessions',10,'visits','#854da3',false,'books'],
   ['week','Perfect week','days',7,'days','#ba461d',true,'fire'],
   ['hours','Deep focus','time',10,'hours','#166983',true,'gem'],
   ['month','Steady habit','days',30,'days','#9b3255',true,'mountain'],
   ['scholar','Scholar','time',50,'hours','#433f91',true,'cap']
 ].map(([id,name,kind,target,unit,accent,gold,art])=>({id,name,kind,target,unit,accent,gold,art}))
 const hour=3600000,minute=60000
 const metric=(badge,s)=>badge.kind==='days'?s.bestStreak:badge.kind==='time'?s.totalMs/hour:s.sessions
 const achieved=(b,s)=>metric(b,s)>=b.target
 const count=(n,unit)=>n+' '+unit+(n===1?'':'s')
 const clock=(ms,precise=false)=>{
   const n=Math.max(0,Math.floor(ms/1000))
   if(n>=3600)return Math.floor(n/3600)+'h '+Math.floor(n/60)%60+'m'+(precise?' '+n%60+'s':'')
   if(n>=60)return Math.floor(n/60)+'m'+(precise?' '+n%60+'s':'')
   return n+'s'
 }
 const stamp=t=>new Date(t).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})
 const localDay=d=>[d.getFullYear(),String(1+d.getMonth()).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
 const reduced=matchMedia('(prefers-reduced-motion: reduce)')
 const button=document.createElement('button')
 const statsIcon='<svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden="true" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 20V13M10 20V9M16 20v-6M22 20V4M3 7l6-4 6 4 7-5"/></svg>'
 const flame='<svg width="16" height="18" viewBox="0 0 24 26" aria-hidden="true"><path fill="#d15b2a" d="M13 1c2 7-4 8-1 13 2-1 4-4 4-7C28 19 17 25 12 25 1 25 0 15 6 9l1 5C11 11 7 5 13 1Z"/><path fill="#ffd489" d="M12 16c-8 8 8 10 2 1v3Z"/></svg>'
 button.id='statsButton'
 button.setAttribute('aria-label','Study progress')
 button.setAttribute('aria-keyshortcuts','G')
 button.setAttribute('aria-haspopup','dialog')
 button.innerHTML=statsIcon+'<span id="statsSummary"><b></b>'+flame+'<span></span></span>'
 ctx.toolbar.append(button)
 const dialog=document.createElement('aside')
 dialog.setAttribute('role','dialog')
 dialog.hidden=true
 button.setAttribute('aria-controls','statsPanel')
 button.setAttribute('aria-expanded','false')
 dialog.id='statsPanel'
 dialog.setAttribute('aria-labelledby','statsTitle')
 const stat=(label,name)=>'<div><dt>'+label+'</dt><dd data-stat="'+name+'">—</dd></div>'
 dialog.innerHTML='<div class="dialog-head"><h2 id="statsTitle">Study progress</h2>'+
   '<button data-open-settings title="Progress settings" aria-label="Progress settings">'+ctx.icon('gear')+'</button>'+
   '<button data-close aria-label="Close study progress" title="Close (Esc)">'+ctx.icon('close')+'</button></div>'+
   '<div class="progressTabs" role="group" aria-label="Study progress views"><button id="overviewTab">Overview</button>'+
   '<button id="awardsTab">Badges <span></span></button></div>'+
   '<div class="statsBody"><div id="statsOverview">'+
   '<dl class="statsNumbers">'+stat('Total time','total')+stat('Visits','visits')+stat('Daily streak','streak')+'</dl>'+
   '<div class="plotHead"><h3>Time by day</h3><div role="group" aria-label="Chart period"><button id="period7">7 days</button><button id="period30">30 days</button></div></div>'+
   '<div id="activityChart"></div><div id="dayDetail"></div>'+
   '<dl class="statsFacts">'+stat('This visit','thisVisit')+stat('Average visit','mean')+stat('Longest visit','max')+stat('Best streak','best')+'</dl>'+
   '<div class="lastVisit"><b>Previous visit</b><span></span></div><p class="intervalNote"></p>'+
   '<div class="progressFooter"><span></span><button data-clear>Clear history</button></div></div>'+
   '<div id="awardGallery" hidden><div class="awardList"></div><section class="medallion" aria-label="Badge preview">'+
   '<div class="medalState"></div><canvas id="medalCanvas" width="480" height="480" aria-label="Rotating 3D medal"></canvas>'+
   '<h3></h3><p></p><progress max="1" value="0"></progress><div class="awardGoal"></div></section></div></div>'
 ctx.overlay.append(dialog)
 const $s=selector=>dialog.querySelector(selector)
 let days=7,showBadges=false,chosen=palette[0],clearMedal,plotKey='',dayIndex=null
 const metricText=(b,s)=>b.kind==='time'?clock(s.totalMs):String(metric(b,s))
 function describe(b){
   if(b.kind==='days')return 'Study at least one minute a day for '+b.target+' days in a row.'
   if(b.kind==='time')return 'Accumulate '+b.target+' '+b.unit+' of study time across visits.'
   return b.target===1?'Open the reader for your first visit.':'Return to the reader for '+b.target+' visits.'
 }
 for(const b of palette){
   const tile=document.createElement('button')
   tile.className='awardTile'
   tile.id='medal-'+b.id
   tile.title=describe(b)
   tile.innerHTML=badgeArt(b)+'<strong>'+b.name+'</strong><small></small>'
   tile.onclick=()=>{
     chosen=b
     paintMedal(tracker.snapshot(),true)
     if(matchMedia('(max-width:600px)').matches)$s('.medallion').scrollIntoView({block:'nearest'})
   }
   $s('.awardList').append(tile)
 }
 function paintMedal(s,redraw=false){
   if(!showBadges||dialog.hidden)return
   for(const b of palette){
     const tile=$s('#medal-'+b.id)
     tile.setAttribute('aria-pressed',b===chosen)
     tile.dataset.earned=achieved(b,s)
     tile.querySelector('small').textContent=achieved(b,s)?'✓ Earned':b.target+' '+b.unit
   }
   const earned=achieved(chosen,s)
   const preview=$s('.medallion')
   preview.style.setProperty('--enamel',chosen.accent)
   preview.querySelector('h3').textContent=chosen.name
   preview.querySelector('p').textContent=describe(chosen)
   preview.querySelector('progress').value=Math.min(1,metric(chosen,s)/chosen.target)
   $s('.medalState').textContent=earned?'✓ Earned':'Preview'
   $s('.awardGoal').textContent=earned?'Goal reached':metricText(chosen,s)+' / '+chosen.target+' '+chosen.unit
   if(!redraw)return
   clearMedal?.()
   const canvas=$s('canvas')
   canvas.setAttribute('aria-label','3D medal · '+chosen.name+' · '+(earned?'earned':'preview'))
   clearMedal=drawMedal(canvas,{number:String(chosen.target),unit:chosen.unit.toUpperCase(),accent:chosen.accent,gold:chosen.gold,
     earned,animate:ctx.setting('animate')&&!reduced.matches})
 }
 function chart(s,force=false){
   const now=new Date(Date.now()),today=localDay(now)
   const key=[today,days,Math.floor((s.days[today]||0)/minute)].join('/')
   if(!force&&key===plotKey)return
   plotKey=key
   const cells=Array.from({length:days},(_,i)=>{
     const d=new Date(now.getFullYear(),now.getMonth(),now.getDate()-days+1+i,12)
     const id=localDay(d)
     return {id,d,ms:s.days[id]||0}
   })
   const high=Math.max(1,...cells.map(c=>c.ms/minute))
   const step=[1,2,5,10,15,30,60,120,240,360].find(x=>x*4>=high)||360
   const h=111,w=576,left=38,pitch=(w-left)/days,bw=pitch*(days===7?.56:.68)
   const plot=$s('#activityChart')
   const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
   svg.setAttribute('viewBox','0 0 '+w+' 148')
   svg.setAttribute('role','group')
   svg.setAttribute('aria-label','Daily study time, last '+days+' days')
   function node(tag,options,text){
     const el=document.createElementNS(svg.namespaceURI,tag)
     for(const [k,v] of Object.entries(options))el.setAttribute(k,v)
     if(text!=null)el.textContent=text
     return el
   }
   for(let i=0;i<=4;i++){
     const y=10+h-i*h/4,amount=step*i
     svg.append(node('line',{x1:left,x2:w,y1:y,y2:y}),node('text',{x:left-8,y:y+4,'text-anchor':'end'},amount?amount>=60&&!(amount%60)?amount/60+'h':amount+'m':'0'))
   }
   function select(i){
     dayIndex=i
     const c=cells[i],day=c.d.toLocaleDateString(undefined,{weekday:'short',month:'short',day:'numeric'})
     $s('#dayDetail').textContent=(i===days-1?'Today · ':day+' · ')+clock(c.ms,true)
     svg.querySelectorAll('rect[data-day]').forEach((el,j)=>el.classList.toggle('selected',i===j))
   }
   cells.forEach((c,i)=>{
     const x=left+pitch*(i+.5),height=Math.max(c.ms?4:2,c.ms/minute/(4*step)*h)
     const bar=node('rect',{x:x-bw/2,y:h+10-height,width:bw,height,rx:Math.min(5,height/2),'data-day':c.id})
     const target=node('rect',{x:x-pitch/2,y:0,width:pitch,height:h+16,fill:'transparent',tabindex:'0',role:'button',
       'aria-label':c.id+' · '+clock(c.ms,true)})
     target.onpointerenter=target.onfocus=target.onclick=()=>select(i)
     target.onkeydown=e=>{
       if(e.key==='Enter'||e.key===' '){e.preventDefault();select(i)}
     }
     if(!c.ms)bar.classList.add('emptyDay')
     svg.append(bar,target)
     if(days===7||i%5===0||i===29)svg.append(node('text',{x:Math.min(w-11,x),y:142,'text-anchor':'middle'},
       days===7?c.d.toLocaleDateString(undefined,{weekday:'short'}):c.d.getDate()))
   })
   plot.replaceChildren(svg)
   select(dayIndex??(days-1))
   for(const n of [7,30])$s('#period'+n).setAttribute('aria-pressed',days===n)
 }
 function render(s,force=false){
   const today=s.days[localDay(new Date(Date.now()))]||0
   const summary=button.querySelector('#statsSummary')
   summary.hidden=!ctx.setting('summary')
   summary.querySelector('b').textContent=today>=hour?Math.floor(today/hour)+'h':Math.floor(today/minute)+'m'
   summary.querySelector('span').textContent=s.streak+'d'
   button.title='Study progress (G) · '+clock(today)+' today · '+count(s.streak,'day')+' in a row'
   if(dialog.hidden)return
   const earned=palette.filter(b=>achieved(b,s)).length
   $s('#awardsTab span').textContent=earned+' / '+palette.length
   if(showBadges){paintMedal(s,force);return}
   const values={total:clock(s.totalMs),visits:s.sessions,streak:count(s.streak,'day'),thisVisit:clock(s.currentMs,true),
     mean:clock(s.averageMs,true),max:clock(s.longestMs,true),best:count(s.bestStreak,'day')}
   for(const [k,v] of Object.entries(values))$s('[data-stat="'+k+'"]').textContent=v
   $s('.lastVisit span').textContent=s.previous?stamp(s.previous.start)+' · '+clock(s.previous.ms,true):'No earlier visits'
   $s('.intervalNote').textContent=(ctx.setting('tracking')?'Visible reading time counts. ':'Tracking paused. ')+
     'One minute earns a streak day. Each open or reload starts a visit.'
   $s('.progressFooter span').textContent=s.saved?'Saved in this browser':'Session only · Browser storage unavailable'
   chart(s,force)
   if(dayIndex===days-1)$s('#dayDetail').textContent='Today · '+clock(today,true)
 }
 let awardsHeld=new Set()
 function update(s){
   for(const b of palette)if(achieved(b,s)&&!awardsHeld.has(b.id)){
     awardsHeld.add(b.id)
     ctx.notice('Badge earned · '+b.name)
   }
   render(s)
 }
 const tracker=trackActivity(ctx,update)
 const initial=tracker.snapshot()
 awardsHeld=new Set(palette.filter(b=>achieved(b,initial)).map(b=>b.id))
 render(initial)
 function tab(badges){
   showBadges=badges
   if(!badges){clearMedal?.();clearMedal=null}
   $s('#overviewTab').setAttribute('aria-pressed',!badges)
   $s('#awardsTab').setAttribute('aria-pressed',badges)
   $s('#statsOverview').hidden=badges
   $s('#awardGallery').hidden=!badges
   $s('.statsBody').scrollTop=0
   render(tracker.snapshot(),true)
 }
 function open(badges=false){
   dialog.hidden=false
   button.setAttribute('aria-expanded','true')
   tab(badges)
   $s(badges?'#awardsTab':'#overviewTab').focus({preventScroll:true})
 }
 button.onclick=()=>dialog.hidden?open():closeProgress()
 $s('#overviewTab').onclick=()=>tab(false)
 $s('#awardsTab').onclick=()=>tab(true)
 for(const n of [7,30])$s('#period'+n).onclick=()=>{
   days=n;dayIndex=null;chart(tracker.snapshot(),true)
 }
 $s('[data-clear]').onclick=()=>{
   if(!confirm('Clear study time, visits and badges in this browser? Your notes and settings will stay.'))return
   tracker.reset()
   const s=tracker.snapshot()
   awardsHeld=new Set(palette.filter(b=>achieved(b,s)).map(b=>b.id))
   dayIndex=null;chosen=palette[0];render(s,true)
 }
 function closeProgress(focus=true){
   if(dialog.hidden)return
   clearMedal?.();clearMedal=null
   dialog.hidden=true
   button.setAttribute('aria-expanded','false')
   if(focus&&button.offsetWidth)button.focus({preventScroll:true})
 }
 $s('[data-open-settings]').onclick=()=>{closeProgress();ctx.openSettings()}
 $s('[data-close]').onclick=()=>closeProgress()
 // Let the reader and player stay usable while the study history is visible.
 document.addEventListener('pointerdown',e=>{
   if(!dialog.hidden&&!dialog.contains(e.target)&&!button.contains(e.target))closeProgress(false)
 },{capture:true,signal:ctx.signal})
 window.addEventListener('keydown',e=>{
   if(dialog.hidden||e.isComposing||e.metaKey||e.ctrlKey||e.altKey||document.querySelector('dialog[open]'))return
   if(e.key==='Escape'||e.key.toLowerCase()==='g'){
     e.preventDefault();closeProgress()
   }else if([',','/','?','t','y','z'].includes(e.key.toLowerCase())||e.shiftKey&&e.key.toLowerCase()==='p')closeProgress(false)
 },{capture:true,signal:ctx.signal})
 ctx.onSetting(()=>render(tracker.snapshot(),true))
 reduced.addEventListener('change',()=>render(tracker.snapshot(),true),{signal:ctx.signal})
 ctx.signal.addEventListener('abort',()=>closeProgress(false))
 return {details:()=>open(),awards:()=>open(true),status:()=>tracker.snapshot()}
})

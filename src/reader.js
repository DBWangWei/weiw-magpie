const $=id=>document.getElementById(id)
let preferencesReady=false
const {pages,cues,times:timesEn,timesZh,slideCSS,slides,hasRecordings}=JSON.parse($('data').textContent)
const tracks={en:$('recording'),zh:$('standby')}, synth=window.speechSynthesis
const voiceNames={en:'',zh:''}
let language='en',times=timesEn,duration=times.at(-1),audio=tracks.en
let captions=true,extraClips,extraAudio=null
const mathCSS=$('common').textContent.replace(/@font-face\s*\{[^}]+\}/g,'')
const shapes={
  gear:'M10 2h4l.6 2.5 2 .9L19 4l2.5 3.6-1.9 2 .4 2.2 2 1.2-1.3 4-2.7-.1-1.6 1.5.1 2.4-4.4 1.1-1.1-2.2-2.2-.6-2.1 1.4-3.2-3 1.3-2.3-.6-2.1L2 12l.8-4 2.5-.2 1.5-1.7-.3-2.3zm5.5 10a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0Z',
  note:'M4 3h16v12l-6 6H4zM14 21v-6h6M8 8h8M8 12h4',
  trash:'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7M14 10v7',
  grip:'M9 5h.2M15 5h.2M9 12h.2M15 12h.2M9 19h.2M15 19h.2',
  bothPanes:'M3 4h18v16H3zM12 4v16',
  theme:'M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 0 1 19 0ZM12 2.5v19M15 6v12M18 9v6',
  leftPane:'M3 4h18v16H3zM10 4v16M6 8v8M8 8v8',rightPane:'M3 4h18v16H3zM14 4v16M17 8v8M19 8v8',
  present:'M2 4h20M4 4v13h16V4M12 17v4M8 21h8M10 8l5 2.5-5 2.5Z',
  search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0ZM16 16l5 5',
  slide:'M3 4h18v13H3zM12 17v4M8 21h8',book:'M12 6Q7 3 2 5v15q5-2 10 1 5-3 10-1V5q-5-2-10 1v15',
  list:'M8 5h13M8 12h13M8 19h13M3 5h.1M3 12h.1M3 19h.1',
  full:'M3 9V3h6m6 0h6v6m0 6v6h-6m-6 0H3v-6',
  keys:'M2 5h20v14H2zM6 9h.1M10 9h.1M14 9h.1M18 9h.1M6 12h.1M10 12h.1M14 12h.1M18 12h.1M8 15.5h8',
  play:'M6 3.8Q6 2 7.6 3L21 11q1.6 1 0 2L7.6 21Q6 22 6 20.2Z',pause:'M5 4h5v16H5zM14 4h5v16h-5z',
  replay:'M3 11A9 9 0 1 1 5 18M3 5v6h6',close:'M5 5l14 14M19 5 5 19',down:'M5 9l7 7 7-7',
  next:'M5 12h14M13 6l6 6-6 6',back:'M19 12H5m6-6-6 6 6 6',left:'M15 6l-6 6 6 6',right:'M9 6l6 6-6 6',
  audio:'M3 14v-3a9 9 0 0 1 18 0v3m-18 0a2 2 0 0 1 2-2h2v8H5a2 2 0 0 1-2-2zm18 0a2 2 0 0 0-2-2h-2v8h2a2 2 0 0 0 2-2z',
  layers:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
  tune:'M4 5h7m5 0h4M4 12h2m5 0h9M4 19h9m5 0h2M11 3h5v4h-5zM6 10h5v4H6zM13 17h5v4h-5z'
}
function icon(name,n=19){
 const solid=['play','pause'].includes(name)
 return '<svg aria-hidden="true" viewBox="0 0 24 24" width="'+n+'" height="'+n+'" fill="'+(solid?'currentColor':'none')+'" stroke="currentColor" stroke-width="'+(solid ? 0.1 : 1.9)+'" stroke-linecap="round" stroke-linejoin="round"><path d="'+shapes[name]+'"/></svg>'
}
document.querySelectorAll('[data-i]').forEach(el=>el.innerHTML=icon(el.dataset.i,el.dataset.i==='down'?14:20))
const timeString=t=>Math.floor(Math.round(t)/60)+':'+String(Math.round(t)%60).padStart(2,'0')
const pad=n=>String(n).padStart(2,'0')
const nodes=[],byID={},allSteps=[]
let current,idx=0,pos=0,playing=false,auto=true,book=false,mode=speechToken?'cached':hasRecordings?'recorded':'device',rate=1,finished=false
let extra=null
let pausedForStep=false,highlight=null,statusTimer,loop,sequence=0,spokenStart=0,utterance
function message(s){
 clearTimeout(statusTimer);$('status').textContent=s
 statusTimer=setTimeout(()=>$('status').textContent='',3600)
}
function action(parent,selector,handler){parent.querySelector(selector).addEventListener('click',handler)}
function bringIntoView(el,p,top=false){
 if(!el.getClientRects().length){
   if(book&&pane==='slide')$('reader').scrollTop=p.el.offsetTop
   return
 }
 const area=book?$('reader'):p.scroll
 const a=area.getBoundingClientRect(), b=el.getBoundingClientRect()
 // On a phone in Textbook mode the current caption is pinned above the controls.
 const bar=p.caption.parentElement
 const covered=book&&captions&&getComputedStyle(bar).position==='fixed'?bar.offsetHeight:0
 const inset=book&&pane==='text'?p.el.querySelector('.folio').offsetHeight:0
 if(top||b.top<a.top+inset+10||b.bottom>a.bottom-covered-10){
   area.scrollTop+=b.top-a.top-inset-(top?24:Math.max(12,(a.height-inset-covered-b.height)*.32))
 }
}
function prose(p){
 p.prose=p.el.querySelector('.prose')
 const root=p.prose.attachShadow({mode:'open'})
 const blocks=p.steps.map(({spans},i)=>{
   const parts=[]
   for(let j=0;j<spans.length;){
     const size=p.id==='p01'&&i===0&&j===1?2:1
     parts.push('<p>'+spans.slice(j,j+size).join(' ')+'</p>');j+=size
   }
   return '<div class="passage" data-step="'+i+'">'+parts.join('')+'</div>'
 }).join('')
 const tabs=p.tabs.map((t,j)=>'<button role="tab" id="tab'+j+'" aria-controls="panel'+j+'">'+t.label+'</button>').join('')
 const panels=p.tabs.map((t,j)=>'<div id="panel'+j+'" role="tabpanel" aria-labelledby="tab'+j+'">'+t.html+'</div>').join('')
 root.innerHTML='<style>'+mathCSS+$('ui').textContent+'</style>'+floatingHeader(p)+'<div class="scroll" tabindex="0" aria-label="Lesson text"><article>'+
 '<div class="byline"><strong>'+p.topic+'</strong>'+studyControls+'<button class="deep">Advanced '+icon('down',14)+'</button></div><h1>'+p.title+'</h1>'+blocks+
 '<details><summary>'+icon('layers',20)+'Advanced content<span>'+icon('down',18)+'</span></summary>'+
 '<div role="tablist" aria-label="Advanced topics" class="tabs">'+tabs+'</div>'+panels+'<button class="return">'+icon('back',16)+' Back to lesson</button></details></article></div>'
 p.scroll=root.querySelector('.scroll');p.parts=[...root.querySelectorAll('.passage')]
 root.querySelectorAll('[data-cue]').forEach(el=>{
   const n=Number(el.dataset.cue);nodes[n]=el
   el.onclick=e=>{if(!e.target.closest('a')&&!hasProseSelection(root))jump(n,true)}
   el.onkeydown=e=>{
     if(e.target===el&&[' ','Enter'].includes(e.key)){e.preventDefault();e.stopPropagation();jump(n,true)}
   }
 })
 installStudyTools(p,root)
 const details=root.querySelector('details')
 action(root,'.deep',()=>{
   if(playing)pause()
   details.open=true
   details.querySelector('summary').focus({preventScroll:true})
   bringIntoView(details,p,true)
 })
 action(root,'.return',()=>{
   endReading()
   details.open=false
   if(!book)p.scroll.scrollTop=0
   else $('reader').scrollTop=p.el.offsetTop
   root.querySelector('.deep').focus({preventScroll:true})
 })
 root.querySelectorAll('[role=tabpanel]').forEach((panel,j)=>{
   const tab=p.tabs[j]
   const blocks=[...panel.querySelectorAll('p')]
   blocks.forEach((block,n)=>{
     block.setAttribute('tabindex','0')
     block.setAttribute('role','button')
     block.title='Listen to the advanced explanation'
     block.classList.add('cue','reading')
     const start=()=>{
       if(language==='en'&&!synth&&mode!=='cached'){message('The optional English readings require browser speech.');return}
       if(playing)pause()
       if(current!==p){activate(p);idx=p.steps[p.step].first;pos=times[idx];paintTime(pos)}
       stop();extra={p,tab,blocks,n,offset:0};play()
     }
     block.onclick=e=>{if(!e.target.closest('a')&&!hasProseSelection(root))start()}
     block.onkeydown=e=>{if(e.target===block&&[' ','Enter'].includes(e.key)){
       e.preventDefault();e.stopPropagation();start()
     }}
   })
 })
 const choose=j=>{
   if(extra?.p===p)endReading()
   p.tabs.forEach((_,i)=>{
     const tab=root.getElementById('tab'+i)
     tab.setAttribute('aria-selected',j===i);tab.tabIndex=j===i?0:-1
     root.getElementById('panel'+i).hidden=i!==j
   })
   if(details.open)bringIntoView(details,p,true)
 }
 root.querySelectorAll('[role=tab]').forEach((tab,j)=>{
   tab.onclick=()=>choose(j)
   tab.onkeydown=e=>{
     if(presenting||!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return
     e.preventDefault();e.stopPropagation()
     const n=p.tabs.length,k=e.key==='End'?n-1:e.key==='Home'?0:(j+(e.key==='ArrowLeft'?-1:1)+n)%n
     choose(k);root.getElementById('tab'+k).focus()
   }
 })
 choose(0)
 details.querySelector('summary').onclick=e=>{
   e.preventDefault()
   details.open=!details.open
   if(details.open)bringIntoView(details,p,true)
 }
 details.ontoggle=()=>{
   if(details.open){if(playing&&!extra)pause();bringIntoView(details,p,true)}
   else if(extra?.p===p)endReading()
 }
}
// Keep the spoken line in view across changes of orientation and column width.
const follow=new ResizeObserver(()=>{
 if(highlight)bringIntoView(highlight,current)
})
follow.observe($('reader'))
const resize=new ResizeObserver(entries=>{
 for(const {target,contentRect:r} of entries){
   const scale=Math.min(r.width/1440,r.height/760)
   if(!scale)continue
   const frame=target.querySelector('.frame')
   if(!frame)continue
   frame.style.width=1440*scale+'px';frame.style.height=760*scale+'px'
   frame.firstChild.style.transform='scale('+scale+')'
 }
})
function initPage(p,i){
 p.i=i;p.step=0;byID[p.id]=p
 const el=p.el=document.createElement('section');el.className='page';el.id=p.id
 el.setAttribute('aria-label',p.name)
 const dots=p.steps.map(({label,first},j)=>{
   allSteps.push(first)
   return '<button aria-label="Step '+(j+1)+' · '+label+'" title="'+label+'"><b></b></button>'
 }).join('')
 const number=pad(i+1)+' / '+pad(pages.length)
 el.innerHTML='<div class="stage"><div class="folio"><div class="heading"><strong>'+number+'</strong><span>'+p.name+'</span></div>'+
 '<div class="pager"><button class="zoom" title="Present slides (Z)" aria-label="Present slides" aria-keyshortcuts="Z">'+icon('present')+'<span>Present</span></button>'+
 '<button class="before" aria-label="Previous slide" title="Previous slide (Shift + ←)">'+icon('left')+'</button><button class="after" aria-label="Next slide" title="Next slide (Shift + →)">'+icon('right')+'</button></div></div>'+
 '<div class="canvas"><div class="frame"><div class="native"></div></div></div>'+
 '<div class="narration" role="region" aria-label="Narration text">'+icon('audio',18)+'<p class="narrationText"></p></div>'+
 '<div class="stepnav"><button class="dir prev">'+icon('back',17)+'Previous</button><div class="stepdots">'+dots+'<span></span></div><button class="dir go"></button></div></div><div class="prose"></div>'
 $('reader').append(el)
 p.caption=el.querySelector('.narrationText')
 const host=p.slide=el.querySelector('.native').attachShadow({mode:'open'})
 host.innerHTML='<style>'+mathCSS+slideCSS+'</style>'+slides[p.id]
 // Keep the actual title in document text for copying and reading tools.
 // The slide still owns the heading typography and any spoken highlight.
 const heading=host.querySelector('h2')
 const slot=document.createElement('slot'),title=document.createElement('span')
 title.slot=slot.name='heading'
 title.textContent=p.slideTitle=heading.textContent
 heading.replaceChildren(slot)
 host.host.append(title)
 p.draw=mountSlide(host,p.id,step=>{jump(p.steps[step].first,playing,true)})
 p.canvas=el.querySelector('.canvas');resize.observe(p.canvas)
 action(el,'.before',()=>pageTo(i-1));action(el,'.after',()=>pageTo(i+1))
 action(el,'.prev',()=>moveFrom(p,-1))
 action(el,'.go',()=>p===pages.at(-1)&&p.step===p.steps.length-1?jump(0,playing):moveFrom(p,1))
 el.querySelector('.before').disabled=i===0;el.querySelector('.after').disabled=i===pages.length-1
 p.dots=[...el.querySelectorAll('.stepdots button')]
 p.dots.forEach((button,j)=>button.onclick=()=>jump(p.steps[j].first,playing))
 action(el,'.zoom',()=>startPresentation(p))
 prose(p);state(p,0)
 follow.observe(p.scroll)
}
function state(p,step,native=false){
 p.step=step
 if(!native)p.draw(step)
 p.parts.forEach((part,i)=>part.classList.toggle('future',i>step))
 p.dots.forEach((dot,i)=>{
   dot.classList.toggle('done',i<step)
   if(i===step)dot.setAttribute('aria-current','step');else dot.removeAttribute('aria-current')
 })
 p.el.querySelector('.stepdots span').textContent='Step '+(step+1)+' of '+p.steps.length
 p.el.querySelector('.prev').disabled=!p.i&&!step
 const last=step===p.steps.length-1
 p.el.querySelector('.go').innerHTML=(last?(p===pages.at(-1)?'Start over':'Next slide'):'Next step')+icon(last&&p===pages.at(-1)?'replay':'next',17)
}
function activate(p){
 if(p===current)return
 dismissInk()
 if(current){current.el.classList.remove('activePage');current.el.querySelector('.after').removeAttribute('id');current.el.querySelector('.go').removeAttribute('id')}
 current=p;p.el.classList.add('activePage')
 if(presenting)updatePresenter()
 window.ReaderPlugins?.syncLesson()
 p.el.querySelector('.after').id='nextPage';p.el.querySelector('.go').id='nextStep'
 pages.forEach(q=>q.el.hidden=!book&&q!==p)
 if(textFloating)p.scroll.scrollTop=0
}
function moveFrom(p,dir){
 const n=allSteps[allSteps.indexOf(p.steps[p.step].first)+dir]
 if(n!==undefined)jump(n,playing)
}
function pageTo(n){if(pages[n])jump(pages[n].steps[0].first,playing)}
function at(t){return Math.max(0,Math.min(cues.length-1,times.findLastIndex(v=>v<=t)))}
function paintTime(t){
 $('timeline').value=t
 document.querySelector('.scrub').style.setProperty('--played',Math.min(100,t/duration*100)+'%')
 $('clock').textContent=timeString(t)
 $('timeline').setAttribute('aria-valuetext',timeString(t)+' of '+timeString(duration))
}
// Both recordings use the same ordered cue IDs. Their clocks differ.
function captionFor(p){
 if(extra?.p===p)return (language==='zh'?extra.tab.linesZh:extra.tab.lines)[extra.n]
 const cue=cues[p===current?idx:p.steps[p.step].first]
 return language==='zh'?cue.zh:cue.say
}
function showText(p=current){
 const text=captionFor(p)
 if(p.caption.textContent!==text){
   p.caption.lang=language==='zh'?'zh-CN':'en'
   p.caption.textContent=text
   p.caption.scrollTop=0
 }
}
function updateTrack(){
 $('timeline').max=duration
 $('duration').textContent=timeString(duration)
 $('marks').innerHTML=pages.slice(1).map(p=>'<b style="left:'+100*times[p.steps[0].first]/duration+'%"></b>').join('')
 pages.forEach(showText)
 paintTime(pos)
}
function setLanguage(next){
 if(next===language)return
 const running=playing
 stop()
 language=next
 audio.id='standby'
 audio=tracks[language];audio.id='recording'
 times=language==='zh'?timesZh:timesEn
 duration=times.at(-1)
 pos=finished?duration:times[idx+(pausedForStep?1:0)]
 if(extra)extra.offset=0
 $('langEn').setAttribute('aria-pressed',language==='en')
 $('langZh').setAttribute('aria-pressed',language==='zh')
 if(hasRecordings&&mode==='device'&&synth?.getVoices().length&&!voices().length)mode='recorded'
 updateTrack();label();savePreferences()
 if(running)play()
}
$('langEn').onclick=()=>setLanguage('en')
$('langZh').onclick=()=>setLanguage('zh')
$('captions').onclick=()=>{
 captions=!captions
 $('captions').setAttribute('aria-pressed',captions)
 $('captions').title=(captions?'Hide':'Show')+' narration text (C)'
 document.body.classList.toggle('noCaptions',!captions)
 savePreferences()
 if(highlight)bringIntoView(highlight,current)
}
function label(){
 showText()
 document.body.classList.toggle('listening',playing)
 const label=extra?(playing?'Pause advanced reading':'Resume advanced reading'):playing?'Pause narration':finished?'Replay lesson':pausedForStep?'Play next step':pos>times[idx]+.1?'Resume narration':'Play narration'
 $('play').innerHTML=icon(playing?'pause':'play',22)
 $('play').title=label+' (V)';$('play').setAttribute('aria-label',label)
 $('playing').textContent=label
 if(presenting)updatePresenter()
 window.ReaderPlugins?.syncLesson()
}
// A cue owns both marks. Resolve after drawing the current step because
// the source rebuilds the street and budget bars when their state changes.
let slideMarks=[]
function light(el){
 if(highlight===el)return
 highlight?.classList.remove('talking')
 for(const target of slideMarks)target.removeAttribute('data-speaking')
 slideMarks=[]
 highlight=el
 if(!el)return
 const selector=extra?extra.tab.targets[extra.n]:cues[el.dataset.cue].target
 slideMarks=[...current.slide.querySelectorAll(selector)]
 for(const target of slideMarks)target.setAttribute('data-speaking','')
 el.classList.add('talking')
 bringIntoView(el,current)
}
function locate(n,native=false){
 const c=cues[n],p=byID[c.id],change=p!==current||c.step!==p.step
 idx=n
 activate(p)
 if(change||native)state(p,c.step,native)
 showText()
 if(change||!playing){
   if(!book&&!c.step&&n===p.steps[0].first)p.scroll.scrollTop=0
   else if(book&&!c.step&&n===p.steps[0].first)$('reader').scrollTop=p.el.offsetTop
   else bringIntoView(nodes[n],p)
 }
 window.ReaderPlugins?.syncLesson()
 if(playing&&playbackSource()==='recorded'&&!cachedPlayer.has(n))light(nodes[n])
}
let pendingSeek=null
function stop(){
 sequence++;pendingSeek=null;cancelAnimationFrame(loop);audio.pause();cachedPlayer.reset()
 if(extraAudio){extraAudio.pause();extraAudio.onended=null;extraAudio=null}
 if(utterance){utterance=null;synth?.cancel()}
 playing=false;light(null)
}
function pause(){
 if(playbackSource()==='cached')cachedPlayer.position()
 if(extra&&extraAudio)extra.offset=extraAudio.currentTime
 if(!extra&&playing&&playbackSource()==='recorded'&&!audio.seeking&&pendingSeek===null)pos=audio.currentTime
 if(!extra&&playing&&playbackSource()==='device')pos=times[idx]
 stop();paintTime(pos);label()
}
function jump(n,start=false,native=false,offset=times[n]){
 stop();extra=null;pos=offset;finished=pausedForStep=false
 locate(n,native);paintTime(pos);label()
 if(start)play()
}
function complete(){
 stop();pos=duration;finished=true;paintTime(pos);label()
}
function hold(){
 stop();pos=times[idx+1];pausedForStep=true;paintTime(pos);label()
}
function tick(){
 if(extra||!playing||playbackSource()!=='recorded'||audio.seeking)return
 // WebKit may finish a previous seek after another arrow press. Drain
 // that seek before moving the clock or reading the intermediate cue.
 if(pendingSeek!==null){
   const target=pendingSeek
   pendingSeek=null
   audio.currentTime=target
   if(audio.seeking)return
 }
 pos=audio.currentTime
 const n=at(pos)
 if(n!==idx){
   const boundary=allSteps.find(first=>first>idx)
   if(!auto&&boundary!==undefined&&n>=boundary){idx=boundary-1;hold();return}
   locate(n)
   if(mode==='cached'&&cachedPlayer.has(n)){
     audio.pause();cancelAnimationFrame(loop);light(null)
     pos=times[n];paintTime(pos);cachedPlayer.start();return
   }
 }
 paintTime(pos)
 if(audio.ended||pos>=duration){complete();return}
 cancelAnimationFrame(loop);loop=requestAnimationFrame(tick)
}
function voices(lang=language){
 const match=lang==='zh'?/^(?:zh(?:[-_](?:CN|SG|TW|Hans|Hant))?|cmn)(?:[-_]|$)/i:/^en([-_]|$)/i
 const list=(synth?.getVoices()||[]).filter(v=>match.test(v.lang)&&!/^zh[-_](?:HK|MO)/i.test(v.lang))
 const rank=v=>lang==='zh'?
    (/Ting.?ting|婷婷|Xiaoxiao|晓晓|Xiaoyi|Huihui|Yaoyao|Meijia|Mei-Jia|美佳|female/i.test(v.name)?0:2)+(/TW|Hant/i.test(v.lang)?1:0)
    :englishRank(v)
 function englishRank(v){
   const australian=/^en[-_]AU\b/i.test(v.lang)
   const female=/Samantha|Serena|Karen|Moira|Victoria|Fiona|Zira|Aria|Jenny|Ava|Sonia|Hazel|Natasha|Catherine|Matilda|female/i.test(v.name)
   return female?(australian?0:1):(australian?2:3)
 }
 return list.sort((a,b)=>rank(a)-rank(b))
}
function endReading(){
 if(!extra)return
 stop();extra=null;label();paintTime(pos)
}
function nextExtra(){
 if(auto&&extra.n+1<extra.blocks.length){
   extra.n++;extra.offset=0;light(null);showText();playLine()
 }else endReading()
}
function playExtra(){
 showText()
 if(language!=='zh'||playbackSource()==='device'){speak();return}
 extraClips??=JSON.parse($('supplement').textContent)
 const token=sequence,index=extra.tab.firstExtra+extra.n
 if(!extraClips[index]){speak();return}
 const clip=extraAudio=new Audio('data:audio/mpeg;base64,'+extraClips[index])
 clip.playbackRate=rate
 if(extra.offset)clip.currentTime=extra.offset
 clip.onended=()=>{
   if(token!==sequence||clip!==extraAudio)return
   extraAudio=null;nextExtra()
 }
 clip.play().then(()=>{
   if(token===sequence&&clip===extraAudio)light(extra.blocks[extra.n])
 }).catch(()=>{
   if(token!==sequence||clip!==extraAudio)return
   extraAudio=null
   if(synth)speak()
   else {endReading();message('Mandarin audio could not start on this device.')}
 })
}
function speak(){
 if(!synth){pause();message('Use a browser with speech synthesis to hear this passage.');return}
 const token=sequence,n=idx
 const u=utterance=new SpeechSynthesisUtterance(captionFor(current))
 const list=voices(),v=list.find(x=>x.name===voiceNames[language])||list[0]
 if(v)u.voice=v
 u.lang=v?.lang||(language==='zh'?'zh-CN':'en-US');u.rate=rate
 u.onstart=()=>{
   if(token!==sequence)return
   if(extra){light(extra.blocks[extra.n]);return}
   light(nodes[n]);spokenStart=performance.now()
   const step=()=>{
     if(token!==sequence||utterance!==u)return
     paintTime(Math.min(times[n+1]-.05,times[n]+(performance.now()-spokenStart)*rate/1000))
     loop=requestAnimationFrame(step)
   };step()
 }
 u.onerror=()=>{
   if(token!==sequence)return
   if(extra){endReading();message('Choose a matching browser voice in Voice settings.')}
   else {pause();message('Browser speech could not start. Check the language and installed voices.')}
 }
 u.onend=()=>{
   if(token!==sequence)return
   utterance=null
   nextSpokenCue()
 }
 synth.speak(u)
}
function nextSpokenCue(){
 if(extra){nextExtra();return}
 if(idx+1===cues.length){complete();return}
 if(!auto&&allSteps.includes(idx+1)){hold();return}
 light(null);idx++;pos=times[idx];locate(idx);playLine()
}
function play(){
 if(playing)return
 if(!extra&&finished)jump(0)
 if(!extra&&pausedForStep)jump(idx+1)
 playing=true;label();playLine()
}
function playLine(){
 if(mode==='cached')cachedPlayer.start()
 else playOriginal()
}
function playOriginal(){
 if(extra){playExtra();return}
 if(playbackSource()==='device'){speak();return}
 const token=sequence
 audio.playbackRate=rate
 if(audio.seeking)pendingSeek=pos
 else audio.currentTime=pos
 audio.play().then(()=>{
   if(token!==sequence)return
   light(nodes[idx]);tick()
 }).catch(()=>{
   if(token!==sequence)return
   if(!synth){pause();message('Audio unavailable on this device.');return}
   if(mode==='cached')cachedPlayer.useDevice()
   else mode='device'
   message('Recording unavailable. Using browser speech.');speak()
 })
}
function toggle(){if(playing)pause();else play()}
for(const track of Object.values(tracks)){
 track.ontimeupdate=track.onseeked=()=>{if(track===audio)tick()}
 track.onended=()=>{if(track===audio&&!extra&&playing&&playbackSource()==='recorded'&&track.ended)complete()}
}
$('play').onclick=toggle
$('replay').onclick=()=>{if(extra){stop();extra.offset=0;play()}else jump(current.steps[current.step].first,true)}
function setAuto(value){auto=value;$('auto').setAttribute('aria-checked',auto);savePreferences()}
$('auto').onclick=()=>{setAuto(!auto);message(auto?'Continuous narration':'Narration will pause after each step.')}
$('speed').onchange=e=>{
 rate=Number(e.target.value);audio.playbackRate=rate;savePreferences()
 if(playbackSource()==='cached')cachedPlayer.setRate(rate)
 else if(extraAudio)extraAudio.playbackRate=rate
 else if(playing&&extra){stop();play()}
 else if(playing&&playbackSource()==='device')jump(idx,true)
}
let scrubPlay=false
$('timeline').oninput=e=>{
 scrubPlay||=playing
 const t=Number(e.target.value);jump(at(t),false,false,t)
 if(t===duration)complete()
}
$('timeline').onchange=()=>{if(scrubPlay&&!finished)play();scrubPlay=false}
function reading(continuous){
 if(book===continuous)return
 book=continuous
 if(!presenting)savePreferences()
 document.body.classList.toggle('book',book)
 $('book').setAttribute('aria-pressed',book);$('focus').setAttribute('aria-pressed',!book)
 pages.forEach(p=>{p.el.hidden=!book&&p!==current;p.scroll.classList.toggle('continuous',book)})
 $('reader').scrollTop=book?current.el.offsetTop:0
 if(!book)current.scroll.scrollTop=0
 bringIntoView(extra?extra.blocks[extra.n]:nodes[idx],current)
}
$('book').onclick=()=>reading(true);$('focus').onclick=()=>reading(false)
$('reader').addEventListener('scroll',()=>{
 if(!book||playing||drag||document.querySelector('dialog[open]'))return
 const m=$('reader'),y=m.scrollTop+m.clientHeight*.4
 const p=pages.findLast(q=>q.el.offsetTop<=y)||pages[0]
 if(p!==current){endReading();activate(p);idx=p.steps[p.step].first;pos=times[idx];pausedForStep=finished=false;paintTime(pos);label()}
})
const dialog=$('panel'),body=$('dialog-body')
function panel(title,html){
 if(playing)pause()
 endReading()
 dialog.querySelector('h2').textContent=title
 body.innerHTML=html;dialog.showModal()
}
// With a keyboard-opened dialog the browser can leave focus in a hidden
// input when its previous focus target was the document body.
function closePicker(picker,button){
 picker.close()
 if(picker.contains(document.activeElement))$(button).focus({preventScroll:true})
}
/* workspace */
$('close').onclick=()=>dialog.close()
const about=$('aboutDialog')
about.querySelector('.about-icon').src=$('brandIcon').src
$('aboutButton').onclick=()=>{
 dismissInk()
 about.showModal()
 about.scrollTop=0
}
$('aboutClose').onclick=()=>about.close()
about.onclose=()=>$('aboutButton').focus({preventScroll:true})
for(const popup of [dialog,about]){
 popup.onclick=e=>{
   if(e.target!==popup)return
   const r=popup.getBoundingClientRect()
   if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)popup.close()
 }
}
$('outline').onclick=()=>{
 panel('The greedy guarantee',pages.map(p=>'<button '+(p===current?'aria-current="page"':'')+'><span class="label">'+pad(p.i+1)+'</span>'+p.name+'<small>Slide '+Number(p.id.slice(1))+'</small></button>').join(''))
 body.querySelectorAll('button').forEach((b,i)=>b.onclick=()=>{dialog.close();pageTo(i)})
}
$('keys').onclick=()=>{
 const rows=[['Play or pause','V / Space'],['English / 中文','L'],['Show or hide narration text','C'],['Replay step','R'],['Previous or next step','← / →'],['Previous or next slide','Shift + ← / →'],['Auto-advance','A'],['Reading mode','M'],['Reading theme','Y'],['Larger / smaller text','+ / −'],['Show or hide the notes margin','B'],['Settings',','],['Highlights & notes','H'],['Floating text while presenting','N'],['Lesson contents','T'],['Slides only / text only','[ / ]'],['Both · Restore split','\\'],['Present slides','Z'],['Search or jump to #N','/'],['Slides while presenting','← / →'],['Steps while presenting','↑ / ↓'],['Full screen','F'],['Close panel','Esc']]
 for(const cmd of ReaderPlugins.commands())if(cmd.shortcut)rows.push([cmd.group+' · '+cmd.label,cmd.shortcut])
 panel('Keyboard shortcuts','<p>Click the zoom percentage to reset the text size. Click a sentence to listen from there. Select text to highlight it or add a saved note. Click a highlight to edit it. Turn off auto-advance to pause at each new step. Drag past either minimum width to collapse that pane. Click Both or the edge strip to restore your split.</p>')
 for(const [name,key] of rows){
   const row=document.createElement('div')
   row.className='key'
   row.append(settingsElement('span','',name),settingsElement('kbd','',key))
   body.lastElementChild.before(row)
 }
}
$('voice').onclick=()=>{
 const name=language==='zh'?'Mandarin':'English'
 const guidance=hasRecordings?'Both main recordings work offline. Advanced readings use browser speech when a clip is unavailable.':'Choose a browser voice for this language. For offline listening, install a local voice. Playback times are approximate.'
 panel(name+' narration','<button id="recorded">Embedded recording</button><button id="device">Browser speech</button><select aria-label="'+name+' browser voice" id="voices"></select><p>'+guidance+'</p><p>Switch languages with <kbd>L</kbd> to hear the current passage from its start. Use <kbd>C</kbd> to show or hide the narration text.</p>')
 $('recorded').hidden=!hasRecordings
 const sources=['recorded','device']
 if(speechToken){
   const cached=settingsElement('button','','Saved Doubao audio first')
   cached.id='cached'
   $('recorded').before(cached)
   sources.unshift('cached')
 }
 const list=$('voices')
 function refresh(){
   const vs=voices()
   list.replaceChildren(...vs.map(v=>new Option(v.name+' · '+v.lang,v.name)))
   if(vs.some(v=>v.name===voiceNames[language]))list.value=voiceNames[language]
   list.hidden=!vs.length
   $('device').disabled=!synth||(!vs.length&&synth.getVoices().length>0)
   for(const m of sources)$(m).toggleAttribute('aria-current',mode===m)
 }
 for(const m of sources)$(m).onclick=()=>{mode=m;pos=times[idx];pausedForStep=finished=false;paintTime(pos);refresh();label();savePreferences()}
 list.onchange=()=>{voiceNames[language]=list.value;savePreferences()};refresh()
 const all=settingsElement('button','','All narration settings')
 all.onclick=()=>{dialog.close();openSettings('audio')}
 body.append(all)
 if(synth)synth.onvoiceschanged=()=>{if($('voices'))refresh()}
}
$('expand').onclick=async()=>{
 try{
   if(document.fullscreenElement||document.webkitFullscreenElement)await(document.exitFullscreen||document.webkitExitFullscreen).call(document)
   else await(document.documentElement.requestFullscreen||document.documentElement.webkitRequestFullscreen).call(document.documentElement)
 }catch{message('Use the browser’s full-screen command.')}
}
window.addEventListener('keydown',e=>{
 if(e.altKey||e.ctrlKey||e.metaKey||document.querySelector('dialog[open]')||e.defaultPrevented||e.isComposing)return
 const k=e.key.toLowerCase(),target=e.composedPath()[0]
 if(k==='escape'&&inkSelection){e.preventDefault();dismissInk();return}
 if(k==='escape'&&!notebook.hidden){e.preventDefault();closeNotebook();return}
 if(target.matches('input:not([type=range]),textarea,[contenteditable=true]'))return
 if(!presenting&&target.matches('input,select')&&k.startsWith('arrow'))return
 if(k===' '&&target.closest('button,summary,[role="button"],a'))return
 const fn={l:()=>setLanguage(language==='en'?'zh':'en'),c:()=>$('captions').click(),v:toggle,' ':toggle,r:()=>$('replay').click(),a:()=>$('auto').click(),m:()=>{if(!presenting)reading(!book)},t:()=>$('outline').click(),f:()=>$('expand').click(),z:togglePresentation,'?':()=>$('keys').click(),home:()=>pageTo(0),end:()=>pageTo(pages.length-1),
 n:presenting?toggleFloating:null,h:openNotebook,b:()=>setMarginMode(!marginMode),',':()=>openSettings(),'+':()=>adjustSize(10),'=':()=>adjustSize(10),'-':()=>adjustSize(-10),
 y:openTheme,'/':openSearch,'[':()=>togglePane('slide'),']':()=>togglePane('text'),'\\':restorePanes,
 escape:()=>{if(drag)finishDrag(true);else if(textFloating)toggleFloating();else if(presenting)exitPresentation();else restorePanes()},
 arrowleft:()=>presenting||e.shiftKey?pageTo(current.i-1):moveFrom(current,-1),
 arrowright:()=>presenting||e.shiftKey?pageTo(current.i+1):moveFrom(current,1),
 arrowup:presenting?()=>moveFrom(current,-1):null,arrowdown:presenting?()=>moveFrom(current,1):null}[k]
 if(fn){e.preventDefault();if(inkSelection)dismissInk();if(!e.repeat||k.startsWith('arrow'))fn()}
})
pages.forEach(initPage)
applySize()
refreshNotes()
updateTrack()
jump(0)

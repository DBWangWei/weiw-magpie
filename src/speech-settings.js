// The browser remembers voice choices only. The local companion owns the API
// key, canonical lesson script and all audio files. A preview URL is revoked as soon as playback ends.
let sampleCleanup
function stopSample(){
 sampleCleanup?.()
 sampleCleanup=null
}

function speechSettings(){
 const root=document.createElement('section')
 root.id='doubaoSettings'
 root.innerHTML=`
   <div class="speechHead"><h3>Doubao · 豆包语音</h3><span id="speechStatus"></span></div>
   <p>Seed TTS 2.0 · Previews use a fixed sentence. A new sample may incur a charge.</p>
   <div class="speechLinks">
     <button id="doubaoAccount" aria-haspopup="dialog">Doubao Account</button>
     <a href="https://console.volcengine.com/speech/new/overview?projectName=default" target="_blank" rel="noopener noreferrer">Open Volcengine</a>
     <a href="https://console.volcengine.com/finance/fund/recharge" target="_blank" rel="noopener noreferrer">Top up · 充值 ↗</a>
   </div>
   <details class="speechHelp">
     <summary>First-time setup · 首次开通</summary>
     <ol>
       <li>在火山引擎语音控制台选择项目，进入「开通管理」，开通豆包语音合成大模型 2.0。确认音色权限、试用额度和计费方式。</li>
       <li>在同一项目的「API 管理」获取语音 API Key。双击 Start Magpie with Doubao.command，进入本机阅读器的「设置 → Narration → Doubao Account」。</li>
       <li>点击 Save API Key 或 Replace key，在 macOS 密码窗口中粘贴密钥。勾选 Remember in macOS Keychain 即可在下次启动时自动读取。其他系统可配置服务端环境变量 <code>DOUBAO_SPEECH_API_KEY</code>。</li>
       <li>Open the local address printed by the server. Choose voice IDs from the <a href="https://docs.volcengine.com/docs/doubao-voice/tone-list-3?lang=zh" target="_blank" rel="noopener noreferrer">voice catalog</a>. Test with a short sample first.</li>
     </ol>
   </details>
   <label for="speechZh">Chinese voice</label>
   <div class="speechRow"><select id="speechZh">
     <option value="dongbei">Vivi 2.0 · 东北话</option><option value="vivi">Vivi 2.0 · 普通话</option>
     <option value="xiaohe">小何 2.0 · 普通话</option><option value="custom">Custom voice ID</option>
   </select><button id="previewZh" disabled>Preview 中文</button></div>
   <input id="customZh" aria-label="Chinese voice ID" placeholder="Chinese voice ID" maxlength="128" hidden>
   <label for="speechEn">English voice ID</label>
   <div class="speechRow"><input id="speechEn" placeholder="Choose an English voice ID" maxlength="128">
     <button id="previewEn" disabled>Preview EN</button></div>
   <div id="sampleResult" class="speechResult" role="status"></div>
   <div class="speechStorage">
     <div class="speechHead"><h3>Local audio · 本机缓存</h3>
       <div class="prefControls"><input type="checkbox" role="switch" aria-label="Use local audio cache" id="cacheEnabled" disabled></div>
     </div>
     <p id="storageHint">Start the companion to reuse audio across sessions.</p>
     <div id="cachePanel" hidden>
       <div class="speechHead"><strong id="cacheUsage"></strong><span id="cacheCourse"></span></div>
       <progress id="cacheMeter" aria-label="Local audio storage used" value="0" max="1"></progress>
       <p id="cachePolicy"></p>
       <div class="speechRow">
         <label class="speechPin"><input type="checkbox" id="cachePin">Pin this lesson</label>
         <button id="clearCourse">Clear lesson</button><button id="clearAll">Clear all</button>
       </div>
       <div id="preparePanel">
         <label for="prepareScope">Prepare narration</label>
         <div class="speechRow">
           <select id="prepareLang" aria-label="Language to prepare"><option value="zh">中文</option><option value="en">English</option></select>
           <select id="prepareScope">
             <option value="current">Current passage</option><option value="slide">Current slide</option>
             <option value="main">Main narration</option><option value="all">Main + advanced</option>
           </select>
         </div>
         <p id="cacheCoverage"></p>
         <div class="speechRow">
           <button id="prepareAudio" disabled>Prepare missing audio</button>
           <button id="refreshAudio" hidden>Regenerate passage</button>
         </div>
       </div>
       <div id="cacheResult" class="speechResult" role="status"></div>
     </div>
   </div>
   <div id="speechConfirm" hidden>
     <p id="confirmText"></p>
     <div class="speechRow"><button id="confirmAction">Confirm</button><button id="dismissAction">Cancel</button></div>
   </div>
   <button id="stopSpeech" hidden>Stop preview</button>`
 const find=id=>root.querySelector('#'+id)
 const status=find('speechStatus'),note=find('sampleResult'),result=find('cacheResult')
 const zh=find('speechZh'),custom=find('customZh'),en=find('speechEn')
 const cancel=find('stopSpeech'),confirm=find('speechConfirm')
 const use=find('cacheEnabled'),pin=find('cachePin'),scope=find('prepareScope'),lang=find('prepareLang')
 const prepare=find('prepareAudio'),refresh=find('refreshAudio')
 const lifetime=new AbortController()
 let ready=false,cache,job,clip,source,catalogs={},version=0
 zh.value=speechVoices.zh
 custom.value=speechVoices.custom||''
 en.value=speechVoices.en||''
 lang.value=language==='en'&&speechVoice('en')?'en':'zh'
 const mb=n=>new Intl.NumberFormat('en',{maximumFractionDigits:2}).format(n/1e6)
 const count=items=>items.length+' passage'+(items.length===1?'':'s')
 function selection(){
   const lines=cues.map((_,i)=>i)
   if(scope.value==='current')return [speechCue()]
   if(scope.value==='slide')return lines.filter(i=>cues[i].id===current.id)
   if(scope.value==='all')for(const page of pages)for(const tab of page.tabs){
     tab.lines.forEach((_,i)=>lines.push(cues.length+tab.firstExtra+i))
   }
   return lines
 }
 function missing(){
   const saved=new Set(catalogs[lang.value]?.ready)
   return selection().filter(n=>!saved.has(n))
 }
 function update(){
   custom.hidden=zh.value!=='custom'
   const locked=!!job||!confirm.hidden
   find('doubaoAccount').disabled=locked
   for(const el of [en,zh,custom,lang,scope])el.disabled=locked
   for(const [button,l] of [['previewZh','zh'],['previewEn','en']]){
     find(button).disabled=locked||!speechVoice(l)||!(ready||catalogs[l]?.preview)
   }
   cancel.hidden=!job
   use.disabled=locked||!cache
   find('cachePanel').hidden=!cache
   if(!cache)return
   use.checked=cache.enabled
   pin.checked=cache.pinned
   pin.disabled=locked
   find('clearCourse').disabled=locked||!cache.courseCount
   find('clearAll').disabled=locked||!cache.count
   find('cacheUsage').textContent=mb(cache.bytes)+' / '+mb(cache.limit)+' MB'
   find('cacheCourse').textContent='This lesson · '+cache.courseCount+(cache.courseCount===1?' clip':' clips')+' · '+mb(cache.courseBytes)+' MB'
   find('cacheMeter').max=cache.limit
   find('cacheMeter').value=cache.bytes
   find('storageHint').textContent=cache.enabled?'Playback reuses matching audio without contacting Doubao.':'Cache off. Saved files stay on disk. Each preview requests a new sample.'
   find('cachePolicy').textContent=cache.blocked?'Pinned audio fills the cache. Unpin or clear audio to make room.':
     'Over '+mb(cache.limit)+' MB, remove the least recently used clips until '+mb(cache.target)+' MB remains. Pinned lessons are protected.'
   find('preparePanel').hidden=!cache.enabled
   if(!cache.enabled)return
   const valid=speechVoice(lang.value),known=!!catalogs[lang.value]
   const total=selection().length,gaps=missing(),needed=gaps.length
   find('cacheCoverage').textContent=!valid?'Enter a voice ID above for this language.':!known?'Checking saved audio…':
     (total-needed)+' of '+total+' saved for this voice.'+(!ready?' Configure an API key to generate more.':'')
   prepare.disabled=locked||!ready||!valid||!known||!needed||cache.blocked
   prepare.textContent=known&&needed?'Prepare '+count(gaps):'Prepare missing audio'
   refresh.hidden=scope.value!=='current'||!known||needed!==0
   refresh.disabled=locked||!ready||cache.blocked
 }
 async function reload(){
   const stamp=++version,signal=lifetime.signal
   try{
     const info=await speechInfo(null,signal)
     if(stamp!==version||signal.aborted)return
     ready=info.configured
     cache=info.cache
     status.textContent=ready?'API key configured':'API key missing on server'
     if(!cache)find('storageHint').textContent='Audio storage unavailable. Check the local data directory.'
     update()
     if(stamp===1&&cache&&/缓存|清理|固定|容量|cache|storage|disk|pinn?ing/i.test(prefsQuery.value))
       root.querySelector('.speechStorage').scrollIntoView({block:'start'})
     const entries=await Promise.all(['zh','en'].map(async l=>{
       const voice=speechVoice(l)
       return [l,voice&&cache?.enabled?await speechInfo({action:'catalog',...voice},signal):null]
     }))
     if(stamp!==version||signal.aborted)return
     catalogs=Object.fromEntries(entries)
     update()
   }catch{
     if(stamp!==version||signal.aborted)return
     ready=false;cache=null;catalogs={}
     status.textContent='Restart the companion and reload'
     update()
   }
 }
 function finish(){
   job?.abort()
   job=null
   if(clip){clip.onended=clip.onerror=null;clip.pause();clip=null}
   if(source)URL.revokeObjectURL(source)
   source=''
   update()
 }
 sampleCleanup=()=>{lifetime.abort();finish()}
 function begin(target,label){
   const task=job=new AbortController()
   cancel.textContent=label
   target.after(cancel)
   update()
   if(label!=='Stop')cancel.scrollIntoView({block:'nearest'})
   return task
 }
 cancel.onclick=()=>{
   const target=cancel.previousElementSibling
   finish()
   target.textContent='Stopped. Requests already sent may be billed.'
   reload()
 }
 for(const el of [zh,custom,en])el.oninput=()=>{
   if(playing&&mode==='cached')pause()
   Object.assign(speechVoices,{zh:zh.value,en:en.value.trim(),custom:custom.value.trim()})
   catalogs={}
   note.textContent=saveLocal('doubao.voices.v1',speechVoices)?'':'Voice choices apply to this session only.'
   result.textContent=''
   update()
   if(speechToken)reload()
 }
 scope.onchange=lang.onchange=()=>{result.textContent='';update()}
 async function preview(l){
   if(job)return
   if(playing)pause()
   const task=begin(note,'Stop preview')
   note.textContent='Preparing one sample…'
   try{
     const r=await speechRequest({action:'preview',...speechVoice(l)},task.signal)
     const blob=await r.blob()
     if(task!==job)return
     const hit=r.headers.get('X-Magpie-Cache')==='hit'
     source=URL.createObjectURL(blob)
     clip=new Audio(source)
     clip.onended=()=>{if(task===job){note.textContent=hit?'Sample complete · played from cache.':'Sample complete.';finish();reload()}}
     clip.onerror=()=>{if(task===job){note.textContent='Sample playback failed.';finish()}}
     await clip.play()
     if(task===job)note.textContent='Playing the sample…'
   }catch(error){
     if(task!==job)return
     note.textContent=error.message
     finish()
   }
 }
 find('previewZh').onclick=()=>preview('zh')
 find('previewEn').onclick=()=>preview('en')
 function confirmWith(text,action,callback){
   find('confirmText').textContent=text
   confirm.hidden=false
   update()
   const ok=find('confirmAction')
   ok.textContent=action
   ok.onclick=()=>{confirm.hidden=true;callback()}
   find('dismissAction').onclick=()=>{confirm.hidden=true;update()}
   find('dismissAction').focus()
 }
 async function change(command){
   if(playing&&mode==='cached'&&command.action!=='pin')pause()
   const task=begin(result,'Stop')
   cancel.hidden=true
   try{
     const info=await speechInfo(command,task.signal)
     if(task!==job)return
     cache=info.cache
     catalogs={}
     result.textContent=command.action==='clear'?'Cleared saved audio.':''
   }catch(error){if(task===job)result.textContent=error.message}
   finally{if(task===job){finish();reload()}}
 }
 use.onchange=()=>change({action:'enable',value:use.checked})
 pin.onchange=()=>change({action:'pin',value:pin.checked})
 find('clearCourse').onclick=()=>confirmWith('Remove this lesson’s saved audio, including pinned clips? Other lessons keep their copies.','Clear lesson',
   ()=>change({action:'clear',scope:'course',confirmed:true}))
 find('clearAll').onclick=()=>confirmWith('Remove all cached audio on this computer, including pinned lessons? Embedded recordings stay intact.','Clear all audio',
   ()=>change({action:'clear',scope:'all',confirmed:true}))
 function plan(replace){
   if(playing)pause()
   const lines=replace?[speechCue()]:missing()
   const voice=speechVoice(lang.value)
   if(!voice||!lines.length)return
   const name=lang.value==='zh'&&zh.value!=='custom'?zh.selectedOptions[0].textContent:voice.speaker
   const currentLine=extra?(voice.lang==='zh'?extra.tab.linesZh:extra.tab.lines)[extra.n]:
     (voice.lang==='zh'?cues[idx].zh:cues[idx].say)
   confirmWith('Send '+count(lines)+' to Doubao for '+name+'? This may incur a charge. Notes are excluded.'+
     (replace?' A successful recording replaces the shared copy.':'')+
     (scope.value==='current'?' “'+currentLine+'”':''),'Generate audio',async()=>{
     const task=begin(result,'Stop generating')
     let done=0
     try{
       for(const cue of lines){
         result.textContent='Preparing '+(done+1)+' of '+lines.length+'…'
         const outcome=await speechInfo({action:'prepare',cue,...voice,confirmed:true,refresh:replace},task.signal)
         if(task!==job)return
         if(!outcome.cached)throw Error('Audio could not be saved. Check available space and pinned lessons.')
         done++
       }
       updateSpeech(()=>mode='cached')
       if($('pref-mode'))$('pref-mode').value=mode
       result.textContent='Saved '+count(lines)+'. Play in '+(voice.lang==='zh'?'Chinese':'English')+' to hear this voice.'
     }catch(error){
       if(task===job)result.textContent=done+' saved. '+error.message
     }finally{if(task===job){finish();reload()}}
   })
 }
 find('doubaoAccount').onclick=()=>{
   if(playing)pause()
   openDoubaoAccount(find('doubaoAccount'),reload)
 }
 prepare.onclick=()=>plan(false)
 refresh.onclick=()=>plan(true)
 status.textContent=speechToken?'Checking local server…':'Launch the companion for previews'
 update()
 if(speechToken)reload()
 return root
}

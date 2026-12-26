
// The same live state drives the toolbar, keyboard and settings dialog.
// Keep older marks, reading size and palette under their existing keys.
const prefsDialog=$('settingsDialog'), prefsQuery=$('settingsQuery')
const categories={reading:'Reading',audio:'Narration',layout:'Layout',plugins:'Plugins'}
let category='reading',captionSize=100
function savePreferences(){
 if(!preferencesReady)return
 const saved=saveLocal('preferences.v1',{pane,ratio:drag?.startRatio??ratio,book:presenting?returnView?.book:book,
   captions,captionSize,language,mode,voiceNames,rate,auto,wholeWord})
 if(!saved)message('Settings apply to this session only. Browser storage is unavailable.')
}
function setCaptionSize(size){
 captionSize=size
 document.documentElement.style.setProperty('--caption-scale',size/100)
 savePreferences()
}
function setRate(value){
 const menu=$('speed')
 const selected=[...menu.options].find(o=>Number(o.value)===Number(value))
 if(!selected)return
 menu.value=selected.value
 menu.dispatchEvent(new Event('change'))
}
function updateSpeech(change){
 const playingBefore=playing
 if(playingBefore)pause()
 change()
 if(extra)extra.offset=0
 else if(!finished&&!pausedForStep){pos=times[idx];paintTime(pos)}
 label()
 savePreferences()
 if(playingBefore)play()
}
function restorePreferences(){
 const p=loadLocal('preferences.v1',{})
 if(p.language==='zh')setLanguage('zh')
 for(const lang of ['en','zh'])if(typeof p.voiceNames?.[lang]==='string')voiceNames[lang]=p.voiceNames[lang]
 if(p.mode==='device'&&synth)mode='device'
 if(p.mode==='recorded'&&hasRecordings)mode='recorded'
 setRate(p.rate)
 if(p.auto===false)setAuto(false)
 if(p.captions===false)$('captions').click()
 if(Number.isInteger(p.captionSize)&&p.captionSize>=50&&p.captionSize<=300)setCaptionSize(p.captionSize)
 if(p.wholeWord===true){
   wholeWord=true
   $('whole').setAttribute('aria-pressed','true');$('prefix').setAttribute('aria-pressed','false')
 }
 if(Number.isFinite(p.ratio)&&p.ratio>=minSplit&&p.ratio<=maxSplit)setRatio(p.ratio)
 if(p.book===true)reading(true)
 if(['slide','text'].includes(p.pane))setPane(p.pane)
 preferencesReady=true
}
function voiceOptions(lang){
 const list=voices(lang),selected=voiceNames[lang]
 const options=[{value:'',label:list.length?'Automatic · '+list[0].name:'System default'}]
 for(const v of list)options.push({value:v.name,label:v.name+' · '+v.lang})
 if(selected&&!list.some(v=>v.name===selected))options.push({value:selected,label:selected+' · unavailable'})
 return options
}
function voicePreference(lang){
 const english=lang==='en'
 return {id:english?'voiceEn':'voiceZh',label:english?'English voice':'Mandarin voice',type:'select',
   description:'Used for browser speech. Available names depend on this device.',
   options:voiceOptions(lang),value:voiceNames[lang],apply:v=>{
     const change=()=>voiceNames[lang]=v
     if(language===lang&&(mode==='device'||(extra&&lang==='en')))updateSpeech(change)
     else{change();savePreferences()}
   }}
}
function preferences(){
 const percent={type:'number',min:50,max:300,step:1,unit:'%'}
 const yesNo={type:'boolean'}
 const options=pairs=>pairs.map(([value,label])=>({value,label}))
 return {
  reading:[
   {id:'textSize',label:'Reading text size',description:'50–300% · Use − and + or click the percentage above the text to reset.',...percent,value:textSize,apply:setReadingSize},
   {id:'marginMode',label:'Notes in the margin',description:'Switch between full width and connected comments with B.',...yesNo,value:marginMode,apply:setMarginMode},
   {id:'noteSize',label:'Note text size',description:'Applies to comments, replies and the note editor.',...percent,value:noteSize,apply:setNoteSize},
   {id:'notesDocked',label:'Dock highlights and notes',description:'Open Notes with H. Turn this off for a movable window.',...yesNo,value:notesDocked,apply:setNotesDocked},
   {id:'theme',type:'select',label:'Color theme',description:'Change the palette of the slides, text and controls.',value:document.documentElement.dataset.theme,
     options:options(themeNames.map(([id,name,variant])=>[id,name+' · '+variant])),apply:id=>{
       applyTheme(id)
       try{localStorage.setItem(themeStorage,id)}catch{message('Color theme applies to this session only.')}
     }}
  ],
  audio:[
   {id:'language',label:'Narration language',type:'select',options:options([['en','English'],['zh','中文 · Mandarin']]),value:language,apply:setLanguage},
   {id:'rate',label:'Voice speed',description:'Playback rate for recordings and browser speech.',type:'select',value:rate,options:options([...$('speed').options].map(o=>[Number(o.value),o.text])),apply:setRate},
   {id:'mode',label:'Voice source',description:speechToken?'Saved Doubao audio plays first when selected. Missing clips use the embedded recording or browser voice. Playback never sends text.':hasRecordings?'Embedded recordings work offline.':'Install a local voice for offline listening. Playback times are approximate.',type:'select',
     value:mode,options:options([...(speechToken?[['cached','Saved Doubao audio first']]:[]),...(hasRecordings?[['recorded','Embedded recording']]:[]),...(synth||!hasRecordings?[['device','Browser speech']]:[])]),apply:v=>updateSpeech(()=>mode=v)},
   voicePreference('en'),voicePreference('zh'),
   {id:'doubao',label:'Doubao speech · 豆包语音',type:'panel',render:speechSettings,
     keywords:'voice TTS narrator engine account Keychain password secure credentials native remove test connection 账户 账号 密钥 钥匙串 API key Volcengine billing top up Australian Chinese Mandarin Dongbei 东北话 普通话 女声 火山引擎 充值 开通 audio cache storage save pin clear disk generate prepare 本机 缓存 容量 清理 固定 生成'},
   {id:'auto',label:'Auto-advance',description:'Continue across steps and slides while playing.',...yesNo,value:auto,apply:setAuto},
   {id:'captions',label:'Show narration text',description:'Display captions under the slide. Toggle with C.',...yesNo,value:captions,apply:v=>{if(v!==captions)$('captions').click()}},
   {id:'captionSize',label:'Caption text size',description:'Adjust the narration text independently.',...percent,value:captionSize,apply:setCaptionSize}
  ],
  layout:[
   {id:'pane',label:'Visible panes',description:'Restore the saved split with Both.',type:'select',value:pane,
     options:options([['both','Both'],['slide','Slides only'],['text','Text only']]),apply:setPane},
   {id:'ratio',label:'Slide width',description:'Slide share of a side-by-side layout, from '+minSplit+'% to '+maxSplit+'%.',
     type:'number',min:minSplit,max:maxSplit,step:1,unit:'%',value:Math.round(ratio),apply:setRatio},
   {id:'book',label:'Textbook mode',description:'Scroll continuously instead of viewing one slide at a time.',...yesNo,value:presenting?returnView.book:book,
     apply:v=>{if(presenting){returnView.book=v;savePreferences()}else reading(v)}},
   {id:'wholeWord',label:'Whole-word slide search',description:'Turn off for prefix matching when searching with /.',...yesNo,value:wholeWord,
     apply:v=>{wholeWord=v;$('whole').setAttribute('aria-pressed',v);$('prefix').setAttribute('aria-pressed',!v);savePreferences()}}
  ],
  plugins:[
   ...ReaderPlugins.settings().map(s=>({...s,apply:value=>ReaderPlugins.setSetting(s.id,value)})),
   ...ReaderPlugins.commands().map(c=>({...c,group:c.group+' · Actions',type:'action'}))
  ]
 }
}
function prefsStatus(text){
 if(!text){
   try{localStorage.getItem(themeStorage);text=speechToken&&$('doubaoSettings')?
     'Voice choices save in this browser. Audio cache settings apply across local lessons.':
     'Changes save automatically in this browser.'}
   catch{text='Browser storage is unavailable. Changes last for this session.'}
 }
 $('settingsStatus').textContent=text
}
function settingsElement(tag,className,text){
 const el=document.createElement(tag)
 if(className)el.className=className
 if(text)el.textContent=text
 return el
}
function displaySetting(s){
 if(s.type==='panel')return s.render()
 if(s.type==='action'){
   const action=settingsElement('button','prefCommand',s.label)
   if(s.shortcut)action.append(settingsElement('kbd','',s.shortcut))
   action.onclick=async()=>{
     closeSettings()
     try{await ReaderPlugins.run(s.id)}catch(error){message(error.message)}
   }
   return action
 }
 const row=settingsElement('div','prefRow'), title=settingsElement('div','prefWords')
 const input=settingsElement(s.type==='select'?'select':'input')
 input.id='pref-'+s.id
 const name=settingsElement('label','',s.label)
 name.htmlFor=input.id
 title.append(name)
 if(s.description){
   const description=settingsElement('small','',s.description)
   description.id='hint-'+s.id
   input.setAttribute('aria-describedby',description.id)
   title.append(description)
 }
 if(s.type==='select'){
   for(const o of s.options)input.add(new Option(o.label,o.value))
 }else if(s.type==='boolean'){
   input.type='checkbox'
   input.checked=s.value
   input.setAttribute('role','switch')
 }else{
   input.type=s.type
   for(const key of ['min','max','step','maxLength'])if(s[key]!=null)input[key]=s[key]
 }
 if(s.type!=='boolean')input.value=s.value
 const controls=settingsElement('div','prefControls')
 controls.append(input)
 if(s.unit)controls.append(settingsElement('span','unit',s.unit))
 row.append(title,controls)
 input.onchange=()=>{
   try{
     const value=s.type==='boolean'?input.checked:s.type==='number'?input.valueAsNumber:input.value
     if(s.type==='number'&&(!Number.isFinite(value)||!input.validity.valid))throw Error('Choose a valid '+s.label.toLowerCase()+' from '+s.min+' to '+s.max+'.')
     const next=s.type==='select'?s.options.find(o=>String(o.value)===value).value:value
     s.apply(next)
     s.value=next
     if(s.id==='language'&&$('pref-mode'))$('pref-mode').value=mode
     prefsStatus()
   }catch(error){
     if(s.type==='boolean')input.checked=s.value
     else input.value=s.value
     prefsStatus(error.message)
   }
 }
 return row
}
function renderSettings(){
 const tokens=prefsQuery.value.toLowerCase().trim().split(/\s+/).filter(Boolean)
 const list=$('settingsList')
 stopSample()
 list.replaceChildren()
 for(const b of $('settingCategories').children)b.setAttribute('aria-pressed',!tokens.length&&b.dataset.category===category)
 for(const [id,items] of Object.entries(preferences())){
   if(!tokens.length&&id!==category)continue
   let previous=''
   for(const item of items){
     const group=item.group||categories[id]
     const key=[categories[id],group,item.id,item.label,item.description,item.shortcut,item.keywords,...(item.options||[]).map(o=>o.label)].join(' ').toLowerCase()
     if(!tokens.every(t=>key.includes(t)))continue
     if(group!==previous&&(tokens.length||item.group))list.append(settingsElement('h3','settingGroup',group))
     previous=group
     list.append(displaySetting(item))
   }
 }
 if(!list.childElementCount)list.append(settingsElement('p','prefEmpty',tokens.length?'No results. Try “size”, “voice” or “timer”.':'No plugin settings or actions available.'))
 list.scrollTop=0
}
function openSettings(group='reading'){
 if(prefsDialog.open)return
 dismissInk()
 category=Object.hasOwn(categories,group)?group:'reading'
 prefsQuery.value=''
 renderSettings()
 prefsStatus()
 prefsDialog.showModal()
 prefsQuery.focus({preventScroll:true})
}
function closeSettings(){
 stopSample()
 document.activeElement?.blur()
 closePicker(prefsDialog,presenting?'presentText':'settings')
}
for(const [id,label] of Object.entries(categories)){
 const button=settingsElement('button','',label)
 button.dataset.category=id
 button.onclick=()=>{category=id;prefsQuery.value='';renderSettings();prefsStatus()}
 $('settingCategories').append(button)
}
$('settings').onclick=()=>openSettings()
$('settingsClose').onclick=closeSettings
prefsQuery.oninput=()=>{renderSettings();prefsStatus()}
prefsDialog.oncancel=e=>{e.preventDefault();closeSettings()}
prefsDialog.onclick=e=>{
 if(e.target!==prefsDialog)return
 const r=prefsDialog.getBoundingClientRect()
 if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeSettings()
}
prefsDialog.addEventListener('keydown',e=>{
 if(e.key==='Enter'&&e.target.matches('input[type=number],input[type=text]')&&!e.isComposing)e.target.blur()
 if(e.key==='Escape'&&!e.isComposing){e.preventDefault();closeSettings()}
})
synth?.addEventListener?.('voiceschanged',()=>{
 if(!prefsDialog.open)return
 for(const lang of ['en','zh']){
   const input=$(lang==='en'?'pref-voiceEn':'pref-voiceZh')
   if(!input)continue
   input.replaceChildren(...voiceOptions(lang).map(o=>new Option(o.label,o.value)))
   input.value=voiceNames[lang]
 }
})
window.addEventListener('reader:plugin-setting',event=>{
 if(!prefsDialog.open)return
 const field=$('pref-'+event.detail.id)
 if(!field)return
 if(field.type==='checkbox')field.checked=event.detail.value
 else field.value=event.detail.value
})
restorePreferences()

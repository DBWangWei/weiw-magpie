
// Keep a committed split separate from the in-progress pointer position.
// A collapse should restore the user's last split even after many drag events.
const bar=$('divider'),rail=$('restoreSplit'),reader=$('reader')
const minSplit=Number(bar.getAttribute('aria-valuemin')),maxSplit=Number(bar.getAttribute('aria-valuemax'))
let pane='both',ratio=56,drag=null,presenting=false,returnView=null
let savedScroll=null
function setRatio(value){
 ratio=value
 if(!drag)savePreferences()
 document.documentElement.style.setProperty('--split',value+'%')
 document.documentElement.style.setProperty('--split-fraction',value/100)
 bar.setAttribute('aria-valuenow',Math.round(value))
 bar.setAttribute('aria-valuetext',Math.round(value)+'% slide, '+Math.round(100-value)+'% text')
}
function rememberReading(){
 const container=book?reader:current.scroll
 return {id:current.id,n:idx,book,step:current.step,
   y:container.scrollTop-(book?current.el.offsetTop:0)}
}
function positionReading(saved){
 if(presenting)return
 const active=extra?.blocks[extra.n]||nodes[idx]
 const same=saved?.id===current.id&&saved.book===book&&saved.n===idx&&saved.step===current.step
 if(book)reader.scrollTop=current.el.offsetTop+(same&&pane!=='slide'?saved.y:0)
 else if(pane!=='slide')current.scroll.scrollTop=same?saved.y:0
 if(highlight||!same)bringIntoView(active,current)
}
function setPane(next){
 if(next===pane)return
 dismissInk()
 if(pane==='both')savedScroll=rememberReading()
 pane=next
 if(!drag)savePreferences()
 document.body.dataset.pane=pane
 rail.hidden=pane==='both'
 $('bothPanes').setAttribute('aria-pressed',pane==='both')
 bar.tabIndex=rail.hidden?0:-1
 for(const [id,kind] of [['onlySlide','slide'],['onlyText','text']]){
   $(id).setAttribute('aria-pressed',pane===kind)
   $(id).title=(pane===kind?'Restore both panes':kind==='slide'?'Slides only':'Text only')+(kind==='slide'?' ([)':' (])')
 }
 if(!rail.hidden){
   const label=pane==='slide'?'Text':'Slides'
   rail.querySelector('i').innerHTML=icon(pane==='slide'?'left':'right',18)
   rail.querySelector('span').textContent=label
   rail.setAttribute('aria-label','Restore both panes · Show '+label.toLowerCase())
   rail.title='Restore both panes at '+Math.round((drag?.startRatio??ratio))+'% slide width (\\)'
 }
 positionReading(next==='both'?savedScroll:null)
}
function restorePanes(){
 if(presenting||pane==='both')return
 const keyboard=document.activeElement===rail&&rail.matches(':focus-visible')
 setPane('both')
 if(keyboard&&bar.offsetWidth)bar.focus({preventScroll:true})
}
function togglePane(kind){
 if(presenting||drag)return
 if(pane===kind)restorePanes()
 else setPane(kind)
}
$('onlySlide').onclick=()=>togglePane('slide')
$('bothPanes').onclick=restorePanes
$('onlyText').onclick=()=>togglePane('text')
rail.onclick=restorePanes

function moveDivider(n,restore){
 if(n<minSplit||n>maxSplit){
   setRatio(restore)
   setPane(n<minSplit?'text':'slide')
 }else{
   setRatio(n)
   setPane('both')
 }
}
function finishDrag(cancel=false){
 if(!drag)return
 const d=drag
 drag=null
 if(bar.hasPointerCapture(d.id))bar.releasePointerCapture(d.id)
 document.body.classList.remove('resizing')
 if(cancel){setRatio(d.startRatio);setPane('both')}
 else savePreferences()
}
bar.onpointerdown=e=>{
 if(drag||e.button!==0||!e.isPrimary||presenting)return
 const r=bar.getBoundingClientRect()
 const bounds=reader.getBoundingClientRect()
 drag={id:e.pointerId,startRatio:ratio,offset:e.clientX-r.left-r.width/2,left:bounds.left,width:bounds.width}
 bar.setPointerCapture(e.pointerId)
 document.body.classList.add('resizing')
}
bar.onpointermove=e=>{
 if(drag?.id!==e.pointerId)return
 moveDivider(100*(e.clientX-drag.offset-drag.left)/drag.width,drag.startRatio)
}
bar.onpointerup=e=>{if(drag?.id===e.pointerId)finishDrag()}
bar.onpointercancel=e=>{if(drag?.id===e.pointerId)finishDrag(true)}
bar.onlostpointercapture=e=>{if(drag?.id===e.pointerId)finishDrag()}
bar.ondblclick=()=>setRatio(56)
bar.onkeydown=e=>{
 if(!['ArrowLeft','ArrowRight','Enter','Home','End'].includes(e.key))return
 e.preventDefault();e.stopPropagation()
 if(e.key==='Enter')setPane('slide')
 else if(e.key==='Home'||e.key==='End')setRatio(e.key==='Home'?minSplit:maxSplit)
 else moveDivider(ratio+(e.key==='ArrowLeft'?-2:2),ratio)
 if(pane!=='both')rail.focus({preventScroll:true})
}
setRatio(ratio)

// Present the live slide, keeping its choices, narration, and original controls.
function updatePresenter(){
 const i=current.i
 $('presentBack').disabled=i===0
 $('presentNext').disabled=i===pages.length-1
 $('presentNumber').textContent=pad(i+1)+' / '+pad(pages.length)
 $('presentNumber').title='Slide '+Number(current.id.slice(1))+' · '+current.name
 $('presentPlay').innerHTML=icon(playing?'pause':'play',18)
 $('presentPlay').setAttribute('aria-label',$('play').getAttribute('aria-label'))
 $('presentPlay').title=$('play').title
}
function startPresentation(p){
 if(presenting)return
 if(drag)finishDrag(true)
 dismissInk()
 if(current!==p)jump(p.steps[p.step].first,playing)
 returnView=rememberReading()
 presenting=true
 if(book)reading(false)
 document.body.classList.add('presenting')
 $('presentBar').hidden=false
 reader.scrollTop=0
 updatePresenter()
 $('presentExit').focus({preventScroll:true})
}
function exitPresentation(){
 if(!presenting)return
 if(textFloating)toggleFloating()
 presenting=false
 $('presentBar').hidden=true
 document.body.classList.remove('presenting')
 if(returnView.book)reading(true)
 positionReading(returnView)
 current.el.querySelector('.zoom').focus({preventScroll:true})
 returnView=null
}
function togglePresentation(){if(presenting)exitPresentation();else startPresentation(current)}
$('presentExit').onclick=exitPresentation
$('presentNext').onclick=()=>pageTo(current.i+1)
$('presentBack').onclick=()=>pageTo(current.i-1)
$('presentPlay').onclick=toggle
$('presentFull').onclick=()=>$('expand').click()

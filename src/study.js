
// Settings and student work stay in the browser that opens this lesson.
function loadLocal(key,fallback){
 try{return JSON.parse(localStorage.getItem('weiw-magpie.'+key))??fallback}
 catch{return fallback}
}
function saveLocal(key,value){
 try{localStorage.setItem('weiw-magpie.'+key,JSON.stringify(value));return true}
 catch{return false}
}

const studyControls='<div class="textTools" role="group" aria-label="Reading tools">'+
 '<div class="sizeTools" role="group" aria-label="Text size">'+
 '<button class="sizeDown" aria-label="Decrease text size" aria-keyshortcuts="-" title="Smaller text (−)">A−</button>'+
 '<button class="sizeReset" aria-label="Reset text size" title="Reset text size to 100%"></button>'+
 '<button class="sizeUp" aria-label="Increase text size" aria-keyshortcuts="=" title="Larger text (+)">A+</button></div>'+
 '<button class="marginToggle" title="Show comments in the margin (B)" aria-label="Notes margin" aria-pressed="false" aria-keyshortcuts="B">'+icon('rightPane',16)+'<span>Margin</span></button>'+
 '<button class="myNotes" title="Highlights and notes (H) · Select text to annotate" aria-label="Highlights and notes" aria-keyshortcuts="H">'+icon('note',16)+'<span>Notes</span><b hidden></b></button></div>'
const minSize=50,maxSize=300
let textSize=loadLocal('text-size',100)
if(!Number.isInteger(textSize)||textSize<minSize||textSize>maxSize)textSize=100
function applySize(){
 document.documentElement.style.setProperty('--reading-scale',textSize/100)
 for(const p of pages){
   const tools=p.scroll.querySelector('.sizeTools')
   tools.querySelector('.sizeReset').textContent=textSize+'%'
   tools.querySelector('.sizeDown').disabled=textSize<=minSize
   tools.querySelector('.sizeUp').disabled=textSize>=maxSize
 }
}
function adjustSize(delta){
 setReadingSize(delta?textSize+delta:100,true)
}
function setReadingSize(value,reveal=false){
 if(reveal){
   if(presenting&&!textFloating)toggleFloating()
   if(!presenting&&pane==='slide')restorePanes()
 }
 const container=book?reader:current.scroll
 const top=container.getBoundingClientRect().top
 // Preserve the paragraph under the top of the viewport when lines rewrap.
 const anchor=current.blocks.find(el=>el.offsetHeight&&el.getBoundingClientRect().bottom>top+8)
 const oldY=anchor?.getBoundingClientRect().top
 textSize=Math.min(maxSize,Math.max(minSize,Math.round(value)))
 applySize()
 if(highlight)bringIntoView(highlight,current)
 else if(anchor&&container.scrollTop>0)container.scrollTop+=anchor.getBoundingClientRect().top-oldY
 if(!saveLocal('text-size',textSize))message('Text size applies for this session. Browser storage is unavailable.')
}

// Show the live article in place so it keeps the same reveal, notes and cue targets.
let textFloating=false
function floatingHeader(p){
 return '<div class="floatHead">'+icon('grip',18)+'<strong>Slide '+Number(p.id.slice(1))+' · '+p.name+'</strong>'+
   '<button class="floatClose" title="Close floating text (Esc)" aria-label="Close floating text"><kbd>Esc</kbd>'+icon('close',17)+'</button></div>'
}
function toggleFloating(){
 if(!presenting)return
 dismissInk()
 textFloating=!textFloating
 document.body.classList.toggle('floating',textFloating)
 $('presentText').setAttribute('aria-pressed',textFloating)
 if(textFloating){
   const target=highlight||extra?.blocks[extra.n]||nodes[idx]
   if(target)bringIntoView(target,current)
   current.scroll.focus({preventScroll:true})
 }else $('presentText').focus({preventScroll:true})
}
$('presentText').onclick=toggleFloating
function allowMoving(p,handle){
 let offset=null
 handle.onpointerdown=e=>{
   if(e.button!==0||!e.isPrimary||e.target.closest('button'))return
   const rect=p.prose.getBoundingClientRect()
   offset={id:e.pointerId,x:e.clientX-rect.left,y:e.clientY-rect.top}
   handle.setPointerCapture(e.pointerId)
 }
 handle.onpointermove=e=>{
   if(offset?.id!==e.pointerId||!textFloating)return
   document.body.style.setProperty('--float-x',e.clientX-offset.x+'px')
   document.body.style.setProperty('--float-y',e.clientY-offset.y+'px')
 }
 handle.onlostpointercapture=()=>{offset=null}
 handle.ondblclick=()=>{
   document.body.style.removeProperty('--float-x')
   document.body.style.removeProperty('--float-y')
 }
}
function installStudyTools(p,root){
 action(root,'.sizeDown',()=>adjustSize(-10))
 action(root,'.sizeReset',()=>adjustSize(0))
 action(root,'.sizeUp',()=>adjustSize(10))
 action(root,'.marginToggle',()=>setMarginMode(!marginMode))
 action(root,'.myNotes',openNotebook)
 action(root,'.floatClose',toggleFloating)
 allowMoving(p,root.querySelector('.floatHead'))
 installAnnotations(p,root)
}

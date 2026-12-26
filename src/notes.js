
// Each selection is a set of offsets in the article's original paragraphs.
// This keeps formatting and listener-bearing cue nodes intact when marks change.
const inkTool=$('inkTool'),noteBody=$('noteBody'),notebook=$('notebook')
const inkColors=['Yellow','Mint','Blue','Rose']
const notesKey='annotations.v1'
const stored=loadLocal(notesKey,[])
const annotations=Array.isArray(stored)?stored.filter(a=>a&&typeof a.id==='string'&&
 pages.some(p=>p.id===a.page)&&inkColors.includes(a.color)&&typeof a.note==='string'&&
 typeof a.quote==='string'&&Array.isArray(a.parts)&&a.parts.length&&a.parts.every(r=>
 r&&Number.isInteger(r.block)&&Number.isInteger(r.from)&&Number.isInteger(r.to)&&r.from>=0&&r.to>r.from)):[]
let marginMode=loadLocal('margin-mode',false)===true
let notesDocked=loadLocal('notes-docked',true)!==false
let noteSize=loadLocal('note-size',100)
if(!Number.isInteger(noteSize)||noteSize<50||noteSize>300)noteSize=100
for(const a of annotations){
 if(a.replies)a.replies=Array.isArray(a.replies)?
   a.replies.filter(r=>r&&typeof r.text==='string'&&r.text.trim()):[]
}
let inkSelection=null,inkEditable=false,notesSaved=true
function segments(block){
 const result=[]
 let offset=0
 function visit(node){
   // A typeset formula has both HTML and MathML. Select it as a unit.
   if(node.nodeType===3||node.classList?.contains('katex')){
     const end=offset+node.textContent.length
     if(end>offset)result.push({node,start:offset,end})
     offset=end
   }else for(const child of node.childNodes)visit(child)
 }
 visit(block)
 return result
}
function selectedRange(root){
 const sel=root.getSelection?.()||window.getSelection()
 if(!sel?.rangeCount||!sel.toString().trim())return
 const direct=sel.getRangeAt(0)
 if(direct.commonAncestorContainer.getRootNode()===root)return direct
 // Safari exposes the inner endpoints via the composed selection.
 const inner=sel.getComposedRanges?.({shadowRoots:[root]})[0]
 if(!inner||inner.startContainer.getRootNode()!==root||inner.endContainer.getRootNode()!==root)return
 const r=document.createRange()
 r.setStart(inner.startContainer,inner.startOffset)
 r.setEnd(inner.endContainer,inner.endOffset)
 return r
}
function hasProseSelection(root){
 return !!selectedRange(root)||!!window.getSelection()?.toString().trim()
}
function describeSelection(p,range){
 const parts=[],quotes=[]
 for(const [block,el] of p.blocks.entries()){
   if(!el.getClientRects().length||!range.intersectsNode(el))continue
   let from,to,quote=''
   for(const {node,start,end} of segments(el)){
     if(!range.intersectsNode(node))continue
     const a=node===range.startContainer?range.startOffset:0
     const b=node===range.endContainer?range.endOffset:end-start
     if(b<=a)continue
     from??=start+a
     to=start+b
     quote+=node.nodeType===3?node.data.slice(a,b):node.querySelector('.katex-html').textContent
   }
   if(quote.trim()){parts.push({block,from,to});quotes.push(quote.trim())}
 }
 if(!parts.length)return
 const existing=annotations.findLast(a=>a.page===p.id&&JSON.stringify(a.parts)===JSON.stringify(parts))
 return existing||{id:Date.now().toString(36)+'-'+Math.random().toString(36).slice(2),page:p.id,
   color:inkColors[0],parts,quote:quotes.join(' ').replace(/\s+/g,' '),note:''}
}
function decorateMark(mark,entry){
 mark.dataset.color=entry.color
 mark.toggleAttribute('data-note',hasComment(entry))
 mark.title=hasComment(entry)?'Open comment':'Edit highlight or add a note'
}
function renderMarks(p){
 for(const mark of p.scroll.querySelectorAll('mark.userMark')){
   const parent=mark.parentNode
   mark.replaceWith(...mark.childNodes)
   parent.normalize()
 }
 for(const entry of annotations){
   if(entry.page!==p.id)continue
   for(const {block,from,to} of entry.parts){
     const el=p.blocks[block]
     if(!el||to>el.textContent.length)continue
     for(const {node,start,end} of segments(el)){
       if(start>=to||end<=from)continue
       let selected=node
       if(node.nodeType===3){
         if(end>to)node.splitText(to-start)
         if(start<from)selected=node.splitText(from-start)
       }
       const mark=document.createElement('mark')
       mark.className='userMark'
       mark.dataset.entry=entry.id
       decorateMark(mark,entry)
       selected.before(mark)
       mark.append(selected)
     }
   }
 }
}
function refreshNotes(){
 for(const p of pages){
   const count=p.scroll.querySelector('.myNotes b')
   count.textContent=annotations.length
   count.hidden=!annotations.length
   p.scroll.querySelector('.myNotes').setAttribute('aria-pressed',!notebook.hidden)
   const toggle=p.scroll.querySelector('.marginToggle')
   toggle.setAttribute('aria-pressed',marginMode)
   toggle.title=marginMode?'Use full text width (B)':'Show comments in the margin (B)'
   p.sheet.classList.toggle('withMargin',marginMode)
   buildMargin(p)
 }
 if(!notebook.hidden)renderNotebook()
}
function storeNotes(){
 const wasSaved=notesSaved
 notesSaved=saveLocal(notesKey,annotations)
 $('inkStatus').textContent=notesSaved?'Saved in this browser':'Session only · Storage unavailable'
 if(!notesSaved&&(wasSaved||!inkEditable))message('Browser storage unavailable. Notes will be lost on reload.')
 refreshNotes()
}
function commitInk(){
 const entry=inkSelection?.entry
 if(!entry)return
 const p=byID[entry.page]
 if(!annotations.includes(entry)){
   entry.createdAt=Date.now()
   annotations.push(entry)
   renderMarks(p)
 }else{
   for(const mark of p.scroll.querySelectorAll('.userMark')){
     if(mark.dataset.entry===entry.id)decorateMark(mark,entry)
   }
 }
 $('inkDelete').hidden=false
 if(!inkSelection.reply)addReply.disabled=!hasComment(entry)
 storeNotes()
}
function dismissInk(){
 if(!inkSelection)return
 const p=byID[inkSelection.entry.page]
 const wasEditing=inkTool.contains(document.activeElement)
 inkSelection=null
 inkTool.hidden=true
 inkEditable=false
 noteBody.value=''
 const selection=p.prose.shadowRoot.getSelection?.()||window.getSelection()
 if(selection?.toString())selection.removeAllRanges()
 if(wasEditing)p.scroll.focus({preventScroll:true})
}
function placeInk(){
 if(!inkSelection)return
 const {anchor}=inkSelection
 const {width,height}=inkTool.getBoundingClientRect()
 const maxY=innerHeight-height-9
 const top=anchor.top>=height+16?anchor.top-height-9:anchor.bottom+9
 inkTool.style.top=Math.max(8,Math.min(top,maxY))+'px'
 inkTool.style.left=Math.max(8,Math.min(anchor.left+(anchor.width-width)/2,innerWidth-width-8))+'px'
}
function inkChoices(){
 for(const btn of $('inkColors').children)
   btn.setAttribute('aria-pressed',btn.dataset.color===inkSelection.entry.color)
}
function editInk(){
 const {entry}=inkSelection
 inkEditable=true
 $('inkNote').hidden=true
 $('inkEditor').hidden=false
 $('inkDelete').hidden=!annotations.includes(entry)
 $('inkStatus').textContent=!notesSaved?'Session only · Storage unavailable':annotations.includes(entry)?'Saved in this browser':'Saves as you type'
 selectComment(null)
 window.getSelection()?.removeAllRanges()
 placeInk()
 noteBody.focus({preventScroll:true})
}
function showInk(entry,anchor,edit){
 inkSelection={entry,anchor}
 inkTool.hidden=false
 inkEditable=false
 $('inkNote').hidden=false
 $('inkEditor').hidden=true
 $('inkDelete').hidden=!annotations.includes(entry)
 inkChoices()
 if(edit)editInk()
 else placeInk()
}
for(const color of inkColors){
 const btn=document.createElement('button')
 btn.dataset.color=color
 btn.setAttribute('aria-label','Highlight in '+color.toLowerCase())
 btn.title=color
 btn.onclick=()=>{
   inkSelection.entry.color=color
   inkChoices()
   commitInk()
   if(!inkEditable)dismissInk()
 }
 $('inkColors').append(btn)
}
$('inkDone').onclick=$('inkClose').onclick=dismissInk
$('inkNote').onclick=editInk
$('inkDelete').onclick=()=>{
 const entry=inkSelection.entry
 const reply=inkSelection.reply
 if(reply){
   if(reply.text.trim()&&!confirm('Remove this reply?'))return
   entry.replies=entry.replies?.filter(r=>r!==reply)
   selectComment(null)
   commitInk()
   return
 }
 if(hasComment(entry)&&!confirm('Remove this highlight and its comments?'))return
 const i=annotations.indexOf(entry)
 if(i>=0)annotations.splice(i,1)
 dismissInk()
 renderMarks(byID[entry.page])
 storeNotes()
}
noteBody.oninput=()=>{
 const {entry,reply}=inkSelection
 if(reply){
   reply.text=noteBody.value
   entry.replies??=[]
   if(!entry.replies.includes(reply)&&reply.text.trim())entry.replies.push(reply)
   if(!reply.text.trim())entry.replies=entry.replies.filter(r=>r!==reply)
 }else entry.note=noteBody.value
 commitInk()
}
inkTool.addEventListener('keydown',e=>{
 if(e.isComposing)return
 e.stopPropagation()
 if(e.key==='Escape'||(e.key==='Enter'&&(e.metaKey||e.ctrlKey))){
   e.preventDefault();dismissInk()
 }
})
// Keep the selection alive while clicking a color on the floating toolbar.
inkTool.addEventListener('pointerdown',e=>{if(e.target.closest('button'))e.preventDefault()})
document.addEventListener('pointerdown',e=>{
 if(!inkTool.contains(e.target))dismissInk()
},true)
let selectionFrame
function offerInk(){
 cancelAnimationFrame(selectionFrame)
 selectionFrame=requestAnimationFrame(()=>{
   if(inkEditable||document.querySelector('dialog[open]'))return
   for(const p of pages){
     if(!p.prose.getClientRects().length)continue
     const range=selectedRange(p.prose.shadowRoot)
     if(!range)continue
     const entry=describeSelection(p,range)
     if(!entry)continue
     const rects=Array.from(range.getClientRects()).filter(r=>r.width&&r.height)
     if(!rects.length)continue
     showInk(entry,rects[0],false)
     return
   }
   if(inkSelection&&!inkTool.matches(':focus-within'))dismissInk()
 })
}
document.addEventListener('selectionchange',offerInk)
window.addEventListener('resize',placeInk)
function installAnnotations(p,root){
 p.blocks=[...root.querySelectorAll('article h1,article p,article h3,article .equation')]
 renderMarks(p)
 installMargin(p)
 root.addEventListener('pointerup',offerInk)
 root.addEventListener('click',e=>{
   const mark=e.target.closest('.userMark')
   if(!mark||hasProseSelection(root)||e.target.closest('a'))return
   const entry=annotations.find(a=>a.id===mark.dataset.entry)
   if(entry){
     e.preventDefault();e.stopPropagation()
     showInk(entry,mark.getBoundingClientRect(),true)
   }
 },true)
}
function openEntry(entry){
 const p=byID[entry.page]
 if(!notesDocked||presenting||innerWidth<620||innerHeight<480)closeNotebook()
 if(presenting&&!textFloating)toggleFloating()
 if(!presenting&&pane==='slide')restorePanes()
 const block=p.blocks[entry.parts[0].block]
 if(!block)return
 const mark=Array.from(block.querySelectorAll('.userMark')).find(m=>m.dataset.entry===entry.id)
 if(!mark)return
 const root=p.prose.shadowRoot,panel=block.closest('[role=tabpanel]')
 const cue=mark.closest('[data-cue]')||mark.querySelector('[data-cue]')
 jump(cue?Number(cue.dataset.cue):p.steps[0].first)
 if(panel){
   root.querySelector('details').open=true
   root.getElementById(panel.getAttribute('aria-labelledby')).click()
 }
 requestAnimationFrame(()=>{
   bringIntoView(mark,p)
   showInk(entry,mark.getBoundingClientRect(),true)
 })
}

// Saved comments are plain text. Replies extend the original record without
// changing the offsets, identifiers or colors used in earlier lessons.
function hasComment(entry){return !!(entry.note.trim()||entry.replies?.length)}
function noteElement(tag,cls,text){
 const node=document.createElement(tag)
 node.className=cls
 if(text!=null)node.textContent=text
 return node
}
function noteLine(text,stamp){
 const line=noteElement('span','noteLine')
 const avatar=noteElement('span','avatar','Y')
 avatar.setAttribute('aria-hidden','true')
 const who=noteElement('span','noteAuthor','You')
 const when=new Date(stamp)
 if(Number.isFinite(when.valueOf())){
   const date=noteElement('time','noteWhen',when.toLocaleDateString(undefined,{month:'short',day:'numeric'}))
   date.dateTime=when.toISOString()
   date.title=when.toLocaleString()
   who.append(date)
 }
 line.append(avatar,who,noteElement('span','commentText',text))
 return line
}
function threadCard(entry,margin){
 const card=noteElement('button','threadCard'+(margin?' marginCard':''))
 card.dataset.entry=entry.id
 card.dataset.color=entry.color
 if(!margin)card.append(noteElement('span','notePlace','Slide '+Number(entry.page.slice(1))+' · '+byID[entry.page].name))
 card.append(noteElement('span','quotedText',entry.quote))
 if(entry.note.trim())card.append(noteLine(entry.note,entry.createdAt))
 for(const reply of entry.replies||[])card.append(noteLine(reply.text,reply.createdAt))
 card.title=hasComment(entry)?'Edit or reply':'Edit highlight or add a note'
 card.onclick=()=>openEntry(entry)
 return card
}
const commentActions=noteElement('div','commentActions')
const commentHistory=noteElement('div','commentHistory')
const addReply=noteElement('button','addReply','Reply')
addReply.id='inkReply'
addReply.onclick=()=>selectComment({text:'',createdAt:Date.now()})
commentActions.append(commentHistory,addReply)
$('inkEditor').prepend(commentActions)
function selectComment(reply){
 const {entry}=inkSelection
 inkSelection.reply=reply
 commentHistory.replaceChildren()
 const switchTo=(item,label)=>{
   const btn=noteElement('button','chooseComment',label)
   btn.title=(item?.text||entry.note||entry.quote)
   btn.setAttribute('aria-pressed',item===reply)
   btn.onclick=()=>selectComment(item)
   commentHistory.append(btn)
 }
 if(reply||entry.replies?.length){
   switchTo(null,'Note')
   entry.replies?.forEach((item,i)=>switchTo(item,'Reply '+(i+1)))
 }
 addReply.hidden=!!reply&&!entry.replies?.includes(reply)
 addReply.disabled=!hasComment(entry)
 noteBody.value=reply?reply.text:entry.note
 noteBody.placeholder=reply?'Write a reply…':'Write a note…'
 noteBody.setAttribute('aria-label',reply?'Your reply':'Your note')
 $('inkDelete').title=reply?'Remove reply':'Remove highlight and note'
 $('inkDelete').setAttribute('aria-label',$('inkDelete').title)
 placeInk()
 noteBody.focus({preventScroll:true})
}
function saveNoteOption(key,value){
 if(!saveLocal(key,value))message('Note preferences apply for this session. Browser storage is unavailable.')
}
function setMarginMode(value){
 marginMode=!!value
 saveNoteOption('margin-mode',marginMode)
 if(presenting&&!textFloating)toggleFloating()
 if(!presenting&&pane==='slide')restorePanes()
 const area=book?reader:current.scroll
 const oldTop=area.getBoundingClientRect().top
 const anchor=current.blocks.find(el=>el.offsetHeight&&el.getBoundingClientRect().bottom>oldTop+8)
 const y=anchor?.getBoundingClientRect().top
 refreshNotes()
 if(highlight)bringIntoView(highlight,current)
 else if(anchor&&area.scrollTop>0)area.scrollTop+=anchor.getBoundingClientRect().top-y
}

// Each article and its margin scroll as one sheet. The layout is recomputed
// only on reflow, never on an ordinary vertical scroll.
function installMargin(p){
 const article=p.scroll.querySelector('article')
 const sheet=p.sheet=noteElement('div','annotationSheet')
 const lane=p.lane=noteElement('aside','marginLane')
 lane.setAttribute('aria-label','Margin comments')
 const lines=p.lines=document.createElementNS('http://www.w3.org/2000/svg','svg')
 lines.classList.add('marginLines')
 lines.setAttribute('aria-hidden','true')
 sheet.append(article,lane,lines)
 p.scroll.append(sheet)
 p.reflow=()=>{
   cancelAnimationFrame(p.pendingMargin)
   if(marginMode)p.pendingMargin=requestAnimationFrame(()=>layoutMargin(p))
 }
 p.noteResize=new ResizeObserver(p.reflow)
 for(const el of [article,...p.blocks])p.noteResize.observe(el)
 const tabs=new MutationObserver(p.reflow)
 tabs.observe(article.querySelector('details'),{attributes:true,subtree:true,attributeFilter:['open','hidden']})
 article.addEventListener('scroll',p.reflow,true)
 document.fonts.ready.then(p.reflow)
 // Several comments can start on a single line. Trace just the hovered
 // or keyboard-focused connection without covering the narration highlight.
 const trace=target=>{
   if(!marginMode)return
   const id=target?.closest?.('[data-entry]')?.dataset.entry
   if(id===sheet.linked)return
   sheet.linked=id
   for(const node of sheet.querySelectorAll('[data-entry]'))
     node.classList.toggle('traced',node.dataset.entry===id)
 }
 sheet.addEventListener('pointerover',e=>trace(e.target))
 sheet.addEventListener('pointerleave',()=>trace(null))
 sheet.addEventListener('focusin',e=>trace(e.target))
 sheet.addEventListener('focusout',()=>trace(null))
}
function buildMargin(p){
 const lane=p.lane
 p.sheet.linked=null
 for(const mark of p.sheet.querySelectorAll('.userMark.traced'))mark.classList.remove('traced')
 for(const card of lane.querySelectorAll('.marginCard'))p.noteResize.unobserve(card)
 lane.replaceChildren()
 p.lines.replaceChildren()
 lane.style.minHeight=''
 if(!marginMode)return
 const heading=noteElement('div','marginTitle')
 lane.append(heading)
 const marks=new Map()
 for(const el of p.sheet.querySelectorAll('.userMark')){
   const id=el.dataset.entry
   if(!marks.has(id))marks.set(id,[])
   marks.get(id).push(el)
 }
 for(const entry of annotations){
   if(entry.page!==p.id||!hasComment(entry)||!marks.has(entry.id))continue
   const card=threadCard(entry,true)
   card.marks=marks.get(entry.id)
   card.hidden=true
   lane.append(card)
   p.noteResize.observe(card)
 }
 lane.append(noteElement('div','marginHint','Select a passage and choose Note to comment.'))
 p.reflow()
}
function layoutMargin(p){
 if(!marginMode||!p.sheet.offsetWidth)return
 const box=p.sheet.getBoundingClientRect()
 const active=[]
 for(const card of p.lane.querySelectorAll('.marginCard')){
   const mark=card.marks.find(el=>!el.closest('details:not([open]),[hidden]')&&el.getClientRects().length)
   card.hidden=!mark
   if(!mark)continue
   const rect=mark.getClientRects()[0]
   const x=Math.min(rect.right,mark.closest('.equation')?.getBoundingClientRect().right??Infinity)-box.left
   active.push({card,x:Math.max(x,2),y:rect.bottom-box.top-1})
 }
 const title=p.lane.querySelector('.marginTitle')
 title.textContent='Comments ('+active.length+')'
 const hint=p.lane.querySelector('.marginHint')
 hint.hidden=!!active.length
 if(!active.length)hint.textContent=p.lane.querySelector('.marginCard')?
   'Open the relevant advanced topic to see its comments.':'Select a passage and choose Note to comment.'
 active.sort((a,b)=>a.y-b.y||a.x-b.x)
 const bound=title.offsetHeight+12
 let bottom=bound
 const paths=[]
 let lastY=-Infinity,sameLine=0
 for(const {card,x,y} of active){
   sameLine=Math.abs(lastY-y)<1?(sameLine+1)%3:0
   lastY=y
   const top=Math.max(bottom,Math.round(y-24))
   card.style.top=top+'px'
   const edge=card.getBoundingClientRect().left-box.left
   bottom=top+card.offsetHeight+12
   // Run along the baseline first, bending in the empty gutter. Avoid
   // cutting through the lines of prose when the card was pushed down.
   const path=document.createElementNS(p.lines.namespaceURI,'path')
   const bend=Math.max(x,edge-25)
   const along=y+sameLine*1.5
   const target=top+24
   path.dataset.color=card.dataset.color
   path.dataset.entry=card.dataset.entry
   path.classList.toggle('traced',card.dataset.entry===p.sheet.linked)
   path.setAttribute('d','M '+x+' '+y+' L '+bend+' '+along+' C '+(edge-7)+' '+along+' '+(edge-19)+' '+target+' '+edge+' '+target)
   paths.push(path)
 }
 p.lines.replaceChildren(...paths)
 p.lane.style.minHeight=bottom+'px'
}

// The notebook is a normal aside. Its open/closed state is transient, but the
// preferred placement and independent comment size survive a browser restart.
const notesHead=notebook.querySelector('.dialog-head')
notesHead.insertAdjacentHTML('afterbegin',icon('grip',16))
const notesTools=noteElement('div','notesTools')
notesTools.innerHTML='<div class="sizeTools" role="group" aria-label="Comment text size">'+
 '<button id="notesSmaller" title="Smaller comments" aria-label="Smaller comments">A−</button>'+
 '<button id="notesSize" title="Reset comment size" aria-label="Reset comment size"></button>'+
 '<button id="notesLarger" title="Larger comments" aria-label="Larger comments">A+</button></div>'+
 '<button id="notesDock"></button>'
notesHead.after(notesTools)
function applyNoteOptions(){
 document.documentElement.style.setProperty('--note-scale',noteSize/100)
 $('notesSize').textContent=noteSize+'%'
 $('notesLarger').disabled=noteSize>=300
 $('notesSmaller').disabled=noteSize<=50
 $('notesDock').innerHTML=notesDocked?icon('full',15)+'Float':icon('rightPane',15)+'Dock'
 $('notesDock').title=notesDocked?'Float notes and drag by the title':'Dock notes to the right'
 notebook.classList.toggle('docked',notesDocked)
 document.body.classList.toggle('withDock',notesDocked&&!notebook.hidden)
}
function setNotesDocked(value){
 notesDocked=!!value
 saveNoteOption('notes-docked',notesDocked)
 applyNoteOptions()
}
function setNoteSize(value){
 noteSize=Math.min(300,Math.max(50,Math.round(Number(value))||100))
 saveNoteOption('note-size',noteSize)
 applyNoteOptions()
 placeInk()
}
$('notesSmaller').onclick=()=>setNoteSize(noteSize-10)
$('notesSize').onclick=()=>setNoteSize(100)
$('notesLarger').onclick=()=>setNoteSize(noteSize+10)
$('notesDock').onclick=()=>setNotesDocked(!notesDocked)
applyNoteOptions()
let notesDrag
notesHead.onpointerdown=e=>{
 if(notesDocked||e.button!==0||!e.isPrimary||e.target.closest('button'))return
 const rect=notebook.getBoundingClientRect()
 notesDrag={id:e.pointerId,x:e.clientX-rect.left,y:e.clientY-rect.top}
 notesHead.setPointerCapture(e.pointerId)
}
notesHead.onpointermove=e=>{
 if(notesDrag?.id!==e.pointerId||notesDocked)return
 notebook.style.setProperty('--notes-x',e.clientX-notesDrag.x+'px')
 notebook.style.setProperty('--notes-y',e.clientY-notesDrag.y+'px')
}
notesHead.onlostpointercapture=()=>{notesDrag=null}
notesHead.ondblclick=e=>{
 if(e.target.closest('button'))return
 notebook.style.removeProperty('--notes-x')
 notebook.style.removeProperty('--notes-y')
}
function renderNotebook(){
 const entries=$('entries')
 $('notesTitle').textContent='Highlights & notes'+(annotations.length?' ('+annotations.length+')':'')
 $('notesHint').textContent=annotations.length?
   (notesSaved?'Choose a passage to edit or reply.':'Saved only until this page closes.'):
   'Select a passage in the lesson or an advanced topic. Pick a color or choose Note to write about it.'
 const scroll=entries.scrollTop
 entries.replaceChildren(...[...annotations].reverse().map(entry=>threadCard(entry,false)))
 entries.scrollTop=scroll
}
function refreshNotebook(){
 for(const p of pages)p.scroll.querySelector('.myNotes').setAttribute('aria-pressed',!notebook.hidden)
 applyNoteOptions()
}
function openNotebook(){
 dismissInk()
 if(!notebook.hidden){closeNotebook();return}
 renderNotebook()
 notebook.hidden=false
 refreshNotebook()
}
function closeNotebook(){
 const focus=notebook.contains(document.activeElement)
 notebook.hidden=true
 refreshNotebook()
 if(focus){
   if(presenting)$('presentText').focus({preventScroll:true})
   else if(pane==='slide')$('onlySlide').focus({preventScroll:true})
   else current.scroll.querySelector('.myNotes').focus({preventScroll:true})
 }
}
$('closeNotes').onclick=closeNotebook

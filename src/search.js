
// Index a detached copy of each step. Finding a later proof line must
// not advance the live diagram or reset the learner's tie choice.
const searchDialog=$('searchDialog'),query=$('query'),results=$('results')
let index=null,wholeWord=false,hits=[],choice=0,resumeAfterSearch=false
const segmenter=typeof Intl.Segmenter==='function'?new Intl.Segmenter('zh',{granularity:'word'}):null
function words(text){
 if(segmenter&&/\p{Script=Han}/u.test(text)){
   return Array.from(segmenter.segment(text)).filter(s=>s.isWordLike).map(s=>({start:s.index,value:s.segment.toLowerCase()}))
 }
 return Array.from(text.matchAll(/[\p{L}\p{N}]+/gu),m=>({start:m.index,value:m[0].toLowerCase()}))
}
function searchable(node){
 const copy=node.cloneNode(true)
 for(const el of copy.querySelectorAll('[hidden],.ribbon,style,svg,.katex-mathml'))el.remove()
 for(const el of copy.querySelectorAll('p,h2,h3,li,div,button,span.tag,strong,small'))el.append(' ')
 return copy.textContent.replace(/[\u200B-\u200D]/g,'').replace(/\s+/g,' ').trim()
}
function searchIndex(){
 return pages.map(p=>{
   const title=p.slideTitle
   const records=[]
   const add=(text,n,kind,tab)=>records.push({text,n,kind,tab,tokens:words(text)})
   const first=p.steps[0].first
   add(title,first,'Slide')
   const template=document.createElement('template')
   template.innerHTML=slides[p.id]
   const root=template.content,draw=mountSlide(root,p.id,()=>{})
   p.steps.forEach(({first},i)=>{
     draw(i)
     for(const block of root.querySelectorAll('p,li,h3,button,.tag,.bar')){
       if(!block.closest('[hidden]'))add(searchable(block),first,'Slide')
     }
     add(searchable(root.querySelector('section')),first,'Slide')
   })
   add(p.name+' · '+p.title,first,'Lesson')
   for(const step of p.steps)add(step.label,step.first,'Step')
   cues.forEach((cue,n)=>{
     if(cue.id!==p.id)return
     add(searchable(nodes[n]),n,'Notes')
     add(cue.say,n,'Narration')
     add(cue.zh,n,'中文')
   })
   const prose=p.scroll.getRootNode()
   p.tabs.forEach((t,j)=>{
     add(t.label+' · '+searchable(prose.getElementById('panel'+j)),first,'Advanced',j)
     for(const line of t.linesZh)add(line,first,'Advanced',j)
   })
   return {p,title,records}
 })
}
function findSlide({p,title,records},input,terms){
 if(input.startsWith('#')){
   if(!/^#\d+$/.test(input))return
   const n=Number(input.slice(1))
   if(n!==p.i+1)return
 }else if(input){
   if(!terms.length)return
   for(const record of records){
     const matches=terms.map(({value})=>record.tokens.find(t=>wholeWord?t.value===value:t.value.startsWith(value)))
     if(matches.every(Boolean))return {p,title,...record,at:matches[0].start,length:terms[0].value.length}
   }
   return
 }
 return {p,title,n:p.steps[0].first,text:p.name,kind:'Slide'}
}
function chooseHit(i,scroll=false){
 if(!hits.length)return
 choice=(i+hits.length)%hits.length
 for(const [j,btn] of [...results.children].entries()){
   btn.classList.toggle('chosen',j===choice)
   if(j===choice)btn.setAttribute('aria-current','true')
   else btn.removeAttribute('aria-current')
 }
 const btn=results.children[choice]
 query.setAttribute('aria-activedescendant',btn.id)
 if(scroll)btn.scrollIntoView({block:'nearest'})
}
function drawHits(){
 const input=query.value.trim(),terms=words(input)
 hits=index.map(item=>findSlide(item,input,terms)).filter(Boolean)
 choice=0
 results.replaceChildren()
 query.removeAttribute('aria-activedescendant')
 $('matchCount').textContent=hits.length+(hits.length===1?' slide':' slides')
 if(!hits.length){
   const empty=document.createElement('p')
   empty.className='noMatches'
   empty.textContent=input.startsWith('#')?'That slide is outside this lesson. Try #1–5.':'No matching slides. Try another word or use Prefix.'
   results.append(empty)
 }
 hits.forEach(({p,title,text,kind,at,length},i)=>{
   const btn=document.createElement('button')
   btn.id='hit-'+i
   btn.dataset.page=p.id
   const badge=document.createElement('b')
   badge.textContent='#'+(p.i+1)
   const copy=document.createElement('span'), heading=document.createElement('strong')
   heading.textContent=title
   copy.append(heading)
   if(length){
     const excerpt=document.createElement('small'),mark=document.createElement('mark')
     const a=Math.max(0,at-24),b=Math.min(text.length,at+length+44)
     mark.textContent=text.slice(at,at+length)
     excerpt.append(kind+' · '+(a?'…':'')+text.slice(a,at),mark,text.slice(at+length,b)+(b<text.length?'…':''))
     copy.append(excerpt)
   }
   const pos=document.createElement('small')
   pos.textContent=pad(p.i+1)+' / '+pad(pages.length)
   btn.append(badge,copy,pos)
   btn.onclick=()=>goHit(i)
   btn.onfocus=()=>chooseHit(i)
   results.append(btn)
 })
 results.scrollTop=0
 chooseHit(0)
}
function goHit(i){
 const hit=hits[i]
 if(!hit)return
 const {p,n,tab}=hit
 const showTab=tab!==undefined&&(presenting?textFloating:pane!=='slide')
 const resume=resumeAfterSearch&&!showTab
 resumeAfterSearch=false
 closePicker(searchDialog,presenting?'presentSearch':'openSearch')
 jump(n,resume)
 if(showTab){
   const root=p.scroll.getRootNode()
   root.querySelector('details').open=true
   root.getElementById('tab'+tab).click()
 }
}
function openSearch(){
 if(searchDialog.open||dialog.open)return
 resumeAfterSearch=playing
 if(playing)pause()
 index??=searchIndex()
 query.value=''
 drawHits()
 searchDialog.showModal()
 query.focus()
}
function cancelSearch(){
 closePicker(searchDialog,presenting?'presentSearch':'openSearch')
 if(resumeAfterSearch)play()
 resumeAfterSearch=false
}
function matchMode(exact){
 wholeWord=exact
 savePreferences()
 $('prefix').setAttribute('aria-pressed',!exact)
 $('whole').setAttribute('aria-pressed',exact)
 drawHits()
 query.focus()
}
$('prefix').onclick=()=>matchMode(false)
$('whole').onclick=()=>matchMode(true)
$('openSearch').onclick=$('presentSearch').onclick=openSearch
$('searchClose').onclick=cancelSearch
query.oninput=drawHits
searchDialog.oncancel=e=>{e.preventDefault();cancelSearch()}
searchDialog.onclick=e=>{
 if(e.target!==searchDialog)return
 const b=searchDialog.getBoundingClientRect()
 if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)cancelSearch()
}
searchDialog.onkeydown=e=>{
 if(e.isComposing)return
 e.stopPropagation()
 if(e.key==='Escape'){e.preventDefault();cancelSearch()}
 else if(e.key==='ArrowDown'||e.key==='ArrowUp'){
   e.preventDefault()
   query.focus()
   chooseHit(choice+(e.key==='ArrowDown'?1:-1),true)
 }else if(e.key==='Enter'&&e.target===query){
   e.preventDefault()
   goHit(choice)
 }
}

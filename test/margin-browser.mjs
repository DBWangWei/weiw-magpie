import {chromium,webkit} from 'playwright'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
const url=pathToFileURL(process.argv[2]||join(import.meta.dirname,'..','index.html')).href
const engines={chromium,webkit}
const driver=engines[process.argv[3]||'chromium']
const browser=await driver.launch()
try{
 const page=await browser.newPage({serviceWorkers:'block',viewport:{width:1440,height:900},reducedMotion:'reduce'})
 page.setDefaultTimeout(4000)
 await page.route(/^https?:/,route=>route.abort())
 const errors=[]
 page.on('pageerror',err=>errors.push(err.message))
 const at=s=>page.locator(s),click=s=>at(s).click(),key=k=>page.keyboard.press(k)
 const settle=()=>page.evaluate(async()=>{
   await document.fonts.ready
   for(let i=0;i<4;i++)await new Promise(requestAnimationFrame)
 })
 await page.goto(url)
 await settle()
 const storage=await page.evaluate(()=>{
   // Use only fields supported in the previous reader. The existing
   // annotation-test.mjs covers freehand text selection and all four colors.
   const items=[]
   function mark(word,block,note){
     const id='legacy'+items.length
     const from=current.blocks[block].textContent.indexOf(word)
     if(from<0)throw new Error('No passage for '+word)
     items.push({id,page:current.id,quote:word,note,color:inkColors[items.length%4],
       parts:[{block,from,to:from+word.length}]})
   }
   mark('a street',1,'One note')
   mark('two bus stops',1,'Two')
   mark('West would',1,'Lots of text. '.repeat(120))
   mark('East would',1,'Four')
   mark('marginal gain',2,'')
   const advanced=current.blocks.findIndex(el=>el.textContent.includes('higher priority'))
   mark('higher priority',advanced,'From an advanced topic')
   if(saveLocal(notesKey,items))return true
   annotations.push(...items)
   renderMarks(current)
   refreshNotes()
   return false
 })
 if(storage){await page.reload();await settle()}
 const first=at('#p01 .userMark').first()
 assert((await first.getAttribute('title')).indexOf('One note')===-1,'full width leaked the note on hover')
 assert.equal(await at('.activePage .marginCard').count(),0)
 assert.equal(await first.evaluate(el=>getComputedStyle(el).backgroundColor),'rgba(0, 0, 0, 0)')
 await first.click()
 assert.equal(await at('#noteBody').inputValue(),'One note')
 await click('#inkReply')
 await at('#noteBody').fill('A reply <b>kept plain</b>')
 await click('#inkDone')
 await click('#p01 .marginToggle')
 if(storage)await page.reload()
 const layout=async expected=>{
   await settle()
   const audit=await page.evaluate(()=>{
     const cards=Array.from(current.lane.querySelectorAll('.marginCard:not([hidden])'))
     const sheet=current.sheet.getBoundingClientRect()
     const paths=current.lines.querySelectorAll('path')
     const problems=[]
     for(const el of cards){
       const path=Array.from(paths).find(item=>item.dataset.entry===el.dataset.entry)
       if(!path){problems.push('missing path');continue}
       const mark=el.marks.find(m=>m.getClientRects().length)
       const target=mark.getClientRects()[0]
       const start=path.getPointAtLength(0)
       const end=path.getPointAtLength(path.getTotalLength())
       const card=el.getBoundingClientRect()
       if(Math.abs(sheet.left+start.x-target.right)>3||Math.abs(sheet.top+start.y-target.bottom)>3)problems.push('detached from mark')
       if(Math.abs(sheet.left+end.x-card.left)>3||sheet.top+end.y<card.top||sheet.top+end.y>card.bottom)problems.push('detached from card')
       if(getComputedStyle(path).strokeDasharray==='none')problems.push('solid line')
       if(card.right>sheet.right+2)problems.push('outside right edge')
       if(card.bottom>sheet.bottom+2)problems.push('outside bottom edge')
       if(cards.some(second=>second!==el&&second.getBoundingClientRect().bottom>card.top&&second.getBoundingClientRect().top<card.bottom))problems.push('collision')
     }
     const long=cards.find(el=>el.dataset.entry==='legacy2')
     if(!long||long.scrollHeight<=long.clientHeight||getComputedStyle(long).overflowY!=='auto')problems.push('long comment did not scroll')
     if(current.scroll.scrollWidth>current.scroll.clientWidth+2)problems.push('horizontal overflow')
     return {cards:cards.length,paths:paths.length,problems}
   })
   assert.deepEqual(audit,{cards:expected,paths:expected,problems:[]})
 }
 await layout(4)
 const card=at('#p01 .marginCard[data-entry="legacy0"]')
 assert((await card.textContent()).includes('A reply <b>kept plain</b>'))
 assert.equal(await card.locator('b').count(),0)
 await card.click()
 await click('#inkEditor .chooseComment:nth-child(2)')
 assert.equal(await at('#noteBody').inputValue(),'A reply <b>kept plain</b>')
 await at('#noteBody').fill('Changed reply')
 await click('#inkDone')
 await layout(4)
 assert((await card.textContent()).includes('Changed reply'))
 await click('#p01 .deep')
 await layout(5)
 await click('#p01 #tab1')
 await layout(4)
 await click('#p01 .return')
 await key(']')
 await layout(4)
 await key('b')
 await settle()
 assert.equal(await at('.activePage .marginCard').count(),0)
 assert(await page.evaluate(()=>current.scroll.querySelector('article').offsetWidth>1200))
 await key('b')
 await key('\\')
 await key('h')
 assert(await at('#notebook').isVisible())
 assert.equal(await at('dialog[open]').count(),0)
 await layout(4)
 assert(await page.evaluate(()=>{
   const right=$('reader').getBoundingClientRect().right
   const panel=$('notebook').getBoundingClientRect().left
   const divider=$('divider').getBoundingClientRect()
   const stage=current.el.querySelector('.stage').getBoundingClientRect()
   return Math.abs(right-panel)<2&&Math.abs(divider.left+divider.width/2-stage.right)<3
 }))
 await click('#nextPage')
 assert.equal(await at('.activePage').getAttribute('id'),'p02')
 assert(await at('#notebook').isVisible())
 await key('Home')
 const font=()=>at('#entries .commentText').first().evaluate(el=>parseFloat(getComputedStyle(el).fontSize))
 const before=await font()
 await click('#notesLarger')
 assert(await font()>before)
 await click('#notesDock')
 const head=at('#notebook .dialog-head')
 const h=await head.boundingBox()
 await page.mouse.move(h.x+32,h.y+20)
 await page.mouse.down()
 await page.mouse.move(200,160,{steps:5})
 await page.mouse.up()
 assert((await head.boundingBox()).x<210,'floating notebook did not move')
 await key('Escape')
 assert(await at('#notebook').isHidden())
 if(storage){
   await page.reload()
   await settle()
   await key('h')
   assert.equal(await at('#notesSize').textContent(),'110%')
   assert.equal(await at('#notesDock').textContent(),'Dock')
   await key('h')
 }
 for(const [width,height] of [[390,844],[801,820],[1280,850],[1500,900]]){
   await page.setViewportSize({width,height})
   for(const size of [50,100,300]){
     await page.evaluate(size=>{textSize=size;applySize();setNoteSize(size)},size)
     await layout(4)
   }
 }
 assert.deepEqual(errors,[])
 console.log(driver.name(),'old notes, linked margin, editing replies, collisions, internal scrolling, full width, advanced tabs, dock, drag, zoom and',storage?'reload passed':'session only')
}finally{await browser.close()}

import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {chromium,webkit} from 'playwright'
import {companion} from '../library/server.mjs'
const engines={chromium,webkit}
const reader=process.argv[2]||join(import.meta.dirname,'..','index.html')
const file=pathToFileURL(reader).href
async function run(engine,hosted){
 const server=hosted?companion({reader,filename:':memory:'}):null
 if(server)await new Promise(r=>server.listen(0,'127.0.0.1',r))
 const url=server?'http://127.0.0.1:'+server.address().port+'/':file
 const browser=await engines[engine].launch()
 const page=await browser.newPage({viewport:{width:1400,height:860},reducedMotion:'reduce',serviceWorkers:'block'})
 page.setDefaultTimeout(4000)
 const errors=[]
 page.on('pageerror',err=>{errors.push(err.message);console.error(err)})
 page.on('console',msg=>{if(msg.type()==='error')console.error(msg.text().slice(0,95))})
 await page.route(/^https?:/,route=>{
   if(hosted&&route.request().url().startsWith(url))return route.continue()
   errors.push(route.request().url())
   return route.abort()
 })
 const q=s=>page.locator(s),click=s=>q(s).first().click()
 const action=(k,id)=>click('#fcPanel [data-do="'+k+'"]'+(id?'[data-id="'+id+'"]':''))
 const stats=()=>page.evaluate(()=>ReaderPlugins.run('flashcards.getStatistics'))
 const open=async()=>{await page.keyboard.press('Shift+K');await q('#fcAnswer').waitFor()}
 const close=async()=>{await page.keyboard.press('Escape');await q('#fcPanel').waitFor({state:'hidden'})}
 try{
   await page.goto(url)
   await page.waitForFunction(()=>document.querySelector('#fcOpen')?.title)
   assert.equal((await stats()).newCards,10)
   await open()
   assert.match(await q('.fcFoot').textContent(),hosted?/SQLite/:/Browser/)
   await page.keyboard.press('Space')
   await q('.fcSolution').waitFor()
   await page.keyboard.press('3')
   await q('#fcAnswer').waitFor()
   assert.equal((await stats()).independent,1)
   await action('hint')
   await q('#fcAnswer').fill('A guess')
   await q('#fcConfidence').selectOption('high')
   await action('reveal')
   await action('grade','easy')
   await q('#fcAnswer').waitFor()
   assert.equal((await stats()).assisted,1)
   await close();await page.reload()
   assert.equal((await stats()).attempts,2)
   await page.evaluate(()=>ReaderPlugins.setSetting('flashcards.profile','Other'))
   assert.equal((await stats()).attempts,0)
   await page.evaluate(()=>ReaderPlugins.setSetting('flashcards.profile','Me'))
   await selectText(page,q('.activePage .prose [data-cue="1"]'),'marginal gain')
   if(hosted)await click('#inkTool [aria-label="Create flashcard (K)"]')
   else await page.keyboard.press('k')
   await q('#fcEditor').waitFor()
   assert.equal((await q('[name=answer]').inputValue()).trim(),'marginal gain')
   await q('[name=prompt]').fill('Term for change? <b>test</b>')
   await q('[name=goal]').selectOption('greedy.goal.state')
   await click('#fcEditor .fcMain')
   await q('#fcRows details[open]').waitFor()
   assert.equal(await q('#fcRows details[open] summary b').count(),0)
   await click('#fcRows details[open] [data-do=source]')
   await q('#fcPanel').waitFor({state:'hidden'})
   assert.equal(await page.evaluate(()=>idx),1)
   await open()
   await action('tab','library')
   await action('workshop')
   await q('#fcCompare').waitFor()
   assert.equal(await q('#fcCompare [name=a]').inputValue(),'greedy.concept.gain')
   await q('[name=relation]').selectOption('same')
   await q('[name=reason]').fill('Same operation on set functions')
   await click('#fcCompare .fcMain')
   await q('#fcLog .fcLog').waitFor({state:'attached'})
   await action('log')
   await action('undo')
   await page.waitForFunction(()=>document.querySelectorAll('#fcLog .fcLog').length===2)
   await action('paths')
   assert.equal(await q('.fcRoute').count(),2)
   await action('addEdge')
   await q('#fcEdge [name=from]').selectOption('greedy.goal.state')
   await q('#fcEdge [name=kind]').selectOption('helpful')
   await q('#fcEdge [name=evidence]').fill('Terminology may help.')
   await click('#fcEdge .fcMain')
   await q('#fcEdge').waitFor({state:'hidden'})
   await action('tab','library')
   const download=page.waitForEvent('download')
   await action('export')
   const json=readFileSync(await (await download).path())
   const state=JSON.parse(json)
   assert.equal(state.events.length,2)
   assert.equal(state.decisions.length,2)
   assert.equal(state.cards.length,30)
   assert.equal(state.edgeLog.length,1)
   assert.equal(state.events[1].confidence,'high')
   assert.equal(state.cards.find(c=>c.kind==='Personal').cue,1)
   await q('#fcFile').setInputFiles({name:'backup.json',mimeType:'application/json',buffer:json})
   await action('confirm')
   await q('#fcPanel').getByText(/duplicate records/i).waitFor()
   assert.equal((await stats()).attempts,2)
   await action('tab','cards')
   await q('#fcFilter').fill('边际增益')
   assert.ok(await q('#fcRows details:visible').count()>=2)
   await page.setViewportSize({width:360,height:790})
   for(const id of ['review','connections','library','cards']){
     await action('tab',id)
     assert.equal(await page.evaluate(()=>['#fcPanel','#fcContent','header'].every(sel=>{const el=document.querySelector(sel);return el.scrollWidth<=el.clientWidth+1})),true,'overflow '+id)
   }
   if(server){
     const other=await browser.newPage()
     await other.goto(url)
     assert.equal(await other.evaluate(async()=>(await ReaderPlugins.run('flashcards.getStatistics')).attempts),2)
     await other.close()
   }
   assert.deepEqual(errors,[])
   console.log('PASS',engine,hosted?'SQLite':'portable','review / capture / source / imports / decisions / links / profile / mobile')
 }catch(error){
   console.error(engine,hosted,await q('#fcNotice').textContent({timeout:250}).catch(()=>''),await q('#fcContent').innerText({timeout:250}).then(s=>s.slice(0,180)).catch(()=>''))
   throw error
 }finally{await browser.close();server?.close()}
}
for(const engine of Object.keys(engines))for(const hosted of [false,true])await run(engine,hosted)

async function selectText(page,block,phrase){
  await page.evaluate(()=>document.fonts.ready)
  await block.scrollIntoViewIfNeeded()
  const [a,b]=await block.evaluate((el,text)=>{
    const start=el.textContent.indexOf(text)
    if(start<0)throw Error('No text to select for '+text)
    function point(offset,end){
      const walker=document.createTreeWalker(el,NodeFilter.SHOW_TEXT)
      while(walker.nextNode()){
        const node=walker.currentNode
        if(offset>=node.length){offset-=node.length;continue}
        const r=document.createRange()
        r.setStart(node,offset)
        r.setEnd(node,offset+1)
        const rect=r.getBoundingClientRect()
        if(!rect.width||!rect.height)throw Error('Hidden character in '+text)
        return [rect.left+rect.width*(end ? .86 : .14),rect.top+rect.height/2]
      }
      throw Error('Character outside passage')
    }
    return [point(start,false),point(start+text.length-1,true)]
  },phrase)
  await page.mouse.move(...a)
  await page.mouse.down()
  try{await page.mouse.move(...b,{steps:8})}
  finally{await page.mouse.up()}
  await page.locator('#inkTool').waitFor()
  // WebKit can show the toolbar for an intermediate mousemove before the
  // reader's animation frame has captured the final pointerup selection.
  await page.waitForFunction(text=>inkSelection?.entry.quote===text,phrase)
}

import assert from 'node:assert/strict'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {chromium,webkit} from 'playwright'

const url=pathToFileURL(process.argv[2]||join(import.meta.dirname,'..','index.html')).href
const engines={chromium,webkit}

// Use DOM ranges only for character geometry. The browser makes the selection
// with a real drag, including across the inline emphasis in the second passage.
async function selectText(page,block,phrase){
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
}

async function run(engine){
  const browser=await engine.launch()
  const page=await browser.newPage({viewport:{width:1440,height:850},reducedMotion:'reduce',serviceWorkers:'block'})
  page.setDefaultTimeout(5000)
  const errors=[]
  page.on('pageerror',e=>errors.push(e.message))
  page.on('dialog',d=>d.accept())
  await page.route(/^https?:/,route=>{errors.push(route.request().url());return route.abort()})
  await page.addInitScript(()=>{
    window.playCount=0
    document.addEventListener('play',()=>window.playCount++,true)
  })
  const at=s=>page.locator(s)
  const click=s=>at(s).click()
  const tool=at('#inkTool'),colors=tool.locator('button[data-color]'),note=at('#noteBody')
  const closed=()=>tool.waitFor({state:'hidden'})
  const prose=at('.activePage .prose')
  const first=prose.locator('[data-cue="0"]'),second=prose.locator('[data-cue="1"]')
  const marks=first.locator('.userMark')
  const verifyQuiet=async()=>{
    assert.equal(await page.evaluate(()=>window.playCount),0,'editing or selecting started speech playback')
    assert.equal(await page.evaluate(()=>playing),false)
    assert.equal(await at('.activePage').getAttribute('id'),'p01')
    assert.equal(await at('body').getAttribute('data-pane'),'both')
    assert.equal(await at('body.presenting,dialog[open]').count(),0,'typing shortcuts changed views')
  }
  const reload=async()=>{
    await verifyQuiet()
    await page.reload()
    await first.waitFor()
    await page.evaluate(()=>document.fonts.ready)
  }
  const snapshot=()=>marks.evaluateAll(nodes=>nodes.map(n=>[n.textContent,n.dataset.color]))
  try{
    await page.goto(url)
    await page.evaluate(()=>document.fonts.ready)
    const storage=await page.evaluate(()=>{
      try{localStorage.setItem('annotation-test','1');localStorage.removeItem('annotation-test');return true}
      catch{return false}
    })
    const phrases=['a street','two bus stops','West would','East would']
    const expected=[]
    for(const [i,phrase] of phrases.entries()){
      await selectText(page,first,phrase)
      assert.equal(await colors.count(),4)
      const button=colors.nth(i)
      const color=await button.getAttribute('data-color')
      assert(color)
      await button.click()
      await closed()
      expected.push([phrase,color])
      assert.deepEqual(await snapshot(),expected)
    }
    assert.equal(new Set(expected.map(row=>row[1])).size,4)
    await verifyQuiet()
    console.log(engine.name(),'four independently highlighted selections without playback')

    const message='v m / n z [ ] = + - 0 <em>notes</em>'
    await marks.first().click()
    await note.waitFor()
    await note.click()
    await page.keyboard.type(message)
    await page.keyboard.press('ArrowLeft')
    assert.equal(await note.inputValue(),message)
    await verifyQuiet()
    // Reload with the editor still open. A save that requires Done must fail.
    if(storage){
      await reload()
      assert.deepEqual(await snapshot(),expected)
    }else{
      await click('#inkDone')
      await closed()
    }
    await marks.first().click()
    assert.equal(await note.inputValue(),message)
    await note.fill('改写笔记 · changed')
    await click('#inkDone')
    await closed()
    if(storage)await reload()
    await marks.first().click()
    assert.equal(await note.inputValue(),'改写笔记 · changed')
    await click('#inkDelete')
    await closed()
    if(storage)await reload()
    assert.deepEqual(await snapshot(),expected.slice(1))
    console.log(engine.name(),'keyboard isolation, edit and delete,',storage?'autosave across reloads':'session only (storage unavailable)')

    const phrase='The marginal gain of a stop'
    await selectText(page,second,phrase)
    await click('#inkNote')
    await note.fill('Across bold text')
    await click('#inkDone')
    await closed()
    if(storage)await reload()
    const chunks=second.locator('.userMark')
    assert.equal((await chunks.allTextContents()).join(''),phrase)
    assert.equal(await second.locator('strong').textContent(),'marginal gain')
    await chunks.first().click()
    assert.equal(await note.inputValue(),'Across bold text')
    await click('#inkDelete')
    await closed()
    assert.equal(await chunks.count(),0)
    assert.deepEqual(await snapshot(),expected.slice(1))
    await verifyQuiet()
    assert.deepEqual(errors,[])
    console.log(engine.name(),'direct annotation across inline formatting, grouped removal, offline')
  }catch(error){
    console.error(engine.name(),await snapshot().catch(()=>null),errors)
    throw error
  }finally{await browser.close()}
}
const runs=await Promise.allSettled((process.argv[3]?[engines[process.argv[3]]]:Object.values(engines)).map(run))
for(const result of runs)if(result.status==='rejected'){
  console.error(result.reason)
  process.exitCode=1
}

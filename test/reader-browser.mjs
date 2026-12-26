import assert from 'node:assert/strict'
import {chromium, webkit} from 'playwright'

for(const engine of [chromium,webkit]){
  const browser=await engine.launch()
  try{
    const page=await browser.newPage({viewport:{width:1480,height:900},reducedMotion:'reduce'})
    const errors=[]
    page.setDefaultTimeout(4500)
    page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
    await page.route(/^https?:/,route=>{errors.push(route.request().url());return route.abort()})
    // Deterministic utterance boundaries, independent of the build machine's voices.
    await page.addInitScript(()=>{
      window.SpeechSynthesisUtterance=class {constructor(text){this.text=text}}
      Object.defineProperty(window,'speechSynthesis',{value:{
        getVoices:()=>[{name:'Samantha',lang:'en-US'},{name:'Karen',lang:'en-AU'},{name:'Tingting',lang:'zh-CN'}],
        speak(u){window.spoken=u;u.onstart()},
        cancel(){window.spoken=null}
      }})
    })
    await page.goto(new URL('../index.html',import.meta.url).href)
    await page.waitForFunction(()=>document.querySelector('#fcOpen span')?.textContent)
    await page.evaluate(()=>document.fonts.ready)
    const press=k=>page.keyboard.press(k)
    const check=async()=>page.evaluate(()=>({
      language:spoken.lang,
      matched:spoken.text===current.caption.textContent && spoken.text===captionFor(current),
      highlighted:current.slide.querySelectorAll('[data-speaking]').length>0 &&
        !!current.prose.shadowRoot.querySelector('.talking')
    }))
    const en={language:'en-AU',matched:true,highlighted:true}
    const zh={...en,language:'zh-CN'}
    assert.equal(await page.locator('.brand img').evaluate(i=>i.naturalWidth),256)
    await press('v')
    assert.deepEqual(await check(),en)
    await press('ArrowRight')
    assert.equal(await page.evaluate(()=>current.step),1)
    assert.deepEqual(await check(),en)
    await press('l')
    assert.deepEqual(await check(),zh)
    await press('v')
    assert.equal(await page.evaluate(()=>!!highlight||slideMarks.length>0),false)
    await press('l')
    // Exercise every normal and advanced cue through the actual reader.
    assert.deepEqual(await page.evaluate(()=>{
      const failed=[]
      for(let n=0;n<cues.length;n++){
        jump(n,true)
        if(!slideMarks.length||highlight!==nodes[n]||spoken.text!==cues[n].say)failed.push(n)
      }
      for(const p of pages){
        jump(p.steps[0].first)
        const root=p.prose.shadowRoot
        root.querySelector('details').open=true
        p.tabs.forEach((tab,j)=>{
          root.getElementById('tab'+j).click()
          root.getElementById('panel'+j).querySelectorAll('p').forEach((block,i)=>{
            block.click()
            if(!slideMarks.length||highlight!==block||spoken.text!==tab.lines[i])failed.push([p.id,j,i])
          })
        })
        root.querySelector('details').open=false
      }
      jump(0)
      return failed
    }),[])
    await press('z')
    await press('/')
    await page.locator('#query').fill('marginal')
    assert.ok(await page.locator('#results button').count()>0)
    await page.locator('#query').fill('#3')
    await press('Enter')
    assert.equal(await page.evaluate(()=>current.i),2)
    await press('n')
    await press('ArrowRight')
    assert.equal(await page.evaluate(()=>presenting&&textFloating&&current.i===3),true)
    await press('Escape')
    await press('Escape')
    assert.equal(await page.evaluate(()=>presenting||textFloating),false)
    await page.locator('#voice').click()
    assert.equal(await page.locator('#recorded').isVisible(),false)
    await press('Escape')
    await page.setViewportSize({width:390,height:820})
    assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1))
    assert.deepEqual(errors,[])
    console.log('PASS',engine.name(),'standalone page, speech events, all highlights, search, presentation and mobile')
  }finally{await browser.close()}
}

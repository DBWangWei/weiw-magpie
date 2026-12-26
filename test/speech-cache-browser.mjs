import {chromium,webkit} from 'playwright'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {fileURLToPath} from 'node:url'
import {companion} from '../library/server.mjs'

const reader=process.argv[2]||fileURLToPath(new URL('../index.html',import.meta.url))
for(const engine of [chromium,webkit]){
  const cacheDir=mkdtempSync(join(tmpdir(),'magpie-preview-'))
  const calls=[],errors=[]
  let configured=true
  const server=companion({reader,filename:':memory:',cacheDir,speech:{
    isConfigured:()=>configured,
    async synthesize({text,speaker,dialect}){
      calls.push({text,speaker,dialect})
      // Long enough to observe playback, highlighting and a pause partway through.
      return {pcm:Buffer.alloc(48000)}
    }
  }})
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const url='http://127.0.0.1:'+server.address().port+'/'
  const browser=await engine.launch()
  try{
    const page=await browser.newPage({viewport:{width:1280,height:900},reducedMotion:'reduce'})
    page.setDefaultTimeout(6000)
    page.on('pageerror',e=>errors.push(e.message))
    await page.route(/^https?:/,route=>{
      if(route.request().url().startsWith(url))return route.continue()
      errors.push(route.request().url())
      return route.abort()
    })
    await page.addInitScript(()=>{
      window.speechSynthesis?.cancel()
      Object.defineProperty(window,'speechSynthesis',{value:{
        getVoices:()=>[],cancel(){},speak(u){u.onstart()}
      }})
    })
    const get=id=>page.locator('#'+id), click=id=>get(id).click()
    const wait=fn=>page.waitForFunction(fn)
    const open=async()=>{
      await click('settings')
      await get('settingsQuery').fill('缓存')
      await get('cacheMeter').waitFor()
    }
    const close=()=>page.keyboard.press('Escape')
    const loaded=()=>wait(()=>document.querySelector('#cacheCoverage').textContent.includes('of 1 saved'))
    const cached=()=>wait(()=>playbackSource()==='cached'&&playing&&!!highlight)
    await page.goto(url)
    await click('langZh')
    await open()
    await loaded()
    assert.equal(await get('speechZh').inputValue(),'dongbei')
    assert.equal(await get('cacheEnabled').isChecked(),true)
    assert.match(await get('cachePolicy').textContent(),/500 MB.*300 MB/)
    if(process.env.SPEECH_SNAPSHOT){
      await get('settingsDialog').screenshot({path:'/tmp/speech-'+engine.name()+'.png'})
      await page.evaluate(()=>{const list=document.querySelector('#settingsList');list.scrollTop=list.scrollHeight})
      await get('settingsDialog').screenshot({path:'/tmp/speech-'+engine.name()+'-bottom.png'})
    }
    await click('cachePin')
    await wait(()=>document.querySelector('#cachePin:checked:not(:disabled)'))
    await click('prepareAudio')
    assert.equal(calls.length,0)
    await click('dismissAction')
    await get('prepareScope').selectOption('all')
    const total=await page.evaluate(()=>cues.length+pages.flatMap(p=>p.tabs.flatMap(t=>t.lines)).length)
    assert.ok((await get('cacheCoverage').textContent()).includes('0 of '+total+' saved'))
    await get('prepareScope').selectOption('current')
    await click('prepareAudio')
    await click('confirmAction')
    await wait(()=>document.querySelector('#cacheCoverage').textContent.includes('1 of 1 saved'))
    assert.equal(calls.length,1)
    assert.equal(calls[0].dialect,'dongbei')
    assert.equal(calls[0].speaker,'zh_female_vv_uranus_bigtts')
    assert.equal(calls[0].text,await page.evaluate(()=>cues[0].zh))
    await click('previewZh')
    await page.getByText('Sample complete.').waitFor()
    assert.equal(calls.length,2)
    configured=false
    await page.reload()
    await open()
    await loaded()
    assert.equal(await get('cachePin').isChecked(),true)
    assert.equal(await get('cacheEnabled').isChecked(),true)
    await click('previewZh')
    await page.getByText('Sample complete · played from cache.').waitFor()
    assert.equal(calls.length,2)
    await close()
    await click('play')
    await cached()
    assert.equal(await page.evaluate(()=>highlight===nodes[0]&&slideMarks.length>0),true)
    await wait(()=>pos>0.1)
    await page.keyboard.press('v')
    assert.equal(await page.evaluate(()=>!playing&&pos>0&&!highlight),true)
    await page.keyboard.press('v')
    await cached()
    await wait(()=>idx===1&&playing&&highlight===nodes[1])
    await page.keyboard.press('v')
    assert.equal(calls.length,2)
    await page.keyboard.press('Home')
    await page.keyboard.press('v')
    await cached()
    await page.keyboard.press('ArrowRight')
    await wait(()=>playing&&idx>0&&highlight===nodes[idx]&&playbackSource()!=='cached')
    await page.keyboard.press('v')
    await page.keyboard.press('Home')
    await open()
    await loaded()
    await click('cacheEnabled')
    await get('preparePanel').waitFor({state:'hidden'})
    await page.reload()
    await open()
    assert.equal(await get('cacheEnabled').isChecked(),false)
    await click('cacheEnabled')
    await wait(()=>document.querySelector('#cacheCoverage').textContent.includes('1 of 1 saved'))
    await get('speechZh').selectOption('vivi')
    await wait(()=>document.querySelector('#cacheCoverage').textContent.includes('0 of 1 saved'))
    await page.reload()
    await open()
    assert.equal(await get('speechZh').inputValue(),'vivi')
    await page.setViewportSize({width:360,height:700})
    assert.ok(await get('settingsList').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    await click('clearAll')
    await click('dismissAction')
    await click('clearCourse')
    await click('confirmAction')
    await wait(()=>document.querySelector('#cacheCourse').textContent.includes('0 clips'))
    assert.equal(calls.length,2)
    assert.deepEqual(errors,[])
    console.log('PASS',engine.name(),'default dialect, preparation, offline replay, synced highlights, pause, fallbacks, pin and clear')
  }finally{
    await browser.close()
    await new Promise(resolve=>server.close(resolve))
    rmSync(cacheDir,{recursive:true,force:true})
  }
}

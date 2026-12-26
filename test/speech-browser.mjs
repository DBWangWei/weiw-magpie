import {chromium,webkit} from 'playwright'
import assert from 'node:assert/strict'
import {once} from 'node:events'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {companion} from '../library/server.mjs'

const reader=process.argv[2]||fileURLToPath(new URL('../index.html',import.meta.url))
for(const engine of [chromium,webkit]){
  let configured=false
  const calls=[],errors=[]
  // In-process fake provider. This test cannot spend credits or forward lesson data.
  const speech={
    isConfigured:()=>configured,
    async synthesize({text,speaker,lang,dialect}){
      calls.push({text,speaker,lang,dialect})
      return {pcm:Buffer.alloc(4800)}
    }
  }
  const server=companion({reader,filename:':memory:',speech})
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const url='http://127.0.0.1:'+server.address().port+'/'
  const browser=await engine.launch()
  try{
    const page=await browser.newPage({viewport:{width:1280,height:820},reducedMotion:'reduce'})
    page.setDefaultTimeout(6000)
    page.on('pageerror',e=>errors.push(e.message))
    await page.route(/^https?:/,route=>{
      if(route.request().url().startsWith(url))return route.continue()
      errors.push(route.request().url())
      return route.abort()
    })
    const get=id=>page.locator('#'+id)
    async function open(){
      await get('settings').click()
      await get('settingsQuery').fill('豆包')
      await get('speechZh').waitFor()
    }
    await page.addInitScript(()=>{
      const revoke=URL.revokeObjectURL.bind(URL)
      window.samplesFreed=0
      URL.revokeObjectURL=url=>{window.samplesFreed++;revoke(url)}
    })
    await page.goto(pathToFileURL(reader).href)
    await open()
    assert.match(await get('speechStatus').textContent(),/companion/)
    assert.ok(await get('previewZh').isDisabled())
    await page.goto(url)
    await open()
    await page.getByText('API key missing on server').waitFor()
    assert.ok(await get('previewZh').isDisabled())
    async function command(action){
      return page.evaluate(async action=>{
        const res=await fetch('/api/speech',{method:'POST',headers:{
          'X-Reader-Library':document.querySelector('meta[name="reader-library"]').content,
          'Content-Type':'application/json'
        },body:JSON.stringify({action,lang:'zh',speaker:'test'})})
        return [res.status,res.headers.get('cache-control')]
      },action)
    }
    assert.deepEqual(await command('preview'),[503,'no-store'])
    configured=true
    assert.deepEqual(await command('export'),[400,'no-store'])
    await page.reload()
    await open()
    await page.getByText('API key configured').waitFor()
    assert.ok(await get('previewEn').isDisabled())
    assert.equal(calls.length,0)
    await get('speechZh').selectOption('dongbei')
    await get('speechEn').fill('en_test_voice')
    await get('previewZh').click()
    await page.getByText('Sample complete.').waitFor()
    assert.equal(calls[0].dialect,'dongbei')
    assert.equal(calls[0].speaker,'zh_female_vv_uranus_bigtts')
    await get('previewEn').click()
    await page.getByText('Sample complete.').waitFor()
    assert.equal(calls[1].speaker,'en_test_voice')
    assert.equal(await page.evaluate(()=>window.samplesFreed),2)
    await page.reload()
    await open()
    assert.equal(await get('speechZh').inputValue(),'dongbei')
    assert.equal(await get('speechEn').inputValue(),'en_test_voice')
    await page.setViewportSize({width:360,height:700})
    assert.ok(await get('settingsList').evaluate(el=>el.scrollWidth<=el.clientWidth+1))
    assert.equal(calls.length,2)
    assert.equal(await page.evaluate(()=>window.samplesFreed),0) // A fresh document after reload.
    // Close settings during another preview. Neither the URL nor playback may survive Esc.
    await page.evaluate(()=>{
      const original=window.Audio
      window.Audio=function(src){
        const obj=new original(src)
        obj.play=async()=>{}
        obj.pause=()=>{window.previewStopped=true}
        return obj
      }
    })
    await get('previewZh').click()
    await page.getByText('Playing the sample…').waitFor()
    await page.keyboard.press('Escape')
    assert.deepEqual(await page.evaluate(()=>[window.previewStopped,window.samplesFreed]),[true,1])
    assert.equal(await page.locator('#speechExport').count(),0)
    assert.equal(await page.evaluate(()=>playing),false)
    assert.deepEqual(errors,[])
    console.log('PASS',engine.name(),'standalone, missing key, previews, saved voice preferences and mobile fit')
  }finally{await browser.close();server.close()}
}

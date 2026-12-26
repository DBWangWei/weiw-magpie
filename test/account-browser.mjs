import assert from 'node:assert/strict'
import {randomUUID} from 'node:crypto'
import {once} from 'node:events'
import {fileURLToPath} from 'node:url'
import {chromium,webkit} from 'playwright'
import {companion} from '../library/server.mjs'
import {createSpeechAccount} from '../library/speech-account.mjs'

const reader=process.argv[2]||fileURLToPath(new URL('../index.html',import.meta.url))
delete process.env.DOUBAO_SPEECH_API_KEY
for(const engine of [chromium,webkit]){
  const keys=[randomUUID(),randomUUID()]
  const containsKey=value=>keys.some(secret=>value.includes(secret))
  const errors=[],requests=[],responses=[],actions=[]
  // Stand-ins for the native password dialog, Keychain and the metered provider.
  const edits=[{status:'cancelled'},{status:'ok',key:keys[0],remembered:false},
    {status:'ok',key:keys[1],remembered:true}]
  const removals=[{status:'cancelled'},{status:'ok'}]
  const speech=await createSpeechAccount({
    environmentKey:'',
    async native(action){
      actions.push(action)
      if(action==='edit')return edits.shift()
      if(action==='remove')return removals.shift()
      return {status:'missing'}
    },
    async request(url,init){
      requests.push(keys.indexOf(init.headers['X-Api-Key']))
      assert.equal(url,'https://openspeech.bytedance.com/api/v3/tts/unidirectional')
      assert.equal(containsKey(init.body),false)
      return new Response('{"code":0,"data":"AAE="}\n{"code":20000000}')
    }
  })
  const server=companion({reader,filename:':memory:',speech})
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const url='http://127.0.0.1:'+server.address().port+'/'
  const browser=await engine.launch()
  try{
    const page=await browser.newPage({viewport:{width:1280,height:830},reducedMotion:'reduce'})
    page.setDefaultTimeout(6000)
    page.on('pageerror',()=>errors.push('page error'))
    await page.route(/^https?:/,route=>{
      const req=route.request()
      if(!req.url().startsWith(url)){
        errors.push('external traffic')
        return route.abort()
      }
      if(containsKey(JSON.stringify([req.url(),req.headers(),req.postData()])))errors.push('key in browser request')
      return route.continue()
    })
    page.on('response',response=>{
      if(containsKey(JSON.stringify(response.headers())))errors.push('key in response header')
      if(response.url().startsWith(url+'api/')){
        responses.push(response.text().then(body=>{
          if(containsKey(body))errors.push('key in companion response')
        }).catch(()=>{if(!response.request().failure())errors.push('unreadable response')}))
      }
    })
    const get=id=>page.locator('#'+id), click=id=>get(id).click()
    const feedback=pattern=>get('accountFeedback').filter({hasText:pattern}).waitFor()
    const source=pattern=>get('accountSource').filter({hasText:pattern}).waitFor()
    async function checkPrivate(){
      assert.equal(await get('accountDialog').locator('input[type=password]').count(),0)
      const state=await page.evaluate(()=>JSON.stringify([localStorage,sessionStorage,
        document.getElementById('accountDialog').outerHTML,Array.from(document.querySelectorAll('input'),el=>el.value)]))
      assert.equal(containsKey(state),false,'A credential reached the DOM or browser storage')
    }
    await page.goto(url)
    await click('settings')
    await get('settingsQuery').fill('Keychain')
    await click('doubaoAccount')
    await get('accountDialog').waitFor()
    assert.equal(await get('accountFeedback').getAttribute('role'),'status')
    assert.ok(await get('accountTest').isDisabled())
    await click('accountEdit')
    await feedback(/cancel|取消/i)
    assert.ok(await get('accountTest').isDisabled())
    await click('accountEdit')
    await source(/session|本次/i)
    await checkPrivate()
    await click('accountEdit')
    await source(/keychain|钥匙串/i)
    await checkPrivate()
    await click('accountTest')
    await get('accountConfirm').waitFor()
    assert.equal(requests.length,0,'Testing requires a separate confirmation')
    await click('accountConfirm')
    await feedback(/success|verified|connected|passed|working|成功|通过/i)
    assert.deepEqual(requests,[1],'Only the replacement credential may be used')
    await page.keyboard.press('Escape')
    await get('accountDialog').waitFor({state:'hidden'})
    assert.ok(await get('settingsDialog').isVisible())
    await page.setViewportSize({width:360,height:640})
    await click('doubaoAccount')
    await source(/keychain|钥匙串/i)
    assert.ok(await get('accountDialog').evaluate(el=>{
      const r=el.getBoundingClientRect()
      return r.left>=0&&r.top>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1&&el.scrollWidth<=el.clientWidth+1
    }))
    await click('accountRemove')
    await feedback(/cancel|取消/i)
    await source(/keychain|钥匙串/i)
    await click('accountRemove')
    await page.locator('#accountTest:disabled').waitFor({state:'attached'})
    await checkPrivate()
    await click('accountClose')
    await get('accountDialog').waitFor({state:'hidden'})
    await page.locator('#previewZh:disabled').waitFor({state:'attached'})
    assert.equal(await get('settingsDialog').isVisible(),true)
    assert.deepEqual(actions.filter(s=>s==='edit'||s==='remove'),['edit','edit','edit','remove','remove'])
    assert.deepEqual(requests,[1])
    await Promise.all(responses)
    assert.equal(containsKey(await page.content()),false)
    assert.deepEqual(errors,[])
    console.log('PASS',engine.name(),'Doubao account, session, Keychain, connection consent, privacy, cancel and mobile removal')
  }finally{
    await browser.close()
    await new Promise(resolve=>server.close(resolve))
  }
}

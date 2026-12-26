import assert from 'node:assert/strict'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {chromium,webkit} from 'playwright'

const lesson=pathToFileURL(process.argv[2]||join(import.meta.dirname,'..','index.html')).href
const engines={chromium,webkit}

async function run(name){
  const browser=await engines[name].launch()
  let scenario='fresh visit'
  const errors=[]
  try{
    const page=await browser.newPage({
      viewport:{width:1440,height:900},reducedMotion:'no-preference',serviceWorkers:'block'
    })
    page.setDefaultTimeout(6500)
    page.on('pageerror',e=>errors.push(e.message))
    await page.route(/^https?:/,route=>{errors.push(route.request().url());return route.abort()})
    const at=selector=>page.locator(selector)
    const click=selector=>at(selector).click()
    const press=key=>page.keyboard.press(key)
    const status=()=>page.evaluate(()=>ReaderPlugins.run('progress.status'))
    const panel=at('#statsPanel'),summary=at('#statsSummary')
    const settle=()=>page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
    const passed=()=>console.log(name,scenario,'passed')
    const close=async()=>{
      await press('Escape')
      await panel.waitFor({state:'hidden'})
    }

    async function checkBar(){
      await at('#statsButton').waitFor()
      await settle()
      // A flex row can fit the viewport yet hide a button inside a clipped plugin slot.
      const issues=await page.evaluate(()=>{
        const issues=[]
        const header=document.querySelector('header')
        if(header.scrollWidth>innerWidth+1)issues.push('header overflow')
        for(const id of ['statsButton','pomodoroToggle','pomodoroDetails','settings']){
          const el=document.getElementById(id)
          const r=el.getBoundingClientRect()
          if(!r.width||!r.height||r.left<-.5||r.right>innerWidth+.5)issues.push(id+' offscreen')
          for(const x of [r.left+3,r.right-3]){
            if(!el.contains(document.elementFromPoint(x,r.top+r.height/2)))issues.push(id+' obscured')
          }
        }
        return issues
      })
      assert.deepEqual(issues,[])
    }

    async function checkPanel(){
      await panel.waitFor()
      await settle()
      const fits=await panel.evaluate(el=>{
        const r=el.getBoundingClientRect()
        return r.left>=-1&&r.right<=innerWidth+1&&r.top>=-1&&r.bottom<=innerHeight+1&&el.scrollWidth<=el.clientWidth+2
      })
      assert(fits,'progress dialog is clipped or overflows horizontally')
      assert.doesNotMatch(await panel.innerText(),/NaN|undefined|Invalid Date|Infinity/)
    }

    async function checkChart(days){
      await click('#period'+days)
      await page.waitForFunction(n=>document.querySelectorAll('#activityChart rect[data-day]').length===n,days)
      const data=await at('#activityChart rect[data-day]').evaluateAll(bars=>bars.map(el=>el.dataset.day))
      assert.equal(new Set(data).size,days,'chart should show one bar per day')
      await checkPanel()
    }

    async function showAward(){
      await click('#awardsTab')
      await at('#medal-week').waitFor()
      await at('#medal-hours').waitFor()
      assert((await panel.locator('.awardTile svg').count())>=2,'missing vector badge art')
      await click('#medal-week')
      await at('#medalCanvas').waitFor()
      await at('#medalCanvas').scrollIntoViewIfNeeded()
      await checkPanel()
      assert.match(await panel.innerText(),/\b7\s*days?\b/i)
    }

    async function checkMotion(animated){
      // Compare downsampled artwork so that timer text changing elsewhere cannot pass the animation test.
      await page.waitForFunction(()=>{
        const el=document.getElementById('medalCanvas')
        return el&&el.width&&el.height&&el.getBoundingClientRect().width>0
      })
      const result=await at('#medalCanvas').evaluate(async canvas=>{
        const sample=document.createElement('canvas')
        sample.width=sample.height=64
        const ctx=sample.getContext('2d',{willReadFrequently:true})
        function frame(){
          ctx.clearRect(0,0,64,64)
          ctx.drawImage(canvas,0,0,64,64)
          return new Uint32Array(ctx.getImageData(0,0,64,64).data.buffer)
        }
        const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
        await wait(350)
        const initial=frame()
        let changed=0
        for(let i=0;i<4;i++){
          await wait(160)
          const next=frame()
          changed=Math.max(changed,next.reduce((n,x,j)=>n+Number(x!==initial[j]),0))
        }
        return {colors:new Set(initial).size,changed}
      })
      assert(result.colors>12,'medal canvas is blank or nearly flat')
      if(animated)assert(result.changed>10,'no change between animated medal frames')
      else assert.equal(result.changed,0,'medal moves with reduced motion enabled')
    }

    await page.goto(lesson)
    await checkBar()
    await summary.waitFor()
    assert((await summary.innerText()).trim().length,'no default progress summary')
    const first=await status()
    assert.equal(first.sessions,1)
    assert.equal(first.previous,null)
    assert.equal(first.saved,true)
    await page.waitForFunction(()=>ReaderPlugins.run('progress.status').currentMs>=1000)
    passed()

    scenario='overview, 7- and 30-day plots'
    await click('#statsButton')
    await panel.waitFor()
    await click('#overviewTab')
    await checkChart(7)
    await checkChart(30)
    const text=await panel.innerText()
    for(const label of [/session|visit/i,/average|avg/i,/longest|maximum|\bmax\b/i,/previous|last/i])assert.match(text,label)
    passed()

    scenario='2D badges, animated medal and Escape'
    await showAward()
    await checkMotion(true)
    await close()
    passed()

    scenario='searchable summary preference, keyboard isolation and persistence'
    await click('#settings')
    await at('#settingsQuery').pressSequentially('progress')
    const toggle=at('input[id="pref-progress.summary"]')
    await toggle.waitFor()
    assert(await toggle.isChecked())
    assert(!(await panel.isVisible()),'G shortcut triggered while typing')
    await toggle.uncheck()
    await press('Escape')
    await at('#settingsDialog').waitFor({state:'hidden'})
    await summary.waitFor({state:'hidden'})
    await checkBar()
    const before=await status()
    await page.emulateMedia({reducedMotion:'reduce'})
    await page.reload()
    await checkBar()
    assert(!(await summary.isVisible()),'summary preference lost on reload')
    assert.equal(await page.evaluate(()=>ReaderPlugins.settings().find(s=>s.id==='progress.summary').value),false)
    passed()

    scenario='previous session and accumulated statistics'
    const after=await status()
    assert.equal(after.sessions,before.sessions+1)
    assert.equal(after.previous.start,before.startedAt)
    assert(after.previous.end>=after.previous.start)
    assert(after.previous.ms>0&&after.totalMs>=after.previous.ms)
    assert(after.startedAt>=before.startedAt)
    for(const metric of ['averageMs','longestMs','currentMs','totalMs','streak','bestStreak']){
      assert(Number.isFinite(after[metric])&&after[metric]>=0,'invalid '+metric)
    }
    assert(after.averageMs>0&&after.longestMs>=after.previous.ms)
    assert(after.bestStreak>=after.streak)
    assert(Object.keys(after.days).length>0)
    passed()

    scenario='G shortcut and reduced-motion medal'
    await press('g')
    await panel.waitFor()
    await showAward()
    await checkMotion(false)
    await close()
    passed()

    scenario='mobile access to charts and medals with summary on and off'
    for(const [width,height,enabled] of [[390,844,true],[320,568,false]]){
      await page.setViewportSize({width,height})
      await page.evaluate(value=>ReaderPlugins.setSetting('progress.summary',value),enabled)
      await checkBar()
      await click('#statsButton')
      await click('#overviewTab')
      await checkChart(30)
      await showAward()
      await close()
    }
    assert.deepEqual(errors,[])
    passed()
  }catch(e){
    console.error(name,scenario,errors)
    throw e
  }finally{await browser.close()}
}

const names=process.argv[3]?[process.argv[3]]:Object.keys(engines)
for(const name of names){
  try{await run(name)}catch(error){console.error(name,error);process.exitCode=1}
}

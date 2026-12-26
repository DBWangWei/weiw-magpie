import assert from 'node:assert/strict'
import {pathToFileURL} from 'node:url'
import {chromium, webkit} from 'playwright'
import pkg from '../package.json' with {type:'json'}

const url=process.argv[2]?pathToFileURL(process.argv[2]).href:new URL('../index.html',import.meta.url).href

// Resolve color-mix and translucent edges against the panel's actual surface.
function hasBorder(panel){
  const css=getComputedStyle(panel)
  const paint=document.createElement('canvas').getContext('2d')
  function sample(color){
    paint.fillStyle=color
    paint.fillRect(0,0,1,1)
    return paint.getImageData(0,0,1,1).data
  }
  return ['Top','Bottom','Left','Right'].every(side=>{
    const key='border'+side
    if(!parseFloat(css[key+'Width'])||['none','hidden'].includes(css[key+'Style']))return false
    const surface=sample(css.backgroundColor),edge=sample(css[key+'Color'])
    return [0,1,2].some(i=>Math.abs(edge[i]-surface[i])>=25)
  })
}

for(const engine of [chromium,webkit]){
  const browser=await engine.launch()
  try{
    const page=await browser.newPage({viewport:{width:1480,height:900},reducedMotion:'reduce'})
    page.setDefaultTimeout(4500)
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    await page.route(/^https?:/,route=>{errors.push(route.request().url());return route.abort()})
    await page.goto(url)
    await page.evaluate(()=>document.fonts.ready)
    const button=page.getByRole('button',{name:'About Magpie',exact:true})
    const about=page.locator('#aboutDialog')
    const checkFocus=()=>page.waitForFunction(()=>document.activeElement===document.getElementById('aboutButton'))
    for(const theme of ['sepia','nord']){
      await page.locator('#theme').click()
      await page.locator('#theme-'+theme).click()
      for(const [opener,id] of Object.entries({
        settings:'settingsDialog',outline:'panel',theme:'themeDialog',openSearch:'searchDialog',
        pomodoroDetails:'pomodoroPanel',statsButton:'statsPanel',fcOpen:'fcPanel',aboutButton:'aboutDialog'
      })){
        await page.locator('#'+opener).click()
        const panel=page.locator('#'+id)
        await panel.waitFor()
        assert.ok(await panel.evaluate(hasBorder),theme+' border on '+id)
        await page.keyboard.press('Escape')
        await panel.waitFor({state:'hidden'})
      }
      await checkFocus()
    }
    for(const width of [320,390,580,740,968,1141,1251,1366,1440,1481]){
      await page.setViewportSize({width,height:width===390?320:800})
      assert.ok(await page.evaluate(()=>{
        const bar=document.querySelector('header')
        const buttons=[...bar.querySelectorAll('button')].filter(b=>b.offsetWidth)
        return bar.scrollWidth<=innerWidth+1&&buttons.every(button=>{
          const r=button.getBoundingClientRect()
          return button.contains(document.elementFromPoint(r.left+r.width/2,r.top+r.height/2))
        })
      }),'Header buttons cannot overlap at '+width)
    }
    for(const width of [1440,720,510,390,320]){
      await page.setViewportSize({width,height:width===320?550:800})
      const icon=button.locator('img')
      await icon.waitFor()
      assert.ok(await icon.evaluate(img=>{
        const r=img.getBoundingClientRect()
        return img.naturalWidth>0&&r.left>=0&&r.right<=innerWidth&&img.closest('header').scrollWidth<=innerWidth+1
      }),'Magpie header at '+width)
      await button.click()
      await about.waitFor()
      assert.ok(await about.evaluate(el=>{
        const r=el.getBoundingClientRect()
        return r.left>=0&&r.top>=0&&r.right<=innerWidth+1&&r.bottom<=innerHeight+1&&el.scrollWidth<=el.clientWidth+1
      }),'About at '+width)
      const text=await about.innerText()
      const version=pkg.version.endsWith('.0') && pkg.version.split('.').length===3
        ?pkg.version.slice(0,-2):pkg.version
      assert.equal(await about.locator('.aboutContent > .aboutLabelText').textContent(),'Version '+version)
      assert.ok(text.includes('Wei Wang'))
      assert.ok(await about.locator('.about-icon').evaluate(img=>img.naturalWidth>0&&img.offsetWidth>0))
      const url='https://github.com/DBWangWei/weiw-magpie'
      const repo=about.getByRole('link',{name:url,exact:true})
      assert.ok(await repo.isVisible())
      assert.equal(await repo.innerText(),url)
      assert.equal(await repo.getAttribute('href'),url)
      assert.equal(await repo.getAttribute('target'),'_blank')
      assert.match(await repo.getAttribute('rel'),/\bnoopener\b/)
      await about.locator('#aboutClose').click()
      await about.waitFor({state:'hidden'})
      await checkFocus()
    }
    assert.deepEqual(errors,[])
    console.log('PASS',engine.name(),'About, focus return, header fit and light/dark popup borders')
  }finally{await browser.close()}
}

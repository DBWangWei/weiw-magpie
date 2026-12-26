
// These operations are available to trusted plugins. A source records one
// immutable quote, the first reveal that contains it and an optional advanced
// block, so visiting a card never has to guess from a slide number alone.
function selectionSource(){
  let entry=inkSelection?.entry
  if(!entry)for(const p of pages){
    const r=selectedRange(p.prose.shadowRoot)
    if(r&&(entry=describeSelection(p,r)))break
  }
  if(!entry)return null
  const p=byID[entry.page], block=entry.parts[0].block, el=p.blocks[block]
  const mark=Array.from(el.querySelectorAll('[data-cue]')).find(n=>{
    const r=selectedRange(p.prose.shadowRoot)
    return r?r.intersectsNode(n):[...n.querySelectorAll('.userMark')].some(m=>m.dataset.entry===entry.id)
  })
  const cue=Number(mark?.dataset.cue??el.dataset.cue??el.querySelector('[data-cue]')?.dataset.cue??p.steps[p.step].first)
  return {slide:Number(p.id.slice(1)),step:cues[cue].step+1,cue,block,quote:entry.quote}
}
function goToSource({slide,step,cue,block}){
  const p=byID['p'+pad(slide)],c=cues[cue]
  if(!p||c?.id!==p.id||step!==c.step+1){message('Source changed. Check the original quotation.');return}
  if(presenting&&!textFloating)toggleFloating()
  if(!presenting&&pane==='slide')restorePanes()
  jump(cue)
  const el=p.blocks[block]||nodes[cue],root=p.prose.shadowRoot
  const panel=el.closest('[role=tabpanel]')
  root.querySelector('details').open=!!panel
  if(panel)root.getElementById(panel.getAttribute('aria-labelledby')).click()
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
    bringIntoView(el,p)
    el.focus({preventScroll:true})
    if(!matchMedia('(prefers-reduced-motion: reduce)').matches)
      el.animate([{backgroundColor:'var(--pale)',outline:'2px solid var(--teal)'},{backgroundColor:'transparent',outline:'2px solid transparent'}],{duration:2400})
  }))
}
function selectionAction(label,title,fn,signal){
  const el=document.createElement('button')
  el.textContent=label;el.title=title;el.setAttribute('aria-label',title)
  el.onpointerdown=e=>e.preventDefault()
  el.onclick=()=>fn(selectionSource())
  $('inkNote').after(el)
  signal.addEventListener('abort',()=>el.remove(),{once:true})
}

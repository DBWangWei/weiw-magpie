// Escape anything sourced from a user or a course package before composing HTML.
export const esc=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;")
export function button(label,action,id='',style=''){
  return `<button type="button" data-do="${action}" data-id="${esc(id)}" class="${style}">${esc(label)}</button>`
}
export const options=(items,selected)=>items.map(([key,label])=>
  `<option value="${esc(key)}"${key===selected?' selected':''}>${esc(label)}</option>`).join('')
export const names=items=>items.map(i=>[i.id,i.name??i.title])
export const unique=type=>type+'.'+crypto.randomUUID()
export function delay(ms){
  const days=ms/86400000
  if(ms<1)return 'Due now'
  if(days>=1)return +(days.toFixed(1))+' d'
  return ms>=3600000?+(ms/3600000).toFixed(1)+' h':Math.ceil(ms/60000)+' min'
}
export const stamp=at=>new Date(at).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})
export const deckIcon=`<svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round"><path d="M5 6V4h14v2M8 1h8"/><rect x="2.5" y="8" width="19" height="13" rx="2"/><path d="M12 11v7m-3.5-3.5h7"/></svg>`
export function filterRow(items,scope){
  return `<select id="fcScope" aria-label="Review scope">${options([['*','All courses'],['@','Current slide'],...names(items)],scope)}</select>`
}
export function source(card,state){
  const c=state.courses.find(x=>x.id===card.courseId)
  return esc(c.title)+' · '+(c.id==='greedy'?'Slide ':'Lesson ')+card.slide
}
export function sourceLink(card){
  return card.courseId==='greedy'?button('Go to passage ↗','source',card.id,'fcLink'):''
}

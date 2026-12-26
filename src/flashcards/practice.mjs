import {button,esc,filterRow,delay,source,stamp,sourceLink,options} from './view.mjs'
import {forecast} from './retention.mjs'
import {memory,queue} from './schedule.mjs'
import {groups,prerequisites} from './graph.mjs'

// A prompt, its confidence and its assistance state belong to a single attempt.
// The only write is a rating after the solution has been revealed.
export function study(state,learner,prefs){
  const events=state.events.filter(e=>e.learner===learner)
  const histories=new Map()
  for(const event of events){
    if(!histories.has(event.cardId))histories.set(event.cardId,[])
    histories.get(event.cardId).push(event)
  }
  const history=id=>histories.get(id)||[]
  const states=new Map(state.cards.map(c=>[c.id,memory(history(c.id),prefs.retention)]))
  const stats=id=>states.get(id)
  const demonstrated=new Set(state.cards.filter(c=>stats(c.id).independent).map(c=>c.goalId))
  const visible=(card,scope)=>scope==='*'||(scope==='@'?card.courseId==='greedy'&&card.slide===prefs.slide:card.courseId===scope)
  // Interleave new material across courses, starting with the least recently
  // practiced. The scheduler still orders all overdue work before new items.
  const buckets=new Map(state.courses.map(c=>[c.id,[]]))
  const recent=new Map()
  for(const c of state.cards){
    buckets.get(c.courseId).push(c)
    recent.set(c.courseId,Math.max(recent.get(c.courseId)||0,stats(c.id).lastAt))
  }
  const ordered=[...buckets.keys()].sort((a,b)=>(recent.get(a)||0)-(recent.get(b)||0))
  const mixed=[]
  for(let i=0;mixed.length<state.cards.length;i++)
    for(const id of ordered)if(buckets.get(id)[i])mixed.push(buckets.get(id)[i])
  const due=scope=>queue(mixed,events,{...prefs,
    courseId:scope==='*'?null:scope==='@'?'greedy':scope,slide:scope==='@'?prefs.slide:null})
  const summary=()=>{
    const upcoming=due('*')
    const fresh=upcoming.filter(c=>!stats(c.id).reviews).length
    return {learner,ready:upcoming.length,due:upcoming.length-fresh,newCards:fresh,attempts:events.length,
      independent:[...states.values()].reduce((n,s)=>n+s.independent,0),goalsAttemptedUnaided:demonstrated.size,
      assisted:events.filter(e=>e.assisted).length}
  }
  return {state,learner,prefs,events,history,stats,demonstrated,visible,due,summary}
}

export function attempt(card){
  return {card,answer:'',assisted:false,shown:false,confidence:'unsure'}
}
export function reviewHTML(data,ui){
  const {state,prefs,history,stats,due,visible}=data
  const now=Date.now(),list=due(ui.scope),card=ui.turn?.card
  const label=ui.manual?'Extra practice':list.length+' ready'
  const head=`<div class="fcRow">${filterRow(state.courses,ui.scope)}<span>${label} · ${ui.count} reviewed</span></div>`
  if(!card){
    const nearest=state.cards.filter(c=>!c.archived&&visible(c,ui.scope)).map(c=>stats(c.id).dueAt).filter(t=>t>now).sort((a,b)=>a-b)[0]
    return head+`<div class="fcBlank"><b>✓</b><h3>${ui.count?'Review complete':'Nothing due here'}</h3>
      <p>${nearest?'Next scheduled review '+esc(stamp(nearest))+'. ':''}New cards and related prompts return with the daily allowance.</p>
      ${button('Browse all cards','browseAll','','fcMain')}</div>`
  }
  const t=ui.turn,prior=stats(card.id)
  const top=`<div class="fcPaper"><div class="fcRow fcKicker"><span>${esc(card.kind)}</span><span>${prior.reviews?'Reviewed '+prior.reviews+'×':'First review'}</span></div>
    <h3>${esc(card.prompt)}</h3>`
  if(!t.shown)return head+top+`<label for="fcAnswer">Recall it first, aloud or in writing</label>
    <textarea id="fcAnswer" rows="3" placeholder="Your answer stays on this screen">${esc(t.answer)}</textarea>
    ${t.assisted?'<p class="fcHint">Hint · '+esc(card.hint)+'</p>':''}
    <div class="fcRow"><select id="fcConfidence" aria-label="Confidence before checking">${options([['unsure','Confidence…'],['low','Low confidence'],['medium','Somewhat sure'],['high','Very sure']],t.confidence)}</select>
    <div>${!t.assisted&&card.hint?button('Hint','hint'):''}${button('Show answer','reveal','','fcMain')}</div></div></div>
    <p class="fcTip">Space reveals the answer. Using a hint schedules an earlier, unaided retry.</p>`
  const grade=(rating,n)=>{
    const next=memory([...history(card.id),{id:'preview',at:now,rating,assisted:t.assisted}],prefs.retention)
    return `<button data-do="grade" data-id="${rating}"><strong>${n}　${rating[0].toUpperCase()+rating.slice(1)}</strong><span>${delay(next.dueAt-now)}</span></button>`
  }
  const rubric=state.goals.find(g=>g.id===card.goalId).rubric
  return head+top+`${t.answer?'<div class="fcYour">Your answer · '+esc(t.answer)+'</div>':''}
    <div class="fcSolution"><strong>Worked answer</strong><p>${esc(card.answer)}</p><small>${esc(rubric)}</small></div>
    <div class="fcRow"><small>${source(card,state)}</small>${sourceLink(card)}</div>
    <p>${t.assisted?'Hint used · This attempt counts as assisted practice.':'How well did you recall it? Rate your own answer.'}</p>
    <div class="fcRatings">${['again','hard','good','easy'].map((r,i)=>grade(r,i+1)).join('')}</div></div>`
}
export function cardsHTML(data,ui){
  const {state,stats,visible}=data, map=groups(state.concepts,state.decisions)
  const labels=new Map()
  for(const c of state.concepts){
    const root=map.get(c.id)
    labels.set(root,[labels.get(root)||'',c.name,...c.aliases].join(' '))
  }
  const goals=new Map(state.goals.map(g=>[g.id,g]))
  const list=state.cards.filter(c=>visible(c,ui.scope)&&!!c.archived===ui.archived)
  const rows=list.map(c=>{
    const m=stats(c.id),g=goals.get(c.goalId)
    const words=[labels.get(map.get(g.conceptId)),g.name,c.prompt,c.quote,c.answer,c.kind].join(' ').toLowerCase()
    return `<details data-words="${esc(words)}"><summary><span>${esc(c.prompt)}</span><small>${!m.reviews?'New':delay(m.dueAt-Date.now())}</small></summary>
       <div class="fcDetail"><small>${source(c,state)} · ${esc(c.kind)}</small><p>${esc(c.answer)}</p>
       <blockquote>${esc(c.quote)}</blockquote><p>${esc(g.name)} · ${m.reviews} reviews · ${m.independent} unaided successes</p>${forecast(m,data.prefs.retention)}
       <div class="fcActions">${!c.archived?button('Practice','practice',c.id,'fcMain'):''}${sourceLink(c)}${button('Learning path','path',c.goalId)}${button('Make variant','variant',c.id)}${button(c.archived?'Restore':'Archive','archive',c.id)}</div></div></details>`
  }).join('')
  return `<div class="fcRow">${filterRow(state.courses,ui.scope)}${button('＋ New card','create','','fcMain')}</div>
    <div class="fcRow"><input type="search" id="fcFilter" placeholder="Find a question, concept or alias" aria-label="Search cards">
    ${button(ui.archived?'Active cards':'Archived','archives')}</div>
    <div id="fcRows">${rows}</div><p id="fcEmpty"${list.length?' hidden':''}>No cards match this view.</p>`
}

export function diagnostic(data,card){
  const routes=prerequisites(card.goalId,data.state.edges,data.demonstrated)
  if(!routes.length||routes.some(r=>!r.missing.length))return null
  for(const route of routes.sort((a,b)=>a.missing.length-b.missing.length)){
    const probe=data.state.cards.find(c=>!c.archived&&route.missing.includes(c.goalId))
    if(probe)return probe
  }
  return null
}

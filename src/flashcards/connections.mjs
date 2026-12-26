import {esc,button,options,names,stamp} from './view.mjs'
import {candidates,groups,prerequisites,ancestors,suggestedEdges} from './graph.mjs'

const meanings=[['same','Same concept'],['related','Related'],['different','Different meanings'],
  ['narrower','A is a special case of B'],['broader','B is a special case of A']]
function matches({state:s},ui){
  const hits=candidates(s.concepts,s.decisions)
  const selected=ui.pair||hits[0]||{a:s.concepts[0].id,b:s.concepts[1]?.id}
  const lead=hits.find(h=>h.a===selected.a&&h.b===selected.b)
  const title=id=>s.concepts.find(c=>c.id===id)?.name
  const roots=groups(s.concepts,s.decisions)
  function side(key){
    const topic=s.concepts.find(c=>c.id===selected[key])
    if(!topic)return ''
    const siblings=s.concepts.filter(c=>c!==topic&&roots.get(c.id)===roots.get(topic.id))
    const otherGoals=new Set(s.goals.filter(g=>g.conceptId===topic.id).map(g=>g.id))
    const courseIds=new Set(s.cards.filter(c=>otherGoals.has(c.goalId)).map(c=>c.courseId))
    const courses=s.courses.filter(c=>courseIds.has(c.id)).map(c=>c.title)
    return `<div><label>${key.toUpperCase()} · ${esc(topic.domain)}<select name="${key}" aria-label="Concept ${key.toUpperCase()}">${options(names(s.concepts),topic.id)}</select></label>
      <p>${esc(topic.definition)}</p><small>${esc(topic.aliases.join(' · '))}</small>
      <small>${esc(courses.join(' / '))} · ${otherGoals.size} objectives</small>
      ${siblings.length?'<p>Grouped with '+esc(siblings.map(c=>c.name).join(', '))+'</p>':''}</div>`
  }
  const latest=new Map(s.decisions.map(d=>[d.a+'|'+d.b,d]))
  const log=s.decisions.slice().reverse().map(d=>`<div class="fcLog">
    <b>${esc(title(d.a))} ↔ ${esc(title(d.b))}</b>
    <p>${esc(meanings.find(([k])=>k===d.relation)?.[1]||'Undone')} · ${esc(d.reason)}</p>
    <div class="fcRow"><small>${esc(d.actor)} · ${stamp(d.at)}</small>
    ${d.relation!=='undo'&&latest.get(d.a+'|'+d.b)===d?button('Undo','undo',d.id):''}</div></div>`).join('')
  return `<div class="fcRow"><label for="fcLeads">${hits.length} possible matches</label>
    ${button('Decision history ('+s.decisions.length+')','log')}</div>
    <select id="fcLeads">${options([['','Choose a pair or compare manually'],...hits.map(h=>[h.a+'|'+h.b,title(h.a)+' ↔ '+title(h.b)])],lead?lead.a+'|'+lead.b:'')}</select>
    <form id="fcCompare"><div class="fcCompare">${side('a')}${side('b')}</div>
    ${lead?`<div class="fcHint"><b>Why compare?</b> ${esc(lead.reasons.join(' · '))}
      ${lead.warnings.length?'<p>Check · '+esc(lead.warnings.join(' '))+'</p>':''}</div>`:''}
    <label>Relationship<select name="relation" required>${options([['','Undecided'],...meanings],'')}</select></label>
    <label>Evidence<input name="reason" required maxlength="500" placeholder="What matches or differs? Check definitions, scope and units."></label>
    <div class="fcRow"><small>Identity shares search terms. Each card keeps its own history.</small>
    ${button('Later','later')}<button class="fcMain">Save decision</button></div></form>
    <details id="fcLog" ${ui.log?'open':''}><summary>Decision history</summary>${log||'<p>No decisions yet.</p>'}</details>`
}
function paths({state:s,demonstrated},ui){
  const goal=s.goals.find(g=>g.id===ui.goal)||s.goals[0]
  const index=new Map(s.goals.map(g=>[g.id,g.name]))
  const routes=prerequisites(goal.id,s.edges,demonstrated)
  const upstream=ancestors(goal.id,s.edges)
  const suggestions=suggestedEdges(s.goals,s.edges,s.concepts).filter(x=>x.to===goal.id)
  function node(id){
    const card=s.cards.find(c=>c.goalId===id&&!c.archived)
    return `<div class="fcRow"><b>${esc(index.get(id))}</b>${card?button('Practice','practice',card.id,'fcLink'):''}</div>`
  }
  function edge(e){
    const id=e.to===goal.id?e.from:e.to
    return `<div class="fcEdge">${node(id)}<p>${esc(e.evidence)}</p>
    <div class="fcRow"><small>${demonstrated.has(id)?'✓ Unaided success':'No unaided success yet'}</small><div>${button('Explore','path',id)}${button('Remove','unlink',e.id)}</div></div></div>`
  }
  const paths=routes.map(r=>`<div class="fcRoute"><div class="fcRow fcKicker"><b>${esc(r.route)} · all ${r.required.length}</b>
    <span>${r.missing.length?r.missing.length+' to check':'✓ Ready'}</span></div>
    ${s.edges.filter(e=>e.kind==='requires'&&e.route===r.route&&e.to===goal.id).map(edge).join('')}</div>`).join('<div class="fcOr">OR</div>')
  const other=s.edges.filter(e=>(e.to===goal.id&&e.kind==='helpful')||(e.kind==='related'&&[e.to,e.from].includes(goal.id)))
  const downstream=s.edges.filter(e=>e.from===goal.id&&e.kind==='requires')
  return `<label>Target objective<select id="fcGoal">${options(names(s.goals),goal.id)}</select></label>
    <p>${esc(goal.rubric)}</p><div class="fcActions">${button('＋ Add a relationship','addEdge','','fcMain')}${s.cards.some(c=>c.goalId===goal.id&&!c.archived)?button('Try target','practice',s.cards.find(c=>c.goalId===goal.id&&!c.archived).id):''}</div>
    ${ui.addEdge?`<form id="fcEdge" class="fcDetail"><label>Starting objective<select name="from">${options(names(s.goals.filter(g=>g.id!==goal.id)),ui.from)}</select></label>
    <label>Relation to target<select name="kind">${options([['requires','Prerequisite for this route'],['helpful','Helpful before'],['related','Related to']],'requires')}</select></label>
    <label>Route name<input name="route" required maxlength="100" value="${esc(routes[0]?.route||'main')}"></label>
    <small>Reuse a name to require both skills. A new name creates an alternative.</small>
    <label>Justification<input name="evidence" maxlength="500" required placeholder="Where does the solution use this skill?" value="${esc(ui.evidence)}"></label>
    <button class="fcMain">Save link</button></form>`:''}
    ${routes.length?'<p>One complete route is enough. Each check marks an unaided success, and you can try the target anytime.</p>'+paths:'<p>No requirements recorded. You can attempt this objective directly.</p>'}
    ${other.length?'<h4>Helpful or related</h4>'+other.map(edge).join(''):''}
    ${downstream.length?'<h4>Used by</h4>'+downstream.map(edge).join(''):''}
    ${upstream.length?'<details><summary>Upstream across all routes ('+upstream.length+')</summary>'+upstream.map(id=>button(index.get(id),'path',id,'fcLink')).join('')+'</details>':''}
    ${suggestions.length?'<h4>Potential dependencies · verify first</h4>'+suggestions.map(x=>button(x.evidence,'suggest',x.from,'fcLink')).join(''):''}`
}
export function connectionsHTML(data,ui){
  return `<div class="fcSwitch">${button('Concept matches','match','',''+(!ui.paths?'chosen':''))}${button('Learning paths','paths','',ui.paths?'chosen':'')}</div>`+
    (ui.paths?paths(data,ui):matches(data,ui))
}

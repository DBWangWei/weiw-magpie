import {button,esc,options,names,stamp} from './view.mjs'
import {groups} from './graph.mjs'

export function editorHTML({state:s},ui){
  const draft=ui.draft
  return `<form id="fcEditor">
    <div class="fcRow"><h3>${draft.id?'New variant':'New flashcard'}</h3><small>${esc(s.courses.find(c=>c.id===draft.courseId)?.title)} · ${draft.slide}</small></div>
    ${draft.quote?'<blockquote>'+esc(draft.quote)+'</blockquote>':''}
    <label>Question<textarea name="prompt" maxlength="4000" required rows="2" placeholder="Ask for one specific performance">${esc(draft.prompt)}</textarea></label>
    <label>Worked answer<textarea name="answer" maxlength="4000" required rows="3">${esc(draft.answer??draft.quote)}</textarea></label>
    <label>Hint · optional<input name="hint" maxlength="1000" value="${esc(draft.hint)}"></label>
    <label>Learning objective<select name="goal">${options([['','Create an objective…'],...names(s.goals)],draft.goalId||'')}</select></label>
    <div id="fcNewGoal" ${draft.goalId?'hidden':''}>
      <label>Objective<input name="objective" placeholder="e.g. Compute a gain with unequal weights" maxlength="240"></label>
      <label>Concept<select name="concept">${options([['','Define a concept…'],...names(s.concepts)],'')}</select></label>
      <div id="fcNewConcept">
      <label>Name<input name="name" maxlength="180"></label>
      <label>Definition<textarea name="definition" rows="2" maxlength="4000"></textarea></label>
      <label>Alternate names · comma-separated<input name="aliases" maxlength="500"></label>
      <label>Domain<input name="domain" maxlength="200" value="${esc(s.courses.find(c=>c.id===draft.courseId)?.title)}"></label>
      </div>
    </div>
    <div class="fcRow"><small>Each new card starts with its own review history.</small><button class="fcMain">Save card</button></div>
    </form>`
}
export function libraryHTML(data,ui){
  const {state:s,events,prefs}=data
  const summary=data.summary(),concepts=groups(s.concepts,s.decisions)
  const grouped=new Set(concepts.values()).size
  const stat=(label,value)=>`<div><b>${value}</b><small>${label}</small></div>`
  const reviewed=events.slice().sort((a,b)=>b.at-a.at)
  const active=s.cards.filter(c=>!c.archived)
  const courseRows=s.courses.map(c=>{
    const cards=active.filter(k=>k.courseId===c.id)
    return `<div class="fcRow fcCourse"><div><strong>${esc(c.title)}</strong><small>Revision ${esc(c.revision)} · ${cards.length} cards</small></div>${button('Browse','course',c.id)}</div>`
  }).join('')
  const history=reviewed.slice(0,50).map(e=>`<div class="fcLog"><small>${stamp(e.at)} · ${esc(e.rating)}${e.assisted?' · With hint':''} · Confidence ${esc(e.confidence)}</small>
    ${esc(s.cards.find(c=>c.id===e.cardId).prompt)}</div>`).join('')
  return `<div class="fcRow"><h3>${esc(data.learner)}’s practice</h3>${button('Preferences','settings')}</div>
    <div class="fcStats">${stat('Due now',summary.due)}${stat('Available new',summary.newCards)}${stat('Attempts',summary.attempts)}${stat('Unaided recalls',summary.independent)}</div>
    <p>Adaptive v1 · ${prefs.retention}% target recall · up to ${prefs.dailyLimit} new cards per day. Hints and missed answers prompt a ten-minute retry.</p>
    <details><summary>Recent attempts · ${summary.assisted} with hints overall</summary>${history||'<p>Your first rating will appear here.</p>'}</details>
    <h4>Courses · ${grouped} concepts · ${s.goals.length} objectives</h4>
    ${courseRows}
    ${s.courses.some(c=>c.id==='retrieval')?'':`<div class="fcHint"><b>Try a second course</b><p>Five questions on search results. Compare “incremental value” with “marginal gain” in Connections.</p>${button('Add search workshop','workshop','','fcMain')}</div>`}
    <h4>${esc(ui.store)}</h4>
    <p>${ui.store.startsWith('SQLite')?'One local database for every imported course. This window uses the companion.':'Run npm start in the Magpie folder for shared SQLite storage. Move this copy by exporting it here and importing it there.'}</p>
    <div class="fcActions">${button('Export backup','export')}${button('Import library or course','import')}</div>
    <input id="fcFile" type="file" accept=".json,application/json" hidden>
    <small>Backups include all local study profiles and decisions. Imports combine records by ID and reject conflicting content. Profiles separate practice on a trusted device.</small>
    ${ui.pending?`<div class="fcHint"><b>Review import</b><p>${esc(ui.pending.note)}</p>${button('Confirm import','confirm','','fcMain')}${button('Cancel','cancel')}</div>`:''}
    ${s.edgeLog.length?'<details><summary>Relationship history</summary>'+[...s.edgeLog].reverse().map(d=>'<p>'+esc([d.actor,stamp(d.at),d.action,d.edge.from+' → '+d.edge.to,d.edge.evidence].join(' · '))+'</p>').join('')+'</details>':''}`
}

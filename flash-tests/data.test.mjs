import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {course} from '../src/flashcards/course.mjs'
import {study,diagnostic,cardsHTML} from '../src/flashcards/practice.mjs'
import {merge,packageOf,transition} from '../src/flashcards/model.mjs'
import {candidates} from '../src/flashcards/graph.mjs'

const example=JSON.parse(readFileSync(new URL('../library/search-workshop.json',import.meta.url),'utf8'))
const initial=merge(packageOf(course),example)
const prefs={slide:1,retention:90,dailyLimit:10}
const now=Date.now()
const first=initial.cards[0]
function answer(assisted){
  return transition(initial,{type:'review',event:{id:'r.1',at:now,learner:'Ada',cardId:first.id,
    assisted,confidence:'high',rating:'good',scheduler:'adaptive-1'}})
}
test('the global queue distributes new prompts across both courses and localizes diagnoses',()=>{
  const data=study(initial,'Ada',prefs)
  assert.deepEqual(data.due('*').slice(0,4).map(c=>c.courseId),['greedy','retrieval','greedy','retrieval'])
  assert.ok(data.due('@').every(c=>c.courseId==='greedy'&&c.slide===1))
  assert.equal(diagnostic(data,first).goalId,'greedy.goal.list')
  assert.equal(study(answer(false),'Ada',prefs).due('*')[0].courseId,'retrieval')
})
test('a hint cannot confer a demonstrated goal or a long-interval recall estimate',()=>{
  const data=study(answer(true),'Ada',prefs)
  assert.equal(data.demonstrated.size,0)
  assert.match(cardsHTML(data,{scope:'*',archived:false}),/Retry · /)
  assert.doesNotMatch(cardsHTML(data,{scope:'*',archived:false}),/Estimated recall now/)
  const known=study(answer(false),'Ada',prefs)
  assert.match(cardsHTML(known,{scope:'*',archived:false}),/Estimated recall now/)
  assert.equal(known.demonstrated.size,1)
  assert.equal(study(answer(false),'Bo',prefs).demonstrated.size,0)
})
test('shared terminology groups search results while objective evidence stays separate',()=>{
  const {a,b}=candidates(initial.concepts)[0]
  assert.equal(a,'greedy.concept.gain')
  assert.equal(b,'retrieval.concept.increment')
  const s=transition(answer(false),{type:'decide',decision:{id:'d',a,b,at:now,actor:'Ada',relation:'same',reason:'Same assumptions and definition'}})
  const data=study(s,'Ada',prefs)
  assert.equal(data.events.length,1)
  assert.ok(data.due('retrieval').every(c=>data.history(c.id).length===0))
  const html=cardsHTML(data,{scope:'retrieval',archived:false})
  assert.match(html,/边际收益/)
})

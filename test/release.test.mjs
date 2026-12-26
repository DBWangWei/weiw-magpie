import assert from 'node:assert/strict'
import {test} from 'node:test'
import {readFileSync} from 'node:fs'
import {openLibrary} from '../library/database.mjs'
import {validate, transition} from '../src/flashcards/model.mjs'

test('the published page contains only embedded resources and the demo scripts',()=>{
  const html=readFileSync(new URL('../index.html',import.meta.url),'utf8')
  const data=JSON.parse(html.match(/<script id="data" type="application\/json">([^<]+)<\/script>/)[1])
  assert.equal(data.hasRecordings,false)
  assert.deepEqual(data.pages.map(p=>p.id),['p01','p02','p03','p04','p05'])
  assert.equal(data.cues.length,42)
  assert.equal(data.pages.flatMap(p=>p.tabs.flatMap(t=>t.lines)).length,20)
  for(const c of data.cues)assert.ok(c.say && /\p{Script=Han}/u.test(c.zh) && c.target)
  for(const clock of [data.times,data.timesZh]){
    assert.equal(clock.length,data.cues.length+1)
    assert.equal(clock[0],0)
    assert.ok(clock.every((t,i)=>!i||t>clock[i-1]))
  }
  assert.ok(html.includes('href="data:image/png;base64,'))
  assert.ok(!/<(?:script|img|link)\b[^>]*(?:src|href)="(?!data:)/.test(html))
  assert.ok(!/@@\w+@@|data:audio\/mpeg;base64,[A-Za-z0-9+/]{100}/.test(html))
  assert.ok(html.includes('SIL OPEN FONT LICENSE') && html.includes('Khan Academy'))
})

test('restoring a backup to a seeded database keeps archived cards and honors explicit local choices',t=>{
  const db=openLibrary(':memory:')
  t.after(db.close)
  const seed=db.read(), id=seed.cards[0].id
  const backup=transition(seed,{type:'archive',id,value:true})
  const apply=command=>db.apply(db.read().version,command)
  apply({type:'import',data:backup})
  assert.equal(db.read().cards[0].archived,true)
  apply({type:'archive',id,value:false})
  apply({type:'import',data:backup})
  assert.equal(db.read().cards[0].archived,false)
})

test('a clock correction leaves past reviews readable and new timestamps checked',t=>{
  const db=openLibrary(':memory:')
  t.after(db.close)
  const initial=db.read()
  const event={id:'review-1',cardId:initial.cards[0].id,learner:'Tester',at:Date.now(),
    rating:'good',assisted:false,confidence:'high',scheduler:'adaptive-1'}
  const saved=db.apply(initial.version,{type:'review',event})
  t.mock.method(Date,'now',()=>event.at-600000)
  assert.equal(validate(saved).events.length,1)
  assert.doesNotThrow(()=>db.apply(saved.version,{type:'archive',id:event.cardId,value:true}))
  assert.throws(()=>transition(saved,{type:'review',event:{...event,id:'review-2'}}),/future/)
})

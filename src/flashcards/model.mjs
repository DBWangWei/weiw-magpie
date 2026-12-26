// One validation and merge policy for the portable reader and the SQLite companion.
// Stable IDs, never question strings, identify records. An import can add data,
// but cannot reinterpret an existing answer, change a prompt, or erase an attempt.
import {validateGraph, validateDecisions} from './graph.mjs'

export const tables=['courses','concepts','goals','cards','edges','decisions','events','edgeLog']
export function empty(){
  return {schema:1,version:0,...Object.fromEntries(tables.map(k=>[k,[]]))}
}
export function packageOf({id,title,revision,concepts,goals,cards,edges=[]}){
  return {...empty(),courses:[{id,title,revision}],concepts,goals,cards,edges}
}
function check(condition,why){if(!condition)throw Error(why)}
function text(value,key,max=4000){
  check(typeof value==='string'&&value.trim().length&&value.length<=max&&!value.includes('\0'),'Invalid or missing '+key)
}
function int(n,min=0){check(Number.isSafeInteger(n)&&n>=min,'Invalid number or timestamp')}
function ids(rows){
  const result=new Set()
  for(const row of rows){
    text(row?.id,'ID',180)
    check(/^[\w.:-]+$/.test(row.id)&&!result.has(row.id),'Invalid or duplicate ID '+row.id)
    result.add(row.id)
  }
  return result
}
export function validate(s){
  check(s?.schema===1,'Expected a version 1 learning library')
  int(s.version)
  const refs={}
  for(const k of tables){
    check(Array.isArray(s[k]),'Missing '+k)
    refs[k]=ids(s[k])
  }
  for(const c of s.courses){text(c.title,'course',160);text(c.revision,'revision',80)}
  for(const c of s.concepts){
    text(c.name,'concept',180);text(c.definition,'definition');text(c.domain,'domain',200)
    check(Array.isArray(c.aliases)&&c.aliases.length<100,'Invalid aliases')
    c.aliases.forEach(a=>text(a,'alias',250))
  }
  for(const g of s.goals){
    text(g.name,'objective',240);text(g.rubric,'rubric')
    check(refs.concepts.has(g.conceptId),'Unknown concept for '+g.id)
  }
  for(const c of s.cards){
    check(refs.courses.has(c.courseId)&&refs.goals.has(c.goalId),'Unknown course or goal for '+c.id)
    for(const k of ['prompt','answer','kind'])text(c[k],k)
    for(const k of ['quote','hint','familyId'])check(typeof c[k]==='string'&&c[k].length<=8000,'Invalid '+k)
    int(c.slide,1);int(c.step,1);int(c.cue)
    if(c.block!==undefined)int(c.block)
    if(c.archived!==undefined)check(typeof c.archived==='boolean','Invalid archive flag')
  }
  for(const e of s.edges){
    text(e.route,'route',160);text(e.evidence,'evidence')
    check(['requires','helpful','related'].includes(e.kind),'Unknown relationship')
    check(refs.goals.has(e.from)&&refs.goals.has(e.to)&&e.from!==e.to,'Invalid goal pair')
  }
  const pairs=new Set()
  for(const e of s.edges){
    const key=JSON.stringify([e.from,e.to,e.kind,e.route])
    check(!pairs.has(key),'This link already exists')
    pairs.add(key)
  }
  validateGraph(s.goals,s.edges)
  for(const d of s.decisions){
    text(d.reason,'reason');int(d.at,1);text(d.actor,'reviewer',100)
    check(refs.concepts.has(d.a)&&refs.concepts.has(d.b)&&d.a<d.b,'Invalid concept pair')
    check(['same','different','related','narrower','broader','undo'].includes(d.relation),'Invalid decision')
  }
  validateDecisions(s.concepts,s.decisions)
  for(const e of s.events){
    check(refs.cards.has(e.cardId),'Unknown card')
    int(e.at,1)
    text(e.learner,'learner',100)
    check(['again','hard','good','easy'].includes(e.rating)&&typeof e.assisted==='boolean','Invalid review')
    check(['low','medium','high','unsure'].includes(e.confidence)&&e.scheduler==='adaptive-1','Unknown confidence or scheduler')
  }
  for(const d of s.edgeLog){
    check(refs.goals.has(d.edge?.from)&&refs.goals.has(d.edge?.to),'Unknown link history endpoints')
    text(d.actor,'reviewer',100);int(d.at,1);text(d.edge?.id,'link ID',180)
    check(['add','remove'].includes(d.action),'Invalid link change')
  }
  return s
}
function sameRow(a,b){
  if(a===b)return true
  if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false
  return Object.keys(a).length===Object.keys(b).length&&Object.keys(a).every(k=>Object.hasOwn(b,k)&&sameRow(a[k],b[k]))
}
// Imported history must be compatible with our decisions. Diverging edits need
// explicit adjudication. Never apply an old backup as a destructive overwrite.
export function merge(s,input){
  const other=validate(input)
  const out={...s}
  for(const k of tables){
    const seen=new Map(s[k].map(r=>[r.id,r]))
    out[k]=s[k].slice()
    for(const r of other[k]){
      const old=seen.get(r.id)
      if(old){
        if(k==='cards' && sameRow({...old,archived:false},{...r,archived:false})){
          // The untouched seed has no archive preference. A local choice,
          // including explicit reactivation, takes priority over a backup.
          if(!Object.hasOwn(old,'archived') && Object.hasOwn(r,'archived'))
            out[k][out[k].indexOf(old)]=r
          continue
        }
        check(sameRow(old,r),'Conflicting '+k+' record '+r.id+'. Give changed material a new ID.')
      }else{
        if(k==='decisions'&&s.decisions.some(d=>d.a===r.a&&d.b===r.b&&!other.decisions.some(v=>v.id===d.id)))
          throw Error('Conflicting concept decisions. Resolve the pair before importing.')
        if(k==='edges'&&s.edgeLog.some(d=>d.action==='remove'&&d.edge.id===r.id))continue
        out[k].push(r)
      }
    }
  }
  // Tombstones prevent a removed link returning from a stale backup.
  const known=new Map(out.edges.map(e=>[e.id,e]))
  const removed=new Set()
  for(const change of out.edgeLog){
    const e=change.edge
    if(known.has(e.id))check(sameRow(e,known.get(e.id)),'Conflicting link history for '+e.id)
    known.set(e.id,e)
    if(change.action==='remove')removed.add(e.id)
  }
  out.edges=out.edges.filter(e=>!removed.has(e.id))
  return validate(out)
}

export function transition(state,cmd){
  const add=(table,item)=>({...state,[table]:[...state[table],item]})
  let next
  switch(cmd.type){
    case 'import': next=merge(state,cmd.data);break
    case 'create':{
      next=add('cards',cmd.card)
      if(cmd.concept)next.concepts=[...state.concepts,cmd.concept]
      if(cmd.goal)next.goals=[...state.goals,cmd.goal]
      break
    }
    case 'review':{
      const prior=state.events.find(r=>r.id===cmd.event.id)
      if(prior&&sameRow(prior,cmd.event))return state
      // A corrected clock must not lock a learner out of existing history.
      int(cmd.event.at,1)
      check(cmd.event.at<=Date.now()+300000,'Review time is in the future. Check the device clock.')
      next=add('events',cmd.event);break
    }
    case 'archive':{
      check(typeof cmd.value==='boolean','Invalid archive flag')
      check(state.cards.some(c=>c.id===cmd.id),'Unknown card')
      next={...state,cards:state.cards.map(c=>c.id===cmd.id?{...c,archived:cmd.value}:c)};break
    }
    case 'decide':next=add('decisions',cmd.decision);break
    case 'link':
    case 'unlink':{
      const remove=cmd.type==='unlink'
      const edge=remove?state.edges.find(e=>e.id===cmd.id):cmd.edge
      check(edge,'Unknown link')
      check(remove||!state.edgeLog.some(d=>d.edge.id===edge.id),'Link ID already used')
      next=add('edgeLog',{id:cmd.changeId,actor:cmd.actor,at:cmd.at,action:remove?'remove':'add',edge})
      next.edges=remove?state.edges.filter(e=>e!==edge):[...state.edges,edge]
      break
    }
    default:throw Error('Unknown library operation')
  }
  return validate({...next,version:state.version+1})
}

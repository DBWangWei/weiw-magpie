import test from 'node:test'
import assert from 'node:assert/strict'
import {
  candidates, groups, validateDecisions, validateGraph, prerequisites, ancestors, suggestedEdges
} from '../src/flashcards/graph.mjs'

const concept=(id,name,definition='',aliases=[],domain='Mathematics')=>({id,name,definition,aliases,domain})
const decision=(a,b,relation='same')=>({a,b,relation})
const goalIds=(...ids)=>ids.map(id=>({id}))
const edge=(from,to,route='standard',kind='requires')=>({from,to,route,kind})
const terms=[
  concept('b','边际增益','集合函数在增加一个元素后的变化。'),
  concept('a','Marginal gain','Score increase from including a candidate.',['边际增益','gain']),
  concept('v','ＧＡＩＮ','Output divided by input voltage.',[],'Engineering'),
  concept('c','边际增量','集合函数在增加另一个元素后的变化。'),
]

test('bilingual aliases and Han substrings suggest review, even across scripts',()=>{
  const before=structuredClone(terms)
  const hits=candidates(terms)
  assert.ok(hits.find(x=>x.a==='a'&&x.b==='b').reasons.join().includes('边际增益'))
  assert.ok(hits.some(x=>x.a==='b'&&x.b==='c'))
  assert.match(hits.find(x=>x.a==='a'&&x.b==='v').warnings.join(),/domain/i)
  assert.ok(hits.every((x,i)=>x.a<x.b&&x.score>0&&x.score<=1&&(!i||hits[i-1].score>=x.score)))
  assert.deepEqual(hits,candidates([...terms].reverse()))
  assert.deepEqual(terms,before)
  assert.equal(groups(terms).get('b'),'b')
})

test('related names, equivalent notation, changed assumptions and counterexamples',()=>{
  const find=(a,b)=>candidates([a,b])[0]
  const f=concept('f','Gain','Net change f(S ∪ {x}) − f(S).')
  const g=concept('g','增量','集合函数的变化为 f(S∪{x}) - f(S)。')
  assert.match(find(f,g).reasons.join(),/formula|expression/i)
  const compare=(x,y)=>find(concept('x','A',x),concept('y','B',y))
  assert.match(compare('g(T ∪ {y}) - g(T)','f(S ∪ {x}) − f(S)').warnings.join(),/mapping/i)
  assert.equal(compare('g(T ∪ {y}) - g(V)','f(S ∪ {x}) − f(S)'),undefined)
  assert.match(compare('f(A) ≥ f(B)','f(A) > f(B)').warnings.join(),/inequal|operator/i)
  assert.match(compare('Achieve 90% of the best gain','Inspect 90% of candidates').warnings.join(),/gain.*candidate|candidate.*gain/i)
  assert.match(compare('The weight of home 1 is 1.5','The weight of home 1 is 1').warnings.join(),/numer|number/i)
  assert.match(compare('The sequence is monotone','The sequence is not monotone').warnings.join(),/negat/i)
  assert.deepEqual(candidates([concept('x','Gain'),concept('y','Number of birds')]),[])
})

test('only exact approvals merge, undo rebuilds every affected component and suppressions are reversible',()=>{
  const concepts=['d','c','b','a'].map(id=>concept(id,'gain'))
  const history=[decision('c','b'),decision('a','b'),decision('c','d','related')]
  assert.equal(groups(concepts,history).get('c'),'a')
  assert.equal(groups(concepts,history).get('d'),'d')
  assert.ok(!candidates(concepts,history).some(x=>x.a==='a'&&x.b==='c'||x.a==='c'&&x.b==='d'))
  const undone=[...history,decision('b','c','undo')]
  assert.equal(groups(concepts,undone).get('c'),'c')
  assert.ok(candidates(concepts,undone).some(x=>x.a==='b'&&x.b==='c'))
  assert.equal(groups(concepts,[...undone,decision('c','a')]).get('c'),'a')
  assert.equal(groups(concepts,history).get('c'),'a')
})

test('refuse an identity that contradicts an existing distinction across groups',()=>{
  const concepts=['a','b','c'].map(id=>concept(id,'gain'))
  const previous=[decision('b','a'),decision('a','c','different')]
  assert.throws(()=>validateDecisions(concepts,[...previous,decision('c','b')]))
  assert.equal(validateDecisions(concepts,[...previous,decision('a','c','undo'),decision('b','c')]),true)
  assert.throws(()=>validateDecisions(concepts,[decision('z','a')]))
  assert.throws(()=>validateDecisions(concepts,[decision('a','a')]))
})

test('direct prerequisites form local AND groups and alternative OR routes',()=>{
  const goals=goalIds('union','minus','list','count','prove','intro')
  const edges=[edge('list','count','list'),edge('union','count','score'),edge('minus','count','score'),
    edge('count','prove'),edge('prove','intro','extra','helpful'),edge('intro','prove','extra','related')]
  assert.equal(validateGraph(goals,edges),true)
  assert.deepEqual(prerequisites('count',edges,new Set(['union','list'])),[
    {route:'list',required:['list'],missing:[]},
    {route:'score',required:['union','minus'],missing:['minus']}
  ])
  assert.deepEqual(ancestors('prove',edges),['count','list','union','minus'])
  assert.deepEqual(prerequisites('intro',edges),[])
  assert.deepEqual(ancestors('intro',edges),[])
})

test('reject broken references, required loops and a blocked AND group, allow a viable alternative',()=>{
  const goals=goalIds('root','a','b')
  const cycle=[edge('a','b','left'),edge('b','a','right')]
  assert.throws(()=>validateGraph(goals,[edge('x','a')]))
  assert.throws(()=>validateGraph(goals,[edge('root','x','side','helpful')]))
  assert.throws(()=>validateGraph(goals,[edge('a','a'),edge('root','a','alt')]))
  assert.throws(()=>validateGraph(goals,cycle),/cycle/i)
  assert.throws(()=>validateGraph(goals,[...cycle,edge('root','a','right')]),/cycle/i)
  const alternative=[...cycle,edge('root','a','other')]
  assert.equal(validateGraph(goals,alternative),true)
  assert.deepEqual(ancestors('a',alternative),['b','root'])
})

test('prerequisite leads depend on the target rubric and avoid existing and reverse paths',()=>{
  const goals=[
    {id:'a',name:'Define marginal gain',rubric:'State the new score minus the original score.'},
    {id:'b',name:'Compute a bound',rubric:'Use marginal gain to compare two selections.'},
    {id:'c',name:'Estimate voltage',rubric:'Use voltage in volts.'}
  ]
  const [lead]=suggestedEdges(goals,[])
  assert.equal(lead.from,'a')
  assert.equal(lead.to,'b')
  assert.match(lead.evidence,/marginal gain/i)
  assert.deepEqual(suggestedEdges(goals,[edge('a','b')]),[])
  assert.deepEqual(suggestedEdges(goals,[edge('b','c'),edge('c','a')]),[])
})

test('strict specialization stays acyclic even when an alias joins its endpoints',()=>{
  const concepts=['a','b','c'].map(id=>concept(id,id))
  const chain=[decision('a','b','narrower'),decision('c','b','broader')]
  assert.equal(validateDecisions(concepts,chain),true)
  assert.throws(()=>validateDecisions(concepts,[...chain,decision('a','c')]),/cycle/)
  assert.throws(()=>validateDecisions(concepts,[...chain,decision('a','c','broader')]),/cycle/)
  assert.equal(validateDecisions(concepts,[...chain,decision('a','c','narrower')]),true)
})

test('an explicit rubric reference to a supplied bilingual alias can suggest a link',()=>{
  const goals=[
    {id:'gain',conceptId:'increment',name:'Define an increment',rubric:'Write an expression.'},
    {id:'calc',name:'Analyze a search',rubric:'解释边际增益对下一步的影响。'}
  ]
  assert.deepEqual(suggestedEdges(goals,[]),[])
  const leads=suggestedEdges(goals,[],[concept('increment','Marginal gain','A change',['边际增益'])])
  assert.equal(leads.length,1)
  assert.match(leads[0].evidence,/边际增益/)
})

test('no recursive call stack or false positive on a long chain',()=>{
  const goals=Array.from({length:10000},(_,i)=>({id:String(i)}))
  const edges=goals.slice(1).map((g,i)=>edge(String(i),g.id))
  assert.equal(validateGraph(goals,edges),true)
  assert.equal(ancestors('9999',edges).length,9999)
})

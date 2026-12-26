// The curriculum is independent of learner records. Never move attempts or
// equate objectives when an editor aligns the meanings of two terms.
const pairKey=(a,b)=>JSON.stringify(a<b?[a,b]:[b,a])
const compareIds=(a,b)=>a<b?-1:a>b?1:0
const present=value=>typeof value==='string'&&value.trim().length>0

function activePairs(decisions){
  const pairs=new Map()
  // The caller provides append order, including a deterministic order for ties.
  for(const d of decisions){
    const key=pairKey(d.a,d.b)
    if(d.relation==='undo')pairs.delete(key)
    else pairs.set(key,d)
  }
  return pairs
}

function addTo(index,key,value){
  if(!index.has(key))index.set(key,[])
  index.get(key).push(value)
}

// Recompute from the remaining paths on every undo. The minimum ID is a
// temporary grouping key, never a replacement for an original foreign key.
export function groups(concepts,decisions=[]){
  const adjacent=new Map(concepts.map(c=>[c.id,[]]))
  for(const {a,b,relation} of activePairs(decisions).values()){
    if(relation==='same'&&adjacent.has(a)&&adjacent.has(b)){
      adjacent.get(a).push(b)
      adjacent.get(b).push(a)
    }
  }
  const result=new Map()
  for(const start of [...adjacent.keys()].sort()){
    if(result.has(start))continue
    const stack=[start]
    while(stack.length){
      const id=stack.pop()
      if(result.has(id))continue
      result.set(id,start)
      for(const peer of adjacent.get(id))stack.push(peer)
    }
  }
  return result
}

const relations=new Set(['same','different','related','narrower','broader','undo'])

export function validateDecisions(concepts,decisions=[]){
  const ids=new Set(concepts.map(c=>c.id))
  for(const {a,b,relation} of decisions){
    if(!ids.has(a)||!ids.has(b)||a===b)throw Error('Choose two distinct, existing concepts.')
    if(!relations.has(relation))throw Error('Unknown concept relationship.')
  }
  const group=groups(concepts,decisions)
  const broader=new Map(),counts=new Map()
  for(const {a,b,relation} of activePairs(decisions).values()){
    if(relation!=='same'&&group.get(a)===group.get(b)){
      throw Error('This match conflicts with the '+relation+' decision for '+a+' and '+b+'. Review or undo that decision first.')
    }
    if(relation==='narrower'||relation==='broader'){
      const [specific,general]=relation==='narrower'?[group.get(a),group.get(b)]:[group.get(b),group.get(a)]
      addTo(broader,specific,general)
      counts.set(general,(counts.get(general)??0)+1)
    }
  }
  // Collapsing an alias must never turn a chain of strict specializations
  // into a cycle. Remove all nodes reachable in topological order.
  const ready=[...broader.keys()].filter(id=>!counts.has(id))
  for(const id of ready){
    for(const general of broader.get(id)??[]){
      const remaining=counts.get(general)-1
      if(remaining===0){counts.delete(general);ready.push(general)}
      else counts.set(general,remaining)
    }
  }
  if(counts.size)throw Error('The narrower and broader relationships would form a cycle.')
  return true
}

// Retrieval uses normalized copies only. Alias strings are provided by each
// course. Han bigrams allow partial matches without a remote language service.
const normalize=text=>String(text??'').normalize('NFKC').toLowerCase()
  .replace(/[−–]/g,'-').replace(/≥/g,'>=').replace(/≤/g,'<=')
  .replace(/\s+/g,' ').trim()

const common=new Set('the an and or of by to in as at from is are where when no not if for with on be that it was how why what which using use this then given each into can any one two'.split(' '))

function words(text){
  const tokens=new Set()
  const rest=text.replace(/\p{Script=Han}+/gu,run=>{
    const chars=Array.from(run)
    for(let i=1;i<chars.length;i++)tokens.add(chars[i-1]+chars[i])
    return ' '
  })
  for(const term of rest.match(/\p{L}{2,}/gu)??[])if(!common.has(term))tokens.add(term)
  return tokens
}

const shared=(a,b)=>[...a].filter(x=>b.has(x))

// Conservative recognition of short binary expressions such as
// f(S ∪ {x}) − f(S). A spelling match is a retrieval lead, never a proof.
function formulas(text){
  const notation=text.replace(/\\cup\b/g,'∪').replace(/\\(?:geq?|geqslant)\b/g,'>=')
    .replace(/\\(?:leq?|leqslant)\b/g,'<=').replace(/\\([{}])/g,'$1')
  const expressions=new Set()
  const pattern=/[a-zα-ω]\s*\([^()]{1,60}\)\s*(?:[><!=]=?|[-+*/])\s*[a-zα-ω]\s*\([^()]{1,60}\)/gu
  for(const match of notation.matchAll(pattern))expressions.add(match[0].replace(/\s/g,''))
  return expressions
}

// Positional signatures retrieve candidates across spelling changes. Keep
// repeated variables distinct from fresh variables. A reviewer must still
// supply a valid symbol mapping before accepting the match.
function patternOf(expression){
  const symbols=new Map()
  return expression.replace(/[a-zα-ω]/gu,letter=>{
    if(!symbols.has(letter))symbols.set(letter,'#'+symbols.size)
    return symbols.get(letter)
  })
}

function features(concept){
  const labels=new Set([concept.name,...(concept.aliases??[])].map(normalize).filter(Boolean))
  const definition=normalize(concept.definition)
  const titles=[...labels].join(' ')
  const text=normalize(concept.name)+' '+definition
  const quantities=new Set(text.match(/\d+(?:\.\d+)?\s*%|\d+(?:\.\d+)?/g)?.map(x=>x.replace(/\s/g,'')))
  const percentages=[...quantities].filter(x=>x.endsWith('%'))
  const labelTerms=words(titles),terms=words(definition)
  const expressions=formulas(text)
  const operands=new Set([...expressions].map(x=>x.replace(/\)(?:[><!=]=?|[-+*/])/g,')?')))
  const patterns=new Set([...expressions].map(patternOf))
  const keys=new Set([
    ...[...labels].map(x=>'label:'+x),
    ...[...operands].map(x=>'formula:'+x),
    ...[...patterns].map(x=>'pattern:'+x),
    ...labelTerms,...terms,...percentages
  ])
  if(definition)keys.add('definition:'+definition)
  return {
    id:concept.id,labels,labelTerms,definition,terms,quantities,percentages,
    expressions,operands,patterns,keys,domain:normalize(concept.domain),
    gain:/\bgains?\b|增益/.test(text),
    inspection:/\b(?:inspect\w*|examin\w*|sampl\w*|check\w*)\b|检查|抽样|查看/.test(text),
    negates:/\b(?:not|no|never|cannot|without)\b|不能|不可|并非|不是/.test(text),
    weight:/\b(?:weighted|weights?)\b|加权|权重/.test(text),
    comparisons:(text.match(/[<>!]=?|[≠=]/g)??[]).join(' '),
    direction:/\b(?:decreas\w*|diminish\w*|smaller|less|falls?)\b|减少|递减/.test(text)?-1:
      /\b(?:increas\w*|larger|more|rises?)\b|增加|递增/.test(text)?1:0
  }
}

// Rejoin neighboring Han bigrams for display when the whole phrase occurs
// in both sources. Never invent a phrase by joining unrelated matches.
function examples(list,left,right){
  const result=[]
  for(const term of list){
    const last=result.at(-1)
    if(last&&/^\p{Script=Han}+$/u.test(term)){
      const chars=[...term],combined=last+chars[1]
      if(last.endsWith(chars[0])&&left.includes(combined)&&right.includes(combined)){
        result[result.length-1]=combined
        continue
      }
    }
    result.push(term)
  }
  return result.slice(0,3).join(', ')
}

function classifyPair(x,y){
  const reasons=[],warnings=[]
  const labels=shared(x.labels,y.labels)
  const titles=shared(x.labelTerms,y.labelTerms)
  const terms=shared(x.terms,y.terms)
  const numbers=x.percentages.filter(p=>y.percentages.includes(p))
  const left=[...x.labels,x.definition].join(' '),right=[...y.labels,y.definition].join(' ')
  const sameFormula=shared(x.expressions,y.expressions)
  const sameOperands=shared(x.operands,y.operands)
  const cross=shared(x.labelTerms,y.terms).concat(shared(y.labelTerms,x.terms))
  const exactDefinition=x.definition&&x.definition===y.definition
  let score=0
  if(labels.length){
    reasons.push('Shared name or alias “'+labels[0]+'”')
    score+=0.70
  }else if(titles.length>=2||titles.length&&Math.min(x.labelTerms.size,y.labelTerms.size)===1){
    reasons.push('Overlapping labels · '+examples(titles,left,right))
    score+=0.30
  }
  if(exactDefinition){
    reasons.push('Same normalized definition')
    score+=0.80
  }else if(terms.length>=2){
    reasons.push('Shared definition terms · '+examples(terms,x.definition,y.definition))
    score+=0.56*2*terms.length/(x.terms.size+y.terms.size)
  }
  if(!labels.length&&new Set(cross).size>=2){
    reasons.push('Label terms appear in a definition · '+examples([...new Set(cross)],left,right))
    score+=0.26
  }
  if(sameFormula.length){
    reasons.push('Shared formula · '+sameFormula[0])
    score+=0.62
  }else if(sameOperands.length){
    reasons.push('Matching formula operands')
    warnings.push('The formula operators differ. Check sign and direction.')
    score+=0.36
  }else if(shared(x.patterns,y.patterns).length){
    reasons.push('Similar formula structure')
    warnings.push('Different symbols. Verify their mapping and domain in both sources.')
    score+=0.32
  }
  if(numbers.length){
    reasons.push('Same percentage · '+numbers.join(', '))
    score+=0.25
    if(x.gain&&y.inspection||y.gain&&x.inspection)
      warnings.push('Achieving a fraction of the best gain and inspecting a fraction of candidates are different promises.')
  }
  if(score<0.17)return
  if(!x.definition||!y.definition)warnings.push('A definition is missing. Check the original passage.')
  if(x.domain&&y.domain&&x.domain!==y.domain)warnings.push('Different domains. Check meanings and units.')
  if(x.negates!==y.negates)warnings.push('Possible negation. Check whether the claims disagree.')
  if(x.direction*y.direction<0)warnings.push('Check the direction of the comparison or change.')
  if(x.weight!==y.weight)warnings.push('Check the weighting assumptions.')
  if(x.comparisons!==y.comparisons)warnings.push('Check the inequality direction and strictness.')
  if(x.quantities.size!==y.quantities.size||[...x.quantities].some(n=>!y.quantities.has(n)))
    warnings.push('Numerical values differ. Check weights, budgets and units.')
  return {a:x.id,b:y.id,score:Math.min(1,Math.round(score*100)/100),reasons,warnings}
}

// Sparse postings retrieve only pairs sharing a searchable feature. Scores
// rank the review queue. No score can approve a link or transfer a grade.
export function candidates(concepts,decisions=[]){
  const canonical=groups(concepts,decisions)
  const key=(a,b)=>pairKey(canonical.get(a),canonical.get(b))
  const decided=new Set([...activePairs(decisions).values()].map(({a,b})=>key(a,b)))
  const index=new Map(),hits=[]
  for(const y of concepts.map(features).sort((x,y)=>compareIds(x.id,y.id))){
    const seen=new Set()
    for(const term of y.keys){
      for(const x of index.get(term)??[]){
        if(seen.has(x))continue
        seen.add(x)
        if(canonical.get(x.id)===canonical.get(y.id)||decided.has(key(x.id,y.id)))continue
        const hit=classifyPair(x,y)
        if(hit)hits.push(hit)
      }
      addTo(index,term,y)
    }
  }
  return hits.sort((x,y)=>y.score-x.score||compareIds(x.a,y.a)||compareIds(x.b,y.b))
}

// Directed prerequisite edges point from the skill to the goal that uses it.
// Route names have meaning only within a target. Every requirement in one
// route is needed, and any complete route is sufficient.
export function prerequisites(goalId,edges,demonstrated=new Set()){
  const routes=new Map()
  for(const {from,to,kind,route} of edges){
    if(to===goalId&&kind==='requires')addTo(routes,route,from)
  }
  return [...routes].map(([route,required])=>({
    route,required,missing:required.filter(id=>!demonstrated.has(id))
  }))
}

function incoming(edges){
  const index=new Map()
  for(const edge of edges)if(edge.kind==='requires')addTo(index,edge.to,edge.from)
  return index
}

function upstream(goalId,index){
  const found=new Set([goalId])
  for(const id of found){
    for(const from of index.get(id)??[])found.add(from)
  }
  found.delete(goalId)
  return [...found]
}

// Includes every alternative. Do not infer a universal requirement from a path.
export function ancestors(goalId,edges){
  return upstream(goalId,incoming(edges))
}

export function validateGraph(goals,edges){
  const ids=new Set(goals.map(g=>g.id))
  if(ids.size!==goals.length||goals.some(g=>!present(g.id)))throw Error('Goals need distinct IDs.')
  const routes=new Map(),dependents=new Map()
  for(const {from,to,kind,route} of edges){
    if(!ids.has(from)||!ids.has(to))throw Error('This relationship refers to an unknown goal.')
    if(from===to)throw Error('A goal cannot link to itself.')
    if(kind==='helpful'||kind==='related')continue
    if(kind!=='requires'||!present(route))throw Error('Expected a valid relationship and a named prerequisite route.')
    if(!routes.has(to))routes.set(to,new Map())
    const alternatives=routes.get(to)
    if(!alternatives.has(route))alternatives.set(route,{to,waiting:new Set()})
    const group=alternatives.get(route)
    if(group.waiting.has(from))throw Error('This prerequisite is already in the route.')
    group.waiting.add(from)
    addTo(dependents,from,group)
  }
  // Propagate structural reachability from goals with no required inputs.
  // This says nothing about any learner. Even a cycle spanning several routes
  // must have a complete entry path, not merely an incoming edge.
  const reached=new Set([...ids].filter(id=>!routes.has(id)))
  for(const id of reached){
    for(const group of dependents.get(id)??[]){
      group.waiting.delete(id)
      if(group.waiting.size===0)reached.add(group.to)
    }
  }
  if(reached.size!==ids.size){
    const blocked=[...ids].filter(id=>!reached.has(id))
    throw Error('Prerequisite cycle has no complete entry route for '+blocked.slice(0,3).join(', ')+'.')
  }
  return true
}

// Suggest a direction only where a rubric actually mentions a named skill.
// A teacher still has to verify the step and decide which route it belongs to.
export function suggestedEdges(goals,edges,concepts=[]){
  const known=new Set(edges.map(e=>pairKey(e.from,e.to)))
  const index=incoming(edges)
  const topics=new Map(concepts.map(c=>[c.id,c]))
  const scopes=goals.map(g=>{
    const topic=topics.get(g.conceptId)
    const name=normalize(g.name)
    const subject=name.replace(/^(?:define|state|identify|explain|describe|apply|compute|calculate|use|compare|prove|justify)\s+(?:(?:a|an|the)\s+)?/,'')
    const phrases=[subject]
    if(topic&&/^(?:define|state|identify|recognize|compare)\s/.test(name)){
      phrases.push(normalize(topic.name),...(topic.aliases??[]).map(normalize))
    }
    return {id:g.id,subject,rubric:normalize(g.rubric),phrases:phrases.filter(p=>words(p).size>=2||p.length>=10)}
  })
  const suggestions=[]
  for(const source of scopes){
    if(!source.phrases.length)continue
    for(const target of scopes){
      if(source.id===target.id||known.has(pairKey(source.id,target.id)))continue
      if(source.subject===target.subject)continue
      const phrase=source.phrases.find(p=>target.rubric.includes(p))
      if(!phrase)continue
      if(upstream(target.id,index).includes(source.id)||upstream(source.id,index).includes(target.id))continue
      suggestions.push({
        from:source.id,to:target.id,score:phrase===source.subject?0.65:0.5,
        evidence:'The target rubric mentions “'+phrase+'”. Check which solution step needs this skill and whether another route avoids it.'
      })
    }
  }
  return suggestions.sort((a,b)=>b.score-a.score||compareIds(a.from,b.from)||compareIds(a.to,b.to))
}

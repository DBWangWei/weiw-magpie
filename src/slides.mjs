// Synthetic examples. The build only embeds the rendered markup and mountSlide.
// Coordinates use the 1440 × 760 logical canvas, independent of the split ratio.
const coverage = [[1,2,3],[2,3,4,5],[4,5,6]]
const stops = ['West','Middle','East']

function heading(index, topic, title, lead){
  const dots = [0,1,2,3,4].map(i => `<i class="${i === index ? 'here' : ''}"></i>`).join('')
  return `<header><span class="route" aria-hidden="true">${dots}</span>${topic}
    <span class="counter">0${index+1} / 05</span></header>
    <h2>${title}</h2><p class="lead">${lead}</p>`
}

// A row of cottages. House positions and stop spans use the same horizontal grid.
function cottage(n){
  const high = n % 2 === 0
  const left = n % 3 === 1
  const window = (x,y) => `<g transform="translate(${x} ${y})">
    <rect width="16" height="20" rx="1.8" fill="var(--card)"/>
    <path d="M8 0v20M0 9h16" stroke="var(--ink)" stroke-width="1.6"/></g>`
  return `<g class="home" transform="translate(${170 + (n-1)*122} 142)">
    <g stroke="var(--ink)" stroke-linejoin="round" stroke-width="2.5">
      <g transform="translate(0 ${high?-20:0})">
        <rect x="16" y="-84" width="12" height="23" fill="var(--card)"/>
        <path class="wall" d="M-37 ${high?20:0}V-55L0-83L37-55V${high?20:0}Z"/>
        <path class="roof" d="M-44-55L0-91L44-55V-47L0-80L-44-47Z"/>
        ${high?window(-23,-48)+window(8,-48):''}
        ${window(left?5:-23,high?-15:-37)}
        <path fill="var(--card)" d="M${left?-25:7} ${high?20:0}v-34h18v34z"/>
      </g>
      <circle class="number" cy="35" r="21"/>
    </g>
    <text y="44" text-anchor="middle">${n}</text></g>`
}
function tree(x,height){
  return `<g transform="translate(${x} 142)">
    <ellipse cy="${-height/2-14}" rx="15" ry="${height/2}" fill="var(--leaf)"/>
    <path d="M0 0v-${height-5}M0 -26l-10 -12M0 -40l9 -10" fill="none" stroke="var(--ink)" stroke-width="2.3"/>
  </g>`
}
function street(){
  const bars=coverage.map((group,i)=>{
    const length=(group.length-1)*122
    return `<g class="span span-${i}" transform="translate(0 ${246+i*54})">
      <text x="0" y="8">${stops[i]}</text>
      <g transform="translate(${170+(group[0]-1)*122} 0)">
        <path stroke="currentColor" stroke-width="8" d="M0 0H${length}"/>
        ${group.map((_,j)=>`<circle cx="${122*j}" r="10" fill="var(--card)" stroke="currentColor" stroke-width="5"/>`).join('')}
      </g><text x="940" y="8" text-anchor="end" class="gain"></text>
    </g>`
  }).join('')
  return `<svg class="street" role="img" viewBox="0 0 955 390"
    aria-label="West covers homes one to three, Middle two to five, and East four to six.">
    <path d="M40 143H915" stroke="var(--edge)" stroke-width="3"/>
    <path d="M50 177H905" stroke="var(--edge)" stroke-width="3" stroke-dasharray="14 12"/>
    ${[85,231,475,597,860].map((x,i)=>tree(x,[64,85,60,79,69][i])).join('')}
    ${Array.from({length:6},(_,i)=>cottage(i+1)).join('')}
    ${bars}</svg>`
}
function bus(){
  return heading(0,'Greedy selection','Which two stops would you build?',
      'Each home counts once. Pick the stop that reaches the most <b>new homes</b> at each turn.')+`
    <div class="plan">
      ${street()}
      <aside aria-live="polite">
        <div class="tag">Homes served</div>
        <p class="score"><b id="served"></b><span> / 6</span></p>
        <div id="choice"></div>
        <p id="explanation"></p>
      </aside>
    </div>
    <div class="choices">
      <button data-step="0">Start</button>
      <span class="arrow" aria-hidden="true">→</span>
      <button data-step="1">Add Middle</button>
      <span class="arrow" aria-hidden="true">→</span>
      <button data-step="2" data-end="0">Then West</button><span>or</span>
      <button data-step="2" data-end="2">Then East</button>
      <button class="compare" data-step="3">Compare best pair</button>
    </div>`
}

function assumptions(){
  return heading(1,'The guarantee','How much can greedy promise?',
    'Choose <b>k</b> stops from a finite pool, one slot per stop. Each pick maximizes the current gain.')+`
    <div class="theorem">
      <div class="assumptions">
        <div class="axiom"><b>01</b><div><h3>Start at zero</h3><p>With no stops, no home has service.</p></div></div>
        <div class="axiom"><b>02</b><div><h3>Monotonicity</h3><p>Adding a stop can never reduce the score.</p></div></div>
        <div class="axiom"><b>03</b><div><h3>Diminishing returns</h3><p>When A ⊆ B and x is outside B,</p>
        <div class="math">Δ(x | A) ≥ Δ(x | B)</div></div></div>
      </div>
      <div class="promise">
        <svg viewBox="0 0 380 209" aria-hidden="true">
          <path d="M20 190A170 170 0 0 1 360 190" fill="none" stroke="var(--line)" stroke-width="31"/>
          <path d="M20 190A170 170 0 0 1 360 190" fill="none" stroke="var(--data-teal)" stroke-width="31" pathLength="1" stroke-dasharray="0.63212 1"/>
        </svg>
        <div class="share">63.2%</div>
        <div class="tag">Guaranteed share</div>
        <hr>
        <div class="math">f(S<sub>k</sub>) ≥ (1 − 1/e) f(O)</div>
        <p>S<sub>k</sub> is the greedy set. O is optimal.</p>
      </div>
    </div>`
}

function argument(){
  const lines = [
    ['Measure the gap','G = f(O) − f(S)'],
    ['Borrow the optimum','G ≤ f(S ∪ O) − f(S)'],
    ['Use a common baseline','G ≤ ∑<sub>x ∈ O ∖ S</sub> Δ(x | S)'],
    ['Count the gains','G ≤ k g']
  ]
  return heading(2,'One greedy step','Why one pick shrinks the gap',
    'Let <b>S</b> be our current set, <b>O</b> an optimum with at most <b>k</b> items and <b>g</b> the best unused gain.')+`
    <div class="argument">
      <div class="proofLines">${lines.map(([name,expr],i)=>`
        <button data-step="${i}"><b>0${i+1}</b><span>${name}</span><span class="math">${expr}</span></button>`).join('')}
      </div>
      <aside aria-live="polite">
        <div class="tag" id="principle"></div>
        <div class="math" id="equation"></div>
        <p id="reason"></p>
      </aside>
    </div>`
}

function budgets(){
  return heading(3,'Repeated gains','Shrink what is left',
    'Each pick closes at least <b>1/k of the current gap</b>. What does that guarantee after k picks?')+`
    <div class="choices budgets">
      <span>Budget</span>
      ${[3,2,5,20].map((k,i)=>`<button data-step="${i}">k = ${k}</button>`).join('')}
      <span class="key covered">Guaranteed</span><span class="key remaining">Gap</span>
    </div>
    <div class="experiment">
      <div id="plot"></div>
      <aside aria-live="polite">
        <div class="tag">Minimum share</div>
        <div id="percent"></div>
        <p id="takeaway"></p>
      </aside>
    </div>`
}

// A genuine exponential curve and its tangent, sampled in plot coordinates.
function tangent(){
  const x=t=>400+312*t,y=f=>336-202*f
  const points=Array.from({length:141},(_,i)=>{
    const t=i/100-1.1
    return [x(t),y(Math.exp(t))].join(',')
  }).join(' ')
  return `<svg viewBox="0 0 570 404" role="img" aria-label="At every input t, exp(t) is at least 1 plus t. The two coincide at zero.">
    <g stroke="var(--edge)" stroke-width="2" fill="none">
      <path d="M38 336H540M400 12V360"/>
      <path stroke-dasharray="7 6" d="M244 336V${y(Math.exp(-.5))}M38 134H400"/>
    </g>
    <polyline points="${points}" stroke="var(--data-teal)" stroke-width="7" fill="none"/>
    <path d="M88 336L${x(.3)} ${y(1.3)}" stroke="var(--accent)" stroke-width="5" fill="none"/>
    <circle cx="400" cy="134" r="10" fill="var(--ink)"/>
    <circle cx="244" cy="${y(Math.exp(-.5))}" r="8" fill="var(--data-teal)"/>
    <circle cx="244" cy="235" r="8" fill="var(--accent)"/>
    <g text-anchor="middle"><text x="88" y="371">−1</text><text x="244" y="371">−½</text><text x="400" y="371">0</text><text x="538" y="371">t</text></g>
    <text x="15" y="142">1</text>
    <text x="105" y="198" fill="var(--data-teal)">exp(t)</text>
    <text x="270" y="286" fill="var(--accent)">1 + t</text>
  </svg>`
}

function constant(){
  return heading(4,'A uniform bound','One floor for every budget',
    'After <b>k</b> greedy picks, the missing share is at most <b>(1 − 1/k)<sup>k</sup></b> when the optimum is positive.')+`
    <div class="conclusion">
      <div>
        <div class="math finite">f(S<sub>k</sub>) ≥ [1 − (1 − 1/k)<sup>k</sup>] f(O)</div>
        <div id="derivation" aria-live="polite"></div>
        <div class="math final">f(S<sub>k</sub>) ≥ (1 − 1/e) f(O)</div>
        <button id="proofToggle"></button>
      </div>
      <aside class="curve">${tangent()}</aside>
    </div>`
}


// Positions in these arrays correspond to the passages in the lesson and tabs.
const targets = {
  p01: {
    steps: [['.street','.lead','.span-1'],['.score','.span-0'],['#explanation'],['.street','#explanation']],
    tabs: [['.street','.lead'],['.span-1','.compare']]
  },
  p02: {
    steps: [['.lead','.axiom:first-child','.axiom:nth-child(2)','.axiom:last-child','.promise']],
    tabs: [['.axiom:last-child','.axiom:nth-child(2)'],['.lead','.promise']]
  },
  p03: {
    steps: [['[data-step="0"]','.lead','#reason'],['#equation','[data-step="1"]','#reason'],
      ['#reason','#equation','[data-step="2"]'],['[data-step="3"]','#equation','#reason']],
    tabs: [['[data-step="3"]','.lead'],['.lead','[data-step="3"]']]
  },
  p04: {
    steps: [['#plot > :first-child','#plot','#takeaway'],['#percent','#takeaway'],
      ['#plot','#percent'],['#percent','#takeaway']],
    tabs: [['#plot','#percent'],['#plot','.lead']]
  },
  p05: {
    steps: [['.lead','.finite','#derivation','.final'],['.curve','#derivation','#derivation','.final']],
    tabs: [['#derivation','.final'],['.finite','.final']]
  }
}

// Serialized into the standalone reader. Keep dependencies inside this closure.
function mount(root,id,onStep,areas,names){
  const $ = selector => root.querySelector(selector)
  const controls = [...root.querySelectorAll('[data-step]')]
  let end = 0, current = 0
  function route(step){
    const selected = [[],[1],[1,end],[0,2]][step]
    const homes = new Set(selected.flatMap(i=>areas[i]))
    root.querySelectorAll('.home').forEach((home,i)=>home.classList.toggle('active',homes.has(i+1)))
    areas.forEach((area,i)=>{
      const stop = $('.span-'+i)
      const chosen = selected.includes(i)
      stop.classList.toggle('active',chosen)
      stop.querySelector('.gain').textContent = chosen ? 'Open' :
        '+' + area.filter(n=>!homes.has(n)).length
    })
    $('#served').textContent = homes.size
    $('#choice').textContent = selected.map(i=>names[i]).join(' + ') || 'Two slots open'
    $('#explanation').textContent = [
      'Which stop reaches the most homes on its own?',
      'West adds home 1. East adds home 6. The two gains are tied.',
      `Home ${end===0 ? 6 : 1} is out of reach. Either tie choice gives five homes.`,
      'All six homes have service. Greedy got five of the six.'
    ][step]
  }
  function proof(step){
    const [name,formula,detail] = [
      ['On our street','G = 6 − 4 = 2','Middle serves four homes. The best remaining stop adds one, so g = 1.'],
      ['Monotonicity','f(S ∪ O) ≥ f(O)','Imagine opening all three stops. The union can exceed our budget because we only use it for comparison.'],
      ['Diminishing returns','Δ(x | S ∪ T) ≤ Δ(x | S)','Add items in order and let T be the earlier additions. The gains telescope. Removing T from each baseline cannot lower the sum.'],
      ['The next pick','g ≥ G / k','At most k gains must cover G. Subtract g from G to leave a gap of at most (1 − 1/k) G.']
    ][step]
    $('#principle').textContent = name
    $('#equation').textContent = formula
    $('#reason').textContent = detail
  }
  function experiment(step){
    const [k,optimum,percent,detail] = [
      [3,27,'70.37%','The gap falls to 8. Greedy scores at least 27 − 8 = 19.'],
      [2,6,'75%','At least 4.5 homes means at least 5 whole homes.'],
      [5,100,'67.232%','Five picks cut the gap to at most 0.8⁵ of its initial size.'],
      [20,100,'64.2%','A smaller share of a larger optimum can still mean more points.']
    ][step]
    const rounds = k === 20 ? [0,1,5,10,15,20] : Array.from({length:k+1},(_,i)=>i)
    $('#plot').innerHTML = rounds.map(i=>{
      const missing = (1-1/k)**i
      const gap = +(optimum*missing).toFixed(3)
      return `<div class="row"><span>${i} pick${i===1?'':'s'}</span>
        <div class="track" aria-hidden="true"><div style="width:${100*(1-missing)}%"></div></div>
        <span>${gap}${k>=5?'%':''} left</span></div>`
    }).join('')
    $('#percent').textContent = percent
    $('#takeaway').textContent = detail
  }
  function bound(step){
    $('#derivation').innerHTML = step ?
      'At t = −1/k, the tangent gives 0 ≤ 1 − 1/k ≤ e<sup>−1/k</sup>. Raising to the power k gives <span class="nowrap">(1 − 1/k)<sup>k</sup> ≤ 1/e.</span>' :
      'The missing share never exceeds 1/e. Subtract it from one to guarantee about 63.2%.'
    $('#proofToggle').textContent = step ? '← Back to the guarantee' : 'Why does 1/e appear? →'
  }
  function set(step){
    current = step
    for(const button of controls){
      const active = +button.dataset.step===step && (!button.hasAttribute('data-end') || +button.dataset.end===end)
      button.setAttribute('aria-pressed',String(active))
    }
    const render = {p01:route,p03:proof,p04:experiment,p05:bound}[id]
    if(render)render(step)
  }
  function select(step){
    set(step)
    onStep(step)
  }
  controls.forEach(button=>button.addEventListener('click',()=>{
    if(button.hasAttribute('data-end'))end = +button.dataset.end
    select(+button.dataset.step)
  }))
  $('#proofToggle')?.addEventListener('click',()=>select(1-current))
  set(0)
  return set
}

export function makeSlides(pages){
  const layouts = {p01:bus,p02:assumptions,p03:argument,p04:budgets,p05:constant}
  const slides = {}
  for(const {id} of pages){
    if(!Object.hasOwn(layouts,id))throw Error('Missing slide layout for '+id)
    slides[id] = `<section id="${id}">${layouts[id]()}</section>`
  }
  const script = `function mountSlide(root,id,onStep){
    return (${mount.toString()})(root,id,onStep,${JSON.stringify(coverage)},${JSON.stringify(stops)})
  }`
  return {slides,script,targets}
}

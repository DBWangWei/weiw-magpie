import {recall} from './schedule.mjs'
import {stamp} from './view.mjs'

// Draw from the actual scheduler. Short retries are a practice rule, so
// they deliberately have no probability forecast until a successful recall.
export function forecast(m,retention){
  if(!m.reviews)return ''
  const when=stamp(m.dueAt)
  if(m.dueAt-m.lastAt===600000)return `<p class="fcHint">Retry · ${when}. Try without a hint before estimating a longer interval.</p>`
  const day=86400000
  const horizon=Math.max(1,m.stability*2.5)
  const x=t=>44+412*t/horizon
  const y=p=>16+300*(1-p)
  const values=Array.from({length:81},(_,i)=>{
    const t=i*horizon/80
    return x(t).toFixed(2)+','+y(recall(m,m.lastAt+t*day)).toFixed(2)
  })
  const due=x((m.dueAt-m.lastAt)/day)
  const target=y(retention/100)
  const grid=[1,.9,.8,.7].map(p=>`<text x="1" y="${y(p)+4}">${Math.round(100*p)}%</text><path d="M44 ${y(p)}H456" stroke="var(--line)"/>`).join('')
  return `<div class="fcForecast"><b>Next review · ${when}</b>
    <svg viewBox="0 0 480 144" role="img" aria-label="Estimated recall from the previous attempt through ${+horizon.toFixed(1)} days. Target ${retention} percent.">
    ${grid}<polyline points="${values.join(' ')}" fill="none" stroke="var(--teal)" stroke-width="3"/>
    <path d="M44 ${target}H${due}V116" stroke="var(--hot)" fill="none" stroke-dasharray="4 3" stroke-width="1.5"/>
    <circle cx="${due}" cy="${target}" r="4" fill="var(--hot)"/>
    <text x="44" y="137">Last attempt</text><text x="456" y="137" text-anchor="end">${+horizon.toFixed(1)} days</text></svg>
    <small>Estimated recall now · ${Math.round(recall(m)*100)}%　 Target · ${retention}%　 Stability · ${+m.stability.toFixed(2)} days</small></div>`
}

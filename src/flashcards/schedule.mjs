// Adaptive v1. The exponential curve is the illustration in the teaching
// guide. Initial intervals and update coefficients are pilot heuristics.
// Keep the original review events so a later scheduler can replay them.
const DAY = 86_400_000
const RETRY = 10 * 60_000
const MAX_DAYS = 3650
const REFERENCE = 0.9
const GRADES = {
  hard: { initial: 1, difficulty:  0.75, growth: 0.35 },
  good: { initial: 3, difficulty: -0.15, growth: 1.30 },
  easy: { initial: 7, difficulty: -0.85, growth: 2.00 }
}

// Event IDs are globally unique. Replaying a synced record has no effect.
// Use a stable tie break even if two devices recorded the same millisecond.
function chronological(events) {
  const unique = new Map()
  for (const event of events) unique.set(event.id, event)
  return [...unique.values()].sort((a, b) =>
    a.at - b.at || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))
}

// Stability is measured in days until estimated recall falls to 90%.
// A fresh card has no evidence. Callers can use state.reviews to label it.
export function recall(state, nowMs = Date.now()) {
  if (!state.stability) return 0
  const elapsed = Math.max(0, nowMs - state.lastAt) / DAY
  return REFERENCE ** (elapsed / state.stability)
}

function intervalFactor(retention) {
  if (!(retention > 0 && retention < 100)) {
    throw new RangeError('Expected a recall percentage between 0 and 100, exclusive')
  }
  // Invert the recall curve. A target change affects the next review time
  // without rewriting the inferred memory strength or past attempts.
  return Math.log(retention / 100) / Math.log(REFERENCE)
}

function replay(history, factor) {
  let stability = 0, difficulty = 5, independent = 0, lastAt = 0, dueAt = 0
  for (const event of history) {
    if (event.assisted || event.rating === 'again') {
      // A hint calls for a fresh unassisted probe. Keep some prior strength,
      // but require a short retry even for a formerly well-known card.
      difficulty = Math.min(10, difficulty + (event.assisted ? 0.75 : 1.5))
      stability = Math.max(0.5, Math.min(1, stability * 0.35))
      dueAt = event.at + RETRY
    } else {
      if (!Object.hasOwn(GRADES, event.rating)) throw new RangeError('Unknown review rating')
      const grade = GRADES[event.rating]
      independent++
      difficulty = Math.max(1, Math.min(10, difficulty + grade.difficulty))
      if (!stability) {
        stability = grade.initial
      } else {
        // A successful delayed retrieval is stronger evidence than a repeat
        // click. Cap the benefit of a long absence at two stability periods.
        const days = Math.min((event.at - lastAt) / DAY, 2 * stability)
        const ease = (15 - difficulty) / 10
        stability = Math.min(MAX_DAYS, stability + days * grade.growth * ease)
      }
      const interval = Math.round(DAY * Math.min(MAX_DAYS, stability * factor))
      dueAt = event.at + Math.max(RETRY, interval)
    }
    lastAt = event.at
  }
  return { dueAt, stability, difficulty, reviews: history.length, independent, lastAt }
}

/** One learner and one card. Times are UTC milliseconds, retention is a percent. */
export function memory(events, retention = 90) {
  return replay(chronological(events), intervalFactor(retention))
}

/**
 * Supply all cards and events for one learner, even for a scoped queue.
 * The new-card allowance and sibling cooldown span the entire library.
 * Filtering changes the view only. Recompute after an answer or at midnight.
 */
export function queue(cards, events, {
  now = Date.now(), retention = 90, dailyLimit = 10, courseId = null, slide = null
} = {}) {
  const factor = intervalFactor(retention)
  const midnight = new Date(now).setHours(0, 0, 0, 0)
  const histories = new Map()
  let remaining = dailyLimit
  for (const event of chronological(events)) {
    if (event.at > now) break
    if (!histories.has(event.cardId)) {
      histories.set(event.cardId, [])
      if (event.at >= midnight) remaining--
    }
    histories.get(event.cardId).push(event)
  }

  const due = [], fresh = [], families = new Set()
  for (const card of cards) {
    const history = histories.get(card.id)
    const seenToday = history && history.at(-1).at >= midnight
    if (seenToday && card.familyId) families.add(card.familyId)
    if (card.archived || (courseId !== null && card.courseId !== courseId) ||
        (slide !== null && card.slide !== slide)) continue
    if (!history) {
      fresh.push({ card })
    } else {
      const { dueAt } = replay(history, factor)
      if (dueAt <= now) due.push({ card, dueAt, seenToday })
    }
  }

  // Oldest due first. Keep author order for ties and new items. Only charge
  // a new slot after checking the family, and never hide a same-card retry.
  due.sort((a, b) => a.dueAt - b.dueAt)
  const result = []
  for (const { card, seenToday, dueAt } of [...due, ...fresh]) {
    if (!seenToday && families.has(card.familyId)) continue
    if (dueAt === undefined) {
      if (remaining <= 0) break
      remaining--
    }
    result.push(card)
    if (card.familyId) families.add(card.familyId)
  }
  return result
}

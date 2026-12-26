import test from 'node:test'
import assert from 'node:assert/strict'
import lesson from '../src/lesson.mjs'
import { course } from '../src/flashcards/course.mjs'
import { packageOf, validate } from '../src/flashcards/model.mjs'

test('the bundled course is a serializable library package with unique stable IDs', () => {
  const packaged = packageOf(JSON.parse(JSON.stringify(course)))
  assert.deepEqual(validate(packaged), packaged)
  const ids = new Set()
  for (const row of [...course.concepts, ...course.goals, ...course.cards, ...course.edges]) {
    assert.match(row.id, /^greedy\.[a-z]+\.[a-z.-]+$/)
    assert(!ids.has(row.id), row.id)
    ids.add(row.id)
  }
  assert(course.cards.every(c => c.courseId === course.id && c.hint.trim() && c.familyId))
  assert.equal(new Set(course.cards.map(c => c.prompt)).size, course.cards.length)
})

test('each card points to its actual slide, reveal and text at the global narration cue', () => {
  const cues = lesson.flatMap(({ id, steps }) => steps.flatMap(([label, ...text], index) =>
    text.map(line => ({ slide: Number(id.slice(1)), step: index + 1, line }))))
  for (const card of course.cards) {
    const cue = cues[card.cue]
    assert(cue, card.id)
    assert.equal(card.slide, cue.slide, card.id)
    assert.equal(card.step, cue.step, card.id)
    // The quote should stay readable and searchable even outside the reader.
    assert(!/[<>$]/.test(card.quote) && card.quote.trim().length > 0, card.id)
    assert(cue.line.includes(card.quote), card.id)
  }
  assert.deepEqual(new Set(course.cards.map(c => c.slide)), new Set(cues.map(c => c.slide)))
})

test('bilingual lookup and direct assessment are available for every concept and goal', () => {
  for (const topic of course.concepts) {
    assert(topic.aliases.some(a => /\p{Script=Han}/u.test(a)), topic.id)
    assert(course.goals.some(g => g.conceptId === topic.id), topic.id)
  }
  for (const goal of course.goals) {
    assert(course.cards.some(c => c.goalId === goal.id), goal.id)
  }
  for (const kind of ['Calculate', 'Recall', 'Transfer', 'Explain', 'Critique', 'Prove']) {
    assert(course.cards.some(c => c.kind === kind), kind)
  }
})

test('two independent solution routes and optional examples are preserved', () => {
  const prerequisites = target => course.edges.filter(e =>
    e.to === 'greedy.goal.' + target && e.kind === 'requires')
  const incoming = prerequisites('calculate')
  assert.deepEqual(incoming.filter(e => e.route === 'listing').map(e => e.from), ['greedy.goal.list'])
  assert.deepEqual(incoming.filter(e => e.route === 'scores').map(e => e.from).sort(),
    ['greedy.goal.subtract', 'greedy.goal.union'])
  assert.equal(incoming.length, 3)
  assert.equal(new Set(prerequisites('prove').map(e => e.route)).size, 1)
  assert.deepEqual(prerequisites('prove').map(e => e.from).sort(),
    ['greedy.goal.borrow', 'greedy.goal.compare', 'greedy.goal.count', 'greedy.goal.expand'])
  assert(course.edges.some(e => e.from === 'greedy.goal.calculate' &&
    e.to === 'greedy.goal.prove' && e.kind === 'helpful'))
})

test('cards that give away the same solution share a family without sharing evidence', () => {
  const card = slug => course.cards.find(c => c.id === 'greedy.card.' + slug)
  const west = card('west')
  for (const slug of ['overlap', 'weighted', 'pair', 'integer']) {
    const sibling = card(slug)
    assert.equal(sibling.familyId, west.familyId)
    assert.notEqual(sibling.goalId, west.goalId)
  }
  assert.notEqual(card('papers').familyId, west.familyId)
  assert.notEqual(card('papers').goalId, west.goalId)
})

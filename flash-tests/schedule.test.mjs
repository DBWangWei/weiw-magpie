import test from 'node:test'
import assert from 'node:assert/strict'
import { memory, recall, queue } from '../src/flashcards/schedule.mjs'

const day = 86_400_000, minute = 60_000
const now = new Date(2026, 5, 14, 12).getTime()
const attempt = (cardId, at, rating = 'good', assisted = false) => ({
  id: [cardId, at, rating, assisted].join('/'), cardId, at, rating, assisted
})
const home = { id: 'home', courseId: 'bus', slide: 7, familyId: 'extra' }
const paper = { id: 'paper', courseId: 'search', slide: 4, familyId: 'extra' }
const proof = { id: 'proof', courseId: 'bus', slide: 10 }
const score = { id: 'score', courseId: 'bus', slide: 7 }
const archived = { id: 'archived', courseId: 'bus', slide: 7, archived: true }
const cards = Object.freeze([home, paper, proof, score, archived].map(Object.freeze))

test('unseen state and initial intervals are explicit', () => {
  const blank = memory([])
  assert.equal(blank.dueAt, 0)
  assert.equal(blank.reviews, 0)
  assert.equal(recall(blank, now), 0)
  for (const [grade, days] of [['hard', 1], ['good', 3], ['easy', 7]]) {
    const state = memory([attempt('home', now, grade)])
    assert.equal(state.stability, days)
    assert.equal(state.dueAt, now + days * day)
    assert.equal(state.independent, 1)
    assert.equal(state.lastAt, now)
  }
})

test('hints and misses require a short retry with no unaided credit', () => {
  const success = attempt('home', now - 7 * day, 'easy')
  for (const retry of [attempt('home', now, 'again'), attempt('home', now, 'easy', true)]) {
    const state = memory([success, retry], 85)
    assert.equal(state.dueAt, now + 10 * minute)
    assert.equal(state.reviews, 2)
    assert.equal(state.independent, 1)
    assert.ok(state.stability < memory([success]).stability)
    assert.deepEqual(queue(cards, [success, retry], { now: state.dueAt - 1, dailyLimit: 0 }), [])
    assert.deepEqual(queue(cards, [success, retry], { now: state.dueAt, dailyLimit: 0 }), [home])
  }
})

test('target changes affect due time without changing difficulty or stability', () => {
  const history = [attempt('home', now - 4 * day), attempt('home', now)]
  const baseline = memory(history)
  assert.equal(recall(baseline, now - day), 1)
  assert.equal(recall(baseline, now), 1)
  assert.ok(recall(baseline, now + 8 * day) < recall(baseline, now + day))
  for (const target of [80, 90, 97]) {
    const state = memory(history, target)
    assert.ok(Math.abs(recall(state, state.dueAt) - target / 100) < 1e-8)
    assert.equal(state.difficulty, baseline.difficulty)
    assert.equal(state.stability, baseline.stability)
  }
  assert.ok(memory(history, 80).dueAt > memory(history, 97).dueAt)
  for (const invalid of [NaN, 0, 100]) assert.throws(() => memory(history, invalid), RangeError)
})

test('actual delays and repeated difficulty influence growth, with bounded extremes', () => {
  const first = { ...attempt('home', now), id: 'a' }
  const later = (delay, rating = 'good') => memory([first, attempt('home', now + delay, rating)])
  assert.equal(later(0, 'easy').stability, memory([first]).stability)
  assert.ok(later(5 * day).stability > later(3 * day).stability)
  assert.ok(later(3 * day).stability > later(minute).stability)
  assert.ok(later(day, 'hard').stability < later(day, 'easy').stability)
  assert.equal(later(1000 * day).stability, later(6 * day).stability)
  for (const rating of ['hard', 'easy', 'again']) {
    const events = Array.from({ length: 100 }, (_, i) => attempt('home', now + i * 40 * day, rating))
    const state = memory(events)
    assert.ok(state.difficulty >= 1 && state.difficulty <= 10)
    assert.ok(state.stability > 0 && state.stability <= 3650)
    assert.ok(Number.isSafeInteger(state.dueAt))
  }
})

test('a shuffled sync and repeated IDs replay identically without mutating the inputs', () => {
  const earlier = attempt('home', now - day, 'again')
  const a = { ...attempt('home', now), id: 'a' }
  const b = { ...attempt('home', now, 'hard'), id: 'b' }
  const shuffled = Object.freeze([b, earlier, a, { ...b }].map(Object.freeze))
  assert.deepEqual(memory(shuffled), memory([earlier, a, b]))
  assert.equal(memory(shuffled).reviews, 3)
  assert.deepEqual(queue(cards, shuffled, { now, dailyLimit: 2 }), [proof, score])
})

test('overdue cards precede new cards, including with a zero new-card limit', () => {
  const events = [attempt('score', now - 9 * day), attempt('proof', now - 3 * day),
    attempt('archived', now - 12 * day)]
  assert.deepEqual(queue(cards, events, { now }), [score, proof, home])
  assert.deepEqual(queue(cards, events, { now, dailyLimit: 0 }), [score, proof])
  assert.deepEqual(queue(cards, events, { now, courseId: 'bus', slide: 7 }), [score, home])
  assert.deepEqual(queue(cards, events, { now, retention: 80 }), [score, home])
  assert.deepEqual(queue(cards, events, { now, courseId: 'search' }), [paper])
})

test('a global daily limit counts only first exposure, even on a filtered view', () => {
  const events = [attempt('paper', now - minute, 'again'), attempt('paper', now),
    attempt('score', now - 4 * day), attempt('score', now)]
  assert.deepEqual(queue(cards, events, { now, courseId: 'bus', dailyLimit: 1 }), [])
  assert.deepEqual(queue(cards, events, { now, courseId: 'bus', dailyLimit: 2 }), [proof])
  assert.deepEqual(queue(cards, [], { now, dailyLimit: 2 }), [home, proof])
})

test('siblings wait until local midnight while retaining their original due date', () => {
  const midnight = new Date(2026, 2, 9, 0).getTime()
  const previous = attempt('home', midnight - 8 * day)
  const events = [previous, attempt('paper', midnight - 1)]
  assert.deepEqual(queue(cards, events, { now: midnight - 1, dailyLimit: 1 }), [])
  assert.deepEqual(queue(cards, events, { now: midnight, dailyLimit: 1 }), [home, proof])
  assert.equal(memory([previous]).dueAt, midnight - 5 * day)
})

test('a due sibling outranks a fresh sibling regardless of author order', () => {
  const events = [attempt('paper', now - 8 * day)]
  assert.deepEqual(queue(cards, events, { now, dailyLimit: 1 }), [paper, proof])
  assert.deepEqual(queue(cards, events, { now, dailyLimit: 0 }), [paper])
  const both = [...events, attempt('home', now - 6 * day)]
  assert.deepEqual(queue(cards, both, { now, dailyLimit: 0 }), [paper])
})

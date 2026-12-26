import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { request } from 'node:http'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DatabaseSync } from 'node:sqlite'
import { openLibrary } from '../library/database.mjs'
import { companion } from '../library/server.mjs'
import { course } from '../src/flashcards/course.mjs'
import { ancestors, groups } from '../src/flashcards/graph.mjs'
import { packageOf, tables, transition } from '../src/flashcards/model.mjs'

const workshop = JSON.parse(readFileSync(new URL('../library/search-workshop.json', import.meta.url), 'utf8'))
const at = Date.UTC(2025, 5, 1, 9)
const actor = 'Teacher'
const west = 'greedy.card.west'
const gain = 'greedy.concept.gain'
const increment = 'retrieval.concept.increment'

function review(id, learner = 'Ada', extra = {}) {
  return { type: 'review', event: {
    id, learner, cardId: west, at, rating: 'good', assisted: false,
    confidence: 'medium', scheduler: 'adaptive-1', ...extra
  } }
}

// Every connection, replica and HTTP server uses only this test's private directory.
function sandbox(t) {
  const dir = mkdtempSync(join(tmpdir(), 'magpie-test-'))
  const connections = new Set()
  t.after(() => {
    for (const db of connections) db.close()
    rmSync(dir, { recursive: true, force: true })
  })
  function connect(name = 'current.sqlite', open = openLibrary) {
    const db = open(join(dir, name))
    connections.add(db)
    return db
  }
  function close(db) {
    db.close()
    connections.delete(db)
  }
  const sql = () => connect('current.sqlite', file => new DatabaseSync(file))
  return { dir, connect, close, sql }
}

function commit(db, cmd) {
  const before = db.read()
  const after = db.apply(before.version, cmd)
  assert.deepEqual(after, transition(before, cmd))
  assert.deepEqual(db.read(), after)
  return after
}

test('the seed, learner-specific attempts and archived cards survive a cold restart', t => {
  const { connect, close, sql } = sandbox(t)
  const db = connect()
  const seed = packageOf(course)
  for (const table of tables) assert.deepEqual(db.read()[table], seed[table])
  const first = review('review-1')
  const seen = commit(db, first)
  assert.deepEqual(commit(db, structuredClone(first)), seen)
  assert.throws(() => db.apply(seen.version, review('review-1', 'Bo')), /duplicate/i)
  assert.deepEqual(db.read(), seen)
  commit(db, review('review-2', 'Bo', { assisted: true, rating: 'hard' }))
  const saved = commit(db, { type: 'archive', id: west, value: true })
  close(db)
  const reopened = connect()
  assert.deepEqual(reopened.read(), saved)
  const rows = sql().prepare('SELECT id, assisted FROM events WHERE learner = ? AND card_id = ?')
  assert.deepEqual({ ...rows.get('Ada', west) }, { id: 'review-1', assisted: 0 })
  assert.deepEqual({ ...rows.get('Bo', west) }, { id: 'review-2', assisted: 1 })
  const restored = commit(reopened, { type: 'archive', id: west, value: false })
  assert.deepEqual(restored.events, saved.events)
})

test('a new concept, goal, card and quoted source remain connected after export and reimport', t => {
  const { connect, sql } = sandbox(t)
  const db = connect()
  const concept = {
    id: 'my.concept', name: 'Redundant coverage', aliases: ['重复覆盖'], domain: 'Coverage',
    definition: 'Previously served homes that another stop also reaches.'
  }
  const goal = {
    id: 'my.goal', conceptId: concept.id, name: 'Count the overlap',
    rubric: 'Identify the homes served by both stops and state their count.'
  }
  const card = {
    ...course.cards.find(c => c.id === west),
    id: 'my.card', goalId: goal.id, familyId: 'my.family',
    prompt: 'Middle serves 2–5 and West serves 1–3. Which homes are in both sets?',
    answer: 'Homes 2 and 3. Two homes overlap.',
    hint: 'Look at one home at a time.'
  }
  const created = commit(db, { type: 'create', concept, goal, card })
  assert.deepEqual(created.cards.at(-1), card)
  const snapshot = commit(db, review('my-review', 'Ada', { cardId: card.id }))
  const restored = commit(connect('new.sqlite'), { type: 'import', data: snapshot })
  for (const table of tables) assert.deepEqual(restored[table], snapshot[table])
  const joined = sql().prepare(`
    SELECT c.id, c.slide, c.cue, e.learner
    FROM aliases a
      JOIN goals g ON g.concept_id = a.concept_id
      JOIN cards c ON c.goal_id = g.id
      JOIN events e ON e.card_id = c.id
    WHERE a.label = ?
  `).get('重复覆盖')
  assert.deepEqual({ ...joined }, { id: card.id, slide: card.slide, cue: card.cue, learner: 'Ada' })
})

test('two writers cannot overwrite each other with a stale revision', t => {
  const { connect } = sandbox(t)
  const first = connect(), second = connect()
  const revision = second.read().version
  const saved = commit(first, review('first'))
  const later = review('second', 'Bo')
  assert.throws(() => second.apply(revision, later), { status: 409 })
  assert.deepEqual(second.read(), saved)
  const updated = commit(second, later)
  assert.deepEqual(first.read().events.map(e => e.id), ['first', 'second'])
  assert.deepEqual(first.read(), updated)
})

test('invalid commands and mid-transaction database failures cannot leave partial imports', t => {
  const { connect, sql } = sandbox(t)
  const db = connect()
  const before = db.read()
  const tryBad = (cmd, message) => {
    assert.throws(() => db.apply(before.version, cmd), message)
    assert.deepEqual(db.read(), before)
  }
  tryBad(review('unlinked', 'Ada', { cardId: 'missing' }), /unknown card/i)
  tryBad({ type: 'archive', id: west, value: 'true' }, /archive/i)
  tryBad({ type: 'archive', id: west }, /archive/i)
  tryBad({ type: 'unknown' }, /unknown/i)
  const changed = structuredClone(before)
  changed.cards[0].answer = 'Different answer on the same ID'
  tryBad({ type: 'import', data: changed }, /conflict/i)

  // Simulate a storage failure after the course, concepts and aliases have been written.
  const raw = sql()
  const count = () => raw.prepare('SELECT count(*) AS n FROM aliases').get().n
  const aliases = count()
  raw.exec("CREATE TRIGGER fail_insert BEFORE INSERT ON cards BEGIN SELECT RAISE(ABORT, 'simulated failure'); END")
  tryBad({ type: 'import', data: workshop }, /simulated failure/)
  assert.equal(count(), aliases)
  raw.exec('DROP TRIGGER fail_insert')
  commit(db, { type: 'import', data: workshop })
  assert.ok(count() > aliases)
  assert.deepEqual(raw.prepare('PRAGMA foreign_key_check').all(), [])
})

test('bilingual lookup preserves separate identities and undo preserves both review histories', t => {
  const { connect, close, sql } = sandbox(t)
  const db = connect()
  commit(db, { type: 'import', data: workshop })
  commit(db, review('west-review'))
  const before = commit(db, review('search-review', 'Ada', {
    cardId: workshop.cards[0].id, assisted: true, at: at + 1000
  }))
  const select = sql().prepare('SELECT concept_id FROM aliases WHERE label = ? ORDER BY concept_id')
  for (const label of ['边际增益', 'MARGINAL GAIN']) {
    assert.deepEqual(select.all(label).map(r => r.concept_id), [gain, increment])
  }
  const decide = (id, relation) => commit(db, {
    type: 'decide', decision: { id, relation, a: gain, b: increment, actor, at, reason: 'Reviewed both definitions' }
  })
  const canonical = state => groups(state.concepts, state.decisions).get(increment)
  assert.equal(canonical(before), increment)
  assert.equal(canonical(decide('approved', 'same')), gain)
  const after = decide('withdrawn', 'undo')
  close(db)
  const reloaded = connect().read()
  assert.deepEqual(reloaded, after)
  assert.equal(canonical(reloaded), increment)
  assert.deepEqual(reloaded.decisions.map(d => d.relation), ['same', 'undo'])
  for (const table of ['cards', 'goals', 'concepts', 'events']) {
    assert.deepEqual(reloaded[table], before[table])
  }
})

test('competing concept edits require an explicit decision instead of last-writer-wins', t => {
  const { connect } = sandbox(t)
  const current = connect(), offline = connect('offline.sqlite')
  const edit = (db, relation) => {
    commit(db, { type: 'import', data: workshop })
    return commit(db, { type: 'decide', decision: {
      id: 'editor.' + relation, actor, at, a: gain, b: increment, relation,
      reason: 'Offline review of the two objectives'
    } })
  }
  const local = edit(current, 'same')
  const remote = edit(offline, 'related')
  assert.throws(() => current.apply(local.version, { type: 'import', data: remote }), /conflict/i)
  assert.deepEqual(current.read(), local)
  assert.deepEqual(offline.read(), remote)
})

test('the upstream view follows required links and the model rejects blocked cycles atomically', t => {
  const { connect, sql } = sandbox(t)
  const db = connect()
  const before = db.read()
  const goal = 'greedy.goal.prove'
  const raw = sql()
  const query = raw.prepare('SELECT foundation FROM upstream WHERE target = ? ORDER BY foundation')
  const sources = () => query.all(goal).map(row => row.foundation)
  assert.deepEqual(sources(), ancestors(goal, before.edges).sort())
  assert.ok(sources().includes('greedy.goal.state'))
  assert.ok(!sources().includes('greedy.goal.calculate'))
  const edge = {
    id: 'reverse', from: goal, to: 'greedy.goal.order', kind: 'requires',
    route: 'test', evidence: 'A reverse link would make the proof depend on itself.'
  }
  assert.throws(() => db.apply(before.version, {
    type: 'link', edge, actor, at, changeId: 'rejected'
  }), /cycle/i)
  assert.deepEqual(db.read(), before)
  assert.deepEqual(sources(), ancestors(goal, before.edges).sort())
})

test('an alternative route can enter a loop without making any goal its own ancestor', t => {
  const { connect, sql } = sandbox(t)
  const db = connect()
  // Calculation can also start from union and subtraction, bypassing listing.
  const edge = {
    id: 'return-via-calculation', kind: 'requires', route: 'reverse-example',
    from: 'greedy.goal.calculate', to: 'greedy.goal.list',
    evidence: 'Reconstruct the list after finding the size of the change.'
  }
  const after = commit(db, { type: 'link', edge, actor, at, changeId: 'return' })
  const query = sql().prepare('SELECT foundation FROM upstream WHERE target = ? ORDER BY foundation')
  for (const { id } of after.goals) {
    const upstream = query.all(id).map(row => row.foundation)
    assert.deepEqual(upstream, ancestors(id, after.edges).sort(), id)
    assert.ok(!upstream.includes(id), id)
  }
  // Without the alternative score route the remaining loop is blocked.
  const bridge = after.edges.find(e => e.to === edge.from && e.route === 'scores')
  const remaining = commit(db, { type: 'unlink', id: bridge.id, actor, at, changeId: 'remove-first' })
  const last = remaining.edges.find(e => e.to === edge.from && e.route === 'scores')
  assert.throws(() => db.apply(remaining.version, {
    type: 'unlink', id: last.id, actor, at, changeId: 'remove-last'
  }), /cycle/i)
  assert.deepEqual(db.read(), remaining)
})

test('backups merge idempotently and an old snapshot cannot restore a removed link', t => {
  const { connect } = sandbox(t)
  const db = connect()
  commit(db, { type: 'import', data: workshop })
  commit(db, review('e1'))
  const edge = {
    id: 'transfer-test', from: 'greedy.goal.list', to: 'retrieval.goal.count',
    kind: 'helpful', route: 'transfer', evidence: 'The search example reuses the operation of set difference.'
  }
  const older = commit(db, { type: 'link', edge, actor, at, changeId: 'new-link' })
  const updated = commit(db, { type: 'unlink', id: edge.id, actor, at, changeId: 'remove-link' })
  // A deletion in a backup should identify the exact link the editor removed.
  const corrupted = structuredClone(updated)
  corrupted.edgeLog.at(-1).edge.from = 'greedy.goal.union'
  const replica = connect('replica.sqlite')
  const first = commit(replica, { type: 'import', data: older })
  assert.throws(() => replica.apply(first.version, { type: 'import', data: corrupted }))
  assert.deepEqual(replica.read(), first)
  for (const snapshot of [updated, updated, older]) {
    const restored = commit(replica, { type: 'import', data: JSON.parse(JSON.stringify(snapshot)) })
    for (const table of tables) assert.deepEqual(restored[table], updated[table])
  }
})

function call(port, path, { method = 'GET', headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const req = request({ host: '127.0.0.1', port, path, method, headers, agent: false }, response => {
      let text = ''
      response.setEncoding('utf8')
      response.on('data', chunk => { text += chunk })
      response.on('error', reject)
      response.on('end', () => resolve({ status: response.statusCode, headers: response.headers, text }))
    })
    req.on('error', reject)
    req.end(body)
  })
}

test('companion serves only a local reader and accepts authenticated same-origin writes', async t => {
  const { dir } = sandbox(t)
  const reader = join(dir, 'reader.html')
  writeFileSync(reader, '<!doctype html><meta name="reader-library" content="">')
  const server = companion({ reader, filename: join(dir, 'http.sqlite') })
  server.listen(0, '127.0.0.1')
  try {
    await once(server, 'listening')
    const { address, port } = server.address()
    assert.equal(address, '127.0.0.1')
    const api = options => call(port, '/api/library', options)
    const page = await call(port, '/')
    assert.equal(page.status, 200)
    assert.equal(page.headers['cache-control'], 'no-store')
    const token = page.text.match(/name="reader-library" content="([^"]+)"/)?.[1]
    assert.ok(token)
    const credential = { 'x-reader-library': token }
    assert.equal((await call(port, '/', { headers: { host: 'example.invalid' } })).status, 403)
    assert.equal((await call(port, '/unknown')).status, 404)
    assert.equal((await api()).status, 403)
    assert.equal((await api({ headers: { 'x-reader-library': 'wrong' } })).status, 403)
    assert.equal((await api({ headers: { ...credential, 'sec-fetch-site': 'cross-site' } })).status, 403)
    const get = async () => {
      const response = await api({ headers: credential })
      assert.equal(response.status, 200)
      assert.equal(response.headers['access-control-allow-origin'], undefined)
      return JSON.parse(response.text)
    }
    const initial = await get()
    const payload = JSON.stringify({ version: initial.version, command: review('http-event') })
    const post = (override, body = payload) => api({
      method: 'POST', body, headers: {
        ...credential, origin: 'http://127.0.0.1:' + port, 'content-type': 'application/json', ...override
      }
    })
    assert.equal((await post({ origin: 'https://example.invalid' })).status, 403)
    assert.equal((await post({ origin: 'null' })).status, 403)
    assert.equal((await post({ 'content-type': 'text/plain' })).status, 403)
    assert.equal((await post({}, '{')).status, 400)
    assert.deepEqual(await get(), initial)
    assert.equal((await post()).status, 200)
    assert.equal((await post()).status, 409)
    assert.deepEqual((await get()).events, [review('http-event').event])
  } finally {
    await new Promise(resolve => server.close(resolve))
  }
})

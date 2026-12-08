import assert from 'node:assert/strict'
import { test } from 'node:test'
import { SOFT_DRINK, type Activity, type DB } from '../types.ts'
import { span } from '../utils/date.ts'
import { dayStats, effStatus, goalStreak, goalValue, isMet, overlaps, weightChange } from './calc.ts'
import { freshDb, migrate, parseUsers, userKey } from './storage.ts'

const act = (p: Partial<Activity>): Activity => ({ id: Math.random().toString(), date: '2026-01-10', name: 'x', status: 'pending', ...p })

test('time spans handle midnight and reject equal times', () => {
  assert.equal(span('23:00', '07:00'), 480)
  assert.equal(span('09:00', '10:30'), 90)
  assert.equal(span('09:00', '09:00'), undefined)
})

test('pending items become missed only after their planned end', () => {
  const a = act({ plannedStart: '22:00', plannedEnd: '01:00' })
  assert.equal(effStatus(a, '2026-01-10T23:59'), 'pending')
  assert.equal(effStatus(a, '2026-01-11T01:01'), 'missed')
})

test('day stats: overnight sleep counts for the wake-up day, missing data stays undefined', () => {
  const db: DB = freshDb()
  const sleep = db.categories.find(c => c.kind === 'sleep')!
  db.activities = [
    act({ categoryId: sleep.id, actualStart: '23:00', actualEnd: '07:00', status: 'completed' }),
    act({ date: '2026-01-11', plannedStart: '08:00', plannedEnd: '09:00', status: 'completed' }),
    act({ date: '2026-01-11', plannedStart: '20:00', plannedEnd: '21:00' }), // still in the future
  ]
  const d = dayStats(db, '2026-01-11', '2026-01-11T12:00')
  assert.equal(d.sleepMin, 480)
  assert.equal(d.activeMin, 60)
  assert.equal(d.productivity, 100) // future item not counted yet
  assert.equal(d.waterMl, undefined)
  assert.equal(dayStats(db, '2026-01-10', '2026-01-11T12:00').sleepMin, undefined)
})

test('overlap detection', () => {
  const a = act({ plannedStart: '09:00', plannedEnd: '10:00' })
  assert.equal(overlaps([a], act({ plannedStart: '09:30', plannedEnd: '11:00' })).length, 1)
  assert.equal(overlaps([a], act({ plannedStart: '10:00', plannedEnd: '11:00' })).length, 0)
})

test('goals read from entries and respect direction and units', () => {
  const db = freshDb()
  const walk = db.categories.find(c => c.name === 'Walking')!
  db.activities = [act({ categoryId: walk.id, actualStart: '06:00', actualEnd: '06:45', status: 'completed' })]
  const g = { ...db.goals[0], source: `category:${walk.id}`, unit: 'h', target: 0.5 }
  assert.equal(goalValue(db, g, '2026-01-10', '2026-01-10'), 0.75)
  assert.equal(isMet(g, 0.75), true)
  assert.equal(isMet({ ...g, direction: 'atMost' }, 0.75), false)
  assert.equal(isMet(g, undefined), false)
})

test('drink goals count servings of one type; a day without one meets an "at most 0" limit', () => {
  const db = freshDb()
  db.foods = [
    { id: 'c', date: '2026-01-08', name: 'Coke', meal: 'lunch', drink: 'Soft drink' },
    { id: 't', date: '2026-01-09', name: 'Tea', meal: 'breakfast', drink: 'Tea' },
  ]
  const g = { ...db.goals[0], source: 'drink:Soft drink', unit: 'drinks', target: 0, direction: 'atMost' as const, startDate: '2026-01-01' }
  assert.equal(goalValue(db, g, '2026-01-08', '2026-01-08'), 1)
  assert.equal(goalValue(db, g, '2026-01-09', '2026-01-09'), 0) // tea is another type
  assert.equal(isMet(g, 0), true)
  assert.equal(goalStreak(db, g, '2026-01-11'), 3) // 9th to 11th
  assert.equal(goalStreak(db, g, '2026-01-08'), 7) // unmet today doesn't break it; stops at the start date
})

test('cool drink names are recognised, other foods and drinks are not', () => {
  for (const n of ['cooldrink', 'Cool drinks', 'coolings', 'Coca-Cola', 'Diet Coke', 'Thums Up', 'pepsi 500ml', '7up', 'Mountain Dew'])
    assert.ok(SOFT_DRINK.test(n), n)
  for (const n of ['Chocolate', 'Masala tea', 'Coconut water', 'Buttermilk', 'stinging nettle soup'])
    assert.ok(!SOFT_DRINK.test(n), n)
})

test('streaks skip an unfinished today for "at least" goals', () => {
  const db = freshDb()
  db.water = [{ id: '1', date: '2026-01-09', time: '10:00', ml: 3000 }, { id: '2', date: '2026-01-10', time: '10:00', ml: 3200 }]
  const g = { ...db.goals[0], startDate: '2026-01-01' } // drink 3000 ml a day
  assert.equal(goalStreak(db, g, '2026-01-11'), 2)
  assert.equal(goalStreak(db, g, '2026-01-10'), 2)
  assert.equal(goalStreak(db, g, '2026-01-12'), 0)
})

test('weekly weight change compares against the weigh-in a week earlier', () => {
  const db = freshDb()
  db.weights = [{ id: '1', date: '2026-01-01', kg: 80 }, { id: '2', date: '2026-01-05', kg: 79.5 }, { id: '3', date: '2026-01-09', kg: 79 }]
  assert.equal(weightChange(db, 7), -1)
})

test('import validation rejects bad data and fills missing lists', () => {
  assert.throws(() => migrate({ foo: 1 }), /not a LifeOS/)
  assert.throws(() => migrate({ version: 99 }), /newer/)
  assert.throws(() => migrate({ version: 1, water: [{ id: 'a', date: '2026-01-01' }] }), /needs all of/)
  const d = migrate({ version: 1, water: [{ id: 'a', date: '2026-01-01', ml: 250 }] })
  assert.deepEqual(d.activities, [])
  assert.equal(d.settings.weightUnit, 'kg')
})

test('damaged user list falls back to the original user, who keeps the original data key', () => {
  const original = { active: 'default', list: [{ id: 'default', name: 'Me' }] }
  assert.deepEqual(parseUsers(null), original)
  assert.deepEqual(parseUsers('{bad'), original)
  assert.deepEqual(parseUsers('{"active":"a","list":[]}'), original)
  assert.equal(parseUsers('{"active":"gone","list":[{"id":"a","name":"A"}]}').active, 'a')
  assert.equal(userKey('default'), 'lifeos')
  assert.equal(userKey('a'), 'lifeos:a')
})

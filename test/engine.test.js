import test from 'node:test'
import assert from 'node:assert/strict'
import { ist, chartTime, tatkalTime, findRate, cancelCosts, assess, verdictFor } from '../engine/index.js'

const trip = { train: '12137', date: '2026-12-20', time: '18:30', cls: 'SL', wl: 35, fare: 600, pax: 2 }
const now = ist('2026-12-15', '12:00')

test('chart: evening train is charted 10 hours before', () => assert.equal(chartTime(ist('2026-12-20', '18:30')), ist('2026-12-20', '08:30')))
test('chart: morning train is charted by 8 PM the day before', () => {
  for (const t of ['05:01', '06:00', '14:00']) assert.equal(chartTime(ist('2026-12-20', t)), ist('2026-12-19', '20:00'), t)
})
test('chart: edges fall on the 10-hour rule', () => {
  assert.equal(chartTime(ist('2026-12-20', '05:00')), ist('2026-12-19', '19:00'))
  assert.equal(chartTime(ist('2026-12-20', '14:01')), ist('2026-12-20', '04:01'))
  assert.equal(chartTime(ist('2026-12-20', '00:10')), ist('2026-12-19', '14:10'))
})
test('tatkal: AC at 10, non-AC at 11, the day before', () => {
  assert.equal(tatkalTime(ist('2026-12-20', '18:30'), 'SL'), ist('2026-12-19', '11:00'))
  assert.equal(tatkalTime(ist('2026-12-20', '00:10'), '3A'), ist('2026-12-19', '10:00'))
  assert.equal(tatkalTime(ist('2027-01-01', '09:00'), 'CC'), ist('2026-12-31', '10:00'))
})
test('deck example: WL 35 Sleeper, five days out', () => {
  const r = assess(trip, now)
  assert.deepEqual([r.rate.travel[0], r.rate.berth[0], r.rate.n], [58, 8, 148])
  assert.equal(r.verdict, 'even'); assert.equal(r.stage, 'early')
  assert.equal(r.times.planB, ist('2026-12-19', '10:30'))
})
test('thin cells fall back to the nearest window and say so', () => {
  const r = findRate({ list: 'GNWL', cls: '3A', wl: 25, daysLeft: 20 })
  assert.equal(r.exact, false); assert.equal(r.daysFrom, 7)
})
test('no data gives no number', () => {
  assert.equal(findRate({ list: 'PQWL', cls: 'CC', wl: 4, daysLeft: 5 }), null)
  assert.equal(verdictFor(null), 'unknown')
})
test('refund slabs and cut-offs', () => {
  const c = cancelCosts({ departMs: ist('2026-12-20', '18:30'), cls: 'SL', fare: 600, pax: 2 })
  assert.deepEqual(c.confirmed.map(x => x.lose), [240, 300, 600, 1200])
  assert.equal(c.confirmed[1].until, ist('2026-12-19', '18:30'))
  assert.equal(c.confirmed[2].until, ist('2026-12-20', '10:30'))
  assert.equal(c.waitlisted.lose, 120)
  const ac = cancelCosts({ departMs: ist('2026-12-20', '18:30'), cls: '3A', fare: 400, pax: 1 })
  assert.equal(ac.confirmed[1].lose, 189) // minimum charge 180 + 5%
  assert.equal(ac.waitlisted.lose, 63)
})
test('stages move with the clock', () => {
  const at = (d, t) => assess(trip, ist(d, t)).stage
  assert.equal(at('2026-12-19', '10:29'), 'early'); assert.equal(at('2026-12-19', '10:30'), 'decideNow')
  assert.equal(at('2026-12-19', '11:00'), 'tatkalOpen'); assert.equal(at('2026-12-20', '08:30'), 'charted')
  assert.equal(assess(trip, ist('2026-12-20', '09:00')).rate, null)
})
test('bad input names the field', () => {
  for (const [k, v] of [['train', '12'], ['date', '2026-02-31'], ['time', '25:00'], ['cls', 'XX'], ['cls', 'toString'], ['wl', 0], ['wl', 2.5], ['pax', 9], ['boardTime', '10:00'], ['date', '2026-12-01']])
    assert.throws(() => assess({ ...trip, [k]: v }, now), e => e.field === k, k + '=' + v)
})

import { rushFor, adjust, pace, nearby } from '../engine/rush.js'
test('rush: quiet weekday, weekend, festival, festival weekend', () => {
  const lv = d => rushFor(d).level
  assert.equal(lv('2027-02-02'), 0); assert.equal(lv('2027-02-05'), 1)
  assert.equal(lv('2026-12-22'), 2); assert.equal(lv('2026-12-20'), 3); assert.equal(lv('2027-03-22'), 3)
  assert.deepEqual(rushFor('2026-12-20').reasons, ['newyear', 'weekend'])
})
test('rush moves the estimate in one direction and stays inside the measured range', () => {
  for (const r of [[58, 40, 74], [4, 1, 15], [100, 84, 100], [0, 0, 26]]) {
    const v = [0, 1, 2, 3].map(l => adjust(r, l))
    assert.ok(v.every((x, i) => x >= r[1] && x <= r[2] && (!i || x <= v[i - 1])), v.join()); assert.equal(v[2], r[0])
  }
})
test('the same ticket gives a different answer by date', () => {
  const on = date => assess({ ...trip, date }, ist(date, '12:00') - 5 * 864e5).estimate.travel
  assert.equal(on('2026-12-20'), 49); assert.equal(on('2027-02-02'), 66)
})
test('every rate, at every rush level, keeps berth at or below travel', () => {
  for (const cls of ['SL', '3A', '3E', '2A', '1A', 'CC', '2S']) for (const wl of [3, 8, 15, 25, 40, 60, 100, 150]) {
    const r = assess({ ...trip, cls, wl }, now); if (r.estimate) for (const s of r.estimate.scenarios) assert.ok(s.berth <= s.travel, cls + wl)
  }
})
test('pace needs half a day of records', () => {
  const t0 = ist('2026-12-15', '12:00'), D = 864e5
  assert.equal(pace([{ wl: 35, at: t0 }, { wl: 30, at: t0 + 6e4 }], t0 + 5 * D), null)
  assert.deepEqual(pace([{ wl: 35, at: t0 }, { wl: 27, at: t0 + 2 * D }], t0 + 5 * D), { perDay: 4, atChart: 15 })
  assert.equal(pace([{ wl: 10, at: t0 }, { wl: 2, at: t0 + D }], t0 + 5 * D).atChart, 0)
})
test('nearby dates skip the past', () => assert.equal(nearby('2026-12-16', '2026-12-15')[0].date, '2026-12-15'))
import { between, stopsOf } from '../server/timetable.js'
test('route: waitlist types are compared for the same ticket', () => {
  const r = assess({ ...trip, wl: 15, date: '2027-01-12', from: 'CSTM', to: 'NDLS' }, ist('2027-01-07', '12:00'))
  assert.deepEqual(r.byList.map(x => [x.list, x.travel]), [['GNWL', 76], ['RLWL', 45], ['PQWL', 47]])
})
test('route: trains between two stations run the right way', () => {
  const out = between('CSTM', 'NDLS'); assert.ok(out.some(x => x.number === '12137'))
  assert.ok(out.some(x => x.number === '12951' && x.from === 'BCT'))
  for (const x of out) { const s = stopsOf(x.number).map(y => y.code); assert.ok(s.indexOf(x.from) >= 0 && s.indexOf(x.from) < s.indexOf(x.to)) }
  assert.ok(!between('NDLS', 'CSTM').some(x => x.number === '12137'))
  assert.deepEqual(between('CSTM', 'CSTM'), []); assert.deepEqual(between('constructor', 'NDLS'), [])
})

test('booking window: no answer for dates that cannot be booked yet', () => {
  const at = ist('2026-12-18', '19:00')
  assert.throws(() => assess({ ...trip, date: '2027-02-17' }, at), e => e.field === 'date' && e.opens === '2026-12-19')
  assert.equal(assess({ ...trip, date: '2027-02-16' }, at).trip.date, '2027-02-16')
})

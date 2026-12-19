import test from 'node:test'
import assert from 'node:assert/strict'
import app from '../server/app.js'
const day = n => new Date(Date.now() + 5.5 * 36e5 + n * 864e5).toISOString().slice(0, 10)
const trip = { train: '12137', date: day(6), time: '18:30', cls: 'SL', wl: 35 }
test('api', async t => {
  const srv = app.listen(0); const base = `http://localhost:${srv.address().port}/api`
  const post = (p, b) => fetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) })
  t.after(() => srv.close())
  await t.test('train lookup', async () => {
    assert.equal((await (await fetch(base + '/trains/12137')).json()).name, 'Punjab Mail')
    for (const n of ['99999', 'constructor']) assert.equal((await fetch(base + '/trains/' + n)).status, 404)
  })
  await t.test('check', async () => {
    const r = await post('/check', trip); assert.equal(r.status, 200); assert.equal((await r.json()).rate.travel[0], 58)
    const bad = await post('/check', { ...trip, wl: 'abc' }); assert.equal(bad.status, 400); assert.equal((await bad.json()).field, 'wl')
    assert.equal((await post('/check', [])).status, 400)
  })
  await t.test('records stay with their own train, date and class', async () => {
    await post('/records', trip); await post('/records', { ...trip, wl: 28 }); await post('/records', { ...trip, cls: '3A' })
    const r = await (await fetch(`${base}/records?train=12137&date=${trip.date}&cls=SL&list=GNWL`)).json()
    assert.deepEqual(r.records.map(x => x.wl), [35, 28])
  })
  await t.test('results only after the chart', async () => assert.equal((await post('/outcomes', { ...trip, result: 'rac', checkedAt: Date.now() })).status, 400))
})

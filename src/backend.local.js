// The same answers as server/app.js, worked out in the browser. Used only by the single-file build.
import { assess, readTrip, chartTime, ist, InputError } from '../engine/index.js'
import * as timetable from '../server/timetable.js'
export const STANDALONE = true
const store = { get: () => { try { return JSON.parse(localStorage.getItem('pp.records')) || [] } catch { return [] } }, set: v => { try { localStorage.setItem('pp.records', JSON.stringify(v.slice(-500))) } catch { /* nothing is kept in private mode */ } } }
const key = t => [t.train, t.date, t.cls, t.list, t.from, t.to].join()
const reply = (status, data) => ({ ok: status < 400, status, json: async () => data })
export async function request(path, body) {
  const u = new URL(path, 'http://x'), q = Object.fromEntries(u.searchParams)
  try {
    if (u.pathname.startsWith('/trains/')) { const t = timetable.train(u.pathname.slice(8)); return t ? reply(200, t) : reply(404, { error: 'Train not in the timetable' }) }
    if (u.pathname === '/routes') return reply(200, { trains: timetable.between(q.from, q.to) })
    if (u.pathname === '/check') return reply(200, assess(body))
    if (u.pathname === '/records' && !body) { const k = key(readTrip({ ...q, time: '12:00', wl: 1 })); return reply(200, { records: store.get().filter(r => r.k === k), shared: false }) }
    if (u.pathname === '/records') { const t = readTrip(body); store.set([...store.get(), { k: key(t), wl: t.wl, at: Date.now() }]); return reply(201, { ok: true }) }
    if (u.pathname === '/outcomes') { const t = readTrip(body); if (Date.now() < chartTime(ist(t.date, t.time))) throw new InputError('result'); return reply(201, { ok: true }) }
  } catch (e) { if (e instanceof InputError) return reply(400, { error: e.message, field: e.field, opens: e.opens }); throw e }
  return reply(404, { error: 'Not found' })
}

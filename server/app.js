import express from 'express'
import * as timetable from './timetable.js'
import { assess, readTrip, findRate, chartTime, ist, InputError } from '../engine/index.js'
import { rushFor } from '../engine/rush.js'
import * as store from './store.js'

const app = express()
app.disable('x-powered-by')
app.set('trust proxy', 1)
app.use(express.json({ limit: '4kb' }))

// Light limit on writes so one visitor cannot flood the shared records.
const hits = new Map()
const limitWrites = (req, res, next) => {
  const now = Date.now(), h = hits.get(req.ip)
  if (hits.size > 5000) hits.clear()
  if (!h || now - h.t > 60_000) hits.set(req.ip, { t: now, n: 1 })
  else if (++h.n > 30) return res.status(429).json({ error: 'Too many requests. Try again in a minute.' })
  next()
}

app.get('/api/health', (_, res) => res.json({ ok: true, database: store.persistent ? 'mongodb' : 'memory' }))

app.get('/api/trains/:no', (req, res) => {
  const t = timetable.train(req.params.no)
  if (!t) return res.status(404).json({ error: 'Train not in the timetable' })
  res.json(t)
})

app.get('/api/routes', (req, res) => res.json({ trains: timetable.between(String(req.query.from), String(req.query.to)) }))

app.post('/api/check', (req, res) => res.json(assess(req.body)))

const key = t => ({ train: t.train, date: t.date, cls: t.cls, list: t.list, from: t.from, to: t.to })
app.get('/api/records', async (req, res) => {
  const t = readTrip({ ...req.query, time: '12:00', wl: 1 })
  res.json({ records: (await store.list('records', key(t))).map(({ wl, at }) => ({ wl, at })), shared: store.persistent })
})
app.post('/api/records', limitWrites, async (req, res) => {
  const t = readTrip(req.body)
  await store.add('records', { ...key(t), wl: t.wl, at: Date.now() })
  res.status(201).json({ ok: true, shared: store.persistent })
})

// After the chart: what really happened, next to what we forecast.
app.post('/api/outcomes', limitWrites, async (req, res) => {
  const t = readTrip(req.body), { result, checkedAt } = req.body
  if (!['berth', 'rac', 'none'].includes(result)) throw new InputError('result')
  const chartAt = chartTime(ist(t.date, t.time))
  if (Date.now() < chartAt) throw new InputError('result')
  if (!Number.isFinite(checkedAt) || checkedAt >= chartAt) throw new InputError('checkedAt')
  const rate = findRate({ ...t, daysLeft: (chartAt - checkedAt) / 864e5 })
  await store.add('outcomes', { ...key(t), wl: t.wl, result, forecast: rate?.travel[0] ?? null, rush: rushFor(t.date).level, at: Date.now() })
  res.status(201).json({ ok: true })
})

app.use('/api', (_, res) => res.status(404).json({ error: 'Not found' }))
app.use((err, _req, res, _next) => {
  if (err instanceof InputError) return res.status(400).json({ error: err.message, field: err.field, opens: err.opens })
  if (err.status && err.status < 500) return res.status(err.status).json({ error: 'Bad request' })
  console.error(err)
  res.status(500).json({ error: 'Something went wrong on our side. Try again.' })
})
export default app

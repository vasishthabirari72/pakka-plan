import rates from '../data/rates.js'
import { rushFor, adjust, nearby } from './rush.js'
import { BOOKING, CHART, TATKAL, REFUND, CLASSES, LISTS, CHECKED_ON } from './rules.js'

const MIN = 60_000, HOUR = 60 * MIN, DAY = 24 * HOUR
const IST = 5.5 * HOUR
const WINDOWS = [0, 1, 3, 7, 14]
export const PLAN_B_LEAD_MIN = 30

// All times are Indian Standard Time whatever the server's clock is set to.
export const ist = (date, time) => Date.parse(`${date}T${time}:00+05:30`)
const istMidnight = ms => Math.floor((ms + IST) / DAY) * DAY - IST

export function chartTime(startMs) {
  const mins = (startMs - istMidnight(startMs)) / MIN
  if (mins >= CHART.morningFrom && mins <= CHART.morningTo)
    return istMidnight(startMs) - DAY + CHART.eveningBeforeHour * HOUR
  return startMs - CHART.otherwiseHoursBefore * HOUR
}

export function tatkalTime(startMs, cls) {
  const hour = CLASSES[cls].ac ? TATKAL.acHour : TATKAL.nonAcHour
  return istMidnight(startMs) - TATKAL.daysBefore * DAY + hour * HOUR
}

export function findRate({ list, cls, wl, daysLeft }) {
  const at = WINDOWS.findLastIndex(d => daysLeft >= d)
  const near = rates.filter(r => r.list === list && r.cls === cls && r.enough && wl >= r.wlFrom && (r.wlTo === null || wl <= r.wlTo))
  if (at < 0 || !near.length) return null
  // Same class and WL band; if this time window has too few records, use the nearest one that has enough.
  const best = near.map(r => ({ r, gap: Math.abs(WINDOWS.indexOf(r.daysFrom) - at) })).sort((a, b) => a.gap - b.gap || b.r.n - a.r.n)[0]
  return { ...best.r, exact: best.gap === 0 }
}

export function verdictFor(rate, pct = rate?.travel[0]) {
  if (!rate) return 'unknown'
  const low = rate.travel[1]
  if (pct >= 70 && low >= 50) return 'good'
  if (pct < 35) return 'low'
  return 'even'
}

const round = n => Math.round(n)
export function cancelCosts({ departMs, cls, fare, pax }) {
  const tax = CLASSES[cls].ac ? 1 + REFUND.gst : 1
  const total = fare * pax
  let upper = null
  const confirmed = REFUND.slabs.map(({ moreThan, pct }) => {
    const until = moreThan === -Infinity ? departMs : departMs - moreThan * HOUR
    const charge = pct === 100 ? total : Math.min(total, Math.max(total * pct / 100, REFUND.flat[cls] * pax) * tax)
    const row = { from: upper, until, pct, lose: round(charge) }
    upper = until
    return row
  })
  return {
    waitlisted: { until: departMs - REFUND.waitlistMinutesBefore * MIN, lose: round(Math.min(total, REFUND.waitlistFee * pax * tax)) },
    confirmed
  }
}

export class InputError extends Error { constructor(field) { super('Check this field: ' + field); this.field = field } }

export function readTrip(b = {}) {
  const need = (ok, field) => { if (!ok) throw new InputError(field) }
  const isDate = v => typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) && !Number.isNaN(Date.parse(v)) && new Date(v).toISOString().startsWith(v)
  const isTime = v => typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v)
  const whole = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi
  const t = { train: String(b.train ?? '').trim(), date: b.date, time: b.time, cls: b.cls, list: b.list || 'GNWL', wl: Number(b.wl), pax: Number(b.pax || 1), fare: Number(b.fare || 0), boardDate: b.boardDate || b.date, boardTime: b.boardTime || b.time, from: String(b.from || ''), to: String(b.to || '') }
  need(/^[A-Z]{0,6}$/.test(t.from), 'from'); need(/^[A-Z]{0,6}$/.test(t.to), 'to')
  need(/^\d{5}$/.test(t.train), 'train'); need(isDate(t.date), 'date'); need(isTime(t.time), 'time')
  need(Object.hasOwn(CLASSES, t.cls), 'cls'); need(LISTS.includes(t.list), 'list'); need(whole(t.wl, 1, 999), 'wl')
  need(whole(t.pax, 1, 6), 'pax'); need(t.fare >= 0 && t.fare <= 20000, 'fare')
  need(isDate(t.boardDate), 'boardDate'); need(isTime(t.boardTime), 'boardTime')
  const start = ist(t.date, t.time), board = ist(t.boardDate, t.boardTime)
  need(board >= start && board - start <= 4 * DAY, 'boardTime')
  return t
}

export function assess(input, now = Date.now()) {
  const trip = readTrip(input)
  const startMs = ist(trip.date, trip.time)
  const departMs = ist(trip.boardDate, trip.boardTime)
  if (departMs <= now) throw new InputError('date')
  // Tickets go on sale 60 days before the journey date (the date the train leaves its first station).
  const opens = ist(trip.date, '00:00') - BOOKING.daysAhead * DAY
  if (now < opens) throw Object.assign(new InputError('date'), { opens: new Date(opens + IST).toISOString().slice(0, 10) })
  const chartAt = chartTime(startMs), tatkalAt = tatkalTime(startMs, trip.cls)
  const planBAt = tatkalAt - PLAN_B_LEAD_MIN * MIN
  const daysLeft = (chartAt - now) / DAY
  const stage = now >= chartAt ? 'charted' : now >= tatkalAt ? 'tatkalOpen' : now >= planBAt ? 'decideNow' : 'early'
  const rate = stage === 'charted' ? null : findRate({ ...trip, daysLeft })
  const rush = rushFor(trip.boardDate)
  const at = level => ({ level, travel: adjust(rate.travel, level), berth: adjust(rate.berth, level) })
  const estimate = rate && { ...at(rush.level), scenarios: [0, 1, 2, 3].map(at) }
  // Where you board decides which waitlist you are on, and the lists clear very differently.
  const byList = stage === 'charted' ? [] : LISTS.filter(l => l !== 'TQWL').map(list => [list, findRate({ ...trip, list, daysLeft })]).filter(([, r]) => r)
    .map(([list, r]) => ({ list, travel: adjust(r.travel, rush.level), n: r.n, exact: r.exact }))
  const verdict = stage === 'charted' ? 'charted' : verdictFor(rate, estimate?.travel)
  return {
    trip, stage, verdict, rush, estimate, byList,
    nearby: nearby(trip.boardDate, new Date(now + IST).toISOString().slice(0, 10)),
    rate: rate && { travel: rate.travel, berth: rate.berth, n: rate.n, trains: rate.trains, exact: rate.exact, daysFrom: rate.daysFrom, wlFrom: rate.wlFrom, wlTo: rate.wlTo },
    hasRac: CLASSES[trip.cls].rac,
    times: { planB: planBAt, tatkal: tatkalAt, chart: chartAt, depart: departMs },
    costs: trip.fare > 0 ? cancelCosts({ departMs, ...trip }) : null,
    rules: { checkedOn: CHECKED_ON, sources: { booking: BOOKING.source, chart: CHART.source, tatkal: TATKAL.source, refund: REFUND.source } }
  }
}

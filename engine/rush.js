// How busy a travel date is likely to be, from the calendar.
// The LEVELS ARE OUR JUDGEMENT, not measurements. Festival dates follow the central
// government holiday lists; Eid can move by a day with the moon. Review every year.
const DAY = 864e5
const day = d => Date.parse(d + 'T00:00Z')
const around = (key, date, before, after, level) => ({ key, from: day(date) - before * DAY, to: day(date) + after * DAY, level })
const span = (key, from, to, level) => ({ key, from: day(from), to: day(to), level })

export const COVERS_TO = '2027-12-31'
const EVENTS = [
  span('newyear', '2026-12-20', '2027-01-04', 2),
  around('sankranti', '2027-01-14', 3, 3, 2),
  span('republic', '2027-01-22', '2027-01-27', 1),
  around('eid', '2027-03-10', 3, 3, 2),
  around('holi', '2027-03-23', 4, 3, 3),
  span('summer', '2027-04-15', '2027-06-20', 2),
  around('rakhi', '2027-08-17', 4, 1, 2),
  around('ganesh', '2027-09-04', 3, 2, 2),
  around('dussehra', '2027-10-09', 4, 3, 3),
  around('diwali', '2027-10-29', 6, 10, 3),
  span('newyear', '2027-12-20', '2028-01-04', 2)
]

// 0 quiet, 1 busy, 2 rush, 3 heavy rush
export function rushFor(date) {
  const t = day(date), wd = new Date(t).getUTCDay()
  const hits = EVENTS.filter(e => t >= e.from && t <= e.to).sort((a, b) => b.level - a.level)
  const weekend = wd === 5 || wd === 6 || wd === 0
  return { level: Math.min(3, (hits[0]?.level || 0) + (weekend ? 1 : 0)), reasons: [...hits.map(e => e.key), ...(weekend ? ['weekend'] : [])] }
}

// The measured data comes from a festival season, so it stands for a rush day (level 2).
// Quieter days move towards the top of the measured 95% range, heavier days towards the
// bottom. The estimate never leaves the range that was actually measured.
const SHIFT = [0.5, 0.25, 0, -0.5]
export const adjust = ([pct, low, high], level) => Math.round(pct + (SHIFT[level] >= 0 ? SHIFT[level] * (high - pct) : SHIFT[level] * (pct - low)))
export const nearby = (date, today) => [-3, -2, -1, 0, 1, 2, 3].map(n => new Date(day(date) + n * DAY).toISOString().slice(0, 10)).filter(d => d >= today).map(d => ({ date: d, level: rushFor(d).level }))

// Where the waitlist is heading, from numbers logged for this train, date and class.
export function pace(log, chartAt) {
  if (log.length < 2) return null
  const a = log[0], b = log.at(-1), days = (b.at - a.at) / DAY
  if (days < 0.5 || chartAt <= b.at) return null // too close together to mean anything
  const perDay = (a.wl - b.wl) / days
  return { perDay: Math.round(perDay * 10) / 10, atChart: Math.max(0, Math.round(b.wl - perDay * (chartAt - b.at) / DAY)) }
}

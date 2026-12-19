import { request } from './backend.js'
const TZ = 'Asia/Kolkata'
const loc = { en: 'en-IN', hi: 'hi-IN-u-nu-latn', mr: 'mr-IN-u-nu-latn' }
export const fmt = (ms, lang, time = true) => new Intl.DateTimeFormat(loc[lang], { timeZone: TZ, weekday: 'short', day: 'numeric', month: 'short', ...(time && { hour: 'numeric', minute: '2-digit', hour12: true }) }).format(ms)
export const clock = (ms, lang) => new Intl.DateTimeFormat(loc[lang], { timeZone: TZ, hour: 'numeric', minute: '2-digit', hour12: true }).format(ms)
export const rupees = n => '₹' + n.toLocaleString('en-IN')
export const dayIST = (plus = 0) => new Date(Date.now() + 5.5 * 36e5 + plus * 864e5).toISOString().slice(0, 10)

export async function api(path, body) {
  let res
  try { res = await request(path, body) } catch { throw Object.assign(new Error('net'), { net: true }) }
  const data = await res.json().catch(() => null)
  if (!res.ok || !data) throw Object.assign(new Error(data?.error || 'net'), { status: res.status, field: data?.field, opens: data?.opens, net: !data || res.status >= 500 })
  return data
}

export const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d } catch { return d } }
export const keep = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* private mode: nothing is kept */ } }

const FIELDS = ['train', 'date', 'time', 'cls', 'list', 'wl', 'fare', 'pax', 'boardDate', 'boardTime', 'from', 'to']
export const tripLink = (f, lang) => {
  const q = new URLSearchParams({ lang })
  for (const k of FIELDS) if (f[k]) q.set(k, f[k])
  return location.origin + location.pathname + '?' + q
}
export const tripFromUrl = () => {
  const q = new URLSearchParams(location.search)
  return q.get('train') ? Object.fromEntries(FIELDS.filter(k => q.get(k)).map(k => [k, q.get(k)])) : null
}

const stamp = ms => new Date(ms).toISOString().replace(/[-:]|\.\d+/g, '')
const esc = s => s.replace(/[\;,]/g, '\\$&').replace(/\n/g, '\\n')
export function calendarFile(events) {
  const body = events.map(e => ['BEGIN:VEVENT', `UID:${e.id}@pakkaplan`, 'DTSTAMP:' + stamp(Date.now()), 'DTSTART:' + stamp(e.at), 'DTEND:' + stamp(e.at + 15 * 6e4), 'SUMMARY:' + esc(e.title), 'DESCRIPTION:' + esc(e.text), 'BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + esc(e.title), 'TRIGGER:-PT10M', 'END:VALARM', 'END:VEVENT'].join('\r\n'))
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//PakkaPlan//EN', ...body, 'END:VCALENDAR', ''].join('\r\n')
}
export function download(name, text) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'text/calendar' })); a.download = name; a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}

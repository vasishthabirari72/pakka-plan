import trains from '../data/trains.js'
import { routes, stations } from '../data/routes.js'
const t = v => (v ? v.slice(0, 2) + ':' + v.slice(2) : null)
export const stopsOf = no => (Object.hasOwn(routes, no) ? routes[no].split(';').map(s => { const [code, day, arr, dep] = s.split(','); return { code, name: stations[code], day: +day, arr: t(arr), dep: t(dep) } }) : null)
export function train(no) {
  if (!Object.hasOwn(trains, no)) return null
  const [name, departs, from, to] = trains[no]
  return { number: no, name, departs, from, to, stops: stopsOf(no), timetableYear: 2016 }
}
// Terminals people treat as the same city. Main terminals only, with 2016 station codes.
const CITIES = [
  ['CSTM', 'BCT', 'LTT', 'BDTS', 'DR', 'DDR'], ['NDLS', 'DLI', 'NZM', 'ANVT', 'DEE'], ['HWH', 'SDAH', 'KOAA', 'SHM'],
  ['MAS', 'MS'], ['SBC', 'YPR', 'BNC'], ['SC', 'HYB', 'KCG']
]
const sameCity = c => CITIES.find(x => x.includes(c)) || [c]
const cache = new Map()
export function between(from, to) {
  if (!Object.hasOwn(stations, from) || !Object.hasOwn(stations, to) || from === to) return []
  const id = from + '>' + to
  if (cache.has(id)) return cache.get(id)
  const froms = sameCity(from), tos = sameCity(to), found = []
  if (froms.includes(to)) return []
  for (const no of Object.keys(routes)) {
    const r = ';' + routes[no], at = c => r.indexOf(';' + c + ',')
    // The exact station if the train stops there, otherwise the first terminal of that city it stops at.
    const pick = (c, list) => (at(c) >= 0 ? c : list.filter(x => at(x) >= 0).sort((x, y) => at(x) - at(y))[0])
    const f = pick(from, froms), g = pick(to, tos)
    if (!f || !g || at(g) < at(f)) continue
    const stops = stopsOf(no), s = stops.find(x => x.code === f), e = stops.find(x => x.code === g)
    found.push({ number: no, from: f, to: g, name: trains[no][0], departs: s.dep, arrives: e.arr, days: e.day - s.day, startsHere: stops[0].code === f })
  }
  found.sort((x, y) => x.departs.localeCompare(y.departs))
  if (cache.size > 500) cache.clear()
  cache.set(id, found)
  return found
}

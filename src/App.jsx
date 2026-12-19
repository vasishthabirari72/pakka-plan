import { useEffect, useRef, useState } from 'react'
import { LANGS, translator } from './i18n.js'
import { pace } from '../engine/rush.js'
import { STANDALONE } from './backend.js'
import { api, calendarFile, clock, dayIST, download, fmt, keep, load, rupees, tripFromUrl, tripLink } from './lib.js'

const BLANK = { train: '', date: '', time: '', cls: 'SL', list: 'GNWL', wl: '', fare: '', pax: '1', boardDate: '', boardTime: '', from: '', to: '' }
const CLS = ['SL', '3A', '3E', '2A', '1A', 'CC', '2S'], LISTS = ['GNWL', 'RLWL', 'PQWL', 'TQWL']
const idOf = f => [f.train, f.date, f.cls, f.list, f.from, f.to].join('-')
const minusDays = (d, n) => new Date(Date.parse(d) - n * 864e5).toISOString().slice(0, 10)
const body = f => ({ ...f, wl: Number(f.wl), fare: Number(f.fare || 0), pax: Number(f.pax || 1), boardDate: f.boardDate || undefined, boardTime: f.boardTime || undefined })

export default function App() {
  const shared = useRef(tripFromUrl())
  const [lang, setLang] = useState(() => { const q = new URLSearchParams(location.search).get('lang') || load('pp.lang', 'en'); return LANGS.some(l => l[0] === q) ? q : 'en' })
  const t = translator(lang)
  const [form, setForm] = useState({ ...BLANK, ...shared.current })
  const [later, setLater] = useState(Boolean(shared.current?.boardTime))
  const [train, setTrain] = useState(null)      // null, 'none' or timetable entry
  const [auto, setAuto] = useState(false)       // time came from the timetable
  const [result, setResult] = useState(null)
  const [travel, setTravel] = useState(shared.current?.boardDate || shared.current?.date || '') // the day you board, when stations are known
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const [trips, setTrips] = useState(() => load('pp.trips', []))
  const resultRef = useRef(null)

  useEffect(() => { document.documentElement.lang = lang; keep('pp.lang', lang) }, [lang])
  useEffect(() => keep('pp.trips', trips), [trips])
  useEffect(() => { if (shared.current) check(form, false) }, [])
  useEffect(() => {
    setTrain(null)
    if (!/^\d{5}$/.test(form.train)) return
    let live = true
    api('/trains/' + form.train).then(d => { if (!live) return; setTrain(d); setForm(f => {
      const s = d.stops, has = c => s?.some(x => x.code === c)
      const ends = s ? (has(f.from) && has(f.to) ? { from: f.from, to: f.to } : { from: s[0].code, to: s.at(-1).code }) : { from: '', to: '' }
      if (!f.time) setAuto(true)
      return { ...f, time: f.time || d.departs, ...ends }
    }) }, e => live && e.status === 404 && setTrain('none'))
    return () => { live = false }
  }, [form.train])

  const set = k => e => {
    const v = e.target.value; setError(null)
    if (k === 'time') setAuto(false)
    setForm(f => ({ ...f, [k]: v, ...(k === 'train' && auto && { time: '' }) }))
  }
  const stops = train?.stops || null
  const board = stops?.find(s => s.code === form.from)
  const first = !board || board === stops[0]
  // What we send on: the day the train starts, and the day and time you board.
  const ready = () => {
    if (!stops) return later ? form : { ...form, boardDate: '', boardTime: '' }
    if (!travel || !board) return { ...form, date: '' }
    return first ? { ...form, date: travel, boardDate: '', boardTime: '' } : { ...form, date: minusDays(travel, board.day - 1), boardDate: travel, boardTime: form.boardTime || board.dep }
  }
  const setStop = k => e => { const v = e.target.value; setError(null); setForm(f => { const n = { ...f, [k]: v, ...(k === 'from' && { boardTime: '' }) }; const i = stops.findIndex(s => s.code === n.from), j = stops.findIndex(s => s.code === n.to); return j > i ? n : { ...n, to: stops.at(-1).code } }) }
  async function check(f, scroll = true) {
    setBusy(true); setError(null)
    try {
      setResult({ ...(await api('/check', body(f))), form: f })
      if (scroll) requestAnimationFrame(() => resultRef.current?.focus())
    } catch (e) { setResult(null); setError(e.net ? { net: true } : { field: e.field, opens: e.opens }) }
    setBusy(false)
  }
  const submit = e => { e.preventDefault(); if (form.fare !== '' && !/^\d+(\.\d{1,2})?$/.test(form.fare.trim())) return setError({ field: 'fare' }); check(ready()) }
  const example = () => { const f = { ...BLANK, train: '12137', date: dayIST(5), time: '19:40', wl: '35', fare: '600', pax: '2', from: 'CSTM', to: 'NDLS' }; setForm(f); setTravel(f.date); setAuto(true); setLater(false); check(f) }

  const log = f => api('/records', body(f)).catch(() => {}) // the local copy is the one that matters to this user
  const track = () => {
    const f = result.form, id = idOf(f)
    setTrips(ts => { const old = ts.find(x => x.id === id); return [...ts.filter(x => x.id !== id), { id, form: f, log: [...(old?.log || []), { wl: Number(f.wl), at: Date.now() }] }] })
    log(f)
  }
  const update = (trip, wl) => {
    const f = { ...trip.form, wl: String(wl) }
    setTrips(ts => ts.map(x => (x.id === trip.id ? { ...x, form: f, log: [...x.log, { wl, at: Date.now() }] } : x)))
    log(f); if (result && idOf(result.form) === trip.id) { setForm({ ...BLANK, ...f }); check(f, false) }
  }
  const pickDate = date => { setForm(f => ({ ...f, date, wl: '', boardDate: '' })); setTravel(date); setLater(false); setTimeout(() => document.getElementById('wl').focus()) }
  const pickTrain = x => { setForm(f => ({ ...f, train: x.number, from: x.from, to: x.to, time: '', boardTime: '', wl: '' })); setTimeout(() => document.getElementById('wl').focus()) }
  const errFor = k => error?.field === k && (k === 'date' && error.opens ? t('err_opens', { d: fmt(Date.parse(error.opens + 'T12:00+05:30'), lang, false) }) : t({ date: 'err_date', train: 'err_train', wl: 'err_wl', boardTime: 'err_board', fare: 'err_fare', pax: 'err_pax' }[k] || 'err_field'))
  const field = (k, props, note) => {
    const bad = errFor(k)
    return <div className={'field f-' + k}>
      <label htmlFor={k}>{t(k)}</label>
      <input id={k} value={form[k]} onChange={set(k)} aria-invalid={bad ? true : undefined} aria-describedby={bad || note ? k + '-n' : undefined} {...props} />
      {(bad || note) && <p id={k + '-n'} className={bad ? 'bad' : 'note'} role={bad ? 'alert' : undefined}>{bad || note}</p>}
    </div>
  }
  const pick = (k, opts) => <div className={'field f-' + k}><label htmlFor={k}>{t(k)}</label><select id={k} value={form[k]} onChange={set(k)}>{opts.map(o => <option key={o} value={o}>{t(o)}</option>)}</select></div>

  return <>
    <header>
      <div className="board" translate="no"><span lang="mr">पक्का प्लॅन</span><span lang="hi">पक्का प्लान</span><strong>PakkaPlan</strong></div>
      <nav aria-label="Language">{LANGS.map(([c, n]) => <button key={c} type="button" lang={c} aria-pressed={c === lang} onClick={() => setLang(c)}>{n}</button>)}</nav>
    </header>
    <main>
      <div className="intro"><h1>{t('title')}</h1><p>{t('lead')}</p></div>
      <form className="slip" onSubmit={submit} noValidate>
        <div className="sliphead"><h2>{t('formTitle')}</h2><button type="button" className="link" onClick={example}>{t('example')}</button></div>
        {field('train', { inputMode: 'numeric', maxLength: 5, required: true, autoComplete: 'off' }, train === 'none' ? t('noTrain') : train && <><b>{train.name}</b>, {train.from} – {train.to}</>)}
        {stops && <><div className="pair">{['from', 'to'].map(k => <div key={k} className="field"><label htmlFor={k}>{t(k)}</label><select id={k} value={form[k]} onChange={setStop(k)}>{(k === 'from' ? stops.slice(0, -1) : stops.slice(stops.indexOf(board) + 1)).map(s => <option key={s.code} value={s.code}>{s.name} ({s.code})</option>)}</select></div>)}</div>
          <div className="pair"><div className="field f-date"><label htmlFor="travel">{t('travel')}</label><input id="travel" type="date" min={dayIST()} value={travel} onChange={e => { setTravel(e.target.value); setError(null) }} aria-invalid={errFor('date') ? true : undefined} />{errFor('date') && <p className="bad" role="alert">{errFor('date')}</p>}</div>
            {first ? field('time', { type: 'time' }, auto && t('timeNote')) : field('boardTime', { type: 'time', value: form.boardTime || board.dep }, t('timeNote'))}</div></>}
        {!stops && <><div className="pair">{field('date', { type: 'date', min: dayIST(-1), required: true })}{field('time', { type: 'time', required: true }, auto && t('timeNote'))}</div>
        <label className="tick"><input type="checkbox" checked={later} onChange={e => setLater(e.target.checked)} />{t('later')}</label>
        {later && <div className="pair">{field('boardDate', { type: 'date', min: form.date })}{field('boardTime', { type: 'time' })}</div>}</>}
        <div className="pair">{pick('cls', CLS)}{pick('list', LISTS)}</div>
        {stops && form.list !== 'TQWL' && <p className="note hint">{t(first ? 'h_first' : 'h_mid')}</p>}
        {field('wl', { inputMode: 'numeric', maxLength: 3, required: true, autoComplete: 'off' }, t('wlNote'))}
        <div className="pair">{field('fare', { inputMode: 'decimal', autoComplete: 'off' })}{field('pax', { type: 'number', min: 1, max: 6 })}</div>
        <button className="go" disabled={busy}>{busy ? t('checking') : t('check')}</button>
        {error?.net && <p className="bad" role="alert">{t('err_net')}</p>}
      </form>
      <section className="out" ref={resultRef} tabIndex={-1} aria-live="polite">
        {result ? <Result r={result} {...{ t, lang, track, pickDate, pickTrain }} tracked={trips.some(x => x.id === idOf(result.form))} /> : <p className="empty">{t('empty')}</p>}
        {trips.length > 0 && <Saved {...{ trips, t, lang, update }} open={f => { const g = { ...BLANK, ...f }; setForm(g); setTravel(f.boardDate || f.date); setAuto(false); setLater(Boolean(f.boardTime)); check(g) }} remove={id => setTrips(ts => ts.filter(x => x.id !== id))} done={(id, o) => setTrips(ts => ts.map(x => (x.id === id ? { ...x, outcome: o } : x)))} />}
      </section>
    </main>
    <footer><p>{t('foot', { d: fmt(Date.parse('2026-12-15T12:00+05:30'), lang, false) })} {t('privacy')}</p>
      <p className="links"><a href="https://pnrpredict.com/data/waitlist-confirmation-rates/">{t('data')}</a>{result && ['chart', 'tatkal', 'refund'].map(k => <a key={k} href={result.rules.sources[k]}>{t('r_' + k)}</a>)}</p></footer>
  </>
}

function Result({ r, t, lang, track, tracked, pickDate, pickTrain }) {
  const { times, rate, verdict, stage, trip } = r
  const when = fmt(times.planB, lang)
  const advice = stage === 'charted' ? t('a_charted') : stage === 'early' ? t('a_' + verdict, { t: when }) : t('a_' + stage, { k: clock(times.tatkal, lang) })
  return <article>
    <div className="verdict">
      <Signal v={verdict} />
      <div><h2>{t('v_' + verdict)}</h2><p>{advice}</p></div>
    </div>
    {rate && <Hundred {...{ rate, t }} est={r.estimate} hasRac={r.hasRac} />}
    {rate && <Workings {...{ r, t }} />}
    <Route {...{ r, t, pickTrain }} />
    <Season {...{ r, t, lang, pickDate }} />
    <Crowd {...{ trip, t }} chart={times.chart} at={r} />
    <Track {...{ times, t, trip, lang }} />
    <Actions {...{ r, t, lang, track, tracked }} />
    <Costs {...{ r, t, lang }} />
  </article>
}

// A three-lamp colour signal: green, yellow or red. Grey when we do not know.
function Signal({ v }) {
  const lit = { low: 0, even: 1, good: 2 }[v]
  return <svg className="signal" viewBox="0 0 44 112" aria-hidden="true"><rect width="44" height="112" rx="22" fill="#000" />{['#E5323B', '#FFB300', '#25B35F'].map((c, i) => <circle key={c} cx="22" cy={22 + i * 34} r="13" fill={i === lit ? c : '#3B3F44'} />)}</svg>
}

function Hundred({ rate, est, t, hasRac }) {
  const berth = Math.min(est.berth, est.travel), travel = est.travel, rac = travel - berth
  const kinds = [[berth, 'berth', hasRac ? 'berth' : 'seat'], [rac, 'rac', 'rac'], [100 - travel, 'none', 'none']].filter(k => k[0] > 0)
  const seats = kinds.flatMap(([n, c]) => Array(n).fill(c))
  return <section className="hundred">
    <h3>{t('of100')}</h3>
    <div className="seats" aria-hidden="true">{seats.map((c, i) => <i key={i} className={c} />)}</div>
    <ul>{kinds.map(([n, c, k]) => <li key={c}><i className={c} /><b>{n}</b> {t(k)}</li>)}</ul>
    <p>{t('range', { e: travel, p: rate.travel[0], lo: rate.travel[1], hi: rate.travel[2] })}</p>
    <p className="note">{t('basis', { n: rate.n, m: rate.trains, w: t('w' + rate.daysFrom) })}{!rate.exact && ' ' + t('wider')}</p>
  </section>
}

// Every step behind the number, so anyone can check it.
function Workings({ r, t }) {
  const { rate, estimate, rush, trip, verdict } = r
  const band = rate.wlTo === null ? t('wk_band_up', { a: rate.wlFrom }) : t('wk_band', { a: rate.wlFrom, b: rate.wlTo })
  const steps = [
    t('wk1', { n: rate.n, m: rate.trains, c: t(trip.cls), l: trip.list, b: band, w: t('w' + rate.daysFrom) }) + (rate.exact ? '' : ' ' + t('wider')),
    t('wk2', { p: rate.travel[0], lo: rate.travel[1], hi: rate.travel[2], q: rate.berth[0] }),
    t('wk3', { l: t('l' + rush.level), e: estimate.travel, q: estimate.berth }),
    t('wk4', { v: t('v_' + verdict) })
  ]
  return <details className="workings"><summary>{t('wk')}</summary><ol>{steps.map((s, i) => <li key={i}>{s}</li>)}</ol></details>
}

// Route: which waitlist you are on, and what else runs between the same stations.
function Route({ r, t, pickTrain }) {
  const { from, to, train, list } = r.trip
  const [others, setOthers] = useState(null), [all, setAll] = useState(false), [names, setNames] = useState([from, to])
  useEffect(() => {
    let on = true; setOthers(null); setAll(false); setNames([from, to])
    if (from && to) {
      api(`/routes?from=${from}&to=${to}`).then(d => on && setOthers(d.trains.filter(x => x.number !== train)), () => {})
      api('/trains/' + train).then(d => on && d.stops && setNames([from, to].map(c => d.stops.find(s => s.code === c)?.name || c)), () => {})
    }
    return () => { on = false }
  }, [r])
  if (r.stage === 'charted') return null
  return <section className="season">
    {r.byList.length > 1 && <><h3>{t('route')}</h3><ul className="bars types">{r.byList.map(x => <li key={x.list} className={x.list === list ? 'on' : ''}><span>{t(x.list)}<small>{t('recs', { n: x.n })}</small></span><i><b style={{ width: x.travel + '%' }} /></i><em>{x.travel}%</em></li>)}</ul><p className="note">{t('routeNote')}</p></>}
    {others && <><h4>{t('others', { a: names[0], b: names[1] })}</h4>{others.length === 0 ? <p className="note">{t('noOthers')}</p> : <>
      <ul className="trains">{(all ? others : others.slice(0, 5)).map(x => <li key={x.number}><button type="button" onClick={() => pickTrain(x)}><b>{x.number}</b><span>{x.name}{x.startsHere && <small>{t('startsHere')}</small>}{(x.from !== from || x.to !== to) && <small className="alt">{x.from} – {x.to}</small>}</span><time>{x.departs} – {x.arrives}{x.days > 0 && ` +${x.days}`}</time></button></li>)}</ul>
      {!all && others.length > 5 && <button type="button" className="link" onClick={() => setAll(true)}>{t('showAll', { n: others.length })}</button>}<p className="note">{t('othersNote')}</p></>}</>}
  </section>
}

// Season and rush: the same ticket on four kinds of day, and how busy nearby dates look.
function Season({ r, t, lang, pickDate }) {
  const { rush, estimate, nearby, trip } = r, l = t('l' + rush.level)
  if (r.stage === 'charted') return null
  return <section className="season"><h3>{t('season')}</h3>
    <p>{rush.reasons.length ? t('why', { l, r: rush.reasons.map(k => t('e_' + k)).join(', ') }) : t('why0', { l })}</p>
    {estimate && <><ul className="bars">{estimate.scenarios.map(s => <li key={s.level} className={s.level === rush.level ? 'on' : ''}><span>{t('l' + s.level)}</span><i><b className={'lv' + s.level} style={{ width: s.travel + '%' }} /></i><em>{s.travel}%</em></li>)}</ul><p className="note">{t('seasonNote')}</p></>}
    <h4>{t('nearby')}</h4>
    <div className="days">{nearby.map(d => <button key={d.date} type="button" aria-pressed={d.date === trip.boardDate} onClick={() => d.date !== trip.boardDate && pickDate(d.date)}><b>{fmt(Date.parse(d.date + 'T12:00+05:30'), lang, false)}</b><i className={'lv' + d.level} />{t('l' + d.level)}</button>)}</div>
    <p className="note">{t('nearbyNote')}</p>
  </section>
}

// Waitlist numbers people have logged for this exact train, date and class.
function Crowd({ trip, t, at, chart }) {
  const [log, setLog] = useState([])
  useEffect(() => {
    let on = true; setLog([])
    const q = new URLSearchParams({ train: trip.train, date: trip.date, cls: trip.cls, list: trip.list, from: trip.from, to: trip.to })
    api('/records?' + q).then(d => on && setLog(d.records), () => {})
    return () => { on = false }
  }, [at])
  return log.length > 1 && <section><h3>{t('crowd')}</h3><Trend log={log} t={t} chart={chart} /><p className="note">{t('crowdNote', { n: log.length })}</p></section>
}

function Track({ times, t, trip, lang }) {
  const now = Date.now()
  const stops = [['planB', t('t_planBd')], ['tatkal', t(trip.cls === '1A' ? 't_1A' : 't_tatkald')], ['chart', t('t_chartd')], ['depart', '']].map(([k, d]) => ({ k, d, at: times[k] }))
  const all = [...stops, { k: 'now', at: now }].sort((a, b) => a.at - b.at)
  return <section><h3>{t('times')}</h3><ol className="track">{all.map(s => <li key={s.k} className={s.k + (s.at < now ? ' past' : '')}><time>{fmt(s.at, lang)}</time><div><b>{t('t_' + s.k)}</b>{s.d && <span>{s.d}</span>}</div></li>)}</ol></section>
}

function Actions({ r, t, lang, track, tracked }) {
  const [msg, setMsg] = useState('')
  const timers = useRef([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [r])
  useEffect(() => setMsg(''), [r])
  const { trip, times } = r, link = STANDALONE ? '' : tripLink(r.form, lang), framed = STANDALONE && window.self !== window.top
  const events = ['planB', 'tatkal', 'chart'].filter(k => times[k] > Date.now()).map(k => ({ id: `${k}-${trip.train}-${trip.date}-${trip.cls}`, at: times[k], title: `${trip.train}: ${t('t_' + k)}`, text: link }))
  const text = t('shareText', { n: trip.train, d: fmt(times.depart, lang, false), w: trip.wl, v: t('v_' + r.verdict), t: fmt(times.planB, lang) })
  const notify = async () => {
    if (!('Notification' in window) || await Notification.requestPermission() !== 'granted') return setMsg(t('notifyNo'))
    timers.current.forEach(clearTimeout)
    timers.current = events.filter(e => e.at - Date.now() < 2 ** 31).map(e => setTimeout(() => { try { new Notification(e.title, { body: fmt(e.at, lang) }) } catch { /* some phones allow these only for installed apps */ } }, e.at - Date.now()))
    setMsg(t('notifyOn'))
  }
  const copy = async () => { try { await navigator.clipboard.writeText(link); setMsg(t('copied')) } catch { setMsg(link) } }
  return <div className="actions">
    {!tracked && r.stage !== 'charted' && <button className="main" onClick={track}>{t('save')}</button>}
    {events.length > 0 && !framed && <><button onClick={() => download(`pakkaplan-${trip.train}.ics`, calendarFile(events))}>{t('calendar')}</button><button onClick={notify}>{t('notify')}</button></>}
    <a href={'https://wa.me/?text=' + encodeURIComponent((text + ' ' + link).trim())} target="_blank" rel="noreferrer">{t('share')}</a>{!STANDALONE && <button onClick={copy}>{t('copy')}</button>}
    <p role="status">{msg}</p>
  </div>
}

function Costs({ r, t, lang }) {
  const now = Date.now(), c = r.costs
  const [a, b] = t('costNote', { src: '|' }).split('|')
  return <section><h3>{t('cost')}</h3>{!c ? <p className="note">{t('costAsk')}</p> : <>
    <table><tbody>
      {c.waitlisted.until > now && <><tr className="grp"><th colSpan="2" scope="colgroup">{t('costWl')}</th></tr><tr><td>{t('costWl2', { t: fmt(c.waitlisted.until, lang) })}</td><td>{rupees(c.waitlisted.lose)}</td></tr></>}
      <tr className="grp"><th colSpan="2" scope="colgroup">{t('costCnf')}</th></tr>
      {c.confirmed.filter(s => s.until > now).map(s => <tr key={s.pct} className={s.pct === 100 ? 'all' : ''}><td>{s.pct === 100 ? t('after') : t('before', { t: fmt(s.until, lang) })}</td><td>{rupees(s.lose)}</td></tr>)}
    </tbody></table>
    <p className="note">{a}<a href={r.rules.sources.refund}>{t('r_refund')}</a>{b}</p></>}</section>
}

function Saved({ trips, t, lang, update, open, remove, done }) {
  const [live, setLive] = useState({})
  useEffect(() => {
    let on = true
    Promise.all(trips.map(x => api('/check', body(x.form)).then(d => [x.id, d], () => [x.id, null]))).then(p => on && setLive(Object.fromEntries(p)))
    return () => { on = false }
  }, [trips])
  const sorted = [...trips].sort((a, b) => (live[b.id]?.estimate?.travel ?? -1) - (live[a.id]?.estimate?.travel ?? -1))
  return <section className="saved"><h2>{t('saved')}</h2><p className="note">{t('savedNote')}</p>
    <ul>{sorted.map(x => <SavedTrip key={x.id} {...{ x, t, lang, update, open, remove, done }} r={live[x.id]} />)}</ul></section>
}

function SavedTrip({ x, r, t, lang, update, open, remove, done }) {
  const [wl, setWl] = useState('')
  const f = x.form, ok = /^\d{1,3}$/.test(wl) && Number(wl) > 0
  const charted = r ? r.stage === 'charted' : Date.parse(`${f.date}T${f.time}:00+05:30`) < Date.now()
  const report = async result => { try { await api('/outcomes', { ...body(f), result, checkedAt: x.log.at(-1).at }) } catch { return } done(x.id, result) }
  return <li>
    <div className="who"><b>{f.train}</b> {fmt(Date.parse((f.boardDate || f.date) + 'T12:00+05:30'), lang, false)}, {t(f.cls)}{f.from && `, ${f.from} – ${f.to}`}<span className={'tag ' + (r?.verdict || 'unknown')}>WL {f.wl}{r?.estimate && ': ' + t('travelPct', { p: r.estimate.travel })}</span></div>
    <Trend log={x.log} t={t} chart={r?.times.chart} />
    {charted ? (x.outcome ? <p className="note">{t('thanks')}</p> : <div className="row"><span>{t('outcome')}</span>{['berth', 'rac', 'none'].map(o => <button key={o} onClick={() => report(o)}>{t('o_' + o)}</button>)}</div>)
      : <form className="row" onSubmit={e => { e.preventDefault(); if (ok) { update(x, Number(wl)); setWl('') } }}><label>{t('today')} <input inputMode="numeric" maxLength={3} value={wl} onChange={e => setWl(e.target.value)} /></label><button disabled={!ok}>{t('update')}</button></form>}
    <div className="row"><button className="link" onClick={() => open(f)}>{t('open')}</button><button className="link" onClick={() => remove(x.id)}>{t('remove')}</button></div>
  </li>
}

function Trend({ log, t, chart }) {
  if (log.length < 2) return <p className="note">{t('trend1')}</p>
  const p = chart ? pace(log, chart) : null
  const W = 220, H = 44, hi = Math.max(...log.map(l => l.wl)), lo = Math.min(...log.map(l => l.wl)), a = log[0].at, span = log.at(-1).at - a || 1
  const pts = log.map(l => [6 + (l.at - a) / span * (W - 12), 6 + (hi - l.wl) / (hi - lo || 1) * (H - 12)])
  return <div className="trend"><svg viewBox={`0 0 ${W} ${H}`} aria-hidden="true"><polyline points={pts.map(p => p.join()).join(' ')} /><circle cx={pts.at(-1)[0]} cy={pts.at(-1)[1]} r="4" /></svg><span>{t('trend', { a: log[0].wl, b: log.at(-1).wl })}</span>{p && <p>{p.perDay <= 0 ? t('paceNo') : p.atChart === 0 ? t('pace0') : t('pace', { d: p.perDay, w: p.atChart })}</p>}</div>
}

// Every railway rule the app relies on lives here, with the date it took effect
// and where it was read. When a rule changes, edit this file only.
export const CHECKED_ON = '2026-12-15'

export const CHART = {
  since: '2025-12-16',
  source: 'https://railtc.in/guides/chart-preparation-time',
  // Based on when the train leaves its FIRST station.
  morningFrom: 5 * 60 + 1, morningTo: 14 * 60, // 05:01 to 14:00
  eveningBeforeHour: 20,                        // chart by 20:00 the previous day
  otherwiseHoursBefore: 10
}

export const BOOKING = {
  since: '2024-11-01',
  source: 'https://www.newsonair.gov.in/indian-railways-reduces-advance-ticket-booking-window-to-60-days-effective-from-november-1',
  daysAhead: 60 // excluding the day of the journey
}

export const TATKAL = {
  since: '2025-07-01',
  source: 'https://www.easemytrip.com/blog/tatkal-ticket-booking-guide',
  acHour: 10, nonAcHour: 11, daysBefore: 1
}

export const REFUND = {
  since: '2026-04-01',
  source: 'https://www.business-standard.com/finance/personal-finance/indian-railways-revises-ticket-cancellation-rules-check-new-refund-rates-126032500385_1.html',
  // Confirmed ticket: share of fare lost, by hours before departure.
  slabs: [
    { moreThan: 72, pct: 0 },
    { moreThan: 24, pct: 25 },
    { moreThan: 8, pct: 50 },
    { moreThan: -Infinity, pct: 100 }
  ],
  // Flat charge per passenger. Also the minimum for the 25% and 50% slabs.
  flat: { '1A': 240, EC: 240, '2A': 200, '3A': 180, '3E': 180, CC: 180, SL: 120, '2S': 60 },
  waitlistFee: 60,          // per passenger, RAC or waitlisted
  waitlistMinutesBefore: 30,
  gst: 0.05                 // added to charges in AC classes
}

export const CLASSES = {
  SL: { ac: false, rac: true }, '3A': { ac: true, rac: true }, '3E': { ac: true, rac: true },
  '2A': { ac: true, rac: true }, '1A': { ac: true, rac: false }, CC: { ac: true, rac: false },
  '2S': { ac: false, rac: false }
}
export const LISTS = ['GNWL', 'RLWL', 'PQWL', 'TQWL']

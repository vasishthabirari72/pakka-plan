# PakkaPlan: Train Waitlist Checker and Tracker

Know the chance before you pay. Know the deadline after you book.

PakkaPlan shows how people with waitlisted Indian Railways tickets like yours ended up, then tells you when to stop waiting and choose a Plan B. Built for Adaptics, the Open Innovation Hackathon by Makers Need More (MnM).

**Live app:** ADD YOUR LINK HERE

![PakkaPlan on desktop](docs/desktop.png)

## What it does

- **Chance check before booking.** Enter the train, date, class and waitlist number. See how many of 100 similar passengers got a full berth, got a shared seat (RAC) or could not travel, with the likely range and the number of records behind it.
- **Route.** Choose where you board and get off. The app says which waitlist type that usually means, compares how GNWL, RLWL and PQWL tickets really ended up, and lists other direct trains between the same cities.
- **Season and rush.** Festivals, holiday seasons and weekends move the estimate. See the same ticket on a quiet, busy, rush and heavy-rush day, and the rush on nearby dates.
- **This train's pace.** Once numbers are logged half a day or more apart, it shows how fast the waitlist is moving and where it may be at the chart.
- **How it was worked out.** Every answer opens to show the matched passengers, the measured result, the rush adjustment and the signal rule.
- **Booking window.** Dates more than 60 days ahead get the date booking opens instead of a forecast.
- **Act-by times.** Works out when Tatkal opens, when the first chart is due, and when to choose a Plan B, which is 30 minutes before Tatkal.
- **Cancellation cost.** What you lose at each cut-off, waitlisted or confirmed.
- **Track and compare.** Log the waitlist number each day to see the trend. Save other dates, trains or classes and compare them.
- **Reminders and sharing.** Calendar file, notifications while the tab is open, and a WhatsApp link for family.
- **English, Hindi and Marathi.**

It never asks for a PNR, an IRCTC login or a name.

## Run it

Needs Node.js 20 or later.

```bash
npm install
npm run build
npm start        # http://localhost:3001
npm test         # engine and API tests
npm run dev      # live reload while you edit
```

To make a copy that opens as one HTML file with no server, run `npm run build:single` and open `pakkaplan-app.html`. It uses the same engine and data. Records stay in that browser only.

## Deploy

**Vercel:** import the repo and press Deploy. The settings are in `vercel.json`.
**Render:** New, Blueprint, choose the repo. The settings are in `render.yaml`.

To keep shared waitlist records, create a free MongoDB Atlas database and set `MONGODB_URI` in the host's environment variables. Without it the app still works: each person's own tickets stay in their browser, and shared records are temporary.

## How it works

```
React app  ->  Express API  ->  engine/index.js  (chance, act-by times, costs)
                            ->  engine/rules.js  (railway rules, dated and sourced)
                            ->  engine/rush.js   (festival and weekend calendar)
                            ->  data/rates.js    (real waitlist outcomes)
                            ->  MongoDB          (shared waitlist records, chart results)
```

The chance is a lookup, not a black box: waitlist type, class, waitlist band and days left until the chart. If a group has too few records, the closest time window with enough is used and the app says so. If there is none, it gives no number.

## How route works

Where you board decides which waitlist you join, and the lists clear very differently. In the data, for Sleeper, WL 11 to 20, 3 to 7 days before the chart, 76% of GNWL passengers could travel (109 people) and 45% of RLWL passengers (33 people). These are measured for all routes together. There is no public data for each station pair, so two routes with the same waitlist type, class, WL number and timing get the same percentage.

## How season and rush work

`engine/rush.js` gives each date a level from 0 (quiet) to 3 (heavy rush), using a festival calendar and weekends. The measured data comes from a festival season, so it is treated as level 2.

| Level | Estimate used |
|---|---|
| Quiet | Halfway from the measured figure to the top of its 95% range |
| Busy | A quarter of the way to the top |
| Rush | The measured figure |
| Heavy rush | Halfway to the bottom of the range |

**This adjustment is an assumption, not a trained model.** We found no public Indian waitlist data with real results and journey dates. The app stores the rush level with every chart result users report, so the assumption can be tested and replaced with measured values.

## Limits

- The forecast combines all trains. The percentage does **not** change with the train number or the exact station pair, only with the waitlist type that the route leads to. Trends for a single train come only from numbers users log.
- The data covers 11 October to 14 November 2026, which includes the Diwali rush, and is not a random sample.
- There is no live IRCTC feed, so the user types the waitlist number.
- The app does not check that a train exists or runs on a date, and the festival calendar covers dates up to December 2027.
- Train names and start times come from a 2016 timetable and are only a starting point. Newer trains may be missing.
- Chart times are targets. Refund amounts are estimates. Always confirm on IRCTC.

## Data and sources

- Waitlist outcomes: [PNR Predict, "Waitlist confirmation rates: WL number × class × days before chart", updated 14 November 2026](https://pnrpredict.com/data/waitlist-confirmation-rates/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Changed here: totals and the mixed "Other" group removed, converted to JavaScript. The copy used came through [RailIndia](https://github.com/praveenkaushik80/railindia).
- Timetable, stations and routes: [DataMeet railways](https://github.com/datameet/railways), CC0.
- Rules: links and dates are in `engine/rules.js`. Last checked 15 December 2026.

PakkaPlan is independent and not part of IRCTC or Indian Railways. Code is under the MIT licence.

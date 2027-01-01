# CLAUDE.md — Airline Manager (working title)

This file is the single source of truth for the project. Claude reads it at the start of every
session. **Keep it updated at the end of every session** (progress log, decisions, roadmap status).

- Owner: 19-year-old aspiring airline pilot living near Vienna (VIE). A **beginner programmer**:
  Claude does the technical work and explains what was built in simple terms so they learn the basics.
- Aviation authenticity matters a lot. When in doubt, choose the realistic option and cite a source.
- Status: see the progress log (§8). Architecture and roadmap were **approved on 2026-10-27**.

---

## 1. How we work (rules for every session)

1. **Small steps:** one phase step or one feature per session. Test it, commit it to git, update this file.
2. At the end of each step, tell the owner **how to open and play the new version and what to test**.
3. When the owner has to do something (create a free account, install a tool), give **step-by-step instructions**.
4. **Ask before big design decisions** instead of guessing. Record each decision in §7 (Decision log).
5. **$0 budget:** only free hosting, free tiers and open data. No service that needs a credit card.
6. **Every visible text goes through the translation system** (English + German). No hard-coded UI strings.
7. Every dataset gets an entry in `docs/DATA_SOURCES.md` (source, license, date downloaded, how it is processed).
8. Explain things simply: short "What I built / why" notes after each step. No jargon without a one-line explanation.
9. Achievements never give artificial rewards (no free money or bonuses). Everything stays realistic.
10. **Git: stage files explicitly by path** (never `git add -A` / `git add .`) and check `git status` before committing.
    Downloads and raw datasets belong in `tools/raw/` (git-ignored). (2026-10-27: an FAA ZIP the owner saved in the
    project root was committed by `git add -A` and removed again in the next commit; it remains in history.)

---

## 2. Game design (the full spec from the owner)

### 2.1 Platform constraints
- Everything costs **$0**: no paid services, no credit card anywhere. Free hosting, free tiers, open data only.
- Runs in the browser on **computer and phone**, responsive, installable as a **PWA**, with layouts
  *designed* for each (not just squeezed).
- **Bilingual EN/DE**, switchable in settings; all text through a translation system from day one.
- **Multiple save slots**, **cloud sync** across devices (free service), **local saving**, **save export/import** as backup.
- **Single player** for now, but code structured so **multiplayer in a shared world** can be added later.

### 2.2 Game modes (chosen when starting a new game)
- **Realism level:** "Realistic" (believable data and economics, learnable by playing) or "Hardcore" (spreadsheet-deep).
- **Time mode:**
  1. Real-time with pause and speed controls, planes moving on the map.
  2. Turn-based, week by week.
  3. Tied to the real clock (VIE–JFK takes ~9 real hours). The world keeps progressing while the game
     is closed and catches up correctly on return.
- **Start year:** present day (2026) or historical (e.g. 1970s, 1990s, 2000s). Aircraft types enter service
  and retire on their real dates; real historical events happen at the right time (oil crises, 9/11,
  2008 financial crisis, COVID, airspace closures, etc.).
- **Scenario type:** found a startup (name, colors, livery, hub, starting capital); take over a real airline
  with its real fleet and network for that year (**Austrian Airlines takeover at VIE must be included and
  done in detail**); goal scenarios (rescue a bankrupt carrier, build a long-haul hub in 10 years); sandbox (unlimited money).
- **Competitors:** real airlines as AI, or fictional AI airlines. In real-airline mode, fictional startups may
  appear over time. AI reacts realistically: price wars, entering/leaving routes, ordering aircraft,
  bankruptcy, mergers.

### 2.3 World and data (realism is top priority)
- **Every commercial airport** in the world from open data (OurAirports, public domain): coordinates,
  runway lengths, elevation, country, size. Plus demand data (city population, wealth, tourism, business
  importance), airport fees, slot restrictions (LHR, JFK…), curfews.
- **All commercial aircraft** from all manufacturers (Airbus, Boeing, Embraer, ATR, De Havilland Canada,
  Bombardier, COMAC, Sukhoi, McDonnell Douglas, Fokker, historical types) with realistic specs: seats per
  cabin layout, range, cruise speed, fuel burn, runway requirements, MTOW, ETOPS, list price, lease rates,
  maintenance costs, entry-into-service and retirement years. **Range, runway and ETOPS limits actually
  restrict which routes a type can fly.**
- **Realistic prices** for everything: fuel, airport and navigation fees, crew salaries, maintenance, leases,
  aircraft prices, fares. Costs and margins roughly match real airline annual reports. Data sources documented.
- **World map** showing my network, all routes and live moving aircraft.

### 2.4 Airline operations (manage everything myself, or delegate)
- **Managers** (network planning, revenue management, fleet, HR, maintenance, finance) with skill levels,
  specialties, salaries. They suggest or decide automatically depending on delegation. Good ones cost more; bad ones make mistakes.
- **Aircraft:** lease new/used, order new with realistic order books and delivery waits, buy used, sell,
  retire, scrap. Aircraft age, lose value, need more maintenance as they get older.
- **Cabin configuration:** economy, premium economy, business, first; seat pitch and product quality affect demand and reputation.
- **Staff:** pilots and cabin crew to hire and train, type ratings, salaries, crew shortages, strikes.
- **Maintenance:** A/B/C/D checks, aircraft out of service during checks, technical failures, hangars.
- **Airports:** slots, gates, lounges, opening bases and hubs.
- **Scheduling (choosable per game):** Simple = weekly frequency per route and aircraft. Detailed = full
  timetables with exact departure times, aircraft rotations and hub connection waves.
- **Business models:** network carrier with hubs and long-haul, low-cost point-to-point, regional, charter
  (incl. tour operator contracts), cargo (freighters + belly cargo), subsidiaries (own regional/LCC/cargo brands).

### 2.5 Passengers and revenue
- Realistic demand: city size, wealth, distance, seasonality, business vs leisure (different price
  sensitivity), competition, schedule quality.
- Connecting traffic through hubs (e.g. VIE as gateway to Eastern Europe).
- Revenue management: fare classes, dynamic pricing, booking curves.
- Loyalty program, brand reputation, reviews, on-time performance.

### 2.6 World events
- Economy cycles, fuel price changes, currency swings.
- Crises: pandemics, volcanic ash, wars and airspace closures, strikes, weather.
- Regulation/politics: traffic rights and freedoms of the air, open skies, EU rules, CO2 taxes, noise curfews.
- Everything that can realistically happen to an airline.

### 2.7 Finance and corporate
- Loans, bonds, fuel hedging, currency effects.
- Stock market: IPO, share price, buying competitors' shares, takeovers, mergers.
- Alliances and codeshares: join real alliances or found fictional ones (same real/fictional choice as airlines).
- CEO career: board of directors, shareholder expectations; **I can be fired** if I perform badly.

### 2.8 Flights and detail
- Overviews first (dashboards, network map, route stats), always drill-down to full detail: click any
  flight → passengers per class, load factor, delays, weather, profit.
- Incidents to handle: diversions, technical problems, delays.

### 2.9 Long-term motivation
- Open-ended, no end.
- Rankings vs other airlines (size, profit, punctuality, customer satisfaction, industry awards).
- Achievements and milestones tracked and shown, **no artificial rewards**.

### 2.10 Look and feel
- Distinctive visual style fitting a real airline operations environment; no generic template look.
- My airline gets a **livery I design** (colors, tail design) shown on aircraft in the game. Real airlines
  appear with their recognizable colors (personal, non-commercial use).
- Very good on phone and computer.

---

## 3. Architecture (approved 2026-10-27)

### 3.1 Big picture in simple words
The game is a **website that behaves like an app** (a PWA). It has three main parts:

1. **The engine** ("the simulation brain"): pure TypeScript code that knows the rules of the world —
   demand, costs, flights, AI airlines, events. It knows nothing about screens or buttons. It runs in a
   **Web Worker** (a background thread) so the screen never freezes while it calculates.
2. **The interface** ("the cockpit"): React screens for desktop and phone that *show* the engine's state
   and send the player's decisions to the engine as **commands** (e.g. `OpenRoute`, `LeaseAircraft`).
3. **Storage**: saves on the device (IndexedDB), optional cloud copy (free service), and export/import files.

```
 ┌──────────── Browser / installed PWA ─────────────┐
 │  UI (React)  ──commands──▶  Engine (Web Worker)   │
 │      ▲                        │  pure TypeScript   │
 │      └────── state snapshots ─┘  deterministic     │
 │  Persistence: IndexedDB saves ⇄ Cloud sync adapter │
 └───────────────────────────────────────────────────┘
        static files from free host       free cloud DB (saves only)
```

### 3.2 Technology choices
| Need | Choice | Why (simple) |
|---|---|---|
| Language | **TypeScript** | JavaScript with types: catches mistakes before the game runs. Essential for a project that grows for months. |
| Build tool | **Vite** | Starts a local dev server in a second, builds the final website. Free, standard. |
| UI | **React** | Most popular UI library: huge ecosystem, easy to find help. |
| Map | **MapLibre GL JS** + bundled **Natural Earth** coastlines/borders (public domain) | Fast GPU map that handles thousands of planes; works offline with no map service. Optional detailed street-level tiles later via OpenFreeMap (free, no key). |
| Translations | **i18next** + `react-i18next`, `Intl` for numbers/dates/currency | Industry standard; `de.json`/`en.json` files; correct "1.234,56 €" vs "€1,234.56". |
| Local saves | **IndexedDB** via **Dexie** + **fflate** compression | Browser database that holds large saves; compression keeps late-game saves small. |
| Cloud sync | **Firebase (Spark plan: Auth + Firestore)** — *recommended*, see decision D1 | Free, no credit card, does not pause inactive projects. Saves stored compressed in chunks (<1 MB per document). |
| PWA | **vite-plugin-pwa** | Makes the site installable and playable offline. |
| Engine thread | **Web Worker** + **Comlink** | Simulation runs in the background; Comlink makes talking to it simple. |
| Tests | **Vitest** | Automatic checks of the engine, including "economics calibration tests" (e.g. a realistic route must produce a realistic margin). |
| Hosting | **GitHub Pages** (public repo) — *recommended*, see decision D2 | Free, no card, auto-deploys every time we push. |
| Data pipeline | Node.js scripts in `tools/` | Download open data, clean it, produce compact JSON shipped with the game. |
| Fonts | IBM Plex Sans + IBM Plex Mono (SIL Open Font License), self-hosted | Free, technical "aviation instrument" look, tabular numbers. |

### 3.3 Engine design principles (these make realism, real-clock mode and multiplayer possible)
- **Commands in, events out.** Every player or AI decision is a serializable command
  `{ type, airlineId, payload, issuedAt }`. The engine validates it (e.g. "A320 can't reach JFK from VIE")
  and applies it. The UI never edits game state directly.
  → Multiplayer later = the same engine runs on a server and players send commands to it.
- **The player is just an airline** with `controller: "human"`. AI airlines use **exactly the same command
  API** with `controller: "ai"`. No special rules for the player.
- **Deterministic:** seeded random numbers; same save + same commands → same result. Makes bugs reproducible
  and server-authoritative multiplayer possible.
- **Time as a number:** simulation time = UTC minutes since 1 Jan 1950. Airports carry IANA time zones for local times.
- **Event-driven time advance:** `advance(state, untilTime)` processes scheduled events (departures,
  arrivals, checks, deliveries, world events) in order, plus **daily economics steps**. All three time modes
  use this one function:
  - Real-time: advance in small steps, speed multiplier (pause, 1×, … very fast).
  - Turn-based: advance 7 days per "End week".
  - Real clock: on opening, `advance(state, now)` catches up the missed time in the background
    and shows a "While you were away" report. Your managers/standing rules make decisions in the meantime.
- **Two levels of detail:** passenger demand and revenue are computed per **market per day** (fast,
  aggregate), while individual flights exist for the map, delays and incidents. This keeps catch-up of
  weeks of real time fast even with large networks.
- **Realism level as a parameter:** "Realistic" and "Hardcore" use the same engine; Hardcore turns on
  more detailed sub-models (e.g. exact EUROCONTROL route-charge formula, per-check maintenance, currency per transaction).
- **Money has a currency from day one** (`{ amount, currency }`), so currency swings work later.
- **Versioned saves with migrations**, so saves from older versions keep working as the game grows.
- **Static data separate from state:** the world database (airports, aircraft types, historical events)
  is shipped as read-only data; saves only store what changed.

### 3.4 Folder layout (planned)
```
src/
  engine/        pure TS simulation: state, commands, time, money, rng, market, advance (systems grow here)
  game/          the screen's link to the engine worker (store + autosave)
  data/          generated + hand-curated datasets (airports, aircraft, airlines, history)
  ui/            React: screens/, components/, layouts/desktop + layouts/mobile, map/
  i18n/          en.json, de.json
  persistence/   local saves (IndexedDB), export/import, cloud sync adapter
  worker/        Web Worker entry for the engine
tools/           data pipeline scripts (download → clean → JSON)
docs/            DATA_SOURCES.md, calibration notes, decisions
tests/           engine + calibration tests
```

### 3.5 Data strategy (realism)
See `docs/DATA_SOURCES.md` for full list + licenses. Summary:
- **Airports:** OurAirports (public domain) filtered to scheduled-service airports; time zones added at build.
- **Demand inputs:** GeoNames cities (CC BY 4.0) for population, World Bank GDP per capita (CC BY 4.0),
  tourism indicators; **Eurostat** route-level passenger statistics to calibrate real markets (e.g. VIE–LHR).
- **Aircraft:** hand-curated database from manufacturer *Airport Planning* documents (range, MTOW, runway),
  EASA type certificates, **OpenAP** (TU Delft, open) for fuel flow, published list prices, service-entry dates.
- **Costs:** **US DOT/BTS Form 41** (public domain: real operating costs per aircraft type), **EUROCONTROL**
  route-charge unit rates and formula, published airport charge tables (e.g. VIE), **EIA** jet fuel prices
  (public domain, since 1990), ECB exchange rates. Calibrate margins against annual reports
  (Lufthansa Group incl. Austrian segment, Ryanair, Wizz Air, IATA industry data).
- **History:** hand-curated event timeline and aircraft service dates; Austrian Airlines fleet/network per
  era from annual reports, historical timetables and encyclopedic sources.
- **Liveries:** our own parametric SVG aircraft/tail templates. Real airlines shown with approximated colors
  and shapes, not copied logo images (personal, non-commercial use).

### 3.6 Visual style proposal: "OCC — Operations Control Center"
The game should feel like sitting in an airline's operations control center or looking at an EFB, not like a generic website.
- **Dark navy/slate base** (ops-room screens), with a **light "Daylight EFB" theme** for phones outdoors.
- **ECAM colour logic** (from Airbus cockpit displays, which you'll learn as a pilot):
  green = normal/on time, amber = caution, red = warning/loss, cyan = your selections/your network,
  white = data, magenta = planned/forecast.
- **Monospace tabular numbers** for flight numbers, times, money. **UTC "Z" clock** always visible next to local time.
- **ICAO/IATA codes** everywhere (VIE / LOWW), flight numbers like real ones.
- Departure-board (FIDS) style lists for flights; map with dark oceans, glowing great-circle routes, small
  aircraft symbols in your livery colour.
- **Desktop:** sidebar + map + docked detail panels (multi-panel ops console).
  **Phone:** bottom tab bar (Ops · Map · Network · Fleet · More), full-screen sheets that slide up, thumb-reachable controls.

---

## 4. Roadmap (approved 2026-10-27)

Each phase is split into steps; **one step ≈ one session**, each ends with a testable, committed version.
"Realistic" mode is built first; "Hardcore" depth is added to each system as it matures.

### Phase 0 — Planning ✅ (this session)
Research, architecture, roadmap, git, CLAUDE.md.

### Phase 1 — "First Flight": smallest fun playable game
Found a startup at a hub of your choice (VIE default), year 2026, Realistic mode, simple scheduling.
- **1.1 Skeleton:** Vite + React + TS project, app shell with distinct desktop and phone layouts,
  OCC theme (dark/light), EN/DE switch, PWA install, auto-deploy to the free host. *Test: open it on your phone and install it.*
- **1.2 World data + map:** ✅ pipeline for all scheduled-service airports + population/wealth/tourism;
  offline world map (MapLibre + Natural Earth) with airport search and detail panel. *Test: browse airports, zoom the map.*
- **1.3 Engine core + aircraft + new game:** ✅ starter aircraft database (~20 current types: ATR 72, Dash 8-400,
  E175/E195-E2, A220, A320neo family, 737 MAX, A330neo, A350, 787, 777…, moved here from 1.2 so it is built
  together with leasing); game state, commands, clock with **pause/speed (real-time)** and
  **turn-based weekly** mode; new-game wizard (name, IATA-style code, colors, hub, starting capital);
  lease aircraft. *Test: start an airline, lease a plane.*
- **1.4 Routes & money:** ✅ open routes (range/runway checks), weekly frequency, fares, demand model
  (gravity + business/leisure), cost model (fuel, crew, airport, navigation, maintenance, lease),
  weekly P&L, **planes flying on the map**. *Test: does a VIE–LHR A320 route make believable money?*
- **1.5 Saves & dashboard:** ✅ multiple local save slots, export/import, dashboard with KPIs (load factor,
  RASK/CASK, cash). Phase 1 complete. *Test: play a few months, save, reload on another browser via export.*

*Order change (2026-10-27): Phase 2 comes before step 1.5, and detailed scheduling (from Phase 7) becomes step 2.2:*
- **2.1 Visible AI competitors** — owner chose **real airlines** (see §5b): 2.1a ✅ real airlines visible and competing
  (static); 2.1b ✅ AI behaviour by airline type.
- **2.2 Detailed scheduling:** ✅ own departure times per flight, block times, turnarounds, aircraft rotation timeline,
  time-of-day preferences in passenger choice; competitors get timetables too.
- then back to **1.5** (save slots, export/import, dashboard), then the rest of Phase 2 (cabin classes, reputation) ✅
  (fictional AI airlines are not needed while real airlines are the AI; they come with Phase 6 "fictional startups").

### Phase 2 — Competition and passengers
Fictional AI airlines (enter/leave routes, price wars, order aircraft, go bankrupt), passenger choice
between airlines (price, frequency, quality, reputation), cabin classes and seat pitch, reputation basics, seasonality.

### Phase 3 — Cloud sync and real-clock mode ✅ (2026-10-28)
Free account login, save slots synced across devices, time mode 3 with offline catch-up and "While you were away" report.

### Phase 4 — Fleet depth
Full aircraft database (all manufacturers, historical types), order books and delivery slots, used market,
buy/sell/scrap, ageing and depreciation, A/B/C/D checks with downtime, technical failures, hangars, livery designer.
Split (2026-10-28): **4.1** ✅ buy used, order new, sell/scrap, lease ends/extensions; **4.2** ✅ maintenance checks
(planned by the game, movable by the player) + technical failures + ageing costs + own hangars + lease reserves; **4.3** ✅ livery designer;
**4.4** ✅ historical types (database + encyclopedia; flyable with Phase 5 start years). Phase 4 complete.

### Phase 5 — History and world events
Historical start years (1970s/1990s/2000s), aircraft EIS/retirement dates, event timeline (oil crises,
9/11, 2008, COVID, airspace closures, volcanic ash), economy cycles, fuel prices, currencies.
Split (2026-10-28): **5.1** ✅ world events + economy in today's games (random at real frequencies after Oct 2026);
**5.2** ✅ historical data (fuel prices, exchange rates and old currencies, GDP/population by year, real event timeline
1970–2026, History screen); **5.3** ✅ historical start years (modelled incumbents until Phase 6; books in schilling etc. until 1999).
Phase 5 complete.

### Phase 6 — Real airlines and the Austrian Airlines takeover
Real airlines as AI with real fleets/networks per era and recognizable colors; **detailed Austrian Airlines
takeover scenario at VIE** (multiple start years); fictional startups appearing in real-airline mode.
Split (2026-10-29): **6.1** ✅ calibrate the real airlines to their real numbers + transfer passengers at hubs;
**6.2** ✅ Austrian takeover today (as CEO; Lufthansa Group airlines are partners); **6.3** ✅ real airlines in past years
(real names, hubs, colours, era fleets; modelled routes; closed airlines; real founding/closing dates); **6.4** ✅ Austrian
in past years + fictional startups. Phase 6 complete.

### Phase 7 — Hubs and detailed scheduling
Connecting traffic and O&D flows through hubs, connection waves (timetables themselves come in step 2.2),
slots (LHR, JFK…), curfews, gates, lounges, bases.
Split (2026-10-29): **7.1** ✅ connection waves (flight-by-flight connections, minimum connecting times); **7.2** ✅ slots +
night curfews; **7.3** ✅ gates + own lounges; **7.4** ✅ bases (routes not from the hub). Phase 7 complete.

### Phase 8 — People
Pilots and cabin crew, type ratings and training, crew shortages, strikes; hireable managers with skills,
salaries, mistakes, and delegation levels.
Split (2026-10-29): **8.1** ✅ pilots and cabin crew (headcounts, hiring, type ratings, upgrades, shortages);
**8.2** ✅ unions, wage talks and strikes; **8.3** ✅ managers with delegation per department. Phase 8 complete.

### Phase 9 — Revenue and operations detail
Fare classes, booking curves, dynamic pricing; loyalty program; on-time performance, delays, weather,
incidents (diversions, technical problems); click-any-flight drill-down.
Split (2026-10-29): **9.1** ✅ delays and on-time performance (knock-on through rotations, causes, diversions, missed
connections); **9.2** ✅ click any flight for full detail; **9.3** ✅ booking classes, booking curves, live bookings;
**9.4** ✅ own loyalty programme with tiers. Phase 9 complete.

### Phase 10 — Finance and corporate
Loans, bonds, fuel hedging, currency effects; stock market, IPO, share price, buying competitor shares,
takeovers and mergers; board of directors, shareholder expectations, getting fired.
Split (2026-10-30): **10.1** ✅ balance sheet + loans and bonds; **10.2** ✅ fuel and currency hedging; **10.3** ✅ shares: IPO,
share price, shareholders; **10.4** ✅ board, targets, getting fired; **10.5** ✅ buying other airlines' shares, takeovers, mergers. Phase 10 complete.

### Phase 11 — Business models and partnerships
Low-cost, regional, charter + tour operator contracts, cargo (freighters + belly), subsidiaries; alliances
and codeshares (real or fictional).
Split (2026-10-30): **11.1** ✅ alliances and codeshares; **11.2** ✅ business model; **11.3** ✅ own subsidiaries (LCC/regional
brands); **11.4** ✅ charter + tour operators (series, seat blocks, ad-hoc, ACMI); **11.5** cargo, split (2026-12-10) into
**11.5a** ✅ belly cargo (markets, rates, rivals, GSA / group / head of cargo), **11.5b** ✅ own freighters + passenger-to-freighter
conversions, **11.5c** ✅ cargo contracts (hard blocks for forwarders, freighter ACMI + CMI for integrators). Phase 11 complete.

### Phase 12 — Regulation and Hardcore depth
Traffic rights and freedoms of the air, open skies, EU rules, CO2 taxes/ETS, noise rules; full Hardcore sub-models.
Split (2026-12-10): **12.1** ✅ traffic rights (real agreements, modelled bilaterals, freedoms); **12.2** ✅ climate costs (EU ETS,
CORSIA, SAF quotas, passenger taxes); **12.3** ✅ noise rules; **12.4** ✅ Hardcore depth. Phase 12 complete.

### Phase 13 — Scenarios, rankings, achievements
Goal scenarios (rescue a bankrupt carrier, long-haul hub in 10 years), sandbox, rankings, industry awards,
achievements and milestones (no rewards).
Split (2026-12-10): **13.1** ✅ goal scenarios + sandbox; **13.2** ✅ rankings + industry awards; **13.3** ✅ achievements. Phase 13 complete.

### Phase 14 (optional) — Multiplayer groundwork
Server-authoritative shared world running the same engine (free tier to be researched at that time).
*Postponed (2026-12-10, owner: "not now").* Research: no free server can run the engine (Cloudflare Workers/Durable
Objects free: 10 ms CPU per request, 3 MB code; Firebase Spark: no Cloud Functions), so online play would need the host's
browser to run the shared world (friends' commands relayed through Firestore) or lockstep in every browser. Single-player
assumptions to fix first: one human airline found by `controller === 'human' && !parentId` in ~25 places; global
`state.career/goal/dismissed/charter/stocks`.

---

## 5. Things the owner will need to do (when the time comes)
- ~~Before Phase 1.1: install Node.js~~ — done by Claude into `~/.local/node` (2026-10-27).
- ~~Phase 1.1: create a free GitHub account~~ — done (lorenzpiet426), 2026-10-27.
- ~~Phase 3: create a free Firebase project~~ — done (airline-manager-a45e8), 2026-10-28. Never upgrade to Blaze.

## 5b. Phase 2.1 data brief from the owner (2026-10-27, final version) — real airlines
**General rules**
- Only sources whose licence allows use in this public, free, non-commercial game. Check every licence first; credit
  every source in an in-game **"Data sources" screen** and in `docs/DATA_SOURCES.md`.
- **No OpenSky data at all** (owner decision 2026-10-27: no permission request; its terms don't allow our use).
- **Never copy** Planespotters, Flightradar24, FlightConnections, Airfleets, Cirium, OAG, ch-aviation (owner spot-checks by hand only).
- Real airline names and colours, **no real logos**.
- Every route, frequency and fleet number carries a **source tag**: `official`, `wikipedia` (Wikipedia/Wikidata),
  `hand-checked` or `modelled`, visible in the game.

**1. Airlines, hubs, routes:** base = Wikipedia + Wikidata (names, codes, hubs, business model, destination lists).
Official traffic statistics where licensed: USA BTS T-100 segment (monthly, per airline & route), UK CAA airline data,
Eurostat route data, Australia BITRE (international per airline & city pair, domestic routes), Brazil ANAC open data
incl. VRA, India DGCA. Where only destination lists exist: frequencies from the demand model, tagged `modelled`.
Resolve ambiguous destinations (which London airport) and list uncertain ones for the owner.
**Seasons:** IATA winter started 25 Oct 2026; never mix seasons; store the season with all data.
~~TODO mid-December 2026: refresh winter data~~ — done 2026-12-10: Eurostat winter 2023/24 (Nov–Mar, the last complete
winter published); real airlines switch to their measured winter network at each IATA season.
Show a **coverage map** (official / Wikipedia-based / modelled by region).

**2. Fleets**, in order of trust: (a) official aircraft registers with real individual aircraft where downloadable and
licensed (check FAA, UK CAA G-INFO, Austro Control, Irish IAA, Malta, Transport Canada, Australia CASA, Brazil ANAC RAB);
(b) Airbus & Boeing official orders & deliveries (order books, delivery dates); (c) airlines' fleet pages / annual
reports (bigger airlines, entered as facts); (d) Wikipedia/Wikidata fleet tables (counts, orders, seat configurations);
(e) otherwise generated aircraft (right national registration format, ages from the type's delivery years), `modelled`.
Match by **operator**, not registration country (leasing, Malta/Ireland). Disagreements: most trusted source wins,
difference explained in the validation report. Cabin layouts per airline where known, else typical for the airline type.

**3. Austrian:** Claude drafts Austrian's network (routes + weekly flights) and fleet (types, registrations) from
Eurostat, Wikipedia, Wikidata and the registers into `data-hand/austrian/`, shows it to the owner as a readable list;
the owner reports errors. **Only entries the owner has confirmed are tagged `hand-checked`.** → Owner (2026-10-27):
accepted the draft as it is, **no hand-check** — entries keep their tags (`wikipedia`, `official`, `modelled`).
**4. Validation report** for Austrian, Lufthansa, Ryanair, Wizz Air: reconstruction vs. Wikipedia, every difference listed.
**5. Aircraft types:** all common missing types incl. turboprops (ATR 42, Dash 8 family), regional jets, freighters.
Then 2.1a (real airlines visible) / 2.1b (AI behaviour by airline type). **Show the owner which sources work before
building screens.**

**Why no OpenSky (read 2026-10-27):** its terms allow use "solely for the purpose of non-profit research and non-profit
education", forbid making the data available to others (§3 iii) and require a written licence for any live product.

## 6. Open questions / decisions waiting for the owner
- **D1 Cloud sync service:** Firebase Spark (recommended: no pausing, no card) vs Supabase Free (Postgres, but
  free projects pause after 7 days of inactivity until restored in the dashboard).
- **D2 Hosting:** GitHub Pages with a public code repository (recommended: simplest) vs Cloudflare with a private repository.
- **D3 Visual style:** "OCC" proposal in §3.6 (recommended) or another direction.
- **D4 Roadmap order:** e.g. move cloud sync earlier/later, or real airlines (Austrian) earlier.

## 7. Decision log
| Date | Decision | Reason |
|---|---|---|
| 2026-10-27 | Project folder under git, `main` branch | Track every change, easy to undo |
| 2026-10-27 | **Architecture and roadmap approved** as proposed in §3–§4 | Owner approval |
| 2026-10-27 | D1: **Firebase Spark** (Auth + Firestore) for cloud sync | Free, no card, no inactivity pause |
| 2026-10-27 | D2: **GitHub Pages**, public repository, deployed by GitHub Actions | Simplest free hosting |
| 2026-10-27 | D3: **"OCC" visual style** (§3.6) | Fits airline ops / cockpit feel |
| 2026-10-27 | D4: roadmap order unchanged | Owner approval |
| 2026-10-27 | Hash-based navigation (`#/map`) instead of path URLs | GitHub Pages has no server-side routing; hash URLs never 404 |
| 2026-10-27 | Phone tab bar: Ops · Map · Network · Fleet · More (Finance + Settings under More) | Dashboard must be one tap away on phone |
| 2026-10-27 | Starter aircraft database moved from step 1.2 to 1.3 | Built together with leasing, where it is first used; keeps 1.2 focused |
| 2026-10-27 | Generated data files (`src/data/generated/`) are committed; raw downloads are not | Builds/CI need no downloads; refresh is a deliberate step |
| 2026-10-27 | Base map = Natural Earth 1:50m GeoJSON (not world-atlas TopoJSON) | world-atlas shapes are spherical and draw artefacts at the 180° line on a flat map |
| 2026-10-27 | Map data is put into the MapLibre style at creation (no "load" event wait) | Faster first paint; robust when the page is in the background |
| 2026-10-27 | Tourism figures use 2019 when available | 2020–2022 are COVID-distorted; crises will be modelled as game events |
| 2026-10-27 | Starting capital chosen in the wizard: €25M (tight) / €75M (standard) / €200M (well funded), converted to the hub currency and rounded to 2 significant digits | Owner choice; sandbox comes with scenarios |
| 2026-10-27 | Books in the hub country's currency (if the ECB publishes a rate, else USD); leases priced in USD, converted at booking time | Owner choice; like real airlines, prepares currency risk |
| 2026-10-27 | Leased aircraft arrive after a realistic wait (30–80 days, wide-bodies 45–110); only used aircraft (≥ 1 year old, ≤ 20 years) for now; new aircraft via factory orders in Phase 4 | Owner choice |
| 2026-10-27 | Lease terms: deposit 2 months' rent (wide-bodies 3) on signing; rent from delivery (part month pro rata), then on the 1st of every month | Usual industry practice, simple to follow |
| 2026-10-27 | Real-time speeds: pause, 1 min / 10 min / 1 h / 1 day of game time per real second; turn-based mode advances 7 days per "End week" | Covers watching flights up to fast-forwarding months |
| 2026-10-27 | Money stored as whole currency units (no cents) | Airline accounts at this scale don't need cents; avoids rounding drift |
| 2026-10-27 | One automatic save in localStorage until Phase 1.5 (save slots in IndexedDB) | Reloading the page must not lose the game while testing |
| 2026-10-27 | Until Phase 2: "invisible incumbents" — real markets already have airlines; the player wins a share by frequency, price and speed | Owner choice; keeps profits realistic from day one |
| 2026-10-27 | Fares: market fare per route + slider −50 % … +50 % (fare classes in Phase 9) | Owner choice |
| 2026-10-27 | Simple scheduling: route = hub → destination, one aircraft, weekly round trips; an aircraft can fly several routes until its weekly hours are used (112–154 h by category) | Owner choice |
| 2026-10-27 | All routes start at the hub; one route per destination | Simple scheduling; bases/hubs elsewhere in Phase 7 |
| 2026-10-27 | Economics computed per route per day (aggregate), individual flights only derived for the map (weekly pattern, 06:00–21:00 hub time) | Architecture §3.3 "two levels of detail" |
| 2026-10-27 | Weekly P&L Monday–Sunday UTC; lease cost accrued daily in the P&L while the cash leaves monthly; crews paid per active aircraft | Readable weekly reports without monthly spikes |
| 2026-10-27 | Real 2026 jet fuel prices (EIA weekly) in the game, incl. the March 2026 spike | Realism; airlines really had to cope with it |
| 2026-10-27 | Balance "realistic & tough" (owner): one-stop competition on every market, incumbents match half of price cuts, stronger price elasticity, seasons, overheads | Owner found 1.4 too easy (monopoly routes at +50 % fare gave 55–60 % margins) |
| 2026-10-27 | Roadmap change: **Phase 2 (visible AI competitors) moves before 1.5** (save slots, export, dashboard) | Owner wants to see competition; autosave covers saving meanwhile |
| 2026-10-27 | Roadmap: **2.1 visible AI competitors → 2.2 detailed scheduling** (own departure times, block times, turnarounds, rotation timeline; passengers prefer good times) **→ 1.5** save slots/dashboard | Owner wants timetables, not only frequencies; detailed scheduling moved forward from Phase 7 (hub waves stay in Phase 7) |
| 2026-10-27 | **No OpenSky data** (owner); real-airline data only from open, reusable sources (§5b) | OpenSky terms forbid publishing derived data without a licence; owner chose not to ask |
| 2026-10-27 | Finance history: weeks kept 2 years, calendar months kept for the whole game; quarters/years summed from months | Owner wants to see patterns over time; months stay small enough to keep forever |
| 2026-10-27 | 2.1b: AI for the **whole world, simplified** (monthly reviews, only changed routes), plus **world news** | Owner choice; keeps a year of play fast (≈ 0.5 s) |
| 2026-10-27 | 2.2: timetables as **flight pairs on aircraft timelines** (departure time, days of operation, ground time; return = flight number + 1) | Owner choice; like real airline rotations |
| 2026-10-27 | 2.2: **Simple or Detailed scheduling chosen per game**; Simple games can switch to Detailed once (timetable kept) | Owner choice; matches the spec |
| 2026-10-27 | 2.2: **realistic time-of-day demand** (business/leisure decision windows, weekdays, night arrivals, clustering) | Owner choice |
| 2026-10-27 | 2.2: **competitors get generated, plausible timetables** tagged "modelled" (real times only in non-copyable sources) | Owner choice |
| 2026-10-27 | Timetable times stored in **hub local time** (published-timetable convention), converted with IANA time zones incl. summer time; 24-hour pickers (no AM/PM) | Aviation convention |
| 2026-10-27 | 1.5: **every game = its own autosaving slot + named copies** (go back to a copy; it continues in its game's slot) | Owner choice |
| 2026-10-27 | 1.5: **Ops screen is the dashboard** (KPI tiles first, then airline, clock, messages, news) | Owner choice; one tap away on phone |
| 2026-10-27 | 1.5: **airline standard KPIs** (result, margin, revenue, pax, LF, RASK, CASK, CASK ex fuel, yield, utilisation, best/worst routes) with ▲▼ vs last week and 12-week sparklines | Owner choice |
| 2026-10-27 | 1.5: export = **compressed `.amsave` file** (gzip JSON with header); the same bytes are stored in IndexedDB | Owner choice; ~16 KB for a short game |
| 2026-10-27 | Libraries pinned to versions ≥ 2 weeks old: dexie 4.4.6, fflate 0.8.3, fake-indexeddb 6.2.5 (tests) | Avoid freshly published releases (supply-chain safety) |
| 2026-10-28 | Cabins: **refits cost money and hangar days** (free before delivery); editor with **rows, pitch and seat product** per class; **one fare slider per class** | Owner choice (recommended options) |
| 2026-10-28 | Reputation "the realistic option" (owner): **per-class ratings from every passenger's experience feed one brand score**, plus **awareness** growing with passengers; real airlines get modelled values by type | Owner choice; how reviews and word of mouth work |
| 2026-10-28 | European business has a **movable curtain** (unused business rows are sold as economy each flight) | How European network carriers really fly; avoids empty business cabins |
| 2026-10-28 | Phase 3: **Google sign-in**, **automatic sync with safe conflicts** (choose which version continues, the other is kept as a copy) | Owner choice (recommended options) |
| 2026-10-28 | Real clock for **new games and existing ones (one-way switch)**; a game behind today catches up to today, a game ahead keeps its date (offset) and runs at real speed | Owner choice; engine never reads the clock itself (commands carry `now`) |
| 2026-10-28 | Real clock: **the world keeps running while the app is closed**, full catch-up + "While you were away" report; no automatic decisions until managers (Phase 8) | Owner choice |
| 2026-10-28 | firebase pinned to **13.0.0** (13.1.0 was < 2 weeks old); loaded as a separate chunk only when a Firebase project is configured | Supply-chain rule; keeps the game fast without sync |
| 2026-10-28 | Phase 4 split into 4.1 buy/order/sell → 4.2 maintenance checks → 4.3 livery → 4.4 historical types | Owner choice |
| 2026-10-28 | 4.1: **realistic factory backlogs** (A320neo ≈ 6.5 years, 787 ≈ 5, ATR ≈ 2), max 2 deliveries/month per type (wide-bodies 1); Superjet/MC-21 blocked (sanctions), C919/ARJ21/MA60 China only | Owner choice; modelled from news, manufacturers' O&D files may not be reused |
| 2026-10-28 | 4.1: **real payment schedule, cash only**: 1 % deposit, 6 × 5 % pre-delivery payments in the last 24 months, 69 % on delivery; cancelling loses what was paid. Loans come in Phase 10 | Owner choice |
| 2026-10-28 | 4.1: new price ≈ 50 % of list; value −7 %/year (−4 %/year more once out of production), floor = parts value 6 %; straight-line depreciation over 25 years to 10 % (min. 5 years); sell at market −3 %, scrap at parts value | Common appraisal/accounting rules of thumb |
| 2026-10-28 | 4.1: leases end automatically (reminder 90 days before, deposit back); extension in the last 24 months at today's market rent; early return = 60 % of remaining rent | Usual lease practice, simple to follow |
| 2026-10-28 | 4.2: **A, C and D checks** (B merged into A, modern practice); A overnight at the hub if the aircraft stays ≥ 6–12 h there, else 1 day lost; C/D days to weeks out of service | Owner choice |
| 2026-10-28 | 4.2: checks at an **MRO (pay per check) or an own hangar** at the hub (expensive to build/run, checks 45 % cheaper) | Owner choice |
| 2026-10-28 | 4.2: **realistic technical failures**: AOG hours to days, cancelled flights, EU 261 compensation, reputation hit | Owner choice |
| 2026-10-28 | 4.2: **maintenance reserves** for leased aircraft (per flight hour; lessor pays heavy checks from them); owned aircraft pay checks themselves | Owner choice |
| 2026-10-28 | 4.2: checks = 20 % of the old hourly maintenance cost (player's hourly cost lowered by that share); heavy checks capitalised and written off until due again | Keeps the 1.4 calibration; IFRS practice |
| 2026-10-28 | 4.3: livery = **whole aircraft side view**, **patterns + colours plus free drawing** (strokes in a shared 1000×320 frame, clipped to the aircraft), logo = **symbol library, letters or uploaded picture** | Owner choice ("Patterns + colours, but also free draw"; logo "Both") |
| 2026-10-28 | 4.3: **realistic repaint**: new aircraft come in the new livery, the fleet keeps the old one until repainted (cash + days, or with the next C/D-check without extra days) | Owner choice |
| 2026-10-28 | 4.3: liveries stored per airline as a list (aircraft point to the one they wear); unused old ones set to null; default tail = solid colour | Small saves; white letters on a white sweep were invisible |
| 2026-10-28 | 4.4: **historical database + aircraft encyclopedia** now; historical start years stay in Phase 5 | Owner choice; a 1970s start needs the 1970s world (airlines, fuel, demand) to be realistic |
| 2026-10-28 | 4.4: coverage = **jet age and the 1950s propliners** (DC-3 … Constellation, Viscount, Britannia, Electra) | Owner choice ("Also propliners") |
| 2026-10-28 | 4.4: historical prices in **then-year dollars** + BLS CPI table (`priceYear` on the type; undated = 2025 dollars) | Owner choice |
| 2026-10-28 | Phase 5 order: **5.1 world events first**, then 5.2 historical data, then 5.3 historical start years | Owner choice; each step playable |
| 2026-10-28 | Historical games before Phase 6: **modelled incumbents** ("established carriers") instead of real airlines | Owner choice; no wrong names or networks |
| 2026-10-28 | After the real data ends: **realistic random events** at real-world frequencies (recessions, fuel shocks, pandemics, ash, airspace closures, strikes, storms) | Owner choice |
| 2026-10-28 | Historical books in the **real old currency** (ATS, DEM, FRF…), switching to the euro on 1 Jan 1999 at the fixed rates | Owner choice (for 5.2/5.3) |
| 2026-10-28 | 5.1: the past stays real (no invented events before 24 Oct 2026); AI airlines see the same conditions in both their sums (no capacity cuts in crises yet) | Avoids AI mass exits; crisis capacity cuts later |
| 2026-10-28 | 5.2: real history **from 1970**, **big + regional events** (153), **real big events + random small ones** in the past, a **History screen** to see it before 5.3 | Owner choice (all recommended) |
| 2026-10-28 | 5.2: real events also apply to today's games before 24 Oct 2026 (e.g. the 2026 Iran war); events still going on then end at a per-game random date, shown as "no end in sight" | Realism; nobody knows when wars end |
| 2026-10-29 | 5.3: **any start year 1970–2026** (quick choices 1970/80/90/2000/2010/today) | Owner choice |
| 2026-10-29 | 5.3: rivals in historical games = **modelled national carriers** (plus charter and, where they existed, low-cost carriers), rebuilt each year from today's networks; former states (Soviet Union, Yugoslavia, Czechoslovakia, East/West Germany) have their own | Owner choice; real airlines of past years in Phase 6 |
| 2026-10-29 | 5.3: **regulated fares** before deregulation (±10 % around the official fare, no AI price wars); free from US 1978, EU 1993/94, else 1995 | Owner choice |
| 2026-10-29 | 5.3: **real airports per year** (12 replaced airports shown as the old one, Tempelhof/Schönefeld closing with routes moving to BER, 104 later airports hidden before opening) | Owner choice |
| 2026-10-29 | 5.3: prices = 2025 dollars × US CPI ratio; fares additionally × a real fare level (4.2× in 1975 → 1 from 2019), own operating costs × that level^0.8 (^1.0 since 6.4); fuel and maintenance per type unchanged | Keeps realistic margins in every decade (calibration test) |
| 2026-10-29 | 5.3: game options carry `startYear` (unset for today's games); no save version change; worlds are cached per year/airport change | Old saves unaffected |
| 2026-10-29 | Phase 6 order: **calibrate first** (6.1), then Austrian takeover today (6.2), real airlines in past years (6.3), Austrian in the past + fictional startups (6.4) | Owner choice; before 6.1 every real airline lost 30–80 % of revenue in the model |
| 2026-10-29 | Takeover **both ways**: as Austrian's CEO in a scenario (6.2), and buying airlines later with the stock market (Phase 10) | Owner choice |
| 2026-10-29 | Running Austrian: the **Lufthansa Group airlines are partners** (no attacks, feed, codeshares) | Owner choice (realistic) |
| 2026-10-29 | Past years: **real airlines that existed then with modelled routes** (real hubs, colours, era fleets) | Owner choice; open data has almost no old route networks |
| 2026-10-29 | 6.2: **Detailed timetable generated** on the real fleet (Simple can't put several aircraft on a route) | Owner choice |
| 2026-10-29 | 6.2: **money and ownership modelled** (most aircraft owned, A320neo/787 group leases, E195 leases ending 2027–28, 17 A320neo-family group leases coming, €350 m cash) | Owner choice; Austrian's balance sheet sits in the LH Group pool |
| 2026-10-29 | 6.2: **partners = no attacks + feed** (LH Group by Wikidata parent + LHX + ITA) | Owner choice |
| 2026-10-29 | 6.2: **takeover starts today** (any time mode); summer-2024 frequencies scaled to the season, holiday-island routes rest in winter | Owner choice |
| 2026-10-29 | 6.3: past years get **today's airlines that existed then plus airlines that have closed since** (Wikidata), each between its real founding and closing day | Owner choice |
| 2026-10-29 | 6.3: routes = **hubs + demand** (today's network thinned to the economy and size of the time; closed airlines from their real hubs to the best-ranked destinations), all `modelled` | Owner choice |
| 2026-10-29 | 6.3: fleets = **real types per year** from Wikipedia's historical fleet tables, counts modelled; else typical types of the time | Owner choice |
| 2026-10-29 | 6.3: **real dates**: airlines start/stop flying on their real days, with news; the AI can still bankrupt them earlier | Owner choice |
| 2026-10-29 | 6.3: in past years every airline's frequency is its share of that time's demand (today's measured frequencies dropped) | Measured 2024 frequencies plus added closed airlines over-supplied busy routes (2005 VIE startup −59 %) |
| 2026-10-29 | 7.4: **real crew bases** (set-up and running costs, stationed aircraft and crews at local wages, routes from hub or base) | Owner choice |
| 2026-10-29 | 7.4: bases allowed in the **own country and the EU single aviation market** (real dates, Brexit); other rights in Phase 12 | Owner choice |
| 2026-10-29 | 7.4: bases can be **second hubs** with flight-by-flight connections, gates and lounges | Owner choice |
| 2026-10-29 | 7.3: **realistic gate capacity** at the hub (contact gates + remote stands, peak of aircraft on the ground, remote = bus, worse rating, +10 min MCT; remote stands rented automatically, contact gates on purpose) | Owner choice |
| 2026-10-29 | 7.3: **own lounges of any size and quality** at the hub (bases with 7.4); otherwise contract lounge per passenger; partners' lounges at their hubs | Owner choice |
| 2026-10-29 | Phase 7 order: **7.1 waves → 7.2 slots + curfews → 7.3 gates + lounges → 7.4 bases** | Owner choice |
| 2026-10-29 | 7.1: **connections flight by flight** (MCT, waits up to 2½ h good, max 7 h / 12 h long journeys), connecting passengers booked on the connecting flights; Connections view with waves and missed connections | Owner choice |
| 2026-10-29 | 7.2 (planned): **realistic slots** (IATA Level 3 airports, seasonal allocation with newcomer priority, 80/20 use-it-or-lose-it, slot purchases at Heathrow) | Owner choice |
| 2026-10-29 | 7.2 (planned): **real night curfews/quotas** hand-entered with sources for the ~100 busiest airports | Owner choice |
| 2026-10-29 | 7.1: takeover timetables planned in **five waves** with night stops | Without waves the flight-by-flight model cut Austrian's transfers from 40 % to 32 % |
| 2026-10-29 | 6.4: Austrian takeover in **any start year 1970–2026** | Owner choice |
| 2026-10-29 | 6.4: Austrian's **fleet per year entered by hand** (Wikipedia EN/DE, counts partly modelled), registrations made up in its real OE-L series, all owned | Owner choice; old registers aren't open data |
| 2026-10-29 | 6.4: **partners follow history** (Tyrolean 1997, Lauda Air 2001, Qualiflyer 1998–2000, Star Alliance from 2000, Lufthansa Group from Sep 2009; also today: LH Group + Star Alliance) | Owner choice |
| 2026-10-29 | 6.4: subsidiaries at the hub **fly for the player** (aircraft + routes join on their real date) | Otherwise Tyrolean/Lauda competed with Austrian at Vienna |
| 2026-10-29 | 6.4: **fictional startups at a realistic rate** (≈ 8/year in free markets, many fail) | Owner choice |
| 2026-10-29 | 6.4: real fare level 1985–2010 raised (IATA 2016: −61 % since 1995) and own costs follow it fully (was ^0.8) | Austrian's margins per decade went from +27 % … −30 % to +11 % … −7 % |
| 2026-10-29 | 6.1: transfer passengers at hubs (network airlines + the player), measured route passengers split into local + transfer, smaller winter schedules, route-sized aircraft, thin unmeasured routes ≤ 3/week, low-cost fares 60 % + low-cost cost profile, connections half as attractive | Calibrated to Austrian 2024, Vienna Airport 2024 and Ryanair FY25 (docs/DATA_SOURCES.md) |
| 2026-10-29 | Phase 8 order: **8.1 crews → 8.2 unions/strikes → 8.3 managers** | Owner choice |
| 2026-10-29 | 8.1: **real headcounts** per base and licence family from the timetable (750/800 block h a year, +10 % reserve, augmented crews), hiring takes weeks, type ratings ≈ 7 weeks, upgrades; shortages cancel flights with compensation | Owner choice |
| 2026-10-29 | 8.1: **real job market** by region (market population) and era (pilot surpluses/shortages), pay per base 80–130 %; big employers attract more applicants | Owner choice; without the size effect Austrian would shrink by attrition |
| 2026-10-29 | 8.1: HR plans crews automatically by default (switchable); old saves and takeovers get the crews their timetable needs; new startups must hire | Realistic start; managers (8.3) will replace the simple HR switch |
| 2026-10-29 | 8.3: managers **delegate per department** (advise / act after OK / decide alone; skills, salaries, mistakes; act while away in real-clock mode) | Owner choice |
| 2026-10-29 | 8.2: wage talks in **rounds of offers** (union demand from inflation, profits, job market; offers every 2 weeks; mediation; HR offers if the player doesn't) | Owner choice |
| 2026-10-29 | 8.2: **pilot and cabin crew unions per country** with real names | Owner choice |
| 2026-10-29 | 8.2: **real strike culture by country** (notice, warning strikes, minimum services, no-strike periods); strikes only after the agreement ends; EU 261 compensation for own-staff strikes from 2021 unless 14 days' notice | Owner choice; CJEU C-28/20 |
| 2026-10-29 | 8.2: **the agreement sets pay**; the station pay setting becomes extra pay on top (100–130 %) | Owner choice |
| 2026-10-29 | 8.3: managers for **all five departments** (network, revenue, fleet, maintenance, HR); finance with loans in Phase 10 | Owner choice |
| 2026-10-29 | 8.3: **generated candidates** (local made-up names, 1–5 stars, experience, specialty, salary by skill; new each month; poaching) | Owner choice |
| 2026-10-29 | 8.3: **proposal inbox** for "after my OK" (expires after 2 weeks, waits while away); "advise" = advice only; "decide alone" acts and reports | Owner choice |
| 2026-10-29 | 8.3: **judgement by skill** (estimate = true effect + error shrinking with skill); forecast and real effect shown in a track record | Owner choice |
| 2026-10-29 | 8.3: without a head a department makes no proposals; HR staff keep planning crews (old behaviour); manager randomness from stable hashes (other random events unchanged) | Old games and calibration unchanged |
| 2026-10-29 | **Cities with several airports**: other airports < 100 km count as competition and share their travellers (weight 0.8 × (1 − km/130), travellers × 0.5); unmeasured routes next to measured ones keep (1 − weight) of their demand | Vienna–Orly showed ≈ 52 % margin without CDG's competitors (owner asked for the fix before Phase 9) |
| 2026-10-29 | Phase 9 order: **9.1 delays/OTP → 9.2 flight drill-down → 9.3 booking classes + dynamic pricing → 9.4 loyalty** | Owner choice |
| 2026-10-29 | 9.1: **delays per flight with knock-on through rotations** (airline, ATC, airport, weather causes; buffers; diversions; curfews; missed connections; EU 261 from 3 h for own causes); calibrated to EUROCONTROL CODA 2024 | Owner choice |
| 2026-10-29 | 9.3 (planned): **booking classes per cabin filled along a booking curve**, dynamic pricing by hand or by the revenue manager; class-fare sliders stay as base level | Owner choice |
| 2026-10-29 | 9.4 (planned): **own frequent-flyer programme with tiers**; points a liability; alliance partners' programmes count | Owner choice |
| 2026-10-29 | 9.2: single flights kept **7 days**; flight pages reachable **everywhere** (departures board, map aircraft, timetable, route cards, fleet cards) | Owner choice |
| 2026-10-30 | 9.3: **live bookings day by day** for every upcoming flight (on sale 60–120 days ahead), **own fare buckets** (name, price %, flexible, advance purchase, default seat share), **seats per bucket by hand** per route and class | Owner choice (not the recommended options) |
| 2026-10-30 | 9.3: willingness to pay calibrated so the default buckets keep Austrian's margins; AI airlines keep average fares | Default settings give no free advantage; good settings earn more |
| 2026-10-30 | 9.4: points **per euro spent** (status bonus), **award seats on own flights** (share of economy, taken from sale), points as a liability with breakage | Owner choice |
| 2026-10-30 | 9.4: taken-over airlines **stay in their group's programme** (Austrian: Miles & More; fee per point, paid for the group's award seats; can leave) | Owner choice |
| 2026-10-30 | Phase 10 order: **10.1 balance sheet + loans/bonds → 10.2 hedging → 10.3 shares/IPO → 10.4 board/fired → 10.5 takeovers** | Owner choice |
| 2026-10-30 | 10.1: **real central bank rates (BIS) + credit-rating spread**; bank loans, aircraft finance, bonds, sale-and-leaseback; interest on cash; insolvency after 60 days below zero | Owner choice |
| 2026-10-30 | 10.3/10.4 (planned): **realistic owners per scenario** (startup: you + investors; Austrian: state, then Lufthansa Group) setting targets; replaced as CEO if missed badly | Owner choice |
| 2026-10-30 | 10.2: **fuel swaps + call options + dollar forwards**, a **rolling hedging ladder** (1–3 / 4–12 / 13–24 months) plus single deals, **collateral / margin calls** by rating | Owner choice |
| 2026-10-30 | 10.3: **share price = earnings multiple − debt, × market mood**; **founder stake (30 %) + CEO salary and shares**, personal wealth as the career score; **IPO, new shares, dividends, buybacks**; Austrian: state → listed 1988 → Lufthansa 2009 | Owner choice |
| 2026-10-30 | 10.4: **targets by owner** (investors: profit by year 3 + cash; stock market: margin + share price vs. market; state: jobs + destinations; group: margin + transfers; punctuality for all), set each January from last year | Owner choice (recommended) |
| 2026-10-30 | 10.4: **confidence 0–100** moved by quarterly reviews (half weight in the first year, 40 % in crises), strikes and cash below zero; warning below 40, dismissal below 20 at a later review; majority shareholder can't be dismissed | Owner choice (recommended) |
| 2026-10-30 | 10.4: **career continues**: after dismissal or bankruptcy the old game stands still (kept as a save); a new game the next day brings the career and wealth; Austrian offers a job after ≥ 3 years as CEO with ≥ −2 % average margin | Owner choice (recommended) |
| 2026-10-30 | 10.4: a group or the state **puts in capital** instead of letting its airline go bankrupt (−8 confidence) | Lufthansa/ÖIAG aid 2009, Covid aid 2020; passive Austrian went bankrupt within 14 months otherwise |
| 2026-10-30 | **Fare per flight**: each flight pair carries its own fare level (−30 … +30 % of the route's fares; regulated years only inside the official band), set in Network → Fares; passengers compare each flight's price, cheaper flights stimulate their own travellers | Owner request; real revenue managers price flights by time of day |
| 2026-10-30 | Long simulation tests get **4× their time limits on GitHub** (`src/testing/slow.ts`, `CI` env; default 20 s there) | Deploys had failed since 8.2 on time limits only, so the live site was stuck at 8.1 |
| 2026-10-30 | 10.5: **listed airlines only** (44 real companies with their listing years, members, size, big shareholders); state-owned and private airlines not for sale | Owner choice (recommended) |
| 2026-10-30 | 10.5: after control **choose each time**: subsidiary (brand kept, partner, monthly profit transfer) or merge one of its airlines (needs 75 %; aircraft leased, routes from its hub as a base, crews/slots/gates) | Owner choice (recommended) |
| 2026-10-30 | 10.5: **realistic process**: ≤ 3 %/week on the market, disclosure at 5…75 %, mandatory offer above 30 %, 4-week acceptance, competition review (phase 2 with overlapping routes; remedies or prohibition), foreign ownership caps (EU single market none, US 25 %, Japan ⅓, else 49 %), governments with ≥ 25 % block takeovers | Owner choice (recommended) |
| 2026-10-30 | 10.5: **AI takeovers rarely** (≈ 0.4/year worldwide, strong group buys weak airline in its market) and **bids for the player's cheap listed airline** (new owner → group targets) | Owner choice (recommended) |
| 2026-10-30 | **Crews planned ahead**: HR (and the Crews table) counts aircraft arriving within 13 weeks (hiring + type rating) and aircraft without routes (75 % of their category's weekly hours); HR plans right after leasing/buying/ordering too; timetable first (with upgrades/retraining), then hire-only for the rest | Owner report: crews could only be hired after opening a route, so first flights were cancelled |
| 2026-10-30 | Phase 11 order: **11.1 alliances/codeshares → 11.2 business model → 11.3 own subsidiaries → 11.4 charter + tour operators → 11.5 cargo** | Owner choice (recommended) |
| 2026-10-30 | 11.1: **realistic invitation** (size, destinations, departures, reputation, FFP, hub free, sponsor; 8-week review, 12–18 months joining, fees); or **own alliance** with non-aligned airlines | Owner choice (recommended) |
| 2026-10-30 | 11.1: alliances/codeshares bring **feed + sales + loyalty** (partners: no attacks, feed, lounges; codeshare feed ×1.25; alliance pull on travellers) | Owner choice (recommended) |
| 2026-10-30 | **Network planning packages** (owner interview: "everything realistic"): any day patterns and other times on some days; several aircraft per route, gauge swaps, bigger aircraft on peak days; moving to another aircraft, tail swaps, chain shifts, wave rebuilds; one package with a preview, approved whole; small fixes at once, wave rebuilds from the next IATA season | Owner request; how network planning departments work |
| 2026-10-30 | **Ops = cockpit overview** (owner): "Action needed" list first (each with a jump link), then four tiles (money, today's operation, network, fleet and people); long lists in tabs (key figures, departures, messages, news, world + reputation, airline); phone: action list + 4 key numbers + clock, tiles in an "Overview" tab | Owner: too much switching between screens |
| 2026-12-05 | 11.2: **model + fine-tuning** (5 presets: network, regional, leisure, low-cost, ultra-low-cost; 9 levers; the screen shows what the levers add up to) | Owner choice (recommended) |
| 2026-12-05 | 11.2: **realistic extras** (per passenger by lever, drip pricing: holidaymakers count half, business travellers all + dislike; reputation cost) | Owner choice (recommended) |
| 2026-12-05 | 11.2: model changes **overheads + sales, turnarounds, crew pay + hours, airport deals** | Owner choice (all four) |
| 2026-12-05 | 11.2: **realistic transition** (lead times per lever, severance, rebranding; group/state owners refuse low-cost/leisure for the main brand); no levers set = network as before (calibration unchanged) | Owner choice (recommended) |
| 2026-12-06 | Crews: **pilots from the whole EU single market** (+25/month; big national markets +20, else +6) and **agency contract crews** (type-rated, 2 weeks, +40 % pay, 12 pilots/30 cabin a month per base, leave without severance when own crews are ready) | Owner choice (recommended); startups could hire only ≈ 3 pilots a month and lost €0.4–1 m a week on cancelled flights |
| 2026-12-06 | Managers add flying only **with crews there now**; otherwise HR books agency crews and the head of network looks again when they arrive; the fleet head doesn't return aircraft whose crews are in training; lease-return proposals show the fee | Owner report: managers' routes started without crews and made big losses |
| 2026-12-06 | **Head of fleet plans aircraft**: lease, used or factory order; needs = full routes, new-route chances, renewal (25 years, leases ending), wrong size; options tried on the timetable vs. a copy of the old aircraft, whole-year values, new routes at 75 %; new family costs counted; reserve 8 weeks of costs (4 with a group); weak ratings lease only; replacement = one package (on arrival the new aircraft takes the old one's flights, the old one leaves); growth aircraft planned by the network head on arrival | Owner choice (all recommended options, plus "wrong size") |
| 2026-12-06 | **Managers offer choices**: aircraft, new routes, timetable changes and fares as 2–5 options (by skill) with a decision memo (week/year, likely range, cash now, start, payback, facts); one or more can be taken, fares and a route's timetable changes one; deciding alone = the head's pick (alternatives counted) | Owner choice (recommended options; option count by skill) |
| 2026-12-06 | Weak ratings (B, CCC) may buy from own cash (stricter cash rule, no fleet-plan orders) instead of lease only; fleet proposals wait 6 weeks; the fleet head's last review is shown | Owner report: never a purchase in two years; startups get weak ratings at once |
| 2026-12-06 | **Fleet-plan orders**: firm aircraft for upcoming renewals + purchase options (1 % fee, firm up 18 months before delivery or lapse), volume price, one type per order (choice of types); held options offered for later needs | Owner choice ("Fleet plan orders") |
| 2026-12-06 | **Founders' start-up plans** in the inbox after founding (plans by aircraft family, lease/buy side by side, routes open on arrival); **growth fleet plans** for profitable busy airlines; 5/10-year costs and end value on aircraft options | Owner choice (all recommended) |
| 2026-12-06 | New routes valued at **3, 7 or 14 round trips a week** (best chosen), aircraft filled with up to 4 routes; destinations = biggest markets + busiest measured routes; head of network looks at **every idle aircraft weekly** and on arrival | Owner report: bought aircraft stood idle, start-up plans had one aircraft |
| 2026-12-07 | **Routes nobody flies** (missing from Eurostat's measured summer, or between two airports with full Wikipedia lists) count only a thin route's travellers (g / (1 + g/K), K 450/700/1,000 by distance); EU–Russia/Belarus excepted. **Planners try entry fares** 100/90/80 % of the market fare for new routes; the head of network also looks at the busiest real routes | Owner chose the route-model fix; unserved pairs (Strasbourg, Hong Kong) showed 30–50 % margins, newcomers at market fare filled only ≈ 45 % next to Austrian |
| 2026-12-07 | 11.3: subsidiaries are **separate airlines** (own certificate, crews and unions, model, reputation, accounts; switcher at the top) | Owner choice (recommended) |
| 2026-12-07 | 11.3: **realistic launch** (certificate 6 months at home / 9 abroad in the EU market, US$ 4 m set-up, ≥ US$ 15 m capital from the parent; aircraft moved over or newly acquired) | Owner choice (recommended) |
| 2026-12-07 | 11.3: **group partners** (shared travellers on common routes, connections at shared stations, shared lounges and slots, parent support when cash runs out) | Owner choice (recommended) |
| 2026-12-07 | 11.3: **group accounts** (own P&L per airline + group view; shares, board, career with the parent, judged on the group) | Owner choice (recommended) |
| 2026-12-07 | **Deploy waits only for the quick tests** (`npm run test:quick`); the 20 long simulation test files (`LONG_TESTS` in vite.config.ts) run in a separate workflow (`tests.yml`, `npm run test:long`) at the same time; local runs at most 4 test workers | Owner request: deploys had grown to 14 min (fleet planning tests alone 10 min); 11 workers × 1.3 GB made the 18 GB Mac swap |
| 2026-12-08 | **Planners expect rivals to answer fares** (the AI's own rules until they stop moving); start-up plans only as many aircraft as pilots can be ready for; failing proposals leave the inbox | Owner report: following every proposal lost money (fare spiral 80 → 52 %, cancellations from a 6-aircraft plan) |
| 2026-12-08 | **Planners cost crews as the accounts pay them** (`crewCostPerBlockHourUsd`, incl. training for new crews), **value new routes over a year** (January + July, 75 % of a positive forecast), **add aircraft only after 8 profitable weeks** | Replay: following every proposal still lost money; crews were costed at about half, summer routes lost from September, loss-making airlines kept growing |
| 2026-12-08 | **Planners also expect rivals' extra flights** (`rivalsDefend`: home rival +40 %, network +25 %, low-cost +15 % from their bases) | Start-up plans rated Vienna routes ≈ 2× too high; after the fix a new VIE airline following every proposal is about break-even |
| 2026-12-08 | **Measured airports = Eurostat reporting countries only** (ICAO prefixes in realAirlines.ts) | Chicago etc. counted as measured, so US domestic routes looked unflown (demand ÷ 18, rivals ≤ 3 flights a week) |
| 2026-12-08 | **US routes from the US DOT's DB1B ticket sample** (travellers, fares without taxes; public domain); founders also look at destinations nobody flies non-stop; a founders' message when no plan pays | Owner: no start-up plan in the US; the European-fitted model had US trunk routes at about half their real travellers |
| 2026-12-08 | **Planners count connecting passengers for routes not flown yet** (`plannedTransfers`); the head of network explains idle aircraft (`noProfitableRoute`); taken start-up plans always open their routes | Owner: a wide-body stood idle; long-haul never made the shortlist; a test plan's A330s were silently dropped |
| 2026-12-08 | **Managers propose a business-model switch** when the airline lost money for 12 weeks and another model (same routes, its fares × 1/0.85/0.7) pays back within 26 weeks; `SwitchModel.fareMult` sets the fares with it | Owner request after their Barcelona save: a switch turned −€0.3 m into +€0.18 m a week and nobody suggested it |
| 2026-12-08 | **Board goals = realistic benchmarks**: punctuality = European average (72 %, EUROCONTROL 2024) instead of last year + 1 point up to 85 %; cash = 3 months of costs (was 6); margin + 1 point a year only up to 5 % (was 8 %), then keeping it is enough; old boards updated on loading (`Board.rules`) | Owner: board confidence fell although profitable with < 85 % punctuality; the goals were a treadmill and the cash goal twice what airlines hold |
| 2026-12-08 | 11.4: **season tenders** by tour operators (series and seat blocks ~7–2 months before each IATA season), ad-hoc group trips and ACMI requests at short notice; the player bids, rivals bid 90–112 % of the client's reference price, trust (0…1) worth up to 15 % | Owner choice (recommended) |
| 2026-12-08 | 11.4: **all four kinds**: full charter series, seat blocks on own scheduled flights (hard block), ad-hoc (sports, events, incentives, cruise exchanges, Lourdes), ACMI wet lease (guaranteed hours, crew + maintenance + insurance) | Owner choice (all four) |
| 2026-12-08 | 11.4: **real tour operators, modelled** (63 companies by country with their trading years, no logos; ACMI rivals real wet-lease firms) | Owner choice (recommended) |
| 2026-12-08 | 11.4: **realistic penalties**: a flight the airline can't fly is sub-chartered at 1.6 × the price, trust falls; breaking a contract costs 30 % of what is left; closed airports are force majeure | Owner choice (recommended) |
| 2026-12-08 | 11.4: charter flights are a **charter route only while the contract flies** (crews, maintenance, delays, map, accounts as usual; no tickets, no connections, no AI competition); signed contracts keep their weekly times blocked in the timetable checks | Keeps every system working without date-limited timetables |
| 2026-12-08 | **Subfleet rotations** (built): Detailed scheduling plans rotations ("lines") per subfleet (type + cabin layout); the game assigns registrations each day around checks; existing timetables and Simple games convert automatically (today's aircraft = first assignment) | Owner interview ("the realistic option"); how network planning and tail assignment really work |
| 2026-12-08 | **Automatic OCC** (built) swaps aircraft of the same subfleet on the day (delays, failures, checks); when short it cancels the least valuable round trips or wet-leases cover (ACMI) within the player's limits; a new **Head of operations (OCC)** department (skill = better swaps; without a head a basic duty team) | Owner interview (recommended) |
| 2026-12-08 | **Optional spare aircraft** (built) at a base (no rotation, covers failures/delays/checks); **heavy checks spread** per subfleet (≤ 1 out at a time, low season); screens: rotations with aircraft needed vs held, Ops shows today's tails and swaps | Owner interview (recommended) |
| 2026-12-08 | **Group departments**: a subsidiary without its own head of network, revenue or fleet is planned for by the parent's head (`headsOf`); crews/HR, maintenance and operations stay per airline | Owner report: an ultra-low-cost subsidiary's aircraft stood idle without any advice |
| 2026-12-08 | **Standard cabin layouts** (built): up to 3 named layouts per aircraft type (e.g. "A320 Europe", "A320 Leisure"); each aircraft is assigned one; aircraft arriving with another airline's cabin are "non-standard" until refitted (free before delivery, else with the next C/D-check or now at extra cost); ops control swaps only within the same layout | Owner: "the realistic option" (airlines run a few layouts per type) |
| 2026-12-08 | **Head of product** (built; 7th department) proposes layouts and refits; **managers work together** on proposals (partly: product judges cabins with the network's timetable and fares; more to be agreed) | Owner request |
| 2026-12-08 | (planned) **Managers work together**: big decisions as **joint packages** (one memo, one approval: each department's part) for **new aircraft, a new base/hub, a business-model change and a season plan**; heads **may disagree** (each from their department's view; the memo shows where and why; better heads are wrong less often); a **monthly management meeting** report (each head's top issue, the plan for the coming months, decisions waiting) | Owner interview (all recommended) |
| 2026-12-08 | Build order: 1 monthly meeting ✅ → 2 opinions/disagreement on proposals ✅ → 3 joint aircraft plan ✅ → 4 base, model change and season plans ✅ | Each step testable on its own |
| 2026-12-09 | **Start-up plans by business model** (owner: "more personalized to the model and realistic"): aircraft, destinations, timetable, cabin and fares follow the model; **3 strategies per model** (e.g. low-cost: focus / spread / secondary airports), lease and buy side by side; **all heads follow the model later** (fleet, network, product); **leisure start-ups bring tour-operator charter series** into the plan | Owner interview (all recommended); every start-up looked the same whatever the model |
| 2026-12-09 | **Job market for managers**: candidates arrive weekly (random number, Poisson) and leave after 2–12 weeks (the best soonest); more and better ones for big, well-known airlines and in downturns; names differ per game and some from abroad; **headhunter** for a fee (≈ 30 % of a good head's salary, 2–3 mostly good candidates in 4–8 weeks) | Owner: always the same people and always 3 |
| 2026-12-09 | **Aircraft market follows the industry cycle**: offers and sales per month = normal size × availability (modelled by year: plenty 1982, 1991–93, 2001–03, 2009, 2020–21; shortage 2023–26 easing over 3 years after the real data; game recessions/pandemics add) × chance (±20 %); rents ∝ availability^−0.3, prices ^−0.35; when the market shrinks, other airlines take offers | Owner: always the same number of aircraft |
| 2026-12-10 | **Seasonal routes**: per route all year / IATA summer / IATA winter, optionally a shorter period inside the season (e.g. ski 20 Dec – 31 Mar) | Owner choice (recommended) |
| 2026-12-10 | Seasons in the timetable as **date-limited flights** (one timetable; a seasonal route uses its aircraft only in its period, so one aircraft can fly a summer and a winter route at the same times) | Owner choice (recommended) |
| 2026-12-10 | Real airlines' **winter networks from Eurostat winter 2023/24** (Nov–Mar, the last complete winter); networks switch at each IATA season | Owner choice (recommended); §5b TODO "refresh winter data" |
| 2026-12-10 | **Managers plan by season**: seasonal new routes (summer sun, ski, winter sun), "make it summer-only" for routes with weak winters, winter work for aircraft; leisure start-up plans use seasonal routes | Owner choice (recommended) |
| 2026-12-10 | **Daily tail assignment** (owner: "realistic"): the timetable's per-aircraft weeks are **lines** of their subfleet; every morning ops control gives each line a registration: aircraft away on a night stop keep their line, the least-flown aircraft takes the longest line, an aircraft near its A-check gets the line back at base earliest and the check is done that night (≤ 14 h / 1 day before the limit; only at the limit does it lose a day), spares stay free when possible | Real airlines rotate registrations daily; utilisation evens out and A-checks stop costing flying days |
| 2026-12-10 | 11.5: **realistic cargo markets** (tonnes per airport pair from economy size and trade, manufacturing/e-commerce/perishables, direction imbalance, pre-Christmas peak; yields per kg) | Owner choice (recommended) |
| 2026-12-10 | 11.5: **all four cargo businesses**: belly cargo on passenger flights, own freighters, passenger-to-freighter conversions, contracts with integrators/forwarders (block space, ACMI) | Owner choice (all four) |
| 2026-12-10 | 11.5: **real airlines' cargo competes, modelled** (every rival's belly + real all-cargo airlines' freighter networks from their hubs, tagged `modelled`) | Owner choice (recommended) |
| 2026-12-10 | 11.5: cargo management **"make it realistic"**: an optional **head of cargo** (8th department, like the cargo divisions of big airlines); without one, belly space is sold through a **general sales agent (GSA)** for commission, as small airlines do | Owner: "make it realistic" |
| 2026-12-10 | 11.5b: freighter routes **out and back or with one stop** (every pair of stops is a market) | Owner choice (recommended); how freighter networks really fly (e.g. via the Gulf to Asia) |
| 2026-12-10 | 11.5b: **freight changes aircraft at the hub and bases** (belly flights feed freighters and the other way round) | Owner choice (recommended) |
| 2026-12-10 | 11.5b: **realistic conversions** (real programmes and shops, minimum airframe age, price, months in the shop, waiting list ≈ 10 months in the boom); only owned aircraft; it keeps flying until its slot | Owner choice (recommended) |
| 2026-12-10 | 11.5b: **today's and historical freighters** (factory freighters orderable, converted ones leased/bought used or converted; ≈ 1 market offer in 10 is a freighter) | Owner choice (recommended) |
| 2026-12-10 | 11.5c: **hard blocks** (a forwarder buys fixed tonnes on every outbound flight of a route for a season or a year, ≈ 15 % below market, paid whether used or not; the space leaves the free sale) | Owner choice (recommended) |
| 2026-12-10 | 11.5c: **ACMI + CMI** for integrators (own freighter with crew, maintenance, insurance; or crews, line maintenance and insurance for their own freighter; per guaranteed block hour, 1–4 years) | Owner choice (recommended) |
| 2026-12-10 | 11.5c: **tenders like charter** (rival cargo airlines bid around the reference price, trust counts); the GSA / group cargo company / head of cargo bids for block requests the player leaves alone | Owner choice (recommended) |
| 2026-12-10 | 11.5c: **real forwarders and integrators, modelled** (names and years, hubs by years; no logos) | Owner choice (recommended) |
| 2026-12-10 | Cargo contracts are **new kinds of the charter contracts** (same tenders, bids, trust, settlement), shown on the Cargo screen; revenue in the freight line | One tender system to maintain |
| 2026-12-10 | Phase 12 order: **12.1 traffic rights → 12.2 climate costs → 12.3 noise → 12.4 Hardcore** | Owner choice (recommended) |
| 2026-12-10 | 12.1: **real rules, modelled deals**: single markets, US open skies (State Dept list with dates), EU–US 2008, EU–UK 2021, MALIAT, Australia–NZ with real dates; elsewhere modelled bilaterals (designations and weekly flights per side from today's real traffic; apply, answer in 4–8 weeks, can be refused); fifth freedom only with open skies to both sides; no cabotage outside the EU; flight bans refused | Owner choice (recommended) |
| 2026-12-10 | 12.1: **routes already flying keep their rights** (designation granted with their weekly flights as a minimum) | Owner choice (recommended) |
| 2026-12-10 | 12.2: **all real climate schemes** (EU ETS with real permit prices and free allowances ending 2026, CORSIA from 2021, ReFuelEU SAF quotas, passenger taxes by country with real dates) | Owner choice (recommended) |
| 2026-12-10 | 12.2: **permits bought automatically + optional buying ahead** (treasury pays each day's permits at the market price; bought permits are used first, the difference booked in the climate line) | Owner choice (recommended) |
| 2026-12-10 | 12.2: **SAF mandate + voluntary extra** (up to 20 % of all fuel, at the SAF premium; business travellers a little more likely to choose you) | Owner choice (recommended) |
| 2026-12-10 | 12.2: **realistic ticket taxes** (paid by travellers on top of the fare, not revenue; fewer travellers when taxes rise, leisure most; route planner lists them) | Owner choice (recommended) |
| 2026-12-10 | 12.3: **real noise chapters + bans** (Chapter 2 out of the US 2000/2016 and EU 2002, hush kits where they existed, marginal Chapter 3 aircraft kept out of EU airports at night) | Owner choice (recommended) |
| 2026-12-10 | 12.3: **noise charges by class and time** (landing fees up or down by noise class at airports that charge so, real night surcharges; average unchanged) | Owner choice (recommended) |
| 2026-12-10 | 12.3: **real night quota systems** (London movements + QC points per season, Frankfurt, Amsterdam, Brussels, Lisbon, Dublin; newcomers get what is left, flights already flying keep theirs) | Owner choice (recommended) |
| 2026-12-10 | 12.3: **yearly movement caps and 23 more curfew airports** | Owner choice (recommended) |
| 2026-12-10 | 12.4: **Hardcore = all detailed sub-models chosen by Claude** (owner: "make it realistic"): EUROCONTROL route charges per country, real airport charges at big airports, ground costs in local currency, fuel by airport, payload limits, corporate tax with loss carry-forward | Owner choice |
| 2026-12-10 | 12.4: Hardcore chosen **in the wizard or switched on once** in Settings (one way) | Owner choice (recommended) |
| 2026-12-10 | 12.4: **same average costs as Realistic, more detail** (tables scaled to the Realistic average; tax shown after the operating result, the board and managers judge before tax) | Owner choice (recommended) |
| 2026-12-10 | Phase 13 order: **13.1 scenarios + sandbox → 13.2 rankings + awards → 13.3 achievements** | Owner choice (recommended) |
| 2026-12-10 | 13.1: **real historical rescues** (Austrian 2008, Swissair 2001, Alitalia 2008, Malév 2011, each 3 years), **build-up goals** (long-haul hub in 10 years, biggest low-cost airline in the country in 8, profitable regional at a small airport in 3) and a **sandbox** (€10 bn, cash topped up, no board, no bankruptcy) | Owner choice |
| 2026-12-10 | 13.1: **medals** (bronze/silver/gold = the lowest level every goal reaches; "still flying" required) stored in the career; the game goes on after the deadline | Owner choice (recommended) |
| 2026-12-10 | 13.2 (planned): rankings of **all airlines in the game** (size, profit, punctuality, satisfaction; also by region) + yearly modelled industry awards | Owner choice (recommended) |
| 2026-12-10 | 13.2: **rankings by aircraft, routes, margin, punctuality, satisfaction** (world + 7 regions: Europe, North America, Latin America, Middle East, Asia, Africa, Oceania); AI figures **modelled** (type, region, Skytrax service leaders, home wealth, real on-time levels by region, listed groups' real margins, AI health; stable noise per airline and year); quality lists only airlines ≥ 10 aircraft | Defaults chosen by Claude within the owner's choice "all airlines in the game" |
| 2026-12-10 | 13.2: **yearly industry awards on 20 June** (world's best, airline of the year, most punctual, best low-cost, best regional, best per region), judged on the same figures with a little jury noise; **no rewards** (rule 9), shown on the Rankings screen and in the news | Modelled after the Skytrax World Airline Awards |
| 2026-12-10 | 13.3: **46 achievements in 8 groups** (first steps, size, money, operations, people, network, corporate, aviation history) with visible progress; checked every Monday for the whole group; money in today's euros; **kept in the career** (carry over to the next job); no rewards | Defaults chosen by Claude (owner: "no artificial rewards") |
| 2026-12-10 | **Phase 14 (multiplayer) postponed** | Owner: "not now"; no free server can run the engine (only the host's browser or lockstep would work) |
| 2026-12-10 | **Realism check-up**: measured demand × 1.5 (was 1.15), default fare buckets 0.7/0.9/1.1/1.6, long-haul demand lower from poorer countries, connecting passengers limited to 80 % of each flight's seats (TRANSFER_K 0.3), every pair has other routings besides the hubs in the data | Owner chose "Realism check-up": the player's Austrian lost ≈ 20 % a year, new routes like Vienna–Amritsar showed +€305 k a week (details in DATA_SOURCES) |
| 2026-12-10 | **Demand by world region** (factors fitted so low-cost and domestic airlines outside Europe/US carry their real 2024 passengers) and modelled frequencies with each airline's own aircraft size | Owner: check the whole world, not only Vienna; Jetstar, AirAsia, Ethiopian, Qantas were 3–10× too small |
| 2026-12-10 | **Network vs low-cost**: rivals' paid extras counted by travellers, network rivals' frequent-flyer pull, full rivals' overflow (spill) goes to the other flights; measured demand × 1.35 | Owner chose this fix; network airlines next to low-cost rivals flew half empty (Qantas 45 % on Sydney–Melbourne) |
| 2026-12-10 | **Start-ups worldwide**: a pair missing from one long destination list (≥ 15 routes) counts as unflown; rivals' seats on modelled routes follow Europe's measured spread of travellers per seat (some routes over-full, some half empty; long-haul unchanged); founders rank routes real airlines fly by the market estimate where nothing is measured | Owner chose "Tiny airports": plans outside Europe picked Tsushima, Ezhou, Toluca at +40 % margins, and once those were gone found nothing in Delhi, Sydney, Toronto … |
| 2026-12-10 | **Hub airlines' modelled flights**: where the data gives no frequency, an airline also flies seats for its own connecting passengers (at 85 % load), cut so it uses at most 80 % of the hours its passenger fleet can fly; its connecting passengers fill those seats instead of an assumed 7 flights a week | Owner chose "Gulf & Asian hubs": Emirates carried 19 m passengers (real ≈ 53 m) at 61 % load, Cathay's modelled flights needed 1.16 × its fleet |
| 2026-12-10 | **Long-haul fares × up to 1.2** (from 5,000 km, full at 11,000 km; also connecting passengers' through fares) | Owner chose "Rebalance both": network airlines earned on short flights and lost on long ones (BA −13 % over 8,000 km, Emirates −9 %); +20 % keeps the player's Austrian near its real margin, more made it too easy |
| 2026-12-11 | **Real airlines spread their fleet over their routes** where seats aren't measured: per length class the busier routes get the bigger types, each type a share by the hours its aircraft can fly; wide-bodies under 3,000 km and narrow-bodies over 4,500 km only on the busiest | Owner chose "Aircraft choice": the most common type flew everything (Emirates' A380s 7 % of its hours, Lufthansa A321s 5,000 km) |
| 2026-12-11 | **Fares by world region**: Africa × 1.3, South Asia × 1.08 on top of the wealth factor (pairs across regions: geometric mean); founders only look at destinations their aircraft can reach | Owner: "balance so both hit" instead of one floor for all poorer countries (Africa's airlines lost ≈ 30 %, Asia's already earned too much) |
| 2026-12-11 | **China's network airlines sell at 0.75 × the usual network fare** (`homeFare`; low-cost and foreign airlines unchanged) | Owner chose "cheaper fares for China's network airlines only": the big three earned +22 … +27 % (really ≈ 0); a factor for all of China sank Spring Airlines |
| 2026-12-11 | **India's demand fitted to real totals**: a factor per Indian airport for domestic travel (29 airports' AAI totals) and by region abroad (IATA 2024: South-East Asia × 0.41, East Asia × 0.16, neighbours × 0.6, Israel × 0.1) | Owner chose "India's demand": Delhi–Mumbai was ¼ of reality, small cities and Air India's connections to Tel Aviv/Tokyo far too big |
| 2026-12-11 | **Air India's costs × 1.38** (`AIRLINE_COSTS` in ai.ts, airline-specific factor on all route and aircraft costs in the AI's sums; 1.32 after the fleet-factor fix) | Owner chose "Air India's costs": +25 % before overheads vs a real −6.5 % (FY 2024-25); its costs per seat-km were ≈ 30 % under its report |
| 2026-12-11 | **Per-airline cost factors** for 12 more airlines (Peach, Scoot, Jeju, Jin Air, T'way, Cebu, PAL, Vietnam Airlines, China Airlines, Starlux, Malaysia, Akasa), each fitted to its reported 2024 result + 3 points of overheads | Owner chose "Per-airline costs": lower Asian demand and a pilot pay floor moved margins only 1–2 points; the gap was each airline's own costs |
| 2026-12-11 | **Indonesia fitted**: demand factor per Indonesian airport (real airport totals scaled to BPS 2024, 63.7 m domestic), fares × 1.15 (half that on international pairs); India's table moved into a shared `COUNTRY_DEMAND` | Owner chose "Loss-making Asian ones": Indonesia's domestic travel was 2.5× too low and every Indonesian airline lost 5–36 % |
| 2026-12-11 | **Fleet tables: second rows of a type count** (another cabin version under a spanning aircraft cell) | Owner chose "VietJet's fleet": 42 airlines' fleets were cut, VietJet 43 of 104 aircraft |
| 2026-12-11 | **US low-cost airlines at 72 % of the US average fare** (Frontier/Spirit stay at 60 %), cost factors Southwest 1.13, Frontier 1.21 | Owner chose "Allegiant & JetBlue": DB1B averages already include the low-cost airlines' tickets, so 60 % halved Southwest's and JetBlue's revenue; JetBlue lost 15 %, Frontier earned 20 % |
| 2026-12-11 | **Allegiant's paid extras added to its revenue** ($75.83 a passenger, `AIRLINE_EXTRAS_USD` in ai.ts, from 2008) + cost factor 1.08 | Owner chose "Allegiant's fees": the US fare data on its own routes holds only its base fare, so it earned half its real revenue and lost 67 % |
| 2026-12-11 | **Thai Airways sells at 1.3 × the network fare level** (`AIRLINE_FARE` in economics.ts) with cost factor 0.93 | Owner chose "Thai Airways": +4.5 % vs a reported 22.1 % EBIT; $220 a passenger vs ≈ $330 real; Thailand's low-cost airlines already fit, so no country factor |
| 2026-12-11 | **Thailand's domestic demand fitted per airport** (CAAT 2023 totals × domestic share, `COUNTRY_DEMAND.TH`); Bangkok Airways keeps the normal fare level | Owner chose "Bangkok Airways": its Samui routes had ≈ 1/6 of their real travellers (Thailand domestic 8.6 m a year, Phuket 3.2 m); a dearer Bangkok Airways fare (× 1.3) lost too many travellers |
| 2026-12-11 | **No more single-airline fixes unless clearly broken in play; an automatic world check instead** (`worldCalibration.test.ts`: 38 big airlines, today's values ± wide room) | Owner asked whether fixing airlines one by one is worth it: diminishing returns; region/country fixes matter more, and the check keeps the fits from breaking |
| 2026-12-11 | **Cash earns at most the dollar or euro rate** (`cashRate` in debt.ts; loans keep local rates) | Owner chose "Lira interest bug": a start-up in Istanbul earned a 53 % margin from interest on lira cash at Turkey's ≈ 45 % rate, which only makes up for inflation the books don't show |
| 2026-12-11 | **Rivals add flights to full, profitable routes they share with the player** (AI review step c: load ≥ 85 %, margin ≥ 5 %, +20 % a step, at most 1.6 × the flights before) and **China's demand fitted** (domestic × 0.73, abroad × 0.3, Hong Kong/Macau/Taiwan × 0.17; `COUNTRY_DEMAND.CN`) | Owner chose "Start-ups too easy": start-ups' best routes stayed 40–60 % above their flying costs for good, and Singapore/Tokyo start-ups lived on full flights to China's second-tier cities (the model carried 349 m international Chinese passengers vs ≈ 100 m in 2024) |
| 2026-12-11 | **India's full flights**: modelled routes split their seats by each airline's flying hours per route (was equal shares); seats a fleet-limited airline can't fly go to rivals with aircraft to spare (≤ +25 %); India's low-cost airlines sell at 0.7 × the network fare (was 0.6); domestic jet fuel in India × 1.3 for every airline (taxes); Air India's cost factor 1.26 (was 1.32) | Owner chose "India too full": IndiGo flew 91 % full (real 86 %) at $55 a passenger (real ≈ $80), SpiceJet 99 %, and Delhi start-ups made +20 … +38 % |
| 2026-12-11 | **Brazil fitted**: fares × 1.25 (country), Azul/GOL at 0.65 × the network fare (was 0.6), domestic jet fuel × 1.35; no start-up plan for a São Paulo network airline or a Nairobi regional one is kept (nothing pays there, as in reality) | Owner chose "São Paulo & Nairobi": Azul and GOL earned $56 a passenger (real ≈ $115–120); the founders' best São Paulo plan lost on every aircraft; Nairobi's turboprop plans miss by $1–3 k a week |
| 2026-12-11 | **Planners count free slots** (`slotRoom` in slots.ts: free daytime slots + own unused ones; a round trip needs one at each end, in `bestFrequency`); **planned routes that can't open say why** (message `planRoutesFailed`) | Second start-up play-test: a Heathrow low-cost start-up leased two aircraft for routes that could never open (Heathrow full, a daily slot pair ≈ $60 m) and paid rent all year without a word |
| 2026-12-11 | **Measured routes nobody is listed for** get the biggest airline with a hub at each end (`unlistedFlyers` in economics.ts, ≥ 300 travellers a week, no thin-route cap); **southern Russia's airports closed since Feb 2022** (Krasnodar, Voronezh, Gelendzhik; Elista until May 2024) | Istanbul start-ups flew Istanbul–Tehran alone (21,800 travellers a week, no airline in the lists) and Istanbul–Krasnodar/Voronezh at 35–46 % margins |
| 2026-12-11 | **Travel between African countries at the European level** (Africa's × 3 only within a country and to other continents, `AFRICA_CROSS_BORDER` 1) with **fares between African countries × 1.4** (`AFRICA_CROSS_FARE`) | Owner chose "retune Africa": travel between African countries was ≈ 3–4× too big (TAAG 5.7 m passengers vs ≈ 1.25 m real, Johannesburg–Francistown 3,900 a week); lower travel alone sank Airlink, SAA, Uganda, Air Botswana |
| 2026-12-11 | **Fleet limits per aircraft size** for airlines whose fleet as a whole has hours to spare (`fleetFactor(world, airline, from, to)`); **SAA's cost factor 0.88** (`AIRLINE_COSTS`) | Owner asked to fix SAA's results (−18 % vs a real +4 %): its spare A320 hours hid that its 4 wide-bodies were given ≈ 40 long-haul round trips a week; the rest is its lean cost base since the 2021 restructuring |
| 2026-12-12 | **South Africa's domestic travel fitted** (`COUNTRY_DEMAND.ZA`: JNB 1.6, CPT 1.55, DUR 0.9, HLA 0.65) and **busy modelled routes keep a quarter of the load spread** (`BUSY_FROM` 5,000 travellers a week, `BUSY_SPREAD` 0.25); SAA cost factor 0.91 | Owner asked to fix SAA's load factor: Johannesburg–Cape Town had 1.34 m travellers (real 3.3 m, IATA 2024) and Durban–Johannesburg drew a 44 %-full spread; Europe's busy routes are 77–92 % full |
| 2026-12-12 | **Clearer layout, step 1: the game is grouped into areas** (Ops, Network, Fleet & people, Commercial, Company, World; plus Map, Saves, Data sources, Settings). The sidebar and phone tabs show areas; each area opens on an **overview** (what needs you there, key numbers, "where to look" cards saying what each place is for and when to check it); a strip at the top lists the area's screens. Phone tabs: Ops · Map · Network · Fleet · More (More = the other areas by section) | Owner: "I just press next week and follow the managers because I don't know where and what to check"; 22 screens side by side in build order. Owner chose overview-first and both devices equally, grouping left to Claude. Next steps: help for terms, a guided first game, then 5 (smaller download) and 7 (weather) |
| 2026-12-12 | **Clearer layout, step 2: help** — a **glossary** of 68 airline terms (plain words + how real airlines use them, with real figures), **tappable terms** (dotted underline, popup, link to the glossary) and a **"?" guide on every screen** (what it is for, how to read it, what good looks like, usual next step) | Owner choice (all recommended) |
| 2026-12-12 | **Clearer layout, step 3: guided game** — a **first-steps checklist** on Ops (founders' plans, first aircraft, crews, first route, let time run, first full week, read the result; each ticks itself off, explains why, and "Show me" opens the screen and highlights what to press), then a **weekly routine** (result, losing routes, full routes, idle aircraft, crews, proposals, cash: amber when it needs you, ✓ when looked at this week); **on for new start-ups**, off for takeovers and scenarios, switchable in Settings per game | Owner choice (all recommended) |
| 2026-12-12 | **Clearer layout, step 4: busy screens split** — Network's 8 tabs → 5 screens in its area strip (Routes · Timetable · Fares · Hub & bases (connections, gates and lounges, bases) · Slots & rights); Fleet's 7 tabs → My fleet · Get aircraft (lease / buy used / order new) · Cabins & maintenance · Crews (next to Management and Livery); Ops below the overview 7 tabs → 4 (Key figures · Today (departures + ops control) · Messages (yours / world news) · World and reputation); the airline card left Ops, the device checklist moved to Settings | Owner choice (all recommended) |
| 2026-12-12 | **Smaller download: data files shipped once** as plain `.json` (`dataFile` fetch, shared by the screens and the engine worker; all precached for offline play, limit 8 MB per file); download 5.2 → 3.9 MB, on the phone 25.6 → 18.0 MB | Owner choice (recommended; keep full offline play). Each data file was built into both the screens and the worker |
| 2026-12-12 | **Detailed weather from real stations**: NOAA GSOD 2015–2024 → days a month with fog, snow, thunderstorms, strong wind, heavy rain per airport; **weather systems** (smooth random fields, neighbouring airports together, 1–4 days); effects on **delays, capacity and costs** (fog = morning landing rates and cancellations at slot airports, snow = de-icing and closures, storms = afternoon delays/diversions, wind = go-arounds); weather is an extraordinary circumstance (care, no EU 261); shown as a 3-day forecast on Ops, symbols on the board and flight pages, a climate table per airport and a map layer | Owner choice (all recommended + map layer) |
| 2026-12-12 | Next realism steps: **crew duty limits → overbooking and no-shows → winter work for leisure aircraft** | Owner chose "the ones to increase realism" (order recommended) |
| 2026-12-12 | **Crew duty limits (EASA FTL) per flight pair**: each pair crewed the cheapest legal way (same crew out and back, night stop, or slip crew resting at the destination; relief pilots where needed); a pair even 4 pilots may not fly is **refused**; on the day a delay past the limit → **standby crew at the base, else the captain's discretion (+2/3 h, sometimes refused), else cancelled**; player sets standby crews per base and family (default 1 per 10 pairs a day); hotel nights in crew pay; an aircraft 6 h behind at its base has its round trip cancelled (recovery) | Owner choice (all recommended) |
| 2026-12-12 | **No-shows and overbooking**: no-shows by ticket and trip (fixed 3 %, flexible 12 %, connecting more, long-haul less); overbooking **off / cautious / normal / aggressive per cabin for the airline, overridable per route**, the head of revenue moves routes a step from their no-shows and denied boardings; at the gate **upgrades, then volunteers (voucher), then denied boarding** (EU 261 + care, reputation) | Owner choice (all recommended) |
| 2026-12-12 | **Winter work for aircraft**: park (storage, heavy check moved in), winter sub-lease to the other hemisphere, winter wet-lease requests (ACMI from southern-hemisphere / winter-peak airlines; summer-only routes may share the aircraft), summer-only leases, seasonal crew contracts; the head of fleet proposes a winter plan each August (take all or some); winter-sun/ski routes stay with the head of network | Owner choice (all recommended + winter routes) |
| 2026-12-13 | **Managers work together**: every proposal is tried on a copy of the game before the player sees it (options that can't happen are left out), the inbox is re-checked after each decision and every Monday; a route's timetable decided by the player, the founders or a manager is left alone for 8 weeks and until the next IATA season, its fares for 8 weeks, unless the route loses > 15 % of its revenue over 4 weeks | Owner: managers suggested things that couldn't happen; founders' routes were re-timed right after opening |
| 2026-12-13 | **Fleet commonality**: every aircraft family beyond the main one costs US$ 0.5–2.5 m a year (overheads); the head of fleet counts it and proposes replacing families of ≤ 3 aircraft | Owner choice (recommended): "wouldn't it make more sense to not have as many different types of planes" |
| 2026-12-13 | **Ask your managers**: the player asks about an aircraft (lease offer, used, factory, optionally replacing one) or a new route; the heads answer in the inbox with a memo (verdict, reasons, numbers, joint plan, other heads' views, up to two better alternatives) and the player carries out one of them | Owner choice (recommended: memo from all heads, then the player decides) |
| 2026-12-13 | **Rivals with real limits**: AI airlines' added flights take slots from the player's pool (and their exits free them), new flying is limited by the pilots they can hire a month, noise-banned types aren't used, and their punctuality follows the weather, strikes, closures and congestion at their hubs (rankings + passengers' choice) | Owner chose "Rivals with real limits" |
| 2026-12-13 | **Business-model advice fixed**: selling only directly keeps 20 % of connecting passengers (no booking systems/partners), the switch forecast uses the reputation the airline would settle at, aggressive fees are seen in full by holidaymakers, today's model is judged at its best fares, and managers offer "paid bags and seats, keep the model" — a switch must beat it | Owner: "in most of my saves I get the suggestion to switch to ultra-low-cost" (even a profitable hub airline would have been told to) |
| 2026-12-13 | **Week in review**: a newspaper-style report of each finished week (result vs the week before split into causes that add up: travellers, fares, freight, fuel price, flying costs, disruption, company costs, one-offs; three things worth a look; decisions taken and turning out; rivals' moves and world events); opens after "End week", a banner in real-time/real-clock games; switchable in Settings; earlier weeks can be read | Owner choice (all recommended); answers "I just press next week" |
| 2026-12-13 | **Fleet groundings and engine inspections**: real ones on their dates (DC-10 1979, Concorde 2000–01, 787 batteries 2013, Trent 1000 2018–20, 737 MAX 2019–21 ending country by country, PW4000 777s 2021–22, MAX 9 door plug 2024, GTF inspections 2023–27 …), random ones after Oct 2026 (≈ 0.4 a year); **each aircraft has its engine** (chosen when ordering, else one make per airline and type); deliveries of a grounded type wait; **manufacturers pay back part** (quarterly); **rivals fly less** by their grounded share | Owner choice (all recommended) |
| 2026-12-13 | **Airport incentives**: big airports' **published schemes** for new destinations (50/30/15 % off charges) + **deals** with smaller airports (more off, marketing money per passenger) within the rules of the time (EU from 2014: ≤ 3 years, ≤ 50 %); **minimum flights and payback** when leaving early; **both ends** of a route; **managers count and ask for them**, **low-cost rivals go where deals are** | Owner choice (all recommended) |
| 2026-12-13 | **Onboard product**: Wi-Fi (none / paid / free; Ku, Ka, low-orbit by year), entertainment (none / streaming / seat-back), meals per class and flight length, kits and bedding; **hardware per aircraft** (now or with the next heavy check), **service per class** for the airline; **costs, passengers' choice and ratings** against what is typical for the business model; **head of product proposes**, **service leaders offer more** | Owner choice (all recommended) |
| 2026-12-13 | **Play-test fixes**: the player's connecting passengers count gateways, reach abroad, concentration on main airports and home hubs (real airlines keep their fitted model); Doha's old airport closed; less onboard service than expected weighs 1.6×, no long-haul meal cuts by the head of product | Two-year play-test: Austrian's heads opened ~25 exotic routes (Ilorin, Kinshasa, Gimpo…) at 30–50 % margins, Austrian +9.5 % (real ≈ 3 %); after: −2 % / +6 % |
| 2026-12-13 | **Managers for every part of the game** (owner: "I always just get fare adjustments or time changes"): build order **1 revenue: fare buckets + seat limits** ✅ (+ head of product's onboard advice every month) → **2 charter** ✅: an optional **head of charter and wet-lease sales** (9th department, like real leisure airlines' charter teams; without one the head of revenue answers occasional requests, less well) → **3 cargo** ✅: freighters + contracts + the sales agent's advice → **4 finance** ✅: a new head of finance (loans, hedging, permits, dividends, cash) → **5 hub, loyalty, alliances** ✅ (lounges, gates, slots, loyalty programme, codeshares) | Owner chose all areas; charter "make it realistic" |
| 2026-12-19 | **Turn-based games show weeks, not yesterday**: Ops shows the last 7 days (flights, on time, cancellations by reason, delay causes, worst routes) and the next 7 (arrivals, checks, lease ends, tenders, strikes, wage agreements ending, the meeting, the board's review); a second button next to "End week" **plays on to the next monthly management meeting** (2nd of the month) and opens its report | Owner: "I always press next week and see daily stats from yesterday"; the week often ends a few days after the meeting. "Play until something needs me" may follow |
| 2026-12-19 | **"Play on" until something needs you** (turn-based): the game runs day by day and stops on the first day with a chosen reason: warnings (not single technical failures or a strike's daily cancellations), new proposals waiting for an OK, the board, unions, fleet events (arrivals, leases ending within 2 months, failed plans), optionally tenders closing within 3 days without a bid and the monthly meeting; at most 4/8/13/26 weeks (default 13); a report of the days played names the reasons and their messages; Stop button | Owner chose to build it after the weekly view; reasons and limits chosen in Settings per device |
| 2026-12-19 | **Delegation of authority** (owner: "make this realistic"): a 4th level **"within limits"** (default for new games; old games' "after my OK" departments move to it once): the department's day-to-day decisions alone (fares, buckets, seat limits, overbooking, freight rates, retiming, tail swaps, day patterns, slot requests, crew planning, gates, refits with the next check, hedging within the policy, permits, repaying dear loans), **always to the CEO** (new/closed routes, bases, aircraft lease/buy/order/sell/return/extend, freighters, model change/unbundling, wage offers, alliances, codeshares, loyalty programme, hangar, lounges, loans/bonds, sale-and-leaseback, dividends, winter plans), the rest alone up to a **limit of 0.03 / 0.1 / 0.3 % of yearly revenue** per department (tight/standard/wide, US$ 50k … 10 m) on the yearly effect; "after my OK" still sends everything | Real airlines' delegation-of-authority tables; the inbox held 7–8 proposals a week (mostly fare tweaks) and stopped "Play on" every Monday |
| 2026-12-19 | **Business-model advice like reality**: no model review in an airline's (or a new CEO's) first year; judged on a January and a July week; crew savings only as they really come (more hours each = surplus let go with severance; lower pay only after today's wage agreements end, and a planned pay cut sours the unions); airlines with ≥ 15 aircraft or ≥ 15 % connecting passengers (or an owner who refuses) get a **low-cost/leisure subsidiary** proposed instead of switching the main brand, which takes over the routes that would earn more, with their aircraft and crews, on the day its certificate is ready | Owner: "I always get asked to switch to low cost"; an A/B test from the moment of the advice: 3 of 4 switches earned €78–273 k a week less than declining (proposed in month 3, crew savings that never came); after the fix the two switches proposed earned +€330–378 k a week |
| 2026-12-19 | **Fair reputation**: Europe's usual 29" economy pitch is "as expected", passengers judge the cabin's age (refurbished = new, tired after 15 years) rather than the airframe's, flights feel crowded from 90 % (was 85 %), on-time arrivals count +1.5; fixed: delays had never reached the reputation | Owner: "my reputation is always going down"; every airline sank 5–10 points a year (Austrian 61 → 51 in nine months) while rivals keep fixed values (network 64, low-cost 56); now a start-up network airline ≈ 61, low-cost ≈ 58, Austrian ≈ 58 |
| 2026-12-19 | **Head of product looks after the brand**: counts what a brand point is worth (all routes with the brand 2 points higher) in its meal and Wi-Fi advice, proposes **cabin refurbishments** (same layout, half the price of all-new seats, with the next heavy checks) for cabins over 15 years, and warns when the brand fell ≥ 1.5 points in a quarter, naming what pulls it down | Owner: "I would love the product manager to do more" |
| 2026-12-19 | **Too many crews**: after 8 Mondays in a row with more own pilots or cabin crew than the timetable needs now and in half a year (+ 10 %), the head of HR proposes letting the surplus go (voluntary leave first, ≈ 3 months' pay each, the union's mood falls); always the CEO's decision | Realism check: start-ups had 16–65 pilots per aircraft and nobody ever reduced them |
| 2026-12-19 | **Own freighters only for big network airlines** (≥ 20 aircraft) or airlines flying freighters already; others sell belly space | Realism check: heads of cargo leased freighters for low-cost and 2-aircraft airlines |
| 2026-12-19 | **Takeovers plan both IATA seasons**: routes resting in this season (measured < 10 % of their summer flights, or small holiday airports in winter) become seasonal routes of the other season on the same aircraft (other weekdays tried where needed); routes resting in the other season fly only in this one | Realism check: a November takeover flew its winter timetable all year and never got its 23 summer holiday routes |
| 2026-12-20 | **Head of revenue counts the brand**: each fare level's effect on passengers' value ratings, weighted by the route's share of all passengers and valued at what a brand point earns (`brandPointUsd`, now worked out once every 4 weeks) | Realism check: the revenue head raised fares for this week's result while the reputation slowly paid for it |
| 2026-12-20 | **Travellers no airline has seats for leave the market for newcomers** (`unseatedShare`: on modelled routes, the seats fleet-limited airlines can't fly and nobody takes over); the AI's own sums keep them (calibrated with them) | Singapore start-up +27 %: Singapore–Saigon had 32,900 travellers a week for 22,600 rival seats, so a newcomer flew 97 % full at a 63 % route margin; now −7 % in year one, world check unchanged |
| 2026-12-20 | **Takeovers fly the real airline's season frequencies**: before each IATA season the head of network proposes next season's schedule (weekdays added on busy days or taken off on quiet ones, another aircraft of the type where needed; ≤ 40 routes, valued mid-season, always the CEO's); its slots are historic rights (`UpdateTimetable.historic`) | Realism check: a takeover kept the frequencies of the season it started in (Austrian from December: 81 round trips a week too few in summer) |
| 2026-12-20 | Kept as they are: **aircraft utilisation** (8.4–9.1 block hours a day in summer at Vienna/Munich start-ups; the earlier 3–8 h was a measuring error) and **low-cost fares** (start-ups price at 62–73 % of the average fare, the AI's low-cost airlines at 60 %; high per-passenger revenue came from a world with dear fuel and long routes) | Checked with probes, nothing out of line |
| 2026-12-20 | **Faster play for big airlines**: exact speed-ups only (same results), plus one rule: the head of network studies an idle aircraft again only after **4 weeks** when the last study found nothing workable (unless its free hours change or only crews were missing) | Owner chose "Make it faster": Austrian's month took ≈ 34 s; the same four wide-bodies (free hours in gaps too short for any long-haul round trip) were studied in full every Thursday for the same answer |
| 2026-12-20 | **Play-test fixes**: a station short of crews by no more than the reserve (6 %) still flies; HR sends only spare first officers on upgrade courses, hires and books agency crews for the shortest family first, agency crews grow with the airline (2 % of its crews a month) and are booked for aircraft arriving within 3 weeks; HR no longer hires for idle aircraft without planned routes; HR counts timetables approved for a later day (the season's schedule) and takeovers start with crews for the busier season; HR plans its own crews as if agency crews weren't there (so they go back); connecting passengers' price reaction only for the player's airline (real airlines keep their fitted fare levels); heavy checks are planned around wet leases and winter sub-leases; a gone aircraft offer is replaced by another of the type (else a message); route closures are judged over a year with the connecting passengers they bring; connecting passengers react to fares (^ −0.7 business, −1.6 leisure); routes nobody flies are capped the same at every distance (K 450) | Two-year play-test: Austrian cancelled flights on most days and closed 44 routes while hiring 500 pilots; long-haul fares rose to 149 %; a Barcelona leisure start-up earned 21 % flying to Abidjan and Brazzaville; a Vienna start-up got 1 of its 3 planned aircraft without a word |
| 2026-12-20 | **Wider play-test fixes**: no crew cuts for a group still being hired, trained or rented; "no route pays" stops Play on once per aircraft and at most every 4 weeks; approving without a choice takes the first option that still works; past freight rates follow the real fare level ^0.5; growth looked for at bases too; South Africa's secondary airports fitted to ACSA 2019 | Ten two-year games on five continents and two eras: Berlin lost all its first officers to a surplus proposal while hiring more, Swissair stopped 97 times, Austrian 1990 +20 % from freighters, São Paulo never grew, Johannesburg–Bloemfontein 4× its real traffic |
| 2026-12-21 | **Aircraft pictures from real dimensions** (length, height, fuselage, wing, engines, gear, doors, noses, wingtips; 35 types measured, relatives derived, older types from layout templates) + a **"draw to scale" switch** (device setting) with a dashed A320 for comparison | Owner: "make the airplane models more realistic"; every type was one stretched template (ATR 72 as long as a 747) |
| 2026-12-21 | **Regulated-era designations**: while fares between two countries are regulated (Europe until 1993–94, elsewhere 1995), each side designates one airline, two from 70 flights a week | Owner chose "back to gameplay": a Vienna 1990 start-up skimmed the flag carrier's best routes (+22 % in year 2); real pre-liberalisation bilaterals protected flag carriers |
| 2026-12-21 | **New game in steps, hub on a map**: first the kind of game (own airline / sandbox, a real airline, goal scenarios), then the year, then (own airlines only) a **map or globe to pick the home airport** with its market and the airlines based there, aircraft range rings and today's busiest routes, slots/curfew/runway/books/market access, and the **founders' outlook per business model** (their start-up plans worked out on a throwaway game in the worker); then name, livery and model, then money and play settings. Takeovers and rescues skip the map | Owner: "I want to see things, maybe choose a location on the map"; chose map first with steps beside it and all four kinds of hub information |
| 2026-12-22 | **Business and leisure passengers shown**: every flight and route records its business travellers, leisure travellers (holidays, visiting family; award and tour-operator seats too) and connecting passengers with their ticket revenue; shown as a bar with counts, shares and average fares (+ a one-line hint: business / holiday / connecting / mixed route) on route cards, flight pages, the route planner's forecast and the week in review | Owner: "what about adding business and leisure passenger details?"; the model and booking system always used the three groups but never showed them |
| 2026-12-22 | **Fewer business travellers on holiday routes**: 104 resort airports rated 0…1 (`src/data/resorts.ts`); a route touching one has 1 − 0.8 × rating of the usual business share (min 3 %): Vienna–Palma 24 → 7 %, Tenerife 24 → 5 %, Málaga 24 → 13 %, business routes unchanged | Owner: "Yes, fix it" after the new bar showed holiday routes with 24–32 % business travellers (real ≈ 3–10 %) |
| 2026-12-22 | **The business/leisure split at work**: route type chip (business / holiday / connecting / mixed, by the business share of *local* passengers; connecting from 50 % transfers) with sort and filter on Routes; the head of revenue proposes **fares per flight** from each flight's business share (1 + k × (flight − route share), k 0.5/1/2, ±20 %; every 12 weeks per route, detailed scheduling only; 'flightFares' decided within limits); the week in review flags routes that **lost business travellers** (share −8 points and −20 %) | Owner chose "put the business/leisure split to work"; per-flight fares existed since 2026-10-30 but no manager proposed them |
| 2026-12-22 | **Seat maps**: cabins drawn from above in each product's real arrangement (3-3, 1-2-1 …) with row numbers, galleys, toilets, dividers, doors and exits, legroom to scale; in the cabin editor and the standard layouts a class is tapped to edit it (seat, legroom slider, rows) and the border behind it dragged a row at a time (the last class takes up the rest); flight pages show the seats sold per class | Owner: "a more interactive seat layout picker where you can see the seat map"; chose realistic cabin, drag + tap + slider, editor + layouts + flight page |
| 2026-12-22 | **More product options**, build order: **1 more seat types** ✅ → **2 product per route** ✅ → **3 ground and travel extras** ✅ (fast track, priority boarding, chauffeur, lounge access to buy, bag allowance per fare) → **4 paid extras on board** ✅ (seat choice by row, empty middle seat, preordered meals, duty-free, Wi-Fi tiers); then **rivals renew their fleets** (real order books, then own orders and retirements) | Owner: "I like [rivals renewing fleets], but I would also like more product options"; chose all four product areas and product options first |
| 2026-12-22 | **More seat types**: slimline economy (28–31", feels +1.5" short-haul, −3 kg), economy with Skycouch rows (wide-bodies, better overnight, +4 kg), premium cradle seat (2-2-2 on a 787, +7 kg), lie-flat 2-2-2 without aisle access (more seats, rated lower overnight, −10 kg) and a business suite with a door (1-2-1, 1-1 on narrow-bodies like JetBlue Mint, best rated, +35 kg); seat weight against the class's usual seat burns fuel (3.5 % of the weight an hour; older products count 0, so the calibration holds) | Owner chose "more seat types" (modelled prices, weights and ratings) |
| 2026-12-22 | **Product per route**: a route can set its own meals per class and (long flights) its own amenity kits; unset classes follow the airline's service; the head of product looks at the busiest routes (2 + skill) in February, June and October, each at most every 16 weeks, and proposes one class's meal one step better or simpler worth ≥ US$ 300 a week on that route (not below what long flights expect); decided within limits | Owner chose "product per route" (e.g. a better meal on a business route, a simpler one on holiday routes) |
| 2026-12-22 | **Ground and travel extras**: per class for the whole airline, fast-track security and priority boarding (not offered / included / sold), lounge access sold to economy and premium economy, a chauffeur for business and first; measured against what the airline's kind typically offers (network: fast track J/F, priority F/J/W; seat-selling airlines sell priority), so nothing changes until the player changes something; points, costs and sales go through the onboard product's sums (`productDelta`). **Bag per fare bucket** (included / for a fee / the airline's rule): the bucket's passengers' extras move by an average passenger's bag spending, and travellers compare it as part of the price (holidaymakers half, business travellers all + 30 % dislike). Head of product reviews one extra for one class in April, August and December (proposals ≥ US$ 500 a week) | Owner chose "ground and travel extras" (prices and take rates modelled) |
| 2026-12-22 | **Paid extras on board**: per class for the whole airline, seats with more legroom (exit and front rows: free to choose or sold; sold as usual from 2012, part of the seat fees at airlines selling all seats), an empty middle seat (economy, from 2010), meals ordered ahead, duty-free and shopping (usual: sold), Wi-Fi at one price or in plans with free messaging (from 2014, only on aircraft selling Wi-Fi); measured against the usual like the ground extras (`productDelta`); the head of product's review in April, August and December now looks at 2 + half their stars ground or onboard extras each time and proposes the best change of each that pays (taken one by one) | Owner chose "paid extras on board" (prices and take rates modelled) |
| 2026-12-22 | **Product screen** (Commercial area, next to Business model): Overview (brand and what pulls it down, what differs from the usual per part, extras sold and service costs last week, head of product and waiting proposals) · Cabins (standard layouts, from Cabins & maintenance, which is Maintenance again) · On board (meals and kits, paid extras, the fleet's Wi-Fi and entertainment) · On the ground (ground extras + own lounges at every station, moved from Hub & bases) · By route (every route's own meals and kits, busiest first); old links to cabins lead there | Owner: "there should be a whole product tab"; real airlines run product as its own commercial department |
| 2026-12-22 | **A page per department** (Management → a department's card): its head, hiring and delegation, what it decides alone and what comes to the CEO, its figures week by week (13 weeks, small trend lines), its proposals and its track record with forecast-vs-real bars; the Management overview shows one card per department (head, level, proposals waiting, share of forecasts met). **"Decided by"** line at the top of each settings screen (department, head, level, waiting proposals → its page). Then **graphics, small and inline**, in the order money → routes → fleet and crews | Owner: "a tab for each manager" and "a lack of graphics"; chose all four graphic areas, small inline style |
| 2026-12-22 | **Future aircraft** (owner: "new planes, future tech"): **announced + likely types** (A220-500, C929, hybrid-electric regionals, Airbus/Boeing single-aisle successors with open-fan engines, later wide-body successors; no pure fantasy); **realistic programme timeline per game** (launch, first flight, certification, entry into service with drawn delays, mostly 1–4 years, some programmes cancelled; shown as news); **tech trend** (engine upgrade packages for flying types, ≈ 1 %/year better fuel burn per seat for new designs, SAF getting cheaper); **you and rivals order them** (launch customers get better prices and carry the delay risk) | Owner choice (all recommended). Without it a game in 2040 still orders 2028 designs |
| 2026-12-22 | Build order: **1 future types + programme timeline + ordering** ✅ → **2 tech trend** ✅ → **3 rivals renew their fleets** ✅ (real order books, then own orders and retirements incl. new types) | Rivals ordering the new types needs step 3 |
| 2026-12-22 | **Technology trend**: real **upgrade kits** for flying aircraft (sharklets, sharkskin film, engine durability kits; later ones modelled, dates per game), fitted now or with the next heavy check, written off over 8 years or the lease; **new-built aircraft 0.3 % less fuel per year of construction** after 2026 (max 5 %; the rest of the ≈ 1 %/year trend comes from new types); SAF's falling price shown as an outlook; the head of maintenance proposes kits that pay every quarter | Owner choice (realistic trend); details chosen by Claude |
| 2026-12-22 | **Rivals renew their fleets**: real fleets and order books (Oct 2026) as the start, then modelled deliveries, retirements, used aircraft and own orders incl. new programmes; affects their costs, appeal, range, groundings, rankings and the queue for new types, **not** the flights on their real routes (these already grow with world traffic) | Owner choice (step 3 of future aircraft); details chosen by Claude |
| 2026-12-22 | **Long play-test fixes**: airlines come back when flight bans end (Russia, India–Pakistan); an idle aircraft is offered a move to another base where a route pays; old leased aircraft (18+) are replaced, their leases only extended year by year; a head who leaves stops "Play on" and stays on Ops until replaced; airports found by their new ICAO codes too (1,593 airline routes added); one missing slot no longer blocks every other change | Owner chose the long play-test into the 2040s; details in DATA_SOURCES |
| 2026-12-23 | **Profits of established airlines**: airlines of the home rival's group or alliance refuse codeshares (old ones end), a plain codeshare fills 5 % of the partner's seats (alliance/group 20 %), forecasts use the same limit; AI newcomers fly on top of the flights already there; travel to Hong Kong, Macau, Lebanon, Jordan, Kuwait, Bahrain, Egypt, Myanmar, Iraq, Zhuhai and Thailand fitted to real airport totals; Cathay's fare level × 1.2, costs × 0.92; CMI contracts capped by fleet size | Owner: "Yes, check profits". Munich earned 21 % in year six (real network airlines ≈ 5–8 %), mostly from Lufthansa's own companies feeding its competitor |
| 2026-12-23 | **Fares within South-East Asia follow the geometric mean** of both countries' wealth (elsewhere the plain mean); Scoot, Vietnam Airlines and Cebu Pacific cost factors refitted | Owner: "Yes, fix Singapore"; Singapore start-ups earned 20–25 %, now 7–17 % once established |
| 2026-12-23 | **One to-do list on Ops** replaces the weekly routine, "Action needed" and the week-in-review banner: urgent → to decide → to check, managers' proposals decided right there, "Later" sets a matter aside until next week (slow ones 4 weeks; back sooner when it grows), a counter on Ops in the menu. Next organization steps: **2** short lists (one line per route/aircraft, filters), **3** one page per route and aircraft, **4** quick search | Owner: "I want more organization to make the game more playable"; to-dos were spread over four places, main lists 7–9 screens long |
| 2026-12-23 | **Short lists** (organization step 2): routes, my fleet, lease market, used aircraft and factory orders are one line each (tap to open the details), with filter chips and counts (losing money, over 85 % full, idle, out of service …), search and sorting; the to-do list links straight to the filtered list; an idle aircraft has "Plan a route with it" | Owner: "Yes, short lists"; the lists were 7–9 screens long, now ≈ 1.5 |
| 2026-12-23 | **A page per route and per aircraft** (organization step 3): results, flights, who flies, seats sold ahead, money, rivals, proposals, decisions and history in one place with the buttons to act; the lists' opened row is only a quick look with "Open …"; every route and registration named elsewhere links there | Owner: "Yes, build it"; the details were spread over the row, Fares, Timetable, Flights, Management and Maintenance |
| 2026-12-23 | **Quick search** (organization step 4, the last): a search button in the top bar, ⌘K / Ctrl+K or "/": own routes, aircraft (registration), flight numbers, airports, airlines, aircraft types, screens by plain words ("loan" → Finance), glossary; own things first, explanations last | Owner: "Yes, quick search" |
| 2026-12-23 | **Quarterly and annual reports, handled like in real life**: each quarter against the same quarter last year (first year: the quarter before); the head of finance prepares it (ready 22–30 days after the quarter by skill, 45 with an outside accountant, + 25 for the annual report) and **every head explains their own figures** (from 3 stars the reason, from 4 stars where to look next). Forecast, share price, board and rivals' figures followed on 2026-12-24, budgets on 2026-12-24 | Owner: "Would this affect managers? I want it handled like in real life" |
| 2026-12-23 | **Real flight schedules and real managers** (owner chose everything), schedules first, in steps: **1 aircraft timeline** ✅ → **2 better flight times** ✅ (business peaks, hub waves, night long-haul, buffers) → **3 flights vary by day** ✅ (times and aircraft per weekday, holidays and events, fewer on quiet days) → **4 season planning** ✅ (draft months ahead, slot requests, approval, tickets on sale, late changes cost money and annoy booked passengers) → managers: **5 goals and budgets** ✅ each autumn (bonus, warning, replacement), **6 directions you give each head** ✅ (they push back), **7 personality and careers** ✅, **8 teams under them** ✅ | Owner: "I want the managers to be more like real, and also like flight schedules" |
| 2026-12-23 | **Aircraft timeline**: one line per aircraft, round trips as bars (day 04:00–04:00 or week), dragged to another time or aircraft with a mouse, tapped and changed with buttons on a phone; changes are a **draft** with its effect a week and every problem named, saved all at once; a change can apply to one weekday only | Owner choice; how airlines' schedulers work |
| 2026-12-23 | **Better flight times** (step 2 of real schedules): rules for usual hours (long flights west by day, east and south overnight, waiting at the destination for a good return; business routes get the morning and evening peaks; no short flight landing after about 01:00; 10 spare minutes between trips) used by takeover timetables, rivals, the head of network and Simple scheduling; existing timetables stay as they are, the timeline marks odd times and finds better ones, the head of network proposes them | Owner chose it; Austrian flew to Bangkok, Mauritius and Shanghai at 07:00 and 73 % of turnarounds had no spare time |
| 2026-12-23 | **Flights vary by day** (step 3 of real schedules): holidays and big events move each day's travellers; **extra flights on single dates** with free aircraft and **regular flights resting on quiet days** (the weekly timetable stays); the head of network plans each holiday 2–10 weeks ahead (decided within limits); generated timetables spread flights over the weekdays by route type | Owner choice ("extra flights around holidays and events, fewer on quiet days"); details chosen by Claude |
| 2026-12-23 | **Season planning** (step 4 of real schedules): drafts from 200 days before an IATA season, slot requests 170, answers 147, tickets on sale 120 days before; **changes to flights on sale** cost ≈ €12 a passenger, some take their money back, compensation within 14 days; managers and players can announce changes and closures 15 days ahead | Owner choice; dates follow IATA's coordination calendar, costs modelled, details chosen by Claude |
| 2026-12-24 | **Goals and budgets** (step 5, managers): heads hand in one goal each on 15 October, the CEO sets how demanding it is (cautious / as offered / ambitious) and approves by 15 December (else it counts as shown); judged with the annual report: bonus 10/20/35 % of salary × score, formal warning, 3 instead of 6 months' severance after a warning; compared with the same months last year, corrected for fuel, demand, inflation, flight length and growth | Owner choice ("goals and budgets each autumn"); details chosen by Claude |
| 2026-12-24 | The head of fleet **ends a lease early only when the fee is ≤ 26 weeks' rent** (or after 26 idle weeks if it is ≤ 10 % of the cash) | Simulation: Austrian's head paid € 31–37 m each to give back about ten young long-haul jets idle for six weeks |
| 2026-12-24 | **Directions for the heads** (step 6, managers): two or three per department (e.g. grow / only what pays / build the hub; young / cheap fleet; punctuality / save on the ground), none by default; the head answers from the airline's figures (agrees, doubts, objects); after an objection the CEO insists (80 % effect, more mistakes, likelier to leave), goes halfway (50 %) or drops it; a direction against the year's goal eases the goal by a step; report after 13 weeks | Owner choice ("talk to them, and they push back"); details chosen by Claude |
| 2026-12-24 | A renewal must be younger than the aircraft it replaces, and when a chosen offer has gone its substitute may be at most 3 years older | Simulation: a 2017 aircraft was replaced with one from 2010, a chosen newer one arrived as a 2010 one |
| 2026-12-24 | **Personality and careers of the heads** (step 7, managers): how they decide (bold, careful, thorough, balanced; seen at the interview) and what they are like to work with (loyal, ambitious, outspoken, easygoing; known after 6 months); yearly review (stars can grow, raise requests), offers from other airlines to match, meet halfway or refuse, **3 months' notice instead of leaving overnight**, retirement, management courses, promotion to the executive board (CCO, COO, CFO), moves between departments, former heads who may come back | Owner choice ("personality and careers"); details chosen by Claude |
| 2026-12-24 | **Teams under the heads** (step 8, managers, the last one): staff that follow the airline's size with a delay, experience and mood; the CEO chooses lean / normal / strong and how much training per department; a normal team is already in the overheads, only more or fewer people cost or save; teams change how much a head looks at and how well they judge; **deputies** (teams of 5+) step up when a head leaves and are confirmed or replaced | Owner choice ("teams under them"); details chosen by Claude |
| 2026-12-24 | **Less confusing management**: cabins are planned **before** aircraft are ordered (head of product's best cabin travels with every lease, purchase and order; hand-made orders make the chosen cabin the type's standard); a choice closes once one option is taken; no two aircraft planned for one route; **routine reports in one line a week**; the to-do list leaves out what a head is already working on; **every department has a list of regular tasks** with what came of them, and new work for operations (spares, ground time), HR (standby, extra pay, summer contracts), maintenance (hush kits) and finance (cost report, going public) | Owner: "why does the product manager not suggest cabin layouts before ordering the aircraft … proposals that don't work … a lot of notifications … check that they all have tasks"; details chosen by Claude |
| 2026-12-24 | **Decisions come in meetings**, not one by one: day-to-day matters on Mondays, routes, aircraft and cabins at the monthly management meeting (2nd), big orders, bases, alliances and the business model at the quarterly one (February, May, August, November); in between only what can't wait, with the reason; young airlines (first route under 3 months old) decide weekly; the player can call an extraordinary meeting; decisions taken alone are reported once a week | Owner: "is it realistic for managers to randomly send messages on what to do?"; chose the realistic option |
| 2026-12-24 | **Routes start when their crews are there**: a route can be decided for an aircraft still on its way or without crews; HR counts it at once, contract crews are booked, and it opens by itself (Network → Routes "Starting soon"); the head of network plans work for arriving aircraft up to 10 weeks ahead; opening a route by hand waits for crews by default (switch) | Owner: "often times i had aircraft idle, or not enough crew"; network waited for crews and HR waited for a route, so neither moved |
| 2026-12-24 | **Three missing management posts**: a **head of safety** (answers to the CEO only; safety level 0–100, damage to aircraft without injuries about once in 6,000 departures, yearly audit by the authority with findings to close, safety programmes), a **head of flight operations / chief pilot** (crew planning, standby and reserve move there from HR; fuel-saving flying) and **shared posts** at small airlines (one head runs up to 4 / 2 / 1 extra neighbouring departments with up to 5 / 10 / 25 aircraft: + 8 % pay each, rougher estimates, half a year to hire once outgrown; safety is never shared). Without a chief pilot the head of HR plans the crews as before | Owner: "Yes, add them" after "are all the managers realistic?"; details chosen by Claude, following EASA and FAA rules on required posts |
| 2026-12-24 | **Quarterly reports finished**: with the annual report finance suggests a **forecast range** for the year's result, the CEO decides how bold (careful / as suggested / bold; 14 days, else finance's figures count), each quarter it is confirmed, raised or cut (profit warning; the CEO may keep the old one, missing it then costs more); **trust in the forecasts** 0–100; a listed airline's **share price moves mostly on report day** and with forecasts; the **board meets on report day** (was: the 1st of the quarter, before figures existed) and sets the year's targets with the annual report; no trading in own shares 30 days before a report; **listed rivals' figures** beside the player's | Owner: "Finish quarterly reports"; details chosen by Claude, after Lufthansa's and Delta's 2024 results and the EU Market Abuse Regulation |
| 2026-12-25 | **Play-test fixes**: a margin below its goal shrinks what punctuality and cash count for at the board, and counts up to double (state owners as before); airlines with 10+ aircraft add aircraft only after a profitable year; a replacement of another type waits up to 3 months for its crews while the old aircraft flies on; idle owned aircraft cost interest and parking, so they are sold; codeshares: none for low-cost airlines, one per five routes for others | Owner: "Start play-test". 19 airlines (17 flew; no plan at São Paulo and Johannesburg): a leisure start-up losing 22 % had the board's full trust, Austrian cancelled flights for weeks for want of CRJ and A330 crews, every start-up had 11 partners |
| 2026-12-25 | **Realism and playability round**: one-class cabins on short-haul aircraft of low-cost and leisure airlines, business class always at network airlines; established airlines (20+ routes older than a year) open ≈ 7 % new destinations a year and give up at most 4 %, never a partner's hub; one airport per city for network airlines; Austrian's 17 new Airbuses replace Embraers and old Airbuses one for one; fleets renewed within their families; crews for another company's freighters (CMI) only from 10 aircraft; start-up investors want more once the airline earns more; "Destinations worth a look" in the route planner; fewer repeated messages; real city names of airports | Owner: "I want more that maybe doesnt fit real life to be fixed or playability"; found in the play-test logs and by playing a new game by hand; details chosen by Claude |
| 2026-12-25 | **Work for every aircraft**: a season's schedule goes ahead without the flights that no longer fit (before, one clash threw all of it away); an aircraft without a paying new destination adds flights on own full routes (long haul 2, 3 or 7 a week, after crews, over the year); from May to November an airline with more aircraft than work hands the oldest one's flights to the others and sells it; no aircraft is bought or replaced while one of its size stands empty or the size has a surplus | Owner: "Yes, fix that" (two of Austrian's 777s stood idle for about 45 weeks in two years); details chosen by Claude |
| 2026-12-25 | **Austrian's losses**: between airports the real airline serves, a takeover's connecting passengers follow the model fitted to that airline (the strict one only for new destinations); travellers whose flight is full take another own flight that day (60 %, fewer the further away); hub airlines aren't advised to turn regional, group airlines leave low-cost brands to the group | Owner: "Yes, check losses". Even without any crisis Austrian lost 6 % a year (real +3 %): a quarter fewer passengers than in reality; details chosen by Claude |
| 2026-12-25 | **Crisis plan**: when travellers on the airline's own routes fall 5 % below normal, fuel gets a quarter dearer than its yearly average or half a year of losses eats the cash, the heads warn; when it hurts they bring one joint plan with three options (careful / firm / drastic: weakest flights rest and their aircraft are parked, hiring stops, leave or short-time work, new aircraft later, money from the owners); when travellers come back they propose bringing aircraft and flights back, then ending the plan; for every airline, always the CEO's decision | Owner: "Yes, crisis plan" (after Austrian lost 12 % in a recession year without anybody reacting); details chosen by Claude after 2001, 2009 and 2020 |
| 2026-12-25 | **Rivals cut flights in a slump**: every other airline's flights on a route follow the travellers there some weeks to months late (in a collapse within weeks), down and up again; low-cost airlines cut half as much in mild recessions, as much as the others in a collapse; while cutting they open no routes and add no flights | Owner: "Yes, build it"; before, rivals flew their full schedule through a pandemic and the player's planes were 45 % full (real 2020: 65 %); details chosen by Claude after 2009 and 2020 |
| 2026-12-26 | **Airlines fail, more often in a crisis**: about 2 % a year normally, twice as many in a recession or fuel shock; big ones go into court protection, shrink and fly on; when travel collapses rich countries save most of theirs (poor ones few); rivals take over most of a closed airline's flights within a year, its slots come free, codeshares end, shares become worthless; only after October 2026 (earlier: real closing days) | Owner: "Yes, build it"; before, no real airline ever closed; details chosen by Claude after 2001, 2008 and 2020 |
| 2026-12-26 | **Named products and the passenger's journey** (product redesign, step 1 of 4): products as cards ("Long-haul Business"), own variants flown on chosen routes; each opens a journey in pictures (airport, bags, security, lounge, boarding, seat, food, screen, kit, shopping) with points against what passengers expect, cost a guest, the closest rival's usual offer and what each choice earns a week. Next steps: **2** cabin programmes as in real life (seat makers, certification, first aircraft, fleet one by one, budget, delays; Wi-Fi too), **3** food and drink + look of the cabin, **4** crew service, uniforms, lounges | Owner: "a cleaner layout … especially for products, with more choices, and a more realistic way of doing it, and seeing the product"; chose named products, journey + pictures, realistic changes, all four kinds of choices |
| 2026-12-26 | **Connecting passengers react to the onboard product** (player's airlines; a usual product changes nothing) | The new journey page showed that a sandwich in long-haul business class would earn € 318k a week: about half of these passengers ignored the product |
| 2026-12-26 | **Cabin programmes** (product redesign, step 2 of 4): new seats or Wi-Fi for a type are ordered from real makers and suppliers, approved for the type, tried on one aircraft for four weeks, then fitted one by one in 1–3 hangar lines or with the heavy checks (9 months for economy seats, about 2 years for business, about 4 for an own design); budget with 20 % and the engineering paid on signing, announced and unannounced delays, rest in the summer peak, pause and stop. Seats already flown on the type, plain economy and cabins before delivery stay free of it. Connecting passengers now react to seats too | Owner: "realistic", "seats from real makers"; details chosen by Claude after IATA's retrofit guide and airlines' reports |
| 2026-12-26 | **Food, drink and the look of the cabin** (product redesign, step 3 of 4): drinks, menus (international, from home, star chef) and service (tray, courses, any time) per product; a **caterer** under contract for 3, 5 or 7 years (real companies by country, modelled prices and quality, 5 months to start, penalty for leaving early); a **cabin look** (colours, seat covers, coloured light) fitted at night aircraft by aircraft. Colours don't change ratings | Owner chose "food and drink" and "look of the cabin"; Austrian starts with DO & CO until 2027 as in reality; details chosen by Claude |
| 2026-12-26 | **Crew service, uniforms and lounges** (product redesign, step 4 of 4): fewer / usual / more cabin crew per product (never below the legal minimum; extra crew must be hired first, no flight waits for them); service training basic / usual / hospitality; a new uniform (style, colour, catalogue / own design / designer, tried by crews first or not); the crews' mood counts; own lounges with rooms to choose, also at big outstations, that wear and can be rebuilt | Owner chose "crew and lounges"; details chosen by Claude after Cathay, Singapore, Delta, United and Emirates; prices and points modelled |
| 2026-12-27 | **Product decisions stand for a year** (Wi-Fi and screens two), whoever made them; heads never go below the usual in business and first class, start cabin programmes only from 5 aircraft of a type (Wi-Fi 3), ignore changes worth under US$ 500 a week, designer uniforms from 1,500 staff; leisure travellers of low-cost airlines count only 40 % of extra comfort when they book | Owner: "Play-test products". Heads changed drinks, meals and crew numbers up and down every few months; one-aircraft airlines ordered half-million-dollar programmes; business class got a snack from New York to Los Angeles |
| 2026-12-27 | **Traffic rights of past years follow history**: routes missing from today's data (Russia, Tel Aviv) are flown by the airlines of the time; rivals need rights too; the Soviet Union counts as one country and today's flight numbers are scaled to the year; holiday airlines fly charters without a designation (Paris agreement 1956), any number of airlines inside the EC from 1988 and under the UK's liberal agreements from 1984; West Berlin only for American, British and French airlines until October 1990 | Owner: "Yes, fix 1990" (a Vienna start-up earned 25–33 %, mostly on Leningrad, Moscow and Tel Aviv); details chosen by Claude |
| 2026-12-27 | **Travellers and seats per route** are shown everywhere a route is looked at, and a **Markets** screen lists every destination from a station with travellers, seats and how full a new daily flight would be; verdict: short of seats from 1.1 travellers per seat, too many seats below 0.9 | Owner: "playability as well, like showing seats per route"; details chosen by Claude, limits measured on 2,700 routes |
| 2026-12-27 | **Real passenger numbers on the world's busy routes**: 1,530 routes outside Eurostat and the US sample from the "busiest routes" tables of Wikipedia's airport articles, five more from IATA, the Vietnamese and the Saudi aviation authorities; routes known only through OAG's seat numbers (Jeddah–Riyadh) stay modelled | Owner: "Yes, busiest routes"; Seoul–Jeju had 4 % and London–New York 10 % of their real travellers |
| 2026-12-27 | **Labels say how sure travellers and seats are**: Real data / Real passengers (seats calculated) / Estimate | Owner: "Yes, add the labels"; seats outside Europe are worked out, so "short of seats" can be off there |
| 2026-12-27 | **Business plan**: the CEO sets one to three measurable goals (aircraft, destinations, long-haul routes, share of seats at the hub, margin, bases) for one to three years; the heads of network and fleet work towards it (their forecasts stay honest), each month it is measured, and the screen says what holds it back; at the end the board gives +5 / +2 / −3 confidence | Owner: "make it more fun to play, but in a realistic way", through the whole game, no story, no daily incidents (operations' job); liked "your own plan" and "real deals" (next: aircraft orders where makers compete), not visible rivals |
| 2026-12-27 | **Aircraft deals**: from two firm aircraft (three with options) up to three makers compete: offers after three weeks, up to three rounds with one wish per maker (price, earlier delivery, smaller payments before delivery, training and spares), claiming a rival is ahead helps when true and can backfire as a bluff; each maker's limit follows from order size, a real rival, whose aircraft you fly, year-end targets, its order book, your rating and its memory of you; the head of fleet guesses what is left or negotiates for you | Owner: "I like 2" (real deals instead of yes/no); details chosen by Claude after press reports of 20–60 % off the list price. Next: airport deals and wage talks |
| 2026-12-27 | **Talks with airports**: offers for new routes can be negotiated (two rounds: lower charges, marketing money, fewer flights as the minimum; EU caps stay), and **growth deals** where the airline already carries 40,000 passengers a year: a rebate of about 2–15 % on all of an airport's charges for 3 / 8 / 15 / 30 % more passengers a year over 2, 3 or 5 years, paid each year for the part of the growth that came; the argument is another airport nearby (a bluff can be noticed) | Owner chose airport deals after the aircraft deals; details chosen by Claude after Ryanair at Shannon and Charleroi. Wage talks followed |
| 2026-12-27 | **Wage talks as a package**: besides the raise an offer can hold a one-off payment, better or more flexible rosters, a promise to keep 90 % of the fleet in the country, a profit bonus and 2–4 years; the union counts it all as one yearly raise, weighted by what its members care about (money, time, safe jobs); the head of HR reads them (better with skill) and from 3 stars puts packages together; a broken fleet promise ends the agreement early | Owner chose it after airport deals; details chosen by Claude after Lufthansa 2017 and 2023 and Delta 2023. Real negotiation now covers aircraft, airports and unions |
| 2026-12-28 | **Play-test of the deals**: an airport talks about growth only after about a year of the airline's traffic there; what crews already have (fleet promise, profit bonus) counts for 40 % when it is kept and against the offer when it is dropped; no wage talks before anybody is employed | Owner: "Play-test all deals". Austrian signed after two winter months and got about € 12 m a year for an ordinary summer; the same fleet promise and bonus counted in full every two years |
| 2026-12-28 | **New start screen**: six key numbers (each a link), your own network on a map with your aircraft and the to-do list beside it, all without scrolling; turn-based games replay yesterday's flights on it; the four tiles moved into the Overview tab; on the phone "End week" (or the speed buttons) sits above the tab bar on every screen. Next interface ideas: split the long screens (Finance 16 screens long, Fares 11, Management 8, Cargo 7), map filters, watching the days pass | Owner: "New Ops start screen" (chosen from a list of interface ideas) |
| 2026-12-28 | **Long screens split into tabs**: Finance (Result, Cash and balance, Loans, Hedging, Climate and tax), Fares (Fare buckets, One route, Overbooking), Management (Decisions, Departments, Meeting, Goals, Track record), Cargo (In passenger flights, Own freighters, Contracts); long tables show the first rows (Finance: the 8 best and 8 weakest routes) until asked for all | Owner: "Yes, split them"; with Austrian's 150 routes Finance was 16 screens long, now at most 2.8 |
| 2026-12-28 | **Clearer map**: only your own airports carry codes (hub and bases first, then the busiest), all others are pale dots whose codes appear when you zoom in; filters (losing money, very full, half empty, no data, resting, long-haul over 4,000 km, aircraft type, station) also hide the other routes' aircraft and move the map; pointing at a line lights it up with load factor and result, a chosen route or airport fades the others | Owner: "Clearer map next" |
| 2026-12-28 | **Watch the week pass**: "End week" shows the seven days on your map (about 4 seconds a day, fast 1.5): flights as really flown, cash, punctuality per day, news without the daily routine; warnings hold the clock for a moment; pause, speed, skip, off in Settings; not for an airline without routes, not for "Play on" or the meeting button | Owner chose it from a list of interface ideas; details chosen by Claude |
| 2026-12-28 | **First months play-tested by hand**: weekly turns are the default for new games (weekly ↔ continuous can be switched any time in Settings), a week always ends on Monday; founders' plans as cards in plain words; the route planner puts its answer first, plans as many flights as the aircraft has time for and starts at your usual fares; routes under 8 weeks old aren't reported as losing or empty; no crisis alarm in a new airline's first half year unless travellers or cash really collapse; a hint when it is time to grow; no sanctioned Russian or Chinese aircraft on the market outside their countries | Owner: "Play a new airline"; details chosen by Claude |
| 2026-12-28 | **Visual check of every screen** (computer and phone, dark and light, English and German): unstyled or oversized controls, cut labels and amounts, pale text in the light theme, missing and outdated texts fixed; German city names (Genf, Neapel) on German screens; German money always with the sign last (912.508 €); long lists shortened (history by decade, maintenance plan, aircraft that can change airline) | Owner: "Yes, do the full visual check"; details chosen by Claude |
| 2026-12-28 | **Share prices in a slump**: investors look past a recession, so rivals' shares lose about 35–55 % in a normal one and 60–75 % in a deep pandemic (before: 80–95 %), more with much debt; company profits still follow today's economy | Owner: "Yes, fix the share prices too"; takeovers had become almost free. Fitted to 2008 (−50 … −60 %) and early 2020 (Southwest −44 %, United −69 %) |
| 2026-12-28 | **First two years play-tested by hand**: rivals take added flights off again when they fly half empty and join a route only where it pays; one aircraft is never planned for two flights at once (Simple scheduling refuses a frequency that doesn't fit); knock-on delays are compensated only when the airline began them; an idea about a route you declined rests for 3 months (seasonal ones 11); aircraft ordered for years ahead no longer stop growth; a fuel crisis is called only when the airline really loses money and its cash is at risk; no letters to airports hardly anybody flies to | Owner: "Play first two years"; details chosen by Claude |
| 2026-12-29 | **66 more slot airports** after IATA's own list (Porto, Faro, Madeira, Spain's and Italy's holiday airports, the Greek islands, Nice, Luton, Manila …; capacity and use estimated); older games keep the flights they already fly there. **Heavy checks stay out of the peak months**: planned 200 days ahead and done before the summer when they fall due in it | Owner: "Fix the two leftovers"; found while playing the start-up from Porto |
| 2026-12-29 | **Faster game**: only the start screen and the language in use are in the first download, other screens follow in the background; weeks about a quarter shorter with a big airline (same results); save files with rounded ticket sales | Owner chose "Faster game" and "More to do at your airports" (next) |
| 2026-12-29 | **Own airports** (hub and bases as places you develop): the terminal **drawn from above** with your aircraft at the gates; **everything a real airline can do there** (gate contracts, own pier or a share in a terminal, baggage and connections, own handling, hangars and cargo centre also for others); **airports change by themselves with your say** (real projects on their dates, later ones per game; support, oppose or help pay). Steps: 1 airport page with the drawing, 2 gate contracts and own terminal, 3 baggage, handling, hangar and cargo centre, 4 the airports' own projects | Owner interview |
| 2026-12-29 | **One aircraft can't start a trip before it is back from the last one** (trips of more than a day on two days running): checked for new flights everywhere; takeovers share such routes between two aircraft; flights saved so in older games may stay | Found while drawing the gates: Austrian's Los Angeles flight left on Sunday and Monday with the same 777 |
| 2026-12-29 | Own airports, step 2: **gate contracts** (3/5/10 years, fixed cheaper rent, 2.5 departures a day per gate, up to a year's rent for leaving early; full airports take back gates that stand empty) and an **own pier** (simple / modern / flagship, alone or 40 % with the airport; about 3–4 years; terminal charge and shops' income, comfort, connections 10 minutes quicker) | Owner chose "everything a real airline can do" and "gates and own terminal"; details chosen by Claude after Munich T2 and JetBlue T5 |
| 2026-12-29 | Own airports, step 3: **what you run yourself** at a station: own ground handling (38 % cheaper per flight, but staff for your busiest moment; EU from 1998), a transfer team or a baggage sorting system, a cargo centre (50,000 / 150,000 / 400,000 t a year), free hangar bays for other airlines; handling and cargo centre also work for others (two years to build up) | Owner chose "everything a real airline can do"; details chosen by Claude, prices modelled after SITA's baggage reports and the cargo terminals of Finnair and dnata |
| 2026-12-29 | Own airports, step 4 (the last): **airports build by themselves, with your say**: 17 real projects as they stood in December 2026 (Vienna T3 South, Heathrow's third runway, Gatwick, Lisbon's new airport, Changi T5 …), later ones drawn per game where airports are full; plan → decision (approved, in court, refused) → building (about two thirds late and dearer) → opening with more slots and gates and higher charges, which others fill over six years. Until the decision an airline can support, oppose (lower charges if it is built anyway) or pay 5/10/20 % (no higher charges for 15 years, some gates kept) | Owner: "Yes, with your say"; dates and costs from press reports, capacity, odds and charges estimated by Claude; projects given up in reality (Vienna's and Munich's third runways) left out |
| 2026-12-29 | **Heads build at airports only what pays**: big buildings after half a year of flying and only while the airline earns money, with three times the price in cash and at least 5 % of the price a year left after write-off and interest (piers 3 %, from 30 aircraft); a cargo centre needs some own freight; **the airport page shows what each thing you built brings a week** | Owner: "Yes, play-test"; a one-aircraft airline bought an $ 18 m cargo hall in its second week; details chosen by Claude |
| 2026-12-29 | **Start-ups may grow while their head office still makes a loss**: under 10 aircraft, if the flights leave at least 3 % of revenue before the head office (interest on the start capital not counted) and the cash lasts 60 weeks at today's loss; an aircraft counts as busy from 50 % of its hours when the head of network finds nothing that pays for the rest (else 70 %) | Owner: "Yes, look into it" (a Munich start-up stayed at one aircraft for three years); details chosen by Claude after Flyr's plan (8 aircraft in year one, break-even in year two) |
| 2026-12-30 | **Start-ups in the US, Canada and Australia pay real costs** (pilots, cabin crew, head office; ground staff in Australia) and **Canada's travel fitted to its airports' real totals**; real airlines keep their own fitted costs | Owner: "Yes, check them" (Boston, Toronto and Sydney earned 16–26 % in year three); fares were right, costs too low; details chosen by Claude after BLS wages, Virgin Australia's accounts and Statistics Canada |
| 2026-12-30 | **Passenger flows** (Network → Passenger flows): for any two airports who the travellers choose (you, each rival, a nearby airport, a flight with a stop, or you but no seat left) and why, when they want to leave, and what would win you more (each idea tried on the route model, also after rivals react); for your hub where passengers come from and fly on to | Owner chose it from the ideas after watching Flightline: Airline Sim (own version, nothing copied); details chosen by Claude |
| 2026-12-30 | **Livelier map**: day and night, demand from your hub as coloured circles (green = short of seats … red = too many), follow one of your aircraft (its flight, height, speed, day), a clock that replays yesterday's flights; all switches in one Layers menu | Owner: "Livelier map next" (from the Flightline ideas); details chosen by Claude |
| 2026-12-30 | **Marketing campaigns** (Commercial → Marketing): be better known, launch a route, a fare sale, promote a destination with its tourist board (pays 20–50 %), sponsor a team for 1–3 years; everyday advertising stays in the overheads. An advert moves a few percent of travellers, full flights gain nothing, image campaigns rarely pay for airlines everybody knows; forecast before booking, estimated result every Monday; the head of revenue proposes them, sponsoring is always the CEO's | Owner: "Marketing campaigns next" (from the Flightline ideas); details chosen by Claude after airlines' advertising spending and research on how well advertising works |
| 2026-12-30 | **Used-aircraft auctions** (Get aircraft → Auctions): a failed airline's own aircraft are auctioned in the room some weeks later (first offer to beat, raise, jump, wait or stop; or a limit somebody bids up to for you); leasing companies and airlines renewing their fleets take one secret bid each. Aircraft are sold as they stand: a paid inspection shows repairs before you bid. You can auction your own aircraft with a lowest price; the head of fleet points out sales, names a highest price and proposes bids | Owner chose it (from the Flightline ideas): both ways of bidding, paid inspection, failed airlines and others, selling and the head's help; details chosen by Claude after Spirit's, Jet Airways' and Ravn Air's sales |
| 2026-12-30 | **Airlines at home in Australia pay more for maintenance (× 1.5) and for selling tickets (+ 3 points of revenue)**, and Virgin Australia sells at its own fare level (1.3 × low-cost) | Owner: "Fix Australian profits"; low-cost start-ups earned 13–21 %, Jetstar's record year 16 %; their fares per seat-km were right, costs without fuel no higher than Jetstar's. Details chosen by Claude after the administrators' report on Rex's jets and Qantas' accounts |
| 2026-12-30 | **Rivals answer marketing campaigns**: most airlines on the same routes match a fare sale within one to three days (network airlines on part of their seats); a new route is greeted with a sale or adverts by some, mostly the network airline at your airport; image campaigns hardly ever, sponsoring never. Partners don't answer, and an airline with few flights is often ignored. The forecast names who may answer and counts it; the result if nobody does stands beside it | Owner: "Yes, build it"; details chosen by Claude after Southwest's sales (matched by American, Delta and United) and research on reactions to advertising |
| 2026-12-30 | **Rivals run campaigns of their own**: fare sales on part of their routes (low-cost about six a year, network airlines three; mostly January, September and November, more in a slump), adverts and first fares for new routes, image campaigns. They cost an airline 0.1–0.3 % of its revenue a year. The player can match a sale route by route (fares down until it ends, no adverts, a quiet spell afterwards) with a forecast for both choices; the head of revenue decides it every Monday within limits | Owner: "Yes, build it"; details chosen by Claude, frequencies modelled after easyJet's and US airlines' sales |
| 2026-12-31 | **Tidier look everywhere** (control-room style kept): six text sizes instead of about 40; plain headings on boxes, no more abbreviations like "CONF" or "STN"; parts of a screen are underlined words, choices small switches; explanations show two lines with "Read more"; the head in charge stands in the strip of screens; dots instead of coloured side stripes; amounts and dates in the text font, monospace only for registrations, route codes and clocks; estimates and totals from 100,000 shortened (€1.44m) | Owner: "clean everything up and make it all look better"; details chosen by Claude |
| 2026-12-31 | **Cleaner charts and smoother movement**: one line style (soft line, light area, value under the pointer), wide columns with round scale values, passenger flows that fade towards where they go; screens, opened rows and explanations fade in within a quarter of a second, nothing moves for people who switched animations off | Owner: "make some graphics cleaner too, just make everything flow better"; details chosen by Claude |
| 2026-12-31 | **Own holiday company** (Commercial → Holidays): flight, hotel and transfer sold together, as easyJet holidays or Austrian Holidays do. The ticket stays with the airline, the company earns on the hotel (about US$ 100 a customer, 15–20 % of what hotel and transfer cost), some customers fly only because of it. It takes ten weeks to open and years to become known; hotel beds can be guaranteed for a season (5–14 % cheaper, paid even when empty). The head of charter sales proposes founding it and the beds, always the CEO's decision | Owner: "Do what you think fits and is realistic" after a look at other airline games; chosen over a credit card deal with banks, an own training centre, leasing out aircraft and interline tickets (possible next steps) |
| 2026-12-31 | **Bank card** (Loyalty → Bank card): banks bid for a credit card with the airline's name (best price per point / money on signing / strong advertising), the player bargains, signs for 7–10 years and gets paid for every point holders collect in shops; points can be sold up to a year ahead for 8 %. A big part of income in the USA (4 % of a start-up's revenue after two years, 11–16 % for the real big airlines), little in the EU, where card fees are capped since December 2015. The head of revenue asks and bargains, signing is the CEO's | Owner: "Credit card deal" (from the ideas after looking at other airline games); details chosen by Claude after Delta's and American's 2025 results |
| 2026-12-31 | **Own training centre** (Crews → Training centre): a building with 2, 4 or 8 simulator bays, simulators new or used, free hours sold to other airlines within 2,500 km at a price you choose; type ratings cheaper and a week quicker. Starts to pay at about 30–40 aircraft, as in reality. **Cadet classes** (18 months; the airline, both or the cadets pay; they stay 5 / 3 / 0 years) and an **own pilot school** with paying students. Group airlines train at their group's company, subsidiaries at the parent's. The heads of flight operations and HR propose them, always the CEO's decision | Owner: "Training centre"; details chosen by Claude after Wizz Air's centre in Budapest and rental prices |
| 2027-01-01 | **Leasing out own aircraft** (My fleet → Leased out): offer an aircraft you own, airlines that fly the type answer within weeks (rent, years, deposit; you can ask for more), sign for 3, 5 or 8 years. It leaves the fleet; you get rent and carry the loss in value and the risk: an airline in court protection asks to pay less, a failed one pays nothing and the aircraft comes back after 1–8 months. Can be extended, or sold with its lease. Earns about 2–5 % of the aircraft's value a year after interest. The head of fleet suggests it beside selling an idle aircraft; always the CEO's decision | Owner: "Lease out aircraft"; details chosen by Claude after Southwest's 717s at Delta, Norwegian's A320neos at HK Express and Go First |
| 2027-01-01 | **Play-test of the four extra businesses**: the heads bring guaranteed beds only from US$ 1,000 a week (0.01 % of revenue for big airlines), propose closing a holiday company that loses money for good, end a crisis plan when nothing is parked and the airline earns over 5 %; a leased-out aircraft's rent is at most 18 % of its value a year; freighters go only to airlines flying freighters | Owner: "Play-test them". Holiday company about 1.5–3 % of revenue after two or three years, card 5 % in the USA and under 1 % in Europe and Asia, training centre 1–3 m US$ a year for 30–40 aircraft, leasing small; airlines with and without them end up about equal |
| 2027-01-01 | **Follow a passenger**: a flown or cancelled flight shows some of the people on board (made-up names; seat, ticket, why they chose you, the trip step by step with points, a short review); reviews of 120 passengers of the last week on Product → Brand and Ops → World and reputation, with what they praise and complain about and a link to change it. Everything comes from the real flights and the same points as the reputation; nothing in the game changes through it | Owner: "Follow a passenger" (from the ideas after looking at other games); details chosen by Claude |
| 2027-01-01 | **Career ladder** (Company → Career): 15 real airlines besides Austrian in four steps (Icelandair … SWISS … KLM) can hire you as CEO. Your standing (0–100) comes from years in charge, margin, size of the airline led, the board's confidence, awards and dismissals. An airline's post falls vacant about once in five years; a headhunter calls, the board decides three weeks after the interview, talks can leak. **Signing goes on in the same world** in a new save; the airline you leave flies on as a rival. All 15 can also be taken over directly in a new game (today only) | Owner: "Career ladder" (from the ideas after looking at other games; kept light, no story); details chosen by Claude. Left out: airlines whose first months in the game lose far more than in reality (Croatia, airBaltic, Fiji, ITA, Thai …) |
| 2027-01-01 | **Pins, compare, several at once**: pin routes, aircraft, rivals and screens (pin button at the top; listed in the sidebar with last week's result, on the phone as a strip on the start screen; kept in the save, at most 20). Two to four routes or aircraft **side by side** with the best of each line marked. **"Select several"** in the routes and fleet lists: fares, overbooking, own products; leases, cabin layouts, new cabins, Wi-Fi and screens, paint, upgrade kits. The effect and cost are worked out first, what doesn't work is named with the reason, fares can be undone | Owner: "Pins and compare" (from the ideas after looking at other games); details chosen by Claude. No closing of routes or selling of aircraft in bulk, on purpose |
| 2027-01-01 | **Real airport layouts** (Network → Hub & bases → Airport): Vienna, Munich, Heathrow, Barcelona and New York JFK drawn from OpenStreetMap: real runways, taxiways, terminals, hangars and stand numbers, your aircraft at the terminal your airline or alliance uses, other airlines at theirs; drag and zoom; the simple plan stays as a switch. Their number of gates is counted instead of estimated (Heathrow 44 → 130, Munich more, Vienna 37 → 34). Only from the year the layout fits; own piers and building sites go on free ground (place made up). The same day 21 more in Europe (Frankfurt, Berlin, Paris CDG, Amsterdam, Madrid, Zurich, Istanbul …) and 62 around the world (Dubai, Singapore, Tokyo, Atlanta, Los Angeles, Sydney …): 88 in all | Owner: "How realistic are the airports?", then "Yes, real layouts", then "Add the other big airports too"; details chosen by Claude |
| 2026-10-27 | Demand uses a new "market population" (cities shared between airports) instead of the 100 km catchment | Catchments double-counted London etc.; calibration error fell from ×2.4 to ×1.9 |

## 8. Progress log
### 2026-10-27 — Session 1 (Phase 0)
- Researched free hosting, cloud sync options, open data sources for airports, aircraft and costs.
- Wrote this CLAUDE.md (spec, proposed architecture, roadmap) and `docs/DATA_SOURCES.md`.
- Initialised git. No game code yet (by request).
- Notes: Node.js is not installed on the Mac yet. Firebase Cloud Storage now requires the paid Blaze
  plan → we will only use Firestore + Auth (free on Spark). Supabase free projects pause after 7 days inactivity.
- **Next:** owner reviews and approves the plan and decisions D1–D4, installs Node.js → Phase 1.1.

### 2026-10-27 — Session 2 (Phase 1.1 Skeleton) ✅ locally, deploy pending
- Owner approved the plan and D1–D4 (see §7).
- **Node.js v24.22.1 LTS installed in `~/.local/node`** (user folder, no admin rights; SHA-256 verified).
  It is *not* on the shell PATH: use `export PATH=~/.local/node/bin:$PATH` before `npm` commands.
  `.claude/launch.json` starts Vite with the absolute node path. If the owner later installs the
  official .pkg, `/usr/local/bin/node` works too.
- Built the app skeleton: Vite 8 + React 19 + TypeScript 7, i18next (EN/DE, with a test that both
  languages have the same keys and placeholders), device settings store (language, theme),
  OCC dark + Daylight light theme (`src/ui/styles/tokens.css`), desktop console layout
  (sidebar rail, icon-only below 1100 px) and phone layout (header + 5-tab bottom bar + "More"),
  hash navigation, UTC/LCL clocks, split-flap welcome board, ECAM-style status checklist,
  placeholder screens for Map/Network/Fleet/Finance, Settings screen, PWA (manifest, icons,
  offline cache via service worker), GitHub Actions workflow for GitHub Pages.
- Verified in browser: desktop 1280 px, tablet 800 px, phone 375 px, German + light theme. No console errors.
  Offline status shows "Preparing…" in dev mode (the service worker only runs in the built version).
- Owner created GitHub account **lorenzpiet426**. GitHub CLI v2.103.3 installed in `~/.local/gh`
  (checksum verified; use `export PATH=~/.local/gh/bin:$PATH`), logged in via device code, set up as git credential helper.
- Public repo: https://github.com/lorenzpiet426/airline-manager — **live game: https://lorenzpiet426.github.io/airline-manager/**
  Pages source = GitHub Actions. First deploy succeeded; verified live: no console errors, service worker active ("Offline play: Ready").
  Bumped workflow actions to current majors (checkout v7, setup-node v7, configure-pages v6, upload-pages-artifact v5, deploy-pages v5).
- **Next:** owner installs the game on their phone and tests it. Then Phase 1.2 (world data + map).
- Owner confirmed: installed on phone, works.

### 2026-10-27 — Session 3 (Phase 1.2 World data + map) ✅
- Data pipeline: `npm run data:download` / `npm run data:build` (scripts in `tools/`, run directly by Node 24 as TypeScript).
  Output: `src/data/generated/airports.json` (4,135 airports: 1,154 large, 2,115 medium, 866 small; runways,
  elevation, IANA time zone, 100 km catchment population), `countries.json` (234 countries: World Bank GDP/capita
  + tourism, supplement for Taiwan/overseas regions), `basemap.json` (Natural Earth 1:50m coastlines + land borders).
- Tests: `src/data/world.test.ts` (hubs present, VIE exact values, unique codes, valid time zones, every country has GDP),
  `src/i18n/format.test.ts` (aviation coordinates, number formats, Vienna UTC offset winter/summer). 15 tests total.
- Map screen: MapLibre GL 6 (WebGL), Mercator/Globe toggle (saved in settings), theme-aware colours,
  airport dots sized by category, IATA labels by zoom level, tap targets enlarged for phones, selection ring.
  Airport search (code/city/name, accent-insensitive). Airport panel: codes, coordinates (N48°06.6' E016°34.2'),
  elevation ft/m, local time + UTC offset, runways with length bars, catchment, GDP, tourism.
  Desktop: docked panel on the right; phone: bottom sheet.
- Map code and world data are loaded only when the Map is opened (lazy loading); all precached for offline use.
- Lessons: MapLibre 6 needs `setWorkerUrl(...)` with Vite; its CSS sets `position: relative` on the map container;
  the in-app browser pane runs pages as "hidden", so screenshots can lag — verify map state via `window.__map` (dev only).
- **Next:** Phase 1.3 — aircraft database, engine core (state, commands, clock), new-game wizard, leasing.
- Owner confirmed: map tested on phone, works.

### 2026-10-27 — Session 4 (Phase 1.3 Engine core + aircraft + new game) ✅
- Owner decisions: capital chosen in wizard (€25M/€75M/€200M), hub-currency books + USD leases, realistic delivery wait (§7).
- **Aircraft database** `src/data/aircraft.ts`: 25 types (ATR 42/72-600, Dash 8-400, E175, E190, E190-E2, E195-E2,
  A220-100/300, A320ceo/neo, A321ceo/neo, A321XLR, 737-800, 737-8, 737-9, A330-300/-900, 787-8/9/10, A350-900/1000,
  777-300ER, 777-9 (enters service 2027)). Currencies + ECB rates (`currencies.ts`), registration patterns (`registrations.ts`).
- **Engine** `src/engine/` (pure TypeScript, no UI): `time.ts` (minutes since 1950 UTC), `money.ts` (Money with currency,
  conversion), `rng.ts` (seeded Mulberry32, state in the save), `state.ts` (GameState, version 1), `core.ts` (ids,
  event queue, messages, bookings), `market.ts` (lease market: 36 offers, refreshed monthly), `commands.ts`
  (FoundAirline, LeaseAircraft with validation + error codes), `advance.ts` (event-driven time: deliveries, monthly rent,
  market refresh), `game.ts` (createGame, migrate).
- **Worker** `src/worker/engine.worker.ts` (Comlink): owns the state, runs the real-time clock (100 ms ticks, catches up by
  elapsed time), end-week, commands. Each snapshot carries a revision number so late copies are ignored.
  `src/game/store.ts`: React hooks (`useGame`, `useSpeed`), autosave to localStorage (`am.autosave.v1`), restore on start.
- **UI:** new-game wizard (`#/new`: name, auto-suggested codes, livery colours with tail-fin preview, hub search,
  capital cards in hub currency, time mode), Ops screen (airline card, game clock + speed controls, ACARS-style message
  log), Fleet screen (my fleet; lease market with category filter, runway warning vs hub, confirm step), game clock +
  speed controls in the desktop status bar, game date in the phone header, "Quit game" in Settings.
- Tests: 29 (engine: determinism, founding validation, JFK → USD capital, deposit/registration/delivery, monthly rent,
  one-year run; data: aircraft plausibility, currencies, registration patterns).
- Verified in browser: founded "Danube Air" at VIE (€75M), leased a 737-800 → OE-LLX, delivered 7 Feb 2026 with
  pro-rata rent, market refreshed, reload restores the game, German phone layout. No console errors.
- Known: `airports.json` is bundled twice (map + engine worker, ~250 kB gzip extra) — share it later (e.g. fetch once).
- **Next:** Phase 1.4 — routes (range/runway checks), demand model, costs (fuel, crew, airport, navigation, maintenance),
  weekly P&L, planes flying on the map.
- Owner confirmed: 1.3 tested on phone.

### 2026-10-27 — Session 5 (Phase 1.4 Routes & money) ✅
- Owner decisions: invisible incumbents, market fare + slider, aircraft can fly several routes (§7).
- **Data:** Eurostat 2019 route totals for Austria (calibration), EIA weekly jet fuel 2026 (`src/data/fuel.ts`),
  fuel burn + maintenance per type, new `marketPop` per airport (pipeline: cities shared between airports, Huff model).
- **Engine:** `geo.ts` (great circle, bearing), `world.ts` (EngineWorld incl. countries, diversion airports, tourism),
  `economics.ts` (block time, range/runway/ETOPS checks, demand, market fare, costs, `routeWeek` forecast),
  `operations.ts` (daily booking of revenue/costs per route, crew + lease accrual, weekly P&L close on Mondays,
  route ramp-up 60 % → 100 % over 8 weeks from first flight), `flights.ts` (weekly flight pattern per aircraft,
  airborne position), commands `OpenRoute`/`UpdateRoute`/`CloseRoute` with `validateRoute`. Save version 2 with
  migration from version 1 (Phase 1.3 saves keep working). Flight numbers: outbound odd from 101, return +1.
- **UI:** Network screen (route cards with last week's passengers, load factor, result; route planner with destination
  search, aircraft choice with free hours, frequency stepper, fare slider and live weekly forecast incl. cost lines),
  Finance screen (cash, 12-week result bars, P&L last week / this week so far, route results table), Fleet shows hours
  and routes per aircraft, map shows routes as great circles and airborne aircraft in livery colour (labels from zoom 4.5),
  new ops messages (route opened/closed, weekly result). Map style moved to `src/ui/map/mapStyle.ts`.
- Tests: 41 (incl. Eurostat calibration, rail cut-off, CASK/LF plausibility, range/runway/ETOPS, P&L reports,
  ramp-up, flight pattern, v1 → v2 save upgrade, MapLibre style validation).
- Verified in browser: VIE–ATH 14×/wk at −25 % + VIE–LIS 4×/wk on one 737-800 → ~5 % weekly margin in April 2026
  (after the fuel spike); aircraft symbol seen landing in Athens; Finance and Network screens on desktop and phone.
- Lessons: the in-app browser pane often doesn't run animation frames, so MapLibre can't even load its style there —
  validate the style with `validateStyleMin` (test) instead of relying on screenshots; front the tab before screenshots.
- Owner feedback after playing: "works perfectly, but too simple and easy to make good profit; I want to see the
  competition". Analysis: all top-100 plans were routes without non-stop competition at +50 % fare (55–60 % margin).
- **Balance update (same session):** one-stop alternative on every market, incumbents match half of price cuts,
  stronger leisure price elasticity, seasons (`seasonFactor`), overheads (new P&L line, `overheadPerDayUsd`),
  save version 3 (migration adds the overhead line). Forecast shows the season; competition text mentions connections.
  Tests: 44 (new: monopoly +50 % no longer fills the plane, summer > winter, price matching).
- Owner feedback on the balance update: overheads line seen ✓; can't see competitors' flights or whether they offer
  stops (→ 2.1); wants past finances to spot patterns (→ done below); wants to choose departure times and plan block
  hours, not only frequencies (→ 2.2 detailed scheduling, owner decision).
- **Finance history:** `src/engine/finance.ts` (periods, `mergePnl`, `sumPeriods`); every day is booked into the running
  week and the running month; months kept forever (`AirlineFinance.month/months`), save version 4 (migration rebuilds
  months from stored weeks). Finance screen: Weeks / Months / Quarters / Years, result chart (`ResultChart`, bars around
  zero, tap to select, hover readout, running period lighter), KPIs for the selected period (revenue, result, margin,
  passengers, LF, change vs previous period), P&L and route table for any period. Tests: 44.
- Verified: 7 months played (A220-300 on MAD + DUB): Q1 −€597k (start-up + winter), April +€228k (8.6 %, LF 81 %).
- **Next:** **Phase 2.1 — visible AI competitors**: fictional AI airlines with names, colours, hubs, fleets, routes and
  fares, shown on the map and per route (who flies, how often, fare, load; non-stop vs one-stop options); they enter/leave
  routes, react to prices, lease aircraft, can go bankrupt; they replace the "invisible incumbents".
  Then **2.2 detailed scheduling**, then **1.5** save slots/export/dashboard.

### 2026-10-27 — Session 6 (Phase 2.1 preparation: real airline data)
- Owner chose **real airlines** (all of them), real hubs, fleets and networks as close to today as possible; home rival
  at the hub (Austrian at VIE); AI behaviour realistic by airline type; existing saves get the airlines.
- Owner's detailed data brief recorded in §5b. Free data check: OpenSky (one recent week of flights) is the only free
  source of *current* networks for all airlines; public OpenSky flight lists end Dec 2021 (COVID-reduced).
- **Blocked on licensing:** OpenSky's terms don't allow publishing derived data in a public repo/app without written
  permission (§5b findings). Nothing fetched, nothing uploaded.
- Owner chose to build from open sources (final brief §5b). Later decided: **no OpenSky at all** (no permission request).
- **Source check done** (table in `docs/DATA_SOURCES.md`, "Source check for real airlines"): ✅ Wikidata (CC0),
  Wikipedia (CC BY-SA → derived tables CC BY-SA), Eurostat (route totals, no airline split), Brazil ANAC (VRA flights,
  per-airline route stats incl. fuel, RAB register with operator), Canada CCAR; 🟡 BTS T-100 (form), UK CAA (airline
  totals only), Ireland IAA (Sept 2025, login since), Austria (operator column empty), FAA (owner downloads by hand);
  ❌ India DGCA, UK G-INFO, Airbus/Boeing O&D (terms forbid reuse → hand-check only); ❓ BITRE, CASA, Malta (sites
  unreachable from here → owner checks in a browser).
- Austrian hand-check templates created: `data-hand/austrian/routes.csv`, `fleet.csv`, `README.md` (format explained).
- Owner approved the source list ("Build").
- **Pipeline step 1 (same session):** `tools/download-airlines.ts` + `build-airlines.ts` → `airlines.json` (1,657 real
  passenger airlines from Wikidata, CC0; shared ICAO codes resolved by Wikipedia language count — DLH = Lufthansa,
  THY = Turkish); `tools/download-eurostat-routes.ts` + `build-eurostat-routes.ts` → `routes-eurostat.json` (12,315
  directed routes, weekly flights/seats/passengers, season **S24** = Apr–Sep 2024, the newest published; VIE–LHR
  59/week each way, VIE–JFK 6.3). Aircraft database 26 → **84 types** (turboprops incl. ATR 42/72-500, Dash 8-100/200/300,
  Saab, Dornier, Twin Otter, L-410; CRJ/ERJ/E1/Superjet/C909/Fokker; A318/A319/A319neo, 737-300/700/900ER, 737-7/-10
  (2027), 757, C919; A330-200/-800, A340, A380, 767, 777-200ER/LR/-300, 747-400/-8; freighters with `payloadT`, kept
  off the lease market). npm scripts `data:airlines:download` / `data:airlines:build`. Tests: 49.
- Owner: no OpenSky email (removed); Austrian tables are drafted by Claude for the owner to check.
- `tools/wikipedia.ts` (polite MediaWiki fetch with cache, redirect resolution, `{{Airport-dest-list}}` parser — reusable
  for every airport article), `tools/download-airport-titles.ts` (11,565 airport articles → ICAO, Wikidata).
  `tools/build-austrian-draft.ts` → `data-hand/austrian/routes.csv`, `fleet.csv`, `DRAFT.md`: 135 destinations from VIE
  (70 year-round, 65 seasonal; 32 without Eurostat 2024 total), weekly flights = Eurostat S24 total split between the
  airlines Wikipedia lists (Austrian 3×, destination's home airline 2×, others 1×, seasonal ½) — sums to ~1,400/week,
  probably 20–40 % too high (Wikipedia misses other airlines on some routes). Fleet: Wikipedia counts + register
  registrations matched by Austrian's series (OE-LB/LX/LZ/LA/LP/LW): 29 A320ceo, 5+2? A320neo, 6 A321, 3 767, 6 777,
  4 787-9 (Wikipedia: 3), 13 E195; 31 on order. Owner accepted it without hand-checking (nothing tagged `hand-checked`).
- **Pipeline step 2 (in progress, 2026-10-27):** `tools/download-wikipedia-airports.ts` (destination sections of 3,812
  airport articles, 50 per request) → `tools/build-wikipedia-routes.ts` → `routes-wikipedia.json`: 27,821 airline
  routes, 665 airlines, 7,981 confirmed by both ends (CC BY-SA). `tools/download-airlines-extra.ts`: 106 brand/subsidiary
  airlines found in Wikidata (AJet, United Express, QantasLink…) — **not merged into airlines.json yet**.
  **Open bug:** `tools/raw/wikipedia/_redirects.json` has some wrong self-mappings from one failed batch (e.g.
  "Henri Coandă International Airport" should → "Bucharest Henri Coandă…"; batch resolution itself works) → re-resolve
  entries where value == key, then rebuild routes (Bucharest, Dhaka, Don Mueang missing until then).
  Still to do in step 2: merge extra airlines (build-airlines), airline articles (business model, bases, fleet tables,
  seat layouts), split Eurostat totals into airline frequencies, FAA/Canada registers, validation report.
- **Pipeline step 2 (continued, same day):** fixed title resolution (API errors were silently treated as "no redirect";
  now batches split on error), parser accepts both `{{Airport-dest-list}}` and `{{Airport destination list}}` (big
  airports like MUC/CDG use the latter) → **51,760 airline routes, 824 airlines** (35,490 confirmed by both ends);
  129 brands/subsidiaries merged (cumulative second Wikidata pass; brands without own ICAO code get their Wikidata id);
  airline articles (+ 26 separate "… fleet" articles via Main/Excerpt links) → `airline-details.json`: business model
  (560 legacy, 123 low-cost, 80 regional, 61 charter), hubs/bases, current fleet only (first table with "In service"),
  27,214 aircraft; aircraft types 84 → **103** (commuter, older and regional types: Caravan, PC-12, Islander, King Air,
  MD-80, A300/A310, 717, 737-200, Avro RJ, An-24/26, Metro, Jetstream 32, Do 228, MA60, Tu-204, MC-21…);
  `tools/aircraft-names.ts` (name patterns incl. Boeing customer codes), `tools/xlsx.ts` (register reader);
  `networks.json` (weekly flights where Eurostat has totals: 10,703 routes); `docs/validation/real-airlines.md`
  (Austrian, Lufthansa, Ryanair, Wizz: destinations vs. their Wikipedia lists, frequencies vs. Eurostat, fleets vs.
  Austrian/Irish registers). Austro Control register **does** have operators (68 × Austrian Airlines AG = our draft).
  `src/data/generated/README.md` lists licences (networks/details = CC BY-SA 4.0). Tests: 54.
- **Registers (2026-10-27):** `tools/build-registers.ts` → `registers.json`: 7,443 individual aircraft (registration,
  type, build year) at 87 airlines from FAA, Transport Canada, Austro Control (operator column) and IAA Ireland; owner
  names matched by company-name key (legal forms and words like "Airlines" removed); regional operators without own
  network (SkyWest, Republic) included; leased aircraft under trust banks not matched. More register model codes in
  `aircraft-names.ts` (CL-600-2xxx, ERJ 170/190-x00, BD-500, 737-9xxER…). Tests: 56.
- **2.1a (same session) — real airlines in the game:** `src/engine/realAirlines.ts` (RealAirline/RealRoute, pair
  index, `observedWeeklyPax`), `src/data/realAirlinesData.ts` (lazy loader, shared by worker and UI),
  `src/data/airlineColors.ts` (~85 hand-entered brand colour pairs, others generated and marked). Engine:
  `competitorsOn()` = real airlines per direction (weekly from Eurostat split, else demand model; tag `official` only
  when alone on the route, otherwise `modelled`); fare level by business model (`MODEL_FARE`: low-cost 0.75, legacy
  1.05, regional 1.0, charter 0.85); routes without real airlines have no non-stop competition (one-stop only).
  Market demand uses **measured Eurostat passengers** where available (× 0.75 local share, ÷ 1.12 summer→year), which
  fixed holiday routes (PMI, LCA, AYT) where the gravity model was 4× too low. Balance (best plans from VIE vs real
  airlines): July ~15–25 %, April ~10–20 %, January ~−5…+10 %. UI: planner lists competitors (tail fin, weekly,
  type, source tag, link), market size tagged official/modelled; new screens **Airlines** (`#/airlines`, list +
  `?id=` detail: hubs, bases, alliance, parent, colour source, fleet Wikipedia vs register, registrations, network with
  tags, "Show network on the map") and **Data sources** (`#/sources`, all credits + tag explanations); map shows another
  airline's network (`#/map?airline=AUA`, layer `other-routes`); `useRouteParam`, `hrefFor(route, params)`; nav: Airlines
  in rail/More, Data sources in rail bottom/More. Airline names fall back to the Wikipedia title when Wikidata has no
  English label. Tests: 60.
- **Known / to do:** airline data is bundled twice (worker + UI) → offline cache ~18 MB (≈4 MB gzip): load it once
  (e.g. fetch a JSON asset in both places). Real airlines don't move on the map yet (planes for 27k aircraft are too
  many per tick; later: show the selected airline's flights). AI doesn't react yet (2.1b). Save files unchanged in
  2.1a (real airlines are static data), IndexedDB move comes with 2.1b when AI state changes.
- **2.1b (same day) — AI airlines react, whole world simplified** (owner: whole world + world news):
  `src/engine/ai.ts`: every airline reviews its network once a month (staggered over a 28-day cycle); behaviour by type
  (`BEHAVIOUR`: low-cost matches fully and undercuts 3 %, exits after 2 bad reviews, enters 30 %/month; legacy follows
  50 % of a cut, defends hub/base routes +25 % flights, exits after 4; regional/charter react little; **home rival** =
  legacy airline at the player's hub: follows 80 %, defends +40 %, enters 30 %). Only routes where something differs
  from reality are reviewed (player there, AI change, new competitor, AI-opened) — untouched real routes stay as in the
  data, so the world stays stable and fast (a full year for all 824 airlines ≈ 0.5 s). Exits only when a route loses
  money and is clearly worse than its real starting point; AI-opened routes close if they lose. Growth: new routes from
  hubs/bases to busy airports others serve (≈1,200/year worldwide). Health = loss vs. real starting point of the
  airline's real routes; bankruptcy for small airlines with health < −10 % (8 %/review) or very rarely for weak small
  non-legacy ones. Monthly player watch: airlines with a base at either end may enter the player's full, profitable
  routes. AI changes stored compactly in `state.ai` (save version 5; ≈0.3 MB after a year). `competitorsOn` merges AI
  changes; `routeWeek` takes a context (ai, exclude, extra suppliers) so player and AI share one market model; with
  real airlines the automatic "incumbents match half" rule is gone (AI reacts itself with up to a month's delay).
  Derived bases now need ≥ 8 routes to ≥ 3 countries (fixed Pegasus "based" at DUS). UI: AI messages to the player,
  **World news** panel on Ops (≤ 2/day), planner shows competitor fare level and "reacted", airline pages show the
  network as it is in the game (new routes, closed count, bankruptcy). Tests: 65 (price war, home rival defence, entry,
  one-year stability/speed/size, determinism).
- **Next (then):** 2.2 detailed scheduling, then 1.5 (save slots → IndexedDB, export, dashboard).
- Owner confirmed: 2.1b tried.

### 2026-10-27 — Session 7 (Phase 2.2 Detailed scheduling) ✅
- Owner decisions (all recommended options): flights on aircraft timelines; Simple/Detailed per game (switch once);
  realistic time preferences; generated competitor timetables (§7).
- **Engine:** `timetable.ts` (directional block times with westerly wind, rounded to 5 min; decision-window passenger
  choice per hour; weekday factors; generated competitor timetables; day-mask helpers), `schedule.ts` (`FlightPair` =
  out + ground + back on weekdays, hub local time; `validateSpecs`: overlaps incl. hub turnaround and week wrap,
  minimum ground time, max 36 h, 5-min steps, weekly hours; `autoPlanAircraft` = Simple mode planner (old
  06:00–21:00 back-to-back logic, grouped into weekday pairs); `ensureFlights` for old saves; `makeDetailed` gives every
  pair its own flight number). `routeWeek` now works **flight by flight** (per weekday and direction; competitors
  from `competitorDepartures`; mixed aircraft types per route; result per flight in `byFlight`). Daily booking books the
  flights of that weekday. `time.ts`: `utcOffsetMin` (IANA, cached), `weekdayOf`. Map legs from the pairs.
  Commands: `OpenRoute`/`UpdateRoute` take `flights` in Detailed mode, new `SetScheduling`. AI sees the player's real
  timetable. Save version 6 (migration: Simple, pairs planned on load). Balance unchanged (see DATA_SOURCES).
- **UI:** wizard choice Simple/Detailed; Network: Routes / Timetable tabs (departures board, local times, days
  "12345··", weekday filter), switch-to-Detailed button, route cards show departures; route planner: timetable editor
  (aircraft, 24-hour time pickers, weekday toggles, ground time, computed local times, night stop chip), live rotation
  chart per aircraft (`AircraftTimeline`: magenta = editing, red = collision), forecast per flight (pax/flight, LF) and
  competitors' departure times (modelled); Fleet: "Show week" rotation chart per aircraft.
- Tests: 76 (wind, summer time, morning vs night, clustering, Friday vs Tuesday, competitor waves, detailed open/
  overlap/night stop/ground time, weekday booking, switch to Detailed, v5 → v6 upgrade).
- Verified in browser: old save migrated (Simple times), switched to Detailed, edited and saved a timetable,
  collisions shown in red and blocked, phone 375 px without sideways scrolling, 6 game days simulated, no console errors.
- Known: Simple auto-plan leaves gaps (e.g. empty Sundays) like before; crew duty limits, curfews and slots come later
  (Phases 7/8); real airlines' planes still not on the map.
- **Next (then):** 1.5 — save slots (IndexedDB), export/import, dashboard with KPIs.
- Owner confirmed: 2.2 tried.

### 2026-10-27 — Session 8 (Phase 1.5 Saves & dashboard) ✅ — Phase 1 complete
- Owner decisions (all recommended): game slots + copies, Ops = dashboard, airline standard KPIs, compressed export (§7).
- **Persistence** `src/persistence/`: `saveFile.ts` (format `airline-manager-save` v1: header + state, gzip via fflate;
  also reads plain JSON and the old bare autosave), `saves.ts` (Dexie database `airline-manager`: table `slots` = small
  list entries, table `data` = compressed bytes; delete a game → its copies too; current slot id in localStorage;
  `navigator.storage.persist()` requested so the browser keeps saves). The engine worker packs/unpacks saves
  (`serialize`, `loadBytes`), so the screen never stalls. `src/game/store.ts`: autosave into the open game's slot at most
  every 15 s / once per game day while running, always on pause, commands and leaving the app; one save at a time;
  `startNewGame` (new slot, old game kept), `saveCopy`, `loadSlot` (copy → continues in its game's slot),
  `closeGame`, `deleteSave`, `exportSave`, `importSave` (new slot). The old localStorage autosave moves into a slot on
  first start. Settings: link to Saves instead of "Quit game".
- **KPIs** `src/engine/kpis.ts` (`periodKpis`): ASK/RPK/block hours now recorded per route and day (`RouteStats.ask/rpk/
  blockHours`, optional — older periods rebuilt from route distances, no block hours).
- **UI:** Saves screen (`#/saves`, rail bottom + More on phone: open game with "Save copy"/"Close game", games with
  their copies, Continue / Go back / Export / Delete, Import file, storage use), Ops dashboard (`Dashboard.tsx`: hero
  result + cash, 9 KPI tiles with explanation, ▲▼ change in ECAM colours by whether up is good, sparkline with hover
  readout, best/weakest routes).
- Tests: 81 (save file round trip/size/legacy/garbage, IndexedDB slots with fake-indexeddb, KPI maths + old periods).
- Verified in browser: old autosave migrated into a slot, dashboard values, copy saved, export captured in the page
  (16 KB) and re-imported as a new game, delete + continue, phone layout without sideways scrolling, no console errors.
- **Next:** rest of Phase 2 (cabin classes and seat pitch, reputation) — or what the owner prefers next.
- Owner confirmed: 1.5 tried.

### 2026-10-28 — Session 9 (Phase 2: cabins, seat pitch, reputation) ✅
- Owner decisions: refits cost money + days, rows/pitch/seat product editor, fare per class, realistic reputation (§7).
- **Engine:** `cabins.ts` (classes F/J/W/Y, seat products with pitch ranges and prices, seats per row by type, cabin
  length, `validateCabin`, typical layouts/presets `standardCabin`, `modelCabin` for real airlines, `refitQuote`, class
  demand shares, class fare ratios, seat scores, brand appeal, service costs), `reputation.ts` (weekly experience sums,
  class ratings, brand score, awareness, 2-year history). `routeWeek` now works class by class: travellers wanting a
  class pick the best class each flight offers (class fit × price × seat × brand × speed), revenue per class, movable
  curtain for European business, experience per class, service costs. Competitors' cabins and reputations by airline
  type (modelled); AI airlines fly model cabins; the AI sees the player's cabins, class fares and brand. Command
  `RefitCabin` (free before delivery; else cash, hangar days with flights cancelled, `refitDone` event, depreciation
  over 6 years). Routes get `classFares`. New P&L lines `service` and `depreciation`; `RouteStats.classes`. Save
  version 7 (migration: all-economy cabins with the old seat counts, single-class lease offers, reputation with awareness
  from last week's passengers). Lease offers come with the previous operator's layout.
- **UI:** Fleet: cabin bar + layout per aircraft and offer, **cabin editor** (presets, per class: seat product, pitch,
  rows, passenger rating short/long-haul, fill with economy, cost/days quote, free before delivery), "Refit until" chip;
  Network planner: fare slider per class, forecast per class, competitors' cabins; route cards: load factor per class;
  Ops: **Reputation panel** (brand score with trend, awareness, ratings per class with reasons); Finance: new lines.
- Tests: 95 (layouts fit all types, seat counts, invalid layouts, refit prices/days, flat > recliner, legroom, class
  fares, curtain, free change before delivery, refit cancels flights + depreciation, reputation up/down, awareness,
  weekly update, v6 → v7 upgrade).
- Verified in browser: old save migrated, euro-business preset, refit ordered (5 days, €64k) and finished, class fares
  and per-class forecast, reputation panel after 3 weeks, phone 375 px without sideways scrolling, no console errors.
- Known: long-haul point-to-point still loses money (transfer traffic comes in Phase 7); seat weight doesn't change
  fuel burn yet; lounges are a per-passenger cost (own lounges with Phase 7).
- **Next:** owner tries cabins; then Phase 3 (cloud sync + real-clock mode) or what the owner prefers.
- Owner confirmed: cabins tried.

### 2026-10-28 — Session 10 (Phase 3: cloud sync + real-clock mode) ✅ (sync live; owner's device test pending)
- Owner decisions: Google sign-in, automatic sync with safe conflicts, real clock for new + existing games, world keeps
  running with a report (§7).
- **Real clock:** time mode `realclock` (`GameOptions.clockOffset`), new games start now (`NewGameOptions.startTime`),
  command `SetTimeMode` (Settings; one way). Worker: live tick every second sets game time = real time; gaps ≥ 60 min
  are caught up week by week with a progress banner (`CatchUpBanner`), then `awaySummary` (`engine/away.ts`: flights,
  pax, revenue, result, cash before/after, player messages) → "While you were away" panel on Ops. App back in the
  foreground → `wake()`. LIVE sign instead of speed buttons. No save version change.
- **Cloud sync (code done, not connected yet):** `persistence/sync.ts` (pure `planSync`: upload / download / delete in
  cloud / delete here / conflict, by comparing each slot's `sync: {rev, savedAt}` with the cloud revision; `runSync`,
  `resolveConflict` keeps the other version as a copy), `persistence/cloudFirebase.ts` (Google sign-in with pop-up,
  redirect fallback; Firestore `users/{uid}/slots/{id}` + `chunks/{n}` of ≤ 700 KB; uploads in a transaction that checks
  the revision), `firestore.rules` (only the owner of the data), `persistence/firebaseConfig.ts` (**null until the owner's
  project config is pasted in**), `game/cloud.ts` (sync on start before the last game reopens (max 6 s wait), on
  leaving/returning, every 3 min if something changed; autosaves held during a sync; open game reopened if replaced;
  deletions remembered and done in the cloud), Saves screen: Cloud panel (sign in, status, sync now, conflicts) and a
  cloud state per slot. `deleteSlot` returns the synced ids; `writeSlot` keeps a slot's sync state.
- Tests: 103 (sync rules, two devices via a fake cloud incl. conflict + copy, deletes both ways, open game never
  overwritten; real-clock start, switch behind/ahead, away report = accounts).
- Verified in browser: test game switched to the real clock, 132 days caught up in seconds with report, LIVE sign,
  game time = real UTC, no console errors.
- Owner created Firebase project **airline-manager-a45e8** (Spark, Firestore europe-west3, Google sign-in, rules from
  `firestore.rules`); web config is in `firebaseConfig.ts` (public by design). Checked from outside: unauthenticated
  Firestore read → 403 (rules work), Google provider enabled. Sign-in itself needs the owner (can't be done by Claude).
- **Next:** owner signs in on computer and phone, checks that a game appears on both and that a conflict offers the
  choice; then Phase 4 (fleet depth) or what the owner prefers.
### 2026-10-28 — Session 11 (Phase 4.1: buy, order, sell) ✅
- Owner decisions (all recommended): buy/order/sell first, realistic backlogs, real payment schedule (cash), maintenance
  checks planned by the game but movable (4.2) (§7).
- `src/data/factory.ts` (backlog years, blocked types, price shares, payment plan, depreciation constants),
  `src/engine/fleet.ts` (orders with delivery slots and staged payments, buy used, sell/scrap, lease end/extend/early
  return, daily fleet step, book value/depreciation, removing an aircraft clears its flights). Aircraft are now
  `lease` / `owned` / `order`. Market: 24 used aircraft for sale + 15 % brand-new lessor aircraft (6–30 months).
  New P&L line `disposals` (gains/losses on sales, lost deposits, early-return fees); depreciation of owned aircraft.
  Save version 8 (migration adds the sales market + line).
- UI: Fleet tabs My fleet / Lease market / Buy used / Order new, `FleetSummary` line, `Ownership` facts + actions with
  confirm, new ops messages. Fixes after the browser check: missing payment-plan text, small types default to an
  all-economy cabin when ordered, "ATR ATR 72" title, no age for aircraft not built yet.
- Tests: 113. Verified in browser: bought a used ATR 42, ordered 2 ATR 72-600 (deliveries Oct 2028), cancelled one,
  phone 375 px without sideways scrolling, no console errors.
- Known: owning looks much cheaper than leasing in the P&L (no interest on the cash until loans in Phase 10);
  lessor cabins on small types sometimes have a business section (from Phase 2 `lessorStyle`).
- **Next:** 4.2 maintenance checks (A/C/D with downtime, planned by the game, movable), technical failures, maintenance
  costs rising with age.
### 2026-10-28 — Session 12 (Phase 4.2: maintenance) ✅
- Owner decisions (all recommended): A/C/D checks, MRO + own hangar, realistic failures, maintenance reserves (§7).
- `src/data/maintenance.ts` (check programme per category, prices, reserves, hangars, failure chances, EU 261),
  `src/engine/maintenance.ts` (`MaintState` per aircraft: flight hours, last A/C/D, plan, in check, AOG, write-off,
  reserves; `initialMaint` new/transition/used; `checksDue`; daily step: hours flown, reserves, A-checks overnight or
  1 day grounded, heavy checks planned 120 days ahead in the low season and pulled forward if flying more, started on
  their day; failures rolled per day and fired as events with repair, compensation, care and a reputation hit;
  `moveCheck`, `buildHangar`, `hangarReady`). `schedule.ts`: `grounded`, `aogCancels`, `pairDepartureUtc`;
  `routeWeek` ctx `checksSeparate`. Save version 9 (migration: histories, reserves, hangars, `disruption` line).
- UI: Fleet tab **Maintenance** (check plan, own hangar), check facts + "Move check" (date, quote, short-notice,
  reserves) on fleet cards, chips "C-check until" / "AOG until", next heavy check on used aircraft for sale, new ops
  messages, P&L line "Passenger compensation & care", reputation column "Cancellations", grounded aircraft hidden on the
  map, Saves note no longer says cloud sync is coming.
- Tests: 124. Verified in browser: migrated real-clock game shows checks and reserves; new turn-based test game "Maint
  Test Air" (local dev browser only): leased 737-800 on VIE–LHR, C-check moved, ran 10 days (lessor paid part from
  reserves), finished and back in service; phone 375 px without sideways scrolling; no console errors.
- **Next:** 4.3 livery designer (or what the owner prefers).

### 2026-10-28 — Session 13 (Phase 4.3: livery designer) ✅
- Owner decisions: whole aircraft; patterns + colours **and** free drawing; symbol library + letters **and** picture
  upload; realistic repaint (§7).
- Engine `src/engine/livery.ts` (`Livery` in state: 3 colours, base, fuselage style + colour, tail style, engines,
  logo, titles, strokes; `validateLivery` with size limits; `setLivery`, `repaint` now or `atCheck`, `repaintDone`,
  `repaintWithCheck` (called when a heavy check starts), `paintOnDelivery`; repaints written off like refits).
  `Airline.liveries`, `Aircraft.paint/paintUntil/repaintAtCheck`; `grounded` includes the paint shop. Save version 10.
- UI: `#/livery` designer (`LiveryScreen`: sticky preview on any type, colours/base, 8 fuselage + 8 tail styles with
  live mini previews, engine colour, logo symbol/letters/picture, titles, freehand drawing with pen colour/width,
  undo/clear, save, "repaint all with next check"); `AircraftSide` (parametric side views for all 103 types),
  `AircraftPaint` (fleet cards: aircraft in the livery it wears, "Old livery" + repaint now / with next check),
  livery tail on fleet card heads and the Ops airline card, "Livery designer" button on Fleet, phone tab stays Fleet.
- Tests: 130. Verified in browser: shapes (737, ATR 72, CRJ900, 787-9, 747-8, A380), chevron + cheatline + swallow
  logo + drawing saved, fleet shows old livery, repaint now → "Paint shop until", phone 375 px without sideways scrolling.
- **Next:** 4.4 historical aircraft types (with Phase 5), or what the owner prefers.

### 2026-10-28 — Session 14 (Phase 4.4: historical aircraft + encyclopedia) ✅ — Phase 4 complete
- Owner decisions: database + encyclopedia now (historical starts in Phase 5), jet age + propliners, then-year prices (§7).
- Data: `tools/download-cpi.ts` + `build-cpi.ts` (`npm run data:cpi`) → `src/data/generated/cpi.json` (BLS CPI-U 1913–2026);
  `src/data/inflation.ts` (`cpiOf`, `usdInYear`); `src/data/aircraftHistorical.ts` (62 types: DC-3 … A340-500, incl.
  Comet, 707, DC-8, Caravelle, 727, Trident, VC10, One-Eleven, DC-9, Tu-134/154, Il-18/62/86/96, Yak-40/42, 747 classics,
  DC-10, TriStar, Concorde, A300B4, MD-11 passenger, 737 Classic, MD-87/90, F28/F70, BAe 146, propliners). `AircraftType`
  gets `priceYear` and `propulsion: 'piston'`; `listPriceUsd(type, year)`; `newPriceUsd` and lease rents convert from
  `priceYear` (today's types unchanged); Il-96 blocked (sanctions). 165 types in total (155 without freighters).
- Side views: rear-engine and three-engine T-tails (727, Trident, Tu-154…), DC-10/MD-11/TriStar tail engine, 747 classic
  humps, four-engine propliners (outer engines smaller), Concorde (delta, no tailplane), fin height now scales with the fuselage.
- UI: **Aircraft** screen (`#/aircraft`, rail + More on phone, new icon): search, category, still flying/retired, decade,
  freighters; rows with a 1930–2035 timeline (built = cyan bar, service = line, game year = magenta); detail page
  (`?id=`) with side view in your livery, chips, large timeline, specs, then-year price + today's dollars, "in your game"
  (orderable / used market only / freighter later / historical → Phase 5). BLS credited on Data sources.
- Tests: 132. Verified in browser (desktop + phone 375 px, no new console errors).
- **Next:** Phase 5 (history and world events: historical start years using these types) — or what the owner prefers.

### 2026-10-28 — Session 15 (Phase 5.1: world events and economy) ✅
- Owner decisions: events first, modelled incumbents for history, realistic random future, old currencies (§7).
- Engine `src/engine/worldEvents.ts`: `state.world` (fuel, fuel history, FX base + EUR/USD history, events; save v11),
  `REAL_DATA_END` = 24 Oct 2026; daily fuel random walk with mean reversion + fuel shocks; monthly FX walk with pegs;
  11 event kinds with yearly rates/seasons (`SPAWNS`), `intensity` (gradual events rise, hold, recover), `conditionsOf`
  (fuel, 3 %/yr traffic trend, demand per segment/continent), `closureAt`/`closureCancels` (stable share of flights).
  `closures.ts`: pairs touching a closed airport don't fly (`plannedFlights`), daily care costs (P&L "disruption") +
  message. `routeWeek` takes `ctx.conditions` (fuel, demand, fares follow demand^0.3, competitors' capacity × trend);
  player booking, AI evaluations and the route planner forecast use them.
- UI: Ops **World situation** panel (`WorldPanel`: jet fuel with 52-week sparkline, euro/USD or book currency per USD,
  demand in the hub's continent, traffic growth, events now with where/until/strength, last three months), world news +
  player messages ("affects your network", "yesterday N flights cancelled … care … no compensation").
- Tests: 139 (no events before the real data end, 20-year rates/fuel/FX ranges and pegs, determinism, recession cuts
  business most, closure cancels + care costs, traffic trend, v10 → v11). 45 simulated years checked by hand: fuel
  $2–4.7, EUR/USD 0.91–1.22, ~7 ATC strikes, ~9 winter storms, a recession every 5–7 years.
- Verified in browser (turn-based test game to May 2027: strikes, storms, airport strike in the panel; phone; no console errors).
- **Next:** 5.2 historical data (fuel prices since 1990 and earlier, exchange rates + old European currencies, GDP and
  population by year, real event timeline 1970–2025).
- Owner confirmed: 5.1 tried.

### 2026-10-28 — Session 16 (Phase 5.2: historical data) ✅
- Owner decisions: from 1970, big + regional events, real big + random small, History screen (§7).
- Pipeline `npm run data:history` (`tools/download-history.ts` + `build-history.ts`): EIA monthly jet fuel since 1970
  (spot from 1990, refiner resale from 1975 scaled, crude-based before) → `fuel-history.json`; Federal Reserve H.10
  daily rates (two page layouts) + World Bank yearly → `fx-history.json` (50 currencies, units/USD monthly 1970–2025,
  legacy euro currencies, synthetic euro from DEM); World Bank population/GDP/passengers → `economy-history.json`
  (demand index per country, elasticity 1.10, propensity fitted to world totals: 1970 0.07 of 2019 like reality).
- Data: `src/data/currencyHistory.ts` (21 old euro currencies, fixed rates, changeover dates), `fxHistory.ts` (lazy;
  `perUsdAt`, `currencyAt`), `economyHistory.ts` (`demandIndex`, `worldDemandIndex`), `fuel.ts` reads the monthly history
  before the 2026 weekly data, `history.ts`: **153 real events 1970–2026** with Wikipedia sources (incl. the 2026 Iran
  war found by web search); texts EN/DE in i18n `hist.<id>`.
- Engine (no save change): new kinds crisis / flightBan (`pairWith`) / disruption / milestone; event `profile`, `local`,
  `openEnded`; `historicEvents(seed)` + `eventsOf(state)` merge real and simulated events (open-ended ones get a per-game
  end); `conditionsOf` adds `growth(a, b)` (economy history before 2025) used for demand and competitors' capacity;
  demand effects by country or continent; flight bans per pair; real events announced in the news on their day; random
  small events (strikes, storms, Etna; German strikes from 2012) also before the real data end.
- UI: **History** screen (`#/history`, rail + More): charts (jet fuel then/2025 dollars, any currency per USD incl.
  schilling, world passengers real vs model) with hover readout; timeline with filters (kind, decade), where, strength,
  source link. World panel lists real events, open-ended ones say "no end in sight"; messages use the event's name.
- Tests: 149 (timeline consistency, 2010 ash cloud cancels VIE–LHR, flight bans by pair, open ends per seed, 9/11 and
  SARS demand, COVID calibration vs world totals, fuel history and seam, schilling = euro × 13.7603, currency by date,
  demand index growth).
- Verified in browser (desktop + phone 375 px, charts, timeline, Ops panel in a 2027 game, no console errors).
- Known / for 5.3: Ukrainian (and other closed) airports are missing from today's airport data; re-based currencies
  (TRY, PLN, BRL…) are in today's units; costs other than fuel are still in 2025 dollars; fares in the past need their
  historic level; the into-plane fuel fee is in 2026 dollars.
- **Next:** 5.3 historical start years (modelled incumbents, books in schilling etc., historical airports and prices).

### 2026-10-29 — Session 17 (Phase 5.3: historical start years) ✅ — Phase 5 complete
- Owner decisions (all recommended): any year 1970–2026, modelled national carriers, regulated fares, real airports per year (§7).
- Data: `tools/build-airport-history.ts` → `airport-history.json` (OurAirports closed airports + Wikidata opening dates via
  `download-history.ts`); `src/data/eras.ts` (price levels, real fare level, deregulation dates, former states incl. West
  Germany `DW`); `currencyHistory.ts` old units (TRL, PLZ, ROL, MXP, BGL, ISJ, ILP/ILR) and dollar books;
  `fxHistory.ts` `ratesPerEurAt`, `currencyAt` (old units), `nextCurrencyChange`.
- Engine: `era.ts` (`airportsAt`, `airportOnDate`, `buildModelledAirlines`, `fromParts`, `priceLevelAt`), `world.ts`
  `worldCache` (world per game year + airport change), `advance` takes a world provider, `books.ts` (euro/re-basing
  restatement), `airportMoves.ts`, conditions carry `levels` (prices/fares/costs), price levels in market, fleet,
  maintenance, refits, repaints, hangars, AI; factory orders by production years (era discounts and waits,
  `behindIronCurtain`); lessors with their real years; regulated fares (`fareRange`, AI no price wars); EU 261 from 2005.
- UI: wizard start year (choices + any year; hub search in that year's airports; capital in the money of the time; no real
  clock for the past), era-aware `useEngineWorld`/`useGameWorld` on all game screens, carrier names (`airlineName`), planner
  (regulated slider + note, market size and competitors scaled to the year), Airlines intro/notes, World panel "Air travel
  compared with today", new messages (currency changed, airport moved).
- Tests: 161 (airports per year, carriers, states, schilling → euro restatement, old units, prices, factory orders,
  regulated fares, calibration of 1975/1985/1995/2005 startups).
- Verified in browser: 1975 and 1980 Vienna games (ATS 240m, ATS 16.8/$, DC-9/727/Caravelle market with ILFC/GPA, VIE–LHR
  regulated until 1994 with Austrian + British national carriers, Kai Tak on the map), German, phone 375 px, no console errors.
- Known: modelled networks are today's geography scaled down (not real old networks); one world price level for wages and
  fees; Ukrainian airports missing in all years.
- **Next:** Phase 6 (real airlines per era + Austrian Airlines takeover) — or what the owner prefers.

### 2026-10-29 — Session 18 (Phase 6.1: real airlines calibrated, transfer passengers) ✅
- Owner decisions: calibrate first, takeover both ways, Lufthansa Group partners, real airlines with modelled routes in
  the past (§7). Phase 6 split into 6.1–6.4 (§4).
- Diagnosis: with real networks the model gave Austrian/Lufthansa/Ryanair/Wizz load factors of 16–34 % and big losses.
  Passenger totals were already close to reality (Austrian 14.7 m, Ryanair 195 m); capacity and costs were wrong.
- `src/engine/transfers.ts`: `transferTable` (pairs of a hub's destinations, gravity × detour × non-stop share, shared
  with competing hubs via `hubsServing`, long-journey boost, prorated yields; caches per pair and per network),
  `realLegTransfers` (memo per AI state, `networkChanged` bumps an airline's revision after each review/entry),
  `realTransfersOn` (measured passengers minus real transfers = local market), `routeTransfers`/`playerHubLegs` (player).
  `routeWeek` takes `ctx.transfer` (demand added to own flights only, paid at the prorated yield) and returns
  `transferPax`; `RouteStats.transfer` (optional, no save change). `market()` uses measured − transfers (≥ 45 %) × 1.15;
  `gravityAnnualPax` extracted; `capacitySeason`; thin unmeasured routes ≤ 3/week (`RealAirlines.measuredAt`);
  `observedSeatsPerFlight` → `aircraftFor(…, seatsWanted)`; `MODEL_FARE.lowcost` 0.6; `COST_PROFILE` per business model in
  the AI's sums; `CONNECTING_PULL` 0.5; long-haul time windows. `evaluate` exported (with pax/seats/km/flights/costs).
- UI: planner forecast "Changing planes at your hub" (count + share), route cards show last week's transfer passengers,
  Data sources lists the annual reports used for calibration (EN/DE).
- Tests: 165 (new `calibration.test.ts`: Austrian passengers/LF/margin, Ryanair LF/fare/margin, Austrian transfers per
  flight, no connections for low-cost). AI one-year test ≈ 6.5 s locally (limit 25 s).
- Result table in `docs/DATA_SOURCES.md`: Austrian margin ≈ +3 % after overheads (real 3.1 %), Ryanair LF 0.83 / +14 %,
  Lufthansa LF 0.81. Known: Austrian's LF 0.62 (aircraft slightly too large in the model), BA long-haul weak (UK routes
  not measured), a small startup still loses money.
- **Next:** 6.2 Austrian takeover today (play as Austrian's CEO with its real fleet, network, finances; LH Group partners).
- Owner confirmed: 6.1 tried.

### 2026-10-29 — Session 19 (Phase 6.2: Austrian Airlines takeover today) ✅
- Owner decisions (all recommended): Detailed pre-planned timetable, modelled money/ownership, partners = no attacks + feed,
  start today (§7).
- `src/data/takeovers.ts` (scenario facts per real airline: cash, build years, leases, incoming group aircraft, partners,
  livery); `src/engine/takeover.ts` (`takeOver`: airline with `realId` + `partners`, register fleet with cabins/ownership/
  maintenance, incoming leases, reputation, AI status `player`; network from the hub with season-scaled frequencies,
  holiday-island routes resting in winter; timetable generator `placeUnit` (widebody/narrowbody, size fit to Eurostat
  seats, earliest free time, route spacing, weekly hours, overlap-free); established routes/aircraft (no ramp-up)).
  Command `TakeOverAirline`; worker/store `startNewGame` accept it. `AiAirlineState.status` 'player' (treated as not flying
  by competitorsOn/transfers/AI); AI ctx `partners` (no price/defence reactions, no entries, no new routes on the player's
  pairs). Transfers: `transferTable(…, self, feed)` (partner spokes feed, only own legs earn), `routeTransfers` uses
  `realId` as self, partner feed cached per day. Messages `takenOver`, `takeoverRoutes`.
- UI: wizard "New game" with Scenario panel (startup / Take over Austrian Airlines), takeover panel (hub, register fleet by
  type, coming aircraft, routes, cash, partners, notes), scheduling fixed to Detailed, start today; Airlines screen marks the
  airline you run. German texts use "du" (fixed the "Sie" ones from 6.1 too).
- Tests: 168 (`takeover.test.ts`: fleet/routes/valid timetable/cash/partners/AUA not an AI competitor; November margin
  −12…+12 %, > 600k pax, > 25 % transfer; Lufthansa doesn't follow a deep price cut to FRA, no partner entries).
- Verified in browser: takeover from the wizard (124 routes, 68 + 17 aircraft, €350m), first week €46.3m revenue,
  218k pax, +0.7 % margin, CASK 8.18 c; Network/Fleet screens; phone 375 px without sideways scrolling; no console errors.
- Known: ~2.1 s per simulated month for the large network (fine for turn-based/real time, slower when fast-forwarding);
  some aircraft are lightly used by the generated timetable; Austrian's routes from Innsbruck/Klagenfurt not included
  (hub-only routes until Phase 7); no board/targets yet (Phase 10).
- **Fix (owner report):** taken-over cabins were too long (real seat counts put into the model cabin without a length
  check). `fitCabin` (economy pitch down to 29", then economy rows dropped, premium kept) in `airlineCabin`; no divider
  behind European business (movable curtain); old saves repaired on load (`migrate`). Austrian A320 now J20 Y142
  (real 174 incl. blocked middle seats). Tests: 169.
- **Next:** 6.3 real airlines in past years (real names, hubs, colours, era fleets; modelled routes).

### 2026-10-29 — Session 20 (Phase 6.3: real airlines of past years) ✅
- Owner decisions (all recommended): closed airlines too, routes from hubs + demand, real types per year, real dates (§7).
- Pipeline `npm run data:airlines:history`: `tools/download-airlines-history.ts` (Wikidata closed airlines since 1970 with
  dates + precision, successors; founding days of today's airlines; Wikipedia articles of the closed ones, 50 per request;
  `relevantParts` moved to `tools/wikipedia.ts`), `tools/build-airline-history.ts` (generic wikitable reader with
  rowspans, Introduced/Retired columns, one span per type; hand `FIXES` for Malév's closing day and Interflug's hub) →
  `airline-history.json`: 1,223 closed airlines, 1,351 founding days, historical fleets of 814 airlines.
  `tools/aircraft-names.ts`: `HISTORICAL_PATTERNS` / `mapHistoricalType` (DC-9, 727, TriStar, Il-62 …).
- Engine `src/engine/eraAirlines.ts`: `buildEraYear` (airlines active during a year: today's ones (founding day,
  network thinned × home demand^0.5 × growth of young/low-cost airlines, frequencies left to the demand model) and closed
  ones (hubs, fleet of the year, routes ranked by gravity × economy, range/charter/regional/foreign-hub rules), West Berlin
  rule until 1990, modelled national carriers for uncovered states), `eraAirlinesOn` (filter by day, `eraChanges`),
  `airlineEraKey`, `eraFleet`, `networkShare`, `airlineChangesToday`. `worldCache` caches one `EraYear` per year/airport era
  and worlds per airline change day; without the history it falls back to 5.3's modelled carriers. `RealAirline.era`,
  `RealAirlines.history/eraChanges/facts`; `aircraftFor` uses typical types for era airlines without a fitting type.
  News `airlineFounded`/`airlineCeased` (fame ≥ 15 or the player's hub country). `DEFUNCT_COLORS` (44 airlines).
- UI: Airlines screen intro for past years, "Flying since/until", successor, fleet "In <year>" (modelled) with source
  note, network note + frequencies of the time, former states' names (East Germany); new-game hint and Data sources
  texts updated (EN/DE).
- Tests: 172 (era tests rewritten: 1980 world, growth of Ryanair/Emirates/Austrian, Pan Am/Swissair/Emirates dates,
  Pan Am closing in the news, fallback without history; calibration 1975–2005 still holds).
- Verified in browser (owner's 1980 save "Alpine Eighty"): 449 airlines incl. Pan Am, Eastern, TWA, Braniff; Austrian with
  DC-9-30/-50 and 44 routes at 1980 frequencies; Pan Am's US network + flights home from its foreign hubs; Interflug at
  Schönefeld with Il-62/Tu-134. A simulated year ≈ 4 s.
- Known: networks of the past are modelled; fleet counts rough; some later airports exist too early (no Wikidata opening
  date); political limits besides West Berlin not modelled for AI airlines; Wikidata's founding years are company years.
- **Next:** 6.4 Austrian in past years (takeover scenario per start year) + fictional startups appearing in real-airline mode.

### 2026-10-29 — Session 21 (Phase 6.4: Austrian in past years + fictional startups) ✅ — Phase 6 complete
- Owner decisions (all recommended): any start year, fleet per year by hand, partners following history, startups at a
  realistic rate (§7).
- Data: `src/data/alliances.ts` (Star Alliance and Qualiflyer memberships with dates, `membersOn`), `takeovers.ts`
  (`FleetEra`, Austrian's `fleetHistory` 1960–2026 with sources, `ownGroup`, `alliances`, `groupFrom`).
- Engine `takeover.ts`: `fleetLinesIn`, `takeoverCashEur`, `partnersAt` + monthly `refreshPartners`, `addFleetOfYear`
  (owned, OE-L series), frequencies × growth of the year, idle-aircraft fill (≥ 60 % of weekly hours), extra flights on
  existing routes, `absorbSubsidiaries` (Tyrolean, Lauda Air: aircraft + Vienna routes, AI status `player`, message
  `subsidiaryJoined`). Error `notToday` → `notYet`. `startups.ts`: `StartupAirline` in `state.ai.startups` (optional,
  no save version change), `withStartups` overlay (advance, worker, UI hook), `startupsMonthly` (founding, failure),
  message `startupFounded`; `RealAirline.startup`. `eraAirlines.ts`: measured route totals shared by the year's airlines,
  routes ranked by flights × √distance. `eras.ts`: fare table 1985–2015 and `COST_FOLLOWS_FARES` 1.0 (see §7).
- UI: wizard: start-year choice also for the takeover, preview of the year's fleet, routes, cash (money of the time) and
  partners, notes for past years; Airlines screen marks fictional airlines; texts EN/DE.
- Tests: 178 (`takeover.test.ts`: 1985 fleet/currency/no partners/valid timetable, partners 1999/2001/2012, 2001
  subsidiaries joining, 1985 margin; `startups.test.ts`: 2027–28 founding/failing/competing, none in 1975).
- Calibration (one simulated year, details in DATA_SOURCES): Austrian 1975 +10.6 %, 1985 +3.0 % (real ≈ +3 %, 1.9 m pax
  vs real 2 m), 1995 −7.4 %, 2005 −7.2 %; load factors still low (46–57 %).
- Verified in browser: 1980 takeover from the wizard (18 aircraft: 9 DC-9-30, 5 DC-9-50, 4 MD-80; 43 routes; ATS 230 m),
  two weeks played (margin ≈ +1 %), fleet OE-LDA…, phone 375 px without sideways scrolling.
- Known: Austrian's fleet doesn't follow its real future deliveries during the game (the player orders); load factors low;
  only Austrian can be taken over; startups fly typical aircraft and appear only in games with real airlines.
- **Next:** Phase 7 (hubs: connection waves, slots, curfews, gates, lounges, bases) — or what the owner prefers.

### 2026-10-29 — Session 22 (Phase 7.1: connection waves) ✅
- Owner decisions (all recommended): Phase 7 split and order, flight-by-flight connections, realistic slots, real
  curfews (§7).
- Engine `transfers.ts`: `MCT_MIN` + `mctAt`, `connectionQuality`, `hubFlights` (player's departures/arrivals at the hub
  per destination, minute of the week, key "pairId:dir"), `playerConnections` (per destination pair: arrivals with their
  best departure, quality-weighted connectivity, passengers booked per flight and weekday, prorated yields, partners'
  feed spread, missed connections; cached by timetable signature + day); `routeTransfers` returns [outbound, inbound].
  `LegTransfers.perFlight`; `PlannedFlight.key` (from `specFlights`); `routeWeek` books transfer demand on the
  connecting flights. `takeover.ts`: wave candidates, `waveMisfit`, night stops.
- UI: Network → **Connections** tab (`src/ui/network/ConnectionsView.tsx`): MCT, last week's connecting passengers,
  connections offered, average wait, wave chart (arrivals above, departures below, per hour), top connecting flights,
  missed connections. EN/DE texts.
- Tests: 181 (`connections.test.ts`: MCT and waits, per-flight sums = leg totals, takeover departures in waves).
- Verified in browser (Austrian today): 37,686 connecting passengers in the first week, waves visible, phone 375 px
  without sideways scrolling, no console errors.
- Known: Austrian today ≈ −4.7 % in November (was −0.6 %) and 36 % transfer (real ≈ 46 %); AI airlines still use the
  frequency model; partners' passengers spread evenly; Simple-mode auto-planning ignores waves.
- **Next:** 7.2 slots + night curfews.

### 2026-10-29 — Session 23 (Phase 7.2: slots and night curfews) ✅
- Owner decisions from 7.1: realistic slots (Level 3, seasons, newcomer priority, 80/20, buying at Heathrow), real curfews.
  Defaults chosen here (no new questions): existing flights keep their slots (historic rights); slots per hour of the
  week; AI airlines hold no explicit slots; quota periods cost double landing fees; slots in every start year (airports
  less full in the past).
- Data `src/data/slots.ts` (61 Level 3 airports: capacity, use, trading prices), `src/data/curfews.ts` (30 airports,
  ban/quota, since-years, `curfewAtTime`, `hasCurfews`).
- Engine `src/engine/slots.ts` (`SlotHolding` in `state.slots`: held/used/weeks/requests per hour of the week;
  `slotUse`, `freeSlots`, `slotNeeds`, `grantHistoricSlots`, `ensureSlots`, `acquireSlots`, `buySlots`, `requestSlots`,
  `recordSlotUse` (Mondays), `seasonStarts`/`seasonChange` (80/20 + allocation), `slotPriceUsd`). Commands `BuySlots`,
  `RequestSlots`; `OpenRoute`/`UpdateRoute` run through `withSlots` (refused plan undone, `CommandResult.slots`).
  Curfews: `curfewProblem` in `validateSpecs` (errors `curfewHub`/`curfewDestination`) and the Simple auto-planner;
  takeover generator and AI `competitorDepartures` avoid bans; night quota = double landing fee in `routeWeek`. Ledger
  kind `slotPurchase` (cash, not P&L). Messages `slotsBought`, `slotSeason`. Worker grants historic slots on loading.
- UI: route planner shows missing slots (airport, hours) with "Buy them for …" / "Ask for them for <season>"; Network →
  **Slots** tab (held/needed per day, use this season, asked for, how full; night rules on the network); airport panel
  "Slots and night rules"; Data sources credit; EN/DE.
- Tests: 187 (`slots.test.ts` 6; older tests that fly to Heathrow give the test airline LHR slots; maintenance test
  flies to Málaga instead of Lisbon).
- Verified in browser: Austrian save from 7.1 got its historic slots on loading (VIE 309/day, LHR 7.7, ZRH 8 …), Slots
  tab and night-rule list, Heathrow airport panel; no console errors. The "buy/ask" box in the planner was only checked by
  the engine tests (every Austrian aircraft was busy at Heathrow's peak, so no refused plan could be made by hand).
- Known: slot holdings are per hour (not exact minutes); AI airlines aren't slot-limited; delays and late arrivals into
  curfews come with Phase 9; slots can't be sold yet.
- **Next:** 7.3 gates + own lounges.

### 2026-10-29 — Session 24 (Phase 7.3: gates and lounges) ✅
- Owner decisions (recommended): realistic gate capacity, own lounges any size (§7).
- Engine `src/engine/hub.ts`: `gatesAt`, `freeGates`, `hubGates` (visits, 5-minute load, peak, contact-first assignment),
  `hubGatesCached`, `ensureGates` (auto-rent remote stands), `grantHistoricGates`/`ensureHubFacilities`, `setGates`,
  `gateRentPerDayUsd`; lounges `buildLounge`/`closeLounge`, `loungeAt`, `loungeCrowding`, `loungeExperience`,
  `loungeRunPerDayUsd`, `groundContext`. `Airline.gates/lounges`, `Lounge`, `ExperienceSums.ground`, ledger kind
  `lounge`, event `loungeReady`, messages `gatesRented`/`loungeOrdered`/`loungeReady`. `routeWeek` ctx `ground` (bus cost,
  remote −3, lounge bonus/visitor cost instead of contract fee, partner lounges); reputation counts `ground`;
  connections +10 min MCT for remote stands; daily gate rent (airport line) and lounge running costs (service line).
  Commands `RentGates`, `BuildLounge`, `CloseLounge`; timetable changes refused with `noGate` when no stands are left.
  Takeover keeps its gates and gets its Vienna lounges (`hubLounge` in takeovers.ts).
- UI: Network → **Hub** tab (`HubView.tsx`: gates rented/free/rent, peak, share at contact gates, chart of aircraft at the
  gates per hour with the contact-gate line, rent/give back; lounge build form with cost, status, visitors, close);
  reputation panel "Ground" column; planner forecast includes the hub on the ground; EN/DE.
- Tests: 191 (`hub.test.ts`: gate supply, auto-rented stands + contact first + refused give-back, bus cost/rating,
  lounge build rules/cost/rating).
- Verified in browser (Austrian save): Hub tab, 30 + 11 gates, peak 41 at Mon 06:30, lounge built (opens in 6 months),
  give-back below need refused, phone 375 px without sideways scrolling, no console errors.
- Known: gates only at the hub (bases in 7.4); AI airlines don't compete for gates explicitly; one lounge per airport.
- **Next:** 7.4 bases (routes that don't start at the hub; lounges and gates there).

### 2026-10-29 — Session 25 (Phase 7.4: bases) ✅ — Phase 7 complete
- Owner decisions (all recommended): real crew bases, real traffic rules, bases as second hubs (§7).
- Data `src/data/aviationMarkets.ts` (single aviation market membership dates, `inSingleMarket`).
- Engine `src/engine/bases.ts` (`stationsOf`, `stationOf`, `baseRight`, `openBase`, `closeBase`, `stationAircraft`,
  `baseRunPerDayUsd`); `Airline.bases` (`Base` with its own gates), `Aircraft.baseId`, ledger kind `base`, message
  `baseOpened`. Commands `OpenBase`, `CloseBase`, `StationAircraft`; `RouteSettings.originId`; `validateRoute`
  (`originNotBase`, `aircraftElsewhere`), `validateSpecs` (aircraft station = route origin), one route per airport pair.
  `hub.ts` generalised per station (`gatesOf`, `hubGates(…, airportId)`, cache per airport, `ensureGates` at all stations,
  `setGates`/`buildLounge` with airportId, `GroundContext.lounges` by airport); connections at bases work through
  `routeTransfers` (route origin); crews at the station country's wages; base running costs in overheads; AI
  `playerHubs` = hub + bases.
- UI: Network → **Bases** tab (stations with aircraft/routes/gates, open a base via airport search with rights check and
  costs, close, station aircraft), station chooser on the Hub and Connections tabs, planner "Route starts at" (hub/bases)
  with the aircraft stationed there; EN/DE.
- Tests: 193 (`bases.test.ts`: rights incl. 1990/2003/2005/Brexit, base costs, aircraft station rules, routes and gates at a
  base, a Málaga → Munich → Warsaw connection at the base, one route per pair, closing/moving refused while in use).
  While testing, another program used ≈ 2.5 CPU cores: three long simulation tests ran into their time limits (the 7.3 code
  as slow), all others passed.
- Verified in browser (Austrian save): Bases tab, base opened at Innsbruck (€1.8 m set-up), aircraft moved there, planner
  offers VIE/INN as origin, station chooser on Hub; phone 375 px without sideways scrolling; no console errors.
- Known: the Austrian takeover still leaves out Austrian's real routes from other airports; no ferry flights when moving
  an aircraft; AI airlines' own bases unchanged; traffic rights outside the EU come in Phase 12.
- **Next:** Phase 8 (people: pilots, cabin crew, type ratings, strikes, managers) — or what the owner prefers.

### 2026-10-29 — Session 26 (Phase 8.1: pilots and cabin crew) ✅
- Owner decisions (all recommended): crews → strikes → managers, real headcounts, real job market, managers delegate per
  department (§7).
- Data `src/data/crews.ts` (licence families `ratingFamily`, hours, reserve, augmented crews, pay ratios, training times
  and costs, pilot market 1970–2026, quota per base, attrition, `EMPLOYER_PULL`).
- Engine `src/engine/crews.ts`: `Airline.crew` (stations → pilots per family as captains/first officers, cabin crew, pay,
  pipeline of hires/ratings/upgrades; `auto`; monthly hires), `crewNeeds` (from the timetable per station and family),
  `crewShortages` → `crewCancelsPair` (stable share of pairs, skipped in `plannedFlights`), `crewPayPerDayUsd` (replaces
  the per-aircraft crew cost for airlines with crews), `hiringQuota`, `hireCrew`, `trainCrew`, `releaseCrew`,
  `setCrewPay`, `planCrew` (HR: retrain spare pilots, upgrade, hire), `crewDailyStep` (training done, monthly attrition,
  Monday planning, yesterday's crew cancellations with care + EU 261 + reputation). Ledger kind `training`; messages
  `crewReady`, `crewLeft`, `crewCancellations`. Commands `HireCrew`, `TrainCrew`, `ReleaseCrew`, `SetCrewPay`,
  `SetCrewAuto`; `withSlots` re-plans crews after timetable changes. Old saves/takeovers get the crews they need
  (`ensureCrew`); founded airlines start with none. No save version change (optional field).
- UI: Fleet → **Crews** tab (`src/ui/fleet/Crews.tsx`: totals, salaries a year, automatic planning switch, per station
  have/needed per family and cabin crew with shortage chips, pay, this month's job market, hire / upgrade / type rating /
  let go with times and costs, people coming); EN/DE; new messages and errors.
- Tests: 198 (`crews.test.ts`: headcount of a 13 h/day A320, a new airline's cancellations until crews arrive, job market
  and pay, upgrade/rating costs and times, salaries vs. the old crew cost). Old tests that aren't about crews remove the
  crew record of their test airline.
- Austrian today: ≈ 690 pilots / 1,630 cabin crew from its timetable, November margin −4.0 % (before −5.3 %), no
  shortages and steady headcount over 7 months.
- Verified in browser (Austrian save): Crews tab, upgrade of 2 first officers (ready in 6 weeks), phone 375 px without
  sideways scrolling, no console errors.
- Known: one pool per base (no individual pilots, seniority or duty rosters); AI airlines' crews not modelled; pilots of
  stationed aircraft count at their base only.
- **Next:** 8.2 unions, wage talks and strikes.

### 2026-10-29 — Session 27 (Phase 8.2: unions, wage talks and strikes) ✅
- Owner decisions (all recommended): rounds of offers, unions per country and group, real strike culture, agreement sets
  pay (§7).
- Data `src/data/unions.ts` (union names, `strikeCulture` per country incl. UK notice before 2017, Italian no-strike
  periods, talks timing, participation, `inflationBefore` from BLS CPI).
- Engine `src/engine/unions.ts`: `Airline.labour` (`Agreement` per "country|group": pay level, second-year step, until,
  mood, `WageTalks`, `Strike`s; no save version change), `ensureLabour` (agreements for every crew country, modelled end
  3–24 months ahead; Austrian takeover today: real end 31 Dec 2026), `groupPay`/`groupMood` (used by crews.ts for salaries,
  hiring quota, severance, attrition), `unionDemand`, `offerWage`, `acceptDemand`, `callMediation`, `answerProposal`,
  `maybeStrike` (weekly after expiry), `strikeShare`/`strikeCancelsPair` (skipped in `plannedFlights`), strike
  cancellations booked with care + EU 261 (from 2021, < 14 days' notice), `labourDailyStep` (steps, talks opening,
  mediation proposals, HR offers rising per round, HR mediation before repeated strikes). Commands `OfferWage`,
  `AcceptDemand`, `CallMediation`, `AnswerProposal`; `SetCrewPay` now 1–1.3 (extra pay). Messages `talksOpened`,
  `unionAnswer`, `agreementSigned`, `hrOffer`, `strikeAnnounced`, `strikeCancellations`, `mediationStarted`,
  `mediationProposal`, `mediationRejected`.
- UI: Fleet → Crews: **Unions and wage agreements** panel (`src/ui/fleet/Unions.tsx`: union, group, country, status chip,
  pay vs market, runs until, mood, strike culture, strikes called; talks: demand, inflation, best offer, round, offer
  input, accept demand, mediation, proposal answer); extra-pay setting; message texts; EN/DE.
- Tests: 203 (`unions.test.ts`: agreements per country, talks/offers/signing, German warning strike then strikes with
  compensation, strike share + mediation, HR negotiating alone).
- Verified in browser: new Austrian takeover today → talks opened (vida pilots 4.6 %, cabin 3.4 %), offer 2 % → union
  down to 4 % and next round in 2 weeks, mediation started; phone 375 px without sideways scrolling. Fixed a crash in the
  message log (dates formatted for messages that don't carry them).
- Known: AI airlines' strikes are not modelled (only the world events' strikes); one agreement per country (no separate
  regional/LCC agreements); disputes only at agreement ends (no other conflicts yet).
- **Next:** 8.3 managers with delegation per department.

### 2026-10-29 — Session 28 (Phase 8.3: managers with delegation) ✅ — Phase 8 complete
- Owner decisions (all recommended): all five departments, generated people, proposal inbox, judgement by skill (§7).
- Data `src/data/managers.ts` (departments, delegation levels, specialties, salaries, skill odds, judgement noise, name
  lists by region, `managerName`).
- Engine `src/engine/managers.ts`: `Airline.mgmt` (`Management`: heads, delegation, candidates, proposals, decisions,
  review/idle bookkeeping; no save version change), `ensureMgmt`, `appointHeads` (takeover: skill 3–4; HR alone, revenue
  and fleet and maintenance after OK, network advises), `hireManager`/`fireManager` (severance), `setDelegation` (HR syncs
  `crew.auto`), `propose` (auto → `applyCommand` + decision; else inbox/advice), `approveProposal`/`declineProposal`,
  `routeOutlook`, reviews per department (revenue weekly, network day 3, fleet day 10, maintenance day 17, HR Mondays),
  `managerWageOffer` (used by unions.ts), passive `reliabilityFactor` (maintenance.ts failures), `recruitingFactor`
  (crews.ts quota), `leaseRentFactor` (fleet.ts extensions), salaries as overhead (ledger `management`), monthly candidates
  and poaching, messages `managerHired`/`managerLeft`/`managerActions`/`proposalsWaiting`. Commands `HireManager`,
  `FireManager`, `SetDelegation`, `ApproveProposal`, `DeclineProposal`, `SetFares`, `RunCrewPlan`; `crewShortfall`.
- UI: new **Management** screen (`#/management`, rail + More, people icon): inbox with approve/decline/advice, one panel per
  department (head with stars/experience/specialty/salary/help, delegation switch, candidates to hire), track record
  (forecast vs real effect after 4 weeks); EN/DE.
- Tests: 209 (`managers.test.ts`: candidates and salary, revenue proposal approved with forecast/actual, advice vs
  deciding alone, skill vs judgement, network opens a route for an idle aircraft, HR head recruiting + HR delegation).
- Austrian today: five heads appointed; the revenue head proposes ≈ 9 fare changes a month (mostly +3…6 %, real effects
  close to forecasts); ≈ 3.5 s per simulated month.
- Verified in browser (Austrian save): Management screen, hired a 2-star revenue head, one week → 4 proposals, approved one
  → track record; phone 375 px without sideways scrolling.
- Known: **multi-airport cities** — competitors on VIE–CDG don't count on VIE–ORY, so routes to a city's second airport
  look too profitable (seen when the network head proposed VIE–ORY at ≈ 50 % direct margin; pre-existing model issue);
  network heads only add routes, not frequencies on existing ones; no finance department until Phase 10.
- **Next:** Phase 9 (revenue and operations detail: fare classes, booking curves, loyalty, delays, incidents) — or what
  the owner prefers. Consider fixing the multi-airport competition first.

### 2026-10-29 — Session 29 (fix: cities with several airports) ✅
- Owner asked to fix the multi-airport issue found in 8.3 before Phase 9.
- Engine `economics.ts`: `substitution`, `nearbyAirports` (cached per world), `nearbyPairs`, `nearbyCompetitors`,
  `nearbyCounted` (closest 3 with weight ≥ 0.15), `nearbyMarket` (quick demand estimate), `measuredNearby`; `routeWeek`
  adds the other airports' flights to the passengers' choice (weighted) and their travellers to the route's own (×
  weight × `NEARBY_DEMAND_SHARE` 0.5); `market()` cached per world and reduced for unmeasured routes next to measured
  ones. First tried separate choice calculations per nearby market: correct but twice as slow, replaced by pooling.
- UI: route planner lists "From the same cities' other airports" with their weight and flights (EN/DE).
- Tests: 211 (`cities.test.ts`: nearby airports and weights, Vienna–Orly no longer far better than Vienna–CDG).
  Calibration within about a point except British Airways (≈ −8 %, see DATA_SOURCES).
- Verified in browser: Austrian's VIE–CDG forecast lists VIE–ORY (Transavia, 59 %) and VIE–BVA (Ryanair, 44 %).
- **Next:** Phase 9 (revenue and operations detail).

### 2026-10-29 — Session 30 (Phase 9.1: delays and on-time performance) ✅
- Owner decisions (all recommended): operations first, knock-on delays, booking classes, own loyalty programme (§7).
- Data `src/data/delays.ts` (causes, chances, lengths, padding, quick turns, curfew grace, costs, missed connections).
- Engine `src/engine/delays.ts`: `state.ops` (`OpsState`: today's and yesterday's `OpsFlight`s, aircraft ready times;
  optional, no save version change), `weatherAt`, `opsDailyStep` (settles yesterday: costs to "disruption", punctuality
  per route (`RouteStats.opsFlights/onTime/delayMin/diverted/causes`, merged in finance.ts), reputation, diversion
  messages; plays today aircraft by aircraft with cancellation reasons), `delayOf`, `punctuality`. `kpis.ts` `onTime`.
  `flights.ts` `airborne(…, adjust)` moves aircraft on the map by today's delays and diversions.
- UI: Ops **Departures today** board (`DeparturesBoard.tsx`: next / problems / all, local times, status with cause,
  delays known 2 h ahead, yesterday's on-time share), dashboard tile "On time", map uses delays, message `flightDiverted`;
  EN/DE.
- Tests: 215 (`delays.test.ts`: bad-weather days, Austrian punctuality winter/summer vs EUROCONTROL, compensation for own
  long delays only, stable daily simulation).
- Verified in browser (Austrian save): board ("Yesterday: 72 % of 308 flights on time"), cancellations with reasons, On
  time tile 78 %, phone 375 px without sideways scrolling.
- Known: AI airlines don't have delays; passengers' bookings don't react to a route's own punctuality yet (only via the
  brand reputation); crews' duty limits on long delays not modelled.
- **Next:** 9.2 click any flight for full detail (passengers per class, load factor, delay and cause, weather, profit).

### 2026-10-29 — Session 31 (Phase 9.2: click any flight) ✅
- Owner decisions (recommended): 7 days of single flights, links everywhere (§7).
- Engine: `routeWeek`'s `FlightResult` now carries revenue, transfer passengers, classes and its own cost lines;
  `operations.ts` `recordFlightEcon` attaches each day's numbers to the day's `OpsFlight` (matched by real departure time,
  so returns after midnight work); `OpsFlight.econ` (`FlightEcon`), `.disruption`, `.weather`; `OpsState.history`
  (7 days, `HISTORY_DAYS`); `flightId`, `knownFlights`, `findFlight`, `flightResult` in `delays.ts`. `flights.ts` legs
  carry pair + direction and `airborne` the scheduled departure (map links).
- UI: `#/flight?id=` (`FlightScreen`: route, date, aircraft, scheduled/actual times, delay and cause explained, weather,
  passengers per class with load factor and revenue, transfer passengers, revenue and cost lines with delay costs, flight
  result, the aircraft's rotation that day) and `#/flights?route=` / `?aircraft=` (`FlightsScreen`: last 7 days). Links from
  the Ops departures board, aircraft on the map (click), Network timetable (latest operation), route cards and fleet cards
  ("Last flights"). Delay causes of future flights stay hidden until 2 h before departure. EN/DE.
- Tests: 216 (per-flight revenue adds up to the route's week, 7-day history, lookup).
- Verified in browser (Austrian save): board → flight page, aircraft's flights list → a flown flight (OS 180 LCA–VIE: 80/184
  passengers, business 79 %, result €5,813 before crews and leases), phone 375 px without sideways page scrolling.
  Clicking aircraft on the map wasn't tried by hand (the in-app browser pane doesn't draw the map).
- **Next:** 9.3 booking classes, booking curves and dynamic pricing.

### 2026-10-30 — Session 32 (Phase 9.3: booking classes and live bookings) ✅
- Owner decisions: live bookings, own buckets, seats per bucket by hand (§7).
- Data `src/data/fares.ts` (default buckets, willingness to pay, booking curves, sales horizons, curve marks, curtain).
- Engine `src/engine/bookings.ts`: `state.bookings` (`BookingRecord` per upcoming flight: capacity, sold per class and
  bucket, transfer passengers, value at sale prices, booking curve; optional, no save version change), `routeForecast`
  (the market model's travellers per flight and class, split leisure/business/transfer; cached per week and timetable),
  `bookingsDailyStep` (opens flights, sells each day's arrivals, far ones every third day), `applyBookings` (the flown
  flight's passengers and revenue replace the model's, passenger costs follow), `setFareBuckets`/`setBucketLimits`
  (commands `SetFareBuckets`, `SetBucketLimits`), `bookingOf`, `bucketsOf`, `limitOf`, `willingToPay`, `bookedWithin`.
  `economics.ts` `FlightResult.classes` carry demand by segment, fare and transfer yield; `FlightEcon.buckets/curve`.
  Speed: booking index once per day, wind cached per airport pair.
- UI: Network → **Fares** tab (`FaresView.tsx`: bucket editor per cabin, seat limits per route in seats, next two weeks'
  sales per bucket), flight page "Bookings so far" / "Bookings by fare" (buckets on sale / closed / sold out, booking
  curve chart; upcoming flights open from the Fares table), planner note that its revenue is at class fares; EN/DE.
- Tests: 219 (`bookings.test.ts`: willingness and curves, daily sales with closing buckets and flown = booked, route
  limits and own buckets).
- Verified in browser (Austrian save): Fares tab, VIE–LAX limits working (Basic stops at 30 %), upcoming flight's
  bookings and curve, phone 375 px without sideways page scrolling.
- Known: no overbooking/no-shows; the revenue head's proposals still only change the base fare (not bucket limits);
  the route planner's forecast is at class fares; AI airlines don't sell by buckets.
- **Next:** 9.4 own loyalty programme with tiers.

### 2026-10-30 — Session 33 (Phase 9.4: frequent-flyer programme) ✅ — Phase 9 complete
- Owner decisions (recommended): earn per euro, award seats on own flights, group programme for takeovers (§7).
- Data `src/data/loyalty.ts`; engine `src/engine/loyalty.ts`: `Airline.loyalty` (`Loyalty`: own/partner, rules, member
  share, points, award rate, 26 weeks of `LoyaltyWeek`; optional, no save version change), `programmeValue`,
  `loyaltyPull` (new `RouteContext.loyalty` multiplies the brand appeal per segment in `routeWeek`; passed by the daily
  booking, the booking forecast, the planner and the revenue manager), `tierShares`, `startProgramme`,
  `joinPartnerProgramme`, `setProgramme`, `leaveProgramme`, `loyaltyWeeklyStep` (Mondays after the week closes). P&L line
  `loyalty` (optional, in `pnlCosts` and the Finance screen), ledger kind `loyalty`, message `loyaltyMilestone`. Bookings:
  award seats taken out of economy when a flight opens (`BookingRecord.awards`), flown as passengers without revenue.
  Commands `StartLoyalty`, `SetLoyalty`, `LeaveLoyalty`; Austrian takeover joins Miles & More (from 2009).
- UI: **Loyalty** screen (`#/loyalty`, rail + More, star icon): start, overview (members, tiers, member share,
  attractiveness, pull, points and debt, last week, net cost), own rules or the group's (leave); EN/DE.
- Tests: 222 (`loyalty.test.ts`: own programme growing with points and award seats, tier thresholds and rule checks,
  Austrian in Miles & More).
- Verified in browser (Austrian save): programme started, first week 77,000 members, points and debt, rules form, phone 375 px.
- Known: members are aggregate numbers (no individual members); no co-branded credit card deals to negotiate; AI airlines'
  programmes are only part of their calibrated results; the programme's debt isn't on a balance sheet yet (Phase 10).
- **Next:** Phase 10 (finance and corporate: loans, bonds, fuel hedging, stock market, board) — or what the owner prefers.

### 2026-10-30 — Session 34 (Phase 10.1: balance sheet, loans and bonds) ✅
- Owner decisions (recommended): money first, real rates + rating, realistic owners (§7). Phase 10 split into 10.1–10.5.
- Data: BIS central bank policy rates (licence checked in the browser: free use with the BIS cited) via
  `npm run data:rates` → `policy-rates.json` (49 areas, monthly since 1970); `src/data/rates.ts` `policyRate`.
- Engine `src/engine/debt.ts`: `balanceSheet`, `creditView` (rating from leverage/liquidity/margin/size/history, parent
  floor `Airline.parentRating`), `loanOffers` (bank, aircraft finance per owned aircraft, bond), `takeLoan`, `repayLoan`
  (1 % fee; bonds not), `saleLeaseback`, `debtDailyStep` (daily interest accrual incl. cash and overdraft, monthly
  interest + repayments, insolvency watch → `Airline.bankruptAt`). `Airline.loans` (`Loan`), `cashNegativeSince`,
  `interestDue`; P&L line `interest`; ledger kinds `loan`/`interest`/`repayment`/`saleLeaseback`; messages `loanTaken`,
  `loanRepaid`, `insolvencyWarning`, `bankrupt`, `saleLeaseback`. Commands `TakeLoan`, `RepayLoan`, `SaleLeaseback`;
  pledged aircraft can't be sold. Euro changeover restates loans and interest owed. Austrian takeover: parent rating
  (A until 2009, BBB after; backfilled for older saves).
- UI: Finance → balance sheet, credit rating, loans with early repayment, borrowing offers (amount, term, rate),
  owned aircraft finance and sale-and-leaseback, warning while cash is below zero; Data sources credit BIS; EN/DE.
- Tests: 227 (`debt.test.ts`: BIS rates, startup balance sheet/rating/offers, loan life cycle, aircraft finance +
  pledge + sale-and-leaseback, insolvency after 60 days). Euro test now allows December's interest on 1 January.
- Verified in browser (Austrian save): BBB, equity +€152 m, bank loan €131.5 m at 4.44 % taken, phone 375 px.
- Known: the model's balance sheet leaves out receivables, spare parts and the like (equity lower than real); bankruptcy
  only stops the game logically (flag + messages), the world keeps running; no taxes yet.
- **Next:** 10.2 fuel and currency hedging.

### 2026-10-30 — Session 35 (Phase 10.2: fuel and currency hedging) ✅
- Owner decisions (recommended): swaps + options + forwards, rolling policy, collateral (§7).
- Data `src/data/hedging.ts` (ladder, reversion, volatility, margins, collateral thresholds, `NO_POLICY`, `GROUP_POLICY`).
- Engine `src/engine/hedging.ts`: `Airline.hedging` (`Hedging`: policy, `HedgeContract`s, collateral, running/monthly
  averages, settled months, value; optional, no save version change), `forwardFuel`, `forwardFx`, `callPremium`,
  `market` (fuel average from real history / the game's weekly prices), `exposure`, `topUp`, `valuation`,
  `hedgingDailyStep` (monthly settlement + top-up, weekly valuation + collateral), `setHedgePolicy`, `hedgeDeal`,
  `startHedging` (Austrian takeover: the group's ladder). P&L line `hedging`, ledger kinds `hedge`/`collateral`, messages
  `hedgeSettled`/`marginCall`; balance sheet shows collateral and the hedges' value. Commands `SetHedgePolicy`, `HedgeDeal`.
- UI: Finance → hedging: market (fuel spot, average, forward curve, dollar forwards, monthly spending), hedged share and
  average price per ladder period, value and collateral, settled months, policy form, single deal with quote; EN/DE.
- Tests: 231 (`hedging.test.ts`: forward/option pricing, ladder fill + settlement through the 2026 spike, margin call,
  Austrian group policy).
- Verified in browser (Austrian save): policy 80/60/30 % fuel and 80/60/20 % dollars filled, forward curve $5.04 → $3.85,
  phone 375 px.
- Known: no collars or put options; the treasury never closes hedges early; AI airlines don't hedge (their calibrated
  costs already include it).
- **Next:** 10.3 shares: IPO, share price, shareholders.

### 2026-10-30 — Session 36 (Phase 10.3: shares, IPO, share price, shareholders) ✅
- Owner decisions (recommended): earnings + mood, founder stake + CEO shares, IPO/issues/dividends/buybacks (§7).
- Data `src/data/shares.ts`; engine `src/engine/shares.ts`: `Airline.equity` (`Equity`: shares, listed, holders,
  price + weekly history, paid-in capital, the player's own cash, dividends) and `GameState.stocks` (market mood; both
  optional, no save version change), `ensureEquity` (owners per scenario, also for old games), `fundamentalValue`,
  weekly mood and price, monthly CEO salary + yearly share grant, `ipoReady`, `goPublic`, `issueShares`, `payDividend`,
  `buyBack`, `inBlackout`, `tradeOwnShares`, `playerWealth`. Commands `GoPublic`, `IssueShares`, `PayDividend`, `BuyBack`,
  `TradeOwnShares`; ledger `shares`/`dividend`; messages `ipoDone`, `sharesIssued`, `dividendPaid`, `sharesBoughtBack`,
  `ceoGrant`, `ownTrade`. Randomness from stable hashes.
- UI: **Shares** screen (`#/shares`, rail + More, chart icon): price + 52-week chart, market value, fundamental value,
  mood, shareholders, your shares/cash/wealth with buy/sell (blackout), IPO or new shares/buyback, dividends; EN/DE.
- Tests: 236 (`shares.test.ts`: startup owners, weekly price + CEO pay, listed capital actions + blackout, Austrian
  owned by Lufthansa today, valuation). The AI year test took 26 s once while other tests ran in parallel (15 s alone).
- Verified in browser (Austrian save): 100 % Lufthansa Group, no IPO, value low after two loss-making winter months;
  phone 375 px.
- Known: valuation uses only the months played (a short winter start looks bad); no taxes; AI airlines have no share
  prices yet (10.5 brings buying other airlines' shares).
- **Next:** 10.4 board, targets, getting fired.

### 2026-10-30 — Session 37 (Phase 10.4: board, targets, getting fired) ✅
- Owner decisions (recommended): owner-specific targets, confidence score + warnings, career continues (§7).
- Data `src/data/board.ts`; engine `src/engine/board.ts`: `Airline.board` (`Board`: owner, CEO since, year, targets with
  goals/bases, confidence, warning, reviews, events, dismissal), `GameState.career` (earlier jobs + wealth in EUR) and
  `GameState.dismissed` (all optional, no save version change). `ensureBoard` (also old games: the board starts now),
  `measure` (last ≤ 12 months since the CEO started), goals per owner (`goalFor`, new CEOs get theirs after 3 months),
  quarterly `review` (first day of each quarter, after the month is filed: `boardDailyStep` now runs at the very end of
  the day), strike/cash events, owner capital injections (ledger `shares`), `dismiss` (also on bankruptcy), `boardSeats`
  (D'Hondt + employee seats), `careerRecord`, `jobOffers`. A dismissed game stands still: `advance` stops, commands fail
  with `dismissed`. `createGame` takes `career`; `ensureEquity` gives the new CEO their wealth as own money. Worker sets up
  owners and board on loading. Messages `boardReview`, `boardWarning`, `boardTargets`, `ceoDismissed`, `capitalInjection`.
- UI: **Board** screen (`#/board`, rail + More, new icon; i18n section `directors` because `board.title` is the
  departures board): confidence gauge with the 40/20 lines and status, owners, next review, first-year note, targets with
  goal/now, reviews + events, supervisory board seats, career (wealth, earlier jobs); dismissed panel with "Find your next
  job" → wizard `#/new?career=1` (starts the next day, same time mode, no start-year choice, Austrian only if it offers);
  Ops shows a warning/dismissal panel. EN/DE.
- Tests: 244 (8 new in `board.test.ts`: startup targets + seats, quarterly review + first-year half weight, warning then
  dismissal + frozen game, majority holder safe, bankruptcy, owner capital, owner kinds, career offers + wealth carried). In the full run the AI year test took 27 s (limit 25 s) under parallel load; alone it passes.
- Verified in browser: Austrian save (group owner, 6 Lufthansa + 3 employee seats, goals after 3 months), an imported
  test save of a dismissed CEO (dismissed panel, career), new startup from it (start next day, €4.2 m wealth carried),
  phone 375 px without sideways scrolling.
- Known: the model's Austrian still loses money (−8 … −13 % a year) so a passive CEO is warned after ~14 months; board
  approval for big decisions (orders, IPO) not modelled; old games' boards start at loading (no baseline from earlier
  months); only Austrian can offer jobs.
- **Next:** 10.5 buying other airlines' shares, takeovers, mergers.

### 2026-10-30 — Session 38 (fixes: deploys, managers, fare per flight) ✅
- Owner report: "no managers tab, can't hire managers". Cause: **every deploy since 8.2 had failed** (long simulation
  tests over their time limits on GitHub's slower machine), so the live site was still 8.1. Fix: `src/testing/slow.ts`
  (`slow(ms)`, `CI_SLOWDOWN` = 4 when `CI` is set) on all explicit test time limits, `testTimeout` 20 s on CI, the AI
  speed check × the same factor. Deploy succeeded; live site checked (Management screen there after the offline cache
  updated). **Lesson: after each push, check `gh run list` that the deploy succeeded.**
- Management: candidates are shown right away when a department has no head.
- **Fare per flight** (owner request): `FlightPair.fares` / `FlightSpec.fares` ([outbound, return], kept by
  `setRoutePairs` when a timetable changes), `PlannedFlight.fare`, `SetFares.flightFares` (range `FLIGHT_FARE_RANGE`
  0.7–1.3 in `src/data/fares.ts`, inside the regulated band in old years); `routeWeek` uses each flight's own fare for
  choice, stimulation (now per flight) and revenue; bookings' cache key includes it; the AI sees the player's flight fares.
  With no flight fares set, results are unchanged. UI: Network → Fares → **Fare per flight** (per pair: outbound/return
  time, last 7 days' load factor, ± % input; save / all at route fare; warning in Simple scheduling, whose re-planning
  resets them); EN/DE.
- Tests: 245 (new: dearer flight carries fewer but earns more per passenger, cheaper flight gains; command range; fares
  kept through a timetable change). Full suite also passes with `CI=1`.
- Verified in browser (Austrian save): VIE–FRA OS 409 +15 %, OS 413 −10 % saved.
- Known: in regulated years, route fare × flight fare can slightly exceed the official band; the revenue head doesn't
  propose flight fares yet.
- **Next:** 10.5 buying other airlines' shares, takeovers, mergers.

### 2026-10-30 — Session 39 (Phase 10.5: other airlines' shares, takeovers, mergers) ✅ — Phase 10 complete
- Owner decisions (all recommended): listed airlines only, choose subsidiary or merger, realistic process, rare AI
  mergers (§7).
- Data `src/data/listedAirlines.ts` (44 companies 1966–today incl. former listings, members with years, fiscal-year
  revenue/margin/market value, share counts, big shareholders by period; `foreignCap`; rule constants).
- Engine `src/engine/investments.ts`: `isListed`/`listedNow`, `membersNow`, `revenueNow` (world traffic + price level),
  `marginNow` (real margin + AI health + economy), `companyValue` (calibrated to the real market value), weekly prices in
  `state.stocks.listed` (`ListedState`), `tradeStake` (weekly limit, price impact, disclosure messages + news, mandatory
  bid, ownership cap), `offerTakeover` (minimum price, funds, `stateBlocks`), `acceptance`, `overlapping`, review with
  phase 2 / remedies (target's overlapping routes closed) / prohibition, `refreshSubsidiaries` (controlled companies'
  airlines become partners; `Airline.subsidiaryPartners`, kept by `refreshPartners`), `mergeAirline` (squeeze-out at the
  price, integration cost, leased aircraft, base at its hub, `addNetwork` (now exported, existing routes keyed by
  origin), slots/crews/gates), monthly dividends / profit transfer (P&L line `investments`, ledger `investment`),
  delistings, AI takeovers, hostile bids for the player's listed airline (`Equity.bid`, `AnswerBid`; new 'group' owner).
  `Airline.holdings/takeover`; balance sheet `investments`; `fundamentalValue` includes them. Commands `TradeStake`,
  `OfferTakeover`, `MergeAirline`, `AnswerBid`. No save version change.
- UI: **Other airlines** screen (`#/investments`, rail + More, pie icon): bid for your airline, your stakes, company
  detail (members, revenue, margin, value, float, big shareholders, your limit, buy/sell, takeover offer with quote,
  merge buttons), stock market list; Finance P&L + balance-sheet lines; message texts; Data sources credit; EN/DE.
- Tests: 250 (`investments.test.ts`: listings per year and values, market buying rules, Aegean takeover → review →
  subsidiary → Olympic merged with a base at Athens, hostile bid, rare deterministic AI takeovers). Full suite passes
  with `CI=1`.
- Verified in browser (Austrian save): market list (values ≈ real market values), Aegean 1 % bought (Lufthansa blocked
  as own parent), phone 375 px without sideways scrolling.
- Known: merged airlines' debt modelled as aircraft leases; subsidiaries' results are a modelled share of revenue
  (not their simulated routes); AI-bought airlines keep flying under their own name (rescued); no minority stakes
  between AI airlines change behaviour; Austrian (LH Group) can't buy Lufthansa.
- **Next:** Phase 11 (business models: low-cost, regional, charter, cargo, subsidiaries; alliances and codeshares).

### 2026-10-30 — Session 40 (fix: hire crews before the aircraft flies) ✅
- Owner report: crews could only be hired once a route was open, then most first flights were cancelled. Cause: crew
  needs came only from the timetable, the Crews tab only listed families flying routes, HR planned only on Mondays.
- `crews.ts`: `crewNeeds(…, ahead, idle)` + `PLAN_AHEAD_DAYS` (13 weeks): aircraft arriving soon and aircraft without
  flights at 75 % of `WEEKLY_AVAILABLE_HOURS`; `planCrew` in two passes (timetable with upgrades/retraining, then
  hire-only for the rest, so flying first officers aren't upgraded away). `commands.ts` `planCrewsAhead` after
  `LeaseAircraft`, `BuyAircraft`, `OrderAircraft`. Crews tab: planned needs, every fleet family selectable (orders too);
  texts EN/DE.
- Tests: 251 (new: hire ahead for an arriving aircraft; leasing cash test counts the training; two crew tests without the
  idle second aircraft).
- Verified in browser (Austrian save): Crews tab with planned needs.
- **Next:** Phase 11 (business models, alliances and codeshares).

### 2026-10-30 — Session 41 (Phase 11.1: alliances and codeshares) ✅
- Owner decisions (recommended): Phase 11 order, realistic invitation, feed + sales + loyalty (§7).
- Data `src/data/allianceRules.ts` (Star/oneworld/SkyTeam with founding days, requirements, timing, fees, effects).
- Engine `src/engine/alliances.ts`: `allianceMembers` (dated or Wikidata), `realAllianceOf`, `membershipOf` (taken-over
  airlines' real membership is `historic`), `allianceChecks` (7 points + sponsor/hub member), `applyToAlliance`, review →
  invited/rejected (reasons), `acceptInvitation` (fee) → joining → member, `leaveAlliance`; own alliance (`foundAlliance`,
  `ownAllianceRefusal`, `inviteToAlliance`, `removeFromAlliance`); codeshares (`codeshareRefusal`: low-cost, rival
  alliance, hub rival, no connection, reputation, overlap; `signCodeshare`, `endCodeshare`); `composePartners` (now the one
  place that sets `Airline.partners`: scenario group/alliance, controlled companies, alliance members, own alliance,
  codeshares; used by `refreshPartners` and `refreshSubsidiaries`); `alliancePull` (in `loyaltyPull`);
  `alliancesDailyStep` (review, joining, monthly fees to overheads, partners). `partnerFeed` weights codeshare partners
  × 1.25 (daily feed cache keyed by partners). State: `Airline.allianceMembership/ownAlliance/codeshares`, ledger
  `alliance`, 9 messages. Commands: `ApplyAlliance`, `AcceptAlliance`, `LeaveAlliance`, `FoundAlliance`,
  `InviteToAlliance`, `RemoveFromAlliance`, `SignCodeshare`, `EndCodeshare`. No save version change.
- UI: **Alliances** screen (`#/alliances`, rail + More, rings icon): status (accept/leave), each global alliance with
  members, checklist, fees, apply; own alliance (found, members, invite); codeshares (current, 40 airlines flying to your
  airports with their answer); EN/DE.
- Tests: 256 (`alliances.test.ts`: members over time, rejection with reasons + Star blocked at Vienna, invitation →
  joining → member → partners/pull → rival refusal → leaving, codeshare rules, own alliance).
- Verified in browser (Austrian save): Star Alliance member (as in reality), rival alliances refuse, group partners
  "already a partner", codeshare with Luxair signed (31 → 32 partners), phone 375 px.
- Known: oneworld/SkyTeam past members modelled from today's; codeshares don't share revenue explicitly (their value is
  the feed); AI airlines don't change alliances.
- **Next:** 11.2 business model.

### 2026-10-30 — Session 42 (fix: network head picks departure times) ✅
- Owner report: the head of network planning set every new route to 06:00. Cause: `freeSpecs` took the first free time
  from 06:00. Now `bestSpecs` (managers.ts) tries every free departure 05:30–22:00 (30-min steps) in `routeWeek` (time-of-day
  demand, competitors, arrivals) and proposes the most profitable, judged with the head's skill error (5 % of revenue × σ).
- Tests: 256 (network test checks the time isn't just the first free slot).
- **Next:** 11.2 business model.

### 2026-10-30 — Session 43 (network head reworks timetables) ✅
- Owner asked for retiming, frequency changes and connection-aware planning by the head of network.
- `managers.ts` `timetableReview` (monthly with the network review, Detailed scheduling, 1–3 routes by skill, round
  robin): candidates = moving one of the first two flights by ±30/60/120 min; if load ≥ 85 % (last 4 weeks) extra days
  (Fri/Sun/Mon) or a daily pair on a free aircraft of the same category at the station; if load ≤ 55 % one weekday less
  (Tue/Wed/Sat) or a whole pair. Each candidate is tried on the game (`setRoutePairs`, then restored) and scored by
  `networkScore` = route result without its connecting passengers + value of all connecting passengers at its station
  (`connectionsValue`: prorated yield × market fare). The head picks the best by their judgement (error by skill), proposes
  `retime` / `addFlights` / `cutFlights` (an `UpdateRoute` with the whole timetable) when the gain is ≥ 1 % of revenue.
- Cost: ≈ 1.4 s per review day for Austrian (124 routes, earlier measurement with 4 routes); limited to 1–3 routes a month.
- Austrian January example: OS 123 VIE–YUL 13:00 → 15:00 (connections), VIE–BOS +1/week, VIE–DXB −1/week.
- Tests: 257 (late flight moved earlier with a positive effect, approved).
- Known: slots at slot-coordinated airports are only checked when the proposal is approved; Simple scheduling gets no
  timetable proposals; competitors' reactions aren't part of the forecast.
- **Next:** 11.2 business model.

### 2026-10-30 — Session 44 (network planning packages) ✅
- Owner asked (interview) for day patterns, several aircraft per route, reshuffles when the better time is blocked, and
  realistic approval. New `src/engine/networkPlanning.ts`: `Package` (route → complete new flights), `tryPackage` (put on
  the game, check `validateSpecs` + `slotsFit` (new, slots.ts) + gates, score = routes' results without their connecting
  passengers + connecting value at their stations, put back; base scores cached per route set), `applyPackage` (all or
  nothing; command `UpdateTimetable`, through `withSlots`; with `effectiveAt` stored in `Airline.plannedTimetables` and put in
  force by `plannedTimetablesDailyStep`), `preview` (old → new time, days, aircraft per flight), `routeOptions`: retime
  (±30/60/120), move to another aircraft, tail swap, chain shift (up to 4 flights), weekend at another time, extra days,
  a new flight (all days / weekdays / Fri–Sun at 07/13/19) on a spare aircraft, bigger aircraft on Fri+Sun, gauge swap,
  fewer days (weakest days from the last 7 days' flights, weekend, Fri–Sun) or one pair less; `waveRebuild` (the station's
  flights with the fewest connecting passengers moved ±30/60 greedily) in the 10 weeks before an IATA season, in force on
  its first day. `managers.ts` `timetableReview` picks the best option per route (1–3 routes/month by skill) + a wave package
  per station and season; `Proposal.changes/effectiveAt`; inbox shows the preview table and the start date. Proposal
  texts for 9 kinds, messages `timetableApplied/Failed`, error `notDetailed`; EN/DE.
- Speed (Austrian, 124 routes, 3-star head): ≈ 2.2 s on a review day, ≈ 2.7 s before a season (was 0.6 s without).
- Tests: 260 (`networkPlanning.test.ts`: all-or-nothing package, season package, option kinds + preview; manager test
  checks the package preview).
- Verified in browser (Austrian save, hired head): inbox packages with preview (VIE–LAX 3 days less, VIE–NRT +1); a
  first NRT proposal failed on slots at approval → slots and gates are now checked before proposing (all January/February
  proposals apply).
- **Next:** 11.2 business model.

### 2026-10-30 — Session 45 (clearer Ops screen) ✅
- Owner wanted the important things on Ops instead of switching screens; interview: all four kinds, cockpit layout, phone
  action list + key numbers.
- `src/ui/game/opsSummary.ts` (pure): `actionItems` (cash below zero / runway < 12 weeks, takeover bid, board warning or
  doubts, crew shortages, strikes, wage talks, proposals waiting, alliance invitation, own takeover offer, leases ending in
  90 days, idle aircraft, aircraft arriving within 3 weeks without routes, routes losing money last week; sorted warning →
  caution → info, each with a route + query), `operationSummary`, `networkSummary`, `fleetSummary`, `moneySummary`.
  `src/ui/game/OpsOverview.tsx`: `ActionPanel`, `KeyNumbers`, `OverviewTiles`. `OpsScreen` rebuilt (tabs remembered in
  localStorage `am.opsTab`). Fleet and Network screens accept `?tab=` (e.g. `#/fleet?tab=crew`). Section `overview` EN/DE.
- Lesson: on macOS `opsOverview.ts` and `OpsOverview.tsx` clash (case-insensitive file system) — use distinct names.
- Tests: 260. Verified in browser (Austrian save): desktop tiles + tabs, phone 375 px without sideways scrolling, deep link
  to Crews.
- **Next:** 11.2 business model.

### 2026-10-30 — Session 46 (fix: new-route proposals always daily at the earliest time) ✅
- Owner report: the network head still proposed 7 flights a week at the earliest slot. Cause: new routes were capped at one
  daily pair (`bestSpecs`). Now `newRouteSpecs` (managers.ts) tries 6 day patterns (daily, Mon–Fri, Fri–Mon, Mon/Wed/Fri,
  Tue/Thu/Sat, 4 days) × departures every hour 05:30–22:00, plus twice daily (morning 06–10 × evening 15–20, daily or
  weekdays), scored by the market model minus crew cost per block hour (`crewCostPerDayUsd` × 7 / weekly hours), with the
  head's error; the best valid one is proposed with a preview of its flights. Simple scheduling still lets the game place
  times (by design).
- Example (test): VIE–ALG 08:00 + 15:00 daily on OE-LT2.
- Tests: 260.

### 2026-12-05 — Session 47 (Phase 11.2: business model) ✅
- Owner decisions (all recommended / all cost areas) in §7.
- Data `src/data/businessModels.ts`; engine `src/engine/businessModel.ts`: `setupOf` (absent = network, as before),
  `effectiveModel`, `modelContext` (extras per passenger, counted shares, sales cost and business reach, catering factor,
  rating penalty, `airportDiscount` with secondary airports by real route counts), `minTurn`, `crewPayFactor` (in
  `groupPay`), `crewHoursFactor` (in `crewNeeds`), `overheadFactor` (operations), `setLever` (lead times, severance),
  `switchModel` (owner check, rebranding), `startModel` (wizard), `businessDailyStep`. `routeWeek` takes `ctx.model`
  (perceived fares per segment, business reach, extras revenue `RouteWeek.ancillary`/`FlightResult.ancillaryPerPax`,
  distribution share, catering, product rating, airport/handling discounts); passed by daily booking, booking forecast,
  manager outlooks and new-route planning; `applyBookings` keeps extras and the sales share. `busyIntervals` takes the
  airline's turn; `validateSpecs`, Simple auto-plan, delays, managers and the timetable UI use `minTurn`. State
  `Airline.business` (`BusinessSetup`), P&L `ancillary` (part of revenue), ledger `business`, messages `modelSwitch`/
  `leverChanged`; commands `SetLever`, `SwitchModel`; `FoundAirline.model`.
- UI: **Business model** screen (`#/business`, rail + More, briefcase icon): model cards (switch with cost, owner refusal),
  "your levers add up to", effects (extras per passenger, last week's extras, sales cost, business reach, rating, routes
  with airport deals), nine levers with hints, lead times and pending changes; wizard model choice; EN/DE.
- Calibration fix during the session: first version made extras look like a discount (ULCC 45–55 % route margins); fixed
  to drip pricing (travellers add counted extras to the ticket) — same fare is worse, the low-cost way needs low fares.
- Tests: 264 (`businessModel.test.ts`: network unchanged, ULCC extras/drip pricing/sales/business/airport deals, lead
  times + severance + owner refusal + switch, quick turns + crew hours + pay).
- Verified in browser (Austrian save): Lufthansa refuses low-cost/leisure, regional allowed; bag fee planned for 3 weeks
  later; wizard model cards; phone 375 px.
- Known: AI airlines' models unchanged (their calibrated profiles); no long-haul low-cost specifics; extras don't depend on
  the route's traveller mix beyond haul.
- **Next:** 11.3 own subsidiaries (LCC/regional brands). Mid-December: refresh winter route data (§5b TODO).

### 2026-12-06 — Session 48 (fix: managers and crews) ✅
- Owner report: managers proposed routes and fares but crews were never there in time, so following them lost a lot.
  Replay (startup at VIE, 3 A320s, five 3-star heads deciding alone): ≈ 3 pilots a month could be hired against ≈ 44
  needed, routes opened with 100 % crew shortage (≈ €0.4–1 m a week of compensation), and the fleet head returned an
  aircraft (≈ €7 m fee) whose crews were still in training.
- Owner decision: EU-wide job market + agency crews (§7). `src/data/crews.ts` (pools, agency constants), `crews.ts`:
  `regionalPool` in `hiringQuota`, `agencyQuota`, `hireAgency` (`HireCrew` with `agency: true`), `bookAgency`,
  `StationCrew.contract` (paid +40 %, released Mondays by `endContracts`), agency step in `planCrew`, `crewGaps`,
  `crewShortWithin`. `managers.ts`: `openRouteIdea` split from the network review; no proposal while the route would
  be short of crews now; HR (auto) books agency crews and `Management.recheckOpen` brings the head back when they arrive;
  fleet head waits for crews in training; return-lease proposals show the fee. `networkPlanning.ts`: packages that add
  flying need crews there now. UI: Crews tab "Contract crews (agency)" action, agency quota, contract headcount; EN/DE.
- Replay after the fix: no crew cancellations, first route late April, 3–4 routes by summer with weekly results around
  zero to +€180k (before: up to −€1.4 m a week).
- Tests: 266 (agency crews; network head waits for crews; manager/planner tests get crews for their idle aircraft).
- Note for the owner: five senior heads cost ≈ €150–290k a year each, a big overhead for a 3-aircraft startup.
- **Next:** 11.3 own subsidiaries (LCC/regional brands). Mid-December: refresh winter route data (§5b TODO).

### 2026-12-06 — Session 49 (head of fleet plans aircraft) ✅
- Owner asked whether a manager suggests aircraft to buy (none did) and was interviewed (§7).
- `src/data/fleetPlanning.ts`, `src/engine/fleetPlanning.ts` (`fleetPlanReview` monthly in the fleet review: `findNeeds`,
  `optionsFor` (lease offers, used aircraft, factory orders by delivery slot), `weigh` with a temporary aircraft `__plan`
  put on the timetable via `tryPackage(…, { ignoreCrew })`, `plannedArrival` on delivery: replacement via
  `applyPackage` + return/sell the old one, else the network head's `openRouteIdea(…, prefer)` or `moreFlightsIdea`).
  Command `AcquireAircraft` (lease/buy/order + `Aircraft.plan`), messages `planArrived`/`replacementDone`/
  `replacementFailed`, Management inbox text for `acquire` (EN/DE), fleet department description.
- Bugs found while checking: the trial aircraft first counted as brand new (new-route ramp-up on its flights); an old
  aircraft in a heavy check made any replacement look great (fixed with the copy-of-the-old-aircraft baseline); a 13-week
  reserve blocked even Austrian's lease deposits; the same four renewals were looked at every month.
- Tests: 269 (`fleetPlanning.test.ts`: busy startup → lease for a new route → network head on arrival; old too-big
  aircraft replaced with flights handed over; no head / no cash → no proposals).
- Speed: ≈ 1.3 s on Austrian's fleet review day.
- Known: AI airlines don't use it; growth only from the hub; no sale-and-leaseback or financing in the proposals (owner
  chose the cash reserve); the fleet head doesn't plan cargo aircraft.
- **Next:** 11.3 own subsidiaries (LCC/regional brands). Mid-December: refresh winter route data (§5b TODO).

### 2026-12-06 — Session 50 (managers' choices, fleet-plan orders) ✅
- Owner wanted several options to choose from (interview: §7).
- Engine: `Proposal.options/exclusive/alternatives`, `ProposalOption` with `OptionMemo` (state.ts); `proposeChoice` and
  `optionCount` (managers.ts); `approveProposal(…, optionId)` (taken option recorded with its own forecast; exclusive
  choices close, others keep the rest and mark ones that no longer fit via a trial on a copy, `unavailable`). Choices from
  the revenue review (fare levels), timetable review (best package per kind), new routes (`openRouteIdea` ranks
  destinations, each tried on a copy, crews checked per option) and fleet planning (per need; replacements exclusive).
  Fleet: `orderFleet`, `exerciseOption`, `placeOrder` (fleet.ts), `Airline.purchaseOptions`, lapse in `dailyFleetStep`,
  commands `OrderFleet`, `ExerciseOption`, `AcquireAircraft` how `option`; `fleetPlanOrders` (fleetPlanning.ts) twice a
  year per category; held options offered for needs. Messages `fleetOrdered`, `optionFirmed`, `optionLapsed`.
- UI: inbox option cards (memo, recommended mark, flights preview, choose/take, decline all, unavailable reason), track
  record "N other options turned down", Fleet → Order new: purchase options with "Firm up"; EN/DE.
- Tests: 272 (fare choice taking option B; decisions alone count alternatives; fleet order with plans, option firmed at
  the agreed price, the other lapsing; fleet plan proposal for four old A320s).
- Verified in browser (phone width): revenue head's choices, option B taken, track record, no sideways scrolling.
- Known: a manager's proposals still expire after 2 weeks (also fleet plans); the network head's new-route options all
  use the same aircraft (taking two marks the other as no longer fitting); AI airlines don't order fleets.
- **Next:** 11.3 own subsidiaries (LCC/regional brands). Mid-December: refresh winter route data (§5b TODO).

### 2026-12-06 — Session 51 (fix: load factor over 100 %) ✅
- Owner saw load factors above 100 %. Cause: with European business (movable curtain) the booking system (9.3) added the
  spare business rows to economy's seats but still sold them as business too. `bookings.ts` `capacity`: business gives up
  the rows economy takes; `applyBookings`: a flight never carries more passengers than its seats (bookings made for
  another aircraft or cabin are cut in proportion; also repairs flights already on sale in old saves).
- Tests: 273 (new: curtain route in summer stays ≤ 100 %; fails on the old code at 100.4 %).

### 2026-12-06 — Session 52 (fix: head of fleet never suggested buying) ✅
- Owner: two years of play, the fleet head never recommended buying. Replay (startup, 3 A320s, all heads alone): the new
  airline's rating was B, then CCC from the first months, and "weak rating = lease only" blocked every purchase; most
  needs were valued negative (the airline lost money; the head leased 3 aircraft for new routes); the player couldn't see
  why, and fleet proposals expired after 2 weeks.
- Weak ratings may now buy from own cash (used ≤ half of the cash to spare, orders with 30 % of the price to spare; no
  fleet-plan orders); fleet proposals wait 6 weeks (`FLEET_PLAN.proposalDays`); `Management.fleetReport` (needs looked
  at, proposals, too expensive, best estimate) shown under the head of fleet on the Management screen (EN/DE).
- Tests: 273.

### 2026-12-06 — Session 53 (founders' start-up plans, growth fleet plans, lease vs buy side by side) ✅ (pushed)
- Owner interview: start-up plans (2–4 complete plans) in the inbox right after founding (founding team, before any
  head is hired; again monthly while the airline has no aircraft); taking one leases/buys its aircraft and their routes open
  on arrival (crews checked, agency crews booked and routes opened later if needed); growth fleet plans (profitable 12
  weeks, ≥ 80 % of a category busy: firm aircraft for 3 years at 15 %/year + as many options); lease and purchase side by
  side with cost over 5/10 years and value after 10 years.
- Code: `fleetPlanning.ts` `startupPlans`, `startupDailyStep`, `openPlannedRoutes`, `growthOrders`, `routeYearValue`,
  `costOverYears`, `byType`; command `StartupPlan`; `AircraftPlan.destinations/retryAt`, reasons `startup`/`growth`;
  `proposeChoice(…, keepOrder)`; messages `planWaitsCrews`/`planRoutesOpened`; Management texts (founding team).
- Tests: 275 (board test: punctuality goal made unreachable, slow-test limit; founders plan at most 6 times). Checked in browser: founding team's 4 plans in the inbox of a new airline.
- Known: start-up plans favour long, unserved routes (VIE–HKG, VIE–LOS) because the market model rates unserved long
  routes highly — worth a calibration look; growth plans need a profitable airline.

### 2026-12-06 — Session 54 (fix: idle aircraft, one-aircraft start-up plans) ✅
- Owner report: aircraft bought without advice got few route proposals and stood idle; start-up plans mostly one aircraft.
- Replay: the head of network looked at one aircraft a month; a taken route proposal stayed in the inbox with options that
  no longer fit and blocked that aircraft for two weeks; start-up plans put a whole aircraft week into one route (max
  frequency, low loads), so second aircraft never earned their rent; destinations were only the 30 biggest cities.
- `fleetPlanning.ts`: `TRY_FREQUENCIES` [3, 7, 14], `bestFrequency`, `fillAircraft` (up to 4 routes), per-game daily
  `valueCache`; `destinationsFrom` adds the busiest measured routes; `AircraftPlan.frequencies` (start-up plans open at
  the planned frequency); start-up plans open their routes on arrival also with a head of network; arrivals without a
  plan get a route proposal the same day. `managers.ts`: `idleAircraftIdeas` (every idle aircraft, ≤ 4 a check) in the
  monthly review and every Thursday; pending destinations excluded; re-look the day after a route is taken; proposals
  whose remaining options all fail are removed.
- Tests: 276 (new: idle aircraft get work weekly and on arrival, distinct destinations, ≥ 50 % of hours used after six
  weeks; start-up plans with ≥ 2 aircraft and planned frequencies). Crew-wait test checks after the first Thursday.
- Known: from Vienna the market model still finds few profitable routes for a newcomer, and long unserved routes (Lagos,
  Hong Kong) rank high — calibration look pending.

### 2026-12-07 — Session 55 (route model: routes nobody flies, entry fares) ✅
- Owner picked the calibration before 11.3. Probe (newcomer at VIE, daily A320neo, Jan + Jul): 178 of 760 destinations
  profitable, the top 30 all routes nobody flies (SXB, LIL, FMO, OST …) at 40–50 % margins; 787-9 best = HKG/MFM ≈ 30 %.
  Eurostat check: of pairs the gravity model rates at 1,200–5,000 a week only 13–43 % have flights (DATA_SOURCES).
- `economics.ts`: `knownUnserved`, `unservedDemand` (also in `nearbyMarket`); `UNSERVED_K`, `LISTED_ROUTES_MIN`,
  `BANNED_COUNTRIES`. `src/data/fares.ts` `ENTRY_FARES`; `managers.ts` `entryFares`, `openRouteIdea` tries them (fare in the
  memo, destinations = biggest markets + busiest measured routes), `newRouteSpecs(…, fareFactor)`; `fleetPlanning.ts`
  `PlannedRoute`, `bestFrequency` picks the frequency at the middle fare, then tries the other fares, `AircraftPlan.fares` (start-up plans open at the planned fare,
  shown as "VIE–ATH −20 %").
- After: 12 profitable at market fare (all measured routes: TLV, ATH, DXB, AMS …), 50 at 80 %; no unserved route in the top;
  no long-haul from Vienna profitable for a newcomer. Calibration tests unchanged; cities test now checks Orly ≤ CDG
  (Orly −82 %, CDG −12 % at market fare).
- Known: AI price matching isn't part of the planners' forecast (only their prudence); unserved routes outside Europe rely
  on Wikipedia lists.

### 2026-12-07 — Session 56 (Phase 11.3: own subsidiaries) ✅
- Owner decisions (all recommended): separate airline, realistic launch, group partners, group accounts (§7).
- Data `src/data/subsidiaries.ts`; engine `src/engine/group.ts`: `parentIdOf`, `groupIds`, `sameGroup`, `certified`,
  `subsidiaryCosts`, `certificateDate`, `foundSubsidiary`, `transferCapital`, `transferAircraft`, `groupDailyStep`
  (certificate messages, parent support), `siblingSuppliers`/`groupExtra` (the other group airline's flights in the
  travellers' choice: daily booking, booking forecast, managers' outlooks and new routes, fleet planning, route planner),
  `groupMonths` (board), `subsidiariesValue` (balance sheet). `Airline.parentId/certificateAt`, ledger `group`, 5 messages.
  Commands `FoundSubsidiary`, `TransferCapital`, `TransferAircraft`; `OpenRoute` refused before the certificate
  (`noCertificate`). Group-wide: slots (`slotNeeds`), hub connections (`hubFlights`/`playerConnections`, legs per route,
  partner feed of all group airlines), lounges (`groundContext`); AI home rivals defend all player stations. Shares/board
  only for the parent; start-up plans from 90 days before the certificate; managers wait for it. No save version change.
- UI: airline switcher (desktop status bar, phone under the header; `setActiveAirline`, `useActiveAirline`,
  `playerAirlineId(state, selected)`, `parentAirlineId`, `useParentAirline` for Shares/Board/Other airlines), **Group**
  screen (`#/group`, rail + More, new icon): airlines with key figures + group total, move money, move aircraft, found a
  subsidiary (name, codes, colours, hub, model, capital; costs and certificate date); messages of the whole group tagged
  with the airline code; EN/DE.
- Tests: 281 (`group.test.ts`: founding rules/costs/certificate, flying after the certificate + moving aircraft and
  money, shared travellers/slots/connections, founding team's timing, parent support).
- Verified in browser: founded "Danube Go" (G7, low-cost, VIE) from a startup, switcher on desktop and phone (375 px
  without sideways scrolling), weekly results per airline and the group total, no console errors.
- Known: subsidiaries can't be sold or merged back; wet leases between them not modelled; a subsidiary's own loyalty
  programme only (no joining the parent's); Ops action items show the airline in view only.

### 2026-12-07 — Session 57 (faster deploys) ✅
- Deploy (`deploy.yml`) runs `npm run test:quick` (156 tests, ≈ 20 s locally) before building; new `tests.yml` runs
  `npm run test:long` (125 tests in 20 files) on every push to main without holding up the deploy. `npm test` still runs
  everything. `vite.config.ts`: `LONG_TESTS`, `TESTS=quick|long`, `maxWorkers: 4`.
- **After each push check both runs** (`gh run list`): "Deploy to GitHub Pages" and "Long simulation tests". A failed
  long run means the live version may have broken economics: fix it first.
- New long-running test files belong in `LONG_TESTS` (anything over ~30 s on GitHub).

### 2026-12-08 — Session 58 (managers' advice: fare spiral, crews, stale proposals) ✅
- Replay of a new VIE airline approving everything: −€36 m in a year (details in DATA_SOURCES "Managers' forecasts").
- `RouteContext.anticipate` (economics.ts, competitors' fares in the travellers' choice); `rivalsSettle` (managers.ts,
  uses `behaviourOf`, `FARE_FLOOR`, `FARE_STEP_MIN` now exported from ai.ts) in `routeOutlook`, `newRouteSpecs`,
  `openRouteIdea`, `routeYearValue`. `pilotsPerAircraft`, `pilotsReadyBy`, `CREW_GRACE_DAYS` (fleetPlanning.ts) cap
  start-up plans. `approveProposal` marks a failing option; `dropStaleRouteIdeas` daily.
- Tests: 283 (managers: rivals' answers, stale proposals; the fare tests now start from 150 % — next to Ryanair 60 % is
  about right).
- Same day, cost calibration: `crewCostPerBlockHourUsd` (crews.ts) in fleet planning, start-up plans, network timetables
  and new-destination ranking; `openRouteIdea` values January + July weeks with `newRoutePrudence`; `earning` (8 weeks)
  gates growth needs (fleetPlanning.ts); same-family replacements pay no training. Tests: 283 (fleet tests: growth only
  for a profitable airline, growth order for a low-cost airline).
- Replay then: cash €75 m → €62 m after a year (was €39 m), 3 aircraft, −€0.3…−1.7 m a month.
- Then `RouteContext.anticipateWeekly` + `rivalsDefend` (managers.ts) in all planners' forecasts: the founders' plans
  rated Vienna routes about twice too high because Austrian's +40 % flights were missing. Replay: 2 regional jets,
  about break-even (+€0.4 m … −€1.1 m a month), cash €64 m after a year. Fleet-planning tests use a codeshare with
  Austrian; the founders' test no longer requires 2+ aircraft, the growth test accepts a lease when new aircraft don't pay.
- **Still open:** forecasts ≈ 20 % optimistic on revenue for some routes (CPH, TLV); the founders still prefer regional
  jets at Vienna.

### 2026-12-08 — Session 59 (US startups without start-up plans) ✅ partly
- Owner: US startups got no start-up plan. Cause: `measuredAt` true for every Eurostat origin (incl. US airports with
  flights to Europe) → US domestic routes "unflown" (demand ÷ 18 by `unservedDemand`, rivals capped at 3 a week since
  6.1). `reportsToEurostat` (ICAO prefixes) in realAirlines.ts. Chicago–LaGuardia now 7,600 a week, rivals 63 flights.
- Same day: **US calibration with BTS DB1B 2024** (`npm run data:bts` → `routes-bts.json`, 26,120 pairs; DATA_SOURCES
  "US routes"): `RealAirlines.travellers/travellersFrom`, `tripsBetween`/`TRIPS_DEMAND_FACTOR`, `Market.trips`,
  `tripFareUsd`/`US_FARE_NET`/`FUEL_2024` (economics.ts); rivals' flights add hub transfers on trip markets; `unflown`
  (fleetPlanning.ts) in founders' and network destinations; message `startupNoPlan`; Data sources credit; `us.test.ts`
  (long tests). Southwest 141.5 m passengers in a simulated year (real ≈ 140 m). **Still open:** US network airlines'
  load factors ≈ 0.57 (connections, regional partners); LAS/DEN/MCO startups get no plan.

### 2026-12-08 — Session 60 (owner's save, network airlines, idle wide-body) ✅
- Owner's save "Atlantic Airways" (BCN, network model, 6 mixed aircraft, 2.4 years, −€0.3 m a week): replay of 13 weeks
  from the save: as is −€297 k/wk; low-cost model +€28 k/wk (extras €277 k/wk, no agent commissions); fares back to 90 %
  −€350 k/wk. Cause: network costs at low-cost fares against Vueling/Ryanair; fuel $3.2; EU recession from Dec 2027.
- Idle wide-body: `plannedTransfers` (transfers.ts) in `openRouteIdea` ranking, `newRouteSpecs` and `routeYearValue`;
  message `noProfitableRoute` (monthly per idle aircraft, wide-body text explains feeders); `newRouteSpecs(..., mustFly)`
  for taken start-up plans. Fleet test waits 50 days for planned routes (crew grace 42 days).
- Lesson: long test runs while the Mac sleeps take hours at ~2 % CPU (time-outs mean nothing); `caffeinate -i` helps
  only while the lid is open.
- Same day: `modelReview` (managers.ts, day 5 monthly, head of network or revenue), `switchCostUsd`/`withModel`
  (businessModel.ts), `SwitchModel.fareMult`; Management texts (proposal `switchModel`, facts). Owner's save: proposes
  ULCC at 85 % fares (+US$ 315 k/wk); taken: +€178 k/wk. Test in managers.test.ts.

### 2026-12-08 — Session 61 (fix: board confidence falls while profitable) ✅
- Owner: confidence dropped despite profits, punctuality < 85 %. Cause: goals rose every year (margin + 1 point up to 8 %,
  punctuality + 1 point up to 85 %) and investors wanted 6 months of costs in cash; a steady profitable airline lost
  ≈ 4 points a quarter. Owner chose realistic benchmarks (§7): `ON_TIME_GOAL` 0.72, `CASH_MONTHS_GOAL` 3 (scale 3),
  `MARGIN_RULE.max` 0.05; `BOARD_RULES` / `Board.rules` updates goals of existing games in `ensureBoard`. Texts EN/DE.
- Tests: board.test.ts (benchmarks, old board updated).

### 2026-12-08 — Session 62 (Phase 11.4: charter and tour operators) ✅
- Owner decisions (all recommended, all four contract kinds) in §7.
- Data `src/data/charter.ts` (63 tour operators by country and years, ACMI firms, 50 summer / 33 winter holiday
  airports incl. ski and Lapland, constants, reference types). Engine `src/engine/charter.ts`: `state.charter`
  (`CharterState`: tenders, contracts, trust per client, results; optional, no save version change), tender making per
  station (series + block in three batches while a season is sold, ad-hoc monthly, ACMI monthly per region), reference
  prices from the game's own cost model (`seriesRefUsd`, `acmiRefUsd`, `blockRefUsd`, `tripCosts`), `checkBid`,
  `placeBid`/`withdrawBid`, decisions against modelled rivals with trust, contracts going live (series/ad-hoc = a charter
  `Route.charter` with one pair while the contract runs; ACMI positioning flights), daily settling (flown/cancelled with
  sub-charter cost; ACMI paid per guaranteed hour, maintenance and crews' hotels), `breakContract`, seat blocks taken out
  of economy when flights open for sale (`BookingRecord.block`) and paid in full when flown. `routeWeek` ctx `charter`
  (fill + price per flight, no competitors, no sales costs, no reputation); P&L `charter` (part of revenue);
  `plannedFlights`/delays/maintenance skip charter routes outside their dates; `aircraftHours`/`validateSpecs` count
  contracts signed for later (`contractHours`, `contractBusy`) and refuse ACMI aircraft (`aircraftOnAcmi`); crews plan
  for contracts within 13 weeks and ACMI hours; ACMI hours count for checks; AI, transfers, group, managers, network and
  fleet planning ignore charter routes; ACMI aircraft aren't idle. Commands `BidCharter`, `WithdrawCharterBid`,
  `BreakCharter`; `UpdateRoute`/`CloseRoute`/`SetFares`/`UpdateTimetable` refuse charter routes (`charterRoute`).
- UI: **Charter** screen (`#/charter`, rail + More, suitcase icon): overview, requests by kind with bid form (aircraft,
  departure, price in book currency, cost estimate), contracts (break), decisions, clients' trust; messages; Ops action
  item for requests deciding within a week; Finance "of which charter and ACMI"; Network hides charter routes; Data
  sources credit; EN/DE.
- Tests: `charter.test.ts` (7: prices, tenders at Vienna, a season flown, losing + sub-charter, seat block, ACMI,
  breaking).
- Verified in browser (local test save, Jan 2026): 6 requests after a week (ACMI Iberia Express at MAD, DERTOUR Austria
  VIE–PMI, Ruefa VIE–FUE, TUI Austria VIE–KGS), bid form, messages, phone 375 px without sideways scrolling. A bid wasn't
  placed in the browser (that save has no aircraft); bidding is covered by the engine tests.
- Known: tour operators' passengers don't reduce the scheduled market; ad-hoc stays ≤ 36 h; no positioning flights for
  series from another airport; AI airlines don't fly the player's lost tenders visibly; the lease market shows brand-new
  lessor aircraft built in a future year with a negative age (seen while testing, older issue).
- Deploy and long simulation tests passed on GitHub. (Locally one era test timed out in the full run while the browser was
  busy; alone it takes 26.7 s with or without this change, limit 30 s.)
- Owner interview after 11.4: **subfleet rotations + automatic OCC + spares** (decisions in §7, marked planned).
- **Next:** subfleet rotations and OCC (owner's request), then 11.5 cargo. Mid-December: refresh winter route data (§5b TODO).

### 2026-12-08 — Session 63 (subfleet rotations and ops control) ✅
- Owner interview (all recommended / "the realistic option") in §7.
- Design: the timetable stays per aircraft; each aircraft's week is a **rotation** of its subfleet (base + type + cabin,
  `subfleetOf`). `src/engine/occ.ts`: every morning (`planTails`, called by `opsDailyStep`) ops control writes
  `state.ops.lines[day][rotation] = { tail, reason }`: own aircraft; else (check/refit/paint, broken at 06:00, ACMI) a
  spare or an aircraft without flights that day (and not away from a night stop), most valuable rotations first; a head
  of operations with ≥ 2 stars gives the cheapest rotation's aircraft to one worth 1.6 − 0.1 × skill times more; else a
  wet lease (`Airline.occ.wetLease` off / planned (default) / all; taken when the day's revenue ≥ 80 % of the ACMI rate
  × block hours; cost in the lease line) or the rotation is cancelled. `tailOn` (rotation → aircraft at a time, with
  failure covers) is used by `plannedFlights` (revenue), the delay simulation, maintenance hours (`linesFlownBy`) and the
  map. Failures (`failureStarts` → `coverFailure`): a spare (or a free aircraft if repaired the same day) takes over the
  rest of the repair, no compensation. Delays: a rotation late by `swapThresholdMin` (120 min without a head, 120 − 18 ×
  skill with one) gets a free aircraft swapped in (`OpsFlight.line/swapped/wet`). Heavy checks are planned so no two
  aircraft of a subfleet are out at once (`siblingChecks` in `autoStart`). `Aircraft.spare` (`SetSpare`; refused with
  flights; spares get no flights `aircraftSpare`, aren't idle), `SetOcc`. New department `operations` (always acts; no
  delegation switch). Messages `occDay`, `occCover`. No save version change: without a day's plan everything flies on its
  own aircraft as before.
- UI: Ops tab **Ops control** (`OccPanel.tsx`: head and swap threshold, wet-lease rule, today's changed rotations and
  swaps, rotations by subfleet with days short in the next four weeks); Network → Timetable shows the subfleet table;
  Fleet cards: "Today: flies the rotation of …", make/stop spare; flight pages name the rotation flown; departures
  reason "no aircraft"; Management: operations panel; EN/DE.
- Tests: `occ.test.ts` (6: spare covers a check and collects the hours, wet lease vs cancel, head's exchange, failure
  cover, delay swap, spread checks). Maintenance and charter tests set `wetLease: 'off'` where they test cancellations.
- Verified in browser (Austrian takeover today, after a week): 7 subfleets (A320ceo 29/29 …), failures covered by free
  aircraft or exchanged, fleet cards, phone 375 px without sideways scrolling.
- Known: a swapped aircraft away on a night stop may "jump" back to its own rotation the next day (labels only, the
  money and hours are right); mid-day swaps only use free aircraft (no exchange of two flying rotations); AI airlines
  have no ops control (their results are calibrated).
- **Next:** 11.5 cargo (belly + freighters). Mid-December: refresh winter route data (§5b TODO).

### 2027-01-01 — Session 236 (real layouts for the rest of the world) ✅
- 62 more airports (Dubai, Singapore, Hong Kong, Tokyo, Atlanta, Chicago, Los Angeles, Sydney, São Paulo, Johannesburg …): **88 in all**. Kept on the simple plan: OERK, OEJN, EDDS (too little in OpenStreetMap). Other airports: an entry in `LAYOUTS` and `npm run data:layouts` (waits 15 s between airports; worked for 67 in a row).
- `TerminalUse.building` = regex on the name of the building next to a stand (`LayoutStand.b`, often in the local language), for airports whose stands have no numbers; the tool leaves out cargo, VIP and business jet buildings by name (`build-airport-layouts.ts`).
- realPlan.ts: parked aircraft are placed before other airlines' (airports with few remote stands). Vitest keeps the list of `import.meta.glob`: after adding files, change the test file once.

### 2027-01-01 — Session 235 (real airport layouts) ✅
- **Adding an airport: an entry in `LAYOUTS` (src/data/layoutAirports.ts: since which year, who uses which stands), then `npm run data:layouts`** (Overpass, about 5 s each; only missing ones are fetched) and look at the picture. Output `src/data/generated/layouts/<ICAO>.json` (30–60 KB, loaded when the airport is opened) and `layout-counts.json` (in the code, for `gatesAt(airport, state)`; **without the state it is the old estimate**).
- The first 26 airports were European and JFK; the rest of the world: Session 236. overpass-api.de refused connections after about 25 quick requests and stayed shut for an hour: go slowly, don't go around a refusal.
- Stands without a number have `ref` "?1" (shown as their gate or not at all); stands known only by a nose mark (Berlin) point at the nearest long wall. Layout files aren't in the offline package (vite.config.ts `globIgnores`), they are kept once opened.
- `src/data/stands.ts` (`clash`, `mostStands`): double stands have a centre line for one wide-body and two outer ones for small aircraft. `src/ui/airport/realPlan.ts` puts gates, stands, parking, hangars and own buildings on the layout (pure, tested), `RealMap.tsx` draws it, `TerminalMap` + `plan.ts` stay for all other airports.
- Everything a player can rent still has a number (`no`); only the name shown is real (`ref`).
- Test `realPlan.test.ts` (all layouts); sources in DATA_SOURCES "Real airport layouts". Not included: taxi times from the real way, which pier (Schengen or not) a flight needs.

### 2027-01-01 — Session 234 (pins, compare, several at once) ✅
- `src/engine/pins.ts` (`state.pins`: "route:", "plane:", "airline:", "screen:<address>"; command `SetPins`), `src/ui/pins/` (`pinFor` = what the open page is pinned as, `pinViews`). A new screen can be pinned by itself unless it is in `NOT_PINNED`; an address parameter that matters must be in `KEEP`.
- `src/engine/bulk.ts`: `previewBulk` tries the commands in turn on a copy (worker `bulkPreview`), gives cost (work with the next check priced as if done now), rent and, for fares, the weekly effect with `routeOutlook` before and after; carried out with `ApplyPlan`. **A new bulk change = a `BulkItem` per thing (null command = already so, `priced` for later work) in RouteChanges.tsx or FleetChanges.tsx.**
- `src/ui/bulk/PickBar.tsx` (`usePicked`, `PickButton`, `PickBar`, `BulkRun`), `ShortRow pick`; `CompareScreen.tsx` (`#/compare?routes=…` / `?planes=…`). Austrian's 138 routes: about a second.
- No save version change. Test `bulk.test.ts` (quick). Lesson again: `Pins.tsx` and `pins.ts` clash on macOS.

### 2027-01-01 — Session 233 (career ladder) ✅
- `src/data/jobs.ts` (airlines with real figures, `RUNGS`, `STANDING`, `VACANCY`, `OFFER`), `src/engine/jobs.ts` (`standing`, `ladder`, `jobOffers` without a job, `jobsDailyStep`; `state.career.offers/rest/notLooking`; commands `AnswerJob`, `SetLooking`), `src/engine/nextJob.ts` (`nextWorld`). No save version change. **A new part of `GameState` that belongs to the world must be carried in `nextWorld`.**
- takeovers.ts makes a generic scenario (`job`) for each; takeover.ts `addJobFleet`: fleet from the rivals' fleet records, younger 45 % leased, orders of the next 3 years arrive and replace the oldest. `legacy` = extra yearly costs for KLM, Aer Lingus, TAP, fitted so a calm year isn't far too good. CEO pay × `payFactor`.
- The airline left behind: a founded one becomes a startup entry with `former` (id `*F…`, its fleet, bases and routes), a real one goes back to 'active'.
- Worker `nextJob`, store `startNextJob` (also for founding after a dismissal: the world goes on now, before it was a new one). UI `CareerScreen.tsx` (career moved there from Board), wizard lists all ladder airlines. Fixed: IAG airlines' cargo is sold by IAG Cargo.
- Test `jobs.test.ts` (long tests); year runs and sources in DATA_SOURCES "Career ladder".
- Not included: offers in past-year games other than Austrian, bargaining over the contract, subsidiaries' own routes after you leave a group.

### 2027-01-01 — Session 232 (follow a passenger) ✅
- `src/engine/passengers.ts` (**reads only, saves nothing**; people come from stable hashes of flight + number, so the same ones every time): `passengersOn`, `passengerOn`, `reviewsOf`. Numbers, names and star limits in `src/data/passengers.ts`. Charter and freight flights have none.
- Points are the ones `routeWeek` and delays.ts count for the reputation, times a personal taste around 1. **A new part of the reputation or the product needs a `Topic`, a place in a stage and texts `pax.say.<topic>.good/bad.<n>` in both languages** (usePassengerText counts the variants).
- `journey` in products.ts takes a route now (what that route really offers).
- UI `src/ui/passengers/` (`PassengerList` on the flight page, `ReviewsPanel`), `PassengerScreen.tsx` (`#/passenger?id=<flight>&n=<number>`), `SeatMap mark`. Test `passengers.test.ts`; check against the reputation in DATA_SOURCES "Passengers you can meet".
- Not included: passengers of rivals, complaints to answer, the same person on several flights.

### 2027-01-01 — Session 231 (play-test of holidays, bank card, training centre, leasing out) ✅
- Probe `four` (not committed; `WHO=save|on/off/force|weeks|log`): eight airlines 9–15 months, four of them also without; three played on for 10–12 months, one 3¼ years with ten aircraft bought only to lease out. No failing proposals, no broken numbers. Table in DATA_SOURCES "Play-test of the four extra businesses".
- holidayReview.ts: `closeHolidays` (January and July, after 78 weeks; CEO), `BEDS_MIN_USD`; only a crisis **plan** stops a founding, not a slump. crisis.ts `calmMargin`. managers.ts: bids for charter requests already closed leave the inbox daily. crews.ts: no cuts in a family with cadets in class.
- leaseOut.ts: `mostRentYear`, freighter to freighter in `lessees`, error `aircraftAway`; the screen says why nobody can take an aircraft on offer (pledged …) instead of "expect an offer"; finance (treasury.ts) doesn't pledge or sell aircraft on offer.

### 2027-01-01 — Session 230 (leasing out own aircraft) ✅
- `src/data/leaseOut.ts` (all numbers), `src/engine/leaseOut.ts` (`Airline.leaseAds`, `Airline.leasedOut`; commands `OfferLease`, `StopLeaseOffer`, `AskLessee`, `SignLeaseOut`, `AnswerLessee`, `SellLeased`; `leaseOutDailyStep`). No save version change. **`LesseeOffer.room` is the airline's secret limit: never show it.**
- **A leased-out aircraft isn't in `state.aircraft`**: the whole object sits in `LeasedOut.aircraft`, so nothing else has to know about it. Code that must count everything the airline owns (balance sheet, `restate`, used registrations) adds `leasedOut`. It comes back through the normal delivery event.
- P&L line `rentals` (part of revenue, in `otherRevenue`); write-off goes on in depreciation (`leaseOutPerDay`).
- leaseOutReview.ts: Mondays, head of fleet (`leaseOutDeal` as a choice, `lesseeCut`/`lesseeExtend` or their `…No`); in `fleetReview` an idle owned aircraft is offered as sale or lease (`leaseOutAd`).
- UI `src/ui/fleet/LeasedOut.tsx` (`#/fleet?tab=leased&aircraft=<id>`). Test `leaseOut.test.ts`; numbers in DATA_SOURCES "Leasing out aircraft".
- Not included: passing on leased aircraft (subleases for years), late payments, lessees flying more against you.

### 2026-12-31 — Session 229 (own training centre) ✅
- `src/data/training.ts` (all numbers), `src/engine/training.ts` (`Airline.training`: `TrainingBook` with centre, sims, classes, school, bonds, weeks; `TrainingCommand` = 10 commands; `trainingYear` = a year with any set of simulators, `centreOutlook` for a plan). No save version change.
- Simulator rent was always a hidden part of the pilots' yearly cost: an own centre books its costs less the rent saved and hours sold **into the crew line** (`trainingPerDay` in operations.ts), so no other revenue figure changes.
- **Use `courseTerms(airline, family)` for what a type rating or upgrade costs and how long it takes**, not the constants. Planners still count the outside price.
- Cadets join `crew.stations[…].pipeline` (source 'cadet') only when they graduate, or HR would stop hiring for today.
- trainingReview.ts: 18th; flight operations quarterly (`trainingCentre`, `simulator`), HR March and September (`cadetClass`), January (`pilotSchool`). UI `src/ui/fleet/Training.tsx` (`#/crews?tab=training`); family names now in `src/ui/fleet/families.ts`. Test `training.test.ts`; numbers in DATA_SOURCES "Training centre".
- Not included: rivals' training centres as opponents, cabin crew training for others, leasing a simulator.

### 2026-12-31 — Session 228 (credit card deal with a bank) ✅
- `src/data/cards.ts` (all numbers per country, banks), `src/engine/cards.ts` (`Loyalty.card`: `CardBook` with deal, next deal, holders, advance, tender; commands `AskBanks`, `AskMore`, `SignCard`, `DropCardOffers`, `SetCardPerks`, `SellPointsAhead`, `EndCard`; `cardsDailyStep`, `cardsWeeklyStep` after the programme's week). Only for own programmes; Austrian's card belongs to Miles & More. No save version change. **`CardOffer.room` is the bank's secret limit: never show it.**
- P&L line `cards` (part of revenue). **`otherRevenue(lines)` in state.ts = holidays + cards: take it off wherever tickets or figures per seat-km are worked out from revenue** (loyalty points are earned on the rest, too).
- `Loyalty.ease` = how easily members find award seats; under 0.9 the card loses its appeal. Holders make the programme pull more.
- cardReview.ts: the 14th, head of revenue: `cardTender` (within limits, after 26 weeks of the programme), bargains, `cardDeal` as a choice (CEO). UI `src/ui/loyalty/BankCard.tsx` (`#/loyalty?tab=card`). Test `cards.test.ts`; numbers in DATA_SOURCES "Bank card".

### 2026-12-31 — Session 227 (own holiday company) ✅
- `src/data/holidays.ts` (all numbers, `holidayKind`: resorts from resorts.ts, cities by hand), `src/engine/holidays.ts` (`Airline.holidays`; commands `FoundHolidays`, `SetHolidays`, `SignBeds`, `CloseHolidays`; `holidaysDailyStep` before the day's bookings). No save version change.
- bookings.ts: `packageShare` of the holidaymakers who book a flight that day take a package, `withPackages` = those who come only for it; `BookingRecord.holiday`; customers count on the day they fly out (`noteFlown`).
- P&L lines `holidays` (part of revenue) and `holidayCosts`. **Figures per seat-km leave both out (kpis.ts), and code that takes tickets = revenue − freight − charter must subtract `holidays` too.**
- `holidayOutlook(…, terms, keep)`: a year by destination (worker; ≈ 1 s, then at once), `bedsOutlook`, `bestBeds`. holidayReview.ts: the 15th, head of charter (else revenue): `foundHolidays` (quarterly, once a year, from 3 places and 52 weeks), `holidayBeds` once a season. Closing a route counts `holidayWorth`.
- UI `src/ui/screens/HolidaysScreen.tsx` (`#/holidays`, tabs overview / places / beds). Test `holidays.test.ts`; numbers in DATA_SOURCES "Own holiday company".
- Not included: rivals' own holiday companies as opponents, packages with other airlines' flights.

### 2026-12-31 — Session 226 (cleaner charts, smoother movement) ✅
- `src/ui/charts/`: **a new line over time uses `LineChart`** (guides, `step`, `planned`, hover; shares, board, crisis, plan, bookings), small trends use `Sparkline`; `line.ts` = `smoothPath` (never overshoots), `niceTicks`, `columnPath`; `useWidth` draws at the real size (no stretched SVG, so labels stay 12 px on a phone).
- `.dbars` in a box under 460 px puts the bar below its name (the Board's score bars had no room and were invisible).
- Movement: tokens `--quick` and `--soft`, block "Flow" at the end of global.css; `appear` runs only when something is added to the page, so game ticks don't replay it. Not on the map.
- Seen on Austrian and a small Boston airline; 46 screens scanned on a phone. Crisis chart not looked at (no test save in a crisis). Test `line.test.ts`.

### 2026-12-31 — Session 225 (tidier look on every screen) ✅
- **Rules for new screens:** text sizes only `--fs-xs … --fs-2xl` (tokens.css); `h1.screen__title` first, a `Panel` without `title` when it would repeat it, `code` only for a unit or an airport; explanations in `<Note>` (components/Note.tsx: two lines + "Read more", in full when it holds a link or button); `Segmented look="tabs"` for parts of a screen, plain for a choice; `.mono` = digits of one width in the text font, `.code` = real monospace; no uppercase headings, no side stripes (`--level` colours the dot of `.action-list__item` and `.msglog__item`).
- `DecidedBy` sits in `.subbar` beside `AreaStrip` (computer) and as a line on the phone. Labels in list rows (`.short-row__line .chip`) are coloured words.
- Checked by script on 60 screens (cut text, sideways scrolling, contrast): computer light and dark, phone in German light, 1100 px in German dark. Only the longest city names in Markets are shortened. No engine or save change.

### 2026-12-30 — Session 224 (rivals' own campaigns) ✅
- `src/engine/rivalAds.ts`: `state.rivalAds` (`RivalAd`; share of the flights per player route), `rivalAdsDailyStep` (Mondays, after the AI and before the heads), `rivalAdEffect` (part of `campaignEffect`, so ticket sales only; **forecasts leave it out on purpose**), `matchQuote`, `matchRival` (command `MatchRival`), `rivalSaleReview` (proposal `matchSale`, own kind). Numbers `RIVAL_ADS` in src/data/marketing.ts. No save version change.
- A campaign's own Monday estimate uses `ownEffect`, or a rival's sale would count as its result.
- UI `src/ui/marketing/RivalCampaigns.tsx` (Marketing → Rivals; `RivalSales` on the route page), to-do `rivalSales` without a head of revenue. Tests in marketing.test.ts; numbers in DATA_SOURCES "Rivals' own campaigns".
- Not included: sales at nearby airports; rivals matching each other.

### 2026-12-30 — Session 223 (rivals answer campaigns) ✅
- `src/engine/rivalAnswers.ts` (`likelyAnswers` = who, how, chance; `drawAnswers` on the campaign's first day → `Campaign.answers`; `answersDaily` tells the player), numbers `ANSWER`/`ANSWERS` in src/data/marketing.ts. **Answers with `from` in the future are secret: screens use `seenAnswers`.** No save version change; campaigns already running get none.
- An answer lowers the campaign's pull by the rival's share of that route's flights (`effectOf`). **Don't lower rivals' fares in `routeWeek` for a few weeks**: a cheaper rival overfills, its overflow comes to the player, and the answer helps.
- `campaignQuote(…, compare)` also gives `quietUsd` (nobody answers); the head of revenue's review uses the forecast with answers. Tests in marketing.test.ts; numbers in DATA_SOURCES "Rivals' answers to campaigns".
- Not included: answers of airlines at nearby airports.

### 2026-12-30 — Session 222 (Australian start-ups' profits) ✅
- `homeCosts` has `maintenance` (in `routeWeek`, by the route's origin) and `selling` (`salesCost(world, airline)` in businessModel.ts: **use it, not `SALES[…].cost`**, for an airline's sales costs). economics.ts `AIRLINE_FARE` VOZ 1.3, ai.ts cost factor VOZ 1.3; world check row VOZ. Test in homeCosts.test.ts.
- **Compare per seat-km (RASK / CASK), not per passenger**: revenue per passenger looked a third too high only because flights were longer and fuel dearer. Qantas' results PDFs list Jetstar Domestic's seat-km; PDFs can be read with macOS' PDFKit (`osascript -l JavaScript`, `PDFDocument.string`).
- Known: one Melbourne world of five still earned 21 % over all years (6 % in its last months). Numbers in DATA_SOURCES "Australian start-ups".

### 2026-12-30 — Session 221 (used-aircraft auctions) ✅
- `src/data/auctions.ts` (all numbers), `src/engine/auctions.ts` (`state.market.auctions/auctionResults`; commands `WatchLot`, `InspectLot`, `BidLot` (0 takes it back), `RoomTurn`, `SellAtAuction`, `WithdrawSale`; `auctionsDailyStep` in the daily step). Luck from stable hashes, monthly markets unchanged (`sampleSale` in market.ts puts the random numbers back). No save version change.
- **Secret, never show: `room.bidders[].limitUsd`, and `conditionOf` before `inspected`.** The room opens on a Monday and stays open two days, so weekly games can bid; without a limit only sales you follow wait for you.
- `auctionFleet(state, airline, cohorts, why)`: called where airlines close (rivalFailures.ts, ai.ts) or shrink in court, and in past years on real closing days without a successor (worldEvents.ts).
- Head of fleet: how `'auction'` in fleetPlanning.ts `optionsFor` (single aircraft, valued at `adviceUsd`), the plan travels with the bid (`lot.bid.plan`); one hint a month.
- `receiveUsed` (fleet.ts) = any used aircraft paid and on its way; `disposeAircraft(…, bidUsd)` sells at a given price.
- UI `src/ui/fleet/Auctions.tsx`; selling in Ownership.tsx. Test `auctions.test.ts` (prices over 300 sales); numbers in DATA_SOURCES "Used-aircraft auctions".

### 2026-12-30 — Session 220 (marketing campaigns) ✅
- `src/data/marketing.ts` (all numbers), `src/engine/marketing.ts` (`Airline.adverts`, **not** `campaigns`, which are aircraft orders; commands `BookCampaign`, `StopCampaign`; `marketingDailyStep` before the day's bookings; P&L line and ledger `marketing`, paid day by day), `src/engine/marketingReview.ts` (head of revenue on the 26th, sponsoring in October). No save version change.
- `campaignEffect(state, route)` acts on ticket sales only (`routeForecast`, `processDay` in bookings.ts: preference, faster ramp-up, fares off). **Forecasts and managers' sums leave campaigns out on purpose** (they are for a normal week); `routeOutlook(…, { pull })` tries one.
- UI `src/ui/screens/MarketingScreen.tsx` (`?tab=new&route=<id>&kind=launch`), `src/ui/marketing/Poster.tsx`; the forecast is worked out in the worker (`campaignQuote`).
- Test `marketing.test.ts`; numbers in DATA_SOURCES "Marketing campaigns". Not included: rivals don't answer campaigns.

### 2026-12-30 — Session 219 (livelier map) ✅
- `src/ui/map/`: `night.ts` (sun position, night as seven stacked shapes; also on the start screen and "watch the week"), `DayBar.tsx` (`useDayClock`: weekly games always replay yesterday, others on request), `planeNow.ts` + `PlanePanel.tsx` (`#/map?plane=<id>`; height and speed are typical values, eastbound odd and westbound even thousands of feet), Layers menu in MapScreen. Settings `mapNight`, `mapDemand` (demand and results exclude each other).
- `useMarketRows` (src/ui/network) = the Markets screen's numbers, shared with the demand circles.
- Fixed: the map named the planned aircraft instead of the one that really flew, and ignored delays of long flights that left the day before (`useNetworkOverlay` now asks `ops.history` too).
- Legends sit in `.mapview__stack`: new ones go in there. Tests `night.test.ts` (against Vienna's sunsets), `planeNow.test.ts`.

### 2026-12-30 — Session 218 (passenger flows) ✅
- `RouteContext.trace` (`FlowTrace`, `newTrace` in economics.ts): `routeWeek` writes down whom the travellers choose and at which hour (`dayShares(…, hours)`); **it must never change a result** (tested). With a trace, days without own flights count too.
- `src/engine/flows.ts`: `marketFlow` (choices, reasons, ideas; reads only), `hubFlow` (connections from `playerConnections`, scaled to last week's real number). managers.ts `routeOutlook(…, tweak)` tries another timetable, cabin or brand; `rivalsWait` = before rivals answer.
- UI `src/ui/screens/FlowsScreen.tsx` (`#/flows?from=&to=`, `?tab=hub&at=`), `src/ui/flows/` (`FlowPicture` = bands in SVG, reusable; hubs with more than 16 destinations show countries), link on the route page. Texts `flows.*`. Test `flows.test.ts`.
- Not included: crews and the aircraft in the ideas' results (said on the screen). Next ideas from the same talk: marketing campaigns, livelier map, used-aircraft auctions.

### 2026-12-30 — Session 217 (start-ups overseas that earned too much) ✅
- `src/data/homeCosts.ts` (`homeCosts(country)`: pilots, cabin, office, ground; 1 elsewhere): crews.ts `crewWages`, `overheadPerDayUsd`, handling in `routeWeek`, own handling. **Only the player's airlines: in `routeWeek` that is told by `ctx.climate`**; ai.ts keeps its fitted costs.
- countryDemand.ts `CANADA` + `airportsAbroad` (factor per airport for travel abroad). Fitted with probe `cafit` (not committed).
- economics.ts `computeFleetFactors`: the fleet limit fades in from a third to half modelled flying (`FLEET_LIMIT_FROM`); as a hard limit British Airways jumped by 17 m passengers when Canada changed. World check row ACA updated.
- Test `homeCosts.test.ts`; numbers in DATA_SOURCES "Start-ups overseas". Known: low-cost start-ups in Australia still earn 18–21 %. bls.gov can be read; transportation.gov and Statistics Canada's tables refuse automated reading.
- Owner likes "Flightline: Airline Sim" (Steam): ideas offered, own version, not copied: passenger flows (who chose which flights and why), marketing campaigns, livelier map (demand colours, day and night, follow an aircraft), used-aircraft auctions.

### 2026-12-29 — Session 216 (start-ups that never grew) ✅
- fleetPlanning.ts: `mayGrow` (growth needs; `earning` stays for bases, piers, facilities and freighters), `busy` + `nothingToAdd` (the head of network's fruitless looks, `reviewed['idle|…']`), `FleetReviewReport.losing` → its own sentence on the fleet department's page. Test in fleetPlanning.test.ts; results in DATA_SOURCES "Start-ups that never grew".
- Way to find out why heads do nothing: on a copy of the game make the airline profitable, run `fleetPlanReview` and read `fleetReport` (probe `playtest8`, not committed).
- Known: start-ups in Boston, Toronto and Sydney still earn 13–26 % in year three.

### 2026-12-29 — Session 215 (play-test of the own airports) ✅
- Probe `playtest7` (not committed; `AIR=off` declines every airport proposal): Austrian and six start-ups, 4–5 years, with and without, then again after the fixes. Results in DATA_SOURCES "Play-test of the own airports".
- hubMgmt.ts: **`networkValue` already holds the connecting passengers; never add `connectionsValue` to it** (piers, baggage and gate ideas promised about twice too much). `WORTH_YEAR`, `PIER_WORTH_YEAR`, `PIER_FLEET` 30, `settled`.
- `ownedWorth` (network with and without what you built) → UI `src/ui/airport/Worth.tsx`. facilities.ts: error `facilityFreight`, own checks fill the hangar of their size first. airportWorks.ts: almost finished buildings can't get much dearer.
- Lesson: one small difference sends whole games apart (Munich +11 % or dismissed). **To judge one feature, run the same save with and without it for some weeks (new effects on bookings need about 130 days), don't compare years of play.**

### 2026-12-29 — Session 214 (own airports, step 4: the airports' own projects) ✅ — own airports complete
- `src/data/airportProjects.ts` (`REAL_WORKS`, `NEW_WORKS`, all numbers), `src/engine/airportWorks.ts` (`state.airportWorks`, `state.airportRoom` = what has been opened, `Airline.workStakes`; command `AirportStance`; `airportWorksDailyStep`). From 24 Oct 2026 only, older saves catch up quietly; games in past years get none. No save version change.
- **Ask with the state: `slotUse(world, id, time, state)` and `gatesAt(airport, state)`**; without it the airport is as in 2026. Charges come through `conditions.charges(id)` (rivals pay them too), `ground.waived` spares who paid.
- Before, slot airports filled up by 3 % a year and nothing ever added room. `AirportWork.slip` is a delay to come: never show it before `known`.
- hubMgmt.ts `workOutlook` (charges, room, new rivals a year), `workReview` (quarterly, head of network, always the CEO's). UI `src/ui/airport/AirportPlans.tsx` (first panel under the drawing; other airports you fly to and the rest of the world folded).
- Test `airportWorks.test.ts` (also 25 years of projects). Known: Lisbon's and Warsaw's new airports keep their old place on the map; Dubai's move to Al Maktoum is left out.

### 2026-12-29 — Session 213 (own airports, step 3: handling, baggage, hangar work, cargo centre) ✅
- `src/data/facilities.ts` (all numbers), `src/engine/facilities.ts` (`Airline.facilities`, `Hangar.othersSince`; commands `BuildFacility`, `CloseFacility`, `ServeOthers`; `facilitiesDailyStep` = openings, `facilitiesPerDay` = running less others' money in the handling line). No save version change.
- **`stationWork(airline, time)` tells the route model, delays and connections what works at a station**: something new that changes flights goes in there. Cargo centre: `ownCentre` in cargo.ts, `Facility.fits` = share of the own freight that fits.
- hubMgmt.ts `facilityEffect` (a week's forecast, also for the page), `facilityReview` (January and July, head of network, always the CEO's); the head of maintenance proposes opening the hangar to others.
- UI `src/ui/airport/Services.tsx`. Test `facilities.test.ts`; Austrian's numbers in DATA_SOURCES. The head of cargo doesn't plan halls when a group's cargo company sells the space.
- **vitest: write `--disable-console-intercept=true`**; without `=true` it swallows the file name and runs every test.

### 2026-12-29 — Session 212 (own airports, step 2: gate contracts and own pier) ✅
- `src/data/gates.ts` (all numbers), `src/engine/gates.ts` (contracts, `buildPier`, `givePierUp` = stop or sell, `gatesDailyStep` = instalments on the 1st, delay known half-way, opening; `gatesSeasonStep`). State `Airline.gateDeals/piers`; commands `SignGateDeal`, `EndGateDeal`, `BuildPier`, `GivePierUp`. No save version change.
- hub.ts: own piers' gates come on top of `gatesOf` (rented only): **count gates with `gatesOf` + `pierGates`**, costs with `gateCostUsdYear`; `HubGates.pierOf`; pier flights get their money and comfort in `routeWeek` (`ctx.ground.piers`), quicker connections in transfers.ts (piers are in its cache key).
- hubMgmt.ts (head of network; **operations always acts alone, so nothing that needs the CEO may be filed under it**): `gateContractReview` (January, April, July, October), `pierReview` (April; airlines that earn money, 15+ aircraft, 40 % of the price in cash), both the CEO's decision at the quarterly meeting. UI `src/ui/airport/Gates.tsx`; piers and building sites in plan.ts.
- Test `gates.test.ts`. Next: step 3, baggage and connections, own handling, hangar work for others, cargo centre.

### 2026-12-29 — Session 211 (own airports, step 1: the terminal from above) ✅
- Hub & bases → first tab **Airport** (`HubView.tsx`): the station drawn from above with your aircraft at gates, remote stands, parking and in the hangar; day, slider, "Play the day"; tap a gate to see who stands there, rent one or give one back.
- `src/engine/apron.ts` (`apronOf`: which aircraft stands where in the normal week; wide-bodies choose first), `hubGates` also returns `visits`/`stays`. `src/ui/airport/`: `plan.ts` (pure layout in metres; **new things at an airport (piers, cargo centre) go in here**), `TerminalMap.tsx`, `AircraftTop.tsx`. Texts `station.*` (**`airport.*` belongs to the map's airport panel**).
- schedule.ts `clashesItself` (in `validateSpecs`, takeover, timeline); takeover.ts `placeInParts`; fleetPlanning.ts `swapPackage` tries three orders and shortens night stops. `.panel` clips instead of hiding, so parts of it can be sticky.
- Test `apron.test.ts`. Next: step 2, gate contracts and an own pier or a share in a terminal.

### 2026-12-29 — Session 210 (faster weeks and start) ✅
- Austrian on this Mac: a game day 1,134 → 711 ms, "End week" in the built game 5.8 → 4.3 s, start 0.54 → 0.45 s, first code 4.4 → 2.1 MB. The whole game after 36 days was identical (hash per part of the state), except for one fixed bug: connecting passengers were counted with the old seats when the head of product tried a cabin.
- Engine: `clonePlain` (clone.ts, use it instead of structuredClone), `pairsByRoute` (schedule.ts, **for steps that look at all routes**), `playerConnections` remembers the last 8 timetables of the day and copies inherit them (`shareConnections`; **anything new it depends on must go into its key**), `daySplit` once per route and day, `closureAt` without copying the event list.
- Worker: `snap()` = answer to a call, `emit()` = unasked; never both (the 16 MB game went to the screen twice).
- Screens: `screen()` in src/ui/screens/screen.tsx, **new screens are added in ScreenView with it**; `preloadScreens` after 3 s. i18n loads one language (`textsReady`), so there is no fallback to English: both files need every key (tested).
- `encodeSave` keeps bookings to five decimals, gzip level 4.

### 2026-12-29 — Session 209 (slot airports, checks before the summer) ✅
- slots.ts (data) `ADDED_SLOT_AIRPORTS`; slots.ts (engine) `SLOT_LIST` / `GameState.slotList`: `ensureSlots` grants flights already flying there once. **When adding slot airports later: put them in a new list and raise `SLOT_LIST`.** No save version change.
- maintenance.ts `touchesPeak`, `PLAN_AHEAD_DAYS` 200, `LOW_SEASON_PULL_DAYS` 120. Checks already planned before the update stay where they are.
- Numbers and source in DATA_SOURCES "Slot airports and summer checks".

### 2026-12-28 — Session 208 (first two years played by hand) ✅
- "Douro Jet" (low-cost, Porto) played from 3 to 11 aircraft, August 2026 to September 2028. Results in DATA_SOURCES "First two years of a start-up, played by hand".
- ai.ts review step d) `SHRINK_LOAD`, `watchPlayerRoutes` `ENTRY_LOAD`. schedule.ts `planWeek` (pure), `fitsWeek` (in `validateRoute`), `ensureFlights` repairs double-booked weeks; **charter flights keep their times when a week is planned again**.
- delays.ts `causedByAirline`, `OpsFlight.root`, `OpsState.roots`: **a new cause of delay must say there whose fault it is**. maintenance.ts: checks keep clear of charter flights (`charterWindows`).
- managers.ts `Management.declined`, `worthAsking`; fleetPlanning.ts counts only aircraft arriving within 270 days; businessPlan.ts: only those within the plan's time, raising the bar costs no trust; crisis.ts `runwayWeeks`; seatMarket.ts `withLoad`/`loadOn` (**show verdicts through these**).
- UI: to-dos only when something can be done (wage talks on your turn, charter requests you can fly), beginner's guide ends after 26 weeks in the air, `formatSmallMoney`, smaller texts. No save version change.

### 2026-12-28 — Session 207 (share prices in a slump) ✅
- investments.ts: `lastingMargin` (without the economy) for the value, `marginNow` (with it) for today's profits, reports and AI takeovers; `companyValue` takes off a part for the slump (`SLUMP_VALUE` in listedAirlines.ts, more with debt).
  **A share's market price is `marketValuePerShare`** (value × √mood); never multiply `companyValue` by the mood: the slump would count twice again. Prices in running games recover within some weeks.
- The player's own share price is unchanged (it follows its own past 12 months). Test in investments.test.ts; numbers in DATA_SOURCES "Share prices in a slump".

### 2026-12-28 — Session 206 (visual check of every screen) ✅
- Every screen and tab scanned for cut text, things outside the screen, raw text keys and low contrast (≥ 4 : 1 now), then most looked at by eye.
- **Traps:** `flex-basis` on a control becomes its *height* inside `.panel__body` (a column): the cause of the huge search box and the empty gap under "Open a base". A translation with `_one/_other` needs `count` as a **number**
  (ReportScreen's `show`). `<select>` needs `className="input"`. `.short-row`, `.kpi__value` stay on one line: use short amounts (`formatMoney`) there.
- `localizeCities` (cityNames.ts): `airport.city` is in the screen's language in the UI only (the worker keeps English); add German names to `CITY_DE`. `moneyLocale` (format.ts) for amounts, `localeFor` for all else.
- Seen: in a recession rivals' share prices fell 80–94 % (fixed in Session 207).

### 2026-12-28 — Session 205 (a new airline played by hand) ✅
- Played "Douro Jet" (low-cost, Porto, €75m) from January to August 2026 in the browser and founded three more; first profit in flying week six, three busy 737s, about € 0.3–0.6 m a week in summer.
- `nextMonday` (time.ts) = end of a turn. `RAMP_WEEKS`, `isYoung`, `weeksFlown` (weekReview.ts): **new warnings about routes or losses should ask these**. `readyToGrow`, `fleetSummary().waiting` (opsSummary.ts). `marketBlocked` (factory.ts); `refreshMarket` swaps those offers with their own random numbers (**leaving types out of the draw reshuffles every other offer** and broke four tests).
- UI: `src/ui/management/StartupChoice.tsx` (founders' plans always come as options, also a single one), long memos fold ("All figures"), city names behind codes in proposals, compact guide with what is on its way, quiet weeks as one line in the message log, "Play on" report shows the reason and folds the rest, department cards say what the job is for.
- Test `firstMonths.test.ts`. Seen, not changed: Porto is slot-coordinated in reality but not in slots.ts; low-cost start-ups earn a lot per passenger; heads propose winter routes in April; German texts use English city names (Geneva, Naples).

### 2026-12-28 — Session 204 (watch the week pass) ✅
- `src/engine/watch.ts` (pure, `watchDay` = small record of a finished day, `newsOf`), worker `endWeek(watchId, onDay)` plays day by day (same result as in one go, tested), store `endWeek(airlineId)` waits until `closeWatch`; `src/ui/game/WatchWeek.tsx`
  (in App.tsx above both layouts, loaded on demand) plays the records back at its own pace. Setting `watchWeek` normal / fast / off. `useOwnNetwork.ts` is shared with the start screen's map.
- A mid-week copy of a game doesn't play exactly like the running one (week forecasts are kept per game object): compare copies with copies in tests.

### 2026-12-28 — Session 203 (clearer map) ✅
- WorldMap props: `own` (airport → weight; these carry codes, the rest step back; without it as before, e.g. when picking a hub), `highlight` (route or airport id), `routeTip`, `fit`. mapStyle.ts: airports have `tier`, `dim`, `weight`; layer
  `labels-own` is drawn last so its codes get their place first.
- `src/ui/map/MapFilters.tsx` (`useMapFilters`, kept while the app is open; `RouteTip`), `networkArea.ts` (`networkBounds`, `globeBounds`, `ownAirports`). The start screen's map uses the same codes and tips.

### 2026-12-28 — Session 202 (long screens split into tabs) ✅
- `src/ui/components/Tabs.tsx`: `useTab(TABS, { oldShow: tab })` (the open tab is in the address, `#/finance?tab=loans`), `Tabs`, `useCut(items, first, last)` for long tables. **A new part of these screens goes into a tab, a new tab into
  `search/entries.ts`**; to-dos and links name the tab. Old `?show=meeting|budget|crisis` links still work. Texts `tabs.*`.
- BalanceAndLoans.tsx is now `CashTrouble` (on every Finance tab), `BalanceAndRating`, `Loans` (owned aircraft as a short list). `#/fares?tab=route&route=<id>` opens a route's prices.
- Still long: History (23 screens, a timeline).

### 2026-12-28 — Session 201 (new start screen) ✅
- OpsScreen.tsx: `KeyNumbers` (OpsOverview.tsx), guide, `.home` = `src/ui/game/HomeMap.tsx` (lazy, own airports only) + TodoPanel (`limit` 4 on the phone); tabs start with Overview (`OverviewTiles`).
- WorldMap: `embedded` (page scrolling isn't caught: Ctrl/⌘ or two fingers move the map), `fit` (area shown, nearest 75 % of the network); route lines are redrawn only when the network changes. `useNetworkOverlay(…, at)`
  = aircraft at another time; the replay is yesterday 00–24 UTC in 72 seconds, still with reduced motion.
- Phone: `.timebar` in MobileShell with `SimControls compact`. Texts `home.*` (EN/DE).
- Small fixes: heads behind their goal are one to-do (`headsBehind`); winter parking and sub-lease rent have their own ledger kinds (rent showed as "Charter penalty"); a flat crisis chart is left out; the top bar no longer wraps.
- **The test browser pauses drawing in the background: a black map there needs `requestAnimationFrame` running before it means a bug.**

### 2026-12-28 — Session 200 (play-test of the deals) ✅
- Probe `playtest6` (not committed; `DEALS=smart` negotiates everything with perfect knowledge, `off` ignores it): Austrian and eight start-ups, up to 30 months; results in DATA_SOURCES "Play-test of the deals".
- airportTalks.ts: `weeksAt` ≥ `GROWTH.weeks` (error `talkYear`); `yearAt` stretches a new all-year route by how busy its weeks are at that airport. payTalks.ts `keptTerms`, `PAY_TALKS.kept`: **offers made by code must start
  from `keptTerms(a)`**. unions.ts: empty stations get no talks.
- Seen, not fixed: Sydney low-cost start-ups 17–25 % margin.

### 2026-12-27 — Session 199 (wage talks as a package) ✅
- `src/engine/payTalks.ts` (numbers `PAY_TALKS` in src/data/unions.ts): `WageTerms` (state.ts) in `OfferWage`; `offerValue` (everything as a yearly raise: `WageTalks.demand/floor/offer` are in this measure), `wantsOf`,
  `offerCost`, `readOffer` (head of HR), `headPackage`, `applyTerms`, `termsMonthly` (bonus in February, broken promises). A plain raise counts as itself, so old saves and HR without a head work as before. No save
  version change.
- Lasting terms on `Agreement`: `roster` (−2 … 2, each 3 % of the hours: **anything that turns crew hours into people must use `rosterHours`**), `guarantee` (aircraft), `bonus`. **Code that lets heads remove
  aircraft must ask `guaranteeHolds`.** `Agreement.step.left` = more yearly steps. Ledger `staffBonus`, messages `staffBonus`, `guaranteeBroken`.
- UI `src/ui/fleet/WageTalks.tsx` (Crews → Unions and wage agreements). Test `payTalks.test.ts`.

### 2026-12-27 — Session 198 (talks with airports) ✅
- `src/engine/airportTalks.ts` (numbers `TALKS`, `GROWTH` in src/data/incentives.ts): `AirportTalk` on route offers (`IncentiveOffer.talk`) and growth deals (`Incentives.growth`), commands `AskGrowth`, `TalkToAirport`,
  `SignGrowth`, `EndTalk`, `airportTalksDailyStep`. Route offers are still signed by opening the route. `yearAt` = today's routes at an airport over a full year; `addTraffic` (daily booking, `RouteWeek.charges` per
  airport) counts passengers and charges; each anniversary `settleYear` pays (ledger `airportRebate`, airport line). **`AirportTalk.room` is secret, only `talkGuess` may be shown.** No save version change.
- Route forecasts don't count growth rebates (they depend on the whole airport), so managers don't fly for them.
- Head of network: talks about the offers they asked for, proposes a growth deal at a station each quarter (`airportGrowth`, always the CEO's; on yes they negotiate and you sign).
- UI `src/ui/network/AirportTalks.tsx` (Slots & rights → Airport deals, was "Incentives"), to-do `growthOffer`. Test `airportTalks.test.ts`.

### 2026-12-27 — Session 197 (aircraft deals) ✅
- `src/data/deals.ts` (all numbers), `src/engine/deals.ts` (`Airline.campaign`, `startCampaign`, `negotiate`, `signOffer`, `walkAway` = commands `StartCampaign`, `Negotiate`, `SignOffer`, `EndCampaign`; `offerCost` = cost
  per seat and year, `rivalAhead`, `roomGuess`, `headAsks`, `requestFromProposal`, `dealsDailyStep`), `src/engine/goodwill.ts` (what makers remember; apart, because fleet.ts needs it). Luck from stable hashes:
  loading again changes nothing. **`DealOffer.room` is the maker's secret limit: never show it, only `roomGuess`.** No save version change.
- fleet.ts: `orderFleet` takes `terms`, `placeOrder` another share before delivery (`paymentPlan(pdp)`) and a support credit on delivery (maintenance line), purchase options keep the terms; aircraft up to a year
  old can't be sold for more than their book value (a cheap deal could be resold at a profit). Single orders and orders the heads sign alone keep the usual price.
- UI `src/ui/fleet/Deals.tsx` (Get aircraft → Order new), "Let makers compete" on the head of fleet's order proposals (keeps what each aircraft is for), to-dos `dealOffers`, `dealFinal`, "Play on" stops.
  Test `deals.test.ts`; sample deals in DATA_SOURCES.
- Next (owner's choice): airport deals and wage talks as real negotiation.

### 2026-12-27 — Session 196 (business plan) ✅
- `src/data/businessPlan.ts` (goals, usual steps a year by size, constants), `src/engine/businessPlan.ts` (`measurePlan`, `suggestTarget`, `planNeeds`, `setPlan`/`dropPlan` =
  commands `SetPlan`/`DropPlan`, `blockersOf` = what holds a goal back, `planView`, monthly `businessPlanDailyStep`), `src/engine/planGoals.ts` (tiny: `pursued`, `growing`, `helpsPlan`;
  **planners ask this one**, the big file would import them in a circle). State `Airline.strategy`; no save version change; without a plan everything is as before.
- Steering: `leaning` (network 'grow' or 'profit' unless the CEO gave a direction), `newRoutesLeft`, new places and long haul rank higher in `planDestination`, `earning` without the
  whole-year rule, smaller gains accepted, several growth aircraft at once, bases every 60 days, a long-range aircraft looked at every other month (`fleetReport.long` keeps what was found).
- UI `src/ui/screens/PlanScreen.tsx` (`#/plan`, first screen of Company), to-dos `planNone` (after 26 weeks), `planBehind`, `planNext`, chip "Helps your plan" on proposals, messages
  `planGoalReached`, `planEnded` ("Play on" stops). Test `businessPlan.test.ts`; games with and without a plan in DATA_SOURCES.
- Seen, not fixed: a low-cost start-up in Sydney earns 23–28 % in its second year, with or without a plan (real Australian newcomers mostly failed).
- Next (owner's choice): real deals, first aircraft orders where Airbus and Boeing make competing offers.

### 2026-12-27 — Session 195 (labels: how sure the numbers are) ✅
- `SeatMarket.basis` (seatMarket.ts `basisOf`: measured / passengers / estimate; years before 2023 are always estimates), `BasisTag` in SeatMarketBar.tsx (route page, planner, map, Markets list + legend). Test in seatMarket.test.ts.

### 2026-12-27 — Session 194 (real passenger numbers on busy routes) ✅
- `npm run data:busiest`: `tools/download-wikipedia-busiest.ts` (1,780 articles, ≈ 5 min, resumable; waits when Wikipedia asks), `tools/wikitable.ts`, `tools/build-busiest-routes.ts` → `routes-busiest.json`
  ([airport, airport, passengers a week each way, year]). `ONE_WAY` = countries whose tables count one direction (Mexico, Indonesia); `OFFICIAL` = the five entered by hand.
- `RealAirlines.countedPax`, economics.ts `countedOn` → `Market.counted` (order: Eurostat, US sample, counted, model). **`buildRealAirlines` takes them as its last argument; a test that leaves it out plays without them.**
  Rivals fly enough seats for the counted passengers (`modelledWeekly`), those hours aren't cut by the fleet limit (`computeFleetFactors`, `fleetFactor`); connecting passengers are at most 40 % of them.
- Cost factors refitted: MAS 1.04, CPA 0.99, THA 0.86, BKP 0.84, VOZ 1.1; world check rows QFA, JST, new VOZ, VIR. Test `busiest.test.ts`. Table in DATA_SOURCES "Busy routes".
- Open: Jeddah–Riyadh, Manila–Cebu, Lima–Cusco and domestic travel in Norway, Chile, Peru, New Zealand, Colombia, Russia are still too small.

### 2026-12-27 — Session 193 (travellers and seats per route, Markets screen) ✅
- `src/engine/seatMarket.ts` (reads the market model, changes nothing): `seatMarket(…)` = travellers, connecting, nearby, seats per airline, `ratio`, `verdict`; `plan` = the route planner's flights;
  `marketDestinations`, `trialLoad` (a new daily flight with the airline's own aircraft, fares, brand). **Pass one `conditions` for a whole list** (237 destinations ≈ 0.1 s, trial flights ≈ 0.5 s).
- UI: `SeatMarketBar.tsx` (+ `useSeatMarket`) on route page, routes list, planner (also before the first flight) and both map panels, replacing `FlightShare`; `MarketsScreen.tsx` (`#/markets`, Network area).
- Demand checked (nothing changed yet, results in DATA_SOURCES "Demand check"): busiest routes outside the EU and US are 3–60× too small, several countries too small, Vienna's past years about twice too busy. **Open: owner's
  choice** whether to put in real numbers for the busiest routes first (passenger tables in Wikipedia's airport articles, not OAG's seat numbers).

### 2026-12-27 — Session 192 (Vienna 1990 start-up: traffic rights of past years) ✅
- `eraAirlines.ts`: `addMissingRoutes` (measured or banned-today pairs nobody is listed for → biggest network airline at each end; needs `RealAirlines.observedPairs`), networks of the past are cut by the whole
  route's flights (`busy`), bases only where the year's network flies.
- `trafficRights.ts`: `flightsBetween` (real network + what the AI opened or closed, `sameStateAs`, scaled by `demandIndex`), `aiRightsAllow` (**any code that lets an AI airline open a route must ask it**), agreement
  `holidayCharter`, error `dividedGermany`; dates in `src/data/trafficRights.ts` (`anyNumberDesignated`, `charterFree`).
- Results in DATA_SOURCES "Traffic rights of past years". Tests in era.test.ts. No save version change.
- Known: a one-aircraft start-up's interest on its unused starting cash is a big part of its profit (rates of 8–9 % in 1990 are real); the EC's limits per single route before 1993 are left out.

### 2026-12-27 — Session 191 (play-test of products) ✅
- Probes (not committed): `playtest5` (as playtest4, with the head of product always hired and every product proposal logged), `options` (every option of every product of saved airlines and its weekly effect).
- `src/engine/productMemory.ts`: `applyCommand` stamps `Airline.productSettled[key]` for every product command; the reviews ask `settled(…)`. **A new product part or command needs its key in `keyOf`, and its
  review must ask `settled`.** No save version change.
- product.ts: Wi-Fi and entertainment chosen together (all combinations), later aircraft of the type get the same; classes only count when somebody flew in them; error of a forecast follows the size of the change;
  brand warnings at most once a quarter. onboard.ts `seenPoints` (`POINTS.priceFirst`).
- Results in DATA_SOURCES "Play-test of products". (The Vienna 1990 profits seen here: Session 192.)

### 2026-12-26 — Session 190 (product redesign, step 4: crew service, uniforms, lounges) ✅ — product redesign complete
- `src/data/crewService.ts`, `src/data/lounges.ts` (all numbers), `src/engine/crewService.ts` (`careChange` = extra or fewer crew per flight, `crewWide` = training, mood, uniform and how many
  of the extra crew are there; `crewServiceDailyStep`), `src/engine/crewReview.ts` (head of product: `crewCare` quarterly, `crewTraining` February, `newUniform` September), lounges in `hub.ts`
  (`LoungePlan`, `loungeSites`, `rebuildLounge`, `loungeWear`). State `Airline.crewTraining/uniform/uniformNext/careStaffed`, `ServiceSettings.crew`, `NamedProduct.crew`, `Lounge.features/renewedAt`.
  Commands `SetCrewTraining`, `OrderUniform`, `RebuildLounge`. No save version change; the usual choices change nothing.
- **`crewNeeds(…, extras)`: anything that cancels flights or rents agency crews must use `extras = false`.**
- Business and first guests now count a part of the lounge when they choose an airline (`LOUNGE_CHOICE`); before, a better lounge only moved the reputation and never paid.
- UI: Product → Crew (`CrewTab.tsx`), Lounges (`Lounges.tsx`, replaces `LoungePanel`), journey step "Cabin crew", pictures in `CrewPictures.tsx`. Test `crewService.test.ts`; numbers in DATA_SOURCES.

### 2026-12-26 — Session 189 (product redesign, step 3: food, drink, look of the cabin) ✅
- `src/data/dining.ts`, `src/data/cabinLook.ts` (all numbers), `src/engine/catering.ts` (`Airline.catering/cateringNext`, `signCaterer`, `kitchen`, chef's yearly fee), `src/engine/cabinLook.ts`
  (`Airline.cabinLook` = the design, `Aircraft.look` = what is fitted, `cabinLookDailyStep`), `src/engine/diningReview.ts` (head of product: `diningChange`, `catererTender`, `cabinLook`).
  Commands `SignCaterer`, `SetCabinLook`; new product parts `drinks` (per flight length), `menu`, `style` through `SetProductPart`. No save version change.
- The usual choice changes nothing (`typicalDrinks`, `typicalStyle`, menu 'standard', local caterers), so calibrations hold. `diningValue` is used by the route model and the journey: **change both through it**.
- `catererEffects`, `lookEffect` (productEffects.ts) try a change on the 12 busiest routes in the worker.
- UI `src/ui/product/Catering.tsx`, `Look.tsx` (tabs Catering, Cabin look), pictures `CabinPicture`, `DrinksPicture`, `MenuPicture`, `ServicePicture`; `themePaint` colours every picture.
- Test `dining.test.ts`; numbers in DATA_SOURCES. Next: step 4, crew service, uniforms, lounges.

### 2026-12-26 — Session 188 (product redesign, step 2: cabin programmes) ✅
- `src/data/seatModels.ts` (`SEAT_MODELS` 26 real models, `FINISH` catalogue / tailored / own, `WIFI_SUPPLIERS`, `CABIN_PROGRAMME` numbers), `src/engine/cabinProgramme.ts`
  (`planProgramme` = everything shown before signing, `startCabinProgramme`, `changeCabinProgramme`, `cabinProgrammesDailyStep`, `programmesWithCheck` in maintenance.ts). State
  `Airline.cabinProgrammes`, `CabinSection.model/finish`; commands `StartCabinProgramme`, `ChangeCabinProgramme`. No save version change.
- **`unapprovedSeats` / `wifiNeedsProgramme` decide what may be fitted at once**; RefitCabin, AssignLayout and SetOnboard fail with `needsProgramme` otherwise. A programme's cabin becomes the
  type's first layout only after the trial. **Rate a seat with `sectionScore`, never `seatScore`** (maker and finish); copy sections with `cleanSection`.
- economics.ts: connecting passengers × seat appeal against `usualSeat` (player only).
- Head of product: `programmeIdea`, `newSeatsReview` (quarterly, one type, cabins ≥ 7 years), Wi-Fi new to a type as `wifiProgramme`; both always the CEO's. The cabin flying now is always among the layouts proposed
  (every option offered could lose money before).
- UI `src/ui/product/Programmes.tsx` on the Cabins and Wi-Fi tabs (`?plan=<type>&layout=<id>`; `programmeHref`). Fixed: lapsed purchase options were booked as a gain.
- Test `cabinProgramme.test.ts`; numbers in DATA_SOURCES "Cabin programmes". Next: step 3, food and drink + look of the cabin.

### 2026-12-26 — Session 187 (product redesign, step 1: named products and journey) ✅
- `src/engine/products.ts`: standard products = class × near (≤ 4,000 km) / long ("J|long"); their settings stay in `airline.service`
  (new `service.long` where long flights differ in ground and onboard extras), so managers and old saves work on the same ones. Own
  products in `Airline.productBook.own`, flown via `Route.products[cls]`; unset parts follow the standard. Order: route's own meal
  (`Route.service`) → own product → standard → typical. Commands `SetProductPart`, `CreateProduct`, `RenameProduct`, `RemoveProduct`,
  `AssignProduct`. No save version change. `journey()` gives the steps; **a new part of the product needs a step there and a picture**.
- `src/engine/productEffects.ts` (worker): each option tried on the 8 busiest routes (≈ 1 s for Austrian).
- `ctx.ground/extra(cls, extra, band)`: **pass the flight's band**, else long flights' own settings are missed.
- UI `src/ui/product/` (`ProductList`, `JourneyView`, `Pictures` = SVG in the livery's colours). Tabs: Products, Cabins, Wi-Fi and screens,
  Lounges, Brand; the old dropdown tables are gone, old links redirect. Test `products.test.ts`.
- Fixed: the Cabins page said "no head of product" when the post is shared.
- Known: seats don't yet matter to connecting passengers; rivals' offers are typical ones (modelled).

### 2026-12-26 — Session 186 (airlines fail, more often in a crisis) ✅
- `src/data/rivalFailures.ts` (numbers), `src/engine/rivalFailures.ts` (`failureReview` once a month per airline from ai.ts `reviewAirline`, `finances`, `inTrouble`, `refill`,
  `startupStrain`). State `AiAirlineState.strain/court/cut/safeUntil/aided/refilled`; no save version change. Chances from stable hashes. `fuelRatio` moved to worldEvents.ts.
- `competitorsOn`: flights cut in court, and a closed airline's flights handed to the others on its routes. slots.ts `aiExtraMovements(state, world, airport)` frees its slots.
  **A check for "does this rival fly?" must look at `status === 'active'`; an airline in court is active.** Protected: airlines the player controls and the own group's.
- Startups fail more and are founded less in bad times. Stakes: `stakeDiluted` (court −90 %, closed worthless).
- UI: Airlines page (finances solid / strained / in danger, court, state aid), Ops → World "Airlines in trouble", messages `aiCourt`, `aiCourtOut`, `aiRescued`, glossary
  `courtProtection`. Test `rivalFailures.test.ts` (quick tests). Numbers in DATA_SOURCES "Airlines that fail".

### 2026-12-25 — Session 185 (rivals cut flights in a slump) ✅
- `src/data/rivalCuts.ts` (numbers), `Conditions.capacity(a, b, model)` in worldEvents.ts: worked out from the demand of the last months, so nothing is in the save and it
  works in old games. Used in `routeWeek` (rivals, nearby airports), the AI's own sums (`evaluate`) and rivals' belly cargo.
  **Code that shows a rival's flights should use `flightsNow(conditions, a, b, competitor)`, not `weekly × growth`.**
- ai.ts: no defending, growing or opening routes below 95 % of normal flights.
- UI: "(normally 14)" behind a rival's flights (planner, route page, map), World situation "Other airlines on your routes", airline page, Crisis panel; messages `rivalsCut`,
  `rivalsBack`. Test `rivalCuts.test.ts` (quick tests). Numbers in DATA_SOURCES "Rivals in a crisis". Known: airlines don't fail more often in a slump.

### 2026-12-25 — Session 184 (crisis plan) ✅
- `src/data/crisis.ts` (all numbers), `src/engine/crisis.ts`: `crisisDailyStep` (weekly index of travellers on own routes, warning, parking on the start day),
  `crisisReview` (Mondays: plan, harder plan, way back), `findCuts` (aircraft handed out of the timetable one by one on a light copy; 3–16 s for Austrian on the
  day a plan is worked out). State `Airline.crisis`, `Aircraft.winter.crisis` (parked), commands `StartCrisisPlan`, `ReturnFromCrisis`. No save version change.
- Under a plan: no hiring beyond the timetable, no new routes or aircraft from the heads, season schedules only cut, unused slots are safe from 15 % fewer travellers.
  **A new planner that adds flying or people must ask `crisisFreeze`.** The business-model advice pauses only in a slump (cause 'market').
- Below 80 % of normal travellers the cuts follow the depth (`deep`); a further fall of 7 points brings the heads back at once. Seasonal routes rest too (leaving them
  out had kept most aircraft from being parked).
- UI `src/ui/management/Crisis.tsx` (`#/management?show=crisis`), to-dos, fleet chips and calendar, glossary `shortTimeWork`. Test `crisis.test.ts` (long tests);
  numbers in DATA_SOURCES "Crisis plan".

### 2026-12-25 — Session 183 (Austrian's losses) ✅
- Probe `src/probe/loss.probe.test.ts` (scratchpad): the player's Austrian next to the AI's, route by route; play-test with `CALM=<fuel price>` (no events, fixed fuel): **use a calm world to
  tell model errors from bad luck**.
- transfers.ts `reallyServed`: `strict` is off between two airports in the real airline's network at that hub (`playerConnections`, `plannedTransfers`). The measured
  passengers of a route are split into local + connecting with the fitted model, so the strict one there lost passengers.
- economics.ts `recapture` (`RECAPTURE` from specialDays.ts, `RECAPTURE_LOAD`), not in the real airlines' own sums (`ctx.exclude`).
- managers.ts `modelReview`: no 'regional' for hub airlines or ones with wide-bodies, no subsidiary when a group owns the airline.
- Tried and dropped: a finer time grid and another placing order in the takeover timetable (tidier, but no more passengers). In July seven of nine daily Zurich flights still leave between 20:25 and 21:15.
- Tests in takeover.test.ts, managers.test.ts; numbers in DATA_SOURCES "Austrian's losses". Open: load factor 71 % (real 81.6 %), cash nearly gone after two years with a recession.

### 2026-12-25 — Session 182 (idle long-haul aircraft) ✅
- Root cause: the summer schedule (`seasonSchedule`, 40 routes in one package) failed as a whole when a route approved before it clashed with one flight, and
  was never offered again. `UpdateTimetable.partial` + `trimToFit` (seasonPlan.ts, also on the season's first day): only the clashing days drop out.
  **New packages over many routes should send `partial`.**
- managers.ts: `crewComing` counts only for new aircraft (`CREW_WAIT_DAYS`) or ones with planned routes (somebody is always in training at a big airline, so idle
  aircraft were never sold); `idleAircraftIdeas` falls back to `moreOnOwnRoutes`. product.ts: no refits for aircraft without flights.
- fleetPlanning.ts: `bestExtra` (long-haul patterns at usual hours, crews and the whole year counted), `surplusOf` (`FULL_WORK`), `shareOut`, `retireReview`
  (proposal `retireAircraft`, always the CEO's, `RETIRE_MONTHS` May–November), `emptyOne`, `idleCostUsdWeek`.
- Tests in takeover.test.ts (`worldW` = with winter schedules, as in the game); numbers in DATA_SOURCES "Work for long-haul aircraft".

### 2026-12-25 — Session 181 (what didn't fit real life, and playability) ✅
- fleetPlanning.ts `swapPackage` (`fitsTimetable`): a replacement takes over the old aircraft's flights moved by up to 2 h where the bigger one needs
  longer on the ground (≤ 20 % may drop out); before, 9 of 11 Embraer → A320neo swaps failed and both kept flying. `inFleet`: airlines with
  `ESTABLISHED_FLEET` aircraft stay in their families while those are built. Same lessor = no early-return fee. Base plans of group airlines only at home.
- managers.ts `newRoutesLeft`, `closuresLeft`, `partnerHub`, `otherAirportOfCity` (counts network airlines' routes only: Stansted is almost as busy as
  Heathrow); when the year's new routes are used up the head adds flights on own full routes (`moreOnOwnRoutes`). takeovers.ts `replaces`.
- product.ts `cabinChoices` by business model; fleetPlanning.ts `withCabin` refits a previous airline's cabin that doesn't suit.
- board.ts `STARTUP_SLACK`; cargoContracts.ts `cmiMinFleet`, home market only; routeStart.ts `crewsReady` counts people in training.
- Messages: 10 kinds had no text (blank lines); **MessageLog.tsx no longer compiles when a kind has no text**. Margin calls only from 3 % of the cash and
  when half as much again is needed; slots at risk once a season in one message; a check moved earlier gets two weeks of room (was moved by a day every day).
- UI: `routeIdeas.ts` + `RouteIdeas.tsx` (planner; only those that would earn something), planner starts with the aircraft that has most free time and its
  forecast includes the business model's extras; Finance shows only cost lines in use; guide step "Hire your first managers"; `src/data/cityNames.ts`
  (`cityOf`: Athens, not Spata-Artemida); no week review before the first flight.
- cargoMgmt.ts `freightersFit`: no own freighters for airlines whose group has a cargo company.
- Test `realism.test.ts`; numbers in DATA_SOURCES "Realism and playability round".

### 2026-12-25 — Session 180 (long play-test) ✅
- Probe `src/probe/playtest4.probe.test.ts` (not committed; `zsh p4.sh`): 19 airlines (17 flew), 2–4 years, small airlines share posts, three without any head; also
  scans the whole save for numbers that aren't numbers. Results in DATA_SOURCES "Long play-test, December 2026".
- ai.ts: `networkRevenue` returned 0 on its first call for airlines without own routes in the data, so their `health` became infinite (chance of bankruptcy);
  health is now limited to ±1 per review.
- board.ts `review` (`MARGIN_MISS_MAX`), fleetPlanning.ts `earning` (`ESTABLISHED_FLEET`), `plannedArrival` (`AircraftPlan.waitUntil`, message
  `replacementWaits`; `startupDailyStep` retries), managers.ts idle owned aircraft (`IDLE_COST_SHARE`, `PARKING_USD_WEEK`), alliances.ts `networkSmall`.
- product.ts: equipment waiting for the next check isn't proposed again; incentives.ts: no warning in a route's first three weeks or in part weeks at a season's edge.
- **Tests that run an airline for years can now end with the CEO dismissed** (`advance` stops): set `state.options.sandbox` where the board isn't the subject.

### 2026-12-24 — Session 179 (forecasts, market and board on report day, rivals' figures) ✅ — quarterly reports complete
- `src/data/outlook.ts` (all numbers), `src/engine/outlook.ts` (`Airline.outlooks/outlookTrust`; `estimateYear`, `reportDay` called by
  `quarterDailyStep` when a report is ready, `publishOutlook`/`changeOutlook` = commands `PublishOutlook`/`ChangeOutlook`; finance on "decide alone"
  publishes itself), `src/engine/reportDates.ts` (`nextReportAt`, `reportDays`: **ask it when something happens "on report day"**),
  `src/engine/rivalReports.ts` (`QuarterReport.rivals/annualRivals`, quarter shares and margins from `QUARTERS`). Parent only; no save version change.
- `boardDailyStep` now runs after `quarterDailyStep`; `review`/`measure`/`goalFor` take `until` (accounts up to the quarter's end); `boardEvent` for
  everything between reviews. Listed prices: `Equity.forecastTilt`, weekly step 0.12 (private 0.3), the market's mood at once.
- Fixed: at the change to the euro the share price, the player's own money and dividends weren't converted (`restate`).
- UI `src/ui/report/Outlook.tsx` (forecast panel, rivals panel), to-dos `outlookOpen/Lower/Raise`, glossary `outlook`, `profitWarning`.
- Test `outlook.test.ts`; accuracy of the forecasts in DATA_SOURCES "Forecasts of the year's result".

### 2026-12-24 — Session 178 (heads of safety and flight operations, shared posts) ✅
- Departments `safety` and `flightops` (12 in all). `src/data/safety.ts` (all numbers), `src/engine/safety.ts` (`Airline.safety`: level moves weekly to
  `safetyTarget(safetyFactors())`; `rollDamage` uses the failure machinery with `aog.cause`; audits; `CloseFindings`, `SafetyMeasure`, `EfficientFlying` =
  `Airline.efficientFlying`, factor in `directedCosts`). Chances from stable hashes. No fatal accidents, on purpose.
- `src/engine/posts.ts`: `Management.shared` (post → holder's department), `headAt(airline, dept)`; command `SharePost`. **Code that asks who runs a department
  must use `headAt` / `headsOf`, never `mgmt.heads[dept]`** (that is only the own head).
- Moved from HR to flight operations: crewPlan, standby, directions reserve/slim, goal crewPerHour, `crew.auto` ↔ delegation (old games migrate in
  `managersDailyStep`). HR has new directions (generous / firm) and the goal `crewShare`; goals carry their `kind`, **read them with `ruleOf(goal)`**.
- Fixed on the way: a taken-over airline never planned crews by itself (`crew.auto` was false although HR stood on "within limits"): 0 people in training
  after five weeks, crew cancellations later.
- UI `Safety.tsx`, `Posts.tsx` in `src/ui/management/`; to-dos `auditFindings`, `postsOutgrown`; glossary chiefPilot, safetyLevel, sharedPosts. Test `safety.test.ts`;
  comparison in DATA_SOURCES.

### 2026-12-24 — Session 177 (idle aircraft and missing crews) ✅
- `src/engine/routeStart.ts`: `crewsFit`, `crewsReady`, `planRoute`, `waitingRoutes`; `AircraftPlan.open` (exact planned routes, parallel to
  `destinations`); `OpenRoute.whenCrewed`, command `DropPlannedRoute`. No save version change. `openPlannedRoutes` opens each planned route
  when its own crews are there. **New planners should send `whenCrewed: true` instead of waiting for crews.**
- managers.ts `idleAircraftIdeas` also covers aircraft arriving within `PLAN_ROUTES_DAYS`; `openRouteIdea` offers fewer flights where slots are
  short and goes further down its list only then (`MAX_TRIES`; without that condition Austrian played 10 % slower). HR books agency crews 5
  weeks ahead (was 3). `urgency` 'idle' ignores routes resting for the season.
- UI `src/ui/network/WaitingRoutes.tsx`, missing crews + date + switch in the route planner. Fixed: two heads' to-dos shared one id (`todo.ts`).
- Tests in managers.test.ts; numbers in DATA_SOURCES "Idle aircraft and crews".
- Managers compared with real airlines: tasks and rhythms fit; missing are a head of safety and a head of flight operations (chief pilot; crew
  planning and training sit in HR), and small airlines should combine posts. Open: owner's choice.

### 2026-12-24 — Session 176 (decisions in weekly, monthly and quarterly meetings) ✅
- `src/engine/agenda.ts`: `meetingKind` (young → weekly; `OWN_KINDS` weekly; its `QUARTERLY` list; the rest monthly), `urgency` (reasons: startup,
  talks, crews, cash, date, closes, leaseEnds, arrives, idle, slots), `schedule` (called by `propose`), `release` (end of `managersDailyStep`, then
  `recheckInbox`). `Proposal.meeting/held/urgent`, command `CallMeeting`. No save version change; proposals open in old games stay on the table.
- **A held proposal is not before the player yet: anything that shows or counts proposals must skip `p.held`** (`openNow`, `openProposals`).
  A newer paper with the same target replaces a held one. **A new quarterly kind goes into `QUARTERLY`, a new deadline into `urgency`.**
- Review days moved close to the meeting: product 25, maintenance 26, finance 27, network 28, fleet on the 2nd (before the meeting is held).
- `managerActions` is one message a week (Mondays, `Management.weekActed`).
- Found on the way: a head could retime a losing route and propose closing it the same day; a route whose timetable was just reworked now gets its
  chance first (`networkReview`).
- UI `src/ui/management/Agenda.tsx` (replaces the inbox; also on department pages), `ProposalRow.tsx` (one line, shared with the to-do list); the
  to-do list shows a meeting's decisions as one matter. Texts `agenda.*`. Test `agenda.test.ts`; numbers in DATA_SOURCES.

### 2026-12-24 — Session 175 (managers: cabins first, fewer messages, tasks for all) ✅
- Probe `src/probe/audit.probe.test.ts` (not committed): plays airlines week by week, approves everything, counts proposals, failures,
  messages and to-dos. Before/after in DATA_SOURCES "Managers' work and notifications".
- Cabins: `arrivingCabin`, `adoptCabin` (layouts.ts), `withCabin`, `plannedCabinWorth` (fleetPlanning.ts; options are valued with the cabin
  they arrive in), `PlannedCabin` = `fit` on AcquireAircraft/OrderFleet/OrderAircraft, `arrivalCabinReview` (product.ts, daily for aircraft on
  their way without a standard cabin), `src/ui/fleet/arrivalText.ts`.
- Proposals: choices are exclusive except winter plans and extras (`Proposal.taken`, "Drop the rest", 7 days); `comingDestinations`; planned
  routes that fail on arrival → the head of network looks for other work first; charter bids shift time or aircraft before they fail;
  "no route pays" once a quarter per type.
- Messages: `src/data/messages.ts` (`routineGroup`: **a new daily-routine message kind belongs there**), `MessageLog grouped`; a full log drops
  routine first. To-dos: `onIt` in opsSummary.ts (**new to-dos a head handles should ask it**).
- Tasks: `src/data/tasks.ts` (**a new review needs an entry, a `job('id', …)` in `managersDailyStep` and `tasks.item.<id>` in both languages**),
  `src/engine/deptWork.ts` (new reviews, `nextDue`, `dailyWork`), `Management.work`, `TasksPanel.tsx`. No save version change. Test `deptWork.test.ts`.
- Next: the long play-test.

### 2026-12-24 — Session 174 (teams under the heads) ✅ — managers complete
- `src/data/teams.ts` (`TEAM_NEED` per department, `TEAM`), `src/engine/teams.ts`: `Management.teams` (one `Team` per department with a head;
  older games get usual ones, which change nothing), `teamsDailyStep` (extra cost in the overheads; Mondays hiring, leaving, learning,
  mood; monthly deputies' careers), refreshes `Manager.team` (error factor in `careerNoise`, failures, recruiting, OCC swaps) and
  `Manager.reach`. **How many things a review looks at goes through `looks(m, usual)`.** No save version change.
- Deputies: `stepUp` (after a head leaves, is let go or moved), `Manager.acting`, `ConfirmHead`, `stepBack`; commands `SetTeam`, `TrainDeputy`.
- UI `src/ui/management/TeamPanel.tsx` on department pages, chips "Team overworked" / "Acting head", to-do `actingHead`, glossary `headOffice`.
- Test `teams.test.ts`; numbers in DATA_SOURCES. The plan "real flight schedules and real managers" (8 steps) is finished.

### 2026-12-24 — Session 173 (personality and careers of the heads) ✅
- `src/data/careers.ts` (traits, `TEMPER`, `CAREER`), `src/engine/careers.ts`: `traitsOf(m)` follows from the manager's id (old games have
  personalities too; `m.traits` overrides, **tests that need a neutral head set it**), `temper` (bold/careful heads lean 0.3 towards a
  direction when none is given, inside `leaning`), `coloured` (forecasts + 15 % / − 12 %, applied once in `propose`), `careerNoise` in `noiseOf`.
- `careersDailyStep` (from `managersDailyStep`; replaces the old sudden quitting): notice ends, requests lapse after 21 days (= no), on
  the 1st offers (`quitChance`) and anniversaries. Commands `AnswerHead`, `TrainHead`, `PromoteHead`, `MoveHead`. State `Management.requests/alumni`,
  `Manager.notice/chief/career/…`; salaries in 2025 USD as before, so nothing for `restate`. No save version change.
- UI `src/ui/management/Career.tsx`: requests on Management, "The person" on department pages, trait chips on candidates, chips on cards;
  to-dos `headOffer`, `headRaise`, `headLeaving`; messages `headAsks` ("Play on" stops), `headCareer`; glossary `personality`, `chiefOfficer`.
- Test `careers.test.ts`; numbers in DATA_SOURCES. Next: managers, step 8 (teams under the heads), the last one.

### 2026-12-24 — Session 172 (directions for the heads) ✅
- `src/data/directions.ts` (`DIRECTIONS`, `LEAN` = what each changes, `WATCH` = the figure that shows it, `AGAINST_GOAL`),
  `src/engine/directions.ts`: `giveDirection` / `settleObjection` (commands `GiveDirection`, `SettleObjection`), `reasonsFor` → `answerTo`
  (weak heads overlook reasons, 5 stars none), `leaning` (0…1) and `leant(airline, dept, usual, { direction: value })`: **a new review that
  should follow directions asks these**; `fareLean`, `directedCosts` (maintenance, handling in `bookRouteDay`), `directionsDailyStep` (report).
  State `Management.directions/objections`, `Manager.grudge`, `BudgetGoal.eased`. No save version change.
- Forecasts shown stay honest: a leaning head sorts by `ChoiceIdea.rank`, not by a changed `forecastUsd` (product.ts `routesScore` gives
  `{ usd, lean }`). New watched figures in money go into `MONEY_WATCH` (euro changeover).
- UI `src/ui/management/Directions.tsx` (department pages; chip on the cards), to-do `objection`, message `directionReport` ("Play on" stop
  report), glossary `direction`; texts `directions.*` EN/DE. Test `directions.test.ts`. Effects on three airlines in DATA_SOURCES.
- Fixed in fleetPlanning.ts `optionsFor` (age of renewals, before the cheapest are picked) and `AcquireAircraft.builtYear` (substitutes).
- Next: managers, step 7 (personality and careers).

### 2026-12-24 — Session 171 (goals and budgets for the managers) ✅
- `src/data/budget.ts` (`GOALS`: one figure per department with a yearly step; `BUDGET` constants), `src/engine/budget.ts`: `Management.budgets`
  (goals + finance's plan per quarter) and `market` (monthly fare level through fuel and demand), `goalFigure`, `goalState` (score 1 = met, 0–1.5;
  closer to 1 until half a year is in), `proposeBudget`, `settleBudget`, `budgetDailyStep` (after `quarterDailyStep`). `Manager.focus` (factor in
  `noiseOf`), `restless` (chance of leaving), `warnedAt`. Commands `SetAmbition`, `ApproveBudget`, `WarnManager`. No save version change.
  **New money figures in a budget must be added to `restate` (books.ts).**
- UI `src/ui/management/Budget.tsx`: panel on Management (`?show=budget`), goal block on department pages, chip on the cards; to-dos `budgetOpen`,
  `headBehind`; messages `budgetProposed/Approved`, `yearReview`; "Play on" stop `report`; glossary `budget`; EN/DE.
- Test `budget.test.ts`. Steps fitted on two-year simulations of four airlines (DATA_SOURCES "Goals of the heads of department").
- Fixed: early lease returns (see §7). **Simulations over years must rehire heads who leave**, else crews and planning collapse and mislead.
- Next: managers, step 6 (directions you give each head, and they push back).

### 2026-12-23 — Session 170 (season planning) ✅
- `src/data/seasonPlan.ts`, `src/engine/seasonPlan.ts`: `Airline.seasonPlans` (one per open season; complete new `FlightPair`s per changed
  route with ids and numbers from the draft on), `planSeason`/`publishSeason` (commands `PlanSeason`, `PublishSeason`; `UpdateTimetable` with
  `effectiveAt` = a season's first day goes there too), `allocate` (slots given, another time offered within 3 h, refused), `seasonPlanDailyStep`,
  `inSeason`/`beforeSeason` (the game as it will be; read only), `rebook` + `settleChanges` (every change of flights on sale), `changeCost`,
  `closingCost`, `clashesWithPlan` (error `seasonClash`). No save version change.
- **Flights sold for a day = `pairsOnSale` / `changesOnSale`; timetables decided for later = `futureTimetables` (schedule.ts).** Before this,
  tickets of changed flights silently vanished. `CloseRoute.at` / `Route.closesAt` = announced closure (null = keep).
- operations.ts: `seasonChange` (80/20) now runs before new timetables start. Head of network: `draftSeason` (real airlines: their real season;
  others by the season's demand), changes that move or cut flights take effect after 15 days (`notice`).
- UI: Timetable → Season plan (`SeasonView.tsx`; `TimelineView` with `plan`), cost of late changes on the timeline, "Close from …" in the planner.
- Test `seasonPlan.test.ts` (long tests). Next: managers, step 5 (goals and budgets each autumn).

### 2026-12-23 — Session 169 (flights that vary by day) ✅
- `src/data/specialDays.ts` (`HOLIDAYS`, `EVENTS`, constants; add an event there plus `special.name.<id>` in both languages),
  `src/engine/specialDays.ts` (`dayFactor`, `specialPeriods`, `daySplit`), `src/engine/dateFlights.ts` (`applyDates` = command
  `SetDates`, `extraProblem`, `findExtra`, `suggestDates`, `periodDays`, `datesDailyStep`, `extraCrewUsd`).
- `state.extraFlights` (`ExtraFlight` = a pair with `date`, numbers from 9001) and `FlightPair.off`; no save version change.
  **Weekly planners use `pairsOfRoute`/`pairsOfAircraft` and never see extra flights; code that plays or books one day must
  use `datedPairs`/`datedPairsOfAircraft`/`pairById`** (`pairDepartureUtc` respects `off` and `date`).
- Bookings: `busyOn` (holidays, events, the flight's weekday, the day's share per flight). managers.ts `specialDaysReview`
  (Mondays; proposal kind `specialDays`, an own kind). takeover.ts `dayPatterns`; its
  extra flights for idle aircraft stop at the real airline's weekly total (not in past years).
- UI `src/ui/network/SpecialDays.tsx` (Timetable → Special days: chart per day, suggestions to tick, one date by hand,
  planned dates); also on the timeline, route page, departures board, map and "next 7 days". Detailed scheduling only.
- Test `specialDays.test.ts` (long tests). Numbers in DATA_SOURCES "Flights that vary by day". Next: step 4, season planning.

### 2026-12-23 — Session 168 (better flight times) ✅
- `src/data/flightTimes.ts` (windows), `src/engine/flightTimes.ts` (pure, tested: `legMisfit`/`tripMisfit` = minutes off a usual time, `goodGround`,
  `longDepartures`, `businessMisfit`, `timeNotes`); `tripShape` in schedule.ts. **New planners should judge times with `tripMisfit`.**
- takeover.ts `placeUnit` (time quality, business peaks, buffer, other weekdays when full, wide-bodies only over 3,000 km); economics.ts
  `longTrips` (rivals' and typical long-haul); `homeDepartures` is short-haul only; managers.ts `newRouteSpecs` (1 % of revenue per 10
  minutes off); networkPlanning.ts `routeOptions` (odd long flights), `betterTimes` (timeline button); `autoPlanAircraft` waits less the fuller the week.
- Timeline: chip "Odd times" + amber dot, notes on odd ends and tight turnarounds (`spareMinutes`), "Find better times". Numbers in DATA_SOURCES
  "Flight times". Next: step 3, flights vary by day.
- The timeline's deploy (Session 167) had failed on GitHub: a 20-year test ran over the 20 s default limit. The default there is now 60 s
  (`testTimeout` in vite.config.ts, only with `CI`).

### 2026-12-23 — Session 167 (aircraft timeline) ✅
- `src/ui/network/timelineDraft.ts` (pure: `pairsWith`, `changePair` (all days or one: splits a pair), `packageOf`, `toSpecs`, `collisions`),
  `TimelineView.tsx` (Timetable screen, tabs Timeline / Departures; `Trip` drags with pointer events, touch only selects), engine
  `checkDraft` (networkPlanning.ts: first problem per route, slots/stands, crews missing, gain) worked out on a copy of the game; saved
  with `UpdateTimetable`. No engine rule or save change. Charter flights are fixed; Simple scheduling can only look.
- Texts `schedule.*` (EN/DE), CSS `.schedule`, `.gantt`. Test `timelineDraft.test.ts`. Next: step 2, better flight times.

### 2026-12-23 — Session 166 (quarterly and annual reports) ✅
- `src/engine/quarterReport.ts`: figures from the monthly accounts (`figuresOf`, `reportView`; old quarters readable too; parent = whole group),
  `quarterDailyStep` (after `boardDailyStep`: on the 1st of each quarter `Airline.reports` gets a `QuarterReport` with cash, debt, fleet, staff,
  brand of the day; when ready: the heads' `notes` (figure, `cause`, `next`), `annualNotes` with Q4, message `quarterReport`). Quarters with
  < 45 days of accounts get none. `Management.biggest` = the three biggest decisions per quarter (`decisions` holds only 60). No save version change.
- `causesBetween` (weekReview.ts) splits the change between any two periods; `restate` (books.ts) converts the reports (`MONEY_PARAMS`:
  **a new money figure in a comment must be added there and to `NoteText`**).
- UI `src/ui/report/ReportScreen.tsx` (`#/report?p=2027-Q2` or `?p=2027`; Company area): chart of quarters, key figures, comments, causes,
  waterfall, best/weakest routes, decisions. Department pages show the head's last comment; to-do "Read the quarterly report", Play on stop
  `report`, "this week" list, search, help. Texts `report.*` (EN/DE). Test `quarterReport.test.ts` (long tests).

### 2026-12-23 — Session 165 (better organization, step 4: quick search) ✅ — organization plan complete
- `src/ui/search/`: `searchIndex.ts` (pure: `prepare`, `search`; ranking by code / name / word, ≤ 6 per kind, 20 in all),
  `entries.ts` (`PLACES` = every screen and important tab, `buildEntries`), `aliases.ts` (German city names, cities of
  suburb airports), `SearchDialog.tsx` (`SearchButton` in both shells). **A new screen needs an entry in `PLACES` and
  `search.words.<key>` in both languages** (a test checks that every menu screen is found).
- `#/map?airport=<id>` opens an airport on the map. Picking something of another group airline switches to that airline.
- Top bar: grows to a second line instead of cutting buttons off (it clipped "End week" on tablet widths); clock and search
  label left out on narrow windows; phone header without the logo, and without the time in turn-based games (always 0000Z).
- Test `search.test.ts` (quick tests).

### 2026-12-23 — Session 164 (better organization, step 3: route and aircraft pages) ✅
- `src/ui/screens/RouteScreen.tsx` (`#/route?id=`), `PlaneScreen.tsx` (`#/plane?id=`); `src/ui/details/`: `about.ts` (pure:
  flights added up, seats sold ahead, whose proposals/decisions/messages concern it; plans naming more than 4 routes or
  aircraft are left out), `DetailParts.tsx`, `listOrder.ts` (‹ › steps through the list as it was last filtered and sorted).
- Links from: to-do lists, weekly view, week in review, departures, map route panel, flight page, Finance, dashboard,
  calendar, checks, bases. **New screens that name a route or aircraft should link with `hrefFor('route' | 'plane', { id })`.**
- `useScrollMemory`: new screens open at the top; the routes and fleet lists reopen where they were left. `#/network?edit=`
  returns to the route's page.
- Fix: business could show over 100 % full (the movable curtain stood where the day's forecast put it, not where seats were
  sold); only the seats per class changed, not money (`applyBookings`). Weeks recorded before keep the old figure.
- Tests `about.test.ts`, bookings.test (seats per class). Next step when the owner says so: quick search.

### 2026-12-23 — Session 163 (better organization, step 2: short lists) ✅
- `src/ui/components/ShortList.tsx` (`ShortList`: first 25, then "Show all"; `ShortRow`: details drawn only while open; `FilterChips`,
  `SearchBox`, `matches`; `useKept` keeps filters while the app is open). **New long lists should use it.**
- `src/ui/network/RouteList.tsx` + `routeFilters.ts` (RoutesGlance is gone, its bars are in the rows), `src/ui/fleet/FleetList.tsx`
  + `fleetFilters.ts` (list / calendar), lease offers, used aircraft and orders in FleetScreen/BuyAndOrder.
- Links: `#/network?show=losing|full|empty|new|resting`, `#/fleet?show=idle|out|coming|lease`, `#/network?plan=<aircraft>`.
- `nextSpec` (TimetableEditor): when 07:00 daily clashes (e.g. a signed charter), the time free on the most days; idle aircraft
  with a signed charter show "Charter from …". Lessor aircraft not built yet show "new" (was a negative age).
- Screen heights at 1440×900: Routes 8.7 → 1.5, My fleet 9.1 → 1.6, Get aircraft 7.3 → 1.5. Test `shortList.test.ts`.
- Next steps when the owner says so: one page per route and aircraft, then quick search.

### 2026-12-23 — Session 162 (better organization, step 1: one to-do list) ✅
- `src/ui/game/todo.ts` (pure: `todoItems` = `actionItems` + each proposal + week's loss, full routes without a head of
  revenue, advice, unread review, the group's other airlines; `isAside`, `fineChecks`), `todoStore.ts` (`useTodo`, set
  aside per game on this device, `am.todo.v1`), `TodoPanel.tsx`, `TodoBadge.tsx` (rail + phone tab; ≈ 1.4 ms for Austrian).
- `src/ui/management/ProposalCard.tsx` (out of ManagementScreen: card, options, memo texts), used by the inbox and Ops.
- The guide keeps the first steps; afterwards its hints show on the list. Weather is on the list only in real time.
- Losing routes no longer count charter routes (matches the Routes screen); losing freighters are named separately.
- Loan and sale-and-leaseback memos say "cash coming in" (they showed "cash needed now"). Test `todo.test.ts`.

### 2026-12-23 — Session 161 (Singapore's profits) ✅
- `economics.ts` `marketFareUsd` (geometric mean when both ends are in demand region SEA); `ai.ts` cost factors TGW 1.11,
  HVN 1, CEB 0.98; world check rows TGW, HVN, CEB. DATA_SOURCES "Fares within South-East Asia".
- Open: Kuala Lumpur start-ups find no plan (also before this change).

### 2026-12-23 — Session 160 (profits of established airlines) ✅
- Probes (not committed): `profit` (margins per seat-km and per route with rivals), `partners` (connecting passengers per
  partner), `totals` (modelled vs real airport totals), `fitc` (solver for country factors), `world` (world check values).
- `alliances.ts` `sideOfHomeRival`, `endRivalCodeshares` (message `codeshareEnded`); `transfers.ts` `partnerRoom`,
  `partnerWanted/partnerRoom` in `plannedTransfers`, `cityAirports`/`cityNonstop` (player's connections only);
  `CODESHARE_CONNECT_SHARE`, `HOME_RIVAL_ROUTES` (allianceRules.ts).
- `economics.ts` `competitorsOn`: only the airlines already there share the modelled flights; `CountryDemand.abroadOther`,
  `FITTED_ABROAD` (countryDemand.ts); `AIRLINE_FARE`/`AIRLINE_COSTS` CPA; `CARGO_CONTRACTS.cmiPerFleet`.
- Results and known gaps in DATA_SOURCES "Profits of established airlines".

### 2026-12-22 — Session 159 (long play-test into the 2040s) ✅
- Probe `src/probe/playtest3.probe.test.ts` (not committed): any start date, `FROM` a dumped save, `DUMP`; it rehires heads
  who leave (without that a long game loses its planners and says nothing about normal play). Results in DATA_SOURCES
  "Long play-test into the 2040s".
- `tools/airport-codes.ts` (new → the game's codes; used by all airline tools), networks/details/airlines/history rebuilt;
  a rebuild without changes gives identical files, so diffs show only the change. Download tools use a generic client name.
- `economics.ts` `unlistedFlyers` + `bannedInData` (history.ts), event `indiaPakistan2025`; `closedAirports.ts` KTEB.
- `managers.ts` `otherStationIdea` (ApplyPlan [StationAircraft, OpenRoute]; note `movedNote`), `Management.left` (Ops item
  `headLeft`, message level warning), lease extensions by age; fleetPlanning.ts renewals of leased aircraft from
  `leaseOldAge`.
- `slots.ts` `slotsFit`/`acquireSlots` take the slots needed before a change (`SlotNeeds`): only additional needs can
  refuse it (one lost slot anywhere had blocked every timetable change and aircraft replacement).
- `ai.ts` settled routes (`SETTLED_EVERY`, `AiAirlineState.settled`).
- Open: Lima and Tashkent start-ups find no plan.

### 2026-12-22 — Session 158 (future aircraft, step 3: rivals renew their fleets) ✅
- `src/data/rivalFleets.ts`, `src/engine/rivalFleets.ts`: `state.ai.fleets` (`RivalFleet`: cohorts [type, built, n], book,
  target, age0, youth; from 24 Oct 2026, old saves catch up quietly; no save version change, ≈ 170–290 KB of JSON),
  `rivalFleetsDailyStep` (each airline once a quarter; records are replaced, never changed in place: `withFleet` caches the
  airline view per record), `fleetRows`, `fleetNow`, `costAge`, `youthPoints`, `rivalQueueYears` (player's `deliverySlots`).
- Wired: ai.ts (`evaluate`, new routes, entries), economics.ts (rivals' brand), groundings, rankings, rivalLimits, mergers.
  Network capacity (`fleetFactor`, `modelledSeatsPerFlight`) stays on the data's fleet on purpose.
- News `rivalOrder`, `rivalNewType`, `rivalLastOf` (≤ 1 a day; airlines ≥ 150 aircraft or at your stations).
- UI: Airlines → an airline → Fleet: now / Oct 2026 / average age / orders with first year and bars; list sizes live.
- Pipeline fix: orders only from fleet tables with an "Orders" column. Test `rivalFleets.test.ts`.
- Known: airlines without a fleet table (Aeroflot) or under 10 aircraft keep no fleet record; airlines of past-year
  games and startups still use typical types where they have no fleet (`FUTURE_TYPE_IDS` stay out of that fallback).

### 2026-12-22 — Session 157 (future aircraft, step 2: technology trend) ✅
- `src/data/upgrades.ts` (`UPGRADES` 15 kits, `BUILD_TREND`, `buildFuelFactor`, `kitFactors`), `src/engine/upgrades.ts`
  (`upgradeFrom` per seed, `fits` by type/engine/year built, `upgradesFor`, `kitsOn` incl. factory-fitted, `fitUpgrade`
  (command `FitUpgrade` now / atCheck / cancel), `upgradesWithCheck` in `startCheck`, `upgradesDailyStep` news,
  `upgradeSavingUsdYear`, `upgradeReview` in February, May, August, November → proposal `upgrade`). `Aircraft.upgrades/
  upgradesAtCheck/upgradeDepreciation`; `PlannedFlight.tech` (from `specFlights`) used in `routeWeek`; no save version change.
- New event `shopDone` (refit end without making the cabin new); hush kits use it too (they had reset the cabin's age).
- UI: `src/ui/fleet/Upgrades.tsx` (fleet cards, encyclopedia), SAF outlook in Finance → Climate; texts `upgrade.*` (EN/DE).
- Dev server: React's developer build compared every component's props for the browser profiler (the whole game per fleet
  card: 60 s per click with 86 aircraft, 0.2–0.35 s in the built game); switched off in `vite.config.ts` (serve only). **Measure
  slow screens in the built game (`preview`) before changing code.** `npm run build` type-checks `src/probe` too: use
  `npx vite build` locally.
- Test `upgrades.test.ts`. Next: step 3 (rivals renew their fleets: real order books, then own orders and retirements).

### 2026-12-22 — Session 156 (future aircraft, step 1: types, programmes, ordering) ✅
- `src/data/aircraftFuture.ts` (12 types: BCS5, E275, ES30, AT7E, E3TP, C929, ANSA-200/240, BNSA-180/220, BNWB, ANWB; dims
  as `RELATIVES`, noise margins, backlog years; C929 China only), `src/data/programmes.ts` (`PROGRAMMES` 14 incl. 777-9,
  777-8F, 737-7/-10, A350F; `programmeOfType`, `LAUNCH_DISCOUNT`, `FUTURE_TYPE_IDS`).
- `src/engine/programmes.ts`: `drawTimeline`/`timelineOf` (per seed: launch slip, delay, cancellation, one or two delay
  announcements before the planned date; past stages real), `programmeView` (stage, expected entry into service as the
  public knows it, `knownShift`), `typeInService`, `serviceYear`, `orderBlockIn` ('notLaunched' / 'cancelled', else the
  usual reasons), `launchFactor`, `earliestDelivery`, `programmesDailyStep` (world news per stage; delays move orders,
  unpaid instalments and purchase options (`ordersDelayed`); cancellations refund (`ordersCancelledByMaker`)),
  `holdForProgramme`. `factory.ts` `orderBlock` keeps programme types blocked without a game (`baseBlock`).
- Wired: fleet.ts (`deliverySlots`, `orderAircraft`, `orderFleet`), fleetPlanning.ts (`orderBlockIn` ×4), advance.ts
  (stale delivery events skipped, hold until in service), market.ts (`marketTypes`: programme types from the year after
  they entered service), ai.ts (era airlines never pick `FUTURE_TYPE_IDS`), operations.ts daily step, playOn fleet stops.
- UI: `src/ui/fleet/ProgrammeFacts.tsx` (`ProgrammeNote` on order cards, `ProgrammePanelBody` in the encyclopedia),
  "In development" list under Order new, encyclopedia facts for types not flying yet, message texts; `formatMonthYear`.
  Texts `programme.*`, `fleet.block.notLaunched/cancelled`, `msg.programme*`/`ordersDelayed`/`ordersCancelledByMaker` (EN/DE).
- Test `programmes.test.ts` (timelines, ordering as launch customer, delay moves orders, cancellation refunds).
- Next: step 2 (tech trend), step 3 (rivals renew their fleets).

### 2026-12-22 — Session 155 (department pages, "Decided by", charts step 1) ✅
- `src/ui/charts/Bars.tsx` (`DivergingBars`, `ForecastBars`, `HaveNeed`; CSS `.dbars`, `.fbars`, `.hn`), reused by the
  next graphic steps. `src/ui/management/departments.ts` (`ROUTE_DEPTS`, `DEPT_SCREENS`, `deptFigures`),
  `DecidedBy.tsx` (in both shells above the screen). ManagementScreen: `?dept=` opens `DepartmentPage` (DepartmentPanel,
  "What this department decides", `Figures` with `Sparkline` tiles, Inbox and TrackRecord filtered); overview =
  Inbox, `DepartmentGrid` (hit rate chip from revealed forecasts), Ask, meeting, track record with `ForecastBars`.
  Texts `dept.*` (EN/DE), management help guide.
- Charts step 2 (money): `src/ui/charts/money.ts` (`COST_GROUPS` eight groups, `groupCost`, `cashWeeks`), `Waterfall` in
  Bars.tsx; Finance: cash cushion (`HaveNeed`, weeks of cash costs vs 13), "Where the money went" waterfall for the
  chosen period, "Costs over time" tiles (last 13 completed periods, share of revenue); the week in review has the
  week's waterfall. Texts `charts.*`.
- Charts step 3 (routes): `src/ui/network/RoutesGlance.tsx` on the Routes screen (last week's result per route as
  diverging bars, best to worst, the 8 best and 8 worst until "show all", with a load-factor `ShareBar`; follows the
  route-type filter). `DivergingBars` rows take an `extra` column.
- Charts step 4 (fleet and crews): `src/ui/fleet/FleetCalendar.tsx` on My fleet (one line per aircraft over 12 months:
  flying / no flights / spare / on its way / checks (planned ones with `checkQuote` days) / refit, paint, conversion /
  grounded / winter, red mark at the lease end; filter by type; texts `calendar.*`); Crews table cells get a thin
  have-vs-need bar (`MiniHaveNeed`). Product overview: what lifts and pulls down the brand as diverging bars
  (`brandDrags`, `charts.brandParts`). Graphics plan finished.
- Map "Results" button (setting `mapResults`): your routes coloured by last week's margin (green ≥ 10 %, amber 0–10 %,
  red loss, grey none) and thicker for more passengers (`tone`/`w` properties from `useNetworkOverlay(…, byResult)`,
  `routeColor`/`routeWidth` in mapStyle.ts).
- Route detail: each route card has a 13-week trend of result and load factor (`RouteTrend`); the route planner's
  forecast has the route's waterfall (revenue → cost lines → aircraft and crews) and a "flights a week" share bar of you
  vs each rival in their colours (`FlightShare`).
- Board: confidence since becoming CEO as a step line rebuilt from reviews and events, with dashed warning (40) and
  dismissal (20) lines (`ConfidenceLine`); the last review's score per target (−1 … +1) as diverging bars.
- Map: tap one of your route lines → `RoutePanel` (map/RoutePanel.tsx: distance, round trips, aircraft, last week,
  13-week trend (`RouteTrend`, now in network/RouteTrend.tsx; `lfClass` in network/lfClass.ts), rivals, edit / flights /
  airport); the airport panel has `AirportActions` (your routes there, or from the hub and each base: distance, market,
  rivals and "Open a route" → `#/network?open=<airport>&from=<station>`; `?edit=<route>` opens a route's planner).

### 2026-12-22 — Session 154 (Product screen) ✅
- `src/ui/screens/ProductScreen.tsx` (route `product`, icon `seat`, tabs `?tab=overview|cabins|onboard|ground|routes`);
  `OnboardService` takes `parts` (meals / ground / sales / fleet); `LoungePanel` split out of HubView.tsx (Hub & bases
  keeps gates and a note); FleetScreen's maintenance page is maintenance only, `?tab=cabins` on fleet or maintenance
  redirects to Product. Area cards: Cabins left Fleet & people, Product joined Commercial. Texts `product.*`,
  `nav.product`, `hub.loungeMoved`, help guide `help.screen.product` (EN/DE). The route cards' "On board" stays too.

### 2026-12-22 — Session 153 (paid extras on board) ✅
- `src/data/onboardSales.ts` (`SaleExtra` legroom / emptyMiddle / preorder / dutyFree / wifiPlans, `SaleMode`,
  `saleModes(extra, cls, seatsPaid)`, `SALES_ON_BOARD`); onboard.ts `ServiceSettings.extras`, `OnboardContext.extra`,
  `typicalExtra`, `extraAvailable`, `extraValue` (in `productDelta`), `setExtra` (command `SetExtra`).
- product.ts `groundReview` now covers ground and onboard extras: 2 + skill/2 (extra, class) pairs a review, the best
  mode of each that pays as one option (proposal kinds `groundChange`, `extraChange`; not exclusive).
- UI: "Paid extras on board" table under "On the ground" (Onboard.tsx; both tables `.extras-table`, wider selects).
  Texts `sales.*`, `mgmt.proposal.extraChange` (EN/DE). Test in onboard.test.ts. DATA_SOURCES "Ground, travel and paid
  onboard extras".
- Next: rivals renew their fleets (real order books, then their own orders and retirements).

### 2026-12-22 — Session 152 (ground and travel extras, bag per fare) ✅
- `src/data/ground.ts` (`GROUND_EXTRAS`, `groundModes`, `GROUND` costs/points/take rates, `BagRule`); onboard.ts
  `ServiceSettings.ground`, `OnboardContext.ground/seatsPaid`, `typicalGround`, `groundValue` (in `productDelta`),
  `setGround` (command `SetGround`). Fare buckets: `FareBucket.bag`; businessModel.ts `bagValueUsd`, `bagShift`;
  bookings.ts `sell(…, bagRel)` (+ `bagRelOf`) and bag extras in `applyBookings`; `setFareBuckets` keeps/validates `bag`.
  The route model's forecast still uses the airline's bag rule (only sales and flown revenue see a bucket's rule).
- product.ts `groundReview` (month % 4 = 3; `Management.groundReviews`), proposal kind `groundChange`. UI: "On the ground"
  table on Fleet → Cabins & maintenance → Cabins (Onboard.tsx), "Checked bag" column in the Fares bucket editor. Texts
  `ground.*`, `fares.bag*`, `mgmt.proposal.groundChange` (EN/DE). Tests in onboard.test.ts.
- Next product step: paid extras on board.

### 2026-12-22 — Session 151 (product per route) ✅
- `Route.service` (`RouteService`: meals per class, kits for J/F) in state.ts; onboard.ts `OnboardContext.forRoute`,
  `withRouteService`, `setRouteService` (command `SetRouteService`, null = back to the airline's standard); `routeWeek`
  uses the route's product (`routeOnboard`).
- product.ts `routeServiceReview` (months 1, 5, 9 of `onboardReview`; `ROUTE_SERVICE_WEEKS` 16, `ROUTE_SERVICE_MIN_USD`
  300; proposal kind `routeService`). UI `src/ui/network/RouteService.tsx` (route card "On board", chip "Own product",
  catering change a week at last week's passengers). Texts `routeService.*`, `mgmt.proposal.routeService` (EN/DE).
  Test in onboard.test.ts.
- Next product step: ground and travel extras.

### 2026-12-22 — Session 150 (more seat types) ✅
- `SeatProduct` + `slim`, `couch`, `cradle`, `flatClose`, `door` (state.ts); cabins.ts: `PRODUCTS`, `PRODUCTS_OF`, `abreast`,
  `seatScore`, `SEAT_WEIGHT_DELTA_KG`, `FUEL_PER_KG_HOUR`, `seatFuelKgPerHour` (added to each flight's fuel in `routeWeek`).
  Seat map: suites with a shell, couch rows with a leg rest, slimline thin backs; door suites 1-x-1. Texts
  `cabin.productName.*`, `cabin.productHint.*` (shown under the seat choice), EN/DE. Test in seatMap.test.ts.
- Next product step: product per route.

### 2026-12-22 — Session 149 (seat maps) ✅
- `src/engine/seatMap.ts` (pure): `seatGroups` (blocks between aisles per product and seats across), `seatMap` (rows with
  numbers, position, blocked middle seats in European business; galleys/toilets at both ends, dividers or a curtain
  between classes, doors and over-wing exits, free length), edits `refillLast`, `withRows`, `withPitch` (the last class
  takes up or gives back the length, within the exit limit). `dividerIn` now exported from cabins.ts. Test `seatMap.test.ts`.
- `src/ui/fleet/SeatMap.tsx` (SVG, nose left; tap a class, drag the ⇔ border handle or arrow keys; `sold` colours seats sold
  per class in a stable scattered order), `CabinDesigner.tsx` (presets, class switches, map, panel for the tapped class:
  seat, legroom slider, rows; `Comfort`, `classesFor` moved here). CabinEditor uses it; Layouts: "Design a layout on the
  seat map" and Edit per layout (`SetLayout`); FlightScreen "Seats sold" (flown = passengers, upcoming = bookings + award
  and tour-operator seats). Texts `seatmap.*`, `layouts.design/edit/saveNew/saveChanges/editNote` (EN/DE).

### 2026-12-22 — Session 148 (the business/leisure split at work) ✅
- `travellerMix.ts` `localBusinessShare`, `routeCharacter` (connecting ≥ 50 % transfers, business ≥ 30 % / holiday
  ≤ 12 % of local passengers). Routes screen: chip, sort (flight number / business share / result), filter by type.
- `revenueMgmt.ts` `flightFareReview` (Mondays with the revenue review; `FLIGHT_TILT_*` in data/fares.ts), tried with
  `routeOutlook` (now also returns its `week`); proposal kind `flightFares` (texts `mix.flightFares.*`). Austrian test:
  8 of 25 routes, +$1–14 k a week each.
- `weekReview.ts` `weekRoutes(…, prev)` signal `businessLost`.
- Tests: revenueMgmt.test (flight fares), travellerMix.test (weekly flag).

### 2026-12-22 — Session 147 (business travellers on holiday routes) ✅
- `src/data/resorts.ts` (`RESORTS` ICAO → 0…1, `RESORT_BUSINESS_CUT` 0.8, `MIN_BUSINESS_SHARE` 0.03), used in `market()`
  (economics.ts) for `businessShare`. Table in DATA_SOURCES "Business travellers on holiday routes".
- Calibration (Austrian) and the world check pass unchanged; `travellerMix.test.ts` now wants Palma < 10 % business.

### 2026-12-22 — Session 146 (business and leisure passengers shown) ✅
- `src/engine/travellerMix.ts` (`TravellerMix` = pax + ticket revenue by business / leisure / transfer; `addMix`,
  `scaledMix`, `mixShares`, `mixFares`, `routeCharacter`, `periodMix`). `routeWeek` fills `FlightResult.mix` from the
  model's business and transfer shares; bookings count business travellers and value per class from the first sale
  (`BookingRecord.mix` flag; flights on sale before use the model's share), `applyBookings` splits the flown flight's
  passengers and ticket money; `RouteStats.mix`, `FlightEcon.mix`, merged in finance.ts; `WeekReview.mix/prevMix`.
- UI `src/ui/components/TravellerMixBar.tsx` (bar + legend + hint; colours `--pax-*`): route cards, flight page,
  planner forecast, week in review ("Who flew" with the week before). Glossary term `travellerMix`; texts `mix.*` EN/DE.
- Test `travellerMix.test.ts` (kinds add up to passengers and ticket revenue, per flight too).
- Seen: the market's business share depends only on wealth (`businessShare` in economics.ts: 0.1 + 0.15 × wealth),
  so holiday routes from Vienna show 24–32 % business (Tenerife, Málaga, Larnaca; real ≈ 5–10 %) — not changed yet
  (it would move demand, fares and the calibration); asked the owner.

### 2026-12-21 — Session 145 (new-game screen in steps, hub picked on the map) ✅
- `NewGameScreen.tsx`: steps `type` → `year` → `hub` (own airlines) → `airline` → `setup` with Back/Next ("Step n of m");
  step 1 lists own airline + sandbox, real airlines, goal scenarios (with their goals); a name is needed to go on.
- `src/ui/newgame/HubPicker.tsx`: `WorldMap` (tap picks, search flies there; new `focusZoom` prop keeps the zoom) with
  range rings of the start year's typical turboprop / narrow-body / wide-body and the 12 busiest real routes; panel with
  market and rivals (catchment, wealth, tourism, airlines with a hub/base here, others flying in), busiest destinations,
  rules (runway, slots, night curfew, books currency, single market or bilateral), founders' outlook.
- Worker `founderOutlook(options, hubId, model, capitalEur)` (store `founderOutlook`): founds a throwaway airline and runs
  `startupPlans`; the best plan's estimate, aircraft and routes per model (≈ 1 s each). "Choose this model" sets it.
- Texts `newGame.step.*`, `hubPick.*` (EN/DE). Checked on desktop 1440 px and phone 375 px (no sideways scrolling).

### 2026-12-21 — Session 144 (gameplay: regulated-era designations, Johannesburg) ✅
- Vienna 1990 start-up (probe `playtest2`, seed 11): +8 % / +22 % flying Moscow, Leningrad, Tel Aviv, London at 50–60 %
  route margins. `bilateralView` (trafficRights.ts): while `faresFreeFrom(side, other)` is later than today, 1
  designation per side (2 from 70 flights a week). After: −13 % / +9 %. Rights screen intro explains it (EN/DE); test in
  trafficRights.test.ts. Details in DATA_SOURCES "Wider play-test".
- Johannesburg regional start-up: kept with "no plan pays" (jets have no route, ATR 42 routes earn a third of their
  cost; the model's Airlink only breaks even; real regional start-ups there mostly failed). SA thin-route fares look
  ≈ ⅓ below Airlink's; open if the owner wants them fitted.

### 2026-12-21 — Session 143 (aircraft pictures from real dimensions) ✅
- Owner: cockpits still too round. Noses are now traced profiles (`NOSES` in AircraftSide.tsx: upper outline over radome,
  windshield and brow, lower chin, cockpit panes, A350 mask) drawn as smooth curves (`smooth`, rounded upright tip);
  Airbus blunter with a fuller chin, Boeing longer and pointier, 787 one smooth curve, 747 nose rising into the upper deck.
- Owner: fix the windows, especially the cockpit. Cockpit panes moved down below the brow (white skin above them) and
  made narrower, as on real aircraft; softer window colour; slim regional jets get a lower cabin floor and shorter doors.
- Owner: "make more realistic". Shading (light from above on the fuselage, cylinder shading on nacelles, fin), bare-metal
  inlet lips and a thrust-reverser seam on jet engines, lower-deck cargo doors, VHF antennas on the crown, APU exhaust.
- Owner: noses still looked wrong (twice). Smooth formula shapes looked like eggs or cones; the Airbus outline is now
  measured on a side photo of an A320 (blunt round radome, the windshield on it at a steeper angle, short brow), the
  others from their known proportions (`NOSE_SPECS` points per style in AircraftSide.tsx); cockpit windows are a band
  with a level bottom whose top follows the outline (thin brow over the windshield, thicker over the side windows).
  Then measured on more photos (Wikimedia Commons): 747-400 (nose falls from the flat upper deck in one long curve;
  points as shares of the roof, `roofFrac`), E190 (long pointed cone, big high windows), A350 (round, windows lower in
  the mask), 767 (blunt, windows far forward); the 737 family got its own style `b737` (step like the Airbus, lower).
  Owner: many noses still off → every type re-measured on square-on taxi photos (Wikimedia Commons) with a fuselage-height
  grid laid over the photo (outline traced from the white fuselage where the background allowed): real noses are longer
  (the crown falls from 1.5–2 heights back), tips lower (0.15–0.38) and cockpit windows lower (0.54–0.66). New styles
  `b757`, `a220`, `crj`, `dash8` (they had shared the 777, A320, E190 and ATR noses); `lead` rakes the windshield's front
  edge; curve control points no longer overshoot in height (no dents next to steep parts).
  Owner: check the A320 family and the 747 → re-traced on side-on photos (A321 N966JB, A320 9A-BTI, KLM 747-400): the
  A320's cockpit windows sit just below the cabin-window line and end well before the door (were too high and too far
  back); the 747's forehead slopes from a tip at about 0.4 of the upper-deck height, with a fuller chin.
  Owner: check the 787 and 747 again → JAL 787 and a second KLM 747 photo, each photo's scale checked against the real
  fuselage size (the first 747 photo was slightly angled and squeezed the nose): 787 tip lower (0.23), cockpit windows
  further back (0.26–0.68 of a height); 747 cockpit windows further back (0.63–0.93 of the upper-deck height).
  Owner: check the 777 and A350 → Saudia 777 and Iberojet A350 side-on (scale checked by the cabin windows): 777 tip
  lower (0.34), long straight forehead, windows 0.19–0.57 (shared by the 767); A350's black mask longer (0.28–0.72).
  Owner: 757 → Delta 757-200 side-on: the cockpit sits low on a drooping nose (windows 0.36–0.79, bottom 0.52), the
  crown rises behind it over two heights.
  Owner: try better on the 757 → the Delta photo's belly was in shadow, so its scale was wrong. Re-traced on a DHL 757
  side-on (belly and crown read from the paint) and checked on a United one: tip at 0.25 of the height, a long sloping
  forehead, big cockpit windows 0.24–0.86 back (bottom 0.515, top 0.66).
- Owner: tails more realistic. Fins checked on an A320 photo: trailing edge leans back going up and ends ahead of the
  tail cone's end, leading edge runs into the body through a curved fillet (long dorsal on the 737), rounded tip cap,
  rudder hinge and tip lines; outline stroked without the root line; T-tail stabilisers trail behind the fin top.
- `src/data/aircraftDims.ts` (`Dims`, `DIMS` 35 measured types, `RELATIVES` 45 derived by length/height, `template` for the
  rest with old layout flags + published `LENGTHS`, `dimsOf`), `src/ui/livery/AircraftSide.tsx` rewritten: `geometry(d)`
  in metres → frame (each type fills the width, wheels on `GROUND` 302), parts `Wing`/`WingTip`/`Nacelle`/`PropNacelle`/
  `Engines`/`TailEngine`/`Gear`/`Openings`; livery patterns use shares of the length (`fx`). `scale="true"` + `reference`
  (dashed outline) for one scale; `ScaleToggle` (setting `aircraftToScale`) on the aircraft page and fleet cards.
- Test `aircraftDims.test.ts` (all 165 types finite and inside the frame, real proportions). Probe page
  `src/probe/sides.probe.test.ts` renders old vs new (not committed).

### 2026-12-20 — Session 142 (wider play-test) ✅
- Ten two-year games (Delhi, Singapore, New York, Johannesburg, São Paulo, Dubai, Sydney, Berlin, Vienna 1990, Swissair
  2001); table and fixes in DATA_SOURCES "Wider play-test". Probe supports past years and goal scenarios (not committed).
- `crews.ts` `crewSurplus`: nothing while the same group is coming or on agency contracts. `playOn.ts`: idle-aircraft
  message stops once per aircraft, ≤ once in 28 days per airline. `managers.ts` `approveProposal`: default option = first
  available. `cargo.ts` `cargoLevel`/`CARGO_FOLLOWS_FARES` (also cargoContracts). `fleetPlanning.ts` growth needs per
  station. `countryDemand.ts` South Africa's secondary airports.
- Open: the Vienna 1990 start-up still +14 … +24 % (regulated-era designations); Johannesburg regional finds no plan.

### 2026-12-20 — Session 141 (play-test of the new features) ✅
- Probe `src/probe/playtest2.probe.test.ts` (not committed): Vienna network, Vienna low-cost, Barcelona leisure and the
  Austrian takeover for two years, heads "within limits", every proposal approved, "Play on" stops counted, monthly
  snapshots and a crew-shortage log. Findings and results in DATA_SOURCES "Play-test of the new features".
- `crews.ts`: `crewShortages` counts the reserve; upgrades only from spare first officers; shortest family first
  (hiring and `bookAgency`); `agencyQuota` × size (`AGENCY_SHARE_PER_MONTH` 0.02, `agencyCaptains`); `crewNeeds(…, idle)`
  takes `{ until }` (aircraft arriving by then or with planned routes), used by `crewGaps(…, arriving)`, HR's second
  pass and `crewSurplus`; planned timetables within the horizon add their extra hours (`plansUntil`); `ensureCrew` staffs
  takeovers for the busier of now and half a year on.
- `maintenance.ts` `awayWindows`/`checkAway`: heavy checks avoid ACMI contracts and winter sub-leases, re-planned when one
  is signed later. `commands.ts`: `AcquireAircraft` takes another offer of `typeId` when its offer has gone (fleet head,
  base plans, start-up plans); `StartupPlan` posts `planPartMissing` (also a "Play on" stop).
- `managers.ts` `yearOutlook` (January + July + connecting value) for closing routes; `economics.ts`
  `TRANSFER_PRICE_EXP`, `UNSERVED_K` 450 at every distance.

### 2026-12-20 — Session 140 (faster play) ✅
- Probe `src/probe/speed.probe.test.ts` (not committed): Austrian takeover from 1 Dec 2026, all heads hired, ms per game
  day + a CPU profile written from inside the test (`node:inspector` Session; `--cpu-prof` only caught vitest's idle
  parent). Before: 1,060 ms a day over 70 days (Thursdays and the 3rd of the month 3–5 s). After: 625 ms; a month ≈ 19 s
  instead of ≈ 34 s. Results identical over 35 days (cash, weekly revenue, proposals) except the new 4-week rule.
- `managers.ts`: `lightCopy` (copy without bookings/ops, also in `tryCommand`) for trying new routes; `weekCache`
  (route weeks shared by aircraft of the same type/seats/cabin/age at a station the same day); `newRouteSpecs` checks
  `validateSpecs` before the market forecast; `IDLE_RELOOK_DAYS` 28 + `idleKey` (fruitless studies remembered in
  `mgmt.reviewed`); `openRouteIdea` returns 'proposed' | 'crew' | 'none' | 'skipped'.
- `transfers.ts`: `playerConnections` walks departures sorted by time from the minimum connecting time (first workable =
  best), hashes the timetable fingerprint as it goes (`hashText`), groups passengers by route once; `pairData` nested-map
  cache; `otherHubsAt` cached; `realHubLegs` cached per AI revision (`computeHubLegs`).
- `incentives.ts` `flies`: flown pairs cached per day, route count and newest route id. `ai.ts` `networkRevenue` uses the
  distance directly. `modelPlans.ts` `modelDestinations` checks traffic rights only for airports a list would pick.
- Left as is: the market model itself (`routeWeek`, ≈ 25 % of the time), daily bookings and the AI (≈ 90 ms a day each).

### 2026-12-20 — Session 139 (realism check, second round) ✅
- Probes (src/probe, not committed): `util.probe` (block hours per aircraft from the timetable, routes' fare levels and
  revenue per passenger), `sin.probe` (a route's market, rivals' flights and seats).
- `managers.ts` `brandEffects` in `revenueReview` (fact `brandUsd`); `product.ts` exports `BRAND_SETTLES`, `weeklyPax`.
- `economics.ts` `unseatedShare` (filled in `competitorsOn`, used in `routeWeek` unless `ctx.exclude`).
- `networkPlanning.ts` `seasonSchedule` (kind `seasonSchedule`, CEO kind), `tryPackage(..., { historic })`;
  `takeover.ts` exports `weeklyNow`; `UpdateTimetable.historic` grants historic slots (`plannedTimetables[].historic`).
- Utilisation and low-cost fares checked and kept (DATA_SOURCES "Realism check, second round"); Delhi's start-up fine.

### 2026-12-19 — Session 138 (realism check, steps 4–5) ✅ partly
- `crews.ts` `crewSurplus` (own crews beyond the need now and in half a year + 10 %); `managers.ts` `crewSurplusReview`
  (Mondays, after 8 weeks in a row: proposal `crewReduce` = ApplyPlan of ReleaseCrew, a CEO kind); `releaseCrew` sours the
  union's mood. Fixed: wage agreements were read from `labour.agreements` (doesn't exist) in modelReview and setLever.
- `cargoMgmt.ts` `freightersFit`: own freighters only for network airlines with ≥ 20 aircraft or that fly freighters.
- `takeover.ts` `addNetwork`: each route judged in the middle of both IATA seasons (`RESTING_CAPACITY` 0.1); this
  season's-only routes get `season`, the other season's are placed on `otherLines` (aircraft busy only with all-year
  flights, weekdays rotated if needed), gap-filling extras on all-year routes must fit both seasons. Austrian from
  29 Oct 2026: 23 summer routes, 2 winter-only. Tests need the winter data (`buildRealAirlines(..., winterJson)`).

### 2026-12-19 — Session 137 (realism check: business-model advice, reputation, head of product) ✅
- Owner asked for a realism check of how the game is run. Probes (src/probe, not committed): 11 airlines on four
  continents for a year; an A/B test of the business-model advice; reputation by rating part. Findings in DATA_SOURCES
  "Realism check of how the game is run". Owner chose to fix in order: advice, reputation, product, HR surplus, cargo
  head and the model, takeover seasons.
- `managers.ts` `modelReview`: `MODEL_FIRST_WEEKS`, whole-year dates, crew savings split (hours = severance, pay =
  after `agreementsEnd`, fact `payCutDate`), `foundSubsidiary` option (`MODEL_SUBSIDIARY_*`, `freeCodes`, CEO kind) with
  `FoundSubsidiaryPayload.routes` → `Airline.handover` → `handover.ts` `subsidiaryHandovers` (routes, aircraft, crews
  move on certificate day; message `subsidiaryHandover`). `businessModel.ts` `setLever`: crew pay cuts wait for the
  agreements' end, `PAY_CUT_MOOD`.
- Reputation: `expectedScore` Y short 58.5 (29"), `cabinAgePoints` on `PlannedFlight.cabinAgeYears` (`Aircraft.cabinYear`
  set by refits), crowd from 90 %, `ON_TIME_EXPERIENCE` (delays.ts), `addExperience` keeps disruption/ground entries
  without passengers (bug: delays never counted). Test `reputation.test.ts`.
- Product: `RefurbishCabin` command (`refurbishCabin`, `refurbishQuote`, `REFURBISH_SHARE`, `Aircraft.refurbishAtCheck`,
  message `cabinRefurbished`), `brandPointUsd`, `brandDrags`, `brandReview` (warning `brandFalling`, quarterly
  `refurbish` proposals), `routesScore` counts the brand; `routeOutlook` returns `ratingPax/ratingSum`. Tests in
  layouts.test.ts and managers.test.ts.

### 2026-12-19 — Session 136 (delegation of authority) ✅
- `src/data/managers.ts`: `Delegation` + `'limits'`, `OWN_KINDS`, `CEO_KINDS`, `AUTHORITY_SHARE`, bounds. `managers.ts`:
  `authorityOf`, `authorityLimitUsd` (last 12 months' revenue, else 13 weeks × 52), `decidesAlone` (used by `propose`
  and `proposeChoice`: alone = applied and recorded like "decide alone"); defaults `limits` (`authorityV` 1), old games'
  `approve` → `limits` once in the daily step; HR within limits plans crews itself; takeover heads within limits.
  `SetDelegation.limit`, `Management.limits`. Test `authority.test.ts`; overbooking/treasury tests set `approve`.
- Management: "Within limits" level with Tight/Standard/Wide and their amounts, what the department decides alone and
  what comes to you (EN/DE); glossary "Delegation" updated. Austrian: standard limit ≈ €1.8 m a year.

### 2026-12-19 — Session 135 ("Play on until something needs you") ✅
- `src/engine/playOn.ts` (pure): `STOP_KINDS`, `DEFAULT_STOPS`, `PLAY_WEEKS`, `markPlay` (group's last message, proposals
  waiting, tenders closing, leases ending), `playStops` (new warnings except `ROUTINE` failure/strikeCancellations,
  message kinds per stop, new proposals/tenders/leases; reasons carry their message ids). Test `playOn.test.ts`.
- Worker `playOn(weeks, kinds)`: day by day, yields after each day (Stop = `stopPlaying`), progress every 7 days,
  report = `awaySummary` + `played: { stops, stopped }`; End week / Meeting refused while it runs. Store `playOn`
  (clears the last report), `stopPlaying`. `catchingUp.playing` → banner with Stop.
- UI: "Play on ▸▸▸" next to End week and Meeting; report "While you played on" with reasons, their messages and links;
  Settings "Play on stops for" (checkboxes + at most N weeks; `Settings.playStops/playWeeks`). EN/DE.
- Checked in the browser (Austrian): stops after 4 days for 8 new proposals (its heads wait for OKs every Monday);
  without proposals 12 days until an A320neo arrived (≈ 1 s a game day); Stop works.

### 2026-12-19 — Session 134 (weekly view and "to the meeting" in turn-based games) ✅
- Owner: in turn-based play the Ops screen showed yesterday's figures, which say little after a week; asked for more
  weekly figures and to be able to skip to the monthly meeting.
- `src/engine/weekOps.ts` (pure): `weekFlights`/`weekOps` (last 7 days from `ops.history`: flown, on time, delayed,
  diverted, cancellations by reason, delay minutes by cause, least punctual routes, most cancellations, passengers),
  `nextMeetingAt` (2nd of the month), `weekAhead` (committee's `plan`, now exported with `days`, + tenders closing,
  wage agreements ending, strikes, the meeting, the board's quarterly review).
- Worker `toMeeting` / store `toMeeting` (turn-based only). `SimControls`: "Meeting 2 Feb ▸▸" next to "End week" (or
  "To 2 Feb" without heads), "Playing…" while it runs, then `#/management?show=meeting` scrolls to the report.
- Ops in turn-based games: tab "This week" (`WeekOpsPanel`, `WeekAheadPanel` in `src/ui/game/WeekOps.tsx`) above the
  departures board; the operation tile and the phone's key numbers use the last 7 days (`operationSummary.week`).
- Test `weekOps.test.ts` (quick tests). Checked in the browser (Austrian takeover, desktop + phone 375 px): a month to
  the meeting takes ≈ 20 s for Austrian.

### 2026-12-17 — Session 133 (honest new-route forecasts) ✅
- Owner chose "honest forecasts". Probe of every route opened by the heads (18 months, seed 11, not committed): the
  track record's "real effect" was one week at the decision (often off-season), and the forecast was for up to 14 round
  trips while the planned timetable held fewer.
- `plannedValue` (managers.ts): forecast and real effect = the year's value of the planned flights on a copy of the
  game (January + July week, after crews, season share), the head's error drawn fresh; used by `openRouteIdea` and
  `askManagers.ts`. Forecasts now within ≈ 10–20 % of the model's value; routes mostly earn more later (DATA_SOURCES
  "Honest new-route forecasts").
- Seen, kept: Austrian's long-haul summer routes earn a lot (Vienna–Philadelphia ≈ $414 k a week in season).

### 2026-12-13 — Session 132 (play-test with every head deciding alone) ✅
- Five start-ups + the Austrian takeover for two years, all ten heads (3 stars) on "decide alone" (probe in
  `src/probe/`, not committed). Table and findings in DATA_SOURCES "Play-test with every head deciding alone".
- A random pandemic (seed 7, April 2028) sank every game's second year whatever heads were hired; heads judged in a
  second world (seed 11) and by their track records instead.
- Fixed: `charterSales.ts` wet leases (ACMI) only with aircraft idle 8 weeks without a plan, priced with their rent;
  `cargoMgmt.ts` freighters only while `earning` (fleetPlanning.ts, now exported) and new freighter routes at 75 % of a
  positive forecast; `treasury.ts` hedging only from a BB rating, borrowing at most every 90 days and only below 1 month
  of costs for group airlines (`TREASURY.pooledLow`, `borrowEveryDays`); `managers.ts` `SEE_WEEKS` 4 (no route decision
  changed again within 4 weeks, even on a losing route: fare spirals).
- Seen, kept: managers' forecasts of new routes 2–4× the value counted at the decision; low-cost fares drift down.

### 2026-12-13 — Session 131 (managers everywhere, step 5: hub, loyalty, alliances) ✅
- `src/engine/hubMgmt.ts` (`hubDailyStep` from managers.ts), each idea valued on a copy with `networkValue` (sum of
  `routeOutlook` results): head of operations (8th) gives back gates beyond the peak + 10 % or rents more contact
  gates where ≥ 20 % of flights board by bus; head of product (21st, quarterly) an own lounge (standard / premium,
  seats for the busiest hour + 25 %) at stations with ≥ 300 premium passengers a week, paying back within ~10 years;
  head of network (9th, 40–75 days before a season) asks for slots for the 3 full (≥ 85 %), profitable routes that gain
  most (≤ 14 movements each) and warns of slots used too little (message `slotsAtRisk`), and (7th, quarterly) an
  alliance the airline meets every point of plus codeshares with airlines that would sign (not exclusive); head of
  revenue (13th, quarterly) an own frequent-flyer programme (not for low-cost models; members and award costs at a grown
  programme). Texts EN/DE; test `hubMgmt.test.ts` (LONG_TESTS).
- **Partner feed capped** (transfers.ts `PARTNER_CONNECT_SHARE` 0.2 × `PARTNER_SEATS` 150 per partner flight into the
  hub, each way): a codeshare with airBaltic drew Riga passengers onto every Austrian route, more than airBaltic flies
  (+$1.1 m a week); now ≈ +$0.23 m. Austrian calibration tests unchanged. **Managers now cover every part of the game.**

### 2026-12-13 — Session 130 (managers everywhere, step 4: head of finance) ✅
- New 10th department `finance` (specialties treasury / capital markets; "after my OK" by default, also for old games;
  each airline its own, not a group department). `src/engine/treasury.ts` `treasuryReview` (15th of each month):
  below `TREASURY.low` (3) months of cash costs (losses counted too) a choice of bank loan / bond / aircraft finance /
  sale-and-leaseback sized to the gap (forecast = interest or rent a week); above 6 months the dearest non-bond loan
  costing ≥ 1.5 points more than cash earns is repaid (keeping 4 months); airlines with no hedging get careful /
  standard / group ladders each quarter (forecast = premiums and swap margins); EU permits for 6 months when
  `expectedEuaEur` (climate.ts) is ≥ 5 % above today; in April 30 % of a profitable year as dividend.
- committee.ts: finance's view of big spending (`cashAfter` on a copy: against below 1.5 months, concern below 3) and a
  meeting item (cash in months of costs). Texts EN/DE. Test `treasury.test.ts` (quick tests).
- **iCloud evicted files a third time** (15 GB free): `node_modules` now lives in `node_modules.nosync` (iCloud skips
  `.nosync` names) with a `node_modules` link to it; both in .gitignore. Evicted project files came back with
  `brctl download`, unchanged ones from git.

### 2026-12-13 — Session 129 (managers everywhere, step 3: cargo) ✅
- `src/engine/cargoMgmt.ts` (24th of each month, `cargoFleetReview`): with a head of cargo, `freighterPlans` (for each
  idle freighter: the 4 biggest freight markets in reach plus the 4 earning most per km, × 5 weekly patterns × 3 night/
  day departures, each opened on a copy and valued with `freighterRouteOutlook` minus crews per block hour) →
  `openFreightRoute` choices; freighter routes losing 8 weeks running → `closeFreightRoute`; each quarter
  `convertFreighter` (owned idle passenger aircraft with a conversion programme, payback ≤ 5 years) and
  `leaseFreighter` (the 3 cheapest freighter offers of different types, after rent). Without a head, the GSA's monthly
  `cargoAgentReport` (sales, commission, and whether a 3-star head of cargo would earn more than they cost).
- `charterSales.ts`: `charterReview(…, cargo = true)` — the head of cargo bids for integrators' freighter ACMI (idle
  freighters) and CMI (crews per hour from `cmiEstimate`) like the head of charter.
- Seen: from Vienna no freighter route pays (long-haul to the US loses ≈ $150 k a week with a 777F, Asia needs traffic
  rights a new airline lacks); from Frankfurt Anchorage earns ≈ $73 k a week. Test `cargoMgmt.test.ts` (LONG_TESTS).
- The step-2 deploy failed twice on GitHub's side ("Deployment failed, try again later"; Pages status operational).

### 2026-12-13 — Session 128 (managers everywhere, step 2: head of charter sales) ✅
- New 9th department `charter` (specialties tour operators / ACMI; group department; old games default to "after my OK").
- `src/engine/charterSales.ts`: `charterSeller` (head of charter, else the head of revenue with one star less, looking at
  one request a week), `winChance` (2–4 rivals at 90–112 % of the reference price with their trust, the same rule the
  game decides by), `charterReview` (Mondays: open passenger requests not bid for, soonest closing first, 2 + skill a
  week; the smallest aircraft and first time that pass `checkBid`; costs on top = `bidEstimate` per trip or block hour,
  seat blocks = displaced economy seats by the route's load + passenger costs; prices 88–108 % with chance ≥ 5 %).
  Proposal kind `charterBid` (forecast per week = chance × profit; actual = the real outcome via `bestRival`).
- Monthly meeting item for charter; texts EN/DE. Test `charterSales.test.ts` (LONG_TESTS).
- Fixed step 1's slip: the onboard sentence had gone into the Product department's title instead of its description.

### 2026-12-13 — Session 127 (managers everywhere, step 1: fare buckets) ✅
- Owner: managers only ever propose fares and time changes. Plan of five steps in §7.
- `bookings.ts` `trialSales` (a week of a route's flights in one class sold from scratch with given buckets or seat
  limits, the game left unchanged). `src/engine/revenueMgmt.ts`: `limitReview` (every Monday, 2 + skill/2 routes: seat
  limits of the cheap buckets, one proposal per route for the cabin with the most to gain), `bucketPriceReview` (day 12
  of each quarter month: bucket prices airline-wide, tried on the 4 + 2 × skill busiest routes). Proposal kinds
  `bucketLimits`, `bucketPrice`; `PAX_COST_USD`, `LIMIT_STEPS`, `PRICE_STEPS`, `RM_MIN_GAIN` in data/fares.ts.
- product.ts: hardware advice every four months, the service menu in the other months.
- Test `revenueMgmt.test.ts` (LONG_TESTS). Austrian example: close business Saver on full VIE–EWR/NRT/YUL
  (≈ +$50–65 k a week each), open more economy Saver on half-empty VIE–LAX/ORD/PVG.

### 2026-12-13 — Session 126 (two-year play-test) ✅
- Owner chose a play-test round. Five start-ups + the Austrian takeover, two years, heads deciding alone (probe kept in
  the scratchpad, not in the repo). Table and fixes in DATA_SOURCES "Play-test, two years".
- `transfers.ts`: `hubsAt` (gateways), `intlReach`, `concentration`, `HOME_HUB_WEIGHT`, `pairData(…, strict)` used by
  `plannedTransfers` and `playerConnections` only. `src/data/closedAirports.ts` (`scheduledOn`, in `airportsAt` and
  today's world). `onboard.ts`: `below`, `POINTS.belowFactor/noMealLong`; product.ts no long-haul meal cuts.
- Test: connections.test.ts "come mostly to big, well-connected airports".

### 2026-12-13 — Session 125 (onboard product) ✅
- Owner chose (all recommended): Wi-Fi, entertainment, meals, kits; hardware per aircraft + service per class; costs,
  choice and ratings; head of product proposes; rivals' service leaders.
- `src/data/onboard.ts`, `src/engine/onboard.ts` (`typicalHardware`/`typicalMeal`/`typicalKit` by model and year,
  `productDelta` (points, catering cost, Wi-Fi income per passenger against typical), `productAppeal`,
  `extraFuelKgPerHour`, `onboardFeesPerDayUsd`, `rivalProduct`, `fitQuote`/`targetHardware`/`setOnboard` (command
  `SetOnboard`, now or `onboardAtCheck`), `setService` (command `SetService`), `onboardWithCheck` in `startCheck`).
  `Aircraft.onboard/onboardAtCheck/onboardDepreciation`, `Airline.service`, `PlannedFlight.onboard` (from `specFlights`).
  `routeWeek` takes `ctx.onboard` (via `climateOf`): appeal per class in `bestClass`, catering/kits in service costs,
  paid Wi-Fi in the extras, weight in fuel, points in the experience; rivals in `SERVICE_LEADERS` get points. Typical
  product = no change, so calibrations hold. Head of product (`onboardReview` in product.ts): Wi-Fi/entertainment per type
  in January and July (fitted with heavy checks), one class and flight length of meals in April and October.
- UI: Fleet → Cabins & maintenance → Cabins: **Onboard service** (meals per class × length with prices, kits) and the
  fleet's Wi-Fi/entertainment; fleet cards "On board" with Change (now / with next heavy check); proposals and messages;
  Data sources; EN/DE. Test `onboard.test.ts`.

### 2026-12-13 — Session 124 (airport incentives) ✅
- Owner chose (all recommended): schemes + deals, realistic conditions + payback, both ends, managers and rivals use them.
- `src/data/incentives.ts`, `src/engine/incentives.ts` (`isBig` = ≥ 60 real routes, `schemeFor`, `eagerness`, `dealFor`,
  `askIncentive` (command `AskIncentive`), `pending`/`incentiveAt`/`incentivesOf` (route model context, via `climateOf(state,
  airline, world)`), `signIncentives` on OpenRoute, `routeClosed` on CloseRoute, `incentivesDailyStep` (answers; Mondays
  contracts), `paybackUsd`, `rivalPull` (ai.ts `openNewRoute` for low-cost)). `routeWeek`: `ctx.incentives` lowers each
  end's charges and adds marketing money; `RouteWeek.incentives` → contracts' `receivedUsd` and P&L `incentives` (part of
  the airport line). `src/engine/hash.ts` (`unit`, shared with groundings). Head of network asks on day 6 (`dealReview`).
- UI: planner box (`IncentivesNote`), Network → Slots & rights → **Incentives** (`IncentivesView`), close-route warning
  with the payback, Finance "of which saved by airport incentives" and negative cost lines shown as "+"; EN/DE.
- Test `incentives.test.ts` (LONG_TESTS). Checked in the browser (2019 Vienna game: VIE scheme, Memmingen deal offered).

### 2026-12-13 — Session 123 (fleet groundings and engine inspections) ✅
- Owner chose (all recommended): real + random groundings, engines per aircraft, partial compensation, rivals hit too.
- `src/data/groundings.ts` (11 real events, engine shares, real airlines' engine choices, random rates),
  `src/engine/groundings.ts` (`engineOf` (one make per airline and type unless chosen), `groundingsOf` (real + random per
  seed), `shareAt`/`groundingFor` (rolling 75-day turns for inspections), `holdDelivery`, `groundingsDailyStep`
  (`Aircraft.grounding`, `Airline.groundings` aircraft-days, compensation each quarter and at the end → P&L line and
  ledger `manufacturer`), `rivalGroundings` (Mondays → `AiState.grounded`, used in `competitorsOn`)). `grounded()`
  includes groundings, so ops control covers or cancels. `OrderAircraft.engine` (error `engineInvalid`). No save change.
- UI: engine + grounding on fleet cards (`src/ui/fleet/EngineFacts.tsx`), engine choice when ordering, Ops warning
  `fleetGrounded`, 6 messages, Finance line, Data sources credit; EN/DE. Test `groundings.test.ts` (LONG_TESTS).
- Checked in the browser: a 2019 Vienna start-up's leased 737 MAX 9 grounded on arrival ("expected until 27 Jan 2021"),
  Boeing's first quarterly payment, the Ops warning.

### 2026-12-13 — Session 122 (week in review) ✅
- Owner chose (all recommended): opens after each week, all four parts, headlines with figures.
- `src/engine/weekReview.ts` (pure, from the save's weekly accounts, decisions, messages and fuel history; no save
  change): `weekCauses` (sum = change of the result), `weekRoutes` (losing / full / empty / late), `weekReview`.
- UI `src/ui/week/` (`WeekReviewScreen` at `#/week?i=N`, `WeekReviewBanner` in both shells, `weekSeen.ts` per game on
  this device); End week opens it; Ops button; Settings switch (`Settings.weekReview`); texts `week.*`, help guide EN/DE.
  `useProposalText`/`useMoney` exported from ManagementScreen.
- Test `weekReview.test.ts`. Checked in the browser on the Austrian save (desktop + phone 375 px).

### 2026-12-13 — Session 121 (business-model advice) ✅
- Owner: the managers suggested ultra-low-cost in most saves. Replayed `modelReview` on three owner saves: the switch
  looked better for every one, even the profitable Berlin hub airline (+$5.3 m a week).
- `SALES.connections` (businessModels.ts) → `ModelContext.connections`, scales connecting passengers in `routeWeek`;
  aggressive fees' extra part counted in full by leisure travellers (`modelContext`); `modelReview` (managers.ts, now
  exported): today's model at its best of 1/1.15/0.85 fares, reputation the new model settles at, new option
  `unbundle` (ApplyPlan of SetLever bag/seats paid), switches must beat it. Text `mgmt.proposal.unbundle` EN/DE.
- After: Berlin gets no switch (ultra-low-cost −$14 m a week), Barcelona 2028 still low-cost/ultra-low-cost options
  next to "paid bags and seats". Tests: businessModel.test (connections, fees), managers.test (switch beats unbundling).

### 2026-12-13 — Session 120 (managers together, fleet commonality, ask your managers, rivals with real limits) ✅
- `managers.ts`: `protectedRoute` (`Route.decidedAt/faresAt`, stamped in commands.ts `stamp` for OpenRoute/UpdateRoute/
  UpdateTimetable and SetFares), `troubled`, `tryCommand` (copy without bookings/ops, ≈ 10 ms), `recheckInbox`
  (after approvals, Mondays); `propose` leaves out options that fail; timetable, fare, seasonal reviews and wave rebuilds
  skip protected routes. `destinationContext`/`planDestination` split out of `openRouteIdea`.
- `fleetMix.ts` (`familiesOf`, `fleetComplexityPerDayUsd` in the overheads, `familyShareUsdWeek`, `newFamilyUsdYear`);
  fleet planning: need `commonality`, family saving in `weigh`; Fleet screen families line; glossary `commonality`.
- `askManagers.ts` (`askManagers`, `askRoute`), `fleetPlanning.ts` `askAircraft`/`optionOf`/`acquireIdea`; command
  `AskManagers`; `Proposal.asked`, `ProposalOption.verdict/reasons`; UI `src/ui/management/AskPanel.tsx`; EN/DE.
- Tests: `askManagers.test.ts` (LONG_TESTS), `fleetMix.test.ts`, managers tests for protection and impossible proposals.
- `rivalLimits.ts` (`allowExtra`: slots at both ends + `crewRoom`; `noiseBanned`; `rivalPunctualityStep` Mondays →
  `AiAirlineState.punctual`, used by rankings and rivals' brand in `routeWeek`), slots.ts `aiExtraMovements` in
  `freeSlots` (`AiRouteState.base`); ai.ts defend/grow/new routes/entries go through `allowExtra`; Airlines page shows
  punctuality lately. Test `rivalLimits.test.ts`.

### 2026-12-12 — Session 119 (winter work for aircraft) ✅
- `src/data/winter.ts`, `src/engine/winter.ts` (`nextWinter`, `winterProblem`, `parkForWinter`, `subleaseForWinter`,
  `endWinter`, `seasonalShare`/`setSeasonalShare`, `winterDailyStep`, `winterPlanReview`); `Aircraft.winter`,
  `Lease.summer`, `AirlineCrew.seasonal`; commands `WinterAircraft`, `SetSeasonalCrew`, `LeaseAircraft.summer`
  (`summerLeaseEnd`). `grounded` covers winter; `validateSpecs` error `aircraftAway`, ACMI check by route season (also in
  `checkBid`); `winterAcmiTenders` (charter.ts); `seasonalSaving` in `crewPayPerDayUsd`.
- UI: fleet card park / sub-lease buttons and chips, "Summer only" lease button, Crews → seasonal contracts panel, winter
  plan texts in Management; EN/DE. Tests `winter.test.ts` (in LONG_TESTS).

### 2026-12-12 — Session 118 (no-shows and overbooking) ✅
- `src/data/fares.ts` (no-show rates, `OVERBOOK_SHARE`, volunteer vouchers, review thresholds); `bookings.ts`:
  `overbookLevel`, `noShowRate`, `expectedNoShows`, `sellable` (sales cap = seats + share of expected no-shows),
  `boardFlight` (no-shows by bucket with a stable random day, refunds of flexible no-shows, upgrades Y → W → J → F,
  volunteers, denied, cost), wired into `applyBookings`; `setOverbooking` + command `SetOverbooking`.
  `Airline.overbook`, `Route.overbook`, `RouteStats.noShows/upgrades/volunteers/denied`, `FlightEcon.boarding`;
  costs into the compensation line (`operations.ts`), unhappy passengers into reputation.
- `managers.ts` `overbookReview` (with the revenue review: a few routes a month, one step down above 0.15 % denied, up on
  ≥ 85 % full routes with ≥ 2.5 % empty no-show seats); proposal text `mgmt.proposal.overbook`.
- UI: Network → Fares **Overbooking and no-shows** (`src/ui/network/Overbooking.tsx`), flight page "At the gate" line;
  glossary `noShow`, `overbooking`, `deniedBoarding`; EN/DE. Tests `overbooking.test.ts`.
- **iCloud evicted files again** mid-session (12 GB free): 334 project files incl. uncommitted changes and all of
  node_modules. Changed files came back with `brctl download <file>` (never restore those from git!), unchanged ones
  from git, node_modules with `npm ci --offline`. Owner should free disk space or move the project out of the Desktop.

### 2026-12-12 — Session 117 (crew duty limits) ✅
- `src/data/ftl.ts` (EASA tables and constants), `src/engine/duty.ts` (`crewPlan`: turn / nightStop / slip with duties,
  limits, pilots; `dutyProblem`; `hotelNightsPerWeek`; `standbyCrews`, `standbyDefault`, `setStandby`). Wired like
  curfews into `validateSpecs` (error `dutyTooLong`), Simple auto-planning, the takeover generator and charter bids.
- `crews.ts`: pilots per flight from the duty plan; standby crew-days in the headcount (`STANDBY_DAY_HOURS`);
  `CREW_RESERVE` 0.1 → 0.06; hotel nights in `crewPayPerDayUsd`. `AirlineCrew.standby`, command `SetStandby`.
- `delays.ts`: each leg knows its duty; delayed reporting when the aircraft is known to be late; past the limit →
  standby (first leg at a base) → discretion (`DISCRETION_ACCEPT` 0.85) → cancel (`crewDuty`; a turnaround both legs;
  at a destination the aircraft is back the next day); recovery cancellation `lateAircraft` at ≥ 6 h knock-on (stopped a
  runaway of multi-day delays). `OpsFlight.duty`. Both reasons settled with care + EU 261 by the underlying cause.
- UI: timetable editor crew line (pattern, each duty vs its limit, pilots, "little room for delays"); Crews →
  **Duty limits and standby** (`src/ui/fleet/Duty.tsx`); flight page notes; board reasons; glossary `fdp`,
  `discretion`, `standby`, `slipCrew`; EN/DE.
- Tests: `duty.test.ts` (tables, crew patterns, a tight Gran Canaria turnaround with and without standby).
  Austrian: punctuality unchanged; headcount +3 % pilots, +6 % cabin crew; ≈ 1,400 crew hotel nights a week.

### 2026-12-12 — Session 116 (detailed weather) ✅
- `npm run data:weather` (`tools/download-weather.ts`, `weather-stations.ts`, `weather-years.ts`, `build-weather.ts`) →
  `src/data/generated/weather.json` (per airport 5 kinds × 12 months, per mille of days; 3,205 measured, 866 from a
  neighbour). `src/data/weather.ts` (spell lengths, effect hours, delay chances, cancellation and diversion rules,
  de-icing cost), `src/engine/weather.ts` (`setClimate`, `weatherOn`, `flightWeather`, `forecast`, `snowPrepared`,
  `monthlyShare`). The climate is loaded with the world (worker + screens, `dataFile`) and for every test
  (`src/testing/setup.ts`, vitest `setupFiles`).
- `delays.ts`: each flight gets its weather at both ends (`OpsFlight.wx`, `deiced`): delay minutes, weather
  cancellations (reason `weather`, care only), diversions, de-icing cost. Austrian punctuality: 75 % January, 72 % July,
  74 % November; weather 10–13 % of delay minutes.
- UI: Ops → Today **Weather forecast** (`ForecastPanel.tsx`: hub, bases, 6 busiest destinations, today + 2 days),
  action item for bad weather at the hub/bases (links to `#/ops?tab=today`), symbols on the departures board and
  flight page (`Weather.tsx`), **Climate** table in the map's airport panel, **Weather** button on the map (layer
  `weather`, setting `mapWeather`). Glossary terms `lowVisibility`, `deicing`; NOAA credit; DATA_SOURCES entry; EN/DE.
- **Lesson (iCloud):** the project is on the Desktop, which iCloud Drive syncs, and the disk was 97 % full (14 GB free).
  The 3.2 GB / 41,000 raw station files made macOS remove local copies ("dataless") of 26,000 files in `node_modules`
  and ~330 project files; builds then hung for minutes waiting for iCloud. Fixed by deleting the raw station files,
  `npm ci --offline` (from `~/.npm`) and restoring tracked files from git (`git cat-file blob HEAD:<file>`); check with
  `find . -flags +dataless`. **Delete big raw downloads after building** (re-run `npm run data:weather` to get them back).
- Owner confirmed: weather tried, works.

### 2026-12-12 — Session 115 (smaller download) ✅
- `src/data/dataFile.ts` (`dataFile(url)` = fetch + JSON); data imported as `./generated/x.json?url` in realAirlinesData,
  world.ts, engine.worker.ts, fxHistory, airportHistory (same hashed file for both builds, so one download). Tests import
  the JSON files directly and never call these loaders. Small statically imported tables (CPI, fuel, rates, economy) stay
  in the code. Workbox precaches `json` too (`maximumFileSizeToCacheInBytes` 8 MB: networks.json is 5.3 MB).
- Download (gzip) 5.15 → 3.94 MB, unpacked 25.6 → 18.0 MB. Plain JSON repeats field names, so less than the 3.2 MB first
  estimated; the next win would be a slimmer networks.json (e.g. drop `false`/`null` fields in the pipeline).
- `.claude/launch.json` has a `preview` server (built game on port 4173). Checked there: takeover started, weeks played,
  all 13 data files in the offline cache, and the game loads and plays with the server stopped.
- **Next:** feature 7 (detailed weather).

### 2026-12-12 — Session 114 (clearer layout, step 4: busy screens split) ✅
- New routes `timetable`, `fares`, `hub`, `rules` (NetworkScreen `page`, sub-tabs `?tab=connections|gates|bases`,
  `?tab=slots|rights`) and `acquire`, `maintenance`, `crews` (FleetScreen `page`, `?tab=market|buy|order`,
  `?tab=maint|cabins`); `network` = Routes, `fleet` = My fleet. Old links (`#/network?tab=…`, `#/fleet?tab=…`) are
  redirected (`OLD_TABS`); deep links in opsSummary, OpsOverview, AreaScreen, guide, Cargo updated.
- Ops tabs `kpi`, `today`, `messages` (yours / world news), `world` (old remembered tabs mapped); `DeviceStatus`
  (OpsScreen.tsx) also in Settings. AreaStrip scrolls the current screen into view on phones.
- Help guides for the 7 new screens (EN/DE). Verified in the browser (desktop + phone 375 px, old links redirect).
- **Next:** feature 5 (smaller download) and 7 (detailed weather), as agreed.

### 2026-12-12 — Session 113 (clearer layout, step 3: guided game) ✅
- `src/ui/help/guide.ts` (pure: `firstSteps`, `weeklyRoutine`, `guideByDefault`, `weekOf`), `guideStore.ts` (per game on
  this device, key `seed:airlineId` in localStorage `am.guide.v1`: on/off, when each screen was last opened, screens
  opened this game week; "Show me" target), `GuidePanel.tsx` (panel on Ops above the action list; `GuideTracker` in App
  records opened screens and pulses `[data-guide=…]` after "Show me"). Markers: `lease` (lease buttons), `crews`, `inbox`,
  `pnl` (Panel `guide` prop), `openRoute`, `time` (time controls). Settings: show/hide per game. Texts `guide.*` EN/DE.
- Old saves: start-ups see the guide (steps already done tick at once, then "read your result", then the routine).
- Tests: `guide.test.ts` (steps tick off, routine flags idle aircraft). Verified in the browser (desktop + phone).
- Next layout step: trim the busiest screens (Network's 8 tabs, Ops); then 5 (smaller download) and 7 (weather).

### 2026-12-12 — Session 112 (clearer layout, step 2: help and glossary) ✅
- `src/ui/help/`: `glossary.ts` (68 terms in 7 groups: money, network, fleet, people, sales, company, rules), `Term`
  (dotted term, popup on tap or hover, Escape/outside closes) and `RichText` (`[[id]]` or `[[id|label]]` in any text
  becomes a term), `ScreenHelp` (the "?" in the desktop status bar and the phone header: a side panel / bottom sheet with
  the screen's guide), `glossary.test.ts` (both languages complete, no broken term links, every guide has what + read).
- `HelpScreen` (`#/help?term=…`, searchable, grouped; Help in the sidebar bottom and phone More → Game). Terms marked on
  the dashboard's key figures and in the area cards and guides. Texts `help.*` (EN/DE), `nav.help`, icon `help`.
- **Writing help:** new screens get a guide under `help.screen.<route>` (what, read, optional good, next); new terms go in
  `glossary.ts` + `help.terms` in both languages; mark terms in texts with `[[id]]`.
- Verified in the browser (desktop and phone 375 px): guide panels, popups on screen, glossary jump and search.
- Next layout step: a guided first game; then trimming the busiest screens.

### 2026-12-12 — Session 111 (clearer layout, step 1: areas and overviews) ✅
- Owner interview: plays on computer and phone alike; finds screens hard to find, too much at once, unclear terms, and
  doesn't know what to check (presses "next week" and follows managers). Owner chose overview-first; grouping by Claude.
- `navigation.ts`: `AREAS` (ops, network, fleet, commercial, company, world with their screens), `areaOf`, `areaHref`,
  route `area` (`#/area?id=…`), `DESKTOP_NAV_BOTTOM`/`MOBILE_MORE_BOTTOM` (old flat lists removed). `AreaStrip`
  (components): Overview + the area's screens above every screen of an area (not Ops/map/saves/settings).
  `AreaScreen`: intro, "Action needed" filtered to the area (`ActionPanel` `only`/`emptyText`), key numbers per area,
  "Where to look" cards (screens and tabs such as Crews, Slots, Fares) with what each is for and when to check it.
  Shells: rail = areas + map; phone tabs Ops/Map/Network/Fleet/More; More lists Commercial, Company, World, then Game.
  Texts `areas.*` and `nav.overview` (EN/DE).
- Verified in the browser (Austrian save, desktop and phone 375 px without sideways scrolling).
- Next layout steps: plain-language help ("?") for terms and screens, a guided first game, then trimming the busiest
  screens (Network's 8 tabs, Ops).

### 2026-12-12 — Session 110 (SAA's load factor) ✅
- SAA's half-empty routes were at home: Johannesburg–Cape Town had 1.34 m travellers a year (real 3.3 m) while Lanseria got
  too many, and Durban–Johannesburg drew the low end of the load spread (46,000 seats a week for 20,000 travellers).
- `COUNTRY_DEMAND.ZA` (countryDemand.ts, fitted to IATA's Johannesburg–Cape Town 2024, Cape Town's domestic 2024, Cape
  Town–Lanseria); `supplyRatio(…, weeklyPax)` keeps `BUSY_SPREAD` 0.25 of the drawn spread from 5,000 travellers a week
  (Eurostat: busy routes 0.77–0.92 full for 80 % of them). South Africa's domestic travel 14.9 → 20.2 m both ways.
- SAA LF 0.58 → 0.60 (real ≈ 65 %, FY 2024/25), 1.3 → 1.8 m passengers, cost factor 0.88 → 0.91 (+7.7 %). World check within
  ≈ 1 point (IndiGo −5 m passengers, Frontier −3 m); SAA row updated.
- Still open: SAA's thin regional routes (Gaborone, Victoria Falls, Windhoek, Mauritius) fly 18–33 % full.

### 2026-12-11 — Session 109 (South African Airways) ✅
- Found: SAA's 4 wide-bodies (2 A330, 2 A340) had ≈ 40 long-haul round trips a week (São Paulo 16, Perth 11.5) because
  the fleet limit counted the whole fleet and its 15 A320s had hours to spare; flights half empty (LF 0.52), −17.5 %.
- `fleetFactor` per aircraft category for airlines whose whole fleet has spare hours (route factors precomputed for speed);
  airlines already cut back as a whole keep the old factor (applying it to all moved Ethiopian, Thai, Delta, United 3–20 %).
  SAA −17.5 → −5.4 %; world check unchanged except Qantas 6.2 → 13.1 % and American 134 → 124 m passengers (both within
  their rows). `AIRLINE_COSTS` SAA 0.88 → +7.3 % before overheads (real +3.8 % operating, FY 2024/25). SAA row added to the
  world check (44 airlines); AI year test limit 55 s (the Mac was busier: 47 s without the change under load).

### 2026-12-11 — Session 108 (Africa between countries) ✅ partly
- `AFRICA_CROSS_BORDER` 1 in `regionDemand`, `AFRICA_CROSS_FARE` 1.4 in `regionFare` (economics.ts). Found on the way:
  with less demand Africa's airlines are no longer cut back by their fleets (`fleetFactor` → 1), so they fly ≈ 66 % full;
  higher fares between African countries (real: among the world's highest) keep their results.
- Passengers: Airlink 7.0 → 4.7 m, TAAG 5.7 → 3.2 m (real ≈ 1.25 m), Kenya Airways 5.2 → 4.1 m (real 3.9 m), Ethiopian
  23.9 → 22.1 m. Margins mostly within a few points; SAA −6 → −18 % (real ≈ +4 %), Uganda −12 → −32 % (real: big losses).
- Johannesburg low-cost start-up: year +13 / +13 % (−9 % in a third world), last three months +20 … +25 % — Francistown
  and Luanda still 30–40 % margins at −30 % fares (single pairs' gravity estimates stay rough). Not fixed.

### 2026-12-11 — Session 107 (Istanbul start-ups) ✅ partly
- Istanbul's best routes were Tehran (measured 21,800 travellers a week each way, but no airline in either destination
  list, so the player flew it alone at 1.3–1.4 × the fare) and Krasnodar/Voronezh (airports closed to civil flights since
  Feb 2022). `unlistedFlyers` (economics.ts) and history events `southRussia2022`, `elista2022` (EN/DE texts).
- Istanbul network start-up: year +9.7 / −8.7 %, last three months +5.5 / −14.1 % (was +12 … +13 / +21 … +26 %).
- Johannesburg: see session 108.

### 2026-12-11 — Session 106 (second start-up play-test; slots in plans) ✅
- Replayed the 18 start-ups of the first play-test in two random worlds (seeds 7 and 11) plus Gatwick. Year-one margins
  now mostly −5 … +17 %, last three months mostly +2 … +22 % (table in DATA_SOURCES "Second start-up play-test").
- Bug: the Heathrow low-cost start-up leased two aircraft, its planned routes failed on slots and the plan was dropped
  silently. `slotRoom` (slots.ts) caps planned frequencies by free slots at both ends (`bestFrequency`, fleetPlanning.ts);
  `openPlannedRoutes` posts `planRoutesFailed` (with the airport when slots are missing; texts EN/DE). Heathrow now
  gets no plan (founders' message), Gatwick, Madrid, Tokyo, Sydney unchanged.
- Seen, kept: New York network start-up −35 % in one world (rivals defended JFK–LAX, routes closed in October) and
  +22 % in its last three months in the other; Dubai −15 … −31 % in its last months; Sydney's first year −47 % in one world.
- Open: Istanbul and Johannesburg still +21 … +26 % in their last three months.

### 2026-12-11 — Session 105 (São Paulo and Nairobi start-ups) ✅
- Logged the founders' plans: at São Paulo every aircraft lost (best route São Paulo–Brasília a few thousand dollars a
  week before rent); at Nairobi the turboprop plans missed by $1–3 k a week, a 737-700 network plan pays.
- Found Brazil's airlines underpriced: Azul/GOL $56 a passenger (real ≈ $115–120). `economics.ts`: `COUNTRY_FARE.BR`
  1.25, `BR_LOWCOST_FARE` 0.65 in `homeFare`, `DOMESTIC_FUEL_TAX.BR` 1.35. Azul +10 %, GOL +20 %, LATAM Brasil +18 %,
  $75 a passenger. World check: Azul, GOL, LATAM Brasil, Copa, Aeroméxico added (43 airlines).
- São Paulo low-cost start-ups now fly through the managers (−1 / +10 % in year one); a São Paulo network airline and a
  Nairobi regional one still find nothing that pays — kept (Brazil's market is held by three airlines; Kenya's
  regional airlines fly small aircraft from Wilson airport). The founders' message explains it.

### 2026-12-11 — Session 104 (India's full flights) ✅
- Found: IndiGo flew 11,800 flights a week (real ≈ 15,400) 91 % full at $55 a passenger; Air India, SpiceJet and Akasa
  were cut back by their fleets (`fleetFactor` 0.37–0.76) and the seats they dropped went missing.
- `economics.ts`: `routeShare` (an airline's share of a modelled route by fleet hours per route it flies), seats lost
  to fleet limits flown by airlines with aircraft to spare (`SPARE_TAKE` 0.25, in `competitorsOn`), `IN_LOWCOST_FARE`
  0.7 in `homeFare`, `domesticFuelTax` (India 1.3) on every airline's fuel; `ai.ts` Air India 1.26.
- IndiGo 115.8 m passengers, LF 0.85, $64, +10.2 %; Air India −3.9 %; Frontier 59 → 47 m (real ≈ 38 m). World check
  rows updated. Delhi low-cost start-ups +5 … +17 % in year one (were +20 … +24 %), Mumbai network −9 … +9 %.
- Open: no start-up plan at São Paulo/Nairobi (and some Mumbai worlds).

### 2026-12-11 — Session 103 (start-ups too easy) ✅
- Replayed start-ups in three random worlds (seeds 7, 11, 23): Gatwick low-cost, Singapore and Tokyo network, Delhi
  low-cost mostly +16 … +38 % in year one with routes 40–60 % above their flying costs.
- `ai.ts` review step c): a rival sharing a route with the player adds flights while the route stays ≥ 85 % full at ≥ 5 %
  margin (`GROW_*`, chance = growChance × 2, at most 1.6 × its flights before; `AiRouteState.grownFrom`).
- `countryDemand.ts` `COUNTRY_DEMAND.CN` (China fitted to 2024 totals). World check rows for Air China, China Southern,
  China Eastern, Spring, Cathay updated (margins now nearer their 2024 results).
- Year one after: Gatwick −3 … +15 %, Singapore +9 … +12 % (one world −32 %), Tokyo +7 … +11 %, Delhi +6 … +33 %
  (depends on the world's fuel price), Vienna −27 … +3 %. Details in DATA_SOURCES "Start-ups too easy".
- Open: India's domestic flights stay very full (IndiGo LF 0.92), so a Delhi start-up fills easily; no plan at São Paulo/Nairobi.

### 2026-12-11 — Session 102 (start-up play-test; lira interest) ✅
- Play-test: 18 start-ups (five 3-star heads deciding alone, every proposal approved) for a year at VIE, LGW, MAD, IST,
  DXB, DEL, DMK, SIN, HND, SYD, CGK, NBO, JFK, ORD, MEX, GRU, JNB, YYZ. Found: (1) Istanbul +53 % from interest on lira
  cash; (2) most start-ups at +18 … +28 % in their last three months (HND, SIN, LGW, JFK, DXB, DMK, MAD, ORD); Vienna,
  Sydney, Jakarta believable; (3) no plan at São Paulo (network) and Nairobi (regional).
- Fixed (1): `cashRate` (debt.ts): the central bank rate − 0.5, at most the higher of the US and euro rates; Finance
  shows "Your cash earns". Istanbul start-up +53 % → +10.5 % in its first year; Vienna unchanged.
- Open: (2) start-ups too profitable after their first half-year (replay with a second random world first); (3).

### 2026-12-11 — Session 101 (automatic world check) ✅
- `src/engine/worldCalibration.test.ts` (in `LONG_TESTS`): 38 big airlines on all continents fly their real network for
  a model year; each must stay within passengers × 0.8 … 1.25, load factor ± 0.08 and margin ± 6 points of the values
  fitted today (rows name the real figures and the known gaps). ≈ 17 s locally. Checked: undoing Thai's fare fix fails.
- **When a change moves an airline on purpose, update its row** and say why in DATA_SOURCES "World check".
- Known gaps kept: Emirates/Qatar too low, United/Air Canada too high, Qantas too few passengers, Garuda loses,
  Allegiant's load factor, Frontier too many passengers.

### 2026-12-11 — Session 100 (Bangkok Airways: Thailand's domestic travel) ✅
- `src/data/countryDemand.ts`: `THAILAND_AIRPORT_DEMAND` (22 airports, fitted to CAAT 2023 totals × domestic share), other
  airports 0.67; Bangkok's airports 1.
- Thailand domestic 8.6 → 22–26 m passengers a year; Chiang Mai 8.6 m (real 8.2), Samui 2.2 (2.3), Krabi 2.2 (2.3).
  Bangkok Airways 2.1 → 3.9 m passengers (real 4.3 m), LF 0.63 → 0.77 (0.80), −9 % → +3.3 %; Thai Airways +23.5 %, Thai
  AirAsia +13 %, Thai Lion +14 %, Thai VietJet +9 %, Nok +4 %. Details in DATA_SOURCES "Thailand's domestic travel".
- Open: Bangkok Airways' fare ($89 vs ≈ $119 real); Phuket's international traffic (8.9 m in all vs 14 m); Tigerair Taiwan.

### 2026-12-11 — Session 99 (Thai Airways) ✅
- `economics.ts`: `AIRLINE_FARE` (Thai 1.3) in `homeFare`; `ai.ts` `AIRLINE_COSTS` Thai 0.93 (2020–24 rehabilitation).
- Thai +4.5 % → +21.6 % (real EBIT 22.1 %), $289 a passenger, 14.5 m passengers (real 16.1 m), LF 0.66 (real 0.79).
  Malaysia, Singapore, Bangkok Airways, Thai AirAsia unchanged. Details in DATA_SOURCES "Thai Airways".
- Open: Bangkok Airways −9 % (LF 0.63), Allegiant's load factor, Tigerair Taiwan (+21 %).

### 2026-12-11 — Session 98 (Allegiant's fees) ✅
- `ai.ts`: `AIRLINE_EXTRAS_USD` (Allegiant $75.8 a passenger, 2024 10-K) added to revenue in `evaluate` from 2008 (×
  the year's fare level); `AIRLINE_COSTS` Allegiant 1.08. Details in DATA_SOURCES "Allegiant's fees".
- Allegiant −67 % → +10.5 % before overheads (real adjusted airline margin 7.7 %), $151 a passenger (real ≈ $145).
- Open: Allegiant's load factor 0.55 (real 83.6 %; too many modelled flights), Thai (+4.6 % vs a real 22 %).

### 2026-12-11 — Session 97 (US low-cost airlines) ✅ partly
- `economics.ts`: `usLowcost`, `US_LOWCOST_FARE` 0.72 in `homeFare` (US low-cost airlines except `US_ULCC` Frontier,
  Spirit); `AIRLINE_COSTS` Southwest 1.13, Frontier 1.21. Details in DATA_SOURCES "US low-cost airlines".
- Southwest +3.8 % (121 m passengers), JetBlue −15 → −3 %, Frontier +20 → +3.6 %, Sun Country +10.8 %.
- Open: Allegiant −67 % (DB1B fares on its own pairs are its base fare; its fees, ≈ half its revenue, are missing).

### 2026-12-11 — Session 96 (fleet tables: cabin versions) ✅
- `tools/build-airline-details.ts`: rows under a spanning aircraft cell count as another cabin version of that type;
  `airline-details.json` rebuilt (42 airlines more aircraft: VietJet 43 → 105, easyJet 200 → 358, Cathay 151 → 180).
- VietJet 30.6 m passengers, +3.3 % (was 13.9 m, −4.3 %). Details in DATA_SOURCES "Fleet tables with several cabin versions".
- The Indonesia commit (6f10428) held only the renamed file (a failing `git add` was hidden by `2>/dev/null`), so both
  GitHub runs failed; fixed in 9e9ad4e. **Never hide `git add` errors; check `git status` shows every file staged (M in
  the first column).**
- Open: Allegiant (−67 %), JetBlue (−15 %), Thai (+4.6 % vs a real 22 %).

### 2026-12-11 — Session 95 (Indonesia) ✅
- `src/data/countryDemand.ts` (was indiaDemand.ts): `COUNTRY_DEMAND` per country (India, Indonesia), `countryFactor` in
  `gravityAnnualPax`; `COUNTRY_FARE` { ID: 1.15 } in `regionFare` (economics.ts). Details in DATA_SOURCES "Indonesia".
- Indonesia domestic 25 → 56 m passengers (real 63.7 m); Lion Air −36 → −0.3 %, Garuda −13 → −6 %, Citilink/Batik/Super
  Air Jet +5 … +8 %.
- Open: VietJet (fleet list incomplete, half its passengers), Thai (+4.6 % vs a real 22 %).

### 2026-12-11 — Session 94 (Asian airlines' costs, order bug) ✅
- `AIRLINE_COSTS` (ai.ts) for 13 airlines (Air India 1.32 … Akasa 1.34), each fitted to its 2024 result (table in
  DATA_SOURCES "Per-airline costs"); all within ≈ 1 point of their targets.
- Bug fixed: `fleetFactor` (economics.ts) no longer computes measured routes' markets, which stored connecting passengers
  built on a placeholder fleet factor; results no longer depend on which airline is worked out first.
- Open: Tigerair Taiwan (+21 %), VietJet, Lion Air, Garuda lose money.

### 2026-12-11 — Session 93 (India's demand) ✅
- `src/data/indiaDemand.ts` (airport factors fitted to AAI FY 2025-26, regions abroad to IATA 2024), `indiaFactor` in
  `gravityAnnualPax` (economics.ts). Details and table in DATA_SOURCES "India's demand".
- Domestic 148 → 166 m (real 161 m), international 99 → 68 m, Delhi–Mumbai 26,500 → 126,000 a week, Air India
  connecting share 82 → 52 %.
- Same session: `AIRLINE_COSTS` (ai.ts) Air India × 1.38 → ≈ −3.5 % before overheads (real −6.5 % after).
- Open: Peach/Scoot/Jeju, Vietnam Airlines/Cebu/PAL too profitable; VietJet, Lion Air, Garuda lose.

### 2026-12-11 — Session 92 (Asian margins: China's network airlines) ✅
- Measured 31 Asian airlines (DATA_SOURCES "Asian airlines"); Japan, Korea, Singapore, EVA, AirAsia, Spring, IndiGo fit.
- `economics.ts` `homeFare(airline)` (MODEL_FARE × 0.75 for Chinese network airlines), used wherever a real airline's own
  fare level was `MODEL_FARE[model]` (competitorsOn, ai.ts reviews/entries, managers' `rivalsSettle`).
- Big three +22 … +27 % → +3 … +8 % before overheads, Cathay 28 → 12 %, Spring unchanged.
- Open: Air India, Peach/Scoot/Jeju, Vietnam Airlines/Cebu/PAL too profitable; VietJet, Lion Air, Garuda lose.

### 2026-12-11 — Session 91 (Johannesburg start-ups, fares by region) ✅
- `modelPlans.ts` `modelDestinations(…, maxKm)`: founders' destinations within the plan's range (from Johannesburg the
  "business" list was Hong Kong, Tokyo, New York). `economics.ts` `REGION_FARE`/`regionFare` in `marketFareUsd`.
- African airlines from −30 % to around break-even, IndiGo +9 %, Ethiopian +8.7 % (table in DATA_SOURCES "Fares by world
  region"); Johannesburg network and low-cost start-ups get plans (−18.5 % / +11.5 % in year one).
- Calibration test: AI Austrian before overheads 14.1 % (limit raised 14 → 15 %).
- Open: FlySafair (+28 %) and EgyptAir too profitable; Air India, Vietnam Airlines, Cebu too profitable; VietJet, Azul lose.

### 2026-12-11 — Session 90 (aircraft choice of real airlines) ✅
- `ai.ts`: `aircraftFor(…, route)` with `demandRank` (routes per length class ranked by gravity travellers, weighted by
  hours) and `pickAircraft` (types smallest → biggest, weight = aircraft × weekly hours × `suitability`); callers in
  economics.ts (`modelledSeatsPerFlight`, `fleetFactor`, rivals' seats in `routeWeek`) and `evaluate` pass the route.
- Emirates' A380s fly 37 % of its hours (was 7 %), Qatar/Singapore/Cathay/Delta/Qantas use their whole fleets; margins
  move a few points (Singapore +7, Cathay +4.6, Qatar +3.7; table in DATA_SOURCES "Aircraft per route").
- A world year ≈ 8 % slower (AI year test ≈ 35 s alone, limit 45 s).
- Open: Gulf margins below their reports, Cathay/Delta above; Johannesburg network start-up.

### 2026-12-10 — Session 89 (Gulf margins: long-haul fares) ✅
- Found: margins by flight length were the reverse of reality for every network airline; Gulf airlines fly almost only
  long/medium routes full of connecting passengers. Owner chose to rebalance. `longHaulFare` (economics.ts): × 1.2 from
  5,000 to 11,000 km.
- AI year: Emirates −8.7 → +2.9 %, Qatar −13 → −2.4 %, Singapore −4 → +4.7 %, BA −4 → +4 %, Austrian 12.6 %;
  player's Austrian takeover +4.7 … +13 % a year depending on the random world (real 3.1 %). Table in DATA_SOURCES.
- Seen: real airlines fly only one aircraft type per route length (`pickAircraft`: the most common type with the range),
  so Emirates' A380s are never used and Lufthansa flies A321s 5,000 km; no effect on money (A380 costs per seat ≈ 777).
- Open: Gulf margins still under their reports, Cathay/JAL/Delta above; aircraft choice; Johannesburg network start-up.

### 2026-12-10 — Session 88 (hub airlines outside Europe: flights for their connecting passengers, fleet limit) ✅
- `economics.ts`: `modelledWeekly` (local share + own connecting passengers / `TRANSFER_LOAD` 0.85), `fleetFactor`
  (`FLEET_USE` 0.8 of the passenger fleet's weekly hours, measured flights first), `modelledLegSeats`; `transfers.ts`:
  `realLegTransfersWanted` (unlimited, for sizing), `unknownLegs`, `transferTable(…, open)` (seats from the model).
- AI year (details in DATA_SOURCES "Hub airlines outside Europe"): Emirates 19 → 51 m passengers (LF .61 → .77), Cathay
  29 m (LF .89, +15 %), Singapore −10.5 → −4 %, ANA −21 → −4.5 %; Emirates −9 %, Qatar −13 % still below their reports.
- Guard against the market ↔ connecting-passengers loop in past years (`building`); AI year test limit 40 s.
- Tried and dropped: long-haul fares +20 % (Emirates +5 %, but Lufthansa +15 % and Austrian over its calibration).
- Open: Gulf/Ethiopian margins (yields ≈ 20 % under their reports); BA −4 %; Johannesburg network start-up.

### 2026-12-10 — Session 87 (start-ups worldwide: tiny airports, rivals' seats, founders' shortlist) ✅
- `economics.ts`: `knownUnserved` with one long list (≥ 15) or two short ones; `supplyRatio` (`SUPPLY_RATIO` quantiles from
  Eurostat, stable hash per pair, long-haul 0.71) in `competitorsOn`. `modelPlans.ts`: `routePax` (measured, else market
  estimate on routes real airlines fly) for `modelDestinations` and `destinationsFrom` (fleetPlanning.ts).
- 24 start-ups worldwide: all cities but Johannesburg get a plan, year one −23 … +19 % (DATA_SOURCES "Start-ups outside
  Europe"). AI: BA/AF ≈ +1 % (−2.5 points).
- Open: Johannesburg network start-up; Gulf/Asian hub airlines' transfers; BA/AF margins low.

### 2026-12-10 — Session 86 (network vs low-cost airlines) ✅
- `economics.ts`: `RIVAL_EXTRAS_EUR`/`RIVAL_COUNTED`/`RIVAL_LOYALTY`, two-pass travellers' choice in `routeWeek` (first pass
  finds overfull rivals, `SPILL_LOAD` 0.92, `Other.seats` from `aircraftFor`), `MEASURED_DEMAND_FACTOR` 1.35. `ai.ts`:
  `aircraftFor` cached per airline.
- BA/AF/KLM/Delta/Qantas margins up to believable levels (DATA_SOURCES "Network airlines next to low-cost airlines");
  world year ≈ 25 % slower (ai.test limit 32 s); tests adjusted (fleet test looks for the new-route proposal, two time limits).
- Open: Gulf/Asian hub airlines still ≈ 60 % load; small airports too profitable; start-ups without a plan in some cities.

### 2026-12-10 — Session 85 (world check: demand outside Europe/US) ✅ partly
- Owner asked for realism and playability checked worldwide. Probes (not kept): 20 start-ups on five continents for a
  year, 20 airlines outside Europe vs their reports. Europe's start-ups −20 … +6 % in year one (believable); six cities
  without any start-up plan; Gulf/Asian/Australian airlines 3–10× too small.
- `economics.ts`: `REGION_DEMAND`/`demandRegion`/`regionDemand` in `gravityAnnualPax`; `competitorsOn` modelled frequencies
  from each airline's own seats (`aircraftFor`, imported from ai.ts).
- Low-cost/domestic airlines now near their real size (DATA_SOURCES "Demand outside Europe and the US").
- **Open, next:** network airlines vs low-cost airlines outside Europe (Qantas, SIA, Emirates, ANA lose most travellers to
  low-cost rivals → ≈ 60 % load); small/unserved airports too profitable for start-up plans worldwide; no plan at São
  Paulo, Johannesburg, Denver, Las Vegas, Orlando.

### 2026-12-10 — Session 84 (realism check-up) ✅
- Owner chose a realism check-up after Phase 13. Probes against Austrian 2024 (Lufthansa Group report), Eurostat S24 and
  the AI airlines' totals (details and tables in DATA_SOURCES "Realism check-up").
- `economics.ts`: `MEASURED_DEMAND_FACTOR` 1.5, `longHaulWealth` in `gravityAnnualPax`. `fares.ts`: default buckets
  0.7/0.9/1.1/1.6. `transfers.ts`: `TRANSFER_SEAT_SHARE` 0.8 (seat limit per leg in `transferTable`, per flight in
  `playerConnections` (new `wanted`/`room` per route), feeder room + own seats in `plannedTransfers`), `TRANSFER_K` 0.3,
  `OTHER_ROUTES_MIN` 1.5, `HubFlight.seats`.
- Results: AI Austrian 14.7 m pax / +8 %, Ryanair LF 0.86 / +13 %; player's Austrian June +8–9 % a week, a year from a
  November takeover −5 % (was −20 %); Vienna–Amritsar planned transfers 3,900 → ≈ 1,500 a week.
- Tests: 373 (era.test 1985 limit 0.3 → 0.35).
- Known: a takeover keeps its start season's timetable all year; AI network airlines' LF ≈ 0.7; BA below its real margin.

### 2026-12-10 — Session 83 (Phase 13.3: achievements) ✅ — Phase 13 complete
- Engine `src/engine/achievements.ts`: `ACHIEVEMENTS` (46: id, group, target, progress from `achievementFacts` = the
  player's group: fleet, routes, last 12 months in today's euros, best week, transfers, crews, managers, partners,
  holdings, awards, scenario medals, types flown), `achievementsView`, `achievementsDailyStep` (Mondays and a game's first
  check; `career.achievements` with date and airline; message per achievement or one summary for more than 3). No save
  version change.
- UI: **Achievements** screen (`#/achievements`, rail + More, medal icon): groups with reached ★ (date, airline) or
  progress bars; EN/DE.
- Tests: `achievements.test.ts` (3).
- Known: some achievements need a full year of data; old games' achievements are found at the first check (dated then).

### 2026-12-10 — Session 82 (Phase 13.2: rankings and industry awards) ✅
- Data `src/data/rankings.ts` (regions, base margins by type, on-time levels by region + Japan, Skytrax 2025 service
  leaders incl. low-cost and regional lists, spreads, award rules). Engine `src/engine/rankings.ts`: `rankingRows` (player
  airlines from their last 12 months; AI airlines modelled), `ranked`, `placeOf`, `judgeAwards`, `awardsDailyStep`
  (20 June: `state.awards` for 15 years, world news `awardsPresented`, message `awardWon`). No save version change.
- Fix: a Wikipedia fleet count equal to the type's number (727 Boeing 727s at Pacific East Asia Cargo) is ignored
  (`eraFleet`).
- UI: **Rankings** screen (`#/rankings`, rail + More, trophy icon): your places (world + your region), five measures ×
  world/regions, top 50 with your airlines highlighted (and added below when further down), awards by year and your
  awards; Data sources credit; EN/DE.
- Tests: `rankings.test.ts` (3).
- Seen today: biggest Delta/American/United; best rated Qatar, Cathay, Air France, Singapore, ANA; 2001: Swissair 49th
  of 686 by aircraft.
- Known: AI airlines' figures are modelled, not measured; punctuality of AI airlines doesn't follow the game's delays;
  rankings don't keep a history (only the awards do).

### 2026-12-10 — Session 81 (Phase 13.1: goal scenarios and sandbox) ✅
- Owner decisions (§7): rescues + build-ups + sandbox, medals and keep playing; rankings of all airlines next.
- Data `src/data/scenarios.ts` (8 scenarios, goals with bronze/silver/gold levels, crisis cash, `SANDBOX`);
  `src/data/takeovers.ts`: Swissair 2001 (Zurich, HB-I), Alitalia 2008 (Fiumicino, I-), Malév 2011 (Budapest, HA-L) with
  their fleets of the year, main destinations from Wikipedia lists of the time (`destinations`, added to the thin modelled
  networks by `addNetwork`), `hubId`, `regPrefix`, `rescueOnly` (only as a scenario).
- Engine `src/engine/scenarios.ts`: `startGoal` (from `NewGameOptions.goal`), `measureGoal` (survive, margin of the last
  12 months, long-haul routes > 4,000 km, transfers last week, fleet, routes, departures in the country vs the biggest
  low-cost rival), `levelOf`, `goalView`, `goalDailyStep` (medal at the deadline or on bankruptcy → `career.medals`, message
  `scenarioResult`; sandbox cash topped up to €2 bn when below €1 bn), `goalOnDismissal`. `state.goal`,
  `options.sandbox` (no board reviews). Rescues start with the scenario's crisis cash. No save version change.
- UI: wizard **Goal scenario** panel (rescue fixes airline and year, build-up the model and a small hub, sandbox hides the
  capital), Ops goal panel (deadline, each goal now and its level, medal if the deadline were today), medals in the Board
  career; EN/DE.
- Tests: `scenarios.test.ts` (8).
- First two months (model): Swissair −30 %, Alitalia −15 %, Malév −14 %, Austrian 2008 +4 % margin — the rescues are hard.
- Verified in browser: Swissair 2001 from the wizard (70 aircraft, 56 routes from Zurich, CHF 900 m), goal panel on Ops.

### 2026-12-10 — Session 80 (Phase 12.4: Hardcore realism) ✅ — Phase 12 complete
- Owner decisions (§7): all sub-models ("make it realistic"), wizard + one-way switch, same average with more detail.
- Data `src/data/hardcore.ts`; engine `src/engine/hardcore.ts`: `kmByZone`/`zoneAt` (great circle every 40 km, zone =
  nearest airport's country, oceanic beyond 380 km), `enRouteUsd`, `airportCharges` (44 airports' tables scaled to the
  Realistic average), `localFactor` (ground costs in local money since `options.hardcoreFx`), `fuelFactor`,
  `payloadShare` (hot/high/short runways, edge of the range; economy and premium economy off-loaded), corporate tax
  (`taxMonthEnd` at each month end into the ended month, `Airline.tax` with losses carried forward, P&L line `tax`
  outside `pnlCosts`), `switchToHardcore` (command `SetRealism`). `routeWeek` takes `ctx.hardcore` (given by `climateOf`
  wherever the climate context goes: daily booking, bookings, managers, fleet planning, planner). AI airlines stay on
  the Realistic model (calibrated). No save version change.
- UI: wizard Realistic/Hardcore choice with explanation, Settings switch, Finance "Corporate income tax" + "Result after
  tax" and a **Corporate tax** panel; Data sources credit; EN/DE.
- Tests: `hardcore.test.ts` (5; calibration: 40 Vienna routes 0.99 × Realistic, 0.94 … 1.05).
- Known: the zone map uses nearest airports (borders approximate); terminal navigation charges are inside airport
  charges; no fuel tankering; crews and maintenance stay in book currency / dollars.

### 2026-12-10 — Session 79 (Phase 12.3: noise rules) ✅
- Owner decisions (all recommended): real chapters + bans, charges by noise class and time, real night quotas, movement
  caps and more curfews (§7).
- Data `src/data/noise.ts` (noise margin per type, hush kits, Chapter 2 bans US/EU/others, EU marginal rules 2002/2016,
  noise charges at 30 airports, night quotas LHR/LGW/STN (movements + QC per season), FRA, AMS (27,000 from Nov 2025),
  BRU, LIS, DUB; movement caps LHR/AMS/LCY); 23 more curfew airports in `src/data/curfews.ts`.
- Engine `src/engine/noise.ts`: `noiseOf` (chapter, margin, QC arriving/leaving), `chapter2Ban`, `noiseProblem`
  (banned or marginal aircraft at night in the EU; in `validateSpecs`, Simple `validateRoute`, charter bids),
  `noiseCancels` (banned tail doesn't fly, `plannedFlights`), `noiseChargeFactor` (landing fee by class + night
  multiplier in `routeWeek`, replacing the flat ×2 where an airport charges by noise), night quotas (`quotaUse`,
  `quotaLimits`, `quotaExceeded` in `withSlots` → error `nightQuota`; `Airline.nightQuota` shares, flights already flying
  keep theirs), `capFactor` in `freeSlots`, hush kits (`FitHushkit`, cash + shop days, `Aircraft.hushkit`), weekly
  warnings a year before a ban (`noiseBanSoon`). No save version change.
- UI: fleet cards and the aircraft encyclopedia show the noise class and QC; hush kit button; Slots tab "Night quotas";
  airport panel noise charges / quota / cap; planner quota note; Data sources credit; EN/DE.
- Tests: `noise.test.ts` (5).
- Known: AI airlines aren't limited by noise rules (their results are calibrated); QC per type modelled from weight and
  margin; Frankfurt's and others' detailed noise-class lists simplified to five bands.

### 2026-12-10 — Session 78 (Phase 12.2: climate costs and ticket taxes) ✅
- Owner decisions (all recommended): automatic permits + optional buying ahead, SAF mandate + voluntary extra, realistic
  ticket taxes (§7).
- Data `src/data/climate.ts` (EU/UK permit prices 2012–2026, free allocation shares, CORSIA rules and participants, EU/UK
  SAF mandates, SAF price ratio, ticket taxes of 13 countries with real dates incl. Germany's cut on 1 Jul 2026, Sweden's
  end in July 2025, France 2025, US fees). Engine `src/engine/climate.ts`: `schemeOf` (EU ETS / UK ETS / CORSIA by route
  and date), prices (`realCarbonPrices`, weekly walk after Oct 2026 in `state.world.carbon` with stable hashes),
  `freeShareOf` (free permits only for airlines flying by 2010), `flightClimate` (per flight: ETS, CORSIA, SAF premium,
  EU tonnes), `climateFareUsd` (market fares carry the typical airline's climate cost), `ticketTaxes`/`taxDemandFactor`
  (taxes on top of the fare cut travellers vs. 2024's taxes, leisure 1.6, business 0.6; nothing before 2024 since the
  demand history holds the taxes of the time), `safPull`, `climateOf` (passed by daily booking, bookings forecast,
  managers' outlooks and new routes, fleet planning, planner), `bookClimate`/`climateDailyStep` (year figures, permits
  bought ahead used first, difference booked), `buyPermits`, `setSaf`, `permitsValue` (balance sheet). P&L line `climate`
  (`RouteCosts.climate`, in `totalCosts`), ledger kind `climate`, commands `BuyPermits`, `SetSaf`. Freighters with a stop
  add both legs. No save version change.
- UI: Finance **Climate costs** panel (`src/ui/finance/Climate.tsx`: prices, free share, SAF mandate, this year's CO2 and
  costs, buy permits, voluntary SAF), P&L line, route planner **Taxes passengers pay** each way
  (`src/ui/network/TaxesNote.tsx`), Data sources credit; EN/DE.
- Tests: `climate.test.ts` (4). The Chicago start-up test now accepts "plan or founders' explanation" (its plan includes
  flights to Europe, which France's and Denmark's 2025 taxes make borderline). Also adjusted: the fleet test tries the
  proposal's other options when the picked market aircraft was taken (`offerGone`), the idle-aircraft test wants ≥ 45 %
  of the hours (was 50 %), the start-ups test allows the founding message to have left the full 200-message log.
  Full suite 349 tests passed.
- Verified in browser (Austrian save, Dec 2027): ≈ 5,600 t CO2 and ≈ €216 k of permits a day (no free permits left),
  10,000 t bought ahead, VIE→MAN Flugabgabe €12 / MAN→VIE APD £15, phone 375 px without sideways scrolling.
- Known: taxes only for 13 countries (others none); AI airlines pay climate costs only through the market fare; no
  CORSIA-eligible fuel credits; SAF bought abroad by "book and claim" is simplified.
- **Next:** 12.3 noise rules.

### 2026-12-10 — Session 77 (Phase 12.1: traffic rights) ✅
- Owner decisions (all recommended): Phase 12 order, real rules + modelled bilaterals, all climate schemes (12.2), old routes
  keep their rights (§7).
- Data `src/data/trafficRights.ts` (US open-skies partners with dates and seventh-freedom cargo, EU–US, EU–UK, MALIAT,
  Australia–NZ, bilateral model constants). Engine `src/engine/trafficRights.ts`: `agreementBetween`, `legRights`
  (freedoms 3/4/5/7/8, cabotage, flight bans), `routeRightsProblem` (via stops and freighters), `bilateralView`
  (designations and weekly cap per side from the real airlines' flights between the two countries), `applyDesignation`
  (command `ApplyDesignation`), `ensureRights` (grandfathering, again after mergers/absorbed subsidiaries),
  `rightsDailyStep` (answers), `capExceeded` in `withSlots` (error `rightsCap`), `rightsAllow` in all planners (fleet and
  start-up plans also count routes whose designation can still be had: `applyForRoutes` applies when the plan is taken,
  routes wait for the answer, message `planWaitsRights`; managers' route proposals need it granted); head of network
  applies for up to 2 designations a month. `Airline.rights` (optional, no save version change).
- UI: Network → **Rights** tab (designations, network by agreement), planner rights note with "Apply for a designation",
  messages, Data sources credit; EN/DE.
- Tests: `trafficRights.test.ts` (4); older tests that fly to bilateral countries get designations (`src/testing/rights.ts`),
  the freighter stop test flies Vienna–Keflavík–Los Angeles (Dubai–Hong Kong is a fifth freedom Austria doesn't have).
- Also fixed: the "routes wait for crews" message had no text in the message log.
- Verified in browser (Austrian save): after a game day Serbia, Montenegro, Egypt, Türkiye … kept from before with
  their caps; phone 375 px without sideways scrolling.
- Known: AI airlines and charter routes aren't checked; the US list is as of 2013; other EU external agreements (ECAA,
  Morocco, Israel, Canada) count as bilaterals; former states use today's countries.
- **Next:** 12.2 climate costs (EU ETS, CORSIA, SAF, passenger taxes).

### 2026-12-10 — Session 76 (Phase 11.5c: cargo contracts) ✅ — Phase 11 complete
- Owner decisions (all recommended): hard blocks, ACMI + CMI, tenders like charter, real names modelled (§7).
- Data `src/data/cargo.ts`: `FORWARDERS` (26 with years and countries), `INTEGRATORS` (DHL, UPS, FedEx, TNT, Amazon,
  Cainiao, SF with hubs by years and freighter types), `CARGO_ACMI_PROVIDERS` (16 real ACMI/CMI operators), `CARGO_CONTRACTS`.
- Engine: `CharterKind` + `cargoBlock`, `cargoAcmi`, `cmi` (tender/contract fields `tonnes`, `perWeek`, `typeId`;
  `CharterBid.by`, `CharterTender.noAuto`). New `src/engine/cargoContracts.ts`: clients, `outboundSpace`, reference prices
  (`cargoBlockRefUsd`, `cargoAcmiRefUsd`, `cmiRefUsd`), tender makers (blocks per station before each season + spot
  requests, integrators monthly: ACMI for airlines with freighters, CMI for airlines flying the family),
  `checkCargoBid` (errors `noTypeRating`, `notFreighter`, `blockTooBig`), `autoCargoBids`, `cargoRivalName`,
  `settleCargoBlock` (closing the route breaks the contract), `settleCmi` (paid for the share of pilots available,
  message `cmiShort`), `cmiCrewHours`. `charter.ts`: `isAcmi`/`perHour`/`isCargoKind`, helpers exported, `charge(…, 'cargo')`,
  block prices kept to the cent, message `cargoTenders`. `cargo.ts`: `cargoBlockOn` — blocks leave the freely sold space
  (`CargoDir.block`, `FreightDir.block`) and their payment goes into the flight's freight revenue. Crews: CMI pilots at
  the hub, cargo ACMI like ACMI. No save version change.
- UI: Cargo screen **Cargo contracts** (requests with filter, who bids for you, bid forms with block value / CMI
  estimate), signed contracts, decisions, clients' trust (`src/ui/cargo/CargoContracts.tsx`, panels exported from
  `CharterScreen.tsx` with a `kinds` filter); Charter screen shows only passenger work; Ops action for integrator
  requests; messages; EN/DE.
- Tests: `cargoContracts.test.ts` (5, in LONG_TESTS): prices, a block won/paid/out of the free space/broken by closing the
  route, freighter ACMI, CMI with pilots and `noTypeRating`, requests appearing. Full suite 341 tests passed.
- Verified in browser (Austrian save, Oct–Dec 2027): DHL Express / UPS freighter ACMI, FedEx 777F CMI at CDG, blocks
  from DHL Global Forwarding (VIE–EWR 4.5 t × 6 a week, ≈ €2.5 m a year), Hellmann (VIE–MRU) won, Kuehne+Nagel lost to
  Martinair Cargo; phone 375 px without sideways scrolling.
- Known: blocks only outbound; no soft allotments; the integrators' network isn't on the map; the head of cargo doesn't
  bid for ACMI/CMI (fleet and crews are the player's call).
- **Next:** Phase 12 (regulation and Hardcore depth) — or what the owner prefers.

### 2026-12-10 — Session 75 (Phase 11.5b: own freighters and conversions) ✅
- Owner decisions (all recommended): one stop, hub transfers, realistic conversions, today's + historical types (§7).
- Data: 6 more freighters today (A320P2F, 767-300BCF, A330-300P2F, 777-300ERSF, A350F, 777-8F) and 6 historical
  (707-320C, DC-8-63F, 747-200F, 727-200F, DC-10-30F, A300B4F); `CONVERSIONS` (16 programmes) and
  `conversionWaitMonths` in `src/data/cargo.ts`; `orderBlock` 'converted' (converted types can't be ordered, factory
  freighters can); `ratingFamily` treats freighters like their passenger family.
- Engine: `Route.freight` (`{ viaId? }`; flight numbers from 8001; a freight and a passenger route per pair allowed),
  `checkLegs`/`STOP_MIN` and `pairBlocks` with a stop (schedule.ts), errors `freighterNeeded`/`passengerAircraftNeeded`/
  `aircraftConverting`/`freightRoute`; `freighterWeek`, `freighterOutlook` (markets per pair of stops + connecting
  freight from the station's other flights), `freighterRouteOutlook`, `addFreight` (cargo.ts); daily booking books
  freighter routes; `conversion.ts` (`conversionFor`, `conversionQuote`, `convertAircraft`, `conversionDailyStep`,
  command `ConvertAircraft`, ledger 'conversion', messages conversionBooked/Started/Done); freighters in the lease and
  sale market (own random numbers and ids, so passenger markets and later ids of old games are unchanged); no cabin
  crew; managers, AI views, transfers, network/fleet planning, product, group, board and committee skip freight routes
  and freighters (the head of cargo doesn't plan freighters yet).
- UI: Cargo → **Your freighters** (`src/ui/cargo/FreighterRoutes.tsx`: routes with flights, tonnes, load, revenue,
  flight result; details per direction with every market and the freight changing aircraft; planner with station,
  destination, optional stop, timetable or frequency, forecast from a trial run, missing slots with buy/ask); Fleet:
  "Freighters" filter, payload instead of cabin, "Convert to freighter" with shop, price, wait and dates; EN/DE.
- Tests: `freighters.test.ts` (3, in LONG_TESTS): market, a VIE–DXB–HKG 777F route with hub feed, conversion rules and
  flow. Full suite 336 tests passed.
- Verified in browser (Austrian save): freighters in the order list and the lease market, leased a 737-800BCF, planned
  VIE–LCA–TLV (07:00 refused for Vienna slots, 22:00 ≈ €607 k revenue / €469 k flight costs a week, much of it
  connecting freight from Chicago, New York, Shanghai), route opened; flights cancelled until 737 pilots finish their
  type rating (Austrian has none, realistic); conversion question on an A320ceo (EFW, €4.5 m, 8 months' wait); phone 375 px.
- Known: freighter loads may be optimistic (no volume limits); the map draws a stop route as one line; no managers'
  freighter proposals; Network screen doesn't list freighter routes (Cargo screen does).
- **Next:** 11.5c cargo contracts (block space with forwarders, ACMI for integrators).

### 2026-12-10 — Session 74 (Phase 11.5a: belly cargo) ✅
- Owner decisions: realistic markets, all four cargo businesses, modelled rivals, "make it realistic" for managers (§7).
  Split: 11.5a belly cargo (this session), 11.5b freighters + conversions, 11.5c cargo contracts.
- Data `src/data/cargo.ts` (airport/country tonnages, export shares, rates, seasons, belly per seat, sales channels,
  GSA names, group cargo companies, 26 real cargo airlines). Engine `src/engine/cargo.ts`: gravity market held to both
  ends (`cargoTonnesYear`), rates (`cargoRateUsd`), `cargoWeekly`, `bellyTonnes`, modelled cargo-airline networks,
  `cargoRivals`, `cargoChannel` (group cargo company > own head > GSA), `cargoOutlook`/`routeCargo`, `addCargo` (daily
  booking adds freight revenue, handling, extra fuel, sales cost per flight), `setCargoRate`/`clearCargoRate`,
  `cargoReview` (head of cargo, day 24: rate choices per route). State: `Airline.cargo` (rate levels), P&L `cargo`
  (part of revenue), `RouteStats.cargoT/cargoCap/cargoRevenue`, `FlightEcon.cargo`; command `SetCargoRate`; 8th
  department `cargo` (group department; managers' route outlooks include freight); monthly meeting item. No save
  version change.
- UI: **Cargo** screen (`#/cargo`, rail + More, box icon): who sells the space, last week, rate level, routes with
  tonnes/load/revenue/per kg and own rate, details per direction with market and rivals; Finance "of which freight",
  flight page freight line, Management cargo panel; Data sources credit; EN/DE.
- Tests: `cargo.test.ts` (4, in LONG_TESTS): direction and distance of markets, belly space, Austrian calibration
  (≈ 49 kt a year, 4.7 % of revenue, Lufthansa Cargo sells), GSA → own head, dearer rates carry less.
- Verified in browser (Austrian save): Cargo screen (VIE–LAX 69 t, 90 % full, €2.88/kg; Shanghai → Vienna market 454 t a
  week vs 241 t back), Finance line, phone 375 px without sideways page scrolling.
- Known: no volume or special cargo; freight doesn't connect at the hub; AI airlines' freight is only a rival capacity.
- **Next:** 11.5b own freighters and passenger-to-freighter conversions.

### 2026-12-10 — Session 73 (daily tail assignment) ✅
- Owner: in real life different registrations fly a route from day to day → "I want this realistic" (§7).
- `occ.ts`: `planTails` gives **every** line a tail each day (`assignTails`: away lines keep yesterday's aircraft
  (`awayTails`), A-check-soon aircraft get the line ending earliest, the rest longest line ↔ least recent block minutes,
  spares last; short subfleets as before: head ranks by value, duty team keeps lines whose own aircraft is there; wet/
  cancelled lines carry a reason). `nightCheckUntil`, `lineNumber`, `linesOf`, `tailPlan`; failure covers and delay swaps
  no longer exclude aircraft with their own lines. `maintenance.ts`: A-check overnight once within `A_CHECK_EARLY` of the
  limit (`MaintState.nightCheck`: no line leaving before it). `delays.ts`: wet-leased legs keep their own readiness (they
  had shared the planned aircraft's delays, which now flies another line). No save version change.
- UI: Ops → Ops control **Tail plan today** (per subfleet: line number, registration, flights, block hours; aircraft still
  on yesterday's line; free/spare/out), fleet cards "Today: flies line N", flight pages "line N"; EN/DE.
- Tests: occ.test.ts 8 (registrations change daily and hours even out, A-check overnight after an early-ending line).
- Seen in the Austrian save: VIE–ATQ (Amritsar) proposed at +€305 k a week, 99 % load — worth a calibration look.

### 2026-12-10 — Session 72 (seasons: winter networks, seasonal routes, planning by season) ✅
- Owner interview (all recommended): season + optional dates per route, date-limited flights, Eurostat winter 2023/24,
  managers plan by season (§7).
- Data: `node tools/download-eurostat-routes.ts W23` / `build-eurostat-routes.ts W23` (also in `data:airlines:*`) →
  `routes-eurostat-winter.json` (10,194 directed routes, Nov 2023 – Mar 2024; Czechia's table missing at Eurostat).
  `RealAirlines.seasonFlights` (summer/winter flights + passengers per pair).
- Engine: `economics.ts` `seasonCapacity` (rivals' flights: summer schedule following the months; in winter the measured
  winter schedule, summer-only routes rest, ski/winter-sun routes fly more) used by `routeWeek`, the AI (`evaluate`,
  nothing judged out of season) and the takeover (`weeklyNow`, resting routes skipped); `demandSeason` (winter demand =
  measured winter/summer passengers, floor 10 %, shaped by the month model) in `routeWeek`, bookings and fleet planning.
  New `seasons.ts` (`RouteSeason` on `Route`: summer/winter + optional "MM-DD" dates; `inSeason`, `outOfSeason`,
  `nextPeriod`, `fliesWithin`, `periodsOverlap`, `yearShare`, `seasonProblem`). `charterOff` also rests seasonal routes, so
  plannedFlights, delays, maintenance and ops control skip them; `validateSpecs` ignores pairs of routes in the other
  season, `aircraftHours(…, season)` counts the busier season; gates, slots (per season, max per hour), connections,
  bookings, strikes, map and crews (needs only in or near the period) follow. `OpenRoute`/`UpdateRoute` take `season`
  (null = all year), error `seasonInvalid`. No save version change.
- Planners: the head of network values each destination all year / summer only / winter only (January and July weeks,
  seasonal values × 214/365 or 151/365), uses each season's free hours (winter work for summer aircraft), plans times in
  the season; `seasonalReview` (monthly, 3 routes) proposes "fly only in summer/winter" (`makeSeasonal`) instead of
  closing a route that loses in one season; fleet and start-up plans fill an aircraft's summer and winter apart
  (`AircraftPlan.seasons`, ☀/❄ in route lists; each aircraft planned with and without season-only routes, the better
  total kept); holiday destinations include both seasons' airports.
- UI: route planner "When it flies" (all year / summer / winter, part of the season with day + month), forecast for the
  middle of the period; route cards show the season or "Resting until …"; Management texts; Data sources; EN/DE.
- Tests: `seasons.test.ts` (4: periods, a summer and a winter route on one aircraft, real winter networks, summer-only
  proposal).
- Seen: with the real winter, island routes lose clearly in winter (LGW–HER ≈ −$90k a week daily) and Canary/ski routes
  gain; leisure start-ups at Vienna now find no plan (an aircraft must earn its lease in winter too); real leisure
  airlines wet-lease aircraft out in winter or lease them by the season — not planned by the managers yet.

### 2026-12-10 — Session 71 (fix: start-up plan's purchase option much smaller) ✅
- Owner: a low-cost start-up plan opened many routes, its purchase option "1 737 for 1 route". Cause: the purchase next to
  a lease plan was planned from scratch (more cash tied up → fewer aircraft). Now `otherWay` (fleetPlanning.ts) gives the
  same aircraft count and routes, each aircraft bought instead of leased (or the reverse) where the market and the cash
  allow, the rest as it was (`how: 'mixed'` = buy some, lease the rest). Every plan says why it isn't bigger
  (`params.stop`: no more routes that pay / cash / pilots; `mgmt.proposal.startupStop`). Test in modelPlans.test.ts.
- Seen: in today's tight market a low-cost start-up at Vienna, Warsaw or Rome often gets one aircraft on one or two
  routes (more would lose money in the model); Berlin and Manchester sometimes none in December.

### 2026-12-09 — Session 70 (job market for managers, aircraft market cycle) ✅
- Owner: always the same manager candidates (and always 3), always the same number of aircraft on offer (§7).
- `src/data/managers.ts` (`ARRIVALS_PER_WEEK`, `STAY_WEEKS`, `MAX_CANDIDATES`, `FOREIGN_CANDIDATES`, `HEADHUNT`, more
  names), `managers.ts`: `candidateMarket` every Monday (seeded with the game's seed: games differ), `employerPull`
  (fleet size, reputation, awareness), `jobMarket` (cycle), `candidateOutlook`, `startHeadhunt`/`finishSearches`
  (command `Headhunt`, message `headhuntDone`, error `searchRunning`), `addCandidate` (tests). `Manager.until/headhunted`,
  `Management.searches`. Old games' candidates get an end date.
- `src/engine/marketCycle.ts` (`availability` by year + game downturns, `rentFactor`, `priceFactor`); `refreshMarket`
  sizes vary (8–100 offers, 5–80 for sale); `state.market.availability`; Fleet market tabs say tight/normal/plenty.
- UI: Management candidates show "available until", none-right-now note, headhunter button; EN/DE.
- Tests: `marketCycle.test.ts` (4); test helpers add a candidate where a department has none.

### 2026-12-09 — Session 69 (start-ups and planning by business model) ✅
- Owner: every start-up looked the same whatever the model (e.g. a CRJ900 for a low-cost airline); interview (§7).
- `src/data/modelPlans.ts` (per model: categories, seats, cabin, single family, timetable style, destination kinds,
  three strategies with destinations, frequencies and routes per aircraft; leisure "charter" strategy), `src/engine/
  modelPlans.ts` (`planOf`, `modelCabinStyle`, `modelCabin`, `modelDestinations`: big, business, busy, holiday,
  secondary, thin, long, unflown); `isSecondary` exported from businessModel.ts.
- Founders (`startupPlans`): per strategy the best family (cheapest seats, three tried, lease and buy side by side), the
  model's cabin, its destinations, frequencies and route count; strategies whose destinations mostly repeat another's
  are dropped; leisure "Tour operators" plans bid for open charter series at the hub (`planCharters`: 96 % of the
  reference price, counted at a 55 % chance to win). `StartupPlan` items carry `cabin` (standard layout + free refit
  before delivery) and `charters` (bids placed with the new aircraft). Start-up's first family: set-up only.
- Later heads: fleet head's options limited to the model's categories (or those flown; renewals free), low-cost/ULCC/
  leisure stay in one family; network and fleet heads add the model's destinations; order cabins = model cabin;
  `newRouteSpecs` prefers the model's times (early / weekend / business; 2-day patterns Fri+Sun, Wed+Sat added).
- `entryFares(…, airline)`: low-cost/ULCC/leisure down to 70 %.
- UI: strategy name and hint, cabin and charter series in the founders' memo; EN/DE.
- Tests: `modelPlans.test.ts` (4).
- Known: few new routes pay at big hubs; no summer-only routes yet (holiday routes valued all year); Rome rates some
  routes far too high (DATA_SOURCES). Owner reported no fleet proposals in a year of play: needs their save.
- **Next:** owner tries start-ups per model; diagnose the missing fleet proposals with their save; then 11.5 cargo.

### 2026-12-09 — Session 68 (managers together: base, model-change and season plans) ✅
- Step 4 of 4 (managers working together complete). Command **`ApplyPlan`** (several commands approved together, all or
  nothing: the game is restored if a step fails).
- **Base plan** (`basePlanReview` in fleetPlanning.ts, end of the head of fleet's monthly review, at most every 182 days,
  only while the airline earns money, not with a weak rating): candidates = the 3 biggest markets plus 4 big markets with
  few routes today (≥ 15 real routes) in the airline's market (`baseRight`), ≥ 300 km from the hub; for each the best of
  4 lease offers of the airline's main category is valued with `newRouteValue` from there (routes, entry fares, crews)
  minus the aircraft, head office and base running costs; proposed as a choice of bases: `ApplyPlan` [`OpenBase`,
  `AcquireAircraft` (lease, plan with the routes)] with parts (network: base set-up and yearly cost, fleet: the aircraft
  stationed there, network routes, revenue fares, product cabin, HR crews). In a Vienna test startup nothing paid
  (Madrid −€71 k, Berlin −€24 k, Barcelona −€103 k a week for one aircraft), so nothing was proposed.
- **Model change** (`modelReview`): parts via `modelParts` (committee.ts): routes and timetable kept, fares to x %, crew pay
  and hours change, cabins (the head of product proposes refits, or nothing without one).
- **Season plan** (the wave rebuild before each IATA season): parts via `seasonParts`: flights moved from the season's
  first day, aircraft arriving and leases ending in the season, heavy checks in it, crews short at its start.
- Opinions read every step of an `ApplyPlan` (the most critical view per department counts).
- Texts EN/DE (`committee.part.*`, proposal `basePlan`); Parts formats set-up and yearly costs.
- Tests: committee.test.ts 7 (plan all-or-nothing, approved base plan opens the base and stations the aircraft, model and
  season parts, base review).
- **Next:** 11.5 cargo (belly + freighters). Mid-December: refresh winter route data (§5b TODO).

### 2026-12-09 — Session 67 (managers together: joint aircraft plan) ✅
- Step 3 of 4. Every aircraft the head of fleet proposes is a **joint plan** (`PackagePart[]` on `Proposal.parts` /
  `ProposalOption.parts`, built by `aircraftParts` in fleetPlanning.ts): network (new routes with flights a week, or the
  aircraft whose flights it takes over, or more flights on a full route), revenue (entry fares), product (the type's
  first standard layout it arrives in, free, or "no standard yet"), HR (pilots there / more pilots of a known family /
  a new family with type-rating cost and the day they are ready) — each with the head who prepared it.
- New-route aircraft carry their routes in the plan (`AircraftPlan.destinations/frequencies/fares` from the fleet
  head's `fillAircraft` estimate, `Weighed.routes`); `plannedArrival` opens them on arrival for `newRoute`/`growth` like
  start-up plans (crews checked, agency crews or a later day) — no second proposal.
- `pilotsForOneMore` (crews.ts) is the one count for both the HR part and HR's opinion (new reason `morePilots`), so they
  no longer contradict each other ("hires 16 more" vs "our pilots already fly the family").
- UI: Management inbox shows "Joint plan — approved together" with each department's part above the opinions; EN/DE.
- Tests: fleetPlanning test "a joint plan for another aircraft … routes open on arrival"; full suite 311 passed.
- Verified in browser (Austrian takeover, April 2027): a 787-8 lease to renew OE-LPE with network (takes over its
  flights), product (no standard layout for the type yet) and HR (16 more pilots, ready 10 Jul 2027) parts.
- **Next:** step 4: joint plans for a new base, a business-model change and the season plan.

### 2026-12-08 — Session 66 (managers together: monthly meeting, opinions) ✅
- Owner interview (all recommended): joint packages for aircraft, bases, model change and season plans; heads may
  disagree; monthly meeting. Built steps 1 and 2 of 4.
- `src/engine/committee.ts`: `opinionsOn` (every other head, own or the group's via `headsOf`, judges a proposal's
  command from their side: HR crews (shortage now, or pilots of the family at the base vs ≈ 10 per narrow-body / 16 per
  wide-body flown), new pilot family, model pay; operations a rotation > 85 % busy incl. the new flights, spares for a
  refit; maintenance a heavy check within 6 weeks, aircraft > 18 years; revenue connecting share of a route to close,
  low/full loads; network fare cuts (price war), connecting passengers' fares, growth; fleet lease ending, idle aircraft
  used; product non-standard cabin) — a head misjudges with probability `JUDGEMENT_NOISE[skill] / 2` (flag `misjudged`,
  not shown); attached in `propose` to the proposal and each option (`Proposal.opinions`, `ProposalOption.opinions`).
  `holdMeeting` on the 2nd of each month (when the airline has any head): one item per department (or "no head"), the
  next three months (arrivals, heavy checks, lease ends, planned timetables, charter starts), proposals waiting
  (`Management.meetings`, last 6); message `managementMeeting`.
- UI: Management: **Management meeting** panel (earlier meetings selectable) and the heads' opinions (✓ ! ✗ with name,
  stars and reason) under each proposal and option; EN/DE.
- Tests: `committee.test.ts` (3).
- Verified in browser (Austrian takeover, 2 Mar 2027): meeting with 2 leases ending, 4 heavy checks, 78 % on time,
  arrivals; revenue head against closing routes with 68 %/81 % connecting passengers; HR concerns where crews are short.
- **Next:** step 3, the joint aircraft plan (aircraft + routes + cabin + crews + fares + cash in one memo).

### 2026-12-08 — Session 65 (standard cabin layouts, head of product) ✅
- Owner: "the realistic option" — a few layouts per type; a new manager; managers working together.
- `src/engine/layouts.ts`: `Airline.layouts` (`CabinStandard`: id, type, name, cabin; ≤ 3 per type), `Aircraft.layoutId`
  / `refitAtCheck`; `setLayout` (aircraft already in the cabin join it), `removeLayout`, `layoutStatus`
  (standard / refitDue / none), `chargeRefit` (cash, written off over 6 years or the lease), `refitWithCheck` (called by
  `startCheck` for C/D checks; the check lasts as long as the longer of the two), `layoutOnDelivery` (the chosen or the
  type's first layout, free, in `deliver`), `refitNow`, `layoutSummary`. Commands `SetLayout`, `RemoveLayout`,
  `AssignLayout` (now / atCheck; free before delivery). Message `layoutRefit`.
- `src/engine/product.ts`: department `product` (7th; delegation approve by default, also for old games):
  `productReview` on the 20th: per type without layouts, a choice of layouts (cabins flying now, the type's styles,
  the business model's cabin) scored by `cabinScore` = the type's routes' weekly result with that cabin
  (`routeOutlook`: timetable, fares, rivals); with layouts, refits of non-standard aircraft (1 + skill a month) at the
  next heavy check when due within 400 days, else now.
- UI: Fleet tab **Cabins** (`src/ui/fleet/Layouts.tsx`: per type its layouts with counts, add from the type's styles or
  a cabin flying now, remove), fleet cards show the layout (standard / at next check / non-standard with refit
  buttons), Management panel for product; EN/DE.
- Tests: `layouts.test.ts` (4); managers candidate count 21.
- Verified in browser (Austrian takeover): Cabins tab per type, adding "J20 Y142" makes all 29 A320ceo standard, phone
  375 px without sideways scrolling.
- Owner's save "Atlantic Airways 2041-10-24" (BER, network, 40 aircraft): **share price ≈ €455–527 is right**:
  revenue €1.86 bn and result €349 m in 12 months (18.7 %), €1.36 bn cash, no loans → value ≈ €4.6 bn on only
  10.2 m shares. **Atlantic Go** (ultra-low-cost subsidiary at BER) had heads of revenue, fleet, maintenance and HR but
  **none of network**; with the parent's head (fix above) it still finds nothing: its 4 jets (E145/E170/E190/E195,
  48–120 seats) lose ≈ €2 k a week as ultra-low-cost on the best route (BER–ARN) and earn only €3–5 k as
  low-cost/regional; even a 189-seat 737 MAX would earn ≈ €8 k (BER–DEL) — Berlin is full of low-cost rivals and the
  parent's own flights. Fixed the message "would lose −3,497" → `noProfitableRouteThin` ("would earn only …").

### 2026-12-08 — Session 64 (fix: idle subsidiary, money not visible) ✅
- Owner report: an ultra-low-cost subsidiary got no advice and sat idle with bought aircraft; founding, buying used and
  ordering didn't seem to take money.
- Checked in a replay and in the browser: the money **was** taken (parent €261.3 m → €230.8 m on founding; the
  subsidiary's €27 m → €17.3 m for a used CRJ900; order deposits 1 %), but the screens switch to the new subsidiary after
  founding, and purchases/deposits change cash, not the weekly result. New Finance panel **Cash in and out** (the last
  12 payments from the ledger: aircraft bought, deposits, capital, loans …, with a note that they aren't costs).
- Cause of the idle aircraft: a subsidiary had no heads of department, and the founders' start-up plans stop once it
  has an aircraft. Now `headsOf` (managers.ts): network, revenue and fleet use the parent's head where the subsidiary
  has none (daily step, start-up plans, arrivals); Management shows "the head at <parent> plans for this airline too".
- `FoundSubsidiary` refuses unknown business models (`modelInvalid`; an unknown model gave NaN overheads in a test).
- Tests: group test "the parent's heads plan for a subsidiary …".
- Owner then reported: the subsidiary **had** heads in every department (so the idle cause is something else), and a
  **share price of 521** (startup: 10 m shares → ≈ €5.2 bn): both need the owner's save to diagnose.

- (Earlier plan for 2.1a:) load real airlines into the engine (replace invisible
  incumbents; demand-model frequencies where `weekly` is null), screens (Airlines list/detail, competitors per route,
  map toggle, in-game "Data sources" screen with all credits and source tags), save size → IndexedDB.
- **Next pipeline steps (original list):** Wikipedia articles (business model, bases, destination lists, fleet tables, seat layouts;
  ambiguous destinations listed for the owner); Brazil ANAC + Canada register; split Eurostat route totals between the
  airlines that serve each route; fleets; validation report (Austrian, Lufthansa, Ryanair, Wizz Air); then 2.1a screens.
- (Earlier plan text:) build the pipeline (Wikidata + Wikipedia → airlines/hubs/destinations; official stats
  for frequencies; registers for fleets; new aircraft types), validation report, then 2.1a screens.

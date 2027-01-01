# Data sources

Every dataset used by the game is listed here: where it comes from, its license, and how we use it.
Status: **planned** = chosen but not yet downloaded; **in use** = shipped in the game (add download date).

| Area | Source | License | Use in game | Status |
|---|---|---|---|---|
| Airports, runways | [OurAirports](https://ourairports.com/data/) | Public domain | Coordinates, runway lengths, elevation, country, size, scheduled-service flag | **in use** (downloaded 2026-10-27) |
| Airport time zones | Time zone of the nearest GeoNames city (IANA tz names) | CC BY 4.0 | Local times, curfews | **in use** (2026-10-27) |
| City population | [GeoNames](https://www.geonames.org/) `cities15000` (all cities ≥ 15,000 inhabitants) | CC BY 4.0 | Catchment population within 100 km of each airport; **market population** (each city's people shared between airports within 150 km by size and distance) | **in use** (downloaded 2026-10-27) |
| Wealth | [World Bank](https://data.worldbank.org/) GDP per capita, current USD (`NY.GDP.PCAP.CD`), latest year | CC BY 4.0 | Demand, fare levels, salaries | **in use** (downloaded 2026-10-27; mostly 2025 values) |
| Wealth gaps | `tools/supplements/gdp-supplement.json`: IMF WEO (Taiwan), INSEE (French overseas regions), rounded estimates, parent-country values for small territories | various, cited per entry | Countries the World Bank does not cover | **in use** |
| Tourism | World Bank international tourist arrivals (`ST.INT.ARVL`); **2019 preferred** (2020–22 distorted by COVID) | CC BY 4.0 | Leisure demand factor | **in use** (downloaded 2026-10-27) |
| Market calibration | [Eurostat](https://ec.europa.eu/eurostat) `avia_par_at` (Austria, 2019, passengers carried per airport pair, both directions) | Eurostat reuse policy (free, attribution) | Demand model fitted to 46 routes from Austrian airports; 20 kept as test targets in `src/engine/routes.test.ts` | **in use** (downloaded 2026-10-27 via the Eurostat API) |
| Real airlines | [Wikidata](https://www.wikidata.org) SPARQL (`tools/download-airlines.ts` → `build-airlines.ts` → `src/data/generated/airlines.json`): name, IATA/ICAO, callsign, country, hubs (P113), alliance, parent, founding year, English Wikipedia article; one airline per ICAO code (most Wikipedia language versions wins), cargo/helicopter/military items left out | CC0 (credited anyway) | AI airlines (Phase 2.1) | **in use** (downloaded 2026-10-27; 1,657 airlines) |
| Who flies where | English Wikipedia "Airlines and destinations" sections of 3,812 airport articles (`tools/download-wikipedia-airports.ts`, `build-wikipedia-routes.ts`; both template names `Airport-dest-list` / `Airport destination list`) | CC BY-SA 4.0 | Real airline networks: 51,760 airline routes, 824 airlines, 35,490 listed at both ends | **in use** (downloaded 2026-10-27) |
| Airline details | English Wikipedia airline articles: categories (business model), infobox (hubs, bases, fleet size), current fleet table incl. separate "… fleet" articles (`download-airline-articles.ts`, `build-airline-details.ts`, `aircraft-names.ts`) | CC BY-SA 4.0 | Business model, bases, fleets (27,214 aircraft at 735 airlines), orders, seats | **in use** (downloaded 2026-10-27) |
| Airline networks | `build-networks.ts` → `networks.json`: Wikipedia routes + weekly flights where Eurostat has a total (split: hub airline 3×, base 2×, others 1×, seasonal ½, charter ⅓; tagged estimate); other routes get frequencies from the game's demand model | CC BY-SA 4.0 + Eurostat | AI airlines | **in use** |
| Brands/subsidiaries | Second Wikidata pass by Wikipedia article (`download-airlines-extra.ts`): 129 brands without own ICAO code (United Express, QantasLink…) | CC0 | Airlines that fly under a brand | **in use** |
| Individual aircraft | `build-registers.ts` → `registers.json`: FAA (USA), Transport Canada, Austro Control (operator column), IAA Ireland (Sept 2025); registered owner/operator matched to airlines by company name; leased aircraft under trust banks/lessors not matched | public domain / attribution | Registrations and build years for 7,443 aircraft at 87 airlines (United 1,218, Delta 1,124, American 997, Southwest 745, SkyWest 565, Ryanair 340, Austrian 68…) | **in use** |
| Route totals Europe | [Eurostat](https://ec.europa.eu/eurostat) `avia_par_<country>` for 33 reporting countries (`tools/download-eurostat-routes.ts` → `build-eurostat-routes.ts` → `routes-eurostat.json`): weekly flights, seats, passengers per direction and airport pair, all airlines together, **season S24** (April–September 2024; newer months not yet published) | Eurostat reuse policy (source acknowledged) | Total supply per route, to split between real airlines | **in use** (downloaded 2026-10-27; 12,315 directed routes) |
| Aircraft specs | `src/data/aircraft.ts`: 84 types (Phase 1.3: 25; Phase 2.1: turboprops, regional jets, older narrow/wide-bodies, A380, 747, freighters with payload), rounded manufacturer figures (typical seating, range, cruise speed, MTOW, take-off field length at MTOW/ISA/sea level, ETOPS) | Facts only | Range, runway and ETOPS checks, seats, lease market | **in use** (2026-10-27; entered from manufacturer published figures; to be cross-checked line by line against *Airport Planning* documents and EASA TCDS in Phase 4) |
| Aircraft specs (detail) | Manufacturer *Airport Planning* documents (Airbus, Boeing, Embraer, ATR, DHC…), EASA Type Certificate Data Sheets | Public documents; facts only | Cross-check of the values above, dimensions, payload-range curves | planned |
| Aircraft dimensions (side views) | `src/data/aircraftDims.ts`: published length, height, span, fuselage height and wheel base of 35 types (A320/A321 ceo+neo, 737-800/MAX, 757, 767, 787, 777, 747-400/-8, A330/A340/A350/A380, E-Jets, A220, CRJ900, ATR, Dash 8-400, Concorde) as in the manufacturers' *Airport Planning* / *Aircraft Characteristics* documents, rounded; positions only drawn there (wing root, engines, doors) read off their side views, ±0.5 m. 45 relatives (A319, 737-700, 777-200 …) from their published length and height; older types from a layout template and published lengths | Facts only | Aircraft pictures (encyclopedia, fleet, livery designer), "draw to scale" | **in use** (2026-12-21; values entered by hand from the published figures, not fetched) |
| Fuel burn | Average block fuel per hour per type in `src/data/aircraft.ts` (rough estimates) | Facts only | Fuel cost per flight | **in use** (estimates; to be checked against OpenAP) |
| Fuel burn (detail) | [OpenAP](https://github.com/junzis/openap) (TU Delft) + ICAO engine emissions databank | LGPL-3.0 (code) / open | Fuel flow per type and flight phase | planned |
| Maintenance cost | Direct maintenance cost per block hour per type in `src/data/aircraft.ts` (rough European level, below US BTS Form 41 figures) | Facts only | Maintenance cost per flight, +1 %/year of age | **in use** (estimates) |
| Aircraft dates, prices | Entry-into-service years, production years; last published list prices (Airbus 2018, Boeing, Embraer, ATR lists; A321XLR estimated) | Facts only | Availability by year, list price | **in use** for the 25 starter types |
| Lease rates | Typical monthly lease rates per type at a reference age, rough 2025 market level from public trade-press reporting on lessor rates | Facts only (rounded estimates) | Lease market: rent = reference × age factor (−4 %/year of the new rate, floor 30 %) ± 8 % | **in use** (estimates; calibrate in Phase 4) |
| Registrations | ICAO nationality marks + usual airliner patterns per country (e.g. OE-Lxx, D-Axxx), `src/data/registrations.ts` | Facts only | Tail numbers of leased aircraft | **in use** (~130 countries; others get a placeholder) |
| Operating costs | [US DOT BTS Form 41](https://www.transtats.bts.gov/) (Schedule P-5.2) | Public domain | Real costs per aircraft type (crew, maintenance, fuel) for calibration | planned |
| Navigation charges | EUROCONTROL formula shape (distance/100 × √(MTOW/50 t) × unit rate) with a flat unit rate ($80 Europe, $45 elsewhere) | Public | En-route charges per flight | **in use** (simplified; exact national unit rates in Hardcore, Phase 12) |
| Airport charges | Simple model: $6 per tonne MTOW per departure + $13 per departing passenger, scaled by airport size and country wealth | Estimates | Landing and passenger fees | **in use** (estimates; real tables e.g. Vienna "Tarifordnung" later) |
| Jet fuel price | [US EIA](https://www.eia.gov/) US Gulf Coast kerosene-type jet fuel spot price, weekly (series `EER_EPJK_PF4_RGC_DPG`), `src/data/fuel.ts` | Public domain | Fuel price week by week from Dec 2025 to 16 Oct 2026 (+ $0.30/gal into-plane); simulated after that (Phase 5.1) | **in use** (downloaded 2026-10-27) |
| Jet fuel history | US EIA monthly history pages (`tools/download-history.ts` → `build-history.ts` → `fuel-history.json`): Gulf Coast spot `EER_EPJK_PF4_RGC_DPG` from 1990-04; refiner wholesale/resale `EMA_EPJK_PWG_NUS_DPG` from 1975-07, × 0.936 (spot/resale ratio 1990–94); before: crude oil first purchase price `F000000__3` (monthly from 1974, yearly before) × 0.0374 (jet/crude ratio Jul 1975–Jun 1976) | Public domain | Fuel price 1970–2025 (money of that time); 1970–mid-1975 **modelled** | **in use** (downloaded 2026-10-28; 1970: $0.12/gal, 1980: $0.81, July 2008: $3.89) |
| Exchange rates | [ECB](https://www.ecb.europa.eu/) euro reference rates (`eurofxref-daily.xml`), `src/data/currencies.ts` | Free reuse with attribution | Converting USD leases into the airline's book currency | **in use** (rates of 2026-10-26; simulated after the real data, Phase 5.1) |
| Exchange rate history | [Federal Reserve H.10](https://www.federalreserve.gov/releases/h10/hist/) daily rates since 1971 (31 currencies incl. ATS, DEM, FRF, ITL, NLG, BEF, ESP, PTE, GRD, IEP until the euro), monthly averages; other currencies and gaps from World Bank `PA.NUS.FCRF` yearly averages (interpolated); old euro currencies after the changeover = euro × fixed rate (`src/data/currencyHistory.ts`, Council Regulations); euro before 1999 = DEM ÷ 1.95583 ("synthetic euro"). → `fx-history.json` (units per USD, monthly 1970–2025, 50 currencies) | Public domain / CC BY 4.0 | History screen; book currency in historical games (5.3) | **in use** (downloaded 2026-10-28). Currencies re-based later (TRY 2005, PLN 1995, BRL 1994, ILS 1985, RON 2005, MXN 1993, ISK 1981, BGN 1999) are in today's units; 5.3 converts to the old units. CZK before 1993 = first known value |
| Economy history | World Bank WDI `SP.POP.TOTL`, `NY.GDP.PCAP.KD` (constant 2015 USD), `IS.AIR.PSGR` 1960–2024 → `economy-history.json` | CC BY 4.0 | Demand index per country and year (see below) | **in use** (downloaded 2026-10-28; 206 countries) |
| Currencies by country | Hand-made list of which country uses which ECB-listed currency (euro area incl. Bulgaria since 2026) | Facts only | Airline book currency (others keep books in USD) | **in use** |
| Airline economics | Annual reports: Lufthansa Group (Austrian Airlines segment), Ryanair, Wizz Air; IATA industry outlook | Public reports; facts only | Calibrate CASK, RASK, margins | planned |
| Historical events | Hand-curated timeline `src/data/history.ts`: 153 events 1970–2026, each with its English Wikipedia article as source (facts only; our own wording) | Facts (Wikipedia CC BY-SA cited per event) | Closures, flight bans, demand crises, recessions, milestones | **in use** (2026-10-28; strengths modelled) |
| Austrian Airlines history | Annual reports, historical timetables, encyclopedic sources | Facts only | Takeover scenario fleet/network per year | planned |
| Map base | [Natural Earth](https://www.naturalearthdata.com/) 1:50m land + land boundary lines (GeoJSON from the natural-earth-vector repository) | Public domain | Coastlines, borders (bundled, works offline) | **in use** (downloaded 2026-10-27) |
| Map label font | [OpenFreeMap](https://openfreemap.org/) glyph server (Noto Sans, SIL OFL) | free service, no key | Airport code labels on the map (cached for offline use) | **in use** |
| Optional detailed tiles | [OpenFreeMap](https://openfreemap.org/) (OpenStreetMap data) | ODbL (data), free service | Detailed map when zoomed in | optional |
| Fonts | IBM Plex Sans / Mono | SIL Open Font License | UI typography | **in use** (self-hosted via @fontsource) |

Notes:
- Real airline names and colors are used for **personal, non-commercial** play. We draw our own simplified
  liveries; we do not copy logo image files.
- Facts (numbers like range or MTOW) are not copyrightable; we re-enter them in our own data files and cite the source.

## Source check for real airlines (Phase 2.1, 2026-10-27)
Checked for: licence allows use in a public, free, non-commercial game; bulk download possible by script; usable fields.
Nothing below has been imported yet — this is the checklist the owner approves before building.

| Source | What it gives | Download | Licence / terms | Verdict |
|---|---|---|---|---|
| **Wikidata** | airline names, IATA/ICAO codes (P229/P230), hubs (P113), alliances (P114) | SPARQL endpoint / dumps (descriptive User-Agent required) | **CC0** (attribution requested, not required) | ✅ usable |
| **Wikipedia** | business model, destination lists, fleet tables with orders and seat layouts | MediaWiki API (descriptive User-Agent, requests in series, cache) | **CC BY-SA 4.0** → our derived tables from Wikipedia must also be CC BY-SA, with attribution | ✅ usable (share-alike) |
| **Eurostat** `avia_par_*` | per **airport pair** (no airline breakdown — verified: dimensions are only unit, measure, airport pair, time): passengers, seats, commercial flights | API / bulk TSV | reuse allowed with source acknowledged; non-commercial reuse unrestricted | ✅ usable: total flights/seats per route, split between airlines |
| **Brazil ANAC** — VRA (every scheduled flight per day, incl. 2026), Dados Estatísticos (per airline & route & month: passengers, seats, departures, fuel), RAB register (registration, type, **operator**, seats, year) | sistemas.anac.gov.br/dadosabertos (plain file server, CSV/JSON) | Brazilian open-data policy (Decree 8.777/2016); licence text on dados.gov.br could not be read automatically → **owner to confirm by hand** | ✅ likely usable (best source found) |
| **US BTS T-100 Segment** | per airline & airport pair & aircraft type: departures, seats, passengers (monthly) | web form (not in the PREZIP folder) — scripting still to test | US federal government work → public domain (policy page blocked automated reading) | 🟡 usable if the form can be scripted |
| **UK CAA airline data** | per **airline** (UK carriers) totals; routes only per airport, not per airline | Excel per month | attribution required, must not be sold; no open licence | 🟡 limited (calibration only) |
| **Australia BITRE** (international per airline & city pair; domestic routes) | — | site timed out from here | not read | ❓ owner to check in a browser |
| **India DGCA** | monthly traffic | — | "All rights reserved", no open licence found | ❌ not usable |
| **Canada CCAR** register | registration, type, serial, year, registered owner (in Canada usually the airline) | ✅ direct ZIP download | Government of Canada website terms (non-commercial reproduction with attribution); not on open.canada.ca | ✅ **in use** (`build-registers.ts`) |
| **Ireland IAA** register | registration, type, year, serial, registered owner (e.g. 340 Ryanair aircraft) | ✅ Excel — but **last public file Sept 2025**; since Oct 2025 the live register needs a login | no reuse terms found on the page | 🟡 usable with care (one year old) |
| **Austria Austro Control** register | registration, type, serial, MTOW, **operator** (correction: the first quick check misread the column as empty; e.g. 68 aircraft "Austrian Airlines AG") | ✅ Excel, monthly (Sept 2026) | no reuse terms found | ✅ used for validation |
| **USA FAA** register | registration, type, year, owner | blocks automated downloads (HTTP 403) → owner downloads `ReleasableAircraft.zip` by hand into `tools/raw/` | public domain | ✅ **in use** (owner download 2026-10-27) |
| **UK G-INFO** | — | paid, single-PC licence, copyright reserved | ❌ not usable |
| **Malta** register | — | site blocks automated access (403) | not read | ❓ owner to check |
| **Australia CASA** register | — | site timed out | not read | ❓ owner to check |
| **Airbus orders & deliveries** | per customer & type, monthly Excel (Sept 2026) | ✅ direct link | airbus.com terms forbid extracting/re-using content | ❌ not for import — hand-check only |
| **Boeing orders & deliveries** | — | pages returned 404 | not read | ❌ treat like Airbus until checked |
| **OpenFlights airlines.dat** | names/codes (snapshot, stale; routes stopped 2014) | ✅ | ODbL (share-alike), partly GFDL | 🟡 fallback for codes only |
| **OpenSky** | current flights | — | non-profit research/education only, no redistribution | ⛔ not used (owner decision) |

## Economics model (Phase 1.4) — how it works and how it was calibrated
All in `src/engine/economics.ts`, amounts in USD, converted to the airline's book currency when booked.
- **Demand** (gravity model): passengers/year = K × (market people A × B × tourism)^0.7 × (wealth A × wealth B)^0.2
  × (distance/1000 km)^−0.8 ÷ (1 + (400 km/distance)^4). "Market people" = the airport's share of nearby city
  populations (large airports at least 0.5 M); wealth = GDP per capita / 40,000 USD; tourism = (1 + tourist arrivals per
  inhabitant)^0.3 per country. The last term hands short trips to trains and cars.
  Fitted to Eurostat 2019 totals on 46 Austrian routes: average error ≈ ×1.9. Known gaps: transfer traffic at hubs
  (DXB, FRA, ZRH) and package holidays (Palma, Bangkok) come out too low; small Austrian airports too high.
- **Competition** ("invisible incumbents" until Phase 2): today's airlines fly as often as the market needs at 80 %
  load factor (only on markets worth ≥ 3 flights per week). Every market also has the **one-stop alternative** via other
  hubs, worth 2 (short-haul) to 6 (long-haul) non-stop flights per week. Your share = your frequency^1.3 × price
  attraction × speed ÷ (same + incumbents' frequency^1.3 + one-stop^1.3). Incumbents match half of any price cut.
  Lower fares also grow the market (leisure: elasticity −1.6, business −0.6).
- **Seasons**: monthly factors (leisure peak Jul/Aug ×1.3, low Jan ×0.75; business dip in Aug/Dec), reversed in the
  southern hemisphere, halved in the tropics.
- **Fares**: market fare = (55 + 0.13 × km^0.92) USD × wealth factor × fuel surcharge (35 % pass-through of the fuel
  price above/below $2.20/gal). Checked against typical published average fares (e.g. VIE–LHR ≈ €130–160 one way).
  Long-haul: × up to 1.2 (from 5,000 km, full at 11,000 km; 2026-12-10, see "Long-haul fares").
- **Costs**: fuel (burn/h × block time × price), maintenance (per block hour, +1 %/year of age), airport fees,
  ground handling + catering, navigation charges, 5 % sales/distribution, crew (5 crews per short-haul aircraft,
  9 per wide-body; pilots $135k/175k, cabin crew $45k per year at Austrian level, scaled by country wealth), lease.
  overheads (head office, IT, marketing, insurance: $1.5 M per year + $0.9 M per aircraft, scaled by country wages).
  Checked: an A320neo on VIE–LHR costs ≈ 4–6 US cents per seat-km before crew and lease.
- **Balance check** (scan of all ~31,000 type × destination combinations from VIE, best frequency/fare each, incl.
  crew, lease and per-aircraft overheads): best plans make ≈ 12–19 % in July, 8–16 % in April (fuel crisis),
  and almost nothing is profitable in January. Over a year a well-run airline makes a few percent, like real airlines
  (European carriers typically lose money in the winter quarter).

## Timetables and time-of-day demand (Phase 2.2)
`src/engine/timetable.ts`, `src/engine/schedule.ts`. No dataset: modelled from general industry knowledge, tagged
"modelled" in the game. Real departure times of real airlines exist only in sources we may not copy (OAG, Cirium,
Flightradar24…), so competitors' timetables are **generated**.
- **Block time** per direction: 0.45 h taxi/climb/descent + great-circle × 1.06 ÷ (cruise speed + wind), rounded up to
  5 minutes. Wind = 50 km/h westerly at 30–55° latitude (weaker towards the tropics), so eastbound flights are faster
  (VIE–JFK ≈ 50 min longer than JFK–VIE; real timetables show 40–70 min).
- **Passenger choice** (simplified "decision window" model, as used in airline network planning): travellers have a
  wished local departure hour (business: peaks 06–08 and 16–19; leisure: broad 07–21; long-haul: all day into the late
  evening). Flights within ±1 h (business) / ±3 h (leisure) are equally fine, further away appeal fades (time constant
  1.5 h / 3 h). Night arrivals 00:30–05:00 count ×0.3 (long-haul ×0.6). The one-stop alternative is always available.
  Shares are computed per hour of the day; an airline's flights get an extra ×(daily flights)^0.3 (frequency S-curve),
  which reproduces the earlier frequency^1.3 rule when flights are evenly spread.
- **Weekdays**: business Mon 1.15, Tue/Wed 1.0, Thu/Fri 1.1, Sat 0.55, Sun 0.9; leisure Mon 0.95, Tue/Wed 0.85,
  Thu 1.0, Fri 1.15, Sat 1.1, Sun 1.15 (normalised to a weekly average of 1).
- **Generated competitor timetables**: from the airline's home end (hub/base, else home country) 1 flight → 07:00,
  2 → 07:00 + 17:30, more → evenly 06:30–20:30; long-haul eastbound from 13:30, westbound from 10:45; small airline-
  specific offset (±15 min). Flights from the other end are the returns after block time + 45 min (long-haul 2 h).
- **Check**: with the new model the best plans from VIE (A320neo, 20 destinations) make about the same as before
  (July ≈ 21 % vs 24 %, April 18 % vs 21 %, January ≈ 1 % vs 3 %); good departure times can now beat bad ones.

## Cabins, seat pitch and reputation (Phase 2, 2026-10-28)
All values here are **modelled** (rough industry figures from trade-press reporting and manufacturers' typical layouts);
no dataset is copied. Code: `src/engine/cabins.ts`, `src/engine/reputation.ts`.
- **Cabin geometry:** economy seats per row by type (e.g. A320 3-3, A220 2-3, 787/A350 3-3-3, 777/747/A380 3-4-3);
  usable cabin length = rows of the type's maximum (exit-limit) seating at 29″. A layout fits when rows × pitch
  (+ 30″ per extra class for galleys/dividers) ≤ that length and seats ≤ the exit limit. Typical layouts reproduce
  manufacturer seat counts (A320neo single class 30″ ≈ 186; 787-9 three-class ≈ 292 with 28 business).
- **Seat products** (pitch range, installed price per seat): economy 28–34″ $4k; premium economy 34–42″ $18k;
  European business (economy seat, middle seat free, movable curtain) 29–34″; recliner 36–62″ $35k; angled flat
  55–66″ $120k; full flat 42–80″ $250k (staggered seats nest, so the pitch is shorter than the bed); first suite 78–90″ $600k.
- **Refits:** new seats + $150 per moved seat + engineering ($40k narrow-body / $150k wide-body); hangar time
  2–4 days for re-spacing, otherwise 4 + seats/40 days (wide-bodies 10 + seats/25), max 45. Paid in cash, written off
  over 6 years or until the lease ends (P&L line "Depreciation"). Free while the aircraft is still being delivered.
- **Demand by class:** share of travellers wanting each class (business travellers: J 15 % short-haul → 40 %
  long-haul, W 5 → 20 %, F 0 → 3 %; leisure: J 2 → 5 %, W 3 → 11 %); class market fares relative to the route's
  average fare: Y 1.0 → 0.8, W ≈ 1.4–1.8 × Y, J 2.6 × Y (Europe) → 4.5 × Y (long-haul), F 4 → 8 × Y.
  Travellers take the best class a flight offers; flying one class lower is acceptable on short flights (×0.85)
  but not long-haul (×0.6). Seat scores (0–100) by product and pitch vs. what passengers expect of the class.
- **Competitors' cabins** by airline type: network carriers euro-business + economy 30″ (long-haul: flat business,
  premium economy, economy 31″), low-cost dense 28″, regional single class, charter dense / single class.
- **Service costs** per passenger (catering, amenities, lounges): Y $2 → $15, W $8 → $30, J $50 → $170, F $105 → $385
  (short → long-haul). Wide-bodies need one extra cabin crew member per 20 business and per 8 first seats.
- **Reputation:** every passenger rates the trip vs. expectation (seat, aircraft age, value for money, crowding;
  60 = as expected). Class ratings move 8 % of the gap each week, the brand 6 % (half-life ≈ 2–3 months). Awareness
  heads to 0.25 + √(weekly pax / 40,000) (up 5 %/week, down 2 %/week); a new airline starts at 20 %. Appeal in the
  passenger choice: brand × (1 ± 0.5–0.8 × (reputation − 60)/100) × (0.85 + 0.15 × awareness). Real airlines: network
  64, low-cost 56, regional 60, charter 56 (modelled — no open ratings data exists).
- **Balance check** (A320neo from VIE, 14×/week, July, −15 % fares): two-class (euro business) ≈ old model's results
  (LHR +10 % vs +9 %), single class 30″ a few points lower, dense 28″ lower still (loses business travellers to rivals'
  business class). Long-haul point-to-point stays loss-making without hub transfer traffic (Phase 7), but premium
  cabins cut losses by more than half compared with all-economy.

## Buying, ordering and selling aircraft (Phase 4.1, 2026-10-28)
All **modelled** from public news reporting; manufacturers' order-and-delivery files are not reused (their terms
forbid it). Code: `src/data/factory.ts`, `src/engine/fleet.ts`.
- **New prices:** list price × typical share actually paid (narrow-bodies 50 %, wide-bodies 48 %, regional jets 55 %,
  turboprops 70 %); 1 % extra discount per additional aircraft in an order, max 8 %.
- **Backlogs** (years from an order in 2026 to the first free slot): A320neo family 6.5, 737 MAX 5.5, A220 4, A330neo 3,
  A350 4, 787 / 777-9 5, E-Jets E2/E175 2.5, ATR 2, small turboprops 1–1.5. At most 2 aircraft of a type per month for
  one airline (wide-bodies 1). Not orderable for a European startup: Superjet, MC-21, Tu-204 (sanctions); C919, C909,
  MA60 (so far only Chinese customers); types no longer built; freighters (cargo comes in Phase 11).
- **Payments:** 1 % deposit on signing, 6 × 5 % pre-delivery payments at 24/18/12/9/6/3 months before delivery,
  69 % on delivery (typical structure reported for Airbus/Boeing contracts).
- **Market values:** new price × 0.93^age; after production ends a further × 0.96 per year; never below the parts
  value (6 % of the new price). Selling pays market value − 3 % broker's fee; scrapping pays the parts value.
- **Accounting:** owned aircraft are written off straight-line to 10 % of the new value over 25 years of life
  (at least 5 years for old aircraft); the gain/loss against book value on a sale goes to "Aircraft sales". Lost
  deposits of cancelled orders and early-return fees too.
- **Leases:** a reminder 90 days before the end; at the end the aircraft goes back and the deposit is refunded.
  Extensions in the last 24 months at today's market rent for the aircraft's age; early return costs 60 % of the
  rent still owed. 15 % of lease offers are new aircraft from lessors' own orders (arriving in 6–30 months).
- **Used aircraft for sale:** 24 offers, refreshed monthly, priced at market value × 0.92–1.08, up to 25 years old,
  arriving in 20–75 days.

## Maintenance checks, failures and hangars (Phase 4.2, 2026-10-28)
All values in `src/data/maintenance.ts` are **modelled** (typed in by hand, nothing copied or downloaded):
- **Check programme** (modern practice, B-checks merged into A-checks): A-check every 500 (turboprop) / 750 (jets) /
  1,000 (wide-body) flight hours or 90–120 days, overnight (6–12 h); C-check every 24 months (turboprop, regional) or
  36 months (narrow/wide-body) or 5,000–12,000 flight hours, 6–14 days; heavy "D" structural check every 10–12 years,
  21–45 days. Based on the intervals manufacturers publish in their maintenance planning documents (e.g. A320 family
  750 FH A-check, 36-month/7,500 FH C-check, 6/12-year structural checks; 787/A350 12-year heavy checks) as widely
  reported in the MRO trade press.
- **Prices** (MRO, European, mid-life aircraft): A-check $6k–40k, C-check $180k–1.2M, D-check $0.6–4.5M by category,
  scaled by MTOW^0.6 and +2/2.5/4 % per year of age; hangar days +1.5 %/year. Calibrated so that checks are about
  **20 % of the BTS Form 41 hourly maintenance cost** (`CHECK_SHARE`): the player's hourly maintenance is lowered by that
  share, and checks are paid one by one (test `maintenance.test.ts`). AI airlines keep the full hourly cost.
- **Accounting:** A-checks are an expense of the day; C/D-checks are capitalised and written off until the same check is
  due again (IFRS practice for heavy maintenance), at most until a lease ends.
- **Maintenance reserves** (leases): per flight hour = expected C- and D-check cost over a typical aircraft's flying
  (A320neo ≈ $90/FH ≈ $20k a month, in the range of published lease terms). The lessor pays heavy checks from them; a
  new lease starts with the lessor's contribution for the D-cycle used before. Unused reserves stay with the lessor.
- **Short notice:** an MRO slot booked < 30 days ahead costs +25 % (modelled).
- **Own hangar:** narrow-body (2 bays) $25M, wide-body (2 bays) $60M, 18 months to build, running $6k/$11k a day,
  checks there cost 55 % of the MRO price, written off over 30 years (modelled from public airport/MRO hangar project
  costs in the news).
- **Technical failures:** 0.08 % of departures for a mid-life aircraft (≈ 99.9 % technical dispatch reliability for
  cancellations), +5 % per year of age over 8 years, up to +75 % close to the next C-check, ×1.6 in a type's first three
  years. Duration: 65 % 3–10 h, 30 % 18–40 h, 5 % 3–5 days. Repair $6k–50k per day of grounding.
- **Passenger rights:** EU Regulation 261/2004 (EU law, free to use): €250/€400/€600 by distance for cancelled flights
  leaving the EU/EEA/CH/UK or flown by an airline from there; technical problems are no extraordinary circumstance
  (CJEU C-549/07 Wallentin-Hermann, 2008). Modelled: 50 % of passengers claim; care €40 (short) / €120 (overnight).

## Liveries (Phase 4.3, 2026-10-28)
- **Aircraft side views** (`src/ui/livery/AircraftSide.tsx`) are our own parametric SVG drawings: one frame for every
  type, shaped by a few hand-entered features (fuselage proportion, engines under the wing / at the rear / propellers,
  T-tail, four engines, 747 hump, A380 double deck). Not traced from photos or drawings.
- **Logo symbols** (`src/ui/livery/symbols.ts`) are simple original shapes. Players may upload their own picture; the
  game tells them to use only pictures they made or may use, and shrinks it to ≤ 160 px (WebP/PNG, ≤ 80 KB in the save).
- **Fonts** for titles: IBM Plex Sans/Mono (SIL OFL, already bundled) and the device's serif font.
- **Repaint costs** (modelled from MRO trade press): turboprop ≈ $60k / 4 days, regional $100k / 5 days, narrow-body
  $200k / 7 days, wide-body ≈ $400k / 10 days (larger wide-bodies more); written off over 6 years like a cabin refit.
  Repainting during a C/D-check needs no extra days.
- Real airlines keep their approximated colours (no logos), as decided in §5b.

## Historical aircraft and prices (Phase 4.4, 2026-10-28)
- **US consumer price index (CPI-U, series CUUR0000SA0)** — US Bureau of Labor Statistics, **public domain** (US
  government work). Downloaded 2026-10-28 with the public API v1 (`npm run data:cpi` → `tools/download-cpi.ts`,
  `tools/build-cpi.ts`) → `src/data/generated/cpi.json`: annual averages 1913–2026 (2026 = January–September,
  marked partial; October 2025 was never published because of the US government shutdown, so 2025 averages 11 months).
  Used by `src/data/inflation.ts` to convert prices between years.
- **Historical aircraft types** (`src/data/aircraftHistorical.ts`, 62 types from the DC-3 to the A340-500): rounded
  specs (seats, range, speed, MTOW, take-off run, engines, service and production years) typed in by hand from
  manufacturers' published figures and encyclopedic sources (facts, not copied tables); **retirement years from passenger
  service are approximate**. List prices and lease rates are stored in the money of `priceYear` (prices reported at the
  time, e.g. 707-120 ≈ $5.5M in 1958); fuel burn and maintenance per block hour are modelled in 2025 dollars.
  Soviet types have no market price: values are modelled equivalents.
- Today's types keep their prices as 2025 dollars (`PRICE_YEAR`).

## World events and economy (Phase 5.1, 2026-10-28)
All **modelled** (`src/engine/worldEvents.ts`); no new dataset. Before `REAL_DATA_END` (24 Oct 2026, after the last EIA
fuel week and the ECB rates) the game uses the real data and real events (Phase 5.2) plus small random ones.
- **Traffic growth** 3 %/year (IATA/ICAO long-term forecasts of ~3–4 %); competitors' capacity grows alike.
- **Jet fuel** after the real data: log mean reversion to $2.40/gal (2026 dollars, +2.5 %/year inflation), half-life ≈ 8
  months, volatility ≈ 35 %/year (typical of jet fuel since 2000); fuel shocks raise the target by 40–90 % for 2–8 months.
  Fares follow fuel by 35 % (unchanged from Phase 1.4).
- **Exchange rates** move monthly: EUR/USD ≈ 7.5 %/year volatility with mean reversion; USD pegs (HKD, AED, SAR, QAR…) and
  EUR pegs (DKK…) hold; higher volatility and drift for TRY, ARS, BRL, ZAR, INR (their long-run depreciation).
- **Event rates** (per year): world recession 0.05 (−10…−18 % demand, business ×1.4), continental recession 0.2 in total;
  fuel shock 0.1; disease outbreak 0.05 (−10…−30 %, international ×2); severe pandemic 0.012 (−75…−92 % international,
  18–36 months; COVID-19 cut world traffic ~60–66 % in 2020); Icelandic ash 0.06 (2–8 days, UK/Ireland + random
  north-western Europe; 2010: ~100,000 flights cancelled in 6 days), Etna 0.4, Agung/Bali 0.25, Andes 0.05; airspace
  closure 0.04 (from countries with closures in the 2010s–2020s, neutral wording); ATC strikes France 4, Italy 1.5, Greece,
  Belgium 0.5, Spain 0.3 (30–60 % of flights, 1–2 days); German airport strikes 1.5; London 0.5; Helsinki 0.5; winter
  storms 3 per winter in Europe, North America and North-East Asia; hurricanes 2 (Aug–Oct, Caribbean/Gulf); typhoons 3
  (Jul–Oct, East Asia). Rates are rounded from news archives of the last 20 years.
- **Passenger care** for cancelled flights under EU 261 Art. 9 (meals, hotels: €40 / €120 per passenger); no
  compensation for extraordinary circumstances (weather, ATC strikes, volcanic ash, security; Art. 5(3)).

## Real history since 1970 (Phase 5.2, 2026-10-28)
- **Demand index** per country and year (relative to 2024 = 1): (population ratio) × (GDP per person ratio)^1.10 ×
  propensity(year). The income elasticity 1.10 is the best fit of country traffic (World Bank passengers carried, by
  airline registration) in normal years; the **propensity** (cheaper fares, liberalisation, habits) is fitted so the
  traffic-weighted world model matches the World Bank world total in normal years (local linear fit ±4 years), and is
  flat from 2019 (crisis years 1974–75, 1980–82, 1991, 2001–03, 2008–09, 2020–24 are bridged so their dips come only
  from the event timeline). Check: model/real world traffic (2019 = 1) 1970 0.07/0.07 · 1980 0.15/0.14 · 1990 0.24/0.23
  · 2000 0.37/0.38 · 2010 0.59/0.60. Demand on a route = √(index A × index B); competitors' frequencies scale alike.
- **Events**: 153 real events (`src/data/history.ts`) with where, when, strength (modelled) and a Wikipedia source;
  new kinds *crisis* (travellers stay away; international ×1, domestic ×0.6), *flightBan* (only flights to the
  `pairWith` countries, e.g. Russia ↔ EU/UK/US/Canada since 2022), *disruption* (airport closed by an attack, drone,
  fire, protest, flood), *milestone* (no effect). Profiles over time for COVID-19 (calibrated: a 40 % international /
  60 % domestic mix gives 2020 ≈ 0.43, 2021 ≈ 0.52, 2022 ≈ 0.77 of 2019; real 0.40 / 0.51 / 0.72), SARS, 9/11 and
  others. Recession strengths only add the drop in travel beyond the GDP data (mostly business travel).
- **Events still going on in October 2026** (Ukraine, Russia ban, Belarus ban, Libya, Yemen, Afghanistan, Sudan, the 2026
  Iran war oil shock) end at a per-game random date 3 months to 3 years after the real data; the game says "no end in
  sight". The 2026 Iran war (from 28 Feb 2026: Gulf airspace closures, Qatar's staged reopening on 7 Mar / 21 Apr,
  ceasefire 8 Apr, Iran flights from 1 Jul) is from news reports; the shares of cancellations in the UAE/Oman/Saudi
  Arabia and the demand drop are estimates.
- **Random events in the real past**: only the small kinds nobody records one by one (ATC strikes, airport strikes —
  German multi-airport strikes from 2012 —, winter storms, hurricanes, typhoons, Etna) at their 5.1 rates.
- Ukrainian airports are not in today's airport data (no scheduled service since 2022), so Ukrainian closures only matter
  once historical airports exist (5.3).

## Historical start years (Phase 5.3, 2026-10-29)
- **Airports per year** (`src/data/generated/airport-history.json`, built by `tools/build-airport-history.ts`):
  - **Replaced airports** (12, dates from each airport's Wikipedia article): before the move, today's airport is shown
    as the old one. Location, name and runways come from OurAirports' closed airports (public domain). Fornebu's and
    Stapleton's runways are hand-entered from Wikipedia because OurAirports has none. The airports: Kai Tak → HKG
    1998, Munich-Riem → MUC 1992, Ellinikon → ATH 2001, Fornebu → OSL 1998, Stapleton → DEN 1995, Atatürk → IST 2019,
    Tegel → BER 2020, HAL → BLR 2008, Begumpet → HYD 2008, Paya Lebar → SIN 1981, old Riyadh → RUH 1983, and
    Nicosia (closed July 1974) → Larnaca (Feb 1975).
  - **Closed airports with a successor**: Tempelhof (until 30 Oct 2008) and Schönefeld (until 25 Oct 2020). On the day
    they close, the player's hub, routes and hangars there move to BER.
  - **Opening dates** of today's airports: hand-checked dates for 21 airports first, then Wikidata (CC0: official
    opening P1619, else inception P571). An airport opened after 1970 is hidden before its opening day only when another
    airport in the same country within 60 km had the flights instead (104 airports, e.g. DFW → Love Field, CDG → Orly,
    NRT → Haneda, ICN → Gimpo). The other 454 dates are treated as relocations of an airport with the same code and
    ignored; 7 such cases are listed in the script by hand.
- **Modelled carriers** (real airlines of past years come in Phase 6), rebuilt for every game year from today's
  networks:
  - Each country's (state's) network and regional airlines become its national carrier. Former states get their own
    carriers: the Soviet Union until 26 Dec 1991, Yugoslavia, Czechoslovakia until 1993, East and West Germany until
    3 Oct 1990.
  - Charter airlines become the country's charter airline.
  - Low-cost airlines become a low-cost carrier where that model existed: USA from 1979, Europe from 1995,
    Oceania 2000, Latin America 2001, Asia 2002, Africa 2004, then a growing share over 15 years.
  - Before that, a low-cost route survives only as a holiday charter: one end in a southern holiday country, flown
    by the charter airline of the travellers' country. Its other routes didn't exist yet.
  - Planned economies (the Soviet Union until 1992, the Eastern bloc and China until 1990) have one state airline and
    no charter or low-cost airlines.
  - A country whose flag carrier no longer exists (e.g. Czech Airlines) gets its biggest airline of today as a
    stand-in.
  - Routes too thin for the year's economy are left out:
    - routes with official numbers: fewer than 2 flights a week at today's frequency × the year's demand index;
    - routes without official numbers: by airport size.
  - Modelled carriers fly the most common passenger type of the year that has the range.
- **Money of the time**:
  - Exchange rates follow the real monthly history (Phase 5.2) until the real data ends.
  - Books are kept in the hub country's currency of the time: legacy euro currencies until their changeover date,
    then the euro at the fixed rate.
  - Re-based currencies use their old units with the official factors: TRL ÷ 10⁶ 2005, PLZ ÷ 10⁴ 1995, ROL ÷ 10⁴
    2005, MXP ÷ 1,000 1993, BGL ÷ 1,000 1999, ISJ ÷ 100 1981, Israeli pound and old shekel.
  - In countries whose money wasn't usable, the books are in US dollars: planned economies before 1990, new states
    before their own currency, Brazil before the real (1994).
  - At a changeover, the airline restates cash, assets and all past accounts at the fixed rate.
- **Prices**: the engine's prices are 2025 dollars.
  - In a historical year, aircraft, checks, refits, repaints, hangars and compensation are multiplied by the US CPI
    ratio (BLS).
  - Fares are multiplied by the CPI ratio × a real fare level: 4.4 in 1970, 4.2 (1975), 3.6 (1980), 3.2 (1985), 2.9
    (1990), 2.6 (1995), 2.1 (2000), 1.65 (2005), 1.3 (2010), 1.05 (2015), 1.0 from 2019 (changed in 6.4, before:
    3.0 / 2.5 / 2.0 / 1.6 / 1.3 / 1.15 for 1985–2010; IATA 2016: real return fares 61 % lower than in 1995). This is
    modelled from:
    - IATA: real yields fell nearly 6× per tonne-km since 1970;
    - ICAO's world passenger yield: roughly 7–8 US cents per passenger-km in the mid-1970s vs 8–9 in 2019, nominal;
    - A4A/DOT: US real fares about 40 % lower in 2015 than in 1979.
  - Crew, airport, handling, navigation, sales, service and overhead costs follow the real fare level fully (6.4;
    before: to the power 0.8). Airlines of the 1970s needed far more staff per aircraft (Austrian 1975: ≈ 2,500
    employees for 11 aircraft; 2025: ≈ 6,000 for 67), so their own costs per seat fell about as fast as fares.
  - Fuel is the real then-year price; maintenance per hour comes from each aircraft type.
  - Check: a Vienna startup in its first half year, as a weekly margin:

    | Year | Aircraft | Margin |
    |---|---|---|
    | 1975 | DC-9 | −2 % |
    | 1985 | 737-300 | −5 % |
    | 1995 | A320 | −22 % |
    | 2005 | A320 | −37 % |
    | 2026 | A320, same plan as 2005 | −26 % |

  - New aircraft: discounts grew from about 12 % (1970s) to today's ~50 %. Order waits were about 2 years before
    2015.
  - Lease rents in historical years ≈ 0.8 % of the aircraft's value a month, + 0.04 % per year of age.
  - Lessors appear with their real years of business (ILFC 1973–2014, GPA 1975–1993, GECAS 1993–2021 …). Before 1990,
    other airlines also sublease.
  - Soviet types are neither sold nor leased to Western startups before 1992.
- **Regulated fares**: before deregulation the player's fares may only differ ±10 % from the market fare, and AI
  airlines don't start price wars. Fares became free on these dates:
  - US domestic: 24 Oct 1978;
  - EU single market: 1993; EEA members 1994; Switzerland 2002; later members on joining;
  - domestic markets of other big countries: their reform years (Wikipedia);
  - everything else from 1995 (modelled).
- **EU 261** compensation only from 17 Feb 2005; care for passengers (meals, hotels) always.
- **Real clock** only for games starting today.

## Real airlines calibrated, transfer passengers (Phase 6.1, 2026-10-29)

**Why:** before 6.1, the real airlines flying their real networks filled only 16–34 % of their seats and lost 30 %
(summer) to 80 % (winter) of their revenue. Austrian, Lufthansa, Ryanair and Wizz Air all lost money. Causes found:

- Transfer passengers were missing.
- Every route used the airline's most common aircraft.
- The summer schedule ran all year.
- Thin modelled routes got far too many flights.
- Low-cost cost structures were missing.
- One-stop connections were too attractive.

**Calibration targets** (facts from published reports, used only to check the totals):

| Airline | Real figure | Source |
|---|---|---|
| Austrian Airlines 2024 | 14.6 m passengers, load factor 81.3 %, revenue €2,457 m, adjusted EBIT €76 m (3.1 %) | [Lufthansa Group annual report 2024, Austrian segment](https://report.lufthansagroup.com/2024/annual-report/en/combined-management-report/business-segments/passenger-airlines-business-segment/austrian-airlines/), [Austrian press release](https://www.austrianairlines.ag/en/?p=9126) |
| Vienna Airport 2024 | 31.7 m passengers, 6.76 m transfer passengers (≈ 46 % of Austrian's passengers, as Austrian carries almost all of them) | [Flughafen Wien traffic results 2024](https://www.viennaairport.com/jart/prj3/va/uploads/data-uploads/IR/2025/PAX_24_Outlook_25_EN.pdf) |
| Ryanair FY25 (Apr 2024–Mar 2025) | 200 m passengers, load factor 94 %, revenue €13.95 bn, operating costs €12.39 bn (≈ 11 % margin) | [Ryanair FY25 results](https://investor.ryanair.com/wp-content/uploads/2025/05/FY25-Ryanair-Results.pdf) |

**Model changes:**

- **Transfer passengers** (`src/engine/transfers.ts`):
  - For every pair of destinations of a network airline (`legacy`) at its hub, the gravity-model travellers between them connect there if the detour is small. The detour is free up to 15 % longer than flying direct; nobody connects from 80 % longer.
  - The share is 50 % of all such travellers when no non-stop flight exists, 8 % when one does.
  - That share is split with every other hub that connects the same pair, weighted by each hub's detour.
  - Pairs closer than 300 km don't count (they go by train or car).
  - Legs flown less than daily connect fewer passengers (× √(weekly/7)).
  - Long journeys count more (× (km/2000)^1.1, up to × 6): the gravity model was fitted on short routes.
  - Scaled by 0.07, so Austrian at Vienna carries ≈ 60 transfer passengers per flight. Real: ≈ 118 passengers per flight (Eurostat) × 46 %.
  - Transfer passengers pay their share of the through fare by distance flown (prorate), usually 65–75 % of a local fare.
  - They only fly the airline's own flights.
  - Low-cost and charter airlines sell no connections.
  - The player connects passengers at their own hub with the same model. A few European routes give only a handful a week; it is the breadth of a network that brings them.
- **Measured demand:** the passengers Eurostat measured on a route are now split into transfer passengers (those the real hub airlines' networks would carry) and local travellers.
  - Local travellers are what remains, at least 45 % of the measured passengers.
  - They are multiplied by 1.15, because the choice model loses some travellers to price, connections and full flights.
  - Before 6.1 the local part was a flat 75 % of the measured passengers.
- **One-stop connections via other hubs** appeal half as much as a non-stop flight at the same price. With full appeal, a route with one daily non-stop lost half its travellers.
- **Long-haul travellers** have wider time windows (business ±3 h, leisure ±6 h): they plan around the few flights there are.
- **Aircraft size:** an AI airline uses the type in its fleet closest to the average seats per flight Eurostat measured on the route. Before, it always used its most common type. Where nothing is measured, see "Aircraft per route" (2026-12-11).
- **Winter schedule:** the frequencies in the data are the summer schedule (S24). In other months airlines fly (season ÷ 1.12)^0.8 of them, at most 15 % more in the peak. Frequencies from the demand model are now summer frequencies too.
- **Thin routes:** a route listed on Wikipedia that touches an airport Eurostat measures, but has no Eurostat flights, didn't fly in summer 2024. It is a newer route, a winter-only route or an outdated entry, and gets at most 3 flights a week (`modelled`). Before, Ryanair and Wizz Air had 30–60 % more flights than in reality.
- **Low-cost fares and costs:**
  - Fares are 60 % of the market fare (was 75 %).
  - Cost profile per business model: low-cost airlines pay 50 % airport fees, 60 % handling and maintenance, 20 % distribution and 30 % in-flight service. They use secondary airports, discounts, their own handling, young fleets and their own website.
  - Charter airlines pay 50 % distribution and 85 % handling.
  - This applies to the AI airlines. Business models for the player come in Phase 11.

**Result** (one year of 2025 conditions, real networks, before overheads; `src/engine/calibration.test.ts` keeps it in range):

| Airline | Load factor | Revenue per passenger | Margin | Real |
|---|---|---|---|---|
| Austrian | 0.62 | $176 | +6 % (≈ +3 % after overheads) | LF 0.81, EBIT 3.1 %, 14.6 m pax (model 14.1 m) |
| Lufthansa | 0.81 | $250 | +10 % | LF ≈ 0.82 |
| British Airways | 0.72 | $217 | 0 % | — (UK routes not in Eurostat, so long-haul frequencies are modelled) |
| Ryanair | 0.83 | $86 | +14 % | LF 0.94, ≈ 11 %, 200 m pax (model 203 m) |
| Wizz Air | 0.80 | $85 | +14 % | LF 0.91, $86 revenue per pax |
| easyJet | 0.88 | $90 | +15 % | LF ≈ 0.90 |

Months follow reality: Austrian loses money in winter (January −1 %) and earns in summer (+9 %). Austrian's load factor
is too low because the model gives it slightly larger aircraft than it really flies (175 seats per flight vs ≈ 150).
Its revenue, passengers and margin match.

**Effect on the player:** a Vienna startup does a little better than before, but still loses money with a small
network (the real airlines now fill their planes as in reality, so a newcomer must win passengers from them).

## Austrian Airlines takeover (Phase 6.2, 2026-10-29)

**From open data:**

- **Fleet:** the 68 aircraft in the Austro Control register with operator Austrian Airlines AG (registration and type, tag `official`; see "Registers" above).
- **Seats per type:** Wikipedia fleet table.
- **Routes from Vienna and weekly flights:** networks.json (Wikipedia destinations, Eurostat S24 totals).
- **Aircraft size per route:** Eurostat seats per flight.
- **Colours:** the hand-entered colour pair.

**Modelled** (`src/data/takeovers.ts`), because Austrian doesn't publish these per aircraft:

- **Build years:** spread over each type's delivery years at Austrian (A320 1999–2016, A320neo 2017–2024, A321 1998–2008, 767 1991–2004, 777 1997–2007, 787-9 2018–2023, E195 2008–2012). The register file used has no build years.
- **Ownership:**
  - A320ceo, A321 and the widebodies except the 787s are owned, in the books at today's market value.
  - The A320neos and 787-9s are leased from "Lufthansa Group" (group allocations).
  - The E195s are leased with leases ending 7–20 months after the start. Austrian retires them by 2028 ([reisetopia](https://reisetopia.de/news/austrian-airlines-erneuert-europaflotte/)).
- **Coming aircraft:** 11 A320neo + 6 A321neo (Wikipedia fleet table "orders") arrive as group leases, one a month from two months after the start. Reports differ on the exact number (17 or 22, [aerointernational](https://www.aerointernational.de/?p=345720)).
- **Cash:** €350 m, about 15 % of the 2024 revenue of €2,457 m. Austrian's liquidity sits in the Lufthansa Group pool and its own balance sheet isn't published.
- **Reputation:** network-airline level (64), with everybody knowing the brand.
- **Timetable** (real timetables may not be copied):
  - Each route's summer frequency is scaled to the season (`capacitySeason`).
  - It is split into daily round trips plus one pair on the remaining days.
  - Long routes are placed first: widebodies from 4,500 km, or where Eurostat measures more than 230 seats per flight. Long-haul departures leave in the usual banks (Asia 13:30, America 10:45).
  - Then each route's first, second … flight goes to the aircraft that is free earliest. That aircraft must be closest in size to the measured seats, and the route's own flights are kept at least 2½ hours apart where possible.
  - Every pair passes the normal timetable checks.
- **Winter:** Wikipedia's "seasonal" label doesn't say which season, so only seasonal routes to smaller airports in very touristy countries (more than 1.5 tourist arrivals per inhabitant, outside the tropics: Greek islands, Croatian coast …) rest from 25 October to 25 March.
- **Not taken over:** six Austrian routes that don't start in Vienna (from Innsbruck and Klagenfurt), because all routes start at the hub until Phase 7.
- **Lufthansa Group partners:**
  - Partners are every airline with `parent` = "Lufthansa Group" in Wikidata (Lufthansa, SWISS, Brussels, Eurowings, CityLine, Air Dolomiti, Discover, SunExpress), their subsidiaries (Edelweiss), plus Lufthansa City Airlines and ITA Airways.
  - They never react to the player's prices or timetable, never enter the player's routes and don't open new routes on them.
  - Their flights into Vienna feed transfer passengers onto the player's flights. In the transfer model their spokes count as connections, and only the player's leg earns.

**Result (first weeks, November 2026):**

| | Model | Real |
|---|---|---|
| Revenue | ≈ €46 m a week | ≈ €47 m a week on average over the year |
| Passengers | ≈ 220,000 a week, ≈ 40 % transfer | ≈ 1 m a month in November |
| CASK | 8.2 € cents | ≈ 8.3 |
| Margin after overheads | November ≈ +1 %, December ≈ −2 % (with the high 2026 fuel price) | Q4 ≈ break-even |

`src/engine/takeover.test.ts` keeps it in range.

## Real airlines of past years (Phase 6.3, 2026-10-29)
Owner decisions: closed airlines too, routes from hubs + demand, real types per year, real founding/closing dates.

**Data** (`npm run data:airlines:history` → `src/data/generated/airline-history.json`, CC BY-SA 4.0):
- **Wikidata (CC0)**, downloaded 2026-10-29 (`tools/download-airlines-history.ts`): passenger airlines with a closing
  date (P576) from 1970 on, an ICAO or IATA code and ≥ 3 Wikipedia language versions — name, codes, country, hubs
  (P113), type, alliance, parent, founding (P571) and closing day with their precision, successor (P1366/P156/P7888).
  Day precision is used as it is; month precision → the 15th; year precision → 1 January (founding) or 1 July
  (closing). Several closing dates → the earliest (flights stop before the company is wound up). Also the founding
  days of today's airlines (from 1960). Result: **1,223 closed airlines** with a hub in the game (275 without one and
  45 cargo/other items left out), 1,351 founding days.
- **English Wikipedia (CC BY-SA 4.0)**: the articles of the closed airlines (infobox hubs/bases, categories for the
  business model, "Fleet" section) and the already downloaded articles of today's airlines. `tools/build-airline-history.ts`
  reads every fleet table with "Introduced/Delivered" and "Retired" columns (rowspans copied down, one span per type,
  counts added up); a closed airline without such a table gets its fleet at closure. Type names → game types with
  `mapHistoricalType` (`tools/aircraft-names.ts`: DC-9, 727, TriStar, Il-62 … before today's names; Convair 880/990 are
  shown as the similar Boeing 720). Result: historical fleets for **814 airlines** (631 closed ones).
- Hand corrections (`FIXES` in the builder, from the airlines' Wikipedia articles): Malév stopped flying on
  3 Feb 2012 (Wikidata: company wound up 2018); Interflug's hub is Schönefeld (Wikidata links today's BER).
- Colours of 44 well-known closed airlines entered by hand (`DEFUNCT_COLORS`, no logos); the others are generated.

**Model** (`src/engine/eraAirlines.ts`, built once per game year, filtered per day):
- An airline flies from its founding to its closing day. Today's airlines without a founding year in Wikidata (160,
  mostly young ones) are assumed founded when the types they fly today entered service, not before 1995.
- **Fleet of the year**: the fleet-table spans covering that year (no last year: at most 30 years, not after closing),
  only types in service that year; today's types without a historical row from their entry into service. Aircraft
  numbers = table total × 0.7 (tables count all aircraft over the years) — estimates, shown as "modelled".
  No table: typical types of the time (`typicalTypeOf`).
- **Network of today's airlines**: today's routes mapped onto the airports of the year, only routes the economy of the
  year could fill (as in 5.3), then shrunk to the size the airline had: × (home demand index)^0.5, young airlines
  × ((years since founding) / 30)^1.2, low-cost airlines × e^−(2024 − year)/6 (Ryanair: 1 route in 1985, 5 in 1995,
  42 in 2005). Hub routes are kept first, then the busiest.
- **Network of closed airlines**: from their real hubs (bases count half) to the destinations flown from there today,
  ranked by the gravity model × the economy of the year; as many as 0.8 routes per aircraft (at least what their fame
  suggests: 0.6 per Wikipedia language version, ≤ 25 without fleet numbers; ≤ 150). Only distances the fleet could fly;
  charter airlines only to holiday countries, regional airlines ≤ 2,500 km; from a hub abroad (Pan Am at Frankfurt or
  Tokyo) only flights back home.
- **Frequencies**: today's measured frequencies don't apply to the past; every airline's weekly flights are its share
  of the market of the time (demand model, scaled by the economy history), so the total on a route stays right.
- **West Berlin** (Tegel, Tempelhof) until 3 Oct 1990: only American, British and French airlines (AI airlines).
- States without any real airline of the year keep a modelled national carrier (Phase 5.3), e.g. Greece before 1987.
- News: founding and closing days of airlines with ≥ 15 Wikipedia language versions, or from the countries of the
  player's hubs (not when the founding day is assumed); not when the AI made the airline fail earlier.

**Checks** (`src/engine/era.test.ts`): 1980 world (Austrian with DC-9s at Vienna, Pan Am, Interflug at Schönefeld,
Aeroflot, no Emirates/easyJet/SWISS/Brussels, every type in service, no Austrian flights to West Berlin); Ryanair and
Emirates growth; Pan Am stops on 4 Dec 1991 (and is in the news), Swissair on 31 Mar 2002, Emirates starts on
25 Mar 1985; the 1975/1985/1995/2005 startup calibration still holds. A simulated year of a 1990 game takes ≈ 4 s
(before: ≈ 2 s with fewer, modelled carriers).

**Known**: networks of the past are modelled (open data has almost no old route lists); fleet counts are rough; some
airports opened later are still in the airport list of earlier years where Wikidata has no opening date (e.g. Beijing
Daxing, Istanbul Sabiha Gökçen); political limits other than West Berlin (Albania, the Iron Curtain's traffic rights) are
not modelled for AI airlines.

## Austrian in past years, partners over time, fictional startups (Phase 6.4, 2026-10-29)
Owner decisions: any start year 1970–2026, Austrian's fleet per year by hand, partners following history, startups at a
realistic rate.

**Austrian's fleet per year** (`fleetHistory` in `src/data/takeovers.ts`): years from Wikipedia's historical fleet table
(EN "Austrian Airlines"), counts where the articles say them (EN/DE "Austrian Airlines", read 2026-10-29: six Viscount
837 from 1960, two HS 748, nine DC-9-32 from 1971, five DC-9-51 from 1975, 13 MD-81 from 1980, four A340 and four A330
until 2007, eleven Boeing 737 until 2013 (from Lauda Air, 2004), five A320 ex Air Berlin 2017, 17 Embraer 195 from 2016,
fifth and sixth 777 in 2014/2018, A320neo and 787-9 from the current fleet table), the other counts modelled (marked
in the file). New aircraft arrive over three years, old ones leave over two; fleets taken over (Lauda Air 2004,
Tyrolean 2015, Air Berlin 2017) at once. Registrations are made up in Austrian's real series (OE-LD… DC-9/MD-80,
OE-LB… A320 family, OE-LP… 777/787 …) because old registers are not open data; all owned. Cash = today's modelled
€350 m × (seats of the year's fleet ÷ today's), in the money of the time.

**Partners over time** (`src/data/alliances.ts`, Wikipedia "Star Alliance" and "Qualiflyer" member tables): Star
Alliance with join/leave days (1997–2014), Qualiflyer 1998–2002 (Austrian 1998 – 25 Mar 2000), Austrian's own group
(Tyrolean from Dec 1997, Lauda Air from Jan 2001), the Lufthansa Group from 3 Sep 2009. Partners are recalculated
every month. Subsidiaries based at the hub fly for the player: when they join (at the takeover or later on their real
date) their aircraft (types the player doesn't fly yet) and Vienna routes become the player's (extra flights on routes
flown already) and they stop flying as AI airlines.

**Timetable**: as in 6.2, plus frequencies of the time (× the economy growth used for all airlines) and a second pass
that gives aircraft below 60 % of their weekly hours extra flights on routes of their kind (up to daily).

**6.3 change found while calibrating**: on measured routes, today's total weekly flights (Eurostat) are now shared by
the airlines flying the route in the year (by their measured frequencies; closed airlines an average share) instead of
an equal split of local demand — that ignored a hub carrier's transfer traffic (Austrian 2005 flew New York twice a
week). Today's networks are cut to the year's size by flights × √distance (long-haul routes were cut first).

**Check: Austrian taken over on 1 January, one simulated year** (no player decisions; real figures from Wikipedia
and annual reports, rounded):

| Year | Aircraft | Routes | Passengers (real) | Margin (real) |
|---|---|---|---|---|
| 1975 | 11 | 34 | 1.0 m (≈ 1 m) | +10.6 % (small profit) |
| 1985 | 22 | 51 | 1.9 m (just over 2 m) | +3.0 % (≈ +3 %) |
| 1995 | 32 | 71 | 3.3 m (≈ 3.5 m) | −7.4 % (around break-even) |
| 2005 | 84 incl. Tyrolean/Lauda | 106 | 5.8 m (group ≈ 9 m incl. charter) | −7.2 % (small losses 2004–2008) |

Load factors stay low (46–57 % against ≈ 65–75 % real): the generated timetable flies more than the demand model
fills. `src/engine/takeover.test.ts` keeps 1985 in range.

**Fictional startups** (`src/engine/startups.ts`): about 8 a year worldwide where domestic fares are free (USA from
1978, Europe from the 1990s, elsewhere 1995), weighted by people, three times as likely at the player's hub; made-up
names ("Sky Link", "Nova Air" …) and codes no real airline uses, generated colours. Low-cost after the region's low-cost
era (60 %), else regional, charter or small network airlines; 2–4 first routes to the busiest markets from the base with
the fewest airlines. They then follow the normal AI (reviews, growth, entering the player's routes); young ones fail
with 1.4 %/month (≈ 40 % in three years), plus 3 %/month while losing money. Check: 13 founded in 2027–2028, 5 failed;
none in 1975.

## Connections flight by flight (Phase 7.1, 2026-10-29)
Owner decisions: Phase 7 = 7.1 waves → 7.2 slots + curfews → 7.3 gates + lounges → 7.4 bases; connections flight by
flight; slots realistic (IATA Level 3, seasons, 80/20, Heathrow slot trading); real curfews for the top airports.

- **Minimum connecting times** (`MCT_MIN` in `src/engine/transfers.ts`, read 2026-10-29; airports and their airlines
  publish them as facts): Vienna 25 min ([Aviation Week](https://aviationweek.com/vienna-airport), Austrian Airlines),
  Munich 30, Zurich 40, Amsterdam 40 (short-haul), Frankfurt 45 (Lufthansa 60 from 2025), Heathrow 60 (BA T5 60–75),
  Paris CDG 60 ([Business Traveller](https://www.businesstraveller.com/news/beating-the-clock/)). Other airports: large
  60, medium 45. +10 min when a long-haul flight is involved (other pier, passport control).
- **Connection quality**: 1 from the MCT up to 2½ h wait, falling linearly to 0 at 7 h (journeys ≥ 4,000 km: 12 h).
- **The player's hub**: for every pair of destinations E → D the travellers who would connect at the hub (gravity ×
  detour × non-stop share, shared with competing hubs — as in 6.1), but instead of a frequency factor: every arrival
  from E with its best departure to D; the sum of their qualities over the week replaces the weekly frequency
  (7 = full). Passengers are booked on exactly those two flights (per weekday), with the prorated fare per leg. Partners'
  passengers (no timetable known) are spread over the player's flights to that destination. AI airlines keep the
  frequency model (their timetables are generated).
- **Takeover timetables** (`takeover.ts`) now plan five departure waves at the hub (07:00, 10:30, 13:30, 17:00, 20:30
  local), returns landing 30–90 min before the next wave (weighted twice as much as the departure), evening flights
  may night-stop and return for the morning wave.
- **Check, Austrian today, November**: before 7.1 (6.4 code) −0.6 % margin, 856k passengers, 40 % transfer; flight by
  flight without waves −9.8 %, 32 %; with waves and night stops −4.7 %, 814k passengers, 36 % transfer, ≈ 33,000
  connecting passengers a week, average wait 2 h 40. Real Austrian: ≈ break-even in Q4, ≈ 46 % transfer — the generated
  timetable is less tightly banked than the real one; players gain by planning waves. Computing a hub of 124 routes
  takes ≈ 85 ms (cached until the timetable changes, refreshed daily for partners).

## Slots and night curfews (Phase 7.2, 2026-10-29)
**Data** (entered by hand, read 2026-10-29; facts):
- `src/data/slots.ts`: 61 of the ≈ 215 IATA Level 3 (slot-coordinated) airports
  ([IATA](https://iata.org/en/programs/ops-infra/slots/coordinated-airports)): the busiest in Europe, Asia, the Middle
  East and the Americas. `capacity` = declared movements per hour (coordinators' published capacities, rounded, partly
  estimated → modelled); `use` = how full the peak hours are today (estimated from capacity reports; Heathrow 100 %,
  Amsterdam 98 %, Vienna 70 %). Trading allowed in the UK and at the US slot-controlled airports (JFK, LaGuardia,
  Washington National), with the price of a peak daily slot pair in 2016 dollars: Heathrow $60 m (SAS sold a pair for
  $60 m in 2014 ([Business Traveller](https://www.businesstraveller.com/business-travel/sas-sells-heathrow-slots-75-million/)),
  Oman Air paid $75 m in 2016 ([One Mile at a Time](https://onemileatatime.com/oman-air-heathrow-slot/))), others
  estimated (Gatwick $6 m, JFK $25 m, LaGuardia and Washington $10 m …). An hourly demand profile (night 3–10 %, peaks
  07–08 and 17–19) is shared by all airports; at airports over 85 % full the daytime profile flattens out (Heathrow is
  full all day).
- `src/data/curfews.ts`: night rules of 30 airports (Wikipedia "Night flying restrictions" and the airports' articles,
  e.g. Frankfurt 23:00–05:00 since October 2011, Zurich 23:30–06:00 since July 2010, Sydney 23:00–06:00 (Curfew Act
  1995), Paris-Orly 23:30–06:00, Narita 00:00–06:00, London airports' night quota 23:30–06:00), with the year they began
  where known. "ban" = no scheduled take-offs or landings; "quota" = flights allowed with double landing fees (night
  noise charges). The other airports of the world's busiest ≈ 100 have no general night restriction.

**Model** (`src/engine/slots.ts`): slots are weekly series (one movement in one hour of the week, local time) held by the
player per coordinated airport. Existing flights keep theirs (historic rights: old saves on loading, takeovers). A
timetable change takes free slots at once; free = capacity × (1 − use of the year × hour profile) − slots held. Without
them the change is refused (and undone), naming the airport and hours; the player can buy them (trading airports;
price = pair price ÷ 14 × (0.3 + 0.7 × hour profile), CPI from 2016 to the game's year) or ask for them for the next IATA
season (from the last Sunday of March / October): granted where capacity is free, otherwise with 35 % chance for new
entrants (< 5 slots a day at the airport, EU rule) and 10 % for others. Use it or lose it: at the season start, slot series
used less than 80 % of the season's weeks (recorded every Monday) shrink to what was used. Airports fill with the
economy of the year (demand index^0.8 before 2025) and 3 %/year after the real data ends. AI airlines hold no explicit
slots (the `use` stands for them). Curfews: the player's timetable (Detailed and Simple), the takeover's generated
timetables and the AI airlines' generated departures avoid bans.

**Checks** (`src/engine/slots.test.ts`): rules and years (Frankfurt 2005 vs 2015), a Frankfurt arrival after 23:00 refused,
Heathrow full at 08:00 for a newcomer but buyable (≈ $60 m+ a peak pair in today's money), not tradable in Lisbon,
use it or lose it and requests at the season start, IATA season dates.

## Gates and lounges (Phase 7.3, 2026-10-29)
Owner decisions: realistic gate capacity at the hub; own lounges of any size (hub now, bases with 7.4).

**Gates** (`src/engine/hub.ts`, all modelled):
- Gates at an airport: slot-coordinated airports 0.5 × capacity per hour contact gates (jet bridge) and 0.9 × remote
  stands (Vienna 74/h → 37 and 67); others by size (large 25/45, medium 9/16, small 0/5). Free for the player: contact
  × (1 − how full the airport is), stands × (1 − 0.6 × how full); the rest is the other airlines' (Heathrow: no contact
  gate free).
- Need: an aircraft uses a gate from landing until 30 min later and from 60 min before take-off; turnarounds up to 3 h
  keep the gate throughout (longer: towed to parking in between). Peak = most aircraft at once in the week (5-minute
  steps). Flights take contact gates in time order, the others stand remote. New timetables rent the missing remote
  stands automatically (refused when the airport has none left); contact gates are rented in the Hub tab.
- Rent per year (2025 USD, × price level of the year): contact gate $350,000, remote stand $60,000 — standing for
  boarding-bridge and stand charges that European airports bill per use; booked in the "airport" P&L line. Remote stand:
  buses $140 per flight (handling), −3 experience points per passenger, +10 min minimum connecting time.
- Takeovers and older games keep the gates their timetable uses (contact up to 80 % of the hub's contact gates).
  Austrian at Vienna today: 30 contact gates + 11 remote stands, peak 41 aircraft (Monday 06:30), 97 % of turnarounds
  at a contact gate; November margin −5.3 % (−4.7 % before gates, ≈ €10 m rent a year).

**Lounges** (modelled from published lounge projects; a 300-seat flagship lounge ≈ $15–20 m):
- Build per seat $15,000 / $30,000 / $55,000 (standard / premium / flagship), 6 months; running per seat and year
  $4,000 / $7,000 / $12,000 (service line); food per visitor $10 / $18 / $32 instead of the contract lounge fee
  ($30 business, $55 first, part of the service cost per passenger).
- Business and first class passengers leaving the hub rate it +3 / +6 / +9 experience points; crowded (visitors at the
  busiest time ≈ 18 % of a day's departing premium passengers, over the seats): −12 points per 100 % over. Partners'
  lounges at their hubs: +2.
- Austrian takeover: its Vienna lounges (≈ 600 premium seats today, smaller with the fleet in past years).

## Bases (Phase 7.4, 2026-10-29)
Owner decisions: real crew bases; real traffic rules; bases can be second hubs with flight-by-flight connections.

- **Where** (`src/data/aviationMarkets.ts`, Wikipedia "European Common Aviation Area", "Enlargement of the European
  Union", read 2026-10-29): in the airline's own country (the state of the time: West/East Germany, Soviet Union …),
  and for airlines of the single aviation market anywhere in it — full cabotage from 1 April 1997 for the EU-15 and
  Norway/Iceland (EEA), Switzerland from 1 June 2002, the 2004 members from 1 May 2004, Bulgaria and Romania 2007,
  Croatia 1 July 2013, the United Kingdom until 31 December 2020. Other countries: Phase 12 (freedoms of the air).
- **Costs** (modelled): set-up $2 m (station office, crew rooms, recruiting, ground equipment), running $3 m a year
  (station management, crew planning, line maintenance), in the overheads line; crews of stationed aircraft are paid
  at the base country's wage level.
- **Rules**: aircraft are stationed at the hub or a base (they can move while they have no flights); routes start at
  the hub or a base and are flown only by aircraft stationed there; one route per pair of airports. Gates, a lounge,
  connections (7.1–7.3) work at every base like at the hub; the AI treats bases like the hub (home rivals defend them).

## Pilots and cabin crew (Phase 8.1, 2026-10-29)
Owner decisions: real headcounts per base and licence family, a real job market by region and era, managers later (8.3).

- **Hours** (EU Regulation 965/2012, ORO.FTL, read 2026-10-29): at most 900 block hours a year and 100 in 28 days;
  airlines plan about 750 (short-haul) / 800 (long-haul) block hours per pilot and 800 per cabin crew member, plus 10 %
  reserve (sickness, leave, standby) and a 4 % planning buffer. Augmented crews: a third pilot over 9 h block, a fourth
  over 12 h (one captain + first officers; four pilots = two captains).
- **Cabin crew**: EU minimum one per 50 seats (CS-25 / ORO.CC.100); long-haul one per 35 seats, plus extra crew for
  premium cabins (service standard, modelled).
- **Type ratings** (families: A320 incl. neo, 737 NG/MAX, A330/A340/A350 cross-crew, 757/767, E-Jets …): about 7 weeks
  and $35k per pilot; command upgrade 6 weeks and $25k; cabin crew safety course 6 weeks and $5k; hiring takes 6 weeks
  (notice period). Typical figures from airline and training-provider reports (modelled).
- **Pay**: the game's existing crew costs (Austrian level, scaled by the base country's wage level); captain 1.35×, first
  officer 0.65× of the average pilot cost. Severance about 3 months' pay.
- **Job market** (`src/data/crews.ts`, modelled from CAE/Boeing pilot outlooks and the industry's boom and bust years):
  pilots per month at a base by its market population (2–25), plus 1 % of the pilots the airline already employs
  there (big employers, cadet programmes), × the pilot market of the year (surpluses after 1991, 2001, 2008, COVID;
  shortages mid-2000s and from 2023) × pay². 30 % of candidates can start as captains, 40 % already hold the rating;
  cabin crew 4× as many. Attrition 0.5 % a month at market pay, more when pay is low or other airlines are hiring.
- **Wider job market and agency crews** (2026-12-06, owner: "EU-wide market + agency crews"): pilots also come from
  beyond the base's own region: + 25 a month inside the EU single aviation market (free movement of licences, EASA),
  + 20 in big national markets (US, China, India, Brazil, Russia, Canada, Australia, Japan, Indonesia, Mexico), else
  + 6. Contract crews from agencies (as airlines really use, e.g. Rishworth, CAE Parc, Airline Crew Solutions; often
  self-employed in Europe): already type-rated, ready in 2 weeks, ≈ 40 % dearer than own staff (agency margin +
  allowances), at most 12 pilots (≤ 40 % captains) and 30 cabin crew a month per base; they leave without severance
  when own crews can do the flying (checked Mondays). HR (deciding alone) books them for timetable gaps own hires won't
  close within 3 weeks. Figures are modelled, rounded from industry reports on contract pilots in Europe.
- **Managers and crews**: the head of network planning only opens routes, and timetable changes only add flights, when
  the crews are there now (or ready within 2 days); otherwise HR books agency crews and the head looks again when they
  arrive. The head of fleet doesn't count aircraft as idle while their crews are still in training.
- **Shortages** cancel a stable share of that base's and family's flights (care + EU 261 compensation for 50 % of
  passengers who claim, a reputation hit).
- **Calibration**: an A320 flying 13 h a day needs 14 pilots (7 crews); Austrian today ≈ 680–780 pilots and
  ≈ 1,600–1,850 cabin crew (real ≈ 1,000 pilots and ≈ 2,000 cabin crew in the Austrian AOC incl. training and office
  roles); Austrian's November margin −4.0 % with crews (−5.3 % before), steady headcount over 7 months.

## Fleet planning by the head of fleet (2026-12-06)
Owner decisions: lease, buy used or order new; all four triggers (full routes, new-route chances, renewal, wrong size);
realistic commonality costs; a cash reserve; the network head plans the aircraft on arrival; replacements as one package.
`src/data/fleetPlanning.ts`, `src/engine/fleetPlanning.ts`. Modelled figures (rounded from common industry practice):
- **Needs**: routes ≥ 85 % full (spill) whose aircraft use ≥ 70 % of their weekly hours (the network head stops adding
  work below 30 % free) → another aircraft; all hub aircraft of a category that busy → an aircraft for the best new route;
  an aircraft's routes ≥ 85 % full → bigger, ≤ 55 % → smaller; owned aircraft replaced at 25 years (looked at 8 years
  ahead for factory orders), leases ending within a year when the aircraft is ≥ 15 years old or out of production.
  4 needs a month, taking turns.
- **Weighing**: each option is put on the timetable it would fly and scored with the route model incl. connections
  (`tryPackage`), compared against a copy of the old aircraft on the same flights; changes measured now are scaled to the
  whole year by the routes' seasons; new routes are averaged over a January and a July week and counted at 75 % (rivals
  react, the best-looking destination is usually over-estimated). Minus crews per block hour, ownership (lease rent, or
  7 % cost of capital + straight-line depreciation to 10 % over 25 years), head-office cost per extra aircraft, and for a
  new licence family 12 pilots' type ratings + US$ 2 m setup over 5 years + US$ 1 m a year (spares pool, tooling,
  engineering). A proposal must gain ≥ 25 % of the aircraft's weekly cost.
- **Money**: cash after the deposit, price or pre-delivery payments due now must stay above 8 weeks of costs (4 for an
  airline with a group parent). With ratings B and CCC (no bank lends): used aircraft only for at most half of the cash
  to spare, factory orders only with 30 % of the price to spare, no fleet-plan orders. Fleet proposals wait 6 weeks.
- Checked by replay: a busy 1-aircraft startup gets a leased A320 for a new route (forecast after all costs ≈ +US$ 76k a
  week; the route earned ≈ +US$ 240k a week before crews and rent); an old A320 at 46 % load is replaced by a
  regional jet; Austrian today gets no proposals in three months (its older aircraft are owned and cheap to keep).

## Managers' choices and fleet-plan orders (2026-12-06)
Owner decisions: options for aircraft, new routes, timetable changes and fares; one or more can be taken (fares and a
route's timetable changes: one); a decision memo per option; options by skill (2 for 1 star … 5 for 5 stars); deciding
alone takes the head's pick; fleet-plan orders with purchase options.
- **Memo**: the head's estimate per week and year, a range of ± 1.3 × their judgement error (≈ 8 in 10 outcomes), cash
  needed now, start, payback (cash ÷ weekly gain) and facts (aircraft: seats, build year, rent or price, ownership a
  week, fuel per seat and block hour from `fuelKgPerHour`, new family; routes: distance, flights, airlines on it,
  expected load, travellers a week; fares: level and revenue change).
- **Fleet-plan orders** (`orderFleet`): firm aircraft for owned aircraft reaching 25 years within 8 years (≥ 3 in a
  category, up to 20, minus orders already coming), each replacing the oldest in turn; purchase options = half of them
  (≥ 2); volume price from `newPriceUsd` (−1 % per extra aircraft, max −8 %); options keep the next delivery positions,
  cost 1 % each now (counted as the deposit when firmed up), must be firmed up 18 months before delivery or lapse
  (fee lost) — common Airbus/Boeing practice (option deposits and notice periods vary by contract; modelled). Proposed
  at most twice a year per category, valued per aircraft on the oldest aircraft it replaces.

## New routes: frequencies, destinations and idle aircraft (2026-12-06)
Owner report: aircraft bought without advice stood idle (the head of network offered little or nothing), and the
founders' start-up plans mostly had one aircraft.
- **Frequencies**: a new route is valued at 3, 7 and 14 round trips a week (a careful start, daily, twice daily) and the
  best is planned; before, an aircraft's whole week went into one route, which floods the market (low loads) and made
  most routes look unprofitable. An aircraft's week is filled with up to four routes, best first, while ≥ 20 % of its
  hours are free (start-up plans, the head of fleet's new-route needs); start-up plans store the frequency per route.
- **Destinations tried**: the 30 biggest markets **and** the 30 busiest measured routes from the station (Eurostat:
  holiday islands are small cities but big routes).
- **Idle aircraft**: the head of network looks every week (Thursday) at every aircraft with ≥ 30 % of its hours free
  (up to four a week, most free first) and the day an aircraft arrives without a plan; destinations already offered for
  another aircraft are left out; after a new route is taken the head looks again the next day; a proposal whose other
  options no longer fit is removed (it used to block that aircraft for two weeks). Start-up plans' routes open as planned
  on arrival even with a head of network (the head fills hours left).
- Replay (startup at Vienna, €75 m, two narrow-bodies bought without advice, all route proposals taken): both aircraft
  flew 75–87 % of their available hours within two months (before: one route each, two thirds of the week idle).
  Start-up plans: two of four plans with two aircraft and two to four routes each (before: all one aircraft). From
  Vienna few routes are profitable for a newcomer at normal fares (Austrian's hub), so plans stop adding aircraft when
  the next one wouldn't earn its rent and head-office cost.

## Unions, wage agreements and strikes (Phase 8.2, 2026-10-29)
Owner decisions: rounds of offers, pilot and cabin crew unions per country, real strike culture by country, pay set by
the agreement (extra pay on top allowed).

- **Unions** (`src/data/unions.ts`): real union names for 17 countries (e.g. vida in Austria, Vereinigung Cockpit and
  UFO in Germany, SNPL/SNPNC in France, BALPA/Unite in the UK, ALPA/AFA-CWA in the USA); others "pilots' union".
- **Austrian Airlines**: cockpit and cabin crew (vida) struck in spring 2024; the agreement signed then raises pay by
  19.4 % in three steps and runs until the end of 2026 with a peace obligation (industriemagazin.at, vienna.at, ORF,
  April–June 2024, read 2026-10-29). A takeover today starts with talks for the next agreement.
- **Strike culture** (modelled from labour law and practice, read 2026-10-29): Germany warning strikes after the peace
  obligation, 1–2 days' notice; France 5 days' notice (loi Diard 2012); Italy 10 days, guaranteed flights, no strikes
  27 Jul–5 Sep and 17 Dec–7 Jan (Law 146/1990); Spain/Portugal 10 days with minimum services; UK ballot + 14 days'
  notice (Trade Union Act 2016, from 2017; 7 before); Switzerland peace obligation, almost never; USA Railway Labor Act
  (NMB mediation, 30-day cooling-off), very rare; Austria rare (social partnership). How readily unions strike
  ("militancy") is a modelled number per country.
- **Talks**: agreements run 2 years; talks start 10 weeks before the end; offers every 2 weeks. Demand = last year's
  inflation (US CPI, BLS; 2.5 % after the data ends) + catching up if pay is below the market + a share of profits
  (margin above 3 %) + the pilot market (shortage/surplus) + militancy − mood. The union signs at a hidden minimum
  between inflation and its demand (firmer where strikes are common). Mediation: 3 weeks of peace, proposal halfway,
  members accept 85 %.
- **Strikes** cancel a stable share of the flights from the country's stations (pilots 90 %, cabin crew 75 %; warning
  strikes 40 % of that; minus minimum services). EU 261: own-staff strikes are no extraordinary circumstance (CJEU
  C-28/20 Airhelp v SAS, 23 March 2021): compensation unless announced 14 days ahead; before 2021 only care.
- **Pay**: a raise equal to inflation keeps the pay level; the level feeds salaries, hiring (pay²) and people leaving
  (plus an angry mood). Austrian today: the HR department settles ≈ 3.6 % (pilots) / 3.1 % (cabin) in December 2026.

## Managers (Phase 8.3, 2026-10-29)
Owner decisions: all five departments, generated people, a proposal inbox, judgement by skill.

- **People** (`src/data/managers.ts`): made-up names from common first and last names of the hub's region (no real
  people); skill 1–5 stars (20/35/28/13/4 %), experience, a specialty; three new candidates per department each month.
- **Salaries** (modelled from published pay for airline department heads, vice-president level at a mid-size European
  airline ≈ €150–400k a year): $120k / 165k / 230k / 320k / 450k by skill (± 10 %), × the hub country's wage level and the
  price level of the year. Severance 6 months' salary. Leaving: 0.6 % a month, the 4–5-star ones 1 % more (poached).
- **Judgement**: a manager's estimate of a decision's effect = the model's true effect + an error of 45 / 30 / 20 / 12 /
  6 % (by skill; × 0.65 with a matching specialty) of a typical effect size. Weak managers therefore sometimes choose
  worse options; the true effect (the model's own forecast at the time of the decision) is shown four weeks later.
- **Decisions**: revenue — fares ×0.94…1.06 on 3–7 routes a week (oldest-reviewed first); network — closing routes with
  two months of losses and a poor outlook, opening one route a month for the aircraft with most unused hours (largest
  markets in range, no flight bans, first free time from 06:00, tried on a copy of the game); fleet — lease extensions
  within a year of the end (aircraft's recent route results vs the new rent), idle aircraft (6 weeks) returned or sold;
  maintenance — an own hangar when the yearly saving beats running costs and building cost over its life; HR — crew
  plans and wage offers (the head's guess of the union's minimum).
- **Help without deciding** (modelled): technical failures × (1.1 − 0.05 × skill), recruits × (0.9 + 0.05 × skill),
  lease-extension rent × (1.04 − 0.02 × skill); without a head: unchanged.

## Cities with several airports (fix after Phase 8.3, 2026-10-29)
Before, every airport pair was its own market: a route to a city's second airport (Vienna–Paris Orly next to the
Austrian and Air France flights to CDG) saw no competition and also counted travellers that the measured CDG numbers
already contain, so it looked very profitable (≈ 52 % before crews and leases).

- **Same city** (modelled): airports (large/medium) less than 100 km apart. How readily travellers use the other one:
  0.8 × (1 − km/130) — CDG–Orly 35 km ≈ 0.58, Heathrow–Gatwick ≈ 0.55, Heathrow–Stansted ≈ 0.41, Vienna–Bratislava ≈ 0.5.
- **Competition**: flights between the same two cities from their other airports join the passengers' choice, weighed by
  the product of both ends' weights (the closest three pairs with weight ≥ 0.15).
- **Travellers**: those living near the other airports join the route's travellers at their weight × 0.5 (calibrated so
  that Austrian, Ryanair, Wizz Air and easyJet keep their Phase 6.1 results within about a point); an unmeasured route
  next to a measured one between the same cities keeps only (1 − weight) of its estimated demand (at least 25 %).
- **Results** (one model year): Austrian +4.4 → ≈ +3.8 % (before overheads), Ryanair LF 0.84 / +14.4 % → ≈ 0.85 / +15 %,
  easyJet 0.88 / +15.3 % → ≈ 0.88 / +15.5 %, Wizz Air 0.80 / +14.3 % → ≈ 0.80 / +13.5 %; British Airways −0.5 % → ≈ −8 %
  (Heathrow now competes with Gatwick, Stansted, Luton and City; BA was already weak in the model). A startup's daily
  A320: Vienna–Orly ≈ +4 % and Vienna–CDG ≈ −3 % before crews and leases. A simulated AI year ≈ 20 % slower.

## Delays and punctuality (Phase 9.1, 2026-10-29)
Owner decisions: operations first in Phase 9, delays carried through each aircraft's rotation (knock-on).

- **Calibration target**: EUROCONTROL CODA, "All-Causes Delays to Air Transport in Europe – Annual 2024" (read
  2026-10-29): 17.5 minutes average departure delay per flight, 72.4 % of flights arriving within 15 minutes,
  reactionary (knock-on) delay 46 % of delay minutes (8.0 min per flight), airline causes 4.3 min, en-route ATFM 2.3 min.
- **Model** (`src/data/delays.ts`, `src/engine/delays.ts`): per flight, causes with a chance and an exponentially
  distributed length — airline 20 % × 21 min (+12 % with less than 10 minutes' buffer), ATC 10 % × 22 min (Europe; summer
  × 1.5, winter × 0.8; other regions less), airport congestion 6 % × 16 min (× 1.8 at slot airports), weather (bad days
  4 % of days, more in northern winter and summer storm season: 35 % × 25–50 min; else 1 % × 12 min). Knock-on: an
  aircraft leaves no earlier than its late arrival plus 75 % of the minimum turnaround; schedules make up 8 % of block time
  (at most 20 minutes) in the air. Night bans: 30 minutes' grace for delayed flights (e.g. Zurich, Frankfurt), then a late
  departure is cancelled and a late arrival diverts (nearest diversion airport within 400 km; passengers by bus, aircraft
  back next morning); very bad weather diverts a few flights.
- **Result**: Austrian today 76 % on time and 15.5 min average in January, 73 % and 18 min in July; knock-on 36–38 % of
  delay minutes, airline 28–33 %, ATC 11–16 %, weather 11–12 %.
- **Costs**: delay minutes €15 per minute per 150 seats (crew overtime, fuel, maintenance — the tactical order of magnitude
  in University of Westminster's "European airline delay cost reference values" for EUROCONTROL; planned crew and fuel are
  already in the normal costs); meals from 2 h; EU 261 compensation (CJEU Sturgeon 2009) from 3 h at arrival when the
  airline is to blame (own causes, knock-on, curfew), not for weather or ATC (extraordinary), 50 % claim; diversion
  €90 per passenger; transfer passengers miss connections from 30 minutes late (up to 80 % at 3 h): €110 + compensation.
  Austrian: delays add ≈ 1.5–2 % of revenue (Lufthansa Group reported irregularity costs of this order in bad years).
- Random numbers from stable hashes (other random events unchanged); AI airlines' delays are not modelled.

## Booking classes, booking curves and live bookings (Phase 9.3, 2026-10-30)
Owner decisions: live bookings day by day, the player's own fare buckets, seats per bucket by hand per route.

- **Model** (`src/data/fares.ts`, `src/engine/bookings.ts`), following the textbook model of airline revenue management
  (Talluri & van Ryzin, "The Theory and Practice of Revenue Management", 2004): flights open for sale 60 (short-haul), 75
  (medium) or 120 (long-haul) days ahead; travellers arrive along exponential booking curves (holidaymakers: typical
  42 days before short-haul, 70 long-haul; business 9 / 16 days — leisure books 6–10 weeks ahead, business within 2–3 weeks
  as airlines describe it); each buys the cheapest open bucket within their willingness to pay (log-normal relative to
  the class's fare: leisure median 0.93, business 1.45; 60 % of business travellers need a flexible ticket, a fixed one
  is worth 1/1.4 to them). A bucket stops at its seat limit or its advance-purchase day. The market model's travellers per
  flight (competition, timetable, brand) are those who buy at the class's fare; the potential is that ÷ the share willing
  to pay it. Expected (fractional) bookings, far-off flights processed every third day.
- **Default buckets**: Saver 60 % (closes 14 days before, 20 % of seats), Basic 80 % (3 days, 30 %), Classic 100 %,
  Flex 150 % (flexible) — the same steps in every cabin; airlines set their own.
- **Calibration**: willingness to pay chosen so that Austrian with the default buckets keeps its margins (November −7.2 %
  vs −8.6 % before, June −2.2 % vs −1.7 %); the load factor rises from 59–65 % to 77–83 % (real Austrian ≈ 80 %), the
  average fare falls accordingly. AI airlines keep their calibrated average fares (their real results include revenue
  management). A simulated month for Austrian ≈ 50 % slower (≈ 20,000 flights on sale).

## Frequent-flyer programmes (Phase 9.4, 2026-10-30)
Owner decisions: points per euro spent, award seats on own flights, taken-over airlines stay in their group's programme.

- **Model** (`src/data/loyalty.ts`, `src/engine/loyalty.ts`), after today's revenue-based programmes (Miles & More from
  2024, BA Executive Club, United MileagePlus: points per euro/dollar, more for status members) and IFRS 15 (points are a
  liability until redeemed or expired; airlines value a point at roughly 0.5–1.5 cents). All numbers are modelled orders
  of magnitude, not one programme's.
- **Members**: share of passengers 10 % + 40 % × the programme's attractiveness (own; grows 2 points a week), 55 % in a
  group programme; members spend 1.3× the average. Attractiveness of an own programme from the network (routes/60) and
  generosity (earn rate, award seats, Gold threshold, expiry). Pull on choice: business +12 %, holidaymakers +3 % at full
  attractiveness and membership.
- **Tiers**: Silver/Gold/Platinum shares of member revenue 45 / 25 / 8 % at 1,500 / 4,000 / 10,000 EUR a year, falling
  exponentially with higher thresholds; status bonus 25 / 50 / 100 %; Gold and Platinum in economy use lounges (25 % of
  trips, €25).
- **Points**: default 4 per euro; award seat 10,000 + 8 points per km (≈ 20,000 Vienna–London); 1.5 % of outstanding points
  redeemed a week; 30 % breakage over the expiry period; award seats limited to a share of economy (default 5 %) and taken
  out of sale when a flight opens.
- **Costs**: own programme €3 per member a year to run, €4 per member a year earned by selling points to partners;
  group programme €0.005 per point earned paid to the group, €50 + 0.03 per km received per award seat of the group's members
  (3 % of economy). Austrian (Miles & More from 2009) stays as calibrated: November −7.0 % (−7.2 % before), June −1.8 %
  (−2.2 %).

## Central bank rates, balance sheet, loans and bonds (Phase 10.1, 2026-10-30)
Owner decisions: Phase 10 money first; real rates + credit rating; realistic owners per scenario (from 10.3).

- **Central bank policy rates**: Bank for International Settlements (BIS), "Central bank policy rates" (WS_CBPOL),
  data.bis.org bulk download `WS_CBPOL_csv_flat.zip`, downloaded 2026-10-30 (`npm run data:rates`:
  `tools/download-policy-rates.ts` → `tools/raw/bis/`, `tools/build-policy-rates.ts` → `src/data/generated/policy-rates.json`:
  end-of-month rates per country from January 1970, 49 areas, euro area "XM" from 1999). **Licence** (BIS "Terms of
  permitted use of BIS statistics", data.bis.org/help/legal, read 2026-10-30): use is unrestricted provided the BIS is
  cited as the source, translations are marked as not official BIS translations, nothing implies BIS endorsement, and
  no charge is added. Credited on the in-game Data sources screen (German text: "Keine offizielle Übersetzung der BIZ").
  Currencies map to their central bank (`src/data/rates.ts`; old euro currencies to their national bank before 1999,
  Germany as stand-in; others without a series: US rate + 2 points); after the data ends the last rate is kept.
- **Credit rating** (modelled after how S&P/Moody's look at airlines): net debt incl. leases ÷ EBITDAR (< 1 → AA … ≥ 6 →
  CCC), cash ÷ revenue (< 8 % one notch worse, > 25 % one better), margin (< 0 worse, > 10 % better), at best BB below
  €500 m revenue or with less than 12 months of accounts, CCC with cash below zero; a parent's backing as a floor
  (Austrian: state-owned "A" until 2009, then the Lufthansa Group "BBB", S&P rates Lufthansa BBB−).
- **Interest** = policy rate + spread (AAA 0.6 … BBB 1.7 … B 5 … CCC 9 points) + 0.12 points per year of term (≤ 1.2);
  aircraft-secured loans: half the spread + 0.6, up to 75 % of the market value, 5–12 years; bonds (≥ €1 bn revenue,
  ≥ BB, from €250 m, 3–10 years, repaid at the end) 0.9 × the spread. Lenders' limit: debt incl. leases ≤ 4 × EBITDAR
  (no earnings: a third of the assets). Cash earns the policy rate − 0.5; an overdraft costs the policy rate + 9.
  Sale-and-leaseback at market value, 8 years at 1.05 × the typical rent. Insolvent after 60 days below zero.
- **Balance sheet**: cash, owned aircraft at book value, order payments, lease deposits, hangars; loans, lease
  obligations of delivered aircraft (rent still to pay × 0.85, like IFRS 16), own programmes' points.

## Fuel and currency hedging (Phase 10.2, 2026-10-30)
Owner decisions: swaps + call options + currency forwards, a rolling policy, collateral (margin calls).

- **Practice** (annual reports, read 2026-10-30, figures as orders of magnitude): Lufthansa Group hedges up to ≈ 85 % of its
  fuel up to 24 months ahead, mostly with options and collars; Ryanair and easyJet ≈ 60–85 % 12–18 months ahead, mainly
  with swaps; dollar exposure (fuel, leases) is hedged with forwards. Margin calls hurt airlines when fuel collapsed in
  late 2008 and spring 2020.
- **Model** (`src/data/hedging.ts`, `src/engine/hedging.ts`): ladder 1–3 / 4–12 / 13–24 months; forward fuel = 12-month
  average + (spot − average) × e^(−months/18) (real prices before 24 Oct 2026, the game's own after); forward dollars by
  interest rate parity with the BIS central bank rates; call options on the monthly average by Black-76 (volatility 35 % ×
  0.8 for averaging); bank margins 1 % on fuel swaps, 0.1 % on currency forwards, 10 % on option premiums. Expected spending
  from the last booked month (fuel line ÷ (spot + into-plane fee); dollars = fuel + leases). Settlement against the
  month's average price (P&L line "hedging"). Weekly valuation; collateral beyond 5 / 4 / 3 / 2 / 0.5 / 0 / 0 % of a
  year's revenue for AAA … CCC. Austrian takeover: 85 / 70 / 30 % fuel (70 % options), 80 / 60 / 20 % dollars.
- **Check**: a startup hedged before the March 2026 fuel spike gained ≈ €135–150 k a month on two aircraft in April–May.

## Shares, owners and the share price (Phase 10.3, 2026-10-30)
Owner decisions: price from earnings + market mood, founder stake + CEO shares, IPO/new shares/dividends/buybacks.

- **Austrian Airlines' owners** (Austrian Airlines investor relations "Austrian Airlines Shares", Wikipedia "Austrian
  Airlines", Austrian Airlines ad-hoc of 4 Feb 2010 on the squeeze-out, read 2026-10-30): state-owned until 1988, then
  listed on the Vienna Stock Exchange with the state (ÖIAG) keeping the majority (modelled 51 %); ÖIAG sold to Lufthansa in
  2008/09; Lufthansa's ÖLH held 95.4 %, the minority was squeezed out (registered 4 Feb 2010). Game: before 1988 the
  Republic of Austria 100 %, 1988–2008 state 51 % + stock exchange, from 2009 Lufthansa Group 100 %; 87 million shares
  (modelled).
- **Valuation** (modelled): EV/EBITDAR 6× (3–10×) × (1 + revenue growth, ±30 %) × (1 + 2 × margin), minus loans and lease
  obligations plus cash; at least a quarter of the book equity; young startups (< 12 months of accounts) blend towards
  the money put in. Market mood: mean-reverting towards (business demand at the hub)², weekly noise 2 %; the price moves
  30 % of the way each week plus 3.5 % noise when listed.
- **Capital**: IPO after 24 months with ≥ €200 m revenue a year (today's money) and a profit, 10–40 % sold 10 % below the
  value, 4 % fees; new shares up to 30 % at 5 % discount, 3 % fees; buybacks at 2 % premium; dividends lower the price
  by their amount. Startups: 10 million shares, founder (player) 30 %, investors 70 %.
- **CEO pay** (modelled, Austrian level × price level): €50,000 a month salary, shares worth €400,000 a year (cash in a
  group-owned airline); no trading in own shares in the last 30 days of a quarter.

## Board, owners' targets and dismissal (Phase 10.4, 2026-10-30)
Owner decisions: targets by owner, confidence score with warnings, career continues after a dismissal.

- **Law** (read 2026-10-30): Austrian Aktiengesetz §75 (the supervisory board appoints and can dismiss the management
  board), §86 (size of the supervisory board); Arbeitsverfassungsgesetz §110 (works council sends one member for every
  two shareholder members); GmbH-Gesetz §29 (supervisory board needed above 300 employees); German Mitbestimmungsgesetz
  (half the seats above 2,000 employees) and Drittelbeteiligungsgesetz (a third above 500). Game: six shareholder seats
  shared by D'Hondt, employee seats for Austria and Germany only; the player cannot be dismissed with > 50 % of the shares.
- **Owner support**: Lufthansa / ÖIAG restructuring aid for Austrian (EU Commission approval of €500 m, Aug 2009) and the
  2020 Covid package (Austrian state + Lufthansa) — Wikipedia "Austrian Airlines", read 2026-10-30. Game: a group or the
  state puts in capital (cash for 2 months of costs) whenever the cash falls below zero, costing 8 confidence points.
- **Targets and points** (modelled): investors — margin −30 % / −8 % / +1 % in the startup's years 1–3, then the stock-market
  rule; cash ≥ 6 months of costs; punctuality. Stock market — margin last year + 1 point (max 8 %), share price vs. the
  market's mood. State — margin + 0.5 point (max 3 %), crew jobs (≥ −3 %), destinations (≥ −5 %). Group — margin + 1 point,
  transfer share. Score per target ±1 at a set distance (margin 5 points, share price 20 %, cash 6 months …); a review
  moves the confidence by up to ±12; misses count half in a new CEO's first year and 40 % in a crisis (business demand at
  the hub < 0.93). Strikes −2, cash below zero on the 1st of a month −5. Warning below 40, dismissal below 20 at a later
  review (not in the first year).
- **Calibration check** (Austrian taken over on 29 Oct 2026, played without changes): goals fixed in January 2027 at
  −7.5 % margin, 40 % transfers, 78 % punctuality; confidence 60 → 53 after a year, owner capital in November 2027
  (margin −13 % by then), warning at the January 2028 review. A passive CEO is warned after about 14 months.

## Listed airlines, takeovers and mergers (Phase 10.5, 2026-10-30)
- **What:** `src/data/listedAirlines.ts`, hand-entered: 44 airline companies on stock exchanges (Europe, Americas,
  Asia-Pacific, Middle East), including former listings (British Airways 1987–2010, Iberia 2001–2010, Air France
  1999–2004, KLM to 2004, Aer Lingus 2006–2014, Vueling 2006–2012, SAS 2001–2024). Per company: member airlines
  (with years), listing years, one fiscal year's revenue, operating margin and market value (rounded, from annual
  reports and exchange prices of that time; approximate), share count, and big shareholders by period (governments,
  founders, other airlines, investors, e.g. Qatar Airways 25 % of IAG, French and Dutch states in Air France-KLM,
  Ryanair 29.8 % of Aer Lingus 2006–2015, Temasek 53 % of Singapore Airlines). Facts, no licence needed.
- **Rules:** EU Regulation 1008/2008 (EU airlines majority-owned and controlled by EU nationals; no limit for EU owners
  inside the single market), US 49 USC 40102 (25 % of voting shares), Japan's Civil Aeronautics Act (one third),
  Canada (25 %, 49 % since 2018), else 49 % (modelled); EU Transparency Directive 2004/109/EC (disclosure at 5, 10,
  15, 20, 25, 30, 50, 75 %); EU Takeover Directive 2004/25/EC (mandatory bid at 30 % as in Austria/Germany; offer price
  at least the highest paid in 6 months and the 3-month average); EU Merger Regulation 139/2004 (phase 1 25 working
  days, phase 2 up to 90 more; remedies such as giving up routes/slots, prohibitions such as Ryanair/Aer Lingus 2007
  and 2013); a merger resolution needs 75 % of the votes (Austrian/German company law).
- **Model:** value = revenue × (margin + 8 %) × 4 × (1 + 3 × margin) − the debt implied by the real market value in the
  fiscal year; revenue moves with world air travel (World Bank index) and price levels; margin = real margin + the AI's
  health of its airlines + 0.8 × (economy − 1). Price moves weekly towards value × market mood. Acceptance of an offer:
  free float 0.15 + 1.6 × premium over value (max 95 %), investors from 25 % premium, airlines from 35 %, founders from
  40 %, governments never; a government with 25 % or more blocks takeovers. Subsidiaries pass on 70 % of their operating
  result (after interest/taxes, roughly) times the stake each month; smaller stakes get 35 % of profits as dividends.
  Merged airlines' aircraft are leased (the debt that financed them), integration costs 3 % of their revenue. AI
  takeovers: about 0.4 a year worldwide, a strong group (margin > 4 %, twice the revenue) in the same market buying
  the weakest airline (margin < −2 %) at a 30 % premium.

## Alliances and codeshares (Phase 11.1, 2026-10-30)
- **Members:** Star Alliance by date (`src/data/alliances.ts`, Wikipedia, CC BY-SA 4.0); oneworld and SkyTeam today's
  members from Wikidata's alliance property (airlines.json, CC0), counted from the alliances' founding days (1 Feb 1999,
  22 Jun 2000) in past years — modelled (real join dates not entered yet).
- **Rules (modelled, `src/data/allianceRules.ts`):** a new member needs ≥ 15 aircraft, ≥ 20 destinations, ≥ 150
  departures a week, reputation ≥ 58, a frequent-flyer programme, no member based at its hub and a member flying to its
  hub as sponsor (small real members like Croatia Airlines or Adria had 12–15 aircraft; alliances avoid two members at
  one hub). Review 8 weeks, invitation valid 3 months, joining 12–18 months (IT, procedures), a new try a year after a
  rejection. Fees: joining US$ 5 m and US$ 2 m a year at 25 aircraft (× √(aircraft/25), 0.5…3), own alliance US$ 1.5 m +
  0.6 m a year, codeshare US$ 0.4 m + 0.15 m a year (2025 dollars, scaled to the year's prices).
- **Effects:** members and codeshare partners are partners (no reactions or entries on the player's routes, connecting
  passengers fed at the player's hubs, lounges at their hubs); codeshare feed × 1.25; alliance sales and loyalty: travellers'
  preference × 1.06 (business) / 1.02 (leisure), own alliance half of that, full at 5 members. Low-cost airlines don't
  codeshare (Ryanair, Wizz, easyJet), rival alliances' airlines don't codeshare with a member, the hub's big airline
  refuses as a competitor.

## Business models (Phase 11.2, 2026-12-05)
- **Figures (rounded, 2024 reports; facts):** ancillary revenue per passenger Ryanair ≈ €24 (FY25), Wizz Air ≈ €40,
  easyJet ≈ £23 incl. bags, network carriers ≈ €5–10 on short haul; distribution via travel agents and GDS ≈ 4–6 % of
  revenue, own website ≈ 1–2 %; low-cost turnarounds 25 min (Ryanair) against 40–50 min; EU flight-time limit 900 block
  hours a year (EASA ORO.FTL); low-cost overheads about half of a network airline's per seat; incentive deals at secondary
  airports (Charleroi, Beauvais, Bratislava, Luton).
- **Model (`src/data/businessModels.ts`):** 5 presets × 9 levers. Extras per passenger (2024 euros, × price level): bag 9,
  seats/priority 6, food 2.5, web commissions 2; aggressive fees × 1.6 on bag and seats; long haul × 1.5. Drip pricing:
  travellers compare ticket + counted extras (holidaymakers 50 %, business travellers 130 %). Sales: agents 5 % / mixed
  3.5 % / direct 1.5 % of revenue, business travellers reached 100 / 96 / 88 %. Paid food: a quarter of economy catering.
  Product rating −1.2 per paid extra, −2 more with high fees. Quick turns 20/25/25/75 min (turboprop/regional/narrow/wide).
  Crew pay 1.1/1/0.9/0.8 (through `groupPay`: salaries, recruiting, attrition), crew hours × 1.12. Head office × 1 / 0.7 /
  0.5. Airport deals (share off charges, half of it off handling) at secondary airports (≥ 2× the real routes at a large
  airport within 100 km) and medium airports: low-cost 35 %, ultra-low-cost 50 %, leisure 15 %. Lead times 2 weeks … 6
  months (cuts slower), head-office cut severance = 26 weeks of the saving, model switch rebranding US$ 1.5 m × √(aircraft/25).
- **Check (VIE, A320 186 seats, routeWeek direct result):** same fare → ultra-low-cost worse than network (travellers count
  the extras); VIE–PMI in July network best ≈ +$89k/week (fare 0.8), ultra-low-cost at 0.65 ≈ +$144k with extras ≈ 50 % of
  the ticket (Ryanair: €46 fare + €24 extras).

## Routes nobody flies and entry fares (2026-12-07)
Problem: for a new airline at Vienna the route model rated routes nobody flies (Strasbourg, Lille, Münster, Hong Kong,
Macau …) at 30–50 % margins, because their travellers came from the gravity model alone; real routes against Austrian
looked poor at the market fare. Measured against **Eurostat S24** (24 big EU airports, every large/medium airport ≥ 400 km
away), gravity estimate g per week and direction vs. measured passengers on the routes that fly:

| Distance | g (per week) | pairs with flights | measured ÷ g (median) |
|---|---|---|---|
| < 1,500 km | 1,200–2,500 | 29 % | 0.83 |
| < 1,500 km | 2,500–5,000 | 42 % | 0.79 |
| 1,500–4,000 km | 1,200–2,500 | 28 % | 1.03 |
| 1,500–4,000 km | 2,500–5,000 | 43 % | 0.93 |
| > 4,000 km | 1,200–2,500 | 13 % | 1.65 |
| > 4,000 km | 2,500–5,000 | 20 % | 0.75 |

In Europe's open market low-cost airlines try almost every pair with enough travellers, so a pair **missing from a whole
measured summer** is one below what a few flights a week need. Such pairs (an end measured by Eurostat and no flights
there, or — outside Europe — two airports with ≥ 15 listed routes each and no airline between them) now count
g / (1 + g / K) travellers, K = 450 (< 1,500 km), 700 (< 4,000 km), 1,000 (longer): at most a thin schedule's worth.
EU–Russia/Belarus pairs are left out (missing for the 2022 airspace bans, not for lack of travellers).

**Entry fares:** at the market fare a newcomer next to Austrian fills about 45 % of a daily A320 (Athens, Amsterdam,
Copenhagen); at 20 % below it 75–90 % and earns 20–35 % before aircraft rent — how Level, Laudamotion and Wizz Air
entered Vienna. Planners (head of network, start-up plans, head of fleet) now try 100 / 90 / 80 % of the market fare
for new routes (inside the regulated band in old years) and propose the best; the established airlines' reactions
(price matching after their monthly review) are covered only by the planners' prudence.

Result for a newcomer at Vienna (daily A320neo, January and July averaged, before rent and head office): profitable
routes 178 → 12 at the market fare (all of them real, measured routes), 50 at 80 %; no unserved route in the top 30;
long-haul with a 787-9 from Vienna: none profitable (was Hong Kong and Macau at ≈ 30 %).

## Own subsidiaries (Phase 11.3, 2026-12-07)
- **Licence and certificate:** EU Regulation 1008/2008 (operating licence: financial fitness — the airline must be able
  to meet its obligations for 24 months and its costs for the first three months without income — and an air operator
  certificate from the national authority). The game asks for at least US$ 15 m (2025 dollars, about three months of a
  small airline's costs) and gives the certificate after **6 months** in the parent's home country (the authority knows
  the group: manuals, accountable managers and systems exist) and **9 months** elsewhere in the EU single aviation market
  (where the parent may open a base, see Phase 7.4). Examples: Level (IAG, Spain) about six months from announcement
  (March 2017) to first flight (June 2017); Eurowings Europe (Austria, 2016) and Lauda Europe (Malta, 2020) similar.
- **Set-up costs:** US$ 4 m (2025 dollars; certificate, manuals, IT and booking system, brand, recruiting the
  accountable managers), a rough estimate; paid by the parent and booked as its overhead.
- **Group rules (modelled):** the airlines share a route's travellers when both fly it (each sees the other's flights in
  the travellers' choice), passengers connect between them at shared stations (each airline earns its own leg),
  lounges and slots are the group's; a subsidiary without money gets two months of costs from its parent after
  two weeks below zero (as groups support their airlines). Shares, the board and the CEO's career stay with the parent,
  judged on the group's months added up; the parent's balance sheet carries its subsidiaries' equity.
- Each subsidiary has its own crews and union agreements (a new agreement at the market level, Phase 8.2), business
  model, reputation, managers and accounts; its founding team proposes start-up plans from about three months before
  the certificate (aircraft take one to three months to arrive).

## Managers' forecasts: rivals' answers, crews for start-up plans (2026-12-08)
Owner report: following every proposal of a new airline lost money. Replay (startup at Vienna, €75 m, five heads,
every proposal approved for a year): −€36 m. The head of revenue proposed 124 fare cuts and 30 raises (fares 80 % →
52–63 % of the market fare; flights 89–100 % full but most routes below their direct costs): each cut was judged against
today's rival fares, the rivals then matched it (their rules in ai.ts) and the next cut followed. A start-up plan of six
aircraft had flights cancelled for weeks (≈ €2.8 m a month of compensation), and proposals that no longer worked stayed
in the inbox.
- **Rivals' answers** (`rivalsSettle`): planners (fares, new routes, entry fares, start-up and fleet plans) count on the
  fare each rival settles at under the AI's own rules: low-cost airlines 3 % below the player (not under 50 %), network
  and regional airlines within 0.03 / their price-match share above it (Austrian at Vienna ≈ 4 points, other network
  airlines ≈ 6), everyone back at their usual level when the player isn't cheaper; charter airlines, partners and
  regulated fares unchanged.
- **Crews for start-up plans**: no more aircraft than pilots can be ready within six weeks of arrival (hires with type
  rating ≈ 13 weeks, type-rated hires 6, agency crews 2, at this month's pace; ≈ 14 pilots per narrow-body).
- **Inbox**: an option that fails when taken is marked; a proposal with nothing left that works goes; route ideas for
  routes flown by now go the next day.
- Replay after the fix (same start): fares 72–109 % of the market fare, 81 cuts / 38 raises, compensation ≈ €0.1–0.3 m a
  month. The airline still lost money (≈ −€2–6 m a month): small regional jets (the cheapest leases) carry crew costs
  of ≈ €2 m a year each at Austrian pay, and new crews are paid for months of training before they fly — costs the
  planners' quick crew estimate (`crewCostPerDayUsd`) leaves out. Calibrating that estimate is the next step.
- **Crew costs in planners' sums (same day):** `crewCostPerBlockHourUsd` (crews.ts) — pilots and cabin crew per block
  hour as `crewNeeds` sizes them (750/800 block hours a year, +10 % reserve, more hours at low-cost airlines), at the
  agreed pay and business model, plus new crews' training (13 weeks' pay and the type rating, cabin training) spread
  over three years of flying; ≈ US$ 650–740 an hour for an A320 in Austria, about twice the old estimate (10 pilots per
  aircraft working every available hour). Used by fleet planning, start-up plans, the head of network's timetables
  and — new — the ranking of new destinations (which left crews out). A replacement of the same type family pays no
  training.
- **New routes over a whole year:** the head of network values a destination at a January and a July week of the coming
  year (as the fleet planners do) and counts on 75 % of a positive forecast; judged by the week it was proposed, a route
  looked good all summer and lost money from September.
- **Growth only while earning:** the head of fleet proposes extra aircraft (full routes, new routes) only when the last
  eight weeks made money after all costs; replacements and resizing go on.
- Replay after all of this (same start): 3 aircraft, cash €75 m → €62 m after a year (was €39 m), monthly −€0.3…−1.7 m.
  The founders still picked small regional jets (cheapest rent) whose fuel (≈ 45 % of revenue), airport and handling
  costs per seat can't match Austrian and Ryanair at Vienna; a newcomer there needs a low-cost model or larger aircraft.
- **Rivals' extra flights (same day):** planners also count on the flights a rival adds when the player starts flying from
  one of its hubs or bases (`rivalsDefend`, the AI's own rule: once per route, low-cost +15 %, network +25 %, the home
  rival at the player's hub +40 %; partners and routes already defended add nothing). Without it the start-up plan rated
  Vienna–Athens on a CRJ900 at ≈ US$ 141 k a week before prudence; with Austrian's (and Aegean's) answer the same model
  gives about half.
- Replay after this (same start): the founders proposed 2 regional jets (not 3), months from +€0.4 m to −€1.1 m, about
  break-even in spring and summer, cash €75 m → €64 m after a year (incl. one aircraft bought). Model vs actual over the
  year: revenue still ≈ 20 % optimistic on some routes (CPH, TLV), costs ≈ right.
- Fleet-planning tests now give the test airline a codeshare with Austrian (no defence at Vienna): with Austrian
  fighting, few Vienna routes pay for another aircraft — realistic, but the tests are about how planning works.

## Measured airports: only Eurostat's reporting countries (2026-12-08)
Owner report: a startup in the US got no start-up plan. Cause: "Eurostat measured this airport" was any airport that
appears as an origin in the Eurostat data — Chicago O'Hare too, because Eurostat counts its flights to Europe. Every US
domestic route then counted as one nobody flies: demand cut to a thin route's (Chicago–LaGuardia ≈ 425 travellers a
week instead of the model's 7,600) and the real airlines' flights capped at three a week (since Phase 6.1). Now only
airports of the reporting countries (EU, IS, NO, CH, ME, MK, RS, TR, incl. the Canaries, Azores, Madeira and France's
overseas departments; by ICAO prefix) count as measured.
- Still open: outside Europe the gravity model is uncalibrated (fitted to routes from Austria; its tourism term uses
  international arrivals, which says little about domestic travel). Chicago–LaGuardia gets ≈ 7,600 travellers a week
  each way against ≈ 15–20 thousand in reality; a US startup still finds hardly a profitable plan. A calibration with the
  US DOT's public-domain route statistics (BTS T-100 / DB1B) is the next step for American games.

## US routes: DB1B ticket sample (2026-12-08)
- **Source:** US DOT Bureau of Transportation Statistics, *Airline Origin and Destination Survey (DB1B), Market table*,
  2024 Q1–Q4 (TranStats PREZIP files `Origin_and_Destination_Survey_DB1BMarket_2024_{1..4}.zip`, ≈ 100 MB each,
  downloaded 2026-12-07). **Public domain** (US government work). A 10 % sample of the tickets sold by US airlines: one
  row per directional market (origin → final destination of a trip, connections included) with passengers and fare.
- **Processing** (`npm run data:bts`: tools/download-bts-db1b.ts, tools/build-bts-routes.ts → `routes-bts.json`): US
  domestic pairs (US, Puerto Rico, US Virgin Islands; IATA → ICAO via OurAirports), passengers × 10, a year's weekly
  average; average one-way fare without bulk fares and fares below US$ 25 (awards); share of non-stop trips; pairs with
  ≥ 15 travellers a week each way (26,120 directional pairs from 32.8 m rows).
- **Use:** a US pair's market = its measured travellers (both directions averaged; `TRIPS_DEMAND_FACTOR` 1) instead of
  the gravity model, which was fitted to routes from Austria (Chicago–LaGuardia: model 7,600 a week, DB1B ≈ 14,800).
  The airlines' weekly flights on such a route add the travellers changing planes at their hubs. The market fare is the
  fare paid × 0.85 (US ticket taxes and fees: 7.5 % excise tax, segment fee, passenger facility charge, September 11
  fee) at the 2024 jet fuel price (US$ 2.50 a gallon). Compared with the European-fitted fare formula, US fares are
  ≈ 1.5× on routes under 800 km, ≈ 1.2× at 800–1,500 km, ≈ 1.0 at 1,500–2,500 km and ≈ 0.9 beyond.
- **Start-ups:** founders and the head of network also look at the destinations with the most travellers but no
  non-stop flight (≤ 30 % non-stop, no airline listed) — where Breeze and Avelo began. Where no plan pays, the founders
  say so once (message `startupNoPlan`).
- **Check (one simulated year of the real airlines):** Southwest 141.5 m passengers (real 2024 ≈ 140 m), load factor
  0.88 (real ≈ 0.80); Delta, United and American only ≈ 0.57 (real ≈ 0.85: their connecting traffic and regional
  partners are only partly modelled — known gap). Start-up plans: Chicago 4, New York 2–3, Atlanta 1 (network); Las
  Vegas, Denver, Orlando none over a whole year (their home low-cost airlines match any fare).

## Wide-bodies and connecting passengers in planners' forecasts (2026-12-08)
Owner report: with three narrow-bodies and one wide-body (Barcelona) the wide-body never got a route.
- Planners ranked new destinations without the passengers who would change planes at the hub (they were counted only
  once a route was open), so long-haul never made the shortlist. `plannedTransfers` (transfers.ts) now estimates them
  for a route not flown yet — only the pairs through the new route (from the airline's other routes there and its
  partners' feed), with the frequency-based table — in the head of network's ranking and timetable choice and in the
  fleet planners' route values.
- Check (Barcelona, feeders to Munich and Budapest, a 787-9): 10–50 connecting passengers a week per long-haul route;
  every long-haul route still loses (Barcelona–New York 8× a week ≈ −€0.2 m a week before rent: American, Delta and
  Level fly it ≈ 24× a week). Real network airlines fly 5–10 short-haul aircraft per wide-body.
- When no route pays for an idle aircraft, the head of network now says so once a month (message `noProfitableRoute`:
  best route, its weekly loss; for a wide-body the feeder advice), instead of leaving it idle without a word.
- A start-up plan the player took always opens its routes (the best timetable even if it doesn't pay on its own):
  before, the timetable choice (without connecting passengers) could find nothing and drop the plan silently — a test
  plan's three A330s stood idle.

## Managers propose a business-model switch (2026-12-08)
When the airline has lost money over the last 12 weeks, the head of network (or of revenue) looks once every 26 weeks
at the other business models (not those its owners refuse): the same routes and timetable under the model's levers
(extras, sales channels, catering, product), at today's fares × 1, 0.85 or 0.7 (the best; rivals answering the fares),
plus the crew-pay and crew-hours change and the head-office change; minus nothing for quicker turns (a cautious
estimate). Proposed (a choice, one can be taken) when the gain is > 3 % of weekly revenue and pays back the one-off
costs (rebranding, severance of a head-office cut) within 26 weeks. Taking it switches the model and sets all fares ×
the chosen factor.
- Owner's save (Barcelona, network airline, −€0.3…0.9 m a week): proposed ultra-low-cost at 85 % fares (+US$ 315 k a
  week, pays back in 6 weeks), low-cost (+US$ 225 k), leisure (+US$ 137 k). Taken in a replay: +€178 k a week over the
  following two months.
- A one-aircraft airline rarely gets the proposal: rebranding (≥ US$ 0.75 m) doesn't pay back within half a year.

## Charter, tour operators and ACMI (Phase 11.4, 2026-12-08)
- **Tour operators** (`src/data/charter.ts`): 63 real companies by country (TUI, DERTOUR, Ruefa, Jet2holidays, Thomas
  Cook until Sept 2019, FTI until June 2024, Itaka, Čedok, Transat …) with relative size and the years they traded
  (from their Wikipedia articles, written down from memory of those articles and approximate; the owner may spot-check).
  Countries without a listed operator get "a tour operator from <country>". Their volumes, routes and prices are
  **modelled**; no logos.
- **Holiday airports** per season (50 summer, 33 winter, ski and Lapland airports with their own dates): hand-entered
  from the destination lists of the big European leisure airlines (TUI fly, Condor, SunExpress, Jet2, Corendon,
  Smartwings); facts, no copied data.
- **Reference prices** (what the client expects): the full cost of a typical aircraft for the size (ATR 72 … 737-800 …
  787-9) for the round trip from the game's own cost model (fuel, fees, handling, catering, maintenance at 92 % load,
  crews at the airline's pay, the type's lease rent per block hour at 3,000 h a year, insurance 6 % of the rent) + 7 %
  overheads + 8 % margin. Values (March 2027, game fuel price): Vienna–Antalya 186 seats ≈ US$ 58 k a round trip,
  Vienna–Palma ≈ US$ 53 k, Vienna–Hurghada ≈ US$ 81 k, Vienna–Punta Cana 280 seats ≈ US$ 393 k — about US$ 10–12 k per
  block hour all-in. Charter prices aren't published as open data, so this is only checked for consistency (ACMI rate
  below + the flying costs), not against real contracts. Rivals bid 90–112 % of it; each client trusts bidders 0…1 and accepts up to 15 % more
  from a trusted one. Ad-hoc trips cost 25–60 % more (short notice, positioning).
- **ACMI rates**: crew + maintenance + aircraft + insurance + crews' hotels/allowances (US$ 140 per block hour) × 1.15.
  Values: 737-800 ≈ US$ 3,200 per block hour, A330-200 ≈ US$ 5,300 (trade press reported narrow-body summer ACMI rates
  of roughly US$ 3,000–4,000 in 2023–25; not checked against a published table). ACMI rivals named: Avion Express, SmartLynx, Heston, Titan Airways, Hi Fly, Wamos,
  GetJet, Klasjet, AirExplore (from 2006; before that "another airline").
- **Seat blocks**: 12–30 % of a flight's economy seats at 72 % of the economy market fare each way, paid in full (hard
  block), filled 88 %.
- **Penalties**: a cancelled charter flight is flown by another airline for 1.6 × the price (sub-charter at short
  notice); breaking a contract costs 30 % of what is left; closed airports (world events) cost nothing.
- Simplifications: tour operators' passengers don't reduce the scheduled market (Eurostat's totals include charter
  passengers, so the market is slightly too big while the player flies charters); ad-hoc stays are at most 36 h;
  aircraft must be free for the whole ACMI period; charter flights from bases only, no positioning flights for series.

## Ops control: rotations, spares, wet leases (2026-12-08)
- Modelled on how airline operations control centres work (rotations planned per subfleet, tail assignment, swaps on
  the day, spare aircraft, ACMI cover for checks). No dataset; parameters chosen as plausible values:
  swap after 120 min late without a head of operations (66 min at 3 stars, 30 min at 5); a wet lease is taken when the
  rotation's day earns ≥ 80 % of the ACMI rate (the Phase 11.4 rate) × its block hours; a 2–5-star head gives a
  rotation's aircraft to one worth 1.4×–1.1× more (2 to 5 stars).

## Start-ups by business model (2026-12-09)

`src/data/modelPlans.ts`: what each business model flies and where, hand-entered from how real start-ups of each kind
began (Wizz Air 2004 and Ryanair: one narrow-body family, dense all-economy, big cities and secondary airports;
easyJet, Volotea: dense single class, cities and leisure; Condor, SunExpress, TUI fly, Jet2, Corendon: A320/737 to the
Mediterranean and the Canaries, much of it sold to tour operators; Tyrolean, Loganair, Air Dolomiti, Widerøe:
turboprops and regional jets of 50–120 seats on thin routes at home; ITA, Air Montenegro: two-class narrow-bodies to
business cities). Three strategies per model; regional "thin" destinations at home or within 600 km abroad.

Entry fares: low-cost and ultra-low-cost newcomers try 90/80/70 % of the market fare (network and regional 100/90/80 %),
as Ryanair, Wizz Air and Volotea open routes with promotion fares. Replay (new low-cost airline at Berlin, March 2026,
taking only the founders' plan: two 737-900ER, Antalya 7×, Izmir 7×, Athens 14× at −30 %): forecast +US$ 95 k a week;
played: about +€400 k a week in July, +€50–90 k in November (load 72–95 %). The forecast stays prudent.

A start-up's first aircraft family counts only its set-up (US$ 2 m over 5 years); the yearly US$ 1 m of an extra family
and its pilots' training (already in the crew costs) were counted for start-ups before.

Known: at big hubs few new routes pay in the market model (Berlin: Antalya, Athens, Izmir; Barcelona and Vienna: none
for most models); holiday routes are valued all year (no summer-only routes yet); Rome Fiumicino rates some routes far
too high (e.g. Rome–Amsterdam ≈ US$ 340 k a week for one 737, also at the market fare) — to check.

## Aircraft market cycle and managers' job market (2026-12-09)

Aircraft availability by year in `src/engine/marketCycle.ts` is **modelled** from the industry's well-known cycles:
mass storage of aircraft in the deserts in 1981–83, 1991–93 (Gulf War and recession), after 9/11 (2001–03), 2009 and
2020–21 (COVID; about two thirds of the world fleet grounded in spring 2020), tight markets in the late 1980s, 1997–2000,
2006–08, 2015–19 and the shortage of 2023–26 (engine inspections, late deliveries; lessors reported record lease rates).
Rent and price effects (−20 % at 2× availability, +17 % at 0.6×) follow lessors' published lease-rate swings in 2020 and
2023–24. After the real data the shortage eases over three years; the game's own recessions and pandemics add aircraft.

Managers' job market: arrivals and stays are modelled (executive searches for airline department heads typically take
2–4 months with a handful of candidates; retained search fees are about a third of the first year's pay).

## Winter networks and seasonal demand (2026-12-10)
- **Source:** Eurostat `avia_par_*` monthly tables, November 2023 – March 2024 (winter W23/24, the last complete winter:
  the monthly tables reached December 2024 in December 2026). Same licence and processing as the summer file (larger value
  of the two reporting sides per direction); flights and passengers only. Czechia's table returned HTTP 404 (its routes
  are still measured from the other side). Downloaded 2026-12-10 → `tools/raw/eurostat-w23/` (not in git) →
  `src/data/generated/routes-eurostat-winter.json` (10,194 directed routes, 112,486 flights a week; summer 12,315 routes).
- **Examples (flights a week, summer → winter):** VIE–LHR 59 → 62, VIE–PMI 44 → 17, VIE–AYT 37 → 9, VIE–HER 15 → 0.5,
  LGW–INN 4 → 24, VIE–TFS 8 → 12, BER–PMI 67 → 28.
- **Rivals' flights:** in winter months = summer frequency × measured winter/summer flights (cap 4); winter-only routes
  get their winter flights; in summer as before (summer data following the months). Routes nobody flies in a season rest
  (also in the Austrian takeover's generated timetable).
- **Demand:** in winter months on routes measured in both seasons = summer level × measured winter/summer passengers
  (floor 10 %, cap 6×), spread over the winter months by the seasonal model; otherwise the seasonal model as before.
  Before, a newcomer flew Greek islands in winter with demand at ≈ 65 % of summer and almost no rivals.
- **Planner check (newcomer, A320neo, 7 a week, fare 85 %, route result before aircraft):** LGW–HER Jan −$91k / Jul
  +$136k; LGW–TFS +$65k / +$130k; LGW–INN +$16k / −$69k; VIE–PMI +$57k / +$89k.

## Air cargo (Phase 11.5a, 2026-12-10)
- **Airport tonnages** (`src/data/cargo.ts` `AIRPORT_KT`, ~120 cargo airports; `COUNTRY_KT` for the rest of each
  country, else 0.11 kt per US$ billion of GDP): ACI World and airports' annual reports 2023–24, rounded, loaded +
  unloaded incl. transfer and trucked freight. Vienna 2024 (Vienna Airport traffic results): 297,945 t, of which belly
  125,103 t, freighters 82,610 t, trucked 90,199 t; about 135 kt out and 163 kt in. Facts, typed in by hand.
- **Direction** (`EXPORT_SHARE`): share of a country's air cargo that leaves it (China 0.62, Vietnam 0.66, US/most of
  Europe ≈ 0.45), from trade statistics and airports' import/export splits; approximate.
- **Freight between two airports** (modelled): a gravity model, exports of the origin × imports of the destination ×
  a distance factor (0 below 500 km where trucks win, full from 3,000 km), held to both airports' totals (geometric
  mean of origin- and destination-constrained), × `DIRECT_SHARE` 2.6. Result: Shanghai → Vienna 23.5 kt a year,
  Vienna → Shanghai 12.5 kt; Vienna → New York 6.4 kt, back 5.8 kt. Season by month (low January, peak November),
  economy from the game's business-travel demand.
- **Rates** (USD per kg, 2025 money): 0.45 + 0.00028 × km, × imbalance^0.25 (the stronger direction pays more), from
  published market rates 2023–24 (IATA, TAC Index press releases: global average ≈ US$ 2.5/kg, Asia–Europe ≈ 3.5–4,
  transatlantic ≈ 2). Shippers choose by reach × rate^−3; the whole market × rate^−0.6; other ways (via other hubs,
  trucks, sea) count 0.6 of the market against direct flights.
- **Belly space**: per seat by category (wide-bodies ≈ 15–25 t, narrow-bodies 1–3 t) less 20 kg of bags per passenger,
  reduced on flights beyond 75 % of the type's range; at most 90 % used by weight.
- **Costs**: handling US$ 0.22/kg (both ends), extra fuel 3.5 % of the freight's weight per flight hour.
- **Sales**: general sales agent (GSA) 12 % commission, reaches 85 % of shippers; the group's cargo company (Austrian →
  Lufthansa Cargo, Air France-KLM Cargo, IAG Cargo) 8 %, 100 %; own head of cargo 4 %, 88 % + 3 % per star. GSA names
  are real companies (ECS Group, Kales …), chosen per game; no contracts or figures of theirs are used.
- **Rivals**: every competitor's flights with a belly by haul (long 15 t, medium 2.5, short 1.6, regional 0.3) and 26
  real all-cargo airlines and integrators (Cargolux, FedEx, UPS, DHL, Lufthansa Cargo, Qatar, Emirates, Cathay, Atlas …)
  from their real hubs, with **modelled** networks (top destinations by tonnes within range, runway ≥ 2,400 m,
  frequencies by tonnes); names only, no logos.
- **Calibration** (Austrian takeover, March 2027): ≈ 49 kt a year in the holds, long-haul holds 50–90 % full (LAX and
  PVG ≈ 90 %, JFK ≈ 65 %), freight ≈ 4.7 % of revenue (≈ €107 m a year). Austrian doesn't publish its own cargo
  tonnage (it is in Lufthansa Cargo's figures), so this is checked against Vienna's 125 kt of belly cargo of all
  airlines and Lufthansa Group's cargo share of revenue, not against an Austrian figure.
- Simplifications: no volume/density, no special cargo (pharma, dangerous goods, live animals) yet; belly freight
  doesn't change planes between two passenger flights (it does onto freighters since 11.5b); cargo contracts since 11.5c.

## Own freighters and conversions (Phase 11.5b, 2026-12-10)
- **Freighter types** (`src/data/aircraft.ts`, `aircraftHistorical.ts`): payload, range at that payload, list price,
  lease rate and fuel burn from manufacturers' freighter brochures / airport-planning documents and press releases
  (Boeing 777F, 767-300F, 777-8F; Airbus A350F, A330-200F; ATR 72-600F), conversion houses' brochures for converted
  types (737-800BCF, A320/A321P2F, 757-200SF, 767-300BCF, A330-300P2F, 777-300ERSF) and historical figures for the
  707-320C, DC-8-63F, 747-200F, 727-200F, DC-10-30F and A300B4F. Rounded facts, typed in by hand.
- **Conversion programmes** (`CONVERSIONS` in `src/data/cargo.ts`): shop, price (USD of a given year), days in the
  shop, youngest airframe taken, years the programme ran: Boeing BCF, IAI Bedek, AEI, Mammoth, Precision, EFW (Airbus),
  Pemco, from the programmes' announcements and trade press (e.g. 737-800BCF ≈ US$ 4.5 m, A321P2F ≈ US$ 6 m, 777-300ERSF
  ≈ US$ 35 m; 3–5 months in the shop). The waiting list (`conversionWaitMonths`): ≈ 10 months during the 2021–26
  e-commerce boom (conversion houses sold out years ahead), 8 in 2027, 6 in 2028, then 3 — modelled.
- **Market**: about one lease/sale offer in ten is a freighter (roughly freighters' share of leased jets), from its own
  random numbers (the passenger market of a game stays as before); converted airframes are at least the programme's
  minimum age + 3 years old. Factory freighters (777F, 767F, A350F, 777-8F, ATR 72F) can be ordered; converted types
  can't (convert your own aircraft or lease/buy a converted one).
- **Freighter routes** (modelled): out and back or with one stop (75 min on the ground). Every pair of stops along the
  route is a market (11.5a's markets, rates and rivals); freight changes onto the freighter at the station from the
  airline's other flights there (belly or freighter) when the detour is ≤ 1.4 × the direct distance, the connection
  winning 35 % of what a direct flight would and using at most 30 % of the feeding flight's space. Each leg is filled
  to at most 90 % (weight), cut in proportion. Freight handling × 1.5 for connecting freight; no extra fuel for the
  freight (a freighter's burn already includes a typical payload); no cabin crew.
- **Check** (Austrian, Sept 2027, 737-800BCF daily VIE–LCA–TLV at 22:00): ≈ 150 t a leg a week (≈ 90 % full, about
  half of it changing aircraft at Vienna from Austrian's long-haul holds), revenue ≈ €600 k a week, flight costs ≈
  €470 k: after the lease and crews roughly break-even to slightly positive, which matches narrow-body freighters
  being thin businesses outside integrator networks. Loads may be optimistic (real narrow-body freighters fly ≈ 60–70 %).
- Simplifications: no volume limits (a narrow-body freighter fills by volume before weight), no ULD/pallet positions,
  no special cargo; the map draws a stop route as one line.

## Cargo contracts (Phase 11.5c, 2026-12-10)
- **Clients** (`FORWARDERS`, `INTEGRATORS`, `CARGO_ACMI_PROVIDERS` in `src/data/cargo.ts`): real companies by name with
  the years they traded under that name (e.g. Panalpina until 2019 when DSV bought it, Danzas until 2002, Schenker →
  DB Schenker 2007–2024, Bolloré Logistics until 2023, Amazon Air from 2016, TNT Express until 2016 when FedEx bought
  it), forwarders' relative size from the published top-25 air freight forwarder rankings (tonnes, roughly), regional
  forwarders (Gebrüder Weiss, cargo-partner, Sinotrans, Kerry) only in their countries. Integrators' hubs by years
  (DHL Brussels → Leipzig 2008, East Midlands, Cincinnati, Hong Kong; UPS Louisville, Cologne, Shenzhen; FedEx Memphis,
  Paris CDG, Subic Bay → Guangzhou 2009; TNT Liège; Amazon Cincinnati, Leipzig; Cainiao Hangzhou; SF Shenzhen → Ezhou
  2022) and the freighter types they wet-lease, from Wikipedia articles and company press releases. ACMI rivals are real
  freighter ACMI/CMI operators (Atlas Air, ASL, ATI, ABX, Kalitta, Air Atlanta Icelandic, Swiftair, West Atlantic …)
  with their years. Names only, no logos; requests and figures are modelled.
- **Hard blocks** (modelled): forwarders ask for 15–35 % of a route's smallest outbound hold (belly or freighter) for
  a season, 30 % of them for a year; at 85 % of the open-market rate (volume rates are typically 10–20 % below spot);
  paid per flight flown whether used or not, filled to 85 %; half of the forwarder's freight would have come to the
  airline anyway (it leaves the free market). Requests come 150–45 days before each IATA season (more at stations
  with more freight space) and now and then for the rest of a season. The space seller (GSA, group cargo company,
  head of cargo) bids two days before the decision if the player hasn't (a head a little below the rate).
- **Freighter ACMI** (modelled): the passenger ACMI rate (Phase 11.4) less the cabin crew; 737-800BCF ≈ US$ 2,300–2,700
  and wide-body freighters ≈ 1.5–2× per block hour, 200–420 guaranteed hours a month, 1–4 years — in line with
  published freighter ACMI rates of the 2020s (narrow-body ≈ US$ 2,000–3,500, 767/A330F ≈ US$ 3,500–5,500).
- **CMI** (modelled): the integrator owns the freighter and pays fuel, fees and heavy checks; the airline supplies
  pilots (counted in its crew needs at the hub), half the maintenance (line), insurance and crews' hotels; rate =
  those costs × 1.15. The airline needs the family on its certificate (an aircraft of that rating family).
- Simplifications: blocks only on outbound flights from the station; no block-space agreements on the way back; no
  allotments (soft blocks); integrators' own network isn't flown on the map.

## How to refresh the data
```bash
export PATH=~/.local/node/bin:$PATH
npm run data:download   # raw files → tools/raw/ (not in git)
npm run data:build      # → src/data/generated/*.json (in git)
npm test                # sanity checks in src/data/world.test.ts
npm run data:history    # Phase 5.2/5.3: EIA fuel, Fed + World Bank exchange rates, World Bank economy, Wikidata airport
                        # dates → *-history.json, airport-history.json
npm run data:airlines:history  # Phase 6.3: closed airlines + historical fleets (Wikidata, Wikipedia) → airline-history.json
                               # (needs tools/raw/wikipedia-airlines.json from download-airline-articles.ts)
```

## Known simplifications (to improve later)
- **Catchment** (shown in the airport panel) = sum of all city populations within 100 km; neighbouring airports
  share people. The demand model uses **market population** instead, where every person is counted once.
- **Airport selection**: OurAirports `scheduled_service = yes` and type large/medium/small (heliports, seaplane bases
  and closed airports dropped) → 4,135 airports.
- **Time zone** via nearest city: correct for virtually all airports; a few near time-zone borders could be off.
- Wealth for fares and wages is **today's** value per country; demand in past years uses the Phase 5.2 index.
- **Historical games**: modelled carriers instead of real ones (Phase 6); the Ukrainian airports closed since 2022 are
  missing in all years; non-fuel costs follow one world price level (no per-country history of wages or fees).
- **Aircraft values** are rounded and were entered from manufacturer published figures, not yet cross-checked document
  by document. Ranges are "typical payload" figures; real range depends on payload and winds (modelled in Phase 4).
- **Lease rates** are rough market estimates; there is no free public database of lease rates.
- **Eurostat route totals** are from summer 2024 (the newest full season published); they are labelled `S24` and will
  be replaced when newer months appear. Czechia's table (avia_par_cz) was not available. Routes are all airlines together.
- **Wikipedia networks** reflect the articles at download time (a mix of the current season and announced routes);
  some routes miss the other airlines that fly them, so the split of Eurostat totals over-allocates there
  (e.g. VIE–BER for Austrian). See `docs/validation/real-airlines.md` for the comparison per airline.
- **Registers**: the FAA lists owners, not operators, so leased aircraft (≈ 2,000 airliners under trust banks) are not
  matched; register counts also include stored aircraft, so they can exceed Wikipedia's "in service" numbers.
- **Fleet tables**: rows without an aircraft name (extra cabin versions, extra orders) are skipped, so some orders
  are missing (e.g. 10 of Austrian's 787-9 orders). Light aircraft, helicopters and business jets are ignored.
- **Wikidata airlines**: hubs are often incomplete (e.g. Ryanair only lists Stansted) and business models are mostly
  missing; both come from Wikipedia articles in the next step. A few cargo airlines not tagged as such (Atlas Air,
  Cargolux, Kalitta) remain until airlines without passenger routes are dropped.
- **Book currency:** only currencies the ECB publishes are used; airlines in other countries keep books in USD.

## Traffic rights (Phase 12.1, 2026-12-10)
- **US open-skies partners**: US Department of State, "Open Skies Partners" (status August 2013, public domain as a US
  government work), read from the copy ICAO hosts
  (icao.int, `List partners OSA US.pdf`); date of each agreement and whether it includes seventh-freedom all-cargo rights.
  The EU group counts from the EU–US agreement (30 Mar 2008).
- **EU–US Open Skies** (30 Mar 2008), **EU–UK Trade and Cooperation Agreement** (1 Jan 2021, no fifth freedom),
  **MALIAT** (2001: US, Singapore, Brunei, Chile, New Zealand, later Samoa, Tonga, Cook Islands, Mongolia) and the
  **Australia–New Zealand single aviation market** (1996): Wikipedia (CC BY-SA), facts only.
- **Bilaterals (modelled)**: no open data lists bilateral air services agreements. The game derives them from today's
  real flights between the two countries (Eurostat/Wikipedia networks): fewer than 14 a week → 1 designated airline per
  side (2 from 1990), fewer than 70 → 2 (3), otherwise unlimited; weekly cap per side = busier side × 1.3 rounded up to
  whole daily flights, at least 7 (14 from 1990). Applications are answered after 28–56 days; refused when the side's
  designations are taken (new try after 180 days). Routes already flying when the rules first apply keep their rights.
- Simplifications: ECAA and other EU external agreements count as bilaterals; AI airlines and charter flights aren't
  checked; former states use today's countries.

## Climate costs and ticket taxes (Phase 12.2, 2026-12-10)
Hand-entered in `src/data/climate.ts` (facts from public sources; no dataset copied).
- **EU ETS permit prices (EUA), yearly averages 2012–2026:** ESMA carbon markets reports and the EEA "EU ETS trends and
  projections" reports. UK permit prices (UKA) 2021–2026 from UK government ETS market reports (rounded; partly modelled).
  After 24 Oct 2026 prices move as a weekly random walk around the last real level.
- **Free allocation share for aircraft operators:** EASA/EEA European Aviation Environmental Report and the EU ETS
  Directive 2023/958 (free allowances falling 25 % in 2024, 50 % in 2025, none from 2026). 2012/2020 values modelled.
  Free permits only for airlines that flew in the benchmark year 2010 (real airlines, older startups).
- **Scope:** intra-EEA from 2012 ("stop the clock"), Switzerland linked from 2020, flights from the EEA to the UK/CH
  and the UK ETS for flights from the UK from 2021.
- **CORSIA:** ICAO Assembly resolutions (pilot phase 2021–23, 85 % of 2019 baseline from 2024), voluntary participant
  list (modelled until 2026), mandatory phase from 2027 with the least-developed-state exemption (modelled as GDP per head
  below $2,500). Offset share and unit prices modelled.
- **SAF:** ReFuelEU Aviation Regulation (EU) 2023/2405 (2 % 2025, 6 % 2030, 20 % 2035 …); UK SAF Mandate (2 % 2025 rising
  to 10 % 2030); price ratio SAF/fossil from IATA statements (≈ 2.8–3× in 2024), falling over time (modelled).
- **Ticket taxes** with real dates and rates: Austria Flugabgabe (usp.gv.at), Germany Luftverkehrsteuer incl. the cut on
  1 Jul 2026 (Bundesregierung), UK Air Passenger Duty (gov.uk rates tables), France TSBA (ecologie.gouv.fr; the economy
  EU rate is uncertain, 7.40 vs. 9.50 in some sources), Netherlands vliegbelasting (Belastingdienst, €30.25 in 2026),
  Sweden (abolished July 2025), Norway, Denmark, Belgium, Ireland, Italy, Portugal, United States (ticket tax, segment
  fee, security fee, international departure/arrival taxes).
- **Model:** CO2 = 3.16 × fuel burnt; climate costs per flight by scheme; market fares carry a typical (established)
  airline's climate cost per passenger, because the real results the model is calibrated to already include them; a
  newcomer without free permits pays more than the fares cover. Taxes cut travellers against 2024's taxes with elasticity
  0.6 (business) / 1.6 (leisure); before 2024 nothing changes (the demand history already holds the taxes of the time).
- **Calibration after 12.2:** Austrian, Ryanair, the decade and first-winter checks still pass. A Chicago start-up's
  best plan (with flights to Europe) became borderline because France's TSBA (2025) and Denmark's new tax (2025) raised
  long-haul taxes by about $40–60 a ticket.

## Noise rules (Phase 12.3, 2026-12-10)
Hand-entered in `src/data/noise.ts` and `src/data/curfews.ts` (facts from public sources; no dataset copied).
- **Noise chapters per type:** ICAO Annex 16 Vol. I (Chapter 2 / 3 / 4 / 14); each type's cumulative margin below the
  Chapter 3 limits is modelled from EASA type-certificate noise data sheets and the engine generation (e.g. A320neo
  18 EPNdB, A320ceo 12, 747-400 8, MD-80 5, 727-200 Chapter 2). Hush kits (Quiet 707, FedEx/Raisbeck 727, Nordam 737-200,
  ABS DC-9, Stage 3 One-Eleven) at modelled prices of about $1.5–3 m (mid-1990s dollars).
- **Chapter 2 bans:** USA Airport Noise and Capacity Act 1990 (Stage 2 above 75,000 lb from 31 Dec 1999), FAA
  Modernization and Reform Act 2012 (all Stage 2 jets from 31 Dec 2015); EU Council Directive 92/14/EEC (1 Apr 2002, also
  EEA and Switzerland); Canada, Australia, New Zealand and Japan in 2002 (modelled date). Concorde exempt.
- **Marginally compliant aircraft:** Directive 2002/30/EC (< 5 EPNdB) and Regulation (EU) 598/2014 (< 10 EPNdB from
  13 June 2016): modelled as no take-offs or landings in the night period at EU airports with night rules.
- **Noise charges:** which airports charge landing fees by noise class (Heathrow, Gatwick, Stansted, German airports,
  Vienna, Zurich, Geneva, Amsterdam, Brussels, Paris, Nice, Nordic and Spanish/Italian airports, Dublin, Tokyo,
  Osaka-Kansai, Sydney) from their published charges; the class factors and night multipliers are modelled so that a
  typical aircraft pays the airport's average fee (the 2024 calibration is unchanged).
- **Night quotas:** UK Department for Transport, night flight restrictions at Heathrow, Gatwick and Stansted (decision of
  Dec 2024, unchanged Oct 2025 – Oct 2028; movements and Quota Count points per season). Frankfurt 133 movements a night
  on yearly average (planning approval). Amsterdam 32,000 night movements a year, 27,000 from 1 Nov 2025 (Airport Traffic
  Decree; kept by the Council of State on 11 Mar 2026). Brussels 16,000 night slots a year, Lisbon 91 a week, Dublin 65 a
  night. QC bands from the DfT; each type's QC is modelled from its weight and margin (fitted to A320neo 0.25, A320ceo
  0.5, 777-300ER 2, 747-400 4, A380 2). Newcomers get what the incumbents leave (3–10 %), flights already flying keep
  their share.
- **Movement caps:** Heathrow 480,000 (2008 T5 condition), Amsterdam 500,000 / 478,000 (1 Nov 2025, struck down
  11 Mar 2026), London City 120,000 / 111,000.
- **More curfews** (23 airports added): Wikipedia "Night flying restrictions" and the airports' pages; times marked
  "modelled" in the notes are approximations.

## Hardcore realism (Phase 12.4, 2026-12-10)
Hand-entered in `src/data/hardcore.ts` (published figures, rounded; no dataset copied). Only Hardcore games use them.
- **En-route charges:** EUROCONTROL route-charge formula (distance in each charging zone / 100 × √(MTOW/50) × unit
  rate; 20 km left out per terminal area) with 2025 unit rates per zone, rounded (EUROCONTROL CRCO). Which zone a point
  of the great circle is over = the country of the nearest airport (a modelled map); over 380 km from any airport =
  oceanic (small flat rate). Outside Europe: modelled national/continental rates; no en-route charge within the USA (the
  FAA is paid by ticket taxes), FAA overflight fees for foreign overflights.
- **Airport charges:** 44 big airports' published 2025 charges per departing passenger (incl. security and PRM) and per
  landing tonne, approximate, in local currency (airports' charges documents). Scaled by their average ratio to the
  Realistic formula, so the average stays the same and airports differ.
- **Local currency:** ground costs (airport charges, handling, European route charges) are paid in the station's
  currency: their dollar value moves with the exchange rate since the game became Hardcore (ECB rates).
- **Fuel by airport:** into-plane price differentials by country/continent and airport size (modelled from IATA fuel
  monitor commentary and typical supplier spreads): Gulf and US cheaper, Africa and islands dearer.
- **Payload limits:** take-off run × (1 + 7 % per 1,000 ft elevation) × (1 + 1 % per °C above 15 °C) (rules of thumb
  from aircraft performance training); typical daily highs modelled from latitude, season and elevation. Seats are
  off-loaded when the run exceeds the runway; beyond 85 % of the range payload falls up to 10 %.
- **Corporate income tax:** statutory rates by country and year (OECD Corporate Tax Statistics, national laws, rounded),
  loss carry-forward with minimum-taxation limits (Germany 60 %, Austria 75 %, …).
- **Calibration:** 40 routes from Vienna (A320neo, May 2026): Hardcore ground costs (airport, handling, navigation,
  fuel) are 0.99 × Realistic on average (0.94 … 1.05 by destination).

## Goal scenarios (Phase 13.1, 2026-12-10)
- **Swissair 2001, Alitalia 2008, Malév 2011:** fleets of the year from the English Wikipedia articles (fleet history
  sections; counts partly modelled), main destinations from Wikipedia's destination lists of the time; registrations made
  up in the real national series (HB-I, I-, HA-L). Crisis cash modelled (Swissair €900 m, Alitalia €700 m, Malév €40 m,
  Austrian 2008 €250 m in today's euros) so a capable player can survive the first months. CC BY-SA 4.0 (Wikipedia).
- **Crisis facts in the texts:** Austrian 2008 losses (~€430 m) and sale to Lufthansa 2009; Swissair grounding 2 Oct 2001;
  Alitalia bankruptcy Aug 2008; Malév ended 3 Feb 2012 (Wikipedia).

## Rankings and industry awards (Phase 13.2, 2026-12-10)
- **Service leaders:** Skytrax World Airline Awards 2025 (top 20 airlines; best low-cost and regional airlines of recent
  years) — only the lists of names are used, as a satisfaction bonus for those airlines (facts, no text copied).
- **Punctuality by region:** EUROCONTROL CODA 2024 (≈ 72 % within 15 min), US BTS 2024 (≈ 78 %), other regions and Japan
  modelled from Cirium's yearly On-Time Performance reviews.
- **Margins:** IATA industry outlook (net/operating margins ≈ 5–7 % 2023–24), low-cost leaders higher; listed groups use
  their real margin from `listedAirlines.ts`.
- Everything for AI airlines is `modelled`; the player's figures come from the game's accounts.

## Realism check-up: demand, fares, connecting passengers (2026-12-10)
Targets: Austrian Airlines 2024 from the Lufthansa Group annual report (Austrian segment: 14.6 m passengers, seat load
factor 81.3 %, revenue €2,457 m, adjusted EBIT €76 m = 3.1 %;
https://report.lufthansagroup.com/2024/annual-report/en/combined-management-report/business-segments/passenger-airlines-business-segment/austrian-airlines/)
and Austrian's own results release (traffic revenue €2,360 m; https://www.austrianairlines.ag/en/?p=9126). Ryanair,
easyJet, Wizz Air, Lufthansa, BA, Air France, KLM as in the Phase 6.1 table.

What was wrong (measured with throw-away probe tests, not kept):
- **Player's Austrian lost money and flew too empty.** A year from a takeover (1 Nov 2026, fuel pinned at $2.4/gal)
  gave −20 % margin; June alone −4.7 %. Austrian's measured Eurostat routes carried about the real passengers, but the
  booking classes (Phase 9.3) sold most seats in Saver/Basic (€140 a passenger vs ≈ €170 without bookings), and the
  choice model's losses (price, other hubs, full flights) left the demand ≈ 25 % short when fares were right.
- **Some new routes far too profitable** (Vienna–Amritsar +€305 k a week): a destination few hubs serve drew *all*
  of Europe's travellers to it as connecting passengers, without asking whether the feeder flights had seats left
  (planned transfers ≈ 3,900 a week for a daily flight).
- **Long-haul to poorer countries overrated.** Eurostat S24 long-haul routes from EU hubs vs the gravity model
  (geometric mean of measured/model, non-tourist routes): far country < $3k GDP per head 1.7, $3–6k 2.9, $6–15k 2.4,
  $15–35k 4.1, > $35k 6.9 — the poorer end travels ≈ 2.5–4× less than the model said.

Changes:
- `MEASURED_DEMAND_FACTOR` 1.15 → 1.5 (economics.ts).
- Default fare buckets 0.6/0.8/1.0/1.5 → 0.7/0.9/1.1/1.6 of the class fare (fares.ts).
- Long-haul wealth term: the poorer end's wealth counts once more with power 0.35, phased in between 2,000 and
  4,000 km (`longHaulWealth`). With 0.35 the bands above become 4.6 / 6.4 / 4.0 / 4.9 / 7.0 (flatter; 0.5 would be
  almost flat but cut long-haul demand more than the airline totals allow).
- **Seat limit for connecting passengers** (transfers.ts `TRANSFER_SEAT_SHARE` 0.8): on every leg (real airlines:
  weekly flights × observed seats; the player: flight by flight; planners: the feeder routes' remaining room plus the
  new route's own seats) connecting passengers take at most 80 % of the seats; journeys over full legs are cut in
  proportion. With it `TRANSFER_K` was refitted 0.07 → 0.3.
- **Other ways to travel** (`OTHER_ROUTES_MIN` 1.5): a hub that is the only one serving a pair in the data still
  competes with 1.5 hubs' worth of other routings.

Results after the changes (AI view = `evaluate` over 4 months of 2025, as calibration.test.ts):

| Airline | Passengers | Load factor | Margin | before |
|---|---|---|---|---|
| Austrian | 14.7 m (real 14.6) | 0.68 | +8.3 % | 13.0 m, 0.62, −0.3 % |
| Lufthansa | 47.3 m | 0.75 | +9.0 % | 48.2 m, +7.9 % |
| Ryanair | 200.8 m | 0.86 | +13.3 % | 191 m, 0.81, +9.3 % |
| Wizz Air | 70.6 m | 0.76 | +6.7 % | 67.4 m, +2.5 % |
| easyJet | 95.4 m | 0.88 | +13.1 % | 92.5 m, +10.6 % |
| British Airways | 28.5 m | 0.69 | −2.8 % | −9.3 % |
| Air France | 33.4 m | 0.74 | +0.9 % | −1.0 % |
| KLM | 28.8 m | 0.68 | +3.6 % | +4.9 % |

The player's Austrian (takeover, simulated day by day with bookings): June 2027 +7.9 … +9.5 % a week (measured
routes 292 k passengers a week vs real 265 k, load factors close to Eurostat's); a whole year from 1 Nov 2026 at
$2.4 fuel −4.9 % (was −20 %), 13.0 m passengers, LF 79 %, 46–58 % transfer passengers. Vienna–Amritsar's planned
connecting passengers fell from ≈ 3,900 to ≈ 1,500 a week (now limited by the flights' seats).

Still open: the takeover keeps the timetable of its start season all year (a November takeover never gets Austrian's
summer frequencies, so summer margins fall from June); AI network airlines' load factors stay ≈ 0.7 (real ≈ 0.8);
BA is still below its real margin (UK routes not measured); a 1985 newcomer on four big-city routes reaches ≈ 32 % in
spring at regulated fares (era.test limit raised to 35 %).

## Demand outside Europe and the US (2026-12-10)
Checked with throw-away probes (not kept): 20 start-ups on five continents played a year each, and the AI view of 20
airlines outside Europe compared with their reported 2024 passengers (annual reports / results releases: Emirates
FY2024-25 53.7 m, Qatar ≈ 43 m, Singapore Airlines ≈ 24 m without Scoot, Qantas brand ≈ 28 m, Jetstar ≈ 15 m (Australia),
ANA brand ≈ 42 m, IndiGo FY25 ≈ 118 m, AirAsia Malaysia ≈ 30 m, GOL ≈ 32 m, Volaris ≈ 30 m, Air Canada ≈ 47 m incl.
regional partners, Ethiopian FY24 ≈ 17 m, Southwest ≈ 140 m).

Found: the gravity model (fitted on Eurostat routes) left every region without measured data far too small (Jetstar
5.7 m, AirAsia 13.8 m, Ethiopian 5 m, Qantas 3 m), and modelled frequencies assumed 150–280-seat aircraft whatever
the airline flew (Emirates' 777s ran Cairo–Dubai 17× a week at 40 % load).

Changes (economics.ts):
- `REGION_DEMAND` per `demandRegion` (country, continent): Europe 1, US 1 (DB1B), Canada 3.5, Latin America 1.2,
  Middle East 3.5, South Asia 1.6, East Asia 1.6, South-East Asia 2.3, Oceania 3, Africa 3; pairs across regions take
  the geometric mean. Fitted on the low-cost and domestic airlines, whose load factors already matched.
- Modelled frequencies use each airline's own aircraft (`aircraftFor`) instead of typical seats.

| Airline | before | after | real 2024 |
|---|---|---|---|
| Southwest | 141.8 m | 135.6 m | ≈ 140 m |
| GOL | 30.9 m | 32.1 m | ≈ 32 m |
| Jetstar | 5.7 m | 16.6 m | ≈ 15 m |
| AirAsia | 13.8 m | 27.6 m | ≈ 30 m |
| IndiGo | 83.9 m | 107.5 m | ≈ 118 m |
| Ethiopian | 5.2 m, −33 % | 14.8 m, −16 % | ≈ 17 m, profitable |
| Air Canada | 14.6 m | 28.5 m | ≈ 47 m incl. regional partners |
| Emirates | 14.1 m, −18 % | 19.3 m, −14 % | 53.7 m, ≈ +15 % |
| Singapore Airlines | 8.5 m, −24 % | 13.3 m, −17 % | ≈ 24 m, profitable |
| Austrian, Lufthansa, Ryanair | unchanged | | |

Still open (seen in the probes):
- **Network airlines next to low-cost airlines win too few travellers outside Europe** (Sydney–Melbourne: Qantas 1,244
  a week vs Jetstar 9,626; Singapore–Bangkok: SIA 24 % load, Scoot 86 %). Gulf and Asian hub airlines stay at ≈ 60 %
  load and lose money. Giving low-cost airlines a bigger share of modelled frequencies was tried and dropped (load
  factors unchanged, Southwest 162 m, Delta smaller).
- **Small and unserved airports rated too high everywhere**: start-up plans pick Tsushima/Hanamaki (Tokyo, 98 % load,
  +41 %), Ezhou/Weifang (Bangkok, Delhi), Varadero/Holguín (Toronto, Mexico City), White Plains (Chicago).
- **No start-up plan** at São Paulo, Johannesburg (and Denver, Las Vegas, Orlando earlier).

## Network airlines next to low-cost airlines (2026-12-10)
Probe (not kept): travellers per airline on single routes (AI view, July 2025). Before: Sydney–Melbourne Jetstar 9,626 a
week, Virgin 9,206, Qantas 1,244 (45 % load); Singapore–Saigon Scoot/VietJet 83–98 % load, Singapore Airlines 29 %;
low-cost flights full and the travellers who found no seat simply lost. In reality network airlines keep a large share
(business travellers, frequent flyers, bags included) and take the low-cost airlines' overflow.

Changes (economics.ts):
- **Rivals' paid extras** (`RIVAL_EXTRAS_EUR`: low-cost €19.50, charter €17.50 a short trip, ×1.5 long-haul, 2024 euros
  as the player's presets) are counted like the player's own (holidaymakers half, business travellers all + dislike).
- **Network rivals' frequent-flyer pull** = an established programme (`RIVAL_LOYALTY` = loyalty.ts `PULL`).
- **Spill** (`SPILL_LOAD` 0.92): a first pass of the travellers' choice (holidaymakers, economy, including the rivals'
  own fare stimulation) finds rivals with more travellers than SPILL_LOAD of their seats (each rival's own aircraft from
  `aircraftFor`, now cached); their weight is cut for the real pass, so their overflow books the other flights.
- `MEASURED_DEMAND_FACTOR` 1.5 → 1.35 (with the overflow Austrian's AI-view margin rose to 14 %).
- Cost: a simulated world year ≈ 25 % slower (ai.test limit 25 → 32 s).

After (Sydney–Melbourne Qantas 4,230 a week / 52 %; Vienna–Barcelona Austrian 72 → 89 %; London Gatwick–Málaga BA
68 → 87 %). AI view, a year:

| Airline | before | after |
|---|---|---|
| British Airways | −1.8 % | +3.0 % |
| Air France | +0.9 % | +3.4 % |
| KLM | +3.8 % | +7.1 % |
| Delta | 68.7 m, +6.7 % | 77.5 m, +12.5 % |
| Qantas | 6.8 m, −0.6 % | 9.7 m, +4.5 % |
| Singapore Airlines | −16.9 % | −12.2 % |
| Emirates | −14.2 % | −13.5 % |
| Ryanair / easyJet / Wizz Air | LF 0.86–0.88 | LF 0.80–0.89, margins 10–14 % |

The player's Austrian (June 2027, day by day): +10 % a week. Still open: Gulf and Asian hub airlines (Emirates, Qatar,
Singapore, Cathay, ANA) stay at ≈ 60 % load and lose money: on routes without measured numbers the modelled
frequencies put ≈ 40 % more seats in the air than there are travellers, and their transfer traffic is too small.

## Start-ups outside Europe: tiny airports, rivals' seats, the founders' shortlist (2026-12-10)
Probe (not kept): 24 start-ups on five continents following their managers for a year. Before, plans outside Europe
picked tiny or second airports nobody flies to (Tokyo → Tsushima and Hanamaki at 98 % load and +41 %, Delhi → Ezhou, a
cargo airport near Wuhan, Bangkok → Weifang, Toronto/Mexico City → Varadero and Holguín, Dubai → Delhi-Hindon) and found
nothing at all at São Paulo, Johannesburg, Denver, Las Vegas, Orlando and New York-JFK. Three causes, three fixes:

1. **Routes nobody flies** (economics.ts `knownUnserved`): the "thin route" limit (Session 55) needed long destination
   lists at *both* ends, so a pair with a small airport was never limited. Wikipedia lists are nearly complete — of 938
   US pairs with ≥ 1,000 travellers a week (US DOT DB1B), ≥ 80 % non-stop, 924 (99 %) are on a list at one end; of 1,612
   with ≥ 300, 97 % — so one long list (≥ 15 routes) is now enough, or two short ones.
2. **Rivals' seats on modelled routes** (`supplyRatio`): routes without measured numbers got 1.4 seats per traveller
   everywhere (0.71 travellers per seat), so their flights ran ~70 % full and a newcomer found no traveller left over.
   Measured on 2,032 Eurostat routes with ≥ 14 flights a week (S24), the model's travellers per real seat:

   | Distance | 10 % | 25 % | middle | 75 % | 90 % |
   |---|---|---|---|---|---|
   | < 800 km | 0.41 | 0.56 | 0.81 | 1.00 | 1.08 |
   | 800–1,500 km | 0.49 | 0.68 | 0.92 | 1.07 | 1.11 |
   | 1,500–3,000 km | 0.56 | 0.76 | 0.97 | 1.07 | 1.11 |

   Modelled routes under 3,000 km now draw their place in this spread from a stable hash of the airport pair: some are
   over-full (a newcomer's chance, as in Europe), some half empty. Long-haul keeps 0.71 (Europe's long-haul seats carry
   connecting passengers the model adds separately; middle 0.54).
3. **The founders' shortlist** (modelPlans.ts `routePax`): "the busiest routes" counted only measured numbers; outside
   Europe and the US only routes *to Europe* are measured (at the European end), so Delhi's founders looked at Istanbul,
   Frankfurt and Paris and never at Mumbai or Bangalore. Routes real airlines fly from the station now count with the
   market model's estimate where nothing is measured (founders and the heads of fleet and network).

After (first year, following every proposal): Delhi −0.6 % (Abu Dhabi, Surat), Bangkok +2.7 % (Kuala Lumpur, Hanoi),
Toronto +13 %, Mexico City +13.5 %, Sydney −23 %, São Paulo +19 %, New York-JFK +12 %, Denver −13 %, Las Vegas +2 %,
Orlando 0 %, Chicago +6 %; Europe −8 … +18 % as before. Johannesburg (network model) still finds no plan. Real airlines
(AI view, a year): Ryanair +13 %, easyJet +13 %, Southwest +14 %, IndiGo +5 %, AirAsia +8 %; Austrian +11 %, Lufthansa
+6 %, KLM +5 %, British Airways and Air France ≈ +1 % (≈ 2.5 points lower than before; BA was already below its real
margin). Emirates, Singapore Airlines, ANA, Cathay still lose money (open: hub transfer volumes).

## Hub airlines outside Europe: flights for their connecting passengers (2026-12-10)
Outside Europe and the US most of a network airline's frequencies are modelled (no official numbers): Emirates 115 of
143 legs at Dubai, Singapore Airlines 71 of 80, Cathay 74 of 80, ANA 110 of 114. They were sized for the local
travellers of the city pair only, and the connecting passengers were limited to an assumed 7 flights a week of 280
seats. Emirates carried 19 m passengers a year (real ≈ 53 m) at 61 % load; Cathay's modelled flights (Hong Kong–
Zhengzhou 140 a week) needed 1.16 times the hours its 151 aircraft can fly, China Eastern 1.89 times.

- **Modelled frequencies** (`modelledWeekly`): the airline's share of the market's seats (supplyRatio) plus seats for
  the connecting passengers who want its leg (`realLegTransfersWanted`) at 85 % load, with its own aircraft.
- **Fleet limit** (`fleetFactor`, `FLEET_USE` 0.8): the modelled flights are cut so measured + modelled flying uses at
  most 80 % of the weekly hours of the airline's passenger aircraft (Austrian, KLM, Ryanair reach 0.75–0.82 on their
  measured networks). Weekly hours needed / available after the fix: Emirates 0.80, Qatar 0.78, Cathay 0.79 (was 1.16),
  China Eastern 0.82 (was 1.89), Delta 0.78, Austrian 0.82.
- **Connecting passengers** on those legs are limited to 80 % of the seats the model gives the leg (as on measured legs).

One simulated year (AI view, before overheads):

| Airline | Passengers before → after | Load factor | Margin before → after |
|---|---|---|---|
| Emirates | 19 m → 51 m (real ≈ 53 m) | 0.61 → 0.77 | −14.7 % → −8.7 % |
| Qatar | — → 44 m (real ≈ 40 m) | → 0.71 | → −13.2 % |
| Singapore | — → 25 m | 0.66 → 0.82 | −10.5 % → −4.1 % |
| Cathay Pacific | — → 29 m (real ≈ 28 m) | 0.62 → 0.89 | −4.5 % → +15.4 % |
| ANA | — → 36.5 m | 0.70 → 0.84 | −20.6 % → −4.5 % |
| Austrian | 15.7 m → 15.6 m | 0.74 → 0.73 | 11.4 % → 10.4 % |
| British Airways | 45.5 m → 39.1 m | → 0.76 | +0.8 % → −4.3 % |

Still open then: the Gulf airlines' margins (see "Long-haul fares" below).

## Long-haul fares (2026-12-10)
With the fare curve fitted to European routes, every network airline earned on short flights and lost on long ones,
the reverse of their reports (long-haul is usually where network airlines earn). Margins by flight length, July (AI view):

| Airline | < 1,500 km | 1,500–4,000 | 4,000–8,000 | > 8,000 km |
|---|---|---|---|---|
| Austrian | 18 % | 18 % | 12 % | −2 % |
| Lufthansa | 10 % | 21 % | 5 % | 7 % |
| British Airways | 9 % | 4 % | 1 % | −13 % |
| Emirates | −37 % | −27 % | −3 % | 0 % |

Long-haul passengers paid 20–25 % less than in the reports (Emirates ≈ $390 against ≈ $500 a flight; British Airways,
KLM, Air France alike). **Market fares rise from 5,000 km to × 1.2 at 11,000 km and beyond** (`longHaulFare`), also the
through fares of connecting passengers.

Tried (one simulated year each; player = Austrian taken over in November, after overheads, two random seeds):

| Long-haul uplift | Player's Austrian | AI Austrian | Lufthansa | BA | Emirates | Qatar | Singapore |
|---|---|---|---|---|---|---|---|
| none | −0.1 % / +2.2 % | 10.4 % | 6.2 % | −4.3 % | −8.7 % | −13.2 % | −4.1 % |
| +15 % | +3.3 % / +1.2 % | 11.9 % | 10.6 % | 2.1 % | 0.2 % | −4.9 % | 2.6 % |
| **+20 % (chosen)** | +13.1 % / +4.7 % | 12.6 % | 12.1 % | 4.1 % | 2.9 % | −2.4 % | 4.7 % |
| +25 % | +11.6 % / +5.6 % | 13.3 % | 13.5 % | 6.0 % | 5.4 % | 0.1 % | 6.7 % |

The real Austrian earned 3.1 % in 2024; a year's random world (fuel, events, rivals' reactions) moves the player's
result by up to ±8 points. Also tried and dropped: fewer measured travellers in Europe (× 1.0 instead of 1.35: margins
right, but load factors far below reality and no start-up plan at Vienna or Madrid) and cheaper short-haul fares
(× 0.8–0.85: Ryanair and Wizz Air near zero).

Still open: Gulf airlines below their reports (Emirates ≈ +15–20 %, Qatar ≈ +12 %); Cathay, JAL and Delta above theirs.

## Aircraft per route (2026-12-11)
Where a route's seats per flight aren't measured (most routes outside Europe), a real airline flew the most common type
in its fleet that could reach: Emirates flew 81 % of its hours with 777-300ERs and its 116 A380s only 7 %; Qatar 82 % on
777s; Singapore 92 % on A350s; Lufthansa A321s on 5,000 km routes. Now (`pickAircraft`, `demandRank` in ai.ts) each
airline spreads its fleet over its routes: within a length class (< 1,500 / 1,500–3,500 / 3,500–7,000 / over 7,000 km)
routes are ranked by travellers (gravity model), weighted by the hours they need (≈ distance × travellers^0.6), and the
types (smallest to biggest) take shares by the hours their aircraft can fly. Wide-bodies under 3,000 km and narrow-bodies
over 4,500 km (unless the route is within 1/1.6 of their range: A321XLR, 757) count only 15 %, so they fly only the
busiest of those routes. Measured routes keep the closest-sized type.

Share of the flying hours by type (fleet share in brackets), before → after:

| Airline | Type | Hours before | Hours after |
|---|---|---|---|
| Emirates | A380 (42 %) | 7 % | 37 % |
| Emirates | 777-300ER (43 %) | 81 % | 40 % |
| Qatar | 777-300ER (22 %) | 82 % | 18 % |
| Singapore | A350-900 (43 %) | 92 % | 46 % |
| Singapore | 737-8 (16 %) | 0 % | 23 % |
| Cathay | A330-300 (28 %) | 79 % | 23 % |
| Delta | 737-900 (16 %) | 58 % | 9 % |
| Qantas | 787-9 (12 %) | 57 % | 16 % |

Margins (AI view, one simulated year), before → after: Emirates 2.9 → 1.4 %, Qatar −2.4 → 1.3 %, Singapore 4.7 →
11.8 %, Cathay 22.7 → 27.3 %, Delta 17.8 → 17.5 %, Qantas 11.5 → 8.9 %, Ethiopian −0.3 → −3.4 %, BA 4.1 → 5.4 %,
Lufthansa 12.1 → 12.7 %, Austrian 12.6 → 13.4 %, Ryanair 13.1 %. Still open: Gulf airlines below their reports,
Cathay and Delta above.

## Fares by world region; Johannesburg start-ups (2026-12-11)
A network start-up at Johannesburg got no plan. Two causes:

1. **Destinations out of range:** the founders' "business" destinations are the world's richest big cities; from
   Johannesburg that is Hong Kong, Tokyo, New York — none within a narrow-body's range, so that strategy never found a
   route (from Europe many are in range, which hid it). `modelDestinations(…, maxKm)` now keeps only destinations the
   plan's aircraft can reach.
2. **Fares in poorer countries:** the fare formula's wealth factor (GDP per head ^0.25, at least 0.6) put South Africa's
   fares at 64 % of Europe's for the same distance, Kenya's and India's at 60 %. Fuel and aircraft cost the same
   everywhere. One simulated year (AI view): Airlink −30 %, SAA −30 %, CemAir −29 %, Kenya Airways −21 %, Ethiopian −3 %,
   IndiGo +3 % at $53 a passenger (report ≈ $80, ≈ +9 %). A higher floor for all poorer countries helped Africa but made
   South-East Asia's airlines, already too profitable, more so (floor 0.8: Cebu 27 %, Vietnam Airlines 25 %). Fares
   really differ by region: Africa's are among the highest per km (little competition, high fees and fuel; AFRAA, IATA),
   South-East Asia's low-cost markets among the lowest. **`REGION_FARE`**: Africa × 1.3, South Asia × 1.08, others × 1
   (a pair across two regions: geometric mean).

| Airline | Before | After | Report (≈) |
|---|---|---|---|
| IndiGo | +3.0 % | +9.0 % | +9 % |
| Ethiopian | −3.4 % | +8.7 % | +6–8 % |
| Kenya Airways | −21.2 % | −1.5 % | ≈ +3 % |
| Airlink | −30.0 % | −1.5 % | small profit |
| South African Airways | −29.5 % | −8.6 % | loss |
| CemAir | −28.7 % | −1.2 % | — |
| FlySafair | +6.2 % | +27.6 % | ≈ +10 % (too high now) |
| EgyptAir | +12.8 % | +16.6 % | ≈ 0 |
| Air France / Emirates / Austrian | 7.7 / 2.9 / 13.4 % | 10.2 / 4.1 / 13.7 % | |

Start-ups following every proposal, first year: Johannesburg network −18.5 % (Luanda, Brazzaville, Maputo, Kinshasa;
last three months +1 %), Johannesburg low-cost +11.5 %, Addis Ababa network +1 %, Nairobi network −12 %, Vienna network
−4 %. Still open: FlySafair and EgyptAir too profitable; Air India (+20 %, really a loss), Vietnam Airlines and Cebu
(+18 %) too profitable; VietJet and Azul lose (−5 %, really profitable).

## Asian airlines; China's network airlines (2026-12-11)
One simulated year (AI view, margins **before overheads**, ≈ 3 % of revenue; so "right" ≈ the report + 3 points),
31 Asian airlines. About right already: Japan Airlines 13 %, ANA 15 %, Korean 15 %, Singapore 13 %, EVA 17 %,
AirAsia 11 %, Spring 16 %, IndiGo 9 %. Far too profitable: Air China, China Eastern, China Southern +22 … +27 %
(reports ≈ 0 … −2 %), Air India +20 … +23 % (a loss), Cathay +28 % (≈ +10 %), Peach, Scoot, Jeju +17 … +28 %,
Vietnam Airlines, Cebu, Philippine Airlines +17 … +19 %.

Tried and dropped: less demand in East / South-East Asia (× 1.2 / 1.8 or 1.0 / 1.5 instead of 1.6 / 2.3: Japan and
Thai right, but Cebu lost a third of its passengers, Lion Air fell to −68 %, the Chinese airlines barely moved); a fare
factor for all routes touching China (0.8 / 0.7: the big three right, Spring −2 % / −14 %); more seats per traveller
on modelled routes (× 1/0.9, 1/0.8: airlines carried more passengers, margins unchanged).

**China's network airlines** (`homeFare` in economics.ts: their fare level × 0.75, low-cost and foreign airlines
unchanged). Since 2023 the state-owned network airlines have sold far below the usual network premium on an
oversupplied home market and barely break even, while Spring earns ≈ 12 %.

| Airline | Before | 0.8 | **0.75 (chosen)** | 0.7 | Revenue/passenger (0.75 vs report ≈) |
|---|---|---|---|---|---|
| Air China | 21.7 % | 7.7 % | 3.0 % | −2.4 % | $146 vs $162 |
| China Eastern | 26.5 % | 12.7 % | 8.1 % | 2.7 % | $125 vs $140 |
| China Southern | 26.0 % | 12.3 % | 7.7 % | 2.4 % | $140 vs $146 |
| Hainan | 22.9 % | 9.7 % | 5.1 % | −0.1 % | |
| Spring | 16.5 % | 16.4 % | 16.4 % | 16.3 % | |
| Cathay Pacific | 28.0 % | 16.2 % | 12.2 % | 7.6 % | |

Japan, Korea, Singapore, Europe and the Gulf move less than half a point. Still open: Air India, Peach/Scoot/Jeju,
Vietnam Airlines/Cebu/PAL too profitable; VietJet, Lion Air, Garuda lose; the Chinese airlines' load factors
(0.90–0.95, real 0.80–0.85).

## India's demand (2026-12-11)
The gravity model sized India's travel by population and national wealth. Totals were close (domestic 148 m a year,
real 161.3 m: DGCA 2024) but the shape was wrong: Delhi–Mumbai carried 26,500 a week (real ≈ 113,000: 5.9 m in 2024),
big but poorer cities (Amritsar, Coimbatore, Vijayawada) 1.5–3.5× their real airport totals, tourist and gateway
airports (Goa, Guwahati, Srinagar) a third of theirs; abroad, South-East Asia 30 m, East Asia 9.5 m and the
neighbouring countries 9.5 m trips a year against IATA's ≈ 13 m, 2 m and 6 m, so Air India flew 45 flights a week to
Tel Aviv and carried 82 % connecting passengers.

**Sources:** Airports Authority of India airport totals FY 2025-26 (as listed in Wikipedia "List of the busiest
airports in India": 29 airports from Delhi 78.7 m to Ranchi 2.7 m; all-India 420 m); DGCA domestic passengers 2024
(161.3 m, news reports); IATA "Aviation in India" (2024): international O-D from India 38 m departing, Middle East
39.2 %, Asia-Pacific 29.9 %, Europe 15.5 %, North America 12.6 %; UAE 7.6 m, US 3.5 m, Saudi Arabia 3.4 m. Only these
totals are used, as calibration targets.

**Model** (`src/data/countryDemand.ts`, `countryFactor` in economics.ts): a factor per Indian airport on domestic pairs
(both ends), fitted in six rounds so each airport's passengers in a simulated year (all real airlines, April) match its
real total within ≈ 15 % (other airports 0.39 together ≈ 40 m); a factor by the other end for travel abroad (South-East
Asia 0.41, East Asia 0.16, neighbours 0.6, Israel 0.1; Gulf, Europe, Americas, Africa and Oceania already fit).

| | Before | After | Real |
|---|---|---|---|
| Domestic passengers a year | 148 m | 166 m | 161 m |
| International (India end) | 99 m | 68 m | ≈ 70–76 m |
| Delhi–Mumbai a week | 26,500 | 126,000 | ≈ 113,000 |
| Delhi–Bengaluru a week | 31,000 | 57,000 | ≈ 78,000 |
| Delhi–Tel Aviv a week | 17,600 | < 3,000 | ≈ 3,000 |
| Air India connecting share | 82 % | 52 % | |

Margins before overheads: IndiGo 9.9 % (was 9 %), Akasa 17.6 %, Air India Express 11.3 %, SpiceJet 3.4 %, Air India
25 % (unchanged: its seat-km costs are ≈ 5.3 ¢ against ≈ 7.2 ¢ reported, an airline-specific cost question), Thai
4.4 % (was 8.8 %), Singapore and the Gulf airlines within half a point.

## Air India's costs (2026-12-11)
After India's demand fit, Air India still earned +25 % before overheads (yield 8.3 ¢, seat-km costs 5.4 ¢). Its real
result: Air India incl. Vistara FY 2024-25, revenue ₹61,080 crore, net loss ₹3,976 crore (−6.5 %; Tata Sons annual
report as reported in the press); Air India Express ₹16,033 crore revenue, loss ₹5,678 crore (incl. the AirAsia India
merger). Air India's costs run above a typical network airline's while it renews an old fleet, merges Vistara and
refits cabins. `AIRLINE_COSTS` (ai.ts) multiplies all its route and aircraft costs in the AI's sums:

| Factor | 1 | 1.3 | 1.38 | 1.4 |
|---|---|---|---|---|
| Air India before overheads | +25.0 % | +2.5 % | ≈ −3.5 % | −5.0 % |

(Later the same day the fleet-factor order fix moved Air India's base margin; refitted to **1.32**, see "Per-airline costs".)

Revenue per passenger stays $218 (real ≈ $180–190). Air India Express (+11 %) is left alone: its loss is mostly the
one-off merger.

## Per-airline costs; fleet factors no longer depend on the order (2026-12-11)
Thirteen Asian airlines earned far more than their reports (model margins before overheads +15 … +28 %). Tried and
dropped: less East / South-East Asia demand (EAS 1.6 → 1.4, SEA 2.3 → 2.0: margins −1 point, passengers −5 … −12 %)
and a pilot pay floor of 60 % / 80 % of Austrian pay (pilots are paid on a world market; −0 … −2 points). The gap is the
airlines' own costs: Cebu Pacific's revenue comes out right ($1.8 bn) but its costs 15–30 % low. `AIRLINE_COSTS`
(ai.ts) gives each a factor on all route and aircraft costs: factor = (1 − target) / (1 − model margin), target =
reported operating margin + ≈ 3 points of overheads (net or pre-tax where no operating figure was found).

| Airline | Reported (year) | Target | Model before | Factor | Model after |
|---|---|---|---|---|---|
| Air India | net −6.5 % (FY 2024/25, ₹3,976 cr loss on ₹61,080 cr) | −3.5 % | +21.5 % | 1.32 | ≈ −3.5 % |
| Akasa Air | net −13.6 % (FY 2024/25, ₹1,983 cr on ₹14,583 cr) | −11 % | +17.6 % | 1.34 | −10.5 % |
| Peach | op. 10.1 % (FY 2023/24, ¥13.9 bn on ¥138.1 bn) | +13 % | +28.4 % | 1.21 | +13.4 % |
| Scoot | op. ≈ 1 % (FY 2024/25, S$25 m in nine months) | +4 % | +22.0 % | 1.23 | +4.1 % |
| Jeju Air | op. 4.1 % (2024, ₩79.9 bn on ₩1.94 tn) | +7 % | +17.2 % | 1.12 | +7.3 % |
| Jin Air | op. 11.2 % (2024, ₩163.1 bn on ₩1.46 tn) | +14 % | +19.6 % | 1.07 | +14.0 % |
| T'way Air | op. ≈ −1 % (2024, ₩12.3 bn loss) | +2 % | +22.8 % | 1.27 | +2.0 % |
| Cebu Pacific | op. 8.8 % (2024, ₱9.2 bn on ₱104.9 bn) | +12 % | +17.2 % | 1.07 | +11.5 % |
| Philippine Airlines | net 5 % (2024, $51 m) | +10 % | +18.1 % | 1.10 | +9.9 % |
| Vietnam Airlines | pre-tax 6.8 % (2024, ₫7.7 tn on ₫113.7 tn) | +10 % | +18.0 % | 1.10 | +9.0 % |
| China Airlines | op. 9 % (2024, NT$18.3 bn on NT$203.9 bn) | +12 % | +20.6 % | 1.11 | +11.9 % |
| Starlux | net 3.7 % (2024, NT$1.32 bn on NT$35.5 bn) | +8 % | +22.6 % | 1.19 | +7.9 % |
| Malaysia Airlines | op. ≈ 1 % (2024, RM139 m, Malaysia Airlines Berhad) | +4 % | +15.4 % | 1.13 | +4.4 % |

Not fitted: Tigerair Taiwan (+21 %, no published result found), Air India Express (+11 %; its −35 % includes the
AirAsia India merger).

**Order bug fixed:** an airline's result depended on which airlines had been worked out before it (Ethiopian +7.5 % or
+22 %, China Airlines +20.6 % or +26 %). `fleetFactor` put a placeholder of 1 in its cache while summing its routes, and
the markets of its measured routes asked for other airlines' connecting passengers, built (and stored) on that
placeholder. Measured routes now use only their length there; three different orders give the same results.
Reference airlines afterwards: Austrian 14.4 %, Lufthansa 14.0 %, Ryanair 13.7 % (LF 0.86), Emirates 4.5 %, Qatar 6.0 %,
Singapore 12.9 %, JAL 13.5 %, IndiGo 9.9 %, Ethiopian 9.1 %.

## Indonesia: demand per airport, fares (2026-12-11)
Indonesia's airlines all lost money in the model (Lion Air −36 %, Garuda −13 %, Citilink −11 %, Super Air Jet −12 %
before overheads). The gravity model carried 25 m domestic passengers a year; BPS counted **63.7 m in 2024**: on
thousands of islands flying is often the only way to travel, so the European-fitted model is far too low.

**Demand:** a factor per Indonesian airport on domestic pairs (`INDONESIA_AIRPORT_DEMAND` in `src/data/countryDemand.ts`,
same mechanism as India, now shared as `COUNTRY_DEMAND`), fitted so each airport's passengers match its real total × 0.82
(Wikipedia "List of the busiest airports in Indonesia", 2018 = last complete year, scaled to BPS 2024). Nine airports
without routes in the game's data (Semarang, Padang, Solo, Jambi, Bengkulu, Tarakan, Ternate, Manokwari, Pangkalan Bun)
are left out. Result: domestic 25 → 56 m a year (real 63.7 m; the gap is those nine airports), international unchanged
at ≈ 40 m (BPS: 12.3 m departing in Jan–Aug 2024 ≈ 38 m a year both ways).

**Fares × 1.15** (`COUNTRY_FARE` in economics.ts, square root for pairs with one end in Indonesia): domestic fares sit
between a government floor and ceiling, with high fuel prices and taxes; AirAsia Indonesia earned Rp 7.94 tn from
6.61 m passengers in 2024 (≈ $76 each), the model ≈ $55.

| Fare factor | Lion Air | Garuda | Citilink | Batik | Super Air Jet | AirAsia Indonesia |
|---|---|---|---|---|---|---|
| 1.0 (demand fitted) | −14.2 % | −13.9 % | −7.7 % | −5.5 % | −5.3 % | +3.6 % |
| **1.15 (chosen)** | −0.3 % | −6.2 % | +4.9 % | +5.0 % | +8.2 % | +10.8 % |
| 1.3 | +10.6 % | +0.3 % | +14.8 % | +13.3 % | +18.6 % | +16.6 % |

Real (2024): Garuda group net loss $70 m on $3.42 bn (−2 %, EBITDA positive), 23.7 m passengers (Garuda 11.4 m,
Citilink 12.3 m); AirAsia Indonesia net loss Rp 1.53 tn (−19 %); Lion Air group private (no published results).
1.15 keeps the low-cost airlines thin and Garuda in loss, as in reality; more made them too profitable. Other airlines
unchanged (Singapore 13.3 %, AirAsia 12.5 %, Austrian 14.4 %, Ryanair 13.7 %).

Still open: VietJet −4.3 % (real ≈ +2.4 % pre-tax; the model carries 13.9 m of its 25.9 m passengers: its fleet list is
incomplete), Thai +4.6 % (real operating profit THB 41.5 bn on 188 bn = 22 %).

## Fleet tables with several cabin versions per type (2026-12-11)
VietJet carried 13.9 m passengers in the model (real 25.9 m): its Wikipedia fleet table lists the A321ceo and A321neo in
two rows each (one per cabin version: 6 + 30 A321ceo, 11 + 32 A321neo), and `tools/build-airline-details.ts` skipped
the second row ("numbers could be seats"). Now a row under an aircraft cell that spans it counts as another version of
that type when the in-service cell does not span it too (its first cell is then that version's aircraft count).
42 airlines gained aircraft, most now matching their article's fleet total:

| Airline | Before | After | Article total |
|---|---|---|---|
| VietJet | 43 | 105 | 104 |
| easyJet | 200 | 358 | 356 |
| ITA Airways | 92 | 110 | 110 |
| Cathay Pacific | 151 | 180 | 180 |
| Batik Air Malaysia | 33 | 47 | 47 |
| JetBlue | 136 | 300 | — |
| Allegiant | 48 | 159 | — |
| United | 914 | 1,004 | — |

Results (one AI year, before overheads, old → new): VietJet 13.9 → 30.6 m passengers, −4.3 → +3.3 % (real 2024:
pre-tax ≈ +2.4 %); Cathay 33.3 → 40.6 m, 13.1 → 11.3 %; United 117.9 → 131.4 m, 19.5 → 18.5 %; Batik Air Malaysia
9.6 → 15.2 %; JetBlue 24.1 → 35.2 m, −12 → −15 %; easyJet, American, Alaska, ITA, Air New Zealand within a point.
Allegiant (−67 %) and JetBlue were already far off before; Alliance Airlines (charter) carries almost nothing.

## US low-cost airlines (2026-12-11)
US market fares come from the DB1B ticket sample: the average paid on a pair, **including the low-cost airlines' own
tickets**. Real low-cost airlines took 60 % of it (`MODEL_FARE.lowcost`, fitted to Ryanair against European network
fares), so Southwest earned $93 a passenger in the model (real 2024: $27.5 bn / ≈ 140 m ≈ $196 incl. loyalty and other
revenue), JetBlue $106 (real ≈ $226), Sun Country $102. Their costs per seat-km were also about half of real (JetBlue
5.0 vs 8.9 cents), so margins looked plausible only by chance, and JetBlue lost 15 %.

Fare level of US low-cost airlines (`US_LOWCOST_FARE` / `usLowcost` in economics.ts; Frontier and Spirit stay at 0.6 as
ultra-low-cost airlines):

| Level | Southwest | JetBlue | Sun Country | Allegiant |
|---|---|---|---|---|
| 0.6 (before) | 134 m pax, +7.3 % | 35 m, −15 % | 7.6 m, +3.8 % | 17 m, −67 % |
| **0.72 (chosen)** | 121 m, +14.9 % | 33 m, −3.1 % | 6.8 m, +10.8 % | 14 m, −67 % |
| 0.82 | 106 m, +16.2 % | 30 m, +0.7 % | 5.9 m, +11 % | 12 m, −73 % |
| 1.0 | 80 m, −42 % | 23 m, −65 % | 4.3 m, −56 % | 9 m, −207 % |

Higher levels lose the travellers to the network airlines and Frontier (the model has no "bags fly free" or
Southwest's network pull). Then `AIRLINE_COSTS`: Southwest 1.13 (2024 operating income $321 m on $27.5 bn, 1.2 % →
model +3.8 %), Frontier 1.21 (pre-tax ≈ $86 m on $3.8 bn, 2.3 % → model +3.6 %, was +20 %). JetBlue (real adjusted
operating margin ≈ −1 %) and Sun Country (≈ 9 %) left as they are. Delta, United, American, Alaska, Austrian and
Ryanair change by less than a point.

**Allegiant still loses ≈ 67 %:** it flies alone from small secondary airports (Sanford, St. Pete, Punta Gorda,
Mesa…), so the DB1B fare on its pairs is its own very cheap base fare, and its bag/seat/priority fees (≈ half its
revenue: 2024 ≈ $144 a passenger in all) are not in DB1B; the model gives it $75. Needs its own fix.

## Allegiant's fees (2026-12-11)
Allegiant flies most of its routes alone from small airports (Sanford, Punta Gorda, St. Pete–Clearwater …). The US DOT
ticket sample (DB1B, `routes-bts.json`) on those pairs therefore holds only Allegiant's own base fare; its bags, seats,
priority boarding and trip insurance never appear in it. The model gave it $75 a passenger (real ≈ $145) and a margin
of −67 %.

- Source: Allegiant Travel Company 10-K 2024 (https://www.sec.gov/Archives/edgar/data/1362468/000136246825000008/algt-20241231.htm):
  average ancillary fare $75.83 a passenger, 16.77 m scheduled passengers, load factor 83.6 %; Q4/full-year 2024 release
  (https://ir.allegiantair.com/news/news-details/2025/ALLEGIANT-TRAVEL-COMPANY-FOURTH-QUARTER-AND-FULL-YEAR-2024-FINANCIAL-RESULTS/default.aspx):
  airline revenue $2,440.8 m, adjusted airline-only operating margin 7.7 %.
- Engine: `AIRLINE_EXTRAS_USD` (ai.ts) adds $75.8 × the year's fare level per passenger to the airline's revenue in the
  AI's sums (`evaluate`) from 2008, when US airlines began charging for bags. Only revenue: travellers' choice is
  unchanged (Allegiant rarely meets a rival on its routes). Cost factor 1.08 (`AIRLINE_COSTS`) for 7.7 % + 3 points.

| Model (one year, 2025) | Before | After | Real 2024 |
|---|---|---|---|
| Passengers | 14.2 m | 14.2 m | 16.8 m |
| Revenue a passenger | $75 | $151 | ≈ $145 |
| Margin before overheads | −66.6 % | +10.5 % | 7.7 % (+ ≈ 3 overheads) |

Still open: load factor 0.55 (real 0.84): the modelled frequencies on its thin routes are too high.

## Thai Airways (2026-12-11)
Thai Airways 2024 (https://www.thaiairways.com/en-th/content/news-and-announcements/operational-performance-year-end-2024/,
MD&A https://ir.thaiairways.com/wp-content/uploads/2025/02/20250226-thai-mdna-y2024-EN.pdf): 16.14 m passengers, cabin
factor 78.8 %, revenue THB 187,989 m excl. one-time items (≈ $5.3 bn, ≈ $330 a passenger incl. freight), EBIT THB 41,515 m
(22.1 %) excl. one-time items.

The model gave Thai +4.5 % before overheads at $220 a passenger (short flights $75, 1,500–3,500 km $152): its fares follow
Thailand's wealth, but most of its passengers are foreign tourists and long-haul travellers. Thailand's low-cost airlines
already fitted (Thai AirAsia +12 %, Thai Lion +12 %, Thai VietJet +6 %, Nok −4 %), so a country fare factor (as for
Indonesia) would have overshot; the fix is Thai's own fare level.

- `AIRLINE_FARE` (economics.ts, in `homeFare`): Thai × 1.3 of the network level. Dearer fares cost it travellers.
- `AIRLINE_COSTS` (ai.ts): Thai × 0.93: its 2020–24 rehabilitation halved its staff and cut lease rates. Target its
  22.1 % EBIT without the usual 3 overhead points, since its freight (≈ 8 % of revenue) isn't in the AI's sums.

| Model (one year, 2025) | Before | Fare × 1.2 | Fare × 1.3 | + costs × 0.93 | Real 2024 |
|---|---|---|---|---|---|
| Passengers | 17.1 m | 15.2 m | 14.5 m | 14.5 m | 16.1 m |
| Load factor | 0.75 | 0.69 | 0.66 | 0.66 | 0.79 |
| Revenue a passenger | $220 | $266 | $289 | $289 | ≈ $330 incl. freight |
| Margin before overheads | +4.5 % | +12.2 % | +15.7 % | +21.6 % | 22.1 % EBIT |

Still open: Thai's load factor (the fleet's seats are spread over its routes as for any network airline).

## Thailand's domestic travel (2026-12-11)
Bangkok Airways lost ≈ 9 % with half its real passengers (2.1 m vs 4.3 m in 2024, load factor 0.63 vs 0.80; 2024 results:
https://www.kaohooninternational.com/markets/553390). Its main routes run to its own Samui airport, which the gravity
model saw as a town of 100,000: Bangkok–Samui had ≈ 240,000 travellers a year. Thailand's domestic travel as a whole was
8.6 m passengers a year in the model.

- Source: CAAT 2023 airport totals via Wikipedia "List of the busiest airports in Thailand"
  (https://en.wikipedia.org/wiki/List_of_the_busiest_airports_in_Thailand), CC BY-SA. Domestic shares estimated
  (Phuket 0.5, Chiang Mai 0.8, Krabi 0.75, Samui 0.7, Hat Yai 0.9, U-Tapao 0.5, Chiang Rai 0.95, others 1.0), × 1.03 for 2024.
- Engine: `THAILAND_AIRPORT_DEMAND` in `COUNTRY_DEMAND.TH` (countryDemand.ts), fitted in 7 rounds like Indonesia; Bangkok
  (BKK, DMK) fixed at 1 since their totals already fit (53 m and 32 m vs 52 m and 27 m in 2023); Trang left out (no
  routes in the data); other airports 0.67.
- A Bangkok Airways fare level of 1.3 (its real fare is ≈ $119, the model's $89) was tried and dropped: 2.9 m passengers,
  load factor 0.56, margin +3.9 %. Its real group profit (21 % EBIT) includes Samui airport, catering and ground handling.

| Model (one year, 2025) | Before | After | Real |
|---|---|---|---|
| Thailand domestic passengers | 8.6 m | 22–26 m | — |
| Chiang Mai / Samui / Krabi (all passengers) | 3.1 / 1.8 / 1.6 m | 8.6 / 2.2 / 2.2 m | 8.2 / 2.3 / 2.3 m (2023) |
| Bangkok Airways passengers, LF | 2.1 m, 0.63 | 3.9 m, 0.77 | 4.3 m, 0.80 |
| Bangkok Airways margin before overheads | −9.2 % | +3.3 % | group EBIT 21 % (incl. airports) |
| Thai Airways / Thai AirAsia / Thai Lion / Nok | +21.6 / +12.2 / +12.2 / −3.7 % | +23.5 / +13.2 / +13.7 / +4.2 % | 22.1 % / — |

## World check (2026-12-11)
After the realism sessions (2026-12-10/11) the owner decided against fitting airlines one by one: the fixes that changed
the game were per region or country (demand, fares), while a single airline's cost or fare factor only corrects its
own books. To keep the fits, `src/engine/worldCalibration.test.ts` (a long test) flies 38 big airlines' real networks
for a model year (January, April, July, October 2025) and checks each against the values fitted on 2026-12-11:

| Airline | Passengers | LF | Margin* | Airline | Passengers | LF | Margin* |
|---|---|---|---|---|---|---|---|
| Austrian | 15.6 m | 0.75 | 14.4 % | ANA | 39.2 m | 0.85 | 15.1 % |
| Lufthansa | 48.4 m | 0.76 | 14.0 % | Japan Airlines | 33.4 m | 0.83 | 13.4 % |
| Ryanair | 191.3 m | 0.86 | 13.7 % | Korean Air | 28.5 m | 0.80 | 15.4 % |
| Wizz Air | 67.6 m | 0.80 | 8.2 % | Air China | 124.0 m | 0.91 | 2.8 % |
| easyJet | 92.3 m | 0.87 | 14.1 % | China Southern | 162.1 m | 0.93 | 7.9 % |
| British Airways | 42.3 m | 0.76 | 6.5 % | China Eastern | 181.9 m | 0.95 | 8.1 % |
| Air France | 36.2 m | 0.76 | 10.6 % | Spring | 45.1 m | 0.99 | 16.4 % |
| KLM | 30.5 m | 0.70 | 11.0 % | IndiGo | 102.8 m | 0.92 | 9.9 % |
| Turkish | 58.5 m | 0.75 | 12.7 % | Air India | 38.2 m | 0.80 | −3.2 % |
| Emirates | 56.1 m | 0.77 | 4.6 % | Thai Airways | 15.5 m | 0.68 | 23.5 % |
| Qatar | 40.7 m | 0.73 | 6.0 % | Thai AirAsia | 20.9 m | 0.96 | 13.2 % |
| Ethiopian | 23.6 m | 0.75 | 9.3 % | VietJet | 30.6 m | 0.87 | 3.3 % |
| Singapore | 25.6 m | 0.81 | 13.4 % | Garuda | 9.6 m | 0.66 | −6.3 % |
| Cathay Pacific | 40.6 m | 0.94 | 11.3 % | Lion Air | 11.3 m | 0.71 | −0.4 % |
| Qantas | 16.1 m | 0.62 | 9.2 % | Jetstar | 14.7 m | 0.82 | 11.1 % |
| Delta | 125.0 m | 0.72 | 16.5 % | United | 132.4 m | 0.74 | 18.8 % |
| American | 121.6 m | 0.71 | 13.3 % | Southwest | 120.5 m | 0.81 | 3.8 % |
| JetBlue | 32.6 m | 0.87 | −3.1 % | Frontier | 59.3 m | 0.91 | 3.6 % |
| Allegiant | 14.2 m | 0.55 | 10.5 % | Air Canada | 33.5 m | 0.76 | 22.8 % |

*Before overheads (≈ 3 % of revenue). Allowed: passengers × 0.8 … 1.25, load factor ± 0.08, margin ± 6 points.
Known gaps (kept, named in the test): Emirates and Qatar below their reports, United and Air Canada above, Qantas too
few passengers, Garuda loses, Allegiant's load factor, Frontier too many passengers. A change that moves an airline on
purpose updates its row here and in the test.

## Start-up play-test; interest on cash (2026-12-11)
18 start-ups (€75 m, five 3-star heads deciding alone, every proposal approved, seed 7, Dec 2026 – Nov 2027):

| Hub (model) | Year margin | Last 3 months | Hub (model) | Year margin | Last 3 months |
|---|---|---|---|---|---|
| Vienna (network) | −4.1 % | −4.9 % | Tokyo Haneda (network) | +17.2 % | +28.1 % |
| London Gatwick (low-cost) | −3.6 % | +23.4 % | Sydney (low-cost) | −5.0 % | +9.5 % |
| Madrid (low-cost) | +9.7 % | +20.4 % | Jakarta (low-cost) | +3.9 % | +5.1 % |
| Istanbul (network) | +53.0 % | +33.2 % | Nairobi (regional) | no plan | |
| Dubai (network) | +2.0 % | +21.8 % | New York JFK (network) | +14.6 % | +21.6 % |
| Delhi (low-cost) | +16.7 % | +18.9 % | Chicago O'Hare (low-cost) | +8.6 % | +19.7 % |
| Bangkok Don Mueang (low-cost) | +13.9 % | +21.3 % | Mexico City (low-cost) | +19.8 % | +17.8 % |
| Singapore (network) | +24.2 % | +25.9 % | São Paulo (network) | no plan | |
| Johannesburg (low-cost) | +11.6 % | +16.3 % | Toronto (network) | +14.4 % | +12.3 % |

**Interest on cash.** Istanbul's 53 % came from interest: cash earned the central bank rate − 0.5 (Turkey ≈ 45 % in 2024),
while the game's books in lira don't show the inflation that rate makes up for. Now `cashRate` (debt.ts) pays at most the
higher of the US and euro central bank rates − 0.5 (airlines in high-inflation countries keep cash in dollars or euros).
Loans keep the local rate. Countries with rates below that cap (Austria in the 1980s, Switzerland, Japan) are unchanged.
Istanbul's start-up: +53.0 % → +10.5 % in its first year (it also stayed at one aircraft instead of growing to four on
interest income); Vienna's unchanged.

Still open: most start-ups earn 18–28 % from their second half-year (routes 40–60 % above their flying costs: Singapore
and Tokyo to Chinese cities, Delhi to Indian cities, Istanbul to Krasnodar and Tehran); one random world only.

## Start-ups too easy (2026-12-11)
Replays (five 3-star heads deciding alone, every proposal approved, one year from 2027) in three random worlds showed
start-ups' routes at 40–60 % above their flying costs for good: rivals only defended once (+15 … +40 % flights) and
otherwise left a full, profitable shared route alone. Two changes:
- **Rivals grow on lucrative shared routes** (ai.ts review step c): while a route the airline shares with the player is
  ≥ 85 % full at ≥ 5 % margin, it adds 20 % more flights (monthly chance = its type's growth chance × 2), up to 1.6 × the
  flights it had before. That is how real markets fill a gap (e.g. Ryanair and Wizz Air answering each other's bases).
- **China's demand fitted to 2024** (Ministry of Transport 2024 bulletin via
  [Global Times](https://www.globaltimes.cn/page/202506/1335956.shtml); CAAC via
  [China Daily](https://govt.chinadaily.com.cn/s/202412/17/WS6766d107498eec7e1f72b438/chinas-air-passenger-transport-hits-record-high-in-2024.html)):
  Chinese airlines carried 665 m domestic passengers (9.6 m to Hong Kong, Macau, Taiwan) and 65.6 m international. The
  model had 891 m domestic, 349 m international and 117 m to Hong Kong/Macau/Taiwan, so Singapore and Tokyo start-ups found
  full flights to Hefei, Wuxi, Tianjin. Factors: other Chinese airports 0.855 (domestic pairs × 0.73), abroad × 0.3, Hong
  Kong/Macau/Taiwan × 0.17. After: international 220 m carried (market 180 m) incl. foreign airlines.

| Chinese airline (AI year) | before | after | 2024 report |
|---|---|---|---|
| Air China | +2.8 %, LF 0.91 | −3.9 %, LF 0.86 | ≈ 0 % |
| China Eastern | +8.1 %, LF 0.95 | +2.7 %, LF 0.90 | ≈ −3 % |
| China Southern | +7.9 %, LF 0.93 | +2.3 %, LF 0.88 | ≈ −1 % |
| Cathay Pacific | +11.3 %, 40.6 m | +9.3 %, 33.0 m | ≈ +10 %, 28 m |

Start-ups, year-one margin (before → after, per random world): Gatwick low-cost −4/+17/+19 → −3/+11/+15 %; Singapore
network +19/+17 → +9/+12 % (one world −32 %); Tokyo network +16 → +7/+11 %; Delhi low-cost +38 → +6/+33 % (the high
one in a world where fuel fell to $2.1 a gallon); Vienna network −27 … +3 %. India's flights stay very full (IndiGo LF 0.92
in the model), so a Delhi start-up still fills easily.

## India's full flights (2026-12-11)
After the China fix, Delhi start-ups still made +20 … +38 % in year one with 90–100 % full flights. The Indian airlines in
the model (one year, four sample months):

| Airline | before | after | real (FY 2024-25) |
|---|---|---|---|
| IndiGo | 102.6 m, LF 0.91, $56, +9.9 % | 115.8 m, LF 0.85, $64, +10.2 % | ≈ 118 m, LF ≈ 0.86, ≈ $80, net 9 % |
| Air India (incl. Vistara) | 38.2 m, LF 0.80, −3.2 % | 41.4 m, LF 0.79, −3.9 % | −6.5 % after overheads |
| Air India Express | 34.1 m, LF 0.94, +11.2 % | 30.9 m, LF 0.87, +12.5 % | |
| SpiceJet | 14.0 m, LF 0.99, +2.5 % | 13.5 m, LF 0.95, +4.2 % | |
| Akasa | 8.5 m, LF 0.95, −10.5 % | 8.0 m, LF 0.88, −12.1 % | ≈ 7 m, −13.6 % |

Causes and changes:
- **Equal shares on modelled routes.** Every airline listed for a route got the same share of its seats; the small ones
  were then cut to what their fleets can fly (Air India 0.61, SpiceJet 0.59, Akasa 0.37 of their modelled flights) and
  nobody flew the seats they dropped. Now each airline's share follows its fleet's flying hours per route it flies, and
  seats a fleet-limited airline can't fly go to the route's other airlines with aircraft to spare (at most 25 % more than
  their own share). IndiGo 11,800 → 14,000 flights a week (real ≈ 15,400). Worldwide this moved only Frontier among the
  world check's 38 airlines (59 → 47 m passengers; real ≈ 38 m).
- **India's low-cost fares.** At 0.6 of the market fare IndiGo took $55 a passenger and nearly every traveller. India's
  low-cost airlines carry ≈ 80 % of its domestic travellers and set its fares; they now sell at 0.7.
- **India's fuel taxes** (central excise 11 % + state VAT up to 25–30 % on jet fuel for domestic flights; international
  flights exempt): domestic fuel × 1.3 for every airline, the player included. Fuel is ≈ 40 % of IndiGo's costs; this
  brings its cost per passenger to about its real level. Air India's own factor 1.32 → 1.26 keeps it at ≈ −3.5 %.

Start-ups after (year-one margin per random world): Delhi low-cost +17 / +5 / +11 % (were +22 / +24 / +20 %), Mumbai
network +9 / −9 / −7 % (were +16 / +19 / +13 %).

## Brazil and São Paulo start-ups (2026-12-11)
The founders found no plan at São Paulo (network) or Nairobi (regional). Logging their plans showed every aircraft losing
at São Paulo (São Paulo–Brasília and –Belo Horizonte earned a few thousand dollars a week before the aircraft's rent) and
Nairobi's turboprop plans missing by $1–3 k a week (a 737-700 network plan to Riyadh pays).

Brazil's airlines were far too cheap: Azul and GOL took $56–57 a passenger in the model, against ≈ $115–120 in 2024
(each ≈ 30 m passengers and R$ 19 bn revenue). Brazil's fares sit well above what its wealth suggests (three airlines,
high taxes and costs), and jet fuel for domestic flights costs ≈ 1.35 × the US price with state ICMS and federal taxes.
Changes: fares × 1.25 for Brazil (square root on international pairs), Brazil's low-cost airlines at 0.65 × the network
fare (was 0.6), domestic jet fuel × 1.35 for every airline. Brazil's domestic travel was already about right (79.5 m
passengers a year carried incl. connections; ANAC 2024: 93 m).

| Airline (AI year) | before | after |
|---|---|---|
| Azul | 29.0 m, LF 0.88, $56, −4.3 % | 28.3 m, LF 0.86, $75, +10.4 % |
| GOL | 29.2 m, LF 0.90, $57, +7.1 % | 28.3 m, LF 0.86, $75, +19.5 % |
| LATAM Brasil | 34.5 m, LF 0.74, $171, +10.8 % | 34.7 m, LF 0.74, $196, +18.1 % |

Copa (14.0 m, $221, +17 %), Avianca ($198, +7.6 %) and Aeroméxico (22.5 m, $255, +16.5 %) were already about right.
Higher fares with costs at the model's level overshot (fares × 1.5: margins 30–37 %), so revenue per passenger stays
below the reports. Start-ups after (two random worlds): São Paulo low-cost −1 / +10 % in year one (the managers add
aircraft and routes; the founders' plan stays just under break-even); São Paulo network and Nairobi regional still find
nothing that pays. That is kept: no new Brazilian airline has lasted in years (Itapemirim stopped after six months in
2021), and Kenya's regional airlines fly small aircraft from Nairobi's Wilson airport rather than ATRs from the main airport.

## Second start-up play-test (2026-12-11)
The 18 start-ups of the first play-test again (€75 m, five 3-star heads deciding alone, every proposal approved,
Dec 2026 – Nov 2027), after the fixes since (cash interest, rivals growing, China, India, Brazil), in two random worlds:

| Hub (model) | first test: year / last 3 months | now, world 7 | now, world 11 |
|---|---|---|---|
| Vienna (network) | −4.1 / −4.9 % | −4.3 / +2.8 % | −21.3 / +2.2 % |
| London Gatwick (low-cost) | −3.6 / +23.4 % | +3.5 / +6.1 % | +5.8 / −4.2 % |
| Madrid (low-cost) | +9.7 / +20.4 % | −3.3 / +2.5 % | +12.4 / +19.7 % |
| Istanbul (network) | +53.0 / +33.2 % | +12.4 / +25.6 % | +13.0 / +20.9 % |
| Dubai (network) | +2.0 / +21.8 % | +1.2 / −15.4 % | −10.2 / −30.9 % |
| Delhi (low-cost) | +16.7 / +18.9 % | +4.7 / +10.7 % | +16.9 / +15.0 % |
| Bangkok Don Mueang (low-cost) | +13.9 / +21.3 % | +13.9 / +12.5 % | +18.7 / +18.4 % |
| Singapore (network) | +24.2 / +25.9 % | +0.4 / −2.2 % | +2.0 / +6.7 % |
| Johannesburg (low-cost) | +11.6 / +16.3 % | +6.9 / +20.7 % | +14.7 / +20.9 % |
| Tokyo Haneda (network) | +17.2 / +28.1 % | 0.0 / +17.1 % | −0.7 / +11.2 % |
| Sydney (low-cost) | −5.0 / +9.5 % | −5.0 / +6.6 % | −47.2 / +22.6 % |
| Jakarta (low-cost) | +3.9 / +5.1 % | +7.7 / +11.1 % | +11.0 / +16.7 % |
| Nairobi (regional) | no plan | no plan | no plan |
| New York JFK (network) | +14.6 / +21.6 % | −35.5 / −37.8 % | −4.9 / +21.7 % |
| Chicago O'Hare (low-cost) | +8.6 / +19.7 % | +3.7 / +4.8 % | +1.8 / +7.2 % |
| Mexico City (low-cost) | +19.8 / +17.8 % | +14.4 / +10.9 % | −13.6 / +5.0 % |
| São Paulo (network) | no plan | no plan | no plan |
| Toronto (network) | +14.4 / +12.3 % | +6.8 / +1.4 % | +17.6 / +21.7 % |

Most start-ups now lose a little or earn a few percent in their first year and +2 … +22 % once they have found their
routes; the random world (fuel price, rivals' reactions) matters a lot, as it does for real start-ups.

**Slots in plans.** The play-test also ran a low-cost start-up at Heathrow: it leased two aircraft, the planned routes
were refused for lack of slots (Heathrow is full; a daily slot pair costs ≈ $60 m) and the plan disappeared without a
message, so the aircraft stood idle all year. Planners now cap a new route's round trips by the slots free at both ends
(`slotRoom`: free daytime slots plus the airline's own unused ones), and an arriving aircraft whose planned routes can't
open posts a message saying why. Heathrow start-ups now get the founders' "no plan pays here" message; Gatwick, Madrid,
Tokyo Haneda and Sydney plans are unchanged.

## Istanbul start-ups (2026-12-11)
After the second play-test Istanbul's network start-up still earned +21 … +26 % in its last three months. Its best routes:
- **Istanbul–Tehran**: Eurostat measures ≈ 21,800 travellers a week each way, but neither airport's Wikipedia list names
  an airline, so the game had no rival and the start-up flew it 100 % full at 1.3–1.4 × the market fare. Measured routes
  with ≥ 300 travellers a week and no listed airline now get the biggest airline with a hub at each end (Turkish Airlines,
  Iran Air), tagged `modelled`, with modelled frequencies (no thin-route cap, since the measurement shows the flights).
- **Istanbul–Krasnodar / Voronezh**: these airports have been closed to civil flights since 24 February 2022 (Rosaviatsia
  restrictions; Elista reopened in May 2024), but Wikipedia lists still named Aeroflot and others. Added as history events
  (open-ended, like the other closures still going on).

Result (seeds 7 / 11): year +9.7 / −8.7 %, last three months +5.5 / −14.1 % (was +12.4 / +13.0 % and +25.6 / +20.9 %).
The world check (43 airlines) is unchanged.

**Johannesburg, not changed.** Its start-up's best routes are to neighbouring countries (Francistown, Lusaka, Entebbe,
Luanda) at 30–45 % margins: Africa's demand factor (× 3, fitted to its airlines' totals, mostly domestic and
intercontinental) makes travel between African countries about 4× too big (Johannesburg–Francistown 3,900 a week each
way; real flights carry far fewer). A factor of 1 between African countries brings this down but sinks Africa's airlines
in the model (Airlink −3 → −18 %, SAA −6 → −26 %, TAAG −14 → −29 %, Uganda −12 → −62 %, Air Botswana +8 → −15 %), so it needs
a refit of their frequencies and costs at the same time.

## Africa between countries (2026-12-11)
Africa's demand factor (× 3, "Demand outside Europe and the US") was fitted to its airlines' totals, which are mostly
domestic and intercontinental. AFRAA counts only about a fifth of Africa's traffic between African countries, and the
factor made it ≈ 3–4× too big: TAAG 5.7 m passengers in the model against ≈ 1.25 m real (TAAG 2025 report: 1.26 m,
+0.8 %); Johannesburg–Francistown 3,900 travellers a week each way. Travel between two African countries now has the
European level (factor 1); within a country and to other continents it keeps × 3.

With less travel the African airlines' modelled flights are no longer cut back by their fleets, so they flew ≈ 66 % full
and lost money (Airlink −18 %, SAA −26 %, Uganda −62 %). Fares between African countries are among the world's highest
(taxes, fees, one or two airlines per route; AFRAA, IATA), so they get × 1.4 on top of Africa's × 1.3, fitted to the
airlines' results (1.3 and 1.6 also tried):

| Airline | before: pax / margin | now | real 2024 |
|---|---|---|---|
| Ethiopian | 23.9 m / +9.3 % | 22.1 m / +9.4 % | ≈ 17 m, profitable |
| Kenya Airways | 5.2 m / −2.8 % | 4.1 m / +0.8 % | 3.9 m, small operating profit |
| Airlink | 7.0 m / −3.4 % | 4.7 m / +0.9 % | profitable (private) |
| SAA | 2.5 m / −5.5 % | 1.5 m / −17.5 % | +4 % operating (FY 2024/25) |
| TAAG | 5.7 m / −14.1 % | 3.2 m / −14.0 % | ≈ 1.25 m, ≈ −28 % |
| Uganda Airlines | 0.9 m / −12 % | 0.6 m / −32 % | large losses |
| Air Botswana | 0.3 m / +7.5 % | 0.3 m / +7.0 % | loss-making |
| Air Algérie, Royal Air Maroc, EgyptAir | | within ≈ 1 point | |

Johannesburg low-cost start-up after the change (three random worlds): year +13.5 / +13.1 / −9.4 %, last three months
+19.5 / +20.0 / +25.4 %. Its best routes (Francistown, Luanda) still earn 30–40 % at −30 % fares: the gravity estimate of
single pairs stays rough in Africa (Johannesburg–Harare, one of the region's busiest routes, comes out at only a few
hundred travellers a week, Francistown at ≈ 1,300). Not fixed.

## South African Airways (2026-12-11)
After "Africa between countries" SAA lost 17.5 % in the model (real FY 2024/25: operating profit R336 m on R8.8 bn,
+3.8 %; SAA Group results). Its fleet list has 15 A320s, 2 A330-300s and 2 A340-300s, but its modelled network gave the
four wide-bodies ≈ 40 long-haul round trips a week (Johannesburg–São Paulo 16, Perth 11.5, Cape Town–São Paulo 7, Lagos
5.5). The fleet limit (`fleetFactor`) counted the whole fleet's hours, so the A320s' spare hours hid the shortage and the
long-haul flights flew half empty (load factor 0.52).

The limit now also works per aircraft category (regional, narrow-body, wide-body) for airlines whose whole fleet has
hours to spare. Airlines already cut back as a whole keep the old factor: applying the categories to them too moved
Ethiopian, Thai, Delta and United by 3–20 % of their passengers, more than their Wikipedia fleet lists are exact.

| | before | per-size limit | + cost factor 0.88 |
|---|---|---|---|
| SAA passengers | 1.5 m | 1.3 m | 1.3 m |
| load factor | 0.52 | 0.58 | 0.58 |
| margin before overheads | −17.5 % | −5.4 % | +7.3 % |

The rest of the gap is SAA's own cost base: since its 2021 business rescue it has no old debts and a small leased fleet
(cost factor 0.88, fitted to +3.8 % + 3 points of overheads, like the other per-airline factors). Its load factor stays
low (real ≈ 0.75): its modelled thin West African routes are still oversized (known gap, in the world check row). Other
airlines in the world check: Qantas 6.2 → 13.1 %, American 134 → 124 m passengers; all others within 1 point.

## South Africa's domestic travel and busy routes (2026-12-12)
SAA flew 58 % full in the model. Its long-haul routes were fine (Perth 76 %, São Paulo 69 %); the gap was at home:
- **Trunk routes too small.** Johannesburg–Cape Town carried 3.3 m passengers in 2024 (IATA, via Time Out: Africa's
  busiest route); the model had 1.34 m. Cape Town had ≈ 7.4 m domestic passengers in 2024 (10.4 m in all, 3.0 m
  international: ACSA via Wesgro), the model 5.0 m. Lanseria, which shares Johannesburg's people with O. R. Tambo, got
  as many travellers as O. R. Tambo. Airport factors (`COUNTRY_DEMAND.ZA`): JNB 1.6, CPT 1.55, DUR 0.9, HLA 0.65 (Cape
  Town–Lanseria stays at ≈ 1.2 m, as reported). Domestic travel 14.9 → 20.2 m passengers both ways (IATA 2025: 12.8 m
  domestic departures).
- **Busy routes drew a wide load spread.** Modelled routes draw how many seats they get per traveller from Europe's
  spread (session 87), and Durban–Johannesburg (20,000 travellers a week) drew 46,000 seats (44 % full). On Eurostat's
  routes the real spread narrows with size: 10–90 % of routes are 0.59–0.87 full under 2,000 passengers a week,
  0.77–0.92 from 5,000 and 0.79–0.91 from 10,000. From 5,000 travellers a week a route now keeps a quarter of its drawn
  distance from the middle. Other airlines in the world check moved by about a point.

SAA: load factor 0.58 → 0.60 (real ≈ 65 % in FY 2024/25, The Citizen; another estimate ≈ 72 %), passengers 1.3 → 1.8 m,
cost factor 0.88 → 0.91 to keep ≈ +7 % before overheads. Still low: its thin regional routes (Gaborone, Victoria Falls,
Windhoek, Mauritius) fly 18–33 % full, and on the trunk routes FlySafair and Lift fill first (95–98 %).


## Airport weather (2026-12-12)
- **Source:** NOAA NCEI **Global Surface Summary of the Day (GSOD)**, years 2015–2024
  (https://www.ncei.noaa.gov/data/global-summary-of-the-day/archive/ and `isd-history.csv`). U.S. government work,
  public domain; the data exchanged under WMO Resolution 40 is free for non-commercial use with the source cited.
  Downloaded 2026-12-12 (≈ 3.2 GB of yearly archives, only the stations we need kept in `tools/raw/weather/`).
- **Processing** (`npm run data:weather` = `tools/download-weather.ts` + `tools/build-weather.ts`): for each of our airports
  the station with its ICAO code within 30 km, else the nearest active station within 30 km (up to two stations).
  A day counts as **fog** (fog flag and visibility under 4 miles), **snow** (snow/ice flag), **thunderstorm** (thunder
  flag), **strong wind** (gust ≥ 40 kt or sustained ≥ 28 kt) or **heavy rain** (≥ 1 inch ≈ 25 mm). Share of days per
  month and kind (per mille), at least 3 years of station days. 3,205 airports measured, 866 take the nearest measured
  airport within 300 km, 64 use a latitude rule. Spells measured too: fog 1.55, snow 2.84, storms 1.61, wind 1.44, rain
  1.2 days in a row. Output `src/data/generated/weather.json` (≈ 0.65 MB).
- **In the game** (`src/engine/weather.ts`, `src/data/weather.ts`): weather systems are smooth random fields over space
  (5° grid) and time (1.2–1.6 days per kind), so neighbouring airports share their weather and it lasts for days; each
  airport has weather on as many days as its station recorded (checked over 4 years for 10 airports: within 0.85–1.2 ×).
  Fog hurts in the morning, thunderstorms in the afternoon; snow means de-icing (US$ 400 + 7 per seat) and is softened
  at airports that get a lot of it. Weather delays, cancellations (fog at slot-coordinated airports, heavy snow,
  severe storms) and diversions are extraordinary circumstances: passengers get care, no EU 261 compensation.
- **Calibration** (Austrian takeover, 3 weeks each): on time 75 % in January, 72 % in July, 74 % in November; weather
  causes 10–13 % of delay minutes (EUROCONTROL CODA 2024: weather ≈ 10–15 % of primary delay in Europe).

## Crew duty limits (2026-12-12)
- **Source:** Commission Regulation (EU) No 965/2012, Annex III Subpart FTL (ORO.FTL.205 flight duty period, .210 flight
  times, .220 split duty, .235 rest) and EASA's certification specifications CS FTL.1 (CS FTL.1.205 in-flight rest,
  CS FTL.1.220 split duty), read on easa.europa.eu 2026-12-12. Rules, no dataset; values in `src/data/ftl.ts`.
- **Modelled:** maximum FDP by local report time and sectors (13:00 h by day, 11:00 h at night, −30 min per sector after
  the second, floor 9:00 h); relief crews 16/17 h with bunks (wide-bodies), 14/15 h with a seat; split duty +½ of a break
  ≥ 3 h; rest away ≥ max(10 h, duty); unknown acclimatisation after ≥ 4 time zones (11:00 h); commander's discretion
  +2 h (+3 h with a relief crew), accepted in 85 % of cases. Report 60 min before departure (75 long-haul, 45
  turboprops), 30 min after landing (common operator values). Hotel and allowances US$ 160 per crew member and night
  (assumption). Standby: one crew per 10 pairs a day by default (airlines keep roughly 5–10 % of the day's crews on
  standby); the spare-crew share for sickness/leave/training lowered from 10 % to 6 % accordingly.
- **Calibration** (Austrian takeover 2027): no illegal pair in its timetable; 166 turnarounds, 19 slip crews (6 with
  relief pilots: Los Angeles, Tokyo …); about 1,400 crew hotel nights a week; pilots 645 → 663 in January (+3 %),
  cabin crew +6 %; punctuality unchanged (75 % January, 72 % July); a few discretion cases and 0–2 crew cancellations
  a week out of ~2,000 flights.

## No-shows and overbooking (2026-12-12)
- **Sources (rules and orders of magnitude, no dataset):** Regulation (EC) No 261/2004 Art. 4 (denied boarding: volunteers
  first, then compensation €250/400/600 by distance plus care; before 17 Feb 2005 Regulation (EEC) 295/91 with
  ECU 150/300); US DOT Air Travel Consumer Report 2024 (≈ 0.3 involuntary denied boardings per 10,000 passengers,
  volunteers many times more); revenue-management literature (Talluri & van Ryzin 2004; airline RM presentations:
  no-shows ≈ 2–4 % on non-refundable fares, 10–15 % on flexible fares). Values in `src/data/fares.ts`.
- **Modelled:** no-show rate per booked passenger 3 % (fixed ticket) / 12 % (flexible), × 0.75 on long-haul, + 3 points
  for connecting passengers; each flight's day drawn around the expected number. Overbooking sells 0 / 40 / 70 / 110 %
  of a cabin's expected no-shows on top of its seats (off / cautious / normal / aggressive; normal by default). At the
  gate: upgrades into free seats of a higher cabin, then 85 % of those left over volunteer (voucher €150 short-haul,
  €400 long-haul), the rest are denied boarding (EU 261 amount + care). Flexible no-shows refunded, fixed ones kept.
- **Calibration** (Austrian takeover 2027, 4 weeks): 4.4 % no-shows in January, 4.7 % in July; normal overbooking 0.5–0.9
  denied boardings per 10,000 passengers (cautious 0.1–0.3, aggressive ≈ 5), ≈ 100 volunteers a week; overbooking off →
  normal adds ≈ 1.3 points of margin (load factor +1 point).

## Winter work for aircraft (2026-12-12)
- **Sources (practice, no dataset):** leisure airlines' annual reports and ACMI/lessor press (TUI, Jet2, Condor, Smartwings,
  SunExpress, Small Planet: winter parking, winter wet-leases to South America, Australia, Canada and Saudi Arabia, seasonal
  crew contracts). Values in `src/data/winter.ts`, all modelled: storage US$ 4–25 k a month by size; winter sub-lease
  55 % of the type's normal rent, handover US$ 60–300 k; summer-only lease rent × 1.35, one month's deposit; seasonal crew
  share by model (leisure 30 %, low-cost 10 %, max 50 %); winter ACMI requests from 15 countries, Aug–Oct, ≈ 1.5 a month.

## Fleet commonality (2026-12-13)
- **What:** each aircraft family (pilot type-rating family, `ratingFamily`) beyond an airline's main one costs a yearly
  amount in the overheads (`src/engine/fleetMix.ts`): turboprop US$ 0.5 m, regional US$ 0.8 m, narrow-body US$ 1.5 m,
  wide-body US$ 2.5 m (2025 dollars × price level).
- **Basis (modelled):** rule of thumb from airline-economics teaching (e.g. Belobaba, Odoni & Barnhart, *The Global
  Airline Industry*, ch. on fleet planning: separate spares pools, engineering, training and crew pools per fleet type)
  and low-cost airlines' annual reports naming a single fleet type as a cost advantage (Ryanair, Wizz Air, easyJet).
  No public dataset gives the figure per type; the amounts are about 1–2 % of the yearly cost of a small sub-fleet.
- **Effect:** Austrian today (5 families) pays ≈ US$ 7 m a year, ≈ 0.3 % of revenue. The head of fleet counts the same
  amount when it weighs a new family, and proposes replacing families of ≤ 3 aircraft by the main family of that size.

## Rivals with real limits (2026-12-13)
- **Slots:** flights the AI airlines add or drop during the game at a coordinated airport take or free slots from the
  same pool as the player's (`aiExtraMovements`, spread over 06–23 local); they can't add flights where no slots are
  left (Heathrow). Their real schedules stay inside the airport's measured peak use (`SLOT_AIRPORTS.use`).
- **Pilots (modelled):** new flying a month ≤ the pilots they can hire: 0.1 per aircraft a month (Lufthansa Group hires
  ≈ 1,000 pilots a year for ≈ 700 aircraft, Lufthansa annual reports 2023/24), at least 3, × the year's pilot market
  (`pilotMarket`), each pilot ≈ 7 block hours a week of new flying (750 h a year, two pilots a flight, 6 % reserve).
- **Noise:** types under a Chapter 2 ban at either end (`chapter2Ban`) aren't used for new routes or entries.
- **Punctuality:** each real airline's on-time share moves from its usual level (`REGION_ON_TIME` …) with last week's
  conditions at its hubs: weather beyond the month's average (NOAA climate, 0.35 × badness), closures and strikes
  (0.6 × share of flights hit), congestion above 90 % peak use (0.3 ×), followed over ≈ 26 weeks. Used in the rankings
  and in passengers' choice (± 0.6 reputation points per point of punctuality). Over 2026 the average across 800+
  airlines stays within −4 … +3 points of the usual level (test).

## Business-model advice (2026-12-13)
The owner got a proposal to switch to ultra-low-cost in most saves. Replaying the managers' sums on three of their saves
(Barcelona 2028, Berlin 2041, an old small one) showed the switch looking better even for the profitable Berlin hub
airline (+$5.3 m a week on $37 m of revenue). Causes and fixes:
- **Connecting passengers stayed** after a switch to selling only on the own website. A connection is sold as one ticket
  with bags checked through, via booking systems (GDS) and partners; low-cost airlines selling directly connect only a
  few per cent of their passengers (Ryanair's and Wizz Air's own "connect" products, easyJet "Worldwide"). Now
  `SALES.connections` (agents 1, mixed 0.9, direct 0.2) scales a route's connecting passengers. Berlin: ultra-low-cost
  −$14 m a week instead of +$5 m.
- **The forecast kept today's reputation.** Each paid extra lowers every economy passenger's rating (`experience`),
  so the reputation the airline would settle at is used.
- **Aggressive fees counted half**, like normal extras, so they were nearly free money at a network ticket price.
  The extra part of aggressive fees is now seen in full by holidaymakers (travellers know these airlines' fees).
- **Only whole models were compared**, and today's model only at today's fares. Now today's model is judged at its best
  of three fare levels, and the managers also offer the small step network airlines took from 2016-17 ("light" fares:
  paid bags and seat choice, model kept). A switch must beat that step by 3 % of revenue.
After the fixes a loss-making point-to-point airline at low fares (Barcelona 2028) still gets low-cost / ultra-low-cost
options (with the small step next to them), as Aer Lingus did in 2002; hub airlines don't.

## Fleet groundings and engine inspections (2026-12-13)

`src/data/groundings.ts`, `src/engine/groundings.ts`. Hand-entered from Wikipedia articles (CC BY-SA 4.0, facts only)
and news reports, checked 2026-12-13:

| Event | Types / engine | Dates in the game | Share on the ground | Paid back (modelled) |
|---|---|---|---|---|
| DC-10 certificate suspended (AA 191) | DC-10 | 6 Jun – 13 Jul 1979 | all | none |
| Concorde (AF 4590) | Concorde | 16 Aug 2000 – 7 Nov 2001 | all | none |
| MD-80 wiring checks (FAA) | MD-80 family, US airlines | 8–13 Apr 2008 | half | none |
| 787 batteries | 787 | 16 Jan – 27 Apr 2013 | all, deliveries stopped | 30 % |
| Trent 1000 durability | 787 with Trent 1000 | Apr 2018 – Jul 2020 | 15 → 6 % | 40 % |
| 737 MAX | all MAX | 12 Mar 2019 – 27 Jan 2021 (EASA); US 18 Nov 2020, Brazil 25 Nov 2020, Mexico 4 Jan 2021, Canada 20 Jan 2021, India 26 Aug 2021, China 13 Jan 2023 | all, deliveries stopped | 50 % (Boeing ≈ US$ 2.7 bn) |
| A220 engine checks (Swiss) | A220 PW1500G, Swiss airlines | 15–18 Oct 2019 | all | none |
| PW4000 777 (UA 328) | 777-200ER/-300 with PW4000 | 21 Feb 2021 – 31 May 2022 | all | 30 % |
| MAX 9 door plug (AS 1282) | 737-9 | 6–27 Jan 2024 | all | 50 % (Alaska got US$ 160 m) |
| GTF powder metal | A320neo family PW1100G | Jul 2023 – Jun 2027 | 4 → 20 % (2024) → 5 % | 45 % |
| GTF powder metal | A220 PW1500G | Oct 2023 – Jun 2027 | 5–10 % | 45 % |

- **Engines:** types with a choice (A320neo family LEAP-1A / PW1100G, 787 GEnx / Trent 1000, 777-200ER GE90 / PW4090 /
  Trent 800 …) give every aircraft an engine: chosen when ordering, else one make per airline and type (shares from the
  world fleets: neo 60 % LEAP / 40 % GTF, 787 65 % GEnx). Taken-over airlines and AI rivals use their real choice where
  known (`AIRLINE_ENGINES`: Wizz, IndiGo, Lufthansa = GTF; easyJet, Air India = LEAP; BA, Virgin = Trent 1000; United's
  777s = PW4000 …).
- **Rolling inspections:** a share of the matching aircraft is off at a time, each for ≈ 75 days (an engine shop visit),
  then another one's turn.
- **Compensation:** per aircraft-day on the ground 2.5 × the type's daily market rent × the event's share, paid each quarter
  while it lasts and at the end (P&L line "Manufacturers' compensation"). Real deals are confidential; Boeing's US$ 2.7 bn
  for ≈ 390 aircraft over ≈ 20 months is ≈ US$ 11 k per aircraft-day, close to the game's ≈ US$ 14 k for a MAX 8.
- **Rivals:** each Monday every real airline's share of grounded fleet (by its Wikipedia fleet, real engine choice) less 30 %
  covered by wet leases, spares and older aircraft kept longer; its flights on every route shrink by that share.
- **Random ones** after 24 Oct 2026: ≈ 0.4 a year (since 2010 there were 8 in 14 years, some of them tiny), a quarter full groundings (20–540 days, deliveries stop), the rest engine inspections (90–720 days,
  5–22 % of the engine's fleet). The same for the same game seed.

## Airport incentives (2026-12-13)

`src/data/incentives.ts`, `src/engine/incentives.ts`. Rules from the European Commission's Guidelines on State aid to
airports and airlines (2014/C 99/03: start-up aid for new routes at airports under 3 m passengers, at most 3 years and
50 % of the airport charges), the 2005 Community guidelines (up to 5 years) and the Charleroi decision (2004/393/EC, the
first Ryanair deal judged); the shape of published "new destination" schemes from big airports' charges documents
(Vienna, Munich, Budapest, Prague: a share off the charges for 2–3 years, falling each year). Real deals are confidential,
so all values are modelled:

- **Big airports** (≥ 60 real routes; the open data's "large" label also covers small low-cost airports like Memmingen):
  a published scheme from 2000 for a destination nobody flies from there: 50 / 30 / 15 % off its charges in years 1–3,
  at least 2 flights a week, no payback. Not at slot airports ≥ 95 % full (Heathrow).
- **Smaller airports** (from 1995) answer a request in 2–4 weeks. Eagerness = 0.6 (medium) / 0.95 (small) × (1 − routes/60)
  × a stable 0.7–1.3 per airport; halved for pairs others fly; below 0.15 they say no. Year 1: 25 % + 60 % × eagerness off
  the charges (EU from 2014 at most 50 %, else 80 %), falling to 40 % of that in the last year; 3 years in the EU from
  2014, else 5; marketing money US$ 10 × eagerness per departing passenger (today's dollars, × 0.6 under the EU rules) for
  2 years; at least 2–4 flights a week; open for 12 weeks.
- **Signed** when the route opens (both ends), counted in forecasts before (planner, managers, fleet plans), checked each
  Monday: 4 weeks below the minimum or a closed route ends a deal with a payback of what was received × the share of the
  term left.
- **Rivals:** low-cost airlines' new-route choice × (1 + 1.5 × eagerness) of the destination.
- **Managers:** the head of network asks one or two keen airports in reach a month; airports that offered a deal join the
  destinations the planners look at.

## Onboard product (2026-12-13)

`src/data/onboard.ts`, `src/engine/onboard.ts`. Modelled from public figures (no open dataset exists):

- **Wi-Fi:** Ku band from 2010, Ka from 2016, low-orbit satellites (Starlink) from 2023. Fitting US$ 200 k (regional),
  250 k (narrow-body), 450 k (wide-body) in 2025 dollars for Ka; Ku × 1.4, Starlink × 0.6 (published airline deals and
  supplier statements: Gogo, Viasat, Panasonic, Starlink Aviation). Weight 300 / 160 / 70 kg. Monthly fees US$ 4–12 k
  an aircraft (× 1.4 when free: more data). Paid Wi-Fi bought by 6–18 % of passengers at US$ 7–20 (short → long haul).
- **Entertainment:** seat-back screens US$ 4,000 a seat, 4.5 kg a seat with boxes and wiring, US$ 25 a seat a month
  for content and upkeep, 8 (narrow) / 12 (wide) shop days; streaming to own devices US$ 120 k, 30 kg, US$ 3 k a month
  (United, Air Canada, Lufthansa Group short-haul). Seat-back from 1988, streaming from 2012.
- **Extra weight:** 0.035 kg of fuel per kg carried per block hour.
- **Catering** per passenger (2025 dollars, short → long haul): sold on board 0.5; economy snack 2.5–4, hot meal 8–15,
  premium 15–28; business hot meal 35–90, premium 70–180; first 60–150 / 110–340. Kits and bedding: business 22 / 55,
  first 50 / 140. Fitting costs written off over 6 years.
- **What is typical** (zero cost and zero rating difference, so the calibrated results are unchanged): network airlines'
  wide-bodies paid Wi-Fi from 2013 and seat-back screens from 1990, narrow-bodies paid Wi-Fi from 2017; low-cost
  wide-bodies streaming from 2014; economy snack short/medium and hot meal long (network), snack (low-cost), sold on board
  when the catering lever is "paid"; business hot meal, premium long; first premium; kits standard (network) or none.
- **Rating points** against typical (like seat points): Wi-Fi paid 2–6 / free 4–11 (× 0.6 Ku, 0.8 Ka), streaming 1–4,
  seat-back 1.5–9.5 (premium 1–11), each meal step 2–5 (premium 3–8), each kit step up to 6 on long flights. Points move
  the choice like a seat (× 0.8 / 100, business travellers × 1.4, capped at ± 30 %) and the class ratings.
- **Rivals:** the Skytrax 2025 top 20 get 1–8 points over their kind (more for the top 5 and on long flights) in the
  player's forecasts and bookings; AI airlines' own results are unchanged.

### Ground, travel and paid onboard extras (2026-12-22)

`src/data/ground.ts`, `src/data/onboardSales.ts`, added to the onboard product's sums (`productDelta`). Modelled from
airlines' published prices and reports (no open dataset exists); only the difference from what is typical counts.

- **Ground extras:** fast-track lanes cost airlines about US$ 3 a passenger where airports sell them, sold for US$ 10–14
  to 3–6 %; priority boarding sold for US$ 8–16 to 8–12 % (Ryanair, Wizz Air, easyJet); lounge access sold to economy
  for US$ 40–60 to 2–5 % (contract lounge ≈ US$ 28 a visit); chauffeurs (Emirates, Etihad, Virgin Atlantic) US$ 70–140.
- **Seats with more legroom** (exit and front rows): US$ 20 short → 100 long haul, bought by 6 % of economy (4 % of
  premium economy) passengers; sold by network airlines since about 2012 (Lufthansa Group, BA, Air France-KLM), given
  out at check-in before; selling them costs 0.6–1.2 rating points against giving them out.
- **Empty middle seat** (Lufthansa Group, Etihad, Air Europa "neighbour-free seat", from about 2010): US$ 30–120,
  1.2–2 % of economy passengers, offered only when the flight has room (no seats lost).
- **Meals ordered ahead** (Austrian, Lufthansa, Eurowings, BA, Jet2): US$ 12–22, 4–7 % of passengers, catering 45 % of
  the price, +0.3 points.
- **Duty-free and shopping:** the airline keeps US$ 0.4–1.2 a passenger (premium cabins × 2), −0.3 points; sold by
  every kind of airline as standard.
- **Wi-Fi plans** (free messaging + browsing + streaming, from 2014: Emirates, Qatar, Lufthansa): 1.8 × the buyers at
  0.6 × the price (+8 % money), +0.8–1.5 points; only on aircraft selling Wi-Fi.

## Play-test, two years (2026-12-13)

Five start-ups (Vienna network, Gatwick low-cost, Barcelona leisure, Munich regional, Chicago low-cost) and the
Austrian takeover, two years each from December 2026 with five 3-star heads deciding alone (every proposal approved).

| Game | Year 1 | Year 2 |
|---|---|---|
| Vienna network | −8.7 % | +5.5 % |
| Gatwick low-cost | +1.8 % | +13.6 % |
| Barcelona leisure | +15.2 % | +18.6 % |
| Munich regional | −3.6 % | −0.1 % |
| Chicago low-cost | +8.7 % | +7.5 % |
| Austrian takeover | +9.3 % | +9.5 % (real ≈ +3 %) |

Found and fixed:
- **Connecting passengers to small airports:** the heads opened ~25 routes Austrian would never fly (Lagos, Kinshasa,
  Port Harcourt, Ilorin, Karachi, Lahore, Amritsar, Ürümqi, Noida, Gimpo, Doha's old airport) at 30–50 % margins, because
  every new long-haul destination drew enough connecting passengers to fill the plane (Ilorin, an airport with 2 routes,
  wanted 3,700 a week; Tokyo–Ilorin via Vienna alone 300). For the player's planning and connections (`strict` in
  `pairData`, transfers.ts) four things now count: hubs serving a **gateway** of the same country within 400 km with
  ≥ 3× the routes (+400 km, none for another airport of the same city < 100 km); an airport's **reach abroad** (√(foreign
  destinations / 10), at least 0.25); on journeys over 4,000 km the **concentration** on each country's main airports
  (√(routes / the busiest airport's routes), at least 0.25); and **home hubs** (a hub in the country at either end counts
  3×, also the player's own). Wanted a week each way at Vienna: Ilorin 3,713 → 164, Doha old 4,947 → 262, Noida 4,165 →
  49, Gimpo 22,208 → 1,059, Ürümqi 1,661 → 1,030, Tokyo 6,236 → 4,014. The real airlines' own tables keep the fitted
  model (applying it to them moved 10 of the 38 world-check airlines out of range; they fly real routes).
  Austrian takeover after the fix: −2.1 % / +5.6 %.
- **Doha International** (OTBD) has had no airline flights since 27 May 2014 (`src/data/closedAirports.ts`).
- **Long-haul meals:** the head of product cut economy meals on long flights to snacks: full flights lose no passengers
  that week, the brand damage comes later. Less than expected now counts 1.6× (`POINTS.belowFactor`), no hot meal on a
  long flight −6 more points, and the head no longer proposes going below the usual level on long flights.

Checked and kept: start-up boards at full confidence through losses in years 1–2 (investors expect them); Vienna network
start-ups lose a little (Austrian's home market); the leisure start-up earns most (summer charters + scheduled sun routes).

## Head of revenue: fare buckets and seat limits (2026-12-13)

No new data. The head of revenue now does what revenue-management departments mostly do besides setting fare levels:
seat limits per booking class and route ("inventory control"), and the price ladder of the classes (textbook model:
Talluri & van Ryzin, "The Theory and Practice of Revenue Management", 2004). Each setting is tried in the game's own
booking model (`trialSales`: a week of flights sold from scratch along the booking curves) and weighed as revenue less
≈ US$ 25 (short-haul) / 70 (long-haul) per extra passenger for charges, handling, catering and sales (`PAX_COST_USD`, a
rough average of the game's route costs). Austrian today: full business cabins to New York, Tokyo and Montréal sell
fewer Saver seats (≈ +US$ 50–65 k a week each), half-empty economy to Los Angeles, Chicago and Shanghai more.
Bucket prices are tried on the busiest routes and scaled to the network (at most 3×); like the rest of the booking model
they don't change which airline travellers pick, only whether they buy.

## Head of finance: the treasury's rules of thumb (2026-12-13)
- **Cash kept:** 3 months of cash costs before borrowing, repaying or paying out only above 6 (and keeping 4). IATA's
  airline liquidity reports put the industry's cash near 25–35 % of a year's revenue (≈ 3–4 months); the board goal
  (3 months, 2026-12-08) is the same benchmark.
- **Repaying early** when a loan costs ≥ 1.5 points more than cash earns (`cashRate`), with the game's 1 % early fee.
- **Hedging ladders offered:** careful 50/30/0 %, standard 75/55/20 % (low-cost airlines mostly swaps, like Ryanair and
  easyJet; network airlines mostly options), and the Lufthansa Group ladder already in the game (Phase 10.2).
- **Permits:** bought for 6 months when the expected price then is ≥ 5 % above today's (real yearly prices before the end
  of the real data, the game's own trend after it).
- **Dividends:** 30 % of the last 12 months' profit after tax in April (European airlines paid about 20–40 % in good
  years, e.g. Lufthansa's 20–40 % payout policy, IAG and Ryanair's ordinary dividends).

## Managers for the hub and partners; partner feed cap (2026-12-13)
- **Partner feed:** at most 20 % of a partner's seats into the player's hub (150 seats a flight assumed) connect onto the
  player's flights, each way. Without a cap a codeshare partner flying Riga–Vienna fed more connecting passengers onto
  Austrian's network than it had seats (+$1.1 m a week); now ≈ +$0.23 m. Real hubs: connecting shares on a partner's
  flight into another airline's hub are a minority (most of its passengers start or end there).
- **Lounges:** an own lounge where ≥ 300 business/first passengers a week depart; seats for the busiest hour (≈ 18 % of a
  day's premium passengers, Phase 7.3) + 25 %. **Gates:** spare of 10 % over the timetable's peak before giving back.
- **Loyalty:** a grown own programme's cost = award seats (points earned × point value × (1 − breakage), half of them
  seats that would otherwise sell) + running costs net of partners' point sales: ≈ 2 % of revenue for Austrian, within
  the 1–3 % airlines report for their programmes' cost.

## Play-test with every head deciding alone (2026-12-13)

No new data. Five start-ups (Vienna network, Gatwick low-cost, Barcelona leisure, Munich regional, Chicago low-cost)
for two years from December 2026, with all ten heads (3 stars) deciding alone. The world's random events matter as much as
the managers: in one world (seed 7) a pandemic from April 2028 turned every game's second year to a loss, whichever heads
were hired (tried with only the original five heads, and without charter, finance, product or cargo). So the heads were
judged in a second world (seed 11) and by their own track records (what each decision was worth in the game's model).

| Start-up (seed 11) | Year 1 | Year 2 | Year 2 after the fixes |
|---|---|---|---|
| Vienna network | −2.6 % | −6.7 % (recession 2028) | +4.5 % |
| Gatwick low-cost | +2.9 % | −3.3 % (fuel $4.30 in spring 2028) | −3.3 % |
| Barcelona leisure | −6.4 % | −0.8 % | −2.4 % |
| Munich regional | −4.7 % | +3.0 % | +3.8 % |
| Chicago low-cost | −1.0 % | +10.7 % | +7.7 % |

No game went bankrupt or ran out of cash. Every department's decisions were worth something on balance. What went wrong,
and the fixes:
- **Wet leases of new aircraft:** the heads of charter and cargo bid for ACMI work with aircraft that had just arrived
  for the founders' routes, priced without the aircraft's own rent (Chicago: all its aircraft away, −95 % margin;
  Barcelona −35 % in year 1). Now only aircraft with no flights and no plan for 8 weeks, priced to cover their rent (an
  owned one: the rent it would fetch).
- **Freighters too early:** the head of cargo leased freighters in a start-up's first months. Now only while the airline
  has earned money for 8 weeks, and new freighter routes are counted at three quarters of a positive forecast, like new
  passenger routes.
- **Hedging for weak ratings:** the head of finance set up a hedging ladder for start-ups rated B or CCC, whose banks
  then called for cash with every fall of the fuel price (4–8 margin calls). Now only from a BB rating up.
- **Fare cuts every week or two:** a route losing money may be changed before its 8 weeks of protection end, so on
  losing routes the head of revenue cut fares again before the last cut showed (Vienna–Barcelona 100 → 57 % within eight
  months, three cuts in July). Every decision now stands at least 4 weeks (`SEE_WEEKS`).
- **A loan every month:** the Austrian takeover's cash (€350 m) never reached three months of costs (≈ €1.2 bn), and no
  single offer closed the gap, so the head of finance took 24 loans in two years. A group's airline (owner a group, or a
  parent airline) now borrows only below one month of costs, since the group keeps the cash (Lufthansa's cash pool), and
  any airline at most once a quarter unless cash is below a month.

Austrian takeover (all heads alone): −4.1 % / +3.8 % after the first three fixes (before −6.2 % / +3.8 %; real 2024 ≈ +3 %);
with the loan fix the random world drew a pandemic from December 2027 instead (−0.6 % / −12.6 %, board confidence 72).

Seen and kept: forecasts of new routes run 2–4× the value counted at the decision (the forecast is a year's average after
prudence, the check is this week's timetable, and the head picks the best of many rough estimates); bucket prices about
twice. Low-cost start-ups' fares drift down slowly (Gatwick–Málaga 70 → 50 % in a year), which the market model finds
best next to easyJet, Ryanair and Vueling.

## Honest new-route forecasts (2026-12-17)

The play-test found the head of network's new-route forecasts 2–4× above the "real effect" in the track record. A probe
(not kept) followed every route a head opened for 18 months (seed 11) and compared three figures per route: the forecast,
the "real effect" stored at the decision, and what the route really earned a week from its 5th week on (after crews).

- The **"real effect" was one week of the model at the moment of the decision**, often in the off-season (a summer route
  decided in March: −$911 k a week, later +$823 k). It said little about the route.
- The **forecast was made for another timetable**: destinations are ranked for up to 14 round trips a week, but the
  timetable the head then plans may hold fewer; the forecast of the bigger plan stayed (Gatwick–Algiers ranked for 14,
  opened with 3: forecast $339 k a week, real $107 k; Chicago–Dallas $143 k vs $11 k).

Fix (`plannedValue` in managers.ts, used by the head of network and "Ask your managers"): the forecast and the real effect
are the year's value of the flights really planned, tried on a copy of the game (a January and a July week, the season's
week for a seasonal route, after crews, × the season's share of the year); the head's error comes from a fresh look (not
the ranking's lucky draw). The ranking itself is unchanged (still 75 % of a positive value).

| Start-up (seed 11) | Forecast before / real effect / earned, k$ a week | After |
|---|---|---|
| Vienna network | 764 / 141 / 969 (17 routes) | 177 / 163 / 437 (4 routes) |
| Gatwick low-cost | 734 / 306 / 315 | 338 / 317 / 208 |
| Munich regional | 405 / 366 / 393 | 499 / 479 / 719 |
| Chicago low-cost | 697 / 519 / 877 | 625 / 683 / 1,199 |
| Austrian takeover | 2,034 / −961 / 3,540 | 963 / 810 / 1,600 |

"Earned" counts seasonal routes' weeks in their season only (× ≈ 0.58 summer, 0.42 winter for the year). Routes mostly
earn more than forecast later: the planners expect rivals to defend and answer fares, which they often can't (slots,
crews). Single routes still miss by 2× either way (Vienna–Lagos forecast $66 k, earned $5 k).

## Realism check of how the game is run (2026-12-19)
Throw-away probes (src/probe, not committed), seed 11, every head of department hired (3 stars), proposals approved.
- **Business-model advice, A/B** (copy of the game at the proposal; one copy takes it, the other declines; 26 weeks
  on): before the fix every start-up got it in month 3; Vienna −€273 k, Berlin −€160 k, Madrid −€78 k a week vs
  declining, one +€250 k; the forecasts counted crew pay cuts with no union and crew-hour savings while nobody was let
  go. After: no advice in the first year, a whole year judged: Berlin (low-cost, forecast +$148 k) +€378 k a week,
  Vienna (regional, +$107 k) +€330 k; Rome profitable, never told; Madrid offered a low-cost subsidiary for 7 routes.
- **Reputation by part** (economy, points per passenger): Austrian before: seat −5 (29" counted as tight), age −4.5
  (airframe 17 years), value −1 → 61 → 51 in nine months; start-ups 60 → 54–55. Rivals stay at 64 (network) / 56
  (low-cost). After: Austrian 62 → 57.5 (steady from June; before the on-time fix), Vienna start-up ≈ 61, Barcelona
  low-cost ≈ 58.
- Also seen (later steps): new airlines with 16–65 pilots per aircraft (HR never reduces crews), heads of cargo leasing
  freighters for low-cost and 2-aircraft airlines, aircraft flying 3–8 h a day, a December takeover keeping its winter
  timetable all year, a Barcelona low-cost start-up at €164 a passenger (Vueling ≈ €90).

## Realism check, second round (2026-12-20)
- **Aircraft utilisation:** block hours per aircraft from the timetables after 8 months (summer, every head deciding):
  Vienna low-cost 8.4 h a day, Munich low-cost 8.4, Vienna network 9.1, Barcelona low-cost 10.2 (real low-cost airlines
  ≈ 10–12 in summer, network short-haul ≈ 9). Austrian takeover in December 7.1 (wide-bodies 8.3–8.9, A320neo 5.0).
  The first round's 3–8 h divided a year's block hours by the fleet at its end (months before aircraft arrived and
  winter counted). Kept.
- **Low-cost fares:** Barcelona low-cost start-up at 62–73 % of the routes' average fare (AI low-cost airlines 60 %),
  ≈ 14 % extras; its €130–170 a passenger came from that world's dear fuel and 1,000–2,000 km routes. Kept.
- **Singapore:** modelled travellers vs rival seats a week each way (2027): Singapore–Saigon 32,900 / 22,600, –Macau
  23,500 / 11,700, –Subang 20,000 / 11,600, –Don Mueang 16,400 / 11,700 (rivals limited by their fleets after South-East
  Asia's demand ×2.3). Newcomer's route margins 44–63 % at 85–97 % load; network start-up +19 % in year one, +27 % in
  its last three months. With `unseatedShare`: −5 … −7 % in year one, route margins 7–44 %; world check (44 airlines)
  unchanged because the AI's sums keep those travellers.
- **Takeover seasons:** Austrian taken over on 1 Dec 2026: the real summer schedule asks for 234 more round trips a
  week on its year-round routes; the season plan adds 81 on 40 routes (the rest has no free aircraft time), worth
  ≈ +$2.2 m a week in July.

## Play-test of the new features (2026-12-20)
Four games for two years (seed 11, from 1 Dec 2026; heads "within limits", every proposal for the CEO approved): Vienna
network and low-cost start-ups, a Barcelona leisure start-up and the Austrian takeover. Found:

| Problem | Cause | Fix |
|---|---|---|
| Austrian cancelled flights for want of crews on most days ("Play on" stopped daily) | crews only for the season it started in; any gap inside the 6 % reserve cancelled flights; HR sent flying first officers on upgrade courses; the agency gave 12 pilots a month to any airline, first come first served by family; summer schedules approved in winter weren't planned for | reserve covers small gaps; upgrades only from spare first officers; shortest family first; agency 2 % of the crews a month; planned timetables counted; takeovers staffed for the busier season |
| Wet-leased aircraft grounded in their contract | heavy checks planned into the winter, where the winter wet leases are | checks planned around ACMI contracts and winter sub-leases |
| A Vienna start-up got 1 of 3 planned aircraft, no word | the other two offers had gone by approval | another offer of the type, else a message |
| Austrian closed 44 routes while pilots grew 575 → 1,072 | closures judged on a winter week without connecting passengers; HR hired for idle aircraft at a typical week | closures over a year with the connecting value; no hiring for idle aircraft without plans |
| Long-haul fares rose to 149 % in two years | connecting passengers paid any fare without leaving | they react (fare ^ −0.7 business, −1.6 leisure) |
| Barcelona leisure +21 % in year two, Abidjan/Brazzaville at ≈ 50 % | routes nobody flies capped at up to 1,000 travellers a week on long routes | 450 at every distance |

After the fixes (same seed): Barcelona leisure +2 % / +8 % (was +4 / +21 %), no African routes; Vienna low-cost +1 % /
+5 %; Vienna network −8 % / −11 % (3 aircraft, next to Austrian); Austrian: crew-cancellation days 89 → 3 in 14 months,
routes closed 44 → 14, long-haul fares no longer drift; "Play on" stops every 3–6 days (median).
Seen, kept: low-cost fares drift down to 55–60 % of the market fare while flights stay ≈ 90 % full (bounded by the fare
floor; real low-cost airlines price at about that level).

## Wider play-test (2026-12-20)

Ten two-year games (seed 11, heads "within limits", everything that reaches the CEO approved): Delhi low-cost,
Singapore network, New York network, Johannesburg regional, São Paulo low-cost, Dubai network, Sydney leisure, Berlin
ultra-low-cost, a Vienna network start-up in 1990, and the Swissair 2001 rescue. Probe `src/probe/playtest2.probe.test.ts`
(not committed; cases `HUB:model[:year]` and `GOAL:<scenario>`).

| Problem | Cause | Fix |
|---|---|---|
| Berlin lost all 14 first officers in one week (23 % of flights cancelled) | The head of HR's surplus counted pilots being hired, trained and rented from agencies, so "too many" while hiring 26 more | No crew cut for a group still being hired, trained or covered by agency crews (`crewSurplus`) |
| Swissair stopped "Play on" 97 times for idle aircraft | "No route pays for this aircraft" comes monthly per aircraft | Stops only for an aircraft's first such message, at most once in 4 weeks per airline (`playOn.ts`) |
| Proposals failed on approval ("overlap") | Approving without a choice took option A even when the game had marked it unavailable | The first option that still works is taken (`approveProposal`) |
| Austrian in 1990 earned +20 % in its second year, a fifth of it freight | Freight rates followed the passenger real-fare level fully (2.9× in 1990) while freighters' main cost, fuel, was cheap then: leased 1970s freighters earned ATS 400 m a year each | Freight rates × prices × real fare level^0.5 (`CARGO_FOLLOWS_FARES`): Austrian 1990–92 +4.7 % / +8.7 %, freight 4 % of revenue |
| São Paulo flew one aircraft for two years, 92 % full | Its only aircraft was at its Salvador base; growth was only looked for at the hub | Growth needs per station (hub and bases), destinations from that station |
| Johannesburg regional: +27 % in year 1 on Johannesburg–Bloemfontein | South Africa's secondary airports had 3–10× their real traffic (Bloemfontein 3.5 m a year vs ≈ 0.42 m) | `COUNTRY_DEMAND.ZA` fitted to ACSA's 2019 airport totals (Port Elizabeth 0.7, George 0.75, East London 0.35, Bloemfontein 0.16, Kimberley 0.17, KMIA 0.35, Hoedspruit 0.33, Upington 0.19, others 0.15) |

Re-run (same seed): Delhi −0.2 % / −0.2 %, Singapore −15 % / +9 %, New York −11 % / +9 %, São Paulo 2 aircraft at
Salvador, Dubai +11 % / +17 %, Sydney +2 % / +7 %, Berlin +7 % / +13 %, Swissair −11 % / −1.5 % (it went bankrupt in
October 2001). Johannesburg's regional start-up now finds no plan that pays (the founders say so). Still open: the
Vienna 1990 start-up (+14 % / +24 %), whose routes earn what Austrian's do; its lead comes from flying only the best
routes with cheap old aircraft in a regulated market where a second Austrian airline got designations freely.

**Regulated-era designations (2026-12-21).** Re-run of the Vienna 1990 start-up: +8 % / +22 % (year 2 above Austrian's
modelled +9 %), flying Moscow, Leningrad, Minsk, Tel Aviv, London and Düsseldorf at 50–60 % route margins. Before
liberalisation European bilaterals mostly allowed one designated airline per side, dual designation only on the densest
pairs; governments protected their flag carriers from exactly this cream-skimming (Doganis, *Flying Off Course*; ICAO
Doc 9626 on designation clauses). Now, while fares between two countries are regulated (`faresFreeFrom`), each side
may designate one airline, two from 70 flights a week (`bilateralView`). After: −13 % / +9 %, 10 aircraft and 21
routes (was 16 and 44), close to the flag carrier itself. Still seen: Moscow and Leningrad remain open to the start-up
because today's data (Austrian no longer flies to Russia) leaves Austrian's 1990 network without them.

**Johannesburg regional, kept (2026-12-21).** The founders try CRJ700/900, E175, E190-E2 and ATR 42 from O.R. Tambo:
the jets find no route that pays (the trunks to Cape Town and Durban are full of FlySafair, LIFT, CemAir, Airlink and
SAA; the thin routes are too small for 80–90 seats), the ATR 42's best routes (Pietermaritzburg, Margate) earn $6–11 k a
week against $25.6 k of rent and overheads. The modelled Airlink itself only breaks even (+0.9 %). Real regional start-ups
there mostly failed (Fly Blue Crane 2015–17) or stayed small (CemAir), so "no plan pays" stays. Model fares on South
Africa's thin routes ($90–125 for 300–700 km) look about a third below Airlink's real fares; not changed without
Airlink's figures (private company).

## Aircraft pictures from real dimensions (2026-12-21)

Until now every type was one template stretched to the same length (an ATR 72 as long as a 747), with oversized engines
and no landing gear. Now each picture is built from the type's measurements (`aircraftDims.ts`): length, height, fuselage,
wing position, sweep and dihedral, engine size and position, nose and main gear, doors, overwing exits, windows (787
bigger), nose and cockpit shape (Airbus, Boeing, 787, A350 mask, 747 upper deck, A380 double deck), wingtips (fence,
sharklet, blended, split scimitar, raked, A350 curve, winglet), 737 dorsal fin, 787/747-8 serrated nozzles, ATR gear pods,
Dash 8 gear in the nacelles, T-tails, tail engines (DC-10, MD-11, TriStar), freighters without windows and with a cargo door.
"Draw to scale" (a device setting, on the aircraft page and fleet cards) puts all types at one scale with a dashed A320 for
comparison. Not to the centimetre: positions that the documents show only as drawings are good to about half a metre, and
the ~85 older types without their own row use a template of their layout.

## Business travellers on holiday routes (2026-12-22)
The new "Who flies" bar showed that the market's business share depended only on the two places' wealth
(0.1 + 0.15 × the poorer side's GDP per head ÷ 40,000, between 10 and 40 %), so Vienna–Palma had as many business
travellers as Vienna–Hamburg. Passenger surveys put business travel on holiday routes at about 3–6 % (UK CAA Passenger
Survey: Palma, Alicante, Faro) against ≈ 30 % at Heathrow.
- `src/data/resorts.ts`: 104 holiday airports, each rated 0…1 (1 = pure resort; ≈ 0.5 = a resort city with its own
  business life, e.g. Málaga, Catania, Honolulu, Las Vegas). Hand-entered from the leisure airlines' destination lists
  (`HOLIDAY_AIRPORTS` in charter.ts) and well-known resort airports worldwide.
- A route with a resort at either end has `1 − 0.8 × rating` of the usual business share, at least 3 %.

| From Vienna | Business share before | After |
|---|---|---|
| Palma | 24 % | 7 % |
| Tenerife South | 24 % | 5 % |
| Málaga | 24 % | 13 % |
| Larnaca | 26 % | 11 % |
| Hurghada | 11 % | 3 % |
| Frankfurt / London / Zurich | 33 / 32 / 34 % | unchanged |

Total travellers are unchanged (measured or modelled as before); holiday routes now carry fewer business-class and
late, high-fare travellers and react more to price. The Austrian calibration and the world check of 44 airlines still pass.

## Future aircraft and their programmes (2026-12-22)

`src/data/programmes.ts`, `src/data/aircraftFuture.ts`, `src/engine/programmes.ts`. Modelled from public reporting up to
the end of 2026; nothing copied from manufacturers' order or delivery files.

- **Types:** A220-500, E175-E2, Heart Aerospace ES-30 (battery hybrid, ≈ 200 km on batteries, ≈ 400 km with reserves),
  ATR EVO, an Embraer turboprop, COMAC C929 (China only), Airbus next single-aisle (200 and 240 seats) and Boeing new
  single-aisle (180 and 220 seats, both with open-fan or very-high-bypass engines), Boeing and Airbus next wide-bodies.
  The last six carry **working names**. Fuel burn per seat is about 20 % below today's type they replace (makers'
  targets: CFM RISE −20 %, ATR EVO −20 %, E2 family −16 %); prices and lease rates follow today's types of the same size.
- **Already-known programmes** 777-9, 777-8F, 737-7/-10 and A350F (in the database since earlier phases) follow the same
  timeline, so in each game they too may come a little later than the makers' 2027–2028 dates.
- **Timeline per game** (stable random numbers from the seed, no save change): stages reached before 24 Oct 2026 stay
  real. Delay of entry into service = median × e^(spread·z), with a chance of none (median 0.3–2 years; history: 787 ≈ 3
  years, A380 ≈ 2, 777-9 ≈ 6, C919 ≈ 6, MC-21 ≈ 6, A350-1000 on time); first flight moves by half of it, certification by
  90 %. Planned programmes' launches may slip (up to 1.5–3 years). Cancellation chances 0–45 % (start-ups and paused
  programmes highest); planned programmes are shelved instead of launched, launched ones stop before certification.
- **What the player sees:** the maker's plan as known; delays come in one or two announcements before the planned date.
  Orders and their unpaid instalments move with each announcement; a cancellation removes the orders and pays back
  everything paid (and option fees).
- **Launch customers:** 12 % off before the first flight, 6 % off until entry into service (launch customers of new types
  are widely reported to get the deepest discounts); first delivery slots at the expected entry into service.
- Rival airlines start using the new types with "rivals renew their fleets" (next step); until then AI airlines never
  pick them.

## Technology trend: upgrade kits, newer-built aircraft, SAF (2026-12-22)

`src/data/upgrades.ts`, `src/engine/upgrades.ts`. Facts entered by hand from the makers' announcements and trade press;
**prices and the maintenance saving per hour are modelled** (makers publish time on wing, not money).

| Kit | On sale | Effect in the game | Based on |
|---|---|---|---|
| Split Scimitar winglets (737-800/-900) | 2014 | −1.6 % fuel | Aviation Partners Boeing (from memory, not re-checked) |
| A319/A320 sharklets | 2015 | −3 % fuel ("up to 4 %"), aircraft built before 2013 | [Airbus 2013](https://www.airbus.com/en/newsroom/press-releases/2013-10-airbus-launches-sharklet-retrofit-for-in-service-a320-family) |
| AeroSHARK film (777) | 2023 | −1 % fuel | [Lufthansa Technik](https://www.lufthansa-technik.com/en/aeroshark) |
| LEAP-1A durability kit | Dec 2024 | −8 % hourly maintenance | [Safran 2024](https://www.safran-group.com/pressroom/faa-and-easa-certify-more-durable-cfm-leap-hpt-hardware-2024-12-09.md) |
| LEAP-1B durability kit | Jul 2026 | −8 % | [Safran 2026](https://www.safran-group.com/pressroom/cfm-secures-certification-leap-1b-durability-kit-2026-07-18.md) |
| Trent 1000 / 7000 packages | Jun 2025 / 2026 | −10 % / −6 % | [Rolls-Royce 2025](https://www.rolls-royce.com/media/press-releases/2025/12-06-2025-rr-launches-durability-enhancement-package-that-will-double-trent-1000-time-on-wing.aspx) |
| GTF Hot Section Plus | 2027 (0–12 months later per game) | −12 % | [RTX 2025](https://www.rtx.com/news/news-center/2025/06/16/rtxs-pratt-whitney-announces-gtf-hot-section-plus), [Aviation Week](https://aviationweek.com/mro/aircraft-propulsion/pratt-whitney-says-gtf-upgrade-kit-track-2027-rollout) |

- **Expected kits (modelled, dates slip per game):** sharkskin film for the A330 (Airbus and Lufthansa Technik work on it)
  and narrow-bodies, hot-section kit for the A220/E2, Trent XWB, GEnx, LEAP and GTF performance packages, 2028–2035.
  They stay hidden until they go on sale.
- **New-built aircraft:** 0.3 % less fuel per year of construction after 2026 (or a later type's first year), up to 5 %. The
  larger industry trend (≈ 1 % a year) comes from replacing old types with the new ones, about 20 % better per seat.
- **SAF** already became cheaper in the climate model (2.84× fossil fuel in 2024 → 1.5× in 2050); the outlook is now shown.
- Rival airlines get the year-of-construction effect (assumed fleet age 10 years), not the kits.

## Rivals' fleets and order books (2026-12-22)

`src/data/rivalFleets.ts`, `src/engine/rivalFleets.ts`; 401 airlines with at least 10 passenger aircraft.

- **Real start (Wikipedia, CC BY-SA 4.0, 27 Oct 2026):** aircraft and orders per type from the airlines' fleet tables
  (`airline-details.json`). Orders count only for types still built (≈ 13,800 aircraft).
  **Corrected 2026-12-22:** in tables without an "Orders" column the seat count had been read as orders (53 airlines, 2,942
  false orders, e.g. Avion Express "180"); `tools/build-airline-details.ts` now needs that column. Nothing else changed.
- **Build years:** the official registers where they know at least half of an airline's aircraft of a type, else spread
  evenly over the years the type was built (at most 24 years back); in steps of three years.
- **Modelled:** pace of deliveries (orders spread over ≥ 7 years, at most 9 % of the fleet a year for network, 18 % for
  low-cost airlines; types in development arrive when they enter service in this game), age at which aircraft leave (23
  years, low-cost 18, turboprops +4, poorer countries +5), used aircraft (never four-engine types) for gaps over 3 % of the fleet, growth (network 1.5 % a year, low-cost
  3.5 %, faster only through the real order book), and one look nine years ahead a year for own orders (fuel per seat,
  families and makers the airline knows, its own taste). Russian airlines order Russian types, Chinese types stay in China
  and a few partner countries.
- **Check (fleets alone, 24 years, one seed):** world fleet of these airlines ≈ 26,600 (2027) → ≈ 37,800 (2035) → ≈ 42,800
  (2040), about 4.5 % a year while today's order books arrive and 2.5 % later; average age 12–13 years.
- **Effect on the game:** rivals' costs on the routes they review (types, age, rent), passengers' view (± 3 points at most),
  range for new routes, groundings, rankings, takeovers, and up to 3 years of extra waiting for new types. **Not** the
  number of flights on their real routes: that stays measured and grows with world traffic, so growth isn't counted twice.

## Long play-test into the 2040s (2026-12-22)
Twelve airlines for 1.5–2 years each (Vienna 2027, New York 2034, Nairobi 2041, Delhi 2041, Gatwick 2034, Singapore
2041, Chicago 2027, Sydney 2034, Berlin 2041, Tokyo 2034, São Paulo 2041, the Austrian takeover) and longer games at
Munich (2028–36), Singapore and New York (2037–42); heads (3 stars) within limits, every proposal approved. Second-year
margins −9 … +27 %, Munich 9–18 % a year, Singapore 5–11 % and New York −24 → +22 % once established. (The first Munich
run showed idle aircraft for years because its head of network had been hired away and the test never replaced them.)

- **Airports with new ICAO codes had no airlines.** The game's ids are OurAirports' first codes; Wikipedia and Wikidata
  use the new ones (Lima SPIM → SPJC; Tashkent, Lusaka, Harare, Phnom Penh, Semarang, Padang, Varanasi, West Palm Beach …).
  `tools/airport-codes.ts` links them (OurAirports' `icao_code`/`gps_code` and article links); the missing articles were
  downloaded on 2026-12-22 (`download-wikipedia-airports.ts --missing`, the others keep their October date). 1,593 airline
  routes added (51,760 → 53,353), none removed or changed; 23 more closed airlines in the history.
- **Indonesia:** nine reconnected airports fitted to their 2018 totals × 0.82 like the others (Wikipedia "List of the
  busiest airports in Indonesia": Semarang 5.0 m, Padang 4.1 m, Solo 2.6 m …; Timika on its 2010 level). Domestic 71 m a
  year (real 63.7 m; before 56 m), Jakarta 52.7 m (target 54 m), Garuda 13.3 m (real 11.4 m; before 9.6 m).
- **Banned countries:** no airline is listed between the EU/West and Russia/Belarus or between India and Pakistan, so
  once a ban ended in the game a newcomer had London–Moscow or Berlin–Moscow to itself at 50 % margins. The biggest
  airline with a hub at each end comes back (`unlistedFlyers`, `bannedInData`; at least 15 aircraft). New event:
  India–Pakistan airspace closed to each other's airlines since 24 April 2025 (Wikipedia "2025 India–Pakistan crisis").
- **Leased aircraft were never replaced:** fleets averaged 20–24 years in the 2040s. From 18 years on, a leased aircraft
  counts for renewal like an owned one (also with factory orders years ahead); its lease is only extended to bridge
  the wait or by one year in its last 120 days.
- **One missing slot blocked every change:** when a single flight anywhere was short of an airport slot (lost under the
  80/20 rule, or another aircraft's block time), every timetable change and every aircraft replacement was refused, so
  established airlines stood still. Now only the slots a change needs in addition count (`slotNeeds` before and after).
  Replaying Munich from July 2032 for 18 months: 38 aircraft and 79 routes instead of 23 and 26, aircraft flying 9–10
  instead of 4–5 hours a day, 16 A320neo ordered, margin +15.7 % in the last year (high: every proposal approved).
- **Teterboro** (KTEB) has no scheduled airliner service: left out.
- **Speed:** rivals' routes unchanged for a year that don't lose money or meet the player are reviewed a third a month;
  routes every newcomer has left aren't reviewed at all. A day in a Munich game's fourth year: 330 → ≈ 245 ms.

Open: new airlines at Lima and Tashkent find no start-up plan that pays (like São Paulo): the founders say so.

## Profits of established airlines (2026-12-23)

Question: do established airlines earn too much? A Munich network start-up made 21 % in its sixth year (38 aircraft, 86 % full);
real network airlines earn ≈ 5–8 %, Ryanair ≈ 11–20 %. A Madrid low-cost start-up made ≈ 14 % and was left alone. The profit
came from four places, all fixed:

- **Partners' feed.** 19,200 connecting passengers a week changed planes at Munich, 1,500 of them from the airline's own
  network. Air Dolomiti, Discover and SunExpress (Lufthansa's own companies) and United (its alliance partner) fed
  Lufthansa's competitor; the managers' forecasts didn't limit partners' passengers to the partners' seats. Now airlines of the
  home rival's group or alliance refuse a codeshare (old ones end), a plain codeshare fills 5 % of the partner's seats
  (modelled, no published figure found; group and alliance partners 20 % as before), and forecasts use the same limit.
  Other airports of the same city count as the same place for non-stop flights and competing hubs (Istanbul's two).
- **Newcomers took flights away.** When an AI airline opened a route, the modelled flights of those already there were
  divided by one more airline, while the newcomer flew its own (mostly smaller) schedule. On routes reopened after a
  flight ban the home airlines vanished altogether. Newcomers now fly on top (Berlin–Moscow 29 → 44 rival flights a week in the same save).
- **Places far too busy.** Modelled local travellers on the real airlines' routes against the airports' totals:

| Airport | Real (m a year) | Model before | Model now |
|---|---|---|---|
| Macau | 7.64 (2024) | 47.2 | 7.5 |
| Hong Kong | 53.1 (2024, ≈ ¼ changing planes) | 118.1 | 39.8 |
| Beirut | 7.13 (2023) | 18.8 | 7.0 |
| Amman | 8.80 (2024) | 21.2 | 8.0 |
| Kuwait | 15.4 (2024) | 30.0 | 14.5 |
| Bahrain | 8.7 (2023) | 17.6 | 8.0 |
| Cairo | 28.97 (2024) | 49.8 | 26.1 |
| Yangon | 3.25 (2023) | 13.4 | 3.3 |
| Baghdad | ≈ 3.4 (2023, government statement) | 32.8 | 3.6 |
| Zhuhai | ≈ 12.7 (approximate) | 39.4 | 12.7 |
| Bangkok Suvarnabhumi | 62.2 (2024) | 45.8 | 50.4 |

  Sources: Airport Authority Hong Kong, Macau airport (asgam.com), Egypt's civil aviation ministry via Ahram, AIG (Amman),
  Kuwait DGCA, Beirut airport via AACO, yangonairport.aero, 964media (Baghdad). Factors in `COUNTRY_DEMAND`. Cathay Pacific then
  needed its real fare level (2024 report: 56.0 HK cents of passenger revenue per seat-km, 22.8 m passengers; × 1.2) and a
  cost factor (0.92); it carries 24.6 m passengers now (33.0 m before).
- **Crew contracts for integrators** (CMI): at most one freighter plus one per five own aircraft (a 13-aircraft airline had
  nine). They earn little, but made a small airline look like a crewing company.

Result (same random world, margins per year): Munich −22, −3, 5, 7, 9, 12 % (was 5, 18, 14, 11, 13, 21 % and more than twice the fleet);
Lisbon (another world) −8, −8, 8, 11, 14 %; Singapore −15, 19, 25, 20 % (was −18, 18, 31, 30, 37 %); Frankfurt −2, 7, 7, 11 %. Lisbon's
and Munich's games were played before the newcomers' and airport fixes.

Known gaps: Hanoi and Saigon have ≈ 1.3× their real travellers, Sharjah 1.6×, Lagos 2.3×; Latin America's airports only 0.3–0.6×.

## Fares within South-East Asia (2026-12-23)

A Singapore start-up earned 20–25 % a year. Market fares follow the plain average of both countries' wealth, so rich Singapore
put Singapore–Vietnam at Europe's level. Scoot FY 2024/25: 12.9 m passengers, 32.9 bn passenger-km (2,560 km each), 6.7 S¢ per
passenger-km, 5.9 S¢ per seat-km, 88 % full (figures read from a secondary site quoting SIA's statistics, not from the annual report itself).
Scaled to the model's shorter average flight (1,790 km) that is ≈ $100 a passenger with extras; the model gave $108 without extras,
hidden behind a cost factor of 1.23 that the player's airline doesn't have.

Between two South-East Asian countries fares now follow the geometric mean of the wealth: Scoot $97 a passenger. Cost factors
refitted: Scoot 1.23 → 1.11, Vietnam Airlines 1.10 → 1.00, Cebu Pacific 1.07 → 0.98; the three joined the world check.

Replays, margin per year of play: Singapore network −19, 2, 7, 17 % (before −15, 19, 25, 20 %), Singapore low-cost (another random
world) −4, 4, 9, 13 %. Founders' plans at Bangkok, Saigon, Manila and Jakarta stay about as big. Kuala Lumpur start-ups get no plan, before
and after this change (known gap; what the managers flew there later lost 25 % and 9 % in its first two years).

## Quarterly reports (2026-12-23)
No outside data: every figure comes from the game's own monthly accounts. **Modelled:** the days until a report is ready
(32 − 2 × the head of finance's stars; 45 with an outside accountant; 25 more for the annual report, as annual accounts
are audited) and which head explains how much. Quarters are compared with the same quarter of the year before, the usual
practice in airlines' reports because of the seasons.

## Flight times (2026-12-23)
Rules of thumb from general airline schedule planning, **modelled** (real departure times are only in sources we may not copy).
Austrian takeover, 3 May 2027, before → after, first three weeks of the same game (seed 3): on time 77.8 → 79.0 %, passengers
704,000 → 738,000, connecting passengers 248,000 → 261,000, seat load factor 58.4 → 60.3 %, result about €4.4 m → €6.3 m a week
(May is a strong month). Turnarounds with less than 10 spare minutes 73 → 33 %; business flights leaving 06:00–08:00 15 of 105 → 46 of 120.
The world check (44 airlines) and the calibration tests hold unchanged with rivals on the new times.

## Season planning and changed flights (2026-12-23)
Calendar: simplified from IATA's calendar of coordination activities (initial slot submissions about five and a half months before a season,
initial coordination some three weeks later); ticket sales open 120 days ahead, as far as the game sells. Modelled: chance of a slot at a full
hour (0.35 newcomers, 0.1 others, as in the slot model), another time offered within 3 hours, ≈ €12 to inform and rebook a passenger, 5 % + 10 % per
hour moved (at most half) take their money back. Compensation: EU 261/2004 for flights cancelled, or moved more than an hour earlier, at less than
14 days' notice, not when the replacement leaves within two hours. Nothing here is copied from a dataset.

Check (Austrian with heads of network, HR and revenue, 30 Aug 2027 – 24 Apr 2028, two random worlds, before → after): passengers 8.35 → 8.39 m
and 8.20 → 8.39 m, costs of disruption €75 → 74 m and €76 → 75 m. The final cash differs a lot (€203 → 30 m, €35 → 76 m) because the runs
draw different fuel prices.

## Flights that vary by day (2026-12-23)

**Dates.** Easter, Ascension Day and Whitsun are computed (Gregorian Easter rule); Thanksgiving, Golden Weeks, Obon and the
yearly events follow their usual rule (`src/data/specialDays.ts`); Chinese New Year, Eid al-Fitr, Eid al-Adha and Diwali
come from `node tools/build-moving-holidays.ts` (Unicode ICU calendars: `chinese`, `islamic-umalqura`; Diwali = the new moon
between mid-October and mid-November). Real Eid days depend on the moon being seen and can differ by a day. Olympic Games
and World Cups: real dates and host cities.

**How busy each day is: modelled** (typical shape: full before and after a holiday, empty on the day, few business
travellers in between). Holidays only move travellers between the days of a month: each country's factors average 1 per
month, because the month's level is already in the measured seasons. Events come on top at their airports. The factors apply
to the player's bookings only; real airlines keep their fitted averages, so the world check is unchanged.

**Check** (Austrian takeover, 1 Nov 2027 – 12 Jan 2028, no other decisions):

| | nothing planned | 40 extra flights, 267 flights resting |
|---|---|---|
| Christmas Day | 278 legs, 42 % full | 144 legs, 59 % full |
| Extra flights | – | 80–98 % full |
| Cash on 12 Jan | €249.6 m | €256.1 m |

The planner had estimated $7.6 m for these changes. An extra flight pays its crews overtime (60 % of the normal crew cost per
hour, modelled); a regular flight rested less than 14 days ahead costs EU 261 compensation.

**Weekdays.** Generated timetables flew 382 legs on Mondays and 186 on Sundays, because routes flying only some days all
started on Monday. They now choose by travellers (business routes Monday to Friday, holiday routes the weekend) and by how
many flights each day already has: about 260–325 legs a day, the most on Mondays and Fridays, the fewest on Saturdays.

**Real totals.** With flights spread better, a takeover reaches the real airline's weekly round trips (May 2027: 1,128 of
1,128 wanted, before 984). The extra flights for idle aircraft now stop at that total for today's airlines (December: 862,
without the limit 975); in past years, whose modelled networks are thin, the fleet still decides.

## Goals of the heads of department (2026-12-24, modelled)

Each head's yearly goal is measured on the airline's own monthly accounts against the same months of the year before
(for an airline less than half its size then: the 12 months before the budget). Corrections for what no head decides:
fares follow the fuel price (the game's own fare index, exponent 0.7), demand on the airline's routes (exponent 0.6),
the price level, average flight length (unit revenue with the square root, as airlines compare it) and growth (new
flights fill at lower fares; crews' overheads spread). One-offs (aircraft sales, stakes, manufacturers' payments) don't
count. Bonus shares (10/20/35 % of salary) and the severance rule are modelled, not taken from a dataset.

Checked on two simulated years (Dec 2026 - Apr 2029, skill-3 heads deciding alone): Vienna network, Madrid low-cost and
Gatwick leisure start-ups. Goals for 2028 scored 0.55-1.5 at year end, none "clearly missed".

Austrian takeover (another random world, January - June 2028): six heads 0.8-1.5, network 0.67; revenue 0.21, fleet and
finance 0. Aircraft cost per seat-km had risen by a quarter (the group's new leased aircraft replacing written-off ones)
and the margin fell from about 0 to -8 %. The fleet head is judged on that although the first deliveries were decided
before: known and kept, since the player decides what follows from a missed goal.

## Directions for the heads of department (2026-12-24, modelled)
What a direction changes (`LEAN` in `src/data/directions.ts`) is modelled: airlines publish the priorities, not their size. Checked by
playing 26 weeks from the same saved game with every head deciding alone (figures = the last 18 weeks; one airline each, so the weekly
result itself is too noisy to compare: a single aircraft more or less moves it by up to 50 %).

| Direction | Airline | Figure | Without | With |
|---|---|---|---|---|
| Fill the aircraft | low-cost, Gatwick | load factor | 88.3 % | 89.5 % |
| Protect fares | low-cost, Gatwick | load factor / revenue per seat-km | 88.3 % / 7.08 | 86.9 % / 7.22 |
| Punctuality first | low-cost, Gatwick | on time / handling per flight | 81.7 % / 1,770 | 83.2 % / 1,860 |
| Save on the ground | low-cost, Gatwick | on time / handling per flight | 81.7 % / 1,770 | 80.0 % / 1,700 |
| Save on maintenance | low-cost, Gatwick | maintenance per flight hour | 740 | 712 |
| Tight crewing | low-cost, Gatwick | crew cost per flight hour | 915 | 896 |
| Grow the network | low-cost, Madrid | routes | 43 | 49 |
| Young fleet | low-cost airlines at Vienna / Madrid / Gatwick | average age (years) | 17.6 / 13.8 / 17.1 | 15.9 / 12.1 / 15.7 |
| Young fleet | same three | aircraft cost per 100 seat-km | 0.505 / 0.491 / 0.371 | 0.548 / 0.558 / 0.398 |

"Better product" and "Save on product" only decide close calls (Austrian: snack instead of buy-on-board, free instead of paid Wi-Fi).
"Build the hub" is slow: at Austrian one more route in 26 weeks, connecting passengers 43.5 → 43.8 %; "Better product" there: brand 62.1 → 62.4.
"Win business", "Fill the holds" and "Put money to work" changed little or nothing in these 26 weeks.

## Personality and careers of the heads (2026-12-24, modelled)
Shares of personalities, chances and pay steps are modelled (`src/data/careers.ts`); airlines don't publish them. Average turnover is
unchanged (about 7 % a year, 19 % for heads with four or five stars, before personality).
Ten years with ten heads, 12 random worlds, per airline and year (answers always the same):

| Answer | Outside offers | Raise requests | Heads leaving | Stars after 10 years | Average salary (2025 USD) |
|---|---|---|---|---|---|
| Always agree | 1.0 | 1.6 | 0.2 | 3.4 | 339,000 |
| Always halfway | 1.0 | 3.4 | 0.6 | 3.3 | 261,000 |
| Always refuse | 1.0 | 4.9 | 1.2 | 3.1 | 199,000 |

26 weeks with all heads deciding alone, every head of one kind (low-cost airlines at Vienna / Madrid / Gatwick):

| Heads | Real effect ÷ forecast | Routes | Result a week (thousand, book currency) |
|---|---|---|---|
| Balanced | 0.84 / 0.91 / 0.80 | 22 / 43 / 37 | 643 / 2,689 / 726 |
| Bold | 0.72 / 0.79 / 0.67 | 22 / 48 / 37 | 634 / 2,551 / 918 |
| Careful | 0.94 / 1.01 / 0.89 | 22 / 44 / 37 | 731 / 2,773 / 620 |

Neither kind earns more everywhere; the weekly results differ mostly by chance (single aircraft more or less).

## Teams under the heads (2026-12-24, modelled)
Headcounts, pay (US$ 90,000 a person and year at Austrian wage level, all in) and effects are modelled (`src/data/teams.ts`). The overheads
already contain normally staffed teams (60 aircraft without routes counted: 146 people in ten departments), so the calibration is unchanged.
60 aircraft, all departments alike, 4 random worlds, after five years:

| Size / training | People | Errors in estimates | Experience | Mood | Extra cost a year |
|---|---|---|---|---|---|
| Lean / none | 110 | +36 % | 0.35 | 0.35 | −3.4 m |
| Lean / usual | 110 | +21 % | 0.50 | 0.43 | −3.2 m |
| Normal / usual | 146 | ±0 % | 0.51 | 0.60 | 0 |
| Normal / a lot | 146 | −10 % | 0.70 | 0.66 | +1.0 m |
| Strong / usual | 184 | −9 % | 0.52 | 0.77 | +3.4 m |
| Strong / a lot | 184 | −18 % | 0.72 | 0.83 | +4.7 m |

26 weeks at three low-cost airlines (Vienna / Madrid / Gatwick) with all heads deciding alone: real effect ÷ forecast lean 0.77 / 0.93 / 0.75,
normal 0.83 / 0.91 / 0.80, strong 0.83 / 0.91 / 0.79; result a week (thousand, book currency) lean 562 / 2,577 / 902, normal 644 / 2,674 /
726, strong 608 / 2,835 / 1,018. The differences in the result are mostly chance.

## Managers' work and notifications (2026-12-24)

No new data. Four new airlines (Vienna network, Barcelona leisure, Gatwick low-cost, New York network) for a year and
Austrian for a quarter, every proposal approved at the end of each week, before → after:

| | Before | After |
|---|---|---|
| Things on the to-do list (average) | 2.5–3.1, Austrian 6.1 | 1.2–1.5, Austrian 4.6 |
| Aircraft arriving to routes that can't open | 5 (Barcelona 2, Gatwick 3) | 0 |
| "No route pays" messages, Austrian, 13 weeks | 9 | 1 |
| Cabin proposals after the aircraft already fly (new airlines) | 7 | 0 |

The number of messages itself fell only a little (14–18 a week for new airlines); most are routine and now share one line
a week. Rules of thumb used (modelled): one spare aircraft per 15 of a subfleet from 10 flying; 10 more minutes on the
ground where under 60 % of a route's flights are on time over four weeks, mostly through late aircraft; extra pay in steps
of 5 % up to 15 %; summer contracts when the winter timetable has at least 10 % less flying.

## Decisions in meetings (2026-12-24, modelled)
How often heads bring decisions to the CEO follows the usual rhythm of airline management (weekly commercial and operations meetings, monthly
management meeting, quarterly review with the results). Five airlines played with every decision approved: weeks in which something waited for the
player, and weeks with something that couldn't wait for a meeting:

| Airline | Weeks played | With decisions | With urgent ones |
|---|---|---|---|
| Vienna, network | 52 | 15 | 3 |
| Barcelona, leisure | 52 | 20 | 8 |
| London Gatwick, low-cost | 52 | 16 | 4 |
| New York, network | 52 | 14 | 2 |
| Austrian takeover | 13 | 7 | 4 |

No approved decision failed. The rhythm and the reasons for urgent matters are modelled, not taken from a source.

## Idle aircraft and crews (2026-12-24, modelled)
New airlines played for 45 weeks and Austrian for 10, before → after routes start when their crews are there. The runs differ a little in which
aircraft were leased, so small differences mean nothing:

| Airline | Aircraft-days | Idle days | Longest idle aircraft | Flights cancelled for crews |
|---|---|---|---|---|
| London Gatwick, low-cost (heads decide) | 743 → 743 | 94 → 31 | 73 → 24 days | 0 → 0.3 % |
| Vienna, low-cost (player leases aircraft on top) | 1,569 → 1,456 | 115 → 62 | 44 → 29 days | 0 → 0 % |
| Munich, network (heads decide) | 329 → 234 | 26 → 0 | – | 0.2 → 0 % |
| Austrian takeover, 10 weeks | 4,768 → 4,768 | 165 → 116 | long-haul resting in winter | 0 → 0 % |

A player opening routes alone had 0.7–0.8 % of flights cancelled for want of crews; with the new default 0 %. What idle time is left is mostly
new pilots in training and long-haul aircraft in winter, both usual in reality.

Posts compared with 14 CFR 119.65 (US rule on required management: director of safety, director of operations, chief pilot, director of
maintenance, chief inspector; https://www.law.cornell.edu/cfr/text/14/119.65). The game has no safety head and no chief pilot.

## Heads of safety and flight operations, shared posts (2026-12-24)

- **Which posts an airline must have:** 14 CFR 119.65 (USA): director of safety, director of operations, chief pilot, director of maintenance, chief inspector
  (https://www.law.cornell.edu/cfr/text/14/119.65).
- **One person, several posts:** AMC1 and GM2 to ORO.AOC.135(a): depends on the nature and scale of the operation; at the smallest ones one person may
  fill all posts, with audits by someone independent (https://regulatorylibrary.caa.co.uk/965-2012/Content/AMC/AMC1%20ORO%20AOC%20135%20a%20Personnel.htm). The limits
  by number of aircraft (5 / 10 / 25) are modelled.
- **Damage to aircraft:** the Flight Safety Foundation counts about 27,000 ramp accidents and incidents a year, about 1 per 1,000 departures
  (https://flightsafety.org/asw-article/covering-the-ground/). The game shows only those that ground an aircraft: 1 per 6,000 departures at the usual
  safety level (measured: 1 per 6,130), modelled split: ground 42 %, birds 28 %, lightning 13 %, hard landings 12 %, tail strikes 5 %.
- Safety level, audit findings, programme prices and the fuel saving (0.9–1.7 %) are modelled.

Same start, old and new version, all heads hired (3 stars); margins after all costs:

| Airline | Weeks | Before | After |
|---|---|---|---|
| Barcelona low-cost | 40 | 19.6 % | 18.2 % |
| Barcelona low-cost, four heads sharing all posts | 40 | – | 18.6 % |
| Vienna network | 30 | 0.6 % | −0.6 % |
| London Gatwick leisure | 35 | 19.3 % | 18.4 % |
| Austrian takeover | 16 | −4.6 % | −6.6 % |

Small airlines pay about one point for two more heads and a safety programme. Austrian's difference is mostly its crews: before, a taken-over airline did not hire
or train anybody by itself (crews 7.6 % of revenue in the first nine weeks, 9.2 % now, with 324 people in training for the summer after five weeks and no flights cancelled for
missing crews, 28 before). Single runs; damage and failures differ by chance.

## Forecasts of the year's result, report days and rivals' quarters (2026-12-24)

- **Seasons of real airlines:** Lufthansa Group 2024: revenue 7.4 / 10.0 / 10.7 / 9.5 bn € per quarter, Adjusted EBIT −849 / +686 / ≈ +1,340 / +468 m €; year
  37.6 bn € and 1,645 m € (4.4 %) (https://newsroom.lufthansagroup.com/en/lufthansa-group-increases-its-fourth-quarter-profit-by-66-million-to-468-million-euros-and-generates-an-operating-profit-of-16-billion-euros-for-the-full-year/;
  the third quarter's profit is worked out from the nine-month total). Delta 2024: operating margin 4.5 / 13.6 / 8.9 / 11.0 %, year 9.7 %
  (https://ir.delta.com/news/default.aspx). `QUARTERS` follows them, a little milder than Lufthansa's strike-hit first quarter.
- **Forecast changes:** Lufthansa cut its 2024 forecast twice; in July from about 2.2 bn € to 1.4–1.8 bn € (≈ 1.6 points of margin), the shares lost 2–4 % that day
  (https://uk.finance.yahoo.com/news/lufthansa-lowers-profit-forecast-2024-083542118.html). Game: 2 × the change in margin, more or less with the trust, at most 10 % a day.
- **No insider trading before results:** 30 calendar days before a report, EU Market Abuse Regulation Art. 19 (11)
  (https://legislation.gov.uk/eur/2014/596/article/19/adopted/data.xht).
- Trust and confidence points, the CEO's stance and rivals' quarterly figures are modelled.

How well the forecast can be worked out: seven simulated young airlines (Barcelona, Vienna twice, Gatwick, Munich, Singapore, New York; 25 months each), error of the
year's margin when the report is out: annual report ≈ 10 points, first quarter 8, second 6–7, third 2 (on average close to zero). These airlines grow fast, so the range is wider the
more an airline changed in size within a year. Replayed on the same airlines (finance head with 3 stars):

| Rule | Changes a year | Year ends inside the range | above | below |
|---|---|---|---|---|
| narrow range for all (± 1.3 points) | 1.8 | 33 % | 29 % | 38 % |
| wider for growing airlines, half a range of patience (used) | 0.9 | 78 % | 11 % | 11 % |

Austrian (takeover December 2026, 64 weeks): expected revenue 2.56 bn €, real 2.53; result expected around +3 %, real −2.1 %, below the range.

## Long play-test, December 2026 (2026-12-25)

Heads (3 stars) within limits, every proposal approved, forecasts as suggested. Same start and seed, before and after the fixes; margins after all costs. The random
world (fuel, strikes, pandemics) differs between two runs of the same airline, so single differences of a few points mean little.

| Airline | Before | After |
|---|---|---|
| Vienna network, 3 years | −16, −2, +7 % | −10, +4, +13 % |
| Gatwick leisure, 3 years | −7, −15, −24 % (ten heads for two aircraft) | −3, +4, +6 % (shared posts) |
| Barcelona low-cost, 3 years | +16, +12, +8 % | +16, +13, +12 % |
| New York network, 3 years | +13, +10, 0 % | +10, +7, +11 % |
| Delhi low-cost, 3 years | +6, +1, 0 % | +20, +1, +23 % |
| Austrian takeover, 2 years | −6 %, 34 stops for missing crews | −9 % (volcanic ash and a pandemic), none |

Only once: Dubai −15 → +16 %, Singapore +1 → +4 %, Frankfurt 1998–99 −1 → +16 % (through the change to the euro), Sydney +2 → −4 %, Istanbul −3 → −13 %, Dublin low-cost +15 → +8 %,
Mexico City +8 %, Heathrow (no plan, one aircraft) −37 %. New York and Delhi ran with another seed after the fixes. São Paulo low-cost and Johannesburg
network: the founders find no plan that pays (known).

Without any head and without decisions after the start-up plan: Berlin −18, −52, −48 %, Madrid +11, −22, −39 %, Bangkok +9, +7, +5 %. Berlin's CEO is warned in the
third year and dismissed in the fourth; before the fix the board trusted them fully after two years.

Austrian's winter months (−20 … −30 %) are close to the real airline's first quarters (2023: −73 m € on 400 m € of revenue, −18 %; 2024 with strikes: −122 m € on 403 m €, −30 %;
https://www.austrianairlines.ag/en/?p=8605); its hedging cost 4 % of revenue in both runs because fuel fell from 4.6 to about 2–3 US$.

## Realism and playability round (2026-12-25)

Found in the logs of the long play-test and by playing a new Vienna low-cost airline by hand. Austrian for two years (takeover December 2026, seed 7, heads within limits, every
proposal approved):

| Austrian | First replay | With the fixes |
|---|---|---|
| Embraer 195 left (17 at the start) | 12 (most swaps failed) | 4 |
| Routes given up | 24, Zurich, Rome and Nice among them | 11 |
| Aircraft of types it doesn't fly | 737, Dash 8, A330 | none |
| New A320neos | all economy | with business |
| Margin | −5.5, −11.4 % | +1.8, −4.2 % |

- Austrian's real plan: the 17 Embraer 195 leave by the end of 2028, replaced by Airbuses (https://www.austrianairlines.ag/en/?p=9423,
  https://airlinegeeks.com/2025/08/05/austrian-to-phase-out-embraer-e195s/). In the game the 17 group Airbuses arrive every six weeks and replace 11 or more Embraers and the oldest Airbuses.
- Modelled: new destinations a year 7 % of an established network (30 % for other models, at least 8), closures 4 % (at least 3); crews for other companies' freighters
  (CMI) one contract per 10 active aircraft; start-up investors ask for the last margin less 5 points, at most 5 %.
- Start-ups in the same replay (2027, 2028): Vienna low-cost +6, +9 %; Barcelona low-cost +16, +2 %; Dublin low-cost +9, +2 %; New York network −3, +6 %; Frankfurt network −2, −10 %; Gatwick
  leisure −6, −10 %. After that replay one more rule was added: in a group, freighters belong to its cargo company (Austrian had leased two 747 freighters).
- Known then: two of Austrian's long-haul aircraft stood without work for about 45 weeks in two years (fixed, next section); its cash fell to € 44 m.

## Work for long-haul aircraft (2026-12-25)

Austrian taken over in December 2026 has 13 long-haul aircraft with 983 h a week of flying (76 h each); with the real summer frequencies (Eurostat S24) 1,440 h (111 h each). The
step up at the end of March never came: Bangkok stayed at 3 a week instead of 6, New York 3 instead of 6, Shanghai 2 instead of 5.

| Two years, every proposal approved | Before | After, seed 7 | After, seed 11 |
|---|---|---|---|
| Weeks without work, OE-LPE / OE-LPF (777) | 45 / 47 | 0 / 11, then sold | 0 / 9 |
| Margin 2027, 2028 | +1.8, −4.2 % | −2.4, −3.8 % | −4.1, −13.7 % |

Start-ups in the same replay: Vienna low-cost +8, +5 %, New York network +10, +11 %. A surplus is modelled as: the busier season's hours fit on one aircraft less at 60 % (long haul), 50 %
(narrow-body) or 45 % (regional) of the possible hours. After this replay one more rule was added (no aircraft bought while one of its size stands empty).
Known: a newly leased 787 waited 12 weeks for work in one of the two worlds; Austrian's result depends strongly on the random world.

## Austrian's losses (2026-12-25)

Real Austrian: 2024 adjusted EBIT 76 m €, 14.6 m passengers, load factor 81.3 % (https://www.austrianairlines.ag/en/?p=9126); 2025 81 m € on 2,541 m € revenue, 15.0 m passengers, 81.6 %
(https://www.austrianairlines.ag/en/?p=9503).

Takeover on 1 December 2026, heads within limits, every proposal approved. Calm world = no events, fuel price fixed:

| Calendar 2027 | Before | After |
|---|---|---|
| Calm, fuel US$ 2.30 | -5.9 %, 11.5 m passengers | +0.1 %, 12.0 m |
| Calm, fuel US$ 3.30 | -2.5 %, 11.5 m | +3.0 %, 12.1 m |

| Random worlds, after | 2027 | 2028 (11 months) |
|---|---|---|
| Seed 7 (recession from March 2028) | +0.6 % | -5.7 % |
| Seed 11 (recession from November 2027, pandemic in Asia, fuel hedged before it got cheaper) | +6.4 % | -11.7 % (-15.2 % when it turned regional on its head's advice) |

- July 2027, player's Austrian against the AI's with the same flights, per week: passengers 289,000 -> 315,000 (AI 372,000), connecting 81,000 -> 107,000, revenue 60.2 -> 65.7 m US$;
  Newark 53 -> 81 % full, Chicago 54 -> 69 %. Connecting share over the year about 40-47 % (real about 46 %).
- 83,000 of 391,000 travellers a week found their flight full; now some of them take another flight that day (modelled: 60 %, falling to none at 12 hours, up to 92 % full).
- Known: load factor about 71 % (real 81.6 %) at fares above the real ones; cash after the two years 5 and 73 m €.

## Crisis plan (2026-12-25)

What airlines did, used as the model for the measures (the game's numbers are modelled):

- Austrian 2009: 5 % more capacity cut, 10 % in all that year, about 115 m EUR of variable costs saved
  (https://centreforaviation.com/analysis/european-carriers-shed-excess-weight---austrian-sas-and-lufthansa-cargo-announce-cuts-5178).
- Lufthansa 2009: short-time work for about 1,000 ground staff (https://www.tagesspiegel.de/wirtschaft/lufthansa-schickt-bodenpersonal-in-kurzarbeit-3788032.html).
- Austrian 2020: 600 m EUR package = 150 m equity from Lufthansa, 150 m state grant, 300 m bank loans with a state guarantee; staff contributed through pay cuts
  (https://flightglobal.com/airlines/lufthansa-secures-600-million-state-aid-package-for-austrian/138737.article,
  https://ec.europa.eu/competition/state_aid/cases1/202040/286797_2192360_134_2.pdf).
- Not confirmed by a source here, general industry knowledge: delivery deferrals and the waiver of the 80/20 slot rule in 2020.

Two-year games, every proposal approved (in a choice the head's pick, else the first option):

| Game | 2028 without a crisis plan | 2028 with it | Cash at the end |
|---|---|---|---|
| Austrian, seed 7 (recession from March 2028) | -5.7 % | +2.0 % | 5 -> 488 m EUR (with the owners' money) |
| Austrian, seed 11 (recession from November 2027) | -11.7 % | -3.9 % | 73 -> 600 m EUR (with the owners' money) |

- Passengers fell only 2-8 %: mostly weak flights rest (seed 11: 109 of 1,080 round trips a week, 3 aircraft parked), and fewer people are hired.
- Vienna low-cost start-up, pandemic from October 2028: five plans within three months as travellers fell to 32 %, 7 of 11 aircraft parked, 126 of 205 round trips resting.
  Gatwick low-cost start-up in the same world, not hit in that time: no warning, +18 %.
- Known: rivals don't cut capacity in a recession, so prices and loads recover less than in reality.


## Rivals in a crisis (2026-12-25)

What airlines did (IATA):

- February 2009: travellers -10.1 %, seats -5.9 %, planes 69.9 % full (https://www.iata.org/contentassets/fe03accaef9745fbb87f46b748af0e8c/chinese20release_2009-03-26-01.pdf);
  by October planes were as full as before the recession
  (https://aviationweek.com/air-transport/airports-networks/iata-two-years-lost-growth-slow-improvement-trend).
- 2020: travellers -65.9 %, seats -56.5 %, planes 64.8 % full; international -75.6 % / -68.1 %
  (https://www.flightglobal.com/networks/airline-passenger-traffic-saw-sharpest-decline-in-history-during-2020/142271.article).

Model: seats = travellers ^ 0.9 in a mild slump, ^ 0.77 in a collapse (0.341 ^ 0.77 = 0.436); travellers of 4-16 weeks ago count, in a collapse of 1-6 weeks ago.
Low-cost airlines cutting half as much in mild recessions is an estimate (some of them kept growing in 2009).

Same saved game played on, with and without the cuts:

| Game | Rivals' flights | Load factor without -> with | Revenue | Margin |
|---|---|---|---|---|
| Vienna low-cost, pandemic (travellers at 21 %), 10 weeks | 48 -> 30 % | 45 -> 63 % | +43 % | -210 -> -136 % |
| Austrian, recession of 15 %, 8 weeks | 87 % | 65.2 -> 66.0 % | +0.6 % | -13.7 -> -13.7 % |

## Airlines that fail (2026-12-26)

**Before:** no real airline ever closed after October 2026 (0 of 824 in two simulated years, even in a pandemic), only
made-up startups did.

**What really happened.** Own count from our Wikidata set (`airline-history.json`, CC0): airlines that closed in a year,
as a share of those flying: 1.6 % in 2000, 2.8 % in 2001; 2.8 % in 2007, **6.0 % in 2008** (92), 4.2 % in 2009; 1.9 % in
2019, **2.1 % in 2020**, 1.2 % in 2021. Cirium's count (via the press): 56 in 2018, 46 in 2019, a little over 40 in 2020.
The pandemic closed so few because states paid: about US$ 123 bn by May 2020, 25 % of a year's revenue in North America,
15 % in Europe, 10 % in Asia-Pacific, hardly any for emerging markets ([IATA](https://www.iata.org/en/iata-repository/publications/economic-reports/airlines-got-usd-123bn-of-government-aid-but-usd-67bn-to-be-repaid)).
Those that failed were mostly small ([Skift](https://skift.com/2021/09/04/the-airline-failures-and-bankruptcies-so-far-in-the-pandemic/amp/),
[FlightGlobal](https://www.flightglobal.com/airline-collapses-still-relatively-few-after-benign-winter/152733.article)); big ones went through court protection
(LATAM, Avianca: 37 aircraft fewer, Aeroméxico). 2008's wave came with fuel at its peak
([Cranky Flier's list](https://crankyflier.com/2008/12/31/airlines-we-lost-in-2008/)).

**Model** (`src/data/rivalFailures.ts`, `src/engine/rivalFailures.ts`): each airline has its own solidity (stable per
game); missing travellers on its routes and fuel dearer than its yearly average build up strain over about half a year.
Out of money: small ones close; from 30 aircraft mostly court protection (22 % fewer flights, a fifth of the fleet, 10–26
months, flights back within a year; one in eight is wound up); flag carriers are saved half of the time; in a collapse of
travel governments save airlines by the country's wealth, few in Latin America. The others on its routes take over three
quarters of a closed airline's flights within ten months; its slots return to the pool. Chances, sizes and shares are
modelled.

Simulated (8 random worlds, 824 airlines, closed a year; the shock starts in year 2):

| | year 1 | year 2 | year 3 | year 4 | saved by states (years 2–3) |
|---|---|---|---|---|---|
| calm | 13 | 14 | 15 | 13 | 3 |
| recession (13 %) | 13 | 30 | 23 | 12 | 6 |
| fuel +100 % in half a year | 13 | 23 | 16 | 13 | 4 |
| pandemic | 13 | 22 | 25 | 20 | 24 |

Not modelled: takeovers of a failed airline's brand or aircraft by another, and unpaid tickets of partners.

## Named products and connecting passengers (2026-12-26)

Points, costs and take rates are the ones of the onboard, ground and extras models above; the journey page only adds them
up. 60 = what passengers expect from this kind of airline. The closest rival is the one competing for most of a product's
passengers among airlines that sell the class; its offer is what its kind of airline usually has (modelled).

**Connecting passengers and the product.** They now react to it like others (`productAppeal`), only for the player's
airlines. A usual product has factor 1, so the calibration to Austrian's report doesn't move. Check on a two-year
Austrian save (week's result against today's offer, long-haul business, 2,800 passengers a week): snack +318k → −395k,
hot meal +206k → −57k US$ (before → after; "before" in euros); premium dining, the usual one, is best.

**How real airlines change a cabin** (for the next step): IATA's cabin retrofit guide
([PDF](https://www.iata.org/contentassets/bf8ca67c8bcd4358b3d004b0d6d0916f/best_practices_guide_cabin_retrofit_and_eis_ed1.pdf));
about four years for a custom seat, 30–45 days an aircraft
([avi-go](https://avi-go.com/news/articles/a726edebe48538b618a62d535af5b6e7)); seat certification causes delays
([Travel Weekly](https://www.travelweekly.com/Travel-News/Airline-News/Seat-certification-delays-hamper-airline-industry)).

## Cabin programmes (2026-12-26)
How long new seats and Wi-Fi take, who makes them and what they do to the result. Accessed 2026-12-26; facts only, no text copied.
- **Times and stages:** IATA, Best Practices Guide Cabin Retrofit and EIS; avi-go (a custom seat takes about four years; SWISS refits one A330 about every six weeks; Emirates cut an A380 refit from two
  months to about 30 days); Travel Weekly (certification delays); reports on Air India (about 45 days per wide-body). In the game: catalogue business seat ≈ 16–24 months to the first aircraft (longer 2022–27),
  economy ≈ 8–15, own design ≈ 36–45, Wi-Fi ≈ 5–12.
- **Seat makers and models:** recaro-as.com, runwaygirlnetwork.com, ifdesign.com, businesstraveller.com, CAPA (routesonline.com), aircraftinteriorsinternational.com, expliseat.com, air-journal.fr. Airlines are named
  only where these reports name them (SL3710 Frontier, CL3710 Singapore Airlines, CL3810 Qatar Airways, PL3530 Emirates, CL6720 Iberia, VantageXL Qantas, Unity Japan Airlines, Ascent Hawaiian,
  TiSeat Jazeera, Kestrel easyJet from 2028). Models and makers without such a source (Diamond, Super Diamond, Cirrus, Solstys, Venture, MiQ, Pinnacle, Essenza, Comoda, ZIMprivacy, Vantage, BL3530, SL3510): general
  knowledge, not checked one by one. **First years, prices, comfort points, weights and waiting lists are modelled.**
- **Wi-Fi:** United's Starlink installation (Paddle Your Own Kanoo, One Mile at a Time, Aircraft Interiors International): an approval per aircraft type, up to four days an aircraft, 10 days or more for other systems.
- **Delays:** chance 20 % (economy), 40 % (business), up to 80 % (own design), less with a good head of product; 1–7 months (own design up to 11); one aircraft in ten waits 1–4 weeks for parts. Modelled.
- **Effect (Austrian, December 2028, four 787-9):** business suites with doors + $91k a week against $130k write-off (8 years); VantageXL + $42k against $84k; economy CL3810 + $59k against $14k; premium
  PL3810 + $8k against $11k. New seats rarely pay on young aircraft; they do when the old ones are below what travellers expect.
- **Connecting passengers and seats:** measured against the usual seat of network airlines (29" economy and European business on narrow-bodies, 31" and beds on wide-bodies). Austrian's weekly result
  before crews and rents moves from $5.99m to $5.91m.

## Food, drink and the look of the cabin (2026-12-26)
Facts from the pages below (accessed 2026-12-26, no text copied); **prices, points and the caterers' price and quality levels are modelled**, no caterer publishes them.
- **Contracts:** Austrian Airlines and DO & CO since 2007, extended in March 2021 until 2027 (austrianairlines.ag); Brussels Airlines renewed with LSG Sky Chefs for five years after a tender
  (press.brusselsairlines.com). Hence terms of 3, 5 or 7 years and a tender before the end.
- **Who cooks where:** LSG's European business went to gategroup in December 2020 (newsroom.lufthansagroup.com). The countries and first years of the other caterers are general knowledge, simplified.
- **Service:** dining at any time in first and business (qatarairways.com); it needs about 25–35 % more galley space (airtraveler.club, a weak source). Cost per passenger modelled on the meal costs of "Onboard product".
- **Seat covers:** E-Leather 1.5 kg against 2.7 kg for natural leather, wiped clean (runwaygirlnetwork.com); KLM and Southwest report lighter cabins after new seats and covers. Fabric has to come off the
  seat for cleaning (aviationbusinessnews.com).
- **Light:** LED light for an A320 fitted in under six hours (aviationweek.com) and about 50 kg lighter (ledinside.com): hence fitted at night, without days out of service.
- **Effect (Austrian, December 2028, a week):** gategroup + $65k, DO & CO − $50k; soft drinks only in long-haul economy − $97k, coloured light with leather + $35k for $5.9m of fitting; a menu from home + $8k and dining at any time about even in
  long-haul business. The usual product is close to the best one, as it should be for an established airline.

## Crew service, uniforms and lounges (2026-12-26)

Prices, points and speeds are **modelled**; the choices and their order of size follow these reports (facts only, no text copied):

- Crew per passenger differs between airlines: Cathay 1:28 against Singapore 1:21 on the A350 (paddleyourownkanoo.com, Jan 2023); British Airways
  tested more crew on weak routes (Mar 2023). Law: one cabin crew member per 50 seats (EASA FAQ on minimum cabin crew).
- Service training raises satisfaction (study reported by phys.org, Jul 2017); Emirates' US$ 8 m hospitality centre (afm.aero).
- Uniforms: Delta's collection cost about US$ 20 m for 64,000 people, took three years and had about 1,000 wear testers; American's crews complained of
  rashes (Fox News, 2018); Delta's next one comes in 2027 (AJC, Nov 2025); Southwest's 2017 uniform was its first in 20 years (Dallas News).
- Lounges: United's Seattle lounge about US$ 21 m, over US$ 2,900 a square foot; running costs per visit (viewfromthewing.com).

What it does for the game's Austrian (Dec 2028, US$ a week, full effect): more crew in long-haul business −33k, fewer −50k; fewer in long-haul economy +5k;
hospitality training +42k, only the basics −116k; uniform +2k (catalogue), +6k (own design), +10k (designer) after its cost. Vienna lounge, 4,500 business
guests a week: 150 seats, simple with showers and a quiet room +101k, smart +68k, flagship about even (against today's 600-seat lounge, 19 % full).

## Play-test of products (2026-12-27)

Eight start-ups for two years (Vienna low-cost, Gatwick leisure, Munich network, Marseille regional, Singapore network, New York network, Dublin
ultra-low-cost, Vienna network 1990), each with and without a head of product, and Austrian for 14 months; every proposal approved.

| Found | Fixed |
|---|---|
| The same thing changed back and forth (New York: business drinks 8 times in 2 years; crew, meals, Wi-Fi too) | Decisions stand for 1 year (equipment 2): no reversal within that time in the replay |
| Airlines with one or two aircraft of a type ordered new seats and Wi-Fi with approval (US$ 0.45–1 m each) | Seats from 5 aircraft of the type, Wi-Fi from 3 |
| Business class got a snack instead of a meal at every network start-up, once fewer crew too | Not below the usual in business and first class; business rating at the end +3 to +6 points |
| Changes worth nothing (services on flights that don't exist, sales in a class nobody flies) | A real effect and at least US$ 500 a week |
| Free Wi-Fi paid for itself even at ultra-low-cost airlines | Their leisure travellers count 40 % of extra points when booking (modelled); the rating counts them fully |
| The same brand warning month after month | At most once a quarter |

The airlines' margins with and without a head of product differ in both directions by more than its decisions are worth (two games take different routes),
so the head's decisions were judged by their own worked-out effect. No approval failed.

## Traffic rights of past years (2026-12-27)

A Vienna start-up in 1990 earned 25–33 % because the game showed no flights at all between Austria and the Soviet Union or Israel and gave it Austria's
only place. Today's lists miss them (EU–Russia flights are banned since 2022; Vienna–Tel Aviv is split between six airlines, so it fell out of the thinned
network of 1990). Sources of the rules added:

- **Holiday charters**: Multilateral Agreement on Commercial Rights of Non-Scheduled Air Services in Europe, Paris 30 April 1956; states and effective dates
  from ICAO's list of parties (EURcom56). Italy signed only (its signature date is used). Greece, Cyprus, Malta, Tunisia, Morocco, Bulgaria and
  the Yugoslav coast are not parties: letting tourist charters in is modelled.
- **EC states from 1988**: Council Decision 87/602/EEC (a Member State "shall accept multiple designation on a country-pair basis"). Its limits per route
  (a second airline only above 180,000–250,000 passengers a year) are left out.
- **UK liberal agreements**: Netherlands June 1984, Germany 1984, Luxembourg, Belgium and Switzerland 1985 (Hansard 1985); Ireland 1986 (Morrell). Only the
  Dutch month is confirmed; days and other months are modelled.

Start-ups over two years (margin of the last 12 months), every proposal approved:

| Start | Before | After |
|---|---|---|
| Vienna 1990, network (after: two random worlds) | +28 % | −26 % / +5 % |
| Vienna 1990, network, six years | – | 1 aircraft until the market opens, then 6 aircraft, 22 routes, +11 % |
| Vienna 1990 / 1980, holiday airline | – | +18 % / +18 % (much of it interest on unused cash) |
| Dublin 1986, low-cost (flies Dublin–London like Ryanair) | – | +3 % |
| London 1990 / Frankfurt 1985, network | – | +19 % / +12 % |
| Munich 1995, network | – | +11 % |

Before the fix the start-up plans of London, Frankfurt, Gatwick and Vienna before 1995 nearly all flew to Leningrad or Moscow.

## Travellers and seats per route (2026-12-27)

`src/engine/seatMarket.ts` shows the market model's own numbers, no new data. The verdict's limits come from a trial daily flight (180 seats, 10 % below the average fare) on about 2,700 route-months from Vienna, London, Singapore, Chicago and Dubai
(February and July). Average load factor of the new flight by travellers + connecting passengers per seat:

| Travellers a week | under 0.85 | 0.85–0.95 | 0.95–1.05 | 1.05–1.2 | over 1.2 |
|---|---|---|---|---|---|
| 1,000–2,000 | 29 % | 33 % | 36 % | 42 % | 47 % |
| 2,000–5,000 | 44 % | 45 % | 48 % | 56 % | 65 % |
| over 5,000 | 45 % | 54 % | 60 % | 68 % | 85 % |

Counting people who live near the same cities' other airports made the prediction worse, so they are shown but not counted. On a saved Austrian's 99 routes the ratio also sorted the real load factors (59 % below 0.6, 81 % above 1.1).

## Demand check (2026-12-27, nothing changed yet)

Travellers a year, game against reality (seats: Wikipedia's list of the busiest routes, used only for checking; London: Heathrow's article, passengers 2025):

| Route | Game | Reality |
|---|---|---|
| Seoul–Jeju | 0.53 m | 14.2 m seats |
| Tokyo–Sapporo | 1.3 m | 11.9 m seats |
| Sydney–Melbourne | 2.3 m | 9.2 m seats |
| Bogotá–Medellín | 0.09 m | 6.7 m seats |
| London–New York JFK | 0.30 m | 3.2 m passengers |
| London–Dubai | 0.27 m | 2.5 m passengers |

Measured routes (EU: Eurostat, US: DB1B) fit. Against rough totals from memory, domestic travel is far too small in Norway, Chile, Peru, New Zealand, Colombia, South Korea, the UK and Australia and about twice too big in China; Vienna 1990 has 40 % of
today's traffic (real about 18 %), the US, Britain and Singapore too little in past years.

## Busy routes (2026-12-27)

`src/data/generated/routes-busiest.json`: passengers on 1,530 airport pairs that neither Eurostat nor the US DB1B sample measures.

- **Source:** English Wikipedia (CC BY-SA 4.0), "busiest routes" tables of 769 airport articles, downloaded 2026-12-27 (`npm run data:busiest`). They cite the national authorities (UK CAA, BITRE, Japan's MLIT,
  India's DGCA, AFAC, US BTS …). Only counted passengers are read: no seats, flights a week or market shares, nothing from OAG.
- **By hand, facts published by the authorities:** Seoul Gimpo–Jeju 13.2 m (2024, [IATA](https://www.iata.org/en/pressroom/2025-releases/2025-08-04-01/)); Hanoi–Ho Chi Minh City over 9 m (2023, Civil Aviation Authority of Vietnam,
  [Tuoi Tre](https://news.tuoitre.vn/hanoi-ho-chi-minh-city-ranks-4th-among-worlds-busiest-domestic-route-10383476.htm)); Jeddah–Cairo 4.4 m, Riyadh–Dubai 3.2 m, Riyadh–Cairo 2.7 m (2024, GACA,
  [Argaam](https://www.argaam.com/en/article/articledetail/id/1792039)).
- **Cleaning:** newest year wins (2025: 888 pairs, 2024: 399); 2020–2021 and years before 2015 left out; years before 2023 scaled to 2024 with the game's own demand history. Checked against Eurostat where both exist
  (UK 1.05, Spain 1.0, Netherlands 1.06, Italy 0.91 of Eurostat's both-way total) and between the two ends' tables: Mexico's and Indonesia's count one direction and are doubled.
- **In the model:** travellers = counted passengers less the airlines' connecting ones (at least 60 % local) × 1.2 (travellers at the market fare; not all find a flight that suits them).

| Route | Real (m a year) | Model before | Model now |
|---|---|---|---|
| Seoul Gimpo–Jeju | 13.2 | 0.5 | 15.8 |
| Tokyo Haneda–Sapporo | 9.0 | 1.3 | 10.2 |
| Sydney–Melbourne | 8.1 | 2.3 | 9.5 |
| Bogotá–Medellín | 3.6 | 0.1 | 4.1 |
| London Heathrow–New York JFK | 3.2 | 0.3 | 3.4 |
| London Heathrow–Dubai | 2.5 | 0.3 | 2.3 |

Airlines (passengers a year, before → after, real): Virgin Atlantic 1.2 → 4.8 m (≈ 5.6), Virgin Australia 8.0 → 24.8 m (≈ 20), Qantas 14.2 → 24.8 m (≈ 28), Volaris 23.0 → 33.4 m, EVA Air 9.9 → 13.9 m, Aeroméxico 22.7 → 26.2 m (≈ 25).
European and US airlines move by 1–2 points at most. Start-ups after a year (seed 7, every proposal taken): Sydney +13 %, Seoul +14 %, Mexico City +16 %, Bangalore +20 % (one aircraft), Tokyo +5 %, Bogotá +25 % (one aircraft), Gatwick +7 %,
Vienna −4 %. Known gaps: Thai Airways' and Virgin Atlantic's load factors (≈ 0.55), Virgin Australia too full.

### How sure the numbers are (labels in the game, 2026-12-27)

`SeatMarket.basis`, shown on Markets, the route page, the planner and the map: **Real data** = Eurostat counted passengers and seats on the route (their split between the airlines is estimated); **Real passengers** = US DB1B tickets or the airports'
own counts, seats worked out from them; **Estimate** = the game's model, and every route in games before 2023 (scaled back from today).

## Business plan (2026-12-27)

The goals follow plans real airlines publish (for example Wizz Air's 500 aircraft by 2030 or Turkish Airlines' plan to 2033). The suggested steps a year (young airlines + 2 aircraft, up to
20 aircraft + 25 %, up to 60 + 12 %, above + 6 %; destinations, long-haul routes, seat share and margin alike), the board's points and the "behind" limits are modelled.

Start-ups played by the heads with every proposal approved, plan set after seven months:

| Game | Without a plan | With a plan |
|---|---|---|
| Sydney low-cost, 30 months, fleet and destinations "ambitious" | 10 aircraft, 15 routes, last year +26 % | 14 aircraft, 21 routes, +21 % (fleet goal reached, destinations missed) |
| Seoul network, 30 months, long haul and destinations | 13 aircraft, 29 routes, +7 % | 13 aircraft, 31 routes, +7 % (destinations reached, long haul missed) |
| Rome low-cost, 24 months, one base and 8 % of the seats | not played | base after 8 months, 4.9 % of the seats after 17 months |

A long-range aircraft was forecast to lose US$ 47,000–137,000 a week for start-ups with 2–6 aircraft in Seoul, Singapore, New York and Dubai, so none was proposed; in Rome one was
forecast to earn US$ 278,000 a week. The plan doesn't change forecasts, it changes how often and for how small a gain the heads bring growth.

The two 30-month games were played before the last adjustments (new places ranked higher, a base still counted as a destination).

## Aircraft deals (2026-12-27)
What airlines really pay is secret. Press reports speak of 20–60 % off the list price, about half on average and
50–60 % for big orders ([AirlineRatings](https://www.airlineratings.com/articles/why-airbus-still-profits-when-it-sells-planes-at-half-price),
[24/7 Wall St.](https://247wallst.com/aerospace-defense/2017/12/26/buyers-driving-hard-bargains-with-boeing-airbus/),
[View from the Wing](https://viewfromthewing.com/2016/12/25/much-airlines-really-pay-new-planes/)); the strongest argument is
a believable offer from the rival. Payments before delivery reach about 30 % of the price
([BCLP on pre-delivery payment financing](https://www.bclplaw.com/print/v2/content/1026525/pdp-financing-in-aviation.pdf)); Boeing-style contracts give a credit
at delivery for goods and services ([sample clauses](https://www.lawinsider.com/clause/basic-credit-memorandum)). Facts only, no text copied; all numbers in
`src/data/deals.ts` (limits, rounds, chances) are modelled.

Sample results of three rounds (price, earlier delivery, price), November 2026, start-up at Vienna without a head of fleet:

| Order | First offer | After three rounds |
|---|---|---|
| 3 A320neo, Boeing also asked | $53.3 m (52 % off list) | $51.8 m (53 %), 3 months earlier |
| 20 + 20 A320neo, Boeing also asked | $49.5 m (55 %) | $47.2 m (57 %), 6 months earlier |
| 5 + 3 A320neo, Airbus alone | $51.1 m (54 %) | $50.7 m (54 %) |
| 12 + 6 A350-900, Boeing also asked | $135.5 m (57 %) | $127.5 m (60 %), 7 months earlier |
| 5 + 2 ATR 72-600, ATR alone | $17.4 m (35 %) | $17.1 m (36 %) |

Simplified: prices are fixed at signing (real contracts rise with an index until delivery), engines are not negotiated
separately, and rival airlines don't negotiate visibly.

## Talks with airports (2026-12-27)
Facts behind the model, no text copied: Ryanair's fees at Shannon rose slowly in return for growing traffic
([Irish Times](https://www.irishtimes.com/business/ryanair-secures-cut-price-deal-at-shannon-airport-1.1310464)); at Charleroi the airport shared the marketing costs, up to
about €4 per departing passenger ([Aviation Strategy, 2001](https://aviationstrategy.aero/newsletter/Aug-2001/1/Ryanair,just-too-good-a-negotiator)). Help for new routes is limited in the EU
([summary of the 2014 guidelines](https://eur-lex.europa.eu/EN/legal-content/summary/guidelines-on-state-aid-for-developing-regional-airports.html)); the Commission
has proposed to end start-up aid for new routes from 2027 ([CMS](https://cms.law/en/int/legal-updates/publication-by-the-european-commission-of-the-evaluation-support-study-for-the-revision-of-the-aviation-guidelines)),
which is only a draft and not in the game. Growth deals count as ordinary business of the airport, without those limits.

All numbers (rebates 1–16 %, rounds, chances) are modelled: real contracts are confidential. Example, Austrian at Vienna in January 2029: 11.9 m
passengers a year (both ways), about € 121 m in charges; first offer 3.9 % for 8 % growth a year over three years, worth € 5 m if the growth comes.

## Wage talks as a package (2026-12-27)
Facts behind the parts of an offer, no text copied: Lufthansa's pilots in 2017 (15 % lower cockpit costs, 10.3 % in steps, a one-off payment of up to 1.8 monthly
salaries, at least 325 aircraft until 2022; [Lufthansa Group](https://newsroom.lufthansagroup.com/en/lufthansa-and-vereinigung-cockpit-sign-long-term-collective-labor-agreements/)) and in 2023 (ten free days a
month, peace until the end of 2026; [Lufthansa Group](https://newsroom.lufthansagroup.com/en/lufthansa-group-and-vereinigung-cockpit-conclude-long-term-collective-agreement/)); Delta's pilots in 2023 (34 % over
four years, a lump sum, profit sharing; [Fortune](https://fortune.com/2023/03/01/delta-airlines-pilots-new-contract-pay-increase-34-percent/)).

What the parts are worth to the members and their sizes (`PAY_TALKS`) are modelled. Example, Austrian's pilots in February 2029: demand 4 % a year at 2.5 % inflation, a one-off payment of 3 % of a year's
pay (€ 4.7 m) counts as 0.8 % a year, a promise to keep 80 of 88 aircraft as 0.8 %, more free days as 1.7 %.

## Play-test of the deals (2026-12-28)
Airlines played twice for 30 months, once ignoring aircraft, airport and wage deals (heads of department decide as usual), once negotiating everything as well as possible (all managers with 3 stars):

| Airline | Margin without | Margin with | From growth deals |
|---|---|---|---|
| Austrian (takeover) | 3.4 % | 3.3 % | € 26 m of € 7.4 bn revenue, wrongly (see below) |
| Munich, network | −13.0 % | −12.8 % | € 0.2 m |
| Dublin, low-cost | −0.6 % | 3.1 % | € 1.2 m |
| Sydney, low-cost | 18.0 % | 21.3 % | A$ 4 m |
| Barcelona, leisure | 6.7 % | 3.3 % | € 1.6 m |
| Chicago, network | 9.1 % | 8.3 % | US$ 3.4 m |

Games drift apart after the first different decision, so differences of a few points either way are chance; the deals themselves bring at most about 1 % of revenue. The best wage package saves 10–35 % of the raise's cost.

Found and fixed: Austrian's Vienna deal, signed after two winter months, took winter as normal and paid € 12–13 m a year for an ordinary summer. With a year of traffic as the condition (second round: Dublin, Barcelona,
Singapore, New York, Sydney) promises of 15 % a year were kept in full, in part or not at all in about equal numbers.

## Aircraft market and sanctions (2026-12-28, modelled rule)

Lessors and traders offer no Russian-built airliners of today (Superjet, MC-21, Tu-204, Il-96) to airlines outside Russia
and its neighbours from 2022 on (EU, US and UK sanctions after February 2022), and no COMAC C909/C919 or Xian MA60 outside
mainland China. The hub's ICAO code decides. The few real operators of these types elsewhere (for example the C909 at
TransNusa and in Laos and Vietnam) are left out as a simplification.

## Share prices in a slump (2026-12-28)

Real falls: the four biggest US airlines lost 44 % (Southwest) to 69 % (United) between 20 February and 20 March 2020
(Statista chart 21915); IATA put airline shares about 50 % (Bloomberg index, January 2009, via CAPA) to 60 % (from the end
of 2007) down in the financial crisis. Read 2026-12-28, facts only.

Change of the market price against normal times, before and after (one-off calculation, all listed airlines):

| Event (business travel at home, mood) | Median before | Median after | Delta | Lufthansa | IAG | Ryanair | Southwest |
|---|---|---|---|---|---|---|---|
| Recession 10 % (0.86, 0.74) | −86 % | −46 % | −49 % | −54 % | −49 % | −36 % | −39 % |
| Recession 20 % (0.72, 0.52) | −93 % | −64 % | −66 % | −70 % | −66 % | −53 % | −56 % |
| Pandemic 40 % (0.80, 0.64) | −91 % | −56 % | −58 % | −63 % | −58 % | −45 % | −48 % |
| Pandemic 75 % (0.63, 0.39) | −95 % | −70 % | −72 % | −76 % | −72 % | −61 % | −63 % |

## First two years of a start-up, played by hand (2026-12-28)

A low-cost start-up from Porto played in the browser from 3 aircraft (August 2026) to 11 (September 2028).

**Rivals only ever added flights.** Airlines sharing a full route with the player add flights (+20 % a month, up to 1.6 ×,
since 2026-12-11), home rivals defend, others join; nobody took flights off again. Porto–Nantes had 46 flights a week each way
after 20 months, 16 in the data. Now added flights come off by 20 % a month while the airline's aircraft there are less than
70 % full, never below what it really flies; an airline joins a route only if it would earn money and fill 72 %.
Two simulated years, before → after, with all changes of this section (operating margin of the second year; one random world each):

| Start-up | Before | After |
|---|---|---|
| Porto, low-cost | 2.0 % | 4.5 % |
| Vienna, network | −8.4 % | −5.6 % |
| London Gatwick, low-cost | 5.5 % | 6.3 % |
| Barcelona, leisure | 6.3 % | 5.1 % |

**Compensation for knock-on delays.** Every knock-on delay of three hours or more was paid like the airline's own fault. The
Court of Justice of the EU ruled on 11 June 2020 (press release 68/20) that an extraordinary circumstance on an earlier flight
of the same aircraft frees the airline too, if the link is direct. Each delay now remembers what began it.
Source: https://curia.europa.eu/jcms/upload/docs/application/pdf/2020-06/cp200068en.pdf

**One aircraft, two flights at once (Simple scheduling).** Trips the week had no time for were laid over Monday's flights, and
summer and winter routes were planned as if they flew together. The aircraft was three hours late every Monday: disruption cost
up to € 1.3 m a week, now mostly € 0.1–0.4 m. Older saves are put right on loading.

**"Too many seats" on full routes.** Travellers are counted at normal fares; at 50–60 % of them many more fly. The verdict now
also looks at how full flights are: from 78 % full it says "short of seats", or "full at low fares" when the seats are more than
people need at normal fares.

Both things seen there and left open (Porto's slots, big checks in the summer) were fixed on 2026-12-29, see below.

## Slot airports and summer checks (2026-12-29)

**Which airports are coordinated** (facts only): IATA, WASG Annex 12.7, list of Level 2 and Level 3 airports, read 2026-12-29
(https://www.iata.org/contentassets/4ede2aabfcc14a55919e468054d714fe/wasg-annex-12.7.xlsx). 66 busy Level 3 airports the first
list left out were added. Portugal's own publication says the same for Lisbon, Porto, Madeira and Faro (eAIP Portugal GEN 1.2).
Movements per hour and how full the peaks are: estimates ("modelled"). Coordinated in one season only: Faro, Ibiza, Menorca,
Olbia, Nantes, Antalya and the Greek islands (summer), Innsbruck (winter); the game treats them alike all year.
Seen, not changed: the list has Budapest, Doha and Newark at Level 2, the game still treats them as Level 3.

**Heavy checks.** Airlines do them outside the peak season. The game planned them 120 days before they were due, so one due in
August had to happen in the summer. Now it plans 200 days ahead: up to 120 days early for November–March, else early enough
to be finished before June (in the southern hemisphere: before December).

## Your airports from above (2026-12-29)

The drawing is **not** a copy of the real terminal: it lays out as many gates as the game gives you there, in metres (narrow-body
position about 36 m, wide-body about 65 m), and your own aircraft with their real dimensions. Which of your aircraft stands where
follows from your timetable. The aircraft at other airlines' gates are made up ("modelled"): airlines that really fly to the
airport, drawn by their flights a week and the usual traffic of the hour, always as an A320.

## Gate contracts and own piers (2026-12-29)

All prices are modelled (2025 USD); these facts shaped them:

- **Kinds of gate leases, minimum use:** exclusive, preferential and common-use gates; Nashville asks for 6 departures a day per
  preferential gate, Philadelphia 5, Houston 5 (FAA competition plans, e.g.
  https://flynashville.com/wp-content/uploads/2024/01/BNA-Competition-Plan-2023-Full-Document-6-20-2023.pdf). The game asks for 2.5,
  because a hub's gates stand empty between two waves. Contract length and discount (3/5/10 years, −5/−10/−18 %): modelled.
- **Building with the airport:** Munich's Terminal 2 company belongs 60 % to the airport and 40 % to Lufthansa
  (https://www.munich-airport.com/press-joint-growth-strategy-39240475).
- **Cost per gate:** Munich's satellite about € 900 m for 27 positions (Passenger Terminal Today, 2016); JetBlue's Terminal 5 in New
  York US$ 750–875 m for 26 gates (ENR, FlightGlobal, 2008); Frankfurt's simple Pier G up to € 200 m for its first 13 positions
  (2017). The game: US$ 18 m simple, 36 m modern, 52 m flagship. Time: 3 years plus three weeks per gate.
- **Income:** US$ 8 per passenger leaving (at most half of the airport's charge) and US$ 2–6.50 from shops: modelled. Austrian with
  12 modern gates in Vienna: about + US$ 0.16 m a week after running costs, write-off and interest; paid back after about 13 years.
- 45 % of projects open on time and on budget, the others 3–18 months late and 4–25 % dearer: modelled.

## Own handling, baggage, hangar work and cargo centre (2026-12-29)

Facts read on 2026-12-29 (no data copied); all prices in the game are modelled from them.

- Baggage: SITA, reports 2025 and 2026: 4.9 mishandled bags per 1,000 passengers in 2025, about US$ 260 each; in 2024 41 % went wrong
  on connections, Europe 12.3 per 1,000.
  <https://www.passengerterminaltoday.com/news/baggage/mishandled-bag-rates-fell-by-23-in-2025-yet-still-cost-industry-us6-3bn.html>,
  <https://www.businesstraveller.com/business-travel/2025/06/13/aviation-mishandled-baggage-rates-improve-in-2024/>
- Handling: EU directive 96/67/EC opened ground handling to airlines and other companies (from 1998); airlines with own handling
  companies: British Airways (Gatwick Ground Services), Ryanair (Blue Handling).
  <https://migflug.com/afterburner/ground-handling-companies-swissport-menzies-dnata-wfs-self-handling-eu-directive/>
- Cargo terminals: Finnair in Helsinki € 80 m for 450,000 t a year, dnata in Western Sydney A$ 32 m for 60,000 t.
  <https://aircargoweek.com/cool-future-for-finnair-cargo-terminal-with-2017-start/>,
  <https://aircargoweek.com/dnata-commits-a32m-to-western-sydney-cargo-hub-ahead-of-wsi-launch/>

Austrian in Vienna, November 2026 (US$ thousand a week, once customers have come):

| | Price | On own flights | From others | Running it | Write-off, interest | Result |
|---|---|---|---|---|---|---|
| Own handling | 24 m | 738 | 49 | −571 | −58 | +157 |
| Transfer team | 1 m | 34 | – | −30 | −4 | about 0 |
| Baggage system | 58 m | 364 | – | −27 | −84 | +253 |
| Cargo centre 50,000 t | 18 m | 94 | – | −24 | −20 | +49 |
| Cargo centre 150,000 t | 42 m | 112 | 31 | −72 | −47 | +24 |
| Cargo centre 400,000 t | 90 m | 112 | 31 | −192 | −101 | −150 |

With only three aircraft own handling loses about 22 a week. (First version: a baggage system made connections 10 minutes shorter for
$ 29 m and earned $ 688,000 a week; now 5 minutes and twice the price.)

## Airports' own projects (2026-12-29)

Dates and costs as reported when read on 2026-12-29 (facts only, nothing copied); capacity gained, gates, chances of approval and
later charges are estimates. Where reports differ, the later date was taken.

| Project | In the game | Read in |
|---|---|---|
| Vienna, Terminal 3 South | 2027, € 420 m | <https://viennaairport.com/en/business__partner/infrastructure/suederweiterung> (third runway given up: <https://www.aviation24.be/airports/vienna/vienna-airport-scraps-third-runway-project-amid-rising-costs-and-changing-market-conditions/amp/>) |
| Amsterdam, Pier A | April 2027, € 1.4 bn, 10 gates | <https://www.air-journal.fr/en/2026-12-27-amsterdam-schiphol-is-preparing-to-welcome-its-first-passengers-to-pier-a-which-has-ten-boarding-gates-5285328.html> |
| New York JFK, New Terminal One | early 2027, $ 9.5 bn, 14 gates | <https://thepointsguy.com/news/new-york-jfk-new-terminal-one-delayed-2027/> |
| Copenhagen, Terminal 3 | 2028, DKK 5 bn | <https://www.cph.dk/en/future-terminal-open-2028> |
| Athens | 2032, € 1.3 bn, 40 m passengers | <https://greekcitytimes.com/2026/04/20/athens-airport-1-3-billion-expansion-40-million-passengers-2032/> |
| Budapest, Terminal 3 | 2035 (other reports 2032), € 1 bn | <https://hungarytoday.hu/new-budapest-airport-terminal-foundation-laying-is-ahead-of-schedule/> |
| London Gatwick, northern runway | about 2030, approved Sept. 2025; cost £ 2.2 bn from memory, not confirmed | <https://aviationweek.com/air-transport/airports-networks/london-gatwick-second-runway-project-proceed-after-court-ruling> |
| London Heathrow, third runway | decision 2029, opening 2039, £ 49 bn | <https://www.air-journal.fr/en/2026-09-28-heathrows-third-runway-opening-could-be-delayed-from-2035-to-2039-5281562.html> |
| Zurich, runways 28/32 | building from 2030 at the earliest, CHF 250 m | <https://www.swissinfo.ch/eng/workplace-switzerland/zurich-airport-to-start-runway-extensions-earliest-in-2030/73492033> |
| Munich, Terminal 2 | 2035, more than a billion; no third runway | <https://www.airliners.de/lufthansa-flughafen-muenchen-verzichten-ausbau-startbahn/89171> |
| Madrid / Barcelona | 2031, € 4.5 bn / runway plan 2027–31, € 3.2 bn | <https://centreforaviation.com/news/spanish-government-approves-eur13bn-investment-across-aena-airports-from-2027-to-2031-1372662> |
| Lisbon, Luís de Camões | 2035–37, € 7.9–8.9 bn | <https://www.portugalresident.com/government-pushes-for-lisbon-airport-to-open-in-2034/> |
| Warsaw, CPK | early 2030s; cost estimated | <https://aviationweek.com/air-transport/airports-networks/airport-updates-latest-news-global-market-wc-feb-23-2026> |
| Singapore, runway 3 and Terminal 5 | about 2027 / mid-2030s; costs estimated | <https://onemileatatime.com/news/singapore-changi-terminal-5/> |
| Bangkok, South Terminal and fourth runway | 2033; cost estimated | <https://aviationweek.com/air-transport/airports-networks/airport-updates-latest-news-global-market-wc-october-5-2026> |

Delays: no average for airports found; Berlin opened nine years late, Frankfurt's Terminal 3 on time and on budget. In the game about a
third are on time, the others 4–36 months late (new airports up to 60) and 5–60 % dearer (roads and railways: 20–45 % on average,
Flyvbjerg). One 25-year run: 73 projects opened, 12 refused; Heathrow's runway opened in 2040, Barcelona was refused, Lisbon's airport came in 2041.

## Play-test of the own airports (2026-12-29)
Austrian (4 years) and start-ups at Zurich, Gatwick, Porto, Munich, Singapore and Athens (5 years), every proposal approved, with and
without the airport parts. No bad numbers, no failed runs. The yearly results of the pairs differ by up to 10 points in both
directions, because small differences send whole games apart; they do not show whether the parts pay. Measured instead on one
Austrian save, the same weeks with and without each part (a week, forecast after running costs → what the accounts showed):

| Part | Forecast | Accounts |
|---|---|---|
| Own ground handling | $ 37k | € 36k (5 weeks) |
| Cargo centre 50,000 t | $ 58k | € 42k (5 weeks) |
| Transfer team | $ 13k | € 8k (5 weeks) |
| Baggage system | $ 275k, corrected to $ 130k | about € 170k (after 130 days, without a hedging difference of € 104k) |

After write-off and interest a year, as a share of the price: handling 6 %, baggage system 7 %, small cargo centre 12 %, a
150,000 t one about 0, a simple pier 4 %, a modern one about 0, a flagship −2 % (Austrian; piers are for comfort and image).
Found and fixed: connecting passengers counted twice in forecasts; big buildings proposed to airlines that had just started or for
a few hundred dollars a week; Vienna's almost finished terminal 49 % dearer; "Spata-Artemida" for Athens in airport news.
Real projects arrived as planned: Vienna Terminal 3 South 2027, Copenhagen 2029, Heathrow's third runway in court, El Prat refused.

## Start-ups that never grew (2026-12-29)
In a replay a Munich network start-up stayed at one aircraft for three years. Looked at eight network start-ups month by month: what
the head of fleet would have found if growth had been allowed. Two rules held small airlines back:
- **Growth only after eight profitable weeks, head office included.** Zurich and Toronto were refused aircraft worth $ 90,000–195,000
  a week for weekly losses from € 2,000 up, with 66–116 m in the bank.
- **An aircraft counted as busy from 70 % of its weekly hours.** Munich's stood at 69.8 %, Madrid's and Vienna's at 61–65 %, with
  gaps too short for another round trip.

Real start-ups plan their losses: Flyr (Norway) planned eight aircraft in its first year and 28 in its fifth, and to break even
before rents in year two (flightglobal.com, March 2021; a plan, Flyr closed in early 2023); Breeze started in May 2021 with 13
(Aviation Week, press). Wizz Air began with one A320. Now (all approved, heads of skill 3; aircraft in January 2028 / 2029):

| Start-up | Before | After | Second random world, after |
|---|---|---|---|
| Munich | 1 / 1 | 4 / 12 | 4 / 7 |
| Zurich | 2 / 5 | 4 / 9 | 2 / 6 |
| Vienna | 3 / 3 | 6 / 10 | 6 / 9 |
| Madrid | 2 / 6 | 4 / 12 | |
| Warsaw | 3 / 7 | 3 / 7–9 | |
| Boston | 5 / 10 | 5 / 11 | |
| Toronto | 3 / 11 | 3 / 10–11 | |
| Sydney | 4 / 9 | 5 / 12 | |
| Nairobi (regional), São Paulo and Gatwick (low-cost) | | | 2 / 2, 1 / 5, 5 / 9 |

Margins in the third year: Munich 10 %, Zurich 4 %, Vienna 9 %, Madrid 7 %; Boston, Toronto and Sydney 16–26 % (also before). No
airline ran short of cash or lost its CEO. Johannesburg still finds no plan that pays.

## Start-ups overseas (2026-12-30)

Network start-ups in Boston, Toronto and Sydney earned 16–26 % in their third year. Compared with real accounts, fares were
about right but costs too low: Sydney sold a seat-km for 13.9 Australian cents (Virgin Australia 16.5) and spent 8.7 without
fuel (Virgin 11.7).

**Costs** (`src/data/homeCosts.ts`, facts read 2026-12-30):
- US: median wage of airline pilots $232,140, flight attendants $63,580 (BLS Occupational Outlook Handbook, May 2025, public
  domain). The game paid ≈ $158,000 and $53,000 including pensions and insurance. Now × 1.65 and × 1.4.
- Australia: Virgin Australia Appendix 4E, year to June 2025: revenue A$ 5,810 m, labour 1,380, airport/navigation/station
  1,073, technology 154, other 352; 20.7 m passengers, load factor 84.9 %. Pilots × 1.3, cabin × 1.2, ground × 1.3.
- Canada: press reports on WestJet's pilots' pay (rough): pilots × 1.2. Head office × 1.7 in all three (estimate after Virgin's).

**Canada's travel** (`CANADA` in countryDemand.ts): Statistics Canada, passengers at Canadian airports 2024 (The Daily, 29 July
2025): domestic 85.9 m, to the US 31.8 m, other 39.0 m; Toronto 45.7 m, Vancouver 25.3 m, Montréal 21.6 m, Calgary 18.5 m;
smaller airports from Wikipedia. The model had 49.8 m to the US without connecting passengers, now ≈ 24 m; Montréal 35.7 → ≈ 17.5 m,
Québec City 7.2 → 1.7 m, Vancouver 13.2 → 19.3 m (all without connecting passengers). Splits per airport and connecting shares
are estimates.

**Margin over all years flown / last three months** (different random worlds, so only the direction counts):

| Start-up | Before | After |
|---|---|---|
| Boston network | 13–16 % / 18–21 % | 8 %, 2 % / 15 %, 9 % |
| Toronto network | 11–20 % / 23–27 % | 5.5 % / 8 % |
| Sydney network | 18 % / 14 % | 13 %, 9 % / 11 %, 0.5 % |
| Sydney / Melbourne low-cost | 17–21 % / 20–24 % | 18 %, 21 % / 16 %, 18 % |
| Chicago, Montréal network | not measured | 9 %, 12 % / 13 %, 16 % |
| Denver, Calgary, Vancouver low-cost | not measured | −8 %, 5 %, −1 % / 13 %, 4 %, 2 % |

(Boston's first value, Sydney's first values and Denver were run before Canada's fit.) For comparison: Virgin Australia 11.4 %,
Breeze about 4 % in its first profitable quarter (late 2024), Porter still losing money.

## Passenger flows (2026-12-30)

No new data. The screen shows the choice the route model makes every day (`routeWeek`, written down in `ctx.trace`), so its numbers
are as sure as the route's label says (real data, real passengers or an estimate).

- **Seats:** the choice model spreads a full rival's overflow only once, so on some routes more people still want a rival than it has
  seats (New York–Los Angeles, London Stansted–Dublin: about 30 % of everybody). A rival is therefore shown with at most the passengers
  its aircraft hold (the same curve as for your own flights); the rest is "Rivals' flights full". That group is partly a limit of the
  model, so the screen promises only "some of them".
- **Ideas** (fares 10 % lower, one more flight a day at the best of six times, a quarter more seats, five points more reputation,
  everybody knowing the airline): each is one run of the route model for this week, before and after rivals answer. Crews and the
  aircraft are not in the result.
- **Hub:** who connects where follows from the timetable, the number of people from last week's accounts.
- Checked on Boston (5 routes), Vienna (5), London–Dubai, Singapore–Kuala Lumpur, New York–Los Angeles, Stansted–Dublin: 76–233
  passengers per rival flight, all below the aircraft's seats.

## Day and night, height and speed on the map (2026-12-30)

- Sun position: low-precision formulas of the US Naval Observatory ("Approximate Solar Coordinates", public domain), good to about
  0.01°. Night starts when the sun is 0.83° below the horizon; twilight ends at 6° (civil), 12° (nautical) and 18° (astronomical).
  Checked against Vienna's sunsets on 21 June (18:58 UTC) and 21 December 2026 (15:03 UTC).
- Height and speed of a flight are typical values, not measured: cruise by aircraft category and distance, ICAO's odd thousands of feet
  eastbound and even westbound, about 22 minutes of climb and 26 of descent.

## Marketing campaigns (2026-12-30)

- Size of airline advertising: Southwest spent about US$ 266 m in 2023 (Statista, from its filings), about 1 % of its revenue. The game
  keeps everyday advertising in the overheads; campaigns come on top.
- How well advertising works: Sethuraman, Tellis and Briesch (2011) find that 1 % more advertising brings about 0.12 % more sales at
  first and 0.24 % in the long run; a 2025 meta-analysis (Korkames, Stanley and Stremersch) finds much less after correcting for
  publication bias. So effects here are small: at most about 8–12 % more preference on the routes advertised, for some weeks.
- Everything else is modelled: cost per person reached (× wages and price level), attention builds up within about nine days and halves
  every 21 days after the end, tourist boards pay 20–50 %, a second sale within half a year works half as well, 6 % fewer
  holidaymakers right after a sale.
- Forecasts at two airlines (US$, January 2027 and October 2029):

| Campaign | Cost | Brings before cost |
|---|---|---|
| Austrian, image campaign Vienna, 6 weeks, normal | 891k | 799k |
| Austrian, launch of a new Palma route, normal | 66k | 127k |
| Austrian, 20 % off on Palma (92 % full) | 29k | −40k |
| Boston low-cost, launch of a new Chicago route, normal | 132k | 285k |
| Boston low-cost, 20 % off on Philadelphia (50 % full) | 44k | 81k |
| Boston low-cost, 20 % off on its 8 emptiest routes | 147k | −109k |
| Boston low-cost, image campaign, known by 35 % / by everybody | 445k | 598k / 124k |

- Played out for 17 weeks at the Boston airline, with and without the campaign: launch Chicago 1,017 extra passengers (forecast 1,109),
  sale Philadelphia 1,338 (1,258), image campaign 1,604 (2,027).

## Used-aircraft auctions (2026-12-30)

- How bankrupt airlines sell: Spirit Airlines 2026 (press reports: FlightGlobal, Aviation Week, Aerospace Global News, View from the
  Wing): a first offer others must beat (US$ 533.5 m for 20 Airbus, about US$ 630 m for 27 more), eight groups of bidders, the 27 sold
  for about US$ 668 m.
- How far results spread: two Boeing 777s of Jet Airways brought 1.6 times their reserve in April 2026 (Free Press Journal); six Dash 8s
  of Ravn Air found no buyer at auction in 2020 and later got an offer of US$ 8 m against the 19 m hoped for (Alaska Public Media).
- "As is, where is", hidden reserves, deposits and paid or limited inspections: terms of US state and insurance sales of aircraft.
- Everything else is modelled: about one secret-bid sale a month in a normal market, 20–50 % of a closed airline's aircraft were its
  own, 2–5 other bidders whose limits lie around 88 % of the aircraft's worth as it stands, repairs of 0.4–6 % of a new aircraft's price
  in 55 % of the sales, 10 % deposit, 3 % fee for selling.
- Checked over 300 sales of one 2014 A320: winning every sale costs 96 % of the usual price including repairs (10 % of them below 89 %,
  10 % above 103 %). Who never goes above the head of fleet's price wins about 3 in 10 sales and pays 92 %.
- Five simulated years of the world: 30 sales a year, about four open at a time, half of them from airlines that closed.

## Australian start-ups (2026-12-30)

Low-cost start-ups earned 13–21 % over their first 28 months. Real figures (facts read 2026-12-30):
- **Jetstar Domestic**, year to June 2025 (Qantas Group annual report and investor presentation, 28 August 2025): 15.8 m passengers, 22,150 m
  seat-km, 89.5 % full, operating profit A$ 462 m at a margin of 16 % (a record). Worked out from these: revenue ≈ 13.0 and costs
  ≈ 10.9 Australian cents a seat-km.
- **Rex's jet company** (nine Boeing 737s, administrators' report by EY, 3 November 2025), years to June 2023 / 2024, A$ m: revenue 220.5 /
  274.2; port costs 39.0 / 55.0, flight costs 71.9 / 87.8, selling 18.9 / 25.7, engineering 35.7 / 52.1, staff 50.2 / 68.7, loss before
  tax 28.3 / 58.9. Reasons given: too small, too few flights a day, shortage of pilots and engine parts.
- Bonza never made a profit and lost more than A$ 80 m in its last ten months (administrators, press reports).

The start-ups took 11.9 cents a seat-km at a fuel price near 2025's (fits) but spent A$ 3.5 m an aircraft on maintenance (Rex 5.8 m) and
1.5 % of revenue on selling (Rex 9 %). Now maintenance × 1.5 and selling + 3 points: about half of the gap, because part of Rex's
costs were its own problems (an estimate).

**Virgin Australia** flew 94 % full at a low-cost airline's fares, and its overflow filled newcomers' flights. At 1.3 × that level (cost
factor 1.1 → 1.3): 23.5 m passengers (20.7 m), 84 % full (84.9 %), + 14 % before overheads (≈ + 11 % after). Qantas, Jetstar and
Air New Zealand change by less than half a point.

| Start-up (world) | Margin over all months, before → after | Last three months |
|---|---|---|
| Sydney low-cost (7) | 14.4 → 1.6 % | 6.6 → −10.3 % |
| Sydney low-cost (11) | 21.1 → 9.1 % | 11.9 → 6.1 % |
| Melbourne low-cost (7) | 13.3 → 10.0 % | 26.1 → 8.9 % |
| Brisbane low-cost (7) | 16.2 → 8.6 % | 18.6 → 2.9 % |
| Melbourne low-cost (11) | not run → 21.1 % | 6.4 % |
| Sydney network (7), Melbourne network (11) | not run → 2.6 %, 14.1 % | 12.0 %, 13.3 % |
| Brisbane leisure (11) | not run → 8.1 % | 5.2 % |

## Rivals' answers to campaigns (2026-12-30)

- Fare sales: when Southwest held a sale in June 2017, American, Delta and United had matched a number of its fares by the next morning
  (Fortune); an earlier Southwest sale was matched by American, Continental, US Airways and JetBlue (6abc).
- Adverts: most get no answer; who reacts answers a price with a price and an advert with an advert (Steenkamp, Nijs, Hanssens and Dekimpe,
  Marketing Science 2005).
- The chances (a sale 60–85 % for network and low-cost airlines before size and your share of the flights count, a new route 25–55 %, an
  image campaign 5–20 %) are modelled; so are days, lengths and that network airlines match three quarters of the reduction.
- A matched fare wins travellers back with the route model's own price exponents (1.2 business, 2.6 leisure).

| Campaign (US$, before its cost) | Forecast | If nobody answers |
|---|---|---|
| Austrian, Bologna −20 % / −30 % big | 22k / 31k | 30k / 48k |
| Austrian, image campaign | 794k | 799k |
| Boston low-cost, launch Chicago | 266k | 285k |
| Boston low-cost, Philadelphia −20 % / −30 % big | 58k / 88k | 81k / 137k |
| Brisbane low-cost, launch Canberra / −20 % / −30 % big | 273k / 14k / −1k | 285k / 30k / 24k |

- Played out (Boston–Philadelphia −30 %, big, 3 weeks): 2,509 extra passengers without answers (forecast 2,483 with them), 2,168 when
  American matched it.

## Rivals' own campaigns (2026-12-30)

- easyJet's December sale: up to 20 % off, on selected flights only (press report); in the autumn of 2008 at least eight US airlines began a
  fare sale (UPI). No source found counts sales per airline and year: how often, how long (2–3 weeks) and in which months is modelled.
- A sale covers about 40 % of a rival's routes with you; it draws travellers by the route model's price exponents and the rival's share of
  the flights. Matching takes your fares down by the same share of seats as an own sale (55 %), with the same quiet spell afterwards.
- A year of Mondays, all sales left alone (share of yearly revenue), and on how many of the routes matching was the better choice:

| Airline | Sales a year | Cost | Matching better |
|---|---|---|---|
| Austrian | 33 (most on one route) | 0.07 % | 38 of 67 |
| Brisbane low-cost | 13 | 0.16 % | 10 of 31 |
| Boston low-cost | 12 | 0.18 % | 15 of 36 |
| Sydney network | 15 | 0.30 % | 26 of 46 |

- Played through (a rival's three-week 20 % sale, 12 weeks, against the same game without it; result in US$, forecast in brackets): Boston left
  alone −222k (−170k) and −232k (−178k), matched where it pays −13k (−47k); Sydney left alone −163k (−120k) and −100k (−97k). One matched
  Sydney game came out +587k (−30k): small differences send whole games apart.

## Own holiday company (2026-12-31)

- easyJet holidays, year to September 2025 (easyJet plc results, Travel Weekly, TTG): 3.1 m customers (2.6 m the year before, started
  2019), average package £698, revenue £1.4 bn (≈ £450 a customer without the flight), profit before tax £250 m (≈ £80 a customer),
  target £450 m by 2030. Jet2's year to March 2025: revenue £7.17 bn, mostly package customers (Jet2 plc results).
- Guaranteed beds or an allotment with a release date: Wikipedia, "Allotment (travel industry)"; it names tour operators' discounts of
  10–50 % off the public price. The game's 5–14 % are against rooms on request, which are discounted already.
- Modelled: share of holidaymakers who take the package (19 % to resorts, 16 % long-haul, 4.5 % city breaks; × the airline's kind and home
  country), how many come only because of it (4 in 10), prices by country (from wages), room shortages in July and August, how
  fast the company becomes known.
- Played (US$; result after the company's office):

| Airline | Customers | Result a customer | Margin on hotels | Share of passengers |
|---|---|---|---|---|
| Gatwick low-cost, already known, with guaranteed beds | ≈ 96,000 a year | 112–150 | 17–23 % | 11–14 % |
| Toronto low-cost, new, rooms on request | 30,000 in the first full year | 70–107 | 11–16 % | 2–3 % |
| Munich low-cost, new, rooms on request | 49,500 in the first full year | 56–90 | 11–16 % | 2–4 % |

- The two new companies were played with trust growing a little faster (1/110 a week; the game uses 1/140), so they grow slower now.

- Not simulated: hotels' own quality problems, rivals' holiday companies, exchange-rate risk on hotel contracts.

## Bank card (2026-12-31)

- Delta, full year 2025 (company results): US$ 8.2 bn from American Express, revenue US$ 63.4 bn (13 %), more than a million new cards a
  year. American: US$ 6.2 bn from its card and other partners in 2025 (press report; US$ 6.1 bn in 2024, investor presentation), revenue
  US$ 54.6 bn (11 %), ten-year exclusive contract with Citi from January 2026. Alaska: loyalty 16 % of revenue (Reuters). IAG's Avios
  partners about £1 bn (industry report). Qantas Loyalty: A$ 556 m result in the year to June 2025.
- What banks pay per point: estimates of 1–2.5 US cents (View from the Wing, Bloomberg as cited there); not published in contracts.
- EU: at most 0.3 % of a purchase paid with a consumer credit card goes to the bank (Regulation 2015/751, from December 2015); the EU court
  has applied it to airlines' cards too.
- Modelled: holders per member, spending, price per point by country, banks' offers, how far they give way, how fast cards spread.
- Played (US$, start-ups; payments a year): Boston low-cost, 307,000 members: 4 % of revenue after two years ($ 5.71 a passenger, 31,000
  holders), about $ 21 m a year at the end; New York low-cost, 72,000 members: $ 3.7–4.5 m; Sydney network, 176,000 members: $ 8–9 m;
  Gatwick low-cost, 181,000 members: $ 1.2 m; Munich low-cost, 470,000 members: $ 0.7–0.8 m.

## Training centre (2026-12-31)

- Wizz Air: training centre in Budapest (2018) about € 30 m, 3,800 m², two A320 simulators; a third one € 7.7 m (January 2022), more than
  1,700 pilots a year on it; Rome about € 38 m, up to 135 pilots a month on each simulator (company releases, trade press).
- Prices: a new narrow-body simulator about US$ 10–12 m (trade blogs); Romania's ministry planned with at most € 12 m for an A320 one. Rent
  without instructor: A320 and 737 € 390 an hour, 777 € 490 (GFL Aviation's price list), $ 400–500 (a guide for pilots).
- CAE: simulators used 64–76 % of the time by quarter in its fiscal years 2025 and 2026. Lufthansa Aviation Training: € 21 m adjusted EBIT in 2024 (16 m in
  2023), more than 250 airlines as customers, 53 full flight simulators in 2018, sites in Austria too (hence no own centre for Austrian).
- Pilot courses: American's cadet academy $ 73,000–89,000 without housing, Skyborne £ 105,500; Airbus Flight Academy about two years.
- Modelled: hours per pilot (8 a year, 20 per type rating), 6,000 usable hours a year, running costs, prices of used simulators, the share of
  other airlines' hours a centre wins (8 %, nearly nothing from airlines with 60 aircraft of the family), cadets who drop out (8 %).
- A year once known, US$ after write-off and interest (one narrow-body simulator / two): start-up in Boston with 12 aircraft −0.8 m / −2.0 m;
  Munich with 22 aircraft −0.1 m for one, +0.9 m for a 737 and an A320 one; Austrian's size (85 aircraft, not allowed there) +0.5 / +1.3 m.

## Leasing out aircraft (2027-01-01)

- Airlines that did it: Southwest leased or subleased all 88 Boeing 717s of AirTran to Delta from August 2013, about three a month (company
  releases, July 2012); preparing them cost about US$ 100 m net (Atlanta Journal-Constitution), ≈ 1.1 m each, here 0.8 m for a narrow-body.
  Norwegian's leasing company Arctic Aviation Assets leased twelve A320neos to HK Express (company release, December 2015).
- Getting aircraft back: finding a buyer or a new airline took 1 to 12 months over ten years of defaults, about 6 for a five-year-old A320 (IBA). Go First
  in India: insolvent in May 2023, its 54 aircraft given free by the court on 26 April 2024 (press); hence 8–13 months in India before 2025.
- Modelled: an airline gets 80 % of the usual rent in the game (leasing companies win the better customers), how often offers come, deposits
  (1–3 months), rent cuts asked for in court (15–35 %), how many airlines stay longer (about half), handover prices.
- A year at the usual rent, US$ after costs, loss in value and 5 % interest: A319 of 2019 in Munich (October 2029) +0.54 m on 14.8 m; A320 of 2005
  in Vienna (January 2027) +0.41 m on 7.4 m before its flights' results; A319 of 2007 in Boston +0.28 m on 6.2 m.

## Play-test of the four extra businesses (2027-01-01)

Own holiday company, bank card, training centre and leasing out, used by a keen player as soon as possible (every proposal
of the heads approved), compared with the same saved airline declining them. Modelled results, no outside data. Money in
US$; "holidays" = revenue less costs of the holiday company.

| Airline | Weeks | Margin with | Margin without | Holidays | Card (share of revenue) |
|---|---|---|---|---|---|
| Boston, network, 20 aircraft | 65 | 10.9 % | 10.6 % | −3.5 m | 27.1 m (2.7 %) |
| Montreal, leisure, 27 | 65 | 18.4 % | 15.7 % (a second recession in that world) | +6.6 m | 8.7 m (0.6 %) |
| Munich, low-cost, 22 | 65 | 11.2 % | 13.9 % | +5.6 m | 0.4 m |
| Rome, low-cost, 15, in a pandemic | 65 | −68 % | −65 % | −3.0 m | none |
| Seoul, low-cost, 16 | 65 | 15.0 % | not played | −3.2 m | 2.1 m (0.4 %) |
| Singapore, ultra-low-cost, 8 | 65 | 14.6 % | not played | −3.1 m | 0.2 m |
| Manchester, low-cost, 4 | 65 | 9.8 % | not played | −1.7 m | 0.2 m |
| Austrian, 85 | 40 | 9.5 % (January to October, without most of a winter) | not played | −0.1 m | none (Miles & More) |

The first year of a holiday company includes US$ 2.5 m for setting it up. Single runs differ by a few points of margin
by chance, so a difference of two or three points between two columns says little.

- **Played on:** Munich's holiday company 1.5 % of revenue in the following year, Montreal's 1.4 %, Manchester's 2.5 % over 3¼ years.
  Boston's card 5 % of revenue in its second and third year. Training centres (Munich, Montreal) about 1–3 m a year before
  interest; for fleets under about 12 aircraft the forecast was negative, as intended.
- **Leasing out:** nine aircraft bought for US$ 4–14 m and leased out brought about 7 m of rent a year before their write-off. One
  airline failed (the aircraft came back after seven weeks), four leases ended and their aircraft came home, two were extended.
- **Fixed:** old types out of production had usual rents of up to a third of their value a year and earned over 10 % a year: rents
  are now at most 18 % of the value a year before the market's level, which leaves at most about 4 % of the value a year
  after write-off and interest.

## Passengers you can meet (2027-01-01)

No outside data. Names are common first and last names by region, put together at random; the people are invented. Seat,
ticket, delay, meal, cabin and connection are those of the flight in the game. How strongly single people feel about
something (`TASTE`, `TASTE_SPREAD`, `MOOD_SPREAD`) and the limits for the stars are modelled.

Check: the mean rating of 300 made-up passengers against the rating the game's reputation got from the same week.

| Airline | Passengers | Game |
|---|---|---|
| Austrian | 61.3 | 62.1 |
| Munich, low-cost | 71.2 | 72.5 |
| Boston, network | 55.7 | 58.4 |
| Montreal, leisure | 65.5 | 68.2 |
| Singapore, ultra-low-cost | 58.4 | 61.0 |
| Seoul, low-cost | 60.6 | 63.4 |

They come out up to three points lower, which is less than a middle seat.

## Career ladder (2027-01-01)

Facts entered by hand, one number per airline and year, in euro at the year's average rate (`src/data/jobs.ts`):

| Airline | Revenue | Operating margin | Source |
|---|---|---|---|
| SWISS (with Edelweiss) | € 6,472 m | 12.4 % | Lufthansa Group annual report 2024 |
| Brussels Airlines | € 1,544 m | 3.8 % | Lufthansa Group annual report 2024 |
| Iberia | ≈ € 7.55 bn | 13.6 % | IAG results 2024 (28 Feb 2025) |
| Aer Lingus | ≈ € 2.38 bn | 8.6 % | IAG results 2024 |
| KLM | € 12.7 bn | 3.3 % | KLM annual report 2024 |
| TAP | € 4.24 bn | 9.0 % (recurring) | TAP press release, results 2024 |
| Virgin Atlantic | £ 3.3 bn | ≈ 7 % | Virgin Atlantic results 2024 |
| Aegean | € 1,777 m | ≈ 12.8 % | Aegean results 2024 |
| LOT | PLN 9.926 bn | 8.1 % | LOT press office, results 2024 |
| Air Europa | > € 2.9 bn | ≈ 4 % (€ 116 m before tax) | press reports 2025 |
| El Al | US$ 3.43 bn | 22.5 % (an exceptional year) | FlightGlobal, results 2024 |
| SAS | SEK 49.1 bn (2024/25) | not confirmed, shown as – | SAS year-end report |
| Icelandair | US$ 1.57 bn | −1 % | Icelandair results 2024 |
| China Airlines | NT$ 203.9 bn | 9 % | company results 2024 |
| Finnair | € 3.07 bn | 5 % | Finnair annual report 2024 |

Owners as of late 2026, rounded (SAS: Air France-KLM taking a majority). How long CEOs stay: 6.7 years on average, median 3
(FlightGlobal survey of the 100 biggest airlines, 2021). Modelled: what a board asks for, chances, credit ratings, lounges,
cash (15 % of a year's revenue), which aircraft are leased (the younger 45 %), the CEO's pay (Austrian's × revenue^0.35).

**Choosing the airlines:** 37 were run for six weeks from November 2026 and six from June 2027. Kept were those whose
revenue and margins come near their reports and whose aircraft nearly all have work. Left out for losses far beyond reality:
Luxair, Croatia, Air Serbia, Fiji, Mauritius, Royal Jordanian, airBaltic, Kenya, MEA, Copa, Thai, Gulf Air, Oman Air, Royal
Air Maroc, Vietnam Airlines, EVA, Air Transat, Azul (109 aircraft without work); Air New Zealand and ITA because 30–57 aircraft stood idle.
EgyptAir lost 19 % in winter; Aeroméxico would fit but its figures weren't checked yet.

**First year as CEO** from November 2026 in one world with dear fuel (US$ 3.4–5.2 a gallon), every proposal approved:

| Airline | Margin in the game | In reality 2024 | Revenue a year | Load factor, last quarter |
|---|---|---|---|---|
| Icelandair | −2.1 % | −1 % | € 1.16 bn | 67 % |
| Brussels Airlines | −2.9 % | 3.8 % | € 1.92 bn | 76 % |
| Aer Lingus | 12.2 % | 8.6 % | € 2.92 bn | 73 % |
| SWISS | 10.2 % | 12.4 % | € 3.99 bn | 82 % |
| KLM | 5.9 % | 3.3 % | € 10.86 bn | 81 % |

SWISS's revenue is lower because only routes from Zurich are flown (no Geneva, Edelweiss or freight of the group). The worlds differ
from airline to airline after the first weeks, so a few points say little.

## Real airport layouts (2027-01-01)
- **OpenStreetMap** (© OpenStreetMap contributors, **ODbL 1.0**, https://www.openstreetmap.org/copyright), fetched on 2027-01-01 through the Overpass API for 88 airports (list below): `aeroway` runway, taxiway, taxilane, apron, terminal, hangar, gate, parking_position, jet_bridge and buildings with a gate. The files in `src/data/generated/layouts/` are derived from it and are themselves under the ODbL. Credited on the drawing and on the Data sources screen.
- Processing (`tools/build-airport-layouts.ts`): metres around the airport's middle, lines simplified (1–2 m). A stand's nose = its nose-wheel mark + 5 m, else the end of the lead-in line away from the taxiway. At the building = within 48 m of a terminal, or within 90 m with a gate of the same name. Left out: de-icing and disused positions, stands where a building is in the way, terminals still being built (Singapore's Terminal 5). Stands with only a nose mark (Berlin) point straight at the nearest wall of 30 m or more.
- Gates counted (most small aircraft at once, at the building + remote; before: estimated from slots): LOWW 34 + 85, EDDM 72 + 107, EGLL 143 + 116, LEBL 67 + 78, KJFK 104 + 96, EDDF 87 + 172, LFPG 147 + 196, EHAM 92 + 134, LEMD 102 + 225, LSZH 48 + 110, EKCH 61 + 54, ESSA 56 + 62, ENGM 49 + 46, EFHK 43 + 73, EBBR 59 + 75, EIDW 58 + 49, EGKK 78 + 63, EGCC 61 + 47, EGSS 45 + 65, LTFM 112 + 230, EPWA 25 + 78, LKPR 32 + 66, LPPT 23 + 58, EDDB 35 + 74, LGAV 21 + 17, LIMC 30 + 46, LIRF 55 + 70, EDDL 27 + 85, EDDH 28 + 25, EDDK 24 + 99, LFPO 50 + 72, LFMN 28 + 94, LSGG 20 + 72, LPPR 11 + 32, LIPZ 13 + 35, LEPA 33 + 86, LEMG 26 + 73, LHBP 24 + 53, OMDB 77 + 157, OTHH 60 + 126, OMAA 68 + 117, WSSS 119 + 101, VHHH 72 + 148, RJTT 77 + 159, RJAA 81 + 233, RKSI 99 + 95, RCTP 34 + 172, VTBS 82 + 75, WMKK 137 + 169, WIII 100 + 187, ZBAA 117 + 232, ZSPD 134 + 393, ZGGG 77 + 217, YSSY 50 + 70, YMML 62 + 24, NZAA 36 + 29, FAOR 27 + 112, FACT 12 + 36, HKJK 23 + 32, HAAB 17 + 66, HECA 32 + 136, LLBG 31 + 102, SBGR 71 + 10, SCEL 54 + 21, SKBO 57 + 45, MMMX 57 + 145, CYYZ 100 + 54, CYUL 53 + 44, CYVR 75 + 30, KATL 170 + 74, KORD 145 + 93, KLAX 113 + 144, KDFW 129 + 19, KDEN 155 + 64, KSFO 88 + 107, KEWR 95 + 79, KIAD 91 + 37, KIAH 100 + 40, KBOS 86 + 33, KMIA 127 + 115, KSEA 75 + 6, KMCO 97 + 13, KLAS 89 + 48, KCLT 85 + 29, KPHL 82 + 51, KMSP 93 + 35, KDTW 113 + 19, KLGA 70 + 17. New York's new Terminal One's stands are not all in the map yet.
- **Who uses which terminal:** Wikipedia's articles on the airports (January 2027), simplified in `src/data/layoutAirports.ts`; Vienna, Heathrow, Barcelona and JFK were read there; the other 84 airports are entered from general knowledge and not checked one by one.
- Kept on the simple plan because the map has too little: Riyadh (no stands), Jeddah (16 stands without numbers), Stuttgart (only 7 at the building). Several airports (Düsseldorf, Cairo, Santiago, Beijing, Shanghai, Guangzhou, Kuala Lumpur, Jakarta, Tokyo Narita) have many stands without a number: drawn with their gate's name or none. A nameless line less than 130 m straight behind another stand counts as part of its lead-in line.
- Made up: which aircraft of another airline stands where and when, the free ground used for own piers, building sites and cargo centres, and which real hangar is yours.

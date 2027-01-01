# Generated data — sources and licences

These files are produced by the scripts in `tools/` (see `docs/DATA_SOURCES.md`). Please keep these notices when
reusing them.

| File | Made from | Licence of this file |
|---|---|---|
| `airports.json` | OurAirports (public domain), GeoNames cities15000 (CC BY 4.0) | CC BY 4.0 — attribution: GeoNames, OurAirports |
| `countries.json` | World Bank (CC BY 4.0), IMF/INSEE supplements | CC BY 4.0 — attribution: World Bank |
| `basemap.json` | Natural Earth (public domain) | public domain |
| `airlines.json` | Wikidata (CC0) | CC0 |
| `routes-eurostat.json` | Eurostat avia_par_* (reuse with source acknowledged) | Source: Eurostat |
| `networks.json` | Routes: English Wikipedia airport articles; weekly flights: Eurostat totals split by the game | **CC BY-SA 4.0** — attribution: Wikipedia contributors, Eurostat |
| `registers.json` | FAA (public domain), Transport Canada CCAR, Austro Control, Irish Aviation Authority registers | Sources: FAA, Transport Canada, Austro Control, IAA (non-commercial reuse with attribution) |
| `airline-details.json` | English Wikipedia airline articles (infobox, categories, fleet tables) | **CC BY-SA 4.0** — attribution: Wikipedia contributors |
| `cpi.json` | US BLS CPI-U (public domain) | public domain |
| `fuel-history.json` | US EIA petroleum price history (public domain) | public domain |
| `fx-history.json` | Federal Reserve H.10 (public domain), World Bank PA.NUS.FCRF (CC BY 4.0) | CC BY 4.0 — attribution: World Bank, Federal Reserve |
| `airport-history.json` | OurAirports closed airports (public domain), Wikidata airport dates (CC0), Wikipedia dates entered by hand | public domain / CC0 — facts |
| `airline-history.json` | Closed airlines and founding days: Wikidata (CC0); historical fleets: English Wikipedia airline fleet tables | **CC BY-SA 4.0** — attribution: Wikipedia contributors, Wikidata |
| `economy-history.json` | World Bank WDI population, GDP per person, air passengers (CC BY 4.0) | CC BY 4.0 — attribution: World Bank |
| `moving-holidays.json` | Chinese New Year, Eid al-Fitr, Eid al-Adha, Diwali 1970–2075: computed with the Unicode ICU/CLDR calendars built into Node (`node tools/build-moving-holidays.ts`) | facts |
| `routes-busiest.json` | English Wikipedia, "busiest routes" tables of 769 airport articles; five routes from IATA, the Vietnamese and the Saudi aviation authorities | **CC BY-SA 4.0** — attribution: Wikipedia contributors |
| `routes-bts.json` | US DOT/BTS Airline Origin and Destination Survey DB1B Market, 2024 (10 % ticket sample × 10) | public domain |

"CC BY-SA 4.0" (share-alike) means anyone may reuse and change these files, but must credit the source and publish
their changed versions under the same licence. https://creativecommons.org/licenses/by-sa/4.0/
- `layouts/*.json`, `layout-counts.json`: derived from OpenStreetMap, © OpenStreetMap contributors, ODbL 1.0.

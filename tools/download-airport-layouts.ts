// Airport layouts from OpenStreetMap (ODbL) through the Overpass API: runways, taxiways, aprons, terminals, piers, hangars,
// gates and stands of the airports in LAYOUT_AIRPORTS. One request per airport, one after the other.
//   node tools/download-airport-layouts.ts [ICAO …]
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { LAYOUT_AIRPORTS } from '../src/data/layoutAirports.ts';

const DIR = 'tools/raw/osm';
mkdirSync(DIR, { recursive: true });
const only = process.argv.slice(2);
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

for (const id of only.length ? only : LAYOUT_AIRPORTS) {
  const file = `${DIR}/${id}.json`;
  if (!only.length && existsSync(file)) continue;
  // (Terminals are often only marked as buildings: take every building a gate stands in or at.)
  const query = `[out:json][timeout:120];
nwr["aeroway"="aerodrome"]["icao"="${id}"]->.f;
.f out body geom;
.f map_to_area->.a;
node(area.a)["aeroway"="gate"]->.g;
(nwr(area.a)["aeroway"~"^(runway|taxiway|taxilane|apron|terminal|hangar|gate|parking_position|jet_bridge)$"];
 wr(area.a)["building"~"^(terminal|airport_terminal|hangar|transportation)$"];
 wr(around.g:4)["building"];);
out body geom;`;
  for (let attempt = 1; ; attempt++) {
    const res = await fetch('https://overpass-api.de/api/interpreter', { method: 'POST', headers: { 'User-Agent': 'airport-layout-tool/1.0' }, body: new URLSearchParams({ data: query }) });
    if (res.ok) {
      const text = await res.text();
      const n = (JSON.parse(text) as { elements: unknown[] }).elements.length;
      writeFileSync(file, text);
      console.log(id, n, 'objects,', Math.round(text.length / 1024), 'KB');
      break;
    }
    if (attempt === 5) throw new Error(`${id}: ${res.status}`);
    await wait(attempt * 15_000);
  }
  await wait(15_000); // (The server is shared by everybody: no hurry.)
}

// Which weather station reports for which airport (2026-12-12): the station with the airport's ICAO code, else the
// nearest stations within 30 km that report in 2015–2024 (two, in case one has gaps). Shared by the download and build.
export interface StationRow {
  id: string;
  icao: string;
  lat: number;
  lon: number;
  end: number;
}

export function parseIsdHistory(csv: string): StationRow[] {
  const rows: StationRow[] = [];
  for (const line of csv.split('\n').slice(1)) {
    const c = line.split('","').map((x) => x.replace(/"/g, ''));
    if (c.length < 11) continue;
    const lat = Number(c[6]);
    const lon = Number(c[7]);
    if (!c[6] || !c[7] || !Number.isFinite(lat) || !Number.isFinite(lon) || (lat === 0 && lon === 0)) continue;
    const end = Number(c[10]!.slice(0, 4));
    if (end < 2016) continue;
    rows.push({ id: `${c[0]}${c[1]}`, icao: c[5]!.trim(), lat, lon, end });
  }
  return rows;
}

const km = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => {
  const r = Math.PI / 180;
  const x = (b.lon - a.lon) * r * Math.cos(((a.lat + b.lat) / 2) * r);
  const y = (b.lat - a.lat) * r;
  return 6371 * Math.hypot(x, y);
};

/** Airport id → station ids (best first). */
export function pickStations(airports: { id: string; icao: string | null; lat: number; lon: number }[], csv: string): Record<string, string[]> {
  const rows = parseIsdHistory(csv);
  const byIcao = new Map<string, StationRow[]>();
  for (const r of rows) if (r.icao) byIcao.set(r.icao, [...(byIcao.get(r.icao) ?? []), r]);
  // A coarse grid to find nearby stations fast.
  const grid = new Map<string, StationRow[]>();
  const cell = (lat: number, lon: number) => `${Math.floor(lat)}|${Math.floor(lon)}`;
  for (const r of rows) grid.set(cell(r.lat, r.lon), [...(grid.get(cell(r.lat, r.lon)) ?? []), r]);
  const out: Record<string, string[]> = {};
  for (const a of airports) {
    const own = (a.icao ? byIcao.get(a.icao) ?? [] : []).filter((r) => km(a, r) < 30);
    const near: { r: StationRow; d: number }[] = [];
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++)
        for (const r of grid.get(cell(a.lat + dy, a.lon + dx)) ?? []) {
          const d = km(a, r);
          if (d < 30) near.push({ r, d });
        }
    near.sort((x, y) => x.d - y.d);
    const ids = [...new Set([...own.map((r) => r.id), ...near.map((n) => n.r.id)])].slice(0, 2);
    if (ids.length) out[a.id] = ids;
  }
  return out;
}

// Moving holidays 1970–2075 (2026-12-23): Chinese New Year, Eid al-Fitr, Eid al-Adha and Diwali, computed with the
// Unicode CLDR/ICU calendars built into Node (chinese, islamic-umalqura, indian months by new moon). Writes
// src/data/generated/moving-holidays.json: per kind the "MM-DD" dates by year.
import { writeFileSync } from 'node:fs';

const DAY = 86_400_000;
const FROM = 1970;
const TO = 2075;
const parts = (cal: string) => new Intl.DateTimeFormat(`en-u-ca-${cal}`, { month: 'numeric', day: 'numeric', timeZone: 'UTC' });
const chinese = parts('chinese');
const islamic = parts('islamic-umalqura');
const get = (f: Intl.DateTimeFormat, t: number) => {
  const p = Object.fromEntries(f.formatToParts(t).map((x) => [x.type, x.value]));
  return `${p.month}-${p.day}`;
};
const out: Record<string, string[]> = { lunarNewYear: [], eidFitr: [], eidAdha: [], diwali: [] };
const add = (kind: string, t: number) => out[kind]!.push(new Date(t).toISOString().slice(0, 10));
for (let t = Date.UTC(FROM, 0, 1); t < Date.UTC(TO + 1, 0, 1); t += DAY) {
  const c = get(chinese, t);
  if (c === '1-1') add('lunarNewYear', t);
  const i = get(islamic, t);
  if (i === '10-1') add('eidFitr', t);
  if (i === '12-10') add('eidAdha', t);
}
// Diwali: the new moon between 13 October and 14 November (the day before a Chinese month starts, Indian time).
for (let y = FROM; y <= TO; y++) {
  for (let t = Date.UTC(y, 9, 14); t <= Date.UTC(y, 10, 15); t += DAY) {
    if (get(chinese, t).endsWith('-1')) {
      add('diwali', t - DAY);
      break;
    }
  }
}
writeFileSync('src/data/generated/moving-holidays.json', JSON.stringify(out) + '\n');
for (const [k, v] of Object.entries(out)) console.log(k, v.length, v.filter((d) => /^202[4-9]/.test(d)).join(' '));

// When a route flies (2026-12-10): all year, IATA summer only or IATA winter only, optionally part of the season.
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import { seasonProblem } from '../../engine/seasons';
import type { RouteSeason } from '../../engine/state';
import { useSettings, type Language } from '../../settings/settings';

const DEFAULT_DATES = { summer: ['06-01', '09-30'], winter: ['12-20', '03-31'] } as const;

/** "20 Dec" for "12-20" in the player's language. */
const dayMonth = (language: Language, mmdd: string) =>
  new Intl.DateTimeFormat(language === 'de' ? 'de-AT' : 'en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`2001-${mmdd}T00:00:00Z`));

/** A season setting in words: "Summer only (IATA)", "Winter only, 20 Dec – 31 Mar". */
export function seasonText(t: TFunction, language: Language, season: RouteSeason | undefined | null): string {
  if (!season) return t('season.allYear');
  const base = t(`season.only.${season.kind}`);
  if (!season.from && !season.until) return base;
  return `${base}, ${season.from ? dayMonth(language, season.from) : t('season.start')} – ${season.until ? dayMonth(language, season.until) : t('season.end')}`;
}

export function SeasonPicker({ value, onChange }: { value: RouteSeason | null; onChange: (v: RouteSeason | null) => void }) {
  const { t } = useTranslation();
  const kind = value?.kind ?? 'all';
  const limited = !!value && (value.from !== undefined || value.until !== undefined);
  const setKind = (k: 'all' | 'summer' | 'winter') => onChange(k === 'all' ? null : { kind: k });
  const setDate = (which: 'from' | 'until', mmdd: string) => {
    if (value) onChange({ ...value, [which]: mmdd });
  };
  return (
    <div className="field">
      <span className="field__label">{t('season.label')}</span>
      <div className="choices" role="radiogroup" aria-label={t('season.label')}>
        {(['all', 'summer', 'winter'] as const).map((k) => (
          <button key={k} type="button" role="radio" aria-checked={kind === k} className="choice" onClick={() => setKind(k)}>
            <span className="choice__title">{t(`season.choice.${k}`)}</span>
            <span className="muted small">{t(`season.choiceHint.${k}`)}</span>
          </button>
        ))}
      </div>
      {value && (
        <>
          <label className="check">
            <input
              type="checkbox"
              checked={limited}
              onChange={(e) => onChange(e.target.checked ? { kind: value.kind, from: DEFAULT_DATES[value.kind][0], until: DEFAULT_DATES[value.kind][1] } : { kind: value.kind })}
            />{' '}
            {t('season.partOnly')}
          </label>
          {limited && (
            <div className="field-row">
              <DayMonth label={t('season.from')} kind={value.kind} value={value.from ?? DEFAULT_DATES[value.kind][0]} onChange={(v) => setDate('from', v)} />
              <DayMonth label={t('season.until')} kind={value.kind} value={value.until ?? DEFAULT_DATES[value.kind][1]} onChange={(v) => setDate('until', v)} />
            </div>
          )}
          {seasonProblem(value) && <span className="small text--warning">{t(`season.invalid.${value.kind}`)}</span>}
          <span className="muted small">{t('season.note')}</span>
        </>
      )}
    </div>
  );
}

/** Months a season can contain, in season order. */
const MONTHS = { summer: [3, 4, 5, 6, 7, 8, 9, 10], winter: [10, 11, 12, 1, 2, 3] } as const;

/** A day and a month ("MM-DD") inside a season. */
function DayMonth({ label, kind, value, onChange }: { label: string; kind: RouteSeason['kind']; value: string; onChange: (v: string) => void }) {
  const { language } = useSettings();
  const [month, day] = value.split('-').map(Number) as [number, number];
  const pad = (n: number) => String(n).padStart(2, '0');
  const monthName = (m: number) => new Intl.DateTimeFormat(language === 'de' ? 'de-AT' : 'en-GB', { month: 'long', timeZone: 'UTC' }).format(new Date(Date.UTC(2001, m - 1, 1)));
  const days = new Date(Date.UTC(2001, month, 0)).getUTCDate();
  return (
    <div className="field">
      <span className="field__label">{label}</span>
      <div className="field-row">
        <select className="input" aria-label={label} value={day} onChange={(e) => onChange(`${pad(month)}-${pad(Number(e.target.value))}`)}>
          {Array.from({ length: days }, (_, i) => i + 1).map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
        <select className="input" aria-label={label} value={month} onChange={(e) => onChange(`${e.target.value.padStart(2, '0')}-${pad(Math.min(day, new Date(Date.UTC(2001, Number(e.target.value), 0)).getUTCDate()))}`)}>
          {MONTHS[kind].map((m) => (
            <option key={m} value={m}>
              {monthName(m)}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

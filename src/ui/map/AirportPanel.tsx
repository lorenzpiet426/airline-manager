import type { ReactNode } from 'react';
import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import { curfewsAt } from '../../data/curfews';
import { movementCap, noiseChargesAt, quotaAt } from '../../engine/noise';
import { fromDate } from '../../engine/time';
import { slotAirport } from '../../data/slots';
import { WX_KINDS } from '../../data/weather';
import { climateLoaded, monthlyShare, snowPrepared } from '../../engine/weather';
import type { Airport, Country } from '../../data/types';
import { useSettings } from '../../settings/settings';
import {
  M_PER_FT,
  countryName,
  formatCompact,
  formatLatLon,
  formatNumber,
  formatUsd,
  localTimeIn,
} from '../../i18n/format';
import { Note } from '../components/Note';

/** Everything we know about one airport. Docked on the right (computer) or a bottom sheet (phone). */
export function AirportPanel({ airport, country, onClose, children }: { airport: Airport; country: Country | undefined; onClose: () => void; children?: ReactNode }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const n = (value: number) => formatNumber(language, value);
  const local = localTimeIn(language, airport.tz);
  // Phase 7.2: slot coordination and night rules as they are today.
  const slot = slotAirport(airport.id);
  const rules = curfewsAt(airport.id, new Date().getUTCFullYear());
  // Phase 12.3: noise charges, night quota, yearly movement cap.
  const now = fromDate(new Date());
  const charges = noiseChargesAt(airport.id, now);
  const quota = quotaAt(airport.id, now);
  const cap = movementCap(airport.id, now);

  return (
    <aside className="airport-panel" aria-label={airport.name}>
      <header className="airport-panel__header">
        <div className="airport-panel__codes">
          <span className="airport-panel__iata">{airport.iata ?? airport.icao ?? airport.id}</span>
          {airport.icao && airport.iata && <span className="airport-panel__icao">{airport.icao}</span>}
          <span className={`tag airport-panel__size airport-panel__size--${airport.size}`}>{t(`airport.size.${airport.size}`)}</span>
        </div>
        <button type="button" className="icon-button" onClick={onClose} aria-label={t('common.close')}>
          ×
        </button>
      </header>
      <h2 className="airport-panel__name">{airport.name}</h2>
      <p className="muted">
        {airport.city} · {countryName(language, airport.country, country?.name ?? airport.country)}
      </p>
      {children}

      <section className="airport-panel__section">
        <h3>{t('airport.section.position')}</h3>
        <dl className="facts">
          <dt>{t('airport.coordinates')}</dt>
          <dd className="mono">{formatLatLon(airport.lat, airport.lon)}</dd>
          <dt>{t('airport.elevation')}</dt>
          <dd className="mono">
            {airport.elevationFt === null
              ? '—'
              : `${n(airport.elevationFt)} ft (${n(Math.round(airport.elevationFt * M_PER_FT))} m)`}
          </dd>
          <dt>{t('airport.localTime')}</dt>
          <dd className="mono">
            {local.time} · {local.offset}
          </dd>
          <dt>{t('airport.timeZone')}</dt>
          <dd className="mono small">{airport.tz}</dd>
        </dl>
      </section>

      <section className="airport-panel__section">
        <h3>{t('airport.section.runways')}</h3>
        {airport.runways.length === 0 ? (
          <p className="muted">{t('airport.noRunwayData')}</p>
        ) : (
          <ul className="runways">
            {airport.runways.map((r) => (
              <li key={r.ends + r.lengthM} className="runway">
                <span className="runway__ends mono">{r.ends || '—'}</span>
                <span className="runway__bar" aria-hidden="true">
                  <span style={{ width: `${Math.min(100, (r.lengthM / 4500) * 100)}%` }} />
                </span>
                <span className="runway__dims mono">
                  {n(r.lengthM)}
                  {r.widthM ? ` × ${n(r.widthM)}` : ''} m
                </span>
                <span className={`runway__surface runway__surface--${r.surface}`}>{t(`airport.surface.${r.surface}`)}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {(charges || quota || cap) && (
        <section className="airport-panel__section">
          <h3>{t('noise.title')}</h3>
          <dl className="facts">
            {charges && (
              <>
                <dt>{t('noise.charges')}</dt>
                <dd className="small">
                  {t('noise.chargesValue', { quiet: Math.round(charges.factors[0] * 100), noisy: Math.round(charges.factors[4] * 100), from: charges.night.from, until: charges.night.until, mult: n(charges.night.mult) })}
                </dd>
              </>
            )}
            {quota && (
              <>
                <dt>{t('noise.quota')}</dt>
                <dd className="small">
                  {t(quota.perWeek ? 'noise.quotaWeek' : 'noise.quotaSeason', { summer: n(Math.round(quota.movements[0])), winter: n(Math.round(quota.movements[1])), windows: quota.windows.map(([a, b]) => `${a}–${b}`).join(', ') })}
                  {quota.qc && ` · ${t('noise.quotaQc', { summer: n(quota.qc[0]), winter: n(quota.qc[1]) })}`}
                </dd>
              </>
            )}
            {cap && (
              <>
                <dt>{t('noise.cap')}</dt>
                <dd className="mono small">{t('noise.capValue', { cap: n(cap) })}</dd>
              </>
            )}
          </dl>
        </section>
      )}
      {(slot || rules.length > 0) && (
        <section className="airport-panel__section">
          <h3>{t('airport.section.slots')}</h3>
          <dl className="facts">
            <dt>{t('airport.slots')}</dt>
            <dd className="small">
              {slot
                ? t('airport.slotsValue', { capacity: slot.capacity, use: Math.round(slot.use * 100) }) + (slot.pairUsd ? ` · ${t('airport.slotsTradable')}` : '')
                : t('airport.slotsNone')}
            </dd>
            {rules.map((c, i) => (
              <Fragment key={i}>
                <dt>{t(`slots.kind.${c.kind}`)}</dt>
                <dd className="small">
                  <span className="mono">{`${c.from}–${c.until}`}</span> <span className="muted">· {c.note}</span>
                </dd>
              </Fragment>
            ))}
          </dl>
        </section>
      )}
      <ClimateSection airport={airport} />
      <section className="airport-panel__section">
        <h3>{t('airport.section.market')}</h3>
        <dl className="facts">
          <dt>{t('airport.catchment')}</dt>
          <dd className="mono">{formatCompact(language, airport.catchmentPop)}</dd>
          <dt>{t('airport.gdpPerCapita')}</dt>
          <dd className="mono">
            {country?.gdpPerCapitaUsd ? `${formatUsd(language, country.gdpPerCapitaUsd)} (${country.gdpYear})` : '—'}
          </dd>
          <dt>{t('airport.tourists')}</dt>
          <dd className="mono">
            {country?.tourismArrivals ? `${formatCompact(language, country.tourismArrivals)} (${country.tourismYear})` : '—'}
          </dd>
        </dl>
        <Note>{t('airport.marketNote')}</Note>
      </section>
    </aside>
  );
}

/** Days a month with fog, snow, thunderstorms, strong wind and heavy rain (NOAA station records 2015–2024). */
function ClimateSection({ airport }: { airport: Airport }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  if (!climateLoaded()) return null;
  const months = Array.from({ length: 12 }, (_, m) => new Date(Date.UTC(2027, m, 1)).toLocaleDateString(language, { month: 'narrow', timeZone: 'UTC' }));
  const prep = snowPrepared(airport);
  return (
    <section className="airport-panel__section">
      <h3>{t('weather.climateTitle')}</h3>
      <div className="table-scroll">
        <table className="table table--compact climate-table">
          <thead>
            <tr>
              <th />
              {months.map((m, i) => (
                <th key={i} className="num">
                  {m}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {WX_KINDS.map((k) => (
              <tr key={k}>
                <th scope="row">{t(`weather.kind.${k}`)}</th>
                {months.map((_, m) => {
                  const days = Math.round((monthlyShare(airport, k, m) / 1000) * 30.4);
                  return (
                    <td key={m} className={`num mono${days >= 6 ? ' text--caution' : days === 0 ? ' muted' : ''}`}>
                      {days || '·'}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Note>
        {t('weather.climateNote')} {prep >= 0.3 && t('weather.snowPrepared')}
      </Note>
    </section>
  );
}

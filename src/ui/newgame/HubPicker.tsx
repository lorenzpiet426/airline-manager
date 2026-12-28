// New-game screen, the hub step (2026-12-21): a big map or globe to pick the home airport on, with what a founder would
// want to know beside it — the market and the airlines already there, how far your aircraft reach and where people fly
// today, the rules (slots, night curfew, runway, money, market access) and the founding team's first verdict per model.
import { Fragment, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Feature, FeatureCollection, LineString, Point } from 'geojson';
import { AIRCRAFT_TYPES, isFreighter, isInService } from '../../data/aircraft';
import type { AircraftCategory } from '../../data/aircraft';
import { inSingleMarket } from '../../data/aviationMarkets';
import { MODELS, type ModelId } from '../../data/businessModels';
import { curfewsAt } from '../../data/curfews';
import { slotAirport } from '../../data/slots';
import type { Airport } from '../../data/types';
import type { World } from '../../data/world';
import { greatCirclePoints } from '../../engine/geo';
import type { EngineWorld } from '../../engine/world';
import type { FounderOutlook } from '../../worker/engine.worker';
import { countryName, formatCompact, formatNumber, formatUsd } from '../../i18n/format';
import { updateSettings, useSettings } from '../../settings/settings';
import { useResolvedTheme } from '../hooks/useApplyTheme';
import { useMediaQuery } from '../hooks/useMediaQuery';
import { AirportSearch } from '../map/AirportSearch';
import { unwrap } from '../map/useNetworkOverlay';
import { WorldMap, type MapFocus } from '../map/WorldMap';

const NO_PLANES: FeatureCollection<Point> = { type: 'FeatureCollection', features: [] };
/** Range rings: the typical aircraft of each size in service in the start year. */
const RING_CATEGORIES: { category: AircraftCategory; color: string }[] = [
  { category: 'turboprop', color: '#f2b705' },
  { category: 'narrowbody', color: '#3ecfff' },
  { category: 'widebody', color: '#d36bff' },
];
/** Busiest routes drawn from the airport. */
const TOP_ROUTES = 12;

/** A circle `km` around a point, as a line (great-circle destinations every 3°). */
function ring(center: Airport, km: number): [number, number][] {
  const R = 6371;
  const d = km / R;
  const lat1 = (center.lat * Math.PI) / 180;
  const lon1 = (center.lon * Math.PI) / 180;
  const pts: { lat: number; lon: number }[] = [];
  for (let b = 0; b <= 360; b += 3) {
    const br = (b * Math.PI) / 180;
    const lat2 = Math.asin(Math.sin(lat1) * Math.cos(d) + Math.cos(lat1) * Math.sin(d) * Math.cos(br));
    const lon2 = lon1 + Math.atan2(Math.sin(br) * Math.sin(d) * Math.cos(lat1), Math.cos(d) - Math.sin(lat1) * Math.sin(lat2));
    pts.push({ lat: (lat2 * 180) / Math.PI, lon: ((((lon2 * 180) / Math.PI + 540) % 360) - 180) });
  }
  return unwrap(pts);
}

/** The middle range of the passenger types of a category flying in `year`. */
function typicalRangeKm(category: AircraftCategory, year: number): number | null {
  const ranges = AIRCRAFT_TYPES.filter((t) => t.category === category && !isFreighter(t) && isInService(t, year))
    .map((t) => t.rangeKm)
    .sort((a, b) => a - b);
  return ranges.length ? ranges[Math.floor(ranges.length / 2)]! : null;
}

interface Props {
  world: World;
  engine: EngineWorld;
  hubId: string;
  onPick: (id: string) => void;
  /** The start day (its airports, rules and airlines). */
  startDate: Date;
  /** The currency the books would be kept in. */
  currency: string;
  /** Asks the founding team about one model at the hub chosen now. */
  askFounders: (model: ModelId) => Promise<FounderOutlook>;
  /** The model a verdict was chosen with. */
  onModel: (model: ModelId) => void;
  /** Models allowed (a build-up scenario fixes one). */
  models?: readonly ModelId[];
  warning?: string | null;
}

export function HubPicker({ world, engine, hubId, onPick, startDate, currency, askFounders, onModel, models = MODELS, warning }: Props) {
  const { t } = useTranslation();
  const settings = useSettings();
  const theme = useResolvedTheme();
  const isWide = useMediaQuery('(min-width: 900px)');
  const hub = world.airportById.get(hubId);
  // Opens over the airport chosen so far (coming back to this step).
  const [focus, setFocus] = useState<MapFocus | null>(() => (hub ? { lon: hub.lon, lat: hub.lat, seq: 0 } : null));
  const year = startDate.getUTCFullYear();
  const real = engine.realAirlines;

  // Search flies over to the airport; a tap on the map only picks it (the view stays where the player put it).
  const pick = (a: Airport) => {
    onPick(a.id);
    setFocus((f) => ({ lon: a.lon, lat: a.lat, seq: (f?.seq ?? 0) + 1 }));
  };

  // Where people fly from here today: the airport's real routes, busiest first.
  const routes = useMemo(() => {
    if (!hub || !real) return [];
    const by = new Map<string, number>();
    for (const r of real.routesAt(hub.id)) {
      if (r.charter) continue;
      const other = r.a === hub.id ? r.b : r.a;
      const weekly = Math.max(r.weeklyAB ?? 0, r.weeklyBA ?? 0) || 3;
      by.set(other, (by.get(other) ?? 0) + weekly);
    }
    return [...by].flatMap(([id, weekly]) => {
      const a = world.airportById.get(id);
      return a ? [{ a, weekly }] : [];
    }).sort((x, y) => y.weekly - x.weekly);
  }, [hub, real, world]);

  // The airlines with their hub or a base here, with their routes from it.
  const based = useMemo(() => {
    if (!hub || !real) return [];
    const count = new Map<string, number>();
    for (const r of real.routesAt(hub.id)) if (!r.charter) count.set(r.airline, (count.get(r.airline) ?? 0) + 1);
    return [...real.byId.values()]
      .filter((a) => a.hubs.includes(hub.id) || a.bases.includes(hub.id))
      .map((a) => ({ a, hubHere: a.hubs.includes(hub.id), routes: count.get(a.id) ?? 0 }))
      .filter((x) => x.routes > 0)
      .sort((x, y) => y.routes - x.routes);
  }, [hub, real]);
  const foreign = useMemo(() => {
    if (!hub || !real) return 0;
    const ids = new Set(real.routesAt(hub.id).filter((r) => !r.charter).map((r) => r.airline));
    return [...ids].filter((id) => !based.some((b) => b.a.id === id)).length;
  }, [hub, real, based]);

  const rings = useMemo(
    () => RING_CATEGORIES.map((c) => ({ ...c, km: typicalRangeKm(c.category, year) })).filter((c): c is typeof c & { km: number } => c.km !== null),
    [year],
  );
  const overlay = useMemo(() => {
    if (!hub) return null;
    const lines: Feature<LineString>[] = routes.slice(0, TOP_ROUTES).map(({ a }) => ({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: unwrap(greatCirclePoints(hub, a, 100)) } }));
    const circles: Feature<LineString>[] = rings.map((r) => ({ type: 'Feature', properties: { color: r.color }, geometry: { type: 'LineString', coordinates: ring(hub, r.km) } }));
    return { routes: { type: 'FeatureCollection' as const, features: lines }, planes: NO_PLANES, color: '#ffffff', otherRoutes: { type: 'FeatureCollection' as const, features: circles } };
  }, [hub, routes, rings]);

  return (
    <div className="hubpick">
      <div className="hubpick__map mapview">
        <WorldMap
          overlay={overlay}
          airports={world.airports}
          basemap={world.basemap}
          selectedId={hubId}
          onSelect={(id) => {
            if (id && world.airportById.has(id)) onPick(id);
          }}
          focus={focus}
          projection={settings.mapProjection}
          theme={theme}
          initialZoom={isWide ? 3 : 2.2}
          focusZoom={isWide ? 3.5 : 2.6}
        />
        <div className="mapview__toolbar">
          <AirportSearch world={world} onPick={pick} />
          <button
            type="button"
            className="map-button"
            onClick={() => updateSettings({ mapProjection: settings.mapProjection === 'globe' ? 'mercator' : 'globe' })}
            aria-pressed={settings.mapProjection === 'globe'}
          >
            {t('map.globe')}
          </button>
        </div>
        <div className="mapview__legend hubpick__legend small">
          {rings.map((r) => (
            <span key={r.category}>
              <span className="hubpick__swatch" style={{ background: r.color }} /> {t(`hubPick.ring.${r.category}`, { km: formatNumber(settings.language, Math.round(r.km / 100) * 100) })}
            </span>
          ))}
          <span>
            <span className="hubpick__swatch hubpick__swatch--routes" /> {t('hubPick.legendRoutes', { count: Math.min(TOP_ROUTES, routes.length) })}
          </span>
        </div>
      </div>

      <div className="hubpick__panel">
        {hub ? (
          <HubFacts
            key={hub.id}
            hub={hub}
            world={world}
            startDate={startDate}
            currency={currency}
            routes={routes}
            based={based}
            foreign={foreign}
            askFounders={askFounders}
            onModel={onModel}
            models={models}
            warning={warning}
          />
        ) : (
          <p className="notice notice--error">{t('newGame.hubNotYet', { year })}</p>
        )}
      </div>
    </div>
  );
}

type Asked = Partial<Record<ModelId, FounderOutlook | 'asking'>>;

function HubFacts({
  hub,
  world,
  startDate,
  currency,
  routes,
  based,
  foreign,
  askFounders,
  onModel,
  models,
  warning,
}: {
  hub: Airport;
  world: World;
  startDate: Date;
  currency: string;
  routes: { a: Airport; weekly: number }[];
  based: { a: { id: string; name: string; colors: { primary: string } }; hubHere: boolean; routes: number }[];
  foreign: number;
  askFounders: (model: ModelId) => Promise<FounderOutlook>;
  onModel: (model: ModelId) => void;
  models: readonly ModelId[];
  warning?: string | null | undefined;
}) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const n = (v: number) => formatNumber(language, v);
  const country = world.countries[hub.country];
  const year = startDate.getUTCFullYear();
  const day = startDate.toISOString().slice(0, 10);
  const slot = slotAirport(hub.id);
  const curfews = curfewsAt(hub.id, year);
  const weekly = routes.reduce((s, r) => s + r.weekly, 0);
  const [asked, setAsked] = useState<Asked>({});
  const asking = Object.values(asked).includes('asking');

  const ask = async () => {
    for (const m of models) {
      setAsked((x) => ({ ...x, [m]: 'asking' }));
      const o = await askFounders(m);
      setAsked((x) => ({ ...x, [m]: o }));
    }
  };

  return (
    <div className="hubfacts">
      <header className="hubfacts__head">
        <span className="hubcard__code mono">{hub.iata ?? hub.id}</span>
        <span className="hubcard__text">
          <span>{hub.name}</span>
          <span className="muted small">
            {hub.city} · {countryName(language, hub.country, country?.name ?? hub.country)} · {t(`airport.size.${hub.size}`)}
          </span>
        </span>
      </header>
      {warning && <p className="notice notice--error">{warning}</p>}

      <section className="hubfacts__section">
        <h3>{t('hubPick.market')}</h3>
        <dl className="facts">
          <dt>{t('airport.catchment')}</dt>
          <dd className="mono">{formatCompact(language, hub.catchmentPop)}</dd>
          <dt>{t('airport.gdpPerCapita')}</dt>
          <dd className="mono">{country?.gdpPerCapitaUsd ? formatUsd(language, country.gdpPerCapitaUsd) : '—'}</dd>
          <dt>{t('airport.tourists')}</dt>
          <dd className="mono">{country?.tourismArrivals ? formatCompact(language, country.tourismArrivals) : '—'}</dd>
          <dt>{t('hubPick.network')}</dt>
          <dd className="small">{t('hubPick.networkValue', { destinations: n(routes.length), weekly: n(Math.round(weekly)) })}</dd>
        </dl>
        <h4 className="hubfacts__sub">{t('hubPick.based')}</h4>
        {based.length ? (
          <ul className="hubfacts__airlines">
            {based.slice(0, 8).map(({ a, hubHere, routes: r }) => (
              <li key={a.id}>
                <span className="hubpick__swatch" style={{ background: a.colors.primary }} />
                <span>{a.name}</span>
                <span className="muted small">
                  {t(hubHere ? 'hubPick.hubHere' : 'hubPick.baseHere')} · {t('hubPick.routesCount', { count: r })}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted small">{t('hubPick.noneBased')}</p>
        )}
        <p className="muted small">{t('hubPick.foreign', { count: foreign })}</p>
      </section>

      <section className="hubfacts__section">
        <h3>{t('hubPick.busiest')}</h3>
        {routes.length ? (
          <ol className="hubfacts__routes small">
            {routes.slice(0, 8).map(({ a, weekly: w }) => (
              <li key={a.id}>
                <span className="mono">{a.iata ?? a.id}</span> {a.city}
                <span className="muted mono"> {t('hubPick.perWeek', { count: Math.round(w) })}</span>
              </li>
            ))}
          </ol>
        ) : (
          <p className="muted small">{t('hubPick.noRoutes')}</p>
        )}
      </section>

      <section className="hubfacts__section">
        <h3>{t('hubPick.rules')}</h3>
        <dl className="facts">
          <dt>{t('hubPick.runway')}</dt>
          <dd className="mono">{n(hub.longestRunwayM)} m</dd>
          <dt>{t('airport.slots')}</dt>
          <dd className="small">{slot ? t('airport.slotsValue', { capacity: slot.capacity, use: Math.round(slot.use * 100) }) : t('airport.slotsNone')}</dd>
          <dt>{t('hubPick.night')}</dt>
          <dd className="small">
            {curfews.length
              ? curfews.map((c, i) => (
                  <Fragment key={i}>
                    {i > 0 && ', '}
                    {t(`slots.kind.${c.kind}`)} <span className="mono">{`${c.from}–${c.until}`}</span>
                  </Fragment>
                ))
              : t('hubPick.noCurfew')}
          </dd>
          <dt>{t('hubPick.books')}</dt>
          <dd className="mono">{currency}</dd>
          <dt>{t('hubPick.access')}</dt>
          <dd className="small">{inSingleMarket(hub.country, day) ? t('hubPick.accessSingle') : t('hubPick.accessBilateral')}</dd>
        </dl>
      </section>

      <section className="hubfacts__section">
        <h3>{t('hubPick.founders')}</h3>
        <p className="muted small">{t('hubPick.foundersHint')}</p>
        <button type="button" className="button" disabled={asking} onClick={() => void ask()}>
          {asking ? t('hubPick.asking') : Object.keys(asked).length ? t('hubPick.askAgain') : t('hubPick.ask')}
        </button>
        {Object.keys(asked).length > 0 && (
          <ul className="hubfacts__verdicts">
            {models.map((m) => {
              const o = asked[m];
              return (
                <li key={m}>
                  <span className="hubfacts__model">{t(`business.model.${m}`)}</span>
                  {!o ? (
                    <span className="muted small">…</span>
                  ) : o === 'asking' ? (
                    <span className="muted small">{t('hubPick.thinking')}</span>
                  ) : o.best ? (
                    <span className="small">
                      <span className="text--normal">{t('hubPick.pays', { usd: formatUsd(language, Math.round(o.best.forecastUsd / 1000) * 1000) })}</span>{' '}
                      {t('hubPick.planLine', { count: o.best.count, type: o.best.type })}
                      <span className="muted"> · {o.best.routes.split(', ').slice(0, 4).map((r) => r.split(' ')[0]).join(', ')}</span>{' '}
                      <button type="button" className="button button--small" onClick={() => onModel(m)}>
                        {t('hubPick.useModel')}
                      </button>
                    </span>
                  ) : (
                    <span className="small text--caution">{o.error ? t(`errors.${o.error}`) : t('hubPick.nothingPays')}</span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

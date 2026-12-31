// Markets (2026-12-27): every destination from one of your stations with the people who want to fly there, the seats all
// airlines offer and how full a new daily flight of yours would be. Built to find the next route.
import { useTranslation } from 'react-i18next';
import { getAircraftType } from '../../data/aircraft';
import type { Airport } from '../../data/types';
import { stationsOf } from '../../engine/bases';
import { trialFare, trialPlane } from '../../engine/seatMarket';
import type { Airline, GameState } from '../../engine/state';
import type { EngineWorld } from '../../engine/world';
import { formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { Panel } from '../components/Panel';
import { FilterChips, matches, SearchBox, ShortList, ShortRow, useKept } from '../components/ShortList';
import { useEngineWorld } from '../game/useEngineWorld';
import { usePlayer } from '../game/usePlayer';
import { RichText } from '../help/Term';
import { hrefFor } from '../navigation';
import { useMarketRows, type MarketRow } from '../network/useMarketRows';
import { lfClass } from '../network/lfClass';
import { BasisTag, SeatMarketBar, VerdictChip } from '../network/SeatMarketBar';
import { Note } from '../components/Note';

const FILTERS = ['all', 'chance', 'room', 'crowded', 'none', 'mine'] as const;
type Filter = (typeof FILTERS)[number];
type Sort = 'load' | 'travellers' | 'seats' | 'distance';
/** A new daily flight at least this full is "worth a look". */
const CHANCE = 0.6;

export function MarketsScreen() {
  const { game, airline } = usePlayer();
  const world = useEngineWorld();
  if (!game || !airline || !world) return null;
  return <Markets game={game} airline={airline} world={world} />;
}

function Markets({ game, airline, world }: { game: GameState; airline: Airline; world: EngineWorld }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const stations = stationsOf(airline);
  const [chosen, setStation] = useKept('markets.station', airline.hubId);
  const station = stations.includes(chosen) ? chosen : airline.hubId;
  const [filter, setFilter] = useKept<Filter>('markets.filter', 'all');
  const [sort, setSort] = useKept<Sort>('markets.sort', 'load');
  const [search, setSearch] = useKept('markets.search', '');
  const rows = useMarketRows(game, world, airline, station);

  const n = (v: number) => formatNumber(language, v < 100 ? Math.round(v) : Math.round(v / 10) * 10);
  const code = (a: Airport | undefined, id: string) => a?.iata ?? id;
  const from = world.airportById.get(station);
  const passes = (r: MarketRow, f: Filter) =>
    f === 'all' ? true : f === 'mine' ? !!r.routeId : f === 'chance' ? !r.routeId && (r.load ?? 0) >= CHANCE : !r.closed && r.m.verdict === f;
  const pool = (rows ?? []).filter((r) => !search || matches(search, `${r.to.iata ?? ''} ${r.to.id} ${r.to.city} ${r.to.name}`));
  const key = (r: MarketRow) => (sort === 'load' ? (r.load ?? (r.closed ? -2 : -1)) : sort === 'travellers' ? r.m.travellers : sort === 'seats' ? r.m.seats : -r.km);
  const shown = pool.filter((r) => passes(r, filter)).sort((x, y) => key(y) - key(x) || y.m.travellers - x.m.travellers);
  const scale = Math.max(1, ...shown.slice(0, 200).map((r) => Math.max(r.m.travellers + r.m.connecting, r.m.seats)));

  return (
    <div className="screen">
      <h1 className="screen__title">{t('markets.title')}</h1>
      <Panel>
        <p className="muted">
          <RichText text={t('markets.intro')} />
        </p>
        <div className="toolbar-row routes__tools">
          {stations.length > 1 && (
            <label className="field field--inline">
              <span className="field__label">{t('markets.from')}</span>
              <select className="input" value={station} onChange={(e) => setStation(e.target.value)}>
                {stations.map((s) => (
                  <option key={s} value={s}>
                    {code(world.airportById.get(s), s)} {world.airportById.get(s)?.city}
                  </option>
                ))}
              </select>
            </label>
          )}
          <SearchBox value={search} onChange={setSearch} placeholder={t('markets.search')} />
          <label className="field field--inline">
            <span className="field__label">{t('mix.sortBy')}</span>
            <select className="input" value={sort} onChange={(e) => setSort(e.target.value as Sort)}>
              {(['load', 'travellers', 'seats', 'distance'] as const).map((s) => (
                <option key={s} value={s}>
                  {t(`markets.sort.${s}`)}
                </option>
              ))}
            </select>
          </label>
        </div>
        {!rows ? (
          <p className="muted">{t('markets.working')}</p>
        ) : (
          <>
            <details className="small muted markets__basis">
              <summary>{t('markets.basisTitle')}</summary>
              {(['measured', 'passengers', 'estimate'] as const).map((b) => (
                <p key={b}>
                  <BasisTag basis={b} /> {t(`seatMarket.basisHint.${b}`)}
                </p>
              ))}
            </details>
            <FilterChips label={t('lists.filter')} value={filter} options={FILTERS.map((f) => ({ value: f, label: t(`markets.filter.${f}`), count: pool.filter((r) => passes(r, f)).length }))} onChange={setFilter} />
            <ShortList
              id="markets"
              items={shown}
              empty={t('lists.none')}
              head={[t('markets.head.destination'), t('seatMarket.wantedShort'), t('seatMarket.seatsShort'), t('markets.head.compare'), t('markets.head.load')]}
              row={(r) => (
                <ShortRow
                  key={r.to.id}
                  title={`${code(from, station)}–${code(r.to, r.to.id)}`}
                  sub={`${r.to.city} · ${formatNumber(language, r.km)} km`}
                  chips={
                    <>
                      {r.closed ? <span className="chip chip--caution">{t('markets.closed')}</span> : <VerdictChip m={r.m} />}
                      {r.routeId && <span className="chip chip--plain">{t('markets.yours')}</span>}
                      <BasisTag basis={r.m.basis} />
                    </>
                  }
                  cells={[
                    <span className="mono">
                      {n(r.m.travellers + r.m.connecting)}
                      <span className="phone-label">{t('seatMarket.wantedShort')}</span>
                    </span>,
                    <span className="mono">
                      {n(r.m.seats)}
                      <span className="phone-label">{t('seatMarket.seatsShort')}</span>
                    </span>,
                    <span className="seatmarket__mini" aria-hidden="true">
                      <span className="seatmarket__travellers" style={{ width: `${((r.m.travellers + r.m.connecting) / scale) * 100}%` }} />
                      <span className="seatmarket__offer" style={{ width: `${(r.m.seats / scale) * 100}%` }} />
                    </span>,
                  ]}
                  value={r.closed ? '—' : r.load === null ? t('lists.noData') : `${formatNumber(language, r.load * 100)} %`}
                  tone={r.load === null ? 'muted' : lfClass(r.load)}
                >
                  <SeatMarketBar m={r.m} world={world} />
                  {r.closed && <p className="small text--caution">{t('markets.closedNote')}</p>}
                  <TrialNote game={game} airline={airline} row={r} />
                  <div className="toolbar-row">
                    {r.routeId ? (
                      <a className="button button--small button--primary" href={hrefFor('route', { id: r.routeId })}>
                        {t('detail.openPage', { name: `${code(from, station)}–${code(r.to, r.to.id)}` })}
                      </a>
                    ) : (
                      <a className="button button--small button--primary" href={hrefFor('network', { open: r.to.id, from: station })}>
                        {t('mapRoute.open', { from: code(from, station), to: code(r.to, r.to.id) })}
                      </a>
                    )}
                    <a className="button button--small" href={hrefFor('map', { airport: r.to.id })}>
                      {t('markets.map')}
                    </a>
                  </div>
                </ShortRow>
              )}
            />
            <Note>{t('markets.note')}</Note>
          </>
        )}
      </Panel>
    </div>
  );
}

function TrialNote({ game, airline, row }: { game: GameState; airline: Airline; row: MarketRow }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  if (row.load === null) return null;
  const percent = formatNumber(language, row.load * 100);
  if (row.routeId) return <p className="small">{t('markets.ownLoad', { percent })}</p>;
  const plane = trialPlane(game, airline.id, row.km);
  return <p className="small">{t('markets.trial', { percent, aircraft: getAircraftType(plane.typeId).name, seats: plane.seats, fare: Math.round(trialFare(game, airline) * 100) })}</p>;
}

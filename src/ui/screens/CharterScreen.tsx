import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getAircraftType } from '../../data/aircraft';
import { CHARTER } from '../../data/charter';
import { stationOf } from '../../engine/bases';
import { bidEstimate, CHARTER_KINDS, contractsOf, contractValueUsd, isAcmi, isCargoKind, openTenders, operatingDays, perHour, trustOf, winningRange } from '../../engine/charter';
import { blockTermUsd, cmiEstimate } from '../../engine/cargoContracts';
import { isFreighter } from '../../data/aircraft';
import type { CommandError } from '../../engine/commands';
import { pairsOfAircraft } from '../../engine/schedule';
import type { Airline, CharterContract, CharterKind, CharterTender, GameState } from '../../engine/state';
import { toDate } from '../../engine/time';
import type { EngineWorld } from '../../engine/world';
import { sendCommand } from '../../game/store';
import { formatGameDate, formatMoney, formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { Panel } from '../components/Panel';
import { Segmented } from '../components/Segmented';
import { clientLabel } from '../game/charterText';
import { useEngineWorld } from '../game/useEngineWorld';
import { usePlayer } from '../game/usePlayer';
import { daysText, hhmmText, parseHhmm } from '../game/timetableText';
import { hrefFor } from '../navigation';

type Filter = 'all' | CharterKind;

/** Charter flying for tour operators, single trips for groups and aircraft with crew for other airlines (Phase 11.4). */
export function CharterScreen() {
  const { t } = useTranslation();
  const { game, airline } = usePlayer();
  const world = useEngineWorld();
  const [filter, setFilter] = useState<Filter>('all');
  if (!game || !airline || !world) {
    return (
      <div className="screen">
        <h1 className="screen__title">{t('charter.title')}</h1>
        <Panel title={t('charter.title')}>
          <p className="muted">{t('fleet.noGame')}</p>
          <a href={hrefFor('new')} className="button button--primary">
            {t('ops.newGame')}
          </a>
        </Panel>
      </div>
    );
  }
  const tenders = openTenders(game, airline.id).filter((x) => !isCargoKind(x.kind) && (filter === 'all' || x.kind === filter));
  return (
    <div className="screen">
      <h1 className="screen__title">{t('charter.title')}</h1>
      <div className="grid">
        <OverviewPanel game={game} airline={airline} />
        <Panel title={t('charter.tendersTitle')} code="TNDR" className="panel--wide">
          <p className="small muted">{t('charter.tendersIntro')}</p>
          <Segmented
            label={t('charter.filter')}
            value={filter}
            options={(['all', ...CHARTER_KINDS] as Filter[]).map((v) => ({ value: v, label: t(`charter.kind.${v}`) }))}
            onChange={setFilter}
          />
          {tenders.length ? (
            <ul className="cards charter-cards">
              {tenders.map((x) => (
                <TenderCard key={x.id} game={game} world={world} airline={airline} tender={x} />
              ))}
            </ul>
          ) : (
            <p className="muted">{t('charter.noTenders')}</p>
          )}
        </Panel>
        <ContractsPanel game={game} world={world} airline={airline} kinds={CHARTER_KINDS} />
        <ResultsPanel game={game} world={world} airline={airline} kinds={CHARTER_KINDS} />
        <TrustPanel game={game} airline={airline} kinds={CHARTER_KINDS} />
      </div>
    </div>
  );
}

function useBook(game: GameState, airline: Airline) {
  const { language } = useSettings();
  const k = (game.fx[airline.currency] ?? 1) / (game.fx.USD ?? 1);
  const money = (usd: number) => formatMoney(language, { amount: Math.round(usd * k), currency: airline.currency });
  // Block rates are per kg (Phase 11.5c): two decimals.
  const perKg = (usd: number) =>
    new Intl.NumberFormat(language === 'de' ? 'de-AT' : 'en-GB', { style: 'currency', currency: airline.currency, currencyDisplay: 'narrowSymbol', minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(usd * k);
  return { k, money, price: (kind: CharterKind, usd: number) => (kind === 'cargoBlock' ? perKg(usd) : money(usd)) };
}

/** Where a tender or contract flies: a route, or "aircraft with crew based at …". */
function placeOf(t: (key: string, o?: Record<string, unknown>) => string, world: EngineWorld, x: Pick<CharterTender, 'kind' | 'originId' | 'destinationId'>): string {
  return perHour(x.kind) ? t('charter.acmiAt', { base: code(world, x.originId) }) : `${code(world, x.originId)} ⇄ ${code(world, x.destinationId)}`;
}

const code = (world: EngineWorld, id?: string) => (id ? (world.airportById.get(id)?.iata ?? id) : '');

function OverviewPanel({ game, airline }: { game: GameState; airline: Airline }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const fin = game.finance[airline.id];
  const year = toDate(game.time).getUTCFullYear();
  const months = [...(fin?.months ?? []), ...(fin ? [fin.month] : [])].filter((m) => toDate(m.start).getUTCFullYear() === year);
  const revenue = months.reduce((s, m) => s + (m.lines.charter ?? 0), 0);
  const contracts = contractsOf(game, airline.id);
  const running = contracts.filter((c) => c.status === 'live' || c.status === 'upcoming').length;
  return (
    <Panel title={t('charter.overviewTitle')} code="CHTR" className="panel--wide">
      <p className="small">{t('charter.intro')}</p>
      <dl className="facts">
        <dt>{t('charter.openTenders')}</dt>
        <dd className="mono">{formatNumber(language, openTenders(game, airline.id).length)}</dd>
        <dt>{t('charter.contractsRunning')}</dt>
        <dd className="mono">{formatNumber(language, running)}</dd>
        <dt>{t('charter.revenueYear', { year })}</dt>
        <dd className="mono">{formatMoney(language, { amount: Math.round(revenue), currency: airline.currency })}</dd>
      </dl>
      <p className="small muted">{t('charter.howWin', { weight: Math.round(CHARTER.trustWeight * 100) })}</p>
    </Panel>
  );
}

export function TenderCard({ game, world, airline, tender }: { game: GameState; world: EngineWorld; airline: Airline; tender: CharterTender }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const { k, price } = useBook(game, airline);
  const [open, setOpen] = useState(false);
  const date = (time: number) => formatGameDate(language, toDate(time), false);
  const flights = perHour(tender.kind) || tender.kind === 'cargoBlock' ? 0 : operatingDays(tender.from, tender.until, tender.days);
  const [lo, hi] = winningRange(tender);
  const unit = t(`charter.unit.${tender.kind}`);
  const bid = tender.bid;
  return (
    <li className="card">
      <div className="card__head">
        <span className={`chip chip--small ${tender.kind === 'adhoc' ? 'chip--planned' : ''}`}>{t(`charter.kind.${tender.kind}`)}</span>
        <strong>{clientLabel(t, language, tender.client, tender.who)}</strong>
      </div>
      <p className="mono">{placeOf(t, world, tender)}</p>
      <dl className="facts small">
        <dt>{t('charter.period')}</dt>
        <dd>
          {tender.kind === 'adhoc' ? date(tender.from) : `${date(tender.from)} – ${date(tender.until - 1440)}`}
        </dd>
        {tender.kind === 'cargoBlock' && (
          <>
            <dt>{t('cargo.contracts.block')}</dt>
            <dd className="mono">{t('cargo.contracts.blockSize', { tonnes: formatNumber(language, tender.tonnes ?? 0, 1), count: tender.perWeek ?? 0 })}</dd>
          </>
        )}
        {tender.kind === 'cmi' && tender.typeId && (
          <>
            <dt>{t('cargo.contracts.type')}</dt>
            <dd>{getAircraftType(tender.typeId).name}</dd>
          </>
        )}
        {!perHour(tender.kind) && tender.kind !== 'cargoBlock' && (
          <>
            <dt>{t('charter.days')}</dt>
            <dd className="mono">
              {daysText(tender.days)} · {t('charter.flights', { count: flights })}
            </dd>
          </>
        )}
        {tender.depWindow && (
          <>
            <dt>{t('charter.window')}</dt>
            <dd className="mono">
              {hhmmText(tender.depWindow[0])}–{hhmmText(tender.depWindow[1])}
              {tender.groundMin ? ` · ${t('charter.stay', { hours: formatNumber(language, tender.groundMin / 60, 1) })}` : ''}
            </dd>
          </>
        )}
        {!isCargoKind(tender.kind) && (
          <>
            <dt>{tender.kind === 'block' ? t('charter.blockSeats') : t('charter.minSeats')}</dt>
            <dd className="mono">{formatNumber(language, tender.seats)}</dd>
          </>
        )}
        {perHour(tender.kind) && (
          <>
            <dt>{t('charter.hours')}</dt>
            <dd className="mono">
              {formatNumber(language, tender.hoursPerMonth ?? 0)} · {t(tender.wide ? 'charter.wide' : 'charter.narrow')}
            </dd>
          </>
        )}
        <dt>{t('charter.rivals')}</dt>
        <dd className="mono">
          {price(tender.kind, lo)} – {price(tender.kind, hi)} {unit}
        </dd>
        <dt>{t('charter.decision')}</dt>
        <dd>{date(tender.closesAt)}</dd>
      </dl>
      {bid ? (
        <BidShown game={game} airline={airline} tender={tender} />
      ) : open ? (
        <BidForm game={game} world={world} airline={airline} tender={tender} k={k} onDone={() => setOpen(false)} />
      ) : (
        <button type="button" className="button" onClick={() => setOpen(true)}>
          {t('charter.makeBid')}
        </button>
      )}
    </li>
  );
}

function BidShown({ game, airline, tender }: { game: GameState; airline: Airline; tender: CharterTender }) {
  const { t } = useTranslation();
  const { price } = useBook(game, airline);
  const [error, setError] = useState<CommandError | null>(null);
  const bid = tender.bid!;
  const reg = bid.aircraftId ? game.aircraft[bid.aircraftId]?.registration : undefined;
  return (
    <div className="notice notice--planned small">
      <p>
        {t('charter.yourBid', { price: price(tender.kind, bid.priceUsd), unit: t(`charter.unit.${tender.kind}`) })}
        {bid.by ? ` · ${t(`cargo.contracts.by.${bid.by}`)}` : ''}
        {reg ? ` · ${reg}` : ''}
        {bid.dep !== undefined ? ` · ${hhmmText(bid.dep)}` : ''}
      </p>
      <button
        type="button"
        className="button button--small"
        onClick={() => void sendCommand({ type: 'WithdrawCharterBid', airlineId: airline.id, payload: { tenderId: tender.id } }).then((r) => setError(r.ok ? null : r.error))}
      >
        {t('charter.withdraw')}
      </button>
      {error && <p className="notice notice--error">{t(`charter.err.${error}`, { defaultValue: t(`errors.${error}`) })}</p>}
    </div>
  );
}

function BidForm({ game, world, airline, tender, k, onDone }: { game: GameState; world: EngineWorld; airline: Airline; tender: CharterTender; k: number; onDone: () => void }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const { money } = useBook(game, airline);
  const fleet = useMemo(
    () =>
      Object.values(game.aircraft).filter((a) => {
        if (a.airlineId !== airline.id || a.seats < tender.seats) return false;
        const cat = getAircraftType(a.typeId).category;
        if (isAcmi(tender.kind))
          return (cat === 'widebody') === !!tender.wide && cat !== 'turboprop' && cat !== 'regional' && !pairsOfAircraft(game, a.id).length && (tender.kind === 'cargoAcmi') === isFreighter(getAircraftType(a.typeId));
        return stationOf(airline, a) === tender.originId;
      }),
    [game, airline, tender],
  );
  const [aircraftId, setAircraftId] = useState(fleet[0]?.id ?? '');
  const [dep, setDep] = useState(tender.depWindow ? hhmmText(Math.round((tender.depWindow[0] + 60) / 5) * 5) : '08:00');
  // Start at the client's reference price (rounded to hundreds for whole flights).
  const [price, setPrice] = useState(
    tender.kind === 'cargoBlock' ? Math.round(tender.refUsd * k * 100) / 100 : perHour(tender.kind) || tender.kind === 'block' ? Math.round(tender.refUsd * k) : Math.round((tender.refUsd * k) / 100) * 100,
  );
  const [error, setError] = useState<CommandError | null>(null);
  const needsAircraft = tender.kind !== 'block' && tender.kind !== 'cargoBlock' && tender.kind !== 'cmi';
  const est = tender.kind === 'cmi' ? cmiEstimate(game, world, tender) : needsAircraft && aircraftId ? bidEstimate(game, world, tender, aircraftId) : null;
  const priceUsd = price / k;
  const submit = async () => {
    const minutes = parseHhmm(dep);
    const r = await sendCommand({
      type: 'BidCharter',
      airlineId: airline.id,
      payload: { tenderId: tender.id, price, ...(needsAircraft ? { aircraftId } : {}), ...(tender.kind === 'series' || tender.kind === 'adhoc' ? { dep: minutes ?? -1 } : {}) },
    });
    setError(r.ok ? null : r.error);
    if (r.ok) onDone();
  };
  return (
    <div className="charter-bid">
      {needsAircraft &&
        (fleet.length ? (
          <label className="field">
            <span className="field__label">{t('charter.aircraft')}</span>
            <select className="input" value={aircraftId} onChange={(e) => setAircraftId(e.target.value)}>
              {fleet.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.registration} · {getAircraftType(a.typeId).name} · {a.seats}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <p className="small text--caution">{t(tender.kind === 'cargoAcmi' ? 'cargo.contracts.noFreighter' : tender.kind === 'acmi' ? 'charter.noAcmiAircraft' : 'charter.noAircraft')}</p>
        ))}
      <div className="field-row">
        {(tender.kind === 'series' || tender.kind === 'adhoc') && (
          <label className="field">
            <span className="field__label">{t('charter.departure', { airport: code(world, tender.originId) })}</span>
            <input className="input mono" value={dep} onChange={(e) => setDep(e.target.value)} inputMode="numeric" />
          </label>
        )}
        <label className="field">
          <span className="field__label">{t('charter.price', { currency: airline.currency, unit: t(`charter.unit.${tender.kind}`) })}</span>
          <input className="input mono" type="number" min={tender.kind === 'cargoBlock' ? 0.01 : 1} step={tender.kind === 'cargoBlock' ? 0.01 : 1} value={price} onChange={(e) => setPrice(Number(e.target.value))} />
        </label>
      </div>
      {est && (
        <p className="small muted">
          {tender.kind === 'cmi'
            ? t('cargo.contracts.estimateCmi', { costs: money(est.costsUsd), crew: money(est.crewUsd), result: money(priceUsd - est.costsUsd - est.crewUsd) })
            : perHour(tender.kind)
            ? t('charter.estimateAcmi', { costs: money(est.costsUsd), crew: money(est.crewUsd), result: money(priceUsd - est.costsUsd - est.crewUsd) })
            : t('charter.estimate', {
                hours: formatNumber(language, 'blockHours' in est ? Number(est.blockHours) : 1, 1),
                costs: money(est.costsUsd),
                crew: money(est.crewUsd),
                result: money(priceUsd - est.costsUsd - est.crewUsd),
              })}
        </p>
      )}
      {tender.kind === 'block' && <p className="small muted">{t('charter.blockNote', { total: money(priceUsd * tender.seats) })}</p>}
      {tender.kind === 'cargoBlock' && <p className="small muted">{t('cargo.contracts.blockNote', { total: money(blockTermUsd(tender, priceUsd)) })}</p>}
      {tender.kind === 'cmi' && <p className="small muted">{t('cargo.contracts.cmiNote')}</p>}
      {!isCargoKind(tender.kind) && <p className="small muted">{t('charter.estimateNote')}</p>}
      <div className="button-row">
        <button type="button" className="button button--primary" disabled={(needsAircraft && !aircraftId) || !(price > 0)} onClick={() => void submit()}>
          {t('charter.sendBid')}
        </button>
        <button type="button" className="button" onClick={onDone}>
          {t('charter.cancel')}
        </button>
      </div>
      {error && <p className="notice notice--error">{t(`charter.err.${error}`, { defaultValue: t(`errors.${error}`) })}</p>}
    </div>
  );
}

export function ContractsPanel({ game, world, airline, kinds, title }: { game: GameState; world: EngineWorld; airline: Airline; kinds: readonly CharterKind[]; title?: string }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const { money } = useBook(game, airline);
  const [error, setError] = useState<CommandError | null>(null);
  const contracts = contractsOf(game, airline.id).filter((c) => kinds.includes(c.kind));
  const date = (time: number) => formatGameDate(language, toDate(time), false);
  const book = (amount: number) => formatMoney(language, { amount: Math.round(amount), currency: airline.currency });
  const breakIt = (c: CharterContract) => {
    if (!window.confirm(t('charter.breakConfirm', { fee: Math.round(CHARTER.breakFee * 100) }))) return;
    void sendCommand({ type: 'BreakCharter', airlineId: airline.id, payload: { contractId: c.id } }).then((r) => setError(r.ok ? null : r.error));
  };
  return (
    <Panel title={title ?? t('charter.contractsTitle')} code="CNTR" className="panel--wide">
      {contracts.length ? (
        <div className="table-scroll">
          <table className="table">
            <thead>
              <tr>
                <th>{t('charter.client')}</th>
                <th>{t('charter.what')}</th>
                <th>{t('charter.period')}</th>
                <th>{t('charter.status')}</th>
                <th className="num">{t('charter.flownCol')}</th>
                <th className="num">{t('charter.value')}</th>
                <th className="num">{t('charter.earned')}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {contracts.map((c) => (
                <tr key={c.id}>
                  <td>
                    <span className="chip chip--small">{t(`charter.kind.${c.kind}`)}</span> {clientLabel(t, language, c.client, c.who)}
                  </td>
                  <td className="mono">
                    {perHour(c.kind) ? t('charter.acmiAt', { base: code(world, c.originId) }) : `${c.flightNumber ? `${airline.iata} ${c.flightNumber} ` : ''}${code(world, c.originId)}–${code(world, c.destinationId)}`}
                    {c.kind === 'cargoBlock' ? ` · ${t('cargo.contracts.blockSize', { tonnes: formatNumber(language, c.tonnes ?? 0, 1), count: c.perWeek ?? 0 })}` : ''}
                    {c.kind === 'cmi' && c.typeId ? ` · ${getAircraftType(c.typeId).name}` : ''}
                    {c.aircraftId && game.aircraft[c.aircraftId] ? ` · ${game.aircraft[c.aircraftId]!.registration}` : ''}
                    {c.dep !== undefined ? ` · ${hhmmText(c.dep)} ${daysText(c.days)}` : ''}
                  </td>
                  <td>{c.kind === 'adhoc' ? date(c.from) : `${date(c.from)} – ${date(c.until - 1440)}`}</td>
                  <td className={c.status === 'broken' ? 'text--warning' : c.status === 'live' ? 'text--normal' : ''}>{t(`charter.statusName.${c.status}`)}</td>
                  <td className="num mono">
                    {formatNumber(language, c.flown)}
                    {c.cancelled ? <span className="text--warning"> / −{formatNumber(language, c.cancelled)}</span> : null}
                  </td>
                  <td className="num mono">{money(contractValueUsd(c))}</td>
                  <td className="num mono">
                    {book(c.revenue)}
                    {c.penalties ? <span className="text--warning small"> −{book(c.penalties)}</span> : null}
                  </td>
                  <td>
                    {(c.status === 'upcoming' || c.status === 'live') && (
                      <button type="button" className="button button--small" onClick={() => breakIt(c)}>
                        {t('charter.break')}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="muted">{t('charter.noContracts')}</p>
      )}
      <p className="small muted">{kinds.includes('series') ? t('charter.contractsNote', { sub: CHARTER.subCharter }) : t('cargo.contracts.contractsNote')}</p>
      {error && <p className="notice notice--error">{t(`charter.err.${error}`, { defaultValue: t(`errors.${error}`) })}</p>}
    </Panel>
  );
}

export function ResultsPanel({ game, world, airline, kinds }: { game: GameState; world: EngineWorld; airline: Airline; kinds: readonly CharterKind[] }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const { price } = useBook(game, airline);
  const results = (game.charter?.results ?? []).filter((r) => r.airlineId === airline.id && kinds.includes(r.kind)).slice(-12).reverse();
  return (
    <Panel title={t('charter.resultsTitle')} code="RSLT">
      {results.length ? (
        <ul className="plain-list small">
          {results.map((r) => (
            <li key={r.tenderId} className={r.won ? 'text--normal' : ''}>
              {r.won ? '✓' : '✗'} {t(`charter.kind.${r.kind}`)} · {clientLabel(t, language, r.client, r.who)} · {code(world, r.originId)}
              {r.destinationId ? `–${code(world, r.destinationId)}` : ''} ·{' '}
              {r.won
                ? t('charter.wonAt', { price: price(r.kind, r.priceUsd) })
                : t('charter.lostTo', { winner: r.winner || t('charter.anotherAirline'), price: price(r.kind, r.winnerPriceUsd), mine: price(r.kind, r.priceUsd) })}
            </li>
          ))}
        </ul>
      ) : (
        <p className="muted small">{t('charter.noResults')}</p>
      )}
    </Panel>
  );
}

export function TrustPanel({ game, airline, kinds }: { game: GameState; airline: Airline; kinds: readonly CharterKind[] }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  // Cargo clients (forwarders "fwd:…", integrators "int:…") on the Cargo screen, the others on the Charter screen.
  const cargo = kinds.some(isCargoKind);
  const clients = Object.keys(game.charter?.trust[airline.id] ?? {}).filter((c) => (c.startsWith('fwd:') || c.startsWith('int:')) === cargo);
  // Airlines (ACMI) are named by their contracts and results.
  const names = new Map<string, string>();
  for (const x of [...Object.values(game.charter?.contracts ?? {}), ...(game.charter?.results ?? [])]) if (x.who) names.set(x.client, x.who);
  return (
    <Panel title={t('charter.trustTitle')} code="TRST">
      <p className="small muted">{t('charter.trustIntro')}</p>
      {clients.length ? (
        <ul className="plain-list small">
          {clients.map((c) => {
            const v = trustOf(game, airline.id, c);
            return (
              <li key={c}>
                {clientLabel(t, language, c, names.get(c))} ·{' '}
                <span className={`mono ${v >= 0.6 ? 'text--normal' : v < 0.4 ? 'text--warning' : ''}`}>{formatNumber(language, v * 100, 0)} / 100</span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="muted small">{t('charter.noTrust')}</p>
      )}
    </Panel>
  );
}

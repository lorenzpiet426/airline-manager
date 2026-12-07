import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getAircraftType } from '../../data/aircraft';
import { MODELS, type ModelId } from '../../data/businessModels';
import { setupOf } from '../../engine/businessModel';
import type { CommandError } from '../../engine/commands';
import { baseRight } from '../../engine/bases';
import { certificateDate, certified, groupIds, subsidiaryCosts } from '../../engine/group';
import { convert, money } from '../../engine/money';
import { pairsOfAircraft } from '../../engine/schedule';
import type { Airline, GameState } from '../../engine/state';
import { toDate } from '../../engine/time';
import type { EngineWorld } from '../../engine/world';
import { sendCommand, setActiveAirline } from '../../game/store';
import { formatGameDate, formatMoney, formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { Panel } from '../components/Panel';
import { TailFin } from '../components/TailFin';
import { useEngineWorld, useGameWorld } from '../game/useEngineWorld';
import { useParentAirline, usePlayer } from '../game/usePlayer';
import { AirportSearch } from '../map/AirportSearch';
import { hrefFor } from '../navigation';

/** Own subsidiary airlines (Phase 11.3): the group's airlines, founding one, money and aircraft between them. */
export function GroupScreen() {
  const { t } = useTranslation();
  const { game, airline: parent } = useParentAirline();
  const { airline: shown } = usePlayer();
  const world = useEngineWorld();
  if (!game || !parent || !shown || !world) {
    return (
      <div className="screen">
        <h1 className="screen__title">{t('group.title')}</h1>
        <Panel title={t('group.title')}>
          <p className="muted">{t('fleet.noGame')}</p>
          <a href={hrefFor('new')} className="button button--primary">
            {t('ops.newGame')}
          </a>
        </Panel>
      </div>
    );
  }
  const ids = groupIds(game, parent.id);
  return (
    <div className="screen">
      <h1 className="screen__title">{t('group.title')}</h1>
      <div className="grid">
        <AirlinesPanel game={game} world={world} ids={ids} shownId={shown.id} />
        {ids.length > 1 && <MoveMoneyPanel game={game} ids={ids} />}
        {ids.length > 1 && <MoveAircraftPanel game={game} ids={ids} shown={shown} />}
        <FoundPanel game={game} world={world} parent={parent} />
      </div>
    </div>
  );
}

function useRun() {
  const [error, setError] = useState<CommandError | null>(null);
  const run = async (command: Parameters<typeof sendCommand>[0]) => {
    const r = await sendCommand(command);
    setError(r.ok ? null : r.error);
    return r;
  };
  return { error, run };
}

/** The group's airlines with their key figures, and the group added up. */
function AirlinesPanel({ game, world, ids, shownId }: { game: GameState; world: EngineWorld; ids: string[]; shownId: string }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const parent = game.airlines[ids[0]!]!;
  const inParent = (a: Airline, amount: number) => convert(money(amount, a.currency), parent.currency, game.fx).amount;
  const fmt = (amount: number) => formatMoney(language, { amount: Math.round(amount), currency: parent.currency });
  const lastWeek = (a: Airline) => {
    const w = game.finance[a.id]?.history.at(-1);
    if (!w) return null;
    const revenue = (w.lines.revenue ?? 0) + (w.lines.ancillary ?? 0);
    const costs = Object.entries(w.lines).reduce((n, [k, v]) => n + (k === 'revenue' || k === 'ancillary' ? 0 : (v ?? 0)), 0);
    return { revenue: inParent(a, revenue), result: inParent(a, revenue - costs) };
  };
  let cash = 0;
  let revenue = 0;
  let result = 0;
  for (const id of ids) {
    const a = game.airlines[id]!;
    cash += inParent(a, a.cash.amount);
    const w = lastWeek(a);
    revenue += w?.revenue ?? 0;
    result += w?.result ?? 0;
  }
  return (
    <Panel title={t('group.airlinesTitle')} code="GRP" className="panel--wide">
      <p className="small muted">{t(ids.length > 1 ? 'group.intro' : 'group.introAlone')}</p>
      <div className="table-scroll">
        <table className="table">
          <thead>
            <tr>
              <th>{t('group.airline')}</th>
              <th>{t('group.model')}</th>
              <th>{t('group.hub')}</th>
              <th className="num">{t('group.aircraft')}</th>
              <th className="num">{t('group.routes')}</th>
              <th className="num">{t('group.cash')}</th>
              <th className="num">{t('group.lastWeek')}</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {ids.map((id) => {
              const a = game.airlines[id]!;
              const w = lastWeek(a);
              return (
                <tr key={id}>
                  <td>
                    <span className="mono">{a.iata}</span> {a.name}
                    <div className="small muted">
                      {a.parentId ? t('group.subsidiary') : t('group.parent')}
                      {!certified(a, game.time) && <span className="text--caution"> · {t('group.certificateOn', { date: formatGameDate(language, toDate(a.certificateAt!), false) })}</span>}
                    </div>
                  </td>
                  <td>{t(`business.model.${setupOf(a).model}`)}</td>
                  <td className="mono">{world.airportById.get(a.hubId)?.iata ?? a.hubId}</td>
                  <td className="num mono">{Object.values(game.aircraft).filter((x) => x.airlineId === id).length}</td>
                  <td className="num mono">{Object.values(game.routes).filter((r) => r.airlineId === id).length}</td>
                  <td className="num mono">{fmt(inParent(a, a.cash.amount))}</td>
                  <td className={`num mono ${w && w.result < 0 ? 'text--warning' : ''}`}>{w ? fmt(w.result) : '–'}</td>
                  <td>
                    {id === shownId ? (
                      <span className="chip">{t('group.shown')}</span>
                    ) : (
                      <button type="button" className="button button--small" onClick={() => setActiveAirline(id)}>
                        {t('group.show')}
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
          {ids.length > 1 && (
            <tfoot>
              <tr>
                <td colSpan={5}>{t('group.total')}</td>
                <td className="num mono">{fmt(cash)}</td>
                <td className={`num mono ${result < 0 ? 'text--warning' : ''}`}>{fmt(result)}</td>
                <td className="small muted">{t('group.revenueWeek', { amount: fmt(revenue) })}</td>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      <p className="small muted">{t('group.rules')}</p>
    </Panel>
  );
}

/** Capital to a subsidiary, or a dividend back. */
function MoveMoneyPanel({ game, ids }: { game: GameState; ids: string[] }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const { error, run } = useRun();
  const [from, setFrom] = useState(ids[0]!);
  const [to, setTo] = useState(ids[1]!);
  const [millions, setMillions] = useState(5);
  const source = game.airlines[from]!;
  const done = (ok: boolean) => ok && setMillions(5);
  return (
    <Panel title={t('group.moneyTitle')} code="CASH">
      <p className="small muted">{t('group.moneyIntro')}</p>
      <div className="field-row">
        <label className="field">
          <span className="field__label">{t('group.from')}</span>
          <select className="input" value={from} onChange={(e) => setFrom(e.target.value)}>
            {ids.map((id) => (
              <option key={id} value={id}>
                {game.airlines[id]!.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span className="field__label">{t('group.to')}</span>
          <select className="input" value={to} onChange={(e) => setTo(e.target.value)}>
            {ids.map((id) => (
              <option key={id} value={id}>
                {game.airlines[id]!.name}
              </option>
            ))}
          </select>
        </label>
        <label className="field">
          <span className="field__label">{t('group.amountMillions', { currency: source.currency })}</span>
          <input className="input mono" type="number" min={0.1} step={0.5} value={millions} onChange={(e) => setMillions(Number(e.target.value))} />
        </label>
      </div>
      <p className="small muted">{t('group.available', { amount: formatMoney(language, source.cash) })}</p>
      <button
        type="button"
        className="button button--primary"
        disabled={from === to || !(millions > 0)}
        onClick={() => void run({ type: 'TransferCapital', airlineId: from, payload: { toId: to, amount: Math.round(millions * 1e6) } }).then((r) => done(r.ok))}
      >
        {t('group.moveMoney')}
      </button>
      {error && <p className="notice notice--error">{t(`errors.${error}`)}</p>}
    </Panel>
  );
}

/** Aircraft without flights of the airline shown, to another airline of the group. */
function MoveAircraftPanel({ game, ids, shown }: { game: GameState; ids: string[]; shown: Airline }) {
  const { t } = useTranslation();
  const { error, run } = useRun();
  const others = ids.filter((id) => id !== shown.id);
  const [to, setTo] = useState(others[0]!);
  const fleet = Object.values(game.aircraft).filter((a) => a.airlineId === shown.id && !a.order);
  return (
    <Panel title={t('group.aircraftTitle', { name: shown.name })} code="ACFT">
      <p className="small muted">{t('group.aircraftIntro')}</p>
      <label className="field">
        <span className="field__label">{t('group.to')}</span>
        <select className="input" value={to} onChange={(e) => setTo(e.target.value)}>
          {others.map((id) => (
            <option key={id} value={id}>
              {game.airlines[id]!.name}
            </option>
          ))}
        </select>
      </label>
      {fleet.length ? (
        <table className="table">
          <tbody>
            {fleet.map((a) => {
              const flying = pairsOfAircraft(game, a.id).length > 0;
              return (
                <tr key={a.id}>
                  <td className="mono">{a.registration}</td>
                  <td>{getAircraftType(a.typeId).name}</td>
                  <td>
                    {flying ? (
                      <span className="small muted">{t('group.hasFlights')}</span>
                    ) : (
                      <button
                        type="button"
                        className="button button--small"
                        onClick={() => window.confirm(t('group.moveConfirm', { reg: a.registration, name: game.airlines[to]!.name })) && void run({ type: 'TransferAircraft', airlineId: shown.id, payload: { aircraftId: a.id, toId: to } })}
                      >
                        {t('group.moveAircraft')}
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : (
        <p className="muted">{t('group.noAircraft')}</p>
      )}
      {error && <p className="notice notice--error">{t(`errors.${error}`)}</p>}
    </Panel>
  );
}

/** Founding an own subsidiary: identity, hub, business model and starting capital. */
function FoundPanel({ game, world, parent }: { game: GameState; world: EngineWorld; parent: Airline }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const screenWorld = useGameWorld();
  const { error, run } = useRun();
  const { setup, minCapital } = subsidiaryCosts(game, parent);
  const [name, setName] = useState('');
  const [iata, setIata] = useState('');
  const [icao, setIcao] = useState('');
  const [colors, setColors] = useState<[string, string]>([parent.colors.secondary === '#ffffff' ? '#ffcc00' : parent.colors.secondary, parent.colors.primary]);
  const [hubId, setHubId] = useState(parent.hubId);
  const [searching, setSearching] = useState(false);
  const [model, setModel] = useState<ModelId>('lowcost');
  const [millions, setMillions] = useState(Math.ceil((minCapital * 2) / 1e6));
  const capital = Math.round(millions * 1e6);
  const fmt = (amount: number) => formatMoney(language, { amount: Math.round(amount), currency: parent.currency });
  const right = baseRight(game, world, parent, hubId);
  const hub = world.airportById.get(hubId);
  const cashAfter = parent.cash.amount - capital - setup;
  const reset = () => {
    setName('');
    setIata('');
    setIcao('');
    setSearching(false);
  };
  return (
    <Panel title={t('group.foundTitle')} code="NEW" className="panel--wide">
      <p className="small muted">{t('group.foundIntro')}</p>
      <div className="identity">
        <TailFin primary={colors[0]} secondary={colors[1]} code={iata || '··'} size={80} />
        <div className="identity__fields">
          <label className="field">
            <span className="field__label">{t('newGame.name')}</span>
            <input className="input" value={name} maxLength={40} placeholder={t('group.namePlaceholder')} onChange={(e) => setName(e.target.value)} />
          </label>
          <div className="field-row">
            <label className="field">
              <span className="field__label">{t('newGame.iata')}</span>
              <input className="input mono" value={iata} maxLength={2} autoCapitalize="characters" onChange={(e) => setIata(e.target.value.toUpperCase())} />
            </label>
            <label className="field">
              <span className="field__label">{t('newGame.icao')}</span>
              <input className="input mono" value={icao} maxLength={3} autoCapitalize="characters" onChange={(e) => setIcao(e.target.value.toUpperCase())} />
            </label>
            <label className="colorpick">
              <input type="color" value={colors[0]} onChange={(e) => setColors([e.target.value, colors[1]])} />
              <span className="small">{t('newGame.colorMain')}</span>
            </label>
            <label className="colorpick">
              <input type="color" value={colors[1]} onChange={(e) => setColors([colors[0], e.target.value])} />
              <span className="small">{t('newGame.colorSecond')}</span>
            </label>
          </div>
        </div>
      </div>

      <span className="field__label">{t('group.hub')}</span>
      {searching && screenWorld ? (
        <AirportSearch
          world={screenWorld}
          onPick={(a) => {
            setHubId(a.id);
            setSearching(false);
          }}
        />
      ) : (
        <p>
          <span className="mono">{hub?.iata ?? hubId}</span> · {hub?.name}{' '}
          <button type="button" className="button button--small" onClick={() => setSearching(true)}>
            {t('network.change')}
          </button>
        </p>
      )}
      {right && <p className="small text--caution">{t(`errors.${right}`)}</p>}

      <span className="field__label">{t('group.model')}</span>
      <div className="choices">
        {MODELS.map((m) => (
          <button key={m} type="button" className={`choice${m === model ? ' choice--active' : ''}`} aria-pressed={m === model} onClick={() => setModel(m)}>
            <span className="choice__title">{t(`business.model.${m}`)}</span>
            <span className="muted small">{t(`business.modelHint.${m}`)}</span>
          </button>
        ))}
      </div>

      <label className="field">
        <span className="field__label">{t('group.capitalMillions', { currency: parent.currency })}</span>
        <input className="input mono" type="number" min={Math.ceil(minCapital / 1e6)} step={1} value={millions} onChange={(e) => setMillions(Number(e.target.value))} />
      </label>
      <dl className="facts facts--compact">
        <dt>{t('group.minCapital')}</dt>
        <dd className="mono">{fmt(minCapital)}</dd>
        <dt>{t('group.setup')}</dt>
        <dd className="mono">{fmt(setup)}</dd>
        <dt>{t('group.certificate')}</dt>
        <dd className="mono">{formatGameDate(language, toDate(certificateDate(game, world, parent, hubId)), false)}</dd>
        <dt>{t('group.cashAfter')}</dt>
        <dd className={`mono ${cashAfter < 0 ? 'text--warning' : ''}`}>{fmt(cashAfter)}</dd>
      </dl>
      <p className="small muted">{t('group.afterFounding', { months: formatNumber(language, 3) })}</p>
      <button
        type="button"
        className="button button--primary"
        disabled={!!right || name.trim().length < 2 || iata.length !== 2 || icao.length !== 3 || capital < minCapital}
        onClick={() =>
          window.confirm(t('group.foundConfirm', { name, capital: fmt(capital), setup: fmt(setup) })) &&
          void run({ type: 'FoundSubsidiary', airlineId: parent.id, payload: { name, iata, icao, primary: colors[0], secondary: colors[1], hubId, model, capital } }).then((r) => {
            if (r.ok && r.id) {
              reset();
              setActiveAirline(r.id);
            }
          })
        }
      >
        {t('group.found')}
      </button>
      {error && <p className="notice notice--error">{t(`errors.${error}`)}</p>}
    </Panel>
  );
}

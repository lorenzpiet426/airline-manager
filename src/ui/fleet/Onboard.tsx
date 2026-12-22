import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getAircraftType } from '../../data/aircraft';
import { BANDS, IFE_LEVELS, KIT_LEVELS, MEAL_LEVELS, WIFI_LEVELS, mealCostUsd, type Band, type IfeLevel, type MealLevel, type WifiLevel } from '../../data/onboard';
import type { CommandError } from '../../engine/commands';
import { extraAvailable, fitProblem, fitQuote, fleetHardware, hardwareOf, onboardOf, productKind, targetHardware, typicalExtra, typicalGround } from '../../engine/onboard';
import { SALE_EXTRAS, saleModes, type SaleMode } from '../../data/onboardSales';
import { GROUND_EXTRAS, groundModes, type GroundMode } from '../../data/ground';
import type { Aircraft, Airline, CabinClass, GameState } from '../../engine/state';
import { toDate } from '../../engine/time';
import { cpiOf } from '../../data/inflation';
import { sendCommand } from '../../game/store';
import { formatMoney } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { Panel } from '../components/Panel';

const T: Record<Band, number> = { short: 0, medium: 0.5, long: 1 };

/** Meals, drinks, kits and bedding for the whole airline, and the fleet's Wi-Fi and entertainment (2026-12-13). */
export type OnboardPart = 'meals' | 'ground' | 'sales' | 'fleet';
const ALL_PARTS: readonly OnboardPart[] = ['meals', 'ground', 'sales', 'fleet'];

export function OnboardService({ game, airline, parts = ALL_PARTS }: { game: GameState; airline: Airline; parts?: readonly OnboardPart[] }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const [error, setError] = useState<CommandError | null>(null);
  const run = (c: Parameters<typeof sendCommand>[0]) => void sendCommand(c).then((r) => setError(r.ok ? null : r.error));
  const ctx = onboardOf(game, airline).onboard;
  if (!ctx) return null;
  const classes = new Set<CabinClass>();
  for (const a of Object.values(game.aircraft)) if (a.airlineId === airline.id) for (const s of a.cabin) if (s.seats > 0) classes.add(s.cls);
  const shown = (['F', 'J', 'W', 'Y'] as const).filter((c) => classes.has(c));
  const k = (game.fx[airline.currency] ?? 1) / (game.fx.USD ?? 1);
  const lv = cpiOf(toDate(game.time).getUTCFullYear()) / cpiOf(2025);
  const cost = (usd: number) => formatMoney(language, { amount: Math.round(usd * lv * k), currency: airline.currency });
  const fleet = fleetHardware(game, airline);
  return (
    <>
      {parts.includes('meals') && (
      <Panel title={t('onboard.title')} code="SVC" className="panel--wide">
        <p className="small muted">{t('onboard.intro')}</p>
        {ctx.cateringPaid && <p className="small">{t('onboard.paidCatering')}</p>}
        {error && <p className="notice notice--error">{t(`errors.${error}`)}</p>}
        {shown.length === 0 ? (
          <p className="small muted">{t('onboard.noFleet')}</p>
        ) : (
          <div className="table-scroll">
            <table className="table">
              <thead>
                <tr>
                  <th>{t('onboard.class')}</th>
                  {BANDS.map((b) => (
                    <th key={b}>{t(`onboard.band.${b}`)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shown.map((cls) => (
                  <tr key={cls}>
                    <td>{t(`cabin.class.${cls}`)}</td>
                    {BANDS.map((band) => {
                      const now = ctx.meal(cls, band);
                      const locked = cls === 'Y' && ctx.cateringPaid;
                      return (
                        <td key={band}>
                          <select
                            className="input"
                            value={now}
                            disabled={locked}
                            onChange={(e) => run({ type: 'SetService', airlineId: airline.id, payload: { cls, band, meal: e.target.value as MealLevel } })}
                          >
                            {MEAL_LEVELS.filter((m) => cls === 'Y' || m !== 'bob').map((m) => (
                              <option key={m} value={m}>
                                {t(`onboard.meal.${m}`)} · {cost(mealCostUsd(cls, m, T[band]))}
                              </option>
                            ))}
                          </select>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="small muted">{t('onboard.mealHint')}</p>
        {(['J', 'F'] as const)
          .filter((c) => classes.has(c))
          .map((cls) => (
            <label key={cls} className="field">
              <span className="field__label">{t('onboard.kits', { cls: t(`cabin.class.${cls}`) })}</span>
              <select className="input" value={ctx.kit(cls)} onChange={(e) => run({ type: 'SetService', airlineId: airline.id, payload: { cls, kit: e.target.value as (typeof KIT_LEVELS)[number] } })}>
                {KIT_LEVELS.map((kit) => (
                  <option key={kit} value={kit}>
                    {t(`onboard.kit.${kit}`)}
                  </option>
                ))}
              </select>
            </label>
          ))}
      </Panel>
      )}
      {parts.includes('ground') && (
      <Panel title={t('ground.title')} code="GND" className="panel--wide">
        <p className="small muted">{t('ground.intro')}</p>
        {shown.length > 0 && (
          <div className="table-scroll">
            <table className="table extras-table">
              <thead>
                <tr>
                  <th>{t('ground.extra')}</th>
                  {shown.map((cls) => (
                    <th key={cls}>{t(`cabin.class.${cls}`)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {GROUND_EXTRAS.map((extra) => (
                  <tr key={extra}>
                    <td>
                      {t(`ground.name.${extra}`)}
                      <div className="small muted">{t(`ground.hint.${extra}`)}</div>
                    </td>
                    {shown.map((cls) => {
                      const modes = groundModes(extra, cls);
                      if (!modes.length) return <td key={cls} className="muted small">{extra === 'lounge' ? t('ground.loungeSettings') : '–'}</td>;
                      const now = ctx.ground(cls, extra);
                      const typical = typicalGround(ctx.kind, ctx.seatsPaid, cls, extra);
                      return (
                        <td key={cls}>
                          <select className="input" value={now} onChange={(e) => run({ type: 'SetGround', airlineId: airline.id, payload: { extra, cls, mode: e.target.value as GroundMode } })}>
                            {modes.map((m) => (
                              <option key={m} value={m}>
                                {t(`ground.mode.${m}`)}
                                {m === typical ? ` (${t('ground.usual')})` : ''}
                              </option>
                            ))}
                          </select>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="small muted">{t('ground.note')}</p>
      </Panel>
      )}
      {parts.includes('sales') && (
      <Panel title={t('sales.title')} code="SALE" className="panel--wide">
        <p className="small muted">{t('sales.intro')}</p>
        {shown.length > 0 && (
          <div className="table-scroll">
            <table className="table extras-table">
              <thead>
                <tr>
                  <th>{t('sales.extra')}</th>
                  {shown.map((cls) => (
                    <th key={cls}>{t(`cabin.class.${cls}`)}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {SALE_EXTRAS.map((extra) => (
                  <tr key={extra}>
                    <td>
                      {t(`sales.name.${extra}`)}
                      <div className="small muted">{t(`sales.hint.${extra}`)}</div>
                    </td>
                    {shown.map((cls) => {
                      if (!extraAvailable(extra, ctx.year)) return <td key={cls} className="muted small">{t('sales.notYet')}</td>;
                      const modes = saleModes(extra, cls, ctx.seatsPaid);
                      if (!modes.length) return <td key={cls} className="muted small">{extra === 'legroom' && ctx.seatsPaid && (cls === 'Y' || cls === 'W') ? t('sales.withSeatFees') : '–'}</td>;
                      const now = ctx.extra(cls, extra);
                      const typical = typicalExtra(ctx.year, cls, extra);
                      return (
                        <td key={cls}>
                          <select className="input" value={now} onChange={(e) => run({ type: 'SetExtra', airlineId: airline.id, payload: { extra, cls, mode: e.target.value as SaleMode } })}>
                            {modes.map((m) => (
                              <option key={m} value={m}>
                                {t(`sales.mode.${extra === 'wifiPlans' ? `wifi_${m}` : m}`)}
                                {m === typical ? ` (${t('ground.usual')})` : ''}
                              </option>
                            ))}
                          </select>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="small muted">{t('sales.note')}</p>
      </Panel>
      )}
      {parts.includes('fleet') && (
      <Panel title={t('onboard.fleetTitle')} code="WIFI" className="panel--wide">
        <p className="small muted">{t('onboard.fleetIntro')}</p>
        {fleet.length > 0 && (
          <ul className="plain-list">
            {fleet.map((f) => (
              <li key={`${f.typeId}|${f.hw.wifi}|${f.hw.ife}|${f.hw.tech ?? ''}`} className="small">
                <strong>{getAircraftType(f.typeId).name}</strong> × {f.count}: {hwText(t, f.hw.wifi, f.hw.ife, f.hw.tech)} {f.typical && <span className="muted">({t('onboard.typical')})</span>}
              </li>
            ))}
          </ul>
        )}
      </Panel>
      )}
    </>
  );
}

type Tr = ReturnType<typeof useTranslation>['t'];
const hwText = (t: Tr, wifi: WifiLevel, ife: IfeLevel, tech?: string) => `${t(`onboard.wifi.${wifi}`)}${wifi !== 'none' && tech ? ` (${t(`onboard.tech.${tech}`)})` : ''} · ${t(`onboard.ife.${ife}`)}`;

/** On a fleet card: the aircraft's Wi-Fi and entertainment, and changing them (now or with the next heavy check). */
export function AircraftOnboard({ game, airline, aircraft }: { game: GameState; airline: Airline; aircraft: Aircraft }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const [error, setError] = useState<CommandError | null>(null);
  const [open, setOpen] = useState(false);
  const y = toDate(game.time).getUTCFullYear();
  const hw = hardwareOf(aircraft, productKind(airline), y);
  const [wifi, setWifi] = useState<WifiLevel>(hw.wifi);
  const [ife, setIfe] = useState<IfeLevel>(hw.ife);
  const type = getAircraftType(aircraft.typeId);
  if (type.payloadT) return null;
  const k = (game.fx[airline.currency] ?? 1) / (game.fx.USD ?? 1);
  const problem = fitProblem(game, aircraft, { wifi, ife });
  const q = fitQuote(game, airline, aircraft, targetHardware(game, airline, aircraft, { wifi, ife }));
  const changed = wifi !== hw.wifi || ife !== hw.ife;
  const run = (when: 'now' | 'atCheck') =>
    void sendCommand({ type: 'SetOnboard', airlineId: airline.id, payload: { aircraftId: aircraft.id, wifi, ife, when } }).then((r) => {
      setError(r.ok ? null : r.error);
      if (r.ok) setOpen(false);
    });
  return (
    <div className="small">
      <span className="field__label">{t('onboard.onAircraft')}</span> {hwText(t, hw.wifi, hw.ife, hw.tech)}
      {aircraft.onboardAtCheck && <span className="chip chip--small chip--planned">{t('onboard.atCheck', { what: hwText(t, aircraft.onboardAtCheck.wifi, aircraft.onboardAtCheck.ife) })}</span>}{' '}
      {!open ? (
        <button type="button" className="button button--small" onClick={() => setOpen(true)}>
          {t('onboard.change')}
        </button>
      ) : (
        <div className="field-row">
          <select className="input" value={wifi} onChange={(e) => setWifi(e.target.value as WifiLevel)}>
            {WIFI_LEVELS.map((w) => (
              <option key={w} value={w}>
                {t(`onboard.wifi.${w}`)}
              </option>
            ))}
          </select>
          <select className="input" value={ife} onChange={(e) => setIfe(e.target.value as IfeLevel)}>
            {IFE_LEVELS.map((x) => (
              <option key={x} value={x}>
                {t(`onboard.ife.${x}`)}
              </option>
            ))}
          </select>
          {problem ? (
            <span className="text--caution">{t(`errors.${problem}`)}</span>
          ) : (
            changed && (
              <>
                {q.costUsd > 0 && aircraft.status !== 'delivering' && (
                  <button type="button" className="button button--small" onClick={() => run('atCheck')}>
                    {t('onboard.withCheck', { cost: formatMoney(language, { amount: Math.round(q.costUsd * k), currency: airline.currency }) })}
                  </button>
                )}
                <button type="button" className="button button--small" onClick={() => run('now')}>
                  {q.costUsd > 0
                    ? t('onboard.now', { days: aircraft.status === 'delivering' ? 0 : q.days, cost: formatMoney(language, { amount: Math.round(q.costUsd * k), currency: airline.currency }) })
                    : t('onboard.free')}
                </button>
              </>
            )
          )}
          <button type="button" className="button button--small" onClick={() => setOpen(false)}>
            {t('common.cancel')}
          </button>
        </div>
      )}
      {error && <p className="notice notice--error">{t(`errors.${error}`)}</p>}
    </div>
  );
}

// Cabin programmes (2026-12-26): the ones running (stages, budget, every aircraft) and a planner in four steps:
// aircraft, cabin, seats by real makers (or Wi-Fi by its suppliers), rollout and budget.
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getAircraftType, isFreighter } from '../../data/aircraft';
import type { IfeLevel, WifiLevel } from '../../data/onboard';
import { SEAT_MODELS, seatModelById, type SeatFinish } from '../../data/seatModels';
import { modelFits, seatPriceUsd, validateCabin } from '../../engine/cabins';
import { makerQueue, planProgramme, programmeFor, programmesOf, running, suppliersIn, unapprovedSeats, type ProgrammeDraft } from '../../engine/cabinProgramme';
import type { Command, CommandError } from '../../engine/commands';
import { priceLevelAt } from '../../engine/era';
import { currentLivery } from '../../engine/livery';
import { hardwareOf, productKind } from '../../engine/onboard';
import type { Airline, CabinLayout, CabinProgramme, CabinSection, GameState } from '../../engine/state';
import { toDate, yearOf, type SimTime } from '../../engine/time';
import { programmeEffect, sendCommand } from '../../game/store';
import { formatGameDate, formatMoney, formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { Panel } from '../components/Panel';
import { Segmented } from '../components/Segmented';
import { CabinDesigner } from '../fleet/CabinDesigner';
import { hrefFor, useRouteParam } from '../navigation';
import { ScreenPicture, SeatPicture, paintOf } from './Pictures';

const STAGES = ['design', 'approval', 'first', 'rollout'] as const;
const WIFIS: readonly WifiLevel[] = ['none', 'paid', 'free'];
const IFES: readonly IfeLevel[] = ['none', 'stream', 'seatback'];

/** Where the planner opens (a link from the journey, a layout or a fleet card). */
export const programmeHref = (kind: 'seats' | 'wifi', typeId?: string, layoutId?: string) =>
  hrefFor('product', { tab: kind === 'seats' ? 'cabins' : 'wifi', plan: typeId ?? 'new', ...(layoutId ? { layout: layoutId } : {}) });

function useFormat(game: GameState, airline: Airline) {
  const { language } = useSettings();
  const k = (game.fx[airline.currency] ?? 1) / (game.fx.USD ?? 1);
  return {
    language,
    money: (usd: number) => formatMoney(language, { amount: Math.round(usd * k), currency: airline.currency }),
    date: (at: SimTime) => formatGameDate(language, toDate(at), false),
    num: (n: number, digits = 0) => formatNumber(language, n, digits),
    signed: (n: number, digits = 1) => `${n > 0 ? '+' : n < 0 ? '−' : '±'}${formatNumber(language, Math.abs(n), digits)}`,
  };
}

export function Programmes({ game, airline, kind }: { game: GameState; airline: Airline; kind: 'seats' | 'wifi' }) {
  const { t } = useTranslation();
  const f = useFormat(game, airline);
  const plan = useRouteParam('plan');
  const layout = useRouteParam('layout');
  const list = programmesOf(airline).filter((p) => p.kind === kind);
  const live = list.filter(running);
  const past = list.filter((p) => !running(p)).reverse();
  const close = () => (window.location.hash = hrefFor('product', { tab: kind === 'seats' ? 'cabins' : 'wifi' }).replace(/^#/, ''));
  return (
    <>
      <Panel title={t(kind === 'seats' ? 'cabinProg.title' : 'cabinProg.titleWifi')} code="PROG" className="panel--wide">
        <p className="small muted">{t(kind === 'seats' ? 'cabinProg.intro' : 'cabinProg.introWifi')}</p>
        {live.map((p) => (
          <Running key={p.id} game={game} airline={airline} p={p} />
        ))}
        {!live.length && <p>{t('cabinProg.none')}</p>}
        {!plan && (
          <a className="button button--primary" href={programmeHref(kind)}>
            {t(kind === 'seats' ? 'cabinProg.new' : 'cabinProg.newWifi')}
          </a>
        )}
        {past.length > 0 && (
          <details>
            <summary className="small">{t('cabinProg.finished')}</summary>
            <ul className="plain-list small">
              {past.map((p) => (
                <li key={p.id}>
                  <strong>{p.name}</strong> · {t(`cabinProg.stage.${p.stage}`)} · {t('cabinProg.ended', { date: f.date(p.endedAt ?? p.startedAt), count: p.done.length })}
                </li>
              ))}
            </ul>
          </details>
        )}
      </Panel>
      {plan && <Planner key={`${kind}|${plan}|${layout ?? ''}`} game={game} airline={airline} kind={kind} typeId={plan === 'new' ? undefined : plan} layoutId={layout ?? undefined} onClose={close} />}
    </>
  );
}

function Running({ game, airline, p }: { game: GameState; airline: Airline; p: CabinProgramme }) {
  const { t } = useTranslation();
  const f = useFormat(game, airline);
  const [error, setError] = useState<CommandError | null>(null);
  const change = (payload: Omit<Extract<Command, { type: 'ChangeCabinProgramme' }>['payload'], 'id'>) =>
    void sendCommand({ type: 'ChangeCabinProgramme', airlineId: airline.id, payload: { id: p.id, ...payload } }).then((r) => setError(r.ok ? null : r.error));
  const at = STAGES.indexOf(p.stage as (typeof STAGES)[number]);
  const dates = [t('cabinProg.until', { date: f.date(p.designUntil) }), t('cabinProg.until', { date: f.date(p.expectedFirst) }), t(at >= 2 ? 'cabinProg.from' : 'cabinProg.about', { date: f.date(p.expectedFirst) }), p.stage === 'first' ? t('cabinProg.about', { date: f.date(p.nextAt[0] ?? p.expectedFirst) }) : ''];
  const total = p.done.length + p.queue.length;
  const d = toDate(game.time);
  const md = (d.getUTCMonth() + 1) * 100 + d.getUTCDate();
  const resting = p.stage === 'rollout' && p.rollout === 'lines' && p.restSummer && md >= 615 && md < 915;
  const tails = [...p.done, ...p.queue].map((id) => game.aircraft[id]).filter((a) => !!a);
  return (
    <section className="prog">
      <h3 className="prog__title">
        {p.name} <span className="small muted">{getAircraftType(p.typeId).name}</span>
      </h3>
      <ol className="prog__stages">
        {STAGES.map((s, i) => (
          <li key={s} className={i < at ? 'is-done' : i === at ? 'is-now' : ''} aria-current={i === at ? 'step' : undefined}>
            <span>{t(`cabinProg.stage.${s}`)}</span>
            <span className="small muted">{dates[i]}</span>
          </li>
        ))}
      </ol>
      {p.expectedFirst !== p.plannedFirst && at < 2 && <p className="notice notice--error small">{t('cabinProg.late', { count: Math.max(1, Math.round(p.delayDays / 30)), date: f.date(p.expectedFirst), planned: f.date(p.plannedFirst) })}</p>}
      {p.short && <p className="notice notice--error small">{t('cabinProg.short')}</p>}
      {p.paused ? <p className="small text--caution">{t('cabinProg.isPaused')}</p> : resting && <p className="small muted">{t('cabinProg.resting')}</p>}
      <div className="prog__bar" role="img" aria-label={t('cabinProg.budget', { spent: f.money(p.spentUsd), budget: f.money(p.budgetUsd) })}>
        <span style={{ width: `${Math.min(100, (p.spentUsd / Math.max(1, p.budgetUsd)) * 100)}%` }} />
      </div>
      <p className="small">
        {t('cabinProg.budget', { spent: f.money(p.spentUsd), budget: f.money(p.budgetUsd) })} · {t('cabinProg.aircraft', { done: p.done.length, total })}
      </p>
      <ul className="prog__tails">
        {tails.map((a) => {
          const inHangar = (a!.refitUntil ?? 0) > game.time && p.done.includes(a!.id);
          const state = inHangar ? 'in' : p.done.includes(a!.id) ? 'done' : 'wait';
          return (
            <li key={a!.id}>
              <a className={`prog__tail prog__tail--${state} mono`} href={hrefFor('plane', { id: a!.id })} title={t(`cabinProg.tail.${state}`, { date: inHangar ? f.date(a!.refitUntil!) : '' })}>
                {state === 'done' ? '✓ ' : state === 'in' ? '⚙ ' : ''}
                {a!.registration}
              </a>
            </li>
          );
        })}
      </ul>
      <div className="toolbar-row">
        <Segmented label={t('cabinProg.how')} value={p.rollout} options={(['lines', 'checks'] as const).map((v) => ({ value: v, label: t(`cabinProg.mode.${v}`) }))} onChange={(rollout) => change({ rollout })} />
        {p.rollout === 'lines' && <span className="small">{t('cabinProg.lines')}</span>}
        {p.rollout === 'lines' && <Segmented label={t('cabinProg.lines')} value={String(p.lines)} options={['1', '2', '3'].map((v) => ({ value: v, label: v }))} onChange={(v) => change({ lines: Number(v) })} />}
        <button type="button" className="button button--small" onClick={() => change({ paused: !p.paused })}>
          {t(p.paused ? 'cabinProg.resume' : 'cabinProg.pause')}
        </button>
        <button type="button" className="button button--small" onClick={() => window.confirm(t('cabinProg.stopConfirm', { name: p.name })) && change({ stop: true })}>
          {t('cabinProg.stop')}
        </button>
      </div>
      {p.rollout === 'lines' && (
        <label className="check small">
          <input type="checkbox" checked={p.restSummer} onChange={(e) => change({ restSummer: e.target.checked })} /> {t('cabinProg.summer')}
        </label>
      )}
      {error && <p className="notice notice--error">{t(`errors.${error}`)}</p>}
    </section>
  );
}

function Planner({ game, airline, kind, typeId, layoutId, onClose }: { game: GameState; airline: Airline; kind: 'seats' | 'wifi'; typeId?: string | undefined; layoutId?: string | undefined; onClose: () => void }) {
  const { t } = useTranslation();
  const f = useFormat(game, airline);
  const y = yearOf(game.time);
  const types = useMemo(() => {
    const n = new Map<string, number>();
    for (const a of Object.values(game.aircraft)) {
      const type = getAircraftType(a.typeId);
      if (a.airlineId === airline.id && a.status === 'active' && !isFreighter(type) && !(kind === 'wifi' && type.category === 'turboprop')) n.set(a.typeId, (n.get(a.typeId) ?? 0) + 1);
    }
    return [...n].filter(([id]) => !programmeFor(airline, id, kind)).sort((a, b) => b[1] - a[1]);
  }, [game, airline, kind]);
  const first = types.find(([id]) => id === typeId)?.[0] ?? types[0]?.[0];
  /** The cabin most aircraft of the type have (or the layout the link names). */
  const usualCabin = (id: string): CabinLayout => {
    const named = airline.layouts?.find((l) => l.id === layoutId && l.typeId === id);
    if (named) return named.cabin;
    const counts = new Map<string, { n: number; cabin: CabinLayout }>();
    for (const a of Object.values(game.aircraft)) if (a.airlineId === airline.id && a.typeId === id && a.status === 'active') counts.set(JSON.stringify(a.cabin), { n: (counts.get(JSON.stringify(a.cabin))?.n ?? 0) + 1, cabin: a.cabin });
    return [...counts.values()].sort((a, b) => b.n - a.n)[0]?.cabin ?? [];
  };
  const hwOf = (id: string) => {
    const a = Object.values(game.aircraft).find((x) => x.airlineId === airline.id && x.typeId === id && x.status === 'active');
    return a ? hardwareOf(a, productKind(airline), y) : { wifi: 'none' as WifiLevel, ife: 'none' as IfeLevel };
  };
  const [draft, setDraft] = useState<ProgrammeDraft>(() => ({ kind, typeId: first ?? '', rollout: 'lines', lines: 1, restSummer: true, ...(kind === 'seats' ? { cabin: first ? usualCabin(first) : [] } : { wifi: first ? hwOf(first).wifi : 'none', ife: first ? hwOf(first).ife : 'none', supplier: suppliersIn(y).filter((s) => s.tech === suppliersIn(y).at(-1)?.tech).sort((a, b) => a.months - b.months)[0]?.id }) }) as ProgrammeDraft);
  const [error, setError] = useState<CommandError | null>(null);
  const [effect, setEffect] = useState<number | null | undefined>(undefined);
  const plan = useMemo(() => (draft.typeId ? planProgramme(game, airline, draft) : null), [game, airline, draft]);
  const ok = plan && !('error' in plan) ? plan : null;
  const key = JSON.stringify({ ...draft, name: '', rollout: '', lines: 0, restSummer: true });
  // The weekly effect is worked out in the background, once the choices stand still.
  useEffect(() => {
    let live = true;
    setEffect(undefined);
    const wait = setTimeout(() => void programmeEffect(airline.id, draft).then((x) => live && setEffect(x)), 500);
    return () => {
      live = false;
      clearTimeout(wait);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [airline.id, key]);

  if (!first) return <Panel title={t(kind === 'seats' ? 'cabinProg.new' : 'cabinProg.newWifi')} className="panel--wide"><p className="muted">{t('cabinProg.noFleet')}</p></Panel>;
  const type = getAircraftType(draft.typeId);
  const pickType = (id: string) => {
    const { aircraftIds: _, ...rest } = draft;
    setDraft({ ...rest, typeId: id, ...(kind === 'seats' ? { cabin: usualCabin(id) } : { wifi: hwOf(id).wifi, ife: hwOf(id).ife }) });
  };
  const fleet = Object.values(game.aircraft).filter((a) => a.airlineId === airline.id && a.typeId === draft.typeId && a.status === 'active').sort((a, b) => a.registration.localeCompare(b.registration));
  const paint = paintOf(currentLivery(airline));
  const setSection = (cls: CabinSection['cls'], next: Pick<CabinSection, 'model' | 'finish'>) =>
    setDraft({
      ...draft,
      cabin: draft.cabin!.map((s) => {
        // European business sits on the economy seat.
        if (s.cls !== cls && !(cls === 'Y' && s.product === 'euro')) return s;
        const { model: _m, finish: _f, ...bare } = s;
        return { ...bare, ...(next.model ? { model: next.model } : {}), ...(next.finish ? { finish: next.finish } : {}) };
      }),
    });
  const sign = () => void sendCommand({ type: 'StartCabinProgramme', airlineId: airline.id, payload: draft }).then((r) => (r.ok ? onClose() : setError(r.error)));
  const months = (n: number) => t('cabinProg.months', { count: n });

  return (
    <Panel title={t(kind === 'seats' ? 'cabinProg.new' : 'cabinProg.newWifi')} code="PLAN" className="panel--wide">
      <h3 className="choice__title">{t('cabinProg.step.type')}</h3>
      <div className="button-row">
        {types.map(([id, n]) => (
          <button key={id} type="button" className={`button${id === draft.typeId ? ' button--primary' : ''}`} aria-pressed={id === draft.typeId} onClick={() => pickType(id)}>
            {t('cabinProg.typeOption', { type: getAircraftType(id).name, count: n })}
          </button>
        ))}
      </div>
      <label className="check small">
        <input
          type="checkbox"
          checked={!draft.aircraftIds}
          onChange={(e) => {
            const { aircraftIds: _, ...rest } = draft;
            setDraft(e.target.checked ? rest : { ...rest, aircraftIds: fleet.map((a) => a.id) });
          }}
        />{' '}
        {t('cabinProg.allAircraft')}
      </label>
      {draft.aircraftIds ? (
        <ul className="prog__tails" aria-label={t('cabinProg.someAircraft')}>
          {fleet.map((a) => {
            const on = draft.aircraftIds!.includes(a.id);
            return (
              <li key={a.id}>
                <button type="button" className={`prog__tail mono${on ? ' prog__tail--done' : ''}`} aria-pressed={on} onClick={() => setDraft({ ...draft, aircraftIds: on ? draft.aircraftIds!.filter((x) => x !== a.id) : [...draft.aircraftIds!, a.id] })}>
                  {a.registration}
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="small muted">{t('cabinProg.leaving')}</p>
      )}

      {kind === 'seats' ? (
        <>
          <h3 className="choice__title">{t('cabinProg.step.cabin')}</h3>
          <CabinDesigner type={type} cabin={draft.cabin!} onChange={(cabin) => setDraft({ ...draft, cabin })} />
          <h3 className="choice__title">{t('cabinProg.step.seats')}</h3>
          {!validateCabin(type, draft.cabin!) && draft.cabin!.filter((s) => !(s.product === 'euro' && draft.cabin!.some((x) => x.cls === 'Y'))).map((s) => <SeatChoice key={s.cls} game={game} airline={airline} typeId={draft.typeId} section={s} paint={paint} onPick={(next) => setSection(s.cls, next)} />)}
        </>
      ) : (
        <>
          <h3 className="choice__title">{t('cabinProg.step.what')}</h3>
          <div className="toolbar-row">
            <Segmented label="Wi-Fi" value={draft.wifi!} options={WIFIS.map((v) => ({ value: v, label: t(`onboard.wifi.${v}`) }))} onChange={(wifi) => setDraft({ ...draft, wifi })} />
            <Segmented label={t('products.step.screen')} value={draft.ife!} options={IFES.map((v) => ({ value: v, label: t(`onboard.ife.${v}`) }))} onChange={(ife) => setDraft({ ...draft, ife })} />
          </div>
          <div className="prog__screen">
            <ScreenPicture wifi={draft.wifi!} ife={draft.ife!} paint={paint} label={t('products.step.screen')} />
          </div>
          {draft.wifi !== 'none' && (
            <>
              <h3 className="choice__title">{t('cabinProg.step.supplier')}</h3>
              <div className="choice__options" role="radiogroup" aria-label={t('cabinProg.step.supplier')}>
                {suppliersIn(y).map((s) => (
                  <button key={s.id} type="button" role="radio" aria-checked={draft.supplier === s.id} className="choice__option" onClick={() => setDraft({ ...draft, supplier: s.id })}>
                    <span className="choice__text">
                      <strong>{s.name}</strong>
                      <span className="small">{t(`cabinProg.tech.${s.tech}`)}</span>
                      <span className="small muted">{t('cabinProg.supplierFacts', { months: Math.round(s.months + makerQueue(game, s.name) / 2), days: s.days })}</span>
                    </span>
                  </button>
                ))}
              </div>
            </>
          )}
        </>
      )}

      <h3 className="choice__title">{t('cabinProg.step.plan')}</h3>
      <div className="toolbar-row">
        <Segmented label={t('cabinProg.how')} value={draft.rollout!} options={(['lines', 'checks'] as const).map((v) => ({ value: v, label: t(`cabinProg.mode.${v}`) }))} onChange={(rollout) => setDraft({ ...draft, rollout })} />
        {draft.rollout === 'lines' && <span className="small">{t('cabinProg.lines')}</span>}
        {draft.rollout === 'lines' && <Segmented label={t('cabinProg.lines')} value={String(draft.lines)} options={['1', '2', '3'].map((v) => ({ value: v, label: v }))} onChange={(v) => setDraft({ ...draft, lines: Number(v) })} />}
      </div>
      <p className="small muted">
        {t(`cabinProg.modeHint.${draft.rollout!}`, { days: ok?.days ?? '…' })} {draft.rollout === 'lines' && t('cabinProg.linesHint')}
      </p>
      {draft.rollout === 'lines' && (
        <label className="check small">
          <input type="checkbox" checked={draft.restSummer!} onChange={(e) => setDraft({ ...draft, restSummer: e.target.checked })} /> {t('cabinProg.summer')}
        </label>
      )}
      {ok ? (
        <dl className="facts facts--compact">
          {(
            [
              ['aircraft', f.num(ok.aircraft.length)],
              ['design', months(ok.designMonths)],
              ['approval', ok.queueMonths > 0 ? t('cabinProg.withQueue', { months: months(ok.approvalMonths), queue: f.num(ok.queueMonths) }) : months(ok.approvalMonths)],
              ['first', f.date(ok.firstAt)],
              ['end', ok.endAt === null ? t('cabinProg.sum.endChecks') : f.date(ok.endAt)],
              ['days', f.num(ok.days)],
              ['risk', `${f.num(ok.delayChance * 100)} %`],
              ['engineering', f.money(ok.engineeringUsd)],
              [kind === 'seats' ? 'aircraftUsd' : 'aircraftWifi', f.money(ok.aircraftUsd)],
              ['budget', f.money(ok.budgetUsd)],
              ['upfront', f.money(ok.upfrontUsd)],
              ['writeOff', f.money(ok.budgetUsd / (6 * 52))],
              ['effect', effect === undefined ? t('cabinProg.effectWait') : effect === null ? t('cabinProg.effectNone') : `${effect > 0 ? '+' : ''}${f.money(effect)}`],
            ] as const
          ).map(([id, value]) => (
            <div key={id} className="facts__pair">
              <dt>{t(`cabinProg.sum.${id}`)}</dt>
              <dd className="mono">{value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        plan && <p className="notice">{'error' in plan && (plan.error === 'cabinUnchanged' ? t(kind === 'seats' ? 'cabinProg.same' : 'cabinProg.sameWifi') : t(`errors.${plan.error}`))}</p>
      )}
      {error && <p className="notice notice--error">{t(`errors.${error}`)}</p>}
      <div className="button-row">
        <button type="button" className="button button--primary" disabled={!ok} onClick={sign}>
          {t('cabinProg.sign', { amount: ok ? f.money(ok.upfrontUsd) : '…' })}
        </button>
        <button type="button" className="button" onClick={onClose}>
          {t('cabinProg.cancel')}
        </button>
      </div>
    </Panel>
  );
}

/** The seats on sale for one class, with maker, comfort, weight, price and waiting list; and how far it is made for you. */
function SeatChoice({ game, airline, typeId, section, paint, onPick }: { game: GameState; airline: Airline; typeId: string; section: CabinSection; paint: ReturnType<typeof paintOf>; onPick: (next: Pick<CabinSection, 'model' | 'finish'>) => void }) {
  const { t } = useTranslation();
  const f = useFormat(game, airline);
  const y = yearOf(game.time);
  const lv = priceLevelAt(game.time);
  const models = SEAT_MODELS.filter((x) => x.product !== 'slim' || section.product === 'slim').filter((x) => modelFits(section.product, x.id) && x.from <= y);
  const finishes = ['catalogue', 'tailored', 'own'] as const;
  const card = (id: string | undefined) => {
    const x = id ? seatModelById.get(id)! : undefined;
    const s: CabinSection = { cls: section.cls, product: section.product, pitch: section.pitch, seats: section.seats, ...(id ? { model: id } : {}), ...(section.finish ? { finish: section.finish } : {}) };
    const known = !unapprovedSeats(game, airline, typeId, [s]).length;
    const wait = makerQueue(game, x ? x.maker : 'usual');
    return (
      <button key={id ?? 'usual'} type="button" role="radio" aria-checked={section.model === id} className="choice__option" onClick={() => onPick({ ...(id ? { model: id } : {}), ...(section.finish ? { finish: section.finish } : {}) })}>
        <SeatPicture product={section.product} pitch={section.pitch} paint={paint} label={x ? `${x.maker} ${x.model}` : t('cabinProg.usual')} />
        <span className="choice__text">
          <strong>{x ? `${x.maker} ${x.model}` : t('cabinProg.usual')}</strong>
          <span className="choice__chips">
            {known && <span className="chip chip--now">{t('cabinProg.flying')}</span>}
            {x?.flownBy && <span className="chip">{t('cabinProg.flownBy', { airline: x.flownBy })}</span>}
          </span>
          <span className="small">{x ? t('cabinProg.comfort', { short: f.signed(x.comfort[0]), long: f.signed(x.comfort[1]) }) : t('cabinProg.usualHint')}</span>
          <span className="small mono">
            {t('cabinProg.each', { price: f.money(seatPriceUsd(s) * lv) })}
            {x && x.kg !== 0 && ` · ${t('cabinProg.kg', { kg: f.signed(x.kg) })}`}
          </span>
          {!known && <span className="small muted">{t('cabinProg.queue', { count: wait })}</span>}
        </span>
      </button>
    );
  };
  return (
    <section className="choice">
      <h4 className="choice__title">{t('cabinProg.finishClass', { cls: t(`cabin.class.${section.cls}`), seat: t(`cabin.productName.${section.product}`) })}</h4>
      <div className="choice__options" role="radiogroup" aria-label={t(`cabin.class.${section.cls}`)}>
        {card(undefined)}
        {models.map((x) => card(x.id))}
      </div>
      <div className="prog__finish">
        <Segmented label={t('cabinProg.finish')} value={section.finish ?? 'catalogue'} options={finishes.map((v) => ({ value: v, label: t(`cabinProg.finishName.${v}`) }))} onChange={(v) => onPick({ ...(section.model ? { model: section.model } : {}), ...(v === 'catalogue' ? {} : { finish: v as SeatFinish }) })} />
        <p className="small muted">{t(`cabinProg.finishHint.${section.finish ?? 'catalogue'}`)}</p>
      </div>
    </section>
  );
}


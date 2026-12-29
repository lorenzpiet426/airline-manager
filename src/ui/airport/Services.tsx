// What you run yourself at a station (2026-12-29, engine/facilities.ts): handling, connections and bags, hangar and cargo
// centre, for your own flights and for other airlines.
import { useEffect, useState, type ReactNode } from 'react';
import { CARGO_SIZES, FACILITY_RESALE, HANDLING, type CargoSize, type FacilityKind } from '../../data/facilities';
import { facilitiesAt, facilityProblem, facilityQuote, facilityValue, facilityYear, hangarOthers, type FacilityPlan } from '../../engine/facilities';
import type { FacilityEffect } from '../../engine/hubMgmt';
import type { Facility } from '../../engine/state';
import { facilityEffect } from '../../game/store';
import { formatMoney, formatNumber } from '../../i18n/format';
import { hrefFor } from '../navigation';
import { Panel } from '../components/Panel';
import { Segmented } from '../components/Segmented';
import { useTools, type Props } from './Gates';
import { Worth } from './Worth';

type Tools = ReturnType<typeof useTools>;

function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="pier">
      <strong>{title}</strong>
      {children}
    </div>
  );
}

/** One that you have: working or being set up. */
function Mine({ f, tools, ...p }: Props & { f: Facility; tools: Tools }) {
  const { t, language, book, date, run } = tools;
  const [sure, setSure] = useState(false);
  const y = facilityYear(p.game, p.world, p.airline, f);
  const unit = f.kind === 'handling' ? 'flights' : 'tonnes';
  return (
    <Card title={`${t(`services.kind.${f.kind}`)}${f.size ? ` · ${t('services.size', { size: f.size })}` : ''}`}>
      {!f.open ? (
        <p className="small muted">{t('services.coming', { date: date(f.readyAt), due: book(f.dueUsd) })}</p>
      ) : (
        <>
          <p className="small muted">{t(`services.does.${f.kind}`)}</p>
          <p className="small">{t('services.runs', { run: book(y.run / 52) })}</p>
          <Worth airlineId={p.airline.id} id={f.id} week={p.game.finance[p.airline.id]?.history.length ?? 0} book={book} />
          {(f.kind === 'handling' || f.kind === 'cargo') && (
            <>
              {f.othersSince !== undefined && <p className="small">{t(`services.others.${unit}`, { n: formatNumber(language, Math.round(y.othersWeek)), usd: book(y.others / 52) })}</p>}
              <button type="button" className="button button--small" onClick={() => run({ type: 'ServeOthers', airlineId: p.airline.id, payload: { id: f.id, on: f.othersSince === undefined } })}>
                {t(f.othersSince === undefined ? 'services.open' : 'services.onlyOwn')}
              </button>
            </>
          )}
        </>
      )}
      {sure ? (
        <div className="button-row">
          <button type="button" className="button button--small button--danger" onClick={() => run({ type: 'CloseFacility', airlineId: p.airline.id, payload: { id: f.id } })}>
            {t('services.closeFor', { got: formatMoney(language, { amount: Math.round(facilityValue(f, p.game.time) * FACILITY_RESALE[f.kind]), currency: p.airline.currency }) })}
          </button>
          <button type="button" className="button button--small" onClick={() => setSure(false)}>
            {t('gates.keepPier')}
          </button>
        </div>
      ) : (
        <button type="button" className="button button--small" onClick={() => setSure(true)}>
          {t('services.close')}
        </button>
      )}
    </Card>
  );
}

/** One that you could set up: price, date and what a week would bring. */
function Offer({ plan, size, tools, ...p }: Props & { plan: FacilityPlan; size?: ReactNode; tools: Tools }) {
  const { t, language, book, date, run } = tools;
  const { game, world, airline, airportId } = p;
  const problem = facilityProblem(game, world, airline.id, airportId, plan);
  const q = facilityQuote(game, world, airline, airportId, plan);
  const [e, setEffect] = useState<FacilityEffect | null>(null);
  const weeks = game.finance[airline.id]?.history.length ?? 0;
  useEffect(() => {
    let live = true;
    setEffect(null);
    if (!problem) void facilityEffect(airline.id, airportId, { kind: plan.kind, ...(plan.size ? { size: plan.size } : {}) }).then((x) => live && setEffect(x));
    return () => {
      live = false;
    };
  }, [airline.id, airportId, plan.kind, plan.size, problem, weeks]);
  const rows: [string, number][] = e
    ? [[t('services.gain'), e.gain], ...(e.others ? [[t('services.fromOthers'), e.others] as [string, number]] : []), [t(e.run < 0 ? 'services.savesTeam' : 'gates.run'), -e.run], [t('services.capital'), -e.writeOff - e.interest]]
    : [];
  return (
    <Card title={t(`services.kind.${plan.kind}`)}>
      <p className="small muted">{t(`services.does.${plan.kind}`)}</p>
      {problem ? (
        <p className="small">{t(`errors.${problem}`)}</p>
      ) : (
        <>
          {size}
          <p className="small">{t(q.now < q.usd ? 'services.priceLater' : 'services.price', { usd: book(q.usd), now: book(q.now), date: date(q.readyAt) })}</p>
          {e ? (
            <dl className="facts facts--compact">
              {rows.map(([label, usd]) => (
                <div key={label} className="facts__pair">
                  <dt>{label}</dt>
                  <dd className="mono">{book(usd)}</dd>
                </div>
              ))}
              <dt>
                <strong>{t('gates.net')}</strong>
              </dt>
              <dd className={`mono ${e.net >= 0 ? 'text--normal' : 'text--warning'}`}>
                <strong>{book(e.net)}</strong>
              </dd>
            </dl>
          ) : (
            <p className="small muted">…</p>
          )}
          {e && e.others > 0 && <p className="small muted">{t(plan.kind === 'handling' ? 'services.othersNoteFlights' : 'services.othersNoteTonnes', { n: formatNumber(language, Math.round(e.othersWeek)) })}</p>}
          <button type="button" className="button button--small button--primary" onClick={() => run({ type: 'BuildFacility', airlineId: airline.id, payload: { airportId, ...plan } })}>
            {t('services.start')}
          </button>
        </>
      )}
    </Card>
  );
}

export function Services(p: Props) {
  const tools = useTools(p.game, p.airline);
  const { t, language, error, book, run } = tools;
  const [size, setSize] = useState<CargoSize>(50);
  const there = facilitiesAt(p.airline, p.airportId);
  const has = (k: FacilityKind) => there.some((f) => f.kind === k);
  const offers: FacilityPlan[] = [
    ...(has('handling') ? [] : [{ kind: 'handling' as const }]),
    ...(has('transferTeam') || has('transferSystem') ? [] : [{ kind: 'transferTeam' as const }]),
    ...(has('transferSystem') ? [] : [{ kind: 'transferSystem' as const }]),
    ...(has('cargo') ? [] : [{ kind: 'cargo' as const, size }]),
  ];
  const hangars = Object.values(p.game.hangars).filter((h) => h.airlineId === p.airline.id && h.airportId === p.airportId && h.ready);
  return (
    <Panel title={t('services.title')} code="OPS" className="panel--wide">
      <p className="small muted">{t('services.intro', { off: Math.round((1 - HANDLING.variable) * 100) })}</p>
      <div className="services">
        {there.map((f) => (
          <Mine key={f.id} {...p} f={f} tools={tools} />
        ))}
        {hangars.map((h) => {
          const now = hangarOthers(p.game, h);
          const full = hangarOthers(p.game, h, 1);
          return (
            <Card key={h.id} title={`${t('station.hangar')} · ${t(`maint.size.${h.size}`)}`}>
              <p className="small muted">{t('services.hangar')}</p>
              <p className="small">
                {h.othersSince === undefined
                  ? t('services.hangarCould', { bays: formatNumber(language, full.bays, 1), usd: book(full.usdDay * 7) })
                  : t('services.hangarNow', { bays: formatNumber(language, now.bays, 1), usd: book(now.usdDay * 7) })}
              </p>
              <button type="button" className="button button--small" onClick={() => run({ type: 'ServeOthers', airlineId: p.airline.id, payload: { id: h.id, on: h.othersSince === undefined } })}>
                {t(h.othersSince === undefined ? 'services.open' : 'services.onlyOwn')}
              </button>
            </Card>
          );
        })}
        {offers.map((plan) => (
          <Offer
            key={plan.kind}
            {...p}
            plan={plan}
            tools={tools}
            size={
              plan.kind === 'cargo' && (
                <Segmented label={t('services.sizeLabel')} value={String(size)} options={CARGO_SIZES.map((s) => ({ value: String(s), label: t('services.size', { size: s }) }))} onChange={(s) => setSize(Number(s) as CargoSize)} />
              )
            }
          />
        ))}
        {!hangars.length && p.airportId === p.airline.hubId && (
          <Card title={t('station.hangar')}>
            <p className="small muted">{t('services.noHangar')}</p>
            <a className="button button--small" href={hrefFor('maintenance')}>
              {t('nav.maintenance')}
            </a>
          </Card>
        )}
      </div>
      {error && <p className="notice notice--error">{t(`errors.${error}`)}</p>}
    </Panel>
  );
}

// The year's forecast on the reports page (2026-12-24): what finance suggests, how bold the CEO is, how the year goes
// against it and what came of the last ones; and the listed rivals' figures next to yours.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { STANCES, type Stance } from '../../data/outlook';
import type { CommandError } from '../../engine/commands';
import { estimateYear, expectedMove, openOutlook, outlookTrust, withStance } from '../../engine/outlook';
import type { Airline, GameState, Outlook, RivalFigures } from '../../engine/state';
import { toDate } from '../../engine/time';
import { sendCommand } from '../../game/store';
import { formatGameDate, formatMoney, formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { DivergingBars } from '../charts/Bars';
import { Panel } from '../components/Panel';
import { Segmented } from '../components/Segmented';
import { RichText } from '../help/Term';

function useFormats(airline: Airline) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const cash = (n: number) => formatMoney(language, { amount: Math.round(n), currency: airline.currency });
  return {
    cash,
    range: (r: { low: number; high: number }) => t('outlook.range', { low: cash(r.low), high: cash(r.high) }),
    date: (at: number) => formatGameDate(language, toDate(at), false),
    pct: (x: number) => `${x > 0 ? '+' : x < 0 ? '−' : ''}${formatNumber(language, Math.abs(x) * 100, 1)} %`,
    num: (x: number) => formatNumber(language, x, 0),
  };
}

/** The forecast as a band on a money scale, with marks for the result so far or in the end (and the band it replaces). */
function RangeBar({ band, old, mark, label }: { band: { low: number; high: number }; old?: { low: number; high: number }; mark?: number; label: string }) {
  const all = [0, band.low, band.high, ...(old ? [old.low, old.high] : []), ...(mark !== undefined ? [mark] : [])];
  const [lo, hi] = [Math.min(...all), Math.max(...all)];
  const pad = (hi - lo || 1) * 0.04;
  const x = (v: number) => ((v - lo + pad) / (hi - lo + 2 * pad)) * 100;
  const span = (r: { low: number; high: number }) => ({ left: `${x(r.low)}%`, width: `${Math.max(1, x(r.high) - x(r.low))}%` });
  return (
    <div className="outlook-bar" role="img" aria-label={label}>
      <span className="outlook-bar__zero" style={{ left: `${x(0)}%` }}>
        <span className="outlook-bar__tick mono">0</span>
      </span>
      {old && <span className="outlook-bar__old" style={span(old)} />}
      <span className="outlook-bar__band" style={span(band)} />
      {mark !== undefined && <span className="outlook-bar__mark" style={{ left: `${x(mark)}%` }} />}
    </div>
  );
}

export function OutlookPanel({ game, airline }: { game: GameState; airline: Airline }) {
  const { t } = useTranslation();
  const f = useFormats(airline);
  const list = airline.outlooks ?? [];
  const open = openOutlook(airline);
  const running = list.find((o) => !o.settled && o.publishedAt !== undefined);
  const done = list.filter((o) => o.settled?.verdict).slice(-3).reverse();
  if (airline.parentId) return null;
  return (
    <Panel title={t('outlook.title')} code="FCST" className="panel--wide outlook">
      {!open && !running && <p className="muted">{t('outlook.none')}</p>}
      {open && (open.change ? <ChangeForm key={`${open.year}c`} airline={airline} o={open} /> : <PublishForm key={open.year} airline={airline} o={open} />)}
      {running && !open?.change && <Running game={game} airline={airline} o={running} />}
      {done.length > 0 && (
        <>
          <h3>{t('outlook.past')}</h3>
          <ul className="plain-list">
            {done.map((o) => (
              <li key={o.year}>
                <strong>{o.year}</strong>: {f.range(o)} → <span className="mono">{f.cash(o.settled!.result)}</span>{' '}
                <span className={`chip chip--${o.settled!.verdict === 'missed' ? 'warning' : 'normal'}`}>{t(`outlook.verdict.${o.settled!.verdict}`)}</span>
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="small muted">
        <RichText text={t('outlook.trust', { trust: f.num(outlookTrust(airline)) })} />
      </p>
    </Panel>
  );
}

function useSend() {
  const [error, setError] = useState<CommandError | null>(null);
  const send = async (c: Parameters<typeof sendCommand>[0]) => {
    const r = await sendCommand(c);
    setError(r.ok ? null : r.error);
  };
  return { error, send };
}

function PublishForm({ airline, o }: { airline: Airline; o: Outlook }) {
  const { t } = useTranslation();
  const f = useFormats(airline);
  const { error, send } = useSend();
  const [stance, setStance] = useState<Stance>('agreed');
  const range = withStance(o, stance);
  const move = expectedMove(airline, range, o.expected, o.revenue);
  return (
    <section>
      <h3>{t('outlook.openTitle', { year: o.year })}</h3>
      <p>{t(o.by ? 'outlook.suggests' : 'outlook.suggestsOutside', { name: o.by, range: f.range(o), revenue: f.cash(o.revenue) })}</p>
      <Segmented<Stance> label={t('outlook.stanceLabel')} value={stance} options={STANCES.map((v) => ({ value: v, label: t(`outlook.stance.${v}`) }))} onChange={setStance} />
      <p className="outlook__range mono">{f.range(range)}</p>
      <RangeBar band={range} {...(stance !== 'agreed' ? { old: { low: o.low, high: o.high } } : {})} label={f.range(range)} />
      <p className="small">
        {t(`outlook.stanceNote.${stance}`)}
        {airline.equity?.listed && ` ${t('outlook.priceMove', { move: f.pct(move) })}`}
      </p>
      <div className="row-actions">
        <button type="button" className="button button--primary" onClick={() => void send({ type: 'PublishOutlook', airlineId: airline.id, payload: { stance } })}>
          {t(airline.equity?.listed ? 'outlook.publish' : 'outlook.give')}
        </button>
      </div>
      <p className="small muted">{t('outlook.due', { date: f.date(o.dueAt) })}</p>
      {error && <p className="notice notice--error">{t(`errors.${error}`)}</p>}
    </section>
  );
}

function ChangeForm({ airline, o }: { airline: Airline; o: Outlook }) {
  const { t } = useTranslation();
  const f = useFormats(airline);
  const { error, send } = useSend();
  const c = o.change!;
  const lower = c.low + c.high < o.low + o.high;
  const move = expectedMove(airline, c, (o.low + o.high) / 2, c.revenue);
  return (
    <section>
      <h3 className={lower ? 'text--caution' : 'text--normal'}>{t(lower ? 'outlook.lowerTitle' : 'outlook.raiseTitle', { year: o.year })}</h3>
      <p>{t(c.by ? 'outlook.changeText' : 'outlook.changeOutside', { name: c.by, old: f.range(o), range: f.range(c) })}</p>
      <RangeBar band={c} old={o} label={f.range(c)} />
      <p className="small">
        {t(lower ? 'outlook.lowerNote' : 'outlook.raiseNote')}
        {airline.equity?.listed && ` ${t('outlook.priceMove', { move: f.pct(move) })}`}
      </p>
      <div className="row-actions">
        <button type="button" className="button button--primary" onClick={() => void send({ type: 'ChangeOutlook', airlineId: airline.id, payload: { follow: true } })}>
          {t(lower ? 'outlook.lower' : 'outlook.raise')}
        </button>
        <button type="button" className="button" onClick={() => void send({ type: 'ChangeOutlook', airlineId: airline.id, payload: { follow: false } })}>
          {t('outlook.keep')}
        </button>
      </div>
      <p className="small muted">{t('outlook.due', { date: f.date(c.dueAt) })}</p>
      {error && <p className="notice notice--error">{t(`errors.${error}`)}</p>}
    </section>
  );
}

function Running({ game, airline, o }: { game: GameState; airline: Airline; o: Outlook }) {
  const { t } = useTranslation();
  const f = useFormats(airline);
  const e = estimateYear(game, airline, o.year);
  return (
    <section>
      <h3>{t('outlook.runningTitle', { year: o.year })}</h3>
      <p className="outlook__range mono">{f.range(o)}</p>
      <RangeBar band={o} {...(e?.months ? { mark: e.soFar } : {})} label={f.range(o)} />
      {!!e?.months && <p className="small">{t('outlook.soFar', { count: e.months, result: f.cash(e.soFar) })}</p>}
      {o.kept && <p className="small text--caution">{t(`outlook.kept.${o.kept}`)}</p>}
      <ul className="plain-list small">
        {o.log.map((l, i) => (
          <li key={i}>
            <span className="mono">{f.date(l.at)}</span> · {t(`outlook.log.${l.kind}`, { range: f.range(l) })}
            {l.move !== undefined && <span className={`mono ${l.move >= 0 ? 'text--normal' : 'text--caution'}`}> {t('outlook.shares', { move: f.pct(l.move) })}</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Listed rivals' margin and growth next to the player's. */
export function RivalsPanel({ airline, rivals, you }: { airline: Airline; rivals: RivalFigures[]; you: { revenue: number; margin: number | null; growth: number | null } }) {
  const { t } = useTranslation();
  const f = useFormats(airline);
  const rows = [...rivals.map((r) => ({ ...r, mine: false, growth: r.growth as number | null })), ...(you.margin !== null ? [{ id: 'you', name: airline.name, revenue: you.revenue, margin: you.margin, growth: you.growth, shared: 0, mine: true }] : [])].sort((a, b) => b.margin - a.margin);
  return (
    <Panel title={t('outlook.rivals')} code="COMP">
      {rivals.length === 0 ? (
        <p className="muted">{t('outlook.rivalsNone')}</p>
      ) : (
        <>
          <p className="small">{t('outlook.rivalsMargin')}</p>
          <DivergingBars label={t('outlook.rivalsMargin')} rows={rows.map((r) => ({ key: r.id, label: r.mine ? t('outlook.you', { name: r.name }) : r.name, value: r.margin, text: f.pct(r.margin) }))} />
          <div className="table-scroll">
            <table className="table">
              <thead>
                <tr>
                  <th>{t('outlook.company')}</th>
                  <th className="num">{t('report.row.revenue')}</th>
                  <th className="num">{t('outlook.growth')}</th>
                  <th className="num">{t('outlook.sharedRoutes')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td>{r.mine ? <strong>{r.name}</strong> : r.name}</td>
                    <td className="num mono">{f.cash(r.revenue)}</td>
                    <td className="num mono">{r.growth === null ? '–' : f.pct(r.growth)}</td>
                    <td className="num mono">{r.mine ? '–' : f.num(r.shared)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      <p className="small muted">{t('outlook.rivalsNote')}</p>
    </Panel>
  );
}

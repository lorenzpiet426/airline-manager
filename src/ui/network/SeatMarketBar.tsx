// Travellers and seats of one route as two bars on one scale (2026-12-27): who wants to fly, and whose seats there are.
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { Airport } from '../../data/types';
import { loadOn, seatMarket, withLoad, type SeatBasis, type SeatMarket } from '../../engine/seatMarket';
import type { Airline, GameState } from '../../engine/state';
import type { EngineWorld } from '../../engine/world';
import { formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { airlineName } from '../game/airlineName';
import { RichText } from '../help/Term';
import { Note } from '../components/Note';

/** Rivals named under the bar; the smaller ones are added up. */
const NAMED = 5;
const HOUR = 60;

export function VerdictChip({ m }: { m: SeatMarket }) {
  const { t } = useTranslation();
  const tone = m.verdict === 'room' ? 'chip--normal' : m.verdict === 'crowded' || m.verdict === 'cheap' ? 'chip--caution' : 'chip--plain';
  return <span className={`chip ${tone}`}>{t(`seatMarket.verdict.${m.verdict}`)}</span>;
}

const BASIS_TONE: Record<SeatBasis, string> = { measured: 'official', passengers: 'wikipedia', estimate: 'modelled' };

/** How sure the travellers and seats of a route are. */
export function BasisTag({ basis }: { basis: SeatBasis }) {
  const { t } = useTranslation();
  return (
    <span className={`srctag srctag--${BASIS_TONE[basis]}`} title={t(`seatMarket.basisHint.${basis}`)}>
      {t(`seatMarket.basis.${basis}`)}
    </span>
  );
}

export function SeatMarketBar({ m, world, compact }: { m: SeatMarket; world: EngineWorld; compact?: boolean }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const n = (v: number) => formatNumber(language, v < 100 ? Math.round(v) : Math.round(v / 10) * 10);
  const wanted = m.travellers + m.connecting;
  const scale = Math.max(wanted + m.nearby, m.seats, 1);
  const width = (v: number) => `${(v / scale) * 100}%`;
  const rivals = m.suppliers.filter((s) => s.kind === 'rival');
  const mine = m.suppliers.filter((s) => s.kind !== 'rival');
  const more = rivals.slice(NAMED);
  const rows = [
    ...[...mine, ...rivals.slice(0, NAMED)].map((s) => ({
      id: s.id,
      name: airlineName(t, language, s.name),
      weekly: s.weekly,
      seats: s.seats,
      own: s.kind !== 'rival',
      color: s.kind === 'own' ? 'var(--cyan)' : s.kind === 'group' ? 'var(--magenta)' : (world.realAirlines?.byId.get(s.id)?.colors.primary ?? 'var(--text-faint)'),
    })),
    ...(more.length ? [{ id: '_more', name: t('seatMarket.others', { count: more.length }), weekly: more.reduce((x, s) => x + s.weekly, 0), seats: more.reduce((x, s) => x + s.seats, 0), own: false, color: 'var(--text-faint)' }] : []),
  ];
  return (
    <div className="seatmarket">
      <div className="seatmarket__head">
        <span className="field__label">
          <RichText text={`[[seatMarket|${t('seatMarket.title')}]]`} />
        </span>
        <BasisTag basis={m.basis} />
        <VerdictChip m={m} />
      </div>
      <div className="seatmarket__row">
        <span className="small">{t('seatMarket.wanted')}</span>
        <span className="mono small">{n(wanted)}</span>
      </div>
      <span className="seatmarket__bar" role="img" aria-label={`${t('seatMarket.travellers')} ${n(m.travellers)}, ${t('seatMarket.connecting')} ${n(m.connecting)}, ${t('seatMarket.nearby')} ${n(m.nearby)}`}>
        <span className="seatmarket__travellers" style={{ width: width(m.travellers) }} />
        {m.connecting > 0 && <span className="seatmarket__connecting" style={{ width: width(m.connecting) }} />}
        {m.nearby > 0 && <span className="seatmarket__nearby" style={{ width: width(m.nearby) }} />}
      </span>
      <p className="small muted seatmarket__legend">
        <i className="seatmarket__travellers" /> {t('seatMarket.travellers')} {n(m.travellers)}
        {m.connecting >= 1 && (
          <>
            {' '}
            <i className="seatmarket__connecting" /> {t('seatMarket.connecting')} {n(m.connecting)}
          </>
        )}
        {m.nearby >= 10 && (
          <>
            {' '}
            <i className="seatmarket__nearby" /> {t('seatMarket.nearby')} {n(m.nearby)}
          </>
        )}
      </p>
      <div className="seatmarket__row">
        <span className="small">{t('seatMarket.seats')}</span>
        <span className="mono small">{n(m.seats)}</span>
      </div>
      <span className="seatmarket__bar" role="img" aria-label={rows.map((r) => `${r.name} ${n(r.seats)}`).join(', ') || t('network.noCompetition')}>
        {rows.map((r) => (
          <span key={r.id} style={{ width: width(r.seats), background: r.color }} title={`${r.name}: ${n(r.seats)}`} />
        ))}
      </span>
      {rows.length > 0 && !compact && (
        <table className="table seatmarket__table">
          <thead>
            <tr>
              <th>{t('nav.airlines')}</th>
              <th className="num">{t('lists.head.perWeek')}</th>
              <th className="num">{t('seatMarket.seatsShort')}</th>
              <th className="num">{t('seatMarket.share')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <td className={r.own ? 'text--selected' : undefined}>
                  <i style={{ background: r.color }} /> {r.name}
                </td>
                <td className="num mono">{formatNumber(language, Math.round(r.weekly))}</td>
                <td className="num mono">{n(r.seats)}</td>
                <td className="num mono">{formatNumber(language, (r.seats / m.seats) * 100)} %</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {rows.length > 0 && compact && (
        <p className="small muted seatmarket__legend">
          {rows.map((r) => (
            <span key={r.id}>
              <i style={{ background: r.color }} /> {r.name} {n(r.seats)}{' '}
            </span>
          ))}
        </p>
      )}
      <p className="small">{t(`seatMarket.meaning.${m.verdict}`)}</p>
      {!compact && <Note>{t(`seatMarket.basisHint.${m.basis}`)} {t('seatMarket.note')}</Note>}
    </div>
  );
}

/** The seat market of a pair as the game stands (worked out again at most once an hour of game time). */
export function useSeatMarket(game: GameState, world: EngineWorld | null, airline: Airline, a: Airport | undefined, b: Airport | undefined): SeatMarket | null {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => (world && a && b ? withLoad(seatMarket(game, world, airline.id, a, b), loadOn(game, world, airline, a, b)) : null), [world, airline.id, a, b, game.routes, Math.floor(game.time / HOUR)]);
}

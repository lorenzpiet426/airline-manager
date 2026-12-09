import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getAircraftType } from '../../data/aircraft';
import type { CommandError } from '../../engine/commands';
import { lineDay, subfleetSummary, swapThresholdMin } from '../../engine/occ';
import { pairsOfAircraft } from '../../engine/schedule';
import type { Airline, GameState } from '../../engine/state';
import type { EngineWorld } from '../../engine/world';
import { sendCommand } from '../../game/store';
import { formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { Panel } from '../components/Panel';
import { Segmented } from '../components/Segmented';

type WetLease = 'off' | 'planned' | 'all';

/** Rotations and aircraft per subfleet (type, cabin, base): how many rotations fly and how many aircraft fly them. */
export function SubfleetTable({ game, world, airline }: { game: GameState; world: EngineWorld; airline: Airline }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const rows = subfleetSummary(game, world, airline);
  if (!rows.length) return <p className="muted small">{t('occ.noFleet')}</p>;
  return (
    <div className="table-scroll">
      <table className="table">
        <thead>
          <tr>
            <th>{t('occ.subfleet')}</th>
            <th className="num">{t('occ.rotations')}</th>
            <th className="num">{t('occ.aircraft')}</th>
            <th className="num">{t('occ.spares')}</th>
            <th className="num">{t('occ.shortDays')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.group}>
              <td>
                <span className="mono">{world.airportById.get(r.station)?.iata ?? r.station}</span> · {getAircraftType(r.typeId).name} <span className="muted small mono">{r.cabin}</span>
              </td>
              <td className="num mono">{formatNumber(language, r.rotations)}</td>
              <td className={`num mono ${r.aircraft > r.rotations ? 'text--normal' : ''}`}>{formatNumber(language, r.aircraft)}</td>
              <td className="num mono">{formatNumber(language, r.spares)}</td>
              <td className={`num mono ${r.shortDays ? 'text--caution' : ''}`}>{formatNumber(language, r.shortDays)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Ops control (OCC): who flies which rotation today, swaps, wet leases, and the rules. */
export function OccPanel({ game, world, airline }: { game: GameState; world: EngineWorld; airline: Airline }) {
  const { t } = useTranslation();
  const [error, setError] = useState<CommandError | null>(null);
  const head = airline.mgmt?.heads.operations;
  const mode: WetLease = airline.occ?.wetLease ?? 'planned';
  const reg = (id: string) => game.aircraft[id]?.registration ?? id;
  const rotations = Object.values(game.aircraft).filter((a) => a.airlineId === airline.id && pairsOfAircraft(game, a.id).length);
  const changed = rotations
    .map((a) => ({ a, rec: lineDay(game, a.id, game.time) }))
    .filter((x) => x.rec && x.rec.tail !== x.a.id);
  const swaps = (game.ops?.flights ?? []).filter((f) => f.airlineId === airline.id && f.swapped && f.dir === 0);
  return (
    <>
      <Panel title={t('occ.title')} code="OCC" className="panel--wide">
        <p className="small muted">{t('occ.intro')}</p>
        <p className="small">
          {head ? t('occ.head', { name: head.name, skill: head.skill }) : t('occ.dutyTeam')} · {t('occ.swapAfter', { minutes: swapThresholdMin(airline) })}
        </p>
        <span className="field__label">{t('occ.wetLease')}</span>
        <Segmented<WetLease>
          label={t('occ.wetLease')}
          value={mode}
          options={(['off', 'planned', 'all'] as const).map((v) => ({ value: v, label: t(`occ.wet.${v}`) }))}
          onChange={(v) => void sendCommand({ type: 'SetOcc', airlineId: airline.id, payload: { wetLease: v } }).then((r) => setError(r.ok ? null : r.error))}
        />
        <p className="small muted">{t(`occ.wetNote.${mode}`)}</p>
        {error && <p className="notice notice--error">{t(`errors.${error}`)}</p>}
      </Panel>
      <Panel title={t('occ.todayTitle')} code="TAIL" className="panel--wide">
        {changed.length || swaps.length ? (
          <ul className="plain-list small">
            {changed.map(({ a, rec }) => (
              <li key={a.id} className={rec!.tail === 'none' ? 'text--warning' : ''}>
                <span className="mono">{a.registration}</span> ({t(`board.reason.${rec!.reason ?? 'other'}`)}) →{' '}
                {rec!.tail === 'none' ? t('occ.cancelled') : rec!.tail === 'wet' ? t('occ.wetLeased') : <span className="mono">{reg(rec!.tail)}</span>}
              </li>
            ))}
            {swaps.map((f) => (
              <li key={`${f.pairId}|${f.dep}`}>
                {t('occ.swapLine', { flight: `${airline.iata} ${f.flightNumber}`, from: reg(f.line ?? ''), to: reg(f.aircraftId) })}
              </li>
            ))}
          </ul>
        ) : (
          <p className="small muted">{t('occ.allOwn', { count: rotations.length })}</p>
        )}
      </Panel>
      <Panel title={t('occ.subfleetsTitle')} code="FLT" className="panel--wide">
        <SubfleetTable game={game} world={world} airline={airline} />
        <p className="small muted">{t('occ.subfleetsNote')}</p>
      </Panel>
    </>
  );
}

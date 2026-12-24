// The team under a head (2026-12-24): people there and needed, experience, mood, what that does to the head's work, the
// CEO's choices (size, training) and the deputy or acting head.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Department } from '../../data/managers';
import { TEAM, TEAM_SIZES, TEAM_TRAININGS } from '../../data/teams';
import { trainingUsd } from '../../engine/careers';
import type { Command, CommandError } from '../../engine/commands';
import type { Airline, GameState, Team } from '../../engine/state';
import { strained, teamCostUsd, teamCover, teamNoise, teamTarget } from '../../engine/teams';
import { MINUTES_PER_DAY, toDate } from '../../engine/time';
import type { EngineWorld } from '../../engine/world';
import { sendCommand } from '../../game/store';
import { formatGameDate } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { HaveNeed } from '../charts/Bars';
import { Panel } from '../components/Panel';
import { RichText } from '../help/Term';
import { TraitChips } from './Career';

const level = (x: number) => (x < TEAM.low ? 'low' : x > TEAM.high ? 'high' : 'usual');

export function TeamPanel({ game, world, airline, dept, fmt }: { game: GameState; world: EngineWorld; airline: Airline; dept: Department; fmt: (usd: number) => string }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const [error, setError] = useState<CommandError | null>(null);
  const run = (c: Command) => void sendCommand(c).then((r) => setError(r.ok ? null : r.error));
  const m = airline.mgmt!.heads[dept];
  const team = airline.mgmt!.teams?.[dept];
  if (!team) return null;
  const target = teamTarget(team.need, team.size);
  const judge = Math.round((1 / teamNoise(team) - 1) * 100);
  const reach = Math.round((Math.min(1.4, teamCover(team)) - 1) * 100);
  const cost = (over: Partial<Team>) => teamCostUsd(game, world, airline, { ...team, ...over });
  const signed = (usd: number) => (Math.abs(usd) < 500 ? t('team.usualCost') : t(usd > 0 ? 'team.costs' : 'team.saves', { amount: fmt(Math.abs(usd)) }));
  const pct = (n: number) => (n === 0 ? t('team.asUsual') : `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(n)} %`);
  const d = team.deputy;
  const trained = d?.trainedAt !== undefined && game.time - d.trainedAt < 365 * MINUTES_PER_DAY;
  return (
    <Panel title={t('team.title')} code="TEAM">
      <p className="small muted">
        <RichText text={t('team.intro')} />
      </p>
      <div className="team-facts">
        <div>
          <p className="field__label">{t('team.people')}</p>
          <HaveNeed have={team.staff} need={team.need} text={t('team.needed', { count: team.need, staff: team.staff })} label={t('team.people')} />
          {target !== team.staff && <p className="small muted">{t(target > team.staff ? 'team.hiring' : 'team.shrinking', { count: Math.abs(target - team.staff) })}</p>}
        </div>
        {(['experience', 'mood'] as const).map((k) => (
          <div key={k}>
            <p className="field__label">{t(`team.${k}`)}</p>
            <p className={level(team[k]) === 'low' ? 'text--caution' : level(team[k]) === 'high' ? 'text--normal' : ''}>{t(`team.${k}Level.${level(team[k])}`)}</p>
          </div>
        ))}
        <div>
          <p className="field__label">{t('team.effect')}</p>
          <p className="small">{t('team.reach', { pct: pct(reach) })}</p>
          <p className="small">{t('team.judge', { pct: pct(judge) })}</p>
        </div>
      </div>
      {strained(team) && <p className="small text--caution">{t(teamCover(team) < TEAM.strained ? 'team.overworked' : 'team.unhappy')}</p>}
      <p className="field__label">{t('team.size')}</p>
      <div className="direction-buttons">
        {TEAM_SIZES.map((size) => (
          <button key={size} type="button" className={`button button--small ${team.size === size ? 'button--primary' : ''}`} aria-pressed={team.size === size} onClick={() => run({ type: 'SetTeam', airlineId: airline.id, payload: { dept, size } })}>
            {t(`team.sizeName.${size}`, { count: teamTarget(team.need, size) })}
          </button>
        ))}
      </div>
      <p className="small muted">
        {t(`team.sizeHint.${team.size}`)} {signed(cost({ staff: target, training: 'usual' }))}
      </p>
      <p className="field__label">{t('team.training')}</p>
      <div className="direction-buttons">
        {TEAM_TRAININGS.map((training) => (
          <button key={training} type="button" className={`button button--small ${team.training === training ? 'button--primary' : ''}`} aria-pressed={team.training === training} onClick={() => run({ type: 'SetTeam', airlineId: airline.id, payload: { dept, training } })}>
            {t(`team.trainingName.${training}`)}
          </button>
        ))}
      </div>
      <p className="small muted">{t(`team.trainingHint.${team.training}`, { amount: fmt(Math.abs(cost({}) - cost({ training: 'usual' }))) })}</p>
      <p className="field__label">{t('team.deputy')}</p>
      {d ? (
        <>
          <p className="small">
            <strong>{d.name}</strong> <span className="mono text--caution">{'★'.repeat(d.skill)}</span> <TraitChips m={d} time={game.time} />
          </p>
          <div className="direction-buttons">
            <button type="button" className="button button--small" disabled={trained} onClick={() => run({ type: 'TrainDeputy', airlineId: airline.id, payload: { dept } })}>
              {trained ? t('career.trained', { date: formatGameDate(language, toDate(d.trainedAt!), false) }) : t('career.train', { cost: fmt(trainingUsd(game)) })}
            </button>
          </div>
          <p className="small muted">{t(m && d.skill >= m.skill ? 'team.deputyReady' : 'team.deputyNote')}</p>
        </>
      ) : (
        <p className="small muted">{t(m?.acting ? 'team.deputyActing' : team.need < TEAM.deputyFrom ? 'team.noDeputySmall' : 'team.noDeputy')}</p>
      )}
      {error && <p className="notice notice--error">{t(`errors.${error}`)}</p>}
    </Panel>
  );
}

import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import type { Goal } from '../../data/scenarios';
import { goalView, type Medal } from '../../engine/scenarios';
import type { GameState } from '../../engine/state';
import { toDate } from '../../engine/time';
import { formatGameDate, formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { Panel } from '../components/Panel';
import { useEngineWorld } from './useEngineWorld';
import { Note } from '../components/Note';

/** "Margin over 12 months: bronze −3 %, silver 0 %, gold +4 %". */
export function goalText(t: TFunction, g: Goal): string {
  if (g.metric === 'survive') return t('goals.metric.survive');
  const [b, s, gold] = g.levels;
  return t(`goals.metric.${g.metric}`, { bronze: b, silver: s, gold });
}

const MEDAL_CLASS = ['text--warning', 'medal--bronze', 'medal--silver', 'medal--gold'];

/** Ops (Phase 13.1): the scenario's goals, where the airline stands and the medal it would get today. */
export function GoalPanel({ game }: { game: GameState }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const world = useEngineWorld();
  if (!game.goal || !world) return null;
  const view = goalView(game, world);
  if (!view) return null;
  const medal = (m: Medal) => <span className={`mono ${MEDAL_CLASS[m]}`}>{t(`goals.medal.${m}`)}</span>;
  const value = (g: Goal, v: number | null) =>
    v === null ? '—' : g.metric === 'survive' ? t(v ? 'goals.flying' : 'goals.notFlying') : g.metric === 'margin' ? `${formatNumber(language, v, 1)} %` : g.metric === 'countryShare' ? `${formatNumber(language, v)} %` : formatNumber(language, v);
  return (
    <Panel title={t(`goals.name.${view.scenario.id}`)}>
      {view.scenario.kind === 'sandbox' ? (
        <p className="small">{t('goals.sandboxNote')}</p>
      ) : (
        <>
          <dl className="facts">
            {view.deadline !== undefined && (
              <>
                <dt>{t('goals.deadline')}</dt>
                <dd className="mono">{formatGameDate(language, toDate(view.deadline), false)}</dd>
              </>
            )}
            <dt>{view.result ? t('goals.result') : t('goals.todayMedal')}</dt>
            <dd>{medal(view.result ? view.result.medal : view.medal)}</dd>
          </dl>
          <table className="table">
            <thead>
              <tr>
                <th>{t('goals.goal')}</th>
                <th className="num">{t('goals.now')}</th>
                <th>{t('goals.level')}</th>
              </tr>
            </thead>
            <tbody>
              {view.goals.map(({ goal, value: v, level }) => (
                <tr key={goal.metric}>
                  <td className="small">{goalText(t, goal)}</td>
                  <td className="num mono">{value(goal, v)}</td>
                  <td>{medal(level)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <Note>{t(view.result ? 'goals.afterNote' : 'goals.rule')}</Note>
        </>
      )}
    </Panel>
  );
}

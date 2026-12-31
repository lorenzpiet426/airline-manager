import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { achievementsView, CATEGORIES, type AchievementView } from '../../engine/achievements';
import { toDate } from '../../engine/time';
import { formatGameDate, formatMoney, formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { Panel } from '../components/Panel';
import { useEngineWorld } from '../game/useEngineWorld';
import { usePlayer } from '../game/usePlayer';
import { Note } from '../components/Note';

/** Achievements and milestones of the career (Phase 13.3): tracked and shown, no rewards. */
export function AchievementsScreen() {
  const { t } = useTranslation();
  const { language } = useSettings();
  const { game } = usePlayer();
  const world = useEngineWorld();
  const day = game ? Math.floor(game.time / 1440) : 0;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const views = useMemo(() => (game && world ? achievementsView(game, world) : []), [world, day, game?.career]);
  if (!game || !world) {
    return (
      <div className="screen">
        <h1 className="screen__title">{t('achievements.title')}</h1>
        <p className="muted">{t('rankings.noGame')}</p>
      </div>
    );
  }
  const done = views.filter((v) => v.at !== undefined).length;
  const shown = (v: AchievementView) => {
    const a = v.achievement;
    const value = Math.min(v.value, a.target);
    if (a.unit === 'flag') return null;
    const fmt = (x: number) => (a.unit === 'eurM' ? formatMoney(language, { amount: Math.round(x * 1e6), currency: 'EUR' }) : a.unit === 'pct' ? `${formatNumber(language, x, 1)} %` : formatNumber(language, x, 0));
    return `${fmt(value)} / ${fmt(a.target)}`;
  };
  return (
    <div className="screen">
      <h1 className="screen__title">{t('achievements.title')}</h1>
      <p className="muted">{t('achievements.intro', { done, total: views.length })}</p>
      <div className="grid">
        {CATEGORIES.map((c) => (
          <Panel key={c} title={t(`achievements.category.${c}`)} code={`${views.filter((v) => v.achievement.category === c && v.at !== undefined).length}/${views.filter((v) => v.achievement.category === c).length}`}>
            <ul className="achievement-list">
              {views
                .filter((v) => v.achievement.category === c)
                .map((v) => {
                  const reached = v.at !== undefined;
                  const progress = Math.max(0, Math.min(1, v.value / v.achievement.target));
                  return (
                    <li key={v.achievement.id} className={reached ? 'achievement achievement--done' : 'achievement'}>
                      <span className="achievement__mark" aria-hidden="true">
                        {reached ? '★' : '☆'}
                      </span>
                      <span className="achievement__body">
                        <strong>{t(`achievements.item.${v.achievement.id}.name`)}</strong>
                        <span className="muted small">{t(`achievements.item.${v.achievement.id}.text`)}</span>
                        {reached ? (
                          <span className="small text--normal">{t('achievements.reached', { date: formatGameDate(language, toDate(v.at!), false), airline: v.airline })}</span>
                        ) : (
                          shown(v) !== null && (
                            <span className="achievement__progress">
                              <span className="bar">
                                <span className="bar__fill" style={{ width: `${progress * 100}%` }} />
                              </span>
                              <span className="mono small">{shown(v)}</span>
                            </span>
                          )
                        )}
                      </span>
                    </li>
                  );
                })}
            </ul>
          </Panel>
        ))}
      </div>
      <Note>{t('achievements.note')}</Note>
    </div>
  );
}

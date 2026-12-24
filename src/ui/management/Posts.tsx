// Shared posts (2026-12-24): one head runs several neighbouring departments at a small airline.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { DEPARTMENTS, type Department } from '../../data/managers';
import { canShare, extraPosts, POSTS } from '../../data/safety';
import type { CommandError } from '../../engine/commands';
import { fleetSize, postsOf } from '../../engine/posts';
import type { Airline, GameState } from '../../engine/state';
import { toDate } from '../../engine/time';
import { sendCommand } from '../../game/store';
import { formatGameDate } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { RichText } from '../help/Term';

/** Heads who could also run this department. */
export const eligible = (game: GameState, airline: Airline, post: Department): Department[] => {
  const mg = airline.mgmt!;
  const max = extraPosts(fleetSize(game, airline));
  return DEPARTMENTS.filter((d) => mg.heads[d] && canShare(d, post) && postsOf(mg, d).length < max);
};

/** On a department's page: who also runs it, or who could; or which other posts its head has. */
export function PostsRow({ game, airline, dept }: { game: GameState; airline: Airline; dept: Department }) {
  const { t } = useTranslation();
  const [error, setError] = useState<CommandError | null>(null);
  const mg = airline.mgmt!;
  const share = (holder: Department | null, post = dept) =>
    void sendCommand({ type: 'SharePost', airlineId: airline.id, payload: { post, holder } }).then((r) => setError(r.ok ? null : r.error));
  const name = (d: Department) => `${mg.heads[d]!.name} (${t(`mgmt.dept.${d}`)})`;
  const own = postsOf(mg, dept);
  const holder = mg.shared?.[dept];
  const options = mg.heads[dept] || holder ? [] : eligible(game, airline, dept);
  if (!own.length && !holder && !options.length) return null;
  return (
    <div className="posts">
      {own.length > 0 && <p className="small text--caution">{t('posts.also', { names: own.map((d) => t(`mgmt.dept.${d}`)).join(', '), pay: Math.round(own.length * POSTS.pay * 100) })}</p>}
      {holder && mg.heads[holder] && (
        <div className="direction-buttons">
          <button type="button" className="button button--small" onClick={() => share(null)}>
            {t('posts.end')}
          </button>
        </div>
      )}
      {options.length > 0 && (
        <>
          <p className="small">
            <RichText text={t('posts.offer')} />
          </p>
          <div className="direction-buttons">
            {options.map((d) => (
              <button key={d} type="button" className="button button--small" onClick={() => share(d)}>
                {name(d)} {'★'.repeat(mg.heads[d]!.skill)}
              </button>
            ))}
          </div>
        </>
      )}
      {error && <p className="notice notice--error">{t(`errors.${error}`)}</p>}
    </div>
  );
}

/** Above the departments: fill all open posts at once, and the date by which an airline that grew must hire. */
export function PostsSummary({ game, airline }: { game: GameState; airline: Airline }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const mg = airline.mgmt!;
  const open = DEPARTMENTS.filter((d) => !mg.heads[d] && !mg.shared?.[d] && eligible(game, airline, d).length);
  if (mg.postsUntil !== undefined) return <p className="small text--caution">{t('posts.outgrown', { date: formatGameDate(language, toDate(mg.postsUntil), false) })}</p>;
  if (!open.length) return null;
  return (
    <div className="direction-buttons">
      <span className="small">{t('posts.open', { count: open.length })}</span>
      <button type="button" className="button button--small" onClick={() => void sendCommand({ type: 'SharePost', airlineId: airline.id, payload: { auto: true } })}>
        {t('posts.fill')}
      </button>
    </div>
  );
}

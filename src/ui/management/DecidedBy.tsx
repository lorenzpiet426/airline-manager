// "Decided by" (2026-12-22): a slim line at the top of a screen naming the department(s) in charge of it, their head,
// how much they may decide alone, and the proposals waiting; it opens the department's page in Management.
import { useTranslation } from 'react-i18next';
import { headsOf } from '../../engine/managers';
import { usePlayer } from '../game/usePlayer';
import { hrefFor, type Route } from '../navigation';
import { ROUTE_DEPTS } from './departments';

export function DecidedBy({ route }: { route: Route }) {
  const { t } = useTranslation();
  const { game, airline } = usePlayer();
  const depts = ROUTE_DEPTS[route];
  if (!game || !airline || !depts || !airline.mgmt) return null;
  const heads = headsOf(game, airline);
  return (
    <p className="decided-by small">
      <span className="decided-by__lead">{t('dept.decidedBy')}</span>
      {depts.map((dept, i) => {
        const head = heads[dept];
        const waiting = airline.mgmt!.proposals.filter((p) => p.dept === dept && !p.held).length;
        const level = airline.mgmt!.delegation[dept] ?? 'approve';
        return (
          <a key={dept} className="decided-by__dept" href={hrefFor('management', { dept })}>
            {i > 0 && <span className="muted"> · </span>}
            <strong>{t(`mgmt.dept.${dept}`)}</strong>{' '}
            {head ? (
              <span>
                {head.name} <span className="mono text--caution">{'★'.repeat(head.skill)}</span>
                {dept !== 'operations' && <span className="muted"> ({t(`mgmt.level.${level}`)})</span>}
              </span>
            ) : (
              <span className="muted">{t('dept.noHead')}</span>
            )}
            {waiting > 0 && <span className="chip chip--caution">{t('dept.waiting', { count: waiting })}</span>}
          </a>
        );
      })}
    </p>
  );
}

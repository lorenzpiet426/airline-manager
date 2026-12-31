// A department's regular work (2026-12-24): every task, how often, what came of it last time and when it is due next —
// so you can see that a head is working even when nothing needs your OK.
import { useTranslation } from 'react-i18next';
import type { Department } from '../../data/managers';
import type { DeptTask } from '../../data/tasks';
import { dailyWork, nextDue, tasksOf } from '../../engine/deptWork';
import { headsOf } from '../../engine/managers';
import type { Airline, GameState } from '../../engine/state';
import { toDate } from '../../engine/time';
import type { EngineWorld } from '../../engine/world';
import { formatGameDate } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { Panel } from '../components/Panel';
import { Note } from '../components/Note';

export function TasksPanel({ game, world, airline, dept }: { game: GameState; world: EngineWorld; airline: Airline; dept: Department }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const date = (at: number) => formatGameDate(language, toDate(at), false);
  const head = headsOf(game, airline)[dept];
  const often = (task: DeptTask) => t(`tasks.every.${task.every === 'months' ? (task.months.length === 4 ? 'quarter' : task.months.length === 2 ? 'half' : 'year') : task.every}`);
  const result = (task: DeptTask) => {
    const now = dailyWork(game, world, airline, task.id);
    if (now !== null) return t(`tasks.now.${task.id}`, { count: now });
    const w = airline.mgmt?.work?.[task.id];
    if (!w) return t('tasks.notYet');
    const parts = [w.acted ? t('tasks.acted', { count: w.acted }) : '', w.proposed ? t('tasks.proposed', { count: w.proposed }) : ''].filter(Boolean);
    const note = w.note ? (w.note.key === 'steady' ? t('tasks.costsSteady') : t('tasks.costsRose', { line: t(`finance.line.${w.note.key}`), pct: w.note.pct })) : '';
    return `${date(w.at)}: ${note || (parts.length ? parts.join(', ') : t(task.id === 'costs' ? 'tasks.costsEarly' : 'tasks.nothing'))}`;
  };
  // The duty team, HR and the sales agents do the daily work without a head; the reviews need one.
  return (
    <Panel title={t('tasks.title')} className="panel--wide">
      <Note>{t(head ? 'tasks.intro' : 'tasks.introNoHead')}</Note>
      <div className="table-scroll">
        <table className="table dept-tasks">
          <thead>
            <tr>
              <th>{t('tasks.task')}</th>
              <th>{t('tasks.often')}</th>
              <th>{t('tasks.last')}</th>
              <th>{t('tasks.next')}</th>
            </tr>
          </thead>
          <tbody>
            {tasksOf(dept).map((task) => {
              const due = nextDue(task, game.time);
              return (
                <tr key={task.id}>
                  <td className="small">{t(`tasks.item.${task.id}`)}</td>
                  <td className="small muted">{often(task)}</td>
                  <td className="small">{result(task)}</td>
                  <td className="small mono">{!head ? '—' : due === null ? t('tasks.ongoing') : date(due)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

import { useTranslation } from 'react-i18next';
import { useEngineWorld } from './useEngineWorld';
import { useTodo } from './todoStore';
import { usePlayer } from './usePlayer';

/** How many things wait on the Ops to-do list, shown on the Ops entry of the menu (red when something is urgent). */
export function TodoBadge() {
  const { t } = useTranslation();
  const { game, airline } = usePlayer();
  const { open } = useTodo(game, useEngineWorld(), airline);
  if (!open.length) return null;
  return (
    <span className={`todo-badge${open.some((it) => it.group === 'urgent') ? ' todo-badge--urgent' : ''}`} title={t('todo.badge', { count: open.length })}>
      <span aria-hidden="true">{open.length > 99 ? '99+' : open.length}</span>
      <span className="visually-hidden">{t('todo.badge', { count: open.length })}</span>
    </span>
  );
}

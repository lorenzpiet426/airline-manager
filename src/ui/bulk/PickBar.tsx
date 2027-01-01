// Several routes or aircraft at once (2027-01-01): tick lines of a list, then pin them, set them side by side or change
// them together. What a change does is worked out first; only what works is carried out.
import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { BulkItem, BulkPreview } from '../../engine/bulk';
import { livePins } from '../../engine/pins';
import type { Command } from '../../engine/commands';
import type { Airline, GameState } from '../../engine/state';
import { bulkPreview, sendCommand } from '../../game/store';
import { formatMoney } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { useKept } from '../components/ShortList';
import { hrefFor } from '../navigation';
import { savePins } from '../pins/pinViews';

export const COMPARE_MAX = 4;

/** Ticked lines of a list; they stay ticked while you filter, and while the game is open. */
export function usePicked(list: string, there: readonly string[]) {
  const [on, setOn] = useKept(`${list}.picking`, false);
  const [ids, setIds] = useKept<string[]>(`${list}.picked`, []);
  const known = new Set(there);
  const picked = ids.filter((id) => known.has(id));
  return {
    on, picked,
    start: () => setOn(true),
    stop: () => { setOn(false); setIds([]); },
    set: setIds,
    toggle: (id: string) => setIds(picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id]),
  };
}
export type Picked = ReturnType<typeof usePicked>;

export function PickButton({ picked }: { picked: Picked }) {
  const { t } = useTranslation();
  return (
    <button type="button" className="button button--small" aria-pressed={picked.on} onClick={picked.on ? picked.stop : picked.start}>
      {t(picked.on ? 'bulk.done' : 'bulk.select')}
    </button>
  );
}

export function PickBar({ kind, airline, game, picked, shown, children }: { kind: 'route' | 'plane'; game: GameState; airline: Airline; picked: Picked; /** The lines in view, for "select all". */ shown: string[]; /** The changes on offer. */ children: ReactNode }) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const n = picked.picked.length;
  useEffect(() => { if (!n) setOpen(false); }, [n]);
  if (!picked.on) return null;
  const all = shown.every((id) => picked.picked.includes(id));
  return (
    <div className="pickbar" role="region" aria-label={t('bulk.select')}>
      {open && n > 0 && <div className="pickbar__changes">{children}</div>}
      <div className="pickbar__row">
        <strong>{t('bulk.picked', { count: n })}</strong>
        <button type="button" className="linkbutton" onClick={() => picked.set(all ? [] : [...new Set([...picked.picked, ...shown])])}>
          {all ? t('bulk.none') : t('bulk.all', { count: shown.length })}
        </button>
        <span className="pickbar__space" />
        <button type="button" className="button button--small" disabled={!n} onClick={() => savePins(airline, [...livePins(game), ...picked.picked.map((id) => `${kind}:${id}`)])}>
          {t('pins.pin')}
        </button>
        {n >= 2 && n <= COMPARE_MAX ? (
          <a className="button button--small" href={hrefFor('compare', { [kind === 'route' ? 'routes' : 'planes']: picked.picked.join(',') })}>{t('compare.button')}</a>
        ) : (
          <button type="button" className="button button--small" disabled title={t('compare.howMany', { max: COMPARE_MAX })}>{t('compare.button')}</button>
        )}
        <button type="button" className="button button--small button--primary" disabled={!n} aria-expanded={open} onClick={() => setOpen(!open)}>
          {t('bulk.change')}
        </button>
      </div>
    </div>
  );
}

/** What the chosen change would do, and the button that does it. `of` names a route or aircraft; `back` undoes it. */
export function BulkRun({ airline, items, of, note, back, later, kind }: { kind: 'route' | 'plane'; airline: Airline; items: BulkItem[]; of: (id: string) => string; note?: string; back?: (ids: string[]) => Command[]; /** Paid when the work is done. */ later?: boolean }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const [preview, setPreview] = useState<BulkPreview | null>(null);
  const [state, setState] = useState<{ done?: number; undo?: Command[]; undone?: boolean; error?: string; busy?: boolean }>({});
  const key = JSON.stringify(items.map((x) => [x.id, x.command]));
  const money = (amount: number) => formatMoney(language, { amount: Math.round(amount), currency: airline.currency });
  useEffect(() => {
    let live = true;
    setPreview(null);
    const wait = setTimeout(() => void bulkPreview(airline.id, items).then((p) => live && setPreview(p)), 250);
    return () => { live = false; clearTimeout(wait); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  const ok = preview?.items.filter((x) => x.ok) ?? [];
  const same = preview?.items.filter((x) => x.same) ?? [];
  const failed = preview?.items.filter((x) => x.error) ?? [];
  // One line per reason.
  const reasons = new Map<string, string[]>();
  for (const x of failed) reasons.set(x.error!, [...(reasons.get(x.error!) ?? []), of(x.id)]);
  const run = async (commands: Command[], undo?: Command[]) => {
    setState({ busy: true });
    const r = await sendCommand({ type: 'ApplyPlan', airlineId: airline.id, payload: { commands } });
    setState(r.ok ? { done: commands.length, ...(undo ? { undo } : { undone: !!state.undo }) } : { error: r.error });
  };
  return (
    <div className="bulkrun">
      {!preview ? (
        <p className="muted small">{t('bulk.working')}</p>
      ) : (
        <>
          <p>
            {t('bulk.works', { count: ok.length })}
            {preview.effect !== undefined && ok.length > 0 && <> <strong className={preview.effect >= 0 ? 'text--normal' : 'text--warning'}>{t(preview.effect >= 0 ? 'bulk.more' : 'bulk.less', { amount: money(Math.abs(preview.effect)) })}</strong></>}
            {preview.cost >= 1 && <> <strong>{t(later ? 'bulk.costLater' : 'bulk.cost', { amount: money(preview.cost) })}</strong></>}
            {preview.rent && <> {t('bulk.rent', { from: money(preview.rent[0]), to: money(preview.rent[1]) })}</>}
          </p>
          {note && ok.length > 0 && (preview.cost >= 1 || preview.effect !== undefined) && <p className="muted small">{note}</p>}
          {same.length > 0 && <p className="muted small">{t('bulk.same', { count: same.length })}</p>}
          {[...reasons].map(([e, names]) => (
            <p key={e} className="small text--caution">{names.slice(0, 5).join(', ')}{names.length > 5 && ` +${names.length - 5}`}: {t(`errors.${e}`)}</p>
          ))}
        </>
      )}
      {state.error && <p className="small text--warning">{t(`errors.${state.error}`)}</p>}
      {state.done !== undefined && (
        <p className="small text--normal">
          {t(state.undone ? 'bulk.undone' : 'bulk.changed', { count: state.done })}{' '}
          {state.undo && <button type="button" className="linkbutton" onClick={() => void run(state.undo!)}>{t('bulk.undo')}</button>}
        </p>
      )}
      <button
        type="button"
        className="button button--primary"
        disabled={!ok.length || state.busy}
        onClick={() => {
          const ids = new Set(ok.map((x) => x.id));
          void run(items.filter((x) => ids.has(x.id)).map((x) => x.command!), back?.([...ids]));
        }}
      >
        {t(kind === 'plane' ? 'bulk.applyPlanes' : 'bulk.applyRoutes', { count: ok.length })}
      </button>
    </div>
  );
}

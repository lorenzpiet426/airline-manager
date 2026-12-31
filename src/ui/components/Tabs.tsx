// Tabs of a long screen (2026-12-28): the open one is in the address (#/finance?tab=loans), so links and the back
// button lead to it; without one the first is open.
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { hrefFor, useRouteParam, type Route } from '../navigation';
import { Segmented } from './Segmented';

/** The open tab; `other` maps older links (?show=…) to a tab. */
export function useTab<T extends string>(tabs: readonly T[], other: Partial<Record<string, T>> = {}): T {
  const wanted = useRouteParam('tab');
  const show = useRouteParam('show');
  return tabs.find((x) => x === wanted) ?? (show ? other[show] : undefined) ?? tabs[0]!;
}

export function Tabs<T extends string>({ route, value, options }: { route: Route; value: T; options: { value: T; label: string }[] }) {
  const { t } = useTranslation();
  return (
    <div className="screen-tabs">
      <Segmented<T> look="tabs" label={t('lists.view')} value={value} options={options} onChange={(tab) => (window.location.hash = hrefFor(route, { tab }))} />
    </div>
  );
}

/** Long tables show the first rows (and with `last` the end of the list too) until asked for all. */
export function useCut<T>(items: T[], first: number, last = 0): { head: T[]; tail: T[]; hidden: number; button: ReactNode } {
  const { t } = useTranslation();
  const [all, setAll] = useState(false);
  const hidden = items.length - first - last;
  if (all || hidden <= 3) return { head: items, tail: [], hidden: 0, button: null };
  return {
    head: items.slice(0, first),
    tail: last ? items.slice(-last) : [],
    hidden,
    button: (
      <button type="button" className="button button--small table-more" onClick={() => setAll(true)}>
        {t('lists.showAll', { count: items.length })}
      </button>
    ),
  };
}

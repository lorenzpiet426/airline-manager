// Short lists (2026-12-23): one line per route or aircraft with its key numbers; a tap opens the details in place.
// With filter chips that say how many there are, a search box, and "show all" for long lists.
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

const FIRST = 25;
const kept = new Map<string, unknown>();

/** State that stays while the game is open, so a filter is still set when you come back from editing something. */
export function useKept<T>(key: string, initial: T): [T, (v: T) => void] {
  const [value, setValue] = useState<T>(() => (kept.has(key) ? (kept.get(key) as T) : initial));
  return [
    value,
    (v) => {
      if (key) kept.set(key, v);
      setValue(v);
    },
  ];
}

export interface FilterOption<T extends string> {
  value: T;
  label: string;
  count: number;
}

/** Filters with their counts; the ones that match nothing are left out (except the chosen one and the first, "all"). */
export function FilterChips<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: FilterOption<T>[]; onChange: (v: T) => void }) {
  return (
    <div className="filter-chips" role="radiogroup" aria-label={label}>
      {options
        .filter((o, i) => i === 0 || o.count > 0 || o.value === value)
        .map((o) => (
          <button key={o.value} type="button" role="radio" aria-checked={o.value === value} className="filter-chip" onClick={() => onChange(o.value)}>
            {o.label} <span className="mono">{o.count}</span>
          </button>
        ))}
    </div>
  );
}

export function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return <input type="search" className="input short-search" value={value} placeholder={placeholder} aria-label={placeholder} onChange={(e) => onChange(e.target.value)} />;
}

/** Does every word of the search occur in the text? (Capitals and accents don't matter.) */
export function matches(search: string, text: string): boolean {
  const plain = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
  const hay = plain(text);
  return plain(search)
    .split(/[\s–-]+/)
    .every((w) => hay.includes(w));
}

/** The list: column names on top (computer only), then the rows; long lists start with the first 25. */
export function ShortList<T>({ id, items, row, head, empty }: { /** Keeps "show all" when you come back to the list. */ id?: string; items: T[]; row: (item: T) => ReactNode; head: string[]; empty: string }) {
  const { t } = useTranslation();
  const [all, setAll] = useKept(id ? `${id}.all` : '', false);
  if (!items.length) return <p className="muted">{empty}</p>;
  const cut = !all && items.length > FIRST + 5;
  return (
    <div className="short-list" style={{ '--cells': head.length - 2 } as React.CSSProperties}>
      <div className="short-row__line short-list__head" aria-hidden="true">
        <span />
        {head.map((h, i) => (
          <span key={i} className={i === head.length - 1 ? 'short-row__value' : undefined}>
            {h}
          </span>
        ))}
      </div>
      <ul className="short-list__rows">{(cut ? items.slice(0, FIRST) : items).map(row)}</ul>
      {cut && (
        <button type="button" className="button button--small" onClick={() => setAll(true)}>
          {t('lists.showAll', { count: items.length })}
        </button>
      )}
    </div>
  );
}

/** One line; `children` (the details) are only drawn while it is open. */
export function ShortRow({ title, sub, chips, cells, value, tone = '', guide, pick, children }: { /** Ticking lines (several at once): a tap ticks instead of opening. */ pick?: { on: boolean; toggle: () => void } | undefined; title: ReactNode; sub?: ReactNode; chips?: ReactNode; cells: ReactNode[]; value: ReactNode; tone?: string; guide?: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <li className={`short-row${open && !pick ? ' short-row--open' : ''}${pick?.on ? ' short-row--picked' : ''}`} data-guide={guide}>
      <button type="button" className="short-row__line" {...(pick ? { role: 'checkbox', 'aria-checked': pick.on } : { 'aria-expanded': open })} onClick={() => (pick ? pick.toggle() : setOpen(!open))}>
        {pick ? (
          <span className="short-row__tick" aria-hidden="true">{pick.on ? '✓' : ''}</span>
        ) : (
          <span className="short-row__caret" aria-hidden="true">
            ›
          </span>
        )}
        <span className="short-row__main">
          <span className="short-row__title mono">{title}</span>
          {sub && <span className="short-row__sub">{sub}</span>}
          {chips}
        </span>
        {cells.map((c, i) => (
          <span key={i} className="short-row__cell">
            {c}
          </span>
        ))}
        <span className={`short-row__value mono ${tone}`}>{value}</span>
      </button>
      {open && !pick && <div className="short-row__details">{children}</div>}
    </li>
  );
}

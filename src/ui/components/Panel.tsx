import type { ReactNode } from 'react';

/** The basic box: a plain heading, optionally a unit or an airport on its right. */
export function Panel({
  title,
  code,
  children,
  className = '',
  guide,
}: {
  /** Left out where the screen's own heading already says it. */
  title?: string;
  code?: string;
  children: ReactNode;
  className?: string;
  /** Name the guided game's "Show me" uses to point at this panel. */
  guide?: string;
}) {
  return (
    <section className={`panel ${title ? '' : 'panel--plain'} ${className}`} data-guide={guide}>
      {title && (
        <header className="panel__header">
          <h2 className="panel__title">{title}</h2>
          {code && <span className="panel__code">{code}</span>}
        </header>
      )}
      <div className="panel__body">{children}</div>
    </section>
  );
}

import type { ReactNode } from 'react';

/** The basic ops-console box: small uppercase header, optional code on the right. */
export function Panel({
  title,
  code,
  children,
  className = '',
  guide,
}: {
  title: string;
  code?: string;
  children: ReactNode;
  className?: string;
  /** Name the guided game's "Show me" uses to point at this panel. */
  guide?: string;
}) {
  return (
    <section className={`panel ${className}`} data-guide={guide}>
      <header className="panel__header">
        <h2 className="panel__title">{title}</h2>
        {code && <span className="panel__code">{code}</span>}
      </header>
      <div className="panel__body">{children}</div>
    </section>
  );
}

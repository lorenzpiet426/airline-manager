import { useEffect, useLayoutEffect } from 'react';

/** Lists you come back to where you left them. */
const REMEMBERED = new Set(['network', 'fleet']);
const places = new Map<string, number>();

/** A new screen starts at the top; the routes and aircraft lists reopen where you were (2026-12-23). */
export function useScrollMemory(route: string, item: string | null): void {
  useLayoutEffect(() => {
    const main = document.querySelector('main');
    if (!main) return;
    const to = REMEMBERED.has(route) ? (places.get(route) ?? 0) : 0;
    main.scrollTop = to;
    // The list may need a moment before it is long enough again.
    if (!to || main.scrollTop === to) return;
    const again = window.setTimeout(() => (main.scrollTop = to), 60);
    return () => window.clearTimeout(again);
  }, [route, item]);
  useEffect(() => {
    const main = document.querySelector('main');
    if (!main || !REMEMBERED.has(route)) return;
    const keep = () => places.set(route, main.scrollTop);
    main.addEventListener('scroll', keep, { passive: true });
    return () => main.removeEventListener('scroll', keep);
  }, [route]);
}

// The name of a fleet grounding for texts (2026-12-13): real ones by id, random ones by their type and engine.
import type { TFunction } from 'i18next';

export function groundingName(t: TFunction, p: Record<string, string | number | undefined>): string {
  const name = String(p.name ?? p.id ?? '');
  return t(`grounding.name.${name}`, { type: p.type ?? '', engine: p.engine ?? '' });
}

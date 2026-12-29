import type { TFunction } from 'i18next';

/** "a new runway (Third Runway)", "a new terminal". */
export const workName = (t: TFunction, kind: string, name?: string): string => `${t(`works.kind.${kind}`)}${name ? ` (${name})` : ''}`;

/** The same as a heading: "New runway (Third Runway)". */
export const workLabel = (t: TFunction, kind: string, name?: string): string => `${t(`works.label.${kind}`)}${name ? ` (${name})` : ''}`;

// Names of charter clients for the screens (Phase 11.4): tour operators and airlines by name, groups by their kind.
import type { TFunction } from 'i18next';
import { TOUR_OPERATORS } from '../../data/charter';
import { countryName } from '../../i18n/format';
import type { Language } from '../../settings/settings';

export function clientLabel(t: TFunction, language: Language, client: string, who?: string | number): string {
  const op = TOUR_OPERATORS.find((o) => o.id === client);
  if (op) return op.name;
  if (client.startsWith('local:')) return t('charter.localOperator', { country: countryName(language, client.slice(6), client.slice(6)) });
  if (client.startsWith('group:')) return t(`charter.group.${client.slice(6)}`);
  return who ? String(who) : client;
}

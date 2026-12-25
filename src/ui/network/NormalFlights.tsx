import { useTranslation } from 'react-i18next';

/** "(normally 14)" behind a rival's flights while it has cut some of them in a slump (2026-12-25). */
export function NormalFlights({ normally }: { normally?: number | undefined }) {
  const { t } = useTranslation();
  return normally === undefined ? null : <span className="small text--caution">{t('network.normally', { count: normally })}</span>;
}

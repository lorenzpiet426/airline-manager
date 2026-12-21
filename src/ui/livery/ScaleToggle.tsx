import { useTranslation } from 'react-i18next';
import { updateSettings, useSettings } from '../../settings/settings';

/** Switch between pictures that fill the frame and pictures of all types at one scale (a device setting). */
export function ScaleToggle({ compact = false }: { compact?: boolean }) {
  const { t } = useTranslation();
  const { aircraftToScale } = useSettings();
  return (
    <label className="scale-toggle small" title={t('livery.toScaleHint')}>
      <input type="checkbox" checked={aircraftToScale} onChange={(e) => updateSettings({ aircraftToScale: e.target.checked })} />
      <span>{t('livery.toScale')}</span>
      {aircraftToScale && !compact && <span className="muted">{t('livery.toScaleHint')}</span>}
    </label>
  );
}

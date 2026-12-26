// The look of the cabin (2026-12-26): colours, seat covers and light, with a picture of the result; aircraft get it one
// after the other at night.
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { COVER, COVERS, LIGHT, LIGHTS, THEMES, type CabinLook } from '../../data/cabinLook';
import { lookFleet, lookOf, lookWaiting } from '../../engine/cabinLook';
import type { CommandError } from '../../engine/commands';
import { currentLivery } from '../../engine/livery';
import { productKind } from '../../engine/onboard';
import type { LookEffect } from '../../engine/productEffects';
import type { Airline, GameState } from '../../engine/state';
import { yearOf } from '../../engine/time';
import { lookEffect, sendCommand } from '../../game/store';
import { formatMoney } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { Panel } from '../components/Panel';
import { Segmented } from '../components/Segmented';
import { CabinPicture, paintOf } from './Pictures';

const keyOf = (l: CabinLook) => `${l.cover}|${l.light}|${l.theme}`;

export function Look({ game, airline }: { game: GameState; airline: Airline }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const y = yearOf(game.time);
  const kind = productKind(airline);
  const fleet = lookFleet(game, airline);
  // What most aircraft have now.
  const count = new Map<string, { look: CabinLook; n: number }>();
  for (const a of fleet) {
    const look = lookOf(a, kind, y);
    const e = count.get(keyOf(look)) ?? count.set(keyOf(look), { look, n: 0 }).get(keyOf(look))!;
    e.n++;
  }
  const looks = [...count.values()].sort((a, b) => b.n - a.n);
  const design = airline.cabinLook;
  const [draft, setDraft] = useState<CabinLook>(design ? { cover: design.cover, light: design.light, theme: design.theme } : (looks[0]?.look ?? { cover: 'leather', light: 'white', theme: 'livery' }));
  const [effect, setEffect] = useState<LookEffect | null>(null);
  const [error, setError] = useState<CommandError | null>(null);
  const weeks = game.finance[airline.id]?.history.length ?? 0;
  const key = keyOf(draft);
  useEffect(() => {
    let live = true;
    setEffect(null);
    const [cover, light, theme] = key.split('|') as [CabinLook['cover'], CabinLook['light'], CabinLook['theme']];
    void lookEffect(airline.id, { cover, light, theme }).then((e) => live && setEffect(e));
    return () => {
      live = false;
    };
  }, [airline.id, key, weeks, design?.since]);
  const money = (usd: number) => formatMoney(language, { amount: (usd * (game.fx[airline.currency] ?? 1)) / (game.fx.USD ?? 1), currency: airline.currency });
  const paint = paintOf(currentLivery(airline));
  const waiting = lookWaiting(game, airline).length;
  const flying = !!design && keyOf(design) === key;
  const run = (look: CabinLook | null) => void sendCommand({ type: 'SetCabinLook', airlineId: airline.id, payload: { look } }).then((r) => setError(r.ok ? null : r.error));
  return (
    <>
      <Panel title={t('look.title')} code="LOOK" className="panel--wide">
        {!fleet.length ? (
          <p className="muted">{t('onboard.noFleet')}</p>
        ) : (
          <div className="look">
            <CabinPicture look={draft} paint={paint} label={t('look.picture', { theme: t(`look.theme.${draft.theme}`), cover: t(`look.cover.${draft.cover}`), light: t(`look.light.${draft.light}`) })} />
            <div className="look__form">
              <h3 className="choice__title">{t('look.themeTitle')}</h3>
              <Segmented label={t('look.themeTitle')} value={draft.theme} options={THEMES.map((v) => ({ value: v, label: t(`look.theme.${v}`) }))} onChange={(theme) => setDraft({ ...draft, theme })} />
              <p className="small muted">{t('look.themeHint')}</p>
              <h3 className="choice__title">{t('look.coverTitle')}</h3>
              <Segmented label={t('look.coverTitle')} value={draft.cover} options={COVERS.filter((c) => COVER[c].from <= y).map((v) => ({ value: v, label: t(`look.cover.${v}`) }))} onChange={(cover) => setDraft({ ...draft, cover })} />
              <p className="small muted">{t(`look.coverHint.${draft.cover}`)}</p>
              {y >= LIGHT.moodFrom && (
                <>
                  <h3 className="choice__title">{t('look.lightTitle')}</h3>
                  <Segmented label={t('look.lightTitle')} value={draft.light} options={LIGHTS.map((v) => ({ value: v, label: t(`look.light.${v}`) }))} onChange={(light) => setDraft({ ...draft, light })} />
                  <p className="small muted">{t(`look.lightHint.${draft.light}`)}</p>
                </>
              )}
              <dl className="facts facts--compact">
                <dt>{t('look.cost')}</dt>
                <dd className="mono">{effect ? money(effect.costUsd) : '…'}</dd>
                <dt>{t('look.week')}</dt>
                <dd className={`mono${effect && effect.weekUsd > 0 ? ' text--normal' : effect && effect.weekUsd < 0 ? ' text--caution' : ''}`}>{effect ? `${effect.weekUsd > 0 ? '+' : ''}${money(effect.weekUsd)}` : '…'}</dd>
                <dt>{t('look.writeOff')}</dt>
                <dd className="mono">{effect ? money(effect.costUsd / (6 * 52)) : '…'}</dd>
              </dl>
              {error && <p className="notice notice--error">{t(`errors.${error}`)}</p>}
              <div className="toolbar-row toolbar-row--start">
                <button type="button" className="button button--primary" disabled={flying || !effect || (effect.costUsd === 0 && !design)} onClick={() => run(draft)}>
                  {t('look.start')}
                </button>
                {design && waiting > 0 && (
                  <button type="button" className="button" onClick={() => run(null)}>
                    {t('look.stop')}
                  </button>
                )}
              </div>
              {design && <p className="small">{waiting > 0 ? t('look.progress', { done: fleet.length - waiting, total: fleet.length }) : t('look.finished')}</p>}
            </div>
          </div>
        )}
      </Panel>
      {looks.length > 0 && (
        <Panel title={t('look.fleet')} code="FLT">
          <ul className="plain-list">
            {looks.map((l) => (
              <li key={keyOf(l.look)}>
                <span className="mono">{l.n} ×</span> {t(`look.theme.${l.look.theme}`)}, {t(`look.cover.${l.look.cover}`)}, {t(`look.light.${l.look.light}`)}
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </>
  );
}

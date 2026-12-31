import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getAircraftType } from '../../data/aircraft';
import { IFE_LEVELS, WIFI_LEVELS, type IfeLevel, type WifiLevel } from '../../data/onboard';
import type { CommandError } from '../../engine/commands';
import { fitProblem, fitQuote, fleetHardware, hardwareOf, productKind, targetHardware } from '../../engine/onboard';
import { wifiNeedsProgramme } from '../../engine/cabinProgramme';
import { programmeHref } from '../product/Programmes';
import type { Aircraft, Airline, GameState } from '../../engine/state';
import { toDate } from '../../engine/time';
import { sendCommand } from '../../game/store';
import { formatMoney } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { Panel } from '../components/Panel';
import { Note } from '../components/Note';

/** The fleet's Wi-Fi and entertainment (2026-12-13; meals and extras are part of the products since 2026-12-26). */
export function FleetScreens({ game, airline }: { game: GameState; airline: Airline }) {
  const { t } = useTranslation();
  const fleet = fleetHardware(game, airline);
  return (
      <Panel title={t('onboard.fleetTitle')} className="panel--wide">
        <Note>{t('onboard.fleetIntro')}</Note>
        {fleet.length > 0 && (
          <ul className="plain-list">
            {fleet.map((f) => (
              <li key={`${f.typeId}|${f.hw.wifi}|${f.hw.ife}|${f.hw.tech ?? ''}`} className="small">
                <strong>{getAircraftType(f.typeId).name}</strong> × {f.count}: {hwText(t, f.hw.wifi, f.hw.ife, f.hw.tech)} {f.typical && <span className="muted">({t('onboard.typical')})</span>}
              </li>
            ))}
          </ul>
        )}
      </Panel>
  );
}

type Tr = ReturnType<typeof useTranslation>['t'];
const hwText = (t: Tr, wifi: WifiLevel, ife: IfeLevel, tech?: string) => `${t(`onboard.wifi.${wifi}`)}${wifi !== 'none' && tech ? ` (${t(`onboard.tech.${tech}`)})` : ''} · ${t(`onboard.ife.${ife}`)}`;

/** On a fleet card: the aircraft's Wi-Fi and entertainment, and changing them (now or with the next heavy check). */
export function AircraftOnboard({ game, airline, aircraft }: { game: GameState; airline: Airline; aircraft: Aircraft }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const [error, setError] = useState<CommandError | null>(null);
  const [open, setOpen] = useState(false);
  const y = toDate(game.time).getUTCFullYear();
  const hw = hardwareOf(aircraft, productKind(airline), y);
  const [wifi, setWifi] = useState<WifiLevel>(hw.wifi);
  const [ife, setIfe] = useState<IfeLevel>(hw.ife);
  const type = getAircraftType(aircraft.typeId);
  if (type.payloadT) return null;
  const k = (game.fx[airline.currency] ?? 1) / (game.fx.USD ?? 1);
  const problem = fitProblem(game, aircraft, { wifi, ife });
  const needsProgramme = !problem && wifiNeedsProgramme(game, airline, aircraft, targetHardware(game, airline, aircraft, { wifi, ife }));
  const q = fitQuote(game, airline, aircraft, targetHardware(game, airline, aircraft, { wifi, ife }));
  const changed = wifi !== hw.wifi || ife !== hw.ife;
  const run = (when: 'now' | 'atCheck') =>
    void sendCommand({ type: 'SetOnboard', airlineId: airline.id, payload: { aircraftId: aircraft.id, wifi, ife, when } }).then((r) => {
      setError(r.ok ? null : r.error);
      if (r.ok) setOpen(false);
    });
  return (
    <div className="small">
      <span className="field__label">{t('onboard.onAircraft')}</span> {hwText(t, hw.wifi, hw.ife, hw.tech)}
      {aircraft.onboardAtCheck && <span className="chip chip--small chip--planned">{t('onboard.atCheck', { what: hwText(t, aircraft.onboardAtCheck.wifi, aircraft.onboardAtCheck.ife) })}</span>}{' '}
      {!open ? (
        <button type="button" className="button button--small" onClick={() => setOpen(true)}>
          {t('onboard.change')}
        </button>
      ) : (
        <div className="field-row">
          <select className="input" value={wifi} onChange={(e) => setWifi(e.target.value as WifiLevel)}>
            {WIFI_LEVELS.map((w) => (
              <option key={w} value={w}>
                {t(`onboard.wifi.${w}`)}
              </option>
            ))}
          </select>
          <select className="input" value={ife} onChange={(e) => setIfe(e.target.value as IfeLevel)}>
            {IFE_LEVELS.map((x) => (
              <option key={x} value={x}>
                {t(`onboard.ife.${x}`)}
              </option>
            ))}
          </select>
          {problem ? (
            <span className="text--caution">{t(`errors.${problem}`)}</span>
          ) : needsProgramme ? (
            <a className="button button--small" href={programmeHref('wifi', aircraft.typeId)}>
              {t('cabinProg.plan')}
            </a>
          ) : (
            changed && (
              <>
                {q.costUsd > 0 && aircraft.status !== 'delivering' && (
                  <button type="button" className="button button--small" onClick={() => run('atCheck')}>
                    {t('onboard.withCheck', { cost: formatMoney(language, { amount: Math.round(q.costUsd * k), currency: airline.currency }) })}
                  </button>
                )}
                <button type="button" className="button button--small" onClick={() => run('now')}>
                  {q.costUsd > 0
                    ? t('onboard.now', { days: aircraft.status === 'delivering' ? 0 : q.days, cost: formatMoney(language, { amount: Math.round(q.costUsd * k), currency: airline.currency }) })
                    : t('onboard.free')}
                </button>
              </>
            )
          )}
          <button type="button" className="button button--small" onClick={() => setOpen(false)}>
            {t('common.cancel')}
          </button>
        </div>
      )}
      {error && <p className="notice notice--error">{t(`errors.${error}`)}</p>}
    </div>
  );
}

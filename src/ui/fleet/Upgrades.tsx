// Upgrade kits (2026-12-22): on a fleet card what this aircraft has or could get, in the encyclopedia what exists for a type.
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { AircraftType } from '../../data/aircraft';
import { BUILD_TREND, UPGRADES, type Upgrade } from '../../data/upgrades';
import type { CommandError } from '../../engine/commands';
import { convert, money } from '../../engine/money';
import type { Aircraft, Airline, GameState } from '../../engine/state';
import { simTime, toDate } from '../../engine/time';
import { upgradeCostUsd, upgradeFrom, upgradeSavingUsdYear, upgradesFor } from '../../engine/upgrades';
import { sendCommand } from '../../game/store';
import { formatMoney, formatMonthYear, formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { useEngineWorld } from '../game/useEngineWorld';
import { Note } from '../components/Note';

function useSaves() {
  const { t } = useTranslation();
  const { language } = useSettings();
  const pct = (v: number) => formatNumber(language, v * 100, 1);
  return (u: Upgrade) => [u.fuel ? t('upgrade.fuel', { pct: pct(u.fuel) }) : '', u.maint ? t('upgrade.maint', { pct: pct(u.maint) }) : ''].filter(Boolean).join(' · ');
}

export function UpgradeFacts({ game, airline, aircraft }: { game: GameState; airline: Airline; aircraft: Aircraft }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const world = useEngineWorld();
  const saves = useSaves();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<CommandError | null>(null);
  const list = upgradesFor(game, aircraft);
  const savings = useMemo(
    () => (open && world ? new Map(list.map((x) => [x.upgrade.id, upgradeSavingUsdYear(game, world, aircraft, x.upgrade)])) : null),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [open, world, game, aircraft],
  );
  if (!list.length || aircraft.status !== 'active') return null;
  const local = (usd: number) => formatMoney(language, convert(money(Math.round(usd), 'USD'), airline.currency, game.fx));
  const n = (s: string) => list.filter((x) => x.status === s).length;
  const run = (upgradeId: string, when: 'now' | 'atCheck' | 'cancel') =>
    void sendCommand({ type: 'FitUpgrade', airlineId: airline.id, payload: { aircraftId: aircraft.id, upgradeId, when } }).then((r) => setError(r.ok ? null : r.error));
  return (
    <div className="small">
      <span className="field__label">{t('upgrade.title')}</span> {t('upgrade.summary', { fitted: n('fitted'), available: n('available') })}{' '}
      {n('planned') > 0 && <span className="chip chip--small chip--planned">{t('upgrade.plannedCount', { count: n('planned') })}</span>}{' '}
      <button type="button" className="button button--small" aria-expanded={open} onClick={() => setOpen(!open)}>
        {t(open ? 'upgrade.hide' : 'upgrade.show')}
      </button>
      {open && (
        <ul className="plain-list upgrade-list">
          {list.map(({ upgrade: u, status }) => (
            <li key={u.id}>
              <strong>{t(`upgrade.name.${u.id}`)}</strong> <span className="muted">{u.maker}</span>{' '}
              <span className={`chip chip--small ${status === 'fitted' ? 'chip--normal' : status === 'available' ? '' : 'chip--planned'}`}>{t(`upgrade.status.${status}`)}</span>
              <br />
              {saves(u)}
              {status !== 'fitted' && ` · ${t('upgrade.price', { price: local(upgradeCostUsd(game, u)) })}`}
              {status !== 'fitted' && savings && ` · ${t('upgrade.savesYear', { amount: local(savings.get(u.id) ?? 0) })}`}
              {(status === 'available' || status === 'planned') && (
                <span className="button-row">
                  {status === 'available' ? (
                    <button type="button" className="button button--small" onClick={() => run(u.id, 'atCheck')}>
                      {t('upgrade.atCheck')}
                    </button>
                  ) : (
                    <button type="button" className="button button--small" onClick={() => run(u.id, 'cancel')}>
                      {t('upgrade.cancel')}
                    </button>
                  )}
                  <button type="button" className="button button--small" onClick={() => run(u.id, 'now')}>
                    {t('upgrade.now', { count: u.days })}
                  </button>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
      {error && <p className="notice notice--error">{t(`errors.${error}`)}</p>}
    </div>
  );
}

/** Encyclopedia: kits for the type on sale by now, and how much better newly built ones are. */
export function TypeUpgrades({ game, type }: { game: GameState | null | undefined; type: AircraftType }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const saves = useSaves();
  const now = game?.time ?? simTime(2026, 11, 1);
  const kits = UPGRADES.filter((u) => u.types.includes(type.id)).map((u) => ({ u, at: upgradeFrom(game?.seed ?? 0, u) })).filter((x) => x.at <= now);
  return (
    <>
      {kits.length ? (
        <ul className="plain-list upgrade-list">
          {kits.map(({ u, at }) => (
            <li key={u.id}>
              <strong>{t(`upgrade.name.${u.id}`)}</strong> <span className="muted">{u.maker}</span> · {t('upgrade.since', { date: formatMonthYear(language, toDate(at)) })}
              <br />
              <span className="small">
                {saves(u)}
                {u.factoryFrom && ` · ${t('upgrade.factory', { year: u.factoryFrom })}`}
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <Note>{t('upgrade.none')}</Note>
      )}
      {type.built[1] === null && (
        <Note>
          {t('upgrade.trend', { pct: formatNumber(language, BUILD_TREND.perYear * 100, 1), year: Math.max(BUILD_TREND.from, type.eis), max: formatNumber(language, BUILD_TREND.max * 100, 0) })}
        </Note>
      )}
    </>
  );
}

import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { IFE_LEVELS, WIFI_LEVELS, type IfeLevel, type WifiLevel } from '../../data/onboard';
import type { BulkItem } from '../../engine/bulk';
import { layoutsOf, layoutStatus } from '../../engine/layouts';
import { inOldLivery } from '../../engine/livery';
import { hardwareOf, productKind } from '../../engine/onboard';
import type { Aircraft, Airline, GameState } from '../../engine/state';
import { toDate } from '../../engine/time';
import { upgradesFor } from '../../engine/upgrades';
import { Segmented } from '../components/Segmented';
import { cabinText } from '../fleet/cabinText';
import { BulkRun } from './PickBar';

type What = 'lease' | 'layout' | 'refurbish' | 'onboard' | 'paint' | 'upgrade';
type When = 'atCheck' | 'now';

/** What several aircraft can be changed in at once (2027-01-01): leases, cabins, Wi-Fi and screens, paint, upgrade kits. */
export function FleetChanges({ game, airline, fleet }: { game: GameState; airline: Airline; fleet: Aircraft[] }) {
  const { t } = useTranslation();
  const types = [...new Set(fleet.map((a) => a.typeId))];
  // A cabin layout belongs to one type.
  const layouts = types.length === 1 ? layoutsOf(airline, types[0]!) : [];
  const kits = [...new Map(fleet.flatMap((a) => upgradesFor(game, a)).filter((u) => u.status === 'available').map((u) => [u.upgrade.id, u.upgrade])).values()];
  const options: What[] = [
    ...(fleet.some((a) => a.lease) ? (['lease'] as const) : []),
    ...(layouts.length ? (['layout'] as const) : []),
    'refurbish', 'onboard',
    ...(fleet.some((a) => inOldLivery(airline, a)) ? (['paint'] as const) : []),
    ...(kits.length ? (['upgrade'] as const) : []),
  ];
  const [chosen, setWhat] = useState<What>(options[0]!);
  const what = options.includes(chosen) ? chosen : options[0]!;
  const [when, setWhen] = useState<When>('atCheck');
  const [years, setYears] = useState(2);
  const [layoutId, setLayout] = useState('');
  const layout = layouts.find((l) => l.id === layoutId) ?? layouts[0];
  const [wifi, setWifi] = useState<WifiLevel | 'keep'>('free');
  const [ife, setIfe] = useState<IfeLevel | 'keep'>('keep');
  const [kitId, setKit] = useState('');
  const kit = kits.find((k) => k.id === kitId) ?? kits[0];
  const items = useMemo((): BulkItem[] => {
    const airlineId = airline.id;
    const year = toDate(game.time).getUTCFullYear();
    return fleet.map((a): BulkItem => {
      const both = (command: (w: When) => BulkItem['command'], same = false): BulkItem =>
        same ? { id: a.id, command: null } : { id: a.id, command: command(when), ...(when === 'atCheck' ? { priced: command('now')! } : {}) };
      switch (what) {
        case 'lease':
          return { id: a.id, command: { type: 'ExtendLease', airlineId, payload: { aircraftId: a.id, years } } };
        case 'layout':
          return both((w) => ({ type: 'AssignLayout', airlineId, payload: { aircraftId: a.id, layoutId: layout?.id ?? '', when: w } }), a.layoutId === layout?.id && (layoutStatus(airline, a) === 'standard' || (when === 'atCheck' && !!a.refitAtCheck)));
        case 'refurbish':
          return both((w) => ({ type: 'RefurbishCabin', airlineId, payload: { aircraftId: a.id, when: w } }), when === 'atCheck' && !!a.refurbishAtCheck);
        case 'paint':
          return both((w) => ({ type: 'Repaint', airlineId, payload: { aircraftId: a.id, atCheck: w === 'atCheck' } }), !inOldLivery(airline, a) || (when === 'atCheck' && !!a.repaintAtCheck));
        case 'upgrade':
          return both((w) => ({ type: 'FitUpgrade', airlineId, payload: { aircraftId: a.id, upgradeId: kit?.id ?? '', when: w } }), !!kit && (!!a.upgrades?.includes(kit.id) || (when === 'atCheck' && !!a.upgradesAtCheck?.includes(kit.id))));
        case 'onboard': {
          const have = hardwareOf(a, productKind(airline), year);
          const want = { wifi: wifi === 'keep' ? have.wifi : wifi, ife: ife === 'keep' ? have.ife : ife };
          const planned = when === 'atCheck' && a.onboardAtCheck?.wifi === want.wifi && a.onboardAtCheck.ife === want.ife;
          return both((w) => ({ type: 'SetOnboard', airlineId, payload: { aircraftId: a.id, ...want, when: w } }), planned || (want.wifi === have.wifi && want.ife === have.ife));
        }
      }
    });
  }, [what, when, years, layout, wifi, ife, kit, fleet, airline, game.time]);
  return (
    <>
      <div className="bulkpick">
        <Segmented<What> label={t('bulk.change')} value={what} options={options.map((o) => ({ value: o, label: t(`bulk.fleet.${o}`) }))} onChange={setWhat} />
        {what === 'lease' && (
          <select className="input" aria-label={t('bulk.fleet.lease')} value={years} onChange={(e) => setYears(Number(e.target.value))}>
            {[1, 2, 3, 4, 5, 6].map((y) => <option key={y} value={y}>{t('lists.years', { count: y })}</option>)}
          </select>
        )}
        {what === 'layout' && (
          <select className="input" aria-label={t('bulk.fleet.layout')} value={layout?.id} onChange={(e) => setLayout(e.target.value)}>
            {layouts.map((l) => <option key={l.id} value={l.id}>{l.name} · {cabinText(l.cabin)}</option>)}
          </select>
        )}
        {what === 'upgrade' && (
          <select className="input" aria-label={t('bulk.fleet.upgrade')} value={kit?.id} onChange={(e) => setKit(e.target.value)}>
            {kits.map((k) => <option key={k.id} value={k.id}>{t(`upgrade.name.${k.id}`)}</option>)}
          </select>
        )}
        {what === 'onboard' && (
          <>
            <select className="input" aria-label="Wi-Fi" value={wifi} onChange={(e) => setWifi(e.target.value as typeof wifi)}>
              <option value="keep">{t('bulk.keepWifi')}</option>
              {WIFI_LEVELS.map((w) => <option key={w} value={w}>{t(`onboard.wifi.${w}`)}</option>)}
            </select>
            <select className="input" aria-label={t('bulk.screens')} value={ife} onChange={(e) => setIfe(e.target.value as typeof ife)}>
              <option value="keep">{t('bulk.keepIfe')}</option>
              {IFE_LEVELS.map((x) => <option key={x} value={x}>{t(`onboard.ife.${x}`)}</option>)}
            </select>
          </>
        )}
        {what !== 'lease' && <Segmented<When> label={t('bulk.when')} value={when} options={[{ value: 'atCheck', label: t('bulk.atCheck') }, { value: 'now', label: t('bulk.now') }]} onChange={setWhen} />}
      </div>
      <BulkRun key={what} kind="plane" airline={airline} items={items} of={(id) => game.aircraft[id]?.registration || t('network.waitingDelivery')} note={what === 'lease' ? undefined : t(when === 'now' ? 'bulk.nowNote' : 'bulk.checkNote')} later={what !== 'lease' && when === 'atCheck'} />
    </>
  );
}

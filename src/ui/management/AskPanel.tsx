// Ask your managers (2026-12-13): the player describes an idea (an aircraft or a route) and the heads answer in the
// inbox with a memo: verdict, reasons, numbers, each department's part and better alternatives they see.
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AIRCRAFT_TYPES, getAircraftType, isFreighter } from '../../data/aircraft';
import { orderBlock } from '../../data/factory';
import { stationOf, stationsOf } from '../../engine/bases';
import type { CommandError } from '../../engine/commands';
import { convert } from '../../engine/money';
import type { Airline, AskReason, GameState } from '../../engine/state';
import { yearOf } from '../../engine/time';
import { sendCommand } from '../../game/store';
import { formatMoney } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { Panel } from '../components/Panel';
import { Segmented } from '../components/Segmented';
import { useGameWorld } from '../game/useEngineWorld';
import { AirportSearch } from '../map/AirportSearch';
import { Note } from '../components/Note';

type Kind = 'aircraft' | 'route';
type How = 'lease' | 'buy' | 'order';

export function AskPanel({ game, airline }: { game: GameState; airline: Airline }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const world = useGameWorld();
  const [kind, setKind] = useState<Kind>('aircraft');
  const [how, setHow] = useState<How>('lease');
  const [pick, setPick] = useState('');
  const [replaces, setReplaces] = useState('');
  const [origin, setOrigin] = useState(airline.hubId);
  const [dest, setDest] = useState<string | null>(null);
  const [aircraftId, setAircraftId] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<CommandError | null>(null);
  const [asked, setAsked] = useState(false);
  const year = yearOf(game.time);
  const usd = (n: number) => formatMoney(language, convert({ amount: n, currency: 'USD' }, airline.currency, game.fx), false);
  const fleet = Object.values(game.aircraft).filter((a) => a.airlineId === airline.id && !isFreighter(getAircraftType(a.typeId)));
  const choices = useMemo(() => {
    if (how === 'lease')
      return game.market.offers
        .filter((o) => o.expiresAt > game.time && !isFreighter(getAircraftType(o.typeId)))
        .sort((a, b) => getAircraftType(a.typeId).name.localeCompare(getAircraftType(b.typeId).name) || a.monthlyRent.amount - b.monthlyRent.amount)
        .map((o) => ({ id: o.id, label: t('ask.offerLease', { type: getAircraftType(o.typeId).name, built: o.builtYear, seats: o.seats, rent: formatMoney(language, convert(o.monthlyRent, airline.currency, game.fx), false) }) }));
    if (how === 'buy')
      return game.market.sales
        .filter((o) => o.expiresAt > game.time && !isFreighter(getAircraftType(o.typeId)))
        .sort((a, b) => getAircraftType(a.typeId).name.localeCompare(getAircraftType(b.typeId).name) || a.priceUsd - b.priceUsd)
        .map((o) => ({ id: o.id, label: t('ask.offerBuy', { type: getAircraftType(o.typeId).name, built: o.builtYear, seats: o.seats, price: usd(o.priceUsd) }) }));
    return AIRCRAFT_TYPES.filter((x) => !isFreighter(x) && !orderBlock(x, year))
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((x) => ({ id: x.id, label: x.name }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [how, game.market, game.time, language]);
  const stations = stationsOf(airline);
  const code = (id: string) => world?.airportById.get(id)?.iata ?? id;
  const ask = async () => {
    setBusy(true);
    setError(null);
    const idea =
      kind === 'aircraft'
        ? { kind, how, ...(how === 'order' ? { typeId: pick } : { offerId: pick }), ...(replaces ? { replaces } : {}), ...(!replaces && origin !== airline.hubId ? { station: origin } : {}) }
        : { kind, destinationId: dest ?? '', originId: origin, ...(aircraftId ? { aircraftId } : {}) };
    const r = await sendCommand({ type: 'AskManagers', airlineId: airline.id, payload: { idea } as never });
    setBusy(false);
    if (r.ok) setAsked(true);
    else setError(r.error);
  };
  const ready = kind === 'aircraft' ? !!pick : !!dest;
  return (
    <Panel title={t('ask.title')}>
      <Note>{t('ask.intro')}</Note>
      <Segmented label={t('ask.kind')} value={kind} options={(['aircraft', 'route'] as const).map((v) => ({ value: v, label: t(`ask.kindName.${v}`) }))} onChange={(v) => { setKind(v); setAsked(false); }} />
      {kind === 'aircraft' ? (
        <div className="ask-form">
          <Segmented label={t('ask.how')} value={how} options={(['lease', 'buy', 'order'] as const).map((v) => ({ value: v, label: t(`ask.howName.${v}`) }))} onChange={(v) => { setHow(v); setPick(''); }} />
          <label className="field">
            <span className="field__label">{t(`ask.which.${how}`)}</span>
            <select className="input" value={pick} onChange={(e) => setPick(e.target.value)}>
              <option value="">{choices.length ? t('ask.choose') : t('ask.none')}</option>
              {choices.map((c) => (
                <option key={c.id} value={c.id}>{c.label}</option>
              ))}
            </select>
          </label>
          <label className="field">
            <span className="field__label">{t('ask.forWhat')}</span>
            <select className="input" value={replaces} onChange={(e) => setReplaces(e.target.value)}>
              <option value="">{t('ask.newRoutes')}</option>
              {fleet.filter((a) => a.status === 'active').map((a) => (
                <option key={a.id} value={a.id}>{t('ask.toReplace', { registration: a.registration, type: getAircraftType(a.typeId).name, seats: a.seats })}</option>
              ))}
            </select>
          </label>
          {!replaces && stations.length > 1 && (
            <label className="field">
              <span className="field__label">{t('ask.station')}</span>
              <select className="input" value={origin} onChange={(e) => setOrigin(e.target.value)}>
                {stations.map((s) => <option key={s} value={s}>{code(s)}</option>)}
              </select>
            </label>
          )}
        </div>
      ) : (
        <div className="ask-form">
          {stations.length > 1 && (
            <label className="field">
              <span className="field__label">{t('ask.from')}</span>
              <select className="input" value={origin} onChange={(e) => { setOrigin(e.target.value); setAircraftId(''); }}>
                {stations.map((s) => <option key={s} value={s}>{code(s)}</option>)}
              </select>
            </label>
          )}
          <div className="field">
            <span className="field__label">{t('ask.to')}{dest ? `: ${code(dest)} · ${world?.airportById.get(dest)?.city ?? ''}` : ''}</span>
            {world && <AirportSearch world={world} onPick={(a) => setDest(a.id)} />}
          </div>
          <label className="field">
            <span className="field__label">{t('ask.aircraft')}</span>
            <select className="input" value={aircraftId} onChange={(e) => setAircraftId(e.target.value)}>
              <option value="">{t('ask.anyAircraft')}</option>
              {fleet.filter((a) => a.status === 'active' && !a.spare && stationOf(airline, a) === origin).map((a) => (
                <option key={a.id} value={a.id}>{`${a.registration} · ${getAircraftType(a.typeId).name}`}</option>
              ))}
            </select>
          </label>
        </div>
      )}
      <div className="toolbar-row">
        <button type="button" className="button button--primary" disabled={!ready || busy} onClick={() => void ask()}>
          {busy ? t('ask.thinking') : t('ask.ask')}
        </button>
      </div>
      {asked && <p className="notice notice--ok small">{t('ask.done')}</p>}
      {error && <p className="notice notice--error">{t(`ask.err.${error}`, { defaultValue: t(`errors.${error}`, { defaultValue: t('mgmt.notPossible') }) })}</p>}
    </Panel>
  );
}

/** The heads' reasons on an option of an answer, good ones green, bad ones amber. */
export function AskReasons({ reasons, verdict, fmt }: { reasons?: AskReason[]; verdict?: string; fmt: (usd: number) => string }) {
  const { t } = useTranslation();
  if (!reasons?.length) return null;
  const params = (p?: Record<string, string | number>) =>
    Object.fromEntries(
      Object.entries(p ?? {}).map(([k, v]) => [k, k === 'usd' || k === 'need' || k === 'spare' ? fmt(Number(v)) : k === 'error' ? t(`errors.${v}`, { defaultValue: t('mgmt.notPossible') }) : k === 'season' ? t(`season.only.${v}`) : k === 'category' ? t(`fleet.category.${v}`) : v]),
    );
  return (
    <>
      {verdict && <p className={`small text--${verdict === 'go' ? 'normal' : verdict === 'doubt' ? 'caution' : 'warning'}`}><strong>{t(`ask.verdict.${verdict}`)}</strong></p>}
      <ul className="plain-list small">
        {reasons.map((r, i) => (
          <li key={i} className={r.tone === 'good' ? 'text--normal' : r.tone === 'bad' ? 'text--caution' : undefined}>
            {r.tone === 'good' ? '✓ ' : r.tone === 'bad' ? '! ' : '· '}
            {t(`ask.reason.${r.key}`, params(r.params))}
          </li>
        ))}
      </ul>
    </>
  );
}

// One airport's passengers (2026-12-30): where they come from and where they fly on to.
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { stationsOf } from '../../engine/bases';
import { hubFlow } from '../../engine/flows';
import type { Airline, GameState } from '../../engine/state';
import type { EngineWorld } from '../../engine/world';
import { formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { Panel } from '../components/Panel';
import { Segmented } from '../components/Segmented';
import { useCut } from '../components/Tabs';
import { hrefFor, useRouteParam } from '../navigation';
import { RichText } from '../help/Term';
import { FlowPicture, type FlowBand, type FlowNode } from './FlowPicture';
import { Note } from '../components/Note';

/** Airports with a band of their own on each side. */
const NAMED = 9;
/** With more airports than this the picture shows countries. */
const BY_COUNTRY = 16;
const HERE = '_here';
const MORE = '_more';
const PARTNERS = '_partners';

export function HubFlowView({ game, world, airline }: { game: GameState; world: EngineWorld; airline: Airline }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const stations = stationsOf(airline);
  const wanted = useRouteParam('at');
  const hub = wanted && stations.includes(wanted) ? wanted : airline.hubId;
  const [chosen, setChosen] = useState<string | null>(null);
  const [who, setWho] = useState<'through' | 'all' | null>(null);
  const day = Math.floor(game.time / 1440);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const flow = useMemo(() => hubFlow(game, world, airline, hub), [world, airline.id, hub, day, game.routes, game.flights]);
  const code = (id: string) => world.airportById.get(id)?.iata ?? id;
  const city = (id: string) => world.airportById.get(id)?.city ?? id;
  const names = useMemo(() => new Intl.DisplayNames([language], { type: 'region' }), [language]);
  const countryName = (id: string) => (/^[A-Z]{2}$/.test(id) ? (names.of(id) ?? id) : id);
  const n = (v: number) => formatNumber(language, v < 100 ? Math.round(v) : Math.round(v / 10) * 10);

  const all = flow.through + flow.ends.reduce((s, e) => s + e.partner, 0) * 2;
  const people = all + flow.local * 2;
  // Who changes planes is the interesting part; where hardly anybody does, everybody is shown.
  const view = who ?? (all > people * 0.05 ? 'through' : 'all');
  const countries = flow.ends.length > BY_COUNTRY;
  const group = (id: string) => (countries ? (world.airportById.get(id)?.country ?? id) : id);
  const size = new Map<string, number>();
  for (const e of flow.ends) size.set(group(e.id), (size.get(group(e.id)) ?? 0) + e.through + e.partner + (view === 'all' ? e.local : 0));
  const order = [...size].filter(([, x]) => x > 0.5).sort((x, y) => y[1] - x[1]).map(([id]) => id);
  const named = new Set(order.slice(0, order.length > NAMED + 1 ? NAMED : NAMED + 1));
  const slot = (id: string) => (named.has(group(id)) ? group(id) : MORE);
  const sums = new Map<string, number>();
  const add = (from: string, to: string, x: number) => sums.set(`l:${from}>r:${to}`, (sums.get(`l:${from}>r:${to}`) ?? 0) + x);
  for (const l of flow.links) add(slot(l.from), slot(l.to), l.pax);
  for (const e of flow.ends) {
    if (view === 'all') {
      add(HERE, slot(e.id), e.local);
      add(slot(e.id), HERE, e.local);
    }
    if (e.partner > 0.5) {
      add(PARTNERS, slot(e.id), e.partner);
      add(slot(e.id), PARTNERS, e.partner);
    }
  }
  const tone = (id: string) => (id === HERE ? 'var(--green)' : id === PARTNERS ? 'var(--magenta)' : 'var(--cyan)');
  const bands: FlowBand[] = [...sums].map(([key, x]) => {
    const [from, to] = key.split('>') as [string, string];
    const f = from.slice(2);
    const o = to.slice(2);
    // Journeys through the hub stand out against the ones that start or end here.
    const through = f !== HERE && o !== HERE;
    return { from, to, n: x, color: through ? (f === PARTNERS || o === PARTNERS ? 'var(--magenta)' : 'var(--cyan)') : 'var(--green)', title: `${label(f, 'l')} → ${label(o, 'r')}: ${n(x)}` };
  });
  function label(id: string, side: 'l' | 'r') {
    return id === HERE ? t(side === 'l' ? 'flows.hub.start' : 'flows.hub.end', { city: city(hub) }) : id === PARTNERS ? t('flows.hub.partners') : id === MORE ? t(countries ? 'flows.hub.moreCountries' : 'flows.hub.more', { count: order.length - named.size }) : countries ? countryName(id) : `${code(id)} ${city(id)}`;
  }
  const total = (side: 'from' | 'to', id: string) => bands.reduce((s, b) => s + (b[side] === id ? b.n : 0), 0);
  const nodes = (side: 'l' | 'r'): FlowNode[] => {
    const end = side === 'l' ? 'from' : 'to';
    return [HERE, ...named, ...(order.length > named.size ? [MORE] : []), PARTNERS]
      .map((id) => ({ id: `${side}:${id}`, label: label(id, side), ...(id === HERE ? { short: city(hub) } : !countries && named.has(id) ? { short: code(id) } : id === PARTNERS ? { short: 'Partner' } : id === MORE ? { short: `+ ${order.length - named.size}` } : {}), value: n(total(end, `${side}:${id}`)), color: tone(id), pick: true }))
      .filter((x) => total(end, x.id) > 0);
  };
  const links = chosen && ![HERE, MORE, PARTNERS].includes(chosen.slice(2)) ? flow.links.filter((l) => group(chosen.startsWith('l:') ? l.from : l.to) === chosen.slice(2)) : flow.links;
  const cut = useCut(links, 12);

  return (
    <Panel title={t('flows.hub.title', { hub: code(hub) })} code={code(hub)}>
      <p className="muted">
        <RichText text={t('flows.hub.intro')} />
      </p>
      {stations.length > 1 && (
        <label className="field field--inline">
          <span className="field__label">{t('markets.from')}</span>
          <select className="input" value={hub} onChange={(e) => (setChosen(null), (window.location.hash = hrefFor('flows', { tab: 'hub', at: e.target.value })))}>
            {stations.map((s) => (
              <option key={s} value={s}>
                {code(s)} {city(s)}
              </option>
            ))}
          </select>
        </label>
      )}
      {!flow.ends.length ? (
        <p className="muted">{t('flows.hub.none')}</p>
      ) : (
        <>
          <p className="flow-headline">{t(all >= 1 ? 'flows.hub.headline' : 'flows.hub.headlineLocal', { total: n(people), through: n(all), share: formatNumber(language, Math.round((all / people) * 100)), hub: city(hub) })}</p>
          {all >= 1 && (
            <Segmented
              label={t('flows.hub.show')}
              value={view}
              options={(['through', 'all'] as const).map((x) => ({ value: x, label: t(`flows.hub.show_${x}`) }))}
              onChange={(x) => {
                setChosen(null);
                setWho(x);
              }}
            />
          )}
          <FlowPicture label={t('flows.hub.picture', { hub: city(hub) })} left={nodes('l')} right={nodes('r')} bands={bands} chosen={chosen} onChoose={setChosen} />
          <p className="small muted flow-legend">
            {view === 'all' && (
              <>
                <i style={{ background: 'var(--green)' }} /> {t('flows.hub.legendLocal', { city: city(hub) })}{' '}
              </>
            )}
            <i style={{ background: 'var(--cyan)' }} /> {t('flows.hub.legendThrough')}{' '}
            {flow.ends.some((e) => e.partner > 0.5) && (
              <>
                <i style={{ background: 'var(--magenta)' }} /> {t('flows.hub.legendPartners')}
              </>
            )}
          </p>
          <Note>{t(countries ? 'flows.hub.tapCountry' : 'flows.hub.tap')}</Note>
          {links.length > 0 && (
            <>
              <h3 className="field__label">{chosen && links !== flow.links ? t('flows.hub.linksOf', { airport: label(chosen.slice(2), 'l') }) : t('flows.hub.links')}</h3>
              <ul className="flow-list">
                {cut.head.map((l) => (
                  <li key={`${l.from}${l.to}`} className="flow-list__row">
                    <div className="flow-list__text">
                      <a href={hrefFor('flows', { from: l.from, to: l.to })}>
                        {city(l.from)} → {city(l.to)}
                      </a>
                    </div>
                    <span className="mono flow-list__n">{formatNumber(language, l.pax, l.pax < 10 ? 1 : 0)}</span>
                  </li>
                ))}
              </ul>
              {cut.button}
            </>
          )}
          <Note>{t(flow.counted ? 'flows.hub.noteCounted' : 'flows.hub.notePlanned')}</Note>
        </>
      )}
    </Panel>
  );
}

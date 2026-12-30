// One route's travellers (2026-12-30): whom they choose, why, when they want to leave, and what would win more of them.
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { Airport } from '../../data/types';
import { marketFlow, routeBetween, type FlowChoice, type MarketFlow } from '../../engine/flows';
import { seatMarket } from '../../engine/seatMarket';
import type { Airline, GameState } from '../../engine/state';
import type { EngineWorld } from '../../engine/world';
import { formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { Panel } from '../components/Panel';
import { useGameWorld } from '../game/useEngineWorld';
import { airlineName } from '../game/airlineName';
import { hhmmText } from '../game/timetableText';
import { useMoney } from '../management/ProposalCard';
import { AirportSearch } from '../map/AirportSearch';
import { hrefFor, useRouteParam } from '../navigation';
import { BasisTag } from '../network/SeatMarketBar';
import { RichText } from '../help/Term';
import { FlowPicture } from './FlowPicture';

/** Rivals with a band of their own; the smaller ones are added up. */
const NAMED = 7;

export function MarketFlowView({ game, world, airline }: { game: GameState; world: EngineWorld; airline: Airline }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const screenWorld = useGameWorld();
  const last = game.finance[airline.id]?.history.at(-1);
  const routes = useMemo(
    () =>
      Object.values(game.routes)
        .filter((r) => r.airlineId === airline.id && !r.charter && !r.freight)
        .sort((x, y) => (last?.routes[y.id]?.pax ?? 0) - (last?.routes[x.id]?.pax ?? 0)),
    [game.routes, airline.id, last],
  );
  const find = (id: string | null | undefined) => (id ? world.airportById.get(id) : undefined);
  const first = routes[0];
  const a = find(useRouteParam('from')) ?? find(first?.originId) ?? find(airline.hubId);
  const toParam = find(useRouteParam('to'));
  const b = toParam ?? (first && a?.id === first.originId ? find(first.destinationId) : undefined);
  const go = (from: Airport | undefined, to: Airport | undefined) => {
    if (from) window.location.hash = hrefFor('flows', { from: from.id, ...(to && to.id !== from.id ? { to: to.id } : {}) });
  };
  const code = (x: Airport | undefined) => x?.iata ?? x?.id ?? '—';
  const own = a && b ? routeBetween(game, airline.id, a.id, b.id) : undefined;

  const [flow, setFlow] = useState<MarketFlow | null>(null);
  const hour = Math.floor(game.time / 1440);
  useEffect(() => {
    setFlow(null);
    if (!a || !b || a.id === b.id) return;
    // A moment's work: after the screen is there.
    const timer = setTimeout(() => setFlow(marketFlow(game, world, airline, a, b)), 20);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [world, a?.id, b?.id, airline.id, hour, game.routes, game.flights]);

  return (
    <>
      <Panel title={t('flows.market.title')} code={a && b ? `${code(a)}–${code(b)}` : 'FLOW'}>
        <p className="muted">
          <RichText text={t('flows.market.intro')} />
        </p>
        <div className="flow-pick">
          {routes.length > 0 && (
            <label className="field">
              <span className="field__label">{t('flows.market.yourRoutes')}</span>
              <select
                className="input"
                value={own?.id ?? ''}
                onChange={(e) => {
                  const r = game.routes[e.target.value];
                  if (r) go(find(r.originId), find(r.destinationId));
                }}
              >
                {!own && <option value="">{t('flows.market.other')}</option>}
                {routes.map((r) => (
                  <option key={r.id} value={r.id}>
                    {code(find(r.originId))}–{code(find(r.destinationId))} {find(r.destinationId)?.city}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="field">
            <span className="field__label">
              {t('flows.market.from')}: <b className="mono">{code(a)}</b>
            </span>
            {screenWorld && <AirportSearch world={screenWorld} onPick={(x) => go(x, b)} />}
          </div>
          <div className="field">
            <span className="field__label">
              {t('flows.market.to')}: <b className="mono">{code(b)}</b>
            </span>
            {screenWorld && <AirportSearch world={screenWorld} onPick={(x) => go(a, x)} />}
          </div>
        </div>
        {!b ? <p className="muted">{t('flows.market.choose')}</p> : !flow ? <p className="muted">{t('markets.working')}</p> : flow.total < 1 ? <p className="muted">{t('flows.market.nobody')}</p> : a && <Choices flow={flow} game={game} world={world} airline={airline} a={a} b={b} />}
      </Panel>
      {flow && flow.total >= 1 && a && b && (
        <div className="flow-two">
          {flow.route && flow.ideas.length > 0 && <Ideas flow={flow} game={game} airline={airline} />}
          <Hours flow={flow} language={language} />
        </div>
      )}
    </>
  );
}

/** An airline's colour that stands out on dark and light screens (many are nearly black). */
const readable = (c?: string) => (c ? `color-mix(in srgb, ${c} 68%, var(--text))` : 'var(--text-faint)');

function useNames(world: EngineWorld) {
  const { t } = useTranslation();
  const { language } = useSettings();
  return {
    name: (c: FlowChoice) => (c.kind === 'own' ? t('flows.you') : c.kind === 'noSeat' || c.kind === 'rivalsFull' || c.kind === 'nearby' || c.kind === 'connecting' ? t(`flows.kind.${c.kind}`) : airlineName(t, language, c.name)),
    color: (c: FlowChoice) =>
      c.kind === 'own' ? 'var(--cyan)' : c.kind === 'noSeat' ? 'var(--amber)' : c.kind === 'rivalsFull' ? 'color-mix(in srgb, var(--amber) 45%, var(--text-dim))' : c.kind === 'group' ? 'var(--magenta)' : c.kind === 'rival' ? readable(world.realAirlines?.byId.get(c.id)?.colors.primary) : c.kind === 'nearby' ? 'var(--text-faint)' : 'var(--text-dim)',
  };
}

function Choices({ flow, game, world, airline, a, b }: { flow: MarketFlow; game: GameState; world: EngineWorld; airline: Airline; a: Airport; b: Airport }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const { name, color } = useNames(world);
  const { fmt } = useMoney(game, airline);
  const n = (v: number) => formatNumber(language, v < 100 ? Math.round(v) : Math.round(v / 10) * 10);
  const pct = (v: number) => (v > 0 && v < 0.01 ? '< 1 %' : `${formatNumber(language, Math.round(v * 100))} %`);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const basis = useMemo(() => seatMarket(game, world, airline.id, a, b).basis, [world, a.id, b.id, airline.id]);
  const rivals = flow.choices.filter((c) => c.kind === 'rival');
  const small = rivals.length > NAMED ? rivals.slice(NAMED - 1) : [];
  const shown: FlowChoice[] = [...flow.choices.filter((c) => !small.includes(c))];
  if (small.length) {
    const at = shown.findIndex((c) => c.kind === 'rivalsFull' || c.kind === 'nearby' || c.kind === 'connecting');
    shown.splice(at < 0 ? shown.length : at, 0, { id: '_more', name: t('seatMarket.others', { count: small.length }), kind: 'rival', pax: small.reduce((s, c) => s + c.pax, 0), business: 0, why: [] });
  }
  const mine = flow.choices.find((c) => c.kind === 'own');
  const cities = { from: a.city, to: b.city };
  return (
    <>
      <p className="flow-headline">
        {t(mine ? 'flows.market.headline' : 'flows.market.headlineNone', { ...cities, total: n(flow.total), mine: n(mine?.pax ?? 0), share: pct((mine?.pax ?? 0) / flow.total) })} <BasisTag basis={basis} />
      </p>
      <FlowPicture
        label={t('flows.market.picture', cities)}
        left={[{ id: 'all', label: t('flows.everybody'), value: n(flow.total), color: 'var(--green)' }]}
        right={shown.map((c) => ({ id: c.id, label: c.kind === 'noSeat' || c.kind === 'rivalsFull' || c.kind === 'nearby' ? t(`flows.short.${c.kind}`) : name(c), short: name(c).replace(/ (Airlines|Air Lines|Airways)$/, ''), value: `${n(c.pax)} · ${pct(c.pax / flow.total)}`, color: color(c) }))}
        bands={shown.map((c) => ({ from: 'all', to: c.id, n: c.pax, color: color(c), title: `${name(c)}: ${n(c.pax)}` }))}
      />
      <ul className="flow-list">
        {flow.choices.map((c) => (
          <li key={c.id} className="flow-list__row">
            <i style={{ background: color(c) }} aria-hidden="true" />
            <div className="flow-list__text">
              <b className={c.kind === 'own' ? 'text--selected' : undefined}>{name(c)}</b>
              <span className="small muted">
                {[
                  c.weekly !== undefined && t('flows.flights', { count: Math.round(c.weekly), n: formatNumber(language, Math.max(1, Math.round(c.weekly))) }),
                  c.priceUsd !== undefined && t('flows.price', { price: fmt(c.priceUsd) }),
                  c.rating !== undefined && t('flows.rating', { rating: Math.round(c.rating) }),
                  c.kind !== 'noSeat' && c.kind !== 'rivalsFull' && c.pax >= 1 && t('flows.business', { share: pct(c.business) }),
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
              {(c.kind === 'noSeat' || c.kind === 'rivalsFull' || c.kind === 'nearby' || c.kind === 'connecting') && <span className="small muted">{t(`flows.kindHint.${c.kind}`, { pairs: c.name })}</span>}
              {c.kind === 'connecting' && flow.viaYou >= 0.5 && <span className="small">{t('flows.viaYou', { n: n(flow.viaYou) })}</span>}
              {c.kind === 'own' && flow.through >= 1 && <span className="small">{t('flows.through', { n: n(flow.through) })}</span>}
              {(c.full || c.why.some((w) => w !== 'otherAirport')) && (
                <span className="chip-row">
                  {c.full && <span className="chip">{t('flows.full')}</span>}
                  {c.why.filter((w) => w !== 'otherAirport').map((w) => (
                    <span key={w} className="chip chip--caution">
                      {t(`flows.why.${w}`)}
                    </span>
                  ))}
                </span>
              )}
            </div>
            <span className="mono flow-list__n">
              {n(c.pax)}
              <span className="small muted"> {pct(c.pax / flow.total)}</span>
            </span>
          </li>
        ))}
      </ul>
      <p className="small muted">{t('flows.market.note')}</p>
      <div className="toolbar-row">
        {flow.route ? (
          <a className="button" href={hrefFor('route', { id: flow.route.id })}>
            {t('detail.openPage', { name: `${a.iata ?? a.id}–${b.iata ?? b.id}` })}
          </a>
        ) : (
          (airline.hubId === a.id || airline.bases?.some((x) => x.airportId === a.id)) && (
            <a className="button" href={hrefFor('network', { open: b.id, from: a.id })}>
              {t('mapRoute.open', { from: a.iata ?? a.id, to: b.iata ?? b.id })}
            </a>
          )
        )}
      </div>
    </>
  );
}

function Ideas({ flow, game, airline }: { flow: MarketFlow; game: GameState; airline: Airline }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const { signed } = useMoney(game, airline);
  const n = (v: number) => `${v >= 0.5 ? '+' : ''}${formatNumber(language, Math.round(v))}`;
  const ideas = [...flow.ideas].sort((x, y) => y.usd - x.usd);
  const link: Record<(typeof ideas)[number]['kind'], string> = {
    cheaper: hrefFor('fares', { tab: 'route', route: flow.route!.id }),
    extraFlight: hrefFor('network', { edit: flow.route!.id }),
    moreSeats: hrefFor('network', { edit: flow.route!.id }),
    betterLiked: hrefFor('product'),
    known: hrefFor('ops', { tab: 'world' }),
  };
  return (
    <Panel title={t('flows.ideas.title')} code="WIN">
      <p className="small muted">{t('flows.ideas.intro')}</p>
      <ul className="flow-list">
        {ideas.map((i) => (
          <li key={i.kind} className="flow-list__row">
            <div className="flow-list__text">
              <a href={link[i.kind]}>{t(`flows.ideas.${i.kind}`, { at: hhmmText(i.dep ?? 0) })}</a>
              <span className="small muted">
                {Math.abs(i.pax - i.later) >= Math.max(5, Math.abs(i.pax) * 0.1) ? t('flows.ideas.answered', { first: n(i.pax), later: n(i.later) }) : t('flows.ideas.pax', { n: n(i.later) })}
              </span>
            </div>
            <span className={`mono flow-list__n ${i.usd >= 0 ? 'text--normal' : 'text--warning'}`}>{signed(i.usd)}</span>
          </li>
        ))}
      </ul>
      <p className="small muted">{t('flows.ideas.note')}</p>
    </Panel>
  );
}

function Hours({ flow, language }: { flow: MarketFlow; language: 'en' | 'de' }) {
  const { t } = useTranslation();
  const { wish, mine } = flow.hours;
  const max = Math.max(1, ...wish);
  const total = wish.reduce((s, x) => s + x, 0);
  return (
    <Panel title={t('flows.hours.title')} code="TIME">
      <p className="small muted">{t(flow.route ? 'flows.hours.intro' : 'flows.hours.introNone')}</p>
      <div className="flow-hours" role="img" aria-label={t('flows.hours.label')}>
        {wish.map((w, h) => (
          <span key={h} className="flow-hours__col" title={t('flows.hours.tip', { hour: `${String(h).padStart(2, '0')}:00`, all: formatNumber(language, Math.round((w / total) * 100)), mine: formatNumber(language, Math.round(w > 0 ? (mine[h]! / w) * 100 : 0)) })}>
            <span className="flow-hours__all" style={{ height: `${(w / max) * 100}%` }}>
              <span className="flow-hours__mine" style={{ height: `${w > 0 ? (mine[h]! / w) * 100 : 0}%` }} />
            </span>
          </span>
        ))}
      </div>
      <div className="flow-hours__axis mono small muted" aria-hidden="true">
        {['00', '06', '12', '18', '24'].map((x) => (
          <span key={x}>{x}</span>
        ))}
      </div>
      <p className="small muted flow-legend">
        <i style={{ background: 'var(--text-faint)' }} /> {t('flows.hours.all')} {flow.route && <><i style={{ background: 'var(--cyan)' }} /> {t('flows.hours.mine')}</>}
      </p>
    </Panel>
  );
}

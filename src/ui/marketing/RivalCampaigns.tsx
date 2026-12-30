// Rivals' own campaigns (2026-12-30): what runs on your routes, and whether to match a sale, route by route.
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { RivalAd } from '../../data/marketing';
import type { CommandError } from '../../engine/commands';
import { headsOf } from '../../engine/managers';
import { rivalAdRuns, rivalAdsOn, touchedRoutes, type MatchRoute } from '../../engine/rivalAds';
import type { Airline, GameState, Route } from '../../engine/state';
import { toDate, type SimTime } from '../../engine/time';
import type { EngineWorld } from '../../engine/world';
import { matchQuote, sendCommand } from '../../game/store';
import { formatGameDate, formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { Panel } from '../components/Panel';
import { useMoney } from '../management/ProposalCard';
import { hrefFor } from '../navigation';

interface Props {
  game: GameState;
  world: EngineWorld;
  airline: Airline;
}

const nameOf = (world: EngineWorld, id: string) => world.realAirlines?.byId.get(id)?.name ?? id;

export function RivalCampaigns({ game, world, airline }: Props) {
  const { t } = useTranslation();
  const now = rivalAdsOn(game, airline.id);
  const past = (game.rivalAds ?? []).filter((ad) => !rivalAdRuns(ad, game.time) && touchedRoutes(game, airline.id, ad).length > 0).reverse();
  const head = headsOf(game, airline).revenue;
  const list = (ads: RivalAd[]) => (
    <ul className="rival-ads">
      {ads.map((ad) => (
        <RivalCard key={ad.id} ad={ad} game={game} world={world} airline={airline} />
      ))}
    </ul>
  );
  return (
    <>
      <Panel title={t('marketing.rivals.title')} code="VS">
        <p className="muted">{t('marketing.rivals.intro')}</p>
        {head && airline.mgmt?.delegation.revenue !== 'advise' && <p className="small muted">{t('marketing.rivals.head', { name: head.name })}</p>}
        {now.length ? list(now) : <p>{t('marketing.rivals.none')}</p>}
      </Panel>
      {past.length > 0 && (
        <Panel title={t('marketing.rivals.past')} code="PAST">
          {list(past.slice(0, 12))}
        </Panel>
      )}
    </>
  );
}

function RivalCard({ ad, game, world, airline }: Props & { ad: RivalAd }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const [open, setOpen] = useState(false);
  const date = (x: SimTime) => formatGameDate(language, toDate(x), false);
  const code = (r: Route) => `${world.airportById.get(r.originId)?.iata ?? r.originId}–${world.airportById.get(r.destinationId)?.iata ?? r.destinationId}`;
  const routes = touchedRoutes(game, airline.id, ad);
  const mine = (ad.matched?.[airline.id] ?? []).flatMap((id) => game.routes[id] ?? []);
  const live = rivalAdRuns(ad, game.time);
  const few = (list: Route[]) => list.slice(0, 6).map(code).join(', ') + (list.length > 6 ? ` +${list.length - 6}` : '');
  return (
    <li className="rival-ad">
      <p>
        <a href={hrefFor('airlines', { id: ad.airlineId })}>
          <strong>{nameOf(world, ad.airlineId)}</strong>
        </a>{' '}
        · {t(`marketing.rivals.kind.${ad.kind}`)}
        {ad.off ? `, ${t('marketing.rivals.off', { off: Math.round(ad.off * 100) })}` : ''} · {t('marketing.rivals.until', { date: date(ad.until) })}
      </p>
      <p className="small muted">
        {t('marketing.rivals.on', { count: routes.length })}: <span className="mono">{few(routes)}</span>
      </p>
      {mine.length > 0 && <p className="small">{t('marketing.rivals.matched', { routes: few(mine) })}</p>}
      {live && ad.off && !open && (
        <button type="button" className="button button--small" onClick={() => setOpen(true)}>
          {t(mine.length ? 'marketing.rivals.change' : 'marketing.rivals.work')}
        </button>
      )}
      {live && ad.off && open && <MatchForm ad={ad} game={game} airline={airline} code={code} until={date(ad.until)} onDone={() => setOpen(false)} />}
    </li>
  );
}

function MatchForm({ ad, game, airline, code, until, onDone }: { ad: RivalAd; game: GameState; airline: Airline; code: (r: Route) => string; until: string; onDone: () => void }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const { signed } = useMoney(game, airline);
  const [rows, setRows] = useState<MatchRoute[] | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [error, setError] = useState<CommandError | null>(null);
  const already = ad.matched?.[airline.id];
  useEffect(() => {
    let live = true;
    void matchQuote(airline.id, ad.id).then((x) => {
      if (!live) return;
      setRows(x ?? []);
      setPicked(already ?? (x ?? []).filter((r) => r.matchUsd > r.leaveUsd).map((r) => r.routeId));
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [airline.id, ad.id]);
  if (!rows) return <p className="muted">{t('marketing.working')}</p>;
  const week = game.finance[airline.id]?.history.at(-1);
  // Nobody can forecast this to the dollar.
  const money = (usd: number) => signed(Math.round(usd / 100) * 100);
  const send = (routeIds: string[]) =>
    void sendCommand({ type: 'MatchRival', airlineId: airline.id, payload: { id: ad.id, routeIds } }).then((r) => {
      setError(r.ok ? null : r.error);
      if (r.ok) onDone();
    });
  const total = rows.reduce((n, r) => n + (picked.includes(r.routeId) ? r.matchUsd : r.leaveUsd), 0);
  return (
    <div className="match">
      <table className="table match__table">
        <thead>
          <tr>
            <th>{t('marketing.rivals.route')}</th>
            <th className="num">{t('marketing.rivals.full')}</th>
            <th className="num">{t('marketing.rivals.leave')}</th>
            <th className="num">{t('marketing.rivals.match')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => {
            const st = week?.routes[r.routeId];
            const on = picked.includes(r.routeId);
            const better = r.matchUsd > r.leaveUsd;
            return (
              <tr key={r.routeId}>
                <td>
                  <label className="match__pick">
                    <input type="checkbox" checked={on} onChange={() => setPicked(on ? picked.filter((x) => x !== r.routeId) : [...picked, r.routeId])} />
                    <span className="mono">{game.routes[r.routeId] ? code(game.routes[r.routeId]!) : r.routeId}</span>
                  </label>
                </td>
                <td className="num mono">{st && st.seats > 0 ? `${formatNumber(language, (st.pax / st.seats) * 100)} %` : '–'}</td>
                <td className={`num mono${better ? ' muted' : ''}`}>{money(r.leaveUsd)}</td>
                <td className={`num mono${better ? '' : ' muted'}`}>{money(r.matchUsd)}</td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr>
            <th colSpan={2}>{t('marketing.rivals.total', { date: until })}</th>
            <th colSpan={2} className="num mono">
              {money(total)}
            </th>
          </tr>
        </tfoot>
      </table>
      <p className="small muted">{t('marketing.rivals.note')}</p>
      {error && <p className="notice notice--error">{t(`errors.${error}`)}</p>}
      <p className="toolbar-row">
        <button type="button" className="button button--primary" disabled={picked.length === 0} onClick={() => send(picked)}>
          {t('marketing.rivals.do', { count: picked.length })}
        </button>
        {already?.length ? (
          <button type="button" className="button" onClick={() => send([])}>
            {t('marketing.rivals.stop')}
          </button>
        ) : null}
        <button type="button" className="button" onClick={onDone}>
          {t('common.cancel')}
        </button>
      </p>
    </div>
  );
}

/** On a route's page: who has a campaign there now. */
export function RivalSales({ game, world, route }: { game: GameState; world: EngineWorld; route: Route }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const ads = (game.rivalAds ?? []).filter((ad) => ad.shares[route.id] && ad.kind !== 'brand' && rivalAdRuns(ad, game.time));
  if (!ads.length) return null;
  return (
    <>
      {ads.map((ad) => (
        <p key={ad.id} className="small">
          <a href={hrefFor('marketing', { tab: 'rivals' })}>
            {t(ad.off ? 'marketing.rivals.onRoute' : 'marketing.rivals.onRouteAds', { rival: nameOf(world, ad.airlineId), off: Math.round((ad.off ?? 0) * 100), date: formatGameDate(language, toDate(ad.until), false) })}
          </a>{' '}
          {ad.matched?.[route.airlineId]?.includes(route.id) && t('marketing.rivals.onRouteMatched')}
        </p>
      ))}
    </>
  );
}

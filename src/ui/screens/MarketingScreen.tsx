// Marketing (2026-12-30): what is running, what it brought, and a new campaign step by step with its forecast.
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AUDIENCES, CAMPAIGN, CAMPAIGN_KINDS, mediaOf, SIZES, SPONSOR_YEARS, THEMES, type Audience, type Campaign, type CampaignKind, type CampaignSize, type CampaignSpec, type SponsorTheme } from '../../data/marketing';
import { stationsOf } from '../../engine/bases';
import type { CommandError } from '../../engine/commands';
import { campaignProblem, campaignRoutes, earliestStart, running, stopCost, type CampaignQuote } from '../../engine/marketing';
import { answering, seenAnswers } from '../../engine/rivalAnswers';
import type { Airline, GameState } from '../../engine/state';
import { MINUTES_PER_DAY, toDate, type SimTime } from '../../engine/time';
import type { EngineWorld } from '../../engine/world';
import { campaignQuote, sendCommand } from '../../game/store';
import { formatGameDate, formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { Panel } from '../components/Panel';
import { Segmented } from '../components/Segmented';
import { Tabs, useTab } from '../components/Tabs';
import { useEngineWorld } from '../game/useEngineWorld';
import { usePlayer } from '../game/usePlayer';
import { RichText } from '../help/Term';
import { useMoney } from '../management/ProposalCard';
import { Poster, useSlogan } from '../marketing/Poster';
import { RivalCampaigns } from '../marketing/RivalCampaigns';
import { hrefFor, useRouteParam } from '../navigation';

const TABS = ['now', 'new', 'rivals'] as const;
const WEEK = 7 * MINUTES_PER_DAY;

export function MarketingScreen() {
  const { t } = useTranslation();
  const { game, airline } = usePlayer();
  const world = useEngineWorld();
  const tab = useTab(TABS);
  if (!game || !airline)
    return (
      <div className="screen">
        <Panel title={t('marketing.title')}>
          <p className="muted">{t('fleet.noGame')}</p>
          <a href={hrefFor('new')} className="button button--primary">
            {t('ops.newGame')}
          </a>
        </Panel>
      </div>
    );
  if (!world) return null;
  return (
    <div className="screen">
      <Tabs route="marketing" value={tab} options={TABS.map((x) => ({ value: x, label: t(`marketing.tab.${x}`) }))} />
      {tab === 'new' ? <Builder key={airline.id} game={game} world={world} airline={airline} /> : tab === 'rivals' ? <RivalCampaigns key={airline.id} game={game} world={world} airline={airline} /> : <Overview game={game} world={world} airline={airline} />}
    </div>
  );
}

function Overview({ game, world, airline }: { game: GameState; world: EngineWorld; airline: Airline }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const { fmt } = useMoney(game, airline);
  const all = [...(airline.adverts ?? [])].reverse();
  const open = all.filter((c) => !c.done && !c.stopped && game.time < c.endAt);
  const past = all.filter((c) => !open.includes(c));
  const rep = game.reputation[airline.id];
  const week = game.finance[airline.id]?.history.at(-1);
  const revenue = week?.lines.revenue ?? 0;
  const spent = week?.lines.marketing ?? 0;
  return (
    <>
      <Panel title={t('marketing.title')} code="ADS">
        <p className="muted">
          <RichText text={t('marketing.intro')} />
        </p>
        <dl className="facts facts--compact">
          <dt>{t('reputation.awareness')}</dt>
          <dd className="mono">{formatNumber(language, (rep?.awareness ?? 0) * 100)} %</dd>
          <dt>{t('marketing.lastWeek')}</dt>
          <dd className="mono">
            {fmt((spent * (game.fx.USD ?? 1)) / (game.fx[airline.currency] ?? 1))}
            {revenue > 0 && spent > 0 && <span className="muted"> · {t('marketing.ofRevenue', { share: formatNumber(language, (spent / revenue) * 100, 1) })}</span>}
          </dd>
        </dl>
        {open.length === 0 ? <p>{t('marketing.none')}</p> : <div className="campaigns">{open.map((c) => <Card key={c.id} c={c} game={game} world={world} airline={airline} />)}</div>}
        <a className="button button--primary" href={hrefFor('marketing', { tab: 'new' })}>
          {t('marketing.newOne')}
        </a>
      </Panel>
      {past.length > 0 && (
        <Panel title={t('marketing.past')} code="PAST">
          <div className="campaigns">
            {past.map((c) => (
              <Card key={c.id} c={c} game={game} world={world} airline={airline} />
            ))}
          </div>
          <p className="small muted">{t('marketing.resultNote')}</p>
        </Panel>
      )}
    </>
  );
}

function Card({ c, game, world, airline }: { c: Campaign; game: GameState; world: EngineWorld; airline: Airline }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const { fmt, signed } = useMoney(game, airline);
  const slogan = useSlogan(world);
  const [ask, setAsk] = useState(false);
  const live = running(c, game.time);
  const planned = game.time < c.startAt && !c.stopped;
  const date = (x: SimTime) => formatGameDate(language, toDate(x), false);
  const code = (id: string) => world.airportById.get(id)?.iata ?? id;
  const where = c.routeIds ? c.routeIds.flatMap((id) => (game.routes[id] ? [`${code(game.routes[id]!.originId)}–${code(game.routes[id]!.destinationId)}`] : [])).slice(0, 4).join(', ') + (c.routeIds.length > 4 ? ` +${c.routeIds.length - 4}` : '') : code(c.stationId);
  const share = Math.min(1, Math.max(0, (game.time - c.startAt) / (c.endAt - c.startAt)));
  const result = c.usd - c.paidUsd;
  return (
    <article className="campaign">
      <Poster game={game} world={world} airline={airline} campaign={c} small />
      <div className="campaign__text">
        <h3>
          {t(`marketing.kind.${c.kind}.name`)} <span className={`chip${live ? ' chip--normal' : ''}`}>{t(`marketing.state.${planned ? 'planned' : live ? 'running' : c.stopped ? 'stopped' : c.done ? 'done' : 'echo'}`)}</span>
        </h3>
        <p className="small muted">
          {t('marketing.quote', { text: slogan(c, game, airline) })} · {where} · {date(c.startAt)} – {date(c.endAt)}
        </p>
        {live && (
          <div className="plane-panel__bar" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share * 100)} aria-label={t('marketing.progress')}>
            <span style={{ width: `${share * 100}%` }} />
          </div>
        )}
        <p className="small">
          {t('marketing.paid', { paid: fmt(c.paidUsd), all: fmt(c.costUsd) })}
          {!planned && <> · {t('marketing.remember', { share: formatNumber(language, c.heard * 100) })}</>}
          {(c.pax !== 0 || c.usd !== 0) && (
            <>
              {' '}
              · {t('marketing.brought', { pax: `${c.pax > 0 ? '+' : ''}${formatNumber(language, Math.round(c.pax))}`, usd: signed(c.usd) })}
            </>
          )}
        </p>
        {(['match', 'ads'] as const).map((how) => {
          const list = seenAnswers(c, game.time).filter((a) => a.how === how);
          if (!list.length) return null;
          const now = how === 'match' && answering(c, game.time).some((a) => a.how === how);
          return (
            <p key={how} className="small">
              {t(`marketing.answered.${how === 'ads' ? 'ads' : now ? 'match' : 'matchPast'}`, {
                rivals: list.map((a) => world.realAirlines?.byId.get(a.airlineId)?.name ?? a.airlineId).join(', '),
                off: Math.round(Math.max(0, ...list.map((a) => a.off ?? 0)) * 100),
                date: date(Math.max(...list.map((a) => a.until))),
              })}
            </p>
          );
        })}
        {(c.done || c.stopped) && c.paidUsd > 0 && <p className={`small ${result >= 0 ? 'text--normal' : 'text--warning'}`}>{t('marketing.net', { usd: signed(result) })}</p>}
        {(live || planned) &&
          (ask ? (
            <p className="toolbar-row">
              <span className="small">{t('marketing.stopAsk', { cost: fmt(stopCost(game, c)) })}</span>
              <button type="button" className="button button--danger" onClick={() => void sendCommand({ type: 'StopCampaign', airlineId: airline.id, payload: { id: c.id } })}>
                {t('marketing.stop')}
              </button>
              <button type="button" className="button" onClick={() => setAsk(false)}>
                {t('common.cancel')}
              </button>
            </p>
          ) : (
            <button type="button" className="button" onClick={() => setAsk(true)}>
              {t('marketing.stop')}
            </button>
          ))}
      </div>
    </article>
  );
}

function Builder({ game, world, airline }: { game: GameState; world: EngineWorld; airline: Airline }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const { fmt, signed } = useMoney(game, airline);
  const wantedRoute = useRouteParam('route');
  const wantedKind = useRouteParam('kind') as CampaignKind | null;
  const given = wantedRoute ? game.routes[wantedRoute] : undefined;
  const [kind, setKind] = useState<CampaignKind>(wantedKind && CAMPAIGN_KINDS.includes(wantedKind) ? wantedKind : given ? 'launch' : 'brand');
  const stations = stationsOf(airline);
  const [station, setStation] = useState(given?.originId ?? airline.hubId);
  const [routes, setRoutes] = useState<string[]>(given ? [given.id] : []);
  const [size, setSize] = useState<CampaignSize>('normal');
  const [audience, setAudience] = useState<Audience>('all');
  const [weeks, setWeeks] = useState(4);
  const [years, setYears] = useState<1 | 2 | 3>(1);
  const [off, setOff] = useState(0.2);
  const [theme, setTheme] = useState<SponsorTheme>('football');
  const [slogan, setSlogan] = useState('');
  const first = earliestStart(game.time);
  const [later, setLater] = useState(0);
  const [error, setError] = useState<CommandError | null>(null);
  const [quote, setQuote] = useState<{ key: string; q: CampaignQuote } | null>(null);

  const single = kind === 'launch' || kind === 'sale' || kind === 'place';
  const week = game.finance[airline.id]?.history.at(-1);
  // Launches: the newest first; sales and destinations: the emptiest first, where a campaign can do most.
  const list = useMemo(() => {
    const load = (id: string) => (week?.routes[id]?.seats ? week.routes[id]!.pax / week.routes[id]!.seats : 2);
    return campaignRoutes(game, airline, station).sort((a, b) => (kind === 'launch' ? b.openedAt - a.openedAt : load(a.id) - load(b.id)));
  }, [game, airline, station, kind, week]);
  const code = (id: string) => world.airportById.get(id)?.iata ?? id;
  const city = (id: string) => world.airportById.get(id)?.city ?? id;
  const chosen = routes.filter((id) => list.some((r) => r.id === id));
  const spec: CampaignSpec = {
    kind,
    size,
    audience: kind === 'place' || kind === 'sale' ? 'all' : audience,
    stationId: station,
    ...(single ? { routeIds: kind === 'place' ? chosen.slice(0, 1) : chosen } : {}),
    ...(kind === 'sale' ? { off } : {}),
    weeks: kind === 'sponsor' ? years * 52 : kind === 'sale' ? Math.min(CAMPAIGN.saleWeeks[1], weeks) : Math.max(CAMPAIGN.weeks[0], weeks),
    startAt: first + later * WEEK,
    ...(kind === 'sponsor' ? { theme } : {}),
    ...(slogan.trim() ? { slogan } : {}),
  };
  const problem = campaignProblem(game, world, airline, spec);
  // The forecast tries the campaign on the routes: a moment after the last change.
  const key = JSON.stringify({ ...spec, slogan: '' });
  useEffect(() => {
    if (problem) return;
    let live = true;
    const id = setTimeout(() => void campaignQuote(airline.id, spec).then((x) => live && x && setQuote({ key, q: x })), 150);
    return () => {
      live = false;
      clearTimeout(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, problem]);
  const q = !problem && quote?.key === key ? quote.q : null;
  const n = (v: number) => formatNumber(language, Math.round(v));
  // Nobody can forecast a campaign to the dollar.
  const round = (usd: number) => Math.round(usd / 1000) * 1000;
  const net = q ? q.usd - q.costUsd : 0;
  const pick = (id: string) => setRoutes(kind === 'place' ? [id] : chosen.includes(id) ? chosen.filter((x) => x !== id) : [...chosen, id]);
  const date = (x: SimTime) => formatGameDate(language, toDate(x), false);

  return (
    <div className="builder">
      <Panel title={t('marketing.newOne')} code="NEW">
        <span className="field__label">{t('marketing.goal')}</span>
        <div className="choices choices--campaign" role="radiogroup" aria-label={t('marketing.goal')}>
          {CAMPAIGN_KINDS.map((k) => (
            <button key={k} type="button" role="radio" aria-checked={k === kind} className="choice" onClick={() => (setKind(k), setError(null))}>
              <span className="choice__title">{t(`marketing.kind.${k}.name`)}</span>
              <span className="small muted">{t(`marketing.kind.${k}.what`)}</span>
            </button>
          ))}
        </div>

        {stations.length > 1 && (
          <label className="field field--inline">
            <span className="field__label">{t('marketing.around')}</span>
            <select className="input" value={station} onChange={(e) => (setStation(e.target.value), setRoutes([]))}>
              {stations.map((s) => (
                <option key={s} value={s}>
                  {code(s)} {city(s)}
                </option>
              ))}
            </select>
          </label>
        )}

        {single && (
          <>
            <span className="field__label">{t(kind === 'place' ? 'marketing.whichPlace' : 'marketing.whichRoutes')}</span>
            {kind === 'sale' && list.length > 1 && (
              <button type="button" className="button" onClick={() => setRoutes(chosen.length === list.length ? [] : list.map((r) => r.id))}>
                {t(chosen.length === list.length ? 'marketing.noRoutes' : 'marketing.allRoutes')}
              </button>
            )}
            <div className="campaign-routes">
              {list.length === 0 && <p className="muted">{t('marketing.noRoute')}</p>}
              {list.map((r) => {
                const st = week?.routes[r.id];
                const fresh = game.time - r.openedAt < 8 * WEEK;
                return (
                  <label key={r.id} className="campaign-routes__one">
                    <input type={kind === 'place' ? 'radio' : 'checkbox'} name="campaign-route" checked={(spec.routeIds ?? []).includes(r.id)} onChange={() => pick(r.id)} />
                    <span>
                      <span className="mono">{code(r.destinationId)}</span> {city(r.destinationId)}
                    </span>
                    <span className="small muted">{fresh ? t('marketing.fresh') : st && st.seats > 0 ? t('marketing.load', { share: n((st.pax / st.seats) * 100) }) : ''}</span>
                  </label>
                );
              })}
            </div>
          </>
        )}

        {kind === 'sale' && (
          <Field label={t('marketing.offLabel')}>
            <Segmented label={t('marketing.offLabel')} value={String(off)} options={CAMPAIGN.off.map((x) => ({ value: String(x), label: `−${Math.round(x * 100)} %` }))} onChange={(v) => setOff(Number(v))} />
          </Field>
        )}
        {kind === 'sponsor' && (
          <Field label={t('marketing.themeLabel')}>
            <Segmented label={t('marketing.themeLabel')} value={theme} options={THEMES.map((x) => ({ value: x, label: t(`marketing.theme.${x}`) }))} onChange={setTheme} />
          </Field>
        )}
        {(kind === 'brand' || kind === 'launch') && (
          <Field label={t('marketing.whom')}>
            <Segmented label={t('marketing.whom')} value={audience} options={AUDIENCES.map((x) => ({ value: x, label: t(`marketing.audience.${x}`) }))} onChange={setAudience} />
          </Field>
        )}
        <Field label={t('marketing.sizeLabel')}>
          <Segmented label={t('marketing.sizeLabel')} value={size} options={SIZES.map((x) => ({ value: x, label: t(`marketing.size.${x}`) }))} onChange={setSize} />
          {kind !== 'sponsor' && <span className="small muted">{t('marketing.media', { list: mediaOf(toDate(game.time).getUTCFullYear(), size).map((m) => t(`marketing.medium.${m}`)).join(', ') })}</span>}
        </Field>
        {kind === 'sponsor' ? (
          <Field label={t('marketing.length')}>
            <Segmented label={t('marketing.length')} value={String(years)} options={SPONSOR_YEARS.map((y) => ({ value: String(y), label: t('marketing.years', { count: y }) }))} onChange={(v) => setYears(Number(v) as 1 | 2 | 3)} />
          </Field>
        ) : (
          <Field label={`${t('marketing.length')} ${t('marketing.weeks', { count: spec.weeks })}`}>
            <input type="range" min={kind === 'sale' ? CAMPAIGN.saleWeeks[0] : CAMPAIGN.weeks[0]} max={kind === 'sale' ? CAMPAIGN.saleWeeks[1] : CAMPAIGN.weeks[1]} value={spec.weeks} aria-label={t('marketing.length')} onChange={(e) => setWeeks(Number(e.target.value))} />
          </Field>
        )}
        <Field label={t('marketing.start')}>
          <select className="input" aria-label={t('marketing.start')} value={later} onChange={(e) => setLater(Number(e.target.value))}>
            {[0, 1, 2, 4, 6, 8, 12, 16, 20, 26, 34, 42].map((w) => (
              <option key={w} value={w}>
                {date(first + w * WEEK)}
              </option>
            ))}
          </select>
        </Field>
        <label className="field">
          <span className="field__label">{t('marketing.sloganLabel')}</span>
          <input className="input" value={slogan} maxLength={60} placeholder={t('marketing.sloganHint')} onChange={(e) => setSlogan(e.target.value)} />
        </label>
      </Panel>

      <div className="builder__side">
        <Panel title={t('marketing.preview')} code="PLAN">
          <Poster game={game} world={world} airline={airline} campaign={spec} />
          {problem ? (
            <p className="muted">{t(`errors.${problem}`)}</p>
          ) : !q ? (
            <p className="muted">{t('marketing.working')}</p>
          ) : (
            <>
              <dl className="facts facts--compact">
                <dt>{t('marketing.cost')}</dt>
                <dd className="mono">{fmt(q.costUsd)}</dd>
                {q.boardUsd > 0 && (
                  <>
                    <dt>{t('marketing.boardPays')}</dt>
                    <dd className="mono text--normal">{fmt(q.boardUsd)}</dd>
                  </>
                )}
                <dt>{t('marketing.reached')}</dt>
                <dd className="mono">{n(Math.round(q.people / 1000) * 1000)}</dd>
                <dt>{t('marketing.morePax')}</dt>
                <dd className="mono">
                  {q.pax > 0 ? '+' : ''}
                  {n(Math.round(q.pax / 10) * 10)}
                </dd>
                {q.learn > 0.0005 && (
                  <>
                    <dt>{t('marketing.known')}</dt>
                    <dd className="mono">
                      {formatNumber(language, q.known * 100, 1)} → {formatNumber(language, (q.known + q.learn) * 100, 1)} %
                    </dd>
                  </>
                )}
                <dt>{t('marketing.moreMoney')}</dt>
                <dd className="mono">{signed(round(q.usd))}</dd>
                <dt>{t('marketing.after')}</dt>
                <dd className={`mono ${net >= 0 ? 'text--normal' : 'text--warning'}`}>{signed(round(net))}</dd>
                {q.quietUsd !== undefined && round(q.quietUsd) !== round(q.usd) && (
                  <>
                    <dt>{t('marketing.quiet')}</dt>
                    <dd className="mono">{signed(round(q.quietUsd - q.costUsd))}</dd>
                  </>
                )}
              </dl>
              <p className="small">{t(q.tired ? 'marketing.verdict.tired' : net >= q.costUsd * 0.15 ? 'marketing.verdict.good' : net >= -q.costUsd * 0.25 ? 'marketing.verdict.even' : kind === 'brand' || kind === 'sponsor' ? 'marketing.verdict.long' : 'marketing.verdict.bad')}</p>
              {kind !== 'sponsor' && (
                <>
                  <h3 className="field__label answers__title">{t('marketing.answers.title')}</h3>
                  {q.answers.length === 0 ? (
                    <p className="small">{t('marketing.answers.none')}</p>
                  ) : (
                    <ul className="answers small">
                      {q.answers.slice(0, 5).map((a) => (
                        <li key={a.airlineId}>
                          <strong>{a.name}</strong> {t(`marketing.answers.${a.how}`, { off: Math.round((a.off ?? 0) * 100) })} <span className="muted">· {t(`marketing.answers.chance.${a.chance >= 0.7 ? 'sure' : a.chance >= 0.45 ? 'likely' : a.chance >= 0.2 ? 'maybe' : 'rare'}`)}</span>
                        </li>
                      ))}
                      {q.answers.length > 5 && <li className="muted">{t('marketing.answers.more', { count: q.answers.length - 5 })}</li>}
                    </ul>
                  )}
                  {q.answers.length > 0 && <p className="small muted">{t('marketing.answers.counted')}</p>}
                </>
              )}
              <p className="small muted">{t('marketing.forecastNote')}</p>
            </>
          )}
          {error && <p className="notice notice--error">{t(`errors.${error}`)}</p>}
          <button
            type="button"
            className="button button--primary"
            disabled={!!problem}
            onClick={() =>
              void sendCommand({ type: 'BookCampaign', airlineId: airline.id, payload: spec }).then((r) => {
                setError(r.ok ? null : r.error);
                if (r.ok) window.location.hash = hrefFor('marketing');
              })
            }
          >
            {t('marketing.book', { date: date(spec.startAt) })}
          </button>
        </Panel>
      </div>
    </div>
  );
}

const Field = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div className="field">
    <span className="field__label">{label}</span>
    {children}
  </div>
);

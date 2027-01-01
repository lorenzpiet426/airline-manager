import { useTranslation } from 'react-i18next';
import type { Airline, GameState } from '../../engine/state';
import { ACHIEVEMENTS } from '../../engine/achievements';
import { yearOf } from '../../engine/time';
import { membershipOf } from '../../engine/alliances';
import { formatMoney, formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { Icon, type IconName } from '../components/Icon';
import { Panel } from '../components/Panel';
import { RichText } from '../help/Term';
import { ActionPanel } from '../game/OpsOverview';
import { fleetSummary, lastWeek, moneySummary, networkSummary } from '../game/opsSummary';
import { useEngineWorld } from '../game/useEngineWorld';
import { usePlayer, useParentAirline } from '../game/usePlayer';
import { areaById, areaOf, hrefFor, useRouteParam, type AreaId, type Route } from '../navigation';

/** A place to look inside an area: a screen, or one tab of it. */
interface Card {
  key: string;
  route: Route;
  query?: Record<string, string>;
  icon: IconName;
}

/**
 * The places of each area, most important first. Each card says what you find there and when to check it
 * (texts under `areas.<area>.cards.<key>`).
 */
const CARDS: Record<Exclude<AreaId, 'ops'>, Card[]> = {
  network: [
    { key: 'routes', route: 'network', icon: 'network' },
    { key: 'markets', route: 'markets', icon: 'stakes' },
    { key: 'flows', route: 'flows', icon: 'people' },
    { key: 'fares', route: 'fares', icon: 'finance' },
    { key: 'timetable', route: 'timetable', icon: 'history' },
    { key: 'connections', route: 'hub', query: { tab: 'connections' }, icon: 'network' },
    { key: 'slots', route: 'rules', query: { tab: 'slots' }, icon: 'board' },
    { key: 'hub', route: 'hub', query: { tab: 'gates' }, icon: 'ops' },
    { key: 'bases', route: 'hub', query: { tab: 'bases' }, icon: 'map' },
    { key: 'rights', route: 'rules', query: { tab: 'rights' }, icon: 'sources' },
  ],
  fleet: [
    { key: 'aircraft', route: 'fleet', icon: 'fleet' },
    { key: 'crews', route: 'crews', icon: 'people' },
    { key: 'managers', route: 'management', icon: 'people' },
    { key: 'getAircraft', route: 'acquire', icon: 'fleet' },
    { key: 'maintenance', route: 'maintenance', icon: 'settings' },
    { key: 'livery', route: 'livery', icon: 'star' },
  ],
  commercial: [
    { key: 'business', route: 'business', icon: 'briefcase' },
    { key: 'product', route: 'product', icon: 'seat' },
    { key: 'marketing', route: 'marketing', icon: 'megaphone' },
    { key: 'loyalty', route: 'loyalty', icon: 'star' },
    { key: 'alliances', route: 'alliances', icon: 'alliance' },
    { key: 'holidays', route: 'holidays', icon: 'holiday' },
    { key: 'charter', route: 'charter', icon: 'charter' },
    { key: 'cargo', route: 'cargo', icon: 'cargo' },
  ],
  company: [
    { key: 'plan', route: 'plan', icon: 'trophy' },
    { key: 'finance', route: 'finance', icon: 'finance' },
    { key: 'report', route: 'report', icon: 'history' },
    { key: 'board', route: 'board', icon: 'board' },
    { key: 'career', route: 'career', icon: 'group' },
    { key: 'shares', route: 'shares', icon: 'shares' },
    { key: 'group', route: 'group', icon: 'group' },
    { key: 'investments', route: 'investments', icon: 'stakes' },
  ],
  world: [
    { key: 'rankings', route: 'rankings', icon: 'trophy' },
    { key: 'airlines', route: 'airlines', icon: 'airlines' },
    { key: 'aircraft', route: 'aircraft', icon: 'types' },
    { key: 'achievements', route: 'achievements', icon: 'medal' },
    { key: 'history', route: 'history', icon: 'history' },
  ],
};

type Tone = '' | 'text--normal' | 'text--warning' | 'text--caution';
type Fact = [label: string, value: string, tone?: Tone];

/** An area's overview: what it is for, what needs you there now, its key numbers, and where to look. */
export function AreaScreen() {
  const { t } = useTranslation();
  const area = areaById(useRouteParam('id')) ?? areaById('network')!;
  const id = area.id as Exclude<AreaId, 'ops'>;
  const { game, airline } = usePlayer();
  const parent = useParentAirline().airline;
  const world = useEngineWorld();
  const { language } = useSettings();
  const facts = game && airline ? factsOf(id, game, airline, parent ?? airline, world, t, language) : [];

  return (
    <div className="screen">
      <div>
        <h1 className="screen__title">{t(area.labelKey)}</h1>
        <p className="area__intro">{t(`areas.${id}.intro`)}</p>
      </div>
      {game && airline && (
        <ActionPanel
          game={game}
          world={world}
          airline={id === 'company' && parent ? parent : airline}
          only={(it) => areaOf(it.route)?.id === id}
          emptyText={t('areas.nothingUrgent')}
        />
      )}
      {facts.length > 0 && (
        <Panel title={t('areas.numbers')} className="panel--wide">
          <dl className="area__facts">
            {facts.map(([label, value, tone]) => (
              <div key={label} className="area__fact">
                <dt>{label}</dt>
                <dd className={`mono ${tone ?? ''}`}>{value}</dd>
              </div>
            ))}
          </dl>
        </Panel>
      )}
      <section>
        <h2 className="area__heading">{t('areas.whereToLook')}</h2>
        <ul className="area__cards">
          {CARDS[id].map((c) => (
            <li key={c.key}>
              <a className="area__card" href={hrefFor(c.route, c.query)}>
                <span className="area__card-head">
                  <Icon name={c.icon} />
                  <span className="area__card-title">{t(`areas.${id}.cards.${c.key}.title`)}</span>
                  <span className="area__card-go">
                    <Icon name="chevron" size={16} />
                  </span>
                </span>
                <span className="area__card-what">
                  <RichText text={t(`areas.${id}.cards.${c.key}.what`)} />
                </span>
                <span className="area__card-check">
                  <span className="area__card-when">{t('areas.check')}</span> <RichText text={t(`areas.${id}.cards.${c.key}.check`)} />
                </span>
              </a>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}

/** The few numbers that tell you at a glance how the area is doing. */
function factsOf(
  id: Exclude<AreaId, 'ops'>,
  game: GameState,
  airline: Airline,
  parent: Airline,
  world: ReturnType<typeof useEngineWorld>,
  t: (key: string, opts?: Record<string, unknown>) => string,
  language: ReturnType<typeof useSettings>['language'],
): Fact[] {
  const money = (v: number | null | undefined, who: Airline = airline): string =>
    v === null || v === undefined ? '—' : formatMoney(language, { amount: Math.round(v), currency: who.currency });
  const pct = (v: number | null | undefined) => (v === null || v === undefined ? '—' : `${formatNumber(language, v * 100, 0)} %`);
  const num = (v: number) => formatNumber(language, v);
  const sign = (v: number | null | undefined): Tone => (v === null || v === undefined ? '' : v >= 0 ? 'text--normal' : 'text--warning');
  const week = lastWeek(game, airline);
  switch (id) {
    case 'network': {
      const n = networkSummary(game, world, airline);
      const m = moneySummary(game, airline);
      return [
        [t('areas.f.routes'), num(n.routes)],
        [t('areas.f.load'), pct(m.load)],
        [t('areas.f.best'), n.best ? `${n.best.name} ${money(n.best.value)}` : '—', sign(n.best?.value)],
        [t('areas.f.worst'), n.worst ? `${n.worst.name} ${money(n.worst.value)}` : '—', sign(n.worst?.value)],
        [t('areas.f.fullest'), n.fullest ? `${n.fullest.name} ${pct(n.fullest.value)}` : '—'],
        [t('areas.f.emptiest'), n.emptiest ? `${n.emptiest.name} ${pct(n.emptiest.value)}` : '—', n.emptiest && n.emptiest.value < 0.6 ? 'text--caution' : ''],
      ];
    }
    case 'fleet': {
      const f = fleetSummary(game, airline);
      const waiting = (airline.mgmt?.proposals ?? []).filter((p) => !p.advice && !p.held).length;
      return [
        [t('areas.f.flying'), num(f.active)],
        [t('areas.f.idle'), num(f.idle), f.idle > 0 ? 'text--caution' : ''],
        [t('areas.f.arriving'), num(f.arriving)],
        [t('areas.f.ordered'), num(f.ordered)],
        [t('areas.f.pilots'), num(f.pilots)],
        [t('areas.f.cabin'), num(f.cabin)],
        [t('areas.f.training'), num(f.training)],
        [t('areas.f.proposals'), num(waiting), waiting > 0 ? 'text--caution' : ''],
      ];
    }
    case 'commercial': {
      const members = airline.loyalty?.weeks.at(-1)?.members;
      const membership = world ? membershipOf(game, world, airline) : airline.allianceMembership;
      return [
        [t('areas.f.model'), t(`business.model.${airline.business?.model ?? 'network'}`)],
        [t('areas.f.extras'), money(week?.lines.ancillary ?? 0)],
        [t('areas.f.members'), members === undefined ? t('areas.f.none') : num(members)],
        [t('areas.f.alliance'), membership ? t(`areas.f.allianceStatus.${membership.status}`, { alliance: t(`areas.f.allianceName.${membership.alliance}`) }) : t('areas.f.none')],
        ...(airline.holidays ? [[t('areas.f.holidays'), money((week?.lines.holidays ?? 0) - (week?.lines.holidayCosts ?? 0))] as [string, string]] : []),
        [t('areas.f.charter'), money(week?.lines.charter ?? 0)],
        [t('areas.f.cargo'), money(week?.lines.cargo ?? 0)],
      ];
    }
    case 'company': {
      const m = moneySummary(game, parent);
      return [
        [t('areas.f.cash'), money(m.cash.amount, parent), m.cash.amount < 0 ? 'text--warning' : ''],
        [t('areas.f.result'), money(m.result, parent), sign(m.result)],
        [t('areas.f.margin'), pct(m.margin), sign(m.margin)],
        [t('areas.f.confidence'), parent.board ? `${num(Math.round(parent.board.confidence))} / 100` : '—', parent.board && parent.board.confidence < 40 ? 'text--warning' : ''],
        [t('areas.f.sharePrice'), parent.equity?.listed ? money(parent.equity.price, parent) : t('areas.f.notListed')],
      ];
    }
    case 'world': {
      const reached = Object.keys(game.career?.achievements ?? {}).length;
      const awards = (game.awards ?? []).filter((a) => a.player).length;
      return [
        [t('areas.f.year'), String(yearOf(game.time))],
        [t('areas.f.achievements'), `${num(reached)} / ${num(ACHIEVEMENTS.length)}`],
        [t('areas.f.awards'), num(awards)],
        [t('areas.f.medals'), num(game.career?.medals?.length ?? 0)],
      ];
    }
  }
}

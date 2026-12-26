// One product as its passengers live it (2026-12-26): from check-in to the shopping trolley, a picture per step with what
// is offered, how it compares with what passengers expect, and what the closest rival does. Tap a step to change it.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { seatModelById } from '../../data/seatModels';
import type { GroundExtra, GroundMode } from '../../data/ground';
import type { KitLevel, MealLevel } from '../../data/onboard';
import { catererById, type DrinkLevel, type MenuLevel, type ServiceStyle } from '../../data/dining';
import type { SaleExtra, SaleMode } from '../../data/onboardSales';
import { setupOf } from '../../engine/businessModel';
import type { Command, CommandError } from '../../engine/commands';
import { currentLivery } from '../../engine/livery';
import { journey, type Choice, type Journey, type Part, type ProductView, type Step } from '../../engine/products';
import type { Airline, GameState } from '../../engine/state';
import type { EngineWorld } from '../../engine/world';
import { productEffects, sendCommand } from '../../game/store';
import { formatMoney, formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { Panel } from '../components/Panel';
import { hrefFor } from '../navigation';
import { BagsPicture, DrinksPicture, GroundPicture, KitPicture, LoungePicture, MealPicture, MenuPicture, SalePicture, ScreenPicture, SeatPicture, ServicePicture, isBed, paintOf, themePaint, type Paint } from './Pictures';
import { CrewPicture } from './CrewPictures';
import type { CareLevel } from '../../data/crewService';
import { crewWide } from '../../engine/crewService';
import { RatingBar, useProductName } from './shared';

const partKey = (p: Part) => (p.part === 'meal' || p.part === 'drinks' ? `${p.part}|${p.band}` : p.part === 'kit' || p.part === 'menu' || p.part === 'style' || p.part === 'crew' ? p.part : `${p.part}|${p.extra}`);

/** Above, below or as expected. */
export function Verdict({ points }: { points: number }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const tone = points >= 0.5 ? 'up' : points <= -0.5 ? 'down' : 'even';
  return (
    <span className={`verdict verdict--${tone}`} title={t(`products.verdict.${tone}`)}>
      {tone === 'even' ? '=' : tone === 'up' ? '▲' : '▼'} {tone === 'even' ? t('products.verdict.even') : `${points > 0 ? '+' : '−'}${formatNumber(language, Math.abs(points), 1)}`}
    </span>
  );
}

export function JourneyView({ game, world, airline, view, onBack, manage }: { game: GameState; world: EngineWorld; airline: Airline; view: ProductView; onBack: () => void; manage: ReactNode }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const nameOf = useProductName();
  const j = useMemo(() => journey(game, world, airline, view), [game, world, airline, view]);
  const [open, setOpen] = useState<Step['id'] | null>(null);
  const [error, setError] = useState<CommandError | null>(null);
  const editor = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (open) editor.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [open]);
  if (!j) return null;
  const paint = themePaint(paintOf(currentLivery(airline)), airline.cabinLook?.theme ?? 'livery');
  const money = (usd: number) => formatMoney(language, { amount: (usd * (game.fx[airline.currency] ?? 1)) / (game.fx.USD ?? 1), currency: airline.currency });
  const small = (usd: number) => {
    const n = (usd * (game.fx[airline.currency] ?? 1)) / (game.fx.USD ?? 1);
    return new Intl.NumberFormat(language, { style: 'currency', currency: airline.currency, maximumFractionDigits: Math.abs(n) >= 100 ? 0 : 2 }).format(n);
  };
  const run = (c: Command) => void sendCommand(c).then((r) => setError(r.ok ? null : r.error));
  const step = j.steps.find((s) => s.id === open);
  const ownMeals = view.routes.filter((r) => r.service?.meals?.[view.cls]).length;
  return (
    <>
      <Panel title={nameOf(view)} code={view.cls} className="panel--wide product-head">
        <div className="product-head__row">
          <button type="button" className="button button--small" onClick={onBack}>
            ← {t('products.all')}
          </button>
          <span className="small muted">{t('products.routes', { count: view.routes.length })} · {t('products.pax', { pax: formatNumber(language, view.pax) })}</span>
        </div>
        <RatingBar rating={j.rating} />
        <dl className="product-head__facts">
          <div>
            <dt>{t('products.costGuest')}</dt>
            <dd className="mono">{small(j.costUsd)}</dd>
          </div>
          <div>
            <dt>{t('products.incomeGuest')}</dt>
            <dd className="mono">{small(j.revenueUsd)}</dd>
          </div>
          <div>
            <dt>{t('products.rival')}</dt>
            <dd>{j.rival ? <a href={hrefFor('airlines', { id: j.rival.id })}>{j.rival.name}</a> : t('products.noRival')}</dd>
          </div>
        </dl>
        {ownMeals > 0 && <p className="small muted">{t('products.ownMeals', { count: ownMeals })}</p>}
        {manage}
      </Panel>
      {error && <p className="notice notice--error">{t(`errors.${error}`)}</p>}
      <ol className="journey">
        {j.steps.map((s, i) => (
          <li key={s.id}>
            <button type="button" className={`journey__step${open === s.id ? ' journey__step--open' : ''}`} aria-expanded={open === s.id} onClick={() => setOpen(open === s.id ? null : s.id)}>
              <StepPicture step={s} j={j} airline={airline} paint={paint} label={t(`products.step.${s.id}`)} cls={view.cls} />
              <span className="journey__text">
                <span className="journey__name">
                  <span className="journey__no mono">{i + 1}</span> {t(`products.step.${s.id}`)}
                </span>
                <span className="journey__offer"><Offer step={s} j={j} airline={airline} cls={view.cls} /></span>
                <span className="journey__foot">
                  <Verdict points={s.points} />
                  {s.costUsd > 0.005 && <span className="mono">{small(s.costUsd)}</span>}
                </span>
                {j.rival && <RivalLine step={s} name={j.rival.name} />}
              </span>
            </button>
          </li>
        ))}
      </ol>
      <p className="small muted">{t('products.legend')}</p>
      <div ref={editor}>
        {step && (
          <Panel title={t(`products.step.${step.id}`)} code={view.cls} className="panel--wide">
            <Fixed step={step} j={j} airline={airline} game={game} />
            {step.choices.map((c) => (
              <ChoiceEditor key={partKey(c.part)} game={game} airline={airline} view={view} choice={c} j={j} paint={paint} small={small} money={money} onPick={(value) => run({ type: 'SetProductPart', airlineId: airline.id, payload: { productId: view.id, part: c.part, value } })} />
            ))}
          </Panel>
        )}
      </div>
    </>
  );
}

function useOptionName() {
  const { t } = useTranslation();
  return (part: Part, value: string): string =>
    part.part === 'meal'
      ? t(`onboard.meal.${value}`)
      : part.part === 'drinks' || part.part === 'menu' || part.part === 'style'
        ? t(`dining.${part.part}.${value}`)
      : part.part === 'crew'
        ? t(`crewsvc.care.${value}`)
      : part.part === 'kit'
        ? t(`onboard.kit.${value}`)
        : part.part === 'ground'
          ? t(`ground.mode.${value}`)
          : part.extra === 'wifiPlans'
            ? t(`sales.mode.wifi_${value}`)
            : t(`sales.mode.${value}`);
}

const loungeLook = (airline: Airline) => airline.lounges?.find((l) => l.airportId === airline.hubId)?.quality;

function StepPicture({ step, j, airline, paint, label, cls }: { step: Step; j: Journey; airline: Airline; paint: Paint; label: string; cls: string }) {
  const now = step.choices[0]?.now;
  switch (step.id) {
    case 'bags':
      return <BagsPicture paid={cls !== 'J' && cls !== 'F' && setupOf(airline).levers.bag === 'paid'} paint={paint} label={label} />;
    case 'transfer':
      return <GroundPicture extra="chauffeur" mode={now as GroundMode} paint={paint} label={label} />;
    case 'security':
      return <GroundPicture extra="fastTrack" mode={now as GroundMode} paint={paint} label={label} />;
    case 'boarding':
      return <GroundPicture extra="priority" mode={now as GroundMode} paint={paint} label={label} />;
    case 'lounge':
      return <LoungePicture look={now === 'none' ? 'none' : (loungeLook(airline) ?? 'contract')} sold={now === 'sold'} paint={paint} label={label} />;
    case 'seat':
      return <SeatPicture product={j.seat?.product ?? 'economy'} pitch={j.seat?.pitch ?? 30} paint={paint} screen={j.hardware?.ife === 'seatback'} label={label} />;
    case 'crew':
      return <CrewPicture level={now as CareLevel} design={airline.uniform} paint={paint} label={label} />;
    case 'food':
      return <MealPicture level={(step.choices.find((c) => c.part.part === 'meal' && c.part.band === (j.bands.includes('long') && j.t > 0.6 ? 'long' : j.bands[0]))?.now ?? 'snack') as MealLevel} first={cls === 'F'} paint={paint} label={label} />;
    case 'screen':
      return <ScreenPicture wifi={j.hardware?.wifi ?? 'none'} ife={j.hardware?.ife ?? 'none'} paint={paint} label={label} />;
    case 'sleep':
      return <KitPicture level={now as KitLevel} paint={paint} label={label} />;
    case 'shopping':
      return <SalePicture extra="dutyFree" mode={now as SaleMode} paint={paint} label={label} />;
  }
}

/** One line saying what is offered in a step. */
function Offer({ step, j, airline, cls }: { step: Step; j: Journey; airline: Airline; cls: string }) {
  const { t } = useTranslation();
  const name = useOptionName();
  if (step.id === 'bags') return <>{t(cls !== 'J' && cls !== 'F' && setupOf(airline).levers.bag === 'paid' ? 'products.bags.paid' : 'products.bags.included')}</>;
  if (step.id === 'seat') return <>{j.seat ? `${j.seat.model ? `${seatModelById.get(j.seat.model)?.maker} ${seatModelById.get(j.seat.model)?.model}, ` : ''}${t(`cabin.productName.${j.seat.product}`)}${isBed(j.seat.product) ? '' : `, ${j.seat.pitch}″`}${j.seat.kinds > 1 ? ` ${t('products.others', { count: j.seat.kinds - 1 })}` : ''}` : t('products.noSeat')}</>;
  if (step.id === 'screen') return <>{j.hardware ? `${t(`onboard.wifi.${j.hardware.wifi}`)}, ${t(`onboard.ife.${j.hardware.ife}`)}` : '—'}</>;
  if (step.id === 'lounge') {
    const own = loungeLook(airline);
    if (!step.choices.length) return <>{t(own ? 'products.lounge.own' : 'products.lounge.contract')}</>;
  }
  const meals = [...new Set(step.choices.filter((c) => c.part.part === 'meal').map((c) => name(c.part, c.now)))];
  if (meals.length) {
    const drinks = [...new Set(step.choices.filter((c) => c.part.part === 'drinks').map((c) => name(c.part, c.now)))];
    return <>{[meals.join(' / '), drinks.join(' / ')].filter(Boolean).join(' · ')}</>;
  }
  const c = step.choices[0];
  return <>{c ? name(c.part, c.now) : '—'}</>;
}

/** The rival's usual offer, and whether it is more or less than ours. */
function RivalLine({ step, name }: { step: Step; name: string }) {
  const nameOf = useOptionName();
  const c = step.choices.find((x) => x.rival);
  if (!c?.rival || step.id === 'seat' || step.id === 'screen') return null;
  return (
    <span className="journey__rival">
      {name}: {nameOf(c.part, c.rival)}
    </span>
  );
}

/** What all crews bring along: training, mood, uniform; and how many of the extra ones are there. */
function CrewWords({ airline, game, step, link }: { airline: Airline; game: GameState; step: Step; link: ReactNode }) {
  const { t } = useTranslation();
  const w = crewWide(airline, game.time);
  const more = step.choices[0]?.now === 'more';
  return (
    <div className="toolbar-row">
      <span>
        {t('crewsvc.words', { training: t(`crewsvc.training.${airline.crewTraining?.level ?? 'usual'}`), mood: t(`crewsvc.mood.${w.mood > 0.25 ? 'good' : w.mood < -0.25 ? 'bad' : 'fine'}`) })}
        {more && w.staffed < 0.98 && ` ${t('crewsvc.staffed', { pct: Math.round(w.staffed * 100) })}`}
        {step.choices[0] && !step.choices[0].options.some((o) => o.value === 'lean') && ` ${t('crewsvc.legal')}`}
      </span>
      {link}
    </div>
  );
}

/** What can't be changed here, and where it can. */
function Fixed({ step, j, airline, game }: { step: Step; j: Journey; airline: Airline; game: GameState }) {
  const { t } = useTranslation();
  const link = (route: Parameters<typeof hrefFor>[0], query: Record<string, string> | undefined, label: string) => (
    <a className="button button--small" href={hrefFor(route, query)}>
      {label} →
    </a>
  );
  if (step.id === 'bags')
    return (
      <p className="toolbar-row">
        {t('products.fixed.bags')} {link('business', undefined, t('nav.business'))}
      </p>
    );
  if (step.id === 'seat')
    return (
      <p className="toolbar-row">
        {(j.seat?.kinds ?? 0) > 1 ? t('products.fixed.seats', { count: j.seat!.kinds }) : t('products.fixed.seat')} {link('product', { tab: 'cabins', plan: j.seat?.typeId ?? 'new' }, t('cabinProg.change'))} {link('product', { tab: 'look' }, t('product.tab.look'))} {link('product', { tab: 'cabins' }, t('product.tab.cabins'))}
      </p>
    );
  if (step.id === 'screen')
    return (
      <p className="toolbar-row">
        {(j.hardware?.kinds ?? 0) > 1 ? t('products.fixed.screens', { count: j.hardware!.kinds }) : t('products.fixed.screen')} {link('product', { tab: 'wifi', plan: j.seat?.typeId ?? 'new' }, t('cabinProg.changeWifi'))} {link('product', { tab: 'wifi' }, t('product.tab.wifi'))}
      </p>
    );
  if (step.id === 'crew') return <CrewWords airline={airline} game={game} step={step} link={link('product', { tab: 'crew' }, t('product.tab.crew'))} />;
  if (step.id === 'food')
    return (
      <p className="toolbar-row">
        {t('dining.cook', { caterer: catererById.get(airline.catering?.id ?? '')?.name ?? t('dining.local') })} {link('product', { tab: 'catering' }, t('product.tab.catering'))}
      </p>
    );
  if (step.id === 'lounge')
    return (
      <p className="toolbar-row">
        {t(airline.lounges?.length ? 'products.fixed.loungeOwn' : 'products.fixed.lounge')} {link('product', { tab: 'lounges' }, t('product.tab.lounges'))}
      </p>
    );
  return null;
}

function ChoiceEditor({ game, airline, view, choice, j, paint, small, money, onPick }: { game: GameState; airline: Airline; view: ProductView; choice: Choice; j: Journey; paint: Paint; small: (usd: number) => string; money: (usd: number) => string; onPick: (value: string) => void }) {
  const { t } = useTranslation();
  const name = useOptionName();
  const { part } = choice;
  const key = partKey(part);
  // The effect a week is worked out in the background, against what is offered now.
  const [effects, setEffects] = useState<{ now: string; by: Record<string, number> } | null>(null);
  const week = game.finance[airline.id]?.history.length ?? 0;
  const partRef = useRef(part);
  partRef.current = part;
  const values = choice.options.map((o) => o.value).join(',');
  useEffect(() => {
    let live = true;
    setEffects(null);
    if (choice.locked) return;
    void productEffects(airline.id, view.id, partRef.current, values.split(',').filter((v) => v !== choice.now)).then((by) => live && setEffects({ now: choice.now, by }));
    return () => {
      live = false;
    };
  }, [airline.id, view.id, key, choice.now, choice.locked, values, week]);
  const title = part.part === 'meal' ? t('products.mealFor', { band: t(`onboard.band.${part.band}`) }) : part.part === 'drinks' ? t('dining.drinksFor', { band: t(`onboard.band.${part.band}`) }) : part.part === 'menu' || part.part === 'style' ? t(`dining.title.${part.part}`) : part.part === 'crew' ? t('crewsvc.careTitle') : part.part === 'kit' ? t('products.step.sleep') : part.part === 'ground' ? t(`ground.name.${part.extra}`) : t(`sales.name.${part.extra}`);
  const picture = (value: string, label: string) =>
    part.part === 'meal' ? (
      <MealPicture level={value as MealLevel} first={view.cls === 'F'} paint={paint} label={label} />
    ) : part.part === 'drinks' ? (
      <DrinksPicture level={value as DrinkLevel} paint={paint} label={label} />
    ) : part.part === 'menu' ? (
      <MenuPicture level={value as MenuLevel} paint={paint} label={label} />
    ) : part.part === 'style' ? (
      <ServicePicture style={value as ServiceStyle} paint={paint} label={label} />
    ) : part.part === 'crew' ? (
      <CrewPicture level={value as CareLevel} design={airline.uniform} paint={paint} label={label} />
    ) : part.part === 'kit' ? (
      <KitPicture level={value as KitLevel} paint={paint} label={label} />
    ) : part.part === 'ground' ? (
      <GroundPicture extra={part.extra as GroundExtra} mode={value as GroundMode} paint={paint} label={label} />
    ) : (
      <SalePicture extra={part.extra as SaleExtra} mode={value as SaleMode} paint={paint} label={label} seat={j.seat} />
    );
  return (
    <section className="choice">
      <h3 className="choice__title">{title}</h3>
      {choice.locked && <p className="small muted">{t('onboard.paidCatering')}</p>}
      <div className="choice__options" role="radiogroup" aria-label={title}>
        {choice.options.map((o) => {
          const chosen = o.value === choice.now;
          const label = name(part, o.value);
          const effect = effects?.by[o.value];
          return (
            <button key={o.value} type="button" role="radio" aria-checked={chosen} disabled={choice.locked && !chosen} className="choice__option" onClick={() => !chosen && onPick(o.value)}>
              {picture(o.value, label)}
              <span className="choice__text">
                <strong>{label}</strong>
                <span className="choice__chips">
                  {chosen && <span className="chip chip--now">{t('products.now')}</span>}
                  {o.value === choice.typical && <span className="chip">{t('ground.usual')}</span>}
                  {j.rival && o.value === choice.rival && <span className="chip chip--planned">{j.rival.name}</span>}
                </span>
                <span className="choice__facts">
                  <Verdict points={o.points} />
                  <span className="mono">
                    {o.revenueUsd > 0.005 ? `${small(o.costUsd)} / +${small(o.revenueUsd)}` : small(o.costUsd)} <span className="muted">{t('products.perGuest')}</span>
                  </span>
                </span>
                {!chosen && !choice.locked && view.routes.length > 0 && (
                  <span className={`mono${effect === undefined ? ' muted' : effect > 0 ? ' text--normal' : effect < 0 ? ' text--caution' : ''}`}>
                    {effect === undefined ? (effects ? t('products.effectNone') : t('products.effectWait')) : t('products.effect', { amount: `${effect > 0 ? '+' : ''}${money(effect)}` })}
                  </span>
                )}
              </span>
            </button>
          );
        })}
      </div>
    </section>
  );
}

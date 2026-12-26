// The cabin crews (2026-12-26): how they are trained, how they feel, and what they wear.
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TRAININGS, UNIFORM_COLOURS, UNIFORM_STYLES, UNIFORM_TIERS, type TrainingLevel, type UniformDesign } from '../../data/crewService';
import type { CommandError } from '../../engine/commands';
import { cabinMood, trainingPerDayUsd, uniformQuote, wantsMore } from '../../engine/crewService';
import { cabinYearUsd } from '../../engine/crews';
import { currentLivery } from '../../engine/livery';
import type { Airline, GameState } from '../../engine/state';
import { toDate } from '../../engine/time';
import { crewEffect, sendCommand } from '../../game/store';
import { formatGameDate, formatMoney, formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { Panel } from '../components/Panel';
import { Segmented } from '../components/Segmented';
import { useEngineWorld } from '../game/useEngineWorld';
import { hrefFor } from '../navigation';
import { TrainingPicture, UniformPicture } from './CrewPictures';
import { paintOf } from './Pictures';

export function CrewTab({ game, airline }: { game: GameState; airline: Airline }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const world = useEngineWorld();
  const [error, setError] = useState<CommandError | null>(null);
  const paint = paintOf(currentLivery(airline));
  const money = (usd: number) => formatMoney(language, { amount: (usd * (game.fx[airline.currency] ?? 1)) / (game.fx.USD ?? 1), currency: airline.currency });
  const signed = (usd: number) => `${usd > 0 ? '+' : ''}${money(usd)}`;
  const date = (at: number) => formatGameDate(language, toDate(at), false);
  const weeks = game.finance[airline.id]?.history.length ?? 0;
  const cabin = Object.values(airline.crew?.stations ?? {}).reduce((n, s) => n + s.cabin, 0);
  const mood = cabinMood(airline);
  const now = airline.crewTraining?.level ?? 'usual';
  const worn = airline.uniform;
  const next = airline.uniformNext;

  // ── Training: each level's effect, worked out in the background ──
  const [effects, setEffects] = useState<Partial<Record<TrainingLevel, number>>>({});
  useEffect(() => {
    let live = true;
    setEffects({});
    void (async () => {
      for (const training of TRAININGS) {
        if (training === now) continue;
        const e = await crewEffect(airline.id, { training });
        if (!live) return;
        setEffects((x) => ({ ...x, [training]: e }));
      }
    })();
    return () => {
      live = false;
    };
  }, [airline.id, now, weeks]);

  // ── Uniform ──
  const [draft, setDraft] = useState<UniformDesign>(worn ? { style: worn.style, colour: worn.colour, tier: worn.tier } : { style: 'modern', colour: 'livery', tier: 'tailored' });
  const [tested, setTested] = useState<'yes' | 'no'>('yes');
  const [week, setWeek] = useState<number | null>(null);
  const { style, colour, tier } = draft;
  useEffect(() => {
    let live = true;
    setWeek(null);
    void crewEffect(airline.id, { uniform: { style, colour, tier } }).then((e) => live && setWeek(e));
    return () => {
      live = false;
    };
  }, [airline.id, style, colour, tier, weeks]);
  const q = uniformQuote(game, airline, draft, tested === 'yes');
  const run = (c: Parameters<typeof sendCommand>[0]) => void sendCommand(c).then((r) => setError(r.ok ? null : r.error));
  const yearUsd = world ? cabinYearUsd(world, airline) : 45_000;
  return (
    <>
      <Panel title={t('crewsvc.title')} code="CREW" className="panel--wide">
        <p className="small muted">{t('crewsvc.intro')}</p>
        <dl className="facts facts--compact">
          <dt>{t('crewsvc.people')}</dt>
          <dd className="mono">{formatNumber(language, cabin)}</dd>
          <dt>{t('crewsvc.moodTitle')}</dt>
          <dd className={mood > 0.25 ? 'text--normal' : mood < -0.25 ? 'text--caution' : undefined}>
            {t(`crewsvc.mood.${mood > 0.25 ? 'good' : mood < -0.25 ? 'bad' : 'fine'}`)}
          </dd>
          {wantsMore(airline) && (
            <>
              <dt>{t('crewsvc.extra')}</dt>
              <dd>{t('crewsvc.extraValue', { pct: Math.round((airline.careStaffed ?? 0) * 100) })}</dd>
            </>
          )}
        </dl>
        <p className="toolbar-row toolbar-row--start">
          <a className="button button--small" href={hrefFor('product', { tab: 'products' })}>
            {t('crewsvc.howMany')} →
          </a>
          <a className="button button--small" href={hrefFor('crews')}>
            {t('nav.crews')} →
          </a>
        </p>
        {error && <p className="notice notice--error">{t(`errors.${error}`)}</p>}
      </Panel>

      <Panel title={t('crewsvc.trainingTitle')} code="TRNG" className="panel--wide">
        <div className="choice__options" role="radiogroup" aria-label={t('crewsvc.trainingTitle')}>
          {TRAININGS.map((level) => {
            const cost = trainingPerDayUsd(airline, yearUsd, game.time, level) * 365;
            const e = effects[level];
            return (
              <button key={level} type="button" role="radio" aria-checked={level === now} className="choice__option" onClick={() => level !== now && run({ type: 'SetCrewTraining', airlineId: airline.id, payload: { level } })}>
                <TrainingPicture level={level} design={worn} paint={paint} label={t(`crewsvc.training.${level}`)} />
                <span className="choice__text">
                  <strong>{t(`crewsvc.training.${level}`)}</strong>
                  <span className="choice__chips">
                    {level === now && <span className="chip chip--now">{t('products.now')}</span>}
                    {level === 'usual' && <span className="chip">{t('ground.usual')}</span>}
                  </span>
                  <span className="small muted">{t(`crewsvc.trainingHint.${level}`)}</span>
                  <span className="mono">{cost === 0 ? t('crewsvc.noCost') : t('crewsvc.costYear', { amount: signed(cost) })}</span>
                  {level !== now && <span className={`mono${e === undefined ? ' muted' : e > 0 ? ' text--normal' : e < 0 ? ' text--caution' : ''}`}>{e === undefined ? t('products.effectWait') : t('products.effect', { amount: signed(e) })}</span>}
                </span>
              </button>
            );
          })}
        </div>
        <p className="small muted">{airline.crewTraining && Math.abs(airline.crewTraining.done) < 1 && now !== 'usual' ? t('crewsvc.trainingRuns', { pct: Math.round(Math.abs(airline.crewTraining.done) * 100) }) : t('crewsvc.trainingNote')}</p>
      </Panel>

      <Panel title={t('crewsvc.uniformTitle')} code="UNIF" className="panel--wide">
        <div className="look">
          <UniformPicture design={next ?? draft} paint={paint} label={t('crewsvc.uniformPicture', { style: t(`crewsvc.style.${(next ?? draft).style}`), colour: t(`crewsvc.colour.${(next ?? draft).colour}`) })} />
          <div className="look__form">
            <p className="small">{worn ? t('crewsvc.worn', { style: t(`crewsvc.style.${worn.style}`), date: date(worn.since) }) : t('crewsvc.wornUnknown')}</p>
            {next ? (
              <>
                <p>{t(next.tested ? 'crewsvc.comingTested' : 'crewsvc.coming', { date: date(next.launchAt) })}</p>
                <dl className="facts facts--compact">
                  <dt>{t('crewsvc.clothes')}</dt>
                  <dd className="mono">{money(uniformQuote(game, airline, next, next.tested).clothesUsd)}</dd>
                </dl>
              </>
            ) : (
              <>
                <h3 className="choice__title">{t('crewsvc.styleTitle')}</h3>
                <Segmented label={t('crewsvc.styleTitle')} value={draft.style} options={UNIFORM_STYLES.map((v) => ({ value: v, label: t(`crewsvc.style.${v}`) }))} onChange={(v) => setDraft({ ...draft, style: v })} />
                <p className="small muted">{t(`crewsvc.styleHint.${draft.style}`)}</p>
                <h3 className="choice__title">{t('crewsvc.colourTitle')}</h3>
                <Segmented label={t('crewsvc.colourTitle')} value={draft.colour} options={UNIFORM_COLOURS.map((v) => ({ value: v, label: t(`crewsvc.colour.${v}`) }))} onChange={(v) => setDraft({ ...draft, colour: v })} />
                <h3 className="choice__title">{t('crewsvc.tierTitle')}</h3>
                <Segmented label={t('crewsvc.tierTitle')} value={draft.tier} options={UNIFORM_TIERS.map((v) => ({ value: v, label: t(`crewsvc.tier.${v}`) }))} onChange={(v) => setDraft({ ...draft, tier: v })} />
                <h3 className="choice__title">{t('crewsvc.testTitle')}</h3>
                <Segmented label={t('crewsvc.testTitle')} value={tested} options={(['yes', 'no'] as const).map((v) => ({ value: v, label: t(`crewsvc.test.${v}`) }))} onChange={setTested} />
                <p className="small muted">{t(`crewsvc.testHint.${tested}`)}</p>
                <dl className="facts facts--compact">
                  <dt>{t('crewsvc.startCost')}</dt>
                  <dd className="mono">{money(q.startUsd)}</dd>
                  <dt>{t('crewsvc.clothesFor', { count: q.people })}</dt>
                  <dd className="mono">{money(q.clothesUsd)}</dd>
                  <dt>{t('crewsvc.launch')}</dt>
                  <dd className="mono">{date(q.launchAt)}</dd>
                  <dt>{t('crewsvc.weekUniform')}</dt>
                  <dd className={`mono${week && week > 0 ? ' text--normal' : ''}`}>{week === null ? '…' : signed(week)}</dd>
                  <dt>{t('crewsvc.costWeek')}</dt>
                  <dd className="mono">{money((q.startUsd + q.clothesUsd) / 520)}</dd>
                </dl>
                <div className="toolbar-row toolbar-row--start">
                  <button type="button" className="button button--primary" onClick={() => run({ type: 'OrderUniform', airlineId: airline.id, payload: { ...draft, tested: tested === 'yes' } })}>
                    {t('crewsvc.order')}
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </Panel>
    </>
  );
}

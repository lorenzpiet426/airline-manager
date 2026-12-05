import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { LEAD_DAYS, LEVER_VALUES, LEVERS, MODELS, type Lever, type ModelId } from '../../data/businessModels';
import { effectiveModel, modelContext, ownerRefuses, rebrandUsd, setupOf } from '../../engine/businessModel';
import type { CommandError } from '../../engine/commands';
import type { Airline, GameState } from '../../engine/state';
import { toDate } from '../../engine/time';
import type { EngineWorld } from '../../engine/world';
import { sendCommand } from '../../game/store';
import { formatGameDate, formatMoney, formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { Panel } from '../components/Panel';
import { Segmented } from '../components/Segmented';
import { useEngineWorld } from '../game/useEngineWorld';
import { usePlayer } from '../game/usePlayer';
import { hrefFor } from '../navigation';

/** Business model (Phase 11.2): the model, its nine levers, changes on the way, and what they bring. */
export function BusinessScreen() {
  const { t } = useTranslation();
  const { game, airline } = usePlayer();
  const world = useEngineWorld();
  if (!game || !airline || !world) {
    return (
      <div className="screen">
        <h1 className="screen__title">{t('business.title')}</h1>
        <Panel title={t('business.title')}>
          <p className="muted">{t('fleet.noGame')}</p>
          <a href={hrefFor('new')} className="button button--primary">
            {t('ops.newGame')}
          </a>
        </Panel>
      </div>
    );
  }
  return (
    <div className="screen">
      <h1 className="screen__title">{t('business.title')}</h1>
      <div className="grid">
        <ModelPanel game={game} airline={airline} />
        <EffectsPanel game={game} world={world} airline={airline} />
        <LeversPanel airline={airline} />
      </div>
    </div>
  );
}

function useRun() {
  const [error, setError] = useState<CommandError | null>(null);
  const run = async (command: Parameters<typeof sendCommand>[0]) => {
    const r = await sendCommand(command);
    setError(r.ok ? null : r.error);
    return r.ok;
  };
  return { error, run };
}

function ModelPanel({ game, airline }: { game: GameState; airline: Airline }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const { error, run } = useRun();
  const setup = setupOf(airline);
  const adds = effectiveModel(setup.levers, setup.model);
  const cost = formatMoney(language, { amount: Math.round((rebrandUsd(game, airline) * (game.fx[airline.currency] ?? 1)) / (game.fx.USD ?? 1)), currency: airline.currency });
  return (
    <Panel title={t('business.modelTitle')} code="MODEL" className="panel--wide">
      <p className="small muted">{t('business.intro')}</p>
      <p>
        {t('business.chosen')} <strong>{t(`business.model.${setup.model}`)}</strong>
        {adds !== setup.model && <span className="text--caution"> · {t('business.addsUpTo', { model: t(`business.model.${adds}`) })}</span>}
      </p>
      <div className="choices">
        {MODELS.map((m: ModelId) => {
          const refused = ownerRefuses(airline, m);
          return (
            <div key={m} className={`choice${m === setup.model ? ' choice--active' : ''}`}>
              <span className="choice__title">{t(`business.model.${m}`)}</span>
              <span className="muted small">{t(`business.modelHint.${m}`)}</span>
              {m === setup.model ? (
                <span className="chip">{t('business.current')}</span>
              ) : refused ? (
                <span className="small text--caution">{t('business.ownerRefuses')}</span>
              ) : (
                <button
                  type="button"
                  className="button button--small"
                  onClick={() => window.confirm(t('business.switchConfirm', { model: t(`business.model.${m}`), cost })) && void run({ type: 'SwitchModel', airlineId: airline.id, payload: { model: m } })}
                >
                  {t('business.switch', { cost })}
                </button>
              )}
            </div>
          );
        })}
      </div>
      {error && <p className="notice notice--error">{t(`business.err.${error}`, { defaultValue: t(`errors.${error}`) })}</p>}
    </Panel>
  );
}

function LeversPanel({ airline }: { airline: Airline }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const { error, run } = useRun();
  const setup = setupOf(airline);
  const date = (time: number) => formatGameDate(language, toDate(time), false);
  return (
    <Panel title={t('business.leversTitle')} code="LEV" className="panel--wide">
      <p className="small muted">{t('business.leversIntro')}</p>
      {LEVERS.map((lever: Lever) => {
        const pending = setup.pending.find((p) => p.lever === lever);
        return (
          <div key={lever} className="lever">
            <span className="field__label">{t(`business.lever.${lever}`)}</span>
            <Segmented<string>
              label={t(`business.lever.${lever}`)}
              value={pending?.value ?? setup.levers[lever]}
              options={(LEVER_VALUES[lever] as readonly string[]).map((v) => ({ value: v, label: t(`business.value.${lever}.${v}`) }))}
              onChange={(value) => {
                if (lever === 'overhead' && LEVER_VALUES.overhead.indexOf(value as never) > LEVER_VALUES.overhead.indexOf(setup.levers.overhead) && !window.confirm(t('business.severanceConfirm'))) return;
                void run({ type: 'SetLever', airlineId: airline.id, payload: { lever, value } });
              }}
            />
            <p className="small muted">
              {t(`business.leverHint.${lever}`)}{' '}
              {pending ? (
                <span className="text--info">{t('business.pending', { value: t(`business.value.${lever}.${pending.value}`), date: date(pending.at) })}</span>
              ) : (
                <span>{t('business.lead', { up: LEAD_DAYS[lever].up, down: LEAD_DAYS[lever].down })}</span>
              )}
            </p>
          </div>
        );
      })}
      {error && <p className="notice notice--error">{t(`business.err.${error}`, { defaultValue: t(`errors.${error}`) })}</p>}
    </Panel>
  );
}

function EffectsPanel({ game, world, airline }: { game: GameState; world: EngineWorld; airline: Airline }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const ctx = modelContext(game, world, airline);
  const week = game.finance[airline.id]?.history.at(-1);
  const pax = Object.values(week?.routes ?? {}).reduce((n, r) => n + r.pax, 0);
  const book = (v: number) => formatMoney(language, { amount: Math.round(v), currency: airline.currency });
  const usdToBook = (game.fx[airline.currency] ?? 1) / (game.fx.USD ?? 1);
  const pct = (v: number) => `${formatNumber(language, v * 100, 1)} %`;
  const deals = ctx
    ? Object.values(game.routes)
        .filter((r) => r.airlineId === airline.id)
        .filter((r) => [r.originId, r.destinationId].some((id) => {
          const a = world.airportById.get(id);
          return a ? ctx.airportDiscount(a) > 0 : false;
        })).length
    : 0;
  return (
    <Panel title={t('business.effectsTitle')} code="FX" className="panel--wide">
      <dl className="facts facts--compact">
        <dt>{t('business.extrasPerPax')}</dt>
        <dd className="mono">{ctx ? `${book(ctx.ancillaryUsd.short * usdToBook)} · ${t('business.longHaul')} ${book(ctx.ancillaryUsd.long * usdToBook)}` : book(0)}</dd>
        <dt>{t('business.extrasLastWeek')}</dt>
        <dd className="mono">
          {book(week?.lines.ancillary ?? 0)}
          {pax > 0 && week?.lines.ancillary ? <span className="muted small"> · {book((week.lines.ancillary ?? 0) / pax)} / {t('business.pax')}</span> : null}
        </dd>
        <dt>{t('business.salesCost')}</dt>
        <dd className="mono">{pct(ctx?.distribution ?? 0.05)}</dd>
        <dt>{t('business.reach')}</dt>
        <dd className="mono">{pct(ctx?.businessReach ?? 1)}</dd>
        <dt>{t('business.reputation')}</dt>
        <dd className={`mono ${ctx?.experience ? 'text--caution' : ''}`}>{ctx?.experience ? `−${formatNumber(language, ctx.experience, 1)}` : '0'}</dd>
        <dt>{t('business.deals')}</dt>
        <dd className="mono">{formatNumber(language, deals)}</dd>
      </dl>
      <p className="small muted">{t('business.effectsNote')}</p>
    </Panel>
  );
}

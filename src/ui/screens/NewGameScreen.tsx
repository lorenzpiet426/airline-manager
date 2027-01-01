import { useState } from 'react';
import { GOAL_SCENARIOS, goalScenario, SANDBOX } from '../../data/scenarios';
import { goalText } from '../game/GoalPanel';
import { MODELS, type ModelId } from '../../data/businessModels';
import { useTranslation } from 'react-i18next';
import { Panel } from '../components/Panel';
import { Segmented } from '../components/Segmented';
import { TailFin } from '../components/TailFin';
import { HubPicker } from '../newgame/HubPicker';
import { useWorld } from '../../data/world';
import { ECB_RATES } from '../../data/currencies';
import { currencyAt, ratesPerEurAt } from '../../data/fxHistory';
import { priceLevel } from '../../data/eras';
import { FIRST_START_YEAR, REAL_AIRLINES_FROM } from '../../engine/era';
import { screenWorld, useEngineWorldAt } from '../game/useEngineWorld';
import type { Airport } from '../../data/types';
import { CAPITAL_OPTIONS_EUR, startingCapital, type Command, type CommandError } from '../../engine/commands';
import type { Scheduling, TimeMode } from '../../engine/state';
import { founderOutlook, startNewGame, startNextJob, useGame } from '../../game/store';
import { formatGameDate, formatMoney } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { hrefFor, useRouteParam } from '../navigation';
import { LADDER } from '../../engine/jobs';
import { isFreighter } from '../../data/aircraft';
import { fromDate, MINUTES_PER_DAY, startOfDay, toDate, yearOf } from '../../engine/time';
import { fleetLinesIn, partnersAt, takeoverCashEur, takeoverStart } from '../../engine/takeover';
import { TAKEOVERS } from '../../data/takeovers';
import { getAircraftType } from '../../data/aircraft';
import { Note } from '../components/Note';

/** Colour pairs to start from; any colour can be picked afterwards. */
const LIVERY_PRESETS: [string, string][] = [
  ['#c8102e', '#ffffff'],
  ['#0b2a5b', '#f2b705'],
  ['#00857c', '#ffffff'],
  ['#4b1e78', '#ff8a00'],
  ['#111111', '#ffd400'],
  ['#e6edf7', '#1f6feb'],
];

/** The steps of the new-game screen (2026-12-21). */
type Step = 'type' | 'year' | 'hub' | 'airline' | 'setup';

const CAPITAL_KEYS = ['tight', 'standard', 'funded'] as const;
/** Quick choices for the start year (any year from 1970 can be typed). */
const YEAR_PRESETS = [1970, 1980, 1990, 2000, 2010] as const;

/** Suggested designators from the name: "Danube Air" → DA / DAN. */
function suggestCodes(name: string): { iata: string; icao: string } {
  const words = name.toUpperCase().replace(/[^A-Z ]/g, '').split(/\s+/).filter(Boolean);
  const letters = words.join('');
  const iata = words.length >= 2 ? words[0]![0]! + words[1]![0]! : letters.slice(0, 2);
  return { iata, icao: letters.slice(0, 3) };
}

export function NewGameScreen() {
  const { t } = useTranslation();
  const { language } = useSettings();
  const base = useWorld();
  const existingGame = useGame();
  // A dismissed CEO founds another airline (Phase 10.4): the next day, in the same world, with their career and wealth.
  // Real airlines hire on the Career screen.
  const careerGame = useRouteParam('career') === '1' && existingGame?.dismissed ? existingGame : null;
  const careerStart = careerGame ? startOfDay(careerGame.time) + MINUTES_PER_DAY : null;
  // 'startup', or the real airline taken over (Phase 6.2).
  const [scenario, setScenario] = useState<'startup' | keyof typeof TAKEOVERS>('startup');
  const takeover = scenario === 'startup' ? null : TAKEOVERS[scenario]!;
  const [startYear, setStartYear] = useState(careerGame ? Math.min(REAL_AIRLINES_FROM, yearOf(careerGame.time)) : REAL_AIRLINES_FROM);
  const historical = startYear < REAL_AIRLINES_FROM;
  const startDate = careerStart !== null ? toDate(careerStart) : new Date(Date.UTC(startYear, 0, 1));
  // The world of the start year: its airports (Kai Tak, Riem …) and exchange rates.
  const engine = useEngineWorldAt(historical ? startYear : undefined, startDate);
  const world = base && engine ? screenWorld(base, engine) : null;

  const [realism, setRealism] = useState<'realistic' | 'hardcore'>('realistic');
  // A goal scenario (Phase 13.1): a rescue fixes the airline and year, a build-up the model (and a small hub).
  const [goalId, setGoalId] = useState<string | null>(null);
  const goal = goalId ? goalScenario(goalId) : undefined;
  const chooseGoal = (id: string | null) => {
    setGoalId(id);
    const g = id ? goalScenario(id) : undefined;
    if (g?.kind === 'rescue') {
      setScenario(g.realId!);
      setStartYear(g.startYear!);
    } else if (g) setScenario('startup');
    if (g?.model) setModel(g.model);
  };
  const [name, setName] = useState('');
  const [codes, setCodes] = useState({ iata: '', icao: '' });
  const [codesEdited, setCodesEdited] = useState(false);
  const [colors, setColors] = useState<[string, string]>(LIVERY_PRESETS[0]!);
  const [hubId, setHubId] = useState('LOWW');
  const [capitalEur, setCapitalEur] = useState<number>(CAPITAL_OPTIONS_EUR[1]);
  // Business model (Phase 11.2): how the new airline is run.
  const [model, setModel] = useState<ModelId>('network');
  const [timeMode, setTimeMode] = useState<TimeMode>(careerGame?.options.timeMode ?? 'weekly');
  const [schedulingChoice, setScheduling] = useState<Scheduling>('simple');
  // A taken-over airline flies several aircraft per route: its timetable is Detailed from the start.
  const scheduling: Scheduling = takeover ? 'detailed' : schedulingChoice;
  const [step, setStep] = useState<Step>(careerGame ? 'hub' : 'type');
  const [error, setError] = useState<CommandError | null>(null);
  const [busy, setBusy] = useState(false);

  const hub: Airport | undefined = world?.airportById.get(hubId);
  const currency = hub ? currencyAt(hub.country, historical ? startDate : new Date()) : 'EUR';
  const fx = historical && engine?.fxHistory ? ratesPerEurAt(engine.fxHistory, startDate) : ECB_RATES;
  const shownCurrency = fx[currency] ? currency : 'USD';
  const capitalOf = (eur: number) => startingCapital(fx, eur, shownCurrency, historical ? priceLevel(startYear) : 1);
  const mode: TimeMode = historical && timeMode === 'realclock' ? 'realtime' : timeMode;
  const { iata, icao } = codesEdited ? codes : suggestCodes(name);

  // The airline to take over as it was in the start year (today: fleet from the registers; past years: Phase 6.4).
  const real = takeover ? engine?.realAirlines?.byId.get(takeover.realId) : undefined;
  const fleetByType = new Map<string, number>();
  if (historical && takeover) for (const { line, count } of fleetLinesIn(takeover, startYear)) fleetByType.set(line.type, (fleetByType.get(line.type) ?? 0) + count);
  else if (takeover?.job) {
    for (const f of real?.fleet ?? []) if (f.inService && !isFreighter(getAircraftType(f.type))) fleetByType.set(f.type, f.inService);
  } else for (const [, type] of real?.registered ?? []) fleetByType.set(type, (fleetByType.get(type) ?? 0) + 1);
  const fleetCount = [...fleetByType.values()].reduce((x, y) => x + y, 0);
  const realHub = real ? world?.airportById.get(takeover?.hubId ?? real.hubs[0] ?? '') : undefined;
  const realRoutes = real && engine?.realAirlines
    ? new Set([
        ...engine.realAirlines.routesOf(real.id).filter((r) => r.a === realHub?.id || r.b === realHub?.id).map((r) => (r.a === realHub?.id ? r.b : r.a)),
        ...(takeover?.destinations ?? []),
      ]).size
    : 0;
  const partners = takeover && engine ? partnersAt(engine, takeover, startDate).map((id) => engine.realAirlines?.byId.get(id)?.name ?? id) : [];
  const takeoverCurrency = realHub ? currencyAt(realHub.country, historical ? startDate : new Date()) : 'EUR';
  const takeoverCash = takeover
    ? historical
      ? startingCapital(fx, (goal?.kind === 'rescue' && goal.cashEur) || takeoverCashEur(takeover, startYear), fx[takeoverCurrency] ? takeoverCurrency : 'USD', priceLevel(startYear))
      : { amount: takeover.cashEur, currency: 'EUR' }
    : null;
  const typeName = (id: string) => {
    try {
      return getAircraftType(id).name;
    } catch {
      return id;
    }
  };

  const found = async () => {
    setBusy(true);
    setError(null);
    const options = {
      seed: crypto.getRandomValues(new Uint32Array(1))[0]!,
      startYear,
      // A real-clock game starts now; a takeover today; the others on 1 January.
      ...(mode === 'realclock'
        ? { startTime: fromDate(new Date()) }
        : takeover && !historical
            ? { startTime: takeoverStart(new Date()) }
          : {}),
      timeMode: mode,
      realism,
      scheduling,
      ...(goalId ? { goal: goalId } : {}),
    };
    const own: Extract<Command, { type: 'FoundAirline' }> = { type: 'FoundAirline', payload: { name, iata, icao, primary: colors[0], secondary: colors[1], hubId, capitalEur: goal?.kind === 'sandbox' ? SANDBOX.capitalEur : capitalEur, controller: 'human', model } };
    const result = careerGame ? await startNextJob({ founding: own, options: { timeMode: mode, scheduling } }) : await startNewGame(
      options,
      takeover
        ? { type: 'TakeOverAirline', payload: { realId: takeover.realId } }
        : own,
    );
    setBusy(false);
    if (result.ok) window.location.hash = hrefFor('ops');
    else setError(result.error);
  };

  const sandbox = GOAL_SCENARIOS.find((g) => g.kind === 'sandbox');
  // Step 1 picks the kind of game; the steps after it follow from it (a takeover or rescue has its hub already).
  const steps: Step[] = [
    ...(careerGame ? [] : (['type'] as const)),
    ...(!careerGame && goal?.kind !== 'rescue' && !takeover?.job ? (['year'] as const) : []),
    ...(!takeover ? (['hub'] as const) : []),
    'airline',
    'setup',
  ];
  const at = Math.max(0, steps.indexOf(step));
  // Each step opens at its top (the game scrolls its main panel, not the window).
  const toTop = () => {
    window.scrollTo(0, 0);
    document.querySelector('main')?.scrollTo(0, 0);
  };
  const go = (d: number) => {
    setStep(steps[Math.min(steps.length - 1, Math.max(0, at + d))]!);
    toTop();
  };
  const pickType = (kind: 'startup' | string) => {
    if (kind === 'startup') {
      setScenario('startup');
      chooseGoal(null);
    } else if (TAKEOVERS[kind]) {
      setGoalId(null);
      setScenario(kind);
      if (TAKEOVERS[kind]!.job) setStartYear(REAL_AIRLINES_FROM);
    } else chooseGoal(kind);
    setStep((kind !== 'startup' && goalScenario(kind)?.kind === 'rescue') || TAKEOVERS[kind]?.job ? 'airline' : 'year');
    toTop();
  };
  const smallHubWrong = !!goal?.smallHub && hub?.size === 'large';
  const blocked = (step === 'hub' && (!hub || smallHubWrong)) || (step === 'airline' && !takeover && !name.trim());
  // The founding team's first look at a hub with one model (a throwaway game in the engine worker).
  const askFounders = (m: ModelId) =>
    founderOutlook(
      {
        seed: 1,
        startYear,
        ...(careerStart !== null ? { startTime: careerStart } : mode === 'realclock' ? { startTime: fromDate(new Date()) } : {}),
        timeMode: 'weekly',
        realism,
        scheduling: 'detailed',
      },
      hubId,
      m,
      goal?.kind === 'sandbox' ? SANDBOX.capitalEur : capitalEur,
    );
  const typeTitle = takeover
    ? goal
      ? t(`goals.name.${goal.id}`)
      : t('newGame.takeoverTitle', { name: real?.name ?? takeover.realId })
    : goal
      ? t(`goals.name.${goal.id}`)
      : t('newGame.scenarioStartupTitle');

  const header = (
    <header className="newgame__steps">
      <span className="muted small mono">{t('newGame.stepOf', { n: at + 1, of: steps.length })}</span>
      <h1 className="screen__title">{t(`newGame.step.${step}`)}</h1>
      {step !== 'type' && <Note>{careerGame ? t('newGame.careerIntroSame', { date: formatGameDate(language, toDate(careerStart!), false) }) : typeTitle}</Note>}
    </header>
  );
  const nav = (
    <div className="newgame__actions">
      {at === 0 ? (
        <a href={hrefFor('ops')} className="button">
          {t('common.cancel')}
        </a>
      ) : (
        <button type="button" className="button" onClick={() => go(-1)}>
          {t('newGame.back')}
        </button>
      )}
      {step === 'setup' ? (
        <button type="button" className="button button--primary" disabled={busy || (takeover ? !real : !hub) || smallHubWrong} onClick={() => void found()}>
          {takeover ? t('newGame.takeoverStart') : t('newGame.found')}
        </button>
      ) : step !== 'type' ? (
        <button type="button" className="button button--primary" disabled={blocked} onClick={() => go(1)}>
          {t('newGame.next')}
        </button>
      ) : null}
    </div>
  );

  // The hub step fills the screen with the map; the panel beside it (below on a phone) carries the steps' buttons.
  if (step === 'hub' && world && engine) {
    return (
      <div className="screen newgame newgame--map">
        {header}
        <HubPicker
          world={world}
          engine={engine}
          hubId={hubId}
          onPick={setHubId}
          startDate={startDate}
          currency={shownCurrency}
          askFounders={askFounders}
          onModel={(m) => {
            setModel(m);
            go(1);
          }}
          {...(goal?.model ? { models: [goal.model] } : {})}
          warning={smallHubWrong ? t('goals.smallHubNeeded') : null}
        />
        {nav}
      </div>
    );
  }

  return (
    <div className="screen screen--narrow newgame">
      {header}

      {step === 'type' && (
        <>
          <p className="muted">{t('newGame.intro')}</p>
          <Panel title={t('newGame.typeOwn')}>
            <div className="choices">
              <button type="button" className="choice" onClick={() => pickType('startup')}>
                <span className="choice__title">{t('newGame.scenarioStartupTitle')}</span>
                <span className="muted small">{t('newGame.typeStartupHint')}</span>
              </button>
              {sandbox && (
                <button type="button" className="choice" onClick={() => pickType(sandbox.id)}>
                  <span className="choice__title">{t(`goals.name.${sandbox.id}`)}</span>
                  <span className="muted small">{t(`goals.hint.${sandbox.id}`)}</span>
                </button>
              )}
            </div>
          </Panel>
          <Panel title={t('newGame.typeTakeover')}>
            <p className="small muted">{t('newGame.typeTakeoverNote')}</p>
            <div className="choices">
              {LADDER.map(({ id }) => {
                const a = engine?.realAirlines?.byId.get(id);
                const home = world?.airportById.get(TAKEOVERS[id]!.hubId ?? a?.hubs[0] ?? '');
                return (
                  <button key={id} type="button" className="choice" onClick={() => pickType(id)}>
                    <span className="choice__title newgame__airline">
                      {a && <TailFin primary={a.colors.primary} secondary={a.colors.secondary} size={28} />} {a?.name ?? id}
                    </span>
                    <span className="muted small">{t('newGame.takeoverJobHint', { hub: home?.city ?? '', count: id === 'AUA' ? (a?.registered.length ?? 0) : (a?.fleet.reduce((n, f) => n + f.inService, 0) ?? 0) })}</span>
                  </button>
                );
              })}
            </div>
          </Panel>
            <Panel title={t('newGame.typeGoals')}>
              <div className="choices">
                {GOAL_SCENARIOS.filter((g) => g.kind !== 'sandbox').map((g) => (
                  <button key={g.id} type="button" className="choice" onClick={() => pickType(g.id)}>
                    <span className="choice__title">{t(`goals.name.${g.id}`)}</span>
                    <span className="muted small">{t(`goals.hint.${g.id}`)}</span>
                    {g.years ? <span className="mono small">{t('goals.years', { count: g.years })}</span> : null}
                    <ul className="small newgame__goals">
                      {g.goals.map((x) => (
                        <li key={x.metric}>{goalText(t, x)}</li>
                      ))}
                    </ul>
                  </button>
                ))}
              </div>
            </Panel>
        </>
      )}

      {step === 'year' && (
        <Panel title={t('newGame.era')}>
          <div className="choices choices--years" role="radiogroup" aria-label={t('newGame.era')}>
            {[...YEAR_PRESETS, REAL_AIRLINES_FROM].map((y) => (
              <button key={y} type="button" role="radio" aria-checked={startYear === y} className="choice" onClick={() => setStartYear(y)}>
                <span className="choice__value mono">{y === REAL_AIRLINES_FROM ? t('newGame.today') : y}</span>
                <span className="muted small">{t(`newGame.eraHint.${y}`)}</span>
              </button>
            ))}
          </div>
          <label className="field">
            <span className="field__label">{t('newGame.startYear')}</span>
            <input
              className="input mono"
              type="number"
              min={FIRST_START_YEAR}
              max={REAL_AIRLINES_FROM}
              value={startYear}
              onChange={(e) => {
                const y = Math.round(Number(e.target.value));
                if (y >= FIRST_START_YEAR && y <= REAL_AIRLINES_FROM) setStartYear(y);
              }}
            />
          </label>
          <Note>{historical ? t('newGame.historicalHint') : t('newGame.todayHint')}</Note>
        </Panel>
      )}

      {step === 'hub' && <p className="muted">{t('map.loading')}</p>}

      {step === 'airline' &&
        (takeover ? (
        <Panel title={real?.name ?? takeover.realId}>
          {real ? (
            <>
              <div className="identity">
                <TailFin primary={real.colors.primary} secondary={real.colors.secondary} code={real.iata ?? ''} size={96} />
                <dl className="facts identity__fields">
                  <dt>{t('newGame.takeoverHub')}</dt>
                  <dd>{realHub ? `${realHub.iata} · ${realHub.name}` : '—'}</dd>
                  <dt>{historical ? t('newGame.takeoverFleetPast', { year: startYear }) : t(takeover.job ? 'newGame.takeoverFleetNow' : 'newGame.takeoverFleet')}</dt>
                  <dd>
                    {t('newGame.takeoverFleetValue', { count: fleetCount })}{' '}
                    <span className="muted small">
                      ({[...fleetByType].map(([type, n]) => `${n} × ${typeName(type)}`).join(', ')})
                    </span>
                  </dd>
                  {!historical && (
                    <>
                      <dt>{t(takeover.job ? 'newGame.takeoverOrders' : 'newGame.takeoverComing')}</dt>
                      <dd>{takeover.job ? t('newGame.takeoverOrdersValue', { count: real.fleet.reduce((n, f) => n + f.orders, 0) }) : takeover.incoming.map((x) => `${x.count} × ${typeName(x.typeId)}`).join(', ')}</dd>
                    </>
                  )}
                  <dt>{t('newGame.takeoverRoutes')}</dt>
                  <dd>{t('newGame.takeoverRoutesValue', { count: realRoutes })}</dd>
                  <dt>{t('newGame.takeoverCash')}</dt>
                  <dd className="mono">{takeoverCash ? formatMoney(language, takeoverCash) : '—'}</dd>
                  <dt>{t('newGame.takeoverPartners')}</dt>
                  <dd className="small">{partners.length ? partners.join(', ') : t('newGame.takeoverNoPartners')}</dd>
                </dl>
              </div>
              <Note>
                {takeover.job
                  ? t('newGame.takeoverNotesJob')
                  : takeover.rescueOnly
                  ? t('goals.rescueNotes', { year: startYear })
                  : historical
                    ? t('newGame.takeoverNotesPast', { year: startYear })
                    : t('newGame.takeoverNotes')}
              </Note>
            </>
          ) : (
            <p className="muted">{t('map.loading')}</p>
          )}
        </Panel>
        ) : (
          <>
      <Panel title={t('newGame.identity')}>
        <div className="identity">
          <TailFin primary={colors[0]} secondary={colors[1]} code={iata || '··'} size={96} />
          <div className="identity__fields">
            <label className="field">
              <span className="field__label">{t('newGame.name')}</span>
              <input
                className="input"
                value={name}
                maxLength={40}
                placeholder={t('newGame.namePlaceholder')}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <div className="field-row">
              <label className="field">
                <span className="field__label">{t('newGame.iata')}</span>
                <input
                  className="input mono"
                  value={iata}
                  maxLength={2}
                  autoCapitalize="characters"
                  onChange={(e) => {
                    setCodesEdited(true);
                    setCodes({ icao, iata: e.target.value.toUpperCase() });
                  }}
                />
              </label>
              <label className="field">
                <span className="field__label">{t('newGame.icao')}</span>
                <input
                  className="input mono"
                  value={icao}
                  maxLength={3}
                  autoCapitalize="characters"
                  onChange={(e) => {
                    setCodesEdited(true);
                    setCodes({ iata, icao: e.target.value.toUpperCase() });
                  }}
                />
              </label>
            </div>
            <Note>{t('newGame.codesHint')}</Note>
          </div>
        </div>
        <span className="field__label">{t('newGame.livery')}</span>
        <div className="swatches">
          {LIVERY_PRESETS.map(([a, b]) => (
            <button
              key={a + b}
              type="button"
              className="swatch"
              aria-pressed={colors[0] === a && colors[1] === b}
              aria-label={`${a} / ${b}`}
              onClick={() => setColors([a, b])}
            >
              <TailFin primary={a} secondary={b} size={36} />
            </button>
          ))}
          <label className="colorpick">
            <input type="color" value={colors[0]} onChange={(e) => setColors([e.target.value, colors[1]])} />
            <span className="small">{t('newGame.colorMain')}</span>
          </label>
          <label className="colorpick">
            <input type="color" value={colors[1]} onChange={(e) => setColors([colors[0], e.target.value])} />
            <span className="small">{t('newGame.colorSecond')}</span>
          </label>
        </div>
      </Panel>

      {!goal?.model && (
      <Panel title={t('business.wizardTitle')}>
        <div className="choices" role="radiogroup" aria-label={t('business.wizardTitle')}>
          {MODELS.map((m) => (
            <button key={m} type="button" role="radio" aria-checked={model === m} className="choice" onClick={() => setModel(m)}>
              <span className="choice__title">{t(`business.model.${m}`)}</span>
              <span className="muted small">{t(`business.modelHint.${m}`)}</span>
            </button>
          ))}
        </div>
        <Note>{t('business.wizardNote')}</Note>
      </Panel>
      )}
          </>
        ))}

      {step === 'setup' && (
        <>
      {goal?.kind !== 'sandbox' && (
      <Panel title={t('newGame.capital')}>
        <div className="choices" role="radiogroup" aria-label={t('newGame.capital')}>
          {CAPITAL_OPTIONS_EUR.map((eur, i) => (
            <button
              key={eur}
              type="button"
              role="radio"
              aria-checked={capitalEur === eur}
              className="choice"
              onClick={() => setCapitalEur(eur)}
            >
              <span className="choice__value mono">{formatMoney(language, capitalOf(eur))}</span>
              <span className="choice__title">{t(`newGame.capitalOption.${CAPITAL_KEYS[i]}`)}</span>
              <span className="muted small">{t(`newGame.capitalHint.${CAPITAL_KEYS[i]}`)}</span>
            </button>
          ))}
        </div>
      </Panel>
      )}

      <Panel title={t('newGame.mode')}>
        <span className="field__label">{t('newGame.timeMode')}</span>
        <Segmented
          label={t('newGame.timeMode')}
          value={mode}
          options={[
            // Weekly turns first since 2026-12-28: watching the week, its review and "Play on" belong to them.
            { value: 'weekly', label: t('ops.mode.weekly') },
            { value: 'realtime', label: t('ops.mode.realtime') },
            // The real clock means "today": not for games in the past.
            ...(historical ? [] : [{ value: 'realclock' as const, label: t('ops.mode.realclock') }]),
          ]}
          onChange={setTimeMode}
        />
        <Note>{t(`ops.modeHint.${mode}`)}{mode !== 'realclock' && ` ${t('newGame.modeLater')}`}</Note>
        <span className="field__label">{t('newGame.scheduling')}</span>
        {takeover ? (
          <p className="small">{t('newGame.takeoverScheduling')}</p>
        ) : (
          <>
            <Segmented
              label={t('newGame.scheduling')}
              value={scheduling}
              options={[
                { value: 'simple', label: t('timetable.modeName.simple') },
                { value: 'detailed', label: t('timetable.modeName.detailed') },
              ]}
              onChange={setScheduling}
            />
            <Note>{t(`timetable.modeHint.${scheduling}`)}</Note>
          </>
        )}
        <span className="field__label">{t('newGame.realism')}</span>
        <Segmented
          label={t('newGame.realism')}
          value={realism}
          options={[
            { value: 'realistic', label: t('newGame.realismRealistic') },
            { value: 'hardcore', label: t('newGame.realismHardcore') },
          ]}
          onChange={setRealism}
        />
        <Note>{t(`newGame.realismHint.${realism}`)}</Note>
        <dl className="facts">
          <dt>{t('newGame.scenario')}</dt>
          <dd>{takeover ? t('newGame.takeoverTitle', { name: real?.name ?? takeover.realId }) : t('newGame.scenarioStartup')}</dd>
          <dt>{t('newGame.startDate')}</dt>
          <dd>{mode === 'realclock' ? t('newGame.startDateNow') : formatGameDate(language, takeover && !historical ? new Date() : startDate, false)}</dd>
          <dt>{t('newGame.competitors')}</dt>
          <dd>{historical ? t('newGame.competitorsModelled') : t('newGame.competitorsReal')}</dd>
          <dt>{t('newGame.realism')}</dt>
          <dd>{t(realism === 'hardcore' ? 'newGame.realismHardcore' : 'newGame.realismRealistic')}</dd>
        </dl>
      </Panel>

          {existingGame && <p className="notice notice--error">{t('newGame.replaceWarning')}</p>}
          {error && <p className="form-error text--warning">{t(`errors.${error}`)}</p>}
        </>
      )}
      {nav}
    </div>
  );
}

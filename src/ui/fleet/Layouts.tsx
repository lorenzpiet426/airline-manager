import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getAircraftType } from '../../data/aircraft';
import { cabinCode, refitQuote, standardCabin, stylesFor, validateCabin } from '../../engine/cabins';
import type { CommandError } from '../../engine/commands';
import { priceLevelAt } from '../../engine/era';
import { layoutOf, layoutsOf, layoutStatus, layoutSummary, MAX_LAYOUTS_PER_TYPE } from '../../engine/layouts';
import { headAt } from '../../engine/posts';
import type { Aircraft, Airline, CabinLayout, GameState } from '../../engine/state';
import { sendCommand } from '../../game/store';
import { formatMoney, formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { Panel } from '../components/Panel';
import { unapprovedSeats } from '../../engine/cabinProgramme';
import { programmeHref } from '../product/Programmes';
import { CabinBar } from './CabinBar';
import { CabinDesigner } from './CabinDesigner';

/** Standard cabin layouts per aircraft type (2026-12-08). */
export function LayoutsTab({ game, airline }: { game: GameState; airline: Airline }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const [error, setError] = useState<CommandError | null>(null);
  const [names, setNames] = useState<Record<string, string>>({});
  // A layout being designed on its seat map (2026-12-22): new (no id) or an existing one.
  const [design, setDesign] = useState<{ typeId: string; id?: string; name: string; cabin: CabinLayout } | null>(null);
  const run = (c: Parameters<typeof sendCommand>[0]) => void sendCommand(c).then((r) => setError(r.ok ? null : r.error));
  const head = headAt(airline, 'product');
  const rows = layoutSummary(game, airline);
  return (
    <>
      <Panel title={t('layouts.title')} code="CABIN" className="panel--wide">
        <p className="small muted">{t('layouts.intro', { max: MAX_LAYOUTS_PER_TYPE })}</p>
        <p className="small">{head ? t('layouts.head', { name: head.name, skill: head.skill }) : t('layouts.noHead')}</p>
        {error && <p className="notice notice--error">{t(`errors.${error}`)}</p>}
      </Panel>
      {rows.length === 0 && <p className="muted">{t('layouts.noFleet')}</p>}
      {rows.map((row) => {
        const type = getAircraftType(row.typeId);
        const fleet = Object.values(game.aircraft).filter((a) => a.airlineId === airline.id && a.typeId === row.typeId);
        const existing = new Set(row.layouts.map((l) => JSON.stringify(l.cabin)));
        // Quick starts: the type's usual layouts and the cabins its aircraft have now.
        const presets = [
          ...stylesFor(type).map((s) => ({ key: s, label: t(`layouts.short.${s}`), cabin: standardCabin(type, s) })),
          ...[...new Map(fleet.map((a) => [JSON.stringify(a.cabin), a.cabin])).values()].map((c) => ({ key: cabinCode(c), label: cabinCode(c), cabin: c })),
        ].filter((p) => !existing.has(JSON.stringify(p.cabin)));
        const name = names[row.typeId] ?? '';
        if (design && design.typeId === row.typeId) {
          const problem = validateCabin(type, design.cabin);
          return (
            <Panel key={row.typeId} title={type.name} code={row.typeId} className="panel--wide">
              <label className="field">
                <span className="field__label">{t('layouts.newName')}</span>
                <input className="input" value={design.name} maxLength={30} placeholder={t('layouts.namePlaceholder', { type: type.name })} onChange={(e) => setDesign({ ...design, name: e.target.value })} />
              </label>
              <CabinDesigner type={type} cabin={design.cabin} onChange={(cabin) => setDesign({ ...design, cabin })} />
              {problem && <p className="notice notice--error">{t(`errors.${problem}`)}</p>}
              <div className="button-row">
                <button
                  type="button"
                  className="button button--primary"
                  disabled={!!problem}
                  onClick={() =>
                    void sendCommand({ type: 'SetLayout', airlineId: airline.id, payload: { ...(design.id ? { id: design.id } : {}), typeId: row.typeId, name: (design.name.trim() || `${type.name} ${cabinCode(design.cabin)}`).slice(0, 30), cabin: design.cabin } }).then((r) => {
                      setError(r.ok ? null : r.error);
                      if (r.ok) setDesign(null);
                    })
                  }
                >
                  {t(design.id ? 'layouts.saveChanges' : 'layouts.saveNew')}
                </button>
                <button type="button" className="button" onClick={() => setDesign(null)}>
                  {t('cabin.cancel')}
                </button>
              </div>
              {design.id && <p className="small muted">{t('layouts.editNote')}</p>}
            </Panel>
          );
        }
        return (
          <Panel key={row.typeId} title={type.name} code={row.typeId} className="panel--wide">
            {row.layouts.length ? (
              <ul className="plain-list">
                {row.layouts.map((l) => (
                  <li key={l.id} className="layout-row">
                    <strong>{l.name}</strong> <span className="mono small">{cabinCode(l.cabin)}</span>
                    <CabinBar type={type} cabin={l.cabin} compact />
                    <span className="small muted">{t('layouts.count', { standard: l.standard, aircraft: l.aircraft })}</span>{' '}
                    {fleet.some((a) => a.status === 'active') && unapprovedSeats(game, airline, row.typeId, l.cabin).length > 0 && (
                      <p className="small text--caution">
                        {t('cabinProg.needs')} <a href={programmeHref('seats', row.typeId, l.id)}>{t('cabinProg.plan')}</a>
                      </p>
                    )}
                    <button type="button" className="button button--small" onClick={() => setDesign({ typeId: row.typeId, id: l.id, name: l.name, cabin: l.cabin })}>
                      {t('layouts.edit')}
                    </button>
                    <button type="button" className="button button--small" onClick={() => window.confirm(t('layouts.removeConfirm', { name: l.name })) && run({ type: 'RemoveLayout', airlineId: airline.id, payload: { id: l.id } })}>
                      {t('layouts.remove')}
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="small muted">{t('layouts.none')}</p>
            )}
            {row.none > 0 && <p className="small text--caution">{t('layouts.without', { count: row.none })}</p>}
            {row.layouts.length < MAX_LAYOUTS_PER_TYPE && presets.length > 0 && (
              <div className="field-row">
                <label className="field">
                  <span className="field__label">{t('layouts.newName')}</span>
                  <input className="input" value={name} maxLength={30} placeholder={t('layouts.namePlaceholder', { type: type.name })} onChange={(e) => setNames({ ...names, [row.typeId]: e.target.value })} />
                </label>
                <div className="button-row">
                  {presets.slice(0, 6).map((p) => (
                    <button
                      key={p.key}
                      type="button"
                      className="button button--small"
                      title={cabinCode(p.cabin)}
                      onClick={() => run({ type: 'SetLayout', airlineId: airline.id, payload: { typeId: row.typeId, name: (name || `${type.name} ${p.label}`).slice(0, 30), cabin: p.cabin } })}
                    >
                      {t('layouts.add', { label: p.label })}
                    </button>
                  ))}
                </div>
              </div>
            )}
            {row.layouts.length < MAX_LAYOUTS_PER_TYPE && (
              <button type="button" className="button button--small" onClick={() => setDesign({ typeId: row.typeId, name, cabin: fleet[0]?.cabin ?? standardCabin(type, stylesFor(type)[0]!) })}>
                {t('layouts.design')}
              </button>
            )}
            <p className="small muted">{formatNumber(language, fleet.length)} {t('layouts.aircraftOfType')}</p>
          </Panel>
        );
      })}
    </>
  );
}

/** On a fleet card: the aircraft's layout, and choosing one (refit now or with the next heavy check). */
export function AircraftLayout({ game, airline, aircraft }: { game: GameState; airline: Airline; aircraft: Aircraft }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const [error, setError] = useState<CommandError | null>(null);
  const layouts = layoutsOf(airline, aircraft.typeId);
  const current = layoutOf(airline, aircraft);
  const status = layoutStatus(airline, aircraft);
  const [choice, setChoice] = useState(current?.id ?? layouts[0]?.id ?? '');
  if (!layouts.length) return null;
  const target = layouts.find((l) => l.id === choice);
  const quote = target ? refitQuote(getAircraftType(aircraft.typeId), aircraft.cabin, target.cabin, priceLevelAt(game.time)) : null;
  const k = (game.fx[airline.currency] ?? 1) / (game.fx.USD ?? 1);
  const run = (when: 'now' | 'atCheck') => void sendCommand({ type: 'AssignLayout', airlineId: airline.id, payload: { aircraftId: aircraft.id, layoutId: choice, when } }).then((r) => setError(r.ok ? null : r.error));
  return (
    <div className="small">
      <span className="field__label">{t('layouts.layout')}</span>{' '}
      {status === 'standard' ? (
        <span className="chip chip--small chip--normal">{current!.name}</span>
      ) : aircraft.refitAtCheck ? (
        <span className="chip chip--small chip--planned">{t('layouts.atNextCheck', { name: current?.name ?? '' })}</span>
      ) : (
        <span className="chip chip--small chip--caution">{t('layouts.nonStandard')}</span>
      )}
      {status !== 'standard' && !aircraft.refitAtCheck && (
        <div className="field-row">
          <select className="input" value={choice} onChange={(e) => setChoice(e.target.value)}>
            {layouts.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name} · {cabinCode(l.cabin)}
              </option>
            ))}
          </select>
          {aircraft.status === 'delivering' ? (
            <button type="button" className="button button--small" onClick={() => run('now')}>
              {t('layouts.beforeDelivery')}
            </button>
          ) : target && unapprovedSeats(game, airline, aircraft.typeId, target.cabin).length ? (
            <a className="button button--small" href={programmeHref('seats', aircraft.typeId, target.id)}>
              {t('cabinProg.plan')}
            </a>
          ) : (
            <>
              <button type="button" className="button button--small" onClick={() => run('atCheck')}>
                {t('layouts.withCheck')}
              </button>
              <button type="button" className="button button--small" onClick={() => run('now')}>
                {t('layouts.now', { days: quote?.days ?? 0, cost: formatMoney(language, { amount: Math.round((quote?.costUsd ?? 0) * k), currency: airline.currency }) })}
              </button>
            </>
          )}
        </div>
      )}
      {error && <p className="notice notice--error">{t(`errors.${error}`)}</p>}
    </div>
  );
}

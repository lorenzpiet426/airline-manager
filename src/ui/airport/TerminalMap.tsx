// The station from above (2026-12-29): your gates, stands, parking and hangars with your aircraft at one minute of the week.
import { memo, type KeyboardEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { Stand } from '../../engine/apron';
import { AircraftTop, type TopPaint } from './AircraftTop';
import type { Spot, TerminalPlan } from './plan';

export type Picked = { kind: 'spot'; place: Spot['place']; no: number } | { kind: 'lounge' } | { kind: 'hangar'; index: number };
export const samePick = (a: Picked | null, b: Picked): boolean => JSON.stringify(a) === JSON.stringify(b);

export interface Standing {
  stand: Stand;
  typeId: string;
  paint: TopPaint;
  /** Where it flies next (airport code). */
  next?: string;
}

const Plane = memo(AircraftTop);

/** Another airline's aircraft at one of its gates (modelled). */
export interface Visitor {
  name: string;
  typeId: string;
  paint: TopPaint;
}

export function TerminalMap({ plan, standing, others, picked, onPick, label, siteLabels }: { plan: TerminalPlan; standing: Map<string, Standing>; others: Map<number, Visitor>; picked: Picked | null; onPick: (p: Picked) => void; label: string; siteLabels: string[] }) {
  const { t } = useTranslation();
  const press = (p: Picked) => ({
    role: 'button',
    tabIndex: 0,
    onClick: () => onPick(p),
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      onPick(p);
    },
  });
  const { terminal: b, lounge } = plan;
  return (
    <svg viewBox={`0 0 ${plan.width} ${Math.ceil(plan.height)}`} className="apron" role="group" aria-label={label}>
      <rect width={plan.width} height={plan.height} className="apron__ground" />
      <rect x={b.x} y={b.y} width={b.w} height={b.h} rx={3} className="apron__building" />
      {plan.piers.map((p, i) => (
        <rect key={i} x={p.x} y={p.y} width={p.w} height={p.h} rx={3} className={`apron__building${p.own ? ' apron__building--own' : ''}`} />
      ))}
      {plan.sites.map((s) => (
        <g key={`site${s.index}`}>
          <rect x={s.x} y={s.y} width={s.w} height={s.h} rx={3} className="apron__site" />
          <text x={s.x + s.w / 2} y={s.y + s.h / 2 + 4} textAnchor="middle" className="apron__zone">
            {siteLabels[s.index]}
          </text>
        </g>
      ))}
      {plan.piers.length > 0 && (
        <text transform={`translate(${b.x + b.w / 2 + 4} ${b.y + b.h - 10}) rotate(-90)`} className="apron__zone">
          {t('station.terminal')}
        </text>
      )}
      {plan.zones.map((z) => (
        <text key={z.kind} x={12} y={z.y} className="apron__zone">
          {t(`station.zone.${z.kind}`)}
        </text>
      ))}
      {plan.cargo && (
        <g>
          <rect x={plan.cargo.x} y={plan.cargo.y} width={plan.cargo.w} height={plan.cargo.h} rx={2} className="apron__hangar" />
          {Array.from({ length: Math.floor(plan.cargo.w / 14) - 1 }, (_, i) => (
            <rect key={i} x={plan.cargo!.x + 10 + i * 14} y={plan.cargo!.y + plan.cargo!.h - 9} width={8} height={9} className="apron__door" />
          ))}
        </g>
      )}
      {plan.hangars.map((h) => {
        const on = samePick(picked, { kind: 'hangar', index: h.index });
        return (
          <g key={h.index} className={`apron__spot${on ? ' apron__spot--on' : ''}`} aria-label={t('station.hangar')} {...press({ kind: 'hangar', index: h.index })}>
            <rect x={h.x} y={h.y} width={h.w} height={h.h} rx={2} className="apron__hangar" />
            {Array.from({ length: h.bays }, (_, bay) => standing.get(`hangar|${bay}`)).map((x, bay) => h.index === 0 && x && (
              <g key={bay} transform={`translate(${h.x + ((bay + 0.5) * h.w) / h.bays} ${h.y + 4})`} opacity={0.8}>
                <Plane typeId={x.typeId} {...x.paint} />
              </g>
            ))}
          </g>
        );
      })}
      {plan.spots.map((s) => {
        const here = s.owner === 'mine' ? standing.get(`${s.place}|${s.no}`) : undefined;
        const visitor = s.owner === 'other' ? others.get(s.no) : undefined;
        const plane = here ?? visitor;
        const me: Picked = { kind: 'spot', place: s.place, no: s.no };
        const top = s.up ? s.y : s.y - s.d;
        const pressable = (s.owner !== 'other' || !!visitor) && (s.place !== 'parked' || !!here);
        const name = s.place === 'contact' ? String(s.no + 1) : s.place === 'remote' ? `R${s.no + 1}` : '';
        return (
          <g
            key={`${s.place}${s.no}`}
            className={`apron__spot apron__spot--${s.owner}${samePick(picked, me) ? ' apron__spot--on' : ''}`}
            {...(pressable ? { ...press(me), 'aria-label': `${t(`station.place.${s.place}`)} ${name}` } : {})}
          >
            <rect x={s.x - s.w / 2 + 1} y={top + 1} width={s.w - 2} height={s.d - 2} rx={2} className="apron__box" />
            {s.place === 'contact' && s.owner !== 'free' && <line x1={s.x + (s.up ? -7 : 7)} x2={s.x + (s.up ? -4 : 4)} y1={s.y} y2={s.y + (s.up ? 9 : -9)} className="apron__bridge" />}
            {plane && (
              <g transform={`translate(${s.x} ${s.y + (s.up ? 3 : -3)})${s.up ? '' : ' rotate(180)'}`}>
                <Plane typeId={plane.typeId} {...plane.paint} />
              </g>
            )}
            {name && (
              <text x={s.place === 'contact' ? s.x : s.x - s.w / 2 + 4} y={s.place === 'contact' ? (s.up ? s.y - 3 : s.y + 10) : s.y + 10} className="apron__no" textAnchor={s.place === 'contact' ? 'middle' : 'start'}>
                {name}
              </text>
            )}
            {s.owner === 'free' && (
              <text x={s.x} y={top + s.d / 2 + 4} className="apron__plus" textAnchor="middle">
                +
              </text>
            )}
            {here?.next && s.place !== 'parked' && (
              <text x={s.x + s.w / 2 - 3} y={s.up ? s.y + s.d - 4 : s.y - s.d + 10} className="apron__to" textAnchor="end">
                {here.next}
              </text>
            )}
          </g>
        );
      })}
      {lounge && (
        <g className={`apron__spot${picked?.kind === 'lounge' ? ' apron__spot--on' : ''}`} aria-label={t('hub.lounge')} {...press({ kind: 'lounge' })}>
          <rect x={lounge.x} y={lounge.y} width={lounge.w} height={lounge.h} rx={2} className="apron__lounge" />
          <text x={lounge.x + lounge.w / 2} y={lounge.y + lounge.h / 2 + 3} textAnchor="middle" className="apron__room">
            {t('station.loungeShort')}
          </text>
        </g>
      )}
    </svg>
  );
}

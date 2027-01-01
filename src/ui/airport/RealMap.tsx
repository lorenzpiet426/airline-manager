// The airport as it really is (2027-01-01, OpenStreetMap): runways, taxiways, terminals and stands from above, with your
// aircraft at your gates. Drag to move, wheel, pinch or buttons to zoom.
import { memo, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { LAYOUTS } from '../../data/layoutAirports';
import type { AirportLayout, LayoutStand } from '../../data/layoutTypes';
import { useWidth } from '../charts/useWidth';
import { AircraftTop } from './AircraftTop';
import { spotPath, type RealPlan, type Rect } from './realPlan';
import { samePick, type Picked, type Standing, type Visitor } from './TerminalMap';

const Plane = memo(AircraftTop);
const path = (l: number[], close = false) => {
  let d = '';
  for (let i = 0; i < l.length; i += 2) d += `${i ? 'L' : 'M'}${l[i]} ${l[i + 1]}`;
  return close ? `${d}Z` : d;
};
const middle = (ring: number[]) => {
  let [x, y] = [0, 0];
  for (let i = 0; i < ring.length; i += 2) [x, y] = [x + ring[i]!, y + ring[i + 1]!];
  return { x: (x * 2) / ring.length, y: (y * 2) / ring.length };
};

/** What never changes: drawn once. */
const Ground = memo(function Ground({ layout }: { layout: AirportLayout }) {
  return (
    <>
      <path d={layout.field.map((r) => path(r, true)).join('')} className="field__grass" />
      <path d={layout.aprons.map((r) => path(r, true)).join('')} className="field__apron" />
      {layout.taxi.map((l, i) => (
        <path key={i} d={path(l)} className="field__taxi" />
      ))}
      {layout.runways.map((r, i) => (
        <path key={i} d={path(r.line)} strokeWidth={Math.max(45, r.w)} className="field__runway" />
      ))}
      <path d={layout.taxi.map((l) => path(l)).join('')} className="field__line" />
      {layout.runways.map((r, i) => (
        <path key={i} d={path(r.line)} className="field__centre" />
      ))}
      <path d={layout.hangars.map((r) => path(r, true)).join('')} className="field__hangar" />
      {layout.bridges.map((b, i) => (
        <path key={i} d={path(b)} className="field__bridge" />
      ))}
      {layout.terminals.map((r, i) => (
        <path key={i} d={path(r.ring, true)} className="apron__building" vectorEffect="non-scaling-stroke" />
      ))}
    </>
  );
});
const Idle = memo(function Idle({ stands }: { stands: LayoutStand[] }) {
  return <path d={stands.map((s) => spotPath({ x: s.x, y: s.y, h: s.h })).join('')} className="field__idle" />;
});

const LEAST = 220;

export function RealMap({ layout, plan, standing, others, picked, onPick, label, siteLabels }: { layout: AirportLayout; plan: RealPlan; standing: Map<string, Standing>; others: Map<number, Visitor>; picked: Picked | null; onPick: (p: Picked) => void; label: string; siteLabels: string[] }) {
  const { t } = useTranslation();
  const [box, width] = useWidth<HTMLDivElement>(900);
  const height = Math.round(Math.min(620, Math.max(360, width * 0.66)));
  const fit = (r: Rect) => {
    const w = Math.max(LEAST, r.w, (r.h * width) / height);
    return { x: r.x + r.w / 2, y: r.y + r.h / 2, w };
  };
  const all: Rect = { x: -layout.size[0] / 2, y: -layout.size[1] / 2, w: layout.size[0], h: layout.size[1] };
  const most = fit(all).w * 1.1;
  /** Middle and width of what is shown, metres; null = your gates. */
  const [chosen, setView] = useState<{ x: number; y: number; w: number } | null>(null);
  const start = fit(plan.home);
  const view = chosen ?? { ...start, w: Math.max(Math.min(460, width * 0.9), start.w) };
  const k = view.w / width;
  const h = height * k;
  const now = useRef({ view, k });
  now.current = { view, k };

  const clamp = (v: { x: number; y: number; w: number }) => ({ w: Math.min(most, Math.max(LEAST, v.w)), x: Math.min(all.x + all.w, Math.max(all.x, v.x)), y: Math.min(all.y + all.h, Math.max(all.y, v.y)) });
  /** Zooms by a factor; the point (pixels from the middle) stays where it is. */
  const zoom = (factor: number, px = 0, py = 0) => {
    const { view: v, k: scale } = now.current;
    const w = Math.min(most, Math.max(LEAST, v.w * factor));
    const move = scale * (1 - w / v.w);
    setView(clamp({ x: v.x + px * move, y: v.y + py * move, w }));
  };

  const svg = useRef<SVGSVGElement>(null);
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  useEffect(() => {
    // (Its own listener: React's can't keep the page from scrolling.)
    const el = svg.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return;
      e.preventDefault();
      const r = el.getBoundingClientRect();
      zoomRef.current(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.008), e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2);
    };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, []);

  const fingers = useRef(new Map<number, { x: number; y: number }>());
  const drag = useRef({ moved: 0 });
  const down = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button) return;
    if (!fingers.current.size) drag.current.moved = 0;
    fingers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const move = (e: PointerEvent<SVGSVGElement>) => {
    const was = fingers.current.get(e.pointerId);
    if (!was) return;
    const is = { x: e.clientX, y: e.clientY };
    drag.current.moved += Math.hypot(is.x - was.x, is.y - was.y);
    if (drag.current.moved < 6) return;
    if (!e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.setPointerCapture(e.pointerId);
    const other = [...fingers.current].find(([id]) => id !== e.pointerId)?.[1];
    fingers.current.set(e.pointerId, is);
    const { view: v, k: scale } = now.current;
    if (other) {
      const r = e.currentTarget.getBoundingClientRect();
      const factor = Math.hypot(was.x - other.x, was.y - other.y) / Math.max(20, Math.hypot(is.x - other.x, is.y - other.y));
      zoom(factor, (is.x + other.x) / 2 - r.left - r.width / 2, (is.y + other.y) / 2 - r.top - r.height / 2);
    } else setView(clamp({ ...v, x: v.x - (is.x - was.x) * scale, y: v.y - (is.y - was.y) * scale }));
  };
  const up = (e: PointerEvent) => fingers.current.delete(e.pointerId);

  const press = (p: Picked) => ({
    role: 'button',
    tabIndex: 0,
    onClick: () => drag.current.moved < 6 && onPick(p),
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key !== 'Enter' && e.key !== ' ') return;
      e.preventDefault();
      onPick(p);
    },
  });
  const size = (px: number) => ({ fontSize: px * k });
  const [x0, y0] = [view.x - view.w / 2, view.y - h / 2];
  const seen = (s: { x: number; y: number }) => s.x > x0 - 90 && s.x < x0 + view.w + 90 && s.y > y0 - 90 && s.y < y0 + h + 90;
  const close = k < 1.1;
  const bar = [1000, 500, 200, 100, 50, 20].find((m) => m / k <= 120) ?? 20;
  const names =
    k > 1.1
      ? LAYOUTS[layout.id]!.terminals.flatMap((u, i) => {
          const at = plan.spots.filter((s) => s.terminal === i && s.place === 'contact');
          return at.length ? [{ name: u.name, ...middle(at.flatMap((s) => [s.x, s.y])) }] : [];
        })
      : [];
  // The lounge's sign goes below a terminal's name when they would lie on each other.
  const beside = plan.lounge && names.find((n) => Math.abs(n.x - plan.lounge!.x) < 70 * k && Math.abs(n.y - plan.lounge!.y) < 20 * k);
  const lounge = plan.lounge && { x: plan.lounge.x, y: beside ? beside.y + 16 * k : plan.lounge.y };
  const rect = (r: Rect, className: string) => <rect x={r.x} y={r.y} width={r.w} height={r.h} rx={3} className={className} vectorEffect="non-scaling-stroke" />;

  return (
    <div className="field" ref={box}>
      <svg ref={svg} viewBox={`${x0} ${y0} ${view.w} ${h}`} width={width} height={height} className="apron field__map" role="group" aria-label={label} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onPointerLeave={(e) => e.pointerType === 'mouse' && !e.currentTarget.hasPointerCapture(e.pointerId) && up(e)}>
        <rect x={x0} y={y0} width={view.w} height={h} className="field__outside" />
        <Ground layout={layout} />
        {k < 3 && <Idle stands={plan.idle} />}
        {plan.piers.map((p, i) => (
          <g key={i}>{rect(p, 'apron__building apron__building--own')}</g>
        ))}
        {plan.sites.map((s) => (
          <g key={`site${s.index}`}>
            {rect(s, 'apron__site')}
            {k < 2 && (
              <text x={s.x + s.w / 2} y={s.y + s.h / 2} textAnchor="middle" className="field__name" style={size(11)}>
                {siteLabels[s.index]}
              </text>
            )}
          </g>
        ))}
        {plan.cargo && rect(plan.cargo, 'apron__hangar')}
        {plan.hangars.map((g) => (
          <g key={`hangar${g.index}`} className={`apron__spot${samePick(picked, { kind: 'hangar', index: g.index }) ? ' apron__spot--on' : ''}`} aria-label={t('station.hangar')} {...press({ kind: 'hangar', index: g.index })}>
            {g.ring ? <path d={path(g.ring, true)} className="apron__hangar field__mine" vectorEffect="non-scaling-stroke" /> : g.rect && rect(g.rect, 'apron__hangar field__mine')}
          </g>
        ))}
        {plan.spots.filter(seen).map((s) => {
          const here = s.owner === 'mine' ? standing.get(`${s.place}|${s.no}`) : undefined;
          const visitor = s.owner === 'other' ? others.get(s.no) : undefined;
          const plane = here ?? visitor;
          const me: Picked = { kind: 'spot', place: s.place, no: s.no };
          const pressable = (s.owner !== 'other' || !!visitor) && (s.place !== 'parked' || !!here);
          const rad = (s.h * Math.PI) / 180;
          // The number ahead of the nose, the destination behind the tail.
          const ahead = (m: number) => ({ x: s.x + Math.cos(rad) * m, y: s.y + Math.sin(rad) * m });
          const [front, back] = [ahead(6 * k + 2), ahead(-(s.wide ? 74 : 46) - 6 * k)];
          return (
            <g key={`${s.place}${s.no}`} className={`apron__spot apron__spot--${s.owner}${samePick(picked, me) ? ' apron__spot--on' : ''}`} {...(pressable ? { ...press(me), 'aria-label': `${t(`station.place.${s.place}`)} ${s.ref}` } : {})}>
              <path d={spotPath(s)} className="apron__box" vectorEffect="non-scaling-stroke" />
              {plane && (
                <g transform={`translate(${s.x} ${s.y}) rotate(${s.h + 90})`}>
                  <Plane typeId={plane.typeId} {...plane.paint} />
                </g>
              )}
              {close && (s.owner !== 'other' || k < 0.6) && (
                <text {...front} dominantBaseline="middle" textAnchor="middle" className="apron__no" style={size(9)}>
                  {s.ref.startsWith('?') ? (s.gate ?? '') : s.ref}
                </text>
              )}
              {s.owner === 'free' && k < 2 && (
                <text {...ahead(-20)} dominantBaseline="central" textAnchor="middle" className="apron__plus" style={size(15)}>
                  +
                </text>
              )}
              {close && here?.next && s.place !== 'parked' && (
                <text {...back} dominantBaseline="middle" textAnchor="middle" className="apron__to" style={size(10)}>
                  {here.next}
                </text>
              )}
            </g>
          );
        })}
        {lounge && k < 2.5 && (
          <g className={`apron__spot${picked?.kind === 'lounge' ? ' apron__spot--on' : ''}`} aria-label={t('hub.lounge')} {...press({ kind: 'lounge' })}>
            <rect x={lounge.x - 27 * k} y={lounge.y - 8 * k} width={54 * k} height={16 * k} rx={3 * k} className="apron__lounge" />
            <text x={lounge.x} y={lounge.y} dominantBaseline="central" textAnchor="middle" className="apron__room" style={size(10)}>
              {t('station.loungeShort')}
            </text>
          </g>
        )}
        {names.map((n) => (
          <text key={n.name} x={n.x} y={n.y} textAnchor="middle" className="field__name" style={size(12)}>
            {n.name}
          </text>
        ))}
        {k > 0.9 &&
          layout.runways.map((r, i) => {
            const [a, b] = [r.line, r.line.slice(-2)];
            if (Math.hypot(b[0]! - a[0]!, b[1]! - a[1]!) < 800) return null;
            return (
              <text key={i} x={(a[0]! + b[0]!) / 2} y={(a[1]! + b[1]!) / 2} dominantBaseline="central" textAnchor="middle" className="field__name field__name--runway" style={size(12)}>
                {r.ref}
              </text>
            );
          })}
      </svg>
      <div className="field__tools">
        <button type="button" className="button button--small" aria-label={t('station.zoomIn')} onClick={() => zoom(1 / 1.5)}>
          +
        </button>
        <button type="button" className="button button--small" aria-label={t('station.zoomOut')} onClick={() => zoom(1.5)}>
          −
        </button>
        <button type="button" className="button button--small" onClick={() => setView(null)}>
          {t('station.myGates')}
        </button>
        <button type="button" className="button button--small" onClick={() => setView(fit(all))}>
          {t('station.whole')}
        </button>
      </div>
      <div className="field__scale small">
        <span style={{ width: `${bar / k}px` }} />
        {`${bar} m · © OpenStreetMap`}
      </div>
    </div>
  );
}

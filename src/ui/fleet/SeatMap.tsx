// The seat map (2026-12-22): the cabin seen from above, nose on the left — seats in each class's arrangement, aisles,
// row numbers, galleys (G), toilets (WC), class dividers, doors and exits, and the space left at the back. In the
// editor a class can be tapped to edit it and the border behind it dragged a row at a time; on a flight page the seats
// sold are coloured.
import { useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import type { AircraftType } from '../../data/aircraft';
import { seatMap, rowsFree, type SeatRow } from '../../engine/seatMap';
import type { CabinClass, CabinLayout, SeatProduct } from '../../engine/state';

/** Pixels per inch of cabin length, and the size of an economy seat across. */
const S = 0.55;
const SEAT = 13;
const AISLE = 12;
const NOSE = 46;
const TAIL = 56;
const TOP = 16;
const WALL = 5;

/** How deep each product's seat is (inches), drawn inside its pitch. */
const DEPTH: Record<SeatProduct, number> = { economy: 24, euro: 24, premium: 30, recliner: 38, angled: 52, flat: 70, suite: 76, slim: 21, couch: 24, cradle: 34, flatClose: 70, door: 72 };

/** A stable pseudo-random order of a class's seats, so sold seats look scattered the same way every time. */
const scatter = (n: number, seed: string) => {
  const key = (i: number) => {
    let h = 2166136261;
    for (const c of `${seed}|${i}`) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
    return h >>> 0;
  };
  return [...Array(n).keys()].sort((a, b) => key(a) - key(b));
};

export function SeatMap({
  type,
  cabin,
  selected,
  onSelect,
  onBorder,
  sold,
  seed = '',
  mark,
}: {
  type: AircraftType;
  cabin: CabinLayout;
  selected?: CabinClass | null;
  onSelect?: (cls: CabinClass) => void;
  /** Dragging the border behind a class: its new number of rows. */
  onBorder?: (cls: CabinClass, rows: number) => void;
  /** Seats sold per class (a flight's bookings): those seats are coloured, the rest left empty. */
  sold?: Partial<Record<CabinClass, number>>;
  seed?: string;
  /** One seat shown in the accent colour (a passenger's), the others pale. */
  mark?: { row: number; at: number };
}) {
  const { t } = useTranslation();
  const geo = seatMap(type, cabin);
  const svgRef = useRef<SVGSVGElement>(null);
  const [drag, setDrag] = useState<{ cls: CabinClass; x0: number; rows0: number; pitch: number } | null>(null);
  if (type.payloadT !== undefined) return null;

  const inner = geo.economyAbreast * SEAT + geo.aisles * AISLE;
  const cabinEnd = Math.max(geo.lengthIn, geo.lengthIn - geo.freeIn);
  const width = NOSE + (geo.frontIn + cabinEnd + geo.rearIn) * S + TAIL;
  const height = TOP + inner + 2 * WALL + 6;
  const X = (inches: number) => NOSE + (geo.frontIn + inches) * S;
  const top = TOP + WALL;
  const bottom = top + inner;
  const mid = (top + bottom) / 2;

  // Which seats of each class are sold: spread over the class in a stable order.
  const soldSet = new Map<CabinClass, Set<number>>();
  if (sold) {
    for (const s of geo.sections) {
      const order = scatter(s.seats, `${seed}|${s.cls}`);
      soldSet.set(s.cls, new Set(order.slice(0, Math.round(Math.min(s.seats, sold[s.cls] ?? 0)))));
    }
  }
  const seatIndex = new Map<CabinClass, number>();

  const drawRow = (r: SeatRow) => {
    const positions = r.groups.reduce((a, b) => a + b, 0);
    const aisles = r.groups.length - 1;
    const w = (inner - aisles * AISLE) / positions;
    const depth = Math.min(r.pitch * S * 0.86, DEPTH[r.product] * S);
    const x = X(r.y) + (r.pitch * S - depth) / 2;
    const backW = r.product === 'slim' ? Math.max(1.5, depth * 0.12) : Math.max(2, depth * 0.22);
    const out = [];
    let pos = 0;
    let left = r.seats;
    let yy = top;
    for (let g = 0; g < r.groups.length; g++) {
      for (let k = 0; k < r.groups[g]!; k++, pos++) {
        const y0 = yy + k * w;
        const blocked = r.blocked.includes(pos);
        if (!blocked && left <= 0) continue;
        if (!blocked) left--;
        const idx = blocked ? -1 : (seatIndex.set(r.cls, (seatIndex.get(r.cls) ?? -1) + 1), seatIndex.get(r.cls)!);
        const marked = mark?.row === r.row && mark.at === pos;
        const taken = mark ? marked : !sold || (idx >= 0 && soldSet.get(r.cls)?.has(idx));
        out.push(
          <g key={`${r.row}-${pos}`} className={`seatmap__seat${blocked ? ' seatmap__seat--blocked' : ''}${taken ? '' : ' seatmap__seat--free'}${marked ? ' seatmap__seat--mark' : ''}`}>
            {r.product === 'door' && <rect x={x - 2} y={y0} width={depth + 4} height={w} rx={2} className="seatmap__shell" />}
            {r.product === 'couch' && <rect x={x - Math.min(5, (r.pitch * S - depth) / 2)} y={y0 + 2} width={Math.min(5, (r.pitch * S - depth) / 2)} height={w - 4} rx={1} className={`seatmap__legrest cls-fill--${r.cls}`} />}
            <rect x={x} y={y0 + 1} width={depth} height={w - 2} rx={Math.min(3, w / 4)} className={`seatmap__cushion cls-fill--${r.cls}`} />
            <rect x={x + depth - backW} y={y0 + 1} width={backW} height={w - 2} rx={1.5} className="seatmap__back" />
          </g>,
        );
      }
      yy += r.groups[g]! * w + AISLE;
    }
    return out;
  };

  const rowPx = Math.min(...geo.rows.map((r) => r.pitch * S), 99);
  const labelEvery = rowPx >= 11 ? 1 : rowPx >= 7 ? 2 : 5;

  // Dragging a class border: rows follow the pointer a pitch at a time.
  const pointX = (e: PointerEvent) => {
    const box = svgRef.current?.getBoundingClientRect();
    return box ? ((e.clientX - box.left) / box.width) * width : 0;
  };
  const start = (e: PointerEvent, cls: CabinClass, rows: number, pitch: number) => {
    if (!onBorder) return;
    e.stopPropagation();
    (e.target as Element).setPointerCapture?.(e.pointerId);
    setDrag({ cls, x0: pointX(e), rows0: rows, pitch });
  };
  const move = (e: PointerEvent) => {
    if (!drag || !onBorder) return;
    const rows = Math.max(1, drag.rows0 + Math.round((pointX(e) - drag.x0) / (drag.pitch * S)));
    const now = geo.sections.find((s) => s.cls === drag.cls)?.rows;
    if (rows !== now) onBorder(drag.cls, rows);
  };
  const key = (e: KeyboardEvent, cls: CabinClass, rows: number) => {
    if (!onBorder) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') (e.preventDefault(), onBorder(cls, rows + 1));
    if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') (e.preventDefault(), onBorder(cls, Math.max(1, rows - 1)));
  };

  const label = geo.sections.map((s) => `${t(`cabin.class.${s.cls}`)} ${s.seats}`).join(', ');
  const freeRows = geo.sections.length ? rowsFree(geo, geo.sections[geo.sections.length - 1]!.pitch) : 0;
  const nose = `M ${X(-geo.frontIn)} ${top - WALL} L ${X(-geo.frontIn) - NOSE * 0.35} ${top - WALL + 2} Q ${2} ${mid} ${X(-geo.frontIn) - NOSE * 0.35} ${bottom + WALL - 2} L ${X(-geo.frontIn)} ${bottom + WALL}`;
  const tailX = X(cabinEnd + geo.rearIn);
  const tail = `M ${tailX} ${top - WALL} L ${tailX + TAIL * 0.7} ${top + inner * 0.18} L ${width - 2} ${mid - 3} L ${width - 2} ${mid + 3} L ${tailX + TAIL * 0.7} ${bottom - inner * 0.1} L ${tailX} ${bottom + WALL}`;

  return (
    <div className="seatmap" onPointerMove={move} onPointerUp={() => setDrag(null)} onPointerCancel={() => setDrag(null)}>
      <svg ref={svgRef} style={{ width: `max(100%, ${Math.round(width)}px)`, maxWidth: `${Math.round(width * 1.6)}px` }} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={t('seatmap.label', { type: type.name, layout: label })} className={drag ? 'seatmap--dragging' : ''}>
        {/* Fuselage */}
        <path d={nose} className="seatmap__hull" />
        <rect x={X(-geo.frontIn)} y={top - WALL} width={(geo.frontIn + cabinEnd + geo.rearIn) * S} height={inner + 2 * WALL} className="seatmap__hull" />
        <path d={tail} className="seatmap__hull" />
        <rect x={X(-geo.frontIn)} y={top} width={(geo.frontIn + cabinEnd + geo.rearIn) * S} height={inner} className="seatmap__floor" />
        {/* Classes: tap to edit */}
        {geo.sections.map((s) => (
          <rect
            key={`area-${s.cls}`}
            x={X(s.start)}
            y={top}
            width={(s.end - s.start) * S}
            height={inner}
            className={`seatmap__area${selected === s.cls ? ' seatmap__area--selected' : ''}${onSelect ? ' seatmap__area--tap' : ''}`}
            onClick={() => onSelect?.(s.cls)}
            role={onSelect ? 'button' : undefined}
            tabIndex={onSelect ? 0 : undefined}
            aria-label={onSelect ? t('seatmap.editClass', { cls: t(`cabin.class.${s.cls}`) }) : undefined}
            onKeyDown={(e) => onSelect && (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onSelect(s.cls))}
          />
        ))}
        {/* Space left at the back, or the part that doesn't fit */}
        {geo.freeIn > 0 && <rect x={X(geo.lengthIn - geo.freeIn)} y={top} width={geo.freeIn * S} height={inner} className="seatmap__free" />}
        {geo.freeIn < 0 && <rect x={X(geo.lengthIn)} y={top} width={-geo.freeIn * S} height={inner} className="seatmap__over" />}
        {/* Galleys, toilets, dividers */}
        {geo.monuments.map((m, i) =>
          m.kind === 'curtain' ? (
            <line key={`m${i}`} x1={X(m.y)} x2={X(m.y)} y1={top} y2={bottom} className="seatmap__curtain" />
          ) : (
            <g key={`m${i}`}>
              <rect x={X(m.y) + 1} y={top + 2} width={Math.max(2, m.length * S - 2)} height={inner - 4} rx={2} className={`seatmap__monument seatmap__monument--${m.kind}`} />
              {m.length * S >= 12 && (
                <text x={X(m.y) + (m.length * S) / 2} y={mid + 3} className="seatmap__mlabel">
                  {m.kind === 'galley' ? 'G' : m.kind === 'lav' ? 'WC' : ''}
                </text>
              )}
            </g>
          ),
        )}
        {/* Seats */}
        <g pointerEvents="none">{geo.rows.flatMap(drawRow)}</g>
        {/* Row numbers */}
        {geo.rows.map((r) =>
          r.row === 1 || r.row % labelEvery === 0 ? (
            <text key={`n${r.row}`} x={X(r.y + r.pitch / 2)} y={TOP - 6} className="seatmap__rownum">
              {r.row}
            </text>
          ) : null,
        )}
        {/* Doors and exits */}
        {geo.exits.map((e, i) => (
          <g key={`e${i}`} className={`seatmap__exit seatmap__exit--${e.kind}`}>
            <line x1={X(e.y) - 5} x2={X(e.y) + 5} y1={top - WALL / 2} y2={top - WALL / 2} />
            <line x1={X(e.y) - 5} x2={X(e.y) + 5} y1={bottom + WALL / 2} y2={bottom + WALL / 2} />
          </g>
        ))}
        {/* Free rows' label */}
        {freeRows > 0 && geo.freeIn * S > 40 && (
          <text x={X(geo.lengthIn - geo.freeIn / 2)} y={mid + 3} className="seatmap__freelabel">
            {t('seatmap.freeRows', { count: freeRows })}
          </text>
        )}
        {/* Class borders: drag a row at a time */}
        {onBorder &&
          geo.sections.slice(0, -1).map((s) => (
            <g
              key={`h${s.cls}`}
              className="seatmap__handle"
              role="slider"
              tabIndex={0}
              aria-label={t('seatmap.border', { cls: t(`cabin.class.${s.cls}`) })}
              aria-valuenow={s.rows}
              aria-valuemin={1}
              onPointerDown={(e) => start(e, s.cls, s.rows, s.pitch)}
              onKeyDown={(e) => key(e, s.cls, s.rows)}
            >
              <rect x={X(s.end) - 9} y={top - WALL - 4} width={18} height={inner + 2 * WALL + 8} className="seatmap__handlehit" />
              <line x1={X(s.end)} x2={X(s.end)} y1={top - 2} y2={bottom + 2} className="seatmap__handleline" />
              <circle cx={X(s.end)} cy={mid} r={7} className="seatmap__grip" />
              <text x={X(s.end)} y={mid + 3} className="seatmap__griptext">
                ⇔
              </text>
            </g>
          ))}
      </svg>
    </div>
  );
}

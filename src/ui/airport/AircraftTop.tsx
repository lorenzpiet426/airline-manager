// An aircraft from above, from its real dimensions (aircraftDims.ts), in metres: nose at (0, 0), tail towards +y.
import { getAircraftType } from '../../data/aircraft';
import { dimsOf } from '../../data/aircraftDims';
import type { Livery } from '../../engine/state';
import { slotColor } from '../livery/AircraftSide';

const f = (n: number) => n.toFixed(1);
const tan = (deg: number) => Math.tan((deg * Math.PI) / 180);

/** Wing or tailplane on both sides: root leading edge at `y`, `half` span, chords, sweep. */
function plane(y: number, half: number, root: number, tip: number, sweep: number): string {
  const back = y + tan(sweep) * half;
  return `M0 ${f(y)} L${f(half)} ${f(back)} L${f(half)} ${f(back + tip)} L0 ${f(y + root)} L${f(-half)} ${f(back + tip)} L${f(-half)} ${f(back)} Z`;
}

export interface TopPaint {
  body: string;
  tail: string;
  engine: string;
}

/** What of a livery is seen from above. */
export const topPaint = (l: Livery): TopPaint => ({
  body: l.fuselage === 'full' || l.base === 'p' ? slotColor(l, l.base === 'p' ? 'p' : l.fuselageColor) : l.base === 'grey' ? '#d5dae1' : l.base === 'metal' ? '#c3c9d1' : '#f7f9fc',
  tail: l.colors[0],
  engine: slotColor(l, l.engines),
});

export function AircraftTop({ typeId, body, tail, engine }: { typeId: string } & TopPaint) {
  const d = dimsOf(getAircraftType(typeId));
  const r = d.D / 2;
  const half = d.span / 2;
  const nose = d.D * 1.5;
  const cone = d.L * 0.72;
  const fuselage = `M0 0 C${f(r * 0.8)} 0 ${f(r)} ${f(nose * 0.5)} ${f(r)} ${f(nose)} L${f(r)} ${f(cone)} C${f(r)} ${f(d.L * 0.9)} ${f(r * 0.3)} ${f(d.L)} 0 ${f(d.L)} C${f(-r * 0.3)} ${f(d.L)} ${f(-r)} ${f(d.L * 0.9)} ${f(-r)} ${f(cone)} L${f(-r)} ${f(nose)} C${f(-r)} ${f(nose * 0.5)} ${f(-r * 0.8)} 0 0 0 Z`;
  const stab = d.delta ? null : plane(d.L * (d.tTail ? 0.9 : 0.85), half * 0.37, d.L * 0.1, d.L * 0.045, Math.max(8, d.sweep));
  const rear = d.engines === 'rear';
  return (
    <g className="actop">
      {!rear &&
        d.engines !== 'noseProp' &&
        d.eng.flatMap((e, i) =>
          [1, -1].map((side) => (
            <g key={`${i}${side}`}>
              <rect x={side * e.st * half - d.E / 2} y={e.x} width={d.E} height={d.engLen} rx={d.E * 0.35} fill={engine} />
              {d.prop && <line x1={side * e.st * half - d.prop / 2} x2={side * e.st * half + d.prop / 2} y1={e.x} y2={e.x} className="actop__prop" />}
            </g>
          )),
        )}
      <path d={plane(d.wingX, half, d.chord, d.chord * d.taper, d.sweep)} fill="#aeb7c4" />
      {rear && [1, -1].map((side) => <rect key={side} x={side * (r + d.E * 0.62) - d.E / 2} y={d.eng[0]!.x} width={d.E} height={d.engLen} rx={d.E * 0.35} fill={engine} />)}
      {stab && !d.tTail && <path d={stab} fill="#aeb7c4" />}
      <path d={fuselage} fill={body} />
      <path d={`M${f(-r * 0.62)} ${f(d.D * 0.55)} Q0 ${f(d.D * 0.25)} ${f(r * 0.62)} ${f(d.D * 0.55)} L${f(r * 0.5)} ${f(d.D * 0.85)} Q0 ${f(d.D * 0.6)} ${f(-r * 0.5)} ${f(d.D * 0.85)} Z`} fill="#1b2433" />
      {stab && d.tTail && <path d={stab} fill={tail} />}
      <rect x={-Math.max(0.6, r * 0.34)} y={d.L * 0.8} width={Math.max(1.2, r * 0.68)} height={d.L * 0.2} rx={0.5} fill={tail} />
    </g>
  );
}

// Pictures of the product (2026-12-26): seats from the side at their real measures (legroom, bed length), meals from
// above, and the places passengers pass through, all in the airline's livery colours. Plain SVG, no photos, no logos.
import type { ReactNode } from 'react';
import type { GroundMode } from '../../data/ground';
import type { IfeLevel, KitLevel, MealLevel, WifiLevel } from '../../data/onboard';
import type { CabinLook, ThemeId } from '../../data/cabinLook';
import type { DrinkLevel, MenuLevel, ServiceStyle } from '../../data/dining';
import type { SaleExtra, SaleMode } from '../../data/onboardSales';
import type { Livery, SeatProduct } from '../../engine/state';

const W = 240;
const H = 150;
const FLOOR = 128;
/** Pixels per inch in the seat pictures. */
const S = 1.75;

export interface Paint {
  main: string;
  soft: string;
  accent: string;
}
const lum = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return (0.3 * (n >> 16) + 0.59 * ((n >> 8) & 255) + 0.11 * (n & 255)) / 255;
};
/** Seat and textile colours from the livery (white liveries use their second colour). */
export function paintOf(livery: Pick<Livery, 'colors'>): Paint {
  const [a, b, c] = livery.colors;
  const usable = [a, b, c].filter((x) => lum(x) < 0.82 && lum(x) > 0.04);
  const main = usable[0] ?? '#3a5a8c';
  return { main, soft: `color-mix(in srgb, ${main} 62%, #c9d2df)`, accent: usable.find((x) => x !== main) ?? '#d9b44a' };
}

/** The livery's colours in a cabin theme: seats in the main colour, headrests and trims in the accent. */
export function themePaint(paint: Paint, theme: ThemeId): Paint {
  const mix = (a: string, share: number, b: string) => `color-mix(in srgb, ${a} ${share}%, ${b})`;
  switch (theme) {
    case 'night':
      return { main: '#26334d', soft: '#5a6785', accent: paint.main };
    case 'warm':
      return { main: '#8a6a4c', soft: '#c9b295', accent: paint.main };
    case 'bright':
      return { main: '#9aa7b8', soft: '#cfd7e1', accent: paint.main };
    default:
      return { ...paint, soft: mix(paint.main, 62, '#c9d2df') };
  }
}

function Scene({ label, children, outside }: { label: string; children: ReactNode; outside?: boolean }) {
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="pic" role="img" aria-label={label}>
      <rect width={W} height={H} fill={outside ? '#c9dcec' : '#eceff3'} />
      {!outside && <rect width={W} height="34" fill="#f8fafc" />}
      <rect y={FLOOR} width={W} height={H - FLOOR} fill={outside ? '#8c949e' : '#9aa5b4'} />
      <rect y={FLOOR} width={W} height="2" fill="#0003" />
      {children}
    </svg>
  );
}

function Windows() {
  return (
    <g>
      {[28, 78, 128, 178, 228].map((x) => (
        <g key={x}>
          <rect x={x - 9} y="40" width="18" height="26" rx="8" fill="#d5dbe3" />
          <rect x={x - 6} y="43" width="12" height="20" rx="5.5" fill="#9cc7ea" />
        </g>
      ))}
    </g>
  );
}

/** A person: sitting (facing left, hip at x/y) or lying (head right). */
function Sitting({ x, y, lean = 0.2, legs = 34 }: { x: number; y: number; lean?: number; legs?: number }) {
  const sx = x + lean * 46;
  const sy = y - 44;
  return (
    <g stroke="#46536a" strokeLinecap="round" strokeLinejoin="round" fill="none">
      <path d={`M ${x} ${y - 5} L ${sx - 2} ${sy + 8}`} strokeWidth="15" />
      <path d={`M ${x} ${y - 5} L ${x - 30} ${y - 6} L ${x - 30 - (legs - 30) * 0.6} ${Math.min(FLOOR - 4, y + 30)}`} strokeWidth="9" stroke="#5c6b84" />
      <circle cx={sx - 3} cy={sy - 9} r="8.5" fill="#d9b394" stroke="none" />
      <path d={`M ${sx - 9} ${sy - 13} a 8.5 8.5 0 0 1 14 2 l -1 7`} stroke="#4a3a30" strokeWidth="4" />
      <path d={`M ${sx - 3} ${sy + 12} L ${sx - 16} ${sy + 28} L ${sx - 30} ${sy + 28}`} strokeWidth="5.5" />
    </g>
  );
}

const SCREEN = '#101a2b';

/** One economy-style seat, facing left; `x` = where cushion and back meet. */
function Chair({ x, paint, slim, wide, screen, recline = 0.16, legrest, headrest = paint.accent }: { x: number; paint: Paint; slim?: boolean; wide?: boolean; screen?: boolean; recline?: number; legrest?: boolean; headrest?: string }) {
  const cushion = wide ? 38 : 33;
  const thick = slim ? 6 : wide ? 14 : 11;
  const top = wide ? 60 : 55;
  const cy = FLOOR - 32;
  const dx = recline * top;
  return (
    <g>
      <path d={`M ${x - cushion + 6} ${cy + 8} L ${x - cushion + 10} ${FLOOR} M ${x - 5} ${cy + 8} L ${x} ${FLOOR}`} stroke="#6a7585" strokeWidth="3.5" />
      {legrest && <path d={`M ${x - cushion} ${cy + 3} l -15 14`} stroke={paint.soft} strokeWidth="7" strokeLinecap="round" />}
      <rect x={x - cushion} y={cy - 2} width={cushion + 4} height={wide ? 12 : 10} rx="4.5" fill={paint.main} />
      <path d={`M ${x} ${cy + 6} L ${x + dx} ${cy - top} q 1 -5 6 -4 l ${thick - 5} 1 q 4 1 3 6 L ${x + thick} ${cy + 6} Z`} fill={paint.main} />
      <path d={`M ${x + dx + 0.5} ${cy - top - 2} l ${thick * 0.55} -1 l -2 15 l ${-thick * 0.55} 0 Z`} fill={headrest} />
      {screen && <path d={`M ${x + dx + thick + 1} ${cy - top + 6} l 3 1 l -4 20 l -3.4 -0.6 Z`} fill={SCREEN} stroke="#5bc8ff" strokeWidth="0.8" />}
      <rect x={x - cushion * 0.72} y={cy - 17} width={cushion * 0.8} height="4" rx="2" fill="#5a6679" />
    </g>
  );
}

function Pitch({ from, to, inches }: { from: number; to: number; inches: number }) {
  return (
    <g className="pic__dim">
      <path d={`M ${from} 141 H ${to} M ${from} 136 V 146 M ${to} 136 V 146`} stroke="#1d2b44" strokeWidth="1.3" />
      <rect x={(from + to) / 2 - 14} y="134" width="28" height="14" rx="3" fill="#f8fafc" />
      <text x={(from + to) / 2} y="145" textAnchor="middle" fontSize="11" fill="#1d2b44" fontWeight="600">
        {inches}″
      </text>
    </g>
  );
}

const BEDS: Partial<Record<SeatProduct, true>> = { angled: true, flat: true, flatClose: true, door: true, suite: true };

export const isBed = (p: SeatProduct): boolean => !!BEDS[p];

/** The seat from the side at its real legroom, or as a bed. */
export function SeatPicture({ product, pitch, paint, screen, label }: { product: SeatProduct; pitch: number; paint: Paint; screen?: boolean; label: string }) {
  if (BEDS[product]) {
    const closed = product === 'door' || product === 'suite';
    const bed = FLOOR - 32;
    const tilt = product === 'angled' ? 9 : 0;
    const left = 44;
    const right = left + (product === 'suite' ? 84 : product === 'angled' ? 74 : 78) * S;
    return (
      <Scene label={label}>
        <Windows />
        <path d={`M ${right + 2} ${FLOOR} V ${closed ? 52 : 66} q 0 -10 10 -10 h 10 V ${FLOOR} Z`} fill={paint.soft} />
        <rect x="14" y={closed ? 44 : 58} width="20" height={FLOOR - (closed ? 44 : 58)} rx="4" fill="#c4ccd8" />
        <rect x="33" y={closed ? 50 : 62} width="4" height="34" rx="1.5" fill={SCREEN} stroke="#5bc8ff" strokeWidth="0.8" />
        <g transform={`rotate(${tilt ? -tilt * 0.5 : 0} ${(left + right) / 2} ${bed})`}>
          <rect x={left} y={bed} width={right - left} height="12" rx="6" fill={paint.main} />
          <rect x={right - 26} y={bed - 11} width="25" height="12" rx="5" fill="#fff" stroke="#cfd6e0" />
          <circle cx={right - 17} cy={bed - 15} r="8" fill="#d9b394" />
          <path d={`M ${left + 4} ${bed} q 3 -15 20 -15 L ${right - 30} ${bed - 17} q 6 1 6 17 Z`} fill={product === 'suite' ? paint.accent : '#f4f1ea'} stroke="#0002" />
        </g>
        <path d={`M ${left + 12} ${bed + 12} V ${FLOOR} M ${right - 16} ${bed + 12} V ${FLOOR}`} stroke="#6a7585" strokeWidth="4" />
        {product === 'suite' && <path d={`M ${right - 2} 60 l -10 0 l 4 -9 h 8 Z`} fill="#ffd98a" />}
        {closed && <rect x={left + 26} y={product === 'suite' ? 60 : 72} width={(right - left) * 0.52} height={FLOOR - (product === 'suite' ? 60 : 72)} rx="3" fill={paint.soft} opacity="0.55" stroke={paint.main} strokeWidth="1.5" />}
        {product === 'flatClose' && <path d={`M ${left - 4} ${FLOOR - 6} H ${right}`} stroke={paint.accent} strokeWidth="2" strokeDasharray="5 4" />}
        <Pitch from={left} to={right} inches={Math.round((right - left) / S)} />
      </Scene>
    );
  }
  const wide = product === 'premium' || product === 'cradle' || product === 'recliner';
  const step = Math.min(pitch, 60) * S;
  const x0 = wide ? 74 : 62;
  const recline = product === 'recliner' ? 0.42 : product === 'cradle' ? 0.32 : wide ? 0.26 : 0.14;
  const chair = (x: number, k: number) => <Chair key={k} x={x} paint={paint} slim={product === 'slim'} wide={wide} screen={screen} recline={recline} legrest={product === 'cradle' || product === 'recliner'} headrest={product === 'euro' ? '#fff' : undefined} />;
  return (
    <Scene label={label}>
      <Windows />
      {chair(x0, 0)}
      <Sitting x={x0 + step - 8} y={FLOOR - 33} lean={recline + 0.1} legs={wide ? 58 : 38} />
      {chair(x0 + step, 1)}
      {x0 + 2 * step < W + 20 && chair(x0 + 2 * step, 2)}
      {product === 'couch' && <rect x={x0 + step - 60} y={FLOOR - 34} width="30" height="8" rx="4" fill={paint.soft} />}
      {product === 'euro' && (
        <g>
          <rect x={x0 + step - 38} y={FLOOR - 52} width="22" height="4" rx="1.5" fill="#fff" stroke="#8b98ab" />
          <path d={`M ${x0 + step - 27} ${FLOOR - 53} v -8`} stroke="#8fc3e6" strokeWidth="5" />
        </g>
      )}
      <Pitch from={x0} to={x0 + step} inches={pitch} />
    </Scene>
  );
}

function PriceTag({ x = 196, y = 10 }: { x?: number; y?: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path d="M0 10 L10 0 H34 V20 H10 Z" fill="#ffb020" stroke="#7a5200" strokeWidth="1" />
      <circle cx="10" cy="10" r="2" fill="#7a5200" />
      <text x="23" y="15" textAnchor="middle" fontSize="13" fontWeight="700" fill="#4a3200">
        €
      </text>
    </g>
  );
}

/** What is on the tray, from above. */
export function MealPicture({ level, paint, first, label }: { level: MealLevel; paint: Paint; first?: boolean; label: string }) {
  const plate = (x: number, y: number, r: number, food: ReactNode) => (
    <g>
      <circle cx={x} cy={y} r={r} fill="#fff" stroke="#c7cfda" strokeWidth="1.5" />
      <circle cx={x} cy={y} r={r * 0.72} fill="#f6f7f9" />
      {food}
    </g>
  );
  const glass = (x: number, y: number, c: string) => (
    <g>
      <circle cx={x} cy={y} r="10" fill="#e6f0f7" stroke="#a9bccb" />
      <circle cx={x} cy={y} r="7" fill={c} />
    </g>
  );
  const cutlery = (x: number, y: number, c = '#aab4c1') => <path d={`M ${x} ${y} v 44 M ${x + 7} ${y} v 44 M ${x - 2} ${y} v 10 M ${x + 2} ${y} v 10`} stroke={c} strokeWidth="2.2" strokeLinecap="round" />;
  const main = (x: number, y: number) => (
    <g>
      <ellipse cx={x - 8} cy={y - 4} rx="15" ry="9" fill="#a8663a" />
      <path d={`M ${x - 20} ${y - 7} l 22 5`} stroke="#7d4523" strokeWidth="2" />
      <circle cx={x + 12} cy={y + 8} r="4.5" fill="#5da24a" />
      <circle cx={x + 5} cy={y + 13} r="4.5" fill="#6fb35a" />
      <circle cx={x + 15} cy={y - 6} r="4" fill="#e58a2c" />
      <circle cx={x + 18} cy={y + 1} r="3.6" fill="#e58a2c" />
    </g>
  );
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="pic" role="img" aria-label={label}>
      <rect width={W} height={H} fill="#c7ced8" />
      <rect x="16" y="12" width="208" height="126" rx="10" fill="#e2e6ec" stroke="#aeb8c5" strokeWidth="1.5" />
      {level === 'bob' && (
        <g>
          <rect x="60" y="54" width="62" height="30" rx="4" fill={paint.main} />
          <path d="M60 60 h62 M60 78 h62" stroke="#fff5" strokeWidth="2" />
          <circle cx="156" cy="72" r="17" fill="#fff" stroke="#b9c2ce" />
          <circle cx="156" cy="72" r="12" fill="#5b3a22" />
          <rect x="72" y="96" width="74" height="26" rx="2" fill="#fff" stroke="#b9c2ce" />
          <path d="M79 103 h44 M79 109 h56 M79 115 h32" stroke="#8b98ab" strokeWidth="2" />
          <PriceTag x={172} y={20} />
        </g>
      )}
      {level === 'snack' && (
        <g>
          <rect x="46" y="44" width="86" height="62" rx="5" fill="#fff" stroke="#b9c2ce" />
          <path d="M56 96 L 88 54 L 122 96 Z" fill="#e3b878" />
          <path d="M62 92 L 88 60 L 116 92 Z" fill="#8fbf5a" />
          <path d="M66 90 L 88 64 L 111 90 Z" fill="#f2d3a0" />
          {glass(160, 58, '#f0a63a')}
          <circle cx="164" cy="98" r="13" fill="#7a4a2a" />
          <circle cx="160" cy="95" r="2" fill="#4c2c16" />
          <circle cx="168" cy="101" r="2" fill="#4c2c16" />
          <rect x="190" y="50" width="16" height="50" rx="2" fill={paint.main} opacity="0.85" />
        </g>
      )}
      {level === 'meal' && (
        <g>
          <rect x="30" y="24" width="180" height="102" rx="7" fill="#f4f6f9" stroke="#b9c2ce" />
          <rect x="78" y="58" width="80" height="58" rx="8" fill="#fff" stroke="#c7cfda" />
          {main(118, 88)}
          <rect x="38" y="32" width="42" height="22" rx="4" fill="#dff0d2" stroke="#b9d3a5" />
          <circle cx="50" cy="43" r="5" fill="#6fb35a" />
          <circle cx="62" cy="42" r="5" fill="#d8433b" />
          <ellipse cx="104" cy="43" rx="14" ry="9" fill="#d79b52" />
          <rect x="134" y="32" width="34" height="20" rx="3" fill="#6b3f26" />
          <path d="M134 38 h34" stroke="#f1dcc3" strokeWidth="4" />
          {glass(190, 48, '#8b1e3a')}
          {glass(190, 78, '#dcecf5')}
          {cutlery(48, 66)}
          <rect x="58" y="64" width="12" height="50" rx="1.5" fill={paint.main} opacity="0.85" />
        </g>
      )}
      {level === 'premium' && (
        <g>
          <rect x="22" y="16" width="196" height="118" rx="5" fill="#fff" />
          <rect x="22" y="16" width="196" height="118" rx="5" fill="none" stroke={paint.accent} strokeWidth="2" />
          {plate(116, 84, 38, main(116, 84))}
          {plate(54, 44, 20, <><circle cx="50" cy="42" r="5" fill="#f08a6c" /><circle cx="59" cy="47" r="5" fill="#f3a58c" /><path d="M46 51 q 8 5 16 -2" stroke="#6fb35a" strokeWidth="3" fill="none" /></>)}
          {plate(184, 104, 19, <><rect x="175" y="96" width="17" height="12" rx="2" fill="#6b3f26" /><circle cx="184" cy="98" r="3.4" fill="#d8433b" /></>)}
          {glass(166, 38, '#f1df9a')}
          {glass(192, 46, '#8b1e3a')}
          {first && glass(140, 30, '#f7e7b0')}
          {cutlery(62, 72, '#c8a24a')}
          <path d="M34 78 l 16 6 l 0 34 l -16 6 Z" fill={paint.main} />
          <circle cx="98" cy="34" r="6" fill="#fbe9c8" stroke="#d8b777" />
        </g>
      )}
    </svg>
  );
}

function Phone({ x, y, children }: { x: number; y: number; children?: ReactNode }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <rect width="50" height="90" rx="8" fill="#1b2536" />
      <rect x="4" y="7" width="42" height="74" rx="3" fill="#e9f3fb" />
      {children}
    </g>
  );
}
const Waves = ({ x, y, n, c }: { x: number; y: number; n: number; c: string }) => (
  <g fill="none" stroke={c} strokeWidth="4" strokeLinecap="round">
    {[8, 16, 24].slice(0, n).map((r) => (
      <path key={r} d={`M ${x - r} ${y - r * 0.6} a ${r * 1.25} ${r * 1.25} 0 0 1 ${2 * r} 0`} />
    ))}
    <circle cx={x} cy={y + 3} r="2.5" fill={c} />
  </g>
);

/** Screens and Wi-Fi. */
export function ScreenPicture({ wifi, ife, paint, label }: { wifi: WifiLevel; ife: IfeLevel; paint: Paint; label: string }) {
  return (
    <Scene label={label}>
      {ife === 'seatback' ? (
        <g>
          <path d="M44 128 V40 q0 -16 16 -16 h72 q16 0 16 16 v88 Z" fill={paint.main} />
          <rect x="58" y="40" width="76" height="46" rx="4" fill={SCREEN} />
          <path d="M58 72 q 20 -20 36 -6 t 40 -8 v 24 q 0 4 -4 4 h -68 q -4 0 -4 -4 Z" fill="#2f7fb8" />
          <path d="M90 54 l 14 9 l -14 9 Z" fill="#fff" />
          <rect x="54" y="100" width="84" height="6" rx="3" fill="#0003" />
        </g>
      ) : (
        <g>
          <path d="M44 128 V40 q0 -16 16 -16 h72 q16 0 16 16 v88 Z" fill={paint.soft} />
          <rect x="54" y="96" width="84" height="7" rx="3" fill="#f4f6f9" stroke="#0002" />
          {ife === 'stream' ? (
            <g>
              <rect x="66" y="52" width="60" height="42" rx="4" fill="#1b2536" />
              <rect x="70" y="56" width="52" height="34" rx="2" fill="#2f7fb8" />
              <path d="M90 65 l 14 8 l -14 8 Z" fill="#fff" />
            </g>
          ) : (
            <path d="M80 94 l 16 -5 l 16 5 l 0 -26 l -16 -5 l -16 5 Z M96 89 v -26" fill="#fff" stroke="#8b98ab" strokeWidth="1.5" />
          )}
        </g>
      )}
      <Phone x={172} y={32}>
        {wifi === 'none' ? (
          <g transform="translate(25 44)">
            <path d="M-11 5 L8 -3 L12 -11 q3 -4 5 -1 q1 3 -3 5 L 7 2 L 3 14 L 0 12 L 1 4 L -5 7 l -1 5 l -3 -4 Z" fill="#6a7585" />
          </g>
        ) : (
          <Waves x={25} y={48} n={3} c={wifi === 'free' ? '#0a8f4f' : '#0077a8'} />
        )}
      </Phone>
      {wifi === 'paid' && <PriceTag x={196} y={6} />}
    </Scene>
  );
}

const Person = ({ x, y = FLOOR, c = '#5c6b84', k = 1 }: { x: number; y?: number; c?: string; k?: number }) => (
  <g transform={`translate(${x} ${y}) scale(${k})`}>
    <path d="M-7 0 V-22 q0 -16 7 -16 q7 0 7 16 V0 Z" fill={c} />
    <circle cy="-46" r="7.5" fill="#d9b394" />
  </g>
);
const Lane = ({ x, w, c, text }: { x: number; w: number; c: string; text: string }) => (
  <g>
    <rect x={x} y="22" width={w} height="20" rx="3" fill={c} />
    <text x={x + w / 2} y="36" textAnchor="middle" fontSize="11" fontWeight="700" fill="#fff">
      {text}
    </text>
    <path d={`M ${x + w} 86 V ${FLOOR} M ${x + w} 92 h -${w} `} stroke="#6a7585" strokeWidth="2.5" />
  </g>
);

function Security({ mode, paint, label }: { mode: GroundMode; paint: Paint; label: string }) {
  return (
    <Scene label={label}>
      <Lane x={8} w={104} c="#7b8798" text="ALL" />
      {[24, 44, 64, 84, 104].map((x, i) => (
        <Person key={x} x={x} c={i === 4 && mode === 'none' ? paint.main : '#7b8798'} />
      ))}
      <path d="M126 128 V56 h34 v72" fill="none" stroke="#8b98ab" strokeWidth="7" />
      {mode !== 'none' && (
        <g>
          <Lane x={172} w={60} c={paint.main} text="FAST" />
          <Person x={196} c={paint.main} />
          <path d="M210 104 h 14 l -5 -5 m 5 5 l -5 5" stroke="#0a8f4f" strokeWidth="3" fill="none" />
        </g>
      )}
      {mode === 'sold' && <PriceTag x={196} y={46} />}
    </Scene>
  );
}

function Boarding({ mode, paint, label }: { mode: GroundMode; paint: Paint; label: string }) {
  return (
    <Scene label={label}>
      <rect x="182" y="34" width="46" height="94" fill="#33415a" />
      <rect x="188" y="40" width="34" height="88" fill="#d8e6f1" />
      <rect x="150" y="84" width="26" height="44" rx="3" fill={paint.soft} />
      <rect x="188" y="16" width="34" height="14" rx="2" fill="#05080f" />
      <text x="205" y="27" textAnchor="middle" fontSize="10" fontWeight="700" fill="#ffd36a">
        A21
      </text>
      {mode === 'none' ? (
        [18, 38, 58, 78, 98, 118, 136].map((x, i) => <Person key={x} x={x} c={i === 0 ? paint.main : '#7b8798'} />)
      ) : (
        <g>
          <Lane x={92} w={52} c={paint.main} text="1" />
          <Person x={118} c={paint.main} />
          <Lane x={8} w={76} c="#7b8798" text="2 – 5" />
          {[20, 40, 60].map((x) => (
            <Person key={x} x={x} c="#7b8798" />
          ))}
        </g>
      )}
      {mode === 'sold' && <PriceTag x={104} y={48} />}
    </Scene>
  );
}

export type LoungeLook = 'none' | 'contract' | 'standard' | 'premium' | 'flagship';
export function LoungePicture({ look, sold, paint, label }: { look: LoungeLook; sold?: boolean; paint: Paint; label: string }) {
  const own = look !== 'none' && look !== 'contract';
  const grand = look === 'premium' || look === 'flagship';
  const sofa = (x: number, c: string) => (
    <g>
      <rect x={x} y="92" width="52" height="24" rx="7" fill={c} />
      <rect x={x} y="78" width="52" height="24" rx="8" fill={c} opacity="0.75" />
      <path d={`M ${x + 6} 116 v 12 M ${x + 46} 116 v 12`} stroke="#5a4633" strokeWidth="3" />
    </g>
  );
  return (
    <Scene label={label}>
      <rect x="0" y="26" width={W} height="58" fill="#b7d3e8" />
      <path d="M20 74 h 56 q 12 -1 18 -9 h 7 l -5 11 q -4 6 -14 7 H 26 q -8 -1 -6 -9 Z" fill="#fff" stroke="#0002" />
      <path d="M94 66 l 6 -14 h 7 l -5 15 Z" fill={paint.main} />
      {[0, 60, 120, 180, 240].map((x) => (
        <rect key={x} x={x - 1.5} y="26" width="3" height="58" fill="#8695a8" />
      ))}
      {look === 'none' && (
        <g>
          <path d="M22 104 h 150 M22 84 h 150" stroke="#6a7585" strokeWidth="6" />
          {[30, 66, 102, 138, 166].map((x) => (
            <path key={x} d={`M ${x} 82 v 46`} stroke="#6a7585" strokeWidth="3" />
          ))}
          <Person x={50} />
          <Person x={86} />
          <Person x={122} c={paint.main} />
          <Person x={204} />
        </g>
      )}
      {look === 'contract' && (
        <g>
          {sofa(18, '#8b98ab')}
          {sofa(84, '#8b98ab')}
          <rect x="164" y="86" width="60" height="42" rx="3" fill="#a98a66" />
          <circle cx="180" cy="80" r="6" fill="#fff" stroke="#8b98ab" />
          <rect x="196" y="70" width="8" height="16" rx="2" fill="#5da24a" />
        </g>
      )}
      {own && (
        <g>
          {sofa(14, paint.main)}
          {sofa(76, paint.soft)}
          <rect x="146" y="84" width="84" height="44" rx="3" fill="#7a5a3a" />
          <rect x="146" y="82" width="84" height="5" fill={paint.accent} />
          {(grand ? [154, 164, 174, 184, 194, 204, 214, 222] : [160, 176, 192]).map((x, i) => (
            <rect key={x} x={x} y={i % 2 ? 64 : 67} width="6" height={i % 2 ? 18 : 15} rx="2" fill={['#5da24a', '#8b1e3a', '#d9b44a'][i % 3]} />
          ))}
          {grand && (
            <g>
              <path d="M40 0 v 14 M102 0 v 14" stroke="#5a6679" strokeWidth="1.5" />
              <path d="M30 24 l 6 -10 h 8 l 6 10 Z M92 24 l 6 -10 h 8 l 6 10 Z" fill="#ffd98a" />
              <Person x={188} y={128} c="#1b2536" k={0.98} />
              <rect x="146" y="98" width="84" height="30" fill="#7a5a3a" />
            </g>
          )}
        </g>
      )}
      {sold && <PriceTag />}
    </Scene>
  );
}

function Transfer({ mode, paint, label }: { mode: GroundMode; paint: Paint; label: string }) {
  return (
    <Scene label={label} outside>
      <path d="M0 96 h 60 v -30 h 40 v 14 h 34 v -26 h 30 v 42 h 76 v 34 H 0 Z" fill="#aab9c9" />
      {mode === 'none' ? (
        <g>
          <rect x="52" y="52" width="136" height="66" rx="8" fill="#7b8798" />
          {[62, 88, 114, 140, 164].map((x) => (
            <rect key={x} x={x} y="62" width="18" height="22" rx="2" fill="#dcecf5" />
          ))}
          <circle cx="82" cy="120" r="11" fill="#1b2536" />
          <circle cx="158" cy="120" r="11" fill="#1b2536" />
          <rect x="24" y="56" width="4" height="72" fill="#5a6679" />
          <rect x="16" y="48" width="20" height="16" rx="2" fill="#0077a8" />
        </g>
      ) : (
        <g>
          <path d="M34 112 q 0 -20 22 -22 l 22 -3 q 14 -20 34 -20 h 40 q 22 0 34 22 q 22 2 22 14 v 10 Z" fill="#141c2b" />
          <path d="M86 88 q 10 -14 26 -14 h 12 v 14 Z M130 74 h 20 q 16 0 24 14 h -44 Z" fill="#a9c6dc" />
          <path d="M36 104 h 172" stroke={paint.accent} strokeWidth="2" />
          <circle cx="76" cy="116" r="13" fill="#0a0f18" />
          <circle cx="76" cy="116" r="6" fill="#aab4c1" />
          <circle cx="174" cy="116" r="13" fill="#0a0f18" />
          <circle cx="174" cy="116" r="6" fill="#aab4c1" />
          <Person x={222} c={paint.main} />
        </g>
      )}
    </Scene>
  );
}

export function KitPicture({ level, paint, label }: { level: KitLevel; paint: Paint; label: string }) {
  return (
    <Scene label={label}>
      <rect y="70" width={W} height="58" fill={paint.soft} />
      <rect x="22" y="62" width="70" height="42" rx="14" fill="#fff" stroke="#cfd6e0" />
      {level === 'none' ? (
        <path d="M104 98 h 74 v 16 h -74 Z" fill="#aab4c1" />
      ) : (
        <g>
          <path d="M100 76 h 78 q 6 0 6 6 v 34 h -84 Z" fill={level === 'premium' ? '#f4f1ea' : '#8b98ab'} stroke="#0002" />
          <path d="M100 88 h 84 M100 100 h 84" stroke={level === 'premium' ? paint.accent : '#fff6'} strokeWidth="2.5" />
          <rect x="194" y="88" width="34" height="28" rx="5" fill={paint.main} />
          <path d="M194 95 h 34" stroke="#ffd36a" strokeWidth="1.6" />
          {level === 'premium' && (
            <g>
              <rect x="30" y="74" width="54" height="34" rx="12" fill="#fff" stroke={paint.accent} strokeWidth="1.5" />
              <path d="M104 46 q 12 -10 24 0 q 12 -10 24 0 v 14 q -12 -8 -24 0 q -12 -8 -24 0 Z" fill={paint.main} opacity="0.9" />
              <path d="M196 78 q 8 -10 16 0 q 8 -8 14 2 v 6 h -30 Z" fill="#fff" stroke="#8b98ab" />
            </g>
          )}
        </g>
      )}
    </Scene>
  );
}

function Trolley({ on, paint, label }: { on: boolean; paint: Paint; label: string }) {
  return (
    <Scene label={label}>
      <Windows />
      {on ? (
        <g>
          <rect x="84" y="60" width="74" height="62" rx="4" fill="#c4ccd8" stroke="#8b98ab" />
          <rect x="84" y="78" width="74" height="4" fill={paint.main} />
          {['#d9b44a', '#8b1e3a', '#2f7fb8', '#e58a9c', '#5da24a'].map((c, i) => (
            <rect key={c} x={90 + i * 13} y={i % 2 ? 44 : 48} width="9" height={i % 2 ? 16 : 12} rx="2" fill={c} />
          ))}
          <circle cx="96" cy="125" r="4" fill="#1b2536" />
          <circle cx="146" cy="125" r="4" fill="#1b2536" />
          <Person x={180} c={paint.main} />
          <PriceTag />
        </g>
      ) : (
        <g>
          <Chair x={70} paint={paint} />
          <Chair x={126} paint={paint} />
          <Chair x={182} paint={paint} />
        </g>
      )}
    </Scene>
  );
}

function EmptyMiddle({ on, paint, label }: { on: boolean; paint: Paint; label: string }) {
  const seat = (x: number, taken: boolean, own?: boolean) => (
    <g key={x}>
      <rect x={x - 24} y="46" width="48" height="62" rx="10" fill={paint.main} />
      <rect x={x - 13} y="42" width="26" height="16" rx="6" fill={paint.accent} />
      <rect x={x - 25} y="98" width="50" height="16" rx="6" fill={paint.soft} />
      {taken && (
        <g>
          <path d={`M ${x - 17} 108 v -22 q 0 -16 17 -16 q 17 0 17 16 v 22 Z`} fill={own ? '#46536a' : '#7b8798'} />
          <circle cx={x} cy="60" r="10.5" fill="#d9b394" />
        </g>
      )}
    </g>
  );
  return (
    <Scene label={label}>
      {seat(56, true, true)}
      {seat(120, !on)}
      {seat(184, true)}
      {on && <PriceTag x={103} y={62} />}
    </Scene>
  );
}

/** The picture for one mode of a ground extra. */
export function GroundPicture({ extra, mode, paint, label }: { extra: 'fastTrack' | 'priority' | 'lounge' | 'chauffeur'; mode: GroundMode; paint: Paint; label: string }) {
  if (extra === 'fastTrack') return <Security mode={mode} paint={paint} label={label} />;
  if (extra === 'priority') return <Boarding mode={mode} paint={paint} label={label} />;
  if (extra === 'chauffeur') return <Transfer mode={mode} paint={paint} label={label} />;
  return <LoungePicture look={mode === 'none' ? 'none' : 'contract'} sold={mode === 'sold'} paint={paint} label={label} />;
}

/** The picture for one mode of something sold on board. */
export function SalePicture({ extra, mode, paint, label, seat }: { extra: SaleExtra; mode: SaleMode; paint: Paint; label: string; seat?: { product: SeatProduct; pitch: number } }) {
  switch (extra) {
    case 'legroom':
      return (
        <span className="pic-stack">
          <SeatPicture product={seat && !BEDS[seat.product] ? seat.product : 'economy'} pitch={36} paint={paint} label={label} />
          {mode === 'sold' && (
            <svg viewBox={`0 0 ${W} ${H}`} className="pic pic--over" aria-hidden="true">
              <PriceTag />
            </svg>
          )}
        </span>
      );
    case 'emptyMiddle':
      return <EmptyMiddle on={mode === 'sold'} paint={paint} label={label} />;
    case 'dutyFree':
      return <Trolley on={mode === 'sold'} paint={paint} label={label} />;
    case 'preorder':
      return (
        <Scene label={label}>
          <Phone x={34} y={24}>
            {mode === 'sold' ? (
              <g>
                <circle cx="25" cy="34" r="13" fill="#fff" stroke="#c7cfda" />
                <ellipse cx="25" cy="34" rx="7" ry="4.5" fill="#a8663a" />
                <rect x="10" y="58" width="30" height="10" rx="4" fill="#0a8f4f" />
              </g>
            ) : (
              <path d="M12 24 h 26 M12 34 h 20 M12 44 h 24" stroke="#aab4c1" strokeWidth="3" />
            )}
          </Phone>
          {mode === 'sold' && (
            <g>
              <path d="M98 74 h 24 l -7 -7 m 7 7 l -7 7" stroke={paint.main} strokeWidth="4" fill="none" />
              <rect x="136" y="52" width="82" height="54" rx="7" fill="#fff" stroke="#b9c2ce" />
              <ellipse cx="172" cy="78" rx="19" ry="11" fill="#a8663a" />
              <circle cx="198" cy="84" r="6" fill="#6fb35a" />
              <circle cx="198" cy="70" r="5" fill="#e58a2c" />
              <PriceTag />
            </g>
          )}
        </Scene>
      );
    case 'wifiPlans':
      return (
        <Scene label={label}>
          {(mode === 'tiers' ? [26, 95, 164] : [95]).map((x, i) => (
            <Phone key={x} x={x} y={30}>
              <Waves x={25} y={46} n={mode === 'tiers' ? i + 1 : 3} c={paint.main} />
              <rect x="9" y="60" width="32" height="12" rx="4" fill={mode === 'tiers' && i === 0 ? '#0a8f4f' : '#ffb020'} />
              <text x="25" y="70" textAnchor="middle" fontSize="9" fontWeight="700" fill="#1b2536">
                {mode === 'tiers' ? ['0 €', '€', '€€'][i] : '€'}
              </text>
            </Phone>
          ))}
        </Scene>
      );
  }
}

/** Bags at check-in: in the ticket or for a fee. */
export function BagsPicture({ paid, paint, label }: { paid: boolean; paint: Paint; label: string }) {
  const bag = (x: number, c: string, h: number) => (
    <g>
      <path d={`M ${x + 12} ${108 - h} v -12 h 18 v 12`} fill="none" stroke="#5a6679" strokeWidth="3" />
      <rect x={x} y={108 - h} width="42" height={h} rx="6" fill={c} />
      <path d={`M ${x + 13} ${114 - h} V 102 M ${x + 29} ${114 - h} V 102`} stroke="#fff5" strokeWidth="2.5" />
    </g>
  );
  return (
    <Scene label={label}>
      <rect x="16" y="14" width="96" height="16" rx="2" fill="#05080f" />
      <text x="64" y="26" textAnchor="middle" fontSize="10" fontWeight="700" fill="#ffd36a">
        CHECK-IN
      </text>
      <rect x="16" y="78" width="62" height="50" rx="3" fill={paint.main} />
      <rect x="12" y="74" width="70" height="7" rx="2" fill="#f8fafc" stroke="#0002" />
      <Person x={46} y={74} c={paint.soft} k={0.8} />
      <rect x="92" y="108" width="140" height="20" rx="4" fill="#33415a" />
      <path d="M96 112 h 132" stroke="#6a7585" strokeWidth="2" strokeDasharray="8 5" />
      {bag(108, paint.accent, 54)}
      {bag(166, paint.soft, 42)}
      {paid && <PriceTag />}
    </Scene>
  );
}

/** Down the aisle: seats, bins, windows and light in the chosen look. */
export function CabinPicture({ look, paint, label }: { look: CabinLook; paint: Paint; label: string }) {
  const p = themePaint(paint, look.theme);
  const mood = look.light === 'mood';
  const wall = mood ? '#d9dcf0' : '#eceff3';
  const seat = (x: number, y: number, k: number) => (
    <g key={`${x}${y}`} transform={`translate(${x} ${y}) scale(${k})`}>
      <rect x="-15" y="-46" width="30" height="50" rx="7" fill={p.main} />
      <rect x="-9" y="-49" width="18" height="13" rx="4" fill={p.accent} />
      {look.cover === 'fabric' ? (
        <path d="M-11 -30 h22 M-11 -24 h22 M-11 -18 h22 M-11 -12 h22" stroke="#fff3" strokeWidth="1.6" strokeDasharray="2 2" />
      ) : (
        <path d="M-10 -32 v 32 M0 -32 v 32 M10 -32 v 32" stroke={look.cover === 'leather' ? '#0004' : '#fff5'} strokeWidth="1.3" />
      )}
      {look.cover === 'leather' && <path d="M-12 -40 q 3 18 1 38" stroke="#fff4" strokeWidth="3" fill="none" />}
      <rect x="-17" y="-20" width="4" height="18" rx="2" fill="#5a6679" />
      <rect x="13" y="-20" width="4" height="18" rx="2" fill="#5a6679" />
    </g>
  );
  const rows = [
    { y: 92, k: 0.45, xs: [84, 98, 112, 134, 148, 162], dx: 0 },
    { y: 112, k: 0.75, xs: [48, 71, 94, 152, 175, 198], dx: 0 },
    { y: 144, k: 1.15, xs: [0, 36, 72, 174, 210, 246], dx: 0 },
  ];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="pic" role="img" aria-label={label}>
      <defs>
        <linearGradient id={`mood-${look.theme}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#7a5bff" stopOpacity="0.6" />
          <stop offset="0.5" stopColor="#ff7ab8" stopOpacity="0.28" />
          <stop offset="1" stopColor="#ff7ab8" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width={W} height={H} fill={wall} />
      <path d="M0 0 H240 L150 48 H90 Z" fill="#fbfcfd" />
      <path d="M0 8 L 90 48 V 60 L 0 44 Z M240 8 L 150 48 V 60 L 240 44 Z" fill="#d4dae3" stroke="#aeb8c5" />
      <path d="M0 44 L 90 60 M240 44 L 150 60" stroke={mood ? '#b48cff' : '#fff'} strokeWidth="4" />
      {[[14, 62, 9], [44, 66, 6.5], [66, 68, 5], [226, 62, 9], [196, 66, 6.5], [174, 68, 5]].map(([x, y, r]) => (
        <rect key={x} x={x! - r! * 0.7} y={y! - r!} width={r! * 1.4} height={r! * 2} rx={r! * 0.7} fill="#9cc7ea" stroke="#c3ccd7" strokeWidth="1.5" />
      ))}
      <rect x="90" y="48" width="60" height="50" fill={p.soft} />
      <path d="M90 48 h26 v50 h-26 Z M150 48 h-26 v50 h26 Z" fill={p.main} opacity="0.75" />
      <path d="M112 98 h16 L 152 150 H 88 Z" fill={`color-mix(in srgb, ${p.main} 45%, #39424f)`} />
      {rows.map((r) => r.xs.map((x) => seat(x, r.y, r.k)))}
      {mood && <rect width={W} height={H} fill={`url(#mood-${look.theme})`} />}
    </svg>
  );
}

/** What is poured. */
export function DrinksPicture({ level, paint, label }: { level: DrinkLevel; paint: Paint; label: string }) {
  const bottle = (x: number, c: string, tall = 62) => (
    <g key={x}>
      <path d={`M ${x - 9} ${FLOOR - 4} v ${-tall * 0.6} q 0 -8 5 -12 v ${-tall * 0.22} h 8 v ${tall * 0.22} q 5 4 5 12 v ${tall * 0.6} Z`} fill={c} />
      <rect x={x - 9} y={FLOOR - 34} width="18" height="16" fill="#fff" opacity="0.85" />
    </g>
  );
  const can = (x: number, c: string) => (
    <g key={x}>
      <rect x={x - 9} y={FLOOR - 38} width="18" height="34" rx="3" fill={c} />
      <rect x={x - 9} y={FLOOR - 28} width="18" height="9" fill="#fff8" />
    </g>
  );
  const cup = (x: number, c: string) => (
    <g key={x}>
      <path d={`M ${x - 9} ${FLOOR - 28} h 18 l -3 24 h -12 Z`} fill="#fff" stroke="#b9c2ce" />
      <rect x={x - 7.5} y={FLOOR - 25} width="15" height="5" fill={c} />
    </g>
  );
  const wine = (x: number, c: string) => (
    <g key={x}>
      <path d={`M ${x - 10} ${FLOOR - 50} h 20 q 1 20 -10 22 q -11 -2 -10 -22 Z`} fill="#eef5fa" stroke="#a9bccb" />
      <path d={`M ${x - 9} ${FLOOR - 42} h 18 q -1 11 -9 13 q -8 -2 -9 -13 Z`} fill={c} />
      <path d={`M ${x} ${FLOOR - 28} v 22 M ${x - 8} ${FLOOR - 5} h 16`} stroke="#a9bccb" strokeWidth="2.5" />
    </g>
  );
  const flute = (x: number) => (
    <g key={x}>
      <path d={`M ${x - 6} ${FLOOR - 62} h 12 l -2 32 q -4 4 -8 0 Z`} fill="#f7e2a0" stroke="#c9a54a" />
      <path d={`M ${x} ${FLOOR - 28} v 22 M ${x - 7} ${FLOOR - 5} h 14`} stroke="#c9a54a" strokeWidth="2.2" />
      {[0, 1, 2].map((i) => <circle key={i} cx={x - 2 + i * 2} cy={FLOOR - 40 - i * 6} r="1.2" fill="#fff" />)}
    </g>
  );
  return (
    <Scene label={label}>
      <Windows />
      <rect x="14" y={FLOOR - 4} width="212" height="8" rx="2" fill={paint.main} />
      {level === 'sold' && [can(60, '#d8433b'), can(86, '#e58a2c'), cup(120, '#5b3a22'), bottle(154, '#4f7f4a', 44)]}
      {level === 'sold' && <PriceTag />}
      {level === 'soft' && [can(56, '#d8433b'), can(82, '#e58a2c'), bottle(114, '#8fc3e6', 56), cup(148, '#5b3a22'), cup(176, '#f0a63a')]}
      {level === 'bar' && [can(40, '#d8433b'), bottle(68, '#8fc3e6', 56), bottle(98, '#4a1626', 74), bottle(126, '#b9b35a', 74), can(154, '#d9a441'), wine(188, '#8b1e3a')]}
      {level === 'fine' && [bottle(44, '#1f3d2b', 84), bottle(72, '#4a1626', 78), bottle(100, '#b9b35a', 78), bottle(128, '#a8702c', 60), flute(158), wine(184, '#8b1e3a'), wine(212, '#f1df9a')]}
      {level === 'fine' && <rect x="36" y={FLOOR - 80} width="16" height="16" fill="#c9a54a" />}
    </Scene>
  );
}

/** The menu a guest is handed. */
export function MenuPicture({ level, paint, label }: { level: MenuLevel; paint: Paint; label: string }) {
  const chef = level === 'chef';
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="pic" role="img" aria-label={label}>
      <rect width={W} height={H} fill="#c7ced8" />
      <circle cx="176" cy="84" r="46" fill="#fff" stroke="#c7cfda" />
      <circle cx="176" cy="84" r="34" fill="#f6f7f9" />
      {level === 'standard' && <path d="M152 92 q 10 -26 28 -16 q 24 4 18 20 q -20 10 -46 -4 Z" fill="#e3c27a" />}
      {level === 'regional' && (
        <g>
          <ellipse cx="172" cy="84" rx="25" ry="16" fill="#c98a3c" transform="rotate(-12 172 84)" />
          <path d="M152 86 q 18 -14 42 -10" stroke="#a96b28" strokeWidth="2" fill="none" />
          <path d="M188 98 a 9 9 0 0 1 14 -10 Z" fill="#f3dc4e" stroke="#c8ad1e" />
          <circle cx="160" cy="106" r="5" fill="#5da24a" />
          <circle cx="168" cy="109" r="5" fill="#6fb35a" />
        </g>
      )}
      {chef && (
        <g>
          <rect x="164" y="72" width="22" height="13" rx="4" fill="#a8482f" />
          <path d="M150 96 q 20 12 46 -6" stroke="#7d2b46" strokeWidth="3.5" fill="none" strokeLinecap="round" />
          <circle cx="196" cy="80" r="3" fill="#e58a2c" />
          <circle cx="154" cy="82" r="3" fill="#5da24a" />
          <path d="M172 70 q 4 -10 10 -6 q -2 8 -10 6 Z" fill="#5da24a" />
        </g>
      )}
      <g transform="rotate(-5 66 76)">
        <rect x="26" y="18" width="80" height="114" rx="3" fill={chef ? '#1f2733' : '#fff'} stroke={chef ? '#c9a54a' : '#b9c2ce'} strokeWidth={chef ? 2.5 : 1} />
        <rect x="26" y="18" width="80" height="16" rx="3" fill={paint.main} />
        {chef ? (
          <g fill="#c9a54a">
            <path d="M54 62 q -12 -2 -8 -13 q 5 -8 12 -3 q 8 -10 16 0 q 8 -5 12 4 q 3 11 -8 12 v 12 h -24 Z" />
            <path d="M48 92 h 36 M42 102 h 48 M50 112 h 32" stroke="#c9a54a" strokeWidth="2.5" />
          </g>
        ) : (
          <path d={level === 'regional' ? 'M36 48 h 42 M36 56 h 58 M36 72 h 36 M36 80 h 54 M36 96 h 44 M36 104 h 60 M36 118 h 30' : 'M36 54 h 40 M36 64 h 56 M36 84 h 34 M36 94 h 50'} stroke="#8b98ab" strokeWidth="2.6" />
        )}
        {level === 'regional' && <path d="M84 42 q 14 -2 12 12 q -12 2 -12 -12 Z M86 44 l 12 12" fill="#5da24a" stroke="#3f7a33" />}
      </g>
    </svg>
  );
}

/** How a long-haul meal comes: on one tray, course by course, or whenever the guest likes. */
export function ServicePicture({ style, paint, label }: { style: ServiceStyle; paint: Paint; label: string }) {
  const plate = (x: number, c: string) => (
    <g key={x}>
      <ellipse cx={x} cy="94" rx="21" ry="7" fill="#fff" stroke="#b9c2ce" />
      <ellipse cx={x} cy="91" rx="12" ry="5" fill={c} />
    </g>
  );
  return (
    <Scene label={label}>
      <Windows />
      <rect x="14" y="100" width="212" height="6" rx="2" fill={style === 'tray' ? '#c4ccd8' : '#fff'} stroke="#b9c2ce" />
      <path d="M34 106 v 22 M206 106 v 22" stroke="#6a7585" strokeWidth="4" />
      {style === 'tray' && (
        <g>
          <rect x="64" y="94" width="112" height="6" rx="2" fill={paint.soft} />
          <rect x="72" y="82" width="22" height="12" rx="2" fill="#dff0d2" stroke="#b9d3a5" />
          <rect x="98" y="80" width="42" height="14" rx="3" fill="#fff" stroke="#b9c2ce" />
          <ellipse cx="119" cy="81" rx="15" ry="4" fill="#a8663a" />
          <rect x="144" y="84" width="22" height="10" rx="2" fill="#6b3f26" />
        </g>
      )}
      {style === 'courses' && (
        <g>
          {plate(52, '#f08a6c')}
          {plate(120, '#a8663a')}
          {plate(188, '#6b3f26')}
          <path d="M80 92 h 10 l -4 -4 m 4 4 l -4 4 M148 92 h 10 l -4 -4 m 4 4 l -4 4" stroke={paint.main} strokeWidth="2.5" fill="none" />
        </g>
      )}
      {style === 'anytime' && (
        <g>
          {plate(70, '#a8663a')}
          <path d="M46 92 q 0 -24 24 -24 q 24 0 24 24 Z" fill="#dfe5ec" stroke="#aab4c1" opacity="0.85" />
          <circle cx="70" cy="66" r="3" fill="#aab4c1" />
          <circle cx="166" cy="68" r="27" fill="#fff" stroke={paint.main} strokeWidth="4" />
          <path d="M166 68 v -17 M166 68 l 12 8" stroke="#1d2b44" strokeWidth="3.5" strokeLinecap="round" />
          <path d="M196 48 a 36 36 0 0 1 4 34 l -7 -4 m 7 4 l 3 -8" stroke="#0a8f4f" strokeWidth="3" fill="none" />
        </g>
      )}
    </Scene>
  );
}

// Pictures of the cabin crew and the lounges (2026-12-26): crew in the aisle, a uniform collection on three people, and a
// lounge room with everything it offers.
import type { CareLevel, UniformColour, UniformDesign } from '../../data/crewService';
import type { LoungeFeature } from '../../data/lounges';
import type { LoungeQuality } from '../../engine/state';
import type { Paint } from './Pictures';

const colourOf = (c: UniformColour, p: Paint) => (c === 'navy' ? '#1f2c4a' : c === 'accent' ? p.accent : p.main);
const SKIN = ['#e3bd9b', '#a9744f', '#d9ab86'];
const HAIR = ['#5b3a24', '#1d1714', '#b98a4a'];

/** One person in the airline's clothes, feet at x/y, about 118 high. */
function Dressed({ x, y, who, design, paint, k = 1 }: { x: number; y: number; who: 0 | 1 | 2; design: UniformDesign; paint: Paint; k?: number }) {
  const main = colourOf(design.colour, paint);
  const accent = design.colour === 'accent' ? paint.main : paint.accent;
  const { style } = design;
  const casual = style === 'casual';
  const dress = who === 0 && !casual;
  const skin = SKIN[who]!;
  const legs = casual ? '#2d3a52' : style === 'heritage' && who === 1 ? '#6b4a2f' : main;
  return (
    <g transform={`translate(${x} ${y}) scale(${k})`}>
      {/* legs and shoes */}
      {dress ? (
        <path d="M-6 0 V-32 M6 0 V-32" stroke={skin} strokeWidth="6" />
      ) : (
        <path d={style === 'heritage' && who === 1 ? 'M-6 -20 V-48 M6 -20 V-48' : 'M-6 -2 V-48 M6 -2 V-48'} stroke={legs} strokeWidth="10" />
      )}
      {style === 'heritage' && who === 1 && <path d="M-6 -2 V-20 M6 -2 V-20" stroke="#f1ead9" strokeWidth="8" />}
      <path d="M-11 0 h9 v-4 h-7 Z M2 0 h9 v-4 h-7 Z" fill={casual ? '#fff' : '#1a1f29'} stroke={casual ? '#8b98ab' : 'none'} />
      {/* skirt or dress */}
      {dress && (style === 'heritage' ? <path d="M-9 -58 h18 l 8 34 h -34 Z" fill={main} /> : <path d="M-10 -58 h20 l 2 30 h -24 Z" fill={main} />)}
      {dress && style === 'heritage' && <path d="M-6 -58 h12 l 5 29 h -22 Z" fill={accent} opacity="0.9" />}
      {/* arms */}
      <path d="M-13 -84 q -6 16 -3 32 M13 -84 q 6 16 3 32" stroke={casual ? skin : style === 'heritage' && who === 0 ? '#fff' : main} strokeWidth="6.5" strokeLinecap="round" fill="none" />
      {casual && <path d="M-13 -86 l -3 13 M13 -86 l 3 13" stroke={main} strokeWidth="8" strokeLinecap="round" />}
      <circle cx="-16" cy="-50" r="3.4" fill={skin} />
      <circle cx="16" cy="-50" r="3.4" fill={skin} />
      {/* body */}
      <path d="M-14 -88 q 14 -7 28 0 l -3 42 h -22 Z" fill={main} />
      {casual ? (
        <path d="M-5 -91 l 5 8 l 5 -8 M0 -83 v 9" stroke="#fff" strokeWidth="2" fill="none" />
      ) : (
        <g>
          <path d="M-6 -91 L 0 -70 L 6 -91 Z" fill="#fff" />
          {who === 1 && <path d="M0 -89 l 2.5 4 l -1.5 14 h -2 l -1.5 -14 Z" fill={accent} />}
          {who !== 1 && <path d="M-6 -92 q 6 7 12 0 l 2 7 q -6 4 -8 1 l -5 8 l -2 -9 Z" fill={accent} />}
          {style === 'modern' && <path d="M-13 -64 h 26" stroke={accent} strokeWidth="2.5" />}
          {style === 'classic' && <path d="M0 -68 v 20 M3 -64 h 0.1 M3 -57 h 0.1 M3 -50 h 0.1" stroke="#d9b44a" strokeWidth="1.8" strokeLinecap="round" />}
          {style === 'heritage' && <path d="M-9 -88 L -6 -48 M9 -88 L 6 -48" stroke={accent} strokeWidth="2.5" />}
          {who === 2 && <path d="M-15 -56 h 6 M9 -56 h 6 M-15 -60 h 6 M9 -60 h 6" stroke="#d9b44a" strokeWidth="1.8" />}
        </g>
      )}
      {/* head */}
      <path d="M-3 -96 h6 v8 h-6 Z" fill={skin} />
      <ellipse cy="-104" rx="8.5" ry="10" fill={skin} />
      <path d={who === 0 ? 'M-9 -103 q -1 -13 9 -13 q 10 0 9 13 q -4 -8 -9 -8 q -6 1 -9 8 Z' : 'M-9 -106 q 0 -10 9 -10 q 9 0 9 10 q -9 -6 -18 0 Z'} fill={HAIR[who]} />
      {who === 0 && <circle cx="0" cy="-117" r="4" fill={HAIR[0]} />}
      <path d="M-3.4 -104 h.1 M3.4 -104 h.1" stroke="#1d2b44" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M-3 -99 q 3 3 6 0" stroke="#8d4a3a" strokeWidth="1.4" fill="none" strokeLinecap="round" />
      {who === 0 && style === 'classic' && <path d="M-8 -113 q 8 -9 16 0 l 1 3 q -9 -4 -18 0 Z" fill={main} stroke={accent} strokeWidth="1" />}
      {who === 2 && !casual && (
        <g>
          <path d="M-11 -112 q 11 -13 22 0 l -1 4 h -20 Z" fill={main} />
          <path d="M-10 -109 h 20 l 1 3 q -11 3 -22 0 Z" fill="#141a26" />
          <circle cy="-113" r="2" fill="#d9b44a" />
        </g>
      )}
      {design.tier === 'designer' && !casual && <path d="M8 -82 l 4 -1 l -3 5 Z" fill="#ffd98a" />}
    </g>
  );
}

export function UniformPicture({ design, paint, label }: { design: UniformDesign; paint: Paint; label: string }) {
  return (
    <svg viewBox="0 0 240 150" className="pic" role="img" aria-label={label}>
      <rect width="240" height="150" fill="#dfe5ec" />
      <path d="M0 0 h240 v96 h-240 Z" fill="#cfe0ee" />
      <path d="M10 62 h 150 q 26 2 40 -12 l 22 -30 h 10 l -12 38 q -6 22 -46 24 H 10 Z" fill="#fff" opacity="0.85" />
      <path d="M200 50 l 22 -30 h 10 l -12 36 Z" fill={paint.main} opacity="0.8" />
      <rect y="132" width="240" height="18" fill="#9aa5b4" />
      {[60, 120, 180].map((x, i) => (
        <ellipse key={x} cx={x} cy="141" rx="22" ry="3.5" fill="#0002" data-i={i} />
      ))}
      <Dressed x={60} y={141} who={0} design={design} paint={paint} />
      <Dressed x={120} y={141} who={2} design={design} paint={paint} k={1.05} />
      <Dressed x={180} y={141} who={1} design={design} paint={paint} />
    </svg>
  );
}

const PLAIN: UniformDesign = { style: 'modern', colour: 'livery', tier: 'ready' };
/** How many look after the guests: the same rows, one, two or three crew members. */
export function CrewPicture({ level, design = PLAIN, paint, label }: { level: CareLevel; design?: UniformDesign | undefined; paint: Paint; label: string }) {
  const row = (y: number, k: number, xs: number[]) =>
    xs.map((x) => (
      <g key={`${x}${y}`} transform={`translate(${x} ${y}) scale(${k})`}>
        <circle cx="0" cy="-52" r="8" fill="#5b4636" />
        <rect x="-15" y="-46" width="30" height="50" rx="7" fill={paint.soft} />
        <rect x="-9" y="-49" width="18" height="12" rx="4" fill="#f4f6f8" />
      </g>
    ));
  return (
    <svg viewBox="0 0 240 150" className="pic" role="img" aria-label={label}>
      <rect width="240" height="150" fill="#eceff3" />
      <path d="M0 0 H240 L150 34 H90 Z" fill="#fbfcfd" />
      <path d="M0 8 L 90 34 V 46 L 0 40 Z M240 8 L 150 34 V 46 L 240 40 Z" fill="#d4dae3" />
      <rect x="90" y="34" width="60" height="62" fill={paint.main} opacity="0.55" />
      <path d="M108 96 h24 L 160 150 H 80 Z" fill={`color-mix(in srgb, ${paint.main} 45%, #39424f)`} />
      {level === 'more' && <Dressed x={120} y={98} who={1} design={design} paint={paint} k={0.45} />}
      {row(94, 0.5, [54, 70, 86, 154, 170, 186])}
      {level !== 'lean' && <Dressed x={level === 'more' ? 108 : 120} y={120} who={0} design={design} paint={paint} k={0.72} />}
      {row(120, 0.8, [10, 36, 62, 178, 204, 230])}
      <g transform="translate(120 146)">
        <Dressed x={level === 'lean' ? 0 : 8} y={0} who={level === 'lean' ? 0 : 1} design={design} paint={paint} k={1.02} />
      </g>
      {row(158, 1.15, [-6, 32, 208, 246])}
      {level === 'lean' && [[62, 58], [178, 58], [204, 48]].map(([x, y]) => (
        <g key={x} transform={`translate(${x} ${y})`}>
          <circle r="7" fill="#e58a2c" />
          <path d="M0 -4 v 4 M0 3 h 0.1" stroke="#fff" strokeWidth="2" strokeLinecap="round" />
        </g>
      ))}
    </svg>
  );
}

/** What the crews practise. */
export function TrainingPicture({ level, design = PLAIN, paint, label }: { level: 'basic' | 'usual' | 'hospitality'; design?: UniformDesign | undefined; paint: Paint; label: string }) {
  return (
    <svg viewBox="0 0 240 150" className="pic" role="img" aria-label={label}>
      <rect width="240" height="150" fill="#eceff3" />
      <rect y="132" width="240" height="18" fill="#b9a588" />
      <rect x="22" y="14" width="96" height="58" rx="3" fill="#fff" stroke="#8b98ab" strokeWidth="2" />
      {level === 'basic' ? (
        <path d="M36 30 h 40 M36 42 h 62 M36 54 h 50" stroke="#8b98ab" strokeWidth="3" />
      ) : (
        <g>
          <path d="M34 56 q 8 -22 40 -22 h 28 v 22 Z" fill={paint.soft} />
          <path d="M84 40 v 16 M94 40 v 16" stroke="#fff" strokeWidth="3" />
        </g>
      )}
      {level === 'hospitality' && (
        <g>
          <rect x="28" y="104" width="92" height="6" fill="#fff" stroke="#b9c2ce" />
          <path d="M28 108 l 4 20 M120 108 l -4 20" stroke="#fff" strokeWidth="5" />
          <ellipse cx="74" cy="102" rx="19" ry="4" fill="#fff" stroke="#b9c2ce" />
          <path d="M100 86 h 9 q 0 8 -4.5 9 q -4.5 -1 -4.5 -9 Z M104.500 95 v 9" fill="#8b1e3a" stroke="#a9bccb" />
          <path d="M44 84 v 20 M41 84 v 6 M47 84 v 6" stroke="#8b98ab" strokeWidth="2" />
        </g>
      )}
      <Dressed x={150} y={138} who={0} design={design} paint={paint} k={0.95} />
      {level !== 'basic' && <Dressed x={186} y={138} who={1} design={design} paint={paint} k={0.95} />}
      {level === 'hospitality' && <Dressed x={220} y={138} who={0} design={design} paint={paint} k={0.95} />}
    </svg>
  );
}

/** A lounge with its rooms, wider with more to offer. */
export function LoungeRoom({ quality, features, paint, label }: { quality: LoungeQuality; features: readonly LoungeFeature[]; paint: Paint; label: string }) {
  const has = (f: LoungeFeature) => features.includes(f);
  const fine = quality !== 'standard';
  const flag = quality === 'flagship';
  const wood = flag ? '#5a3d26' : '#8a6a48';
  const sofa = (x: number, c: string, w = 44) => (
    <g key={x}>
      <rect x={x} y="138" width={w} height="18" rx="6" fill={c} />
      <rect x={x} y="124" width={w} height="20" rx="7" fill={c} opacity="0.78" />
      <path d={`M ${x + 5} 156 v 8 M ${x + w - 5} 156 v 8`} stroke={wood} strokeWidth="3" />
    </g>
  );
  const room = (x: number, w: number, fill: string) => <rect x={x} y="30" width={w} height="68" fill={fill} stroke="#8695a8" strokeWidth="1.5" />;
  return (
    <svg viewBox="0 0 400 190" className="pic" role="img" aria-label={label}>
      <rect width="400" height="190" fill={flag ? '#efe7da' : fine ? '#eef0f0' : '#eceff3'} />
      <rect y="164" width="400" height="26" fill={flag ? '#a88a66' : fine ? '#b8a890' : '#9aa5b4'} />
      {/* windows to the apron */}
      <rect x="0" y="30" width="180" height="68" fill="#b7d3e8" />
      <path d="M22 82 h 72 q 14 -1 22 -11 h 8 l -6 13 q -5 7 -17 8 H 30 q -11 -1 -8 -10 Z" fill="#fff" stroke="#0002" />
      <path d="M112 72 l 8 -20 h 8 l -6 19 Z" fill={paint.main} />
      {[0, 60, 120, 180].map((x) => (
        <rect key={x} x={x - 1.5} y="30" width="3" height="68" fill="#8695a8" />
      ))}
      {has('terrace') && (
        <g>
          <path d="M0 98 h 178" stroke="#6b8f5a" strokeWidth="7" />
          <path d="M150 98 v -46" stroke="#5a6679" strokeWidth="2.5" />
          <path d="M126 56 q 24 -22 48 0 Z" fill={paint.accent} />
          <rect x="138" y="82" width="24" height="3" fill="#fff" />
        </g>
      )}
      {/* rooms along the back wall */}
      {room(188, 50, has('showers') ? '#dcebf1' : '#e3e7ec')}
      {has('showers') && (
        <g>
          <path d="M204 40 h 14 q 5 0 5 6 v 4" stroke="#6a7585" strokeWidth="3" fill="none" />
          <path d="M217 50 h 12 l 2 5 h -16 Z" fill="#8b98ab" />
          <path d="M217 60 v 8 M223 60 v 12 M229 60 v 8 M217 74 v 7 M223 78 v 8 M229 74 v 7" stroke="#4aa3cf" strokeWidth="2" strokeLinecap="round" />
          <rect x="193" y="62" width="11" height="26" rx="2" fill="#fff" stroke="#b9c2ce" />
        </g>
      )}
      {room(242, 58, has('rest') ? '#3b4560' : '#e3e7ec')}
      {has('rest') && (
        <g>
          <rect x="248" y="78" width="46" height="12" rx="5" fill={paint.soft} />
          <rect x="248" y="70" width="14" height="10" rx="4" fill="#fff" />
          <circle cx="284" cy="46" r="8" fill="#ffe9a8" />
          <circle cx="288" cy="43" r="8" fill="#3b4560" />
          <path d="M256 60 h 7 l -7 8 h 7" stroke="#c9d2df" strokeWidth="1.8" fill="none" />
        </g>
      )}
      {room(304, 58, has('spa') ? '#e8f0e4' : '#e3e7ec')}
      {has('spa') && (
        <g>
          <rect x="312" y="74" width="42" height="7" rx="3" fill="#fff" stroke="#b9c2ce" />
          <path d="M317 81 v 13 M349 81 v 13" stroke={wood} strokeWidth="3" />
          <path d="M333 66 q -14 -4 -12 -18 q 9 1 12 9 q 3 -8 12 -9 q 2 14 -12 18 Z" fill="#c77fa5" />
          <path d="M333 66 q -6 -10 0 -23 q 6 13 0 23 Z" fill="#dfa3c2" />
        </g>
      )}
      {has('family') && (
        <g>
          <rect x="368" y="60" width="26" height="38" rx="3" fill="#f8d66d" />
          <circle cx="381" cy="74" r="7" fill="#e5533d" />
          <path d="M374 98 l 7 -14 l 7 14 Z" fill="#3f8fd2" />
        </g>
      )}
      {/* lamps */}
      {fine && [44, 116].map((x) => <path key={x} d={`M ${x} 0 v 10 M ${x - 9} 20 l 5 -10 h 8 l 5 10 Z`} stroke="#5a6679" strokeWidth="1.5" fill="#ffd98a" />)}
      {flag && <path d="M170 0 v 6 M152 14 q 18 -16 36 0 q -18 9 -36 0 Z" stroke="#c9a54a" strokeWidth="1.5" fill="#ffe9b0" />}
      {/* seats */}
      {sofa(10, paint.main)}
      {sofa(62, paint.soft)}
      {fine && sofa(114, paint.main, 36)}
      {!fine && [118, 138].map((x) => <path key={x} d={`M ${x} 164 v -18 h 12 v 18 M ${x} 146 v -16`} stroke="#6a7585" strokeWidth="3.5" fill="none" />)}
      {/* buffet and bar, or a restaurant */}
      <rect x="168" y="128" width="78" height="36" rx="3" fill={wood} />
      <rect x="168" y="126" width="78" height="5" fill={flag ? '#e9e2d3' : paint.accent} />
      {(flag ? [174, 183, 192, 201, 210, 219, 228, 237] : fine ? [176, 188, 200, 212] : [178, 192]).map((x, i) => (
        <rect key={x} x={x} y={i % 2 ? 108 : 111} width="6" height={i % 2 ? 18 : 15} rx="2" fill={['#5da24a', '#8b1e3a', '#d9b44a'][i % 3]} />
      ))}
      {!flag && <ellipse cx={fine ? 233 : 222} cy="124" rx="11" ry="4" fill="#fff" stroke="#b9c2ce" />}
      {has('dining') ? (
        <g>
          {[284, 350].map((x) => (
            <g key={x}>
              <path d={`M ${x - 24} 132 h 48 l 3 14 h -54 Z`} fill="#fff" stroke="#c7cfda" />
              <path d={`M ${x} 146 v 18`} stroke={wood} strokeWidth="4" />
              <ellipse cx={x - 9} cy="131" rx="9" ry="3" fill="#fff" stroke="#b9c2ce" />
              <ellipse cx={x - 9} cy="130" rx="5" ry="2" fill="#a8663a" />
              <path d={`M ${x + 9} 118 h 8 q 0 6 -4 7 q -4 -1 -4 -7 Z M ${x + 13} 125 v 7`} fill="#8b1e3a" stroke="#a9bccb" />
              <path d={`M ${x - 32} 164 v -34 M ${x - 32} 148 h 9 v 16 M ${x + 32} 164 v -34 M ${x + 32} 148 h -9 v 16`} stroke={paint.main} strokeWidth="3.5" fill="none" />
            </g>
          ))}
        </g>
      ) : (
        <g>
          {sofa(266, paint.soft)}
          {fine && sofa(330, paint.main)}
        </g>
      )}
    </svg>
  );
}

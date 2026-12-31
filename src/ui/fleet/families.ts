import { getAircraftType } from '../../data/aircraft';

/** Readable names of the licence families (aircraft names, not translated). */
const FAMILY_NAMES: Record<string, string> = {
  A320: 'A320', B737NG: '737 NG/MAX', B737CL: '737 Classic', B737OLD: '737-100/200', A330: 'A330/A340/A350', B757: '757/767',
  B787: '787', B777: '777', B747: '747', EJET: 'E-Jet', E2: 'E-Jet E2', ERJ: 'ERJ', CRJ: 'CRJ', ATR: 'ATR', DASH8: 'Dash 8',
  DC9: 'DC-9/MD-80', F100: 'Fokker', A220: 'A220',
};
export const familyName = (family: string): string => {
  if (FAMILY_NAMES[family]) return FAMILY_NAMES[family];
  try {
    return getAircraftType(family).name;
  } catch {
    return family;
  }
};

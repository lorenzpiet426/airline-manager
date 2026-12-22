/** Load factor colour: green from 75 %, amber from 55 %, red below. */
export const lfClass = (lf: number) => (lf >= 0.75 ? 'text--normal' : lf >= 0.55 ? 'text--caution' : 'text--warning');

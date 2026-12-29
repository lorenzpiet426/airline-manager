import { describe, expect, it } from 'vitest';
import { clonePlain } from './clone';

describe('copies of the game to try things on', () => {
  it('hold the same data and share nothing with the original', () => {
    const a = { n: 1, t: 'x', none: null, gap: undefined, list: [1, [2, { deep: true }], undefined], map: { b: { c: [3] } } };
    const b = clonePlain(a);
    expect(b).toStrictEqual(a);
    b.map.b.c.push(4);
    (b.list[1] as unknown[]).length = 0;
    expect(a.map.b.c).toEqual([3]);
    expect(a.list[1]).toEqual([2, { deep: true }]);
  });
});

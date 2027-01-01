import { useTranslation } from 'react-i18next';
import type { Topic } from '../../data/passengers';
import { unit } from '../../engine/hash';
import type { Feeling, Passenger } from '../../engine/passengers';
import { startOfDay, utcOffsetMin } from '../../engine/time';
import type { Airline, CabinClass } from '../../engine/state';
import type { EngineWorld } from '../../engine/world';
import { formatMoney, formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { hrefFor } from '../navigation';

/** Where the player can do something about it. */
const FIX: Partial<Record<Topic, string>> = {
  price: hrefFor('fares'), fees: hrefFor('business'), transfer: hrefFor('product'), security: hrefFor('product'), lounge: hrefFor('product', { tab: 'lounges' }), boarding: hrefFor('product'),
  bus: hrefFor('hub', { tab: 'gates' }), seat: hrefFor('product', { tab: 'cabins' }), age: hrefFor('product', { tab: 'cabins' }), crowd: hrefFor('acquire'), crew: hrefFor('product', { tab: 'crew' }),
  food: hrefFor('product', { tab: 'catering' }), screen: hrefFor('product', { tab: 'wifi' }), sleep: hrefFor('product'), shopping: hrefFor('product'), delay: hrefFor('ops', { tab: 'today' }), cancelled: hrefFor('ops', { tab: 'today' }), missed: hrefFor('hub', { tab: 'connections' }),
};
export const fixOf = (topic: Topic): string | undefined => FIX[topic];

const premium = (cls: CabinClass) => cls === 'J' || cls === 'F';

/** What passengers say and who they are, in the player's language. */
export function usePassengerText(world: EngineWorld, airline: Airline) {
  const { t, i18n } = useTranslation();
  const { language } = useSettings();
  const city = (id?: string) => (id ? (world.airportById.get(id)?.city ?? id) : '');
  const money = (amount: number) => formatMoney(language, { amount, currency: airline.currency });
  return {
    city,
    money,
    time: (airportId: string, at: number) => {
      const a = world.airportById.get(airportId);
      const m = (((at - startOfDay(at) + (a ? utcOffsetMin(a.tz, at) : 0)) % 1440) + 1440) % 1440;
      return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(Math.floor(m % 60)).padStart(2, '0')}`;
    },
    points: (v: number) => `${v >= 0 ? '+' : '−'}${formatNumber(language, Math.abs(v), 1)}`,
    /** "Private trip · on the way home from a beach holiday · as a couple" */
    trip: (p: Passenger) => [t(`pax.kind.${p.kind}`), t(`pax.${p.way}.${p.purpose}`, { city: city(p.awayId) }), t(`pax.with.${p.company}`)].join(' · '),
    /** One remark in the passenger's own words. */
    say: (p: Passenger, v: Feeling): string => {
      const side = v.points >= 0 ? 'good' : 'bad';
      const sort = v.topic === 'seat' ? `.${premium(p.cls) ? 'premium' : 'economy'}` : v.topic === 'food' ? `.${v.what ?? 'snack'}` : v.topic === 'screen' ? `.${v.what ?? 'none'}` : '';
      const key = `pax.say.${v.topic}.${side}${sort}`;
      let n = 0;
      while (i18n.exists(`${key}.${n}`)) n++;
      if (!n) return t(`pax.topic.${v.topic}`);
      return t(`${key}.${Math.floor(unit(`${p.flight}|${p.n}|${v.topic}|say`) * n)}`, {
        price: p.fare ? money(p.fare.price) : '',
        n: v.n !== undefined ? formatNumber(language, v.n) : '',
        cause: v.topic === 'delay' ? t(`pax.cause.${v.what ?? 'airport'}`) : '',
        city: v.topic === 'diverted' ? city(v.what) : '',
        connection: city(p.connection?.airportId),
      });
    },
  };
}

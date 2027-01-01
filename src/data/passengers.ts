// The people on board (2027-01-01): made-up names typical of where they live, and what different travellers care about.
// Names are common first and last names put together at random, so a full name of a real person is chance.
import { managerName } from './managers';

interface Names { first: readonly string[]; last: readonly string[] }
const l = (s: string): readonly string[] => s.split(' ');

/** Parts of the world the managers' name lists don't cover. */
const NAMES: Readonly<Record<string, Names>> = {
  tr: { first: l('Ayşe Mehmet Elif Mustafa Zeynep Emre Fatma Can Merve Burak Selin Ahmet Deniz Hakan'), last: l('Yılmaz Kaya Demir Şahin Çelik Yıldız Aydın Öztürk Arslan Doğan Kılıç Aslan') },
  balkan: { first: l('Marija Ivan Jelena Marko Ana Nikola Ivana Luka Petra Stefan Milica Filip Katarina Goran'), last: l('Horvat Jovanović Petrović Kovačević Novak Babić Marić Nikolić Kovač Popović Ilić Knežević') },
  ro: { first: l('Maria Andrei Ioana Alexandru Elena Mihai Ana Cristian Gabriela Radu Simona Vlad'), last: l('Popescu Ionescu Popa Radu Dumitru Stan Stoica Gheorghe Matei Ciobanu Rusu Marin') },
  hu: { first: l('Anna Gábor Katalin László Zsófia Péter Eszter Balázs Judit Tamás Réka Zoltán'), last: l('Nagy Kovács Tóth Szabó Horváth Varga Kiss Molnár Németh Farkas Balogh Papp') },
  gr: { first: l('Maria Giorgos Eleni Dimitris Katerina Nikos Sofia Kostas Anna Yannis Christina Panagiotis'), last: l('Papadopoulos Nikolaidis Georgiou Ioannidis Vasiliou Oikonomou Dimitriou Makris Pappas Angelopoulos') },
  ru: { first: l('Anna Dmitry Olga Sergey Elena Alexey Irina Mikhail Natalia Ivan Svetlana Pavel'), last: l('Kovalenko Bondarenko Melnik Shevchenko Kravchenko Romanenko Savchenko Lysenko Marchenko Klimenko') },
  arab: { first: l('Fatima Omar Layla Ahmed Nour Khalid Mariam Yousef Salma Hassan Amina Karim Huda Tariq'), last: l('Haddad Mansour Khalil Nasser Saleh Farah Rahman Aziz Hamdan Karam Sabbagh Darwish') },
  he: { first: l('Noa Daniel Tamar Yonatan Maya Eitan Shira Omer Yael Amit'), last: l('Cohen Levi Mizrahi Peretz Biton Friedman Katz Shapira Azoulay Dahan') },
  in: { first: l('Priya Arjun Ananya Rahul Kavita Vikram Neha Sanjay Deepa Rohan Meera Aditya Pooja Suresh'), last: l('Sharma Patel Singh Gupta Reddy Iyer Nair Kumar Mehta Joshi Rao Das') },
  jp: { first: l('Haruto Yui Sota Sakura Ren Hina Yuki Aoi Kenji Emi Daiki Naoko'), last: l('Sato Suzuki Takahashi Tanaka Watanabe Ito Yamamoto Nakamura Kobayashi Kato') },
  kr: { first: l('Ji-woo Min-jun Seo-yeon Do-yun Ha-eun Joon-ho Soo-jin Hyun-woo Eun-ji Sung-min'), last: l('Kim Lee Park Choi Jung Kang Cho Yoon Jang Lim') },
  cn: { first: l('Wei Fang Min Jing Lei Yan Tao Ling Hao Xin Jun Mei'), last: l('Wang Li Zhang Liu Chen Yang Huang Zhao Wu Zhou') },
  sea: { first: l('Siti Budi Linh Somchai Maria Minh Dewi Jose Anong Rizal Mai Agus'), last: l('Santoso Nguyen Santos Tan Reyes Wijaya Tran Lim Cruz Hidayat Pham Garcia') },
  africa: { first: l('Amara Kwame Zanele Tunde Wanjiru Abebe Thandi Kofi Ngozi Samuel Grace Joseph'), last: l('Okafor Mensah Dlamini Mwangi Tesfaye Nkosi Adeyemi Banda Owusu Moyo Kamau Diallo') },
};
const REGION: Readonly<Record<string, string>> = Object.fromEntries(
  Object.entries({
    tr: 'TR AZ', balkan: 'HR RS BA SI ME MK', ro: 'RO MD', hu: 'HU', gr: 'GR CY', ru: 'UA RU BY KZ', he: 'IL', in: 'IN LK NP BD', jp: 'JP', kr: 'KR', cn: 'CN TW HK MO SG',
    arab: 'AE SA QA KW BH OM JO LB EG MA TN DZ IQ LY SY', sea: 'ID MY TH VN PH KH LA MM', africa: 'NG GH ZA KE ET TZ UG ZM ZW SN CI CM RW MZ AO NA BW',
  }).flatMap(([r, countries]) => l(countries).map((c) => [c, r])),
);

/** A made-up name typical of a country. */
export function passengerName(country: string, a: number, b: number): string {
  const n = NAMES[REGION[country] ?? ''];
  return n ? `${n.first[Math.floor(a * n.first.length)]} ${n.last[Math.floor(b * n.last.length)]}` : managerName(country, a, b);
}

/** What a passenger has an opinion on. */
export type Topic =
  | 'price' | 'fees' | 'transfer' | 'security' | 'lounge' | 'boarding' | 'bus' | 'pier' | 'seat' | 'middle' | 'age' | 'crowd' | 'crew' | 'food' | 'screen' | 'sleep' | 'shopping'
  | 'ontime' | 'delay' | 'diverted' | 'missed' | 'made' | 'cancelled';

/** How much more or less than the average traveller each kind cares (1 = average; modelled). */
export const TASTE: Readonly<Record<'business' | 'leisure' | 'transfer', Partial<Record<Topic, number>>>> = {
  // The company pays the ticket; time and being able to work count.
  business: { price: 0.3, fees: 0.4, lounge: 1.3, security: 1.4, screen: 1.4, delay: 1.5, ontime: 1.4, food: 0.8, shopping: 0.4 },
  leisure: { price: 1.2, fees: 1.2, food: 1.1, delay: 0.9, screen: 0.9 },
  transfer: { price: 1, seat: 1.1, food: 1.1, delay: 1.1 },
};
/** People differ: each topic counts between 1 − and 1 + this for a single passenger, and some are harder to please. */
export const TASTE_SPREAD = 0.45;
export const MOOD_SPREAD = 6;
/** A middle seat, and a window or aisle seat, to the one sitting there (points; about zero over a whole row of three). */
export const SEAT_PLACE = { middle: -3, other: 1.5 } as const;
/** A connection made is a small relief; a missed one is counted as the punctuality costs count it. */
export const CONNECTION = { made: 1.5, missed: -20, mct: 40 } as const;
/** Ratings (60 = as expected) from which a review gives 5, 4, 3 and 2 stars. */
export const STARS: readonly number[] = [71, 62, 51, 39];
/** Would fly again: yes from here, no below. */
export const AGAIN = { yes: 56, no: 44 } as const;

// The city an airport serves, as on a departure board (2026-12-25). OurAirports lists the municipality the airport stands
// in, so Athens appeared as "Spata-Artemida" and Brussels as "Zaventem". By IATA code, English names like the rest.
const CITY: Readonly<Record<string, string>> = {
  AAN: 'Al Ain', ACE: 'Lanzarote', ADB: 'Izmir', ANU: 'Antigua', ATH: 'Athens', BEN: 'Benghazi', BGY: 'Milan (Bergamo)', BJX: 'León', BRU: 'Brussels', BSL: 'Basel / Mulhouse', BVC: 'Boa Vista', CCS: 'Caracas',
  CFU: 'Corfu', CGN: 'Cologne', CHQ: 'Chania', COV: 'Adana', CTS: 'Sapporo', CXR: 'Nha Trang', DAL: 'Dallas', DFW: 'Dallas', DIL: 'Dili', DJE: 'Djerba', DJJ: 'Jayapura', DOM: 'Dominica', DPS: 'Bali (Denpasar)', DUD: 'Dunedin',
  EBL: 'Erbil', ECN: 'Nicosia (Ercan)', EDI: 'Edinburgh', EFL: 'Kefalonia', EIS: 'Tortola', EMA: 'East Midlands', ENU: 'Enugu', FEZ: 'Fez', FKB: 'Karlsruhe', FLR: 'Florence', FMO: 'Münster', FUE: 'Fuerteventura', GOA: 'Genoa', GOT: 'Gothenburg',
  GOX: 'Goa', GOI: 'Goa', GRZ: 'Graz', GVA: 'Geneva', HHN: 'Frankfurt (Hahn)', HND: 'Tokyo', HRI: 'Hambantota', IAD: 'Washington', IBZ: 'Ibiza', ILO: 'Iloilo', ISB: 'Islamabad', IST: 'Istanbul', KGS: 'Kos', KIX: 'Osaka', KNO: 'Medan', KRK: 'Kraków',
  KUL: 'Kuala Lumpur', KUT: 'Kutaisi', LEJ: 'Leipzig', LIL: 'Lille', LIN: 'Milan', LJU: 'Ljubljana', LPA: 'Gran Canaria', LTN: 'London', LYS: 'Lyon', MAH: 'Menorca', MCO: 'Orlando', MCT: 'Muscat', MFM: 'Macau', MRS: 'Marseille',
  MRU: 'Mauritius', MVD: 'Montevideo', MXP: 'Milan', NAP: 'Naples', NBE: 'Enfidha', NDR: 'Nador', NGO: 'Nagoya', NOC: 'Knock', NRN: 'Weeze', NRT: 'Tokyo', OKA: 'Okinawa', ORN: 'Oran', OSR: 'Ostrava', OTP: 'Bucharest', OUD: 'Oujda', OVD: 'Asturias',
  PAD: 'Paderborn', PIE: 'St. Petersburg (Florida)', PNR: 'Pointe-Noire', PTY: 'Panama City', PVK: 'Preveza', RHO: 'Rhodes', RMU: 'Murcia', RNS: 'Rennes', RTB: 'Roatán', RUN: 'Réunion', RZE: 'Rzeszów', SAW: 'Istanbul', SDJ: 'Sendai', SEZ: 'Mahé', SID: 'Sal', SKP: 'Skopje',
  SPC: 'La Palma', SPX: 'Cairo (Sphinx)', SUV: 'Suva', SWA: 'Shantou', SXR: 'Srinagar', SZB: 'Kuala Lumpur', SZF: 'Samsun', TIA: 'Tirana', TPE: 'Taipei', TRN: 'Turin', TRS: 'Trieste', TSF: 'Venice (Treviso)', TZL: 'Tuzla', VCE: 'Venice', VRN: 'Verona', VVO: 'Vladivostok',
  WMI: 'Warsaw (Modlin)', XNN: 'Xining', ZAG: 'Zagreb', ZBR: 'Chabahar', EWR: 'New York (Newark)', DWC: 'Dubai', MLA: 'Malta', KEF: 'Reykjavik', HNL: 'Honolulu', FRA: 'Frankfurt', PMI: 'Palma de Mallorca', BVA: 'Paris (Beauvais)', CRL: 'Brussels (Charleroi)',
  LGW: 'London', LHR: 'London', STN: 'London', LCY: 'London', SEN: 'London (Southend)', CDG: 'Paris', ORY: 'Paris', KTW: 'Katowice', PGU: 'Asaluyeh', CKG: 'Chongqing', AZA: 'Phoenix (Mesa)', LOP: 'Lombok', CEB: 'Cebu', SAL: 'San Salvador', GPA: 'Patras',
};

/** The city to show for an airport: the metro name, else the municipality without province codes and districts. */
export function cityOf(iata: string | null, city: string): string {
  const known = iata ? CITY[iata] : undefined;
  if (known) return known;
  // "Oslo (Gardermoen)", "Pisa (PI)", "Bristol, Somerset" → the city alone.
  return city.replace(/\s*\([^)]*\)?\s*$/, '').replace(/,.*$/, '').trim() || city;
}

/** German names of cities that have one (2026-12-28); all others are the same in both languages. By IATA code. */
const CITY_DE: Readonly<Record<string, string>> = {
  VIE: 'Wien', MUC: 'München', CGN: 'Köln', NUE: 'Nürnberg', ZRH: 'Zürich', GVA: 'Genf', DUS: 'Düsseldorf', MXP: 'Mailand', LIN: 'Mailand', BGY: 'Mailand (Bergamo)', FCO: 'Rom', CIA: 'Rom', VCE: 'Venedig', TSF: 'Venedig (Treviso)',
  NAP: 'Neapel', FLR: 'Florenz', GOA: 'Genua', LIS: 'Lissabon', ATH: 'Athen', CPH: 'Kopenhagen', WAW: 'Warschau', WMI: 'Warschau (Modlin)', KRK: 'Krakau', PRG: 'Prag', OTP: 'Bukarest', BEG: 'Belgrad', SVO: 'Moskau', DME: 'Moskau',
  VKO: 'Moskau', LED: 'Sankt Petersburg', BRU: 'Brüssel', CRL: 'Brüssel (Charleroi)', CAI: 'Kairo', SPX: 'Kairo (Sphinx)', PEK: 'Peking', PKX: 'Peking', PVG: 'Schanghai', SHA: 'Schanghai', HND: 'Tokio', NRT: 'Tokio', SIN: 'Singapur',
  DEL: 'Delhi', IKA: 'Teheran', THR: 'Teheran', NCE: 'Nizza', SXB: 'Straßburg', MEX: 'Mexiko-Stadt', HAV: 'Havanna', WRO: 'Breslau', GDN: 'Danzig', GOT: 'Göteborg', ANR: 'Antwerpen', LUX: 'Luxemburg', EVN: 'Eriwan', TBS: 'Tiflis',
  RHO: 'Rhodos', CFU: 'Korfu', HER: 'Heraklion', CPT: 'Kapstadt', BGW: 'Bagdad', RUH: 'Riad', JED: 'Dschidda', DAM: 'Damaskus', ALG: 'Algier', RAK: 'Marrakesch', HKG: 'Hongkong', TFS: 'Teneriffa', TFN: 'Teneriffa', MAH: 'Menorca',
  NIC: 'Nikosia', ECN: 'Nikosia (Ercan)', KIV: 'Chișinău', RMO: 'Chișinău', IEV: 'Kiew', KBP: 'Kiew', TSE: 'Astana', TAS: 'Taschkent', ALA: 'Almaty', DAR: 'Daressalam', ADD: 'Addis Abeba', MCT: 'Maskat', KRT: 'Khartum', DKR: 'Dakar',
  TPE: 'Taipeh', CMB: 'Colombo', MNL: 'Manila', ICN: 'Seoul', GMP: 'Seoul', PUS: 'Busan', SOU: 'Southampton', BSL: 'Basel / Mülhausen', POZ: 'Posen', SZZ: 'Stettin', TUN: 'Tunis', MLE: 'Malé', KWI: 'Kuwait', SEZ: 'Mahé', PTY: 'Panama-Stadt', GUA: 'Guatemala-Stadt',
};

/** The airports' cities in the language of the screen (from their English names, kept in `english`). */
export function localizeCities(airports: { iata: string | null; city: string }[], language: 'en' | 'de'): void {
  for (const a of airports) {
    const en = english.get(a) ?? a.city;
    english.set(a, en);
    a.city = (language === 'de' && a.iata ? CITY_DE[a.iata] : undefined) ?? en;
  }
}
const english = new WeakMap<object, string>();

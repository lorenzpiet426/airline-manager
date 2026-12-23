// Other names people type for big airports' cities: German names, and the city where the airport data only names the
// suburb (Brussels' airport is listed under "Zaventem"). By IATA code, found in both languages.
export const CITY_ALIASES: Readonly<Record<string, string>> = {
  VIE: 'Wien', MUC: 'München, Muenchen', CGN: 'Köln, Cologne, Koeln', NUE: 'Nürnberg, Nuernberg', ZRH: 'Zürich, Zuerich', GVA: 'Genf', DUS: 'Düsseldorf, Duesseldorf',
  MXP: 'Milan, Mailand, Milano', LIN: 'Milan, Mailand, Milano', BGY: 'Milan, Mailand, Milano, Bergamo', FCO: 'Rom, Roma', CIA: 'Rom, Rome, Roma', VCE: 'Venice, Venedig', TSF: 'Venice, Venedig',
  NAP: 'Naples, Neapel', FLR: 'Florence, Florenz', TRN: 'Turin, Torino', LIS: 'Lissabon, Lisboa', ATH: 'Athens, Athen', CPH: 'Kopenhagen', WAW: 'Warschau', KRK: 'Krakow, Krakau',
  PRG: 'Prag, Praha', OTP: 'Bucharest, Bukarest', BEG: 'Belgrad', SVO: 'Moskau', DME: 'Moskau, Moscow', VKO: 'Moskau, Moscow', LED: 'Saint Petersburg, Sankt Petersburg', BRU: 'Brussels, Brüssel, Bruxelles',
  CRL: 'Brussels, Brüssel', CAI: 'Kairo', PEK: 'Peking', PKX: 'Peking, Beijing', PVG: 'Schanghai', SHA: 'Schanghai', HND: 'Tokio', NRT: 'Tokio, Tokyo', SIN: 'Singapur', DEL: 'Delhi, Neu-Delhi', IKA: 'Teheran',
  NCE: 'Nizza', SXB: 'Straßburg', MEX: 'Mexiko-Stadt', HAV: 'Havanna', WRO: 'Breslau', GDN: 'Danzig, Gdansk', GOT: 'Gothenburg, Göteborg', SVQ: 'Sevilla', ANR: 'Antwerpen', LUX: 'Luxemburg',
  ZAG: 'Zagreb', LJU: 'Ljubljana, Laibach', TIA: 'Tirana', SKP: 'Skopje', SOF: 'Sofia', EVN: 'Eriwan', TBS: 'Tiflis', RHO: 'Rhodos', CFU: 'Corfu, Korfu', CHQ: 'Chania, Kreta, Crete', HER: 'Iraklio, Kreta, Crete',
  CTA: 'Sizilien, Sicily', PMO: 'Sizilien, Sicily', CAG: 'Sardinien, Sardinia', OLB: 'Sardinien, Sardinia', PMI: 'Mallorca, Majorca', TFS: 'Teneriffa, Kanaren, Canary Islands', TFN: 'Teneriffa, Kanaren, Canary Islands', LPA: 'Gran Canaria, Kanaren, Canary Islands',
  FUE: 'Fuerteventura, Kanaren, Canary Islands', ACE: 'Lanzarote, Kanaren, Canary Islands', CPT: 'Kapstadt', BGW: 'Bagdad', KWI: 'Kuwait', RUH: 'Riad', JED: 'Dschidda', DAM: 'Damaskus', ALG: 'Algier', RAK: 'Marrakesch, Marrakech',
  MLE: 'Malediven, Maldives', HKG: 'Hongkong', TLV: 'Tel Aviv', CDG: 'Paris', ORY: 'Paris', BVA: 'Paris', LHR: 'London', LGW: 'London', STN: 'London', LTN: 'London', LCY: 'London', IST: 'Istanbul', SAW: 'Istanbul',
  JFK: 'New York', EWR: 'New York', LGA: 'New York', KEF: 'Island, Iceland, Reykjavik', MLA: 'Malta', LCA: 'Zypern, Cyprus', PFO: 'Zypern, Cyprus', BKK: 'Bangkok', DMK: 'Bangkok', KUL: 'Kuala Lumpur', CGK: 'Jakarta',
};

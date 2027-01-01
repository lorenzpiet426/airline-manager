import { useTranslation } from 'react-i18next';
import { Panel } from '../components/Panel';
import { SourceTag } from '../components/SourceTag';
import type { SourceTag as Tag } from '../../engine/realAirlines';
import { Note } from '../components/Note';

/** Every dataset the game uses, with its licence and a link. Details: docs/DATA_SOURCES.md in the repository. */
const SOURCES: { key: string; name: string; licence: string; url: string }[] = [
  { key: 'ourairports', name: 'OurAirports', licence: 'Public domain', url: 'https://ourairports.com/data/' },
  { key: 'geonames', name: 'GeoNames', licence: 'CC BY 4.0', url: 'https://www.geonames.org/' },
  { key: 'worldbank', name: 'World Bank Open Data', licence: 'CC BY 4.0', url: 'https://data.worldbank.org/' },
  { key: 'naturalearth', name: 'Natural Earth', licence: 'Public domain', url: 'https://www.naturalearthdata.com/' },
  { key: 'osm', name: 'OpenStreetMap \u2014 airport layouts (runways, terminals, stands), \u00a9 OpenStreetMap contributors', licence: 'ODbL 1.0', url: 'https://www.openstreetmap.org/copyright' },
  { key: 'openfreemap', name: 'OpenFreeMap (map fonts)', licence: 'SIL OFL / free service', url: 'https://openfreemap.org/' },
  { key: 'wikipedia', name: 'Wikipedia (English) — Wikipedia contributors', licence: 'CC BY-SA 4.0', url: 'https://en.wikipedia.org/' },
  { key: 'wikidata', name: 'Wikidata', licence: 'CC0', url: 'https://www.wikidata.org/' },
  { key: 'eurostat', name: 'Eurostat — air passenger transport (avia_par)', licence: 'Eurostat reuse policy', url: 'https://ec.europa.eu/eurostat' },
  { key: 'bts', name: 'U.S. DOT Bureau of Transportation Statistics — Airline Origin and Destination Survey (DB1B)', licence: 'Public domain', url: 'https://www.transtats.bts.gov/' },
  { key: 'aircargo', name: 'Air cargo: airport tonnages (ACI World, airport annual reports incl. Vienna Airport 2024), market rates (IATA, TAC Index press releases), cargo airlines (Wikipedia)', licence: 'Facts / CC BY-SA 4.0', url: 'https://www.viennaairport.com/en/company/investor_relations/news/traffic_results' },
  { key: 'rankings', name: 'Rankings and awards: Skytrax World Airline Awards 2025 (lists of winners), EUROCONTROL CODA 2024 and US BTS on-time statistics, Cirium on-time reports, IATA industry margins', licence: 'Facts', url: 'https://www.worldairlineawards.com/' },
  { key: 'touroperators', name: 'Tour operators and ACMI companies (Wikipedia articles; destination lists of European leisure airlines)', licence: 'Facts / CC BY-SA 4.0', url: 'https://en.wikipedia.org/wiki/Tour_operator' },
  { key: 'eia', name: 'U.S. Energy Information Administration — jet fuel prices', licence: 'Public domain', url: 'https://www.eia.gov/' },
  { key: 'bls', name: 'U.S. Bureau of Labor Statistics — consumer price index (CPI-U)', licence: 'Public domain', url: 'https://www.bls.gov/cpi/' },
  { key: 'gsod', name: 'NOAA National Centers for Environmental Information — Global Surface Summary of the Day (GSOD), 2015–2024', licence: 'Public domain (U.S. government; WMO Resolution 40 data)', url: 'https://www.ncei.noaa.gov/access/metadata/landing-page/bin/iso?id=gov.noaa.ncdc:C00516' },
  { key: 'bis', name: 'Bank for International Settlements (BIS) — central bank policy rates', licence: 'BIS terms: free use, source cited', url: 'https://data.bis.org/topics/CBPOL' },
  { key: 'fed', name: 'Federal Reserve Board — H.10 foreign exchange rates', licence: 'Public domain', url: 'https://www.federalreserve.gov/releases/h10/hist/' },
  { key: 'ecb', name: 'European Central Bank — euro reference rates', licence: 'Reuse with attribution', url: 'https://www.ecb.europa.eu/' },
  { key: 'faa', name: 'FAA Aircraft Registry', licence: 'Public domain', url: 'https://registry.faa.gov/' },
  { key: 'tc', name: 'Transport Canada — Canadian Civil Aircraft Register', licence: 'Non-commercial reuse with attribution', url: 'https://tc.canada.ca/' },
  { key: 'austrocontrol', name: 'Austro Control — Luftfahrzeugregister', licence: 'Public register', url: 'https://www.austrocontrol.at/' },
  { key: 'iaa', name: 'Irish Aviation Authority — aircraft register', licence: 'Public register', url: 'https://www.iaa.ie/' },
  { key: 'slots', name: 'IATA Worldwide Airport Slot Guidelines; slot coordinators (ACL, FHKD, SCA …)', licence: 'Facts', url: 'https://www.iata.org/en/programs/ops-infra/slots/' },
  { key: 'reports', name: 'Airline and airport annual reports (Austrian Airlines / Lufthansa Group, Ryanair, Flughafen Wien)', licence: 'Facts', url: 'https://www.austrianairlines.ag/' },
  { key: 'listed', name: 'Listed airlines: annual reports and stock exchange prices (Lufthansa, IAG, Air France-KLM, Ryanair, easyJet, Wizz Air, Delta …); results 2024 of the airlines on the career ladder (SWISS, KLM, Iberia, TAP, LOT, Aegean, El Al, Icelandair …); EU takeover, transparency and air services rules', licence: 'Facts', url: 'https://eur-lex.europa.eu/eli/reg/2008/1008/oj' },
  { key: 'openskies', name: 'U.S. Department of State — Open Skies Partners (list of 19 August 2013, via ICAO); Wikipedia "Freedoms of the air", "EU–UK Trade and Cooperation Agreement"; ICAO list of parties to the 1956 Paris agreement; EUR-Lex 87/602/EEC; UK Hansard 1985', licence: 'Public domain / CC BY-SA 4.0', url: 'https://www.state.gov/open-skies-partners/' },
  { key: 'onboard', name: 'Gogo, Viasat, Panasonic Avionics, Starlink Aviation and airlines\u2019 published figures on in-flight connectivity and entertainment; airline catering cost disclosures', licence: 'Facts', url: 'https://www.starlink.com/business/aviation' },
  { key: 'incentives', name: 'European Commission: Guidelines on State aid to airports and airlines (2014/C 99/03), Community guidelines on financing of airports and start-up aid (2005/C 312/01), Charleroi decision 2004/393/EC; airports\u2019 published incentive schemes', licence: 'Facts / EU legal texts', url: 'https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:52014XC0404(01)' },
  { key: 'groundings', name: 'Wikipedia: Boeing 737 MAX groundings, Boeing 787 Dreamliner battery problems, Pratt & Whitney PW1000G, Rolls-Royce Trent 1000, American Airlines Flight 191, Air France Flight 4590, United Airlines Flight 328, Alaska Airlines Flight 1282', licence: 'CC BY-SA 4.0 (facts)', url: 'https://en.wikipedia.org/wiki/Boeing_737_MAX_groundings' },
  { key: 'climate', name: 'EU ETS (ESMA, EEA), UK ETS, ICAO CORSIA, ReFuelEU Aviation (EU) 2023/2405, UK SAF Mandate; national ticket taxes (usp.gv.at, Bundesregierung, gov.uk APD, Belastingdienst, ecologie.gouv.fr, IRS …)', licence: 'Facts / public domain', url: 'https://climate.ec.europa.eu/eu-action/transport-decarbonisation/reducing-emissions-aviation_en' },
  { key: 'hardcore', name: 'EUROCONTROL CRCO unit rates and route-charge formula; airports\' published charges; ECB reference rates; OECD corporate tax statistics', licence: 'Facts / public domain', url: 'https://www.eurocontrol.int/service/route-charges' },
  { key: 'noise', name: 'ICAO Annex 16 noise chapters; EASA type-certificate noise data sheets; Directive 92/14/EEC, 2002/30/EC, Regulation (EU) 598/2014; US ANCA 1990 / FAA 2012; UK DfT night flight restrictions (Dec 2024); Schiphol Airport Traffic Decree; airports\' noise charges', licence: 'Facts / public domain', url: 'https://www.easa.europa.eu/en/domains/environment/easa-certification-noise-levels' },
  { key: 'manufacturers', name: 'Aircraft manufacturers (published figures)', licence: 'Facts', url: 'https://www.airbus.com/' },
  { key: 'plex', name: 'IBM Plex fonts', licence: 'SIL OFL', url: 'https://github.com/IBM/plex' },
];

const TAGS: Tag[] = ['official', 'wikipedia', 'hand-checked', 'modelled'];

export function SourcesScreen() {
  const { t } = useTranslation();
  return (
    <div className="screen screen--narrow">
      <h1 className="screen__title">{t('sources.title')}</h1>
      <p className="muted">{t('sources.intro')}</p>

      <Panel title={t('sources.tagsTitle')}>
        <dl className="facts">
          {TAGS.map((tag) => (
            <FactTag key={tag} tag={tag} text={t(`sources.tagHint.${tag}`)} />
          ))}
        </dl>
      </Panel>

      <Panel title={t('sources.listTitle')} code={String(SOURCES.length)}>
        <ul className="source-list">
          {SOURCES.map((s) => (
            <li key={s.key}>
              <a href={s.url} target="_blank" rel="noreferrer" className="source-list__name">
                {s.name}
              </a>
              <span className="muted small"> · {s.licence}</span>
              <p className="small">{t(`sources.use.${s.key}`)}</p>
            </li>
          ))}
        </ul>
        <Note>{t('sources.notes')}</Note>
      </Panel>
    </div>
  );
}

function FactTag({ tag, text }: { tag: Tag; text: string }) {
  return (
    <>
      <dt>
        <SourceTag tag={tag} />
      </dt>
      <dd className="small">{text}</dd>
    </>
  );
}

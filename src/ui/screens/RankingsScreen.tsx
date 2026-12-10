import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { REGIONS, type Region } from '../../data/rankings';
import { placeOf, ranked, rankingRows, type Award, type RankMetric, type RankRow } from '../../engine/rankings';
import { countryName, formatNumber } from '../../i18n/format';
import { useSettings } from '../../settings/settings';
import { Panel } from '../components/Panel';
import { Segmented } from '../components/Segmented';
import { TailFin } from '../components/TailFin';
import { airlineName } from '../game/airlineName';
import { useEngineWorld } from '../game/useEngineWorld';
import { usePlayer } from '../game/usePlayer';
import { hrefFor } from '../navigation';

const METRICS: readonly RankMetric[] = ['fleet', 'routes', 'margin', 'onTime', 'satisfaction'];
const SHOWN = 50;

/** Rankings of all airlines in the game and the yearly industry awards (Phase 13.2). */
export function RankingsScreen() {
  const { t } = useTranslation();
  const { language } = useSettings();
  const { game, airline } = usePlayer();
  const world = useEngineWorld();
  const [metric, setMetric] = useState<RankMetric>('fleet');
  const [region, setRegion] = useState<Region | 'world'>('world');
  // Recomputed once a game day (the figures change slowly).
  const day = game ? Math.floor(game.time / 1440) : 0;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const rows = useMemo(() => (game && world ? rankingRows(game, world) : []), [world, day, game?.airlines]);
  if (!game || !world) return <div className="screen"><h1 className="screen__title">{t('rankings.title')}</h1><p className="muted">{t('rankings.noGame')}</p></div>;

  const reg = region === 'world' ? undefined : region;
  const list = ranked(rows, metric, reg);
  const mineIds = rows.filter((r) => r.player).map((r) => r.id);
  const top = list.slice(0, SHOWN);
  const extra = list.map((r, i) => ({ r, place: i + 1 })).filter(({ r, place }) => r.player && place > SHOWN);
  const value = (r: RankRow, m: RankMetric) => {
    const v = r[m];
    if (v === null) return '—';
    if (m === 'margin' || m === 'onTime') return `${formatNumber(language, v * 100, 1)} %`;
    if (m === 'satisfaction') return formatNumber(language, v, 0);
    return formatNumber(language, v);
  };
  const nameOf = (r: RankRow) => (r.player ? r.name : airlineName(t, language, r.name));
  const row = (r: RankRow, place: number) => (
    <tr key={r.id} className={r.player ? 'row--mine' : undefined}>
      <td className="num mono">{place}</td>
      <td>
        <span className="rank-name">
          <TailFin primary={r.colors.primary} secondary={r.colors.secondary} size={20} />
          {r.player ? <strong>{nameOf(r)}</strong> : <a href={hrefFor('airlines', { id: r.id })}>{nameOf(r)}</a>}
        </span>
      </td>
      <td className="small muted">{r.country ? countryName(language, r.country, r.country) : '—'}</td>
      <td className="small">{t(`rankings.model.${r.model}`)}</td>
      <td className="num mono">{value(r, metric)}</td>
    </tr>
  );

  return (
    <div className="screen">
      <h1 className="screen__title">{t('rankings.title')}</h1>
      <p className="muted">{t('rankings.intro', { count: rows.length })}</p>

      {airline && (
        <Panel title={t('rankings.yourPlaces')} code="RANK">
          <table className="table">
            <thead>
              <tr>
                <th>{t('rankings.measure')}</th>
                <th className="num">{t('rankings.value')}</th>
                <th className="num">{t('rankings.world')}</th>
                <th className="num">{t(`rankings.region.${rows.find((r) => r.id === airline.id)?.region ?? 'EU'}`)}</th>
              </tr>
            </thead>
            <tbody>
              {METRICS.map((m) => {
                const mine = rows.find((r) => r.id === airline.id);
                const p = placeOf(rows, m, airline.id);
                const pr = mine ? placeOf(rows, m, airline.id, mine.region) : null;
                return (
                  <tr key={m}>
                    <td>{t(`rankings.metric.${m}`)}</td>
                    <td className="num mono">{mine ? value(mine, m) : '—'}</td>
                    <td className="num mono">{p ?? '—'}</td>
                    <td className="num mono">{pr ?? '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="muted small">{t('rankings.yourNote')}</p>
        </Panel>
      )}

      <Segmented label={t('rankings.measure')} value={metric} options={METRICS.map((m) => ({ value: m, label: t(`rankings.metric.${m}`) }))} onChange={setMetric} />
      <Segmented
        label={t('rankings.regionLabel')}
        value={region}
        options={[{ value: 'world' as const, label: t('rankings.world') }, ...REGIONS.map((r) => ({ value: r, label: t(`rankings.region.${r}`) }))]}
        onChange={setRegion}
      />

      <Panel title={`${t(`rankings.metric.${metric}`)} · ${region === 'world' ? t('rankings.world') : t(`rankings.region.${region}`)}`} code="TOP">
        <p className="muted small">{t(`rankings.explain.${metric}`)}</p>
        <div className="table-scroll">
          <table className="table">
            <thead>
              <tr>
                <th className="num">#</th>
                <th>{t('rankings.airline')}</th>
                <th>{t('rankings.country')}</th>
                <th>{t('rankings.type')}</th>
                <th className="num">{t(`rankings.metric.${metric}`)}</th>
              </tr>
            </thead>
            <tbody>
              {top.map((r, i) => row(r, i + 1))}
              {extra.map(({ r, place }) => row(r, place))}
            </tbody>
          </table>
        </div>
        <p className="muted small">{t('rankings.modelledNote')}</p>
      </Panel>

      <AwardsPanel awards={game.awards ?? []} mine={mineIds} />
    </div>
  );
}

function AwardsPanel({ awards, mine }: { awards: readonly Award[]; mine: readonly string[] }) {
  const { t } = useTranslation();
  const { language } = useSettings();
  const years = [...new Set(awards.map((a) => a.year))].sort((a, b) => b - a);
  const [year, setYear] = useState<number | null>(null);
  const shown = year ?? years[0];
  const won = awards.filter((a) => mine.includes(a.id));
  const label = (a: Award) => (a.kind === 'region' ? t('rankings.award.region', { region: t(`rankings.region.${a.region}`) }) : t(`rankings.award.${a.kind}`));
  return (
    <Panel title={t('rankings.awardsTitle')} code="AWD">
      <p className="muted small">{t('rankings.awardsIntro')}</p>
      {shown === undefined ? (
        <p className="small">{t('rankings.noAwards')}</p>
      ) : (
        <>
          {years.length > 1 && (
            <label className="field">
              <span className="field__label">{t('rankings.year')}</span>
              <select className="input" value={shown} onChange={(e) => setYear(Number(e.target.value))}>
                {years.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </label>
          )}
          <table className="table">
            <tbody>
              {awards
                .filter((a) => a.year === shown)
                .map((a) => (
                  <tr key={`${a.kind}-${a.region ?? ''}`} className={mine.includes(a.id) ? 'row--mine' : undefined}>
                    <td className="small">{label(a)}</td>
                    <td>{a.player ? <strong>{a.name}</strong> : airlineName(t, language, a.name)}</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </>
      )}
      {won.length > 0 && (
        <>
          <h3 className="small">{t('rankings.yourAwards')}</h3>
          <ul className="plain-list small">
            {won.map((a) => (
              <li key={`${a.year}-${a.kind}-${a.region ?? ''}`}>
                {a.year} · {label(a)}
              </li>
            ))}
          </ul>
        </>
      )}
    </Panel>
  );
}

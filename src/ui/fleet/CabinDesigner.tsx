// Designing a cabin on its seat map (2026-12-22): presets, the classes on or off, the map (tap a class to edit it,
// drag the border behind it), and for the class tapped its seat, legroom (a slider: rows spread out or squeeze
// together and economy behind takes up the rest) and rows. Used by the cabin editor and the standard layouts.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { AircraftType } from '../../data/aircraft';
import { abreast, CLASSES, expectedScore, fillEconomy, PRODUCTS, PRODUCTS_OF, rowsOf, seatScore, standardCabin, stylesFor, totalSeats } from '../../engine/cabins';
import { refillLast, rowsFree, seatMap, withPitch, withRows } from '../../engine/seatMap';
import type { CabinClass, CabinLayout, CabinSection, SeatProduct } from '../../engine/state';
import { SeatMap } from './SeatMap';
import { Note } from '../components/Note';

/** Classes this aircraft can have (first class only on wide-bodies, nothing but economy on the smallest types). */
export const classesFor = (type: AircraftType) => CLASSES.filter((cls) => PRODUCTS_OF[cls].some((p) => abreast(type, p) > 0));

/** Score label: how a seat compares with what passengers expect of its class on short and long flights. */
export function Comfort({ section }: { section: Pick<CabinSection, 'cls' | 'product' | 'pitch'> }) {
  const { t } = useTranslation();
  const chip = (h: 0 | 1) => {
    const score = Math.round(seatScore(section.product, section.pitch, h));
    const diff = score - expectedScore(section.cls, h);
    const level = diff >= -2 ? 'normal' : diff >= -10 ? 'caution' : 'warning';
    return (
      <span className={`chip chip--${level} mono`} title={t('cabin.expected', { score: Math.round(expectedScore(section.cls, h)) })}>
        {t(h ? 'cabin.long' : 'cabin.short')} {score}
      </span>
    );
  };
  return (
    <span className="cabin-comfort">
      {chip(0)}
      {chip(1)}
    </span>
  );
}

const order = (list: CabinLayout) => [...list].sort((a, b) => CLASSES.indexOf(a.cls) - CLASSES.indexOf(b.cls));

export function CabinDesigner({ type, cabin, onChange }: { type: AircraftType; cabin: CabinLayout; onChange: (cabin: CabinLayout) => void }) {
  const { t } = useTranslation();
  const [picked, setPicked] = useState<CabinClass | null>(cabin[0]?.cls ?? null);
  const classes = classesFor(type);
  const section = (cls: CabinClass) => cabin.find((s) => s.cls === cls);
  const selected = picked && section(picked) ? picked : (cabin[0]?.cls ?? null);
  const s = selected ? section(selected) : undefined;
  const geo = seatMap(type, cabin);

  const toggle = (cls: CabinClass, on: boolean) => {
    if (!on) {
      const rest = cabin.filter((x) => x.cls !== cls);
      onChange(rest.length ? refillLast(type, rest) : rest);
      return;
    }
    const product = PRODUCTS_OF[cls].find((p) => abreast(type, p) > 0)!;
    const pitch = cls === 'J' && product === 'euro' ? 31 : Math.round((PRODUCTS[product].pitch[0] + PRODUCTS[product].pitch[1]) / 2);
    const next = order([...cabin, { cls, product, pitch, seats: 2 * abreast(type, product) }]);
    onChange(next[next.length - 1]!.cls === cls ? next : refillLast(type, next));
    setPicked(cls);
  };
  const setProduct = (x: CabinSection, product: SeatProduct) => {
    const [lo, hi] = PRODUCTS[product].pitch;
    const next = cabin.map((c) => (c.cls === x.cls ? { cls: c.cls, product, pitch: Math.min(hi, Math.max(lo, c.pitch)), seats: rowsOf(type, c) * abreast(type, product) } : c));
    onChange(next[next.length - 1]!.cls === x.cls ? next : refillLast(type, next));
  };

  return (
    <div className="cabin-designer">
      <div className="field">
        <span className="field__label">{t('cabin.presets')}</span>
        <div className="button-row">
          {stylesFor(type).map((style) => (
            <button key={style} type="button" className="button button--small" onClick={() => onChange(standardCabin(type, style))}>
              {t(`cabin.style.${style}`)}
            </button>
          ))}
        </div>
      </div>

      <div className="cabin-designer__classes" role="group" aria-label={t('seatmap.classes')}>
        {classes.map((cls) => {
          const on = !!section(cls);
          return (
            <label key={cls} className={`chip cabin-designer__toggle${on ? ' cabin-designer__toggle--on' : ''}`}>
              <input type="checkbox" checked={on} onChange={(e) => toggle(cls, e.target.checked)} disabled={on && cabin.length === 1} />
              <span className={`cls-dot cls-dot--${cls}`} aria-hidden="true" />
              {t(`cabin.class.${cls}`)}
              {on && <span className="mono"> {section(cls)!.seats}</span>}
            </label>
          );
        })}
      </div>

      <SeatMap type={type} cabin={cabin} selected={selected} onSelect={setPicked} onBorder={(cls, rows) => onChange(withRows(type, cabin, cls, rows))} />
      <p className="muted small mono">
        {t('cabin.summary', { seats: totalSeats(cabin), max: type.seats.max, used: Math.round(((geo.lengthIn - Math.max(0, geo.freeIn)) / geo.lengthIn) * 100) })}
        {geo.freeIn > 0 && cabin.length > 0 && ` · ${t('seatmap.freeRows', { count: rowsFree(geo, cabin[cabin.length - 1]!.pitch) })}`}
      </p>
      <Note>{t('seatmap.hint')}</Note>

      {s && (
        <div className="cabin-designer__panel">
          <div className="cabin-designer__head">
            <span className={`cls-dot cls-dot--${s.cls}`} aria-hidden="true" />
            <strong>{t(`cabin.class.${s.cls}`)}</strong>
            <span className="mono muted">{t('cabin.rowsValue', { rows: rowsOf(type, s), seats: s.seats })}</span>
            <Comfort section={s} />
          </div>
          {(() => {
            const products = PRODUCTS_OF[s.cls].filter((p) => abreast(type, p) > 0);
            return (
              <label className="field">
                <span className="field__label">{t('cabin.product')}</span>
                {products.length > 1 ? (
                  <select className="input" value={s.product} onChange={(e) => setProduct(s, e.target.value as SeatProduct)}>
                    {products.map((p) => (
                      <option key={p} value={p}>
                        {t(`cabin.productName.${p}`)} · {t('cabin.abreast', { count: abreast(type, p) })}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="mono">
                    {t(`cabin.productName.${s.product}`)} · {t('cabin.abreast', { count: abreast(type, s.product) })}
                  </span>
                )}
                <span className="muted small">{t(`cabin.productHint.${s.product}`)}</span>
              </label>
            );
          })()}
          <label className="field">
            <span className="field__label">
              {t('seatmap.legroom')}: <span className="mono">{s.pitch}″ ({Math.round(s.pitch * 2.54)} cm)</span>
            </span>
            <input
              type="range"
              className="slider"
              min={PRODUCTS[s.product].pitch[0]}
              max={PRODUCTS[s.product].pitch[1]}
              step={1}
              value={s.pitch}
              onChange={(e) => onChange(withPitch(type, cabin, s.cls, Number(e.target.value)))}
            />
            <span className="muted small">{t('seatmap.legroomHint')}</span>
          </label>
          <div className="field">
            <span className="field__label">{t('cabin.rows')}</span>
            <div className="stepper">
              <button type="button" className="button" aria-label={t('cabin.less')} onClick={() => onChange(withRows(type, cabin, s.cls, rowsOf(type, s) - 1))} disabled={rowsOf(type, s) <= 1}>
                −
              </button>
              <span className="stepper__value mono">{t('cabin.rowsValue', { rows: rowsOf(type, s), seats: s.seats })}</span>
              <button type="button" className="button" aria-label={t('cabin.more')} onClick={() => onChange(withRows(type, cabin, s.cls, rowsOf(type, s) + 1))}>
                +
              </button>
            </div>
          </div>
        </div>
      )}
      {section('Y') && (
        <button type="button" className="button button--small" onClick={() => onChange(fillEconomy(type, cabin.filter((x) => x.cls !== 'Y'), section('Y')!.pitch))}>
          {t('cabin.fill')}
        </button>
      )}
      <Note>{t('cabin.comfortNote')}</Note>
    </div>
  );
}

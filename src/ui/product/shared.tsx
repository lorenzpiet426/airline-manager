import { useTranslation } from 'react-i18next';
import type { ProductView } from '../../engine/products';

/** The name the player gave a product, or the default one of a standard product. */
export function useProductName() {
  const { t } = useTranslation();
  return (v: Pick<ProductView, 'name' | 'scope' | 'cls'>): string => v.name ?? t(`products.std.${v.scope ?? 'near'}`, { cls: t(`cabin.class.${v.cls}`) });
}

/** A product's rating on a line, with the mark where passengers expect this kind of airline to be. */
export function RatingBar({ rating }: { rating: number }) {
  const { t } = useTranslation();
  const n = Math.round(rating);
  const tone = n >= 62 ? 'up' : n <= 58 ? 'down' : 'even';
  return (
    <div className="rating-bar">
      <strong className={`rating-bar__no mono verdict--${tone}`}>{n}</strong>
      <span className="rating-bar__track" role="img" aria-label={t('products.ratingLabel', { n })}>
        <span className={`rating-bar__fill rating-bar__fill--${tone}`} style={{ width: `${n}%` }} />
        <span className="rating-bar__mark" />
      </span>
      <span className="small muted">{t(`products.ratingWord.${tone}`)}</span>
    </div>
  );
}

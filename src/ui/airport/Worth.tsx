// What something you built brings a week, after its running costs (2026-12-29): worked out in the background each week.
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ownedWorth } from '../../game/store';
import { Note } from '../components/Note';

export function Worth({ airlineId, id, week, book }: { airlineId: string; id: string; /** Asks again when it changes. */ week: number; book: (usd: number) => string }) {
  const { t } = useTranslation();
  const [usd, setUsd] = useState<number | null>(null);
  useEffect(() => {
    let live = true;
    void ownedWorth(airlineId, id).then((x) => live && setUsd(x));
    return () => {
      live = false;
    };
  }, [airlineId, id, week]);
  if (usd === null) return <Note>…</Note>;
  return (
    <p className="small">
      {t('services.worth')} <strong className={`mono ${usd >= 0 ? 'text--normal' : 'text--warning'}`}>{book(usd)}</strong>
    </p>
  );
}

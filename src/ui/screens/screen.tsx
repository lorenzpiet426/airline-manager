import { Suspense, lazy, useState, type ComponentType } from 'react';

const loaders: (() => Promise<unknown>)[] = [];

/** After an update a part of the old version may be gone from the server: start again with the new version (once). */
function startAgain(error: unknown): Promise<never> {
  if (sessionStorage.getItem('am.reloaded') === __APP_BUILD__) throw error;
  sessionStorage.setItem('am.reloaded', __APP_BUILD__);
  location.reload();
  return new Promise(() => {});
}

/**
 * A screen that is downloaded by itself. Once it is there it draws at once, without an empty moment in between. (Which of
 * the two is used is settled when the screen opens: changing it later would forget what was typed in.)
 */
export function screen<P extends object>(load: () => Promise<ComponentType<P>>): ComponentType<P> {
  let ready: ComponentType<P> | null = null;
  const get = () => load().then((c) => (ready = c));
  loaders.push(get);
  const Later = lazy(() => get().catch(startAgain).then((c) => ({ default: c }))) as unknown as ComponentType<P>;
  return function Screen(props: P) {
    const [Now] = useState<ComponentType<P>>(() => ready ?? Later);
    return (
      <Suspense fallback={<div className="screen" />}>
        <Now {...props} />
      </Suspense>
    );
  };
}

/** Downloads the other screens one after another, while nothing else is going on. */
export async function preloadScreens(): Promise<void> {
  for (const load of loaders) {
    await load().catch(() => {}); // offline before everything was saved: tried again when the screen opens
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
}

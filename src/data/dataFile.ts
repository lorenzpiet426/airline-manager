// The big data files are downloaded once as plain .json files and shared by the screens and the engine worker
// (2026-12-12: imported as code, each one was built into both and downloaded twice). The service worker keeps them
// for offline play. Tests don't use these loaders: they import the files directly.
export async function dataFile<T>(url: string): Promise<T> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return (await res.json()) as T;
}

// Loads each avatar's sheet once per window. The app hands a sheet over as text about 11 million
// characters long; as a picture address, 36 poses would each read all of it. A blob address is
// short, and every pose shares one picture.

/** A short address for the picture in a data URL. */
export async function blobUrl(dataUrl: string): Promise<string> {
  return URL.createObjectURL(await (await fetch(dataUrl)).blob());
}

/** Remembers what `load` gave for each id. A failure is not remembered. */
export function remembered<T>(load: (id: string) => Promise<T>) {
  const known = new Map<string, Promise<T>>();
  return {
    get(id: string): Promise<T> {
      const have = known.get(id);
      if (have) return have;
      const loading = load(id);
      known.set(id, loading);
      loading.catch(() => known.get(id) === loading && known.delete(id));
      return loading;
    },
    /** The avatar changed or is gone: load it again next time. */
    forget: (id: string) => void known.delete(id),
  };
}

// The avatar gallery's search, filters and "new" marks. Pure, so it can be tested in Node.

export interface GalleryAvatar {
  id: string;
  name: string;
  categories: string[]; // category ids; an avatar can be in several
  tags: string[];
  description: string;
  author: string;
  license: string;
  preview: string; // address of the small picture
  sheet: { bytes: number };
}

export interface Catalog {
  categories: { id: string; name: string }[];
  avatars: GalleryAvatar[];
}

/** Lower case and without accents, so "Pokéball" is found by "poke". */
const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** The filter for the avatars on this computer. Not an id a category can have. */
export const INSTALLED = "*installed";

/** The avatars in `category` ("" for all, or INSTALLED) whose name, description, author, tags or
 * category names contain every word of the search. `installed`: the gallery ids on this computer. */
export function searchGallery(catalog: Catalog, query: string, category: string, installed: string[] = []): GalleryAvatar[] {
  const words = plain(query).split(/\s+/).filter(Boolean);
  const nameOf = new Map(catalog.categories.map((c) => [c.id, c.name]));
  return catalog.avatars.filter((a) => {
    if (category === INSTALLED ? !installed.includes(a.id) : category && !a.categories.includes(category)) return false;
    const categories = a.categories.map((id) => nameOf.get(id) ?? id);
    const text = plain([a.name, a.description, a.author, ...a.tags, ...categories].join("\n"));
    return words.every((word) => text.includes(word));
  });
}

/** The categories that have an avatar, in the catalog's order. */
export function usedCategories(catalog: Catalog): Catalog["categories"] {
  return catalog.categories.filter((c) => catalog.avatars.some((a) => a.categories.includes(c.id)));
}

/** The ids not seen before. `seen` is what `seenAfter` saved; on the first visit nothing is new. */
export function newIds(catalog: Catalog, seen: string | null): Set<string> {
  let before: unknown;
  try {
    before = JSON.parse(seen ?? "null");
  } catch {
    before = null;
  }
  if (!Array.isArray(before)) return new Set();
  return new Set(catalog.avatars.map((a) => a.id).filter((id) => !before.includes(id)));
}

/** What to save once this catalog has been shown. */
export function seenAfter(catalog: Catalog): string {
  return JSON.stringify(catalog.avatars.map((a) => a.id));
}

export function sizeText(bytes: number): string {
  return `${Math.max(0.1, bytes / (1024 * 1024)).toFixed(1)} MB`;
}

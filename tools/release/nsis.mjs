/** The NSIS folder Tauri uses, from the names in its cache: the newest "NSIS-<version>", or the
 * plain "NSIS" that older versions made. */
export function newestNsis(names) {
  const versioned = names.filter((n) => /^NSIS-\d+(\.\d+)*$/.test(n));
  versioned.sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
  const found = versioned.at(-1) ?? names.find((n) => n === "NSIS");
  if (!found) throw new Error("no NSIS in Tauri's cache; build the installer first");
  return found;
}

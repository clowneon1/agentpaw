// What the About tab says about updates. Pure, so it can be tested in Node.

export interface Update {
  version: string;
  newer: boolean;
  notes: string; // the release's page
  body: string; // the text of that page, in Markdown
  bytes: number | null; // the installer's size; null if this copy can't update itself
}

/** Why a Settings tab has a dot, or null: a newer version (About), or a hook the installed ones miss. */
export function tabDot(tab: string, update: Update | null, hooksOutdated: boolean): string | null {
  if (tab === "about" && update?.newer) return `Version ${update.version} is here`;
  return tab === "hooks" && hooksOutdated ? "There is a new hook to install" : null;
}

/** `percent` is null until a download starts. */
export function updateText(update: Update | null, percent: number | null): string {
  if (!update) return "Checking for updates…";
  if (!update.newer) return "You're on the latest version.";
  if (percent === null) return `Version ${update.version} is here.`;
  return percent < 100 ? `Downloading version ${update.version}: ${percent}%` : "Installing. agentpaw closes and opens again.";
}

/** The points at the top of a release's notes, before the first heading: the bold start, and the rest.
 * Plain text: other Markdown is taken out. */
export function whatsNew(body: string): { title: string; text: string }[] {
  const plain = (text: string) => text.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/\*\*|`/g, "").trim();
  return body
    .split(/^#+ /m)[0]
    .split(/\r?\n/)
    .filter((line) => /^[-*] /.test(line))
    .slice(0, 8)
    .map((line) => {
      const [, title = "", text] = line.slice(2).match(/^(?:\*\*(.+?)\*\*)?(.*)$/) ?? ["", "", line.slice(2)];
      return { title: plain(title), text: plain(text) };
    });
}

// What the About tab says about updates. Pure, so it can be tested in Node.

export interface Update {
  version: string;
  newer: boolean;
  notes: string; // the release's page
  bytes: number | null; // the installer's size; null if this copy can't update itself
}

/** `percent` is null until a download starts. */
export function updateText(update: Update | null, percent: number | null): string {
  if (!update) return "Checking for updates…";
  if (!update.newer) return "You have the newest version.";
  if (percent === null) return `Version ${update.version} is available.`;
  return percent < 100 ? `Downloading version ${update.version}: ${percent}%` : "Installing. agentpaw closes and opens again.";
}

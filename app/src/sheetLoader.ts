// Loads the sheet for an avatar through the app. Kept apart from sheet.ts so that the pure parts can be tested in Node.

import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { BUNDLED_SHEET, builtinSheet, sheetFor, type Sheet } from "./sheet";
import { blobUrl, remembered } from "./sheetCache";

/** Waits until a sheet's picture has loaded (or failed), so it can be drawn at once. */
export function pictureLoaded(sheet: Sheet): Promise<void> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = img.onerror = () => resolve();
    img.src = sheet.src;
  });
}

/** The sheet for an avatar: the bundled cat, or an imported one. Falls back to the bundled cat. */
export async function loadSheet(avatar: string): Promise<Sheet> {
  if (avatar === "bundled") return BUNDLED_SHEET;
  const builtin = builtinSheet(avatar);
  if (builtin) return builtin;
  return imported.get(avatar).catch(() => BUNDLED_SHEET);
}

const imported = remembered(async (avatar) => {
  const list = await invoke<{ id: string; frameWidth: number; frameHeight: number; columns: number; rows: number }[]>(
    "list_avatars",
  );
  const info = list.find((a) => a.id === avatar);
  if (!info) throw new Error("no such avatar");
  const src = await blobUrl(await invoke<string>("avatar_sheet", { id: avatar }));
  return sheetFor(src, info.frameWidth, info.frameHeight, info.columns, info.rows);
});
listen<string>("avatars-changed", (e) => imported.forget(e.payload)).catch(() => {});

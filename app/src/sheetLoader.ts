// Loads the sheet for an avatar through the app. Kept apart from sheet.ts so that the pure parts can be tested in Node.

import { invoke } from "@tauri-apps/api/core";
import { BUNDLED_SHEET, builtinSheet, sheetFor, type Sheet } from "./sheet";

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
  try {
    const list = await invoke<{ id: string; frameWidth: number; frameHeight: number; columns: number; rows: number }[]>(
      "list_avatars",
    );
    const info = list.find((a) => a.id === avatar);
    if (!info) return BUNDLED_SHEET;
    const src = await invoke<string>("avatar_sheet", { id: avatar });
    return sheetFor(src, info.frameWidth, info.frameHeight, info.columns, info.rows);
  } catch {
    return BUNDLED_SHEET;
  }
}

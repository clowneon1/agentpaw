// One frame of a sprite sheet, scaled to fit a box. Used for thumbnails of characters and poses.

import { useEffect, useState } from "react";
import type { Anim } from "./petStates";
import type { Sheet } from "./sheet";
import { loadSheet } from "./sheetLoader";

/** The sheet for an avatar id, or null while it loads. */
export function useSheet(avatar: string): Sheet | null {
  const [sheet, setSheet] = useState<Sheet | null>(null);
  useEffect(() => {
    let live = true;
    loadSheet(avatar).then((s) => live && setSheet(s));
    return () => {
      live = false;
    };
  }, [avatar]);
  return sheet;
}

/** Draws frame `frame` of `pose` (the first by default) inside a `size` x `size` box. */
export function SpriteFrame({
  sheet,
  pose,
  size,
  frame = 0,
  label,
}: {
  sheet: Sheet | null;
  pose: Pick<Anim, "row" | "start">;
  size: number;
  frame?: number;
  label?: string;
}) {
  if (!sheet) return <span className="sprite-frame" style={{ width: size, height: size }} />;
  const scale = Math.min(size / sheet.frameW, size / sheet.frameH);
  const w = sheet.frameW * scale;
  const h = sheet.frameH * scale;
  const col = pose.start + frame;
  return (
    <span className="sprite-frame" style={{ width: size, height: size }} role={label ? "img" : undefined} aria-label={label}>
      <span
        style={{
          width: w,
          height: h,
          backgroundImage: `url(${sheet.src})`,
          backgroundSize: `${sheet.cols * w}px ${sheet.rows * h}px`,
          backgroundPosition: `${-col * w}px ${-pose.row * h}px`,
          backgroundRepeat: "no-repeat",
        }}
      />
    </span>
  );
}

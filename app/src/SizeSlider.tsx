// The size slider in the pet's menu. It follows the mouse by its place on the screen, not in the
// window, because the window itself moves while the pet changes size.

import { useRef } from "react";
import { PET_SIZE, sizeForKey, toStep } from "./petSize";

export function SizeSlider({ percent, onChange }: { percent: number; onChange: (percent: number) => void }) {
  const track = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; from: number; perPixel: number } | null>(null);
  const range = PET_SIZE.max - PET_SIZE.min;
  const change = (to: number) => to !== percent && onChange(to);
  return (
    <>
      <div className="size-words">
        <span>Size</span>
        <span className="num">{percent}%</span>
      </div>
      <div
        ref={track}
        className="size-slider"
        role="slider"
        tabIndex={0}
        aria-label="Size"
        aria-valuemin={PET_SIZE.min}
        aria-valuemax={PET_SIZE.max}
        aria-valuenow={percent}
        aria-valuetext={`${percent}%`}
        title="Double-click for the normal size"
        style={{ ["--at" as string]: (percent - PET_SIZE.min) / range }}
        onPointerDown={(e) => {
          if (e.button !== 0 || !track.current) return;
          const box = track.current.getBoundingClientRect();
          const perPixel = range / (box.width - 16); // the handle is 16 wide
          const from = PET_SIZE.min + (e.clientX - box.x - 8) * perPixel;
          drag.current = { x: e.screenX, from, perPixel };
          e.currentTarget.setPointerCapture(e.pointerId);
          change(toStep(from));
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (d) change(toStep(d.from + (e.screenX - d.x) * d.perPixel));
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
        onDoubleClick={() => change(PET_SIZE.normal)}
        onKeyDown={(e) => {
          const to = sizeForKey(e.key, percent);
          if (to === null) return;
          e.preventDefault();
          change(to);
        }}
      />
    </>
  );
}

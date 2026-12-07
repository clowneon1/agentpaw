import { useEffect, useState } from "react";
import "./App.css";

// Dev pet: Code Frenzy Cat (agentpets.dev). Files live in public/pets/code-frenzy-cat/.
// Sheet is 8 columns x 9 rows of 192x208 frames. Shown at SCALE so it fits the 256x256 window.
const SHEET = {
  src: "/pets/code-frenzy-cat/spritesheet.webp",
  cols: 8,
  rows: 9,
  frameW: 192,
  frameH: 208,
  scale: 0.75,
};

// Row meanings are a guess from the art, not from pet.json (which has no state map).
// Row 0 = typing on laptop, 6 frames.
const ANIM = { row: 0, frames: 6, fps: 6 };

function SpritePet() {
  const [frame, setFrame] = useState(0);

  useEffect(() => {
    const id = window.setInterval(
      () => setFrame((f) => (f + 1) % ANIM.frames),
      1000 / ANIM.fps,
    );
    return () => window.clearInterval(id);
  }, []);

  const w = SHEET.frameW * SHEET.scale;
  const h = SHEET.frameH * SHEET.scale;

  return (
    <div
      role="img"
      aria-label="Code Frenzy Cat"
      style={{
        width: w,
        height: h,
        backgroundImage: `url(${SHEET.src})`,
        backgroundSize: `${SHEET.cols * w}px ${SHEET.rows * h}px`,
        backgroundPosition: `${-frame * w}px ${-ANIM.row * h}px`,
        backgroundRepeat: "no-repeat",
        imageRendering: "auto",
        pointerEvents: "none",
      }}
    />
  );
}

function App() {
  return (
    <main className="pet-window" data-tauri-drag-region>
      <SpritePet />
    </main>
  );
}

export default App;

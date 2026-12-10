// The prompts behind "Copy prompt" in the Character window. Built from ACTIONS, so a prompt
// always asks for the actions in the order the app reads them. docs/SHEET-PROMPT.md explains them.

import { ACTIONS } from "./actions.ts";

export const DEFAULT_STYLE =
  "cute chibi sticker art, clean dark-brown outline around every pose, soft pastel colours, flat soft shading, kawaii and very lovable";

/** Image generators the wording is tuned for. */
export type Generator = "chatgpt" | "gemini" | "other";
export const GENERATORS: [Generator, string][] = [
  ["chatgpt", "ChatGPT"],
  ["gemini", "Gemini"],
  ["other", "Other"],
];

const describe = (description: string) =>
  description.trim() || "[describe your character: species, colours, outfit, props]";

/** The size line: each generator understands size differently. */
function sizeLine(generator: Generator, half: boolean): string {
  if (generator === "chatgpt") return half ? "- Portrait image (1024 x 1536)." : "- Landscape image, the widest size available (1536 x 1024).";
  if (generator === "gemini")
    return half
      ? "- One single portrait image, aspect ratio 4:5. Do not split it into several images."
      : "- One single landscape image, aspect ratio 16:9. Do not split it into several images.";
  return half ? "- Portrait image, aspect ratio about 4:5." : "- Landscape image, 16:9.";
}

const opening = (generator: Generator) => (generator === "gemini" ? ["Generate an image."] : []);

/** A prompt for one clean picture of the character, to attach to the page prompts. */
export function referencePrompt(description: string, style = DEFAULT_STYLE, generator: Generator = "chatgpt"): string {
  return [
    ...opening(generator),
    `Draw ONE character reference picture: ${describe(description)}.`,
    "Full body, standing and facing the viewer, centred, calm happy expression, every detail of the",
    "outfit and props clearly visible.",
    `Style: ${style}.`,
    "Solid flat chroma-key green background (#00FF00). Never use green anywhere on the character.",
    "No text, no labels, no other characters, no watermark.",
  ].join("\n");
}

function sheetPrompt(opts: {
  page: 0 | 1;
  half: 0 | 1 | null; // null = the whole page, both halves
  description: string;
  style: string;
  generator: Generator;
}): string {
  const { page, half, description, style, generator } = opts;
  const perRow = half === null ? 16 : 8;
  const rows: string[] = [];
  for (let r = 0; r < 9; r++) {
    const row = r + page * 9;
    const left = ACTIONS.find((a) => a.row === row && a.half === 0);
    const right = ACTIONS.find((a) => a.row === row && a.half === 1);
    rows.push(`ROW ${r + 1}`);
    if (half === null) {
      if (left) rows.push(`  Left (poses 1-8), ${left.prompt}`);
      if (right) rows.push(`  Right (poses 9-16), ${right.prompt}`);
    } else {
      const action = half === 0 ? left : right;
      if (action) rows.push(`  Poses 1-8, ${action.prompt}`);
    }
  }
  const same = page === 1 || half === 1 ? " and identical to the first sheet" : "";
  const layout =
    half === null
      ? [
          "- Each row has two halves: poses 1-8 on the left, poses 9-16 on the right. Leave a slightly",
          "  wider empty gap between pose 8 and pose 9 in every row.",
        ]
      : [];
  return [
    ...opening(generator),
    "Use the attached image as the exact character reference. Draw ONE sprite sheet of this",
    `exact character: ${describe(description)}. Keep the face, body, outfit, props, colours and`,
    `proportions IDENTICAL in every pose${same}.`,
    "",
    "LAYOUT (strict):",
    "- Exactly 9 horizontal rows.",
    `- Exactly ${perRow} poses in every row. ${perRow * 9} poses in total.`,
    ...layout,
    "- Every pose is full body, the same size, evenly spaced, never touching or overlapping",
    "  another pose, never cut off by the image edge.",
    sizeLine(generator, half !== null),
    "- BACKGROUND: solid flat chroma-key green (#00FF00), the exact same green everywhere, no",
    "  gradient, no texture, no shadow, no ground. Never use green anywhere on the character.",
    "- No grid lines, no borders, no frames, no labels, no text, no numbers, no watermark, no",
    "  extra characters.",
    "- No floating symbols: no hearts, no \"Z\" letters, no sparkles, no stars, no confetti, no",
    "  speech bubbles, no motion lines. Small tears or a sweat drop on the face are allowed.",
    "- Every pose is fully solid with a clean dark outline. No transparent, faded or ghosted poses.",
    "- No people and no human hands, fingers or arms anywhere. When the character is petted,",
    "  tickled or picked up, nothing visible touches it: show only the effect on the character",
    "  (fur pressed down, the scruff lifted).",
    "- The character is a free pet: never a collar, leash, harness, tag or chain.",
    "- The character wears exactly the same outfit in every single pose, including walking,",
    "  running, jumping, lying down and sleeping. Never remove, change or forget any clothing.",
    "- Every frame is a real animation frame: the body pose AND the facial expression change",
    "  visibly from one frame to the next, following the frame-by-frame description. Never",
    "  copy a pose, not even in calm loops like idle or sleep.",
    "",
    `STYLE: ${style}.`,
    "",
    half === null
      ? "Each half-row is one animation of 8 frames, left to right. Frames 1-8 of the left half are poses 1-8; frames 1-8 of the right half are poses 9-16."
      : "Each row is one animation of 8 frames, left to right: frames 1-8 are poses 1-8.",
    "",
    ...rows,
    "",
    `Before finishing, check: 9 rows, ${perRow} poses in every row, the same character in all ${perRow * 9}`,
    "poses, solid #00FF00 green background everywhere, no green on the character, no text or",
    "symbols anywhere.",
  ].join("\n");
}

/** The strict prompt for Page A (page 0) or Page B (page 1): 9 rows x 16 poses. */
export function pagePrompt(page: 0 | 1, description: string, style = DEFAULT_STYLE, generator: Generator = "chatgpt"): string {
  return sheetPrompt({ page, half: null, description, style, generator });
}

/** Half a page (9 rows x 8 poses), for generators that can't fit 16 poses in a row. */
export function halfPrompt(page: 0 | 1, half: 0 | 1, description: string, style = DEFAULT_STYLE, generator: Generator = "chatgpt"): string {
  return sheetPrompt({ page, half, description, style, generator });
}

/** A follow-up for the same chat when some rows came out wrong. */
export function fixPrompt(problems: string[], poses = 16): string {
  return [
    `Keep everything exactly the same, same character, same layout, 9 rows x ${poses} poses, same green`,
    "background, and fix only this:",
    ...problems.map((p) => `- ${p}`),
  ].join("\n");
}

// The prompts behind "Copy prompt" in the Character window. Built from ACTIONS, so a prompt
// always asks for the actions in the order the app reads them. docs/SHEET-PROMPT.md explains them.

import { ACTIONS } from "./actions.ts";

export const DEFAULT_STYLE =
  "cute chibi sticker art, clean dark-brown outline around every pose, soft pastel colours, flat soft shading, kawaii and very lovable";

const describe = (description: string) =>
  description.trim() || "[describe your character: species, colours, outfit, props]";

/** A prompt for one clean picture of the character, to attach to the page prompts. */
export function referencePrompt(description: string, style = DEFAULT_STYLE): string {
  return [
    `Draw ONE character reference picture: ${describe(description)}.`,
    "Full body, standing and facing the viewer, centred, calm happy expression, every detail of the",
    "outfit and props clearly visible.",
    `Style: ${style}.`,
    "Solid flat chroma-key green background (#00FF00). Never use green anywhere on the character.",
    "No text, no labels, no other characters, no watermark.",
  ].join("\n");
}

/** The strict prompt for Page A (page 0) or Page B (page 1): 9 rows x 16 poses. */
export function pagePrompt(page: 0 | 1, description: string, style = DEFAULT_STYLE): string {
  const rows: string[] = [];
  for (let r = 0; r < 9; r++) {
    const row = r + page * 9;
    const left = ACTIONS.find((a) => a.row === row && a.half === 0);
    const right = ACTIONS.find((a) => a.row === row && a.half === 1);
    rows.push(`ROW ${r + 1}`);
    if (left) rows.push(`  Left (poses 1-8), ${left.prompt}`);
    if (right) rows.push(`  Right (poses 9-16), ${right.prompt}`);
  }
  const same = page === 1 ? " and identical to the first sheet" : "";
  return [
    "Use the attached image as the exact character reference. Draw ONE sprite sheet of this",
    `exact character: ${describe(description)}. Keep the face, body, outfit, props, colours and`,
    `proportions IDENTICAL in every pose${same}.`,
    "",
    "LAYOUT (strict):",
    "- Exactly 9 horizontal rows.",
    "- Exactly 16 poses in every row. 144 poses in total.",
    "- Each row has two halves: poses 1-8 on the left, poses 9-16 on the right. Leave a slightly",
    "  wider empty gap between pose 8 and pose 9 in every row.",
    "- Every pose is full body, the same size, evenly spaced, never touching or overlapping",
    "  another pose, never cut off by the image edge.",
    "- Landscape image, 16:9.",
    "- BACKGROUND: solid flat chroma-key green (#00FF00), the exact same green everywhere, no",
    "  gradient, no texture, no shadow, no ground. Never use green anywhere on the character.",
    "- No grid lines, no borders, no frames, no labels, no text, no numbers, no watermark, no",
    "  extra characters.",
    "- No floating symbols: no hearts, no \"Z\" letters, no sparkles, no stars, no confetti, no",
    "  speech bubbles, no motion lines. Small tears or a sweat drop on the face are allowed.",
    "- Every pose is fully solid with a clean dark outline. No transparent, faded or ghosted poses.",
    "- Consecutive poses in a half-row must differ visibly but gently (body height, head angle,",
    "  ears, tail, paws, eyelids), like real in-between animation frames. Never draw two",
    "  identical poses in a row.",
    "",
    `STYLE: ${style}.`,
    "",
    "Each half-row is one animation of 8 poses that changes gradually from left to right.",
    "",
    ...rows,
    "",
    "Before finishing, check: 9 rows, 16 poses in every row, the same character in all 144",
    "poses, solid #00FF00 green background everywhere, no green on the character, no text or",
    "symbols anywhere.",
  ].join("\n");
}

/** A follow-up for the same chat when some half-rows came out wrong. */
export function fixPrompt(problems: string[]): string {
  return [
    "Keep everything exactly the same, same character, same layout, 9 rows x 16 poses, same green",
    "background, and fix only this:",
    ...problems.map((p) => `- ${p}`),
  ].join("\n");
}

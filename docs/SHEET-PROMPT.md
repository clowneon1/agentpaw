# Prompt for a new pet sheet

Use with an image generator (for example Flow). Attach a reference image of the character if
you have one. Replace the text in [brackets]. Then run the result through `tools/fit-sheet`:

    node tools/fit-sheet/fit-sheet.js generated.png app/public/pets/<id>/<id>.png

fit-sheet removes the background, finds the 9 rows, scales every pose the same and places it
on an exact grid of 192 x 208 frames: 8 columns, or 16 when a row has more than 8 poses (two
actions per row, left and right half). It needs 9 clear rows, at most 8 poses per half-row.

Ask for a solid chroma-key green background. fit-sheet keys out the page colour it finds on
the border, everywhere in the picture (also between the legs), and cleans the green fringe.
Green, not blue: blue keying would eat lavender and light-blue parts of a character.

## Row layout (defaults in app/src/petStates.ts)

| Row | Action | Hook state |
|---|---|---|
| 0 | Idle | `idle` |
| 1 | Sleep | `sleep` |
| 2 | Think | `think` |
| 3 | Work | `work` |
| 4 | Needs you | `wait` |
| 5 | Done | `success` |
| 6 | Error | `error` |
| 7 | Free: walk right | none yet |
| 8 | Free: walk left | none yet |

Each action row plays all 8 frames as a loop. Rows 7 and 8 are not used by default; the user
can point any action at any cells in Settings > Poses.

## Prompt

```
A sprite sheet of [CHARACTER: e.g. a cute fluffy white puppy girl with a pink bow and a
lavender hoodie, with a small grey laptop with a pink heart], for a desktop pet animation.

Layout: exactly 9 horizontal rows, exactly 8 poses in each row, 72 poses in total. Every pose
is the same character at the same size, full body, facing the viewer, evenly spaced, not
touching or overlapping. The sheet is taller than wide (about 4:5). Solid flat chroma-key
green background (#00FF00), the exact same green everywhere, no gradient, no texture, no
shadow. Never use green anywhere on the character. No grid lines, no borders, no labels, no text, no numbers, no shadows on the
ground, no watermark.

Style: [STYLE: e.g. cute chibi sticker art, clean dark-brown outline, soft pastel colours,
flat shading]. Keep the character, outfit, colours and proportions identical in every pose.
Each row is one looping animation: the 8 poses in a row change gradually from left to right
and the last pose leads back into the first.

Row 1, idle: sitting calmly with the laptop, breathing, one blink in the middle.
Row 2, sleep: sitting, eyes closed, head slowly nodding, small "z" shapes optional, slow
breathing.
Row 3, think: paw on chin, eyes looking up, head tilting a little, thoughtful.
Row 4, work: typing quickly on the laptop, focused face, paws moving between poses.
Row 5, needs you: looking at the viewer, one paw raised and waving, eager, mouth open.
Row 6, done: happy, eyes closed in a smile, a small jump or celebration, arms up in the
middle poses.
Row 7, error: upset, teary eyes, ears down, a small tear, sad then frustrated then sad.
Row 8, walk right: walking to the right, side view, legs alternating.
Row 9, walk left: walking to the left, side view, legs alternating.
```

## Tips

- If the generator puts fewer than 8 poses in an action row (0-6), fit-sheet repeats them to
  fill the row.
  More than 8 in a row, or not exactly 9 rows, is refused: generate again.
- Keep the background solid green. A clean dark outline around every pose gives the
  cleanest cut-out.
- Check the result in Settings > Poses before using it as a pet.

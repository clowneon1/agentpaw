# Prompts for pet sheets

A pet sheet is made of two pages, each one generated image of 9 rows x 16 poses. Each row
holds two 8-frame actions: the left half (poses 1-8) and the right half (poses 9-16). The app
stacks the pages into one sheet of 16 columns x 18 rows (see docs/PET-LIFE-PLAN.md). Only
Page A is needed for a working pet.

Attach a reference image of the character to every prompt. Replace the text in [brackets].
Then fit the result:

    node tools/fit-sheet/fit-sheet.js generated.png app/public/pets/<id>/<id>.png

fit-sheet keys out the green page colour it finds on the border (also between the legs),
cleans the green fringe, finds the 9 rows, puts each pose in the half it stands in, fills each
half to 8 frames, scales every pose the same and places it on an exact grid of 192 x 208
frames. It needs 9 clear rows and at most 8 poses per half-row.

Use green, not blue: blue keying would eat lavender or light-blue parts of a character.

## Page A rows

| Row | Left (poses 1-8) | Right (poses 9-16) |
|---|---|---|
| 0 | idle | falls asleep |
| 1 | sleep | wakes up |
| 2 | think | pops in |
| 3 | work | says bye |
| 4 | needs you (wait) | petted |
| 5 | done (success) | tickled |
| 6 | error | picked up |
| 7 | walk right (the app mirrors it for walk left) | landing |
| 8 | just hatched | notices you |

## Page A prompt

```
Use the attached image as the exact character reference. Draw ONE sprite sheet of this
exact character: [CHARACTER: e.g. a cute fluffy cream-white puppy girl with big dark eyes, a
pink bow on her head, a lavender hoodie, and a small grey laptop with a pink heart on the
lid]. Keep her face, fur, outfit, props, colours and proportions IDENTICAL in every pose.

LAYOUT (strict):
- Exactly 9 horizontal rows.
- Exactly 16 poses in every row. 144 poses in total.
- Each row has two halves: poses 1-8 on the left, poses 9-16 on the right. Leave a slightly
  wider empty gap between pose 8 and pose 9 in every row.
- Every pose is full body, the same size, evenly spaced, never touching or overlapping
  another pose, never cut off by the image edge.
- Landscape image, 16:9.
- BACKGROUND: solid flat chroma-key green (#00FF00), the exact same green everywhere, no
  gradient, no texture, no shadow, no ground. Never use green anywhere on the character.
- No grid lines, no borders, no frames, no labels, no text, no numbers, no watermark, no
  extra characters.
- No floating symbols: no hearts, no "Z" letters, no sparkles, no stars, no confetti, no
  speech bubbles, no motion lines. Small tears on the face are allowed.
- Every pose is fully solid with a clean dark outline. No transparent, faded or ghosted
  poses.
- Consecutive poses in a half-row must differ visibly but gently (body height, head angle,
  ears, tail, paws, eyelids), like real in-between animation frames. Never draw two
  identical poses in a row.

STYLE: [STYLE: e.g. cute chibi sticker art, clean dark-brown outline around every pose, soft
pastel colours, flat soft shading, kawaii and very lovable].

Each half-row is one animation of 8 poses that changes gradually from left to right.

ROW 1
  Left (1-8), idle loop: sitting calmly with the laptop on her lap, gentle breathing, one
  slow blink in the middle, the last pose matches the first.
  Right (9-16), falling asleep: a big yawn, eyes slowly drooping, head nodding, curling
  up with eyes closed in the last pose.
ROW 2
  Left (1-8), sleeping loop, happy and cozy: curled up, eyes closed, a soft contented smile
  and light blush. Poses 1-4 the body gradually rises and puffs up slightly, poses 5-8 it
  gently sinks back down. Pose 3 one ear twitches, pose 6 the tail tip curls, pose 7 a tiny
  sleepy mouth movement. Pose 8 leads smoothly back into pose 1.
  Right (9-16), waking up: eyes opening sleepily, rubbing one eye with a paw, a big
  stretch with both arms up, ending awake and sitting happily.
ROW 3
  Left (1-8), thinking loop: one paw on her chin, eyes looking up, head tilting slowly
  side to side, curious face.
  Right (9-16), popping in to say hello: appears small and bouncy, jumps up with joy,
  tail wagging, waves excitedly at the viewer with a huge smile.
ROW 4
  Left (1-8), working loop: typing quickly on the laptop, focused cute face, paws in
  different typing positions.
  Right (9-16), saying goodbye: looks at the viewer, gives a small sleepy wave, then
  curls into a round fluffy ball with eyes closed.
ROW 5
  Left (1-8), needs attention loop: looking straight at the viewer, one paw raised and
  waving, eager open-mouth smile, ears perked up.
  Right (9-16), being petted: eyes closed in bliss, cheeks blushing, leaning into an
  unseen hand, happy little wiggle.
ROW 6
  Left (1-8), success loop: so happy, eyes closed in a smile, small jumps with both arms
  up, celebrating.
  Right (9-16), being tickled: giggling, squirming, eyes squeezed shut with laughter, paws
  curled up.
ROW 7
  Left (1-8), error loop: sad pout, teary eyes, ears drooping, a little sniffle, then a
  frustrated frown, then sad again.
  Right (9-16), picked up: clearly lifted in the air by the scruff of her hoodie, body
  hanging, paws dangling below her, legs kicking, surprised round eyes, swinging slightly
  left and right. Her feet never touch the ground.
ROW 8
  Left (1-8), walking right: side view facing right, walking, legs alternating, holding the
  laptop under one arm.
  Right (9-16), landing: dropping down, a soft plop, a squish, a little bounce, a quick
  fluffy shake, then sitting up proudly.
ROW 9
  Left (1-8), just hatched: sitting among broken cream eggshell pieces with half an
  eggshell on her head like a tiny hat. Pose 1 eyes closed, pose 2 eyes blinking open,
  poses 3-4 looking around in wonder, pose 5 notices the viewer, poses 6-8 a shy happy
  smile and a tiny wave. The eggshell is plain cream-white with soft pastel speckles.
  Right (9-16), noticing the viewer: pose 9 looking down at the laptop, pose 10 ears perk
  up, pose 11 head starts turning toward the viewer, pose 12 looking at the viewer with
  wide curious eyes, pose 13 head tilt, pose 14 a shy smile, pose 15 blushing, pose 16 a
  small happy wave.

Before finishing, check: 9 rows, 16 poses in every row, the same character in all 144
poses, solid #00FF00 green background everywhere, no green on the character, no text or
symbols anywhere.
```

## Fix prompts (same chat)

If a few half-rows come out wrong, ask the same chat to redo only those:

```
Keep everything exactly the same, same character, same layout, 9 rows x 16 poses, same
green background, and only redraw these half-rows: [ROW n, poses a-b: what it should show].
```

## Tips

- Count the poses first. More than 8 in a half-row, or not exactly 9 rows, is refused.
  Fewer than 8 in a half-row is fine: fit-sheet repeats them.
- If 9 x 16 comes out messy for a page, generate that page as two 9 x 8 halves (left
  actions, then right actions) and fit them separately.
- Check the result in Settings > Poses before using it as a pet.

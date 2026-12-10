# Prompts for pet sheets

A pet sheet is made of two pages, each one generated image of 9 rows x 16 poses. Each row
holds two 8-frame actions: the left half (poses 1-8) and the right half (poses 9-16). The app
stacks the pages into one sheet of 16 columns x 18 rows (see docs/PET-LIFE-PLAN.md). Only
Page A is needed for a working pet.

**The newest prompts come from the app:** Settings › Pet › New character… › Copy prompt. They
are built from app/src/actions.ts, which describes all 8 frames of every action (body and face),
never draws hands or a collar (the mouse cursor is the hand; pets are free), keeps the outfit
the same in every pose, and asks for visible change in every frame. The prompts below are an older, shorter version kept for reference.

Attach a reference image of the character to every prompt. Replace the text in [brackets].
Then fit the result:

    node tools/fit-sheet/fit-sheet.mjs page-a.png app/public/pets/<id>/<id>.png [page-b.png]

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
  Right (9-16), being petted: eyes closed in bliss, cheeks blushing, head fur pressed
  down as if stroked, happy little wiggle.
ROW 6
  Left (1-8), success loop: so happy, eyes closed in a smile, small jumps with both arms
  up, celebrating.
  Right (9-16), being tickled: giggling, squirming, eyes squeezed shut with laughter, paws
  curled up.
ROW 7
  Left (1-8), error loop: sad pout, teary eyes, ears drooping, a little sniffle, then a
  frustrated frown, then sad again.
  Right (9-16), picked up by the scruff: lifted gently into the air by the loose fur at the
  back of her neck; nothing visible holds her, body hanging straight down below it,
  paws dangling, legs kicking a little, surprised round eyes, swinging slightly left and
  right. Her feet never touch the ground.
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

## Page B rows

| Row | Left (poses 1-8) | Right (poses 9-16) |
|---|---|---|
| 9 | reading | yawn and ear scratch |
| 10 | searching | plays with a ball |
| 11 | deep focus | daydreams |
| 12 | gets to work | sneeze |
| 13 | phew (relieved) | morning stretch with coffee |
| 14 | worried | sleepy owl (late night) |
| 15 | proud | talks |
| 16 | big celebration | waves at a friend |
| 17 | comforts you | love, a heart made with the paws |

## Page B prompt

Use the same chat as Page A if you can, and attach the same reference image.

```
Use the attached image as the exact character reference. Draw ONE sprite sheet of this
exact character: [CHARACTER, same words as Page A]. Keep her face, fur, outfit, props,
colours and proportions IDENTICAL in every pose, and identical to Page A.

LAYOUT (strict):
- Exactly 9 horizontal rows.
- Exactly 16 poses in every row. 144 poses in total.
- Each row has two halves: poses 1-8 on the left, poses 9-16 on the right. Leave a slightly
  wider empty gap between pose 8 and pose 9 in every row.
- Every pose is full body, the same size as on Page A, evenly spaced, never touching or
  overlapping another pose, never cut off by the image edge.
- Landscape image, 16:9.
- BACKGROUND: solid flat chroma-key green (#00FF00), the exact same green everywhere, no
  gradient, no texture, no shadow, no ground. Never use green anywhere on the character.
- No grid lines, no borders, no frames, no labels, no text, no numbers, no watermark, no
  extra characters.
- No floating symbols: no hearts, no "Z" letters, no sparkles, no stars, no confetti, no
  speech bubbles, no motion lines. Small tears or a sweat drop on the face are allowed.
- Every pose is fully solid with a clean dark outline. No transparent, faded or ghosted
  poses.
- Consecutive poses in a half-row must differ visibly but gently, like real in-between
  animation frames. Never draw two identical poses in a row.

STYLE: [STYLE, same words as Page A].

Each half-row is one animation of 8 poses that changes gradually from left to right.

ROW 1
  Left (1-8), reading loop: sitting, tiny round glasses on her nose, reading the laptop
  screen closely, eyes moving left to right, one paw scrolling.
  Right (9-16), yawn and ear scratch: a small yawn, then scratching behind one ear with a
  back paw like a puppy, then a satisfied shake of the head.
ROW 2
  Left (1-8), searching loop: holding a big magnifying glass, peering through it, moving it
  left and right, curious face.
  Right (9-16), playing with a ball: a small pastel ball appears, she bats it with a paw,
  chases it a little, then hugs it happily.
ROW 3
  Left (1-8), deep focus loop: a little sporty headband on, typing fast with a determined
  face, tongue slightly out in concentration.
  Right (9-16), daydreaming: sitting and swaying gently, eyes half closed, a dreamy smile,
  head resting on one paw.
ROW 4
  Left (1-8), getting to work: opens the laptop lid, cracks her paws, wiggles in her seat,
  then starts typing.
  Right (9-16), sneeze: nose twitches, eyes squeeze, a tiny "achoo" sneeze with ears flying
  up, then a surprised blink at herself.
ROW 5
  Left (1-8), phew: relieved, wipes her brow with a paw, a long happy sigh, shoulders drop,
  small smile.
  Right (9-16), morning stretch: holding a small cream mug, a big morning stretch with the
  other arm up, a sip, a happy sleepy smile.
ROW 6
  Left (1-8), worried loop: fidgeting with her paws, glancing at the viewer and away, a
  small worried frown, ears slightly back.
  Right (9-16), sleepy owl: drooping eyes, head nodding, rubbing her eyes, trying to stay
  awake at the laptop.
ROW 7
  Left (1-8), proud loop: chest puffed out, chin up, eyes closed in a proud smile, paws on
  her hips.
  Right (9-16), talking: looking at the viewer, mouth opening and closing as if chatting
  happily, one paw gesturing.
ROW 8
  Left (1-8), big celebration: an excited happy dance, arms up, spinning, jumping, the
  happiest face.
  Right (9-16), waving at a friend: turns to her side, spots a friend, waves big and happy
  with a wagging tail.
ROW 9
  Left (1-8), comforting you: offering a small cup of tea toward the viewer with both paws,
  a gentle caring smile, then a soft hug pose with open arms.
  Right (9-16), love: making a heart shape with her two paws in front of her chest, eyes
  closed, blushing, a warm smile.

Before finishing, check: 9 rows, 16 poses in every row, the same character as Page A in all
144 poses, solid #00FF00 green background everywhere, no green on the character, no text or
symbols anywhere.
```

## Egg sheet (optional)

A hatch plays one egg at random from `app/public/eggs/eggs.png`. Without the file, the app draws a
simple egg itself. One egg per row, 16 frames per row, frames in 192 x 208 proportions, any number
of rows. Fit it like a page, or draw it exactly to the grid.

```
Draw ONE sprite sheet of cute hatching eggs. [N] horizontal rows, exactly 16 frames in every
row. Each row is a different egg: plain cream-white with soft pastel speckles, or pastel
stripes, or tiny stars, or a soft gradient, each with a clean dark-brown outline. In each row,
left to right: the egg sits still, wobbles a little, wobbles more, a small crack appears, the
crack grows, the egg shakes hard, the top half pops off and flies up, and the last frames show
only the empty bottom half with a few shell pieces. Cute chibi sticker art, soft pastel colours.
Solid flat chroma-key green background (#00FF00), no green on the eggs. No text, no characters,
no grid lines, no watermark. Every frame is the same size and evenly spaced.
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

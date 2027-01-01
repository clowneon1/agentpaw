# Pet life plan

Goal: a pet people love to keep on the desktop. It lives a believable day, reacts to touch,
shares the feelings of the work, and leaves politely when nobody is around.

## Principles
- Responds to touch: a click or a drag always gets a reaction.
- Moves between states like a living thing (yawn before sleep, stretch after waking).
- Small surprises, kept rare: fidgets only while idle, at most one every 30-90 s.
- Warm greetings and warm endings: hatch, pop in, goodbye.
- Never nags: errors get sympathy, and it leaves when you are gone.
- A real event always cuts a one-time pose short; the pet never lags behind the agent.
- No AI in the app. Sheets are cut and checked by pixel geometry. The user judges actions.

## Disappear and return (done)
- Idle 2 min -> sleep. Asleep 3 min -> fades away (window see-through, clicks pass).
  0 never fades. Both on the Timings tab.
- Activity from that project's Claude Code hooks brings it back, with a hop.
- Wait and error never sleep, so they never fade.
- "Hide this pet" in its menu: away at once, for the rest of the task. It comes back with the next prompt, when Claude needs you, or with "Show all pets" or `/hatch`.
- Tray: "Hide all pets" does that for each of them. "Show all pets" brings back every faded and every hidden pet.
- Tray tooltip counts "N pets yawning or sleeping".
- The nudge always comes before sleep (at most 2/3 of the sleep time, from idle start).

## Sheet: 2 pages of 9 x 16, stored as one 16 x 18 sheet
Frames 192 x 208. Each row holds two 8-frame actions (columns 0-7 and 8-15).
Old 8 x 9 sheets keep working; a missing action is skipped.

Page A (rows 0-8): left = core states, right = life and touch.

| Row | Left (0-7) | Right (8-15) |
|---|---|---|
| 0 | idle | falls asleep (once) |
| 1 | sleep | wakes up (once) |
| 2 | think | pops in (once) |
| 3 | work | says bye (once) |
| 4 | needs you (wait) | petted (once, click) |
| 5 | done (success) | tickled (once, rapid clicks) |
| 6 | error | picked up (loop, while dragged) |
| 7 | walk right (walk left = mirrored) | landing (once, drag released) |
| 8 | just hatched (once) | notices you (once, hover) |

Page B (rows 9-17): left = feelings about the work, right = personality and rhythm.

| Row | Left (0-7) | Right (8-15) |
|---|---|---|
| 9 | reading (Read, Grep) | yawn and ear scratch (idle fidget) |
| 10 | searching (WebSearch, WebFetch) | plays with a ball (rare fidget) |
| 11 | deep focus (work > 10 min) | daydreams (idle fidget) |
| 12 | gets to work (idle -> work) | sneeze (very rare) |
| 13 | phew (wait answered) | morning stretch with coffee (first event of the day) |
| 14 | worried (wait unanswered 2 min+) | sleepy owl (working after 11 pm) |
| 15 | proud (3 successes in a row) | talks (`agentpaw say`) |
| 16 | big celebration (success after 10 min+ of work) | waves at a friend (another pet within 300 px) |
| 17 | comforts you (3+ errors) | love, heart hands (rare, after many sessions) |

## Egg sheet
A shared sheet, 16 frames per row, one egg design per row (9 per page). Frames 1-3 drop and
land, 4 still, 5-9 wobbles, 10-12 cracks, 13 top lifts, 14 puff, 15-16 puff fades. A hatch
picks a random row (never the same twice running; the golden egg about 1 in 20), then plays
the pet's "just hatched" pose and its first words ("Hi! I'm Flora!"). First hatch of a
project only; restarts and returns use "pops in". All eggs share a cream shell base so the
eggshell hat on the newborn matches (golden is the rare exception).

## Code-side life (works with any sheet)
- Gentle movement on top of frames: sleep breathing (about 2% taller from the feet, 4 s),
  idle breathing (3 s) and a rare sway, think head tilt (2 deg), work bob, wait bounce,
  error droop. Off with reduced motion.
- Effects drawn in code, not sprites: hearts, Zzz, sparkles, sweat drop, confetti.
- Dragged: the whole sprite lifts a little; release plays landing.

## Avatar creator (Settings > Pet > New character / Edit)
Built: a Character window with name, description, Copy prompt for the reference and both
pages, Choose image per page or per half (fitted in the app, found counts, problems, Copy fix
prompt), and a preview that plays any of the 36 actions before saving. Edit reopens a saved
character in the same window. See the build order for what else is done.


- Step 0, character reference: an image. Either the user's own (a drawing, or a photo of
  their real pet, with a "turn this photo into a sticker character" prompt) or one generated
  from their description with Copy prompt. Stored with the avatar; the app never reads it.
- One box per page; the box decides the order, never the file name. Each box: Copy prompt
  (filled with the name and description, phrased per generator), Choose image, fit, a
  labelled per-row preview, Retry. A page can be given as two 9 x 8 halves instead.
- Fitting runs in the app (fit-sheet's logic). Checks are pixel measurements: row count,
  poses per row, size drift, merged poses, leftover background. Each problem gives a Copy
  fix prompt. Small problems are fixed silently (repeat frames, re-centre, rescale).
- Save writes one sheet and pet.json. Export and import a single `.agentpaw` file.
- Possible later, off by default: "Ask Claude to check this sheet" (API key, consent).

## Build order
1. Disappear and return, timings, tray item, nudge before sleep. **Done.**
2. Pose engine: one-time poses, moments between states, 16-column sheets with 18 rows,
   fallbacks, code-side movement and effects. fit-sheet: 16 columns, white backgrounds.
   **Done:** moments (app/src/moments.ts) play over the live state and end on their own, so a
   newer hook shows as soon as one ends. Effects drawn in code: hearts, Zzz, sparkles, sweat,
   confetti (app/src/life.ts, App.css).
3. Page A right-half triggers (life and touch), hatch with eggs, walk-left mirroring.
   **Touch done:** click = petted in any state, nagging = tickled, 10 clicks
   in 6 seconds = worn out (the phew frames, slowly), a click or drag wakes a
   sleeping pet (this window only, for the idle-sleep time), drag = picked up leaning against
   the movement, put down = landing, idle to sleep = falls asleep, sleep to awake = wakes up.
   Sheets without the right half get code-drawn movement instead. **Also done:** pop-in (window
   opens, or comes back from fading), bye (before fading), notice (mouse over a pet left alone
   a minute), hatch (egg from public/eggs/eggs.png at random, or a code-drawn egg, then just
   hatched with confetti). Walking comes with wandering (step 7).
4. Page B triggers. **Done** (app/src/life.ts): reading for Read and WebFetch, searching for
   Grep, Glob and WebSearch, deep focus after 3 minutes of work, sleepy owl working 23:00-05:00,
   worried after 2 minutes of waiting, talk while saying something, start-work on the first
   tool after a prompt, phew after a 2-minute task, big celebration after 8 minutes, a wince
   (the error pose, no alert) when a tool fails, comfort when errors or failed tools repeat, morning stretch on the first morning wake-up, love after 5 pets in 2
   minutes, waving at a friend when another pet appears, and idle fidgets (scratch, daydream,
   ball, sneeze), the first after 35 to 60 seconds, then every 1 to 2.5 minutes. All fall back to the state's own pose.
5. Avatar creator, prompts per generator, checks with fix prompts, `.agentpaw` files.
   **Done:** Character window, prompts worded for ChatGPT, Gemini or other generators, a page
   from two 9 x 8 halves, the reference picture kept with the character, and `.agentpaw`
   files (one JSON file: name, description, PNG sheet, reference) via Export… in the Character
   window and Import… in Settings › Pet.
6. Built-in characters redrawn with both pages. Poses tab grouped by page. **Waiting on art:**
   the redraw needs generated pages (docs/SHEET-PROMPT.md). Grouping the Poses tab by page
   comes once the 36 actions can be pointed at other cells; today it edits the 7 states.
7. Wandering with the walk rows. **Done** (app/src/wander.ts): every 2 to 5 minutes an idle pet
   left alone for a minute walks 60 to 220 px along its own height, never off its monitor,
   mirrored to walk left, and waddles the idle pose on sheets without the walk row. Anything
   else (a hook, a click, a drag, the menu) stops the walk. Settings › Timings can turn it off.

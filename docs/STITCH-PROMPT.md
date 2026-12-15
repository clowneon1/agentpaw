# UI design prompts for Stitch

Paste **Prompt 0** first. It sets the product and the look. Then paste one screen prompt at a
time in the same project, so each screen gets full attention. Attach a picture of Maple (crop
one pose from `app/public/pets/maple/maple.png`) with Prompt 0.

Screens 1 to 10 match what the app has today, with its real labels. Screen 11 is a proposal and
is not built.

---

## Prompt 0: the product and the look

```
Design the UI of agentpaw, a small Windows 11 desktop app. An illustrated pet sits
on the user's desktop, one pet per coding project, and acts out what the Claude Code AI agent is
doing in that project: thinking, working, waiting for the user, finished, error, idle, asleep.
The user is a developer who glances at the pet from the corner of their eye and opens the
settings windows only now and then.

The default pet is Maple, a round little red panda with a green leaf on her head (attached).
Use her exactly as drawn. Do not redraw her or invent other mascots.

This is a desktop app, not a website and not a phone app. No hero sections, no marketing copy,
no sidebar with a logo, no bottom navigation. Windows are small and dense but calm:
- Settings window: 620 x 660 px, smallest 520 x 520.
- Character window: 760 x 760 px, smallest 600 x 560.
- Pet window: 256 x 256 px, fully transparent, no frame.
Both settings windows use the normal Windows 11 title bar.

LOOK
- Maple is the only orange thing on screen. The interface around her is leafy and quiet, so she
  stands out: page #F3F6F0, raised surface #FFFFFF, lines #D5DDD0, text #22302A, secondary
  text #5A6A60, main action and selection #3F6B34 with white text, soft selection #E1EDD9.
- Status colours: success #2E7D4F, error #B3261E, waiting #9A6700. Always pair the colour with
  words or an icon.
- Typeface: Atkinson Hyperlegible, 14 px body, 12 px hints, 16 px bold section headings, all in
  sentence case. Numbers in inputs are tabular.
- Corners 8 px on controls and 12 px on grouped areas. 1 px lines instead of shadows. Space in
  steps of 4, 8, 12, 16 and 24 px.
- Group with spacing and headings. Use a bordered area only when things truly belong together,
  never a card inside a card.
- Simple line icons, 1.5 px stroke. No emoji, gradients, glows or glass.
- Every control has a visible focus ring. Text contrast at least 4.5:1. Targets at least 32 px.

Use the exact labels I give for each screen. Do not add features, menu items, statistics or
settings that I do not list.
```

---

## Prompt 1: Settings, Pet tab

```
Screen: Settings window, 620 x 660, tab "Pet" selected.

Tabs across the top: Pet, Poses, Timings, Hooks, About.
A footer bar stays fixed at the bottom on every tab: a status message on the left ("Unsaved
changes."), and on the right the buttons Defaults, Revert, and Save as the main action. Revert
and Save are disabled when nothing has changed.

The content scrolls, in this order:

1. "Avatar". A large live preview of the chosen character on the left. On the right a dropdown
   "Character" showing "Maple (default)", with groups "Built in" (Maple, Puppy, Fluffy Dog,
   Pixel Slime, Byte Ghost, Bolt Bot, Pip Penguin) and "Imported". Below it the buttons
   New character…, Import… and Edit… (Edit is disabled for built-in characters).

2. "Hatch a pet". Hint: "One pet per project. It shows what Claude Code is doing in that
   folder." A button "Choose project folder…" with the chosen path beside it, cut in the middle
   if long. A row "Active now:" with selectable project chips: web, billing-api. Then a Name
   field (placeholder "Flora"), a Character dropdown ("Same as above") and the main button
   Hatch.

3. "Your pets". One row per pet: a small picture of the pet, an editable name, the project name,
   a character dropdown, and a Release button. Show three: Flora / desktop-pet, Pip / docs,
   Mochi / web. Release is quiet, not red.

4. A number field "Most project pets open at once" with the value 8 and the hint "1 to 16".

5. "Startup". A switch "Start agentpaw when I sign in to Windows". Hint: "Applies at once."

Also show two variants of section 3: empty ("No pets yet. Hatch one above.") with Maple curled
up asleep, and an error under the Hatch button: "docs already has a pet: Pip."
```

## Prompt 2: Settings, Poses tab

```
Screen: Settings window, 620 x 660, tab "Poses". Same tabs and footer as the Pet tab.

The user picks which frames of the character's sheet play for each state.

- A state picker with seven choices, each with a tiny still of that pose: Sleep, Idle, Task
  finished, Thinking, Working, Action required, Error. "Working" is selected. A changed state
  shows a small "custom" mark.
- Beside it, the pose playing large, with the caption "Working".
- Four compact fields in one row: Row (3), Start column (0), Frames (8), Speed (frames per
  second) (6).
- A quiet button "Use built-in pose", disabled when nothing is custom.
- The character's whole sheet as a grid of 16 columns and 18 rows of tiny frames, filling the
  width, with the 8 chosen cells in row 3 outlined in green. Hint: "Click a cell on the sheet to
  choose the row and the first column."

Show the grid's hover, focus and selected cells clearly.
```

## Prompt 3: Settings, Timings tab

```
Screen: Settings window, 620 x 660, tab "Timings". Same tabs and footer as the Pet tab.

A long list of number settings that must be easy to scan. Each row has its label on the left,
and on the right a short number field with the allowed range beneath it in small text.

"Pet timing"
- Sleep after this many seconds with no activity: 180
- Task finished or error goes back to idle after: 4
- If Claude goes silent mid-task (no Stop), stop showing work after: 600
- A sleeping pet fades away after (seconds, 0 = never): 300

"Interaction and reminders"
- Nudge after this many seconds untouched: 120
- Wait this long between nudges: 600
- Clicks that count as rapid: 4
- Window for rapid clicks (seconds): 3
- Slow the action reminder after (seconds): 600
- Action reminder interval once slowed (seconds): 300
- Errors before the pet stays calm: 3
- Window for counting errors (seconds): 300

Three switches:
- An idle pet reacts when clicked (petted, or tickled when clicked again and again): on
- An idle pet now and then walks a little way along the screen: on
- Slow the action reminder after a long wait: on

A quiet button at the end: "Reset timings to defaults".

Show one field in its error state: the value 5 in the first field, with "10 to 86400" turned
into an error, the reason in the footer, and Save disabled.
```

## Prompt 4: Settings, Hooks tab

```
Screen: Settings window, 620 x 660, tab "Hooks". Same tabs and footer as the Pet tab.

This screen edits the user's Claude Code settings file, so it must feel careful and clear.

- Heading "Claude Code hooks". Text: "The pet listens to seven Claude Code hooks. They run
  agentpaw itself; nothing else is needed. Other hooks in the file are kept. A backup of the
  file is made before any change."
- Two radio choices: "My Claude Code settings (all projects)", selected, and "One project
  folder" with a button "Choose folder…" and "No folder chosen" beside it.
- A checkbox "Remove the pet's hooks instead".
- A preview area showing what will change: "Will add 7 hook(s) in
  C:\Users\you\.claude\settings.json", then the seven names: SessionStart, UserPromptSubmit,
  PreToolUse, PostToolUse, Notification, Stop, SessionEnd.
- A checkbox "I understand this edits the file above, and a backup is kept."
- The main button "Install hooks", disabled until the checkbox is ticked.

Show four states: ready to install, already installed ("Already installed in …", with no
button), just installed (a success message with the backup path), and an error reading the file.
```

## Prompt 5: Settings, About tab

```
Screen: Settings window, 620 x 660, tab "About". Same tabs and footer as the Pet tab.

Maple sitting, next to "agentpaw 0.1.0". Below: "The pet shows what Claude Code is doing in each
project. Its seven states and the mapping from Claude Code hooks to those states are fixed in
the app. You can change the avatar, the rows and speeds used for each state, and the timings."
Then two quiet lines: "Hooks are installed from the Hooks tab, for your account or for one
project folder." and "Settings file: %APPDATA%\agentpaw\settings.json". Nothing else.
```

## Prompt 6: Character window, starting a new character

```
Screen: a separate window titled "New character", 760 x 760. No tabs. The content scrolls, and a
fixed footer has a status on the left ("Add Page A to see the character.") and the main button
"Save character" on the right, disabled for now.

The user makes a character with an outside image generator. The app gives them prompts to copy
and turns the pictures they bring back into an animated pet. Show it as three clear steps.

Fields at the top: Name (placeholder "Snow Pup"), "What it looks like (used in the prompts)" as
a two-line text area, and "Prompts for", a dropdown with ChatGPT, Gemini and Other.

Step 0, "Character reference": the buttons "Copy prompt" and "Choose picture…", an empty picture
slot, and the hint "Generate one clean picture of the character first (or use your own drawing),
and attach it to every page prompt."

"Page A" and "Page B" (Page B is optional). Each has a checkbox "Two halves (9 x 8 each)" and a
row "Whole page" with the status "not added" and the buttons "Copy prompt" and "Choose image…".
With the checkbox ticked, the row becomes two: "Left half (poses 1-8)" and "Right half (poses
9-16)".

Show Page A as one whole page and Page B split into two halves.
```

## Prompt 7: Character window, with pictures added

```
Same window, now titled "Edit character", for a character named "Snow Pup".

- The reference slot shows a thumbnail, and its button now says "Replace picture…".
- Page A was added: a check mark, the file name "snow-a.png", and "Poses found per row: 16 · 16 ·
  16 · 16 · 16 · 16 · 16 · 16 · 16".
- Page B has a problem: "Row 4 has 17 poses; at most 16." with the buttons "Copy fix prompt" and
  "Replace image…". The problem must be obvious without making the window feel broken.
- A Preview section at the bottom: the character playing large, a dropdown to choose any of 36
  actions ("Petted"), and the whole sheet as a small grid with that action's 8 cells outlined.
- Footer: "Not saved yet.", then "Export…" (disabled until saved) and "Save character".
```

## Prompt 8: the pet on the desktop

```
Show the pet as it appears on the user's desktop: a transparent 256 x 256 area with no window
frame, the pet at the bottom and a speech bubble above its head. Show every state twice, once
over a light wallpaper and once over a dark one.

The bubble is a small cloud with the pet's name in bold on the first line and one short line
under it, with a tail pointing at the pet. At most two lines of text. It must stay readable at a
glance and over any wallpaper.

- Thinking: "Flora" / "Thinking"
- Working: "Flora" / "Editing App.tsx"
- Needs you: an alert bubble that stands out, "Flora" / "Your turn!"
- Task finished: "Flora" / "Task finished"
- Error: an alert bubble, "Flora" / "Hit an error"
- Asleep: a tiny bubble, "zzz"
- Idle: no bubble

The alert bubble must be recognisable from across the desk without being aggressive.
```

## Prompt 9: the pet's menu and the tray menu

```
Two small menus in the same style.

1. The pet's right-click menu, opening to the right of the pet: a small heading "Pet", then
   "Settings…" and "Release this pet".
2. The Windows tray menu: "Hatch a pet…", "Show sleeping pets", "Settings…", "Quit agentpaw".
   Also show the tray tooltip: "agentpaw: 1 waiting for you, 2 working".

The tray menu is drawn by Windows, so keep it plain: show order and wording only.
```

## Prompt 10: a component sheet

```
One reference sheet of every control used in the screens above, in all its states (normal,
hover, focus, pressed, disabled, error): main button, normal button, quiet button, tab, text
field, number field with range, text area, dropdown, checkbox, radio, switch, selectable chip,
pet row, sheet grid cell, status message (neutral, success, error), step heading, speech bubble
(normal, alert) and menu item. Label each with its colours, sizes and spacing.
```

## Prompt 11: first start (proposal, not built)

```
Screen: a small window shown once, the first time agentpaw starts, 520 x 520.

Two steps, both skippable, with Maple peeking over the edge of the content:
1. "Let your pet hear Claude Code". One sentence on what will be added to the Claude Code
   settings file, the file path, and the main button "Install hooks".
2. "Hatch your first pet". Choose a project folder, give a name, and the main button "Hatch".
Finish with Maple hatched and the line "Flora is on your desktop. You'll find agentpaw in the
tray."
```

---

## What to bring back

Export each screen as an image or HTML into `dev-assets/ui/`. Before building from them, check
that the labels match this file and nothing was added. The app makes no network calls, so fonts
and icons must be bundled with it.

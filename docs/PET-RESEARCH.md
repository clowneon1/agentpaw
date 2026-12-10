# Pet research: what other desktop pets teach us

Written 2026-12-10 for the pet-life work. Sources were read through the web (GitHub pages and raw
files), not cloned, so file paths and logic marked "unverified" need a check in the real code
before we copy anything.

Licence rule: take ideas and structure only. Do not copy code, art or dialogue unless the licence
is checked first.

## Sources

| Project | What it is | Licence | Read |
|---|---|---|---|
| [LorisYounger/VPet](https://github.com/LorisYounger/VPet) | WPF desktop pet simulator, C# | Apache-2.0 | README and the secondary-development doc |
| [gil/shimeji-ee](https://github.com/gil/shimeji-ee) | Java desktop mascot with XML behaviour rules | see repo | `conf/behaviors.xml`, `conf/actions.xml` |
| [2233admin/Copiwaifu](https://github.com/2233admin/Copiwaifu) | Tauri Live2D pet that mirrors Claude Code state (fork of Panzer-Jack/Copiwaifu) | MIT | README, `hooks/copiwaifu-hook.js`, `src-tauri/src/lib.rs` |
| NyaDeskPet | Live2D pet with agent plugins, from the earlier summary | unknown | **Not found.** Three searches gave no repo with that name. Ask the user for a URL. |

## 1. Copiwaifu: the closest match to our hooks

This is the most useful one, because it is a pet driven by Claude Code hooks, like ours.

**Hook to state mapping (CLAUDE_MAP in the hook script)**
- `UserPromptSubmit` → thinking
- `PreToolUse` → tool_use (working)
- `PostToolUse` → tool_result (working)
- `PostToolUseFailure` → error
- `Stop` → **complete (the only done signal)**
- `Notification`, `PermissionRequest` → permission_request, stored as working but also set a separate "needs attention" flag
- `SubagentStop`, `SubagentStart`, `PreCompact`, `PostCompact`, `Elicitation` → tool_use. **`SubagentStop` does not mean done.**
- `SessionStart` → idle; `SessionEnd` → idle

**Hook behaviour (worth copying)**
- The hook never blocks Claude. It gives up after 800 ms on the POST and swallows all errors. It also has a 300 ms fallback if stdin is empty.
- It writes a per-session JSON file with a temp file and then a rename, so a reader never sees half a file. It keeps `lastUpdated` in that file.
- Each hook call sends `{agent, session_id, event, data}` to a localhost port read from a small port file, with fallbacks.
- Originals of the user's hook settings are backed up before install.

**Gaps (our idle bug)**
- We found no stale-session or timeout logic in what was read. Copiwaifu also goes by the last hook it got. Its `navigator/` module was not read, so this is not conclusive.
- Lesson: `Stop` is the done signal, and `SubagentStop` and `PostToolUse` must not clear working. That matches the planned fix for the idle-while-working bug.

**Ideas to adopt**
- Keep "needs attention" as a flag on top of the state, not as its own state.
- Show the Stop summary from `last_assistant_message`, truncated to 512 characters, in the done bubble.
- Optional AI-written one-line bubble after Stop or error. Only send session metadata. Off by default, consent needed.

## 2. VPet: states, phases and touch

**Animation matrix**
- Mood modes: Normal, Happy, PoorCondition, Ill. Mood is set from stats such as hunger and thirst, with short switch animations between them.
- Graph types include Default (breathing), Idel (random idle), Sleep, Say, Work, Touch_Head, Touch_Body, Raised_Static and Raised_Dynamic (held), Move, StartUP and Shutdown.
- Phases per type: **Single**, or **A_Start, B_Loop, C_End**. Touch and sleep types use the three phases. A plays once, B loops while the interaction lasts, C plays once to finish. Dynamic and startup types are single only.
- Naming: `{mood}_{type}_{name}_{a|b|c|single}_{frameMs}.png`, matched by keyword, with a config file taking priority.

**Why it matters to us**
- The A/B/C split is what we need for petted and for the hold/drop: start, hold while dragging, then land. It replaces our "one-time pose" with a clear end, and it fits the design that the overlay ends on its own.
- Touch is only two zones here (head and body). We could start with those and add more later.

**Gaps**
- The random choice of idle actions, sleep triggers and hit-test geometry are not documented. The source (`GraphCore`, `PNGAnimation`, `MainLogic`) would answer them if we need that later.

## 3. Shimeji-ee: physics and conditions

**Rules are data (behaviors.xml, actions.xml)**
- Behaviours have a `Frequency` weight, and some are `0` and only reached by chaining. Conditions are written as expressions: on the floor, on a window top edge, on a wall, depending on which way the mascot faces, or near the mouse.
- Behaviours chain with `NextBehavior`. `Add="true"` adds to the normal pool; `Add="false"` replaces it. This is how "sit down, then lie down" works without hard-coded state machines.
- Required behaviours are `Fall`, `Dragged` and `Thrown`. They always exist.

**Physics we can reuse**
- **Fall:** constant gravity, then on landing a short bounce and then stand. Matches our landing action (plop, squish, bounce, sit up).
- **Dragged:** the pose depends on where the cursor is compared with the feet. The pet leans toward the cursor. This is a good cheap way to make the picked-up pose feel alive: lean left or right according to where the mouse is, using a single held sprite plus an offset.
- **Thrown:** the initial velocity comes from the cursor's speed when released. Useful for a throw-and-land later.
- **Mouse chase:** a weighted choice between sitting, facing the mouse and spinning. Useful for "notice" and for the nag response.

**Ideas to adopt**
- Put a small set of rules in a data file, not in code: which action can follow which, with weights. Good for the wandering step (step 7).
- Use the active window's top edge as a floor for sitting on windows, later.

## 4. What this means for agentpaw

Priority order for the next work:

1. **Work stays working until Stop** (Copiwaifu agrees). Ignore `SubagentStop` and `PostToolUse` as done signals. Fix the idle bug this way.
2. **Use A/B/C phases for touch and drag**, in the one-time pose engine. Petted is A (once), B (hold while the click lasts), C (back to state). Picked-up is A (lift), B (held, leaning toward the cursor), C (landing).
3. **Lean toward the cursor while dragging** (Shimeji). Cheap and it reads as "held by the scruff".
4. **Keep the hook fast and silent** (Copiwaifu): short timeout, swallowed errors, atomic writes, and a back-up of the user's hook settings. Check our hook script against this.
5. **Permission or question = a flag, not a state.** Our "needs you" should keep working in the same way.
6. **Later:** rule file with weights for wandering (Shimeji); mood levels from usage (VPet).

## Open questions

- Find the NyaDeskPet repo (URL from the user).
- Check how Copiwaifu decides stale or idle (`navigator/`), since that bears on our idle timer.
- Check VPet's sleep trigger and random idle choice in `GraphCore` and `MainLogic`.
- Confirm Shimeji's weight maths in the Java source (`src/com`).
- Check the licence of Shimeji-ee before copying any XML.

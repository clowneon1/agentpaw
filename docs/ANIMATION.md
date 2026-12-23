# Animation and interaction sheet (draft)

Status: design. Builds on `docs/ATTENTION.md`. The current build is noted where it differs.

## Principles

- **Company, not pressure.** The pet should make a long session feel accompanied. It should never make the user feel watched or rushed.
- **Acknowledge, don't fix.** If something failed, the pet shows that calmly. It doesn't panic or blame.
- **Celebrate briefly.** Delight is one short moment, then the pet settles.
- **Calm under repetition.** If the user repeats an action, the pet stays steady. It doesn't escalate.
- **Signals come only from the bridge.** The pet uses event types, the error status, timing, and clicks on the cat. It never reads prompts, commands or file contents; the bubble may name the file being read or edited (its name only). It doesn't try to infer distress from work events. A distress signal would need a deliberate user action, which is out of scope.

## Emotional moments

| Moment | Signal (source) | Pose and motion | Bubble | Feeling it should leave |
|---|---|---|---|---|
| Focused work | `work`, `think` | Row 3 (`work`, typing) or row 2 (`think`). No hop. | None | Company |
| Task finished | `success` | Row 5 (happy), one hop, then settles to neutral | "Task finished" | Brief delight |
| One error | `error` | Row 6 (upset), one soft hop | "Error: check Claude Code" | Noticed, not alarmed |
| Repeated errors | 3 or more `error` events in 5 min, same session (proposed) | Row 6, no hop, slower frame rate | Same text | Steady, not nagged |
| Action required | `wait` | Row 4 (paw raised, waving), two hops, repeat every 60 s until clicked | Random message from the list | Attention without panic |
| Long idle | `idle` for 60 s with no click (current: 60 s) | One hop, once per 5 min at most (current cooldown) | None | Invited, not nagged |
| Rest | `sleep` (no events for the idle time) | Row 1 (eyes closed), 2 fps, slow breathing | "zzz" | Permission to rest |

## Interactions

| Interaction | Response | Status |
|---|---|---|
| Click while something needs attention | Stops the repeat, neutral pose, summary bubble | Built |
| Click with nothing needing attention | One small hop, no bubble. Acknowledges the touch. | Proposed |
| Rapid clicks (4 or more in 3 s) | Ignore the extra clicks. Do not animate each one. | Proposed |
| Press and drag | Window moves. No pose change. | Built |
| Right-click | Menu beside the cat (dev builds: test actions) | Built |
| Double-click | Nothing. Avoids accidental reactions. | Proposed |

## Motion rules

- **Motion budget:** at most one hop per 5 s, except attention cues.
- **Timing:** hops 350 ms, ease-in-out. No looping jitter.
- **Frame rates:** sleep 0.5 fps, think 1.5, idle 4, work 6, wait 3, success 6, error 3.
- **Reduced motion:** when the OS asks for reduced motion, no hops. Keep the frames but slow them to 1 fps. Attention is shown by the bubble and the alert colour alone.

## Escalation and de-escalation

- Attention cues never get louder than two hops and a bubble. Sound is off unless the user turns it on (Settings, Sounds), and then plays once per event, never on a repeat.
- Proposed: after 10 minutes unacknowledged, the repeat slows to every 5 minutes. The bubble stays. This avoids nagging a user who has stepped away.
- Once the state changes, every cue resets. A new state never inherits an old frustration.
- Sleep is never interrupted by a nudge. Only a new event wakes the pet.

## Testing scenarios

| Scenario | Expected |
|---|---|
| One `error`, then `success` | Sad pose, one soft hop, then a brief smile |
| Three `error` events in 5 min | Calm steady pose, no hop, same message |
| Click the cat while idle | One small hop, no bubble |
| Six rapid clicks in 2 s | At most one reaction |
| Idle for 60 s, no click | One nudge hop |
| Idle, then a click within 60 s | No nudge |
| `wait`, then click | Repeat stops, neutral pose, summary |
| `wait` for 10 min, no click | Repeat slows to every 5 min |
| Reduced motion on, `success` | No hop, smile shown, slower frames |
| `sleep`, then a new event | Wakes into the new state's pose |

## Open questions

1. Should a click on an idle pet get a hop? It's a small reward, but it could feel like noise.
2. Is 3 errors in 5 minutes the right threshold for "repeated errors"?
3. Should the 10-minute slowdown apply only to `wait`, or to `error` too?

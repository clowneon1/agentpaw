# Attention and wellbeing cues (design)

Status: design only. Not built. Decide the open questions before planning the build.

## Principles

- Subtle first. A cue escalates only if the earlier one is ignored.
- Never block work. The pet doesn't take focus or cover other windows, and makes no sound unless the user turns sound on.
- Nothing from the user's content. Cues use fixed labels and timers. The protocol still forbids prompts, commands and file contents; only a file's name or a web host may appear in the work bubble.
- Every cue can be snoozed, turned off, or paused from the tray Settings window (`docs/SETTINGS-UI.md`).
- Rate limit: at most 3 wellbeing cues per hour in total. Attention cues are never limited.

## Attention cues (from Claude Code)

| Trigger | Cue | Repeats |
|---|---|---|
| Action required (`wait` state) | Look up, then a small hop twice | Every 60 s until clicked |
| Summary ready (`success` state) | Look up once, summary bubble | Once |
| Error (`error` state) | Small hop, error bubble | Once, then every 60 s until clicked |
| Untouched, nothing running | Look up once | Once, then at least 30 min later |

A click acknowledges the cue and shows the summary bubble (done, and what needs action). The "!" badge is optional and undecided (see questions).

## Wellbeing cues

These run on timers, whether or not Claude is running. Timer intervals come from the research below. Where the research gives no number, the default is a design choice and is marked as such.

| Reminder | Default | Range | Cue | Basis |
|---|---|---|---|---|
| Stand up and move | 45 min of sitting | 30 to 60 min | Hop once, bubble "Stand up for 2 min" | Breaks of 2 to 3 min every 30 to 45 min were the prompted schedule in a 2023 study. Switching posture every 30 min reduced fatigue and back discomfort in a 2014 simulated office study. |
| Drink water | 60 min | 45 to 90 min | Bubble "Water break" | No numeric target. The National Academies set adequate total intake (food and drinks) at 3.7 L for men and 2.7 L for women per day. Thirst and meal drinks are considered sufficient for average people. The reminder prompts a sip, it doesn't count glasses. 60 min is a design choice. |
| Touch grass | 2 hours | 90 min to 3 hours | Bubble "Step outside or look far away" | No research number. Regular breaks from screens are generally helpful, but the 20-20-20 eye rule has weak and short-lived evidence, so the reminder makes no eye-health claim. 2 hours is a design choice. |

Rules:
- Wellbeing reminders stop while an attention cue is showing. Attention wins.
- Reminders reset when the user clicks the pet, so a click counts as a break.
- Quiet hours (default off): no cues in the set window.
- "Snooze 30 min" on any cue.

## Settings (tray Settings window)

- Master switch: on (default) or off.
- Per reminder: on or off, interval, snooze.
- Quiet hours: start and end time.
- Pause all: 1 hour, or until resumed.

## Sources

- Stand up and move: [Western University, 2023, prompted breaks every 30 to 45 minutes](https://news.westernu.ca/2023/09/study-finds-prescribed-work-breaks-can-counter-effects-of-sitting/), [2014 simulated office study, switching every 30 min](https://pubmed.ncbi.nlm.nih.gov/25168375/), [expert statement on the sedentary office, 2015](https://pubmed.ncbi.nlm.nih.gov/26034192/)
- Water: [National Academies, Dietary Reference Intakes for Water (2005)](https://www.nationalacademies.org/read/10925), [National Academies press release (2004)](https://nationalacademies.org/news/2004/02/report-sets-dietary-intake-levels-for-water-salt-and-potassium-to-maintain-health-and-reduce-chronic-disease-risk)
- Screen breaks: [Aston University trial, 2022](https://pubmed.ncbi.nlm.nih.gov/35963776/), [2023 study with 30 adults finding little support for 20-second breaks](https://cm.healio.com/news/optometry/20230120/study-provides-little-or-no-support-that-20second-breaks-alleviate-digital-eye-strain)

Excluded: the "20 min sitting, 8 standing, 2 moving" schedule. It comes from a news report, and one guideline panel member disclosed a financial interest in sit-stand products.

## Open questions

1. Should the idle nudge be on by default, or off until you turn it on?
2. Is a small "!" badge wanted for attention cues, or is the hop enough?
3. Should wellbeing reminders run when Claude Code isn't open at all? (Proposed: yes, while the pet is running.)
4. Default stand-up interval: 45 min (as above), or 30 min for a stricter default?
5. Touch grass: keep it at 2 hours, or drop it and keep only stand-up and water?

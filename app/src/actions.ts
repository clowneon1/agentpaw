// Every action a character sheet can hold, and where it lives (see docs/PET-LIFE-PLAN.md).
// A sheet has two pages of 9 rows. Each row holds two 8-frame actions: the left half
// (columns 0-7) and the right half (columns 8-15). The prompts ask for them in this order.

export interface Action {
  id: string;
  label: string; // shown in the preview dropdown
  page: 0 | 1; // 0 = Page A, 1 = Page B
  row: number; // row on the whole sheet, 0-17
  half: 0 | 1; // 0 = left (columns 0-7), 1 = right (8-15)
  prompt: string; // what the generator draws for it
}

const A = (row: number, half: 0 | 1, id: string, label: string, prompt: string): Action => ({
  id,
  label,
  page: 0,
  row,
  half,
  prompt,
});
const B = (row: number, half: 0 | 1, id: string, label: string, prompt: string): Action => ({
  id,
  label,
  page: 1,
  row: row + 9,
  half,
  prompt,
});

export const ACTIONS: Action[] = [
  A(0, 0, "idle", "Idle", "idle loop: sitting calmly, gentle breathing, one slow blink in the middle, the last pose matches the first."),
  A(0, 1, "fall-asleep", "Falls asleep", "falling asleep: a big yawn, eyes slowly drooping, head nodding, curling up with eyes closed in the last pose."),
  A(1, 0, "sleep", "Sleep", "sleeping loop, happy and cozy: curled up, eyes closed, a soft contented smile and light blush. Poses 1-4 the body gradually rises and puffs up slightly, poses 5-8 it gently sinks back down. Pose 3 one ear twitches, pose 6 the tail tip curls, pose 7 a tiny sleepy mouth movement. Pose 8 leads smoothly back into pose 1."),
  A(1, 1, "wake-up", "Wakes up", "waking up: eyes opening sleepily, rubbing one eye with a paw, a big stretch with both arms up, ending awake and sitting happily."),
  A(2, 0, "think", "Thinking", "thinking loop: one paw on the chin, eyes looking up, head tilting slowly side to side, curious face."),
  A(2, 1, "pop-in", "Pops in", "popping in to say hello: appears small and bouncy, jumps up with joy, waves excitedly at the viewer with a huge smile."),
  A(3, 0, "work", "Working", "working loop: typing quickly on a small laptop, focused cute face, paws in different typing positions."),
  A(3, 1, "bye", "Says bye", "saying goodbye: looks at the viewer, gives a small sleepy wave, then curls into a round ball with eyes closed."),
  A(4, 0, "wait", "Needs you", "needs attention loop: looking straight at the viewer, one paw raised and waving, eager open-mouth smile."),
  A(4, 1, "petted", "Petted", "being petted: eyes closed in bliss, cheeks blushing, leaning into an unseen hand, happy little wiggle."),
  A(5, 0, "success", "Task finished", "success loop: so happy, eyes closed in a smile, small jumps with both arms up, celebrating."),
  A(5, 1, "tickled", "Tickled", "being tickled: giggling, squirming, eyes squeezed shut with laughter, paws curled up."),
  A(6, 0, "error", "Error", "error loop: sad pout, teary eyes, a little sniffle, then a frustrated frown, then sad again."),
  A(6, 1, "picked-up", "Picked up", "picked up by the collar: an unseen hand lifts the character into the air by the back of its collar, the collar pulled up behind the neck, body hanging straight down below it, paws dangling, legs kicking a little, surprised round eyes, swinging slightly left and right. The feet never touch the ground."),
  A(7, 0, "walk", "Walks", "walking right: side view facing right, walking, legs alternating."),
  A(7, 1, "landing", "Landing", "landing: dropping down, a soft plop, a squish, a little bounce, a quick shake, then sitting up proudly."),
  A(8, 0, "hatched", "Just hatched", "just hatched: sitting among broken cream eggshell pieces with half an eggshell on the head like a tiny hat. Pose 1 eyes closed, pose 2 eyes blinking open, poses 3-4 looking around in wonder, pose 5 notices the viewer, poses 6-8 a shy happy smile and a tiny wave. The eggshell is plain cream-white with soft pastel speckles."),
  A(8, 1, "notice", "Notices you", "noticing the viewer: pose 9 looking down, pose 10 ears perk up, pose 11 head starts turning toward the viewer, pose 12 looking at the viewer with wide curious eyes, pose 13 head tilt, pose 14 a shy smile, pose 15 blushing, pose 16 a small happy wave."),

  B(0, 0, "reading", "Reading", "reading loop: tiny round glasses on the nose, reading a laptop screen closely, eyes moving left to right, one paw scrolling."),
  B(0, 1, "scratch", "Yawn and scratch", "yawn and ear scratch: a small yawn, then scratching behind one ear with a back paw, then a satisfied shake of the head."),
  B(1, 0, "searching", "Searching", "searching loop: holding a big magnifying glass, peering through it, moving it left and right, curious face."),
  B(1, 1, "ball", "Plays with a ball", "playing with a ball: a small pastel ball appears, batted with a paw, chased a little, then hugged happily."),
  B(2, 0, "focus", "Deep focus", "deep focus loop: a little sporty headband on, typing fast with a determined face, tongue slightly out in concentration."),
  B(2, 1, "daydream", "Daydreams", "daydreaming: sitting and swaying gently, eyes half closed, a dreamy smile, head resting on one paw."),
  B(3, 0, "start-work", "Gets to work", "getting to work: opens the laptop lid, cracks the paws, wiggles in the seat, then starts typing."),
  B(3, 1, "sneeze", "Sneeze", "sneeze: nose twitches, eyes squeeze, a tiny sneeze with ears flying up, then a surprised blink."),
  B(4, 0, "phew", "Phew", "phew: relieved, wipes the brow with a paw, a long happy sigh, shoulders drop, small smile."),
  B(4, 1, "morning", "Morning stretch", "morning stretch: holding a small cream mug, a big morning stretch with the other arm up, a sip, a happy sleepy smile."),
  B(5, 0, "worried", "Worried", "worried loop: fidgeting with the paws, glancing at the viewer and away, a small worried frown."),
  B(5, 1, "sleepy-owl", "Sleepy owl", "sleepy owl: drooping eyes, head nodding, rubbing the eyes, trying to stay awake at the laptop."),
  B(6, 0, "proud", "Proud", "proud loop: chest puffed out, chin up, eyes closed in a proud smile, paws on the hips."),
  B(6, 1, "talk", "Talks", "talking: looking at the viewer, mouth opening and closing as if chatting happily, one paw gesturing."),
  B(7, 0, "celebrate", "Big celebration", "big celebration: an excited happy dance, arms up, spinning, jumping, the happiest face."),
  B(7, 1, "friend", "Waves at a friend", "waving at a friend: turns to the side, spots a friend, waves big and happy."),
  B(8, 0, "comfort", "Comforts you", "comforting you: offering a small cup of tea toward the viewer with both paws, a gentle caring smile, then a soft hug pose with open arms."),
  B(8, 1, "love", "Love", "love: making a heart shape with both paws in front of the chest, eyes closed, blushing, a warm smile."),
];

/** The first column of an action on a 16-column sheet. */
export function startColumn(action: Action): number {
  return action.half * 8;
}

/** True if a sheet of this size holds the action. */
export function onSheet(action: Action, sheet: { cols: number; rows: number }): boolean {
  return action.row < sheet.rows && startColumn(action) + 8 <= sheet.cols;
}

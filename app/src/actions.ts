// Every action a character sheet can hold, and where it lives (see docs/PET-LIFE-PLAN.md).
// A sheet has two pages of 9 rows. Each row holds two 8-frame actions: the left half
// (columns 0-7) and the right half (columns 8-15). The prompts ask for them in this order.
//
// Each action describes all 8 frames, body and face, so generators draw real in-between
// frames instead of one pose copied 8 times. Nothing visible ever touches the pet: the
// user's touch is the mouse cursor, so a pet, a tickle or a lift shows only its effect.
// Pets are free: no collar, leash or harness, ever.

export interface Action {
  id: string;
  label: string; // shown in the preview dropdown
  page: 0 | 1; // 0 = Page A, 1 = Page B
  row: number; // row on the whole sheet, 0-17
  half: 0 | 1; // 0 = left (columns 0-7), 1 = right (8-15)
  frames: string[]; // what each of the 8 frames shows, body and face
  prompt: string; // what the generator draws for it: the summary, then every frame
}

const FRAMES = 8;

function make(page: 0 | 1, row: number, half: 0 | 1, id: string, label: string, summary: string, frames: string[]): Action {
  if (frames.length !== FRAMES) throw new Error(`${id} needs ${FRAMES} frames`);
  const steps = frames.map((f, i) => `${i + 1}) ${f}`).join("; ");
  return { id, label, page, row: row + page * 9, half, frames, prompt: `${summary} Frame by frame: ${steps}.` };
}
const A = (row: number, half: 0 | 1, id: string, label: string, summary: string, frames: string[]) =>
  make(0, row, half, id, label, summary, frames);
const B = (row: number, half: 0 | 1, id: string, label: string, summary: string, frames: string[]) =>
  make(1, row, half, id, label, summary, frames);

export const ACTIONS: Action[] = [
  A(0, 0, "idle", "Idle", "idle loop, sitting calmly and content, a gentle breathing rhythm.", [
    "sitting upright, soft smile, eyes open, ears relaxed",
    "chest rises a little, head tilts slightly right",
    "body at its tallest, ears lift a touch, curious eyes",
    "eyes half closed in a slow blink",
    "eyes fully closed mid-blink, a tiny happy smile",
    "eyes open again, head tilts slightly left, tail tip lifts",
    "chest sinks a little, tail tip sways down",
    "back to frame 1, so the loop is seamless",
  ]),
  A(0, 1, "fall-asleep", "Falls asleep", "falling asleep, from awake to curled up.", [
    "sitting, eyelids heavy, a sleepy smile",
    "a big yawn, mouth wide open, eyes squeezed shut, ears pulled back",
    "yawn closing, watery sleepy eyes, head starting to droop",
    "head nods forward, eyes half closed, body slumping",
    "lowering down onto the tummy, front paws stretched forward",
    "lying down, chin on the front paws, eyes nearly closed",
    "curling into a ball, tail wrapping around, eyes closed",
    "fully curled up asleep, a tiny content smile, light blush",
  ]),
  A(1, 0, "sleep", "Sleep", "sleeping loop, happy and cozy, curled up with eyes closed. Every frame differs: slow breathing, ear and tail twitches, dreamy smiles.", [
    "curled up, body low, eyes closed, soft smile",
    "breathing in: body puffs up slightly, cheeks blush",
    "body at its fullest, one ear twitches up",
    "ear settles, a dreamy wide smile, light blush",
    "breathing out: body sinks a little, mouth opens in a tiny sleepy 'o'",
    "body low, the tail tip curls and flicks",
    "a little snuggle: head nuzzles deeper into the paws, content face",
    "back to frame 1, so the loop is seamless",
  ]),
  A(1, 1, "wake-up", "Wakes up", "waking up, from curled up asleep to sitting awake and happy.", [
    "curled up asleep, eyes closed",
    "one eye peeks open sleepily, ears twitch",
    "lifting the head, both eyes half open, drowsy face",
    "sitting up, rubbing one eye with a paw, sleepy pout",
    "a big stretch, both front paws up high, back arched, eyes shut",
    "the stretch ends with a happy shiver, ears flapping",
    "sitting, blinking, a slow sleepy smile",
    "wide awake, bright eyes, happy smile, ears perked",
  ]),
  A(2, 0, "think", "Thinking", "thinking loop, curious and puzzling something out.", [
    "one paw on the chin, eyes looking up-left, small pout",
    "head tilts left, eyebrows raised",
    "eyes look up-right, mouth pursed in thought",
    "paw taps the chin, one ear lifts",
    "eyes squint slightly, concentrating",
    "head tilts right, a small 'hmm' mouth",
    "eyes widen a little as if an idea is coming",
    "back to frame 1, so the loop is seamless",
  ]),
  A(2, 1, "pop-in", "Pops in", "popping in to say hello, small and shy at first, then joyful. The whole body is always in the frame, never cut off.", [
    "small and crouched low, only peeking, wide curious eyes",
    "rising up, ears perked, surprised happy face",
    "standing up, a big smile, tail starting to wag",
    "a small hop, all paws off the ground, eyes sparkling",
    "landing, tail wagging fast, mouth open in joy",
    "one paw raised in a wave, huge smile",
    "the paw waves the other way, head tilted, eyes closed happily",
    "sitting, both front paws together, beaming at the viewer",
  ]),
  A(3, 0, "work", "Working", "working loop, typing busily on a small laptop, focused but cheerful.", [
    "both paws on the keyboard, eyes on the screen, focused",
    "left paw up, right paw typing, tongue tip out",
    "right paw up, left paw typing, eyes narrowed",
    "both paws typing fast, ears bouncing",
    "a short pause, eyes scanning the screen, head tilted",
    "typing again, a small satisfied smile",
    "one paw hits a key with a flourish, eyes bright",
    "back to frame 1, so the loop is seamless",
  ]),
  A(3, 1, "bye", "Says bye", "saying goodbye before resting.", [
    "sitting, looking at the viewer with a soft smile",
    "one paw lifts in a small wave, sleepy eyes",
    "the paw waves the other way, a gentle smile",
    "the paw lowers, a little yawn",
    "turning around, looking back over the shoulder",
    "lying down, eyes half closed",
    "curling into a round ball",
    "a round sleeping ball, eyes closed, peaceful smile",
  ]),
  A(4, 0, "wait", "Needs you", "needs attention loop, eager and hopeful, asking for the viewer.", [
    "looking straight at the viewer, one paw raised, eager open smile",
    "the paw waves left, eyebrows up",
    "the paw waves right, a little bounce on the spot",
    "both paws up, ears perked high, pleading big eyes",
    "head tilts, a hopeful smile",
    "a small hop toward the viewer, mouth open as if calling",
    "sitting, one paw raised again, tail wagging",
    "back to frame 1, so the loop is seamless",
  ]),
  A(4, 1, "petted", "Petted", "being petted on the head. Nothing visible touches it: show only the effect on the fur, ears and face, as if stroked from above.", [
    "looking up expectantly, ears perked, sparkly eyes",
    "the head fur is pressed down from above, ears flattening back, eyes closing",
    "head pushed gently down, eyes closed in bliss, cheeks blushing",
    "leaning up into the touch, a blissful smile",
    "head fur ruffled to the left, ears flopping left, happy face",
    "head fur ruffled to the right, ears flopping right, giggly smile",
    "a happy little wiggle of the whole body, tail wagging",
    "looking up, deeply content, eyes half closed, big blush",
  ]),
  A(5, 0, "success", "Task finished", "success loop, so happy, celebrating a finished task.", [
    "sitting, eyes closed in a big smile, paws together",
    "jumping up, both arms raised, mouth open in a cheer",
    "at the top of the jump, ears flying, eyes closed happily",
    "landing with a little squash, huge grin",
    "a happy wiggle, tail wagging, paws up",
    "a second small jump, arms up",
    "landing, a proud smile, eyes sparkling",
    "back to frame 1, so the loop is seamless",
  ]),
  A(5, 1, "tickled", "Tickled", "being tickled. Nothing visible touches it: show only the giggling and squirming.", [
    "surprised, eyes wide, a little jump",
    "a giggle starting, cheeks puffed, eyes squeezed",
    "squirming left, laughing open-mouthed, paws curled",
    "squirming right, eyes shut tight with laughter",
    "rolling half onto the back, legs kicking, laughing",
    "curled up giggling, paws over the tummy",
    "sitting up again, out of breath, a big grin",
    "a happy blushing smile, a tear of laughter at one eye",
  ]),
  A(6, 0, "error", "Error", "error loop, sad and a bit frustrated but still cute.", [
    "a sad pout, ears drooping, eyes wet",
    "a little sniffle, nose scrunched",
    "a tear rolls down one cheek, lower lip wobbles",
    "head hangs down, ears flat",
    "a frustrated frown, cheeks puffed",
    "a small huff, eyes squeezed shut",
    "looking up again, teary hopeful eyes",
    "back to frame 1, so the loop is seamless",
  ]),
  A(6, 1, "picked-up", "Picked up", "picked up by the scruff: lifted gently into the air from above by the loose fur at the back of the neck (or the back of the hood). Nothing visible holds it. The feet never touch the ground.", [
    "the scruff tugs up, the body starts lifting, surprised round eyes",
    "hanging in the air from the scruff, paws dangling, mouth in an 'o'",
    "legs kicking a little, ears flying up",
    "swinging slightly left, tail curled up, wide eyes",
    "swinging slightly right, a nervous little smile",
    "hanging still, paws tucked in, blinking",
    "swinging left again, starting to enjoy the ride, small smile",
    "swinging right, paws dangling, a cheeky grin",
  ]),
  A(7, 0, "walk", "Walks", "walking right: side view facing right, a happy trot, the head and tail bobbing with each step.", [
    "front left and back right legs forward, head up",
    "legs passing under the body, body slightly lower",
    "front right and back left legs forward, tail swings up",
    "legs passing under the body, ears bounce",
    "front left and back right legs forward, tail swings down",
    "legs passing under the body, a happy face",
    "front right and back left legs forward, head bobs up",
    "back to frame 1, so the loop is seamless",
  ]),
  A(7, 1, "landing", "Landing", "landing after being put down.", [
    "dropping down, paws stretched toward the ground, eyes wide",
    "touching down, the body squashes flat, eyes squeezed shut",
    "bouncing up a little, stretched tall, ears flying",
    "settling down, a small wobble",
    "a quick full-body shake, fur fluffed out, ears flapping",
    "the shake ends, fur settling, eyes closed",
    "sitting up straight, blinking",
    "sitting proudly, chin up, a pleased smile",
  ]),
  A(8, 0, "hatched", "Just hatched", "just hatched, sitting among broken cream eggshell pieces with half an eggshell on the head like a tiny hat. The eggshell is plain cream-white with soft pastel speckles.", [
    "curled up among the shell pieces, eyes closed",
    "eyes blinking open, the shell hat wobbling",
    "looking left in wonder, mouth open",
    "looking right in wonder, ears perking up",
    "noticing the viewer, wide sparkly eyes",
    "a shy smile, cheeks blushing",
    "a tiny wave with one paw",
    "a big happy smile, the shell hat tilted",
  ]),
  A(8, 1, "notice", "Notices you", "noticing the viewer, curious and then delighted.", [
    "looking down, ears relaxed",
    "ears perk up, eyes open wider",
    "head starts turning toward the viewer",
    "looking straight at the viewer with wide curious eyes",
    "head tilt, one ear up",
    "a shy smile",
    "cheeks blushing, eyes sparkling",
    "a small happy wave",
  ]),

  B(0, 0, "reading", "Reading", "reading loop, tiny round glasses on the nose, reading the laptop screen closely.", [
    "eyes at the left of the screen, glasses on the nose",
    "eyes moving to the middle, a small nod",
    "eyes at the right of the screen, eyebrows raised",
    "one paw scrolls, eyes back at the left",
    "pushing the glasses up with a paw",
    "reading closely, nose near the screen",
    "a small 'aha' smile",
    "back to frame 1, so the loop is seamless",
  ]),
  B(0, 1, "scratch", "Yawn and scratch", "a yawn and an ear scratch.", [
    "sitting, a small yawn starting",
    "a wide yawn, eyes shut",
    "the yawn ends, sleepy eyes",
    "a back paw lifts toward one ear",
    "scratching behind the ear, eyes closed happily, tongue out",
    "scratching faster, the ear flapping",
    "a satisfied shake of the head",
    "sitting, a pleased smile",
  ]),
  B(1, 0, "searching", "Searching", "searching loop, holding a big magnifying glass.", [
    "holding the magnifying glass up, one eye huge through the lens",
    "moving the glass left, curious face",
    "peering closer, nose almost touching the lens",
    "moving the glass right, eyebrows raised",
    "looking down through the glass, focused",
    "a small surprised 'oh' face",
    "a thoughtful tilt of the head",
    "back to frame 1, so the loop is seamless",
  ]),
  B(1, 1, "ball", "Plays with a ball", "playing with a small pastel ball.", [
    "spotting a small pastel ball, ears perked",
    "crouching, ready to pounce, tail up",
    "batting the ball with a paw",
    "chasing it, mid-step, happy open mouth",
    "pouncing on the ball",
    "holding the ball between the front paws",
    "hugging the ball, eyes closed happily",
    "sitting with the ball, a proud grin",
  ]),
  B(2, 0, "focus", "Deep focus", "deep focus loop, a little sporty headband on, typing fast.", [
    "headband on, typing fast, determined eyes",
    "tongue slightly out in concentration",
    "eyes narrowed, paws a blur on the keys",
    "a quick glance at the screen, eyebrows down",
    "typing faster, ears pinned back",
    "a determined small smile",
    "one paw slams enter, eyes bright",
    "back to frame 1, so the loop is seamless",
  ]),
  B(2, 1, "daydream", "Daydreams", "daydreaming, gently swaying.", [
    "sitting, eyes half closed, a dreamy smile",
    "swaying left, head resting on one paw",
    "eyes drifting up, a soft blush",
    "swaying right, a tiny happy sigh",
    "eyes closed, smiling at a nice thought",
    "swaying left again, ears drooping softly",
    "blinking slowly back to the world",
    "a sweet smile, eyes half open",
  ]),
  B(3, 0, "start-work", "Gets to work", "getting to work.", [
    "a closed laptop in front, rubbing the paws together, eager face",
    "opening the laptop lid, eyes wide",
    "the lid open, screen glowing, excited smile",
    "stretching the paws forward, cracking them",
    "a little wiggle in the seat, getting comfy",
    "paws hovering over the keys, ready",
    "starting to type, focused",
    "typing happily",
  ]),
  B(3, 1, "sneeze", "Sneeze", "a tiny sneeze.", [
    "nose twitching, eyes watering",
    "head tilting back, eyes squeezing shut",
    "an 'ah…' face, mouth opening",
    "a tiny sneeze, head jerking forward, ears flying up",
    "ears flopping back down, eyes shut",
    "a surprised blink",
    "rubbing the nose with a paw",
    "an embarrassed little smile",
  ]),
  B(4, 0, "phew", "Phew", "phew, relieved after a long task.", [
    "tired eyes, shoulders up",
    "wiping the brow with a paw",
    "a long sigh, mouth open, eyes closed",
    "the shoulders drop, body relaxing",
    "slumping back a little, a relieved smile",
    "fanning the face with a paw",
    "a small happy laugh",
    "sitting relaxed, a calm smile",
  ]),
  B(4, 1, "morning", "Morning stretch", "a morning stretch with a small cream mug.", [
    "holding a small cream mug, sleepy eyes",
    "a big yawn, the mug held carefully",
    "stretching the other arm up high, eyes shut",
    "the stretch ends with a shiver",
    "sipping from the mug, eyes closed",
    "a warm happy sigh",
    "eyes opening brighter",
    "a cheerful sleepy smile at the viewer",
  ]),
  B(5, 0, "worried", "Worried", "worried loop, waiting nervously.", [
    "fidgeting with the paws, a small worried frown",
    "glancing at the viewer",
    "glancing away, ears down",
    "biting the lip, paws rubbing together",
    "looking at the viewer again, big hopeful eyes",
    "a nervous little smile",
    "ears drooping, a small sigh",
    "back to frame 1, so the loop is seamless",
  ]),
  B(5, 1, "sleepy-owl", "Sleepy owl", "working late, trying to stay awake at the laptop.", [
    "at the laptop, drooping eyes",
    "the head nodding forward",
    "jerking awake, eyes wide",
    "rubbing the eyes with both paws",
    "eyes half closed again, a small yawn",
    "the head resting on a paw, eyelids heavy",
    "shaking the head to wake up, ears flapping",
    "typing slowly with sleepy determination",
  ]),
  B(6, 0, "proud", "Proud", "proud loop, puffed up and pleased.", [
    "chest puffed out, chin up, paws on the hips",
    "eyes closed in a proud smile",
    "a little bounce on the toes",
    "nose higher in the air, smug grin",
    "one eye opens to peek at the viewer",
    "a wink",
    "chest puffed even more, tail wagging",
    "back to frame 1, so the loop is seamless",
  ]),
  B(6, 1, "talk", "Talks", "talking happily to the viewer.", [
    "looking at the viewer, mouth open mid-word",
    "mouth closed, eyebrows up",
    "mouth wide, one paw gesturing",
    "mouth small, head tilted",
    "laughing, eyes closed",
    "mouth open, both paws gesturing",
    "a nod, mouth closed in a smile",
    "mouth open again, bright eyes",
  ]),
  B(7, 0, "celebrate", "Big celebration", "a big happy celebration dance.", [
    "arms up, a huge open-mouth smile",
    "spinning, seen from the side",
    "spinning, seen from the back",
    "spinning back to the front, ears flying",
    "a big jump, all paws in the air",
    "landing in a happy pose",
    "dancing, hips to one side, paws up",
    "arms up again, eyes closed, the happiest face",
  ]),
  B(7, 1, "friend", "Waves at a friend", "waving at a friend.", [
    "looking to the side, ears perking up",
    "turning toward the side, eyes widening happily",
    "spotting the friend, an open-mouth smile",
    "waving big with one paw",
    "waving with both paws",
    "a little hop of joy",
    "waving again, tail wagging fast",
    "turning back to the viewer, still smiling",
  ]),
  B(8, 0, "comfort", "Comforts you", "comforting the viewer, gentle and caring.", [
    "holding a small cup of tea with both paws, a caring smile",
    "offering the tea toward the viewer",
    "a gentle nod, soft eyes",
    "setting the cup down",
    "opening both arms wide for a hug",
    "leaning forward into a soft hug pose",
    "eyes closed, a warm smile",
    "looking up with a kind, reassuring face",
  ]),
  B(8, 1, "love", "Love", "showing love for the viewer.", [
    "looking at the viewer, a soft blush",
    "bringing both paws together in front of the chest",
    "making a heart shape with the paws",
    "eyes closing, blushing deeper",
    "a warm smile, the paw heart held up",
    "leaning the head to one side, the heart still up",
    "lowering the paws, a shy giggle",
    "a big loving smile, eyes sparkling",
  ]),
];

/** The first column of an action on a 16-column sheet. */
export function startColumn(action: Action): number {
  return action.half * 8;
}

/** True if a sheet of this size holds the action. */
export function onSheet(action: Action, sheet: { cols: number; rows: number }): boolean {
  return action.row < sheet.rows && startColumn(action) + 8 <= sheet.cols;
}

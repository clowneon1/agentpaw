// The actions besides the seven states (petted, picked up, walks, reads…), for the Poses tab.

import { ACTIONS, type Action } from "./actions.ts";
import { LOOP_FPS } from "./life.ts";
import { MOMENTS, actionAnim } from "./moments.ts";
import { STATES, type Anim } from "./petStates.ts";

const WALK_FPS = 8;

/** Every action this sheet has that isn't one of the states, in sheet order. */
export function otherActions(sheet: { cols: number; rows: number }): { action: Action; anim: Anim }[] {
  return ACTIONS.flatMap((action) => {
    if ((STATES as readonly string[]).includes(action.id)) return [];
    const moment = (MOMENTS as Record<string, { fps: number }>)[action.id];
    const fps = moment?.fps ?? (LOOP_FPS as Record<string, number>)[action.id] ?? WALK_FPS;
    const anim = actionAnim(action.id, sheet, fps);
    return anim ? [{ action, anim }] : [];
  });
}

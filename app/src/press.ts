// A press on the pet, from button down to let go: a click, a hold (picked up) or a drag. Pure, so
// it can be tested; App.tsx passes the pointer events in. It is kept outside the sprite: when an
// animation starts or ends, React makes a new sprite, and the press must outlive that.

/** Movement past this many pixels turns a press into a drag, not a click. */
export const DRAG_THRESHOLD_PX = 4;
/** A press this long without moving picks the pet up; a shorter one is a click. */
export const HOLD_MS = 180;

export interface PressActions {
  click: () => void;
  hold: () => void; // picked up
  letGo: () => void; // put down; always follows a hold
  drag: () => Promise<boolean>; // Windows moves the window from here; false if it can't
}

interface Press {
  x: number;
  y: number;
  dragging: boolean; // Windows is moving the window, and keeps the release to itself
  held: boolean; // picked up, whether or not it moved
  released: boolean; // the button is up, but the page has not heard it on the pet (yet)
  timer: ReturnType<typeof setTimeout>;
  on: PressActions;
}

export class PressTracker {
  private now: Press | null = null;

  /** Picked up and not put down yet. */
  get held(): boolean {
    return this.now?.held ?? false;
  }

  /** The button is down on the pet, and Windows is not moving the window. */
  get pressing(): boolean {
    return this.now !== null && !this.now.dragging && !this.now.released;
  }

  down(x: number, y: number, on: PressActions): void {
    this.end(false);
    const p: Press = {
      x, y, on, dragging: false, held: false, released: false,
      timer: setTimeout(() => {
        p.held = true;
        on.hold();
      }, HOLD_MS),
    };
    this.now = p;
  }

  move(x: number, y: number, buttonDown: boolean): void {
    const p = this.now;
    if (!p) return;
    if (!buttonDown) return this.end(false); // let go without us hearing it
    if (p.dragging || Math.hypot(x - p.x, y - p.y) <= DRAG_THRESHOLD_PX) return;
    clearTimeout(p.timer);
    p.dragging = true;
    if (!p.held) {
      p.held = true;
      p.on.hold();
    }
    const failed = () => {
      if (this.now === p) this.end(false);
    };
    p.on.drag().then((started) => started || failed(), failed);
  }

  /** The button came up on the pet. */
  up(): void {
    this.end(true);
  }

  cancel(): void {
    this.end(false);
  }

  /** The app saw the button come up, wherever the mouse is. Lands a held pet. A plain press can
   * still be a click if the page hears it too, but it no longer picks the pet up. */
  released(): void {
    const p = this.now;
    if (!p) return;
    if (p.held) return this.end(false);
    clearTimeout(p.timer);
    p.released = true;
  }

  private end(click: boolean): void {
    const p = this.now;
    if (!p) return;
    this.now = null;
    clearTimeout(p.timer);
    if (p.held) p.on.letGo();
    else if (click) p.on.click();
  }
}

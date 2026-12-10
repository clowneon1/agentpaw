import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent } from "react";
import { invoke } from "@tauri-apps/api/core";
import { LogicalSize } from "@tauri-apps/api/dpi";
import { listen } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import "./App.css";
import {
  ANIMS,
  bubbleFor,
  sayBubble,
  saidTo,
  SAY_MS,
  SAY_POSE,
  isBusy,
  LIFE,
  poseFor,
  projectOf,
  resolveAnims,
  viewFor,
  type Anim,
  type PetState,
  type PetView,
} from "./petStates";
import { BUNDLED_SHEET, poseOnSheet, type Sheet } from "./sheet";
import { loadSheet } from "./sheetLoader";
import {
  ATTENTION_MESSAGES,
  cueFor,
  isRapidClicks,
  isRepeatedErrors,
  needsAttention,
  pickMessage,
  repeatIntervalMs,
  shouldNudge,
  nudgeAfterMs,
  fadeAfterMs,
} from "./attention";
import { ATTENTION_REPEAT, CALM_ERRORS, INTERACTION, NUDGE, applyUiTimings, type UiTimings } from "./config";
import { buildMenu, devStateFor, type MenuItem } from "./menu";
import {
  clickMoment,
  leanFor,
  momentAnim,
  momentMs,
  playable,
  transitionMoment,
  wokenState,
  MOMENTS,
  type MomentId,
} from "./moments";

const DEV_SHOWN_KEY = "agentpaw.devActionsShown";

// Window sizes. The cat stays put on screen: the window grows to the right for the menu.
const PET_WINDOW = { w: 256, h: 256 };
const MENU_WINDOW = { w: 400, h: 300 };

// Movement past this many pixels turns a press into a drag, not a click.
const DRAG_THRESHOLD_PX = 4;
// A dragged window that stops moving this long has been put down: the pet lands.
const DROP_AFTER_MS = 350;

function resizeWindow(size: { w: number; h: number }) {
  getCurrentWindow()
    .setSize(new LogicalSize(size.w, size.h))
    .catch(() => {});
}

function SpritePet({
  label,
  anim,
  playKey,
  onClick,
  onDragStart,
  sheet,
}: {
  label: string;
  anim: Anim;
  playKey: string; // a new key starts the frames again from the first
  onClick: () => void;
  onDragStart: () => void;
  sheet: Sheet;
}) {
  const [frame, setFrame] = useState(0);
  const press = useRef<{ x: number; y: number; dragging: boolean } | null>(null);

  useEffect(() => {
    setFrame(0);
    if (anim.frames < 2) return;
    const id = window.setInterval(
      () => setFrame((f) => (f + 1) % anim.frames),
      1000 / anim.fps,
    );
    return () => window.clearInterval(id);
  }, [anim.frames, anim.fps, anim.row, anim.start, playKey]);

  const w = sheet.frameW * sheet.scale;
  const h = sheet.frameH * sheet.scale;
  const column = anim.start + (frame % anim.frames);

  return (
    <div
      role="button"
      aria-label={`Pet: ${label}`}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        press.current = { x: e.clientX, y: e.clientY, dragging: false };
      }}
      onPointerMove={(e) => {
        const p = press.current;
        if (!p || p.dragging) return;
        if (Math.hypot(e.clientX - p.x, e.clientY - p.y) > DRAG_THRESHOLD_PX) {
          p.dragging = true;
          onDragStart();
          getCurrentWindow().startDragging().catch(() => {});
        }
      }}
      onPointerUp={() => {
        const p = press.current;
        press.current = null;
        if (p && !p.dragging) onClick();
      }}
      onPointerCancel={() => {
        press.current = null;
      }}
      style={{
        width: w,
        height: h,
        backgroundImage: `url(${sheet.src})`,
        backgroundSize: `${sheet.cols * w}px ${sheet.rows * h}px`,
        backgroundPosition: `${-column * w}px ${-anim.row * h}px`,
        backgroundRepeat: "no-repeat",
      }}
    />
  );
}

// The project this window shows ("" for the main window). Set by the app before the page loads.
const PROJECT = projectOf((window as unknown as { __PET_PROJECT__?: unknown }).__PET_PROJECT__);

/** The parts of the settings the pet window uses. */
interface SettingsView {
  timings: { idleSleepSecs: number; hideAfterSecs: number };
  ui: UiTimings;
  poses: Partial<Record<PetState, Anim>>;
  avatar: string;
}

function App() {
  const [state, setState] = useState<PetState>("idle");
  const [detail, setDetail] = useState<string | null>(null); // session text from the bridge
  const [name, setName] = useState<string | null>(null); // this pet's name
  const [ownAvatar, setOwnAvatar] = useState<string | null>(null); // a hatched pet's own avatar
  const [settingsAvatar, setSettingsAvatar] = useState<string | null>(null); // the avatar setting
  const [saying, setSaying] = useState<string | null>(null); // a message from `agentpaw say`
  const [away, setAway] = useState(false); // faded away after sleeping; clicks pass through
  const [wakeKey, setWakeKey] = useState(0); // bumped by the tray's "Show sleeping pets"
  const [idleSleepMs, setIdleSleepMs] = useState(180_000);
  const [hideAfterMs, setHideAfterMs] = useState(300_000);
  const [sheet, setSheet] = useState<Sheet>(BUNDLED_SHEET);
  const [anims, setAnims] = useState<Record<PetState, Anim>>(ANIMS);
  const [acknowledged, setAcknowledged] = useState(false);
  const [message, setMessage] = useState(() => pickMessage(ATTENTION_MESSAGES));
  const [cueKey, setCueKey] = useState(0); // bumping it replays the hop animation
  const [nudged, setNudged] = useState(false); // one subtle hop for the idle nudge
  const lastTouch = useRef(Date.now()); // last click on the pet
  const lastNudge = useRef<number | null>(null);
  const clickTimes = useRef<number[]>([]); // recent clicks, for rapid-click detection
  const [errorTimes, setErrorTimes] = useState<number[]>([]); // recent errors, for calm mode
  const stateSince = useRef(Date.now()); // when the current state began
  const [wokenAt, setWokenAt] = useState<number | null>(null); // woken by a touch while asleep
  const [moment, setMoment] = useState<{ id: MomentId; key: number } | null>(null);
  const [lean, setLean] = useState(0); // degrees, while held
  // The state this window shows: Claude's state, or awake for a while after a touch.
  const live = wokenState(state, wokenAt, Date.now(), idleSleepMs);
  const [menuOpen, setMenuOpen] = useState(false);
  const [devActionsShown, setDevActionsShown] = useState(
    () => localStorage.getItem(DEV_SHOWN_KEY) !== "0",
  );

  const openMenuWindow = () => {
    setMenuOpen(true);
    resizeWindow(MENU_WINDOW);
  };
  const closeMenu = () => {
    setMenuOpen(false);
    resizeWindow(PET_WINDOW);
  };

  // Escape closes the menu.
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMenuOpen(false);
        resizeWindow(PET_WINDOW);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  useEffect(() => {
    // Each window shows only its own project's pet. Outside the Tauri shell the calls fail and
    // the pet stays asleep.
    const show = (views: PetView[]) => {
      const mine = viewFor(views, PROJECT);
      setState(mine.state);
      setDetail(mine.text);
      if (mine.name) setName(mine.name); // kept while asleep, when the bridge sends no view
      setOwnAvatar(mine.avatar ?? null);
    };
    const unlisten = listen<PetView[]>("pet-projects", (event) => show(event.payload));
    // A window that opens after an event may have missed it, so ask for the latest views.
    invoke<PetView[]>("current_views").then(show).catch(() => {});
    const applySettings = (s: SettingsView) => {
      applyUiTimings(s.ui);
      setIdleSleepMs(s.timings.idleSleepSecs * 1000);
      setHideAfterMs(s.timings.hideAfterSecs * 1000);
      setAnims(resolveAnims(s.poses));
      setSettingsAvatar(s.avatar);
    };
    // Timings, poses and avatar from the settings file, now and whenever they are saved.
    invoke<SettingsView>("get_settings")
      .then(applySettings)
      .catch(() => {});
    const unlistenSettings = listen<SettingsView>("settings-changed", (e) => applySettings(e.payload));
    // `agentpaw say`: wave and show the message for a few seconds.
    let sayTimer = 0;
    const unlistenSay = listen<{ project: string; text: string }>("pet-say", (e) => {
      if (!saidTo(e.payload, PROJECT)) return;
      window.clearTimeout(sayTimer);
      setSaying(e.payload.text);
      setCueKey((k) => k + 1);
      sayTimer = window.setTimeout(() => setSaying(null), SAY_MS);
    });
    // Tray "Show sleeping pets": come back, and start the hide time again.
    const unlistenWake = listen("pets-wake", () => {
      setAway(false);
      setWakeKey((k) => k + 1);
    });
    return () => {
      unlisten.then((stop) => stop()).catch(() => {});
      unlistenSettings.then((stop) => stop()).catch(() => {});
      unlistenSay.then((stop) => stop()).catch(() => {});
      unlistenWake.then((stop) => stop()).catch(() => {});
      window.clearTimeout(sayTimer);
    };
  }, []);

  // The sheet: this pet's own avatar when it has one, else the avatar setting.
  const avatarId = ownAvatar ?? settingsAvatar;
  useEffect(() => {
    if (avatarId === null) return;
    let live = true;
    loadSheet(avatarId).then((s) => live && setSheet(s));
    return () => {
      live = false;
    };
  }, [avatarId]);

  // A new state starts a fresh cue: unacknowledged, and a new random message when action is needed.
  useEffect(() => {
    const now = Date.now();
    stateSince.current = now;
    setAcknowledged(false);
    setNudged(false);
    setMessage(pickMessage(ATTENTION_MESSAGES));
    setCueKey((k) => k + 1);
    if (live === "error") {
      setErrorTimes((prev) => [...prev.filter((t) => now - t <= CALM_ERRORS.windowMs), now]);
    }
  }, [live]);

  // Starts a moment. A held pet stays held until it is put down.
  const play = (id: MomentId) => {
    if (!playable(id, sheet)) return;
    setMoment((m) => (m?.id === "picked-up" && id !== "landing" ? m : { id, key: (m?.key ?? 0) + 1 }));
  };

  // The moment between two states: falls asleep, wakes up.
  const lastLive = useRef(live);
  useEffect(() => {
    const from = lastLive.current;
    lastLive.current = live;
    const between = transitionMoment(from, live);
    if (between) play(between);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live]);

  // A moment ends on its own, then the pet shows whatever the state is by then.
  useEffect(() => {
    if (!moment) return;
    const ms = momentMs(moment.id, sheet);
    if (ms === null) return;
    const timer = window.setTimeout(() => setMoment((m) => (m?.key === moment.key ? null : m)), ms);
    return () => window.clearTimeout(timer);
  }, [moment, sheet]);

  // Woken by touch: Claude doing anything takes over; otherwise it dozes off again later.
  useEffect(() => {
    if (wokenAt === null) return;
    if (state !== "sleep") {
      setWokenAt(null);
      return;
    }
    const timer = window.setTimeout(() => setWokenAt(null), Math.max(0, wokenAt + idleSleepMs - Date.now()));
    return () => window.clearTimeout(timer);
  }, [wokenAt, state, idleSleepMs]);

  // Held: the pet leans against the way it is carried, and lands once the window stops moving.
  const held = moment?.id === "picked-up";
  useEffect(() => {
    if (!held) return;
    let last: { x: number } | null = null;
    let drop = 0;
    const putDown = () => {
      setLean(0);
      setMoment((m) => (m?.id === "picked-up" ? { id: "landing", key: m.key + 1 } : m));
    };
    const settle = () => {
      window.clearTimeout(drop);
      drop = window.setTimeout(putDown, DROP_AFTER_MS);
    };
    settle(); // a drag that never moves the window still lands
    const scale = window.devicePixelRatio || 1;
    const stop = getCurrentWindow().onMoved(({ payload }) => {
      const x = payload.x / scale;
      if (last) setLean(leanFor(x - last.x));
      last = { x };
      settle();
    });
    return () => {
      window.clearTimeout(drop);
      stop.then((f) => f()).catch(() => {});
    };
  }, [held]);

  const onDragStart = () => {
    lastTouch.current = Date.now();
    if (live === "sleep") setWokenAt(Date.now());
    play("picked-up");
  };

  // A pet asleep for the hide time fades away; its window lets clicks pass through.
  useEffect(() => {
    const delay = away ? null : fadeAfterMs(live, hideAfterMs, saying !== null);
    if (delay === null) return;
    const timer = window.setTimeout(() => {
      setAway(true);
      invoke("set_pet_away", { project: PROJECT, away: true }).catch(() => {});
    }, delay);
    return () => window.clearTimeout(timer);
  }, [live, hideAfterMs, saying, away, wakeKey]);

  // Any activity in its project brings a faded pet back (the app also stops passing clicks).
  useEffect(() => {
    if (away && state !== "sleep") {
      setAway(false);
      invoke("set_pet_away", { project: PROJECT, away: false }).catch(() => {});
    }
  }, [away, state]);

  // Idle nudge: checked on an interval, while the pet is idle and untouched. It always comes
  // before the pet falls asleep.
  useEffect(() => {
    const id = window.setInterval(() => {
      const now = Date.now();
      const sinceNudge = lastNudge.current === null ? null : now - lastNudge.current;
      const untouched = Math.min(now - lastTouch.current, now - stateSince.current);
      const after = nudgeAfterMs(NUDGE.afterIdleMs, idleSleepMs);
      if (shouldNudge(live, untouched, sinceNudge, after, NUDGE.cooldownMs)) {
        lastNudge.current = now;
        setNudged(true);
        setCueKey((k) => k + 1);
      }
    }, NUDGE.checkEveryMs);
    return () => window.clearInterval(id);
  }, [live, idleSleepMs]);

  const cue = cueFor(live);
  const attention = needsAttention(live, acknowledged);
  // Calm mode: after repeated errors, no hop and no repeat. The message stays.
  const calm = live === "error" && isRepeatedErrors(errorTimes, Date.now(), CALM_ERRORS.count, CALM_ERRORS.windowMs);
  const hops = saying !== null ? 2 : calm ? 0 : cue.hops || (nudged ? 1 : 0);
  const repeating = attention && cue.repeatMs !== null && !calm;

  // Repeat the cue until the user clicks. After a long wait, the repeat slows down.
  useEffect(() => {
    if (!repeating || cue.repeatMs === null) return;
    const base = cue.repeatMs;
    const slowingOn = ATTENTION_REPEAT.slowingEnabled && ATTENTION_REPEAT.slowStates.includes(live);
    let timer = 0;
    const schedule = () => {
      const elapsed = Date.now() - stateSince.current;
      const ms = repeatIntervalMs(
        base,
        elapsed,
        ATTENTION_REPEAT.slowAfterMs,
        ATTENTION_REPEAT.slowIntervalMs,
        slowingOn,
      );
      timer = window.setTimeout(() => {
        setCueKey((k) => k + 1);
        schedule();
      }, ms);
    };
    schedule();
    return () => window.clearTimeout(timer);
  }, [repeating, cue.repeatMs, live]);

  // After a click, the cat relaxes into the neutral pose and shows the summary.
  const shownState = saying !== null ? SAY_POSE : poseFor(live, acknowledged);
  const bubble = saying !== null ? sayBubble(saying, name) : bubbleFor(live, acknowledged, message, detail, name);
  // A moment's frames when the sheet has them; otherwise the state's pose, moved by code.
  const momentFrames = moment ? momentAnim(moment.id, sheet) : null;
  const anim = momentFrames ?? poseOnSheet(anims[shownState], ANIMS[shownState], sheet);
  const motion = moment && !momentFrames ? MOMENTS[moment.id].fallback : momentFrames ? null : LIFE[shownState];
  const motionClass = motion === null ? "pet-life" : motion.startsWith("moment-") ? `pet-life ${motion}` : `pet-life life-${motion}`;

  const menuItems = buildMenu({
    devAvailable: import.meta.env.DEV,
    devActionsShown,
  });
  const openMenu = (e: ReactMouseEvent) => {
    e.preventDefault();
    if (!menuOpen && menuItems.length > 0) openMenuWindow();
  };

  const runAction = (item: MenuItem) => {
    if (item.kind !== "action" && item.kind !== "toggle") return;
    if (item.action === "toggle-dev-actions") {
      const next = !devActionsShown;
      setDevActionsShown(next);
      localStorage.setItem(DEV_SHOWN_KEY, next ? "1" : "0");
      return; // keep the menu open so the new state is visible
    }
    if (item.action === "open-settings") {
      invoke("open_settings").catch(() => {});
      closeMenu();
      return;
    }
    if (item.action === "release-pet") {
      // Closes this window; the project's sessions are no longer shown.
      invoke("release_pet", { project: PROJECT }).catch(() => {});
      return;
    }
    const stateName = devStateFor(item.action);
    if (stateName) {
      // Goes through the bridge, like a real event. Dev builds only (the command refuses otherwise).
      invoke("dev_send_state", { state: stateName, project: PROJECT }).catch(() => {});
    }
    closeMenu();
  };

  return (
    <main className={away && saying === null ? "pet-window pet-away" : "pet-window"} onContextMenu={openMenu}>
      {bubble && !menuOpen && (
        <div
          className={bubble.alert ? "pet-bubble pet-bubble-alert" : "pet-bubble"}
          data-state={live}
          role="status"
        >
          {bubble.title && (
            <span className="pet-bubble-title">
              <span className="pet-bubble-dot" aria-hidden="true" />
              {bubble.title}
            </span>
          )}
          <span className="pet-bubble-text">{bubble.text}</span>
          <span className="pet-bubble-tail" aria-hidden="true" />
        </div>
      )}
      <div
        key={cueKey}
        className={hops > 0 ? "pet-cat pet-hop" : "pet-cat"}
        style={hops > 0 ? { animationIterationCount: hops } : undefined}
      >
        <div className="pet-lean" style={{ transform: lean ? `rotate(${lean}deg)` : undefined }}>
        <div key={moment?.key ?? "live"} className={motionClass}>
        <SpritePet
          label={moment?.id ?? shownState}
          anim={anim}
          playKey={moment ? `moment-${moment.key}` : shownState}
          sheet={sheet}
          onDragStart={onDragStart}
          onClick={() => {
            const now = Date.now();
            lastTouch.current = now;
            clickTimes.current = [
              ...clickTimes.current.filter((t) => now - t <= INTERACTION.rapidClickWindowMs),
              now,
            ];
            // Any busy state: a click also calms the alert and shows the summary.
            if (isBusy(live)) setAcknowledged(true);
            const rapid = isRapidClicks(
              clickTimes.current,
              now,
              INTERACTION.rapidClickCount,
              INTERACTION.rapidClickWindowMs,
            );
            const reaction = clickMoment(live, rapid, INTERACTION.clickHopWhenIdle);
            if (reaction.wake) setWokenAt(now);
            // Petting again mid-pet doesn't restart it; nagging turns it into tickles.
            if (reaction.moment && !(moment && moment.id === reaction.moment)) play(reaction.moment);
          }}
        />
        </div>
        </div>
      </div>

      {menuOpen && menuItems.length > 0 && (
        <>
          <div className="pet-menu-overlay" onPointerDown={closeMenu} />
          <ul className="pet-menu" role="menu">
            {menuItems.map((item, i) => {
              if (item.kind === "separator") {
                return <li key={`sep-${i}`} className="pet-menu-sep" role="separator" />;
              }
              if (item.kind === "header") {
                return (
                  <li key={`head-${i}`} className="pet-menu-header" role="presentation">
                    {item.label}
                  </li>
                );
              }
              return (
                <li
                  key={item.action}
                  role="menuitem"
                  className={item.kind === "toggle" ? "pet-menu-item pet-menu-toggle" : "pet-menu-item"}
                  onClick={() => runAction(item)}
                >
                  {item.kind === "toggle" && <span className="pet-menu-check">{item.checked ? "✓" : ""}</span>}
                  {item.label}
                </li>
              );
            })}
          </ul>
        </>
      )}
    </main>
  );
}

export default App;

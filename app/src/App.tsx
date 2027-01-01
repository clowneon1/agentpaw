import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type MouseEvent as ReactMouseEvent } from "react";
import { invoke } from "@tauri-apps/api/core";
import { LogicalSize, PhysicalPosition } from "@tauri-apps/api/dpi";
import { listen } from "@tauri-apps/api/event";
import { currentMonitor, getCurrentWindow } from "@tauri-apps/api/window";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";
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
  waitMessage,
  type Anim,
  type PetState,
  type PetView,
} from "./petStates";
import { avatarToDraw, BUNDLED_SHEET, poseOnSheet, type Sheet } from "./sheet";
import { loadSheet, pictureLoaded } from "./sheetLoader";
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
import { playSound } from "./soundPlayer";
import { momentSound, stateSound, type SoundSettings } from "./sounds";
import { DEFAULT_SETTINGS } from "./settingsModel";
import { useTheme } from "./useTheme";
import { CheckIcon } from "./icons";
import { onPet, type ShownFrame } from "./petHit";
import { PressTracker } from "./press";
import {
  actionAnim,
  clickMoment,
  hidesBubble,
  isTouch,
  leanFor,
  momentAnim,
  momentMs,
  playable,
  returnMoment,
  transitionMoment,
  wokenState,
  MOMENTS,
  type MomentId,
} from "./moments";
import {
  EFFECT_MS,
  FIDGETS,
  LOOP_FPS,
  MOMENT_EFFECT,
  NOTICE_COOLDOWN_MS,
  NOTICE_UNTOUCHED_MS,
  busyStart,
  dayOf,
  fidgetDelay,
  isFreshHatch,
  isLove,
  isMorningWake,
  loopFor,
  pickFidget,
  stateEffect,
  successMoment,
  toolFailed,
  type EffectId,
} from "./life";
import { petLayout, roomLayout } from "./petSize";
import { SizeSlider } from "./SizeSlider";
import { EGG_FPS, EGG_FRAMES, eggMs, loadEggSheet, pickEggRow } from "./eggs";
import { WANDER_MIN_MS, WANDER_SPREAD_MS, WANDER_UNTOUCHED_MS, planWalk, walkAt, type Walk } from "./wander";

const MORNING_KEY = "agentpaw.morning";
const hatchSeenKey = (project: string) => `agentpaw.hatchSeen.${project}`;

/** The one heart a pat makes, outlined like the pets, with a small shine. */
const HEART = (
  <span>
    <svg viewBox="0 0 48 44" width="44" height="40">
      <path
        className="fx-heart-shape"
        d="M24 40C13 32 4 24 4 14.5C4 8 8.6 4 14 4C18.4 4 22 6.4 24 10.5C26 6.4 29.6 4 34 4C39.4 4 44 8 44 14.5C44 24 35 32 24 40Z"
      />
      <path className="fx-heart-shine" d="M10.5 15C10.5 12 12.5 10 15 9.8" />
    </svg>
  </span>
);

/** Code-drawn effects over the pet: a heart, Zzz, sparkles, sweat, confetti. */
function Effects({ id }: { id: EffectId }) {
  const count = id === "confetti" ? 10 : id === "sweat" ? 1 : id === "zzz" ? 3 : 5;
  const glyph = id === "zzz" ? "z" : id === "sparkles" ? "\u2726" : id === "sweat" ? "" : "";
  return (
    <div className={`pet-fx fx-${id}`} aria-hidden="true">
      {id === "heart" ? HEART : Array.from({ length: count }, (_, i) => (
        <span key={i} style={{ ["--i" as string]: i }}>
          {glyph}
        </span>
      ))}
    </div>
  );
}

const DEV_SHOWN_KEY = "agentpaw.devActionsShown";

// A held pet hangs straight again this long after the window stops moving.
const SWING_MS = 150;

function resizeWindow(size: { w: number; h: number }) {
  return getCurrentWindow()
    .setSize(new LogicalSize(size.w, size.h))
    .catch(() => {});
}

/** Has Windows move this window with the mouse. False if the button is up already. */
const dragWindow = () => invoke<boolean>("drag_pet");

function SpritePet({
  label,
  anim,
  playKey,
  onClick,
  onHold,
  onLetGo,
  onHover,
  press,
  shown,
  sheet,
}: {
  label: string;
  anim: Anim;
  playKey: string; // a new key starts the frames again from the first
  onClick: () => void;
  onHold: () => void;
  onLetGo: () => void;
  onHover?: () => void;
  press: PressTracker;
  shown: { current: ShownFrame | null }; // told which frame is on screen
  sheet: Sheet;
}) {
  const [frame, setFrame] = useState(0);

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
  const el = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const now = el.current ? { el: el.current, sheet, row: anim.row, column } : null;
    shown.current = now;
    return () => {
      if (shown.current === now) shown.current = null;
    };
  }, [shown, sheet, anim.row, column]);

  return (
    <div
      ref={el}
      role="button"
      aria-label={`Pet: ${label}`}
      onPointerEnter={() => onHover?.()}
      onPointerDown={(e) => {
        if (e.button === 0) press.down(e.clientX, e.clientY, { click: onClick, hold: onHold, letGo: onLetGo, drag: dragWindow });
      }}
      onPointerMove={(e) => press.move(e.clientX, e.clientY, e.buttons !== 0)}
      onPointerUp={() => press.up()}
      onPointerCancel={() => press.cancel()}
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
// The app started with this pet asleep: it stays faded away until there is a reason to show it.
const STARTS_AWAY = (window as unknown as { __PET_AWAY__?: unknown }).__PET_AWAY__ === true;

/** The parts of the settings the pet window uses. */
interface SettingsView {
  timings: { idleSleepSecs: number; hideAfterSecs: number };
  ui: UiTimings;
  poses: Partial<Record<PetState, Anim>>;
  avatar: string;
  sound: SoundSettings;
}

function App() {
  // Bubble and menu colours follow the light, dark or system theme.
  useTheme();
  const [state, setState] = useState<PetState>(STARTS_AWAY ? "sleep" : "idle");
  const [detail, setDetail] = useState<string | null>(null); // session text from the bridge
  const [name, setName] = useState<string | null>(null); // this pet's name
  const [ownAvatar, setOwnAvatar] = useState<string | null | undefined>(undefined); // a hatched pet's own avatar; undefined until known
  const [settingsAvatar, setSettingsAvatar] = useState<string | null>(null); // the avatar setting
  const [saying, setSaying] = useState<string | null>(null); // a message from `agentpaw say`
  const [away, setAway] = useState(STARTS_AWAY); // faded away while asleep; clicks pass through
  const [hidden, setHidden] = useState(false); // the user hid it; it shows when Claude needs them
  const [hideNow, setHideNow] = useState(false); // tray "Hide sleeping pets"
  const [wakeKey, setWakeKey] = useState(0); // bumped by the tray's "Show sleeping pets"
  const [idleSleepMs, setIdleSleepMs] = useState(120_000);
  const [hideAfterMs, setHideAfterMs] = useState(180_000);
  const [loadedSheet, setLoadedSheet] = useState<Sheet | null>(null);
  const ready = loadedSheet !== null; // nothing is drawn before, so no other character shows first
  const [savedSize, setSavedSize] = useState(100); // how large the pet is, in percent
  // The slider is in use: the size it shows, and the size it started from. See roomLayout.
  const [sizing, setSizing] = useState<{ from: number; percent: number } | null>(null);
  const size = sizing?.percent ?? savedSize;
  const sheet = useMemo(() => {
    const full = loadedSheet ?? BUNDLED_SHEET;
    return { ...full, scale: (full.scale * size) / 100 };
  }, [loadedSheet, size]);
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
  const [tool, setTool] = useState<string | null>(null); // the tool in use while working
  const [born, setBorn] = useState<number | null>(null); // when this pet was hatched
  const [egg, setEgg] = useState<{ sheet: Sheet | null; row: number; key: number } | "coming" | null>(null);
  const [fx, setFx] = useState<{ id: EffectId; key: number } | null>(null);
  const busySince = useRef<number | null>(null); // Claude thinking or working in one go since
  const petTimes = useRef<number[]>([]); // recent pets, for love
  const lastNotice = useRef(0);
  const playRef = useRef<(id: MomentId) => void>(() => {});
  const failRef = useRef(() => {}); // a tool failed while Claude works
  const failTimes = useRef<number[]>([]); // recent failed tools
  const [press] = useState(() => new PressTracker());
  const sound = useRef<SoundSettings>(DEFAULT_SETTINGS.sound);
  const [walking, setWalking] = useState<{ walk: Walk; y: number; scale: number } | null>(null);
  // The state this window shows: Claude's state, or awake for a while after a touch.
  const live = wokenState(state, wokenAt, Date.now(), idleSleepMs);
  const [menuOpen, setMenuOpen] = useState(false);
  const [devActionsShown, setDevActionsShown] = useState(
    () => localStorage.getItem(DEV_SHOWN_KEY) !== "0",
  );

  // The pet stays put on screen: the window grows to the right for the menu.
  const layout = sizing ? roomLayout(sizing.from, sizing.percent) : petLayout(size, menuOpen);
  const openMenuWindow = () => {
    setMenuOpen(true);
    resizeWindow(petLayout(size, true).window);
  };
  const roomMade = useRef<Promise<void>>(Promise.resolve());
  // After the slider the app sizes and places the window, and saves the size. The window must have
  // its room by then: made later, it would undo this.
  const saveSize = async () => {
    if (!sizing) return;
    await roomMade.current;
    setSavedSize(sizing.percent);
    setSizing(null);
    await invoke("set_pet_size", { project: PROJECT, percent: sizing.percent, feet: [layout.feet.x, layout.feet.y] });
  };
  const closeMenu = () => {
    setMenuOpen(false);
    if (sizing) saveSize().catch(() => {});
    else resizeWindow(petLayout(size, false).window);
  };
  const slide = (percent: number) => {
    if (sizing) return setSizing({ ...sizing, percent });
    setSizing({ from: size, percent });
    // Room for every size, without moving anything on screen.
    const room = roomLayout(size, percent);
    const win = getCurrentWindow();
    roomMade.current = Promise.all([win.outerPosition(), win.scaleFactor()])
      .then(async ([at, scale]) => {
        await resizeWindow(room.window);
        const x = Math.round(at.x - (room.feet.x - layout.feet.x) * scale);
        const y = Math.round(at.y - (room.feet.y - layout.feet.y) * scale);
        await win.setPosition(new PhysicalPosition(x, y));
      })
      .catch(() => {});
  };

  // Only the pet itself takes the mouse. While the mouse is over this window the app sends where
  // it is, and the answer says whether the window should take it or let it pass behind.
  const shownFrame = useRef<ShownFrame | null>(null);
  const menuOpenNow = useRef(menuOpen);
  menuOpenNow.current = menuOpen;
  useEffect(() => {
    const unlisten = getCurrentWebviewWindow().listen<{ x: number; y: number }>("pet-cursor", (e) => {
      const frame = shownFrame.current;
      const solid = menuOpenNow.current || press.pressing || frame === null || onPet(frame, e.payload);
      invoke("set_pet_solid", { project: PROJECT, solid }).catch(() => {});
    });
    return () => {
      unlisten.then((stop) => stop());
    };
  }, []);

  // Escape closes the menu.
  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        closeMenu();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [menuOpen, size, sizing]);

  useEffect(() => {
    // Each window shows only its own project's pet. Outside the Tauri shell the calls fail and
    // the pet stays asleep.
    const show = (views: PetView[]) => {
      const mine = viewFor(views, PROJECT);
      setState(mine.state);
      setDetail(mine.text);
      setHidden(mine.hidden ?? false);
      if (mine.name) setName(mine.name); // kept while asleep, when the bridge sends no view
      setOwnAvatar(mine.avatar ?? null);
      setTool(mine.tool ?? null);
      setBorn(mine.born ?? null);
      setSavedSize(mine.size ?? 100);
      const failure = mine.failure ?? 0;
      if (lastFailure !== null && failure > lastFailure && mine.state === "work") failRef.current();
      lastFailure = Math.max(lastFailure ?? 0, failure);
      // Another pet appeared: wave at a friend.
      const projects = views.map((v) => v.project);
      const before = knownProjects;
      knownProjects = projects;
      if (before && projects.some((p) => p !== PROJECT && !before.includes(p))) playRef.current("friend");
    };
    let knownProjects: string[] | null = null;
    let lastFailure: number | null = null; // null until the first look: old failures are over
    const unlisten = listen<PetView[]>("pet-projects", (event) => show(event.payload));
    // A window that opens after an event may have missed it, so ask for the latest views.
    invoke<PetView[]>("current_views")
      .then(show)
      .catch(() => setOwnAvatar((own) => own ?? null));
    const applySettings = (s: SettingsView) => {
      applyUiTimings(s.ui);
      sound.current = s.sound;
      setIdleSleepMs(s.timings.idleSleepSecs * 1000);
      setHideAfterMs(s.timings.hideAfterSecs * 1000);
      setAnims(resolveAnims(s.poses));
      setSettingsAvatar(s.avatar);
    };
    // Timings, poses and avatar from the settings file, now and whenever they are saved.
    invoke<SettingsView>("get_settings")
      .then(applySettings)
      .catch(() => setSettingsAvatar((id) => id ?? "bundled"));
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
    // Tray "Show sleeping pets", or `/hatch` for this pet: come back, and start the hide time again.
    // Listens as this window: a plain `listen` also hears what is sent to another pet.
    const unlistenWake = getCurrentWebviewWindow().listen("pets-wake", () => {
      setAway(false);
      setHideNow(false);
      setWakeKey((k) => k + 1);
    });
    const unlistenHide = listen("pets-hide-sleeping", () => setHideNow(true));
    return () => {
      unlisten.then((stop) => stop()).catch(() => {});
      unlistenSettings.then((stop) => stop()).catch(() => {});
      unlistenSay.then((stop) => stop()).catch(() => {});
      unlistenWake.then((stop) => stop()).catch(() => {});
      unlistenHide.then((stop) => stop()).catch(() => {});
      window.clearTimeout(sayTimer);
    };
  }, []);

  // The sheet: this pet's own avatar when it has one, else the avatar setting.
  const avatarId = avatarToDraw(ownAvatar, settingsAvatar);
  useEffect(() => {
    if (avatarId === null) return;
    let live = true;
    loadSheet(avatarId).then(async (s) => {
      await pictureLoaded(s);
      if (live) setLoadedSheet(s);
    });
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
    const errors = live === "error" ? [...errorTimes.filter((t) => now - t <= CALM_ERRORS.windowMs), now] : errorTimes;
    if (live === "error") setErrorTimes(errors);
    if (!hidden) playSound(stateSound(live, isRepeatedErrors(errors, now, CALM_ERRORS.count, CALM_ERRORS.windowMs)), sound.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live]);

  const showFx = (id: EffectId) => setFx((f) => ({ id, key: (f?.key ?? 0) + 1 }));

  // Starts a moment, with its effect. A held pet stays held until it is put down.
  const play = (id: MomentId) => {
    if (!playable(id, sheet)) return;
    if (!press.held || id === "picked-up") playSound(momentSound(id), sound.current);
    setMoment((m) => (m?.id === "picked-up" && id !== "landing" ? m : { id, key: (m?.key ?? 0) + 1 }));
    const effect = MOMENT_EFFECT[id];
    if (effect) showFx(effect);
  };
  playRef.current = play;
  // No alert and no sound: Claude often fails at something small and works on.
  failRef.current = () => {
    const { times, moment: pick } = toolFailed(failTimes.current, Date.now(), CALM_ERRORS.count, CALM_ERRORS.windowMs);
    failTimes.current = times;
    if (!isTouch(moment?.id ?? null)) play(playable(pick, sheet) ? pick : "oops");
  };

  // One-off effects fade on their own.
  useEffect(() => {
    if (!fx) return;
    const timer = window.setTimeout(() => setFx((f) => (f?.key === fx.key ? null : f)), EFFECT_MS);
    return () => window.clearTimeout(timer);
  }, [fx]);

  // The moment between two states: falls asleep, wakes up (a morning stretch the first time
  // each morning), gets to work, and a phew or a celebration after a long task.
  const lastLive = useRef(live);
  useEffect(() => {
    const from = lastLive.current;
    lastLive.current = live;
    const now = Date.now();
    const busyMs = busySince.current === null ? 0 : now - busySince.current;
    busySince.current = busyStart(busySince.current, from, live, now);
    let between = transitionMoment(from, live);
    if (between === "wake-up") {
      const today = dayOf(new Date(now));
      if (isMorningWake(new Date(now).getHours(), localStorage.getItem(MORNING_KEY), today) && playable("morning", sheet)) {
        localStorage.setItem(MORNING_KEY, today);
        between = "morning";
      }
    }
    if (live === "success" && from !== "success") between = successMoment(busyMs) ?? between;
    if (between) play(between);
    if (from !== live) {
      const effect = stateEffect(live, false);
      if (effect && !(between && MOMENT_EFFECT[between])) showFx(effect);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live]);

  // A new pet hatches once: an egg (from the egg sheet, or drawn in code), then "just hatched".
  // Before the paint, so the pet isn't seen ahead of its egg.
  useLayoutEffect(() => {
    if (!ready || !isFreshHatch(born, Date.now(), localStorage.getItem(hatchSeenKey(PROJECT)))) return;
    localStorage.setItem(hatchSeenKey(PROJECT), String(born));
    let done = false;
    let timer = 0;
    setEgg("coming");
    loadEggSheet(sheet.scale).then((eggSheet) => {
      if (done) return;
      setEgg({ sheet: eggSheet, row: eggSheet ? pickEggRow(eggSheet.rows, Math.random()) : 0, key: Date.now() });
      timer = window.setTimeout(() => {
        setEgg(null);
        playRef.current("hatched");
      }, eggMs(eggSheet));
    });
    return () => {
      done = true;
      window.clearTimeout(timer);
      setEgg(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [born, ready]);

  // Popping in when the pet first shows (unless it is waking up already) and when a faded pet
  // comes back.
  useLayoutEffect(() => {
    if (ready && !moment && !away) playRef.current("pop-in");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);
  const wasAway = useRef(away);
  const wasHidden = useRef(false); // when it went away
  useEffect(() => {
    const back = returnMoment(live, wasHidden.current);
    wasHidden.current = hidden;
    if (ready && wasAway.current && !away && back) playRef.current(back);
    wasAway.current = away;
  }, [away]);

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

  // Held: the pet stays picked up until the button is let go, then lands and goes back to its
  // state. It leans against the way it is carried.
  const putDown = () => {
    setLean(0);
    playSound("landing", sound.current);
    setMoment((m) => (m?.id === "picked-up" ? { id: "landing", key: m.key + 1 } : m));
  };
  // Windows takes the mouse while it moves the window, so the app tells when it is let go.
  useEffect(() => {
    const unlisten = listen("mouse-released", () => press.released());
    return () => {
      unlisten.then((stop) => stop());
    };
  }, []);
  const held = moment?.id === "picked-up";
  useEffect(() => {
    if (!held) return;
    let last: { x: number } | null = null;
    let swing = 0;
    const scale = window.devicePixelRatio || 1;
    const stop = getCurrentWindow().onMoved(({ payload }) => {
      const x = payload.x / scale;
      if (last) setLean(leanFor(x - last.x));
      last = { x };
      window.clearTimeout(swing);
      swing = window.setTimeout(() => setLean(0), SWING_MS);
    });
    return () => {
      window.clearTimeout(swing);
      stop.then((f) => f()).catch(() => {});
    };
  }, [held]);

  const pickUp = () => {
    lastTouch.current = Date.now();
    if (live === "sleep") setWokenAt(Date.now());
    play("picked-up");
  };

  // Hidden by the user: a small wave, then it is gone until Claude needs them or it is asked for.
  // The app lets clicks pass at once.
  useEffect(() => {
    if (!hidden) return;
    if (menuOpen) closeMenu();
    const byeMs = away || !momentAnim("bye", sheet) ? 0 : momentMs("bye", sheet) ?? 0;
    if (byeMs > 0) playRef.current("bye");
    const timer = window.setTimeout(() => setAway(true), byeMs);
    return () => {
      window.clearTimeout(timer);
      setAway(false);
      setWakeKey((k) => k + 1);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hidden]);

  // "Hide sleeping pets" is for the pets asleep at that moment.
  useEffect(() => {
    if (hideNow && (live !== "sleep" || away)) setHideNow(false);
  }, [hideNow, live, away]);

  // A pet asleep for the hide time fades away; its window lets clicks pass through.
  useEffect(() => {
    const delay = away || hidden ? null : fadeAfterMs(live, hideAfterMs, saying !== null, hideNow);
    if (delay === null) return;
    // A small sleepy wave goodbye first, when the sheet has it.
    const byeMs = momentAnim("bye", sheet) ? momentMs("bye", sheet) ?? 0 : 0;
    let goTimer = 0;
    const timer = window.setTimeout(() => {
      if (byeMs > 0) playRef.current("bye");
      goTimer = window.setTimeout(() => {
        setAway(true);
        invoke("set_pet_away", { project: PROJECT, away: true }).catch(() => {});
      }, byeMs);
    }, delay);
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(goTimer);
    };
  }, [live, hideAfterMs, saying, away, hidden, hideNow, wakeKey, sheet]);

  // Now and then an idle pet fidgets: scratches, daydreams, plays with a ball, sneezes.
  useEffect(() => {
    if (live !== "idle") return;
    const available = FIDGETS.filter((f) => momentAnim(f, sheet));
    if (available.length === 0) return;
    let timer = 0;
    let first = true;
    const schedule = () => {
      timer = window.setTimeout(() => {
        const untouched = Date.now() - lastTouch.current > 30_000;
        const pick = pickFidget(available, Math.random());
        if (untouched && pick) {
          first = false;
          playRef.current(pick);
        }
        schedule();
      }, fidgetDelay(first, Math.random()));
    };
    schedule();
    return () => window.clearTimeout(timer);
  }, [live, sheet]);

  // Working or waiting: look again now and then, so deep focus and worry start on time.
  const [, setTick] = useState(0);
  useEffect(() => {
    if (live !== "work" && live !== "wait") return;
    const id = window.setInterval(() => setTick((t) => t + 1), 15_000);
    return () => window.clearInterval(id);
  }, [live]);

  // Wandering: now and then an idle pet left alone walks a little way along the screen.
  useEffect(() => {
    if (live !== "idle" || away || moment || menuOpen || walking || !INTERACTION.wanderEnabled) return;
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      if (Date.now() - lastTouch.current < WANDER_UNTOUCHED_MS) return;
      try {
        const win = getCurrentWindow();
        const [pos, size, monitor, scale] = await Promise.all([
          win.outerPosition(),
          win.outerSize(),
          currentMonitor(),
          win.scaleFactor(),
        ]);
        if (cancelled || !monitor) return;
        const area = { left: monitor.position.x, right: monitor.position.x + monitor.size.width };
        const walk = planWalk(pos.x, size.width, area, scale, Math.random(), Math.random());
        if (walk) setWalking({ walk, y: pos.y, scale });
      } catch {
        // Outside the app shell, or the window is gone: no walk.
      }
    }, WANDER_MIN_MS + Math.random() * WANDER_SPREAD_MS);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [live, away, moment, menuOpen, walking]);

  // A walk moves the window a little each frame, and stops for anything else.
  useEffect(() => {
    if (!walking) return;
    if (live !== "idle" || moment || menuOpen) {
      setWalking(null);
      return;
    }
    const win = getCurrentWindow();
    const start = performance.now();
    let frame = 0;
    const step = (t: number) => {
      const at = walkAt(walking.walk, t - start, walking.scale);
      win.setPosition(new PhysicalPosition(at.x, walking.y)).catch(() => {});
      if (at.done) setWalking(null);
      else frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [walking, live, moment, menuOpen]);

  // Noticing you: the mouse comes over a pet left alone for a while.
  const onHover = () => {
    const now = Date.now();
    if (live !== "idle" || moment || now - lastTouch.current < NOTICE_UNTOUCHED_MS) return;
    if (now - lastNotice.current < NOTICE_COOLDOWN_MS) return;
    lastNotice.current = now;
    play("notice");
  };

  // Any activity in its project brings a faded pet back (the app also stops passing clicks).
  useEffect(() => {
    if (away && !hidden && state !== "sleep") {
      setAway(false);
      invoke("set_pet_away", { project: PROJECT, away: false }).catch(() => {});
    }
  }, [away, hidden, state]);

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

  // Errors again and again: the pet comforts you instead of fussing.
  const wasCalm = useRef(calm);
  useEffect(() => {
    if (calm && !wasCalm.current) play("comfort");
    wasCalm.current = calm;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [calm]);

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
  const bubble = saying !== null ? sayBubble(saying, name) : bubbleFor(live, acknowledged, waitMessage(PROJECT, detail, message), detail, name);
  const bubbleShown = bubble !== null && !hidesBubble(moment?.id ?? null, bubble.alert || saying !== null);
  // A moment's frames when the sheet has them; otherwise the state's pose, moved by code.
  // A wince is the error pose, as chosen in Settings.
  const momentFrames =
    moment?.id === "oops" ? poseOnSheet(anims.error, ANIMS.error, sheet) : moment ? momentAnim(moment.id, sheet) : null;
  // A Page B loop that fits the moment (reading, searching, deep focus, worried, talking).
  const now = Date.now();
  const loop =
    saying !== null
      ? "talk"
      : shownState === live
        ? loopFor(live, {
            tool,
            busyMs: busySince.current === null ? 0 : now - busySince.current,
            stateMs: now - stateSince.current,
            hour: new Date(now).getHours(),
          })
        : null;
  const loopFrames = loop ? actionAnim(loop, sheet, LOOP_FPS[loop]) : null;
  // Walking plays the walk row (mirrored to go left), or waddles the idle pose without one.
  const walkFrames = walking && !moment ? actionAnim("walk", sheet, 8) : null;
  const anim = momentFrames ?? walkFrames ?? loopFrames ?? poseOnSheet(anims[shownState], ANIMS[shownState], sheet);
  const fxShown: EffectId | null = fx?.id ?? (shownState === "sleep" && !moment ? "zzz" : null);
  const motion = moment && !momentFrames
    ? MOMENTS[moment.id].fallback
    : momentFrames || walkFrames
      ? null
      : walking
        ? "bob"
        : LIFE[shownState];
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
    if (item.action === "hide-pet") {
      closeMenu();
      invoke("hide_pet", { project: PROJECT }).catch(() => {});
      return;
    }
    if (item.action === "release-pet") {
      // Closes this window; the project's sessions are no longer shown.
      saveSize()
        .catch(() => {})
        .then(() => invoke("release_pet", { project: PROJECT }))
        .catch(() => {});
      return;
    }
    const stateName = devStateFor(item.action);
    if (stateName) {
      // Goes through the bridge, like a real event. Dev builds only (the command refuses otherwise).
      invoke("dev_send_state", { state: stateName, project: PROJECT }).catch(() => {});
    }
    closeMenu();
  };

  const places = {
    "--pet-left": `${layout.left}px`,
    "--pet-top": `${layout.top}px`,
    "--pet-middle": `${layout.feet.x}px`,
    "--menu-left": `${layout.menuLeft}px`,
    "--menu-top": `${layout.menuTop}px`,
  } as CSSProperties;

  return (
    <main className={away && saying === null ? "pet-window pet-away" : "pet-window"} style={places} onContextMenu={openMenu} onPointerUp={() => press.released()}>
      {ready && bubble && bubbleShown && !menuOpen && (
        <div
          className={bubble.alert ? "pet-bubble pet-bubble-alert" : "pet-bubble"}
          data-state={live}
          role="status"
        >
          {bubble.title && (
            <span className="pet-bubble-title">{bubble.title}</span>
          )}
          <span className="pet-bubble-text">{bubble.text}</span>
          <span className="pet-bubble-tail" aria-hidden="true" />
        </div>
      )}
      {ready && egg !== "coming" && (
      <div
        key={cueKey}
        className={hops > 0 ? "pet-cat pet-hop" : "pet-cat"}
        style={hops > 0 ? { animationIterationCount: hops } : undefined}
      >
        <div
          className="pet-lean"
          style={{ transform: lean ? `rotate(${lean}deg)` : walking?.walk.dir === -1 && !moment ? "scaleX(-1)" : undefined }}
        >
        <div key={moment?.key ?? "live"} className={motionClass}>
        {fxShown && <Effects key={fx?.key ?? "zzz"} id={fxShown} />}
        {egg ? (
          egg.sheet ? (
            <SpritePet
              label="egg"
              anim={{ row: egg.row, start: 0, frames: EGG_FRAMES, fps: EGG_FPS }}
              playKey={`egg-${egg.key}`}
              press={press}
              shown={shownFrame}
              sheet={egg.sheet}
              onClick={() => {}}
              onHold={() => {}}
              onLetGo={() => {}}
            />
          ) : (
            <div className="pet-egg" style={{ width: sheet.frameW * sheet.scale, height: sheet.frameH * sheet.scale }}>
              <span className="pet-egg-shell" />
            </div>
          )
        ) : (
        <SpritePet
          label={moment?.id ?? loop ?? shownState}
          anim={anim}
          playKey={moment ? `moment-${moment.key}` : `${shownState}-${loop ?? ""}`}
          press={press}
          shown={shownFrame}
          sheet={sheet}
          onHold={pickUp}
          onLetGo={putDown}
          onHover={onHover}
          onClick={() => {
            const now = Date.now();
            lastTouch.current = now;
            // Any busy state: a click also calms the alert and shows the summary.
            if (isBusy(live)) setAcknowledged(true);
            if (moment?.id === "exhausted") return; // it needs a moment; it can still be carried
            const keep = Math.max(INTERACTION.rapidClickWindowMs, INTERACTION.tiredClickWindowMs);
            clickTimes.current = [...clickTimes.current.filter((t) => now - t <= keep), now];
            const rapid = isRapidClicks(
              clickTimes.current,
              now,
              INTERACTION.rapidClickCount,
              INTERACTION.rapidClickWindowMs,
            );
            const reaction = clickMoment(live, rapid, INTERACTION.clickHopWhenIdle);
            if (reaction.wake) setWokenAt(now);
            let pick = reaction.moment;
            if (pick === "petted") {
              petTimes.current = [...petTimes.current, now];
              // Lots of pets in a short while: it makes a heart.
              if (isLove(petTimes.current, now) && playable("love", sheet)) {
                petTimes.current = [];
                pick = "love";
              }
            }
            // Clicked far too much: it is worn out, and gets its breath back.
            if (pick && isRapidClicks(clickTimes.current, now, INTERACTION.tiredClickCount, INTERACTION.tiredClickWindowMs)) {
              clickTimes.current = [];
              pick = "exhausted";
            }
            // Petting again mid-pet doesn't restart it; nagging turns it into tickles.
            if (pick && !(moment && moment.id === pick)) play(pick);
          }}
        />
        )}
        </div>
        </div>
      </div>
      )}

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
              if (item.kind === "size") {
                return (
                  <li key="size" className="pet-menu-size" role="none">
                    <SizeSlider percent={size} onChange={slide} />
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
                  {item.kind === "toggle" && <span className="pet-menu-check">{item.checked ? <CheckIcon /> : null}</span>}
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

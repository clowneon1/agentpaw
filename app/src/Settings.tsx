// Settings window: avatar, poses, timings, sounds, hooks and general settings. Opened from the tray or the pet's menu.
// The states and the hook mapping are fixed in code; this window changes how they look and how
// long things take.

import { useEffect, useLayoutEffect, useRef, useState, type ChangeEvent } from "react";
import { invoke } from "@tauri-apps/api/core";
import { getVersion } from "@tauri-apps/api/app";
import { listen } from "@tauri-apps/api/event";
import { openUrl } from "@tauri-apps/plugin-opener";
import "./Settings.css";
import { ANIMS, STARTER, STATES, type Anim, type PetState } from "./petStates";
import { BUILTIN_AVATARS, fitsSheet, GRID_COLS, GRID_ROWS, type Sheet } from "./sheet";
import {
  avatarPicked,
  DEFAULT_SETTINGS,
  LIMITS,
  TABS,
  clampPose,
  firstProblem,
  footerStatus,
  hatchRequest,
  outOfRange,
  poseShown,
  type LimitKey,
  type SettingsFull,
  type Tab,
} from "./settingsModel";
import { THEME_OPTIONS, themePref } from "./theme";
import { otherActions } from "./actionPreview";
import { preview } from "./soundPlayer";
import type { SoundGroup, SoundId, SoundSettings } from "./sounds";
import { useTheme } from "./useTheme";
import { CheckIcon, AlertIcon, Note, PlayIcon } from "./icons";
import { SpriteFrame, useSheet } from "./SpriteFrame";
import { tabDot, updateText, whatsNew, type Update } from "./update";
import { sizeText } from "./gallery";
import { GalleryView } from "./GalleryView";

interface AvatarInfo {
  id: string;
  displayName: string;
  frameWidth: number;
  frameHeight: number;
  gallery?: string | null; // its id in the gallery, if it was downloaded
}

const STATE_LABELS: Record<PetState, string> = {
  sleep: "Sleep",
  idle: "Idle",
  success: "Task finished",
  think: "Thinking",
  work: "Working",
  wait: "Action required",
  error: "Error",
};

// Where each number lives in the settings: timings (bridge) or ui (pet window).
const TIMING_FIELDS: { key: LimitKey; label: string }[] = [
  { key: "idleSleepSecs", label: "Sleep after this many seconds with no activity" },
  { key: "shortStateSecs", label: "Task finished or error goes back to idle after" },
  { key: "silentWorkSecs", label: "If Claude goes silent mid-task (no Stop), stop showing work after" },
  { key: "hideAfterSecs", label: "A sleeping pet fades away after (seconds, 0 = never)" },
];

const UI_FIELDS: { key: LimitKey; label: string }[] = [
  { key: "nudgeAfterSecs", label: "Nudge after this many seconds untouched" },
  { key: "nudgeCooldownSecs", label: "Wait this long between nudges" },
  { key: "rapidClickCount", label: "Clicks that count as rapid" },
  { key: "rapidClickWindowSecs", label: "Window for rapid clicks (seconds)" },
  { key: "slowRepeatAfterSecs", label: "Slow the action reminder after (seconds)" },
  { key: "slowRepeatSecs", label: "Action reminder interval once slowed (seconds)" },
  { key: "calmErrorCount", label: "Errors before the pet stays calm" },
  { key: "calmErrorWindowSecs", label: "Window for counting errors (seconds)" },
];

// Short names for the footer's "Fix: …" line.
const SHORT_LABELS: Record<LimitKey, string> = {
  idleSleepSecs: "Sleep after",
  shortStateSecs: "Back to idle after",
  silentWorkSecs: "Stop showing work after",
  hideAfterSecs: "Fades away after",
  nudgeAfterSecs: "Nudge after",
  nudgeCooldownSecs: "Wait between nudges",
  rapidClickCount: "Rapid clicks",
  rapidClickWindowSecs: "Window for rapid clicks",
  slowRepeatAfterSecs: "Slow the reminder after",
  slowRepeatSecs: "Slowed reminder interval",
  calmErrorCount: "Errors before calm",
  calmErrorWindowSecs: "Window for counting errors",
  maxPetWindows: "Most project pets",
};

function numberOf(draft: SettingsFull, key: LimitKey): number {
  if (key === "maxPetWindows") return draft.maxPetWindows;
  return key in draft.timings
    ? draft.timings[key as keyof SettingsFull["timings"]]
    : (draft.ui[key as keyof SettingsFull["ui"]] as number);
}

/** The width of an element, kept up to date as the window is resized. */
function useWidth<T extends HTMLElement>(): [React.RefObject<T | null>, number] {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    setWidth(el.clientWidth);
    const observer = new ResizeObserver(() => setWidth(el.clientWidth));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width];
}

export function SettingsWindow() {
  const [draft, setDraft] = useState<SettingsFull | null>(null);
  const [saved, setSaved] = useState<SettingsFull | null>(null);
  const [avatars, setAvatars] = useState<AvatarInfo[]>([]);
  const [tab, setTab] = useState<Tab>("pet");
  const [welcome, setWelcome] = useState(() => (window as unknown as { __WELCOME__?: boolean }).__WELCOME__ === true);
  const [gallery, setGallery] = useState(false); // the gallery is open on the Pet tab
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  // Put back to the defaults since the last save: the app forgets the choices made there.
  const [reset, setReset] = useState<(keyof SettingsFull)[]>([]);
  const [update, setUpdate] = useState<Update | null>(null); // for the dot on the About tab
  const [hooksOutdated, setHooksOutdated] = useState(false); // for the dot on the Hooks tab
  // The theme dropdown is previewed here at once; other windows change when it is saved.
  useTheme(draft ? themePref(draft.theme) : undefined);

  const refreshAvatars = () => {
    invoke<AvatarInfo[]>("list_avatars")
      .then(setAvatars)
      .catch(() => setAvatars([]));
  };

  const checkHooks = () => {
    invoke<PlanView>("hooks_preview", { scope: "user", folder: null, remove: false })
      .then((plan) => setHooksOutdated(plan.outdated))
      .catch(() => {}); // the Hooks tab shows what is wrong
  };

  useEffect(() => {
    document.body.classList.add("settings-view");
    invoke<SettingsFull>("get_settings")
      .then((s) => {
        const full = { ...s, theme: themePref(s.theme) };
        setDraft(full);
        setSaved(full);
      })
      .catch((e) => setLoadError(String(e)));
    refreshAvatars();
    // Without an answer there is no dot; About shows the error and a retry.
    invoke<Update>("update_check").then(setUpdate).catch(() => {});
    checkHooks();
    // The character window saved a character: show it in the list.
    const unlisten = listen("avatars-changed", refreshAvatars);
    return () => {
      document.body.classList.remove("settings-view");
      unlisten.then((stop) => stop());
    };
  }, []);

  // The window stays hidden until there is something to see, so it never flashes white.
  const drawn = loadError !== null || (draft !== null && saved !== null);
  useEffect(() => {
    if (drawn) invoke("settings_ready").catch(() => {});
  }, [drawn]);

  if (loadError) return <div className="settings ui settings-message">Could not load settings: {loadError}</div>;
  if (!draft || !saved) return <div className="settings ui settings-message">Loading…</div>;

  const dirty = reset.length > 0 || JSON.stringify(draft) !== JSON.stringify(saved);
  const wrong = outOfRange(draft);
  const problem = wrong.length
    ? `Fix: ${SHORT_LABELS[wrong[0]]} must be ${LIMITS[wrong[0]][0]} to ${LIMITS[wrong[0]][1]}.`
    : firstProblem(draft);

  const status = footerStatus(problem, message, dirty);

  const save = async () => {
    setMessage(null);
    try {
      const result = await invoke<SettingsFull>("save_settings", { settings: draft, reset });
      setSaved(result);
      setDraft(result);
      setReset([]);
      setMessage({ ok: true, text: "Saved. Changes apply now." });
    } catch (e) {
      setMessage({ ok: false, text: String(e) });
    }
  };

  return (
    <div className="settings ui">
      <nav className="settings-tabs" role="tablist" aria-label="Settings">
        {TABS.map(([id, label]) => {
          const dot = tabDot(id, update, hooksOutdated);
          return (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            className={tab === id ? "tab active" : "tab"}
            aria-label={dot ? `${label}, update available` : undefined}
            title={dot ?? undefined}
            onClick={() => {
              setTab(id);
              setGallery(false);
            }}
          >
            {label}
            {dot && <span className="update-dot" />}
          </button>
          );
        })}
      </nav>

      <section className="settings-body" role="tabpanel">
        {tab === "pet" && gallery && (
          <GalleryView
            installed={avatars}
            onUse={(id) => {
              setDraft({ ...draft, avatar: id });
              setGallery(false);
            }}
            onRemoved={(id) => {
              // The app has already put the saved setting back to the default.
              const without = (s: SettingsFull | null) => (s?.avatar === id ? { ...s, avatar: "bundled" } : s);
              setDraft(without);
              setSaved(without);
            }}
            onBack={() => setGallery(false)}
          />
        )}
        {tab === "pet" && (
          // Hidden, not gone, behind the gallery, so a half-filled hatch form keeps its values.
          <div hidden={gallery}>
            {welcome && <Welcome onHooks={() => setTab("hooks")} onClose={() => setWelcome(false)} />}
            <PetTab
              draft={draft}
              savedAvatar={saved.avatar}
              setDraft={setDraft}
              avatars={avatars}
              onError={(text) => setMessage({ ok: false, text })}
              onGallery={() => setGallery(true)}
            />
          </div>
        )}
        {tab === "poses" && <PosesTab draft={draft} setDraft={setDraft} />}
        {tab === "timings" && <TimingsTab
            draft={draft}
            setDraft={setDraft}
            wrong={wrong}
            onReset={() => {
              setDraft({ ...draft, timings: DEFAULT_SETTINGS.timings, ui: DEFAULT_SETTINGS.ui });
              setReset([...new Set([...reset, "timings" as const, "ui" as const])]);
            }}
          />}
        {tab === "sounds" && <SoundsTab draft={draft} setDraft={setDraft} />}
        {tab === "hooks" && <HooksTab onApplied={checkHooks} />}
        {tab === "general" && <GeneralTab draft={draft} setDraft={setDraft} wrong={wrong} />}
        {tab === "about" && <AboutTab avatar={draft.avatar} dirty={dirty} known={update} />}
      </section>

      <footer className="settings-footer">
        <div className="settings-status" role="status">
          {status.ok === null ? <span>{status.text}</span> : <Note ok={status.ok}>{status.text}</Note>}
        </div>
        <div className="settings-actions">
          <button
            onClick={() => {
              setDraft(DEFAULT_SETTINGS);
              setReset(Object.keys(DEFAULT_SETTINGS) as (keyof SettingsFull)[]);
            }}
            title="Back to the shipped defaults (not saved yet)"
          >
            Defaults
          </button>
          <button
            onClick={() => {
              setDraft(saved);
              setReset([]);
            }}
            disabled={!dirty}
          >
            Revert
          </button>
          <button className="primary" onClick={save} disabled={!dirty || problem !== null}>
            Save
          </button>
        </div>
      </footer>
    </div>
  );
}

/** The first steps, on the first start only. */
function Welcome({ onHooks, onClose }: { onHooks: () => void; onClose: () => void }) {
  return (
    <section className="card welcome" aria-labelledby="welcome-title">
      <h2 id="welcome-title">Welcome! Mochi is on your desktop now</h2>
      <ol>
        <li>
          <strong>Connect Claude Code</strong>, so Mochi can see what Claude is doing.{" "}
          <button onClick={onHooks}>Install the hooks…</button>
        </li>
        <li>
          <strong>Pick a character</strong> below, or get more avatars.
        </li>
        <li>
          <strong>
            Type <code>/hatch</code> in Claude Code
          </strong>{" "}
          to give the folder you are in its own pet. Mochi watches the rest.
        </li>
      </ol>
      <div className="welcome-foot">
        <span className="hint">agentpaw lives in the tray, next to the clock. Click it for this window, or right-click it for the menu.</span>
        <button onClick={onClose}>Got it</button>
      </div>
    </section>
  );
}

function PetTab({
  draft,
  savedAvatar,
  setDraft,
  avatars,
  onError,
  onGallery,
}: {
  draft: SettingsFull;
  savedAvatar: string;
  setDraft: (s: SettingsFull) => void;
  avatars: AvatarInfo[];
  onError: (text: string) => void;
  onGallery: () => void;
}) {
  const sheet = useSheet(draft.avatar);

  // New and edit both open the character window; it saves on its own.
  const openCharacter = (id: string | null) =>
    invoke("open_character", { id }).catch((e) => onError(String(e)));
  const editable = avatars.some((a) => a.id === draft.avatar);
  // An .agentpaw file comes in as a new character, chosen at once (Save to keep the choice).
  const importFile = async () => {
    try {
      const info = await invoke<AvatarInfo | null>("import_character");
      if (info) setDraft({ ...draft, avatar: info.id });
    } catch (e) {
      onError(String(e));
    }
  };

  const options: AvatarInfo[] = [
    { id: "bundled", displayName: "Mochi (default)", frameWidth: 0, frameHeight: 0 },
    ...BUILTIN_AVATARS.map(({ id, displayName }) => ({ id, displayName, frameWidth: 0, frameHeight: 0 })),
    ...avatars,
  ];
  const BUILTIN_COUNT = options.length - avatars.length;
  const nameOf = (id: string) => options.find((a) => a.id === id)?.displayName ?? id;

  return (
    <div className="tab-page">
      <section className="group">
        <h2>Avatar</h2>
        <div className="card avatar-card">
          <div className="thumb thumb-lg">
            <SpriteFrame sheet={sheet} pose={ANIMS.idle} size={104} label={nameOf(draft.avatar)} />
          </div>
          <div className="avatar-side">
            <label className="field">
              <span>Character</span>
              <select value={draft.avatar} onChange={(e) => setDraft({ ...draft, avatar: e.target.value })}>
                <optgroup label="Built in">
                  {options.slice(0, BUILTIN_COUNT).map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.displayName}
                    </option>
                  ))}
                </optgroup>
                {(
                  [
                    ["Downloaded", avatars.filter((a) => a.gallery)],
                    ["Imported", avatars.filter((a) => !a.gallery)],
                  ] as const
                ).map(
                  ([label, list]) =>
                    list.length > 0 && (
                      <optgroup key={label} label={label}>
                        {list.map((a) => (
                          <option key={a.id} value={a.id}>
                            {a.displayName}
                          </option>
                        ))}
                      </optgroup>
                    ),
                )}
              </select>
            </label>
            <div className="button-row">
              <button onClick={onGallery} title="See the avatars on GitHub and download the ones you like">
                Get more avatars…
              </button>
              <button
                onClick={() => openCharacter(null)}
                title="Copy a prompt, generate each page, and preview every action before saving"
              >
                New character…
              </button>
              <button onClick={importFile} title="Add a character someone shared as an .agentpaw file">
                Import…
              </button>
              <button
                onClick={() => openCharacter(draft.avatar)}
                disabled={!editable}
                title={editable ? "Change the name, description or sheets" : "Built-in characters can't be edited"}
              >
                Edit…
              </button>
            </div>
          </div>
        </div>
      </section>

      <HatchForm options={options} above={draft.avatar} saved={savedAvatar} />
      <PetNames options={options} above={draft.avatar} saved={savedAvatar} />
    </div>
  );
}

/** Settings for the whole app, not for one pet. */
function GeneralTab({
  draft,
  setDraft,
  wrong,
}: {
  draft: SettingsFull;
  setDraft: (s: SettingsFull) => void;
  wrong: LimitKey[];
}) {
  const capWrong = wrong.includes("maxPetWindows");
  return (
    <div className="tab-page">
      <section className="group">
        <h2>Appearance</h2>
        <div className="setting-row">
          <label htmlFor="theme">
            <span>Theme</span>
            <span className="hint">System default is Light or Midnight, following Windows.</span>
          </label>
          <select
            id="theme"
            className="theme-select"
            value={draft.theme}
            onChange={(e) => setDraft({ ...draft, theme: themePref(e.target.value) })}
          >
            {THEME_OPTIONS.map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </section>

      <section className="group">
        <h2>Speech bubble</h2>
        <div className="setting-row">
          <label htmlFor="command-descriptions">
            <span>Show what commands are for</span>
            <span className="hint">
              Shows Claude's short description of each command. It may mention file or project names, and anyone who can
              see your screen can read it.
            </span>
          </label>
          <input
            id="command-descriptions"
            type="checkbox"
            checked={draft.showCommandDescriptions}
            onChange={(e) => setDraft({ ...draft, showCommandDescriptions: e.target.checked })}
          />
        </div>
      </section>

      <StartWithWindows />

      <section className="group">
        <h2>Project pets</h2>
        <div className="setting-row">
          <label htmlFor="max-pets">
            <span>Most project pets open at once</span>
            <span className="hint">Counts every pet, also the one for every other project.</span>
          </label>
          <span className="number-field">
            <input
              id="max-pets"
              type="number"
              className={capWrong ? "invalid" : undefined}
              aria-invalid={capWrong}
              min={LIMITS.maxPetWindows[0]}
              max={LIMITS.maxPetWindows[1]}
              value={draft.maxPetWindows}
              onChange={(e: ChangeEvent<HTMLInputElement>) =>
                setDraft({ ...draft, maxPetWindows: Number(e.target.value) })
              }
            />
            <span className={capWrong ? "range error num" : "range hint num"}>
              {LIMITS.maxPetWindows[0]} to {LIMITS.maxPetWindows[1]}
            </span>
          </span>
        </div>
      </section>
    </div>
  );
}

/// Start with Windows. Applies at once; it is not part of Save.
function StartWithWindows() {
  const [on, setOn] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    invoke<boolean>("get_autostart").then(setOn).catch(() => setOn(false));
  }, []);
  const toggle = (enabled: boolean) => {
    setError(null);
    invoke<boolean>("set_autostart", { enabled })
      .then(setOn)
      .catch((e) => setError(String(e)));
  };
  return (
    <section className="group">
      <h2>Startup</h2>
      <div className="setting-row">
        <label htmlFor="autostart">
          <span>Start agentpaw when I sign in to Windows</span>
          <span className="hint">Applies at once.</span>
        </label>
        <input
          id="autostart"
          type="checkbox"
          role="switch"
          disabled={on === null}
          checked={on === true}
          onChange={(e) => toggle(e.target.checked)}
        />
      </div>
      {error && <Note ok={false}>{error}</Note>}
    </section>
  );
}

interface NamedPet {
  project: string; // the project the pet was hatched for
  name: string;
  avatar: string | null; // a hatched pet's own avatar; null follows the Avatar setting above
}

/// Every hatched pet with its name and avatar. Changes apply at once.
function PetNames({ options, above, saved }: { options: AvatarInfo[]; above: string; saved: string }) {
  const [pets, setPets] = useState<NamedPet[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const sleepy = useSheet("bundled");
  const load = () => {
    invoke<NamedPet[]>("list_pets")
      .then(setPets)
      .catch(() => setPets([]));
  };
  useEffect(() => {
    load();
    // A pet hatched or released elsewhere (terminal, pet menu) shows up here too.
    const unlisten = listen("pet-projects", load);
    return () => {
      unlisten.then((stop) => stop());
    };
  }, []);

  const rename = (project: string, name: string) => {
    setError(null);
    invoke<string>("rename_pet", { project, name })
      .then(load)
      .catch((e) => {
        setError(String(e));
        load();
      });
  };
  const setAvatar = (project: string, pick: string) => {
    setError(null);
    invoke("set_pet_avatar", { project, avatar: avatarPicked(pick, above, saved) || null })
      .then(load)
      .catch((e) => {
        setError(String(e));
        load();
      });
  };
  const release = (project: string) => {
    invoke("release_pet", { project }).then(load).catch(load);
  };

  return (
    <section className="group">
      <h2>Your pets</h2>
      {pets !== null && pets.length === 0 ? (
        <div className="card empty-pets">
          <SpriteFrame sheet={sleepy} pose={ANIMS.sleep} size={96} label="Mochi asleep" />
          <p>
            No pets yet. Hatch one above, or type <code>/hatch</code> in Claude Code.
          </p>
        </div>
      ) : (
        <ul className="card pet-list">
          {(pets ?? []).map((pet) => (
            <li key={pet.project} className="card-row">
              <PetThumb avatar={pet.avatar ?? saved} name={pet.name} />
              <input
                className="pet-name"
                aria-label={`Name of the pet for ${placeName(pet.project)}`}
                defaultValue={pet.name}
                key={pet.name}
                maxLength={24}
                onBlur={(e) => e.target.value.trim() !== pet.name && rename(pet.project, e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
              />
              <span className="hint pet-project" title={placeName(pet.project)}>
                {placeName(pet.project)}
              </span>
              <select
                aria-label={`Avatar of the pet for ${placeName(pet.project)}`}
                value={pet.avatar ?? ""}
                onChange={(e) => setAvatar(pet.project, e.target.value)}
              >
                <option value="">Same as above</option>
                {options.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.displayName}
                  </option>
                ))}
              </select>
              <button className="quiet" onClick={() => release(pet.project)}>
                Release
              </button>
            </li>
          ))}
        </ul>
      )}
      {error ? (
        <Note ok={false}>{error}</Note>
      ) : pets && pets.length > 0 ? (
        <p className="hint">Names and characters change at once.</p>
      ) : null}
    </section>
  );
}

function PetThumb({ avatar, name }: { avatar: string; name: string }) {
  const sheet = useSheet(avatar);
  return (
    <span className="thumb thumb-sm">
      <SpriteFrame sheet={sheet} pose={ANIMS.idle} size={32} label={name} />
    </span>
  );
}

/** A project's name in the window. The starter pet has every project without its own pet. */
const placeName = (project: string) => (project === STARTER ? "Every other project" : project);

/** Hatches a pet for a project: one Claude is working in now, or any folder. */
function HatchForm({ options, above, saved }: { options: AvatarInfo[]; above: string; saved: string }) {
  const [seen, setSeen] = useState<string[]>([]);
  const [starter, setStarter] = useState(true); // there is a pet for every other project
  const [project, setProject] = useState("");
  const [name, setName] = useState("");
  const [avatar, setAvatar] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    const load = () => {
      invoke<string[]>("projects_without_pet").then(setSeen).catch(() => setSeen([]));
      invoke<NamedPet[]>("list_pets")
        .then((pets) => setStarter(pets.some((p) => p.project === STARTER)))
        .catch(() => {});
    };
    load();
    const unlisten = listen("pet-projects", load);
    return () => {
      unlisten.then((stop) => stop());
    };
  }, []);

  const chooseFolder = async () => {
    const picked = await invoke<string | null>("pick_folder").catch(() => null);
    if (picked) {
      setProject(picked);
      setMessage(null);
    }
  };
  const hatch = async () => {
    setBusy(true);
    setMessage(null);
    try {
      const done = await invoke<string>("hatch_pet", hatchRequest(project, name, avatarPicked(avatar, above, saved)));
      setMessage({ ok: true, text: `Hatched a pet for ${placeName(done).replace("Every", "every")}. It follows Claude once the hooks are installed (Hooks tab).` });
      setProject("");
      setName("");
    } catch (e) {
      setMessage({ ok: false, text: String(e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="group">
      <div>
        <h2>Hatch a pet</h2>
        <p className="hint">
          One pet per project. It shows what Claude Code is doing in that folder. In Claude Code, <code>/hatch</code>{" "}
          does this for the folder you are in.
        </p>
      </div>
      <div className="card hatch-card">
        <div className="hatch-project">
          <button onClick={chooseFolder}>Choose project folder…</button>
          {!starter && (
            <button aria-pressed={project === STARTER} onClick={() => setProject(STARTER)}>
              Every other project
            </button>
          )}
          <span className="hint hatch-chosen" title={placeName(project)}>
            {placeName(project) || "No project chosen"}
          </span>
        </div>
        {seen.length > 0 && (
          <div className="hatch-seen">
            <span className="hint">Active now:</span>
            {seen.map((p) => (
              <button key={p} className="chip" aria-pressed={project === p} onClick={() => setProject(p)}>
                {p}
              </button>
            ))}
          </div>
        )}
        <div className="hatch-fields">
          <label className="field">
            <span>Name</span>
            <input value={name} maxLength={24} placeholder="Flora" onChange={(e) => setName(e.target.value)} />
          </label>
          <label className="field">
            <span>Character</span>
            <select value={avatar} onChange={(e) => setAvatar(e.target.value)}>
              <option value="">Same as above</option>
              {options.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.displayName}
                </option>
              ))}
            </select>
          </label>
          <button className="primary" onClick={hatch} disabled={!project || busy}>
            Hatch
          </button>
        </div>
        {message && (
          <p role="status">
            <Note ok={message.ok}>{message.text}</Note>
          </p>
        )}
      </div>
    </section>
  );
}

function PosesTab({ draft, setDraft }: { draft: SettingsFull; setDraft: (s: SettingsFull) => void }) {
  const [state, setState] = useState<PetState>("idle");
  const [otherId, setOtherId] = useState<string | null>(null); // an action that isn't a state
  const sheet = useSheet(draft.avatar);
  const others = sheet ? otherActions(sheet) : [];
  const other = others.find((o) => o.action.id === otherId) ?? null;
  const [gridBox, gridWidth] = useWidth<HTMLDivElement>();

  const pose = other?.anim ?? poseShown(draft.poses, state);
  const isCustom = draft.poses[state] !== undefined;
  const cols = sheet?.cols ?? GRID_COLS;
  const rows = sheet?.rows ?? GRID_ROWS;
  const outside = sheet !== null && !fitsSheet(pose, sheet);

  const setPose = (next: Anim) => {
    setDraft({ ...draft, poses: { ...draft.poses, [state]: clampPose(next) } });
  };
  const resetPose = () => {
    const rest = { ...draft.poses };
    delete rest[state];
    setDraft({ ...draft, poses: rest });
  };
  // Typed numbers stay inside this sheet; an empty field is left for the next key.
  const setPart = (part: keyof Anim, raw: string, max: number) => {
    if (raw === "") return;
    const value = Math.min(max, Number(raw));
    if (Number.isFinite(value)) setPose({ ...pose, [part]: value });
  };

  return (
    <div className="tab-page">
      <div className="poses-top">
        <ul className="card state-list" role="listbox" aria-label="Pose">
          <li className="label state-group" role="presentation">What Claude is doing</li>
          {STATES.map((s) => {
            const shown = poseShown(draft.poses, s);
            return (
              <li key={s} role="option" aria-selected={!other && s === state}>
                <button
                  className={!other && s === state ? "state-item active" : "state-item"}
                  onClick={() => {
                    setState(s);
                    setOtherId(null);
                  }}
                >
                  <span className="thumb thumb-xs">
                    <SpriteFrame sheet={sheet} pose={fitsSheet(shown, sheet ?? { cols, rows }) ? shown : ANIMS[s]} size={24} />
                  </span>
                  <span className="state-name">{STATE_LABELS[s]}</span>
                  {draft.poses[s] && <span className="tag">custom</span>}
                </button>
              </li>
            );
          })}
          {others.length > 0 && <li className="label state-group" role="presentation">Life, touch and feelings</li>}
          {others.map(({ action, anim }) => (
            <li key={action.id} role="option" aria-selected={other?.action.id === action.id}>
              <button
                className={other?.action.id === action.id ? "state-item active" : "state-item"}
                onClick={() => setOtherId(action.id)}
              >
                <span className="thumb thumb-xs">
                  <SpriteFrame sheet={sheet} pose={anim} size={24} />
                </span>
                <span className="state-name">{action.label}</span>
              </button>
            </li>
          ))}
        </ul>
        <div className="card pose-stage">
          {sheet && <PosePreview sheet={sheet} pose={outside ? ANIMS[state] : pose} />}
          <span className="label">{other ? other.action.label : STATE_LABELS[state]}</span>
        </div>
      </div>

      {other ? (
        <p className="hint">The pet plays this one by itself. It always uses its own place on the sheet, marked below.</p>
      ) : (
      <>
      <div className="pose-fields">
        <label className="field">
          <span>Row</span>
          <input type="number" min={0} max={rows - 1} value={pose.row} onChange={(e) => setPart("row", e.target.value, rows - 1)} />
        </label>
        <label className="field">
          <span>Start column</span>
          <input
            type="number"
            min={0}
            max={cols - 1}
            value={pose.start}
            onChange={(e) => {
              if (e.target.value === "") return;
              const start = Math.min(cols - 1, Number(e.target.value));
              if (Number.isFinite(start)) setPose({ ...pose, start, frames: Math.min(pose.frames, cols - start) });
            }}
          />
        </label>
        <label className="field">
          <span>Frames</span>
          <input
            type="number"
            min={1}
            max={cols - pose.start}
            value={pose.frames}
            onChange={(e) => setPart("frames", e.target.value, cols - pose.start)}
          />
        </label>
        <label className="field">
          <span>Speed (frames per second)</span>
          <input
            type="number"
            min={0.5}
            max={12}
            step={0.5}
            value={pose.fps}
            onChange={(e) => setPart("fps", e.target.value, 12)}
          />
        </label>
      </div>

      <div className="pose-hint-row">
        <p className="hint">
          {outside
            ? "This pose is outside this character's sheet, so the pet uses the built-in pose."
            : "Click a cell on the sheet to choose the row and the first column."}
        </p>
        <button className="quiet" onClick={resetPose} disabled={!isCustom}>
          Use built-in pose
        </button>
      </div>
      </>
      )}

      <div className="card sheet-card" ref={gridBox}>
        {sheet && gridWidth > 0 && (
          <SheetGrid
            sheet={sheet}
            width={gridWidth - 18}
            selected={pose}
            onPick={
              other
                ? undefined
                : (row, col) => setPose({ ...pose, row, start: col, frames: Math.min(pose.frames, cols - col) })
            }
          />
        )}
        <div className="sheet-legend hint">
          <span className="legend-item">
            <span className="swatch swatch-selected" />
            Selected (row {pose.row}, <span className="num">{pose.start}–{pose.start + pose.frames - 1}</span>)
          </span>
          <span className="legend-item">
            <span className="swatch swatch-focus" />
            Focused cell
          </span>
          <span className="legend-item">
            <span className="swatch swatch-hover" />
            Hover
          </span>
        </div>
      </div>
    </div>
  );
}

function TimingsTab({
  draft,
  setDraft,
  wrong,
  onReset,
}: {
  draft: SettingsFull;
  setDraft: (s: SettingsFull) => void;
  wrong: LimitKey[];
  onReset: () => void;
}) {
  const setNumber = (key: LimitKey, raw: string) => {
    const value = Number(raw);
    if (key in draft.timings) {
      setDraft({ ...draft, timings: { ...draft.timings, [key]: value } });
    } else {
      setDraft({ ...draft, ui: { ...draft.ui, [key]: value } });
    }
  };
  const setFlag = (key: "clickHopWhenIdle" | "slowRepeatEnabled" | "wanderEnabled", on: boolean) => {
    setDraft({ ...draft, ui: { ...draft.ui, [key]: on } });
  };

  const field = (key: LimitKey, label: string) => {
    const [min, max] = LIMITS[key];
    const bad = wrong.includes(key);
    return (
      <div key={key} className="card-row setting-row">
        <label htmlFor={`t-${key}`}>{label}</label>
        <span className="number-field">
          <input
            id={`t-${key}`}
            type="number"
            className={bad ? "invalid" : undefined}
            aria-invalid={bad}
            min={min}
            max={max}
            value={numberOf(draft, key)}
            onChange={(e: ChangeEvent<HTMLInputElement>) => setNumber(key, e.target.value)}
          />
          <span className={bad ? "range error num" : "range hint num"}>
            {min} to {max}
          </span>
        </span>
      </div>
    );
  };

  const flag = (key: "clickHopWhenIdle" | "slowRepeatEnabled" | "wanderEnabled", label: string) => (
    <div className="card-row setting-row">
      <label htmlFor={`f-${key}`}>{label}</label>
      <input
        id={`f-${key}`}
        type="checkbox"
        role="switch"
        checked={draft.ui[key]}
        onChange={(e) => setFlag(key, e.target.checked)}
      />
    </div>
  );

  return (
    <div className="tab-page">
      <section className="group">
        <h2>Pet timing</h2>
        <div className="card">{TIMING_FIELDS.map((f) => field(f.key, f.label))}</div>
      </section>
      <section className="group">
        <h2>Interaction and reminders</h2>
        <div className="card">{UI_FIELDS.map((f) => field(f.key, f.label))}</div>
      </section>
      <div className="card">
        {flag("clickHopWhenIdle", "An idle pet reacts when clicked (petted, or tickled when clicked again and again)")}
        {flag("wanderEnabled", "An idle pet now and then walks a little way along the screen")}
        {flag("slowRepeatEnabled", "Slow the action reminder after a long wait")}
      </div>
      <div>
        <button
          className="quiet"
          onClick={onReset}
        >
          Reset timings to defaults
        </button>
      </div>
    </div>
  );
}

const SOUND_ROWS: { group: SoundGroup; label: string; hint: string; plays: [string, SoundId][] }[] = [
  { group: "alerts", label: "Claude needs you, or hits an error", hint: "Once each time. Reminders are silent.", plays: [["Needs you", "needs-you"], ["Error", "error"]] },
  { group: "finished", label: "A task finished", hint: "Once, when Claude is done.", plays: [["Finished", "finished"]] },
  { group: "touch", label: "Touch and hatching", hint: "When you pet, pick up or put down a pet.", plays: [["Pet", "petted"], ["Pick up", "picked-up"], ["Put down", "landing"], ["Hatch", "hatched"]] },
];

/** Sound on or off, the volume, and which kinds. Play works before anything is turned on or saved. */
function SoundsTab({ draft, setDraft }: { draft: SettingsFull; setDraft: (s: SettingsFull) => void }) {
  const { sound } = draft;
  const set = (change: Partial<SoundSettings>) => setDraft({ ...draft, sound: { ...sound, ...change } });
  return (
    <div className="tab-page">
      <section className="group">
        <h2>Sounds</h2>
        <div className="card">
          <div className="card-row setting-row">
            <label htmlFor="sound-on">
              <span>Play sounds</span>
              <span className="hint">Short, soft tones. Off until you turn it on.</span>
            </label>
            <input
              id="sound-on"
              type="checkbox"
              role="switch"
              checked={sound.enabled}
              onChange={(e) => set({ enabled: e.target.checked })}
            />
          </div>
          <div className="card-row setting-row">
            <label htmlFor="sound-volume">Volume</label>
            <span className="volume-field">
              <input
                id="sound-volume"
                type="range"
                min={0}
                max={100}
                step={5}
                value={sound.volume}
                onChange={(e) => set({ volume: Number(e.target.value) })}
              />
              <span className="num">{sound.volume}%</span>
            </span>
          </div>
        </div>
      </section>
      <section className="group">
        <h2>Which sounds</h2>
        <div className="card">
          {SOUND_ROWS.map(({ group, label, hint, plays }) => (
            <div key={group} className="card-row sound-row">
              <div className="setting-row">
                <label htmlFor={`sound-${group}`}>
                  <span>{label}</span>
                  <span className="hint">{hint}</span>
                </label>
                <input
                  id={`sound-${group}`}
                  type="checkbox"
                  role="switch"
                  disabled={!sound.enabled}
                  checked={sound[group]}
                  onChange={(e) => set({ [group]: e.target.checked })}
                />
              </div>
              <div className="button-row">
                {plays.map(([name, id]) => (
                  <button key={id} aria-label={`Play ${name}`} onClick={() => preview(id, sound.volume)}>
                    <PlayIcon />
                    {name}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

interface PlanView {
  path: string;
  events: string[];
  commands: string[]; // Claude Code commands to add or remove, such as "hatch"
  taken: string[]; // commands left alone because the user has their own
  changed: boolean;
  backup: string | null;
  outdated: boolean; // installed by a version that knew fewer hooks
}

/** What a plan adds or removes, in words: "8 hooks and /hatch, /release". */
function planText(plan: PlanView): string {
  const hooks = plan.events.length ? `${plan.events.length} ${plan.events.length === 1 ? "hook" : "hooks"}` : "";
  const commands = plan.commands.map((c) => `/${c}`).join(", ");
  return [hooks, commands].filter(Boolean).join(" and ");
}

/** Installs or removes the pet's Claude Code hooks. Shows what will change before anything is written. */
function HooksTab({ onApplied }: { onApplied: () => void }) {
  const [scope, setScope] = useState<"user" | "project">("user");
  const [folder, setFolder] = useState<string | null>(null);
  const [remove, setRemove] = useState(false);
  const [plan, setPlan] = useState<PlanView | null>(null);
  const [planError, setPlanError] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    setConsent(false);
    if (scope === "project" && !folder) {
      setPlan(null);
      setPlanError(null);
      return;
    }
    let live = true;
    invoke<PlanView>("hooks_preview", { scope, folder, remove })
      .then((p) => {
        if (live) {
          setPlan(p);
          setPlanError(null);
        }
      })
      .catch((e) => {
        if (live) {
          setPlan(null);
          setPlanError(String(e));
        }
      });
    return () => {
      live = false;
    };
  }, [scope, folder, remove]);

  const chooseFolder = async () => {
    const picked = await invoke<string | null>("pick_folder").catch(() => null);
    if (picked) {
      setFolder(picked);
      setScope("project");
    }
  };

  const apply = async () => {
    setBusy(true);
    setResult(null);
    try {
      const done = await invoke<PlanView>("hooks_apply", { scope, folder, remove });
      onApplied();
      const verb = remove ? "Removed" : "Installed";
      setResult({
        ok: true,
        text: done.changed
          ? `${verb} ${planText(done)}. Settings file: ${done.path}.${done.backup ? ` Backup saved to ${done.backup}` : ""}`
          : "Nothing to change.",
      });
      setPlan(await invoke<PlanView>("hooks_preview", { scope, folder, remove }));
    } catch (e) {
      setResult({ ok: false, text: String(e) });
    } finally {
      setBusy(false);
      setConsent(false);
    }
  };

  return (
    <div className="tab-page">
      <div className="group">
        <h2>Claude Code hooks</h2>
        <p className="lead">
          The pet listens to eight Claude Code hooks. They run agentpaw itself; nothing else is needed. Other hooks in
          the file are kept. A backup of the file is made before any change.
        </p>
        <p className="lead">
          Two commands come with them. In Claude Code, <code>/hatch</code> gives the folder you are in a pet and{" "}
          <code>/release</code> closes it. <code>/hatch slime Rusty</code> picks the character and the name.
        </p>
      </div>

      <div className="card hooks-scope">
        <label className="flag">
          <input type="radio" name="hook-scope" checked={scope === "user"} onChange={() => setScope("user")} />
          My Claude Code settings (all projects)
        </label>
        <div className="flag-row">
          <label className="flag">
            <input type="radio" name="hook-scope" checked={scope === "project"} onChange={() => setScope("project")} />
            One project folder
          </label>
          <button onClick={chooseFolder}>Choose folder…</button>
          <span className="hint hatch-chosen" title={folder ?? undefined}>
            {folder ?? "No folder chosen"}
          </span>
        </div>
        <hr />
        <label className="flag">
          <input type="checkbox" checked={remove} onChange={(e) => setRemove(e.target.checked)} />
          Remove the pet's hooks instead
        </label>
      </div>

      <div role="status">
        {planError && (
          <div className="status status-error">
            <AlertIcon />
            <span>{planError}</span>
          </div>
        )}
        {!planError && !plan && <p className="hint">Choose a folder to preview.</p>}
        {plan && !plan.changed && (
          <div className="status">
            <span className="ok">
              <CheckIcon />
            </span>
            <span>
              {remove ? "No pet hooks to remove" : "Already installed"} in {plan.path}
            </span>
          </div>
        )}
        {plan && plan.changed && (
          <div className="card hook-plan">
            <span className="label">
              {remove ? "Will remove" : "Will add"} {planText(plan)}: {plan.path}
            </span>
            <span className="hook-events">
              {[...plan.events, ...plan.commands.map((c) => `/${c}`)].map((e) => (
                <span key={e} className="event-chip">
                  {e}
                </span>
              ))}
            </span>
          </div>
        )}
        {plan && plan.taken.length > 0 && (
          <p className="hint">You already have your own {plan.taken.map((c) => `/${c}`).join(" and ")}, so it stays as it is.</p>
        )}
      </div>

      {plan?.changed && (
        <div className="group">
          <label className="flag">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            I understand this edits the file above and the commands folder next to it. A backup of the file is kept.
          </label>
          <div>
            <button className="primary" onClick={apply} disabled={!consent || busy}>
              {remove ? "Remove hooks" : "Install hooks"}
            </button>
          </div>
        </div>
      )}

      {result && (
        <div className={result.ok ? "status status-ok" : "status status-error"} role="status">
          {result.ok ? <CheckIcon /> : <AlertIcon />}
          <span>{result.text}</span>
        </div>
      )}
    </div>
  );
}

const AUTHOR = { name: "clowneon1", url: "https://github.com/clowneon1" };

/** Asks GitHub for the newest version when About opens, and offers it when there is one. */
function Updates({ dirty, known }: { dirty: boolean; known: Update | null }) {
  const [update, setUpdate] = useState<Update | null>(known); // what Settings found, until the new answer
  const [error, setError] = useState<string | null>(null);
  const [percent, setPercent] = useState<number | null>(null); // of the download
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    invoke<Update>("update_check")
      .then((u) => live && setUpdate(u))
      .catch((e) => live && setError(String(e)));
    const unlisten = listen<number>("update-progress", (e) => setPercent(e.payload));
    return () => {
      live = false;
      unlisten.then((stop) => stop());
    };
  }, [attempt]);

  const install = async () => {
    setError(null);
    setPercent(0);
    try {
      await invoke("update_install"); // the app closes if it works
    } catch (e) {
      setError(String(e));
      setPercent(null);
    }
  };

  const text = updateText(update, percent);
  const points = update ? whatsNew(update.body) : [];
  return (
    <section className={update?.newer ? "card update new" : "card update"} aria-label="Updates">
      <div className="update-text" role="status">
        {error ? <Note ok={false}>{error}</Note> : update && !update.newer ? <Note ok>{text}</Note> : <strong>{text}</strong>}
        {update?.newer && update.bytes !== null && percent === null && (
          <span className="hint">
            {dirty
              ? "Save or revert your changes first."
              : `${sizeText(update.bytes)}. agentpaw closes for a moment and opens again. Your pets and settings stay.`}
          </span>
        )}
        {update?.newer && update.bytes === null && (
          <span className="hint">This copy can't update itself. Get the installer from the release page.</span>
        )}
        {percent !== null && <progress max={100} value={percent} aria-label="Download" />}
      </div>
      <div className="update-actions">
        {error && !update && (
          <button
            onClick={() => {
              setError(null);
              setAttempt(attempt + 1);
            }}
          >
            Retry
          </button>
        )}
        {update && <button onClick={() => openUrl(update.notes).catch(() => {})}>Release notes</button>}
        {update?.newer && update.bytes !== null && (
          <button className="primary" disabled={dirty || percent !== null} onClick={install}>
            Update now
          </button>
        )}
      </div>
      {update && points.length > 0 && (
        // Open when there is something to update to; one line otherwise.
        <details className="whats-new" open={update.newer}>
          <summary>What's new in {update.version}</summary>
          <ul>
            {points.map((p, i) => (
              <li key={i}>
                {p.title && <strong>{p.title}</strong>} {p.text}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

function AboutTab({ avatar, dirty, known }: { avatar: string; dirty: boolean; known: Update | null }) {
  const [version, setVersion] = useState("");
  const sheet = useSheet(avatar);
  useEffect(() => {
    getVersion().then(setVersion).catch(() => {});
  }, []);
  return (
    <div className="tab-page about-tab">
      <div className="about-head">
        <span className="card thumb thumb-md">
          <SpriteFrame sheet={sheet} pose={ANIMS.idle} size={80} />
        </span>
        <h1 className="title-lg">
          agentpaw{version ? <span className="num"> {version}</span> : null}
        </h1>
      </div>
      <Updates dirty={dirty} known={known} />
      <p className="lead-body">
        The pet shows what Claude Code is doing in each project. Its seven states and the mapping from Claude Code
        hooks to those states are fixed in the app. You can change the avatar, the rows and speeds used for each state,
        and the timings.
      </p>
      <div className="about-notes">
        <p className="hint">Hooks are installed from the Hooks tab, for your account or for one project folder.</p>
        <p className="hint">Settings file: %APPDATA%\agentpaw\settings.json</p>
      </div>
      <p className="about-credit">
        Made with love by{" "}
        <a
          href={AUTHOR.url}
          title={AUTHOR.url}
          onClick={(e) => {
            e.preventDefault(); // in the browser, not in this window
            openUrl(AUTHOR.url).catch(() => {});
          }}
        >
          {AUTHOR.name}
        </a>
      </p>
    </div>
  );
}

/** The whole sheet with a grid, `width` pixels wide. Click a cell to pick it when onPick is given. */
function SheetGrid({
  sheet,
  width,
  selected,
  onPick,
}: {
  sheet: Sheet;
  width: number;
  selected?: Anim;
  onPick?: (row: number, col: number) => void;
}) {
  const w = Math.floor((width / sheet.cols) * 100) / 100;
  const h = (w * sheet.frameH) / sheet.frameW;
  return (
    <div
      className="sheet-grid"
      style={{
        width: sheet.cols * w,
        height: sheet.rows * h,
        backgroundImage: `url(${sheet.src})`,
        backgroundSize: `${sheet.cols * w}px ${sheet.rows * h}px`,
      }}
    >
      {Array.from({ length: sheet.rows * sheet.cols }, (_, i) => {
        const row = Math.floor(i / sheet.cols);
        const col = i % sheet.cols;
        const inPose =
          selected !== undefined &&
          row === selected.row &&
          col >= selected.start &&
          col < selected.start + selected.frames;
        return (
          <button
            key={i}
            type="button"
            className={inPose ? "cell in-pose" : "cell"}
            style={{ left: col * w, top: row * h, width: w, height: h }}
            aria-label={`row ${row}, column ${col}`}
            disabled={!onPick}
            onClick={() => onPick?.(row, col)}
          />
        );
      })}
    </div>
  );
}

/** Plays a pose so the user can see it move at its speed. */
function PosePreview({ sheet, pose }: { sheet: Sheet; pose: Anim }) {
  const [frame, setFrame] = useState(0);
  useEffect(() => {
    setFrame(0);
    if (pose.frames < 2) return;
    const id = window.setInterval(() => setFrame((f) => (f + 1) % pose.frames), 1000 / pose.fps);
    return () => window.clearInterval(id);
  }, [pose.frames, pose.fps, pose.row, pose.start]);

  return (
    <SpriteFrame sheet={sheet} pose={pose} frame={frame % pose.frames} size={120} label="Preview of this pose" />
  );
}

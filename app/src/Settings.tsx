// Settings window: avatar, poses, timings. Opened from the tray or the pet's menu.
// The states and the hook mapping are fixed in code; this window changes how they look and how
// long things take.

import { useEffect, useState, type ChangeEvent } from "react";
import { invoke } from "@tauri-apps/api/core";
import { getVersion } from "@tauri-apps/api/app";
import { listen } from "@tauri-apps/api/event";
import "./Settings.css";
import { STATES, type Anim, type PetState } from "./petStates";
import { BUILTIN_AVATARS, fitsSheet, GRID_COLS, GRID_ROWS, type Sheet } from "./sheet";
import { loadSheet } from "./sheetLoader";
import {
  DEFAULT_SETTINGS,
  LIMITS,
  clampPose,
  firstProblem,
  hatchRequest,
  poseShown,
  type LimitKey,
  type SettingsFull,
} from "./settingsModel";

interface AvatarInfo {
  id: string;
  displayName: string;
  frameWidth: number;
  frameHeight: number;
}

type Tab = "pet" | "poses" | "timings" | "hooks" | "about";

const TABS: [Tab, string][] = [
  ["pet", "Pet"],
  ["poses", "Poses"],
  ["timings", "Timings"],
  ["hooks", "Hooks"],
  ["about", "About"],
];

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

function numberOf(draft: SettingsFull, key: LimitKey): number {
  return key in draft.timings
    ? draft.timings[key as keyof SettingsFull["timings"]]
    : draft.ui[key as keyof SettingsFull["ui"]] as number;
}

export function SettingsWindow() {
  const [draft, setDraft] = useState<SettingsFull | null>(null);
  const [saved, setSaved] = useState<SettingsFull | null>(null);
  const [avatars, setAvatars] = useState<AvatarInfo[]>([]);
  const [tab, setTab] = useState<Tab>("pet");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const refreshAvatars = () => {
    invoke<AvatarInfo[]>("list_avatars")
      .then(setAvatars)
      .catch(() => setAvatars([]));
  };

  useEffect(() => {
    document.body.classList.add("settings-view");
    invoke<SettingsFull>("get_settings")
      .then((s) => {
        setDraft(s);
        setSaved(s);
      })
      .catch((e) => setLoadError(String(e)));
    refreshAvatars();
    // The character window saved a character: show it in the list.
    const unlisten = listen("avatars-changed", refreshAvatars);
    return () => {
      document.body.classList.remove("settings-view");
      unlisten.then((stop) => stop());
    };
  }, []);

  if (loadError) return <div className="settings">Could not load settings: {loadError}</div>;
  if (!draft || !saved) return <div className="settings">Loading…</div>;

  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  const problem = firstProblem(draft);

  const save = async () => {
    setMessage(null);
    try {
      const result = await invoke<SettingsFull>("save_settings", { settings: draft });
      setSaved(result);
      setDraft(result);
      setMessage({ ok: true, text: "Saved. Changes apply now." });
    } catch (e) {
      setMessage({ ok: false, text: String(e) });
    }
  };

  return (
    <div className="settings">
      <nav className="settings-tabs" role="tablist">
        {TABS.map(([id, label]) => (
          <button
            key={id}
            role="tab"
            aria-selected={tab === id}
            className={tab === id ? "tab active" : "tab"}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </nav>

      <section className="settings-body">
        {tab === "pet" && (
          <PetTab
            draft={draft}
            setDraft={setDraft}
            avatars={avatars}
            onError={(text) => setMessage({ ok: false, text })}
          />
        )}
        {tab === "poses" && <PosesTab draft={draft} setDraft={setDraft} />}
        {tab === "timings" && <TimingsTab draft={draft} setDraft={setDraft} />}
        {tab === "hooks" && <HooksTab onMessage={setMessage} />}
        {tab === "about" && <AboutTab />}
      </section>

      <footer className="settings-footer">
        <div className="settings-status" role="status">
          {problem ? <span className="error">{problem}</span> : null}
          {!problem && message ? (
            <span className={message.ok ? "ok" : "error"}>{message.text}</span>
          ) : null}
          {!problem && !message && dirty ? <span>Unsaved changes.</span> : null}
        </div>
        <div className="settings-actions">
          <button onClick={() => setDraft(DEFAULT_SETTINGS)} title="Back to the shipped defaults (not saved yet)">
            Defaults
          </button>
          <button onClick={() => setDraft(saved)} disabled={!dirty}>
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

function PetTab({
  draft,
  setDraft,
  avatars,
  onError,
}: {
  draft: SettingsFull;
  setDraft: (s: SettingsFull) => void;
  avatars: AvatarInfo[];
  onError: (text: string) => void;
}) {
  const [sheet, setSheet] = useState<Sheet | null>(null);
  useEffect(() => {
    let live = true;
    loadSheet(draft.avatar).then((s) => live && setSheet(s));
    return () => {
      live = false;
    };
  }, [draft.avatar]);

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
    { id: "bundled", displayName: "Maple (default)", frameWidth: 0, frameHeight: 0 },
    ...BUILTIN_AVATARS.map(({ id, displayName }) => ({ id, displayName, frameWidth: 0, frameHeight: 0 })),
    ...avatars,
  ];
  const BUILTIN_COUNT = options.length - avatars.length;

  return (
    <div className="pet-tab">
      <h2>Avatar</h2>
      <p className="hint">
        New character walks you through it: copy a prompt, generate each page, and preview every action before saving.
        Built-in characters can't be edited.
      </p>
      <div className="avatar-picker">
        <label className="field">
          Character
          <select value={draft.avatar} onChange={(e) => setDraft({ ...draft, avatar: e.target.value })}>
            <optgroup label="Built in">
              {options.slice(0, BUILTIN_COUNT).map((a) => (
                <option key={a.id} value={a.id}>
                  {a.displayName}
                </option>
              ))}
            </optgroup>
            {avatars.length > 0 && (
              <optgroup label="Imported">
                {avatars.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.displayName}
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        </label>
        <button onClick={() => openCharacter(null)}>New character…</button>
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
      {sheet && <SheetGrid sheet={sheet} displayScale={0.22} />}
      <h2>Project pets</h2>
      <label className="field">
        <span>Most project pets open at once</span>
        <input
          type="number"
          min={LIMITS.maxPetWindows[0]}
          max={LIMITS.maxPetWindows[1]}
          value={draft.maxPetWindows}
          onChange={(e: ChangeEvent<HTMLInputElement>) =>
            setDraft({ ...draft, maxPetWindows: Number(e.target.value) })
          }
        />
        <small>
          {LIMITS.maxPetWindows[0]} to {LIMITS.maxPetWindows[1]}. A project shows a pet only after you hatch one for it.
        </small>
      </label>
      <PetNames options={options} />
      <StartWithWindows />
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
    <>
      <h2>Startup</h2>
      <label className="flag">
        <input type="checkbox" disabled={on === null} checked={on === true} onChange={(e) => toggle(e.target.checked)} />
        Start agentpaw when I sign in to Windows
      </label>
      <p className="hint">Applies at once.{error ? ` ${error}` : ""}</p>
    </>
  );
}

interface NamedPet {
  project: string; // the project the pet was hatched for
  name: string;
  avatar: string | null; // a hatched pet's own avatar; null follows the Avatar setting above
}

/// Every hatched pet with its name and avatar. Changes apply at once.
function PetNames({ options }: { options: AvatarInfo[] }) {
  const [pets, setPets] = useState<NamedPet[]>([]);
  const [error, setError] = useState<string | null>(null);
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
  const setAvatar = (project: string, avatar: string) => {
    setError(null);
    invoke("set_pet_avatar", { project, avatar: avatar === "" ? null : avatar })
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
    <>
      <HatchForm options={options} />
      <h2>Your pets</h2>
      <ul className="pet-names">
        {pets.map((pet) => (
          <li key={pet.project}>
            <input
              aria-label={`Name of the pet for ${pet.project}`}
              defaultValue={pet.name}
              key={pet.name}
              maxLength={24}
              onBlur={(e) => e.target.value.trim() !== pet.name && rename(pet.project, e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
            />
            <span className="hint">{pet.project}</span>
            <select
              aria-label={`Avatar of the pet for ${pet.project}`}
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
            <button onClick={() => release(pet.project)}>Release</button>
          </li>
        ))}
      </ul>
      <p className="hint">
        {error ?? (pets.length === 0 ? "No pets yet. Hatch one above." : "Names and characters change at once.")}
      </p>
    </>
  );
}

/** Hatches a pet for a project: one Claude is working in now, or any folder. */
function HatchForm({ options }: { options: AvatarInfo[] }) {
  const [seen, setSeen] = useState<string[]>([]);
  const [project, setProject] = useState("");
  const [name, setName] = useState("");
  const [avatar, setAvatar] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    const load = () => {
      invoke<string[]>("projects_without_pet").then(setSeen).catch(() => setSeen([]));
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
      const done = await invoke<string>("hatch_pet", hatchRequest(project, name, avatar));
      setMessage({ ok: true, text: `Hatched a pet for ${done}. It follows Claude once the hooks are installed (Hooks tab).` });
      setProject("");
      setName("");
    } catch (e) {
      setMessage({ ok: false, text: String(e) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <h2>Hatch a pet</h2>
      <p className="hint">One pet per project. It shows what Claude Code is doing in that folder.</p>
      <div className="hatch-project">
        <button onClick={chooseFolder}>Choose project folder…</button>
        <span className="hatch-chosen" title={project}>{project || "No project chosen"}</span>
      </div>
      {seen.length > 0 && (
        <div className="hatch-seen">
          <span className="hint">Active now:</span>
          {seen.map((p) => (
            <button key={p} aria-pressed={project === p} onClick={() => setProject(p)}>
              {p}
            </button>
          ))}
        </div>
      )}
      <div className="hatch-fields">
        <label>
          Name
          <input value={name} maxLength={24} placeholder="Flora" onChange={(e) => setName(e.target.value)} />
        </label>
        <label>
          Character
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
        <p className={message.ok ? "ok" : "error"} role="status">
          {message.text}
        </p>
      )}
    </>
  );
}

function PosesTab({ draft, setDraft }: { draft: SettingsFull; setDraft: (s: SettingsFull) => void }) {
  const [state, setState] = useState<PetState>("idle");
  const [sheet, setSheet] = useState<Sheet | null>(null);
  useEffect(() => {
    let live = true;
    loadSheet(draft.avatar).then((s) => live && setSheet(s));
    return () => {
      live = false;
    };
  }, [draft.avatar]);

  const pose = poseShown(draft.poses, state);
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

  return (
    <div className="poses-tab">
      <label className="field state-picker">
        State
        <select value={state} onChange={(e) => setState(e.target.value as PetState)}>
          {STATES.map((s) => (
            <option key={s} value={s}>
              {STATE_LABELS[s]}
              {draft.poses[s] ? " · custom" : ""}
            </option>
          ))}
        </select>
      </label>

      <div className="pose-editor">
        <h2>{STATE_LABELS[state]}</h2>
        <p className="hint">Click a cell on the sheet to choose the row and the first column.</p>
        <div className="pose-fields">
          <label>
            Row
            <select value={pose.row} onChange={(e) => setPose({ ...pose, row: Number(e.target.value) })}>
              {Array.from({ length: Math.max(rows, pose.row + 1) }, (_, r) => (
                <option key={r} value={r}>
                  {r}
                </option>
              ))}
            </select>
          </label>
          <label>
            Start column
            <select value={pose.start} onChange={(e) => setPose({ ...pose, start: Number(e.target.value) })}>
              {Array.from({ length: Math.max(cols, pose.start + 1) }, (_, c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </label>
          <label>
            Frames
            <select value={pose.frames} onChange={(e) => setPose({ ...pose, frames: Number(e.target.value) })}>
              {Array.from({ length: Math.max(cols - pose.start, pose.frames) }, (_, i) => (
                <option key={i + 1} value={i + 1}>
                  {i + 1}
                </option>
              ))}
            </select>
          </label>
          <label>
            Speed (frames per second)
            <input
              type="number"
              min={0.5}
              max={12}
              step={0.5}
              value={pose.fps}
              onChange={(e) => setPose({ ...pose, fps: Number(e.target.value) })}
            />
          </label>
        </div>
        {outside && (
          <p className="hint">This pose is outside this character's sheet, so the pet uses the built-in pose.</p>
        )}
        <div className="pose-buttons">
          <button onClick={resetPose} disabled={!isCustom}>
            Use built-in pose
          </button>
        </div>
        {sheet && <PosePreview sheet={sheet} pose={pose} />}
        {sheet && (
          <SheetGrid
            sheet={sheet}
            displayScale={0.22}
            selected={pose}
            onPick={(row, col) => setPose({ ...pose, row, start: col, frames: Math.min(pose.frames, cols - col) })}
          />
        )}
      </div>
    </div>
  );
}

function TimingsTab({ draft, setDraft }: { draft: SettingsFull; setDraft: (s: SettingsFull) => void }) {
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
    return (
      <label key={key} className="field">
        <span>{label}</span>
        <input
          type="number"
          min={min}
          max={max}
          value={numberOf(draft, key)}
          onChange={(e: ChangeEvent<HTMLInputElement>) => setNumber(key, e.target.value)}
        />
        <small>
          {min} to {max}
        </small>
      </label>
    );
  };

  return (
    <div className="timings-tab">
      <h2>Pet timing</h2>
      {TIMING_FIELDS.map((f) => field(f.key, f.label))}
      <h2>Interaction and reminders</h2>
      {UI_FIELDS.map((f) => field(f.key, f.label))}
      <label className="flag">
        <input
          type="checkbox"
          checked={draft.ui.clickHopWhenIdle}
          onChange={(e) => setFlag("clickHopWhenIdle", e.target.checked)}
        />
        An idle pet reacts when clicked (petted, or tickled when clicked again and again)
      </label>
      <label className="flag">
        <input
          type="checkbox"
          checked={draft.ui.wanderEnabled}
          onChange={(e) => setFlag("wanderEnabled", e.target.checked)}
        />
        An idle pet now and then walks a little way along the screen
      </label>
      <label className="flag">
        <input
          type="checkbox"
          checked={draft.ui.slowRepeatEnabled}
          onChange={(e) => setFlag("slowRepeatEnabled", e.target.checked)}
        />
        Slow the action reminder after a long wait
      </label>
      <button onClick={() => setDraft({ ...draft, timings: DEFAULT_SETTINGS.timings, ui: DEFAULT_SETTINGS.ui })}>
        Reset timings to defaults
      </button>
    </div>
  );
}

interface PlanView {
  path: string;
  events: string[];
  changed: boolean;
  backup: string | null;
}

/** Installs or removes the pet's Claude Code hooks. Shows what will change before anything is written. */
function HooksTab({ onMessage }: { onMessage: (m: { ok: boolean; text: string }) => void }) {
  const [scope, setScope] = useState<"user" | "project">("user");
  const [folder, setFolder] = useState<string | null>(null);
  const [remove, setRemove] = useState(false);
  const [plan, setPlan] = useState<PlanView | null>(null);
  const [planError, setPlanError] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);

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
    try {
      const done = await invoke<PlanView>("hooks_apply", { scope, folder, remove });
      const verb = remove ? "Removed" : "Installed";
      onMessage({
        ok: true,
        text: done.changed
          ? `${verb} ${done.events.length} hook(s) in ${done.path}.${done.backup ? ` Backup: ${done.backup}` : ""}`
          : "Nothing to change.",
      });
      setPlan(await invoke<PlanView>("hooks_preview", { scope, folder, remove }));
    } catch (e) {
      onMessage({ ok: false, text: String(e) });
    } finally {
      setBusy(false);
      setConsent(false);
    }
  };

  return (
    <div className="hooks-tab">
      <h2>Claude Code hooks</h2>
      <p className="hint">
        The pet listens to seven Claude Code hooks. They run agentpaw itself; nothing else is needed.
        Other hooks in the file are kept. A backup of the file is made before any change.
      </p>
      <label className="flag">
        <input type="radio" name="hook-scope" checked={scope === "user"} onChange={() => setScope("user")} />
        My Claude Code settings (all projects)
      </label>
      <label className="flag">
        <input type="radio" name="hook-scope" checked={scope === "project"} onChange={() => setScope("project")} />
        One project folder
      </label>
      <div className="flag">
        <button onClick={chooseFolder}>Choose folder…</button>
        <span className="hint">{folder ?? "No folder chosen"}</span>
      </div>
      <label className="flag">
        <input type="checkbox" checked={remove} onChange={(e) => setRemove(e.target.checked)} />
        Remove the pet's hooks instead
      </label>

      <div className="hook-preview" role="status">
        {planError && <span className="error">{planError}</span>}
        {!planError && !plan && <span className="hint">Choose a folder to preview.</span>}
        {plan && !plan.changed && (
          <span>{remove ? "No pet hooks to remove" : "Already installed"} in {plan.path}</span>
        )}
        {plan && plan.changed && (
          <span>
            {remove ? "Will remove" : "Will add"} {plan.events.length} hook(s) in <code>{plan.path}</code>:{" "}
            {plan.events.join(", ")}
          </span>
        )}
      </div>

      {plan?.changed && (
        <>
          <label className="flag">
            <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
            I understand this edits the file above, and a backup is kept.
          </label>
          <button className="primary" onClick={apply} disabled={!consent || busy}>
            {remove ? "Remove hooks" : "Install hooks"}
          </button>
        </>
      )}
    </div>
  );
}

function AboutTab() {
  const [version, setVersion] = useState("");
  useEffect(() => {
    getVersion().then(setVersion).catch(() => {});
  }, []);
  return (
    <div className="about-tab">
      <h2>agentpaw{version ? ` ${version}` : ""}</h2>
      <p>
        The pet shows what Claude Code is doing in each project. Its seven states and the mapping from
        Claude Code hooks to those states are fixed in the app. You can change the avatar, the rows
        and speeds used for each state, and the timings.
      </p>
      <p className="hint">
        Hooks are installed from the Hooks tab, for your account or for one project folder.
      </p>
      <p className="hint">Settings file: %APPDATA%\agentpaw\settings.json</p>
    </div>
  );
}

/** The whole sheet with a grid. Click a cell to pick it when onPick is given. */
function SheetGrid({
  sheet,
  displayScale,
  selected,
  onPick,
}: {
  sheet: Sheet;
  displayScale: number;
  selected?: Anim;
  onPick?: (row: number, col: number) => void;
}) {
  // A wide sheet is drawn smaller, so it takes the same width as a classic one.
  const fit = (displayScale * GRID_COLS) / sheet.cols;
  const w = sheet.frameW * fit;
  const h = sheet.frameH * fit;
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

  const scale = 0.5;
  const w = sheet.frameW * scale;
  const h = sheet.frameH * scale;
  const column = pose.start + (frame % pose.frames);
  return (
    <div className="pose-preview" aria-label="Preview of this pose">
      <div
        style={{
          width: w,
          height: h,
          backgroundImage: `url(${sheet.src})`,
          backgroundSize: `${sheet.cols * w}px ${sheet.rows * h}px`,
          backgroundPosition: `${-column * w}px ${-pose.row * h}px`,
          backgroundRepeat: "no-repeat",
        }}
      />
    </div>
  );
}

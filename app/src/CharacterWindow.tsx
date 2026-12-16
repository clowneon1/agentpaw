// Character window: make a new character, or edit one, from generated pages.
// Page A (required) and Page B (optional) each come from one generated picture, or from two
// half pictures (9 x 8 each) for generators that can't fit 16 poses in a row. The box a
// picture goes into decides where it goes, never its file name. The app fits each picture
// itself (fitCore), shows what it found, and previews every action before anything is saved.

import { useEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import "./Settings.css";
import "./Character.css";
import { useTheme } from "./useTheme";
import { AlertIcon, CheckIcon, ImageIcon, Note } from "./icons";
import { ACTIONS, onSheet, startColumn, type Action } from "./actions";
import { GENERATORS, fixPrompt, halfPrompt, pagePrompt, referencePrompt, type Generator } from "./characterPrompts";
import { FH, FW, PAGE_ROWS, fitPage, joinHalves, pageOf, stackPages, type FitResult, type Img } from "./fitCore";
import { fileToImg, imgToObjectUrl, imgToPng, toBase64, urlToImg } from "./imageIO";

interface AvatarInfo {
  id: string;
  displayName: string;
  description: string;
  frameWidth: number;
  frameHeight: number;
  columns: number;
  rows: number;
}

/** One picture slot: a whole page, or one half of it. */
interface Slot {
  page: Img | null; // the fitted picture
  result: FitResult | null; // what the last fit found
  busy: boolean;
  source: string | null; // the chosen file's name, for the user
}

/** A page: one whole picture, or two halves joined side by side. */
interface PageState {
  split: boolean;
  whole: Slot;
  halves: [Slot, Slot];
}

const EMPTY: Slot = { page: null, result: null, busy: false, source: null };
const EMPTY_PAGE: PageState = { split: false, whole: EMPTY, halves: [EMPTY, EMPTY] };
const PAGE_NAMES = ["Page A", "Page B"];
const HALF_NAMES = ["Left half (poses 1-8)", "Right half (poses 9-16)"];
const PAGE_HINTS = [
  "Required. Core states (idle, sleep, think, work, needs you, done, error) and life and touch (waking, petted, picked up…).",
  "Optional. Feelings about the work (reading, proud, comforts you…) and personality (sneeze, daydream, love…).",
];
const PREVIEW_FPS = 6;
const GENERATOR_KEY = "agentpaw.generator";

/** The fitted page: the whole picture, or the halves joined (the left alone is a classic 8-column page). */
function pageImage(p: PageState): Img | null {
  if (!p.split) return p.whole.page;
  const [left, right] = p.halves;
  if (left.page && right.page) return joinHalves(left.page, right.page);
  return left.page;
}

const busy = (p: PageState) => p.whole.busy || p.halves.some((h) => h.busy);

/** Copies text, with a fallback for windows where the clipboard API is not allowed. */
async function copyText(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    document.body.appendChild(area);
    area.select();
    document.execCommand("copy");
    area.remove();
  }
}

export function CharacterWindow() {
  const startId = (window as unknown as { __CHARACTER_ID__?: string | null }).__CHARACTER_ID__ ?? null;
  const [id, setId] = useState<string | null>(startId);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [generator, setGenerator] = useState<Generator>(
    () => (localStorage.getItem(GENERATOR_KEY) as Generator | null) ?? "chatgpt",
  );
  const [reference, setReference] = useState<{ url: string; upload: string | null } | null>(null);
  const [pages, setPages] = useState<[PageState, PageState]>([EMPTY_PAGE, EMPTY_PAGE]);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [loading, setLoading] = useState(startId !== null);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);
  const refInput = useRef<HTMLInputElement>(null);
  useTheme();

  useEffect(() => {
    document.body.classList.add("settings-view");
    return () => document.body.classList.remove("settings-view");
  }, []);

  useEffect(() => localStorage.setItem(GENERATOR_KEY, generator), [generator]);

  // Editing: load the saved character, its reference picture, and split its sheet into pages.
  useEffect(() => {
    if (startId === null) return;
    (async () => {
      try {
        const list = await invoke<AvatarInfo[]>("list_avatars");
        const info = list.find((a) => a.id === startId);
        if (!info) throw new Error("this character no longer exists");
        setName(info.displayName);
        setDescription(info.description ?? "");
        const refUrl = await invoke<string | null>("avatar_reference", { id: startId }).catch(() => null);
        if (refUrl) setReference({ url: refUrl, upload: null });
        const sheet = await urlToImg(await invoke<string>("avatar_sheet", { id: startId }));
        const standard = info.frameWidth === FW && info.frameHeight === FH;
        const saved = (p: Img | null): PageState =>
          p ? { ...EMPTY_PAGE, whole: { page: p, result: null, busy: false, source: "saved sheet" } } : EMPTY_PAGE;
        if (standard) {
          setPages([saved(pageOf(sheet, 0)), saved(pageOf(sheet, 1))]);
        } else {
          // An older sheet with other frame sizes: fit it again, as Page A.
          const result = fitPage(sheet);
          setPages([{ ...EMPTY_PAGE, whole: { page: result.sheet, result, busy: false, source: "saved sheet" } }, EMPTY_PAGE]);
        }
      } catch (e) {
        setStatus({ ok: false, text: `Could not open the character: ${e}` });
      } finally {
        setLoading(false);
      }
    })();
  }, [startId]);

  /** Changes one slot of one page: the whole picture (half null) or a half. */
  const setSlot = (index: 0 | 1, half: 0 | 1 | null, slot: Slot) =>
    setPages((prev) => {
      const p = prev[index];
      const next: PageState =
        half === null ? { ...p, whole: slot } : { ...p, halves: half === 0 ? [slot, p.halves[1]] : [p.halves[0], slot] };
      return index === 0 ? [next, prev[1]] : [prev[0], next];
    });

  const setSplit = (index: 0 | 1, split: boolean) =>
    setPages((prev) => {
      const next = { ...prev[index], split };
      return index === 0 ? [next, prev[1]] : [prev[0], next];
    });

  const choose = async (index: 0 | 1, half: 0 | 1 | null, file: File) => {
    setStatus(null);
    setSlot(index, half, { ...EMPTY, busy: true, source: file.name });
    try {
      const img = await fileToImg(file);
      // Runs after a paint, so "Fitting…" shows first.
      window.setTimeout(() => {
        const result = fitPage(img);
        setSlot(index, half, { page: result.sheet, result, busy: false, source: file.name });
      }, 30);
      setDirty(true);
    } catch (e) {
      setSlot(index, half, EMPTY);
      setStatus({ ok: false, text: `Could not read ${file.name}: ${e}` });
    }
  };

  const chooseReference = async (file: File) => {
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      setReference({ url: URL.createObjectURL(file), upload: toBase64(bytes) });
      setDirty(true);
    } catch (e) {
      setStatus({ ok: false, text: `Could not read ${file.name}: ${e}` });
    }
  };

  // The whole sheet as it will be saved.
  const pageA = useMemo(() => pageImage(pages[0]), [pages]);
  const pageB = useMemo(() => pageImage(pages[1]), [pages]);
  const sheet = useMemo(() => (pageA ? stackPages(pageA, pageB) : null), [pageA, pageB]);

  const canSave = name.trim() !== "" && sheet !== null && !saving && !pages.some(busy);

  const save = async () => {
    if (!sheet) return;
    setSaving(true);
    setStatus(null);
    try {
      const png = new Uint8Array(await (await imgToPng(sheet)).arrayBuffer());
      const saved = await invoke<AvatarInfo>("save_character", {
        id,
        name: name.trim(),
        description,
        sheet: toBase64(png),
        reference: reference?.upload ?? null,
      });
      setId(saved.id);
      setDirty(false);
      if (reference) setReference({ ...reference, upload: null });
      setStatus({ ok: true, text: `Saved "${saved.displayName}". Choose it under Character in Settings, or for one pet under Your pets.` });
    } catch (e) {
      setStatus({ ok: false, text: String(e) });
    } finally {
      setSaving(false);
    }
  };

  const exportFile = async () => {
    if (!id) return;
    try {
      const path = await invoke<string | null>("export_character", { id });
      if (path) setStatus({ ok: true, text: `Exported to ${path}. Anyone with agentpaw can import it in Settings › Pet.` });
    } catch (e) {
      setStatus({ ok: false, text: String(e) });
    }
  };

  const copied = (what: string) => setStatus({ ok: true, text: `${what} copied.` });

  if (loading) return <div className="settings ui settings-message">Loading…</div>;

  return (
    <div className="settings ui character">
      <section className="settings-body">
        <div className="character-fields">
          <label className="field name-field">
            <span>Name</span>
            <input
              value={name}
              maxLength={40}
              placeholder="Snow Pup"
              onChange={(e) => {
                setName(e.target.value);
                setDirty(true);
              }}
            />
          </label>
          <label className="field generator-field">
            <span>Prompts for</span>
            <select value={generator} onChange={(e) => setGenerator(e.target.value as Generator)}>
              {GENERATORS.map(([g, label]) => (
                <option key={g} value={g}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <label className="field looks-field">
            <span>What it looks like (used in the prompts)</span>
            <textarea
              value={description}
              maxLength={400}
              rows={2}
              placeholder="a cute fluffy cream-white puppy girl with a pink bow and a lavender hoodie, with a small grey laptop"
              onChange={(e) => {
                setDescription(e.target.value);
                setDirty(true);
              }}
            />
          </label>
        </div>

        <section className="group">
          <div>
            <h2>Character reference</h2>
            <p className="hint">
              Generate one clean picture of the character first (or use your own drawing), and attach it to every page
              prompt. It keeps every pose looking like the same character, and is kept with the character.
            </p>
          </div>
          <div className="card reference-card">
            {reference ? (
              <img className="reference-thumb" src={reference.url} alt="Character reference" />
            ) : (
              <span className="reference-empty" aria-hidden="true">
                <ImageIcon />
              </span>
            )}
            <span className="button-row">
              <button onClick={() => copyText(referencePrompt(description, undefined, generator)).then(() => copied("Reference prompt"))}>
                Copy prompt
              </button>
              <button onClick={() => refInput.current?.click()}>{reference ? "Replace picture…" : "Choose picture…"}</button>
            </span>
            <input
              ref={refInput}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              hidden
              onChange={(e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (file) chooseReference(file);
              }}
            />
          </div>
        </section>

        {([0, 1] as const).map((index) => (
          <PageBox
            key={index}
            index={index}
            state={pages[index]}
            description={description}
            generator={generator}
            onSplit={(split) => {
              setSplit(index, split);
              setDirty(true);
            }}
            onChoose={(half, file) => choose(index, half, file)}
            onRemove={
              index === 1
                ? () => {
                    setPages((prev) => [prev[0], EMPTY_PAGE]);
                    setDirty(true);
                  }
                : undefined
            }
            onCopied={copied}
          />
        ))}

        {sheet && <Preview sheet={sheet} />}
      </section>

      <footer className="settings-footer">
        <div className="settings-status" role="status">
          {status ? <Note ok={status.ok}>{status.text}</Note> : null}
          {!status && !pageA ? <span>Add Page A to see the character.</span> : null}
          {!status && pageA && dirty ? <span>Not saved yet.</span> : null}
          {!status && pageA && !dirty ? <span>All changes saved.</span> : null}
        </div>
        <div className="settings-actions">
          {id && (
            <button onClick={exportFile} disabled={dirty} title={dirty ? "Save first" : "Save as one .agentpaw file to share"}>
              Export…
            </button>
          )}
          <button className="primary" onClick={save} disabled={!canSave || (!dirty && id !== null)}>
            {saving ? "Saving…" : "Save character"}
          </button>
        </div>
      </footer>
    </div>
  );
}

function PageBox({
  index,
  state,
  description,
  generator,
  onSplit,
  onChoose,
  onRemove,
  onCopied,
}: {
  index: 0 | 1;
  state: PageState;
  description: string;
  generator: Generator;
  onSplit: (split: boolean) => void;
  onChoose: (half: 0 | 1 | null, file: File) => void;
  onRemove?: () => void;
  onCopied: (what: string) => void;
}) {
  const added = pageImage(state) !== null;
  const problem = (state.split ? state.halves : [state.whole]).some((s) => (s.result?.problems.length ?? 0) > 0);
  return (
    <section className="group">
      <div className="page-head">
        <h2>
          {PAGE_NAMES[index]}
          {index === 1 && <span className="hint optional"> (optional)</span>}
        </h2>
        {onRemove && added && (
          <button className="quiet" onClick={onRemove}>
            Remove
          </button>
        )}
        <label className="flag split-flag">
          <input type="checkbox" checked={state.split} onChange={(e) => onSplit(e.target.checked)} />
          Two halves (9 x 8 each)
        </label>
      </div>
      <p className="hint page-hint">{PAGE_HINTS[index]}</p>
      <div className={problem ? "card page-card page-problem" : "card page-card"}>
        {state.split ? (
          ([0, 1] as const).map((half) => (
            <SlotRow
              key={half}
              title={HALF_NAMES[half]}
              slot={state.halves[half]}
              prompt={() => halfPrompt(index, half, description, undefined, generator)}
              poses={8}
              onChoose={(file) => onChoose(half, file)}
              onCopied={onCopied}
            />
          ))
        ) : (
          <SlotRow
            title="Whole page"
            slot={state.whole}
            prompt={() => pagePrompt(index, description, undefined, generator)}
            poses={16}
            onChoose={(file) => onChoose(null, file)}
            onCopied={onCopied}
          />
        )}
      </div>
      {state.split && state.halves[0].page && !state.halves[1].page && (
        <p className="hint">
          Add the right half too: on its own the left half is a classic 8-column page, without waking, petting or
          picking up.
        </p>
      )}
    </section>
  );
}

/** One picture: copy its prompt, choose an image, and see what the fit found. */
function SlotRow({
  title,
  slot,
  prompt,
  poses,
  onChoose,
  onCopied,
}: {
  title: string;
  slot: Slot;
  prompt: () => string;
  poses: number;
  onChoose: (file: File) => void;
  onCopied: (what: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const result = slot.result;
  const problems = result?.problems ?? [];
  const bad = problems.length > 0;
  return (
    <div className={bad ? "card-row slot-row slot-problem" : "card-row slot-row"}>
      <div className="slot-text">
        {bad ? (
          problems.map((p) => (
            <span key={p} className="with-icon slot-error">
              <AlertIcon />
              <span>{p}</span>
            </span>
          ))
        ) : (
          <span className="slot-title">
            {slot.page && !slot.busy ? (
              <span className="with-icon">
                <span className="ok with-icon">
                  <CheckIcon />
                </span>
                <span className="label">{slot.source}</span>
              </span>
            ) : (
              <span className="label">{title}</span>
            )}
            {!slot.page && <span className="hint">{slot.busy ? "Fitting…" : "not added"}</span>}
          </span>
        )}
        {slot.page && !bad && <span className="hint">{title}</span>}
        {result && result.found.length > 0 && (
          <span className="hint">
            Poses found per row: <span className="num">{result.found.join(" · ")}</span>
          </span>
        )}
        {result?.notes.map((n) => (
          <span key={n} className="hint">
            Fixed: {n}
          </span>
        ))}
      </div>
      <span className="button-row slot-buttons">
        {bad ? (
          <button onClick={() => copyText(fixPrompt(problems, poses)).then(() => onCopied("Fix prompt"))}>Copy fix prompt</button>
        ) : (
          <button onClick={() => copyText(prompt()).then(() => onCopied(`${title} prompt`))}>Copy prompt</button>
        )}
        <button onClick={() => input.current?.click()} disabled={slot.busy}>
          {slot.page || bad ? "Replace image…" : "Choose image…"}
        </button>
      </span>
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        hidden
        onChange={(e) => {
          const file = e.target.files?.[0];
          e.target.value = "";
          if (file) onChoose(file);
        }}
      />
    </div>
  );
}

/** Plays any action from the sheet, and shows the whole sheet with that action marked. */
function Preview({ sheet }: { sheet: Img }) {
  const cols = sheet.width / FW;
  const rows = sheet.height / FH;
  const [url, setUrl] = useState<string | null>(null);
  const [actionId, setActionId] = useState(ACTIONS[0].id);
  const [frame, setFrame] = useState(0);

  useEffect(() => {
    let live = true;
    let made: string | null = null;
    imgToObjectUrl(sheet).then((u) => {
      made = u;
      if (live) setUrl(u);
      else URL.revokeObjectURL(u);
    });
    return () => {
      live = false;
      if (made) URL.revokeObjectURL(made);
    };
  }, [sheet]);

  useEffect(() => {
    const timer = window.setInterval(() => setFrame((f) => (f + 1) % 8), 1000 / PREVIEW_FPS);
    return () => window.clearInterval(timer);
  }, []);

  const action = ACTIONS.find((a) => a.id === actionId) ?? ACTIONS[0];
  const here = onSheet(action, { cols, rows });
  const stage = 136; // the playing frame fits this box
  const big = Math.min(stage / FW, stage / FH);
  const small = Math.min(0.17, 500 / (cols * FW));
  const column = startColumn(action) + frame;

  const option = (a: Action) => (
    <option key={a.id} value={a.id}>
      {a.label} · row {(a.row % PAGE_ROWS) + 1} {a.half ? "right" : "left"}
      {onSheet(a, { cols, rows }) ? "" : " (not on this sheet)"}
    </option>
  );

  return (
    <section className="group">
      <h2>Preview</h2>
      <div className="card preview-card">
        <div className="preview-side">
          <div className="preview-stage">
            {url && here && (
              <div
                role="img"
                aria-label={`${action.label} playing`}
                style={{
                  width: FW * big,
                  height: FH * big,
                  backgroundImage: `url(${url})`,
                  backgroundSize: `${cols * FW * big}px ${rows * FH * big}px`,
                  backgroundPosition: `${-column * FW * big}px ${-action.row * FH * big}px`,
                }}
              />
            )}
            {!here && <p className="hint">Not on this sheet yet: add {action.page ? "Page B" : "a 16-column Page A"}.</p>}
          </div>
          <select aria-label="Action" value={actionId} onChange={(e) => setActionId(e.target.value)}>
            <optgroup label="Page A">{ACTIONS.filter((a) => a.page === 0).map(option)}</optgroup>
            <optgroup label="Page B">{ACTIONS.filter((a) => a.page === 1).map(option)}</optgroup>
          </select>
        </div>
        {url && (
          <div
            className="sheet-grid"
            style={{
              width: cols * FW * small,
              height: rows * FH * small,
              backgroundImage: `url(${url})`,
              backgroundSize: `${cols * FW * small}px ${rows * FH * small}px`,
            }}
          >
            {ACTIONS.filter((a) => onSheet(a, { cols, rows })).map((a) => (
              <button
                key={a.id}
                type="button"
                title={a.label}
                aria-label={a.label}
                className={a.id === actionId ? "cell in-pose" : "cell"}
                style={{ left: startColumn(a) * FW * small, top: a.row * FH * small, width: 8 * FW * small, height: FH * small }}
                onClick={() => setActionId(a.id)}
              />
            ))}
          </div>
        )}
      </div>
      <p className="hint">
        Check each action plays the right movement. If a row is wrong, replace that picture with a corrected one, or
        point the action at other cells later in Settings › Poses.
      </p>
    </section>
  );
}

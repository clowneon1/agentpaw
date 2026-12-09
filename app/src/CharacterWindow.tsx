// Character window: make a new character, or edit one, from generated pages.
// Page A (required) and Page B (optional) each come from one generated picture; the box a
// picture goes into decides where it goes, never its file name. The app fits each page itself
// (fitCore), shows what it found, and previews every action before anything is saved.

import { useEffect, useMemo, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import "./Settings.css";
import "./Character.css";
import { ACTIONS, onSheet, startColumn, type Action } from "./actions";
import { fixPrompt, pagePrompt, referencePrompt } from "./characterPrompts";
import { FH, FW, PAGE_ROWS, fitPage, pageOf, stackPages, type FitResult, type Img } from "./fitCore";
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

interface PageState {
  page: Img | null; // the fitted page
  result: FitResult | null; // what the last fit found
  busy: boolean;
  source: string | null; // the chosen file's name, for the user
}

const EMPTY: PageState = { page: null, result: null, busy: false, source: null };
const PAGE_NAMES = ["Page A", "Page B"];
const PAGE_HINTS = [
  "Required. Core states (idle, sleep, think, work, needs you, done, error) and life and touch (waking, petted, picked up…).",
  "Optional. Feelings about the work (reading, proud, comforts you…) and personality (sneeze, daydream, love…).",
];
const PREVIEW_FPS = 6;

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

/** The page's state after fitting a picture. Runs after a paint, so "Fitting…" shows first. */
function fitLater(img: Img, source: string, done: (s: PageState) => void) {
  window.setTimeout(() => {
    const result = fitPage(img);
    done({ page: result.sheet, result, busy: false, source });
  }, 30);
}

export function CharacterWindow() {
  const startId = (window as unknown as { __CHARACTER_ID__?: string | null }).__CHARACTER_ID__ ?? null;
  const [id, setId] = useState<string | null>(startId);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [pages, setPages] = useState<[PageState, PageState]>([EMPTY, EMPTY]);
  const [status, setStatus] = useState<{ ok: boolean; text: string } | null>(null);
  const [loading, setLoading] = useState(startId !== null);
  const [saving, setSaving] = useState(false);
  const [dirty, setDirty] = useState(false);

  useEffect(() => {
    document.body.classList.add("settings-view");
    return () => document.body.classList.remove("settings-view");
  }, []);

  // Editing: load the saved character and split its sheet into pages.
  useEffect(() => {
    if (startId === null) return;
    (async () => {
      try {
        const list = await invoke<AvatarInfo[]>("list_avatars");
        const info = list.find((a) => a.id === startId);
        if (!info) throw new Error("this character no longer exists");
        setName(info.displayName);
        setDescription(info.description ?? "");
        const sheet = await urlToImg(await invoke<string>("avatar_sheet", { id: startId }));
        const standard = info.frameWidth === FW && info.frameHeight === FH;
        if (standard) {
          const saved = (p: Img | null): PageState =>
            p ? { page: p, result: null, busy: false, source: "saved sheet" } : EMPTY;
          setPages([saved(pageOf(sheet, 0)), saved(pageOf(sheet, 1))]);
        } else {
          // An older sheet with other frame sizes: fit it again, as Page A.
          const result = fitPage(sheet);
          setPages([{ page: result.sheet, result, busy: false, source: "saved sheet" }, EMPTY]);
        }
      } catch (e) {
        setStatus({ ok: false, text: `Could not open the character: ${e}` });
      } finally {
        setLoading(false);
      }
    })();
  }, [startId]);

  const setPage = (index: 0 | 1, next: PageState) =>
    setPages((prev) => (index === 0 ? [next, prev[1]] : [prev[0], next]));

  const choose = async (index: 0 | 1, file: File) => {
    setStatus(null);
    setPage(index, { ...EMPTY, busy: true, source: file.name });
    try {
      const img = await fileToImg(file);
      fitLater(img, file.name, (s) => setPage(index, s));
      setDirty(true);
    } catch (e) {
      setPage(index, EMPTY);
      setStatus({ ok: false, text: `Could not read ${file.name}: ${e}` });
    }
  };

  // The whole sheet as it will be saved.
  const sheet = useMemo(() => (pages[0].page ? stackPages(pages[0].page, pages[1].page) : null), [pages]);

  const canSave = name.trim() !== "" && sheet !== null && !saving && !pages.some((p) => p.busy);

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
      });
      setId(saved.id);
      setDirty(false);
      setStatus({ ok: true, text: `Saved "${saved.displayName}". Choose it under Character in Settings, or for one pet under Your pets.` });
    } catch (e) {
      setStatus({ ok: false, text: String(e) });
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <div className="settings">Loading…</div>;

  return (
    <div className="settings character">
      <section className="settings-body">
        <h2>{id ? "Edit character" : "New character"}</h2>
        <div className="character-fields">
          <label className="field">
            Name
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
          <label className="field">
            What it looks like (used in the prompts)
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

        <div className="page-box">
          <div className="page-head">
            <strong>Step 0 · Character reference</strong>
            <button onClick={() => copyText(referencePrompt(description)).then(() => setStatus({ ok: true, text: "Reference prompt copied." }))}>
              Copy prompt
            </button>
          </div>
          <p className="hint">
            Generate one clean picture of the character first (or use your own drawing), and attach it to both page
            prompts. It keeps every pose looking like the same character.
          </p>
        </div>

        {([0, 1] as const).map((index) => (
          <PageBox
            key={index}
            index={index}
            state={pages[index]}
            description={description}
            onChoose={(file) => choose(index, file)}
            onRemove={index === 1 ? () => (setPage(1, EMPTY), setDirty(true)) : undefined}
            onCopied={(what) => setStatus({ ok: true, text: `${what} copied.` })}
          />
        ))}

        {sheet && <Preview sheet={sheet} />}
      </section>

      <footer className="settings-footer">
        <div className="settings-status" role="status">
          {status ? <span className={status.ok ? "ok" : "error"}>{status.text}</span> : null}
          {!status && !pages[0].page ? <span>Add Page A to see the character.</span> : null}
          {!status && pages[0].page && dirty ? <span>Not saved yet.</span> : null}
        </div>
        <div className="settings-actions">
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
  onChoose,
  onRemove,
  onCopied,
}: {
  index: 0 | 1;
  state: PageState;
  description: string;
  onChoose: (file: File) => void;
  onRemove?: () => void;
  onCopied: (what: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const result = state.result;
  const problems = result?.problems ?? [];
  return (
    <div className={problems.length ? "page-box page-box-problem" : "page-box"}>
      <div className="page-head">
        <strong>{PAGE_NAMES[index]}</strong>
        <span className="hint">{state.busy ? "Fitting…" : state.page ? `✓ ${state.source}` : "not added"}</span>
        <span className="page-buttons">
          <button onClick={() => copyText(pagePrompt(index, description)).then(() => onCopied(`${PAGE_NAMES[index]} prompt`))}>
            Copy prompt
          </button>
          <button onClick={() => input.current?.click()} disabled={state.busy}>
            {state.page || problems.length ? "Replace image…" : "Choose image…"}
          </button>
          {onRemove && state.page && <button onClick={onRemove}>Remove</button>}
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
      <p className="hint">{PAGE_HINTS[index]}</p>
      {result && result.found.length > 0 && (
        <p className="hint">Poses found per row: {result.found.join(" · ")}</p>
      )}
      {problems.map((p) => (
        <p key={p} className="error">
          {p}
        </p>
      ))}
      {problems.length > 0 && (
        <button onClick={() => copyText(fixPrompt(problems)).then(() => onCopied("Fix prompt"))}>Copy fix prompt</button>
      )}
      {result?.notes.map((n) => (
        <p key={n} className="hint">
          Fixed: {n}
        </p>
      ))}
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
  const big = 0.75;
  const small = Math.min(0.2, 640 / (cols * FW));
  const column = startColumn(action) + frame;

  const option = (a: Action) => (
    <option key={a.id} value={a.id}>
      {a.label} · row {(a.row % PAGE_ROWS) + 1} {a.half ? "right" : "left"}
      {onSheet(a, { cols, rows }) ? "" : " (not on this sheet)"}
    </option>
  );

  return (
    <div className="character-preview">
      <h2>Preview</h2>
      <label className="field state-picker">
        Action
        <select value={actionId} onChange={(e) => setActionId(e.target.value)}>
          <optgroup label="Page A">{ACTIONS.filter((a) => a.page === 0).map(option)}</optgroup>
          <optgroup label="Page B">{ACTIONS.filter((a) => a.page === 1).map(option)}</optgroup>
        </select>
      </label>
      <div className="preview-row">
        <div className="preview-stage" style={{ width: FW * big, height: FH * big }}>
          {url && here && (
            <div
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
                className={a.id === actionId ? "cell in-pose" : "cell"}
                style={{ left: startColumn(a) * FW * small, top: a.row * FH * small, width: 8 * FW * small, height: FH * small }}
                onClick={() => setActionId(a.id)}
              />
            ))}
          </div>
        )}
      </div>
      <p className="hint">
        Check each action plays the right movement. If a row is wrong, replace that page with a corrected picture, or
        point the action at other cells later in Settings › Poses.
      </p>
    </div>
  );
}

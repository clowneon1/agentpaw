// The avatar gallery, inside Settings > Pet. The list comes from GitHub when this opens; an
// avatar's sheet is downloaded only when the user asks for that avatar.

import { useEffect, useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { INSTALLED, newIds, searchGallery, seenAfter, sizeText, usedCategories, type Catalog } from "./gallery";
import { DownloadIcon, Note, TrashIcon } from "./icons";

const SEEN_KEY = "agentpaw-gallery-seen";

export function GalleryView({
  installed,
  onUse,
  onRemoved,
  onBack,
}: {
  installed: { id: string; gallery?: string | null }[];
  onUse: (id: string) => void;
  onRemoved: (id: string) => void;
  onBack: () => void;
}) {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("");
  const [busy, setBusy] = useState<string | null>(null); // the avatar being downloaded or removed
  const [progress, setProgress] = useState<{ id: string; percent: number } | null>(null); // of the download
  const [arrived, setArrived] = useState<Set<string>>(new Set()); // avatars whose picture is here
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    setError(null);
    invoke<Catalog>("gallery_list")
      .then((got) => {
        if (!live) return;
        setCatalog(got);
        setFresh(newIds(got, localStorage.getItem(SEEN_KEY)));
        localStorage.setItem(SEEN_KEY, seenAfter(got));
      })
      .catch((e) => live && setError(String(e)));
    return () => {
      live = false;
    };
  }, [attempt]);

  useEffect(() => {
    const unlisten = listen<{ id: string; percent: number }>("gallery-progress", (e) => setProgress(e.payload));
    return () => void unlisten.then((stop) => stop());
  }, []);

  const pictureDone = (id: string) => setArrived((before) => new Set(before).add(id));

  const shown = useMemo(
    () => (catalog ? searchGallery(catalog, query, category, installed.flatMap((i) => i.gallery ?? [])) : []),
    [catalog, query, category, installed],
  );

  const run = async (id: string, work: () => Promise<unknown>) => {
    setBusy(id);
    setError(null);
    try {
      await work();
    } catch (e) {
      setError(String(e));
    }
    setBusy(null);
    setProgress(null);
  };

  return (
    <div className="tab-page">
      <section className="group">
        <div className="gallery-head">
          <h2>Get more avatars</h2>
          <button onClick={onBack}>Back</button>
        </div>

        {error && (
          <div className="gallery-error" role="alert">
            <Note ok={false}>{error}</Note>
            {!catalog && <button onClick={() => setAttempt(attempt + 1)}>Retry</button>}
          </div>
        )}
        {!catalog && !error && (
          <>
            <p className="hint" role="status">
              Loading avatars…
            </p>
            <ul className="gallery-grid" aria-hidden="true">
              {Array.from({ length: 6 }, (_, i) => (
                <li key={i} className="card">
                  <span className="gallery-picture shimmer" />
                  <span className="gallery-line shimmer" />
                  <span className="gallery-line short shimmer" />
                </li>
              ))}
            </ul>
          </>
        )}

        {catalog && (
          <>
            <input
              type="search"
              className="gallery-search"
              placeholder="Search avatars"
              aria-label="Search avatars"
              value={query}
              autoFocus
              onChange={(e) => setQuery(e.target.value)}
            />
            <div className="button-row" role="group" aria-label="Category">
              {[{ id: "", name: "All" }, { id: INSTALLED, name: "Installed" }, ...usedCategories(catalog)].map((c) => (
                <button
                  key={c.id}
                  className={category === c.id ? "chip active" : "chip"}
                  aria-pressed={category === c.id}
                  onClick={() => setCategory(c.id)}
                >
                  {c.name}
                </button>
              ))}
            </div>

            <p className="hint" role="status">
              {catalog.avatars.length === 0
                ? "No avatars here yet. Check back later."
                : shown.length === 0
                  ? category === INSTALLED && !query.trim()
                    ? "None installed yet. Download one from All."
                    : "No avatars match."
                  : `${shown.length} ${shown.length === 1 ? "avatar" : "avatars"}${fresh.size ? `, ${fresh.size} new` : ""}`}
            </p>

            {shown.length > 0 && (
              <ul className="gallery-grid">
                {shown.map((a) => {
                  const have = installed.find((i) => i.gallery === a.id);
                  const loading = busy === a.id && !have;
                  const percent = progress?.id === a.id ? progress.percent : 0;
                  return (
                    <li key={a.id} className="card">
                      <span className={arrived.has(a.id) ? "gallery-picture" : "gallery-picture shimmer"}>
                        <img
                          src={a.preview}
                          alt=""
                          loading="lazy"
                          onLoad={() => pictureDone(a.id)}
                          onError={() => pictureDone(a.id)}
                        />
                        {fresh.has(a.id) && <span className="gallery-new">New</span>}
                        {loading && (
                          <span
                            className="gallery-progress"
                            role="progressbar"
                            aria-label={`Downloading ${a.name}`}
                            aria-valuenow={percent}
                          >
                            <span className="gallery-veil" style={{ height: `${100 - percent}%` }} />
                            <span className="gallery-percent">{percent}%</span>
                          </span>
                        )}
                      </span>
                      <div className="gallery-text">
                        <strong>{a.name}</strong>
                        <span className="gallery-about" title={a.description}>
                          {a.description}
                        </span>
                        <span className="hint">
                          By {a.author}, {a.license}
                        </span>
                      </div>
                      <div className="gallery-foot">
                        <span className="hint">
                          {busy === a.id ? (have ? "Removing…" : "Downloading…") : have ? "Installed" : sizeText(a.sheet.bytes)}
                        </span>
                        {have ? (
                          <>
                            <button
                              className="icon-button quiet"
                              disabled={busy !== null}
                              aria-label={`Remove ${a.name}`}
                              title="Remove from this computer. You can download it again."
                              onClick={() =>
                                run(a.id, async () => {
                                  await invoke("gallery_remove", { id: have.id });
                                  onRemoved(have.id);
                                })
                              }
                            >
                              <TrashIcon />
                            </button>
                            <button disabled={busy !== null} onClick={() => onUse(have.id)} aria-label={`Use ${a.name}`}>
                              Use
                            </button>
                          </>
                        ) : (
                          <button
                            className="icon-button primary"
                            disabled={busy !== null}
                            aria-label={`Download ${a.name}`}
                            title={`Download ${a.name}`}
                            onClick={() => run(a.id, () => invoke("gallery_download", { id: a.id }))}
                          >
                            <DownloadIcon />
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </>
        )}
      </section>
    </div>
  );
}

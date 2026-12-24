// The avatar gallery, inside Settings > Pet. The list comes from GitHub when this opens; an
// avatar's sheet is downloaded only when the user asks for that avatar.

import { useEffect, useMemo, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { newIds, searchGallery, seenAfter, sizeText, usedCategories, type Catalog } from "./gallery";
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

  const shown = useMemo(() => (catalog ? searchGallery(catalog, query, category) : []), [catalog, query, category]);

  const run = async (id: string, work: () => Promise<unknown>) => {
    setBusy(id);
    setError(null);
    try {
      await work();
    } catch (e) {
      setError(String(e));
    }
    setBusy(null);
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
        {!catalog && !error && <p className="hint">Loading…</p>}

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
              {[{ id: "", name: "All" }, ...usedCategories(catalog)].map((c) => (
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
                  ? "No avatars match."
                  : `${shown.length} ${shown.length === 1 ? "avatar" : "avatars"}${fresh.size ? `, ${fresh.size} new` : ""}`}
            </p>

            {shown.length > 0 && (
              <ul className="gallery-grid">
                {shown.map((a) => {
                  const have = installed.find((i) => i.gallery === a.id);
                  return (
                    <li key={a.id} className="card">
                      <span className="gallery-picture">
                        <img src={a.preview} alt="" loading="lazy" />
                        {fresh.has(a.id) && <span className="gallery-new">New</span>}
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
                          {busy === a.id ? (have ? "Removing…" : "Downloading…") : have ? "Downloaded" : sizeText(a.sheet.bytes)}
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

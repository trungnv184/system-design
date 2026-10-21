import {
  CaptureUpdateAction,
  convertToExcalidrawElements,
  Excalidraw,
  getSceneVersion,
  MainMenu,
  viewportCoordsToSceneCoords,
  WelcomeScreen,
} from "@excalidraw/excalidraw";
import "@excalidraw/excalidraw/index.css";
import type { OrderedExcalidrawElement } from "@excalidraw/excalidraw/element/types";
import type { AppState, BinaryFiles, ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams, useSearchParams } from "react-router-dom";
import LevelBadge from "../components/LevelBadge";
import RichText from "../components/RichText";
import { getTopic } from "../content";
import type { Challenge, Topic } from "../content/types";
import { buildComponent, buildDiagram } from "../lib/canvas";
import { COMPONENTS, type ComponentKind } from "../lib/components";
import { FREE_CANVAS_KEY, loadChecklist, loadDesign, saveChecklist, saveDesign } from "../lib/storage";
import NotFound from "./NotFound";

const DRAG_MIME = "application/x-sdvn-component";
const GROUPS = ["Client & Edge", "Compute", "Data", "Messaging"] as const;

type SaveState = "saved" | "saving" | "error";

export default function Practice() {
  const { id } = useParams();
  const topic = getTopic(id);
  if (id && !topic) return <NotFound />;
  // Remount everything when switching topic so the canvas loads the right design.
  return <PracticeCanvas key={id ?? FREE_CANVAS_KEY} storageKey={id ?? FREE_CANVAS_KEY} topic={topic} />;
}

function foundationElements(topic: Topic) {
  return buildDiagram({
    ...topic.architecture,
    title: { text: `Foundation: ${topic.title}`, x: 0, y: minY(topic) - 110 },
  });
}

/** Greedy word wrap; continuation lines get `indent`. */
function wrapText(text: string, max: number, indent: string): string[] {
  const out: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    if (line && (line + " " + word).length > max) {
      out.push(line);
      line = indent + word;
    } else {
      line = line ? `${line} ${word}` : word;
    }
  }
  if (line) out.push(line);
  return out;
}

const minY = (topic: Topic) => Math.min(...topic.architecture.nodes.map((n) => n.y));

function PracticeCanvas({ storageKey, topic }: { storageKey: string; topic?: Topic }) {
  const [api, setApi] = useState<ExcalidrawImperativeAPI | null>(null);
  const [panelOpen, setPanelOpen] = useState(true);
  const [saveState, setSaveState] = useState<SaveState>("saved");
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [searchParams, setSearchParams] = useSearchParams();
  const activeChallengeId = searchParams.get("challenge");

  // Saved design if there is one; otherwise topics start from their foundation architecture.
  const initialData = useMemo(() => {
    const saved = loadDesign(storageKey);
    if (saved) return { elements: saved.elements, appState: saved.appState, files: saved.files };
    if (topic) return { elements: foundationElements(topic), appState: {}, files: {} };
    return null;
  }, [storageKey, topic]);

  // ---- Autosave (debounced; skips pointer-move noise via scene version) ----
  const lastVersion = useRef<number>(initialData ? getSceneVersion(initialData.elements) : 0);
  const saveTimer = useRef<number | undefined>(undefined);
  const pending = useRef<(() => void) | null>(null);
  const fitted = useRef(!initialData);

  const onChange = useCallback(
    (elements: readonly OrderedExcalidrawElement[], appState: AppState, files: BinaryFiles) => {
      if (appState.theme !== theme) setTheme(appState.theme);
      // Initial data loads asynchronously; fit it to the screen once it is in the scene.
      if (!fitted.current && api && elements.length) {
        fitted.current = true;
        api.scrollToContent(undefined, { fitToContent: true });
      }
      const version = getSceneVersion(elements);
      if (version === lastVersion.current) return;
      lastVersion.current = version;
      setSaveState("saving");
      window.clearTimeout(saveTimer.current);
      pending.current = () => {
        const ok = saveDesign(storageKey, {
          elements,
          appState: { viewBackgroundColor: appState.viewBackgroundColor, theme: appState.theme },
          files,
        });
        setSaveState(ok ? "saved" : "error");
        pending.current = null;
      };
      saveTimer.current = window.setTimeout(() => pending.current?.(), 600);
    },
    [storageKey, theme, api],
  );

  // Flush a pending save when leaving the page.
  useEffect(() => {
    const flush = () => pending.current?.();
    window.addEventListener("beforeunload", flush);
    return () => {
      window.removeEventListener("beforeunload", flush);
      window.clearTimeout(saveTimer.current);
      flush();
    };
  }, []);

  // ---- Inserting components ----
  const insertAt = useCallback(
    (kind: ComponentKind, sceneX: number, sceneY: number) => {
      if (!api) return;
      const created = buildComponent(kind, sceneX, sceneY);
      api.updateScene({
        elements: [...api.getSceneElementsIncludingDeleted(), ...created],
        appState: { selectedElementIds: { [created[0].id]: true } },
        captureUpdate: CaptureUpdateAction.IMMEDIATELY,
      });
    },
    [api],
  );

  const insertCount = useRef(0);
  const insertAtCenter = (kind: ComponentKind) => {
    if (!api) return;
    const s = api.getAppState();
    const zoom = s.zoom.value;
    // Lay successive inserts out on a small grid so they don't overlap.
    const slot = insertCount.current++ % 9;
    const dx = ((slot % 3) - 1) * 220;
    const dy = (Math.floor(slot / 3) - 1) * 130;
    insertAt(kind, -s.scrollX + s.width / 2 / zoom + dx, -s.scrollY + s.height / 2 / zoom + dy);
  };

  const onDrop = (e: React.DragEvent) => {
    const kind = e.dataTransfer.getData(DRAG_MIME) as ComponentKind;
    if (!kind || !api) return;
    e.preventDefault();
    e.stopPropagation();
    const { x, y } = viewportCoordsToSceneCoords({ clientX: e.clientX, clientY: e.clientY }, api.getAppState());
    insertAt(kind, x, y);
  };

  // ---- Foundation & challenge helpers ----
  const resetToFoundation = () => {
    if (!api || !topic) return;
    if (!confirm("Replace everything on the canvas with the foundation architecture? Your current drawing will be lost.")) return;
    api.updateScene({ elements: foundationElements(topic), captureUpdate: CaptureUpdateAction.IMMEDIATELY });
    api.scrollToContent(undefined, { fitToContent: true, animate: true });
  };

  const pinChallenge = (challenge: Challenge) => {
    if (!api) return;
    const existing = api.getSceneElements();
    const maxX = existing.length ? Math.max(...existing.map((el) => el.x + el.width)) : 0;
    const top = existing.length ? Math.min(...existing.map((el) => el.y)) : 0;
    const lines = [
      `📌 ${challenge.title}`,
      "",
      ...challenge.requirements.flatMap((r) => wrapText(`☐ ${r.replace(/[`*]/g, "")}`, 46, "   ")),
    ];
    const fontSize = 16;
    const width = Math.max(...lines.map((l) => l.length)) * fontSize * 0.6 + 40;
    const height = lines.length * fontSize * 1.25 + 40;
    const x = maxX + 120;
    const created = convertToExcalidrawElements([
      { type: "rectangle", x, y: top, width, height, backgroundColor: "#fef9c3", strokeColor: "#ca8a04", fillStyle: "solid", roundness: { type: 3 }, groupIds: ["pin"] },
      { type: "text", x: x + 20, y: top + 20, text: lines.join("\n"), fontSize, strokeColor: "#713f12", groupIds: ["pin"] },
    ], { regenerateIds: true });
    api.updateScene({
      elements: [...api.getSceneElementsIncludingDeleted(), ...created],
      captureUpdate: CaptureUpdateAction.IMMEDIATELY,
    });
    api.scrollToContent(undefined, { fitToContent: true, animate: true });
  };

  const setActiveChallenge = (id: string | null) => {
    setSearchParams(id ? { challenge: id } : {}, { replace: true });
  };

  return (
    <div className={`practice ${theme === "dark" ? "practice-dark" : ""}`}>
      <header className="practice-bar">
        <Link to={topic ? `/topic/${topic.id}` : "/"} className="practice-back" title="Back to lesson">
          ←
        </Link>
        <div className="practice-title">
          <strong>{topic ? topic.title : "Free canvas"}</strong>
          <span className={`save-state save-${saveState}`}>
            {saveState === "saved" && "● Saved in this browser"}
            {saveState === "saving" && "● Saving…"}
            {saveState === "error" && "● Couldn't save (browser storage is full)"}
          </span>
        </div>
        <button className="btn btn-ghost btn-sm" onClick={() => setPanelOpen((o) => !o)}>
          {panelOpen ? "Hide panel ◀" : "Show panel ▶"}
        </button>
        <Link to="/my-designs" className="btn btn-ghost btn-sm">
          My designs
        </Link>
      </header>

      <div className="practice-body">
        {panelOpen && (
          <aside className="practice-panel">
            {topic ? (
              <>
                <section>
                  <h3>Foundation</h3>
                  <p className="small">{topic.architecture.caption}</p>
                  <div className="panel-actions">
                    <Link to={`/topic/${topic.id}`} className="btn btn-ghost btn-sm">
                      📖 Lesson
                    </Link>
                    <button className="btn btn-ghost btn-sm" onClick={resetToFoundation} disabled={!api}>
                      ↺ Reset to foundation
                    </button>
                  </div>
                </section>
                <section>
                  <h3>Challenges</h3>
                  <p className="muted small">Pick a feature and build it on top of the foundation.</p>
                  <div className="challenge-list">
                    {topic.challenges.map((c) => (
                      <ChallengeItem
                        key={c.id}
                        storageKey={`${storageKey}:${c.id}`}
                        challenge={c}
                        open={c.id === activeChallengeId}
                        onToggle={() => setActiveChallenge(c.id === activeChallengeId ? null : c.id)}
                        onPin={() => pinChallenge(c)}
                        canPin={!!api}
                      />
                    ))}
                  </div>
                </section>
              </>
            ) : (
              <section>
                <h3>Free canvas</h3>
                <p>Sketch any architecture you like. Open a topic to start from its foundation design and challenges.</p>
              </section>
            )}

            <section>
              <h3>Components</h3>
              <p className="muted small">Click to add at the centre of the screen, or drag onto the canvas.</p>
              {GROUPS.map((g) => (
                <div key={g} className="palette-group">
                  <h5>{g}</h5>
                  <div className="palette">
                    {COMPONENTS.filter((c) => c.group === g).map((c) => (
                      <button
                        key={c.kind}
                        className="palette-item"
                        style={{ borderColor: c.stroke, background: c.background }}
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.setData(DRAG_MIME, c.kind);
                          e.dataTransfer.effectAllowed = "copy";
                        }}
                        onClick={() => insertAtCenter(c.kind)}
                        disabled={!api}
                        title={`Add ${c.label}`}
                      >
                        <span className="palette-icon">{c.icon}</span>
                        <span>{c.label}</span>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </section>

            <section className="muted small">
              <p>
                Tip: press <kbd>A</kbd> for the arrow tool and drag from one component to another to connect them.
                Double-click an arrow to label it. Press <kbd>T</kbd> to add a note.
              </p>
            </section>
          </aside>
        )}

        <div
          className="canvas-wrap"
          onDragOver={(e) => {
            if (e.dataTransfer.types.includes(DRAG_MIME)) {
              e.preventDefault();
              e.dataTransfer.dropEffect = "copy";
            }
          }}
          onDropCapture={onDrop}
        >
          <Excalidraw
            excalidrawAPI={setApi}
            initialData={initialData}
            onChange={onChange}
            UIOptions={{ canvasActions: { saveToActiveFile: false } }}
          >
            <MainMenu>
              <MainMenu.DefaultItems.LoadScene />
              <MainMenu.DefaultItems.Export />
              <MainMenu.DefaultItems.SaveAsImage />
              <MainMenu.DefaultItems.ClearCanvas />
              <MainMenu.Separator />
              <MainMenu.DefaultItems.ToggleTheme />
              <MainMenu.DefaultItems.ChangeCanvasBackground />
              <MainMenu.Separator />
              <MainMenu.DefaultItems.Help />
            </MainMenu>
            <WelcomeScreen>
              <WelcomeScreen.Hints.ToolbarHint />
              <WelcomeScreen.Hints.MenuHint />
              <WelcomeScreen.Center>
                <WelcomeScreen.Center.Heading>
                  {topic ? topic.title : "Free canvas"}
                  <br />
                  Drag components from the left panel to get started.
                </WelcomeScreen.Center.Heading>
              </WelcomeScreen.Center>
            </WelcomeScreen>
          </Excalidraw>
        </div>
      </div>
    </div>
  );
}

function ChallengeItem({
  storageKey,
  challenge,
  open,
  onToggle,
  onPin,
  canPin,
}: {
  storageKey: string;
  challenge: Challenge;
  open: boolean;
  onToggle: () => void;
  onPin: () => void;
  canPin: boolean;
}) {
  const [checked, setChecked] = useState<boolean[]>(() => loadChecklist(storageKey));
  const [showHints, setShowHints] = useState(false);
  const done = challenge.requirements.filter((_, i) => checked[i]).length;
  const complete = done === challenge.requirements.length;

  const toggle = (i: number) => {
    setChecked((prev) => {
      const next = [...prev];
      next[i] = !next[i];
      saveChecklist(storageKey, next);
      return next;
    });
  };

  return (
    <div className={`challenge-item ${open ? "open" : ""}`}>
      <button className="challenge-head" onClick={onToggle} aria-expanded={open}>
        <span className="challenge-name">
          {complete ? "✅ " : ""}
          {challenge.title}
        </span>
        <span className="challenge-progress">
          {done}/{challenge.requirements.length}
        </span>
      </button>
      {open && (
        <div className="challenge-body">
          <LevelBadge level={challenge.level} />
          <p>
            <RichText text={challenge.description} />
          </p>
          <ul className="checklist">
            {challenge.requirements.map((r, i) => (
              <li key={i}>
                <label>
                  <input type="checkbox" checked={!!checked[i]} onChange={() => toggle(i)} />
                  <span>
                    <RichText text={r} />
                  </span>
                </label>
              </li>
            ))}
          </ul>
          <div className="panel-actions">
            <button className="link-btn" onClick={() => setShowHints((s) => !s)}>
              {showHints ? "Hide hints" : `💡 Hints (${challenge.hints.length})`}
            </button>
            <button className="link-btn" onClick={onPin} disabled={!canPin}>
              📌 Pin to canvas
            </button>
          </div>
          {showHints && (
            <ul className="hints">
              {challenge.hints.map((h, i) => (
                <li key={i}>
                  <RichText text={h} />
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}

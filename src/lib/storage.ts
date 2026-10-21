import type { AppState, BinaryFiles } from "@excalidraw/excalidraw/types";
import type { OrderedExcalidrawElement } from "@excalidraw/excalidraw/element/types";

/**
 * Designs are saved only in this browser (localStorage). There is no
 * account system in this phase.
 */
export const FREE_CANVAS_KEY = "free";
const PREFIX = "sdvn:design:";
const CHECK_PREFIX = "sdvn:checklist:";

export interface SavedDesign {
  elements: readonly OrderedExcalidrawElement[];
  appState: Pick<AppState, "viewBackgroundColor" | "theme">;
  files: BinaryFiles;
  updatedAt: number;
}

export function loadDesign(key: string): SavedDesign | null {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    return raw ? (JSON.parse(raw) as SavedDesign) : null;
  } catch {
    return null;
  }
}

export function saveDesign(key: string, design: Omit<SavedDesign, "updatedAt">): boolean {
  try {
    localStorage.setItem(PREFIX + key, JSON.stringify({ ...design, updatedAt: Date.now() }));
    return true;
  } catch {
    // Quota exceeded (usually large embedded images).
    return false;
  }
}

export function deleteDesign(key: string) {
  localStorage.removeItem(PREFIX + key);
  // Challenge checklists are stored as `${CHECK_PREFIX}${key}:${challengeId}`.
  const stale: string[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (k === CHECK_PREFIX + key || k?.startsWith(`${CHECK_PREFIX}${key}:`)) stale.push(k);
  }
  stale.forEach((k) => localStorage.removeItem(k));
}

export function listDesigns(): { key: string; updatedAt: number; elementCount: number }[] {
  const out: { key: string; updatedAt: number; elementCount: number }[] = [];
  for (let i = 0; i < localStorage.length; i++) {
    const k = localStorage.key(i);
    if (!k?.startsWith(PREFIX)) continue;
    const design = loadDesign(k.slice(PREFIX.length));
    if (!design) continue;
    const elementCount = design.elements.filter((e) => !e.isDeleted).length;
    if (elementCount === 0) continue;
    out.push({ key: k.slice(PREFIX.length), updatedAt: design.updatedAt, elementCount });
  }
  return out.sort((a, b) => b.updatedAt - a.updatedAt);
}

export function loadChecklist(key: string): boolean[] {
  try {
    return JSON.parse(localStorage.getItem(CHECK_PREFIX + key) ?? "[]");
  } catch {
    return [];
  }
}

export function saveChecklist(key: string, checked: boolean[]) {
  localStorage.setItem(CHECK_PREFIX + key, JSON.stringify(checked));
}

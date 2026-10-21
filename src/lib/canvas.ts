import { convertToExcalidrawElements } from "@excalidraw/excalidraw";
import type { ExcalidrawElementSkeleton } from "@excalidraw/excalidraw/data/transform";
import type { Diagram } from "../content/types";
import { componentDef, edgePoint, type ComponentKind } from "./components";

// Excalidraw-specific builders. Kept separate from ./components so lesson pages
// can render diagrams without loading the editor bundle.

function componentSkeleton(
  kind: ComponentKind,
  x: number,
  y: number,
  label?: string,
  id?: string,
): ExcalidrawElementSkeleton {
  const def = componentDef(kind);
  return {
    type: def.shape,
    id,
    x,
    y,
    width: def.width,
    height: def.height,
    backgroundColor: def.background,
    strokeColor: def.stroke,
    fillStyle: "solid",
    roundness: def.shape === "rectangle" ? { type: 3 } : null,
    label: { text: `${def.icon} ${label ?? def.label}`, fontSize: 16 },
  } as ExcalidrawElementSkeleton;
}

/** Builds a single labelled component, centred on (cx, cy). */
export function buildComponent(kind: ComponentKind, cx: number, cy: number) {
  const def = componentDef(kind);
  return convertToExcalidrawElements([
    componentSkeleton(kind, cx - def.width / 2, cy - def.height / 2),
  ]);
}

export type DiagramSpec = Diagram & { title?: { text: string; x: number; y: number } };

/** Builds a full diagram (nodes + bound arrows) from a compact spec. */
export function buildDiagram(spec: DiagramSpec) {
  const skeletons: ExcalidrawElementSkeleton[] = spec.nodes.map((n) =>
    componentSkeleton(n.kind, n.x, n.y, n.label, n.id),
  );
  if (spec.title) {
    skeletons.unshift({ type: "text", ...spec.title, fontSize: 28, strokeColor: "#4f46e5" });
  }
  const boxes = new Map(
    spec.nodes.map((n) => {
      const def = componentDef(n.kind);
      return [n.id, { x: n.x, y: n.y, w: def.width, h: def.height }];
    }),
  );
  for (const [from, to, label] of spec.edges) {
    const a = boxes.get(from);
    const b = boxes.get(to);
    if (!a || !b) continue;
    // The converter binds arrows but leaves them at the origin, so place the
    // arrow between the two box edges ourselves.
    const start = edgePoint(a, b);
    const end = edgePoint(b, a);
    skeletons.push({
      type: "arrow",
      x: start.x,
      y: start.y,
      points: [
        [0, 0],
        [end.x - start.x, end.y - start.y],
      ],
      strokeColor: "#334155",
      start: { id: from },
      end: { id: to },
      label: label ? { text: label, fontSize: 14 } : undefined,
    } as ExcalidrawElementSkeleton);
  }
  return convertToExcalidrawElements(skeletons, { regenerateIds: true });
}

import type { Diagram } from "../content/types";
import { componentDef, edgePoint, type Box } from "../lib/components";

const PAD = 40;
const FONT = 14;

/** Splits a label into lines that fit roughly inside `width` pixels. */
function wrap(text: string, width: number): string[] {
  const maxChars = Math.max(8, Math.floor(width / (FONT * 0.58)));
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    if (line && (line + " " + word).length > maxChars) {
      lines.push(line);
      line = word;
    } else {
      line = line ? `${line} ${word}` : word;
    }
  }
  if (line) lines.push(line);
  return lines.slice(0, 3);
}

/**
 * Lightweight, read-only SVG rendering of a Diagram. Uses the same component
 * colours and sizes as the practice canvas, without loading Excalidraw.
 */
export default function ArchitectureDiagram({
  diagram,
  title,
  fullSize = false,
}: {
  diagram: Diagram;
  title: string;
  fullSize?: boolean;
}) {
  const boxes = new Map<string, Box>(
    diagram.nodes.map((n) => {
      const def = componentDef(n.kind);
      return [n.id, { x: n.x, y: n.y, w: def.width, h: def.height }];
    }),
  );
  const all = [...boxes.values()];
  const minX = Math.min(...all.map((b) => b.x)) - PAD;
  const minY = Math.min(...all.map((b) => b.y)) - PAD;
  const maxX = Math.max(...all.map((b) => b.x + b.w)) + PAD;
  const maxY = Math.max(...all.map((b) => b.y + b.h)) + PAD;
  const width = maxX - minX;
  const height = maxY - minY;

  return (
    <svg
      className="arch-diagram"
      viewBox={`${minX} ${minY} ${width} ${height}`}
      // Never shrink below 70% of natural size; wider diagrams scroll horizontally instead.
      style={fullSize ? { width, maxWidth: "none" } : { minWidth: width * 0.7, maxWidth: width }}
      role="img"
      aria-label={title}
    >
      <defs>
        <marker id="arrowhead" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M 0 0 L 10 5 L 0 10 z" fill="#475569" />
        </marker>
      </defs>

      {diagram.edges.map(([from, to], i) => {
        const a = boxes.get(from);
        const b = boxes.get(to);
        if (!a || !b) return null;
        const s = edgePoint(a, b, 6);
        const e = edgePoint(b, a, 8);
        return <line key={i} x1={s.x} y1={s.y} x2={e.x} y2={e.y} stroke="#475569" strokeWidth={1.6} markerEnd="url(#arrowhead)" />;
      })}

      {diagram.nodes.map((n) => {
        const def = componentDef(n.kind);
        const { x, y, w, h } = boxes.get(n.id)!;
        const cx = x + w / 2;
        const cy = y + h / 2;
        const lines = wrap(`${def.icon} ${n.label ?? def.label}`, def.shape === "rectangle" ? w - 16 : w - 36);
        const common = { fill: def.background, stroke: def.stroke, strokeWidth: 2 };
        return (
          <g key={n.id}>
            {def.shape === "rectangle" && <rect x={x} y={y} width={w} height={h} rx={12} {...common} />}
            {def.shape === "ellipse" && <ellipse cx={cx} cy={cy} rx={w / 2} ry={h / 2} {...common} />}
            {def.shape === "diamond" && (
              <polygon points={`${cx},${y} ${x + w},${cy} ${cx},${y + h} ${x},${cy}`} {...common} />
            )}
            <text x={cx} y={cy - ((lines.length - 1) * FONT * 1.25) / 2} textAnchor="middle" dominantBaseline="middle" fontSize={FONT} fontWeight={600} fill={def.stroke}>
              {lines.map((l, i) => (
                <tspan key={i} x={cx} dy={i === 0 ? 0 : FONT * 1.25}>
                  {l}
                </tspan>
              ))}
            </text>
          </g>
        );
      })}

      {/* Edge labels last so they sit on top of lines and boxes. */}
      {diagram.edges.map(([from, to, label], i) => {
        const a = boxes.get(from);
        const b = boxes.get(to);
        if (!a || !b || !label) return null;
        const s = edgePoint(a, b, 6);
        const e = edgePoint(b, a, 8);
        const mx = (s.x + e.x) / 2;
        const my = (s.y + e.y) / 2;
        const w = label.length * 6.9 + 14;
        return (
          <g key={`l${i}`}>
            <rect x={mx - w / 2} y={my - 11} width={w} height={22} rx={5} fill="#fff" stroke="#e2e8f0" />
            <text x={mx} y={my} textAnchor="middle" dominantBaseline="central" fontSize={12} fill="#334155">
              {label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

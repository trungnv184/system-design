export type ComponentKind =
  | "client"
  | "mobile"
  | "dns"
  | "cdn"
  | "lb"
  | "gateway"
  | "service"
  | "worker"
  | "cache"
  | "sql"
  | "nosql"
  | "queue"
  | "storage"
  | "search"
  | "websocket"
  | "external"
  | "auth"
  | "scheduler"
  | "stream"
  | "warehouse"
  | "monitoring";

export interface ComponentDef {
  kind: ComponentKind;
  label: string;
  icon: string;
  group: "Client & Edge" | "Compute" | "Data" | "Messaging";
  shape: "rectangle" | "ellipse" | "diamond";
  background: string;
  stroke: string;
  width: number;
  height: number;
}

export const COMPONENTS: ComponentDef[] = [
  { kind: "client", label: "Client (Web)", icon: "💻", group: "Client & Edge", shape: "rectangle", background: "#e0f2fe", stroke: "#0369a1", width: 150, height: 70 },
  { kind: "mobile", label: "Mobile App", icon: "📱", group: "Client & Edge", shape: "rectangle", background: "#e0f2fe", stroke: "#0369a1", width: 150, height: 70 },
  { kind: "dns", label: "DNS", icon: "🌐", group: "Client & Edge", shape: "ellipse", background: "#f1f5f9", stroke: "#475569", width: 120, height: 70 },
  { kind: "cdn", label: "CDN", icon: "🛰️", group: "Client & Edge", shape: "ellipse", background: "#f1f5f9", stroke: "#475569", width: 120, height: 70 },
  { kind: "lb", label: "Load Balancer", icon: "⚖️", group: "Client & Edge", shape: "diamond", background: "#ede9fe", stroke: "#6d28d9", width: 170, height: 100 },
  { kind: "gateway", label: "API Gateway", icon: "🚪", group: "Client & Edge", shape: "rectangle", background: "#ede9fe", stroke: "#6d28d9", width: 160, height: 70 },
  { kind: "service", label: "Service", icon: "⚙️", group: "Compute", shape: "rectangle", background: "#dcfce7", stroke: "#15803d", width: 160, height: 70 },
  { kind: "worker", label: "Worker", icon: "🛠️", group: "Compute", shape: "rectangle", background: "#dcfce7", stroke: "#15803d", width: 150, height: 70 },
  { kind: "websocket", label: "WebSocket Server", icon: "🔌", group: "Compute", shape: "rectangle", background: "#dcfce7", stroke: "#15803d", width: 180, height: 70 },
  { kind: "cache", label: "Cache (Redis)", icon: "⚡", group: "Data", shape: "rectangle", background: "#fee2e2", stroke: "#b91c1c", width: 160, height: 70 },
  { kind: "sql", label: "SQL DB", icon: "🗄️", group: "Data", shape: "ellipse", background: "#fef3c7", stroke: "#b45309", width: 150, height: 80 },
  { kind: "nosql", label: "NoSQL DB", icon: "🧺", group: "Data", shape: "ellipse", background: "#fef3c7", stroke: "#b45309", width: 150, height: 80 },
  { kind: "storage", label: "Object Storage", icon: "🪣", group: "Data", shape: "rectangle", background: "#fef3c7", stroke: "#b45309", width: 170, height: 70 },
  { kind: "search", label: "Search Index", icon: "🔎", group: "Data", shape: "rectangle", background: "#fef3c7", stroke: "#b45309", width: 160, height: 70 },
  { kind: "queue", label: "Message Queue", icon: "📨", group: "Messaging", shape: "rectangle", background: "#fce7f3", stroke: "#be185d", width: 170, height: 70 },
  { kind: "auth", label: "Auth Service", icon: "🔐", group: "Compute", shape: "rectangle", background: "#dcfce7", stroke: "#15803d", width: 160, height: 70 },
  { kind: "scheduler", label: "Scheduler / Cron", icon: "⏰", group: "Compute", shape: "rectangle", background: "#dcfce7", stroke: "#15803d", width: 170, height: 70 },
  { kind: "warehouse", label: "Data Warehouse", icon: "🏛️", group: "Data", shape: "rectangle", background: "#fef3c7", stroke: "#b45309", width: 170, height: 70 },
  { kind: "stream", label: "Stream Processor", icon: "🌊", group: "Messaging", shape: "rectangle", background: "#fce7f3", stroke: "#be185d", width: 180, height: 70 },
  { kind: "monitoring", label: "Monitoring", icon: "📈", group: "Messaging", shape: "rectangle", background: "#f1f5f9", stroke: "#475569", width: 160, height: 70 },
  { kind: "external", label: "External API", icon: "🔗", group: "Messaging", shape: "rectangle", background: "#f1f5f9", stroke: "#475569", width: 160, height: 70 },
];

const BY_KIND = new Map(COMPONENTS.map((c) => [c.kind, c]));

export function componentDef(kind: ComponentKind): ComponentDef {
  const def = BY_KIND.get(kind);
  if (!def) throw new Error(`Unknown component kind: ${kind}`);
  return def;
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Point where the line from box `from`'s centre towards `to`'s centre leaves `from` (plus a small gap). */
export function edgePoint(from: Box, to: Box, gap = 10) {
  const cx = from.x + from.w / 2;
  const cy = from.y + from.h / 2;
  const dx = to.x + to.w / 2 - cx;
  const dy = to.y + to.h / 2 - cy;
  if (dx === 0 && dy === 0) return { x: cx, y: cy };
  const scale = Math.min(
    dx === 0 ? Infinity : (from.w / 2 + gap) / Math.abs(dx),
    dy === 0 ? Infinity : (from.h / 2 + gap) / Math.abs(dy),
  );
  return { x: cx + dx * scale, y: cy + dy * scale };
}

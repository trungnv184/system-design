import type { Level } from "../content/types";

const TONE: Record<Level, number> = { Beginner: 1, Intermediate: 2, Advanced: 3 };

export default function LevelBadge({ level }: { level: Level }) {
  return <span className={`level level-${TONE[level]}`}>{level}</span>;
}

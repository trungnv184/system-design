import type { ComponentKind } from "../lib/components";

export type CategoryId = "hurry" | "concepts" | "technologies" | "patterns" | "problems";

export interface Category {
  id: CategoryId;
  title: string;
  description: string;
}

/**
 * A block of lesson content. Text fields support **bold** and `code`.
 * Every field is optional so a section can mix prose, lists, tables and code.
 */
export interface LessonSection {
  heading: string;
  paragraphs?: string[];
  bullets?: string[];
  table?: { headers: string[]; rows: string[][] };
  code?: { language: string; content: string };
  /** A highlighted tip / warning box shown after the section body. */
  callout?: { kind: "tip" | "warning"; text: string };
}

export interface DiagramNode {
  id: string;
  kind: ComponentKind;
  /** Overrides the component's default label. Keep short (≤ 22 chars). */
  label?: string;
  /** Top-left position in diagram units. Grid: columns ~260 apart, rows ~140 apart. */
  x: number;
  y: number;
}

export type DiagramEdge = [from: string, to: string, label?: string];

export interface Diagram {
  nodes: DiagramNode[];
  edges: DiagramEdge[];
}

export interface Challenge {
  id: string;
  title: string;
  level: Level;
  /** What feature to add on top of the foundation, and why it is interesting. */
  description: string;
  requirements: string[];
  hints: string[];
}

export type Level = "Beginner" | "Intermediate" | "Advanced";

export interface Topic {
  id: string;
  category: CategoryId;
  title: string;
  summary: string;
  level: Level;
  minutes: number;

  /** The detailed lesson body. */
  lesson: LessonSection[];

  /** Foundation architecture: shown on the lesson page and preloaded on the practice canvas. */
  architecture: Diagram & { caption: string };
  /** Numbered request-flow walkthrough of the architecture. */
  walkthrough: { title: string; detail: string }[];

  /** Edge cases, failure modes and how the design handles each. */
  cases: { scenario: string; handling: string }[];
  tradeoffs: { option: string; pros: string; cons: string }[];
  interviewQuestions: { question: string; answer: string }[];
  keyTakeaways: string[];

  /** Feature challenges that extend the foundation architecture. */
  challenges: Challenge[];
}

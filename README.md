# SysDesign

In-depth system design lessons with reference architectures you can open on an interactive
(Excalidraw) canvas and extend with feature challenges.

## Run locally

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # static output in dist/ (deployable to GitHub Pages / any static host)
npm run validate   # check lesson content (structure, diagrams, English-only)
```

## How a topic works

Each topic (`src/content/*.ts`, typed by `src/content/types.ts`) contains:

| Part | Shown as |
|---|---|
| `lesson` | Detailed sections: prose, bullets, tables, code and callouts |
| `architecture` | Reference architecture rendered as SVG on the lesson page, and preloaded on the practice canvas |
| `walkthrough` | Numbered request flow through the architecture |
| `cases` | Edge cases and failure modes, and how the design handles each |
| `tradeoffs`, `interviewQuestions`, `keyTakeaways` | Trade-off table, expandable Q&A, summary |
| `challenges` | Feature challenges that extend the foundation on the canvas, each with a checklist and hints |

## Layout

| Path | Purpose |
|---|---|
| `src/content/` | Lesson content, one file per category (concepts and problems split in two) |
| `src/lib/components.ts` | Component palette (shape, colour, size) and arrow geometry. No Excalidraw dependency |
| `src/lib/canvas.ts` | Builds Excalidraw elements from a diagram spec (bound arrows, labels) |
| `src/components/ArchitectureDiagram.tsx` | Lightweight SVG renderer for lesson pages |
| `src/pages/Practice.tsx` | Canvas: foundation, challenges, palette, autosave |
| `src/lib/storage.ts` | localStorage persistence for drawings and checklists |
| `scripts/validate-content.mjs` | Content validator: required sections, diagram overlaps and crossings, English-only |

## Adding a topic

Add a `Topic` to the right file in `src/content/`, then run `npm run validate`. Diagram nodes sit on a grid
(columns ~260px apart, rows ~140px apart). The validator flags overlapping nodes and arrows that cut through
other nodes.

## Scope of this phase

- No accounts. Drawings and checklists are saved in the browser's localStorage only.
- Users can export to `.excalidraw`, PNG or SVG from the ☰ menu on the canvas.

## Deployment

Every push to `main` runs `.github/workflows/deploy.yml`: it validates the content, builds, and publishes
`dist/` to the `gh-pages` branch, which GitHub Pages serves.

// Validates lesson content files.
// Usage: node scripts/validate-content.mjs [src/content/file.ts ...]   (default: src/content/index.ts)
import { build } from "esbuild";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const files = process.argv.slice(2).length ? process.argv.slice(2) : ["src/content/index.ts"];
const dir = mkdtempSync(join(tmpdir(), "sdvn-validate-"));
const VIETNAMESE = /[ăâđêôơưạảấầẩẫậắằẳẵặẹẻẽếềểễệỉịọỏốồổỗộớờởỡợụủứừửữựỳỵỷỹ]/i;
const MIN = { lesson: 5, nodes: 6, walkthrough: 5, cases: 6, tradeoffs: 3, interviewQuestions: 4, keyTakeaways: 4, challenges: 3 };

let errors = 0;
let warnings = 0;
const err = (t, m) => (errors++, console.log(`  ✗ [${t}] ${m}`));
const warn = (t, m) => (warnings++, console.log(`  ⚠ [${t}] ${m}`));

const { COMPONENTS } = await load("src/lib/components.ts");
const DEFS = new Map(COMPONENTS.map((c) => [c.kind, c]));

async function load(file) {
  const out = join(dir, file.replace(/[\/.]/g, "_") + ".mjs");
  await build({ entryPoints: [resolve(file)], bundle: true, format: "esm", platform: "node", outfile: out, logLevel: "silent" });
  return import(pathToFileURL(out).href);
}

function segmentHitsBox(p, q, b) {
  // Liang–Barsky clip of segment p→q against box b.
  let t0 = 0, t1 = 1;
  const dx = q.x - p.x, dy = q.y - p.y;
  for (const [pp, qq] of [[-dx, p.x - b.x], [dx, b.x + b.w - p.x], [-dy, p.y - b.y], [dy, b.y + b.h - p.y]]) {
    if (pp === 0) { if (qq < 0) return false; continue; }
    const r = qq / pp;
    if (pp < 0) { if (r > t1) return false; if (r > t0) t0 = r; }
    else { if (r < t0) return false; if (r < t1) t1 = r; }
  }
  return t1 - t0 > 0.02;
}

const seen = new Set();
for (const file of files) {
  const mod = await load(file);
  const topics = Object.values(mod).filter(Array.isArray).flat().filter((t) => t && t.id && t.lesson);
  console.log(`${file}: ${topics.length} topics`);
  for (const t of topics) {
    if (seen.has(t.id)) err(t.id, "duplicate topic id");
    seen.add(t.id);
    for (const k of ["title", "summary", "level", "category"]) if (!t[k]) err(t.id, `missing ${k}`);
    if (!["Beginner", "Intermediate", "Advanced"].includes(t.level)) err(t.id, `bad level ${t.level}`);
    if (VIETNAMESE.test(JSON.stringify(t))) err(t.id, "contains Vietnamese text; content must be English");
    const counts = {
      lesson: t.lesson?.length, nodes: t.architecture?.nodes?.length, walkthrough: t.walkthrough?.length, cases: t.cases?.length,
      tradeoffs: t.tradeoffs?.length, interviewQuestions: t.interviewQuestions?.length, keyTakeaways: t.keyTakeaways?.length, challenges: t.challenges?.length,
    };
    for (const [k, min] of Object.entries(MIN)) if (!(counts[k] >= min)) err(t.id, `${k}: ${counts[k] ?? 0} < ${min}`);
    for (const s of t.lesson ?? []) {
      if (!s.heading) err(t.id, "lesson section without heading");
      if (!s.paragraphs && !s.bullets && !s.table && !s.code) err(t.id, `section "${s.heading}" is empty`);
      for (const row of s.table?.rows ?? []) if (row.length !== s.table.headers.length) err(t.id, `table row width mismatch in "${s.heading}"`);
    }
    const chIds = new Set();
    for (const c of t.challenges ?? []) {
      if (chIds.has(c.id)) err(t.id, `duplicate challenge id ${c.id}`);
      chIds.add(c.id);
      if (!c.title || !c.description) err(t.id, `challenge ${c.id} missing title/description`);
      if (!(c.requirements?.length >= 3)) err(t.id, `challenge ${c.id} needs ≥ 3 requirements`);
      if (!(c.hints?.length >= 1)) err(t.id, `challenge ${c.id} needs ≥ 1 hint`);
      if (!["Beginner", "Intermediate", "Advanced"].includes(c.level)) err(t.id, `challenge ${c.id} bad level`);
    }
    // Diagram geometry
    const a = t.architecture;
    if (!a?.caption) err(t.id, "architecture caption missing");
    const boxes = new Map();
    for (const n of a?.nodes ?? []) {
      const d = DEFS.get(n.kind);
      if (!d) { err(t.id, `node ${n.id}: unknown kind ${n.kind}`); continue; }
      if (boxes.has(n.id)) err(t.id, `duplicate node id ${n.id}`);
      if ((n.label ?? d.label).length > 24) warn(t.id, `node ${n.id}: label longer than 24 chars`);
      boxes.set(n.id, { x: n.x, y: n.y, w: d.width, h: d.height });
    }
    const list = [...boxes.entries()];
    for (let i = 0; i < list.length; i++)
      for (let j = i + 1; j < list.length; j++) {
        const [ia, A] = list[i], [ib, B] = list[j], m = 30;
        if (A.x < B.x + B.w + m && B.x < A.x + A.w + m && A.y < B.y + B.h + m && B.y < A.y + A.h + m)
          err(t.id, `nodes ${ia} and ${ib} overlap (keep ≥ 30px apart)`);
      }
    for (const [from, to, label] of a?.edges ?? []) {
      const A = boxes.get(from), B = boxes.get(to);
      if (!A || !B) { err(t.id, `edge ${from}→${to} references a missing node`); continue; }
      if (from === to) err(t.id, `self edge ${from}`);
      if (label && label.length > 22) warn(t.id, `edge ${from}→${to}: label longer than 22 chars`);
      const p = { x: A.x + A.w / 2, y: A.y + A.h / 2 }, q = { x: B.x + B.w / 2, y: B.y + B.h / 2 };
      for (const [id, box] of boxes) {
        if (id === from || id === to) continue;
        if (segmentHitsBox(p, q, box)) warn(t.id, `edge ${from}→${to} passes through node ${id}`);
      }
    }
  }
}
rmSync(dir, { recursive: true, force: true });
console.log(`\n${errors} error(s), ${warnings} warning(s)`);
process.exit(errors ? 1 : 0);

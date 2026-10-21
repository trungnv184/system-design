import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import ArchitectureDiagram from "../components/ArchitectureDiagram";
import LevelBadge from "../components/LevelBadge";
import RichText from "../components/RichText";
import { categoryOf, getTopic, TOPICS } from "../content";
import type { LessonSection } from "../content/types";
import { loadDesign } from "../lib/storage";
import NotFound from "./NotFound";

const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

function Section({ section }: { section: LessonSection }) {
  return (
    <section id={slug(section.heading)}>
      <h2>{section.heading}</h2>
      {section.paragraphs?.map((p, i) => (
        <p key={i}>
          <RichText text={p} />
        </p>
      ))}
      {section.bullets && (
        <ul>
          {section.bullets.map((b, i) => (
            <li key={i}>
              <RichText text={b} />
            </li>
          ))}
        </ul>
      )}
      {section.table && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                {section.table.headers.map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {section.table.rows.map((row, i) => (
                <tr key={i}>
                  {row.map((cell, j) => (
                    <td key={j}>
                      <RichText text={cell} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {section.code && (
        <pre className="code-block" data-lang={section.code.language}>
          <code>{section.code.content}</code>
        </pre>
      )}
      {section.callout && (
        <div className={`callout callout-${section.callout.kind}`}>
          <strong>{section.callout.kind === "tip" ? "💡 Tip" : "⚠️ Watch out"}</strong>
          <span>
            <RichText text={section.callout.text} />
          </span>
        </div>
      )}
    </section>
  );
}

export default function TopicPage() {
  const { id } = useParams();
  const topic = getTopic(id);
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    if (!expanded) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setExpanded(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [expanded]);

  if (!topic) return <NotFound />;

  const index = TOPICS.indexOf(topic);
  const prev = TOPICS[index - 1];
  const next = TOPICS[index + 1];
  const hasDesign = !!loadDesign(topic.id)?.elements.some((e) => !e.isDeleted);

  const toc = [
    ...topic.lesson.map((s) => ({ id: slug(s.heading), label: s.heading })),
    { id: "architecture", label: "Reference architecture" },
    { id: "edge-cases", label: "Edge cases & failures" },
    { id: "trade-offs", label: "Trade-offs" },
    { id: "interview-questions", label: "Interview questions" },
    { id: "key-takeaways", label: "Key takeaways" },
    { id: "practice", label: "Practice: extend it" },
  ];

  return (
    <div className="container topic-layout">
      <article className="article">
        <nav className="breadcrumb">
          <Link to="/">Topics</Link> / <span>{categoryOf(topic).title}</span>
        </nav>
        <h1>{topic.title}</h1>
        <p className="article-meta">
          <LevelBadge level={topic.level} /> · ⏱ {topic.minutes} min read · {topic.challenges.length} practice challenges
        </p>
        <p className="lead">{topic.summary}</p>

        {topic.lesson.map((s) => (
          <Section key={s.heading} section={s} />
        ))}

        <section id="architecture" className="arch-section">
          <h2>Reference architecture</h2>
          <p className="muted">{topic.architecture.caption}</p>
          <div className="arch-frame">
            <ArchitectureDiagram diagram={topic.architecture} title={`${topic.title} architecture`} />
          </div>
          <div className="arch-actions">
            <button className="btn btn-ghost btn-sm" onClick={() => setExpanded(true)}>
              ⤢ Expand diagram
            </button>
            <Link to={`/practice/${topic.id}`} className="btn btn-primary btn-sm">
              ✏️ {hasDesign ? "Continue on canvas" : "Open this design on the canvas"}
            </Link>
          </div>
          <h3>How a request flows</h3>
          <ol className="walkthrough">
            {topic.walkthrough.map((w, i) => (
              <li key={i}>
                <strong>{w.title}</strong>
                <span>
                  <RichText text={w.detail} />
                </span>
              </li>
            ))}
          </ol>
        </section>

        {expanded && (
          <div className="arch-overlay" onClick={() => setExpanded(false)} role="dialog" aria-label="Architecture diagram">
            <div className="arch-overlay-inner" onClick={(e) => e.stopPropagation()}>
              <div className="arch-overlay-bar">
                <strong>{topic.title}: reference architecture</strong>
                <button className="btn btn-ghost btn-sm" onClick={() => setExpanded(false)}>
                  ✕ Close
                </button>
              </div>
              <div className="arch-overlay-body">
                <ArchitectureDiagram diagram={topic.architecture} title={`${topic.title} architecture`} fullSize />
              </div>
            </div>
          </div>
        )}

        <section id="edge-cases">
          <h2>Edge cases & failures</h2>
          <div className="cases">
            {topic.cases.map((c, i) => (
              <div key={i} className="case">
                <div className="case-scenario">
                  <RichText text={c.scenario} />
                </div>
                <div className="case-handling">
                  <RichText text={c.handling} />
                </div>
              </div>
            ))}
          </div>
        </section>

        <section id="trade-offs">
          <h2>Trade-offs</h2>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Option</th>
                  <th>Pros</th>
                  <th>Cons</th>
                </tr>
              </thead>
              <tbody>
                {topic.tradeoffs.map((t, i) => (
                  <tr key={i}>
                    <td>
                      <strong>
                        <RichText text={t.option} />
                      </strong>
                    </td>
                    <td>
                      <RichText text={t.pros} />
                    </td>
                    <td>
                      <RichText text={t.cons} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section id="interview-questions">
          <h2>Interview questions</h2>
          {topic.interviewQuestions.map((q, i) => (
            <details key={i} className="qa">
              <summary>
                <RichText text={q.question} />
              </summary>
              <p>
                <RichText text={q.answer} />
              </p>
            </details>
          ))}
        </section>

        <section id="key-takeaways" className="takeaways">
          <h2>Key takeaways</h2>
          <ul>
            {topic.keyTakeaways.map((k, i) => (
              <li key={i}>
                <RichText text={k} />
              </li>
            ))}
          </ul>
        </section>

        <section id="practice">
          <h2>Practice: extend the design</h2>
          <p>
            The canvas opens with the reference architecture above already drawn. Pick a challenge and build the new
            feature on top of it.
          </p>
          <div className="challenge-grid">
            {topic.challenges.map((c) => (
              <div key={c.id} className="challenge-card">
                <div className="challenge-top">
                  <LevelBadge level={c.level} />
                </div>
                <h3>{c.title}</h3>
                <p>
                  <RichText text={c.description} />
                </p>
                <Link to={`/practice/${topic.id}?challenge=${c.id}`} className="btn btn-outline btn-sm">
                  Build it on the canvas →
                </Link>
              </div>
            ))}
          </div>
        </section>

        <nav className="pager">
          {prev ? (
            <Link to={`/topic/${prev.id}`}>
              <small>← Previous</small>
              {prev.title}
            </Link>
          ) : (
            <span />
          )}
          {next && (
            <Link to={`/topic/${next.id}`} className="pager-next">
              <small>Next →</small>
              {next.title}
            </Link>
          )}
        </nav>
      </article>

      <aside className="toc">
        <p className="eyebrow">On this page</p>
        <ul>
          {toc.map((t) => (
            <li key={t.id}>
              <a
                href={`#${t.id}`}
                onClick={(e) => {
                  // Hash routing owns the URL hash, so scroll manually.
                  e.preventDefault();
                  document.getElementById(t.id)?.scrollIntoView({ behavior: "smooth" });
                }}
              >
                {t.label}
              </a>
            </li>
          ))}
        </ul>
        <Link to={`/practice/${topic.id}`} className="btn btn-primary btn-block">
          ✏️ Practice on canvas
        </Link>
      </aside>
    </div>
  );
}

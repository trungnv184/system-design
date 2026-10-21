import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import TopicCard from "../components/TopicCard";
import { CATEGORIES, normalize, TOPICS } from "../content";
import { listDesigns } from "../lib/storage";

export default function Home() {
  const [query, setQuery] = useState("");
  const saved = useMemo(() => new Set(listDesigns().map((d) => d.key)), []);

  const terms = normalize(query).split(/\s+/).filter(Boolean);
  const matches = (t: (typeof TOPICS)[number]) => {
    const haystack = normalize(`${t.title} ${t.summary}`);
    return terms.every((term) => haystack.includes(term));
  };
  const visibleCount = TOPICS.filter(matches).length;
  const challengeCount = TOPICS.reduce((n, t) => n + t.challenges.length, 0);

  return (
    <>
      <section className="hero">
        <div className="container">
          <p className="eyebrow">Interactive system design</p>
          <h1>
            Learn the design.
            <br />
            <span className="hero-accent">Then build on it.</span>
          </h1>
          <p className="hero-sub">
            {TOPICS.length} in-depth lessons, from caching and sharding to designing WhatsApp, Uber and a payment system. Every
            lesson ships with a reference architecture, edge cases and trade-offs. Open the design on an Excalidraw-style
            canvas, then extend it with {challengeCount} feature challenges.
          </p>
          <div className="hero-actions">
            <Link to="/topic/introduction" className="btn btn-primary">
              Start from the beginning →
            </Link>
            <Link to="/topic/url-shortener" className="btn btn-ghost">
              Jump in: URL Shortener
            </Link>
          </div>
        </div>
      </section>

      <div className="container">
        <div className="search-bar">
          <input
            type="search"
            placeholder="Search topics: cache, kafka, chat, payments…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search topics"
          />
          <span className="search-count">{visibleCount} topics</span>
        </div>

        {CATEGORIES.map((cat, idx) => {
          const topics = TOPICS.filter((t) => t.category === cat.id && matches(t));
          if (topics.length === 0) return null;
          return (
            <section key={cat.id} className="category" id={cat.id}>
              <div className="category-head">
                <span className="category-num">{String(idx + 1).padStart(2, "0")}</span>
                <div>
                  <h2>{cat.title}</h2>
                  <p>{cat.description}</p>
                </div>
              </div>
              <div className="topic-grid">
                {topics.map((t) => (
                  <TopicCard key={t.id} topic={t} hasDesign={saved.has(t.id)} />
                ))}
              </div>
            </section>
          );
        })}
        {visibleCount === 0 && <p className="empty">No topics match “{query}”.</p>}
      </div>
    </>
  );
}

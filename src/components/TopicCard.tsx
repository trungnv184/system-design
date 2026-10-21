import { Link } from "react-router-dom";
import type { Topic } from "../content/types";
import LevelBadge from "./LevelBadge";

export default function TopicCard({ topic, hasDesign }: { topic: Topic; hasDesign: boolean }) {
  return (
    <Link to={`/topic/${topic.id}`} className="topic-card">
      <div className="topic-card-top">
        <LevelBadge level={topic.level} />
        {hasDesign && <span className="badge-saved" title="You have a saved drawing for this topic">✏️ In progress</span>}
      </div>
      <h3>{topic.title}</h3>
      <p className="topic-summary">{topic.summary}</p>
      <div className="topic-meta">
        <span>⏱ {topic.minutes} min</span>
        <span>🧩 {topic.challenges.length} challenges</span>
      </div>
    </Link>
  );
}

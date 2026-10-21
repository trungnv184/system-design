import { useState } from "react";
import { Link } from "react-router-dom";
import { getTopic } from "../content";
import { deleteDesign, FREE_CANVAS_KEY, listDesigns } from "../lib/storage";



export default function MyDesigns() {
  const [designs, setDesigns] = useState(listDesigns);

  const remove = (key: string, title: string) => {
    if (!confirm(`Delete “${title}”? This cannot be undone.`)) return;
    deleteDesign(key);
    setDesigns(listDesigns());
  };

  return (
    <div className="container narrow">
      <h1>My designs</h1>
      <p className="muted">
        Designs are saved automatically in this browser (localStorage). Clearing browser data or switching devices will
        lose them. Use the ☰ menu on the canvas to <strong>export to a file</strong> if you want to keep a copy.
      </p>
      {designs.length === 0 ? (
        <div className="empty">
          No designs yet. <Link to="/">Pick a topic</Link> or open the <Link to="/practice">free canvas</Link>.
        </div>
      ) : (
        <ul className="design-list">
          {designs.map((d) => {
            const topic = getTopic(d.key);
            const title = d.key === FREE_CANVAS_KEY ? "Free canvas" : (topic?.title ?? d.key);
            return (
              <li key={d.key}>
                <Link to={d.key === FREE_CANVAS_KEY ? "/practice" : `/practice/${d.key}`} className="design-link">
                  <strong>{title}</strong>
                  <span className="muted">
                    {d.elementCount} elements · last edited {new Date(d.updatedAt).toLocaleString()}
                  </span>
                </Link>
                <button className="btn btn-ghost btn-sm" onClick={() => remove(d.key, title)}>
                  Delete
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

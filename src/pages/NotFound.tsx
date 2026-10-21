import { Link } from "react-router-dom";

export default function NotFound() {
  return (
    <div className="container empty-page">
      <h1>Page not found</h1>
      <p>This topic doesn't exist or has been renamed.</p>
      <Link to="/" className="btn btn-primary">
        Back to all topics
      </Link>
    </div>
  );
}

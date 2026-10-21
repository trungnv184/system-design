import { Link, NavLink, Outlet } from "react-router-dom";

export default function Layout() {
  return (
    <div className="app">
      <header className="site-header">
        <div className="container header-inner">
          <Link to="/" className="brand">
            <img src="./favicon.svg" alt="" width={28} height={28} />
            <span>
              SysDesign<span className="brand-accent">.vn</span>
            </span>
          </Link>
          <nav className="nav">
            <NavLink to="/" end>
              Topics
            </NavLink>
            <NavLink to="/my-designs">My designs</NavLink>
            <Link to="/practice" className="btn btn-primary btn-sm">
              ✏️ Free canvas
            </Link>
          </nav>
        </div>
      </header>
      <main>
        <Outlet />
      </main>
      <footer className="site-footer">
        <div className="container">
          Interactive system design lessons · Your drawings are saved in this browser, no account needed.
        </div>
      </footer>
    </div>
  );
}

import { lazy, Suspense, useEffect } from "react";
import { Route, Routes, useLocation } from "react-router-dom";
import Layout from "./components/Layout";
import Home from "./pages/Home";
import MyDesigns from "./pages/MyDesigns";
import NotFound from "./pages/NotFound";
import TopicPage from "./pages/TopicPage";

// The canvas pulls in Excalidraw (~1MB), so only load it on practice routes.
const Practice = lazy(() => import("./pages/Practice"));

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

export default function App() {
  return (
    <>
      <ScrollToTop />
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Home />} />
          <Route path="topic/:id" element={<TopicPage />} />
          <Route path="my-designs" element={<MyDesigns />} />
          <Route path="*" element={<NotFound />} />
        </Route>
        <Route
          path="practice/:id?"
          element={
            <Suspense fallback={<div className="canvas-loading">Loading canvas…</div>}>
              <Practice />
            </Suspense>
          }
        />
      </Routes>
    </>
  );
}
